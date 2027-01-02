# Ula boundaries

At c9cc6cd Next.js routes, components and helpers coexist under app/. ULA-001 targets this layout.

| Target | Responsibility |
| --- | --- |
| src/app | Next.js App Router entries, metadata and thin HTTP handlers |
| src/components/layout and ui | Shared navigation, theme, motion and reusable views |
| src/features | Page-specific components and local data grouped by feature |
| src/lib/domain | Trip model, contracts, permissions and integer-paise calculations |
| src/lib/client | Offline outbox, resize and upload |
| src/lib/shared | Environment-neutral utilities |
| src/server | Accounts, persistence, media access, moderation and publication |
| src/styles and src/styles/modules | Global cascade and scoped styles |
| public/assets/images | heroes, avatars and samples |

Keep public/sw.js, manifest.webmanifest and icon.svg at their root URLs. Keep Next configuration, tests, scripts and migrations outside src. Remove the old root app directory only after every entry is accounted for. Next ignores src/app if root app exists.

Never import privileged adapters into client bundles. Preserve member-filtered snapshots, replay protection, revision conflict checks and offline ownership. Public travelogues use published copies with current consent. Open previews exclude private stops, exact dates, chat and member details. Preserve old stored image URLs through compatibility mappings when necessary. See MEDIA.md, TRIP_EVENTS.md and TRIP_STAGING.md before changing storage.
