# Ula verification

Use Node 22 per .nvmrc and a clean isolated checkout without production environment variables. Review package scripts before installing dependencies. Local integration tests write disposable accounts and trips.

Run npm ci, npm test, npm run build and npm run typecheck. Start the production build with npm start -- -p 3000. In a second terminal run the following against this local server only.

```sh
node tests/session.mjs
node tests/livechat.mjs
npx playwright test --workers=3 --timeout=55000
```

Unset TEST_URL and ULA_CHAT_PORT for local defaults. Browser tests default to /usr/bin/chromium. On other systems run npx playwright install chromium and set CHROMIUM_PATH to the path printed by the following command.

```sh
node -p "require('playwright').chromium.executablePath()"
```

For an authorized preview run node tests/deployment.mjs with the explicit HTTPS preview URL as its argument. Omitting it targets production. Do not run account-creating suites on a hosted site.
Record skips separately, especially provider-dependent Google OAuth. Include the tested SHA, browser widths, failures and follow-ups. GitHub Actions covers unit tests, build, types and local sessions. Browser checks remain part of the IDE handoff.
