// Synthetic, isolated benchmark. No external services or stored user records.
import { performance } from "node:perf_hooks";
import assert from "node:assert/strict";
import { demo } from "../src/lib/domain/seed";
import { publish, projection } from "../src/server/publication";
for (const size of [50, 250, 500]) {
  const trip = demo();
  trip.photos = Array.from({ length: size }, (_, i) => ({
    id: "photo-" + i,
    consent: true,
  }));
  trip.story = {
    title: "Album",
    text: "",
    cost: 0,
    plan: [],
    photoIds: trip.photos.map((p) => p.id).reverse(),
  };
  const record = { trip, published_trips: publish(trip), pending: {} };
  const values = [];
  for (let i = 0; i < 55; i++) {
    const start = performance.now();
    const result = projection(record).story!;
    if (i >= 5) values.push(performance.now() - start);
    assert.equal(result.photos.length, size);
    assert.ok(result.photos[0].endsWith("photo-" + (size - 1)));
  }
  console.log(
    size,
    "photos, median ms",
    values.sort((a, b) => a - b)[25].toFixed(3),
  );
}
