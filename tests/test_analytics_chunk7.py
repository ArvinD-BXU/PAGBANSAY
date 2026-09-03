import unittest


class AnalyticsChunk7DrilldownTests(unittest.TestCase):
    def _drill(self, pivot, value, subject="Service"):
        from api.routes_analytics import execute_drilldown
        return execute_drilldown(
            drilldown_pivot=pivot,
            drilldown_value=value,
            subject=subject,
            program_id=None,
            sex=None,
            disability=None,
            skill=None,
            age_segment=None,
            voter=None,
            civil_status=None,
            include_unskilled="true",
            time_period="All Time",
            barangay=None,
        )

    def test_service_transaction_drilldown_preserves_repeated_transactions(self):
        report = self._drill("Barangay", "Agusan del Norte")
        self.assertIn("metric", report)
        self.assertEqual(report["metric"]["unit_of_analysis"], "valid_service_transaction")
        self.assertEqual(report["metric"]["category_count_type"], "service_transaction")
        self.assertEqual(report["metric"]["count"], report["count"])
        self.assertLessEqual(report["people_count"], report["count"])

    def test_service_attribute_drilldown_exposes_assignment_semantics(self):
        report = self._drill("Disability Type", "Visual Impairment")
        metric = report["metric"]
        self.assertEqual(metric["unit_of_analysis"], "valid_service_transaction")
        self.assertEqual(metric["category_count_type"], "service_transaction_with_attribute")
        self.assertTrue(metric["overlap_allowed"])
        self.assertEqual(metric["count"], report["count"])
        self.assertLessEqual(report["people_count"], report["count"])

    def test_people_attribute_drilldown_is_unique_person(self):
        report = self._drill("Disability Type", "Visual Impairment", subject="Everyone")
        metric = report["metric"]
        self.assertEqual(metric["unit_of_analysis"], "unique_person")
        self.assertEqual(metric["category_count_type"], "unique_person_with_attribute")
        self.assertEqual(metric["count"], report["count"])
        self.assertEqual(metric["unique_people_count"], report["count"])

    def test_skill_no_skills_recorded_drilldown_uses_report_label(self):
        from api.routes_analytics import execute_drilldown
        response = execute_drilldown(
            drilldown_pivot="Skill",
            drilldown_value="No Skills Recorded",
            subject="Everyone",
            program_id=None,
            sex=None, disability=None, skill=None, age_segment=None, voter=None,
            civil_status=None, include_unskilled="true", time_period="All Time", barangay=None,
        )
        self.assertGreater(response["count"], 0)
        self.assertEqual(response["metric"]["count_label"], "people with this attribute")


if __name__ == "__main__":
    unittest.main()
