import test from "node:test";
import assert from "node:assert/strict";
import { demo } from "@/lib/domain/seed";
import { apply } from "@/lib/domain/access";
import { visibleLedger } from "@/lib/domain/ledger";
import { balances, expensesCsv, groupSpending } from "@/lib/domain/finance";

test("private purchases merge by owner without changing shared balances or history", () => {
  const t = demo();
  const [a, b] = t.members;
  const entry = (by: string) => ({
    id: "tea",
    by,
    title: "Private tea",
    date: "2027-01-15",
    category: "Food",
    amount: 100,
    paid: { [by]: 100 },
    split: { [by]: 100 },
    mode: "Equal",
    weights: { [by]: 1 },
    receipt: "data:image/jpeg;base64,/9j/AAA=",
  });
  const one = apply(t, a, { personal: [entry(a.id)] });
  assert.deepEqual(visibleLedger(one, b.id).personal, []);
  assert.throws(() => apply(one, b, { personal: [entry(a.id)] }));
  const both = apply(one, b, { personal: [entry(b.id)] });
  assert.deepEqual(visibleLedger(both, a.id).personal, [entry(a.id)]);
  assert.deepEqual(balances(both), balances(t));
  assert.equal(both.ledgerHistory, undefined);
  assert.throws(() =>
    apply(t, a, {
      personal: [{ ...entry(a.id), receipt: "javascript:alert()" }],
    }),
  );
});
test("deletion preserves receipt, restores original amounts and disallows forged history", () => {
  const t = demo();
  const [a, b] = t.members;
  const [original, ...rest] = t.expenses;
  const row = { ...original, receipt: "data:image/jpeg;base64,/9j/AAA=" };
  const edited = apply(t, a, { expenses: [row, ...rest] });
  const deleted = apply(edited, a, { expenses: rest });
  assert.equal(deleted.deletedExpenses?.[0].receipt, row.receipt);
  assert.equal(deleted.ledgerHistory?.length, 2);
  assert.ok(!JSON.stringify(deleted.ledgerHistory).includes("base64"));
  assert.throws(() => apply(deleted, b, { expenses: [row, ...rest] }));
  assert.throws(() =>
    apply(deleted, a, { expenses: [{ ...row, title: "changed" }, ...rest] }),
  );
  assert.throws(() => apply(deleted, a, { ledgerHistory: [] }));
  const restored = apply(deleted, a, { expenses: [row, ...rest] });
  assert.deepEqual(balances(restored), balances(t));
  assert.equal(restored.ledgerHistory?.[0].action, "Restored");
});
test("members can dispute another expense but cannot change another member's dispute", () => {
  const t = demo();
  const [a, b] = t.members;
  const [row, ...rest] = t.expenses;
  const flagged = apply(t, b, {
    expenses: [{ ...row, disputedBy: [b.id] }, ...rest],
  });
  assert.equal(flagged.ledgerHistory?.[0].action, "Disputed");
  assert.throws(() => apply(flagged, a, { expenses: t.expenses }));
  assert.deepEqual(balances(t), balances(flagged));
});
test("budget allocations stay within proposal and CSV escapes formulas", () => {
  const t = demo();
  const budget = {
    ...t.budget,
    version: 2,
    categories: { Food: t.budget.amount, Stay: 1 },
  };
  assert.throws(() => apply(t, t.members[0], { budget }));
  const rows = [
    { ...t.expenses[0], title: '=A1,"x"', amount: 121, date: "2027-01-19" },
    t.expenses[1],
  ];
  assert.equal(groupSpending(rows, "date")[0].total, 121);
  assert.match(expensesCsv(rows, t.members), /"'=A1,""x"""/);
});
