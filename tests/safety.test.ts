import { test } from "node:test";
import assert from "node:assert/strict";
import { safetyAction, publicVisible, collectListing } from "@/server/safety";
import type { Trip } from "@/lib/domain/model";
import type { Listing, Session } from "@/lib/domain/contracts";

function fixture() {
  const listing: Listing = {
    id: "t",
    place: "Delhi",
    story: { title: "Tour", text: "Explore", plan: [], photos: [], cost: 100 },
  };
  const record = {
    trip: { ...listing, requests: [{ id: "a" }, { id: "b" }] } as Trip,
    pending: { a: "visitor", b: "other" },
  };
  function view(uid?: string) {
    const out: Session = {
      trips: [],
      listings: [],
      reviews: [],
      blocked: [],
      withdrawals: [],
    };
    collectListing(
      out,
      record,
      { ...listing, pending: uid === "visitor" },
      uid,
    );
    return out;
  }
  return { record, view, listing };
}

test("Only the reporter sees a personal block, only staff can hide or restore", () => {
  const old = process.env.ULA_MODERATOR_ID;
  process.env.ULA_MODERATOR_ID = "staff";
  try {
    const { record, view } = fixture();
    safetyAction(record, "visitor", "saveStory", { saved: true });
    assert.equal(view("visitor").listings[0].saved, true);
    assert.equal(view("other").listings[0].saved, false);
    safetyAction(record, "visitor", "report", { reason: "Scam" });
    assert.equal(view("visitor").listings.length, 0);
    assert.equal(view("visitor").blocked?.length, 1);
    assert.equal(view().listings.length, 1);
    assert.equal(view().reviews?.length, 0);
    assert.deepEqual(view("staff").reviews?.[0].reasons, ["Scam"]);
    assert.throws(() =>
      safetyAction(record, "other", "moderate", { hidden: true, staff: true }),
    );
    safetyAction(record, "staff", "moderate", { hidden: true });
    assert.equal(publicVisible(record), false);
    assert.equal(view("other").listings.length, 0);
    safetyAction(record, "staff", "moderate", { hidden: false });
    assert.equal(view("staff").reviews?.length, 0);
    assert.equal(view("visitor").listings.length, 0);
    safetyAction(record, "visitor", "blockTrip", { blocked: false });
    assert.equal(view("visitor").listings.length, 1);
  } finally {
    if (old === undefined) delete process.env.ULA_MODERATOR_ID;
    else process.env.ULA_MODERATOR_ID = old;
  }
});
test("Withdraw targets the authenticated request even after unpublishing", () => {
  const { record, view, listing } = fixture();
  delete listing.story;
  delete record.trip.story;
  assert.equal(view("visitor").withdrawals?.[0].place, "Unavailable trip");
  assert.throws(() =>
    safetyAction(record, "unknown", "withdraw", { request: "a" }),
  );
  safetyAction(record, "visitor", "withdraw", { request: "b" });
  assert.deepEqual(record.pending, { b: "other" });
  assert.deepEqual(record.trip.requests, [{ id: "b" }]);
});

test("open-trip bookmarks are private, independent of stories and require an active listing", () => {
  const { listing, record, view } = fixture();
  const save = () =>
    safetyAction(record, "visitor", "saveOpen", { saved: true });
  assert.throws(save);
  listing.open = record.trip.open = {
    title: "Weekend",
    details: "Museum walks",
    seats: 2,
    cost: 10000,
  };
  save();
  assert.equal(view("visitor").listings[0].savedOpen, true);
  assert.equal(view("visitor").listings[0].saved, false);
  assert.equal(view("other").listings[0].savedOpen, false);
  assert.equal(view().listings[0].savedOpen, false);
  safetyAction(record, "visitor", "blockTrip", { blocked: true });
  assert.throws(save);
  assert.equal(view("visitor").listings.length, 0);
});
