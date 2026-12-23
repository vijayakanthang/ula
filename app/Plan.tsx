"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  BedDouble,
  CalendarDays,
  Car,
  CheckCheck,
  ClipboardList,
  MapPin,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { uid, type Props } from "./model";
import s from "./plan.module.css";

type Stop = {
  id: string;
  day: number;
  title: string;
  time: string;
  place: string;
  type: string;
  details?: string;
  checkout?: string;
};
type Note = { id: string; title: string; text: string };
type Item = { id: string; title: string; done: boolean; owner: string };
type Draft = Stop | Note | Item;
const tabs = ["Days", "Stays", "Notes", "Packing"] as const;
const categories = ["Activity", "Food", "Transport", "Stay", "Other"];
const dateFormat = new Intl.DateTimeFormat("en", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});
const dayMs = 86400000;

export default function Plan({
  trip,
  update,
  initial,
}: Props & { initial?: string }) {
  const [tab, setTab] = useState<(typeof tabs)[number]>(
    initial === "Packing" ? "Packing" : "Days",
  );
  const [day, setDay] = useState(1);
  const [draft, setDraft] = useState<Draft>();
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (draft) modal.current?.showModal();
    else modal.current?.close();
  }, [draft]);

  const start = Date.parse(trip.start);
  const duration =
    Math.max(
      1,
      ...trip.stops.map((s) => s.day),
      1 + Math.round((Date.parse(trip.end) - start) / dayMs),
    ) || 1;
  const days = Array.from({ length: duration }, (_, index) => index + 1);
  const dayDate = (number: number) => new Date(start + (number - 1) * dayMs);
  const dayLabel = (number: number) =>
    Number.isFinite(start) ? dateFormat.format(dayDate(number)) : "";
  const stops: Stop[] = trip.stops;
  const notes: Note[] = trip.notes;
  const items: Item[] = trip.items;
  const stays = tab === "Stays";
  const visible = stops.filter((stop) =>
    stays ? stop.type.toLowerCase() === "stay" : stop.day === day,
  );
  const packed = items.filter((item) => item.done).length;
  const noun =
    tab === "Packing"
      ? "item"
      : tab === "Notes"
        ? "note"
        : stays
          ? "stay"
          : "stop";

  function add() {
    if (tab === "Packing")
      setDraft({ id: "", title: "", done: false, owner: "" });
    else if (tab === "Notes") setDraft({ id: "", title: "", text: "" });
    else
      setDraft({
        id: "",
        title: "",
        day,
        time: "",
        type: stays ? "Stay" : "Activity",
        place: "",
      });
  }

  function move(stop: Stop, offset: number) {
    const other = visible[visible.indexOf(stop) + offset];
    if (other)
      update({
        stops: stops.map((entry) =>
          entry === stop ? other : entry === other ? stop : entry,
        ),
      });
  }

  function patchItem(item: Item, patch: Partial<Item>) {
    update({
      items: items.map((entry) =>
        entry === item ? { ...entry, ...patch } : entry,
      ),
    });
  }

  function remove(entry: Draft) {
    if (!window.confirm(`Delete “${entry.title}”?`)) return;
    if ("day" in entry)
      update({ stops: stops.filter((stop) => stop.id !== entry.id) });
    else if ("done" in entry)
      update({ items: items.filter((item) => item.id !== entry.id) });
    else update({ notes: notes.filter((note) => note.id !== entry.id) });
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? "").trim();
    const base = { id: draft.id || uid(), title: read("title") };
    const upsert = <T extends Draft>(list: T[], entry: T) =>
      draft.id
        ? list.map((value) => (value.id === entry.id ? entry : value))
        : [...list, entry];

    if ("day" in draft) {
      const entry = {
        ...draft,
        ...base,
        day: Number(read("day")),
        time: read("time"),
        type: read("type"),
        place: read("place"),
        checkout: read("checkout"),
        details: read("details"),
      };
      // Keep manual order intact while inserting new stops before later times.
      const rest = stops.filter((stop) => stop.id !== draft.id);
      const index =
        entry.time &&
        rest.findIndex(
          (stop) => stop.day === entry.day && stop.time > entry.time,
        );
      if (stops.some((stop) => stop.id === draft.id && stop.day === entry.day))
        update({ stops: upsert(stops, entry) });
      else {
        rest.splice(
          typeof index === "number" && index >= 0 ? index : rest.length,
          0,
          entry,
        );
        update({ stops: rest });
      }
      setDay(entry.day);
      if (stays && entry.type !== "Stay") setTab("Days");
    } else if ("done" in draft) {
      update({
        items: upsert(items, { ...draft, ...base, owner: read("owner") }),
      });
    } else {
      update({
        notes: upsert(notes, { ...draft, ...base, text: read("text") }),
      });
    }
    setDraft(undefined);
  }

  function actions(entry: Draft) {
    return (
      <div className={s.actions}>
        <button
          aria-label={`Edit ${entry.title}`}
          onClick={() => setDraft(entry)}
        >
          <Pencil size={15} />
        </button>
        <button
          aria-label={`Delete ${entry.title}`}
          onClick={() => remove(entry)}
        >
          <Trash2 size={15} />
        </button>
      </div>
    );
  }

  function owners() {
    return (
      <>
        <option value="">Unassigned</option>
        {trip.members.map((member) => (
          <option key={member.id} value={member.id}>
            {member.name}
          </option>
        ))}
      </>
    );
  }

  const empty =
    tab === "Notes"
      ? !notes.length
      : tab === "Packing"
        ? !items.length
        : !visible.length;
  const EmptyIcon =
    tab === "Packing"
      ? ClipboardList
      : tab === "Notes"
        ? NotebookPen
        : stays
          ? BedDouble
          : CalendarDays;
  return (
    <section className={s.plan}>
      <div className={s.header}>
        <div className={"tabs " + s.tabs}>
          {tabs.map((name) => (
            <button
              key={name}
              className={tab === name ? "active" : ""}
              aria-pressed={tab === name}
              onClick={() => setTab(name)}
            >
              {name}
            </button>
          ))}
        </div>
        <button className="primary" onClick={add}>
          <Plus size={17} /> Add {noun}
        </button>
      </div>

      {tab === "Days" && (
        <div className={s.days}>
          {days.map((number) => (
            <button
              key={number}
              aria-pressed={day === number}
              onClick={() => setDay(number)}
            >
              Day {number}
              <span>{dayLabel(number)}</span>
            </button>
          ))}
        </div>
      )}

      {tab === "Packing" && items.length > 0 && (
        <div className={"card " + s.packing}>
          <div className={s.line}>
            <CheckCheck size={19} />
            <strong>
              {packed} of {items.length} packed
            </strong>
            <span className={s.percent}>
              {Math.round((100 * packed) / items.length)}%
            </span>
          </div>
          <progress
            aria-label="Packing progress"
            value={packed}
            max={items.length}
          />
          {items.map((item) => (
            <div key={item.id} className={s.item}>
              <label>
                <input
                  type="checkbox"
                  checked={item.done}
                  onChange={() => patchItem(item, { done: !item.done })}
                />
                {item.done ? <s className="muted">{item.title}</s> : item.title}
              </label>
              <select
                aria-label={`Assign ${item.title}`}
                value={item.owner}
                onChange={(e) => patchItem(item, { owner: e.target.value })}
              >
                {owners()}
              </select>
              {actions(item)}
            </div>
          ))}
        </div>
      )}

      {tab === "Notes" && (
        <div className={s.notes}>
          {notes.map((note) => (
            <article key={note.id} className="card">
              <div className={s.header}>
                <h3>{note.title}</h3>
                {actions(note)}
              </div>
              <p>{note.text}</p>
            </article>
          ))}
        </div>
      )}

      {(tab === "Days" || stays) && (
        <div className={s.timeline}>
          {visible.map((stop, index) => {
            const Icon =
              stop.type === "Stay"
                ? BedDouble
                : stop.type === "Food"
                  ? Utensils
                  : stop.type === "Transport"
                    ? Car
                    : MapPin;
            return (
              <article className={s.stop} key={stop.id}>
                <div className={s.marker}>
                  <Icon size={18} />
                </div>
                <div className={"card " + s.body}>
                  <div className={s.header}>
                    <div className={s.line}>
                      <strong>
                        {stays && dayLabel(stop.day)} {stop.time || "Flexible"}
                      </strong>
                      <span className="muted">{stop.type}</span>
                    </div>
                    {actions(stop)}
                  </div>
                  <h3>{stop.title}</h3>
                  {stop.place && (
                    <a
                      href={
                        "https://www.google.com/maps/search/?api=1&query=" +
                        encodeURIComponent(stop.place)
                      }
                      target="_blank"
                      rel="noreferrer"
                    >
                      {stop.place} <ArrowUpRight size={15} />
                    </a>
                  )}
                  {stop.checkout && (
                    <p>
                      Check out {dateFormat.format(new Date(stop.checkout))}
                    </p>
                  )}
                  {stop.details && <p>{stop.details}</p>}
                  {!stays && visible.length > 1 && (
                    <div className={s.reorder}>
                      <button
                        disabled={!index}
                        aria-label={`Move ${stop.title} up`}
                        onClick={() => move(stop, -1)}
                      >
                        <ArrowUp size={15} />
                      </button>
                      <button
                        disabled={index === visible.length - 1}
                        aria-label={`Move ${stop.title} down`}
                        onClick={() => move(stop, 1)}
                      >
                        <ArrowDown size={15} />
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {empty && (
        <div className={"card " + s.empty}>
          <EmptyIcon size={30} />
          <h3>
            {tab === "Days"
              ? `Day ${day} is open`
              : stays
                ? "No stays planned"
                : tab === "Packing"
                  ? "Your packing list is empty"
                  : "No shared notes yet"}
          </h3>
          <button onClick={add}>Add {noun}</button>
        </div>
      )}

      <dialog
        className={s.modal}
        ref={modal}
        onCancel={() => setDraft(undefined)}
      >
        {draft && (
          <form onSubmit={save}>
            <div className={s.header}>
              <h2>
                {draft.id ? "Edit" : "Add"} {noun}
              </h2>
              <button
                type="button"
                aria-label="Close"
                onClick={() => setDraft(undefined)}
              >
                <X size={18} />
              </button>
            </div>
            <label>
              {tab === "Packing" ? "Item" : "Title"}
              <input
                name="title"
                required
                pattern=".*\S.*"
                defaultValue={draft.title}
              />
            </label>
            {"day" in draft && (
              <>
                <label>
                  Type
                  <select
                    name="type"
                    value={draft.type}
                    onChange={(event) =>
                      setDraft({ ...draft, type: event.target.value })
                    }
                  >
                    {Array.from(new Set([...categories, draft.type])).map(
                      (type) => (
                        <option key={type}>{type}</option>
                      ),
                    )}
                  </select>
                </label>
                <div className={s.fields}>
                  <label>
                    {draft.type === "Stay" ? "Check in" : "Day"}
                    <select
                      name="day"
                      value={draft.day}
                      onChange={(event) =>
                        setDraft({ ...draft, day: Number(event.target.value) })
                      }
                    >
                      {days.map((n) => (
                        <option value={n} key={n}>
                          Day {n} · {dayLabel(n)}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Time
                    <input type="time" name="time" defaultValue={draft.time} />
                  </label>
                </div>
                {draft.type === "Stay" && (
                  <label>
                    Check out
                    <input
                      type="date"
                      name="checkout"
                      min={
                        Number.isFinite(start)
                          ? dayDate(draft.day).toISOString().slice(0, 10)
                          : undefined
                      }
                      defaultValue={draft.checkout}
                    />
                  </label>
                )}
                <label>
                  Place or address
                  <input name="place" defaultValue={draft.place} />
                </label>
                <label>
                  Details
                  <textarea name="details" defaultValue={draft.details} />
                </label>
              </>
            )}
            {"done" in draft && (
              <label>
                Assigned to
                <select name="owner" defaultValue={draft.owner}>
                  {owners()}
                </select>
              </label>
            )}
            {"text" in draft && (
              <label>
                Note
                <textarea name="text" rows={6} defaultValue={draft.text} />
              </label>
            )}
            <button className="primary">
              {draft.id ? "Save changes" : "Add " + noun}
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
