import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { GET } from "../app/api/discovery/route";
import { save } from "../app/api/store";

test("discovery cursor skips hidden stories and full details only travel by ID", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-feed-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  for (let index = 0; index < 15; index++) {
    const id = "lake-" + String(index).padStart(2, "0");
    const story = {
      title: id,
      plan: [{ title: "Waterfall", day: 2 }],
      text: "Weekender",
      packing: "Boots",
      cost: 420000,
      photoIds: [],
    };
    await save("trip-" + id, {
      trip: { id, place: "Hills", story, members: [], photos: [] },
      pending: {},
      safety: { hidden: index === 1 },
    });
  }
  const load = (query = "") =>
    GET(new NextRequest("https://example.test/api/discovery" + query));
  const first = await (await load()).json();
  assert.equal(first.listings.length, 12);
  assert.equal(first.nextCursor, "lake-12");
  assert.equal(first.listings[0].story.days, 2);
  assert.equal(first.listings[0].story.packing, undefined);
  assert.equal(
    first.listings.some((l: { id: string }) => l.id === "lake-01"),
    false,
  );
  const second = await (await load("?cursor=" + first.nextCursor)).json();
  assert.equal(second.listings.length, 2);
  assert.equal(second.listings[0].id, "lake-13");
  assert.equal(second.nextCursor, null);
  const full = await (await load("?id=lake-13")).json();
  assert.equal(full.listings[0].story.packing, "Boots");
  assert.equal(full.listings[0].story.plan[0].title, "Waterfall");
  assert.equal((await load("?cursor=%23invalid")).status, 400);
});

test("upcoming shortcut only returns a current member's minimal trip summary", async (t) => {
  assert.notEqual(process.env.ULA_STORE, "netlify");
  assert.notEqual(process.env.NETLIFY, "true");
  const cwd = process.cwd(),
    dir = mkdtempSync(join(tmpdir(), "ula-shortcut-"));
  process.chdir(dir);
  t.after(() => {
    process.chdir(cwd);
    rmSync(dir, { recursive: true, force: true });
  });
  const { upcoming } = await import("../app/api/discovery/upcoming");
  const { indexMember } = await import("../app/api/lookups");
  const signal = new AbortController().signal;
  for (const [id, stage] of [
    ["first", "Planning"],
    ["later", "Active"],
    ["stale", "Active"],
  ]) {
    await indexMember("owner", id);
    await indexMember("visitor", id);
    await save("trip-" + id, {
      users: { owner: "one", visitor: "revoked" },
      trip: {
        members: id === "stale" ? [] : [{ id: "one" }],
        id,
        name: "Holiday",
        stage,
        start: "2099-06-02",
        end: "2099-06-04",
        code: "private",
        messages: ["secret"],
      },
    });
  }
  assert.equal(await upcoming("visitor", signal), undefined);
  assert.deepEqual(await upcoming("owner", signal), {
    id: "later",
    stage: "Active",
    start: "2099-06-02",
    name: "Holiday",
  });
  const anon = await GET(
    new NextRequest("https://example.test/api/discovery?summary=upcoming"),
  );
  assert.deepEqual(await anon.json(), { upcoming: null });
});
