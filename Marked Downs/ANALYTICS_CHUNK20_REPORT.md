# Analytics Chunk 20 — Production Hardening and Release-Safety Controls

## Status
**PASS**

## Objective
Harden the Analytics API boundary and release traceability after the statistical calculation and independent-verification work completed in Chunks 0–19.

This chunk intentionally does **not** redesign the Analytics UI, change the database schema, or alter source records.

## Changes implemented

### 1. Analytics contract/version identifiers
The authoritative Analytics metadata now exposes stable version identifiers:

- `analytics_contract_version = 1.0`
- `analytics_calculation_version = 1.0`

These are deterministic identifiers, not timestamps, so they do not make repeated identical reports nondeterministic.

### 2. FastAPI boundary validation hardening
Analytics report/drill-down query parameters now have explicit bounds where appropriate:

- positive `program_id` (`>= 1`);
- bounded subject, pivot, and filter string lengths;
- bounded `time_period` length;
- bounded drill-down values.

This keeps malformed or excessively large input at the API boundary instead of allowing it to enter the calculation layer.

### 3. Fail-closed Analytics subject/pivot handling
Unsupported subjects and pivots continue to be rejected rather than silently falling back to a different analytical interpretation.

### 4. Resource-safety cleanup
The status-effective-date regression tests were using SQLite's transaction context manager without explicitly closing connections. Those connections are now wrapped with `contextlib.closing`, eliminating the ResourceWarning under strict testing.

This was corrected because release hardening should leave the test/verification environment resource-clean as well.

## Validation

Strict full-suite command:

```text
python -m pytest -q -W error::ResourceWarning
```

Result:

> **106 passed, 1 skipped, 236 subtests passed**

Python compilation:

> **PASS**

No ResourceWarnings remain under the strict suite.

## Remaining skipped test

One test remains skipped: the defensive malformed/unknown-age drill-down case.

Reason: the supplied database contains no record with a missing/invalid birth date suitable for exercising that branch. This remains a test-fixture limitation, not a detected production failure.

## Scope safety

This chunk did **not**:

- alter member/service source data;
- add or remove database columns;
- migrate legacy member statuses;
- redesign the Analytics UI;
- modify unrelated application modules.

## Release-readiness interpretation

The completion of Chunk 20 means the Analytics calculation subsystem now has:

1. explicit statistical contracts;
2. separated units of analysis;
3. backend-owned percentages;
4. backend reconciliation;
5. controlled service validity rules;
6. member-lifecycle semantics;
7. data-quality detection;
8. accessibility-aware frontend contracts;
9. independent reference calculations;
10. broad cross-combination verification;
11. API-boundary hardening; and
12. deterministic calculation/version traceability.

This does **not** by itself establish legal, regulatory, or formal statistical certification. It establishes a significantly stronger technical and methodological basis for such review.

## Next phase

The next work is the **Analytics frontend reconstruction and end-to-end integration**:

- information architecture;
- visual hierarchy and SaaS-inspired polish;
- accessible filter workflow;
- result presentation;
- chart/table composition;
- drill-down UX;
- methodology/data-quality surfaces;
- responsive behavior;
- final NVDA/keyboard verification;
- end-to-end validation against the hardened backend contract.
