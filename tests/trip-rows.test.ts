import test from "node:test";
import assert from "node:assert/strict";
import { demo } from "@/lib/domain/seed";
import { tripRows } from "../scripts/tripRows";

function fixture() {
  const trip = demo();
  trip.id = crypto.randomUUID();
  trip.revision = 7;
  trip.code = "SECRET";
  trip.start = trip.end = "";
  trip.members[0].upi = "SECRET";
  trip.expenses[0].receipt = "data:image/jpeg;base64,SECRET";
  trip.personal = [
    {
      ...trip.expenses[0],
      id: "private",
      split: { demo0: 1240000 },
      weights: { demo0: 1 },
      mode: "Equal",
    },
  ];
  trip.payments = [
    { id: "p", from: "demo1", to: "demo0", amount: 109, confirmed: false },
  ];
  trip.messages[0].options = ["bus", "car"];
  trip.messages[0].votes = { demo0: 1 };
  trip.messages[0].extra = "SECRET";
  trip.stops[0].extra = "SECRET";
  trip.photos = [
    {
      id: "photo",
      src: "media-" + trip.id + "-20000-" + "a".repeat(64),
      author: "demo0",
      title: "Lake",
      consent: true,
    },
  ];
  trip.departed = ["demo1"];
  trip.nameConsent = { demo0: true, demo1: true };
  return { trip, users: { [crypto.randomUUID()]: "demo0" }, secret: "SECRET" };
}

test("staging projection preserves references, paise and ordering without non-staging fields", () => {
  const record = fixture();
  const original = structuredClone(record);
  const rows = tripRows(record);
  assert.deepEqual(record, original);
  assert.deepEqual(rows, tripRows(record));
  assert.doesNotMatch(JSON.stringify(rows), /SECRET|data:image/);
  assert.equal(rows.trips[0].start_date, null);
  assert.equal(rows.trips[0].revision, 7);
  assert.equal(rows.memberships[0].profile_id, Object.keys(record.users)[0]);
  assert.equal(rows.memberships[0].name_consent, true);
  assert.equal(rows.memberships[1].profile_id, null);
  assert.equal(rows.memberships[1].name_consent, false);
  assert.ok(rows.memberships[1].departed_at);
  assert.equal(rows.itinerary_items[4].day_number, 2);
  assert.equal(rows.itinerary_items[4].position, 4);
  assert.deepEqual(
    rows.expenses[0].allocation.split,
    record.trip.expenses[0].split,
  );
  assert.equal(rows.expenses[0].amount_paise, 1240000);
  assert.equal(rows.expenses.at(-1)?.personal, true);
  assert.equal(rows.payments[0].amount_paise, 109);
  assert.equal(rows.payments[0].confirmed, false);
  assert.deepEqual(rows.messages[0].body.votes, { demo0: 1 });
  assert.equal(rows.messages[0].created_at, record.trip.messages[0].time);
  assert.equal(rows.photos[0].object_key, record.trip.photos[0].src);
  assert.equal(rows.photos[0].consent, true);
});

test("invalid projections fail closed without leaking row content", () => {
  for (const change of [
    (t: ReturnType<typeof demo>) =>
      (t.photos[0].src = "data:image/jpeg;base64,SECRET"),
    (t: ReturnType<typeof demo>) =>
      (t.photos[0].src = t.photos[0].src.replace(t.id, crypto.randomUUID())),
    (t: ReturnType<typeof demo>) => (t.payments[0].amount = 1.25),
    (t: ReturnType<typeof demo>) => t.expenses[0].amount++,
    (t: ReturnType<typeof demo>) => (t.messages[0].author = "SECRET"),
    (t: ReturnType<typeof demo>) => t.members.push(t.members[0]),
    (t: ReturnType<typeof demo>) => (t.start = "2027-01-01"),
  ]) {
    const record = fixture();
    change(record.trip);
    assert.throws(
      () => tripRows(record),
      (error: Error) => !error.message.includes("SECRET"),
    );
  }
});
