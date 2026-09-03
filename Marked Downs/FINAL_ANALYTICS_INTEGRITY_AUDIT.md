# Final Analytics Integrity Audit

Date: 2026-08-30
Baseline: current project ZIP supplied by user on 2026-08-30

## Verdict

**Backend Analytics: PASS for the audited scope.**

The current-project test suite passes **140 tests**, with **1 skipped defensive test** for a synthetic Unknown-Age record that is not present in the supplied database. Four stale registration-validation fixtures were updated during the audit to supply the now-required Civil Status and Voter Status fields; application validation behavior was not weakened.

An independent reference-calculation audit compared production Analytics results against direct SQLite reads plus independent standard-library aggregation across **315 cases** (including all supported People and Service pivots plus representative filter combinations). **0 discrepancies** were found.

Representative Analytics execution times on the supplied database were approximately **6–9 ms average per report call** for common People/Service pivots, with observed maxima under about 45 ms during repeated local runs. This is not a production-scale benchmark, but it indicates no obvious performance problem at the current data volume.

## Reconciliation anchors

- Member records: 1,022
- Active members: 781
- Inactive members: 236
- Deceased members: 5
- Transferred Residence: 0
- Total attendance transactions: 1,029
- Valid service transactions: 964
- Transactions attached to voided sessions: 65
- Unique people with valid service history: 660

Reconciliations:

- 781 + 236 + 5 = 1,022
- 964 + 65 = 1,029

## Independent verification

The independent reference audit covered:

- every currently supported People pivot;
- every currently supported Service pivot;
- representative Sex + Barangay combinations;
- representative Civil Status filters;
- representative Voter Status filters;
- representative Disability filters;
- representative Skill filters;
- same-field `All ...` selections, including `All Barangays` while grouping by Barangay;
- Service historical-status behavior;
- valid/voided service handling;
- unique people vs service transactions;
- percentage outputs and denominators.

Result: **315 / 315 matched**.

## Important confirmed behaviors

### Same-field filter + same-field grouping

`Barangay = All Barangays` + `Group by Barangay` is valid and reconciles correctly. It does not produce an error and should remain supported.

### People vs Service

People Analytics uses unique members as the unit of analysis. Service Analytics distinguishes valid service transactions from unique people represented.

### Historical service

Current membership status does not remove a person's legitimate historical service transactions.

### Voided sessions

Voided-session attendance remains available to audit/history but is excluded from valid service statistics.

### Multi-value attributes

Disability and Skill categories may overlap. Their category totals therefore do not need to sum to the denominator.

### No Skills Recorded

This remains a legitimate analytical category, not a data-quality failure.

## Performance observation

Representative repeated local measurements:

- People / Barangay: ~8.5 ms average
- People / Skill: ~8.9 ms average
- Service / Barangay: ~6.4 ms average
- Service / Disability: ~6.9 ms average
- Service / Skill: ~7.1 ms average

These timings are suitable for the current dataset and architecture. Larger real-world deployments should be benchmarked with representative volumes before introducing server-side pagination or query optimization.

## Remaining non-blocking items

1. One defensive Unknown-Age test remains skipped because the supplied database has no malformed/missing-age record.
2. The broader application ZIP contains historical/archived test material that causes duplicate pytest discovery if the entire tree is invoked indiscriminately. The current project test suite itself is green when run from `tests/`.
3. Exact drill-down focus restoration remains a known UX refinement based on user testing, but it is not a backend integrity defect.

## Test-fixture maintenance performed during this audit

The test helper in `tests/test_registration_validation.py` was updated to supply the now-required `civil_status` and `voter_status` fields. This does not weaken the requirement; it aligns old tests with the current data contract.

## Release recommendation

The **Analytics backend is ready to move from integrity remediation into final end-to-end/frontend acceptance**, subject to the non-blocking items above.
