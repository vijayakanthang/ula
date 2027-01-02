// Run with node --import tsx. Without arguments this uses an isolated scratch directory.
import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setEnvironmentContext } from "@netlify/blobs";
import sharp from "sharp";
const mode = process.argv[2] ?? "fixture";
const fixtures = JSON.parse(
  readFileSync(new URL("gallery-samples.json", import.meta.url)),
);
const gallery = {
  "20693479-9feb-4292-bbed-505b433cab97": { first: 1, place: "Pondicherry" },
  "4e171636-4089-445c-a054-bc18a9f88f55": { first: 7, place: "Kodaikanal" },
};
assert.deepEqual(fixtures.map((x) => x.id).sort(), Object.keys(gallery).sort());
if (mode === "postgres") {
  assert(process.env.SUPABASE_ACCESS_TOKEN, "Missing Supabase access token");
  const ids = Object.keys(gallery)
    .map((id) => "'" + id + "'")
    .join(",");
  const response = await fetch(
    "https://api.supabase.com/v1/projects/qhhburqsuqcbphksvkav/database/query",
    {
      method: "POST",
      redirect: "error",
      headers: {
        Authorization: "Bearer " + process.env.SUPABASE_ACCESS_TOKEN,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        read_only: true,
        query:
          "select id,story->>'place' as place from ula_samples.trips where published and id in (" +
          ids +
          ")",
      }),
    },
  );
  assert(response.ok, "Supabase read failed: " + response.status);
  const rows = await response.json();
  assert.deepEqual(rows.map((r) => r.id).sort(), Object.keys(gallery).sort());
  for (const row of rows) assert.equal(row.place, gallery[row.id].place);
  console.log("Verified both published Supabase sample rows (read only).");
  process.exit(0);
}
assert(["fixture", "check", "publish", "rollback"].includes(mode));
const local = mode === "fixture";
if (local) {
  delete process.env.NETLIFY;
  delete process.env.ULA_STORE;
} else {
  assert(process.env.NETLIFY_AUTH_TOKEN, "Missing Netlify token");
  process.env.ULA_STORE = "netlify";
  setEnvironmentContext({
    siteID: "c2d0011d-9393-4d06-9841-cba907598347",
    token: process.env.NETLIFY_AUTH_TOKEN,
  });
}
const { read, save, discard, variant } = await import("../src/server/store.ts");
const { stage } = await import("../src/server/media.ts");
const { photoURL } = await import("../src/server/view.ts");
const { projection } = await import("../src/server/publication.ts");
const owner = "ula-sample-gallery-v1";
const root = process.cwd();
const scratch = local ? mkdtempSync(join(tmpdir(), "ula-fixtures-")) : null;
const key = (id) => "trip-" + id;
function photo(id, index, leader, src) {
  const { place, first } = gallery[id];
  return {
    id: "gallery-v1-" + (index + first),
    src,
    author: leader,
    title: place + " · Sample illustration " + (index + 1),
    day: 1 + Math.floor(index / (first === 1 ? 3 : 2)),
    place,
    price: "",
    consent: true,
    likes: [],
    comments: [],
  };
}
async function inspect({ id, title, place }) {
  const row = await read(key(id));
  assert(row?.etag, "No revision for " + place);
  const {
    trip: t,
    users,
    pending,
    published_trips: published,
    safety,
  } = row.data;
  assert.equal(t.id, id);
  assert.equal(place, gallery[id].place);
  assert.equal(t.place, place);
  assert.equal(t.stage, "Completed");
  assert.equal(t.story.title, title);
  assert.equal(published.id, id);
  assert.equal(published.story.title, title);
  assert.equal(published.place, place);
  assert.deepEqual(users, {});
  assert.deepEqual(pending, {});
  assert(!t.open && !safety?.hidden);
  const leader = t.members.find((m) => m.role === "Leader")?.id;
  assert(leader);
  assert([0, 6].includes(t.photos.length), "Unexpected gallery size");
  const photos = t.photos.map((p, i) => photo(id, i, leader, p.src));
  assert.deepEqual(t.photos, photos, "Refusing to replace a modified album");
  assert.deepEqual(
    t.story.photoIds,
    photos.map((p) => p.id),
  );
  assert.deepEqual(
    published.story.photos,
    photos.map((p) => photoURL(t, p.id)),
  );
  assert.deepEqual(
    projection(row.data, undefined, "public").story.photos,
    published.story.photos,
  );
  for (const p of photos) {
    assert(p.src.startsWith("media-" + id + "-"));
    const meta = (await read(p.src))?.data;
    assert(meta?.binary && meta.owner === owner && meta.photo === p.id);
    for (const [size, max] of [
      ["thumb", 320],
      ["card", 800],
      ["full", 1600],
    ]) {
      const binary = await variant(p.src, size);
      assert(binary?.byteLength > 0);
      const image = sharp(Buffer.from(binary));
      const { width, height, format } = await image.metadata();
      assert(format === "jpeg" && Math.max(width, height) <= max);
      await image.stats();
    }
  }
  return { row, leader };
}
async function run(operation) {
  const current = await Promise.all(fixtures.map(inspect));
  for (const [i, { row, leader }] of current.entries()) {
    const fixture = fixtures[i],
      { id, place } = fixture;
    const { trip: t, published_trips: published } = row.data;
    const previous = t.photos;
    if (operation === "publish" && !previous.length) {
      const photos = [];
      for (let j = 0; j < 6; j++) {
        const src = new URL(
          "../public/assets/images/samples/" + (gallery[id].first + j) + ".webp",
          import.meta.url,
        );
        const jpeg = await sharp(readFileSync(src))
          .jpeg({ quality: 95 })
          .toBuffer();
        const p = photo(id, j, leader, "");
        p.src = await stage(
          t,
          owner,
          p.id,
          "data:image/jpeg;base64," + jpeg.toString("base64"),
        );
        photos.push(p);
      }
      t.photos = photos;
    } else if (operation === "rollback" && previous.length) {
      t.photos = [];
    }
    if (t.photos !== previous) {
      t.story.photoIds = t.photos.map((p) => p.id);
      published.story.photos = t.photos.map((p) => photoURL(t, p.id));
      t.revision++;
      assert(
        await save(key(id), row.data, row.etag),
        "Record changed. Retry after inspection.",
      );
      const updated = await inspect(fixture);
      assert.equal(updated.row.data.trip.photos.length, t.photos.length);
      if (operation === "rollback")
        for (const p of previous) await discard(p.src);
    }
    console.log(operation, place, t.photos.length, "verified photos");
  }
}
try {
  if (local) {
    process.chdir(scratch);
    for (const { id, place, travellers, ...story } of fixtures) {
      const trip = {
        id,
        place,
        revision: 1,
        stage: "Completed",
        members: [{ id: "sample", role: "Leader" }],
        story: { ...story, photoIds: [] },
        photos: [],
      };
      assert(
        await save(key(id), {
          trip,
          users: {},
          pending: {},
          published_trips: {
            id,
            place,
            story: { ...story, travellers, photos: [] },
          },
        }),
      );
    }
    await run("publish");
    await run("publish");
    await run("rollback");
    await run("rollback");
  } else await run(mode);
} finally {
  if (scratch) {
    process.chdir(root);
    rmSync(scratch, { recursive: true, force: true });
  }
}
