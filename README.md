# Ula

Ula is a mobile and desktop group trip planner. The sample Ooty getaway opens immediately and stays in local browser storage. Use **Sign in → Create account** and **My trips → Create trip** for shared trips. Share the general invitation with new members. Send a guest's individual claim link privately to preserve their existing expenses.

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
- The server uses scrypt password hashes, HTTP-only sessions, member checks, versioned trip updates and conditional storage writes. The browser checks shared state every 12 seconds while visible. Refresh and retry after a concurrent edit.
- The service worker caches public assets. Shared operations require connectivity. The sample is kept on this device, including uploaded sample photos.
- This is an MVP for small groups. The store scans trip records and limits each trip to 4.2 MB including encoded images. Move images to object storage and index membership before scaling. Add abuse controls, email verification, password recovery, invite expiry, moderation and legal review before opening registration to a general audience. Age is self-declared.
- Remaining roadmap includes verified phone and Google login, maps, personal expenses, leadership succession, full offline synchronization, push notifications, detailed budget categories and moderation workflows.

### Suttrula release

The target site is [suttrula.netlify.app](https://suttrula.netlify.app/). In the Netlify project, link this repository and select `main` for production. Use a Netlify Deploy Preview for PRs on a separate test site when handling untrusted changes. The Next.js adapter must build the app and its server functions together. Uploading the source folder or the raw `.next` directory as a static site will leave the API unavailable.

Run `node tests/deployment.mjs` to verify the production domain without creating accounts. Pass a different origin, such as `http://localhost:3000`, to test another build. The check verifies the home screen, responsive artwork, PWA manifest and anonymous API response.
