"""Pure calculation helpers for Analytics.

This module owns the statistical meaning of Analytics results. It deliberately
contains no UI code and no database access so the calculations can be tested
independently of the application interface.
"""

from typing import Any, Dict, List, Optional

from .analytics_strings import (
    SERVICE_ATTRIBUTE_POPULATION_DEFINITION,
    SERVICE_ATTRIBUTE_PERCENTAGE_DEFINITION,
    SERVICE_POPULATION_DEFINITION,
    SERVICE_PERCENTAGE_DEFINITION,
    SERVICE_VALIDITY_RULE,
    SERVICE_UNCERTAINTY_REASON,
    PEOPLE_POPULATION_DEFINITION,
    PEOPLE_ATTRIBUTE_PERCENTAGE_DEFINITION,
    PEOPLE_PERCENTAGE_DEFINITION,
    PEOPLE_VALIDITY_RULE,
    PEOPLE_UNCERTAINTY_REASON,
)


ANALYTICS_CONTRACT_VERSION = "1.0"
ANALYTICS_CALCULATION_VERSION = "1.0"

OVERLAP_PIVOTS = {"Disability Type", "Skill"}
SERVICE_ATTRIBUTE_PIVOTS = OVERLAP_PIVOTS

# Service Analytics has three distinct metric families. Keeping this mapping
# explicit prevents attribute-assignment counts from being mislabeled as
# transactions or unique people.
SERVICE_METRIC_FAMILY_BY_PIVOT = {
    "Disability Type": "service_transaction_attribute",
    "Skill": "service_transaction_attribute",
}

SERVICE_TRANSACTION_PIVOTS = {
    "Barangay",
    "Sex",
    "Education",
    "Education Level",
    "Civil Status",
    "Age Segments (Strict)",
    "Workforce Segments (PSA)",
    "Voter Status",
    "Year (Growth Trend)",
    "Month (Seasonality)",
    "Day of Week (Operational)",
}


SUPPORTED_PEOPLE_PIVOTS = {
    "Barangay",
    "Sex",
    "Civil Status",
    "Disability Type",
    "Age Segments (Strict)",
    "Education Level",
    "Education",
    "Skill",
    "Voter Status",
    "Workforce Segments (PSA)",
}

SUPPORTED_SERVICE_PIVOTS = set(SERVICE_TRANSACTION_PIVOTS) | set(SERVICE_ATTRIBUTE_PIVOTS)

# Member lifecycle semantics for Analytics.  "Active" is the only current
# operational member status.  Historical service analytics intentionally does
# not use this set because a valid past service must remain reportable even when
# the member is now Inactive, Deceased, or Transferred Residence.
CURRENT_OPERATIONAL_MEMBER_STATUSES = {"Active"}
HISTORICAL_SERVICE_MEMBER_STATUSES = {"Active", "Inactive", "Deceased", "Transferred Residence"}

def is_current_operational_member_status(status: Any) -> bool:
    """Return whether a member belongs to the current operational population."""
    return str(status or "").strip() in CURRENT_OPERATIONAL_MEMBER_STATUSES

def is_historical_service_member_status(status: Any) -> bool:
    """Return whether a status is recognized for historical service reporting."""
    return str(status or "").strip() in HISTORICAL_SERVICE_MEMBER_STATUSES

SUPPORTED_PIVOTS_BY_SUBJECT = {
    "Everyone": SUPPORTED_PEOPLE_PIVOTS,
    "Service": SUPPORTED_SERVICE_PIVOTS,
}

REQUIRED_METRIC_FIELDS = {
    "metric_id",
    "subject",
    "metric_family",
    "unit_of_analysis",
    "population_definition",
    "numerator_label",
    "numerator_unit",
    "denominator",
    "denominator_unit",
    "denominator_label",
    "population_label",
    "aggregation_type",
    "count_scope",
    "category_count_type",
    "overlap_allowed",
    "overlap_scope",
    "percentage_definition",
    "validity_rule",
    "historical_member_status_included",
    "statistical_uncertainty",
}

REQUIRED_UNCERTAINTY_FIELDS = {"applicable", "method", "reason"}

def get_service_metric_family(pivot: str) -> str:
    """Return the explicit Service metric family for a pivot."""
    if pivot in SERVICE_METRIC_FAMILY_BY_PIVOT:
        return SERVICE_METRIC_FAMILY_BY_PIVOT[pivot]
    if pivot in SERVICE_TRANSACTION_PIVOTS:
        return "service_transaction"
    return "service_transaction"


def split_multi_value(value: Any) -> List[str]:
    """Return normalized comma-separated values without changing stored labels."""
    if value is None:
        return []
    return [item.strip() for item in str(value).split(",") if item.strip()]


def has_multi_value(value: Any, wanted: str) -> bool:
    """Match a selected multi-value attribute as a complete token, not a substring."""
    wanted = str(wanted or "").strip()
    if not wanted:
        return False
    return wanted in split_multi_value(value)


