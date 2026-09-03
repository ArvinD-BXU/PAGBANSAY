# Analytics Chunk 9 — Filter-Matrix and Parameter Integrity

## Status
**PASS**

## Objective
Harden Analytics request parameters and ensure report/drill-down filtering uses stable identifiers and strict time semantics.

## Changes

### 1. Program filtering now uses stable numeric IDs
- Service analytics data now carries `program_id` alongside the program name.
- `/analytics/report` and `/analytics/drilldown` accept `program_id` as an integer.
- Program filtering compares against the database `program_id`, not the display name.
- Analytics frontend program options now use the program ID as the option value while retaining the program name as visible text.

### 2. Invalid time periods fail closed
- A service record with an invalid date is no longer silently accepted when a time filter is requested.
- Unsupported time-period values now return an empty result rather than silently behaving like `All Time`.

### 3. Report/drill-down consistency coverage
Added regression coverage for:
- stable program-ID filtering;
- invalid program IDs;
- `This Year` and `Last Year` service-date filtering;
- unsupported time periods;
- program-filter consistency between report and drill-down;
- frontend program-dropdown parameter contract.

## Important baseline observation
Program ID **21** currently has:
- **586 valid service transactions**;
- **555 unique people represented**.

The 555 unique people count is larger than the previously referenced 542 Active people with service history because historical Service Analytics correctly includes people whose current membership status is no longer Active.

## Validation
- Full Analytics suite: **57 tests passed, 1 skipped**.
- Python compilation: **PASS**.
- No database migration or unrelated module changes were performed.

## Why this matters
This chunk reduces parameter ambiguity and prevents display-name changes or unsupported filter values from changing analytical meaning. It also keeps report and drill-down behavior aligned around the same stable program identifier and service-date rules.

## Next
The next logical integrity work is broader cross-filter/property-based coverage and then the remaining presentation/data-quality hardening before final frontend integration acceptance.
