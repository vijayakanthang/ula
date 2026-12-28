import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { getStore } from "@netlify/blobs";
import assert from "node:assert/strict";
const rows = JSON.parse(readFileSync(new URL("samples.json", import.meta.url)));
const input = JSON.stringify(rows);
assert.equal(rows.length, 2);
assert(!input.includes("$data$"));
const sql = `begin;
create schema if not exists ula_samples;
create table if not exists ula_samples.trips(id uuid primary key, published boolean not null, story jsonb not null);
alter table ula_samples.trips enable row level security;
revoke all on ula_samples.trips from public, anon, authenticated;
insert into ula_samples.trips(id,published,story)
select (s->>'id')::uuid,true,s from jsonb_array_elements($data$${input}$data$::jsonb) s
on conflict(id) do nothing;
commit;
select count(*) from ula_samples.trips t join jsonb_array_elements($data$${input}$data$::jsonb) s on t.id=(s->>'id')::uuid where t.published and t.story=s;`;
if (process.argv[2] === "sql") console.log(sql);
if (process.argv[2] === "postgres") {
  let passed = false;
  for (const key of ["DIRECT_URL", "DATABASE_URL"]) {
    try {
      const u = new URL(process.env[key]);
      assert.equal(u.hostname, "aws-0-ap-southeast-1.pooler.supabase.com");
      assert.equal(u.username, "postgres.qhhburqsuqcbphksvkav");
      assert.equal(u.port, key === "DIRECT_URL" ? "5432" : "6543");
      const result = spawnSync("psql", ["-XqAt", "-v", "ON_ERROR_STOP=1"], {
        encoding: "utf8",
        env: {
          PATH: process.env.PATH,
          PGHOST: u.hostname,
          PGPORT: u.port,
          PGDATABASE: "postgres",
          PGUSER: u.username,
          PGPASSWORD: decodeURIComponent(u.password),
          PGSSLMODE: "verify-full",
          PGSSLROOTCERT: "/etc/ssl/certs/ca-certificates.crt",
          PGCONNECT_TIMEOUT: "15",
        },
        input: passed ? "select 1;" : sql,
      });
      if (result.status !== 0) {
        const message = result.stderr || "";
        console.log(
          key,
          /password authentication/i.test(message)
            ? "authentication rejected"
            : /certificate/i.test(message)
              ? "certificate check failed"
              : /tenant/i.test(message)
                ? "pooler tenant error"
                : /timeout/i.test(message)
                  ? "timeout"
                  : /ERROR:/.test(message)
                    ? "SQL rejected"
                    : "connection error",
        );
      }
      assert.equal(result.status, 0);
      assert.equal(result.stdout.trim(), passed ? "1" : "2");
      passed = true;
      console.log(key, "connected and read back successfully");
    } catch {
      console.log(key, "failed");
    }
  }
  if (!passed && process.env.SUPABASE_ACCESS_TOKEN) {
    const response = await fetch(
      "https://api.supabase.com/v1/projects/qhhburqsuqcbphksvkav/database/query",
      {
        method: "POST",
        headers: {
          Authorization: "Bearer " + process.env.SUPABASE_ACCESS_TOKEN,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ query: sql }),
      },
    );
    console.log("Supabase SQL API status", response.status);
    if (response.ok) {
      const data = await response.json();
      passed = Number(data?.[0]?.count) === 2;
      if (passed) console.log("Verified two rows via Supabase SQL API");
    }
  }
  if (!passed) process.exitCode = 1;
}
if (process.argv[2] === "publish") {
  const store = getStore({
    name: "ula-v1",
    siteID: "c2d0011d-9393-4d06-9841-cba907598347",
    token: process.env.NETLIFY_AUTH_TOKEN,
    consistency: "strong",
  });
  for (const { id, place, travellers, ...story } of rows) {
    const members = Array.from({ length: travellers }, (_, i) => ({
      id: crypto.randomUUID(),
      name: "Sample traveller " + (i + 1),
      role: i ? "Guest" : "Leader",
    }));
    const trip = {
      id,
      place,
      name: story.title,
      stage: "Completed",
      revision: 1,
      start: "",
      end: "",
      members,
      expenses: [],
      payments: [],
      budget: null,
      stops: [],
      items: [],
      notes: [],
      messages: [],
      photos: [],
      requests: [],
      story: { ...story, photoIds: [] },
    };
    const published_trips = {
      id,
      place,
      story: {
        ...story,
        photos: [],
        names: [],
        travellers,
        days: story.plan.at(-1).day,
        verified: false,
        publishedAt: Date.now(),
      },
    };
    try {
      await store.setJSON(
        "trip-" + id,
        { trip, published_trips, users: {}, pending: {} },
        { onlyIfNew: true },
      );
      const record = await store.get("trip-" + id, { type: "json" });
      assert.equal(record.published_trips.story.title, story.title);
      console.log("Published", place);
    } catch {
      console.log("Publication failed", place);
      process.exitCode = 1;
    }
  }
}
