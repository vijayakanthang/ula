import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import {
  attachPhotos,
  stage,
  removePhotos,
  photoBytes,
} from "@/server/media";
import { stagePhotos } from "@/lib/client/upload";
import type { Trip } from "@/lib/domain/model";

const jpeg =
  "data:image/jpeg;base64," +
  readFileSync("tests/sample.jpg").toString("base64");
const empty = () =>
  ({ id: crypto.randomUUID(), photos: [], revision: 1 }) as unknown as Trip;

test("private photos bind to the uploader, trip, revision and photo ID", async () => {
  const t = empty();
  try {
    await assert.rejects(stage(t, "a", "p", "data:image/jpeg;base64,YWJj"));
    const src = await stage(t, "a", "p", jpeg);
    assert.equal(await stage(t, "a", "p", jpeg), src);
    for (const size of ["full", "card", "thumb"])
      assert.equal((await photoBytes(src, size))?.[0], 255);
    const attach = (trip: Trip, owner: string, id = "p") =>
      attachPhotos(trip, { ...trip, photos: [{ id, src }] }, owner);
    await assert.rejects(attach(t, "b"));
    await assert.rejects(attach(t, "a", "q"));
    await assert.rejects(attach(empty(), "a"));
    await assert.rejects(attach({ ...t, revision: 2 }, "a"));
    await attach(t, "a");
    await removePhotos({ ...t, photos: [{ id: "p", src }] }, t);
    assert.equal(await photoBytes(src), null);
  } finally {
    await removePhotos(t);
  }
});

test("queued retries resume after the last staged photo and keep offline previews", async (ctx) => {
  const edit = {
    id: "trip",
    op: crypto.randomUUID(),
    owner: "owner",
    patch: {
      photos: [
        { id: "old", src: "/api?trip=trip&photo=old" },
        { id: "first", src: jpeg },
        { id: "second", src: jpeg },
      ],
    },
  };
  const ids: string[] = [];
  ctx.mock.method(
    globalThis,
    "fetch",
    async (_url: string, opts: { body: string }) => {
      const { action, data } = JSON.parse(opts.body);
      assert.equal(action, "stagePhoto");
      ids.push(data.photo);
      if (ids.length === 2) throw new TypeError("Offline");
      return Response.json({ src: "ref-" + data.photo });
    },
  );
  await assert.rejects(stagePhotos(edit), TypeError);
  const result = await stagePhotos(structuredClone(edit));
  assert.deepEqual(ids, ["first", "second", "second"]);
  assert.equal(edit.patch.photos[1].src, jpeg);
  assert.equal(result.patch.photos[1].src, "ref-first");
  assert.equal(result.patch.photos[2].src, "ref-second");
});
