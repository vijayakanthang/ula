import { strict as assert } from "node:assert";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { discard, read, saveVariant, sizes, variant } from "@/server/store";
import { stage, photoBytes, attachPhotos } from "@/server/media";
import type { Trip } from "@/lib/domain/model";

test("private storage mirrors and verifies access paths, handles older photos and recovers interrupted stages", async (t) => {
  const previous = { ...process.env };
  const trip = {
    id: crypto.randomUUID(),
    revision: 2,
    photos: [],
  } as unknown as Trip;
  const legacy = "media-" + trip.id;
  const jpeg =
    "data:image/jpeg;base64," +
    readFileSync("tests/sample.jpg").toString("base64");
  const objects = new Map<string, Uint8Array>();
  const origin = "https://abcdefghijklmnopqrst.supabase.co";
  let fail = "",
    partial = "";
  t.mock.method(globalThis, "fetch", async (url: string, init: RequestInit) => {
    const root = origin + "/storage/v1/object/ula-media";
    assert.ok(url === root || url.startsWith(root + "/"));
    assert.equal(new Headers(init.headers).get("apikey"), "sb_secret_fixture");
    assert.equal(init.cache, "no-store");
    assert.equal(init.redirect, "error");
    const key = url.slice(root.length + 1);
    if (fail === init.method) return new Response(null, { status: 503 });
    if (init.method === "DELETE") {
      for (const path of JSON.parse(String(init.body)).prefixes)
        objects.delete(path);
      return Response.json([]);
    }
    if (init.method === "POST") {
      partial = key.replace(/^variant-/, "").replace(/-(thumb|card|full)$/, "");
      if (fail === "card" && key.endsWith("-card"))
        return new Response(null, { status: 503 });
      objects.set(
        key,
        new Uint8Array(await new Response(init.body).arrayBuffer()),
      );
      return Response.json({});
    }
    const bytes = objects.get(key);
    return bytes
      ? new Response(Uint8Array.from(bytes))
      : Response.json(
          { error: "not_found", message: "Object not found" },
          { status: 400 },
        );
  });
  try {
    delete process.env.ULA_MEDIA_STORE;
    await saveVariant(legacy, "thumb", Buffer.from([5]));
    process.env.ULA_MEDIA_STORE = "supabase";
    process.env.NEXT_PUBLIC_SUPABASE_URL = origin;
    delete process.env.SUPABASE_SECRET_KEY;
    await assert.rejects(variant(legacy, "thumb"));
    process.env.SUPABASE_SECRET_KEY = "sb_secret_fixture";
    assert.deepEqual(
      new Uint8Array((await variant(legacy, "thumb"))!),
      Uint8Array.from([5]),
    );
    fail = "GET";
    await assert.rejects(variant(legacy, "thumb"));
    fail = "card";
    process.env.ULA_MEDIA_STORE = "mirror";
    await assert.rejects(stage(trip, "owner", "test", jpeg));
    assert.ok(partial);
    assert.ok(await read(partial));
    await assert.rejects(
      attachPhotos(
        trip,
        { ...trip, photos: [{ src: partial, id: "test" }] } as Trip,
        "owner",
      ),
    );
    fail = "";
    const src = await stage(trip, "owner", "test", jpeg);
    assert.equal(src, partial);
    assert.equal(objects.size, 3);
    for (const size of sizes) {
      const legacyBytes = await photoBytes(src, size);
      process.env.ULA_MEDIA_STORE = "supabase";
      assert.deepEqual(await photoBytes(src, size), legacyBytes);
      process.env.ULA_MEDIA_STORE = "mirror";
    }
    fail = "DELETE";
    await assert.rejects(discard(src));
    assert.ok(await read(src));
    fail = "";
    await discard(src);
    assert.equal(objects.size, 0);
    assert.equal(await read(src), null);
    assert.equal(await photoBytes(src), null);
  } finally {
    delete process.env.ULA_MEDIA_STORE;
    await discard(legacy);
    if (partial) await discard(partial);
    process.env = previous;
  }
});

test("restrictive bucket policies protect media even with broad project grants", async () => {
  const { PGlite } = await import("@electric-sql/pglite");
  const db = new PGlite();
  try {
    await db.exec(`
    create role anon;
    create role authenticated;
    create schema storage;
    create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
    create table storage.objects(bucket_id text);
    alter table storage.objects enable row level security;
    alter table storage.buckets enable row level security;
    grant usage on schema storage to anon, authenticated;
    grant all on all tables in schema storage to anon, authenticated;
    create policy allow_existing on storage.objects for all using(true);
    create policy allow_existing on storage.buckets for all using(true);
    insert into storage.objects values ('unrelated'),('ula-media');
  `);
    await db.exec(
      readFileSync("supabase/migrations/20261228000300_media.sql", "utf8"),
    );
    assert.deepEqual(
      (
        await db.query(
          "select public from storage.buckets where id='ula-media'",
        )
      ).rows,
      [{ public: false }],
    );
    for (const role of ["anon", "authenticated"]) {
      await db.exec("set role " + role);
      assert.deepEqual(
        (await db.query("select bucket_id from storage.objects")).rows,
        [{ bucket_id: "unrelated" }],
      );
      assert.deepEqual(
        (
          await db.query(
            "update storage.buckets set public=true where id='ula-media' returning id",
          )
        ).rows,
        [],
      );
      await assert.rejects(
        db.exec("insert into storage.objects values('ula-media')"),
        /row-level security/,
      );
      await db.exec("reset role");
    }
  } finally {
    await db.close();
  }
});
