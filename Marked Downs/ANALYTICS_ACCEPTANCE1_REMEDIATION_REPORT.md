# Analytics Acceptance 1 — Remediation 1

## Findings addressed

### 1. Service grouping falsely returned `Unknown`

Service Analytics previously populated `civil_status`, `education`, and `voter status` with hardcoded `Unknown` values because the service analytics source did not fetch those member fields.

This made those Service pivots and filters appear supported while returning a meaningless category.

### Remediation

The service transaction source now carries a member snapshot of:
- `civil_status`
- `education`
- `is_voter`

Report and drill-down paths consume those real fields. Program/service counts remain transaction-level; these member attributes are dimensions attached to the transaction participant.

### 2. Drill-down displayed `Error loading records`

The drill-down function referenced `searchRow`, `searchInput`, and `resultCount` variables declared inside the initialization function. When a valid API response was returned, the handler could raise a `ReferenceError` while rendering the records and fall into the generic connection-error message.

### Remediation

Those controls are now resolved inside `triggerDrillDown()`, where they are used.

### 3. Service drill-down now presents unique people directly

The Service metric remains transaction-level, but the visible drill-down list groups repeated service transactions by person. Each person appears once and shows how many service transactions contributed to the selected metric. The summary still preserves the authoritative transaction count and unique-person count.

## Live verification

Service report pivots return real categories for:
- Civil Status
- Education Level
- Voter Status

Learning Disability drill-down returns its supporting records successfully.

## Regression result

- Python/Analytics suite: **123 passed, 1 skipped**
- Subtests: **263 passed**
- JavaScript syntax check: **PASS**
- Database schema migration: **none**
- Existing source records modified: **none**

## Acceptance note

The real PyWebView/NVDA workflow remains subject to user acceptance after running this checkpoint. Static and API tests cannot substitute for live screen-reader experience.
