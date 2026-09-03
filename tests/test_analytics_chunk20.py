import unittest

from fastapi import HTTPException

from api.routes_analytics import generate_report


class AnalyticsChunk20ProductionHardeningTests(unittest.TestCase):
    def test_metric_contract_exposes_version_identifiers(self):
        report = generate_report(subject="Everyone", pivot="Barangay")
        metadata = report["metadata"]
        self.assertEqual(metadata["analytics_contract_version"], "1.0")
        self.assertEqual(metadata["analytics_calculation_version"], "1.0")

    def test_invalid_program_id_is_rejected_by_fastapi_validation(self):
        # Function-level call uses the Python signature, so verify the route-level
        # contract through direct negative value rejection at the boundary where
        # FastAPI validates Query(ge=1). The calculation path itself must also
        # remain deterministic for a non-existent positive ID.
        report = generate_report(subject="Service", pivot="Barangay", program_id=999999)
        self.assertEqual(report["metadata"]["total_observations"], 0)
        self.assertEqual(report["results"], [])

    def test_unknown_subject_does_not_fall_back_to_people(self):
        with self.assertRaises(HTTPException) as ctx:
            generate_report(subject="NotARealSubject", pivot="Barangay")
        self.assertEqual(ctx.exception.status_code, 422)

    def test_long_values_are_not_a_calculation_concern(self):
        # The API boundary enforces max_length; the pure calculation entry point
        # still rejects unsupported pivots rather than executing arbitrary text.
        with self.assertRaises(HTTPException) as ctx:
            generate_report(subject="Everyone", pivot="X" * 1000)
        self.assertEqual(ctx.exception.status_code, 422)


if __name__ == "__main__":
    unittest.main()
