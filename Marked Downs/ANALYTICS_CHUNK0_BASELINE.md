# Analytics Chunk 0 — Baseline Lock Report

**Status: PASSED — baseline established without modifying production Analytics code.**

## Purpose
Create a reproducible safety baseline before Phase 3 calculation remediation. This chunk does not alter production behavior.

## Test baseline
```text
............                                                             [100%]
12 passed in 0.25s
```

## Database baseline
| Measure | Observed value |
|---|---:|
| Total member records | 1022 |
| Members — Active | 781 |
| Members — Deceased | 5 |
| Members — Inactive | 236 |
| Total attendance transactions | 1029 |
| Valid attendance transactions | 964 |
| Voided-session attendance transactions | 65 |
| Valid program sessions | 8 |
| Voided program sessions | 3 |
| Unique people with valid service history | 660 |

## Historical service population by current member status
| Current status | Unique people with valid service history |
|---|---:|
| Active | 542 |
| Inactive | 118 |

## Reconciliation checks
- Member statuses reconcile: **1022 = 1022**
- Service transactions reconcile: **964 + 65 = 1029**
- Valid + voided sessions: **8 + 3 = 11**

## Source file SHA-256 manifest
These hashes create a baseline reference for the files most relevant to Analytics. Any later implementation chunk can record which files changed.

| File | SHA-256 |
|---|---|
| `api/analytics_calculations.py` | `6da67dd348cce87a0439412751a36f36983dc12b266be5fe5a89efb253123ab1` |
| `api/analytics_validation.py` | `22156919f4a3ad227e614f64c955f0399b8c236319b71f5d549b36603f590735` |
| `api/routes_analytics.py` | `f7e9c06828de69da8ade0605c385d309ee724be0960b1c7b0a7d7cfc0ca58c0f` |
| `tests/test_analytics_chunk1.py` | `f246fb3bde37acec6b474e60bda6c7bd61b45465abfd896ea7bb4e1fd6eb87f6` |
| `tests/test_analytics_chunk2.py` | `45298e37aeb71988b125c6b7541b5197abf658472d259797becfea6c4112b674` |
| `web/index.html` | `9f9bcf6f07e1ff19b1d54f8869486af013ea69e7b165bea575601fa223d2e7f3` |
| `web/js/analytics.js` | **not present in baseline package** |
| `web/css/analytics.css` | **not present in baseline package** |
| `ANALYTICS_ROBUST_IMPLEMENTATION_BLUEPRINT.md` | `0c956b4c985bff8b7071b3987e8e52da1154318296813b5629a789f6b1dfc097` |

## Chunk 0 acceptance
- Existing Analytics test suite passes under strict `ResourceWarning` handling.
- Baseline database counts are reproducible directly from SQLite.
- No production Analytics source file was modified by this chunk.
- This report becomes the rollback/comparison reference for subsequent chunks.

## Next authorized chunk
**Chunk 1 — Canonical Definitions and Metric Contract Hardening.** Focus first on making the backend metric contract explicit and removing semantic inference from the frontend. Do not modify unrelated application modules or perform destructive data migration.