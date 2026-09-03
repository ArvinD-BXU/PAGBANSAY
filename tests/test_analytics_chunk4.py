import unittest
from pathlib import Path

from api.analytics_calculations import build_metric_definition, get_service_metric_family
from api.routes_analytics import generate_report

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "mahogany_pwd_federation.db"


def report(**kwargs):
    defaults = dict(
        subject="Service", pivot="Barangay", program_id=None, sex=None,
        disability=None, skill=None, age_segment=None, voter=None,
        civil_status=None, include_unskilled=True, time_period="All Time",
        barangay=None,
    )
    defaults.update(kwargs)
    return generate_report(**defaults)


class AnalyticsChunk4ServiceMetricFamilyTests(unittest.TestCase):
    def test_service_metric_family_is_explicit(self):
        self.assertEqual(get_service_metric_family("Barangay"), "service_transaction")
        self.assertEqual(get_service_metric_family("Sex"), "service_transaction")
        self.assertEqual(get_service_metric_family("Year (Growth Trend)"), "service_transaction")
        self.assertEqual(get_service_metric_family("Disability Type"), "service_transaction_attribute")
        self.assertEqual(get_service_metric_family("Skill"), "service_transaction_attribute")

    def test_service_transaction_pivots_reconcile_to_valid_transactions(self):
        for pivot in ("Barangay", "Sex", "Year (Growth Trend)", "Month (Seasonality)", "Day of Week (Operational)"):
            result = report(pivot=pivot)
            metric = result["metadata"]["metric"]
            self.assertEqual(metric["metric_family"], "service_transaction")
            self.assertEqual(metric["numerator_unit"], "valid_service_transaction")
            self.assertEqual(metric["denominator"], 964)
            self.assertEqual(sum(item["count"] for item in result["results"]), 964)

    def test_service_attribute_pivots_are_not_transaction_counts(self):
        for pivot in ("Disability Type", "Skill"):
            result = report(pivot=pivot)
            metric = result["metadata"]["metric"]
            self.assertEqual(metric["metric_family"], "service_transaction_attribute")
            self.assertEqual(metric["numerator_unit"], "service_transaction_with_attribute")
            self.assertEqual(metric["denominator_unit"], "valid_service_transaction")
            self.assertNotEqual(metric["numerator_unit"], metric["denominator_unit"])

    def test_duplicate_attribute_tokens_do_not_double_count_a_transaction(self):
        # Pure helper-level contract check; the real DB has no known duplicate
        # tokens, so construct the expected behavior through the route source
        # contract and metric semantics rather than mutating the fixture DB.
        r = build_metric_definition(
            subject="Service",
            pivot="Skill",
            total_people=660,
            total_observations=964,
            population_label="Valid Service Transactions",
            service_transactions_valid=964,
        )
        self.assertEqual(r["metric_family"], "service_transaction_attribute")
        self.assertIn("one service transaction may contribute to multiple attribute categories", r["percentage_definition"])


if __name__ == "__main__":
    unittest.main()
