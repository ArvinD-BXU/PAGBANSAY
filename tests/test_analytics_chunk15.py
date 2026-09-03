import unittest

from api.analytics_calculations import (
    REQUIRED_METRIC_FIELDS,
    REQUIRED_UNCERTAINTY_FIELDS,
    SUPPORTED_PIVOTS_BY_SUBJECT,
    assert_metric_definition_contract,
    build_metric_definition,
    validate_metric_definition_contract,
    validate_supported_pivot,
)
from api.routes_analytics import generate_report, execute_drilldown
from fastapi import HTTPException


class AnalyticsChunk15ContractTests(unittest.TestCase):
    def test_every_supported_subject_pivot_has_a_complete_contract(self):
        for subject, pivots in SUPPORTED_PIVOTS_BY_SUBJECT.items():
            for pivot in sorted(pivots):
                with self.subTest(subject=subject, pivot=pivot):
                    metric = build_metric_definition(
                        subject=subject,
                        pivot=pivot,
                        total_people=10,
                        total_observations=12,
                        population_label="Test Population",
                        service_transactions_valid=12 if subject == "Service" else None,
                    )
                    self.assertEqual(validate_metric_definition_contract(metric), [])
                    self.assertEqual(set(metric), REQUIRED_METRIC_FIELDS)
                    self.assertEqual(set(metric["statistical_uncertainty"]), REQUIRED_UNCERTAINTY_FIELDS)
                    assert_metric_definition_contract(metric)

    def test_service_attribute_metrics_have_distinct_numerator_and_denominator_units(self):
        for pivot in ("Disability Type", "Skill"):
            metric = build_metric_definition(
                subject="Service",
                pivot=pivot,
                total_people=7,
                total_observations=12,
                population_label="Valid Service Transactions",
                service_transactions_valid=12,
            )
            self.assertEqual(metric["unit_of_analysis"], "valid_service_transaction")
            self.assertEqual(metric["numerator_unit"], "service_transaction_with_attribute")
            self.assertEqual(metric["denominator_unit"], "valid_service_transaction")
            self.assertTrue(metric["overlap_allowed"])

    def test_people_pivots_use_unique_people_as_denominator(self):
        for pivot in sorted(SUPPORTED_PIVOTS_BY_SUBJECT["Everyone"]):
            metric = build_metric_definition(
                subject="Everyone",
                pivot=pivot,
                total_people=10,
                total_observations=10,
                population_label="Active Member Population",
            )
            self.assertEqual(metric["denominator"], 10)
            self.assertEqual(metric["denominator_unit"], "unique_person")
            self.assertFalse(metric["historical_member_status_included"])

    def test_unsupported_subject_pivot_pairs_are_rejected(self):
        invalid_pairs = [
            ("Everyone", "Year (Growth Trend)"),
            ("Service", "Residence"),
            ("Unknown", "Barangay"),
        ]
        for subject, pivot in invalid_pairs:
            with self.subTest(subject=subject, pivot=pivot):
                with self.assertRaises(ValueError):
                    validate_supported_pivot(subject, pivot)

    def test_report_rejects_unsupported_subject_pivot(self):
        with self.assertRaises(HTTPException) as ctx:
            generate_report(
                subject="Everyone",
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
                pivot="Year (Growth Trend)",
            )
        self.assertEqual(ctx.exception.status_code, 422)

    def test_drilldown_rejects_unsupported_subject_pivot(self):
        with self.assertRaises(HTTPException) as ctx:
            execute_drilldown(
                drilldown_pivot="Year (Growth Trend)",
                drilldown_value="2026",
                subject="Everyone",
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
        self.assertEqual(ctx.exception.status_code, 422)

    def test_contract_validator_catches_missing_required_field(self):
        metric = build_metric_definition(
            subject="Everyone",
            pivot="Barangay",
            total_people=10,
            total_observations=10,
            population_label="Active Member Population",
        )
        metric.pop("percentage_definition")
        issues = validate_metric_definition_contract(metric)
        self.assertTrue(any("percentage_definition" in issue for issue in issues))


if __name__ == "__main__":
    unittest.main()
