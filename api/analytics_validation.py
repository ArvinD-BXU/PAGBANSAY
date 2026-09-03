"""Validation helpers for Analytics reconciliation.

This module reads the source database directly and produces deterministic
reconciliation facts for the Analytics calculation layer. It does not alter
records and is intentionally independent of the UI.
"""

from __future__ import annotations

import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any, Dict


def _scalar(conn: sqlite3.Connection, query: str, params: tuple = ()) -> int:
    value = conn.execute(query, params).fetchone()[0]
    return int(value or 0)


def get_database_validation_summary(db_path: str | Path) -> Dict[str, Any]:
    """Return reproducible reconciliation facts for the supplied database."""
    with closing(sqlite3.connect(str(db_path))) as conn:
        member_total = _scalar(conn, "SELECT COUNT(*) FROM members")

        status_rows = conn.execute(
            """
            SELECT COALESCE(membership_status, 'Unspecified'), COUNT(*)
            FROM members
            GROUP BY COALESCE(membership_status, 'Unspecified')
            """
        ).fetchall()
        status_counts = {str(status): int(count) for status, count in status_rows}

        active_population = status_counts.get("Active", 0)
        non_active_population = member_total - active_population

        valid_service_transactions = _scalar(
            conn,
            """
            SELECT COUNT(*)
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
            WHERE COALESCE(ps.voided, 0) = 0
            """,
        )
        voided_service_transactions = _scalar(
            conn,
            """
            SELECT COUNT(*)
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
            WHERE COALESCE(ps.voided, 0) = 1
            """,
        )
        all_service_transactions = _scalar(
            conn,
            """
            SELECT COUNT(*)
            FROM session_attendances
            """,
        )
        unique_people_served = _scalar(
            conn,
            """
            SELECT COUNT(DISTINCT sa.pwd_id)
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
            WHERE COALESCE(ps.voided, 0) = 0
            """,
        )

        service_people_by_status_rows = conn.execute(
            """
            SELECT COALESCE(m.membership_status, 'Unspecified'), COUNT(DISTINCT sa.pwd_id)
            FROM session_attendances sa
            JOIN program_sessions ps ON sa.session_id = ps.session_id
            JOIN members m ON m.pwd_id = sa.pwd_id
            WHERE COALESCE(ps.voided, 0) = 0
            GROUP BY COALESCE(m.membership_status, 'Unspecified')
            """
        ).fetchall()
        service_people_by_status = {
            str(status): int(count) for status, count in service_people_by_status_rows
        }

        active_no_skill = _scalar(
            conn,
            """
            SELECT COUNT(*)
            FROM members
            WHERE membership_status = 'Active'
              AND (skills IS NULL OR TRIM(skills) = '')
            """,
        )

        # A person with two comma-separated values contributes to two category
        # assignments, while still remaining one unique person.
        active_people_with_multiple_disabilities = _scalar(
            conn,
            """
            SELECT COUNT(*)
            FROM members
            WHERE membership_status = 'Active'
              AND disability_cats IS NOT NULL
              AND instr(disability_cats, ',') > 0
            """,
        )
        active_people_with_multiple_skills = _scalar(
            conn,
            """
            SELECT COUNT(*)
            FROM members
            WHERE membership_status = 'Active'
              AND skills IS NOT NULL
              AND instr(skills, ',') > 0
            """,
        )

    return {
        "member_population": {
            "database_total": member_total,
            "active": active_population,
            "non_active": non_active_population,
            "status_counts": status_counts,
            "reconciles": active_population + non_active_population == member_total,
        },
        "service": {
            "all_transactions": all_service_transactions,
            "valid_transactions": valid_service_transactions,
            "voided_transactions": voided_service_transactions,
            "transaction_reconciles": (
                valid_service_transactions + voided_service_transactions
                == all_service_transactions
            ),
            "unique_people_served": unique_people_served,
            "people_by_current_status": service_people_by_status,
        },
        "skill_data": {
            "active_no_skill_recorded": active_no_skill,
            "active_people_with_multiple_skills": active_people_with_multiple_skills,
        },
        "disability_data": {
            "active_people_with_multiple_disabilities": active_people_with_multiple_disabilities,
        },
    }


