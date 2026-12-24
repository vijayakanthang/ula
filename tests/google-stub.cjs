// Local integration tests only. Never preload in a hosted environment.
if (
  process.env.NETLIFY ||
  process.env.ULA_STORE === "netlify" ||
  process.env.ULA_ORIGIN !== "http://localhost:3025" ||
  process.env.GOOGLE_CLIENT_ID !== "fixture"
)
  throw Error("Local Google fixture only");
process.env.TEST_EMAIL = "fixture-" + crypto.randomUUID() + "@example.org";
const original = global.fetch;
global.fetch = async function (input, ...args) {
  const url = typeof input === "string" ? input : input.url;
  if (url === "https://oauth2.googleapis.com/token")
    return Response.json({ access_token: "fixture" });
  if (url === "https://openidconnect.googleapis.com/v1/userinfo")
    return Response.json({
      sub: "fixture",
      name: "Test traveler",
      email: process.env.TEST_EMAIL,
      email_verified: true,
    });
  return original(input, ...args);
};
