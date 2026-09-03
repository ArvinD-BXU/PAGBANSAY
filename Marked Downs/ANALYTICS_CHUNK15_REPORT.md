# Analytics Chunk 15 — Metric Completeness & Vocabulary Hardening

## Status
PASS

## Objective
Make the backend Analytics metric vocabulary explicit and exhaustive so every subject/pivot combination has a defined statistical contract, and reject unsupported combinations instead of allowing ambiguous fallback behavior.

## Implemented
- Added explicit supported-pivot registries for People (`Everyone`) and Service subjects.
- Added `validate_supported_pivot()` and fail-fast validation in both report and drill-down routes.
- Added required metric-contract field validation, including statistical-uncertainty structure.
- Preserved `Education` as a backward-compatible alias alongside `Education Level`.
- Prevented unsupported People + time-series pivot requests from silently collapsing into an `Unknown` category.
- Prevented unsupported subject/pivot pairs from being processed as if they had defined statistical meaning.
- Added regression coverage for every supported subject/pivot contract.

## Why this matters
Before this chunk, an unsupported pivot could enter the calculation path and fall through to generic behavior. For example, a Service-only time pivot submitted in People mode could be represented as a meaningless single `Unknown` category. That is dangerous because the arithmetic could look valid while the metric has no approved interpretation.

The backend now follows the rule:

> If a subject/pivot combination has no defined statistical meaning, reject it rather than manufacture a result.

## Validation
- Full Analytics suite: **86 passed, 1 skipped**
- Property/subtest count: **57 passed**
- Python compilation: **PASS**
- One skipped test remains the synthetic Unknown-Age drill-down case because the supplied database contains no malformed/missing-age record.

## Database
No schema changes.
No source records modified.

## Scope
Analytics calculation contract, route parameter validation, and tests only. No unrelated application modules were intentionally changed.

## Next Recommended Work
Proceed to the next integrity hardening chunk only after this checkpoint is retained. The next priority is to strengthen the handling and reconciliation of member-status population semantics without changing the physical database schema.
