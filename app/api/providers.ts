export function identityProviders() {
  const e = process.env;
  return {
    google: !!(e.GOOGLE_CLIENT_ID && e.GOOGLE_CLIENT_SECRET),
    phone: !!(
      e.TWILIO_ACCOUNT_SID &&
      e.TWILIO_AUTH_TOKEN &&
      e.TWILIO_VERIFY_SERVICE_SID
    ),
  };
}
