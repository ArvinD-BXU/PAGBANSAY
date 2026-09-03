# Analytics Acceptance 1 — Drill-down Search Remediation

## Scope
Implemented the agreed drill-down search behavior without changing the database schema or unrelated application modules.

## Behavior
- Search is scoped exclusively to the currently opened drill-down dataset.
- Search is explicit: typing does not rebuild/filter the table; pressing Enter or activating the Search button applies the query.
- Matching is performed against first name, last name, full name, and barangay.
- Matching is case-insensitive and normalizes Unicode/whitespace for predictable comparisons.
- Results are rendered as an accessible table and sorted alphabetically by person name.
- Service drill-downs retain repeated service activity as a per-person transaction count.
- The result count is announced after search, e.g. “8 people match “Santos” out of 200 people in this result.”
- Clearing the search (Escape from the search field or submitting an empty query) restores the full drill-down dataset.
- No API request is made per keystroke; the existing drill-down dataset is filtered in memory.

## Accessibility
- Native form submission provides an Enter-key path and a visible Search button for mouse/keyboard users.
- The search help text describes the searchable fields and scope.
- The result count remains a polite live region.
- The table remains the primary browse surface for NVDA and sighted users.

## Verification
- JavaScript syntax check: PASS (`node --check`)
- Full Analytics test suite: **125 passed, 1 skipped, 263 subtests passed**
- The skipped test remains the defensive malformed/unknown-age case; the supplied database does not contain such a record.

## Non-goals
- No database schema changes.
- No server-side search endpoint.
- No fuzzy matching.
- No redesign of the overall Analytics visual language.
