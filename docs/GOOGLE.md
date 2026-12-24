# Google OAuth 2.0 for Suttrula

1. In [Google Auth Platform](https://console.cloud.google.com/auth/clients), configure branding, audience and test users as appropriate. Create a **Web application** client. Register the exact redirect URI `https://suttrula.netlify.app/api/identity`. Save, then download the client JSON.
2. In [GitHub Actions secrets](https://github.com/vijayakanthang/ula/settings/secrets/actions), add two repository secrets. Paste the complete downloaded JSON as `GOOGLE_OAUTH_JSON` and a Netlify personal access token with access to Suttrula as `NETLIFY_AUTH_TOKEN`. Use a short lifetime for the token. Avoid chat, commits, Actions inputs and logs for credentials.
3. Once merged to main, run [Configure Google OAuth](https://github.com/vijayakanthang/ula/actions/workflows/google-oauth.yml) on main. Changing secrets alone does not trigger a run. The workflow updates the production context for GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET and ULA_ORIGIN, then requests a production build. Netlify stores those values separately. Rotating them in GitHub requires another run. Removing a GitHub secret does not remove the Netlify copy.
4. Check the production deployment, then open Account and choose Continue with Google. New users confirm age and choose a display name suggested by Google. Google-only accounts use no Ula password. Sign out and sign back in with Google before changing sensitive settings if the ten-minute verification period has elapsed. Password users must link Google in Account before using Google sign-in. If emails differ, use the linked Google option with your Ula address.
5. Confirm cancellation, returning sign-in, sign-out and unlinking with test accounts. To disable, remove the two Google values from Netlify and redeploy. Preserve ULA_ORIGIN for phone sign-in.

The server exchanges an authorization code with PKCE and checks the verified email and stable Google subject. The flow uses HTTP-only cookies and does not save Google access tokens. No client secret belongs in public Next.js variables.

## Local callback regression test

After npm run build, start a disposable local server with simulated Google responses.

```sh
ULA_ORIGIN=http://localhost:3025 GOOGLE_CLIENT_ID=fixture GOOGLE_CLIENT_SECRET=fixture node --require ./tests/google-stub.cjs node_modules/next/dist/bin/next start -H localhost -p 3025
```

Run `node tests/google-browser.mjs` in a second terminal. Restart that test server before repeating the test to get a new fixture email. Never use the stub in a deployment.
