import unittest
from pathlib import Path


class AnalyticsChunk9ParameterIntegrityTests(unittest.TestCase):
    def _report(self, **kwargs):
        from api.routes_analytics import generate_report
        defaults = dict(
            subject="Service", program_id=None, sex=None, disability=None, skill=None,
            age_segment=None, voter=None, civil_status=None, include_unskilled=True,
            time_period="All Time", barangay=None, pivot="Barangay",
        )
        defaults.update(kwargs)
        return generate_report(**defaults)

    def test_service_program_filter_uses_stable_program_id(self):
        report = self._report(program_id=21, pivot="Barangay")
        self.assertEqual(report["metadata"]["total_observations"], 586)
        self.assertEqual(report["metadata"]["total_people"], 555)
        self.assertEqual(report["metadata"]["metric"]["denominator"], 586)

    def test_invalid_program_id_does_not_fall_back_to_program_name(self):
        report = self._report(program_id=9999, pivot="Barangay")
        self.assertEqual(report["metadata"]["total_observations"], 0)
        self.assertEqual(report["metadata"]["total_people"], 0)
        self.assertEqual(report["results"], [])

    def test_this_year_and_last_year_use_service_date_strictly(self):
        this_year = self._report(time_period="This Year", pivot="Year (Growth Trend)")
        last_year = self._report(time_period="Last Year", pivot="Year (Growth Trend)")
        self.assertEqual(this_year["metadata"]["total_observations"], 916)
        self.assertEqual(last_year["metadata"]["total_observations"], 48)
        self.assertEqual(this_year["results"][0]["label"], "2026")
        self.assertEqual(last_year["results"][0]["label"], "2025")

    def test_unsupported_time_period_does_not_silently_return_all_records(self):
        report = self._report(time_period="Not A Real Period", pivot="Barangay")
        self.assertEqual(report["metadata"]["total_observations"], 0)
        self.assertEqual(report["results"], [])

    def test_program_filter_is_consistent_between_report_and_drilldown(self):
        from api.routes_analytics import execute_drilldown
        report = self._report(program_id=21, pivot="Barangay")
        top = report["results"][0]
        drill = execute_drilldown(
            drilldown_pivot="Barangay",
            drilldown_value=top["label"],
            subject="Service",
            program_id=21,
            sex=None, disability=None, skill=None, age_segment=None,
            voter=None, civil_status=None, include_unskilled="true",
            time_period="All Time", barangay=None,
        )
        self.assertEqual(drill["metric"]["count"], top["count"])


class AnalyticsChunk9FrontendParameterContractTests(unittest.TestCase):
    def test_program_dropdown_uses_program_id_as_option_value(self):
        text = Path("web/js/controllers/analytics.js").read_text(encoding="utf-8")
        self.assertIn('const id = p.program_id ?? p[0];', text)
        self.assertIn('return `<option value="${id}">${name}</option>`;', text)
        self.assertNotIn('Use program NAME as value', text)


if __name__ == "__main__":
    unittest.main()
