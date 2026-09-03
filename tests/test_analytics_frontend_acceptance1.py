from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'web' / 'views' / 'analytics.html').read_text(encoding='utf-8')
JS = (ROOT / 'web' / 'js' / 'controllers' / 'analytics.js').read_text(encoding='utf-8')
CSS = (ROOT / 'web' / 'css' / 'analytics_chunk7.css').read_text(encoding='utf-8')


def test_analysis_area_uses_mutually_exclusive_native_radios():
    assert 'role="radiogroup"' in HTML
    assert 'type="radio" name="analytics-area" value="Everyone"' in HTML
    assert 'type="radio" name="analytics-area" value="Service"' in HTML
    assert 'aria-pressed="true"' not in HTML.split('<!-- FILTERS REGION', 1)[0]


def test_static_filter_region_is_not_a_keyboard_stop():
    assert 'id="analytics-sidecar" role="region" aria-labelledby="analytics-filters-heading" tabindex="0"' not in HTML


def test_drilldown_return_target_is_module_scoped():
    assert 'let drilldownReturnTarget = null;' in JS
    assert JS.count('let drilldownReturnTarget = null;') == 1
    assert 'function triggerDrillDown' in JS
    assert 'rememberDrilldownReturnTarget(returnTarget)' in JS
    assert 'rememberDrilldownReturnTarget(window.lastFocusedChartBar || null)' in JS


def test_frontend_does_not_reintroduce_legacy_statistical_inference():
    assert 'is_overlap_view ? meta.total_observations : meta.total_people' not in JS
    assert 'Math.sqrt((p * (1 - p)) / denominator)' not in JS
    assert 'Math Valid' not in JS


def test_filter_summary_and_results_use_human_metric_labels():
    assert 'View results</button>' in JS
    assert 'View ${unit} for' in JS


def test_radio_visual_state_is_keyboard_visible():
    assert '.analytics-mode-option>input:focus-visible+.analytics-mode-button' in CSS
    assert '.analytics-mode-option>input:checked+.analytics-mode-button' in CSS


def test_service_drilldown_groups_repeated_transactions_by_person():
    assert 'const byPerson = new Map();' in JS
    assert "metric.unit_of_analysis === 'valid_service_transaction'" in JS
    assert 'drilldown-result-table' in JS and 'Service transactions' in JS and 'Open member' in JS



def test_analytics_controller_has_no_duplicate_service_metric_declaration():
    assert JS.count("const isServiceMetric = metric.unit_of_analysis === 'valid_service_transaction';") == 1


def test_drilldown_focus_restoration_uses_stable_target_and_repositions_view():
    assert 'function rememberDrilldownReturnTarget(target)' in JS
    assert 'function restoreDrilldownReturnFocus()' in JS
    assert "target.scrollIntoView({ block: 'nearest', inline: 'nearest' });" in JS
    assert 'target.focus({ preventScroll: true });' in JS
    assert 'document.querySelector(stored.selector)' in JS

    def test_drilldown_search_binds_to_existing_form_id(self):
        root = Path(__file__).parents[1]
        html = (root / "web" / "views" / "analytics.html").read_text(encoding="utf-8")
        js = (root / "web" / "js" / "controllers" / "analytics.js").read_text(encoding="utf-8")
        self.assertIn('id="drilldown-search-row"', html)
        self.assertIn("document.getElementById('drilldown-search-row')", js)
        self.assertIn('event.preventDefault();', js)