def _metric_id(subject: str, pivot: str) -> str:
    subject_key = "service" if subject == "Service" else "people"
    pivot_key = {
        "Barangay": "barangay",
        "Sex": "sex",
        "Education": "education",
        "Education Level": "education",
        "Civil Status": "civil_status",
        "Age Segments (Strict)": "age_segment",
        "Workforce Segments (PSA)": "workforce_segment",
        "Voter Status": "voter_status",
        "Disability Type": "disability",
        "Skill": "skill",
        "Year (Growth Trend)": "year",
        "Month (Seasonality)": "month",
        "Day of Week (Operational)": "day_of_week",
    }.get(pivot, "category")
    return f"{subject_key}.{pivot_key}.distribution"


def supported_pivots(subject: str) -> set[str]:
    """Return the explicitly supported pivot vocabulary for an Analytics subject."""
    return SUPPORTED_PIVOTS_BY_SUBJECT.get(subject, set())


def validate_supported_pivot(subject: str, pivot: str) -> None:
    """Reject a subject/pivot combination that has no defined statistical meaning."""
    if subject not in SUPPORTED_PIVOTS_BY_SUBJECT:
        raise ValueError(f"Unsupported Analytics subject: {subject!r}")
    if pivot not in SUPPORTED_PIVOTS_BY_SUBJECT[subject]:
        raise ValueError(
            f"Unsupported pivot {pivot!r} for subject {subject!r}. "
            "Use one of: {sorted(SUPPORTED_PIVOTS_BY_SUBJECT[subject])}."
        )


def validate_metric_definition_contract(metric: Dict[str, Any]) -> List[str]:
    """Return structural/statistical contract issues without changing the metric."""
    issues: List[str] = []
    missing = sorted(REQUIRED_METRIC_FIELDS - set(metric.keys()))
    if missing:
        issues.append(f"Missing metric fields: {', '.join(missing)}")

    uncertainty = metric.get("statistical_uncertainty")
    if not isinstance(uncertainty, dict):
        issues.append("statistical_uncertainty must be an object.")
    else:
        missing_uncertainty = sorted(REQUIRED_UNCERTAINTY_FIELDS - set(uncertainty.keys()))
        if missing_uncertainty:
            issues.append(
                "Missing statistical_uncertainty fields: "
                + ", ".join(missing_uncertainty)
            )

    denominator = metric.get("denominator")
    if not isinstance(denominator, int) or isinstance(denominator, bool) or denominator < 0:
        issues.append("denominator must be a non-negative integer.")

    overlap = metric.get("overlap_allowed")
    if not isinstance(overlap, bool):
        issues.append("overlap_allowed must be boolean.")

    subject = metric.get("subject")
    pivot = str(metric.get("metric_id", "")).split(".")
    if subject == "Service" and metric.get("historical_member_status_included") is not True:
        issues.append("Service metrics must preserve historical member status inclusion.")

    return issues


def assert_metric_definition_contract(metric: Dict[str, Any]) -> Dict[str, Any]:
    """Fail fast when an Analytics metric definition is incomplete or contradictory."""
    issues = validate_metric_definition_contract(metric)
    if issues:
        raise ValueError("Invalid Analytics metric contract: " + " | ".join(issues))
    return metric


