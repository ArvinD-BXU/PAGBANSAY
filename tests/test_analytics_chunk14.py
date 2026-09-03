from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
JS = (ROOT / 'web/js/controllers/analytics.js').read_text(encoding='utf-8')
HTML = (ROOT / 'web/views/analytics.html').read_text(encoding='utf-8')


def test_results_status_region_is_atomic_and_chart_has_context():
    assert 'id="analytics-status" role="status" aria-live="polite" aria-atomic="true"' in HTML
    assert 'id="chart-canvas" aria-live="off" aria-busy="false" role="group"' in HTML
    assert 'id="chart-canvas"' in HTML
    assert 'aria-describedby="chart-subtitle chart-insight-line analytics-visual-description"' in HTML


def test_drilldown_has_programmatic_description_and_focus_return():
    assert 'aria-describedby="drilldown-summary"' in HTML
    assert 'aria-labelledby="drilldown-title" aria-describedby="drilldown-summary"' in HTML
    assert 'drilldownReturnTarget' in JS
    assert 'stored.element.isConnected' in JS
    assert 'stored.selector ? document.querySelector(stored.selector) : null' in JS


def test_drilldown_dialog_has_keyboard_focus_cycle_and_initial_focus():
    assert "dialog.addEventListener('keydown'" in JS
    assert "event.key !== 'Tab'" in JS
    assert 'closeBtn.focus()' in JS


def test_empty_drilldown_message_is_human_friendly():
    assert 'No matching records found in this category.' in JS
