import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { read, save } from "../app/api/store";
import { NextRequest } from "next/server";
import { POST as auth } from "../app/api/route";
import { GET, POST } from "../app/api/community/route";
import { GET as ideas, POST as discuss } from "../app/api/ideas/route";
test("profile consent, private notifications, follows and blocking", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-social-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const run = async (
    cookie: string,
    fn: typeof GET,
    data?: object,
    query = "",
    status = 200,
  ) => {
    const response = await fn(
      new NextRequest("https://example.org/api" + query, {
        method: data ? "POST" : "GET",
        headers: { "Content-Type": "application/json", cookie },
        body: data ? JSON.stringify(data) : undefined,
      }),
    );
    assert.equal(response.status, status);
    return response.json();
  };
  async function signup(name: string) {
    const response = await auth(
      new NextRequest("https://example.org/api", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "register",
          data: {
            name,
            username: name,
            password: crypto.randomUUID(),
            birth_date: "1990-01-01",
          },
        }),
      }),
    );
    return response.headers.get("set-cookie")!.split(";")[0];
  }
  const a = await signup("Anu"),
    b = await signup("Ravi");
  const profile = {
    handle: "wander",
    name: "Sunny",
    bio: "Beach walks",
    interests: "Food, hikes",
    cover: "coast",
  };
  const query = "?handle=wander";
  await run("", GET, undefined, query, 404);
  await run(
    a,
    POST,
    { action: "publish", ...profile, cover: "https://invalid.example" },
    "",
    400,
  );
  await run(a, POST, { action: "publish", ...profile });
  const anon = await run("", GET, undefined, query);
  assert.deepEqual(anon.profile, profile);
  assert.equal(anon.user, null);
  await run(b, POST, { action: "publish", ...profile }, "", 409);
  await run(b, POST, { action: "follow", handle: "wander" });
  assert.deepEqual((await run(b, GET)).following, ["wander"]);
  const host = (await run(a, GET)).user.id;
  const id = crypto.randomUUID();
  const key = "trip-" + id;
  const trip = {
    id,
    place: "Secret place",
    members: [{ id: "leader", role: "Leader", name: "Secret name" }],
    open: { title: "Secret draft" },
  };
  const record = {
    trip,
    users: { [host]: "leader" },
    published_trips: {
      place: "Coast",
      open: { title: "Beach walks", seats: 3 },
    },
    pending: {},
  };
  await save(key, record);
  const hostQuery = "?id=" + id + "&kind=open";
  const feature = { action: "feature", id, kind: "open" };
  assert.deepEqual(await run("", GET, undefined, hostQuery), {});
  await run(b, POST, feature, "", 403);
  await run(a, POST, { ...feature, kind: "public" }, "", 403);
  await run(a, POST, feature);
  assert.deepEqual(await run("", GET, undefined, hostQuery), {
    handle: "wander",
  });
  const linked = await run("", GET, undefined, query);
  assert.equal(linked.trips[0].title, "Beach walks");
  assert(!JSON.stringify(linked).includes("Secret"));
  assert.deepEqual(
    (await run(b, GET, undefined, "?following=0")).trips,
    linked.trips,
  );
  await save(
    key,
    { ...record, safety: { hidden: true } },
    (await read(key)).etag,
  );
  assert.deepEqual((await run("", GET, undefined, query)).trips, []);
  assert.deepEqual(await run("", GET, undefined, hostQuery), {});
  assert.deepEqual((await run(b, GET, undefined, "?following=0")).trips, []);
  await save(key, record, (await read(key)).etag);
  await run(a, discuss, { action: "post", place: "Ooty", text: "Weekend?" });
  const post = (await run("", ideas)).posts[0];
  assert.equal(post.handle, "wander");
  const thread = "?thread=" + post.created + "-" + post.id;
  await run(b, discuss, { action: "interest" }, thread);
  await run(b, discuss, { action: "reply", text: "Count me in" }, thread);
  const inbox = await run(a, GET, undefined, "?inbox=1");
  assert.equal(inbox.inbox.length, 2);
  assert.deepEqual(Object.keys(inbox).sort(), ["inbox", "seen"]);
  assert.equal(inbox.inbox[0].by, undefined);
  assert.equal((await run(b, GET)).inbox.length, 0);
  const count = (cookie: string) => run(cookie, GET, undefined, "?summary=1");
  await run("", GET, undefined, "?summary=1", 401);
  assert.deepEqual(await count(a), { unread: 2 });
  assert.deepEqual(await count(b), { unread: 0 });
  await run(a, POST, { action: "seen" });
  assert.deepEqual(await count(a), { unread: 0 });
  await run("", GET, undefined, "", 401);
  await run(b, POST, { action: "report", handle: "wander" });
  assert.equal((await run(b, GET)).following.length, 0);
  assert.equal((await run(b, ideas)).posts.length, 0);
  await run(b, discuss, { action: "reply", text: "Hi" }, thread, 403);
  assert.deepEqual(await run(b, GET, undefined, hostQuery), {});
  await run("", GET, undefined, "?blocked=0", 401);
  assert.deepEqual((await run(b, GET, undefined, "?blocked=0")).handles, [
    "wander",
  ]);
  await run(a, POST, { action: "hide" });
  assert.deepEqual((await run(b, GET, undefined, "?blocked=0")).handles, []);
  assert.deepEqual(await run("", GET, undefined, hostQuery), {});
  await run("", GET, undefined, query, 404);
  assert.equal((await run("", ideas)).posts[0].handle, undefined);
});
