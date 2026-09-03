import sqlite3
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from api.main import app

DB = Path("mahogany_pwd_federation.db")


class AnalyticsAcceptance2Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.client = TestClient(app)

    def test_service_grouping_uses_member_snapshot_for_civil_status(self):
        response = self.client.get("/api/analytics/report", params={"subject": "Service", "pivot": "Civil Status"})
        self.assertEqual(response.status_code, 200)
        labels = [item["label"] for item in response.json()["results"]]
        self.assertIn("Single", labels)
        self.assertNotEqual(labels, ["Unknown"])

    def test_service_grouping_uses_member_snapshot_for_education(self):
        response = self.client.get("/api/analytics/report", params={"subject": "Service", "pivot": "Education Level"})
        self.assertEqual(response.status_code, 200)
        labels = [item["label"] for item in response.json()["results"]]
        self.assertIn("College Graduate", labels)
        self.assertNotEqual(labels, ["Unknown"])

    def test_service_grouping_uses_member_snapshot_for_voter_status(self):
        response = self.client.get("/api/analytics/report", params={"subject": "Service", "pivot": "Voter Status"})
        self.assertEqual(response.status_code, 200)
        labels = [item["label"] for item in response.json()["results"]]
        self.assertIn("Registered Voter", labels)
        self.assertNotEqual(labels, ["Unknown"])

    def test_service_civil_status_filter_is_not_forced_to_unknown(self):
        response = self.client.get("/api/analytics/report", params={"subject": "Service", "pivot": "Barangay", "civil_status": "Married"})
        self.assertEqual(response.status_code, 200)
        self.assertGreater(response.json()["metadata"]["total_people"], 0)

    def test_drilldown_endpoint_returns_learning_disability_records(self):
        response = self.client.get("/api/analytics/drilldown", params={
            "subject": "Service",
            "drilldown_pivot": "Disability Type",
            "drilldown_value": "Learning Disability",
        })
        self.assertEqual(response.status_code, 200)
        payload = response.json()
        self.assertGreater(payload["count"], 0)
        self.assertGreater(payload["people_count"], 0)
        self.assertEqual(len(payload["members"]), payload["count"])


if __name__ == "__main__":
    unittest.main()
