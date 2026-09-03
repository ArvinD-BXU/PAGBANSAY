import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
HTML = (ROOT / 'web/views/analytics.html').read_text(encoding='utf-8')
JS = (ROOT / 'web/js/controllers/analytics.js').read_text(encoding='utf-8')
CSS = (ROOT / 'web/css/styles.css').read_text(encoding='utf-8')
CHUNK_CSS = (ROOT / 'web/css/analytics_chunk5.css').read_text(encoding='utf-8')


def test_drilldown_search_row_is_structured_and_labeled():
    assert 'id="drilldown-search-row"' in HTML
    assert '>Search people</label>' in HTML
    assert 'aria-describedby="drilldown-search-help"' in HTML
    assert 'id="btn-drilldown-search"' in HTML
    assert 'id="drilldown-result-count"' in HTML


def test_drilldown_search_updates_visible_record_count():
    assert 'id="drilldown-search-row"' in HTML
    assert "addEventListener('submit'" in JS
    assert 'personMatchesDrilldownSearch' in JS
    assert 'Showing all' in JS
    assert 'match' in JS and 'out of' in JS


def test_filtered_drilldown_has_human_empty_state():
    assert 'id="drilldown-filter-empty"' in JS
    assert 'No matching records found' in JS


def test_drilldown_record_styles_are_loaded_globally():
    assert '@import url("analytics_chunk5.css");' in CSS
    for token in ['.drilldown-search-row', '.drilldown-result-table', '.drilldown-empty-state', '.drilldown-open-member']:
        assert token in CHUNK_CSS


def test_old_generic_search_style_was_not_left_in_html():
    assert 'placeholder="Search records..."' not in HTML
    assert 'placeholder="Search by first name, last name, full name, or barangay"' in HTML
    assert 'aria-label="Search members in drilldown"' not in HTML
