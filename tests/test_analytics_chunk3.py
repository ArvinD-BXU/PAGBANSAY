import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ANALYTICS_JS = ROOT / 'web' / 'js' / 'controllers' / 'analytics.js'


class AnalyticsChunk3FrontendContractTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.source = ANALYTICS_JS.read_text(encoding='utf-8')

    def test_frontend_reads_authoritative_metric_contract(self):
        self.assertIn('function getMetricContract(meta)', self.source)
        self.assertIn('meta.metric', self.source)
        self.assertIn('metric.denominator', self.source)
        self.assertIn('metric.denominator_label', self.source)

    def test_frontend_does_not_choose_denominator_from_overlap_flag(self):
        self.assertNotIn('meta.is_overlap_view ? meta.total_observations : meta.total_people', self.source)
        self.assertNotIn('meta.is_overlap_view', self.source)

    def test_frontend_does_not_calculate_sampling_margin_of_error(self):
        banned = (
            'Math.sqrt((p * (1 - p)) / denominator)',
            'const moe = 1.96 * se * 100',
            'Margin of Error',
            'margin of error',
            'bar-moe',
        )
        for token in banned:
            self.assertNotIn(token, self.source, token)

    def test_frontend_does_not_manufacture_math_valid_verdict(self):
        self.assertNotIn('Math Valid', self.source)
        self.assertNotIn('meta.total_people + meta.excluded === meta.database_total', self.source)

    def test_frontend_uses_backend_percentage_when_present(self):
        self.assertIn('const percentage = Number(item?.percentage);', self.source)
        self.assertIn('function percentageFromMetric(item)', self.source)
        self.assertIn("throw new Error('Analytics result is missing an authoritative backend percentage.')", self.source)


if __name__ == '__main__':
    unittest.main()
