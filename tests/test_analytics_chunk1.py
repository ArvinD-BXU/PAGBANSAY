import sqlite3
import unittest
from contextlib import closing
from pathlib import Path

from api.analytics_calculations import build_metadata, build_metric_definition
from api.routes_analytics import generate_report


ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "mahogany_pwd_federation.db"


class AnalyticsChunk1Tests(unittest.TestCase):
    def test_people_metric_has_explicit_contract(self):
        metadata = build_metadata(
            subject="Everyone",
            pivot="Disability Type",
            database_total=1022,
            total_people=781,
            total_observations=1173,
            population_label="Active Member Population",
            excluded=241,
        )
        metric = metadata["metric"]
        self.assertEqual(metric["metric_id"], "people.disability.distribution")
        self.assertEqual(metric["subject"], "Everyone")
        self.assertEqual(metric["unit_of_analysis"], "unique_person")
        self.assertEqual(metric["numerator_unit"], "unique_person_with_attribute")
        self.assertEqual(metric["denominator"], 781)
        self.assertEqual(metric["denominator_unit"], "unique_person")
        self.assertEqual(metric["denominator_label"], "filtered people")
        self.assertEqual(metric["category_count_type"], "unique_person_with_attribute")
        self.assertTrue(metric["overlap_allowed"])
        self.assertEqual(metric["overlap_scope"], "person_across_categories")
        self.assertFalse(metric["statistical_uncertainty"]["applicable"])

    def test_service_transaction_metric_is_not_marked_as_overlapping(self):
        metric = build_metric_definition(
            subject="Service",
            pivot="Barangay",
            total_people=660,
            total_observations=964,
            population_label="Valid Service Transactions",
            service_transactions_valid=964,
        )
        self.assertEqual(metric["metric_id"], "service.barangay.distribution")
        self.assertEqual(metric["unit_of_analysis"], "valid_service_transaction")
        self.assertEqual(metric["numerator_unit"], "valid_service_transaction")
        self.assertEqual(metric["denominator"], 964)
        self.assertEqual(metric["denominator_unit"], "valid_service_transaction")
        self.assertEqual(metric["category_count_type"], "service_transaction")
        self.assertFalse(metric["overlap_allowed"])
        self.assertIsNone(metric["overlap_scope"])
        self.assertTrue(metric["historical_member_status_included"])

    def test_service_attribute_metric_distinguishes_assignments_from_transactions(self):
        metric = build_metric_definition(
            subject="Service",
            pivot="Disability Type",
            total_people=660,
            total_observations=1459,
            population_label="Valid Service Transactions",
            service_transactions_valid=964,
        )
        self.assertEqual(metric["unit_of_analysis"], "valid_service_transaction")
        self.assertEqual(metric["numerator_unit"], "service_transaction_with_attribute")
        self.assertEqual(metric["category_count_type"], "service_transaction_with_attribute")
        self.assertEqual(metric["denominator"], 964)
        self.assertEqual(metric["denominator_unit"], "valid_service_transaction")
        self.assertTrue(metric["overlap_allowed"])
        self.assertEqual(metric["overlap_scope"], "category_within_transaction")
        self.assertIn("attribute", metric["percentage_definition"])

    def test_database_has_expected_valid_and_voided_service_counts(self):
        self.assertTrue(DB_PATH.exists(), f"Database not found: {DB_PATH}")
        with closing(sqlite3.connect(DB_PATH)) as conn:
            valid = conn.execute(
                """
                SELECT COUNT(*)
                FROM session_attendances sa
                JOIN program_sessions ps ON sa.session_id = ps.session_id
                WHERE ps.voided = 0
                """
            ).fetchone()[0]
            voided = conn.execute(
                """
                SELECT COUNT(*)
                FROM session_attendances sa
                JOIN program_sessions ps ON sa.session_id = ps.session_id
                WHERE ps.voided = 1
                """
            ).fetchone()[0]
        self.assertEqual(valid, 964)
        self.assertEqual(voided, 65)

    def test_service_report_excludes_voided_sessions(self):
        report = generate_report(
            subject="Service",
            pivot="Barangay",
            program_id=None,
            sex=None,
            disability=None,
            skill=None,
            age_segment=None,
            voter=None,
            civil_status=None,
            include_unskilled=True,
            time_period="All Time",
            barangay=None,
        )
        metric = report["metadata"]["metric"]
        self.assertEqual(metric["denominator"], 964)
        self.assertEqual(sum(item["count"] for item in report["results"]), 964)
        self.assertTrue(all("percentage" in item for item in report["results"]))
        self.assertAlmostEqual(
            report["results"][0]["percentage"],
            round((report["results"][0]["count"] / 964) * 100, 1),
        )


if __name__ == "__main__":
    unittest.main()
