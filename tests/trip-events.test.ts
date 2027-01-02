import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/chat/route";
import { hash } from "@/server/accounts";
import { read, save } from "@/server/store";
import { demo } from "@/lib/domain/seed";

test("invalidation streams are private, opt-in, payload-free and stop on revocation", async (t) => {
  assert.notEqual(process.env.NETLIFY, "true");
  assert.notEqual(process.env.ULA_STORE, "netlify");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-events-"));
  const before = process.env.ULA_TRIP_EVENTS;
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
    if (before === undefined) delete process.env.ULA_TRIP_EVENTS;
    else process.env.ULA_TRIP_EVENTS = before;
  });
  const sid = crypto.randomUUID(),
    user = crypto.randomUUID(),
    id = crypto.randomUUID();
  const trip = { ...demo(), id, revision: 3 };
  const record = { trip, users: { [user]: trip.members[0].id } };
  await save("session-" + hash(sid), {
    key: "account-test",
    expiry: Date.now() + 60000,
    version: 1,
  });
  await save("account-test", { profile: { id: user }, version: 1 });
  await save("trip-" + id, record);
  const listen = (suffix = "&events=1", since = 0, cookie = sid) =>
    GET(
      new NextRequest(
        "https://ula.test/api/chat?trip=" + id + "&since=" + since + suffix,
        { headers: { cookie: "ula=" + cookie } },
      ),
    );
  delete process.env.ULA_TRIP_EVENTS;
  assert.match(await (await listen()).text(), /Ooty getaway/);
  process.env.ULA_TRIP_EVENTS = "invalidate";
  assert.match(await (await listen("")).text(), /Ooty getaway/);
  assert.equal((await listen("&events=1", 0, "invalid")).status, 404);
  const response = await listen();
  assert.match(
    response.headers.get("cache-control") ?? "",
    /private, no-store/,
  );
  assert.equal(
    await response.text(),
    "retry: 800\n: ready\n\nevent: changed\ndata: {}\n\n",
  );
  const stream = await listen("&events=1", 3);
  const row = await read("trip-" + id);
  assert.ok(
    await save(
      "trip-" + id,
      { ...record, users: {}, trip: { ...trip, revision: 4 } },
      row!.etag,
    ),
  );
  assert.equal(
    await stream.text(),
    "retry: 800\n: ready\n\nevent: revoked\ndata: {}\n\n",
  );
  assert.equal((await listen()).status, 404);
});
