import assert from "node:assert/strict";
import { isDeepStrictEqual } from "node:util";
import { readFileSync } from "node:fs";
import { setEnvironmentContext } from "@netlify/blobs";
const mode = process.argv[2];
assert(["rehearse", "apply", "verify", "fixture"].includes(mode));
const fixture = mode === "fixture";
if (!fixture) {
  assert(process.env.SUPABASE_ACCESS_TOKEN && process.env.NETLIFY_AUTH_TOKEN);
  process.env.ULA_STORE = "netlify";
  setEnvironmentContext({
    siteID: "c2d0011d-9393-4d06-9841-cba907598347",
    token: process.env.NETLIFY_AUTH_TOKEN,
  });
}
const { read } = await import("../src/server/store.ts");
const { samples, sampleRows, sampleCopy } =
  await import("../src/server/sampleFeed.ts");
async function query(query, read_only = true) {
  const res = await fetch(
    "https://api.supabase.com/v1/projects/qhhburqsuqcbphksvkav/database/query",
    {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + process.env.SUPABASE_ACCESS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ read_only, query }),
    },
  );
  assert(res.ok, "Database status " + res.status);
  return res.json();
}
const rows = [];
for (const id of samples) {
  const f = JSON.parse(
    readFileSync(new URL("gallery-samples.json", import.meta.url)),
  ).find((x) => x.id === id);
  if (fixture) {
    rows.push({
      source_etag: "test'",
      snapshot: { id, place: f.place, story: f },
      revision: 1,
    });
    continue;
  }
  const { data, etag } = await read("trip-" + id);
  const t = data.trip;
  assert(
    etag &&
      t.id === id &&
      t.stage === "Completed" &&
      t.place === f.place &&
      t.photos.length === 6,
  );
  assert(!Object.keys(data.users).length && !Object.keys(data.pending).length);
  const snapshot = sampleCopy(data);
  assert(
    snapshot?.story?.title === f.title &&
      snapshot.place === f.place &&
      snapshot.story.photos.length === 6 &&
      !snapshot.story.names.length,
  );
  rows.push({ source_etag: etag, snapshot, revision: t.revision });
}
if (mode === "verify") {
  const actual = await sampleRows();
  assert(
    isDeepStrictEqual(
      actual,
      rows.map(({ snapshot, source_etag }) => ({ snapshot, source_etag })),
    ),
    "Sample parity failed",
  );
  console.log(
    "Both guest projections match including all twelve gallery references.",
  );
} else {
  const schema = ["20261228000100_ula_staging", "20261228000200_sample_feed"]
    .map((file) =>
      readFileSync("supabase/migrations/" + file + ".sql", "utf8")
        .replace(/^begin;$/m, "")
        .replace(/^commit;$/m, ""),
    )
    .join("\n");
  const payload = Buffer.from(JSON.stringify(rows)).toString("hex");
  const sql = `begin;
 ${schema}
 create temporary table seed on commit drop as select * from jsonb_to_recordset(convert_from(decode('${payload}','hex'),'UTF8')::jsonb) as t(snapshot jsonb,source_etag text,revision bigint);
 insert into ula.trips(id,name,destination,stage,revision)
 select (snapshot->>'id')::uuid,snapshot#>>'{story,title}',snapshot->>'place','Completed',revision from seed;
 insert into ula.publications(trip_id,kind,destination,snapshot,listed,published_at,source_etag)
 select (snapshot->>'id')::uuid,'public',snapshot->>'place',snapshot,true,coalesce(to_timestamp((snapshot#>>'{story,publishedAt}')::double precision/1000),now()),source_etag from seed;
 do $$ begin
 if (select count(*) from public.ula_sample_feed())<>2 or
 has_function_privilege('anon','public.ula_sample_feed()','execute') or
 has_function_privilege('authenticated','public.ula_sample_feed()','execute') or
 not has_function_privilege('service_role','public.ula_sample_feed()','execute')
 then raise exception 'Sample access check failed';end if;
 end $$;
 ${mode === "rehearse" ? "rollback" : "commit"};`;
  if (fixture) console.log(sql);
  else {
    const existing = await query(
      "select id from ula_samples.trips where published order by id",
    );
    assert(samples.every((id) => existing.some((r) => r.id === id)));
    await query(sql, false);
    console.log("Sample transaction completed", mode);
  }
}
