import type { Member, Trip } from "./model";

export type Amounts = Record<string, number>;
export type Mode = "Equal" | "Exact" | "Percent" | "Shares";
export type Expense = {
  receipt?: string;
  disputedBy?: string[];
  archived?: boolean;
  id: string;
  title: string;
  category: string;
  date: string;
  amount: number;
  paid: Amounts;
  split: Amounts;
  mode: Mode;
  weights: Amounts;
  by: string;
};
export type Payment = {
  id: string;
  from: string;
  to: string;
  amount: number;
  confirmed: boolean;
};
export const sum = (values: Amounts) =>
  Object.values(values).reduce((a, b) => a + b, 0);
export function paise(input: string) {
  if (!/^\d+(\.\d{0,2})?$/.test(input.trim())) return NaN;
  const [whole, fraction = ""] = input.trim().split(".");
  const value = Number(whole + fraction.padEnd(2, "0"));
  return Number.isSafeInteger(value) ? value : NaN;
}

export function allocate(
  amount: number,
  mode: Mode,
  weights: Amounts,
): Amounts {
  if (!Number.isSafeInteger(amount) || amount <= 0)
    throw Error("Enter a positive amount with up to two decimals.");
  const entries = Object.entries(weights);
  if (!entries.length) throw Error("Select at least one person.");
  if (
    entries.some(
      ([, n]) =>
        !Number.isSafeInteger(n) || n < 0 || (mode === "Shares" && n === 0),
    )
  ) {
    throw Error(
      mode === "Shares"
        ? "Shares must be positive whole numbers."
        : "Use non-negative values with up to two decimals.",
    );
  }
  if (mode === "Equal") entries.forEach((row) => (row[1] = 1));
  const total = entries.reduce(
    (acc, [, weight]) => acc + BigInt(weight),
    BigInt(0),
  );
  if (mode === "Exact" && total !== BigInt(amount))
    throw Error("Exact amounts must add up to the expense.");
  if (mode === "Percent" && total !== BigInt(10000))
    throw Error("Percentages must add up to 100%.");
  // Largest remainders get the spare paise, breaking ties in member order.
  let left = amount;
  const pieces = entries.map(([id, n]) => {
    const product = BigInt(amount) * BigInt(n);
    const value = Number(product / total);
    left -= value;
    return { id, value, remainder: product % total };
  });
  pieces.sort((a, b) => Number(b.remainder - a.remainder));
  return Object.fromEntries(
    pieces.map(({ id, value }, i) => [id, value + Number(i < left)]),
  );
}

export function balances(trip: Trip): Amounts {
  const result: Amounts = Object.fromEntries(
    trip.members.map((m) => [m.id, 0]),
  );
  for (const e of trip.expenses as Expense[]) {
    for (const id of Object.keys(result))
      result[id] += (e.paid[id] ?? 0) - (e.split[id] ?? 0);
  }
  for (const p of trip.payments as Payment[])
    if (p.confirmed) {
      result[p.from] += p.amount;
      result[p.to] -= p.amount;
    }
  return result;
}
export function outstanding(trip: Trip) {
  return Object.values(balances(trip)).reduce((a, n) => a + Math.max(0, n), 0);
}
export function suggestions(trip: Trip) {
  const net = balances(trip);
  for (const p of trip.payments as Payment[])
    if (!p.confirmed) {
      net[p.from] += p.amount;
      net[p.to] -= p.amount;
    }
  const ids = Object.keys(net).sort((a, b) => net[a] - net[b]);
  const result: { from: string; to: string; amount: number }[] = [];
  let i = 0,
    j = ids.length - 1;
  while (i < j && net[ids[i]] < 0 && net[ids[j]] > 0) {
    const from = ids[i],
      to = ids[j],
      amount = Math.min(-net[from], net[to]);
    result.push({ from, to, amount });
    net[from] += amount;
    net[to] -= amount;
    if (!net[from]) i++;
    if (!net[to]) j--;
  }
  return result;
}

export function demoExpenses(members: Member[]): Expense[] {
  let offset = 0;
  return [12400, 14820, 8560, 7200, 3180, 2600].map((rs, i) => {
    const amount = rs * 100,
      by = members[i].id;
    // Rotate the first recipient of spare paise so the entire trip splits evenly.
    const split = Object.fromEntries(
      members.map(({ id }, index) => [
        id,
        Math.floor(amount / members.length) +
          Number(
            (index - offset + members.length) % members.length <
              amount % members.length,
          ),
      ]),
    );
    offset = (offset + amount) % members.length;
    return {
      id: "expense-" + i,
      title: [
        "Homestay deposit",
        "Tempo traveller",
        "Group dinners",
        "Guided trek",
        "Tea & snacks",
        "Entry tickets",
      ][i],
      category: ["Stay", "Travel", "Food", "Activities", "Food", "Activities"][
        i
      ],
      date: "2027-01-" + [15, 15, 16, 17, 16, 18][i],
      by,
      amount,
      paid: { [by]: amount },
      split,
      mode: "Exact",
      weights: split,
    };
  });
}

export type Revision = {
  actor: string;
  time: string;
  action:
    | "Added"
    | "Edited"
    | "Deleted"
    | "Restored"
    | "Disputed"
    | "Resolved"
    | "Confirmed"
    | "Cancelled";
  before?: Expense | Payment;
  after?: Expense | Payment;
};

export const categories = [
  "Food",
  "Travel",
  "Stay",
  "Activities",
  "Shopping",
  "Other",
];

export function groupSpending(rows: Expense[], key: "date" | "category") {
  const groups = new Map<string, Expense[]>();
  for (const row of rows) {
    const label = row[key] || (key === "date" ? "Undated" : "Other");
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label)!.push(row);
  }
  return Array.from(groups, ([label, items]) => ({
    label,
    items,
    total: items.reduce((a, e) => a + e.amount, 0),
  })).sort((a, b) =>
    key === "category"
      ? b.total - a.total
      : a.label === "Undated"
        ? 1
        : b.label === "Undated"
          ? -1
          : b.label.localeCompare(a.label),
  );
}

export function expensesCsv(rows: Expense[], members: Member[]) {
  const quote = (text: string) =>
    '"' +
    (/^[\s\x00-\x1f]*[=+@-]/.test(text) ? "'" : "") +
    text.replaceAll('"', '""') +
    '"';
  const money = (amount: number) => (amount / 100).toFixed(2);
  const amounts = (values: Amounts) =>
    members
      .filter((m) => Object.hasOwn(values, m.id))
      .map((m) => m.name + " " + money(values[m.id]))
      .join(" | ");
  return [
    [
      "Date",
      "Description",
      "Category",
      "Total INR",
      "Paid INR",
      "Shares INR",
      "Status",
    ],
    ...rows.map((e) => [
      e.date,
      e.title,
      e.category,
      money(e.amount),
      amounts(e.paid),
      amounts(e.split),
      e.disputedBy?.length ? "Disputed" : "Recorded",
    ]),
  ]
    .map((row) => row.map(quote).join(","))
    .join("\r\n");
}
