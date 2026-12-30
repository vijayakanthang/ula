# Ula private photo storage rollout

The default remains Netlify Blobs (local files during development). The existing photo endpoint still checks membership or current publication and photo consent before reading a derivative. Browser clients receive JPEG bytes only. This release does not move historical files, receipts or profile records.

## Staging

1. On a separate Supabase project, apply `supabase/migrations/20261228000300_media.sql` as the storage schema owner. The migration intentionally fails on a bucket name collision. Confirm that `ula-media` is private, JPEG-only and inaccessible with the publishable key and ordinary user tokens.
2. Use the corresponding project URL in `NEXT_PUBLIC_SUPABASE_URL` and the matching server-only `SUPABASE_SECRET_KEY`. Use an isolated Netlify site and data store. Changing the project URL also changes the Supabase authentication project.
3. Set server environment variable `ULA_MEDIA_STORE=mirror` and redeploy. New uploads write three JPEG variants to both stores. Metadata and ownership stay in the existing Ula store. Check the variants in Storage and compare their byte lengths and contents with the source. The application continues reading the original store.
4. Set `ULA_MEDIA_STORE=supabase` and redeploy. Writes remain mirrored for recovery. Reads prefer Storage, with legacy fallback only for confirmed missing objects. Test the same album with a member and outsider, a published consenting photo, consent withdrawal, repeated upload, removal and a legacy photo.
5. Monitor storage capacity, upload latency, egress and cleanup warnings. Dual writes add upload time and consume storage in both providers. Avoid sharing a production bucket with deploy previews.

## Recovery

To return reads to the original store, switch to `mirror`. If Storage is unavailable, pause photo changes before switching to `legacy` (or unsetting the flag). This bypasses Supabase for writes and deletes too. Reconcile any missed deletes and uploads before enabling Storage again. Do not remove either copy until verification is complete. An interrupted stage leaves a non-attachable marker eligible for the normal trip sweep after the staging window. Failed trip deletion cleanup may need manual reconciliation because the trip can no longer receive uploads.

Run `npx tsx --test tests/media*.test.ts tests/store.test.ts` for mocked Storage calls, local retries and isolated PostgreSQL policy tests. These tests cannot validate a hosted project's credentials or bucket configuration.