def build_metric_definition(
    *,
    subject: str,
    pivot: str,
    total_people: int,
    total_observations: int,
    population_label: str,
    service_transactions_valid: Optional[int] = None,
) -> Dict[str, Any]:
    """Return the authoritative statistical contract for an Analytics result.

    The frontend must not infer denominators, units, or overlap behavior from
    chart type. The returned structure explicitly describes what the numbers
    mean and how percentages must be interpreted.
    """
    validate_supported_pivot(subject, pivot)
    is_service = subject == "Service"
    is_attribute_pivot = pivot in OVERLAP_PIVOTS
    metric_id = _metric_id(subject, pivot)

    if is_service:
        valid_transactions = (
            int(service_transactions_valid)
            if service_transactions_valid is not None
            else int(total_observations)
        )
        if is_attribute_pivot:
            return {
                "metric_id": metric_id,
                "subject": "Service",
                "metric_family": get_service_metric_family(pivot),
                "unit_of_analysis": "valid_service_transaction",
                "population_definition": SERVICE_ATTRIBUTE_POPULATION_DEFINITION,
                "numerator_label": "Valid service transactions involving this attribute",
                "numerator_unit": "service_transaction_with_attribute",
                "denominator": valid_transactions,
                "denominator_unit": "valid_service_transaction",
                "denominator_label": "valid service transactions",
                "population_label": "Valid Service Transactions",
                "aggregation_type": "service_transaction_with_attribute_count",
                "count_scope": "valid_service_transactions_with_selected_attribute",
                "category_count_type": "service_transaction_with_attribute",
                "overlap_allowed": True,
                "overlap_scope": "category_within_transaction",
                "percentage_definition": SERVICE_ATTRIBUTE_PERCENTAGE_DEFINITION,
                "validity_rule": SERVICE_VALIDITY_RULE,
                "historical_member_status_included": True,
                "statistical_uncertainty": {
                    "applicable": False,
                    "method": None,
                    "reason": SERVICE_UNCERTAINTY_REASON,
                },
            }

        return {
            "metric_id": metric_id,
            "subject": "Service",
            "metric_family": get_service_metric_family(pivot),
            "unit_of_analysis": "valid_service_transaction",
            "population_definition": SERVICE_POPULATION_DEFINITION,
            "numerator_label": "Service transactions",
            "numerator_unit": "valid_service_transaction",
            "denominator": valid_transactions,
            "denominator_unit": "valid_service_transaction",
            "denominator_label": "valid service transactions",
            "population_label": "Valid Service Transactions",
            "aggregation_type": "transaction_count",
            "count_scope": "valid_service_transactions",
            "category_count_type": "service_transaction",
            "overlap_allowed": False,
            "overlap_scope": None,
            "percentage_definition": SERVICE_PERCENTAGE_DEFINITION,
            "validity_rule": SERVICE_VALIDITY_RULE,
            "historical_member_status_included": True,
            "statistical_uncertainty": {
                "applicable": False,
                "method": None,
                "reason": SERVICE_UNCERTAINTY_REASON,
            },
        }

    return {
        "metric_id": metric_id,
        "subject": "Everyone",
        "metric_family": "people_distribution",
        "unit_of_analysis": "unique_person",
        "population_definition": PEOPLE_POPULATION_DEFINITION,
        "numerator_label": (
            "People with this attribute" if is_attribute_pivot else "People"
        ),
        "numerator_unit": (
            "unique_person_with_attribute" if is_attribute_pivot else "unique_person"
        ),
        "denominator": int(total_people),
        "denominator_unit": "unique_person",
        "denominator_label": "filtered people",
        "population_label": population_label,
        "aggregation_type": (
            "unique_person_attribute_count" if is_attribute_pivot else "unique_person_count"
        ),
        "count_scope": (
            "filtered_unique_people_with_attribute" if is_attribute_pivot else "filtered_unique_people"
        ),
        "category_count_type": (
            "unique_person_with_attribute" if is_attribute_pivot else "unique_person"
        ),
        "overlap_allowed": is_attribute_pivot,
        "overlap_scope": "person_across_categories" if is_attribute_pivot else None,
        "percentage_definition": (
            PEOPLE_ATTRIBUTE_PERCENTAGE_DEFINITION
            if is_attribute_pivot
            else PEOPLE_PERCENTAGE_DEFINITION
        ),
        "validity_rule": PEOPLE_VALIDITY_RULE,
        "historical_member_status_included": False,
        "statistical_uncertainty": {
            "applicable": False,
            "method": None,
            "reason": PEOPLE_UNCERTAINTY_REASON,
        },
    }


def build_metadata(
    *,
    subject: str,
    pivot: str,
    database_total: int,
    total_people: int,
    total_observations: int,
    population_label: str,
    excluded: Optional[int] = None,
    service_transactions_valid: Optional[int] = None,
) -> Dict[str, Any]:
    """Build backward-compatible metadata plus the authoritative metric contract."""
    if excluded is None:
        excluded = max(database_total - total_people, 0)

    metric = build_metric_definition(
        subject=subject,
        pivot=pivot,
        total_people=total_people,
        total_observations=total_observations,
        population_label=population_label,
        service_transactions_valid=(
            service_transactions_valid if subject == "Service" else None
        ),
    )

    # Compatibility fields remain temporarily available to the frozen frontend.
    # New frontend code must consume metric.* instead of deriving semantics.
    return {
        "analytics_contract_version": ANALYTICS_CONTRACT_VERSION,
        "analytics_calculation_version": ANALYTICS_CALCULATION_VERSION,
        "database_total": database_total,
        "total_people": total_people,
        "total_observations": total_observations,
        "excluded": excluded,
        "is_overlap_view": pivot in OVERLAP_PIVOTS,
        "population_label": population_label,
        "metric": metric,
        "filter_semantics": {
            "skill_include_unrecorded": (
                "When enabled with a selected skill, people with no recorded skill are included in the filtered population and remain separately labeled as No Skills Recorded."
            ),
            "multi_value_attributes": (
                "Disability Type and Skill are overlap-capable; one person may contribute to more than one category."
            ),
        },
    }


def calculate_percentage(numerator: int, denominator: int) -> float:
    """Calculate a percentage from an explicit numerator/denominator contract.

    This is the single backend-owned percentage primitive used by Analytics.
    A zero denominator produces 0.0 rather than NaN/Infinity so empty result
    sets remain representable and deterministic.
    """
    numerator = int(numerator)
    denominator = int(denominator)
    if numerator < 0 or denominator < 0:
        raise ValueError("Analytics percentage inputs cannot be negative.")
    if denominator == 0:
        return 0.0
    return round((numerator / denominator) * 100, 1)


def add_percentages(results: List[Dict[str, Any]], denominator: int) -> List[Dict[str, Any]]:
    """Attach authoritative backend-calculated percentages to every result."""
    denominator = int(denominator)
    for item in results:
        item["percentage"] = calculate_percentage(item.get("count", 0), denominator)
    return results
