# Analytics Chunk 1 — Execution Report

## Status
**COMPLETE — PASS**

## Scope
Chunk 1: Canonical Definitions and Metric Contract Hardening.

No database schema changes were made.
No frontend files were changed.
No FastAPI route behavior was intentionally rewritten in this chunk.

## Implemented

- Added stable `metric_id` values for Analytics metrics.
- Added explicit `subject` metadata.
- Added `numerator_unit` and `denominator_unit`.
- Added `aggregation_type`.
- Added `count_scope`.
- Added `category_count_type`.
- Added `overlap_scope`.
- Added `validity_rule`.
- Kept `historical_member_status_included` explicit.
- Kept statistical uncertainty metadata explicit and disabled for the observed administrative-record metrics.
- Distinguished ordinary Service pivots from Service multi-value attribute pivots.
- Ordinary Service pivots now declare `overlap_allowed = false` because repeated service records are not the same thing as category overlap.
- Service Disability/Skill metrics explicitly describe their numerator as attribute assignments while retaining valid service transactions as the denominator.
- Preserved the existing compatibility metadata fields for the frozen frontend.

## Why this matters

The backend now has enough semantic metadata to tell the frontend what a number means instead of requiring JavaScript to infer meaning from pivot type.

This is intentionally a contract-hardening step. It does **not** yet remove the legacy frontend denominator/Margin-of-Error logic; those are addressed in later chunks.

## Validation

Command:

`PYTHONPATH=. PYTHONWARNINGS=error::ResourceWarning pytest -q tests/test_analytics_chunk1.py tests/test_analytics_chunk2.py`

Result:

**13 passed in 0.30s**

## Database baseline preserved

- Total member records: **1,022**
- Active: **781**
- Inactive: **236**
- Deceased: **5**
- Transferred Residence: **0**
- Total attendance transactions: **1,029**
- Valid service transactions: **964**
- Voided-session transactions: **65**
- Unique people with valid service history: **660**

## Acceptance decision

**Chunk 1 is accepted as complete.**

The project is ready to proceed to Chunk 2: Separate People, Transactions, and Attribute Assignments.
