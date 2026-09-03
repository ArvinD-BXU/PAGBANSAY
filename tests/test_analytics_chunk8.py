import unittest
from datetime import date, timedelta


class AnalyticsChunk8FilterSemanticTests(unittest.TestCase):
    def test_unknown_age_does_not_match_any_known_age_segment(self):
        from api.routes_analytics import _matches_age_segment
        for segment in (
            "Foundational (0-5)",
            "School-Age (6-17)",
            "Workforce (18-59)",
            "Seniors (60+)",
        ):
            self.assertFalse(_matches_age_segment(-1, segment))

    def test_age_boundaries_are_explicit(self):
        from api.routes_analytics import _matches_age_segment
        expected = {
            0: "Foundational",
            5: "Foundational",
            6: "School-Age",
            17: "School-Age",
            18: "Workforce",
            59: "Workforce",
            60: "Seniors",
        }
        for age, label in expected.items():
            self.assertTrue(_matches_age_segment(age, label))
        self.assertFalse(_matches_age_segment(5, "School-Age"))
        self.assertFalse(_matches_age_segment(17, "Workforce"))
        self.assertFalse(_matches_age_segment(59, "Seniors"))

    def test_unknown_workforce_segment_is_not_mislabeled_as_minor(self):
        from api.routes_analytics import _get_workforce_segment
        self.assertEqual(_get_workforce_segment(-1), "Unknown Age")
        self.assertEqual(_get_workforce_segment(14), "Minors (0-14)")
        self.assertEqual(_get_workforce_segment(15), "Young Workforce (15-24)")
        self.assertEqual(_get_workforce_segment(24), "Young Workforce (15-24)")
        self.assertEqual(_get_workforce_segment(25), "Established Workforce (25-59)")
        self.assertEqual(_get_workforce_segment(59), "Established Workforce (25-59)")
        self.assertEqual(_get_workforce_segment(60), "Retirees (60+)")

    def test_service_or_people_skill_matching_uses_complete_token(self):
        from api.analytics_calculations import has_multi_value
        self.assertTrue(has_multi_value("Welding, Carpentry", "Welding"))
        self.assertFalse(has_multi_value("Welding, Carpentry", "Weld"))
        self.assertFalse(has_multi_value("Welding", ""))


if __name__ == "__main__":
    unittest.main()

# Database-backed filter combination checks are kept in a separate class so
# they guard the full route semantics, not only helper functions.
class AnalyticsChunk8DatabaseFilterTests(unittest.TestCase):
    def _report(self, **kwargs):
        from api.routes_analytics import generate_report
        defaults = dict(
            subject="Everyone", pivot="Barangay", program_id=None, sex=None,
            disability=None, skill=None, age_segment=None, voter=None,
            civil_status=None, include_unskilled=True, time_period="All Time",
            barangay=None,
        )
        defaults.update(kwargs)
        return generate_report(**defaults)

    def test_selected_skill_excludes_unrecorded_when_disabled(self):
        r = self._report(subject="Everyone", pivot="Skill", skill="Welding (Arc/Gas/Technician)", include_unskilled=False)
        self.assertEqual(r["metadata"]["total_people"], 102)
        labels = {item["label"]: item["count"] for item in r["results"]}
        self.assertNotIn("No Skills Recorded", labels)
        self.assertIn("Welding (Arc/Gas/Technician)", labels)
        self.assertEqual(r["metadata"]["total_people"], 102)

    def test_selected_skill_includes_unrecorded_only_when_enabled(self):
        r = self._report(subject="Everyone", pivot="Skill", skill="Welding (Arc/Gas/Technician)", include_unskilled=True)
        self.assertEqual(r["metadata"]["total_people"], 110)
        labels = {item["label"]: item["count"] for item in r["results"]}
        self.assertEqual(labels.get("No Skills Recorded"), 8)
        self.assertEqual(labels.get("Welding (Arc/Gas/Technician)"), 102)
        self.assertEqual(r["metadata"]["total_people"], 110)

    def test_combined_filters_apply_as_intersection(self):
        r = self._report(subject="Everyone", pivot="Sex", sex="Male", barangay="Mahogany")
        total = sum(item["count"] for item in r["results"])
        self.assertEqual(total, r["metadata"]["total_people"])
        self.assertEqual(r["metadata"]["metric"]["denominator"], r["metadata"]["total_people"])

    def test_senior_filter_uses_inclusive_60_plus_boundary(self):
        r = self._report(subject="Everyone", pivot="Age Segments (Strict)", age_segment="Senior Citizens (60+)")
        self.assertEqual(r["metadata"]["metric"]["denominator"], r["metadata"]["total_people"])
        self.assertEqual(sum(item["count"] for item in r["results"]), r["metadata"]["total_people"])
        self.assertTrue(all("Seniors" in item["label"] for item in r["results"]))

    def test_unknown_workforce_drilldown_uses_same_label_as_report(self):
        from api.routes_analytics import execute_drilldown
        report = self._report(subject="Everyone", pivot="Workforce Segments (PSA)")
        unknown = next((x for x in report["results"] if x["label"] == "Unknown Age"), None)
        if unknown is None:
            self.skipTest("Current database has no unknown age records")
        drill = execute_drilldown(
            drilldown_pivot="Workforce Segments (PSA)",
            drilldown_value="Unknown Age",
            subject="Everyone",
            program_id=None, sex=None, disability=None, skill=None,
            age_segment=None, voter=None, civil_status=None,
            include_unskilled="true", time_period="All Time", barangay=None,
        )
        self.assertEqual(drill["count"], unknown["count"])
