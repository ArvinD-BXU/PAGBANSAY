import unittest
from api.analytics_calculations import (
    CURRENT_OPERATIONAL_MEMBER_STATUSES,
    HISTORICAL_SERVICE_MEMBER_STATUSES,
    is_current_operational_member_status,
    is_historical_service_member_status,
)
from api.routes_analytics import generate_report
import database

class TestAnalyticsChunk17(unittest.TestCase):
    def test_current_population_is_active_only(self):
        self.assertEqual(CURRENT_OPERATIONAL_MEMBER_STATUSES, {"Active"})
        self.assertTrue(is_current_operational_member_status("Active"))
        for status in ("Inactive", "Deceased", "Transferred Residence", ""):
            self.assertFalse(is_current_operational_member_status(status))

    def test_historical_service_recognizes_legacy_and_lifecycle_statuses(self):
        expected = {"Active", "Inactive", "Deceased", "Transferred Residence"}
        self.assertEqual(HISTORICAL_SERVICE_MEMBER_STATUSES, expected)
        for status in expected:
            self.assertTrue(is_historical_service_member_status(status))

    def test_service_report_declares_status_independent_history_rule(self):
        response = generate_report(subject="Service", pivot="Barangay", time_period="All Time")
        scope = response["metadata"]["filter_semantics"]["historical_service_status_scope"]
        self.assertEqual(scope["recognized_statuses"], sorted(HISTORICAL_SERVICE_MEMBER_STATUSES))
        self.assertIn("current membership status", scope["rule"])

    def test_historical_status_set_is_explicit_and_non_destructive(self):
        self.assertEqual(
            HISTORICAL_SERVICE_MEMBER_STATUSES,
            {"Active", "Inactive", "Deceased", "Transferred Residence"},
        )
        # Historical service scope recognizes legacy/current states; it does not
        # imply that any member record should be rewritten or migrated here.
        self.assertFalse(is_current_operational_member_status("Inactive"))
        self.assertTrue(is_historical_service_member_status("Inactive"))


if __name__ == "__main__":
    unittest.main()
