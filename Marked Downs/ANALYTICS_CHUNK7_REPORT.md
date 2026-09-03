# Analytics Chunk 7 — Precise Overlap Semantics & Drill-down Consistency

## Status
PASS — 42 Analytics tests passed; JavaScript syntax check passed.

## What changed

### 1. Service drill-down no longer deduplicates repeated service transactions
A person can legitimately appear more than once in a Service drill-down when they attended the same program/session set multiple times. The previous `(person, program, date)` deduplication could collapse legitimate repeated activity.

### 2. Drill-down now returns an explicit metric contract
The endpoint returns:
- `metric.unit_of_analysis`
- `metric.category_count_type`
- `metric.count`
- `metric.count_label`
- `metric.unique_people_count`
- `metric.overlap_allowed`

This prevents the frontend from assuming that the number of visible rows is automatically the chart's metric.

### 3. Service transaction pivots vs Service attribute pivots are now explicit
- Barangay/Sex/Year/etc. => `service_transaction`
- Disability/Skill => `attribute_assignment` attached to valid service transactions

### 4. People drill-down remains unique-person based
People-mode drill-down keeps one record per person, including for multi-select attributes.

### 5. Frontend summary consumes the drill-down metric contract
The modal no longer blindly says `Found N members.` It reports the backend-provided metric label and, for repeated service transactions, also explains the number of unique people represented.

## Important semantic rule

A chart count and a drill-down row count are not always the same unit. Chunk 7 makes that difference explicit rather than silently forcing them to match.

For example:
- 40 valid service transactions can involve 20 unique people.
- A Service/Disability chart may count transaction-attribute assignments, while the drill-down lists the service transactions that contributed to the selected attribute.

## Validation

Full Analytics test suite:

**42 passed**

JavaScript syntax:

**PASS**

## Scope discipline

No database migration. No schema changes. No unrelated application changes. No UI redesign.
