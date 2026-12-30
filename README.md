# Ula

Ula is a mobile and desktop group trip planner. Explore opens with public stories and open trips. **Try Ooty** opens an optional sample that stays in local browser storage. Choose **Create trip** or **Join trip** to sign in with a username or email and password, or Google when configured. After sign-in, Ula resumes the requested action. The mobile bar links to Explore, My trips and Account. Open a trip to find Overview, Plan, Chat, Money and Memories below its name. On phones, the people icon opens Members. Full-screen chat has its own back button. Share the general invitation with new members. Send a guest's individual claim link privately to preserve their existing expenses.

## Development

Use Node 22 or 24. Run `npm ci` followed by `npm run dev`. The Next.js app listens on port 3000. The local API stores records under ignored `.data/`. Use a single local server. The sample and shared data are separate.

## Checks

- `npm test` runs access control, arithmetic and settlement tests.
- `npm run typecheck` checks the TypeScript sources.
- `npm run build` and then `npm start` serve the optimized build.
- With that server on port 3000, run `node tests/session.mjs` on a disposable local instance. It registers test accounts and exercises shared state, conflicts, settlements and photo visibility.
- Run `CHROMIUM_PATH=/usr/bin/chromium node tests/browser.mjs` or install Playwright Chromium and omit the environment variable. This checks expense persistence and mobile width across the eight pages.

## Deployment

Connect the GitHub repository's main branch to Netlify with the repository root as the base. The build uses netlify.toml, Next.js runtime support and Netlify Blobs. Deploy the complete Next app so the server routes run. Blobs are site scoped. Keep previews with untrusted contributors on a separate site. Local accounts, passwords and test trips stay outside Git.

## Implementation notes

- Dashboard, trip management, planning, chat, money, memories, Explore and account use shared components and page-specific chunks. Fonts, original railway artwork and sample portraits are served locally. Sample portraits come from Random User (randomuser.me), portrait IDs men 32, 22, 75, 12 and women 44, 68.
- Group balances use integer paise. Pending payments reserve suggested transfers. Confirmation by the recipient or a leader representing a guest changes the ledger. Ula does not move money.
- Passwords use scrypt. Changing a password revokes prior sessions. Store recovery keys privately. Upgrading invalidates legacy sessions and undated invitations. Sign in again and regenerate invitations and guest links.
- Visible member workspaces use one server-sent event stream per tab. If disconnected, the workspace retries with six-second polling. Other views poll every 12 seconds. Opted-in alerts reconcile in hidden tabs approximately once per minute, subject to browser throttling.
- During an outage, IndexedDB can hold chat, notes, itinerary, checklist, photo and expense edits for the signed-in user. Reconnect in the app to retry. Export conflicting drafts before discarding them. Starting an authenticated session still requires connectivity.
- New shared photos use separate private storage. The 4.2 MB trip record limit still includes receipts and older inline images. Departing members lose personal expense data and public photo consent. Shared history and private album photos stay with the trip.
- Set RESEND_API_KEY and ULA_EMAIL_FROM in the server environment to enable verification email. Use a verified sender. Set ULA_MODERATOR_ID to the designated staff account ID for report review. Never put credentials in client variables.
- Run `bash tests/smoke.sh` with a disposable local production server on port 3000 and Chromium available at CHROMIUM_PATH (default /usr/bin/chromium). This creates local data and checks accounts, trips, spending, publishing and reconnect behavior.
- See [Phase 1 setup and release checks](docs/PHASE1.md) for linked sign-in, email recovery, chat streaming, optional background chat alerts and device testing. Age is self-declared.

### Suttrula release

The target site is [suttrula.netlify.app](https://suttrula.netlify.app/). In the Netlify project, link this repository and select `main` for production. Use a Netlify Deploy Preview for PRs on a separate test site when handling untrusted changes. The Next.js adapter must build the app and its server functions together. Uploading the source folder or the raw `.next` directory as a static site will leave the API unavailable.

Run `node tests/deployment.mjs` to verify the production domain without creating accounts. Pass a different origin, such as `http://localhost:3000`, to test another build. The check verifies the home screen, responsive artwork, PWA manifest and anonymous API response.

## Public discovery and login

Visitors can browse `/`, `/explore`, `/trips/public/[slug]` and `/trips/open/[slug]` without an account. A slug is the published trip ID. The app never seeds invented community stories. The example Kodaikanal URL in Playwright uses a local fixture. Publish a completed trip from Memories to add a real travelogue.

Discovery serves a projection of each published snapshot stored in Netlify Blobs. Names and photos additionally require current consent. Older publications use their existing story copy until republished. The verified badge means the per-person amount matched the undisputed shared ledger at publication. The route diagram follows public stop titles. Destination and vibe filters use the public text.

Set `ULA_ORIGIN` to the exact deployment origin. To enable Supabase Google PKCE on `/login`, set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` at build time. Configure Google in Supabase, register the Supabase provider callback with Google, and allow the app’s `/auth/callback` with its next query parameter in Supabase redirect URLs for the trusted origin. Rebuild after changing public variables. Keep service-role keys out of the browser. Without Supabase configuration the app uses its existing direct Google OAuth integration. Phone verification for open trip requests requires server-only `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` and `TWILIO_VERIFY_SERVICE_SID`.

Run `npx playwright test` against a disposable local server on port 3000. The tests create accounts and trips. Set `CHROMIUM_PATH` if Chromium is outside /usr/bin. The PKCE request test requires the public Supabase variables on both the app and test processes. It intercepts the outbound authorization request.

## Public sample discovery index

The main-only **Ula discovery index** workflow initializes the two published gallery samples. Run `rehearse` first (transaction rolled back), then `apply` once on an unused ula schema, followed by `verify` to compare both service-only RPC rows against current anonymous projections. Setup intentionally fails on schema collisions. The workflow does not migrate account identities, private ledgers or media binaries. The SQL fixture can be generated with `node --import tsx scripts/index-samples.mjs fixture` for an isolated Supabase-compatible test database.

Guest discovery still lists source keys. A warm server can reuse a sample for up to one minute only after exact projection comparison and a matching strong Netlify source ETag on each request. Missing versions, changed records, unavailable Supabase, signed-in requests and direct reads use the original store. Set `ULA_SAMPLE_INDEX=off` and redeploy to disable this optimization without deleting data.

A host with a public profile may explicitly feature up to eight public listings. Following activity is on demand. Hiding a profile clears featured links. Viewing a featured trip still requires a current publication and active host.

## Ula 2.1 staging

[Trip migration rehearsal](docs/TRIP_STAGING.md) · [Private photo storage](docs/MEDIA.md) · [Trip update experiment](docs/TRIP_EVENTS.md)
