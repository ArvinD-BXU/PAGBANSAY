# Analytics Acceptance 1 — Drill-down Search Bug Fix

## Finding
The drill-down search form existed in `web/views/analytics.html` as:

`id="drilldown-search-row"`

but `web/js/controllers/analytics.js` attempted to bind the submit handler to:

`id="drilldown-search-form"`

That element did not exist. As a result, `preventDefault()` was never registered on the form. Pressing Enter performed the browser's normal form submission/default navigation behavior, which in the running app resulted in leaving Analytics and returning to Registration.

## Fix
The JavaScript now binds the submit handler to the actual form ID:

`document.getElementById('drilldown-search-row')`

The existing `event.preventDefault()` therefore runs when the user presses Enter or activates Search.

## Behavior preserved
- Search remains scoped to the current drill-down dataset.
- Search is applied only on Enter/Search, not per keystroke.
- Matching remains across first name, last name, full name, and barangay.
- Client-side filtering is used after the initial drill-down data load.
- Existing accessible result-count messaging remains in place.

## Verification
- JavaScript syntax check: PASS
- Full Analytics regression suite: 125 passed, 1 skipped, 263 subtests passed.
- Added regression coverage confirming the JS binds to the form ID that actually exists in the HTML and that submit calls `preventDefault()`.

## Scope
No database changes. No unrelated modules changed.
