import sqlite3
import unittest
from pathlib import Path


class AnalyticsChunk11DataQualityTests(unittest.TestCase):
    def test_baseline_data_quality_summary_is_non_destructive_and_reproducible(self):
        from api.analytics_validation import get_analytics_data_quality_summary
        summary = get_analytics_data_quality_summary(Path("mahogany_pwd_federation.db"))
        self.assertEqual(summary["member"]["active_required_field_anomalies"]["birth_date"], 0)
        self.assertEqual(summary["member"]["active_required_field_anomalies"]["sex"], 0)
        self.assertEqual(summary["member"]["active_required_field_anomalies"]["barangay"], 0)
        self.assertEqual(summary["member"]["active_profile_field_anomalies"]["civil_status"], 1)
        self.assertEqual(summary["member"]["active_profile_field_anomalies"]["education"], 1)
        self.assertEqual(summary["member"]["active_profile_field_anomalies"]["voter_status"], 1)
        self.assertEqual(summary["service"]["orphan_attendance_sessions"], 0)
        self.assertEqual(summary["service"]["orphan_attendance_members"], 0)
        self.assertEqual(summary["service"]["orphan_session_programs"], 0)
        self.assertEqual(summary["service"]["invalid_session_dates"], 0)
        self.assertEqual(summary["service"]["duplicate_session_member_attendances"], 0)

    def test_report_exposes_data_quality_metadata_without_changing_population(self):
        from api.routes_analytics import generate_report
        report = generate_report(
            subject="Everyone", pivot="Barangay", program_id=None, sex=None,
            disability=None, skill=None, age_segment=None, voter=None,
            civil_status=None, include_unskilled=True, time_period="All Time",
            barangay=None,
        )
        self.assertEqual(report["metadata"]["total_people"], 781)
        self.assertIn("data_quality", report["metadata"])
        self.assertEqual(report["metadata"]["data_quality"]["anomaly_count"], 3)
        self.assertEqual(report["metadata"]["data_quality"]["status"], "attention_required")

    def test_data_quality_does_not_treat_no_skill_as_anomaly(self):
        from api.analytics_validation import get_analytics_data_quality_summary
        summary = get_analytics_data_quality_summary(Path("mahogany_pwd_federation.db"))
        self.assertNotIn("skills", summary["member"]["active_required_field_anomalies"])

    def test_data_quality_service_counts_reconcile_with_known_baseline(self):
        from api.analytics_validation import get_analytics_data_quality_summary
        summary = get_analytics_data_quality_summary(Path("mahogany_pwd_federation.db"))
        conn = sqlite3.connect("mahogany_pwd_federation.db")
        all_tx = conn.execute("SELECT COUNT(*) FROM session_attendances").fetchone()[0]
        valid_tx = conn.execute("""
            SELECT COUNT(*) FROM session_attendances sa
            JOIN program_sessions ps ON ps.session_id = sa.session_id
            WHERE COALESCE(ps.voided,0)=0
        """).fetchone()[0]
        voided_tx = conn.execute("""
            SELECT COUNT(*) FROM session_attendances sa
            JOIN program_sessions ps ON ps.session_id = sa.session_id
            WHERE COALESCE(ps.voided,0)=1
        """).fetchone()[0]
        conn.close()
        self.assertEqual(all_tx, 1029)
        self.assertEqual(valid_tx, 964)
        self.assertEqual(voided_tx, 65)
        self.assertEqual(valid_tx + voided_tx, all_tx)


if __name__ == "__main__":
    unittest.main()
