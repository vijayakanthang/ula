import test from "node:test";
import assert from "node:assert/strict";
import { demo } from "@/lib/domain/seed";
import { passport } from "@/lib/domain/passport";
test("passport aggregates completed membership without demos, guest identities or departures", () => {
  const trip = {
    ...demo(),
    id: "a",
    stage: "Completed",
    place: "Ooty",
    end: "2025-01-01",
    self: "demo0",
  };
  assert.deepEqual(
    passport([
      trip,
      { ...trip, id: "b", place: " ooty ", end: "2026-02-15" },
      { ...trip, id: "demo" },
      { ...trip, stage: "Planning" },
      { ...trip, stage: "Cancelled" },
      { ...trip, self: "demo1" },
      { ...trip, self: undefined },
      { ...trip, departed: ["demo0"] },
    ]),
    {
      completed: 2,
      stamps: [{ place: "Ooty", visits: 2, last: "2026-02-15" }],
    },
  );
});
