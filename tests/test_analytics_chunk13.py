from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / 'web/js/controllers/analytics.js').read_text(encoding='utf-8')
HTML = (ROOT / 'web/views/analytics.html').read_text(encoding='utf-8')


def test_generate_workflow_announces_population_grouping_and_validation():
    assert "Analysis updated. ${populationCount} people in the ${populationLabel}. Results grouped by ${pivot}." in JS
    assert "${validationLabel}.`" in JS
    assert "completeGenerateWorkflow('No matching records found for the current filters.')" in JS


def test_results_chart_is_not_an_independent_live_region():
    assert 'id="chart-canvas" aria-live="off"' in HTML
    assert 'id="table-canvas" aria-live="off"' in HTML


def test_results_heading_is_focus_target():
    assert 'id="analytics-results-heading" tabindex="-1"' in HTML
    assert "resultsHeading.focus();" in JS


def test_frontend_does_not_recreate_math_valid_or_percentage_denominator():
    forbidden = [
        'meta.is_overlap_view ? meta.total_observations : meta.total_people',
        'Math.sqrt((p * (1 - p)) / denominator)',
        'Math.round((count / denominator) * 1000) / 10',
        'Math.round((count / denominator) * 100) / 100',
        'Math.abs((sum / denominator) - 1)',
    ]
    for pattern in forbidden:
        assert pattern not in JS
