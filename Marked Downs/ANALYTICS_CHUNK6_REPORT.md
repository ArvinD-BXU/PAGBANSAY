# Analytics Chunk 6 — Backend Reconciliation Authority

## Objective
Make reconciliation/validation an authoritative backend concern so the frontend presents validation status instead of independently deciding whether an Analytics result is valid.

## Changes

### 1. Added result-level validation
`api/analytics_validation.py` now exposes `validate_analytics_result(results, metadata)`.

It checks:
- non-negative integer category counts;
- percentage values against the declared denominator contract;
- non-negative denominator;
- exact category reconciliation for mutually exclusive metrics;
- per-category bounds for overlapping metrics;
- validation issues as structured data rather than UI-derived assumptions.

### 2. Added authoritative validation to `/api/analytics/report`
`api/routes_analytics.py` now runs the completed result through the validator after backend percentage calculation and returns:

`metadata.validation = { status, passed, metric_id, unit_of_analysis, category_count_type, denominator, checks, issues }`

### 3. Preserved the unit-of-analysis model
Validation does not force overlapping categories to sum to the denominator. This is intentional for Disability/Skill-style attribute metrics.

### 4. Added regression tests
New tests cover:
- exclusive categories that reconcile;
- exclusive categories that fail reconciliation;
- overlap categories that legitimately exceed the sum expectation;
- overlap categories that exceed the denominator and therefore fail;
- percentage/denominator contract mismatch;
- actual People and Service report routes returning backend validation metadata.

## Validation

`PYTHONPATH=. pytest -q tests --disable-warnings`

**39 passed**

Python compilation checks for modified backend modules passed.

## Database baseline remains unchanged

- Members: 1,022
- Active: 781
- Inactive: 236
- Deceased: 5
- Transferred Residence: 0
- Total attendance transactions: 1,029
- Valid service transactions: 964
- Voided-session transactions: 65
- Unique people with valid service history: 660

## Scope discipline

Not changed:
- database schema;
- member status data;
- Archive/Void records;
- unrelated application modules;
- Analytics UI design.

## Acceptance status

**Chunk 6: PASS / APPROVED for progression.**

The next work should focus on the remaining high-priority semantic controls, particularly precise overlap semantics, service drill-down consistency, and age/parameter edge cases.
