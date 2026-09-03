# Analytics Chunk 5 — Percentage Engine Hardening

## Status
**PASS — implemented and regression-tested.**

## Objective
Make percentage computation a backend-owned, deterministic part of the Analytics metric contract. The frontend must present the percentage supplied by the backend and must never recompute it from `count`, `denominator`, pivot type, or overlap flags.

## Changes

### Backend
- Added `calculate_percentage(numerator, denominator)` as the single percentage primitive.
- Rejects negative numerator/denominator inputs.
- Returns deterministic `0.0` for a zero denominator.
- `add_percentages()` now delegates to the canonical percentage function for every result row.
- Existing metric contracts continue to provide explicit denominator semantics.

### Frontend
- Removed the compatibility fallback that recomputed `count / denominator * 100`.
- `percentageFromMetric()` now accepts only the backend result item and requires `item.percentage` to be finite.
- If a result lacks an authoritative backend percentage, the frontend fails explicitly instead of silently inventing one.
- Chart, insight text, and table all consume the same backend percentage value.

### Tests
- Updated the prior frontend contract test to require the new no-fallback behavior.
- Added tests for the canonical percentage function, zero denominators, negative inputs, member percentages, service transaction percentages, and service attribute-assignment percentages.

## Validation

Full Analytics test suite:

**32 tests passed**

JavaScript syntax validation:

**PASS (`node --check`)**

Stale frontend percentage inference search:

**No matches found** for:
- `count / denominator`
- `is_overlap_view`
- frontend `Math.sqrt(...)` sampling-MOE calculation
- frontend Margin of Error wording
- frontend denominator selection based on legacy totals

## Scope Safety
- No database schema changes.
- No changes to unrelated application modules.
- No UI redesign.
- No change to member-status semantics.
- No change to service-history retention.

## Interpretation
This chunk establishes a critical boundary:

> **Backend owns the statistic; frontend owns presentation.**

The next chunks can now safely harden reconciliation/validation because percentage display is no longer another source of statistical interpretation.
