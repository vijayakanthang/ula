import test from "node:test";
import assert from "node:assert/strict";
import { generateVAPIDKeys } from "web-push";
import {
  pushSubscription,
  notifyChat,
  devices,
  vapid,
} from "../app/api/pushService";
import { save } from "../app/api/store";
import { mkdtempSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";

const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/token",
  keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) },
};
test("Web Push accepts supported services and strictly limits destination hosts", () => {
  for (const endpoint of [
    subscription.endpoint,
    "https://web.push.apple.com/unique-01",
    "https://updates.push.services.mozilla.com/wpush/v2/token",
  ]) {
    assert.ok(
      pushSubscription.safeParse({ ...subscription, endpoint }).success,
    );
  }
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/token",
    "https://fcm.googleapis.com.test.invalid/fcm/send/id",
    "https://fcm.googleapis.com@localhost/fcm/send/token",
    "https://localhost/",
  ]) {
    assert.ok(
      !pushSubscription.safeParse({ ...subscription, endpoint }).success,
    );
  }
  assert.ok(!pushSubscription.safeParse({ ...subscription, keys: {} }).success);
});

test("chat push targets only current, signed-in recipients and drops expired subscriptions", async (ctx) => {
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-push-"));
  process.chdir(dir);
  ctx.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const keys = generateVAPIDKeys();
  delete process.env.VAPID_SUBJECT;
  assert.equal(vapid(), undefined);
  Object.assign(process.env, {
    VAPID_PUBLIC_KEY: keys.publicKey,
    VAPID_PRIVATE_KEY: keys.privateKey,
    VAPID_SUBJECT: "mailto:alerts@example.org",
  });
  const send = ctx.mock.fn(
    async (sub: typeof subscription, payload?: string | Buffer | null) => {
      if (sub.endpoint.endsWith("gone")) throw { statusCode: 410 };
      return { statusCode: 201, body: "", headers: {} };
    },
  );
  await save("trip-test", {
    trip: {},
    users: {
      author: "a",
      recipient: "b",
      revoked: "c",
      expired: "d",
      gone: "e",
    },
  });
  for (const id of [
    "author",
    "recipient",
    "revoked",
    "expired",
    "gone",
    "former",
  ]) {
    const key = "account-" + id;
    await save("push-" + id, [
      {
        sid: id,
        subscription: { ...subscription, endpoint: subscription.endpoint + id },
      },
    ]);
    await save("session-" + id, {
      key,
      version: 1,
      expiry: id === "expired" ? 0 : Date.now() + 60000,
    });
    await save(key, { profile: { id }, version: id === "revoked" ? 2 : 1 });
  }
  await notifyChat("test", "former", send);
  assert.equal(send.mock.calls.length, 0);
  await notifyChat("test", "author", send);
  const payloads = send.mock.calls.map((c) => c.arguments);
  assert.equal(payloads.length, 2);
  assert.deepEqual(
    payloads.map(([s]) => s.endpoint).sort(),
    ["gone", "recipient"].map((x) => subscription.endpoint + x),
  );
  assert.ok(payloads.every((args) => args[1] === "chat"));
  for (const id of ["gone", "expired", "revoked"])
    assert.equal((await devices(id)).list.length, 0);
});

test("push opt-in requires a signed-in same-site user and can be revoked", async (ctx) => {
  const { NextRequest } = await import("next/server");
  const { POST, GET } = await import("../app/api/push/route");
  const { hash } = await import("../app/api/accounts");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-push-api-"));
  process.chdir(dir);
  ctx.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const pair = generateVAPIDKeys();
  Object.assign(process.env, {
    VAPID_PUBLIC_KEY: pair.publicKey,
    VAPID_PRIVATE_KEY: pair.privateKey,
    VAPID_SUBJECT: "mailto:alerts@example.org",
  });
  await save("account-test", { profile: { id: "test" }, version: 1 });
  await save("session-" + hash("sid"), {
    key: "account-test",
    version: 1,
    expiry: Date.now() + 60000,
  });
  const url = "https://example.org/api/push";
  const headers = { "content-type": "application/json", cookie: "ula=sid" };
  const post = (
    user: string,
    sub: typeof subscription | null,
    site = "same-origin",
  ) =>
    POST(
      new NextRequest(url, {
        method: "POST",
        headers: { ...headers, "sec-fetch-site": site },
        body: JSON.stringify({ user, subscription: sub }),
      }),
    );
  const state = async () =>
    (await GET(new NextRequest(url, { headers }))).json();
  assert.equal((await GET(new NextRequest(url))).status, 401);
  assert.equal((await post("other", subscription)).status, 409);
  assert.equal((await post("test", subscription, "cross-site")).status, 403);
  assert.equal((await post("test", subscription)).status, 204);
  assert.deepEqual(await state(), { enabled: true, publicKey: pair.publicKey });
  assert.equal((await post("test", null)).status, 204);
  assert.deepEqual(await state(), {
    enabled: false,
    publicKey: pair.publicKey,
  });
});
