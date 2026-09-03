# Analytics Chunk 4 — Service Metric Families

## Status
**COMPLETE — PASSED**

## Objective
Make Service Analytics semantically explicit for its three metric families so that unique people, service transactions, and attribute assignments can never be silently presented as the same unit.

## Changes

### 1. Explicit Service metric families
Added an explicit metric-family mapping in `api/analytics_calculations.py`:

- `service_transaction`
- `service_attribute_assignment`
- `people_distribution` for the non-Service path

Service transaction pivots include program/date/demographic breakdowns such as Barangay, Sex, Year, Month, and Day of Week.

Service Disability/Skill pivots are explicitly classified as attribute-assignment metrics.

### 2. Attribute assignment deduplication
In `api/routes_analytics.py`, comma-separated disability/skill tokens are de-duplicated per service transaction before aggregation.

This prevents malformed data such as:

`Welding, Welding`

from counting the same transaction twice for the same attribute.

A transaction may still contribute once to multiple different attributes, as intended.

### 3. Metric contract alignment
The Service attribute metric contract now explicitly communicates:

- unit of analysis: valid service transaction;
- numerator unit: attribute assignment;
- denominator unit: valid service transaction;
- overlap scope: category within transaction;
- percentage meaning: percentage of valid service transactions involving the attribute.

The implementation does not call attribute-assignment totals "service transactions."

## Verification

Full Analytics suite:

**26 tests passed**

This includes all tests from Chunks 1–3 plus 4 new Chunk 4 tests.

Key live-database anchors remain unchanged:

- 1,022 member records
- 781 Active members
- 964 valid service transactions
- 660 unique people served
- 65 transactions associated with voided sessions

Non-attribute Service pivots reconcile to exactly 964 valid transactions.

## Scope discipline

No database schema was changed.

No unrelated application modules were changed.

No UI redesign was performed.

## Remaining work

This chunk intentionally does not yet address:

- final percentage-engine hardening;
- removal of residual frontend statistical assumptions beyond the Chunk 3 contract cleanup;
- Margin-of-Error UI cleanup;
- backend reconciliation authority;
- skill-filter semantics;
- age hardening;
- status/population hardening;
- drill-down metric alignment.

Those remain in later chunks.

## Acceptance decision

**APPROVED for integration as Chunk 4.**

The Service calculation layer now has an explicit family distinction, but the overall Analytics implementation is not yet considered production-complete until later validation and integration chunks are completed.
