import unittest
from api.analytics_calculations import calculate_percentage
from api.analytics_validation import validate_analytics_result


class AnalyticsChunk6ValidationTests(unittest.TestCase):
    def _meta(self, *, denominator, overlap=False, unit="unique_person"):
        return {
            "metric": {
                "metric_id": "test.metric",
                "denominator": denominator,
                "denominator_unit": unit,
                "category_count_type": "unique_person_with_attribute" if overlap else unit,
                "unit_of_analysis": unit,
                "overlap_allowed": overlap,
            }
        }

    def test_exclusive_categories_reconcile(self):
        results = [
            {"label": "A", "count": 4, "percentage": calculate_percentage(4, 10)},
            {"label": "B", "count": 6, "percentage": calculate_percentage(6, 10)},
        ]
        validation = validate_analytics_result(results, self._meta(denominator=10))
        self.assertTrue(validation["passed"])
        self.assertEqual(validation["status"], "Reconciled")

    def test_exclusive_categories_flag_unreconciled_total(self):
        results = [
            {"label": "A", "count": 4, "percentage": calculate_percentage(4, 10)},
            {"label": "B", "count": 5, "percentage": calculate_percentage(5, 10)},
        ]
        validation = validate_analytics_result(results, self._meta(denominator=10))
        self.assertFalse(validation["passed"])
        self.assertEqual(validation["status"], "Validation failed")

    def test_overlap_categories_reconcile_without_forcing_sum_to_denominator(self):
        results = [
            {"label": "Visual", "count": 7, "percentage": calculate_percentage(7, 10)},
            {"label": "Physical", "count": 6, "percentage": calculate_percentage(6, 10)},
        ]
        validation = validate_analytics_result(results, self._meta(denominator=10, overlap=True, unit="unique_person"))
        self.assertTrue(validation["passed"])
        self.assertEqual(validation["status"], "Reconciled with overlapping categories")

    def test_overlap_category_cannot_exceed_denominator(self):
        results = [
            {"label": "Visual", "count": 11, "percentage": calculate_percentage(11, 10)},
        ]
        validation = validate_analytics_result(results, self._meta(denominator=10, overlap=True))
        self.assertFalse(validation["passed"])

    def test_percentage_contract_mismatch_fails_validation(self):
        results = [{"label": "A", "count": 5, "percentage": 99.9}]
        validation = validate_analytics_result(results, self._meta(denominator=10))
        self.assertFalse(validation["passed"])
        self.assertIn("percentages", " ".join(validation["issues"]))


if __name__ == "__main__":
    unittest.main()

class AnalyticsChunk6RouteContractTests(unittest.TestCase):
    def _report(self, subject, pivot):
        from api.routes_analytics import generate_report
        return generate_report(
            subject=subject,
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
            pivot=pivot,
        )

    def test_people_report_exposes_backend_validation(self):
        report = self._report("Everyone", "Barangay")
        self.assertTrue(report["metadata"]["validation"]["passed"])
        self.assertEqual(report["metadata"]["validation"]["status"], "Reconciled")
        self.assertEqual(report["metadata"]["validation"]["denominator"], 781)

    def test_service_report_exposes_backend_validation(self):
        report = self._report("Service", "Barangay")
        self.assertTrue(report["metadata"]["validation"]["passed"])
        self.assertEqual(report["metadata"]["validation"]["status"], "Reconciled")
        self.assertEqual(report["metadata"]["validation"]["denominator"], 964)
