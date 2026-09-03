# Analytics Chunk 17 — Member-Lifecycle and Historical-Service Semantics

## Status
**PASS**

## Scope
This chunk formalizes member-status semantics inside Analytics without modifying the database schema or rewriting member data.

### Current operational population
Only `Active` is treated as the current operational member status for People Analytics.

### Historical service population
Valid service history is not restricted by current member status. Recognized lifecycle/legacy statuses include:
- Active
- Inactive
- Deceased
- Transferred Residence

Validity is determined by the service/session record, especially whether the session is voided, not by the person's current membership status.

## Changes
- Added centralized `CURRENT_OPERATIONAL_MEMBER_STATUSES` and `HISTORICAL_SERVICE_MEMBER_STATUSES` definitions.
- Added `is_current_operational_member_status()` helper.
- Added `is_historical_service_member_status()` helper.
- Replaced duplicated literal status checks in report and drill-down paths with the centralized operational-status helper.
- Added explicit historical-service status scope metadata to Service Analytics responses.
- Preserved the non-destructive rule: no legacy status is migrated, deleted, or reinterpreted by Analytics.

## Important non-change
`status_effective_date` is not used to retroactively reinterpret service history in this chunk. The field is available for future point-in-time population analytics, but it is intentionally outside this chunk's scope.

## Validation
- Full Analytics test suite: **88 passed, 1 skipped**.
- Python compilation: **PASS**.
- Existing database/service-history source data is not modified.

## Interpretation
This chunk establishes the correct conceptual boundary:

> Current member eligibility determines the operational People population; current membership status does not erase legitimate historical service activity.

The next work can focus on independent reference calculations and broader end-to-end verification rather than further changing lifecycle semantics.
