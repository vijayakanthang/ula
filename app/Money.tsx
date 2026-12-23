"use client";
import { useState } from "react";
import { ArrowRight, Plus, Pencil, Trash2 } from "lucide-react";
import { uid, type Props } from "./model";
import {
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

function Editor({
  trip,
  me,
  update,
  expense,
  close,
}: Props & { expense?: Expense; close: () => void }) {
  const [title, setTitle] = useState(expense?.title ?? "");
  const [date, setDate] = useState(
    expense?.date || new Date().toISOString().slice(0, 10),
  );
  const [category, setCategory] = useState(expense?.category ?? "Food");
  const [raw, setRaw] = useState(expense ? String(expense.amount / 100) : "");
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
      : Object.fromEntries(trip.members.map((m) => [m.id, "1"])),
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
        if (error || payerError || !title.trim()) return;
        const item: Expense = {
          id: expense?.id ?? uid(),
          title: title.trim(),
          date,
          category,
          amount,
          mode,
          paid,
          weights,
          split,
          by: expense?.by ?? me.id,
        };
        update({
          expenses: expense
            ? trip.expenses.map((x) => (x.id === item.id ? item : x))
            : [item, ...trip.expenses],
        });
        close();
      }}
    >
      <h3>{expense ? "Edit" : "Add"} expense</h3>
      <label>
        Description
        <input
          required
          maxLength={100}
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
            {["Food", "Travel", "Stay", "Activities", "Shopping", "Other"].map(
              (c) => (
                <option key={c}>{c}</option>
              ),
            )}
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
      <h3>Paid by</h3>
      <div className={s.people}>
        {trip.members.map(({ id, name }) => (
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
                onChange={(e) => setPayers({ ...payers, [id]: e.target.value })}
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
              Object.keys(fields).length === trip.members.length
                ? {}
                : Object.fromEntries(
                    trip.members.map(({ id }) => [
                      id,
                      fields[id] ?? (mode === "Shares" ? "1" : ""),
                    ]),
                  ),
            )
          }
        >
          {Object.keys(fields).length === trip.members.length
            ? "Clear all"
            : "Select all"}
        </button>
      </div>
      {trip.members.map(({ id, name }) => (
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
              onChange={(e) => setFields({ ...fields, [id]: e.target.value })}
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
      {raw && error && <small className="negative">{error}</small>}
      <div className="row">
        <button
          className="primary"
          disabled={!!error || payerError || !title.trim()}
        >
          Save expense
        </button>
        <button type="button" onClick={close}>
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
  const [upi, setUpi] = useState(me.upi ?? "");
  const total = expenses.reduce((a, e) => a + e.amount, 0);
  const net = balances(trip);
  const voters = members.filter((m) => m.role !== "Guest");
  const votes = budget?.votes ?? {};
  const approved = voters.filter((m) => votes[m.id]).length;
  const accepted = approved === voters.length;
  const canAct = (id: string) =>
    id === me.id ||
    (me.role === "Leader" &&
      members.some((m) => m.id === id && m.role === "Guest"));
  const pending: Payment[] = payments.filter((p) => !p.confirmed);
  const transfers = suggestions(trip);
  return (
    <section className="stack">
      <div className={s.line}>
        <h2>Money</h2>
        {allowed && editing === undefined && (
          <button
            className="primary"
            onClick={() => {
              setTab("Expenses");
              setEditing(null);
            }}
          >
            <Plus size={16} /> Add expense
          </button>
        )}
      </div>
      <div className={"card " + s.stats}>
        <div>
          Trip spend<strong>{money(total)}</strong>
        </div>
        <div>
          Outstanding<strong>{money(outstanding(trip))}</strong>
        </div>
        <div>
          {net[me.id] < 0 ? "You owe" : "You get back"}
          <strong className={net[me.id] < 0 ? "negative" : "positive"}>
            {money(Math.abs(net[me.id]))}
          </strong>
        </div>
      </div>
      <div className="tabs">
        {["Expenses", "Balances", "Settle up", "Budget"].map((t) => (
          <button
            key={t}
            className={tab === t ? "active" : ""}
            onClick={() => {
              setTab(t);
              setEditing(undefined);
            }}
          >
            {t}
          </button>
        ))}
      </div>
      {tab === "Expenses" &&
        (editing !== undefined ? (
          <Editor
            {...props}
            expense={editing ?? undefined}
            close={() => setEditing(undefined)}
          />
        ) : (
          <>
            {!expenses.length && (
              <div className="card">
                Add your first expense to start splitting costs.
              </div>
            )}
            {expenses.map((e: Expense) => (
              <details className={"card " + s.item} key={e.id}>
                <summary>
                  <span>
                    {e.title}
                    <small className="muted">
                      {e.category} · Paid by{" "}
                      {Object.keys(e.paid).map(name).join(", ")}
                      {e.date && " · " + e.date}
                    </small>
                  </span>
                  <strong>{money(e.amount)}</strong>
                </summary>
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
                {allowed && (admin || e.by === me.id) && (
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
                        if (confirm("Delete " + e.title + "?"))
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
          </>
        ))}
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
          <button onClick={() => setTab("Settle up")}>View transfers</button>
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
                <div className={s.line} key={from + "-" + to}>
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
                <div className={s.line} key={p.id}>
                  <span>
                    {name(p.from)} → {name(p.to)}
                    <small>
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
                      onClick={() =>
                        update({
                          payments: payments.map((x) =>
                            x.id === p.id ? { ...x, confirmed: true } : x,
                          ),
                        })
                      }
                    >
                      Confirm received
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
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
                <button className="primary" disabled={!(paise(proposal) > 0)}>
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
