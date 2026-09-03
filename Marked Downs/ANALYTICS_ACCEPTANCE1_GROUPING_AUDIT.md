# Acceptance 1 — Independent Grouping Verification

The production Analytics report was compared with the independent reference calculation in `tests/test_analytics_chunk18.py`. The reference uses direct SQLite reads and standard-library aggregation rather than production Analytics helpers.

## Everyone

| Grouping | Production categories | Reference categories | Production denominator | Reference denominator | Match |
|---|---:|---:|---:|---:|:---:|
| Barangay | 86 | 86 | 781 | 781 | PASS |
| Sex | 2 | 2 | 781 | 781 | PASS |
| Civil Status | 7 | 7 | 781 | 781 | PASS |
| Education Level | 13 | 13 | 781 | 781 | PASS |
| Voter Status | 5 | 5 | 781 | 781 | PASS |
| Age Segments (Strict) | 4 | 4 | 781 | 781 | PASS |
| Workforce Segments (PSA) | 4 | 4 | 781 | 781 | PASS |
| Disability Type | 10 | 10 | 781 | 781 | PASS |
| Skill | 19 | 19 | 781 | 781 | PASS |

## Service

| Grouping | Production categories | Reference categories | Production denominator | Reference denominator | Match |
|---|---:|---:|---:|---:|:---:|
| Barangay | 86 | 86 | 964 | 964 | PASS |
| Sex | 2 | 2 | 964 | 964 | PASS |
| Civil Status | 6 | 6 | 964 | 964 | PASS |
| Education Level | 12 | 12 | 964 | 964 | PASS |
| Voter Status | 4 | 4 | 964 | 964 | PASS |
| Age Segments (Strict) | 3 | 3 | 964 | 964 | PASS |
| Workforce Segments (PSA) | 4 | 4 | 964 | 964 | PASS |
| Year (Growth Trend) | 2 | 2 | 964 | 964 | PASS |
| Month (Seasonality) | 3 | 3 | 964 | 964 | PASS |
| Day of Week (Operational) | 6 | 6 | 964 | 964 | PASS |
| Disability Type | 9 | 9 | 964 | 964 | PASS |
| Skill | 19 | 19 | 964 | 964 | PASS |

## Notes

- This verifies production results against an independent reference implementation for every currently supported grouping in both People and Service modes.
- A grouping is not considered trustworthy merely because it renders; the numeric result, denominator, and categories must agree with the independent calculation.
- This is an automated/statistical verification, not a visual or NVDA usability test.