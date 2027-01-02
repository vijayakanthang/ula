import test from "node:test";
import assert from "node:assert/strict";
import {
  allocate,
  balances,
  demoExpenses,
  outstanding,
  paise,
  suggestions,
  sum,
} from "@/lib/domain/finance";
import type { Member, Trip } from "@/lib/domain/model";

const members: Member[] = [
  "Vijayakanthan",
  "Arun",
  "Priya",
  "Karthik",
  "Naveen",
  "Meena",
].map((name) => ({ name, id: name, role: "Member" }));
const trip = {
  members,
  expenses: demoExpenses(members),
  payments: [],
} as unknown as Trip;

test("demo balances distribute spare paise across the whole trip", () => {
  assert.deepEqual(
    Object.values(balances(trip)),
    [427333, 669333, 43333, -92667, -494666, -552666],
  );
  assert.equal(outstanding(trip), 1139999);
  for (const item of trip.expenses)
    assert.equal(sum(item.split), sum(item.paid));
});
test("pending payments reserve transfers until receipt", () => {
  const payments = suggestions(trip).map((p) => ({ ...p, confirmed: false }));
  assert.equal(outstanding({ ...trip, payments }), 1139999);
  assert.deepEqual(suggestions({ ...trip, payments }), []);
  assert.equal(
    outstanding({
      ...trip,
      payments: payments.map((p) => ({ ...p, confirmed: true })),
    }),
    0,
  );
});
test("money parsing and split validation", () => {
  assert.equal(paise("42.09"), 4209);
  assert.ok(Number.isNaN(paise("42.099")));
  assert.deepEqual(allocate(5, "Equal", { a: 1, b: 1 }), { a: 3, b: 2 });
  assert.deepEqual(allocate(5, "Percent", { a: 2500, b: 7500 }), {
    a: 1,
    b: 4,
  });
  assert.deepEqual(allocate(5, "Shares", { a: 1, b: 2 }), { a: 2, b: 3 });
  assert.deepEqual(allocate(5, "Exact", { a: 0, b: 5 }), { a: 0, b: 5 });
  assert.throws(() => allocate(5, "Percent", { a: 9900 }));
  assert.throws(() => allocate(5, "Exact", { a: 6 }));
  assert.throws(() => allocate(5, "Shares", { a: 0 }));
});

test("multiple payers can also participate in an unequal split", () => {
  const paid = { Arun: 10001, Priya: 5000 };
  const split = allocate(sum(paid), "Shares", {
    Arun: 1,
    Priya: 1,
    Karthik: 1,
  });
  const shared = { ...trip, expenses: [{ paid, split }] };
  assert.equal(balances(shared).Arun, 5000);
  assert.equal(balances(shared).Priya, 0);
  assert.deepEqual(suggestions(shared), [
    { from: "Karthik", to: "Arun", amount: 5000 },
  ]);
});
