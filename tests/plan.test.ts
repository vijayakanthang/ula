import test from "node:test";
import assert from "node:assert/strict";
import {
  mapUrl,
  tripDay,
  stayWarnings,
  noteChanged,
  personalItems,
} from "@/lib/domain/planning";

test("night conflicts include nested stays and allow same-day turnover", () => {
  const stay = (id: string, day: number, checkout?: string) => ({
    id,
    day,
    checkout,
    time: "",
    title: id,
    type: "Stay",
    place: "",
  });
  const warnings = stayWarnings(
    [
      stay("first", 1, "2027-01-04"),
      stay("inside", 2),
      stay("third", 3),
      stay("next", 4),
      stay("invalid", 5, "2027-01-04"),
      { ...stay("food", 2), type: "Food" },
    ],
    Date.parse("2027-01-01"),
  );
  assert.deepEqual([...warnings.keys()].sort(), [
    "first",
    "inside",
    "invalid",
    "third",
  ]);
  assert.match(warnings.get("third")!, /first/);
});
test("maps require a valid pair and accept zero coordinates", () => {
  assert.equal(mapUrl({ lat: 85.01, lng: 0 }), undefined);
  assert.equal(mapUrl({ lat: 0 }), undefined);
  const url = new URL(mapUrl({ lat: 0, lng: 0 })!);
  assert.equal(url.origin, "https://www.openstreetmap.org");
  assert.equal(url.searchParams.get("marker"), "0,0");
});
test("shared notes detect edits or deletion without flagging new or unchanged drafts", () => {
  const note = { id: "1", title: "Address", text: "Ooty" };
  assert.equal(noteChanged(note, { ...note }), false);
  assert.equal(noteChanged({ ...note, id: "" }), false);
  assert.equal(noteChanged(note), true);
  assert.equal(noteChanged(note, { ...note, title: "Train" }), true);
  assert.equal(noteChanged(note, { ...note, text: "Lake" }), true);
});
test("personal storage rejects malformed entries", () => {
  const item = { id: "1", title: "Boots", done: false, owner: "" };
  assert.deepEqual(personalItems(null), []);
  assert.deepEqual(personalItems(JSON.stringify([item])), [item]);
  assert.throws(() => personalItems('[{"title":"Boots"}]'));
});

test("overview and chat use the same local trip day within the itinerary", () => {
  const trip = { start: "2027-03-13", end: "2027-03-15" };
  for (const [date, expected] of [[12, 1], [14, 2], [17, 3]]) {
    assert.equal(tripDay(trip, new Date(2027, 2, date)).day, expected);
  }
  assert.equal(tripDay({ start: "", end: "" }).day, 1);
});
