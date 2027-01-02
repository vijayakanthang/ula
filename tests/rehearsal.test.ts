import assert from "node:assert/strict";
import test from "node:test";
import { demo } from "@/lib/domain/seed";
import { collect, reconcile, sandbox } from "../scripts/rehearsal";

test("relational staging checks parity, rollback, source drift and RLS", async () => {
  const uid = crypto.randomUUID(),
    auth = crypto.randomUUID();
  const trip = demo();
  trip.id = crypto.randomUUID();
  trip.revision = 1;
  trip.photos = [];
  const records: Record<string, any> = {
    "account-deleted": { deleted: true },
    "username-test": { profile: { id: uid, name: "Anu" }, digest: "PRIVATE" },
    ["trip-" + trip.id]: { trip, users: { [uid]: trip.members[0].id } },
    "trip-removed": { removed: true },
  };
  let etag = "1";
  const { batch, checkSource, skipped } = await collect({
    keys: async (p) => Object.keys(records).filter((k) => k.startsWith(p)),
    read: async (k) => ({ data: records[k], etag }),
  });
  assert.equal(skipped, 2);
  assert.ok(!JSON.stringify(batch).includes("PRIVATE"));
  await checkSource();
  etag = "2";
  await assert.rejects(checkSource, /Source changed/);
  const db = await sandbox();
  try {
    const broken = structuredClone(batch);
    broken.payments.push({});
    await assert.rejects(
      db.transaction((tx) => reconcile(tx.query.bind(tx), broken, "import")),
    );
    const counts = await db.transaction((tx) =>
      reconcile(tx.query.bind(tx), batch, "import"),
    );
    assert.equal(counts.trips, 1);
    await assert.rejects(
      db.transaction((tx) => reconcile(tx.query.bind(tx), batch, "import")),
      /empty/,
    );
    await reconcile(db.query.bind(db), batch, "verify");
    await db.query("update ula.trips set revision=revision+1");
    await assert.rejects(
      reconcile(db.query.bind(db), batch, "verify"),
      /Parity/,
    );
    await db.query("insert into auth.users(id) values ($1)", [auth]);
    await db.query("update ula.profiles set auth_id=$1 where id=$2", [
      auth,
      uid,
    ]);
    await db.exec("set role authenticated");
    for (const [sub, n] of [
      [auth, 1],
      [crypto.randomUUID(), 0],
    ] as const) {
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        sub,
      ]);
      assert.equal((await db.query("select * from ula.trips")).rows.length, n);
      await assert.rejects(db.query("select * from ula.messages"));
      await assert.rejects(db.query("update ula.trips set revision=42"));
    }
    await db.exec("reset role;set role anon");
    await assert.rejects(db.query("select * from ula.trips"));
  } finally {
    await db.close();
  }
});

test("only rehearsal may quarantine trips with inline media", async () => {
  const trip = demo();
  trip.id = crypto.randomUUID();
  trip.photos[0].src = "data:image/jpeg;base64,invalid";
  const source = {
    keys: async (prefix: string) =>
      prefix === "trip-" ? [prefix + trip.id] : [],
    read: async () => ({ data: { trip, users: {} }, etag: "test" }),
  };
  const audit = await collect(source, true);
  assert.equal(audit.blockedByInlineMedia, 1);
  assert.equal(audit.batch.trips.length, 0);
  await assert.rejects(collect(source));
});
