import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { NextRequest } from "next/server";

const prevCwd = process.cwd();
const dataDir = mkdtempSync(path.join(tmpdir(), "ula-direct-test-"));
process.chdir(dataDir);
process.env.ULA_STORE = "local";

async function loadApi() {
  const [{ GET, POST }, { hash }, { save }] = await Promise.all([
    import("../app/api/direct/route"),
    import("../app/api/accounts"),
    import("../app/api/store"),
  ]);
  return { GET, POST, hash, save };
}

async function seedUser(
  hash: (v: string) => string,
  save: (k: string, d: unknown, e?: string) => Promise<boolean>,
  id: string,
  name: string,
  handle: string,
  following: string[],
) {
  const sid = crypto.randomUUID();
  const key = "account-" + hash(handle + "@example.org");
  await save(key, {
    profile: { id, name, email: handle + "@example.org" },
    version: "v1",
    digest: "x",
    salt: "y",
  });
  await save("session-" + hash(sid), {
    key,
    version: "v1",
    expiry: Date.now() + 600_000,
  });
  await save("traveller-" + handle, { uid: id });
  await save("alias-" + id, { handle });
  await save("community-" + id, {
    name,
    handle,
    bio: "",
    cover: "hills",
    interests: [],
    featured: [],
    following,
    blocked: [],
    inbox: [],
    seen: 0,
  });
  return `ula=${sid}`;
}

test.after(() => {
  process.chdir(prevCwd);
  rmSync(dataDir, { recursive: true, force: true });
});

test("direct message rejects reusing an id for a different recipient and accepts charset content-type", async () => {
  const { GET, POST, hash, save } = await loadApi();
  const alice = await seedUser(hash, save, crypto.randomUUID(), "Alice", "alice_t", ["bob_t", "carol_t"]);
  await seedUser(hash, save, crypto.randomUUID(), "Bob", "bob_t", ["alice_t"]);
  await seedUser(hash, save, crypto.randomUUID(), "Carol", "carol_t", ["alice_t"]);

  const msgId = crypto.randomUUID();
  const first = await POST(
    new NextRequest("http://localhost/api/direct", {
      method: "POST",
      headers: {
        cookie: alice,
        "content-type": "application/json; charset=utf-8",
      },
      body: JSON.stringify({ handle: "bob_t", id: msgId, text: "Hello Bob" }),
    }),
  );
  assert.equal(first.status, 200);

  // Same recipient + same id -> idempotent 200
  const retry = await POST(
    new NextRequest("http://localhost/api/direct", {
      method: "POST",
      headers: { cookie: alice, "content-type": "application/json" },
      body: JSON.stringify({ handle: "bob_t", id: msgId, text: "Hello Bob" }),
    }),
  );
  assert.equal(retry.status, 200);

  // Different recipient + reused id -> must conflict (409), not silently succeed
  const reuse = await POST(
    new NextRequest("http://localhost/api/direct", {
      method: "POST",
      headers: { cookie: alice, "content-type": "application/json" },
      body: JSON.stringify({ handle: "carol_t", id: msgId, text: "Hello Carol" }),
    }),
  );
  assert.equal(reuse.status, 409);

  // Carol must NOT have received Alice's message
  const carolThread = await GET(
    new NextRequest("http://localhost/api/direct?handle=carol_t", {
      headers: { cookie: alice },
    }),
  );
  assert.equal(carolThread.status, 200);
  const carolData = await carolThread.json();
  assert.equal(carolData.messages.length, 0);
});
