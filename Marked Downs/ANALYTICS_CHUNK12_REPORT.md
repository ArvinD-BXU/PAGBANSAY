# Analytics Chunk 12 — Drill-down Semantic Alignment

## Status
PASS

## Scope
This chunk hardens drill-down semantics so the detail view uses the same category meaning as the originating Analytics result. No database schema changes were made.

## Changes

### 1. Fixed `No Skills Recorded` drill-down matching
The Skill report can emit the category label `No Skills Recorded`. The drill-down matcher previously treated only generic unspecified labels as an empty value, so selecting this real report category could return no matching records.

The matcher now recognizes `No Skills Recorded` as the explicit unrecorded-skill category.

### 2. Corrected Service attribute metric terminology
For Service → Disability/Skill, each category count represents **valid service transactions involving that attribute**. A transaction contributes at most once to a given attribute category, even if the stored attribute string contains duplicate tokens.

The metric contract and drill-down contract now use:

- `category_count_type = service_transaction_with_attribute`
- `numerator_unit = service_transaction_with_attribute`
- `count_label = valid service transactions involving this attribute`
- `metric_family = service_transaction_attribute`

This removes the ambiguity between an attribute-assignment total across all categories and the per-category incidence of valid service transactions.

### 3. Regression coverage
Added a focused regression test proving that the `No Skills Recorded` report label can be drilled into and returns the expected metric contract.

## Validation

Full Analytics test suite:

- **72 passed**
- **1 skipped**

The single skipped test is the existing synthetic Unknown-Age drill-down branch. The supplied database has no malformed/missing age record, so the test remains skipped because there is no real record to exercise that branch. This is a test-data limitation, not a detected production defect.

Python compilation:

- PASS

Static search for obsolete active-code terminology:

- No active production references remain for the old `service_attribute_assignment` metric-family name.
- The old ambiguous `Service transaction attribute assignments` label has been removed from active Analytics implementation/tests.

## Database Safety

- No schema changes.
- No source-data edits.
- No unrelated application modules intentionally modified.

## Acceptance

A user selecting a drill-down category should see a detail result whose count and wording refer to the same underlying metric as the originating result.

For Service attribute categories, the count is explicitly a count of valid service transactions involving that attribute, while the UI may separately report the number of unique people represented by those transactions.