def get_analytics_data_quality_summary(db_path: str | Path) -> Dict[str, Any]:
    """Return non-destructive data-quality indicators for Analytics.

    These checks identify anomalies that could compromise interpretation without
    silently excluding or rewriting records. Required fields are treated as
    integrity expectations; an anomaly is surfaced for review, not reclassified.
    """
    with closing(sqlite3.connect(str(db_path))) as conn:
        def count(query: str, params: tuple = ()) -> int:
            return _scalar(conn, query, params)

        active_required_fields = {
            "birth_date": count("""SELECT COUNT(*) FROM members WHERE membership_status='Active' AND (birth_date IS NULL OR TRIM(birth_date)='')"""),
            "sex": count("""SELECT COUNT(*) FROM members WHERE membership_status='Active' AND (sex IS NULL OR TRIM(sex)='')"""),
            "barangay": count("""SELECT COUNT(*) FROM members WHERE membership_status='Active' AND (barangay IS NULL OR TRIM(barangay)='')"""),
        }
        active_profile_fields = {
            "civil_status": count("""SELECT COUNT(*) FROM members WHERE membership_status='Active' AND (civil_status IS NULL OR TRIM(civil_status)='')"""),
            "education": count("""SELECT COUNT(*) FROM members WHERE membership_status='Active' AND (education IS NULL OR TRIM(education)='')"""),
            "voter_status": count("""SELECT COUNT(*) FROM members WHERE membership_status='Active' AND (is_voter IS NULL OR TRIM(is_voter)='')"""),
        }
        invalid_birth_date = count("""
            SELECT COUNT(*) FROM members
            WHERE birth_date IS NULL OR TRIM(birth_date)=''
               OR date(substr(birth_date,1,10)) IS NULL
        """)
        future_birth_date = count("""SELECT COUNT(*) FROM members WHERE date(substr(birth_date,1,10)) > date('now')""")
        orphan_service_session = count("""
            SELECT COUNT(*) FROM session_attendances sa
            LEFT JOIN program_sessions ps ON ps.session_id = sa.session_id
            WHERE ps.session_id IS NULL
        """)
        orphan_service_member = count("""
            SELECT COUNT(*) FROM session_attendances sa
            LEFT JOIN members m ON m.pwd_id = sa.pwd_id
            WHERE m.pwd_id IS NULL
        """)
        orphan_session_program = count("""
            SELECT COUNT(*) FROM program_sessions ps
            LEFT JOIN programs p ON p.program_id = ps.program_id
            WHERE p.program_id IS NULL
        """)
        invalid_session_date = count("""
            SELECT COUNT(*) FROM program_sessions
            WHERE session_date IS NULL OR TRIM(session_date)=''
               OR date(substr(session_date,1,10)) IS NULL
        """)
        duplicate_attendance = count("""
            SELECT COUNT(*) FROM (
                SELECT session_id, pwd_id, COUNT(*) AS c
                FROM session_attendances
                GROUP BY session_id, pwd_id
                HAVING c > 1
            )
        """)
        blank_status = count("""SELECT COUNT(*) FROM members WHERE membership_status IS NULL OR TRIM(membership_status)=''""")

    all_required_anomalies = sum(active_required_fields.values())
    profile_anomalies = sum(active_profile_fields.values())
    service_anomalies = orphan_service_session + orphan_service_member + orphan_session_program + invalid_session_date + duplicate_attendance
    total_anomalies = all_required_anomalies + profile_anomalies + invalid_birth_date + future_birth_date + service_anomalies + blank_status

    return {
        "status": "attention_required" if total_anomalies else "no_known_anomalies",
        "anomaly_count": total_anomalies,
        "interpretation": (
            "Data-quality exceptions are surfaced for review and are not silently removed from source records."
        ),
        "member": {
            "active_required_field_anomalies": active_required_fields,
            "active_profile_field_anomalies": active_profile_fields,
            "invalid_birth_dates": invalid_birth_date,
            "future_birth_dates": future_birth_date,
            "blank_membership_status": blank_status,
        },
        "service": {
            "orphan_attendance_sessions": orphan_service_session,
            "orphan_attendance_members": orphan_service_member,
            "orphan_session_programs": orphan_session_program,
            "invalid_session_dates": invalid_session_date,
            "duplicate_session_member_attendances": duplicate_attendance,
        },
    }


