import test from "node:test";
import assert from "node:assert/strict";
import { demo } from "../app/seed";
import { publish, projection } from "../app/api/publication";

test("Published values stay frozen while revocation removes shared photos and names", () => {
  const trip = demo();
  const leader = trip.members[0];
  trip.nameConsent = { [leader.id]: true };
  trip.photos = [{ id: "lake", consent: true }];
  trip.story = {
    title: "Railway",
    text: "Ride early",
    cost: 100,
    photoIds: ["lake"],
    plan: [{ day: 1, title: "Lake" }],
  };
  trip.expenses = [{ amount: trip.members.length * 100 }];
  const copy = publish(trip)!;
  const record = { trip, published_trips: copy, pending: {} };
  assert.equal(copy.story?.verified, true);
  assert.deepEqual(projection(record).story?.names, [leader.name]);
  assert.equal(projection(record).story?.photos.length, 1);
  trip.nameConsent = {};
  trip.photos[0].consent = false;
  trip.place = "Unpublished destination";
  trip.story.title = "Unpublished title";
  trip.expenses[0].amount = 1;
  const listing = projection(record);
  assert.equal(listing.place, copy.place);
  assert.equal(listing.story?.title, "Railway");
  assert.equal(listing.story?.total, trip.members.length * 100);
  assert.deepEqual(listing.story?.photos, []);
  assert.deepEqual(listing.story?.names, []);
  assert.equal(publish(trip)?.story?.verified, false);
});

test("Open projections never include private stops, dates, unapproved fields or story data", () => {
  const trip = demo();
  trip.open = {
    title: "Lake day",
    seats: 2,
    details: "Walk together",
    cost: 90000,
    extra: "PRIVATE",
  };
  trip.messages = [{ text: "PRIVATE" }];
  trip.story = { title: "PRIVATE", cost: 0, photoIds: [], plan: [] };
  const listing = projection(
    { trip, published_trips: publish(trip), pending: {} },
    undefined,
    "open",
  );
  assert.deepEqual(listing.open, {
    title: "Lake day",
    seats: 2,
    details: "Walk together",
    cost: 90000,
  });
  assert.equal(listing.story, undefined);
  assert.doesNotMatch(
    JSON.stringify(listing),
    /PRIVATE|members|stops|start|messages/,
  );
});
