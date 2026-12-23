# Ula / Suttrula development handoff

## Current handoff

The site owner resolved the Netlify configuration issue. PRs 1 and 2 merged. The previous 404 investigation below is historical. Use README.md for current test commands, deployment settings and migration notes.

The trip workflows branch adds membership and succession, account recovery, personal and shared ledgers, planning, private media, publication consent, community reporting, activity alerts and offline retries. Before rolling out, communicate the session and invite reset, configure email and staff access, and check a Netlify preview. Use isolated local data for account and trip tests. Netlify previews can share site storage with production.

## Archived handoff

### 1. Original starting point

**Status at the pause** — A working local MVP exists. Production and the first Netlify Deploy Preview returned HTTP 404. The most urgent task is to make the existing PR preview serve the actual Next.js app and pass the HTTP smoke test. Do not rebuild the project from scratch.

- [Repository](https://github.com/vijayakanthang/ula)
- [Open pull request #1](https://github.com/vijayakanthang/ula/pull/1) from `feat/suttrula-release` into `main`
- [Netlify project](https://app.netlify.com/projects/suttrula/overview)
- [Intended production address](https://suttrula.netlify.app/)
- [PR preview](https://deploy-preview-1--suttrula.netlify.app/)
- [First preview deploy log](https://app.netlify.com/projects/suttrula/deploys/6b2bad83429bb8d2926ba62a)
- [First preview permalink](https://6b2bad83429bb8d2926ba62a--suttrula.netlify.app/)

Ula is the app name. Suttrula is the supplied Netlify project and hostname. No product rename was agreed. This handoff records state through app commit `1f0d968`. The documentation commit itself can trigger another preview. Always inspect the newest deploy associated with the current PR head.

### Git history and working agreement

- [x] Started from `222ed0b`, an initial README.
- [x] Built the first implementation and pushed [31be092](https://github.com/vijayakanthang/ula/commit/31be092) directly to main under the original instruction to commit to GitHub.
- [x] After the request to deliver changes as a PR, created `feat/suttrula-release` and pushed [1f0d968](https://github.com/vijayakanthang/ula/commit/1f0d968). Opened PR #1. Its diff contains the follow-up changes. The initial implementation is in its base.
- [x] Verified the PR was open and the branch clean immediately before this handoff.
- [ ] Continue on the PR branch. Commit fixes there and push normally. Keep the PR open for review. Avoid force pushes or rewriting main to rearrange the earlier work.
- [ ] After an authorized merge, verify the production deploy separately. A passing preview alone does not establish production readiness.

### Resume prompt to paste into a new session

> Read docs/HANDOFF.md in vijayakanthang/ula, branch feat/suttrula-release. Continue existing PR #1. Check the latest Netlify suttrula preview and its build log first. The previous preview reported success but returned 404 for both the homepage and API. Diagnose and fix publishing, run the local suite and remote smoke test, push fixes to the PR and report verified URLs. Keep the PR open for approval. Use subagent-driven development and one agent per page in batches where useful. Do not expose credentials, recreate the project, create another site, or overwrite main. Once deployment works, follow the prioritized remaining-feature list. Distinguish the sample, shared app, preview and production in every status report.

## 2. Completed work

### Planning and design

- [x] Reviewed the supplied ula.html, ula.zip and two versions of the written plan. The ZIP had 14 static mobile screens and a palette reference. It had no functioning backend or JS flows. Those source attachments are separate from this repository.
- [x] Mapped the proposed 26 customer screens and staff moderation flow into feature groups. The MVP consolidates related screens into eight main views with tabs, forms and dialogs.
- [x] Compared the proposed accounting rules against the Ooty example. Corrected the distinction between a zero-sum ledger and everyone having paid.
- [x] Used subagents for Money, Plan, Chat, Members, Trips, Memories, Explore and Account work. The primary developer integrated the dashboard, server, navigation, design, delivery and tests. Additional review covered permissions and release risks.
- [x] Installed the Superpowers and Ponytail skill sets in the original cloud workspace. These are local developer tools, excluded from Git. Check availability before relying on them in a fresh session. The app runs without them.

### Implemented views and files

| Done | View | What works in the MVP | Source |
|---|---|---|---|
| [x] | Trip home | Ooty sample, dates, stage, member portraits, stops, activity chat, budget usage, personal balance, packing and quick actions | [Home](../app/Home.tsx), [seed](../app/seed.ts) |
| [x] | My trips | Grouped trip cards, sample, create wizard with locally saved draft, required dates, guest names, join by code | [Trips](../app/Trips.tsx) |
| [x] | Account | Email and password registration, adult self-declaration, login, profile summary and logout | [Account](../app/Account.tsx) |
| [x] | Plan | Day schedule, stop ordering, stay details, map links, notes, packing assignments and progress | [Plan](../app/Plan.tsx) |
| [x] | Chat | Messages, replies, pins, reactions, polls and conversion into planning records | [Chat](../app/Chat.tsx) |
| [x] | Money | Shared expense editor, multiple payers, split modes, balances, pending and confirmed settlements, UPI support, budget approvals and designated tracker | [Money](../app/Money.tsx), [finance](../app/finance.ts) |
| [x] | Members | Trip details, manual stages, roles, guests, invitations and QR, private claims, open listings and request decisions | [Members](../app/Members.tsx) |
| [x] | Memories | Compressed photos, metadata, day filtering, reactions and comments, consent, public story preview, publish and unpublish | [Memories](../app/Memories.tsx) |
| [x] | Explore | Story and open-trip lists, join requests, reuse itinerary titles and per-person cost in a new trip | [Explore](../app/Explore.tsx) |

There are eight feature views alongside Home. The browser script checks **nine destinations including Home**. Earlier progress updates describing eight total pages understated that count. Presence in the UI does not mean every branch of the original specification has an automated test.

### Interface and performance

- [x] Warm paper background, dark green desktop sidebar, orange primary actions, white cards, rounded controls, mobile bottom navigation, accessible menu labels and visible focus.
- [x] Local Bricolage Grotesque and Plus Jakarta Sans fonts, Lucide icons, original illustrated train and hills hero, and locally served demo portraits. See README for portrait sources.
- [x] Page-level lazy loading, separate private photo responses, resized JPEG uploads, and conditional trip writes.
- [x] PR adds browser history and hash navigation, invite removal from the address bar, responsive preload, mobile artwork at 26,372 bytes versus 326,508 bytes desktop, service worker shell caching and security headers.
- [x] Source map for changes — [page shell](../app/page.tsx), [global CSS](../app/styles.css), [layout](../app/layout.tsx), page-specific CSS modules, [manifest](../public/manifest.webmanifest), [worker](../public/sw.js).
- [ ] Verify cold start, cache updates, offline reload, focus handling, screen readers and performance on real phones. No formal WCAG certification or Lighthouse score has been established.

## 3. How the application works

### User paths

1. **Try it immediately.** Open the homepage. The Ooty trip is a browser-local sample. Add an expense, pack an item or send a message, then reload. Changes stay in that browser. The sample cannot send real invitations.
2. **Create a shared trip.** Choose Sign in, Create account, supply a name, email and password, confirm age 18+, then open My trips and Create trip. Complete dates, add optional guest names and review. The creator becomes leader.
3. **Bring in friends.** Members provides a general invitation and individual guest claim links. Share a claim link privately with its intended holder. An existing guest retains their membership ID when claimed and keeps the corresponding financial history.
4. **Prepare and coordinate.** Open Plan for itinerary, stays, packing and notes. Use Chat to discuss activities, poll participants or convert messages to planning items. The shared client periodically reloads while visible.
5. **Manage money.** Record actual payers separately from the person logging the expense. Select participants and split method. Review Money, Balances and Settle up. Marking a payment pending reserves a transfer. Receipt confirmation changes the ledger. A mistaken pending payment can be cancelled. Ula records transfers and does not process funds.
6. **Finish and share.** Resolve debts and pending payments. The leader can mark the trip Completed. Choose approved photos, review the public plan, average cost and story, then publish. Revoke approval or unpublish to remove access. Always check public content for private information before publishing.
7. **Discover and reuse.** Explore contains public stories and open requests. Reuse creates a separate trip. It does not transfer the original group's private messages, member accounts or ledger.

### Implementation decisions and constraints

- [x] Next.js App Router, React, TypeScript, Zod, CSS modules, QR rendering, Playwright and Node tests. See [package.json](../package.json) and lockfile. Node 22 is pinned. Local verification used Node 24.22.3.
- [x] [Domain types](../app/model.ts) and [page contract](../app/contracts.ts) connect views through trip, current member, session, navigation and mutation callbacks.
- [x] [Server route](../app/api/route.ts) accepts JSON POST actions `register`, `login`, `logout`, `load`, `create`, `join`, `request`, `update`, `invite`, `guest` and `decide`. A GET with trip and photo IDs returns JPEG bytes only to an authorized member or for an approved public photo. Anonymous loads return public listings and no private trips.
- [x] [Access checks](../app/access.ts) validate permissions, expense arithmetic, edits, voting, photo consent, message ownership and settlement state. Stale trip revisions produce HTTP 409. Current recovery is refresh and retry.
- [x] Passwords use salted scrypt hashes. Account sessions use opaque HTTP-only cookies. A registered account is distinct from a trip membership. A guest cannot log in independently.
- [x] [Storage adapter](../app/api/store.ts) uses ignored local .data files on a single development server. Hosted persistence targets the site-scoped Netlify Blobs store ula-v1 with strong reads and conditional writes. See [build configuration](../next.config.mjs) and [Netlify settings](../netlify.toml).
- [x] The initial architecture proposed Supabase/PostgreSQL, OTP and Google login. This implementation instead uses email/password and a storage adapter because no Supabase project was provisioned. Do not assume migrations, Supabase RLS, WebSocket delivery or external identity verification exist.
- [x] Shared state refreshes at roughly 12-second intervals while relevant views are visible. Sample state persists locally. The service worker caches public assets. Shared writes require a network connection.
- [ ] Hosted Blobs reads and writes still need validation. The initial preview never reached the route. Do not connect untrusted previews to real private trip data.
- [ ] Current storage scans trips and limits a record to about 4.2 MB including encoded photos. JPEG responses are separate, but bytes are still stored inside the trip. Index membership, move files to private object storage, and avoid whole-record sync before scaling.

### Money invariants and reference figures

- [x] Store INR as integer paise. Equal, exact, percent and weighted-share modes must conserve the expense total. Payer totals must also equal the expense.
- [x] Individual balance equals paid minus assigned share plus confirmed sent payments minus confirmed received payments. Positive is money due back. Sum of all balances must be zero. Total still owed is the sum of positive balances.
- [x] The Ooty sample has ₹48,760.00 spent and ₹11,399.99 outstanding. The six starting balances are below. Multiple valid settlement sequences may exist.

| Member | Paid | Share | Net |
|---|---:|---:|---:|
| Vijayakanthan | ₹12,400.00 | ₹8,126.67 | +₹4,273.33 |
| Arun | ₹14,820.00 | ₹8,126.67 | +₹6,693.33 |
| Priya | ₹8,560.00 | ₹8,126.67 | +₹433.33 |
| Karthik | ₹7,200.00 | ₹8,126.67 | −₹926.67 |
| Naveen | ₹3,180.00 | ₹8,126.66 | −₹4,946.66 |
| Meena | ₹2,600.00 | ₹8,126.66 | −₹5,526.66 |

## 4. Verified results and reproduction

### Passed locally on the PR code

- [x] Optimized Next.js webpack production build, including TypeScript and static generation. The root is prerendered and /api is dynamic.
- [x] Eight Node tests passed. Four cover role and privacy checks, chat interactions, photo ownership, and resulting balances. Four cover demo arithmetic, pending transfers, parsing and split validation, and uneven multi-payer costs.
- [x] Local production API checks with two disposable accounts covered registration, login, logout, guest claim, private access, prohibited stage change, chat, stale-write rejection, expense, payment confirmation, private image, story publication and image access revocation.
- [x] Chromium verified adding a ₹240 expense, returning to the dashboard, retaining the ₹49,000 total after reload, and switching through all nine destinations with mobile overflow checks at 375px. Desktop and phone screenshots were also inspected during integration.
- [x] The deployment smoke script passed against the local production server. It checks the home page, mobile image, manifest and anonymous API isolation.
- [ ] Live production and hosted preview smoke tests remain unresolved. No real payment, external account login, load test, full offline queue or public moderation workflow has been verified.

### Commands for a fresh session

Inspect status first. Preserve unrelated edits. If the PR is still open and the local branch is absent, fetch and track the remote branch. If it has merged, use the latest main and a new branch for subsequent fixes.

```bash
cd /workspace/ula
git status -sb
git fetch origin
gh pr view 1 --json state,baseRefName,headRefName,headRefOid,statusCheckRollup
git switch feat/suttrula-release
npm ci
npm test
npm run typecheck
npm run build
npm start
```

Use a second terminal with the server on port 3000. Run session.mjs only on a disposable local instance. It creates test accounts and trip data. No cloud credentials are necessary for these local checks.

```bash
cd /workspace/ula
node tests/deployment.mjs http://localhost:3000
node tests/session.mjs
CHROMIUM_PATH=/usr/bin/chromium node tests/browser.mjs
```

If system Chromium is unavailable, install Playwright Chromium and omit CHROMIUM_PATH. For interactive development use npm run dev instead of npm start. Stop the development server before a production rebuild to avoid stale generated type files. If the default npm cache is read-only, use a writable cache such as npm_config_cache=/tmp/ula-npm. Never disable TLS checks or place account credentials in this repository.

## 5. Deployment blocker and exact next actions

### Observations

- [x] Netlify's GitHub integration was confirmed by the PR checks under the supplied suttrula project. The CLI separately reported no logged-in account. Its authorization request remained pending at the last check. Do not rely on a previous ticket or temporary file in a fresh session.
- [x] Netlify reported Deploy Preview ready for 1f0d968. The header check passed. Page and redirect checks were skipped. Direct requests to the preview root, deploy permalink, API, artwork and manifest returned Netlify 404 pages. The production root and API also returned 404.
- [x] The earlier anonymous Netlify Drop served a temporary sample page and artwork. It had no shared backend, is time limited, and is unrelated to suttrula. Do not distribute that URL as the release.
- [ ] The precise cause of the 404 is unknown. The deployment log and effective site settings have not been inspected with account access. A wrong publish directory, absent framework adapter or site override are hypotheses only.

### Priority 0 — Resume in this order

1. [ ] Run the commands below. Read the latest GitHub check URLs and inspect the exact deploy log for that head. The handoff push can replace the earlier preview.
2. [ ] Confirm the project is linked to vijayakanthang/ula, production branch main, correct deploy context, repository root base and package directory. Check for disabled builds, command overrides and ignored changes. Compare Netlify's resolved settings with netlify.toml.
3. [ ] Confirm the log shows dependency installation, Node 22, npm run build, the Next.js routes, the supported Next.js runtime adapter, generated functions and uploaded assets. Confirm the deploy has home content, /_next/static assets, public artwork and a server handler for /api. Do not publish raw .next as a static folder.
4. [ ] If the adapter is absent, consult current Netlify Next.js documentation and check version support. Use the supported automatic runtime or explicitly install/configure a compatible adapter if the log warrants it. Avoid speculative framework downgrades or a catch-all SPA redirect that masks API failures.
5. [ ] If the CLI is required, use its current login flow in the account owning suttrula. Check project identity before linking or deploying. Never request secrets in chat. A GitHub connection can build PRs without a separate CLI session.
6. [ ] Fix the diagnosed issue, rerun the local suite, commit only relevant changes and push to feat/suttrula-release. Watch the newest PR checks to completion. Inspect the live responses even if GitHub is green.
7. [ ] Require HTTP 200 and actual Ula content at the preview URL, correct assets and a successful anonymous API load. Test a private trip, guest claim and photo revocation with isolated test data before trusting hosted persistence. Confirm reloads survive fresh function invocations.
8. [ ] Update PR #1 with the verified deployment URL, checks and limitations. Leave the PR open for approval. After merge or separately authorized production release, rerun the same smoke test on suttrula.netlify.app and confirm the deployed commit.
9. [ ] If deployment stays blocked, report the latest deploy ID, exact failing step and the specific account-level change needed. Never report the site live based only on a successful build status.

```bash
gh pr checks 1
gh pr view 1 --json comments,statusCheckRollup
node tests/deployment.mjs https://deploy-preview-1--suttrula.netlify.app/
node tests/deployment.mjs https://suttrula.netlify.app/
```

On cloud machines requiring the managed proxy, Node 24 supports NODE_USE_ENV_PROXY=1. An actual Netlify HTTP 404 was observed even with the managed proxy enabled.

## 6. Remaining product work after deployment

These are planned items. They were not completed or fully tested in the initial MVP.

### Priority 1 — Protect shared data before public use

- [ ] Add verified identity, password recovery, session revocation, rate limits, invite expiry, claim revocation, audit history, export and deletion.
- [ ] Review role enforcement, guest settlement authority, leadership transfer, removal and leaving with outstanding debt. Exercise concurrent claims, votes and seat requests.
- [ ] Add abuse reporting, blocking, moderation queue, review appeals and safeguards for open trips. Confirm age and privacy obligations with qualified review. Current age check is self-declared.
- [ ] Verify image privacy, content validation, retention, public consent withdrawal and storage limits. Separate public snapshots and private storage with explicit access controls.
- [ ] Add durable accounting revisions, soft deletion and restore, personal expenses outside the shared ledger, receipts, transaction disputes and spending insight exports.

### Priority 2 — Complete core product flows

- [ ] Add day-based expense history, filters, category budgets, proposals, per-person planning, and analytics.
- [ ] Add embedded map planning, travel times, stay conflicts, personal packing, shared note conflict resolution and chat-to-expense conversion.
- [ ] Implement resumable uploads, IndexedDB write queue, idempotent operation IDs, conflict review, private real-time subscriptions and notification delivery.
- [ ] Complete lifecycle transitions, optional dates, reopening rules, leader succession, member consent and richer reusable plans.
- [ ] Create remaining dedicated experiences from the original brief, including landing, invitation preview, notifications, profile settings, insights, detailed discovery and staff screens.

### Priority 3 — Release quality

- [ ] Expand browser tests to real multi-session workflows, forms, upload errors, revocation, offline reconnection, accessibility and small screens.
- [ ] Measure first load, image transfer, route transitions, CPU and memory. Validate cloud costs and storage quotas. Add observability without collecting private trip content.
- [ ] Revisit Supabase migration, Google and phone OTP, Tamil localization, currency expansion and native clients only after product decisions. The current India-first, English, INR, adult-only assumptions need final confirmation.

**Completion criterion for the next session** — The existing PR builds on Netlify, opens a real Ula page, serves the API, passes the remote smoke check and has a verified link. Production remains a separate check after an authorized release.
