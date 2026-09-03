# Analytics Chunk 18 — Independent Reference Calculation Layer

## Status
**PASS**

## Objective
Introduce an independent, test-only Analytics reference/oracle that reads the SQLite database directly and computes expected results using only the Python standard library. The oracle intentionally does not import or reuse the production Analytics calculation helpers.

## What changed

- Added `tests/test_analytics_chunk18.py`.
- The reference calculator directly reads:
  - `members`
  - `session_attendances`
  - `program_sessions`
  - `programs`
- Implemented independent filtering and aggregation for representative People and Service Analytics cases.
- Covered:
  - People pivots
  - Service transaction pivots
  - Service Disability/Skill attribute metrics
  - Skill filtering with and without unrecorded skills
  - program filtering by ID
  - time-period filtering
  - sex/disability/skill filters
  - historical service participation across current member statuses
- Compared production `generate_report()` results against independently computed reference results for **23 representative cases**.

## Validation

Full regression suite:

- **90 tests passed**
- **1 skipped**

Chunk 18 reference tests:

- **2 tests passed**
- Production output matched the independent reference across all **23 cases**.

Python compilation:

- **PASS**

## Skipped test

One existing defensive Unknown-Age test remains skipped because the supplied database contains no malformed/missing birth-date record. This is a test-fixture limitation, not a detected Analytics failure.

## Database integrity anchors

The supplied database remained unchanged:

- Members: **1,022**
- Program sessions: **11**
- Attendance transactions: **1,029**
- Valid attendance transactions: **964**
- Voided-session transactions: **65**

## Why this matters

Prior tests largely validated production behavior using expected values and production-adjacent helpers. Chunk 18 adds an independent computational path, reducing the risk that tests merely confirm the production implementation against itself.

The reference layer is intentionally test-only. It is not part of the runtime application and does not alter the production Analytics calculation engine.

## Next recommended direction

Proceed to broader independent cross-product verification: combine more filter dimensions and pivots, compare production output to the reference oracle, and add targeted mutation tests for failure modes that should be detected by the reconciliation layer.
