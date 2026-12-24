import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { hash, identify, passwordFields } from "../app/api/accounts";
import { read, save } from "../app/api/store";
import { POST, GET } from "../app/api/identity/route";

test("Linked Google and SMS sign-in require valid one-use challenges", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-auth-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const origin = "https://test.example.org",
    url = origin + "/api/identity",
    phone = "+12025550101";
  Object.assign(process.env, {
    ULA_ORIGIN: origin,
    GOOGLE_CLIENT_ID: "test",
    GOOGLE_CLIENT_SECRET: "test",
    TWILIO_ACCOUNT_SID: "test",
    TWILIO_AUTH_TOKEN: "test",
    TWILIO_VERIFY_SERVICE_SID: "test",
  });
  t.mock.method(
    globalThis,
    "fetch",
    async (endpoint: string, init: RequestInit) => {
      if (endpoint.endsWith("/token"))
        return Response.json({ access_token: "test" });
      if (endpoint.endsWith("/userinfo"))
        return Response.json({
          sub: "google-user",
          email: "new@example.org",
          email_verified: true,
        });
      const code = (init.body as URLSearchParams).get("Code");
      return Response.json({
        to: phone,
        status: code === "123456" ? "approved" : "pending",
      });
    },
  );
  const email = "signed@example.org",
    key = "account-" + hash(email),
    version = "v1",
    password = "long-password";
  await save(key, {
    profile: { id: "abc" },
    version,
    ...(await passwordFields(password)),
  });
  await save("session-" + hash("sid"), {
    key,
    version,
    expiry: Date.now() + 60000,
  });
  const post = (data: object, cookie: string) =>
    POST(
      new NextRequest(url, {
        method: "POST",
        headers: { origin, cookie, "content-type": "application/json" },
        body: JSON.stringify(data),
      }),
    );
  for (const provider of ["google", "phone"]) {
    for (const action of ["link", "login"]) {
      const session = action === "link" ? "ula=sid; " : "";
      const start = await post(
        { provider, action, email, password, phone },
        session,
      );
      assert.equal(start.status, 200);
      const cookie =
        session + "ula-identity=" + start.cookies.get("ula-identity")!.value;
      let finish: () => Promise<Response>;
      if (provider === "google") {
        const state = new URL((await start.json()).redirect).searchParams.get(
          "state",
        );
        const callback = (s: string) =>
          GET(
            new NextRequest(url + "?code=fixture&state=" + s, {
              headers: { cookie },
            }),
          );
        assert.match(
          (await callback("invalid")).headers.get("location")!,
          /failed/,
        );
        finish = () => callback(state!);
      } else {
        const check = (code: string) =>
          post({ action: "check", provider, phone, code }, cookie);
        assert.equal((await check("000000")).status, 400);
        finish = () => check("123456");
      }
      const result = await finish();
      assert.equal(result.status, provider === "google" ? 303 : 200);
      assert.ok((await read(key))!.data.identities[provider]);
      if (action === "login") {
        const sid = result.headers
          .get("set-cookie")
          ?.match(/ula=([a-f0-9]+)/)?.[1];
        assert.ok(sid);
        assert.equal(
          (
            await identify(
              new NextRequest(url, { headers: { cookie: "ula=" + sid } }),
            )
          ).user?.id,
          "abc",
        );
      }
      const replay = await finish();
      assert.ok(
        replay.status === 400 ||
          replay.headers.get("location")?.includes("failed"),
      );
      if (provider === "phone" && action === "link") {
        const k = "id-limit-" + hash("minute-" + hash(phone)),
          row = await read(k);
        await save(k, { until: 0 }, row!.etag);
      }
    }
  }
  async function direct() {
    const start = await post({ action: "google" }, "");
    const auth = new URL((await start.json()).redirect);
    assert.equal(auth.searchParams.get("scope"), "openid email");
    const cookie = "ula-google=" + start.cookies.get("ula-google")!.value;
    const state = auth.searchParams.get("state");
    return GET(
      new NextRequest(url + "?code=test&state=" + state, {
        headers: { cookie },
      }),
    );
  }
  const setup = await direct();
  assert.match(setup.headers.get("location")!, /identity=setup/);
  const setupCookie = "ula-google=" + setup.cookies.get("ula-google")!.value;
  const input = {
    action: "completeGoogle",
    name: "Traveler",
    adult: true,
    password,
  };
  assert.equal(
    (await post({ ...input, adult: false }, setupCookie)).status,
    400,
  );
  assert.equal((await post(input, setupCookie)).status, 200);
  assert.equal((await post(input, setupCookie)).status, 400);
  const signedIn = await direct();
  assert.match(signedIn.headers.get("location")!, /#Trips/);
  assert.ok(signedIn.cookies.get("ula"));
  const newKey = "account-" + hash("new@example.org");
  const account = await read(newKey);
  assert.equal(account!.data.profile.verified, true);
  await save(newKey, { ...account!.data, identities: {} }, account!.etag);
  const refused = await direct();
  assert.match(refused.headers.get("location")!, /identity=link/);
  assert.equal(refused.cookies.get("ula"), undefined);
});
