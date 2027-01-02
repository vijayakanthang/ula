"use client";
import { useRef, useState } from "react";
import {
  ArrowRight,
  CircleCheck,
  Plus,
  Pencil,
  Trash2,
  Ellipsis,
  SlidersHorizontal,
  X,
  History,
  Download,
} from "lucide-react";
import { uid, type Props } from "./model";
import {
  categories,
  groupSpending,
  expensesCsv,
  allocate,
  balances,
  paise,
  outstanding,
  suggestions,
  sum,
  type Expense,
  type Mode,
  type Payment,
} from "./finance";
import { resize } from "./resize";
import s from "./money.module.css";

const currency = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});
const money = (n: number) => currency.format(n / 100);
const modes: Mode[] = ["Equal", "Exact", "Percent", "Shares"];
type Fields = Record<string, string>;
const strings = (values: Record<string, number>, scale: number): Fields =>
  Object.fromEntries(
    Object.entries(values).map(([id, n]) => [id, String(n / scale)]),
  );
function toggle(fields: Fields, id: string, value: string) {
  const next = { ...fields };
  if (id in fields) delete next[id];
  else next[id] = value;
  return next;
}

function download(rows: Expense[], members: Props["trip"]["members"]) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob(["\uFEFF", expensesCsv(rows, members)], {
      type: "text/csv;charset=utf-8",
    }),
  );
  link.download = "ula-expenses.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Editor({
  personal,
  trip,
  me,
  update,
  expense,
  close,
}: Props & {
  personal: boolean;
  expense?: Expense;
  close: (saved?: boolean) => void;
}) {
  const [receipt, setReceipt] = useState(expense?.receipt);
  const [busy, setBusy] = useState(false);
  const [warning, setWarning] = useState("");
  const participants = trip.members.filter(
    (m) =>
      !trip.departed?.includes(m.id) ||
      expense?.paid[m.id] ||
      expense?.split[m.id] !== undefined,
  );
  const [draft] = useState(() => {
    try {
      return !expense
        ? JSON.parse(sessionStorage.getItem("ula-expense:" + trip.id) || "{}")
        : {};
    } catch {
      return {};
    }
  });
  const [title, setTitle] = useState(expense?.title ?? draft.title ?? "");
  const [date, setDate] = useState(() => {
    if (expense?.date) return expense.date;
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000)
      .toISOString()
      .slice(0, 10);
  });
  const [category, setCategory] = useState(expense?.category ?? "Food");
  const [raw, setRaw] = useState(
    expense ? String(expense.amount / 100) : (draft.amount ?? ""),
  );
  const [payers, setPayers] = useState<Fields>(
    expense ? strings(expense.paid, 100) : { [me.id]: "" },
  );
  const [mode, setMode] = useState<Mode>(expense?.mode ?? "Equal");
  const [fields, setFields] = useState<Fields>(
    expense
      ? strings(
          expense.weights,
          mode === "Shares" || mode === "Equal" ? 1 : 100,
        )
      : Object.fromEntries(participants.map((m) => [m.id, "1"])),
  );
  const amount = paise(raw);
  const single = Object.keys(payers).length === 1;
  const paid = Object.fromEntries(
    Object.entries(payers).map(([id, v]) => [id, single ? amount : paise(v)]),
  );
  const weights = Object.fromEntries(
    trip.members
      .filter((m) => m.id in fields)
      .map(({ id }) => [
        id,
        mode === "Equal"
          ? 1
          : mode === "Shares"
            ? Number(fields[id])
            : paise(fields[id]),
      ]),
  );
  let split: Record<string, number> = {},
    error = "";
  try {
    split = allocate(amount, mode, weights);
  } catch (e) {
    error = (e as Error).message;
  }
  const payerError =
    !Object.keys(paid).length ||
    Object.values(paid).some((v) => !(v > 0)) ||
    sum(paid) !== amount;
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        if (
          busy ||
          !(amount > 0) ||
          amount > 1e11 ||
          (!personal && (error || payerError)) ||
          !title.trim()
        )
          return;
        const item: Expense = {
          id: expense?.id ?? uid(),
          title: title.trim(),
          date,
          category,
          amount,
          ...(receipt ? { receipt } : {}),
          ...(expense?.disputedBy ? { disputedBy: expense.disputedBy } : {}),
          ...(personal
            ? {
                mode: "Equal" as const,
                paid: { [me.id]: amount },
                weights: { [me.id]: 1 },
                split: { [me.id]: amount },
              }
            : { mode, paid, weights, split }),
          by: expense?.by ?? me.id,
        };
        if (personal)
          update({
            personal: [
              item,
              ...(trip.personal ?? []).filter((x) => x.id !== item.id),
            ],
          });
        else
          update({
            expenses: expense
              ? trip.expenses.map((x) => (x.id === item.id ? item : x))
              : [item, ...trip.expenses],
          });
        close(true);
      }}
    >
      <h3>
        {expense ? "Edit" : "Add"} {personal ? "personal " : ""}expense
      </h3>
      <label>
        Description
        <input
          required
          maxLength={100}
          autoFocus
          placeholder="e.g. Dinner by the lake"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
      </label>
      <div className="grid">
        <label>
          Amount (₹)
          <input
            required
            inputMode="decimal"
            placeholder="0.00"
            value={raw}
            onChange={(e) => setRaw(e.target.value)}
          />
        </label>
        <label>
          Category
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
          >
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Date
          <input
            required
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
          />
        </label>
      </div>
      <label>
        Receipt photo · {personal ? "Private" : "Visible to the group"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={busy}
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            setBusy(true);
            setWarning("");
            try {
              const data = await resize(file);
              if (data.length > 350000) throw Error();
              setReceipt(data);
            } catch {
              setWarning("Choose a smaller JPEG, PNG or WebP photo.");
            } finally {
              setBusy(false);
            }
          }}
        />
      </label>
      {warning && <small role="alert">{warning}</small>}
      {receipt && (
        <div className="row">
          <a download="receipt.jpg" href={receipt}>
            Download receipt
          </a>
          <button type="button" onClick={() => setReceipt(undefined)}>
            Remove receipt
          </button>
        </div>
      )}
      {!personal && (
        <>
          <h3>Paid by</h3>
          <div className={s.people}>
            {participants.map(({ id, name }) => (
              <button
                type="button"
                key={id}
                aria-pressed={id in payers}
                className={id in payers ? "active" : ""}
                onClick={() => setPayers(toggle(payers, id, ""))}
              >
                {name}
              </button>
            ))}
          </div>
          {!single &&
            trip.members
              .filter((m) => m.id in payers)
              .map(({ id, name }) => (
                <label key={id} className={s.line}>
                  {name} paid (₹)
                  <input
                    inputMode="decimal"
                    value={payers[id]}
                    onChange={(e) =>
                      setPayers({ ...payers, [id]: e.target.value })
                    }
                  />
                </label>
              ))}
          {payerError && amount > 0 && (
            <small className="negative">
              Enter positive payments totalling {money(amount)}. Entered{" "}
              {money(Object.values(paid).reduce((a, v) => a + (v || 0), 0))}.
            </small>
          )}
          <h3>Split between</h3>
          <div className={s.people}>
            {modes.map((m) => (
              <button
                type="button"
                key={m}
                className={mode === m ? "active" : ""}
                onClick={() => {
                  if (mode === m) return;
                  setMode(m);
                  setFields(
                    Object.fromEntries(
                      Object.keys(fields).map((id) => [
                        id,
                        m === "Shares" || m === "Equal" ? "1" : "",
                      ]),
                    ),
                  );
                }}
              >
                {m === "Percent" ? "Percentage" : m}
              </button>
            ))}
            <button
              type="button"
              onClick={() =>
                setFields(
                  Object.keys(fields).length === participants.length
                    ? {}
                    : Object.fromEntries(
                        participants.map(({ id }) => [
                          id,
                          fields[id] ?? (mode === "Shares" ? "1" : ""),
                        ]),
                      ),
                )
              }
            >
              {Object.keys(fields).length === participants.length
                ? "Clear all"
                : "Select all"}
            </button>
          </div>
          {participants.map(({ id, name }) => (
            <div className={s.line} key={id}>
              <label>
                <input
                  type="checkbox"
                  checked={id in fields}
                  onChange={() =>
                    setFields(toggle(fields, id, mode === "Shares" ? "1" : ""))
                  }
                />{" "}
                {name}
              </label>
              {id in fields && mode !== "Equal" && (
                <input
                  aria-label={name + " " + mode}
                  placeholder={
                    mode === "Exact" ? "₹" : mode === "Percent" ? "%" : "Shares"
                  }
                  inputMode={mode === "Shares" ? "numeric" : "decimal"}
                  value={fields[id]}
                  onChange={(e) =>
                    setFields({ ...fields, [id]: e.target.value })
                  }
                />
              )}
              {id in split && <strong>{money(split[id])}</strong>}
            </div>
          ))}
          {mode !== "Equal" && (
            <small>
              Total ·{" "}
              {mode === "Exact"
                ? money(sum(weights) || 0)
                : mode === "Percent"
                  ? (sum(weights) || 0) / 100 + "%"
                  : (sum(weights) || 0) + " shares"}
            </small>
          )}
        </>
      )}
      {amount > 1e11 && (
        <small className="negative">Enter up to ₹1,00,00,00,000.</small>
      )}
      {raw && (personal ? !(amount > 0) : error) && (
        <small className="negative" role="alert">
          {personal
            ? "Enter a positive amount with up to two decimals."
            : error}
        </small>
      )}
      <div className="row">
        <button
          className="primary"
          disabled={
            busy ||
            !(amount > 0) ||
            amount > 1e11 ||
            (!personal && (!!error || payerError)) ||
            !title.trim()
          }
        >
          Save expense
        </button>
        <button type="button" onClick={() => close()}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function Money(props: Props & { initial?: string }) {
  const { trip, me, update } = props;
  const { members, expenses, payments, budget } = trip;
  const name = (id: string) =>
    members.find((m) => m.id === id)?.name ?? "Unknown";
  const allowed =
    !trip.tracker || me.id === trip.tracker || me.role === "Leader";
  const admin = ["Leader", "Co-leader"].includes(me.role);
  const [tab, setTab] = useState(
    props.initial === "Balances" ? "Balances" : "Expenses",
  );
  const [editing, setEditing] = useState<Expense | null | undefined>(
    props.initial === "Expense" ? null : undefined,
  );
  const [proposal, setProposal] = useState("");
  const [limits, setLimits] = useState<Fields>(() =>
    strings(budget?.categories ?? {}, 100),
  );
  const caps = Object.fromEntries(
    Object.entries(limits)
      .filter(([, v]) => v)
      .map(([k, v]) => [k, paise(v)]),
  );
  const invalidCaps =
    Object.values(caps).some((v) => !(v > 0)) || sum(caps) > paise(proposal);
  const personal = tab === "Personal";
  const [filter, setFilter] = useState("");
  const [search, setSearch] = useState("");
  const [dayFilter, setDayFilter] = useState("");
  const [person, setPerson] = useState("");
  const rows: Expense[] = personal
    ? (trip.personal ?? []).filter((e) => !e.archived)
    : expenses;
  const visible = rows.filter(
    (e) =>
      (!dayFilter || dayFilter === (e.date || "Undated")) &&
      (!filter || filter === e.category) &&
      (!person || e.paid[person] || person in e.split) &&
      e.title.toLowerCase().includes(search.trim().toLowerCase()),
  );
  const spending = groupSpending(visible, "category");
  const shownTotal = spending.reduce((a, g) => a + g.total, 0);
  const days = groupSpending(visible, "date");
  const trend = days
    .filter((day) => day.label !== "Undated")
    .slice(0, 7)
    .reverse();
  const peak = Math.max(1, ...trend.map((d) => d.total));
  const trash = personal
    ? (trip.personal ?? []).filter((e) => e.archived)
    : (trip.deletedExpenses ?? []);
  const archive = (id: string, archived: boolean) =>
    update({
      personal: (trip.personal ?? []).map((e) =>
        e.id === id ? { ...e, archived } : e,
      ),
    });
  const [upi, setUpi] = useState(me.upi ?? "");
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const contributed = expenses.reduce(
    (sum, e) => sum + (e.paid[me.id] ?? 0),
    0,
  );
  const net = balances(trip);
  const voters = members.filter(
    (m) => m.role !== "Guest" && !trip.departed?.includes(m.id),
  );
  const votes = budget?.votes ?? {};
  const approved = voters.filter((m) => votes[m.id]).length;
  const accepted = approved === voters.length;
  const canAct = (id: string) =>
    id === me.id ||
    ((me.role === "Leader" || me.id === trip.guestManager) &&
      members.some((m) => m.id === id && m.role === "Guest"));
  const pending: Payment[] = payments.filter((p) => !p.confirmed);
  const transfers = suggestions(trip);
  const receiptDialog = useRef<HTMLDialogElement>(null);
  const [paymentId, setPaymentId] = useState("");
  const receiving = pending.find((p) => p.id === paymentId && canAct(p.to));
  const filters = useRef<HTMLDialogElement>(null);
  const options = useRef<HTMLDialogElement>(null);
  const count = [filter, dayFilter, person].filter(Boolean).length;
  const clear = () => {
    setDayFilter("");
    setFilter("");
    setPerson("");
    setSearch("");
  };
  const switchTab = (next: string) => {
    if (next !== tab) clear();
    setTab(next);
    setEditing(undefined);
  };
  const inExpenses = tab === "Expenses" || personal;
  const activeTab = personal
    ? "Expenses"
    : tab === "Settle up"
      ? "Balances"
      : tab;
  const showAdd = (allowed || personal) && editing === undefined;
  return (
    <section className={"stack " + s.money}>
      <div className={s.line + (editing === undefined ? " " + s.toolbar : "")}>
        <h2>Money</h2>
        {showAdd && (
          <button
            className={"primary " + s.add}
            onClick={() => {
              if (!personal) switchTab("Expenses");
              window.scrollTo(0, 0);
              setEditing(null);
            }}
          >
            <Plus size={19} /> Add expense
          </button>
        )}
        {editing === undefined && (
          <>
            <button
              className={s.more}
              aria-label="More money options"
              aria-haspopup="dialog"
              onClick={() => options.current?.showModal()}
            >
              <Ellipsis />
            </button>
            <dialog
              className={s.sheet}
              ref={options}
              aria-labelledby="money-options"
            >
              <div className="stack">
                <div className={s.line}>
                  <h3 id="money-options">Money options</h3>
                  <button
                    aria-label="Close options"
                    onClick={() => options.current?.close()}
                  >
                    <X size={18} />
                  </button>
                </div>
                <button
                  onClick={() => {
                    options.current?.close();
                    switchTab("History");
                  }}
                >
                  <History size={18} />
                  History
                </button>
                {inExpenses && (
                  <button
                    disabled={!visible.length}
                    onClick={() => {
                      download(visible, members);
                      options.current?.close();
                    }}
                  >
                    <Download size={18} />
                    Export CSV
                  </button>
                )}
              </div>
            </dialog>
          </>
        )}
      </div>
      {editing === undefined && (
        <>
          <div className={"card " + s.stats}>
            <div className={s.total}>
              Trip spend<strong key={total}>{money(total)}</strong>
              {budget?.amount > 0 && (
                <>
                  <progress
                    className={s.progress}
                    aria-label="Trip budget used"
                    value={Math.min(total, budget.amount)}
                    max={budget.amount}
                  />
                  <span>
                    {money(Math.abs(budget.amount - total))}{" "}
                    {total > budget.amount ? "over" : "left"} of{" "}
                    {money(budget.amount)}
                  </span>
                </>
              )}
            </div>
            <div>
              You paid<strong>{money(contributed)}</strong>
            </div>
            <div>
              Outstanding<strong>{money(outstanding(trip))}</strong>
            </div>
            <div className={s.balance}>
              <span>
                {net[me.id] < 0
                  ? "You owe"
                  : net[me.id] > 0
                    ? "You get back"
                    : "Your balance"}
                <strong className={net[me.id] < 0 ? "negative" : "positive"}>
                  {money(Math.abs(net[me.id]))}
                </strong>
              </span>
              <button
                aria-pressed={tab === "Settle up"}
                onClick={() => switchTab("Settle up")}
              >
                Settle up <ArrowRight size={16} />
              </button>
            </div>
          </div>
          <div className={s.sections} role="group" aria-label="Money sections">
            {["Expenses", "Balances", "Budget"].map((t) => (
              <button
                key={t}
                aria-pressed={activeTab === t}
                onClick={() => switchTab(t)}
              >
                {t}
              </button>
            ))}
          </div>
        </>
      )}
      {(tab === "Expenses" || personal) &&
        (editing !== undefined ? (
          <Editor
            personal={personal}
            {...props}
            expense={editing ?? undefined}
            close={(saved) => {
              if (saved) clear();
              sessionStorage.removeItem("ula-expense:" + trip.id);
              setEditing(undefined);
            }}
          />
        ) : (
          <>
            <div
              className={s.scope}
              role="group"
              aria-label="Expense visibility"
            >
              {["Shared", "Personal"].map((label, i) => (
                <button
                  key={label}
                  aria-pressed={personal === Boolean(i)}
                  onClick={() => switchTab(i ? "Personal" : "Expenses")}
                >
                  {label}
                </button>
              ))}
            </div>
            {personal && (
              <p>
                {trip.id === "demo"
                  ? "Saved in this browser."
                  : "Only you can see these expenses."}{" "}
                Personal spending stays outside the shared budget and balances.
              </p>
            )}
            <div className={"card stack " + s.controls}>
              <div className={s.search}>
                <input
                  aria-label="Search expenses"
                  type="search"
                  value={search}
                  placeholder="Search expenses"
                  onChange={(e) => setSearch(e.target.value)}
                />
                <button
                  aria-haspopup="dialog"
                  onClick={() => filters.current?.showModal()}
                >
                  <SlidersHorizontal size={17} /> Filters
                  {count > 0 && " (" + count + ")"}
                </button>
              </div>
              <dialog
                ref={filters}
                aria-labelledby="filter-heading"
                className={s.sheet}
              >
                <div className="stack">
                  <div className={s.line}>
                    <h3 id="filter-heading">Filter expenses</h3>
                    <button
                      aria-label="Close filters"
                      onClick={() => filters.current?.close()}
                    >
                      <X size={18} />
                    </button>
                  </div>
                  <label>
                    Category
                    <select
                      aria-label="Filter category"
                      value={filter}
                      onChange={(e) => setFilter(e.target.value)}
                    >
                      <option value="">All categories</option>
                      {categories.map((c) => (
                        <option key={c}>{c}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Date
                    <select
                      aria-label="Filter date"
                      value={dayFilter}
                      onChange={(e) => setDayFilter(e.target.value)}
                    >
                      <option value="">All dates</option>
                      {groupSpending(rows, "date").map(({ label }) => (
                        <option key={label}>{label}</option>
                      ))}
                    </select>
                  </label>
                  {!personal && (
                    <label>
                      Member
                      <select
                        aria-label="Filter member"
                        value={person}
                        onChange={(e) => setPerson(e.target.value)}
                      >
                        <option value="">All members</option>
                        {members.map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <div className={s.line}>
                    <button onClick={clear}>Clear all</button>
                    <button
                      className="primary"
                      onClick={() => filters.current?.close()}
                    >
                      Show {visible.length}{" "}
                      {visible.length === 1 ? "expense" : "expenses"}
                    </button>
                  </div>
                </div>
              </dialog>
              <div className={s.line}>
                <strong aria-live="polite">
                  {visible.length} shown · {money(shownTotal)}
                </strong>
                {!!(count || search) && (
                  <button onClick={clear}>Clear all</button>
                )}
              </div>
              {!!visible.length && (
                <details>
                  <summary>Spending by category</summary>
                  <small>
                    Share of {money(shownTotal)} in{" "}
                    {personal ? "personal" : "shared"} expenses shown
                  </small>
                  {spending.map(({ label, total, items }) => {
                    const share = total / (shownTotal || 1);
                    const pct =
                      share > 0 && share < 0.01
                        ? "<1%"
                        : share < 1 && share > 0.99
                          ? ">99%"
                          : Math.round(share * 100) + "%";
                    return (
                      <button
                        type="button"
                        className={s.breakdown}
                        key={label}
                        aria-label={`Filter by ${label}, ${items.length} expenses, ${money(total)}, ${pct}`}
                        aria-pressed={filter === label}
                        onClick={() => setFilter(filter === label ? "" : label)}
                      >
                        <span>
                          {label} · {items.length}
                        </span>
                        <strong>{money(total)}</strong>
                        <span className={s.track} aria-hidden>
                          <i style={{ transform: "scaleX(" + share + ")" }} />
                        </span>
                        <span>{pct}</span>
                      </button>
                    );
                  })}
                </details>
              )}
              {trend.length > 1 && (
                <details className={s.trend}>
                  <summary>Daily spending</summary>
                  <small>
                    Last {trend.length} days with matching expenses · oldest
                    first
                  </small>
                  {trend.map((d) => (
                    <div key={d.label}>
                      <span>{d.label}</span>
                      <span className={s.track} aria-hidden>
                        <i
                          style={{
                            transform: "scaleX(" + d.total / peak + ")",
                          }}
                        />
                      </span>
                      <strong>{money(d.total)}</strong>
                    </div>
                  ))}
                </details>
              )}
              {!visible.length && (
                <small>
                  {rows.length
                    ? "No expenses match these filters."
                    : "Add your first expense to get started."}
                </small>
              )}
            </div>
            {days.map((day) => (
              <section key={day.label} className="stack">
                <div className={s.line}>
                  <h3>{day.label}</h3>
                  <strong>{money(day.total)}</strong>
                </div>
                {day.items.map((e) => (
                  <details className={"card " + s.item} key={e.id}>
                    <summary>
                      <span>
                        {e.title}
                        <small className="muted">
                          {e.category}
                          {!personal &&
                            " · Paid by " +
                              Object.keys(e.paid).map(name).join(", ")}
                          {e.receipt && " · Receipt"}
                          {!!e.disputedBy?.length && " · Disputed"}
                        </small>
                      </span>
                      <strong>{money(e.amount)}</strong>
                    </summary>
                    {e.receipt && (
                      <p>
                        <a href={e.receipt} download="receipt.jpg">
                          Download receipt
                        </a>
                      </p>
                    )}
                    {!personal && (
                      <>
                        <p>
                          {e.mode} split · Added by {name(e.by)}
                        </p>
                        {members
                          .filter((m) => m.id in e.paid || m.id in e.split)
                          .map(({ id, name }) => (
                            <div className={s.line} key={id}>
                              <span>{name}</span>
                              <span>
                                Paid {money(e.paid[id] || 0)} · Share{" "}
                                {money(e.split[id] || 0)}
                              </span>
                            </div>
                          ))}
                        {!!e.disputedBy?.length && (
                          <p>
                            Disputed by {e.disputedBy.map(name).join(", ")}.
                            Balances still include this expense.
                          </p>
                        )}
                        <button
                          onClick={() =>
                            update({
                              expenses: expenses.map((row) =>
                                row.id === e.id
                                  ? {
                                      ...e,
                                      disputedBy: e.disputedBy?.includes(me.id)
                                        ? e.disputedBy.filter(
                                            (id) => id !== me.id,
                                          )
                                        : [...(e.disputedBy ?? []), me.id],
                                    }
                                  : row,
                              ),
                            })
                          }
                        >
                          {e.disputedBy?.includes(me.id)
                            ? "Resolve my dispute"
                            : "Dispute expense"}
                        </button>
                      </>
                    )}
                    {(personal || (allowed && (admin || e.by === me.id))) && (
                      <div className="row">
                        <button
                          onClick={() => {
                            setEditing(e);
                            window.scrollTo(0, 0);
                          }}
                        >
                          <Pencil size={15} /> Edit
                        </button>
                        <button
                          onClick={() => {
                            if (!confirm("Delete " + e.title + "?")) return;
                            if (personal) archive(e.id, true);
                            else
                              update({
                                expenses: expenses.filter((x) => x.id !== e.id),
                              });
                          }}
                        >
                          <Trash2 size={15} /> Delete
                        </button>
                      </div>
                    )}
                  </details>
                ))}
              </section>
            ))}
            {!!trash.length && (
              <details className="card">
                <summary>Deleted expenses ({trash.length})</summary>
                {trash.map((e) => (
                  <div className={s.line} key={e.id}>
                    {e.title} · {money(e.amount)}
                    {(personal || (allowed && (admin || e.by === me.id))) && (
                      <button
                        onClick={() =>
                          personal
                            ? archive(e.id, false)
                            : update({ expenses: [e, ...expenses] })
                        }
                      >
                        Restore
                      </button>
                    )}
                  </div>
                ))}
              </details>
            )}
          </>
        ))}
      {tab === "History" && (
        <div className="card stack">
          <h3>Shared ledger history</h3>
          {!trip.ledgerHistory?.length && <p>No changes recorded yet.</p>}
          {trip.ledgerHistory?.map(
            ({ before, after, action, actor, time }, i) => {
              const row = after ?? before!;
              return (
                <div className={s.line} key={i}>
                  <span>
                    {action} ·{" "}
                    {"title" in row
                      ? row.title
                      : name(row.from) + " → " + name(row.to)}
                    <small>
                      {name(actor)} · {new Date(time).toLocaleString()}
                    </small>
                  </span>
                  <strong>
                    {before &&
                      after &&
                      before.amount !== after.amount &&
                      money(before.amount) + " → "}
                    {money(row.amount)}
                  </strong>
                </div>
              );
            },
          )}
        </div>
      )}
      {tab === "Balances" && (
        <div className="card stack">
          {members.map(({ id, name }) => (
            <div className={s.line} key={id}>
              <span>
                {name}
                <small className="muted">
                  Paid{" "}
                  {money(expenses.reduce((a, e) => a + (e.paid[id] ?? 0), 0))} ·
                  Share{" "}
                  {money(expenses.reduce((a, e) => a + (e.split[id] ?? 0), 0))}
                </small>
              </span>
              <strong className={net[id] < 0 ? "negative" : "positive"}>
                {net[id]
                  ? (net[id] < 0 ? "Owes " : "Gets ") + money(Math.abs(net[id]))
                  : "Settled"}
              </strong>
            </div>
          ))}
          <button
            onClick={() => {
              switchTab("Settle up");
              window.scrollTo(0, 0);
            }}
          >
            View transfers
          </button>
        </div>
      )}
      {tab === "Settle up" && (
        <>
          <div className="card stack">
            <h3>Suggested transfers</h3>
            <small className="muted">
              Mark paid after sending money. Balances change when the receiver
              confirms. Pending payments are excluded from suggestions.
            </small>
            {!transfers.length && (
              <p>{pending.length ? "Awaiting confirmation" : "All settled"}</p>
            )}
            {transfers.map(({ from, to, amount }) => {
              const address = members.find((m) => m.id === to)?.upi;
              return (
                <div
                  className={s.line + " " + s.transfer}
                  key={from + "-" + to}
                >
                  <span>
                    {name(from)} <ArrowRight size={14} /> {name(to)}
                  </span>
                  <strong>{money(amount)}</strong>
                  {canAct(from) && (
                    <>
                      {address && from === me.id && (
                        <a
                          href={
                            "upi://pay?pa=" +
                            encodeURIComponent(address) +
                            "&pn=" +
                            encodeURIComponent(name(to)) +
                            "&am=" +
                            (amount / 100).toFixed(2) +
                            "&cu=INR"
                          }
                        >
                          Pay via UPI
                        </a>
                      )}
                      <button
                        className="primary"
                        onClick={() =>
                          update({
                            payments: [
                              ...payments,
                              { id: uid(), from, to, amount, confirmed: false },
                            ],
                          })
                        }
                      >
                        Mark paid
                      </button>
                    </>
                  )}
                </div>
              );
            })}
          </div>
          {!!payments.length && (
            <div className="card stack">
              <h3>Payment history</h3>
              {payments.map((p: Payment) => (
                <div className={s.line + " " + s.transfer} key={p.id}>
                  <span>
                    {name(p.from)} → {name(p.to)}
                    <small
                      className={s.receipt}
                      data-confirmed={p.confirmed}
                      role="status"
                    >
                      <CircleCheck size={16} aria-hidden />
                      {p.confirmed ? "Confirmed" : "Pending confirmation"}
                    </small>
                  </span>
                  <strong>{money(p.amount)}</strong>
                  {!p.confirmed && (canAct(p.from) || canAct(p.to)) && (
                    <button
                      onClick={() =>
                        update({
                          payments: payments.filter((x) => x.id !== p.id),
                        })
                      }
                    >
                      Cancel pending payment
                    </button>
                  )}
                  {!p.confirmed && canAct(p.to) && (
                    <button
                      aria-haspopup="dialog"
                      onClick={() => {
                        setPaymentId(p.id);
                        receiptDialog.current?.showModal();
                      }}
                    >
                      Confirm received
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
          <dialog
            className={s.sheet}
            ref={receiptDialog}
            aria-labelledby="receipt-title"
            onClose={() => setPaymentId("")}
          >
            <div className="stack">
              <h3 id="receipt-title">Confirm payment</h3>
              {receiving ? (
                <p>
                  Has {name(receiving.to)} received{" "}
                  <strong>{money(receiving.amount)}</strong> from{" "}
                  {name(receiving.from)}? Only confirm after the money arrives.
                  This changes the shared balances.
                </p>
              ) : (
                <p>This payment is no longer pending.</p>
              )}
              <button autoFocus onClick={() => receiptDialog.current?.close()}>
                Cancel
              </button>
              {receiving && (
                <button
                  className="primary"
                  onClick={() => {
                    receiptDialog.current?.close();
                    update({
                      payments: payments.map((p: Payment) =>
                        p.id === receiving.id ? { ...p, confirmed: true } : p,
                      ),
                    });
                  }}
                >
                  Confirm received
                </button>
              )}
            </div>
          </dialog>
          <form
            className="card stack"
            onSubmit={(e) => {
              e.preventDefault();
              update({
                members: members.map((m) =>
                  m.id === me.id ? { ...m, upi: upi.trim() } : m,
                ),
              });
            }}
          >
            <label>
              Your UPI ID
              <input
                pattern="[a-zA-Z0-9._\-]+@[a-zA-Z0-9]+"
                placeholder="name@bank"
                value={upi}
                onChange={(e) => setUpi(e.target.value)}
              />
            </label>
            <small className="muted">
              Shared with this trip so others can pay you in their UPI app.
            </small>
            <button disabled={upi === (me.upi ?? "")}>Save UPI ID</button>
          </form>
        </>
      )}
      {tab === "Budget" && (
        <>
          <div className="card stack">
            {budget?.amount > 0 ? (
              <>
                <div className={s.line}>
                  <h3>{money(budget.amount)} trip budget</h3>
                  <span>
                    Version {budget.version} ·{" "}
                    {accepted ? "Approved" : "Proposed"}
                  </span>
                </div>
                <progress
                  className={s.progress}
                  value={Math.min(total, budget.amount)}
                  max={budget.amount}
                />
                <strong
                  className={total > budget.amount ? "negative" : "positive"}
                >
                  {money(Math.abs(budget.amount - total))}{" "}
                  {total > budget.amount ? "over budget" : "remaining"}
                </strong>
                <p>
                  {approved} of {voters.length} approvals · Everyone except
                  guests must approve.
                </p>
                <small>
                  Planned per person ·{" "}
                  {money(
                    Math.round(
                      budget.amount /
                        members.filter((m) => !trip.departed?.includes(m.id))
                          .length,
                    ),
                  )}
                </small>
                {Object.entries<number>(budget.categories ?? {}).map(
                  ([label, limit]) => {
                    const spent = expenses.reduce(
                      (a, e) => a + (e.category === label ? e.amount : 0),
                      0,
                    );
                    return (
                      <div className={s.line} key={label}>
                        {label}
                        <strong className={spent > limit ? "negative" : ""}>
                          {money(spent)} / {money(limit)}
                        </strong>
                        <progress
                          className={s.progress}
                          value={Math.min(spent, limit)}
                          max={limit}
                        />
                      </div>
                    );
                  },
                )}
                {voters.map((m) => (
                  <div key={m.id} className={s.line}>
                    {m.name}
                    <span>
                      {votes[m.id]
                        ? "Approved"
                        : votes[m.id] === false
                          ? "Declined"
                          : "Waiting"}
                    </span>
                  </div>
                ))}
                <div className="row">
                  {[true, false].map((v) => (
                    <button
                      key={String(v)}
                      className={votes[me.id] === v ? "active" : ""}
                      onClick={() =>
                        update({
                          budget: {
                            ...budget,
                            votes: { ...votes, [me.id]: v },
                          },
                        })
                      }
                    >
                      {v ? "Approve" : "Decline"}
                    </button>
                  ))}
                </div>
              </>
            ) : (
              <p>No budget proposed yet.</p>
            )}
            {admin && (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  update({
                    budget: {
                      amount: paise(proposal),
                      categories: caps,
                      version: (budget?.version || 0) + 1,
                      votes: {},
                      by: me.id,
                    },
                  });
                  setProposal("");
                }}
              >
                <label>
                  Trip budget (₹)
                  <input
                    inputMode="decimal"
                    value={proposal}
                    onChange={(e) => setProposal(e.target.value)}
                  />
                </label>
                <small className="muted">
                  Each proposal starts a fresh vote.
                </small>
                <details>
                  <summary>Category limits (optional)</summary>
                  <div className={s.filters}>
                    {categories.map((c) => (
                      <label key={c}>
                        {c} (₹)
                        <input
                          inputMode="decimal"
                          value={limits[c] ?? ""}
                          onChange={(e) =>
                            setLimits({ ...limits, [c]: e.target.value })
                          }
                        />
                      </label>
                    ))}
                  </div>
                </details>
                {invalidCaps && (
                  <small className="negative">
                    Use positive limits within the trip budget.
                  </small>
                )}
                <button
                  className="primary"
                  disabled={
                    invalidCaps ||
                    !(paise(proposal) > 0) ||
                    paise(proposal) > 1e11
                  }
                >
                  Propose budget
                </button>
              </form>
            )}
          </div>
          <div className="card stack">
            <h3>Expense tracker</h3>
            {me.role === "Leader" ? (
              <select
                aria-label="Expense tracker"
                value={trip.tracker || ""}
                onChange={(e) => update({ tracker: e.target.value })}
              >
                <option value="">Unassigned</option>
                {voters.map((m) => (
                  <option value={m.id} key={m.id}>
                    {m.name}
                  </option>
                ))}
              </select>
            ) : trip.tracker ? (
              name(trip.tracker)
            ) : (
              "Unassigned"
            )}
          </div>
        </>
      )}
    </section>
  );
}
