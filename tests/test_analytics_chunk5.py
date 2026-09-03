import unittest

from api.analytics_calculations import calculate_percentage
from api.routes_analytics import generate_report


class AnalyticsChunk5PercentageTests(unittest.TestCase):
    def test_percentage_uses_explicit_denominator(self):
        self.assertEqual(calculate_percentage(25, 100), 25.0)
        self.assertEqual(calculate_percentage(15, 40), 37.5)

    def test_zero_denominator_is_deterministic(self):
        self.assertEqual(calculate_percentage(0, 0), 0.0)

    def test_negative_percentage_inputs_are_rejected(self):
        with self.assertRaises(ValueError):
            calculate_percentage(-1, 10)
        with self.assertRaises(ValueError):
            calculate_percentage(1, -10)

    def test_backend_attaches_percentage_to_every_result(self):
        result = generate_report(
            subject="Everyone", pivot="Barangay", program_id=None, sex=None,
            disability=None, skill=None, age_segment=None, voter=None,
            civil_status=None, include_unskilled=True, time_period="All Time",
            barangay=None,
        )
        denominator = result["metadata"]["metric"]["denominator"]
        self.assertGreater(denominator, 0)
        self.assertTrue(result["results"])
        for item in result["results"]:
            self.assertIn("percentage", item)
            expected = calculate_percentage(item["count"], denominator)
            self.assertEqual(item["percentage"], expected)

    def test_service_percentages_use_valid_transaction_denominator(self):
        result = generate_report(
            subject="Service", pivot="Barangay", program_id=None, sex=None,
            disability=None, skill=None, age_segment=None, voter=None,
            civil_status=None, include_unskilled=True, time_period="All Time",
            barangay=None,
        )
        metric = result["metadata"]["metric"]
        self.assertEqual(metric["denominator"], 964)
        self.assertEqual(metric["denominator_unit"], "valid_service_transaction")
        for item in result["results"]:
            self.assertEqual(item["percentage"], calculate_percentage(item["count"], 964))

    def test_service_attribute_percentages_use_valid_transactions_not_assignments(self):
        result = generate_report(
            subject="Service", pivot="Disability Type", program_id=None, sex=None,
            disability=None, skill=None, age_segment=None, voter=None,
            civil_status=None, include_unskilled=True, time_period="All Time",
            barangay=None,
        )
        metric = result["metadata"]["metric"]
        self.assertEqual(metric["denominator"], 964)
        self.assertEqual(metric["numerator_unit"], "service_transaction_with_attribute")
        for item in result["results"]:
            self.assertEqual(item["percentage"], calculate_percentage(item["count"], 964))


if __name__ == "__main__":
    unittest.main()
