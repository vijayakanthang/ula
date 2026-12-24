# Phase 1 release checklist

The app supports password accounts without external providers. Configure the following in Netlify for the intended deployment context. Keep credentials in function environment settings, separate from untrusted previews. Redeploy after configuration. Use separate provider projects, a test origin and isolated storage for end-to-end checks.

| Feature | Configuration | Acceptance check |
| --- | --- | --- |
| Google | Set ULA_ORIGIN to the canonical HTTPS origin, GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET. See [Google setup](GOOGLE.md) for direct sign-up and GitHub secrets. Register the web callback at https://suttrula.netlify.app/api/identity for production. | Register with email, link from Account with your password, then sign out and sign in using your Ula email and Google. Check cancellation and unlink. |
| SMS | Set ULA_ORIGIN, TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_VERIFY_SERVICE_SID. Configure geographic restrictions and spend alerts in Twilio. | Link a number with country code from Account. Sign in with email, number and SMS code. Check incorrect and reused codes. |
| Email | Configure RESEND_API_KEY and ULA_EMAIL_FROM with a verified domain. | Verify a mailbox, request a reset and redeem within ten minutes. Confirm prior sessions, keys and linked methods stop working. |
| Push | Generate a stable VAPID key pair privately using web-push generate-vapid-keys. Set VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT with a mailto contact. | Enable chat push, close the app and send from a second member. Verify no message text appears and test opt-out, removal and sign-out. |
| Policies | Supply ULA_CONTACT_EMAIL at build time. | Review /privacy and /terms with the operator for jurisdiction, retention, support and applicable legal requirements. |

## Checks before general release

- Run npm test, npm run typecheck, npm run build and npm start. In another shell run bash tests/smoke.sh on a disposable local server. Tests simulate Google, Twilio, Resend and push delivery. The chat test uses two local browser sessions.
- Verify two-way chat and reconnection on the actual hosting runtime. Monitor function duration and storage operations. The short server-sent event stream uses metadata polling and falls back to normal refresh.
- Repeat account, trip, upload, chat and notification checks on Android Chrome and an iOS Home Screen installation with Web Push support. Record OS, browser and results. Browser viewport emulation alone cannot verify these.
- Review production permissions, secrets isolation, session revocation, provider quotas, logging, backup retention and abuse controls. Dependency scanning and automated access tests cover only part of this review.
