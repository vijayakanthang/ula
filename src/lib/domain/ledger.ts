import { z } from "zod";
import type { Trip } from "./model";
import {
  categories,
  sum,
  type Revision,
  type Expense,
  type Payment,
} from "./finance";

const id = z.string().regex(/^[\w-]{1,80}$/);
const amount = z.number().int().positive().max(1e11);
const amounts = z.record(id, amount);
export const receiptSchema = z
  .string()
  .max(350000)
  .regex(/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/]+=*$/);
export const personalSchema = z
  .object({
    id,
    by: id,
    title: z.string().trim().min(1).max(100),
    category: z.enum(categories),
    date: z.iso.date(),
    amount,
    receipt: receiptSchema.optional(),
    archived: z.boolean().optional(),
    paid: amounts,
    split: amounts,
    weights: amounts,
    mode: z.literal("Equal"),
  })
  .strict()
  .refine(
    (e) =>
      e.paid[e.by] === e.amount &&
      e.split[e.by] === e.amount &&
      e.weights[e.by] === 1 &&
      [e.paid, e.split, e.weights].every((v) => Object.keys(v).length === 1),
  );

export function visibleLedger(t: Trip, self: string): Trip {
  return { ...t, personal: (t.personal ?? []).filter((e) => e.by === self) };
}

function check(value: unknown) {
  if (!value) throw Error("Invalid change");
}

// Audit shared rows only. Avoid duplicating image payloads in each revision.
function snapshot(row?: Expense | Payment) {
  if (!row) return undefined;
  const copy = { ...row };
  if ("receipt" in copy) delete copy.receipt;
  return copy;
}

// A schema parse can reorder object properties without changing the expense.
function canonical(row: Expense) {
  return JSON.stringify(row, (_, value) =>
    value && typeof value === "object" && !Array.isArray(value)
      ? Object.fromEntries(
          Object.keys(value)
            .sort()
            .map((key) => [key, value[key]]),
        )
      : value,
  );
}

export function recordLedger(t: Trip, next: Trip, self: string): Trip {
  const result = { ...next };
  if (next.personal !== t.personal) {
    const mine = next.personal ?? [];
    check(mine.every((e) => e.by === self));
    result.personal = [
      ...(t.personal ?? []).filter((e) => e.by !== self),
      ...mine,
    ];
  }
  if (next.budget?.categories) {
    check(
      Object.keys(next.budget.categories).every((k) =>
        categories.includes(k),
      ) && sum(next.budget.categories) <= next.budget.amount,
    );
  }
  const time = new Date().toISOString();
  const changes: Revision[] = [];
  const log = (
    action: Revision["action"],
    before?: Expense | Payment,
    after?: Expense | Payment,
  ) => {
    changes.push({
      actor: self,
      time,
      action,
      before: snapshot(before),
      after: snapshot(after),
    });
  };
  if (t.expenses !== next.expenses) {
    const active = new Map<string, Expense>(t.expenses.map((e) => [e.id, e]));
    const trash = new Map((t.deletedExpenses ?? []).map((e) => [e.id, e]));
    const role = t.members.find((m) => m.id === self)?.role;
    for (const e of next.expenses as Expense[]) {
      const restored = trash.get(e.id);
      const old = active.get(e.id) ?? restored;
      active.delete(e.id);
      trash.delete(e.id);
      const flags = e.disputedBy ?? [],
        previous = old?.disputedBy ?? [];
      check(
        new Set(flags).size === flags.length &&
          JSON.stringify(flags.filter((x) => x !== self)) ===
            JSON.stringify(previous.filter((x) => x !== self)),
      );
      if (restored) {
        check(
          restored.by === self || role === "Leader" || role === "Co-leader",
        );
        check(canonical(restored) === canonical(e));
        log("Restored", restored, e);
      } else if (!old) log("Added", undefined, e);
      else if (canonical(old) !== canonical(e)) {
        log(
          flags.includes(self) === previous.includes(self)
            ? "Edited"
            : flags.includes(self)
              ? "Disputed"
              : "Resolved",
          old,
          e,
        );
      }
    }
    for (const old of active.values()) {
      trash.set(old.id, old);
      log("Deleted", old);
    }
    result.deletedExpenses = [...trash.values()];
  }
  if (t.payments !== next.payments) {
    const old = new Map<string, Payment>(t.payments.map((p) => [p.id, p]));
    for (const p of next.payments as Payment[]) {
      const before = old.get(p.id);
      if (!before) log("Added", undefined, p);
      else if (!before.confirmed && p.confirmed) log("Confirmed", before, p);
      old.delete(p.id);
    }
    for (const p of old.values()) log("Cancelled", p);
  }
  if (changes.length)
    result.ledgerHistory = [...changes, ...(t.ledgerHistory ?? [])];
  return result;
}