def validate_analytics_result(results: list[dict[str, Any]], metadata: Dict[str, Any]) -> Dict[str, Any]:
    """Validate one Analytics result against its authoritative metric contract.

    This validation is intentionally deterministic and does not change the result.
    It checks result shape, non-negative counts, denominator consistency, percentage
    consistency, and the appropriate reconciliation rule for the metric family.
    """
    metric = metadata.get("metric") or {}
    denominator = int(metric.get("denominator", 0))
    category_count_type = metric.get("category_count_type")
    unit_of_analysis = metric.get("unit_of_analysis")
    overlap_allowed = bool(metric.get("overlap_allowed"))

    checks: list[Dict[str, Any]] = []
    issues: list[str] = []

    counts_are_valid = all(
        isinstance(item.get("count"), (int, float))
        and int(item.get("count", 0)) == item.get("count")
        and int(item.get("count", 0)) >= 0
        for item in results
    )
    checks.append({"name": "non_negative_integer_counts", "passed": counts_are_valid})
    if not counts_are_valid:
        issues.append("One or more category counts are not non-negative integers.")

    percentages_are_valid = True
    for item in results:
        count = int(item.get("count", 0)) if item.get("count") is not None else -1
        expected = _percentage_for_validation(count, denominator)
        actual = item.get("percentage")
        if actual is None or round(float(actual), 1) != expected:
            percentages_are_valid = False
            break
    checks.append({"name": "percentages_match_contract", "passed": percentages_are_valid})
    if not percentages_are_valid:
        issues.append("One or more percentages do not match the authoritative numerator/denominator contract.")

    counts_sum = sum(int(item.get("count", 0)) for item in results if item.get("count") is not None)
    checks.append({
        "name": "category_count_sum",
        "passed": counts_sum >= 0,
        "value": counts_sum,
    })

    if denominator < 0:
        checks.append({"name": "non_negative_denominator", "passed": False})
        issues.append("Metric denominator cannot be negative.")
    else:
        checks.append({"name": "non_negative_denominator", "passed": True})

    # For mutually exclusive distributions, every observation belongs to one
    # category, so the category total must reconcile exactly to the denominator.
    if not overlap_allowed:
        reconciles = counts_sum == denominator
        checks.append({
            "name": "exclusive_categories_reconcile",
            "passed": reconciles,
            "expected": denominator,
            "actual": counts_sum,
        })
        if not reconciles:
            issues.append(
                f"Exclusive category counts total {counts_sum}, but the metric denominator is {denominator}."
            )
        status = "Reconciled" if reconciles and not issues else "Validation failed"
    else:
        # Overlap means category totals are not expected to equal the denominator.
        # Each category must nevertheless represent no more than one contribution
        # per denominator unit under the current contract.
        per_category_bounds = all(int(item.get("count", 0)) <= denominator for item in results)
        checks.append({
            "name": "overlap_category_bounds",
            "passed": per_category_bounds,
            "expected_max_per_category": denominator,
        })
        if not per_category_bounds:
            issues.append(
                "An overlapping category count exceeds the metric denominator."
            )
        status = (
            "Reconciled with overlapping categories"
            if per_category_bounds and not issues
            else "Validation failed"
        )

    return {
        "status": status,
        "passed": not issues,
        "metric_id": metric.get("metric_id"),
        "unit_of_analysis": unit_of_analysis,
        "category_count_type": category_count_type,
        "denominator": denominator,
        "checks": checks,
        "issues": issues,
    }


def _percentage_for_validation(numerator: int, denominator: int) -> float:
    """Local percentage calculation to avoid coupling validation to route code."""
    if numerator < 0 or denominator < 0:
        return -1.0
    if denominator == 0:
        return 0.0
    return round((numerator / denominator) * 100, 1)
