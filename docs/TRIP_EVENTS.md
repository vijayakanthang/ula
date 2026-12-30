# Trip update signals (staging prototype)

Ula already provides a server-sent event stream at `/api/chat`. The Google callback persists a Ula session cookie, so the browser cannot safely assume an authenticated Supabase Realtime identity. This experiment reuses the authenticated stream and does not enable direct database subscriptions.

Set `ULA_TRIP_EVENTS=invalidate` on an isolated test server. New clients advertise `events=1`. With both present, a revision mismatch sends only a named `changed` event with an empty JSON object. The client reloads the member view through the existing authenticated API. The stream checks membership at connection and again when the trip changes. Revoked members receive no new trip data. Older clients and servers without this flag retain filtered snapshots.

The transport still polls storage metadata server-side. A changed trip now costs an additional API load for the user's member trips. Compare load size, request counts and delivery latency before adopting this mode. Visibility, reconnects, offline drafts and fallback polling remain in place. Unset the flag and restart the server to revert. There is no schema or data migration.

## Disposable local check

Run the following in separate terminals with local storage and a disposable local data directory. The browser test creates three accounts and a private trip.

```sh
ULA_TRIP_EVENTS=invalidate npm run dev -- -p 3266
```

```sh
ULA_CHAT_PORT=3266 ULA_TRIP_EVENTS=invalidate node tests/livechat.mjs
```

The test checks desktop and mobile delivery, requests, lack of access after removal and polling without EventSource. The unit test in `tests/trip-events.test.ts` also checks negotiation, payload shape and in-flight membership revocation.
