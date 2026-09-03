# Analytics Chunk 2 — People, Transactions, and Attribute Assignments

## Scope

Chunk 2 implements the statistical separation required by the Phase 2 specification. No database schema changes and no frontend/UI changes were made.

## Implemented

- Service transaction counts are now tracked independently from multi-value attribute assignment counts.
- Service summary metrics use the number of filtered valid service transactions, not the number of attribute assignments.
- People-mode Disability/Skill category counts are explicitly modeled as unique people-with-attribute.
- Service-mode Disability/Skill category counts remain attribute assignments attached to valid service transactions.
- The metric contract now distinguishes numerator unit, category count type, denominator unit, and overlap scope.
- Existing backward-compatible metadata fields remain available for the still-frozen frontend.
- Tests were expanded for service/non-service unit separation and reconciliation behavior.

## Validation

Test command:

`python -m unittest discover -s tests -p 'test_analytics*.py' -v`

Result:

**17 tests passed.**

## Database anchor values

- Member records: 1,022
- Active members: 781
- Valid service transactions: 964
- Voided-session transactions: 65
- Unique people with valid service history: 660

## Important semantic result

For People + Disability/Skill, a category count means **unique people with that attribute**; categories may overlap.

For Service + Disability/Skill, a category count means **attribute assignments across valid service transactions**; the denominator remains valid service transactions.

This deliberately prevents an attribute-assignment total from being mislabeled as a transaction total.

## Not addressed yet

Chunk 2 intentionally does not yet:

- remove frontend denominator inference;
- remove the frontend Margin of Error calculation;
- replace the frontend Math Valid indicator;
- overhaul Service drill-down semantics;
- redesign program-id/name filtering;
- harden age-range edge cases.

Those remain later chunks.
