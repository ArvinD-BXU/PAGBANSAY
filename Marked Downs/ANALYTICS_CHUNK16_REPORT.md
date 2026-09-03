# Analytics / Data Model Chunk 16 — Status Effectivity + Safe Migration

## Status
**PASS — 2026-08-28**

## Scope
This chunk deliberately pauses further Analytics calculation work and hardens the member data model for future historical/status analysis.

Implemented as an additive, backward-compatible schema enhancement:

- Added `members.status_effective_date` as a nullable ISO date (`YYYY-MM-DD`).
- Raised SQLite `user_version` from 2 to 3 through an idempotent migration.
- Kept the new column at the end of the member schema to minimize positional compatibility risk.
- Existing legacy records are **not backfilled from Notes** and remain undated when the exact historical date is unknown.
- New registrations using `Deceased` or `Transferred Residence` require a status-effective date.
- Existing records can retain a blank date until deliberately reviewed/backfilled.
- Invalid or future status dates are rejected server-side.
- Registration UI now exposes an accessible date input when `Deceased` or `Transferred Residence` is selected.
- Member edit loading now restores the structured date and preserves legacy status values that are no longer in the current dropdown.
- Status-effective-date changes are included in member update audit descriptions.

## Seed initialization hardening

While testing the migration on a clean database, the existing seed initializer exposed a real pre-existing problem: it used positional `INSERT INTO members VALUES (...)` with a stale placeholder count. This was corrected to use an explicit column list for the seeded fields.

This is important because future database resets/reseeding must not fail merely because the schema has gained additional columns.

## Migration safety verification

An untouched copy of the Chunk 15 database was migrated with the new initializer.

Verified:

- prior database user version: **2**
- post-migration user version: **3**
- `status_effective_date` exists and is the final column
- member count unchanged
- program-session count unchanged
- attendance count unchanged
- existing status/date history was not fabricated

The real Chunk 15 database file was **not modified** during development/testing.

## Test results

Full Analytics suite:

**84 passed, 1 skipped**

The skipped test is the existing defensive Unknown-Age drill-down branch; the supplied database contains no malformed/missing age record to exercise it.

Additional status-effective-date tests cover:

1. fresh schema creation;
2. migration from the real pre-v3 member schema;
3. preservation of existing records;
4. required date when registering a non-active status;
5. invalid-date rejection;
6. future-date rejection;
7. valid-date persistence.

Python compilation and relevant JavaScript syntax checks pass.

## Important design decision

This chunk does **not** introduce a status-history table. `status_effective_date` represents the effective date of the member's currently stored status. A full status-history model may be valuable later, but it is intentionally outside this remediation chunk.

## Dummy/seed data

The existing synthetic data has not been destructively removed in this checkpoint. The clean-data/reseed operation should be handled as a separate controlled development-data task so that production/historical records are never confused with test fixtures.

## Next recommended direction

With status effectivity now available safely, return to the Analytics remediation path and use the new field only where the analytical question requires historical status timing. Do not let this data-model improvement trigger an uncontrolled rewrite of the application.
