import test from "node:test";
import assert from "node:assert/strict";
import { demo } from "@/lib/domain/seed";
import {
  samples,
  reconcile,
  sampleCopy,
  cachedSample,
} from "@/server/sampleFeed";

test("only exact, visible sample copies with a current source version can replace a read", async () => {
  const entries = samples.map((id, i) => {
    const trip = demo();
    trip.id = id;
    delete trip.open;
    trip.story = {
      title: "Sample",
      text: "Route",
      cost: 100,
      photoIds: [],
      plan: [],
    };
    return { data: { trip, pending: {} }, etag: "version-" + i };
  });
  const rows = entries.map(({ data, etag }) => ({
    source_etag: etag,
    snapshot: sampleCopy(data)!,
  }));
  rows[1].snapshot.story!.names = ["Unexpected name"];
  await reconcile(entries, async () => rows);
  const key = "trip-" + samples[0];
  assert.deepEqual(cachedSample(key, "version-0"), rows[0].snapshot);
  cachedSample(key, "version-0")!.story!.title = "Changed";
  assert.equal(cachedSample(key, "version-0")?.story?.title, "Sample");
  assert.equal(cachedSample(key, "revoked"), undefined);
  assert.equal(cachedSample(key), undefined);
  assert.equal(cachedSample("trip-" + samples[1], "version-1"), undefined);
  assert.equal(
    sampleCopy({ ...entries[0].data, safety: { hidden: true } }),
    undefined,
  );
});
