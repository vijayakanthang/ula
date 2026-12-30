import { readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { z } from "zod";
import { tripRows } from "./tripRows";

const tables = [
  "profiles",
  "trips",
  "memberships",
  "itinerary_items",
  "expenses",
  "payments",
  "messages",
  "photos",
] as const;
type Batch = Record<(typeof tables)[number], unknown[]>;
type Source = {
  keys(prefix: string): Promise<string[]>;
  read(key: string): Promise<{ data: any; etag: string } | null>;
};
type Query = (sql: string, parameters?: string[]) => Promise<{ rows: any[] }>;
const profile = z.object({ id: z.uuid(), name: z.string().trim().min(1) });
const prefixes = ["account-", "username-", "trip-"];

export async function collect(source: Source, audit = false) {
  const batch: Batch = {
    profiles: [],
    trips: [],
    memberships: [],
    itinerary_items: [],
    expenses: [],
    payments: [],
    messages: [],
    photos: [],
  };
  const versions = new Map<string, string>();
  const list = async () =>
    (await Promise.all(prefixes.map((p) => source.keys(p)))).flat().sort();
  const keys = await list();
  let skipped = 0,
    blockedByInlineMedia = 0;
  for (const key of keys) {
    const record = await source.read(key);
    if (!record?.etag) throw Error("Missing record or version");
    versions.set(key, record.etag);
    const { data } = record;
    if (key.startsWith("trip-")) {
      if (data.removed === true) {
        skipped++;
        continue;
      }
      if ("trip-" + data.trip.id !== key) throw Error("Trip key mismatch");
      // Only an isolated diagnostic run may exclude a whole trip.
      if (
        audit &&
        data.trip.photos?.some((p: { src: string }) =>
          p.src.startsWith("data:image/"),
        )
      ) {
        blockedByInlineMedia++;
        continue;
      }
      const rows = tripRows(data);
      for (const table of tables)
        if (table !== "profiles") batch[table].push(...rows[table]);
    } else {
      if (data.deleted === true) {
        skipped++;
        continue;
      }
      const { id, name } = profile.parse(data.profile);
      batch.profiles.push({ id, display_name: name, published: false });
    }
  }
  async function checkSource() {
    for (const [key, etag] of versions)
      if ((await source.read(key))?.etag !== etag)
        throw Error("Source changed during export");
    const current = await list();
    if (
      current.length !== keys.length ||
      current.some((key, i) => key !== keys[i])
    )
      throw Error("Source inventory changed");
  }
  return { batch, skipped, checkSource, blockedByInlineMedia };
}

// Run inside one transaction. Never upsert over existing rows or remove records.
export async function reconcile(
  query: Query,
  batch: Batch,
  mode: "import" | "verify",
) {
  const counts: Record<string, number> = {};
  for (const table of tables) {
    const items = batch[table];
    const target = "ula." + table;
    const expected =
      "select * from jsonb_populate_recordset(null::" + target + ",$1::jsonb)";
    const params = [JSON.stringify(items)];
    if (mode === "import") {
      const { rows } = await query("select 1 from " + target + " limit 1");
      if (rows.length) throw Error("Target must be empty");
      if (items.length)
        await query("insert into " + target + " " + expected, params);
    }
    const { rows } = await query(
      `with expected as (${expected})
   select exists ((select * from expected except all select * from ${target})
   union all (select * from ${target} except all select * from expected)) as different`,
      params,
    );
    if (rows[0].different) throw Error("Parity failed for " + table);
    counts[table] = items.length;
  }
  return counts;
}

export async function sandbox() {
  const db = new PGlite();
  await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql stable as
 $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated;`);
  await db.exec(
    readFileSync("supabase/migrations/20261228000100_ula_staging.sql", "utf8"),
  );
  return db;
}
