import { test } from "node:test";
import assert from "node:assert/strict";
import { listingDetails, readDetails } from "@/lib/domain/open-listing";

test("expectations round-trip as public text without private itinerary fields", () => {
  const form = new FormData();
  form.set("Month", "March");
  form.set("Duration", "3 days");
  form.set("Pace", "Easy walks");
  form.set("Shared costs", "Split fuel equally");
  form.set("details", "Bring water.\nBring a hat.");
  form.set("name", "Private trip title");
  form.set("start", "2028-03-04");
  form.set("address", "Private hotel");
  const text = listingDetails(form);
  assert.equal(
    text,
    "Month: March\nDuration: 3 days\nPace: Easy walks\nShared costs: Split fuel equally\n\nBring water.\nBring a hat.",
  );
  assert.deepEqual(readDetails(text), {
    Month: "March",
    Duration: "3 days",
    Pace: "Easy walks",
    "Shared costs": "Split fuel equally",
    details: "Bring water.\nBring a hat.",
  });
});

test("legacy open trip descriptions stay intact when editing", () => {
  const details = "Month: TBD\nA walk in the hills.\n\nBring a jacket.";
  assert.deepEqual(readDetails(details), { details });
  const form = new FormData();
  form.set("details", details);
  assert.equal(listingDetails(form), details);
});
