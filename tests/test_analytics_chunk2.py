import sqlite3
import unittest
from contextlib import closing
from pathlib import Path

from api.analytics_validation import get_database_validation_summary
from api.analytics_calculations import has_multi_value, split_multi_value
from api.routes_analytics import generate_report

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "mahogany_pwd_federation.db"


def report(**kwargs):
    defaults = dict(
        subject="Everyone", pivot="Barangay", program_id=None, sex=None,
        disability=None, skill=None, age_segment=None, voter=None,
        civil_status=None, include_unskilled=True, time_period="All Time",
        barangay=None,
    )
    defaults.update(kwargs)
    return generate_report(**defaults)


class AnalyticsChunk2ValidationTests(unittest.TestCase):
    def test_real_database_reconciliation_summary(self):
        summary = get_database_validation_summary(DB_PATH)
        self.assertTrue(summary["member_population"]["reconciles"])
        self.assertEqual(summary["member_population"]["database_total"], 1022)
        self.assertEqual(summary["member_population"]["active"], 781)

        service = summary["service"]
        self.assertTrue(service["transaction_reconciles"])
        self.assertEqual(service["all_transactions"], 1029)
        self.assertEqual(service["valid_transactions"], 964)
        self.assertEqual(service["voided_transactions"], 65)
        self.assertEqual(service["unique_people_served"], 660)

    def test_historical_service_population_is_not_active_only(self):
        summary = get_database_validation_summary(DB_PATH)
        by_status = summary["service"]["people_by_current_status"]
        self.assertEqual(by_status.get("Active"), 542)
        self.assertEqual(by_status.get("Inactive"), 118)
        self.assertEqual(by_status.get("Deceased", 0), 0)
        self.assertEqual(sum(by_status.values()), 660)

    def test_active_member_default_population_is_781(self):
        r = report(subject="Everyone", pivot="Sex")
        self.assertEqual(r["metadata"]["population_label"], "Active Member Population")
        self.assertEqual(r["metadata"]["total_people"], 781)
        self.assertEqual(r["metadata"]["metric"]["denominator"], 781)
        self.assertFalse(r["metadata"]["metric"]["historical_member_status_included"])
        self.assertEqual(r["metadata"]["metric"]["unit_of_analysis"], "unique_person")

    def test_multi_select_denominator_is_people_not_assignments(self):
        r = report(subject="Everyone", pivot="Skill")
        self.assertEqual(r["metadata"]["metric"]["denominator"], 781)
        self.assertTrue(r["metadata"]["metric"]["overlap_allowed"])
        assignment_total = sum(item["count"] for item in r["results"])
        self.assertGreaterEqual(assignment_total, 781)
        self.assertEqual(r["metadata"]["metric"]["denominator_label"], "filtered people")
        self.assertEqual(r["metadata"]["metric"]["category_count_type"], "unique_person_with_attribute")

    def test_no_skills_recorded_is_a_real_category(self):
        with closing(sqlite3.connect(DB_PATH)) as conn:
            count = conn.execute(
                """
                SELECT COUNT(*) FROM members
                WHERE membership_status = 'Active'
                  AND (skills IS NULL OR TRIM(skills) = '')
                """
            ).fetchone()[0]
        self.assertEqual(count, 8)

        r = report(subject="Everyone", pivot="Skill")
        labels = {item["label"]: item["count"] for item in r["results"]}
        self.assertEqual(labels.get("No Skills Recorded"), 8)

    def test_multi_value_matching_uses_complete_tokens(self):
        self.assertEqual(split_multi_value("Welding, Carpentry, Tailoring"), ["Welding", "Carpentry", "Tailoring"])
        self.assertTrue(has_multi_value("Welding, Carpentry", "Welding"))
        self.assertFalse(has_multi_value("Welding, Carpentry", "eld"))
        self.assertFalse(has_multi_value("Welding", "Welding, Carpentry"))

    def test_service_summary_separates_people_and_transactions(self):
        r = report(subject="Service", pivot="Barangay")
        summary = r["metadata"]["service_summary"]
        self.assertEqual(summary["people_served"], 660)
        self.assertEqual(summary["valid_service_transactions"], 964)
        self.assertEqual(summary["average_transactions_per_person"], 1.46)
        self.assertEqual(r["metadata"]["metric"]["denominator"], 964)
        self.assertEqual(r["metadata"]["metric"]["denominator_unit"], "valid_service_transaction")
        self.assertEqual(r["metadata"]["metric"]["category_count_type"], "service_transaction")

    def test_service_attribute_metric_separates_assignments_from_transactions(self):
        r = report(subject="Service", pivot="Skill")
        metric = r["metadata"]["metric"]
        summary = r["metadata"]["service_summary"]
        assignment_total = sum(item["count"] for item in r["results"])

        self.assertEqual(summary["valid_service_transactions"], 964)
        self.assertEqual(metric["denominator"], 964)
        self.assertEqual(metric["denominator_unit"], "valid_service_transaction")
        self.assertEqual(metric["numerator_unit"], "service_transaction_with_attribute")
        self.assertEqual(metric["category_count_type"], "service_transaction_with_attribute")
        self.assertTrue(metric["overlap_allowed"])
        self.assertGreater(assignment_total, 964)
        self.assertIn("Percentage of valid service transactions", metric["percentage_definition"])

    def test_service_attribute_disability_is_not_called_transaction_count(self):
        r = report(subject="Service", pivot="Disability Type")
        metric = r["metadata"]["metric"]
        self.assertEqual(metric["numerator_label"], "Valid service transactions involving this attribute")
        self.assertEqual(metric["numerator_unit"], "service_transaction_with_attribute")
        self.assertNotEqual(metric["numerator_unit"], metric["denominator_unit"])

    def test_service_non_attribute_pivot_reconciles_to_transactions(self):
        for pivot in ("Barangay", "Sex", "Year (Growth Trend)", "Month (Seasonality)", "Day of Week (Operational)"):
            r = report(subject="Service", pivot=pivot)
            total = sum(item["count"] for item in r["results"])
            self.assertEqual(total, 964, pivot)
            self.assertEqual(r["metadata"]["metric"]["category_count_type"], "service_transaction")

    def test_service_summary_is_independent_of_attribute_assignment_total(self):
        r = report(subject="Service", pivot="Disability Type")
        summary = r["metadata"]["service_summary"]
        result_total = sum(item["count"] for item in r["results"])
        self.assertEqual(summary["valid_service_transactions"], 964)
        self.assertGreater(result_total, summary["valid_service_transactions"])

    def test_selected_skill_with_unrecorded_inclusion_is_explicit(self):
        r = report(subject="Everyone", pivot="Skill", skill="Welding", include_unskilled=True)
        semantics = r["metadata"]["filter_semantics"]["skill_include_unrecorded"]
        self.assertIn("no recorded skill", semantics)


if __name__ == "__main__":
    unittest.main()
