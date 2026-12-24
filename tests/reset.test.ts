import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { hash, identify, matches, passwordFields } from "../app/api/accounts";
import { read, save } from "../app/api/store";
import { requestReset, redeemReset } from "../app/api/resetEmail";
import { POST } from "../app/api/verify/route";

test("Only verified addresses can receive one-use resets and prior sessions are revoked", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-reset-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  process.env.RESEND_API_KEY = "fixture";
  process.env.ULA_EMAIL_FROM = "test@example.org";
  const sent: string[] = [];
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    assert.equal(url, "https://api.resend.com/emails");
    sent.push(JSON.parse(String(init.body)).text);
    return new Response("{}");
  });
  const email = "reader@example.org",
    key = "account-" + hash(email),
    version = "v1";
  await save(key, {
    profile: { id: "abc" },
    ...(await passwordFields("initial-password")),
    version,
    recovery: "old",
    identities: { phone: "test" },
  });
  await save("session-" + hash("sid"), {
    key,
    version,
    expiry: Date.now() + 60000,
  });
  const req = (code?: string) =>
    new NextRequest("http://localhost/api/verify", {
      method: "POST",
      headers: { cookie: "ula=sid", "content-type": "application/json" },
      body: JSON.stringify({ email, code }),
    });
  await requestReset(email);
  assert.equal(sent.length, 0);
  assert.equal((await POST(req())).status, 200);
  assert.equal((await POST(req(sent[0].match(/\d{6}/)![0]))).status, 200);
  await requestReset(email);
  await requestReset(email);
  assert.equal(sent.length, 2);
  const code = sent[1].split("\n")[2],
    password = "long-test-password";
  assert.equal(await redeemReset(email, "wrong", password), false);
  assert.equal(await redeemReset(email, code, password), true);
  assert.equal(await redeemReset(email, code, password), false);
  assert.equal((await identify(req())).user, null);
  const updated = (await read(key))!.data;
  assert.ok(await matches(password, updated));
  assert.equal(updated.recovery, undefined);
  assert.equal(updated.identities, undefined);
  const googleEmail = "google@example.org";
  await save("account-" + hash(googleEmail), {
    profile: { id: "def", verified: true },
    version,
    identities: { google: "subject" },
  });
  await requestReset(googleEmail);
  assert.equal(sent.length, 2);
  await save("reset-def", { digest: hash(code), sent: Date.now(), version });
  assert.equal(await redeemReset(googleEmail, code, password), false);
});
