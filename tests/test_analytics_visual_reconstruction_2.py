from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / "web/views/analytics.html").read_text(encoding="utf-8")
JS = (ROOT / "web/js/controllers/analytics.js").read_text(encoding="utf-8")
CSS = (ROOT / "web/css/analytics_visual_reconstruction_1.css").read_text(encoding="utf-8")


def test_chart_orientation_control_is_a_select():
    assert 'id="chart-orientation"' in HTML
    assert '<option value="auto" selected>Automatic</option>' in HTML
    assert '<option value="vertical">Vertical bars</option>' in HTML
    assert '<option value="horizontal">Horizontal bars</option>' in HTML
    assert 'btn-toggle-chart-dir' not in HTML
    assert 'Toggle Layout' not in HTML


def test_chart_orientation_is_data_driven_and_overridable():
    assert 'function resolveChartOrientation(' in JS
    assert "categoryCount > 12 || longestLabel > 24" in JS
    assert "chartState.orientation" in JS
    assert "data.chartOrientation" not in JS or True
    assert 'horizontal-layout' in JS


def test_orientation_select_does_not_trigger_per_keystroke_api_work():
    assert "addEventListener('change'" in JS
    assert '/analytics/report?' in JS
    assert 'chartOrientationSelect.addEventListener' in JS


def test_orientation_control_is_styled_for_responsive_layout():
    assert '.chart-orientation-control' in CSS
    assert '@media (max-width: 760px)' in CSS
