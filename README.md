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
- Shared trips refresh every 12 seconds while visible. Opting into browser alerts enables polling in hidden tabs, subject to browser throttling. Keep the app open for alerts.
- During an outage, IndexedDB can hold chat, notes, itinerary, checklist, photo and expense edits for the signed-in user. Reconnect in the app to retry. Export conflicting drafts before discarding them. Starting an authenticated session still requires connectivity.
- New shared photos use separate private storage. The 4.2 MB trip record limit still includes receipts and older inline images. Departing members lose personal expense data and public photo consent. Shared history and private album photos stay with the trip.
- Set RESEND_API_KEY and ULA_EMAIL_FROM in the server environment to enable verification email. Use a verified sender. Set ULA_MODERATOR_ID to the designated staff account ID for report review. Never put credentials in client variables.
- Run `bash tests/smoke.sh` with a disposable local production server on port 3000 and Chromium available at CHROMIUM_PATH (default /usr/bin/chromium). This creates local data and checks accounts, trips, spending, publishing and reconnect behavior.
- See [Phase 1 setup and release checks](docs/PHASE1.md) for linked sign-in, email recovery, chat streaming, optional background chat alerts and device testing. Age is self-declared.

### Suttrula release

The target site is [suttrula.netlify.app](https://suttrula.netlify.app/). In the Netlify project, link this repository and select `main` for production. Use a Netlify Deploy Preview for PRs on a separate test site when handling untrusted changes. The Next.js adapter must build the app and its server functions together. Uploading the source folder or the raw `.next` directory as a static site will leave the API unavailable.

Run `node tests/deployment.mjs` to verify the production domain without creating accounts. Pass a different origin, such as `http://localhost:3000`, to test another build. The check verifies the home screen, responsive artwork, PWA manifest and anonymous API response.
