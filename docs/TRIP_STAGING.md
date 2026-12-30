# Trip migration rehearsal

The application continues to read and write the existing trip store. This tool checks a subset of the data model against the PostgreSQL staging schema. It does not switch production traffic, create a recovery backup, or migrate authentication.

## Rehearse

Run `npm ci` and `npm run db:trips` from the repository root with an existing disposable local store. From a clean checkout, use `npm test` for synthetic records. The manual **Rehearse trip projection** workflow on main uses the existing Netlify secret for a read-only inventory of the Ula site. It runs the schema in memory on the runner, prints aggregate counts only and uploads no database or record artifacts. The equivalent CLI is `npm run db:trips -- rehearse netlify` with NETLIFY_AUTH_TOKEN in the environment. Run only on trusted machines. Each run reads all trip and account records twice, so schedule during quiet periods. Never enable SQL or HTTP debug logging.

- Exit 0 means the mapped rows match in both directions, including amounts, keys and JSON values. This is a projection check, not a complete backup comparison.
- Exit 2 means one or more whole trips with legacy inline photos were excluded from rehearsal. Preserve the original records. Validate the JPEGs and migrate them through the existing authorised upload path before retrying. Invalid test images need replacement in the source fixture. Import and verification never skip those trips.
- Exit 1 indicates a blocking failure, such as a changed inventory, unknown owner, invalid allocation, missing media key or incorrect schema. Investigate privately. No source records are edited.

## Separate staging database only

1. Take a verified backup and provision an isolated Supabase staging project with its own keys. Use the SQL in `supabase/migrations/20261228000100_ula_staging.sql` once. Keep the ula schema private. Do not link authentication identities during this rehearsal.
2. Supply a TLS-valid staging connection in ULA_STAGING_DATABASE_URL and set ULA_STAGING_ONLY=yes. Use a direct connection or session pooler. The CLI never defaults to DATABASE_URL or DIRECT_URL. Use a trusted role with access to all rows. Production project identifiers and reused application URLs are rejected.
3. Rehearse first. Pause writes on the source for a consistent snapshot. Run `npm run db:trips -- import local` for disposable fixtures. For an approved Netlify source, replace local with netlify. Run `npm run db:trips -- verify local` against the same source immediately afterwards. Resume writes once verified. ETag rechecks detect drift but cannot freeze a remote object store.
4. Import locks all eight targets, requires empty tables and performs a single serializable transaction. Failure rolls back all inserts. Verification is read-only. If verification fails after commit, keep traffic on Blobs, isolate the staging copy and restore a clean staging snapshot before repeating. Never truncate the live database.

## Coverage and cutover blockers

The projection includes active account IDs and display names, trip metadata, memberships, itinerary items, expenses and allocations, payments, messages and photo metadata. Tombstones are counted separately. Removed members retain historical attribution with no linked account. Unknown departure times use PostgreSQL negative infinity. The source remains authoritative for all other fields, including identities, invitations, publishing, social interactions, receipts, media bytes, checklist items and offline operations. Verify those separately before any future cutover. Staging data contains personal information. Limit access and destroy the staging copy after validation.

See [private media](MEDIA.md) and [trip events](TRIP_EVENTS.md) for independent opt-in experiments and rollback steps.
