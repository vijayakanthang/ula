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
  ChevronDown,
  ClipboardList,
  MapPin,
  Route,
  FileText,
  NotebookPen,
  Pencil,
  Plus,
  Trash2,
  Utensils,
  X,
} from "lucide-react";
import { uid, type Trip } from "./model";
import s from "./plan.module.css";

import type { Shared } from "./contracts";
import {
  type Stop,
  type Note,
  type Item,
  dayMs,
  mapUrl,
  stayWarnings,
  personalItems,
  noteChanged,
} from "./planning";
type Draft = Stop | Note | Item;
const tabs = [
  "Days",
  "Route",
  "Transport",
  "Stays",
  "Places",
  "Packing",
  "Documents",
  "Notes",
] as const;
type Section = (typeof tabs)[number];
function inSection(tab: Section | undefined, stop: Stop, day: number) {
  switch (tab) {
    case "Days":
      return stop.day === day;
    case "Route":
      return true;
    case "Transport":
      return stop.type === "Transport";
    case "Stays":
      return stop.type === "Stay";
    case "Places":
      return !["Stay", "Transport"].includes(stop.type);
    case "Documents":
      return ["Transport", "Stay"].includes(stop.type);
    default:
      return false;
  }
}

function newStop(day: number, stay = false): Stop {
  return {
    id: "",
    title: "",
    day,
    time: "",
    type: stay ? "Stay" : "Activity",
    place: "",
  };
}
const categories = ["Activity", "Food", "Transport", "Stay", "Other"];
const dateFormat = new Intl.DateTimeFormat("en", {
  weekday: "short",
  month: "short",
  day: "numeric",
  timeZone: "UTC",
});

export default function Plan({
  trip,
  me,
  act,
  update,
  initial,
}: Shared & { initial?: string }) {
  const [target] = useState<{
    day?: number;
    stopId?: string;
    add?: boolean;
    tab?: (typeof tabs)[number];
  }>(() =>
    typeof window !== "undefined" && history.state?.tripId === trip.id
      ? (history.state.plan ?? {})
      : {},
  );
  const [tab, setTab] = useState<Section | undefined>(
    initial === "Packing"
      ? "Packing"
      : target.tab && tabs.includes(target.tab)
        ? target.tab
        : target.day || target.add || target.stopId
          ? "Days"
          : undefined,
  );

  const [personal, setPersonal] = useState<Item[]>();
  const [error, setError] = useState("");
  const [map, setMap] = useState("");
  const storageKey = "ula-packing:" + trip.id + ":" + me.id;
  const modal = useRef<HTMLDialogElement>(null);
  const start = Date.parse(trip.start);
  const duration = Math.max(
    1,
    ...trip.stops.map((s) => s.day),
    1 + Math.round((Date.parse(trip.end) - start) / dayMs) || 1,
  );
  const days = Array.from(
    {
      length: !Number.isFinite(start) ? Math.min(366, duration + 1) : duration,
    },
    (_, index) => index + 1,
  );
  const [day, setDay] = useState(() =>
    target.day && days.includes(target.day) ? target.day : 1,
  );
  const [expanded, setExpanded] = useState(target.stopId);
  const [draft, setDraft] = useState<Draft | undefined>(() =>
    target.add ? newStop(day) : undefined,
  );
  const selectedDay = useRef<HTMLButtonElement>(null);
  const activeStop = useRef<HTMLElement>(null);
  useEffect(() => {
    if (tab !== "Days") return;
    selectedDay.current?.scrollIntoView({
      inline: "nearest",
      block: "nearest",
    });
  }, [day, tab]);
  useEffect(() => {
    history.replaceState(
      { ...history.state, plan: tab ? { day, tab, stopId: expanded } : {} },
      "",
    );
  }, [day, expanded, tab]);
  useEffect(() => {
    if (target.stopId) activeStop.current?.scrollIntoView({ block: "center" });
  }, [target]);
  useEffect(() => {
    setError("");
    if (draft) modal.current?.showModal();
    else modal.current?.close();
  }, [draft]);

  const dayDate = (number: number) => new Date(start + (number - 1) * dayMs);
  const dayLabel = (number: number) =>
    Number.isFinite(start) ? dateFormat.format(dayDate(number)) : "";
  const stops: Stop[] = trip.stops;
  const notes: Note[] = trip.notes;
  const items: Item[] = personal ?? trip.items;
  const dailyCounts = new Map<number, number>();
  for (const stop of stops)
    dailyCounts.set(stop.day, (dailyCounts.get(stop.day) ?? 0) + 1);
  const warnings = stayWarnings(stops, start);
  const editing = draft && "text" in draft ? draft : undefined;
  const latest = notes.find((note) => note.id === editing?.id);
  const conflict = editing && noteChanged(editing, latest);

  function showPersonal() {
    try {
      setPersonal(personalItems(localStorage.getItem(storageKey)));
    } catch {
      window.alert("Could not read personal items on this device.");
    }
  }

  function storeItems(next: Item[]) {
    if (!personal) {
      update({ items: next });
      return true;
    }
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
      setPersonal(next);
      return true;
    } catch {
      window.alert("Could not save personal items. Check browser storage.");
      return false;
    }
  }
  const stays = tab === "Stays";
  const visible = stops
    .filter((stop) => inSection(tab, stop, day))
    .sort((a, b) => a.day - b.day);
  const daily = tab === "Days";
  const sections = {
    Days: [
      CalendarDays,
      "Itinerary",
      duration +
        (duration === 1 ? " day" : " days") +
        " · " +
        stops.length +
        " stops",
    ],
    Route: [Route, "Route & map", "Directions and travel times"],
    Transport: [Car, "Transport", "Trains, flights and transfers"],
    Stays: [BedDouble, "Stays", "Check-in and check-out"],
    Places: [MapPin, "Places & activities", "Food, sights and experiences"],
    Packing: [ClipboardList, "Packing", "Shared and personal checklists"],
    Documents: [FileText, "Documents", "Offline copy of booking details"],
    Notes: [
      NotebookPen,
      "Notes",
      notes.length + " shared " + (notes.length === 1 ? "note" : "notes"),
    ],
  } as const;
  const exportBookings = () => {
    const lines = visible.map((stop) =>
      [
        stop.title,
        "Day " + stop.day,
        dayLabel(stop.day),
        stop.time,
        stop.place,
        stop.checkout && "Check out " + stop.checkout,
        stop.details,
      ]
        .filter(Boolean)
        .join("\n"),
    );
    const file = new Blob([[trip.name, ...lines].join("\n\n")], {
      type: "text/plain",
    });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "ula-bookings.txt";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  };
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
    else if (tab === "Transport")
      setDraft({ ...newStop(day), type: "Transport" });
    else setDraft(newStop(day, stays));
  }

  const dragging = useRef<string | null>(null);
  const [dropId, setDropId] = useState("");
  function move(stop: Stop, offset: number) {
    const index = visible.indexOf(stop);
    if (!daily || index < 0 || !offset || !visible[index + offset]) return;
    const reordered = [...visible];
    reordered.splice(index, 1);
    reordered.splice(index + offset, 0, stop);
    let slot = 0;
    update({
      stops: stops.map((entry) =>
        entry.day === day ? reordered[slot++] : entry,
      ),
    });
  }

  function patchItem(item: Item, patch: Partial<Item>) {
    storeItems(
      items.map((entry) => (entry === item ? { ...entry, ...patch } : entry)),
    );
  }

  function remove(entry: Draft) {
    if (!window.confirm(`Delete “${entry.title}”?`)) return;
    if ("day" in entry)
      update({ stops: stops.filter((stop) => stop.id !== entry.id) });
    else if ("done" in entry)
      storeItems(items.filter((item) => item.id !== entry.id));
    else update({ notes: notes.filter((note) => note.id !== entry.id) });
  }

  async function persist(patch: Partial<Trip>) {
    if (trip.id === "demo") update(patch);
    else await act("update", { patch });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft) return;
    const form = new FormData(event.currentTarget);
    const read = (key: string) => String(form.get(key) ?? "").trim();
    const base = { id: draft.id || uid(), title: read("title") };
    const upsert = <T extends Draft>(list: T[], entry: T) =>
      draft.id
        ? list.map((value) => (value.id === entry.id ? entry : value))
        : [...list, entry];

    try {
      if ("day" in draft) {
        const number = (name: string) =>
          read(name) ? Number(read(name)) : undefined;
        if (Boolean(read("lat")) !== Boolean(read("lng"))) {
          setError("Enter both coordinates or clear both fields.");
          return;
        }
        const entry = {
          ...draft,
          ...base,
          day: Number(read("day")),
          time: read("time"),
          type: read("type"),
          place: read("place"),
          checkout:
            read("type") === "Stay" && !Number.isFinite(start)
              ? draft.checkout
              : read("checkout"),
          details: read("details"),
          lat: number("lat"),
          lng: number("lng"),
          travelMinutes: number("travelMinutes"),
        };
        // Keep manual order intact while inserting new stops before later times.
        const rest = stops.filter((stop) => stop.id !== draft.id);
        const index =
          entry.time &&
          rest.findIndex(
            (stop) => stop.day === entry.day && stop.time > entry.time,
          );
        if (
          stops.some((stop) => stop.id === draft.id && stop.day === entry.day)
        )
          await persist({ stops: upsert(stops, entry) });
        else {
          rest.splice(
            typeof index === "number" && index >= 0 ? index : rest.length,
            0,
            entry,
          );
          await persist({ stops: rest });
        }
        setDay(entry.day);
        setExpanded(entry.id);
        if (!inSection(tab, entry, entry.day)) setTab("Days");
      } else if ("done" in draft) {
        if (
          !storeItems(
            upsert(items, { ...draft, ...base, owner: read("owner") }),
          )
        )
          return;
      } else {
        const note = { ...base, text: read("text") };
        await persist({
          notes: conflict
            ? [...notes, { ...note, id: uid() }]
            : upsert(notes, note),
        });
      }
      setDraft(undefined);
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Could not save. Please retry.",
      );
    }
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
  const content = tab && (
    <div className={s.panel}>
      {tab === "Documents" && (
        <div>
          <p>
            Stay and transport details saved in your itinerary. Keep the
            downloaded copy private.
          </p>
          {visible.length > 0 && (
            <button className={s.add} onClick={exportBookings}>
              Download details
            </button>
          )}
        </div>
      )}
      {tab === "Days" && (
        <div className={s.days}>
          {days.map((number) => (
            <button
              key={number}
              ref={day === number ? selectedDay : undefined}
              aria-pressed={day === number}
              onClick={() => {
                setDay(number);
                setExpanded(undefined);
              }}
            >
              Day {number}
              {dayLabel(number) && <span>{dayLabel(number)}</span>}
              <span className={s.dayCount} aria-hidden="true">
                {dailyCounts.has(number)
                  ? dailyCounts.get(number) +
                    " " +
                    (dailyCounts.get(number) === 1 ? "stop" : "stops")
                  : "Open day"}
              </span>
            </button>
          ))}
        </div>
      )}

      <div className={s.header}>
        <h2>
          {tab === "Days" ? "Day " + day : tab}
          <span className={s.count}>
            {tab === "Notes"
              ? notes.length
              : tab === "Packing"
                ? items.length
                : visible.length}
          </span>
        </h2>
        {tab !== "Documents" && (
          <button className={s.add} onClick={add}>
            <Plus size={17} /> Add {noun}
          </button>
        )}
      </div>
      {tab === "Packing" && (
        <div className={s.line}>
          <button
            className={!personal ? "active" : ""}
            aria-pressed={!personal}
            onClick={() => setPersonal(undefined)}
          >
            Shared
          </button>
          <button
            className={personal ? "active" : ""}
            aria-pressed={!!personal}
            onClick={showPersonal}
          >
            Personal
          </button>
          {personal && (
            <span className="muted">
              Saved only in this browser for this trip.
            </span>
          )}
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
              {!personal && (
                <select
                  aria-label={`Assign ${item.title}`}
                  value={item.owner}
                  onChange={(e) => patchItem(item, { owner: e.target.value })}
                >
                  {owners()}
                </select>
              )}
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

      {tab !== "Packing" && tab !== "Notes" && (
        <div className={s.timeline} key={tab + day}>
          {visible.map((stop, index) => {
            const src = mapUrl(stop);
            const Icon =
              stop.type === "Stay"
                ? BedDouble
                : stop.type === "Food"
                  ? Utensils
                  : stop.type === "Transport"
                    ? Car
                    : MapPin;
            return (
              <article
                className={s.stop}
                key={stop.id}
                data-type={stop.type}
                data-drop={dropId === stop.id}
                onDragOver={(e) => {
                  if (!dragging.current || !daily) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dropId !== stop.id) setDropId(stop.id);
                }}
                onDrop={(e) => {
                  if (!dragging.current || !daily) return;
                  e.preventDefault();
                  const from = visible.findIndex(
                    (item) => item.id === dragging.current,
                  );
                  dragging.current = null;
                  setDropId("");
                  if (from >= 0) move(visible[from], index - from);
                }}
                ref={expanded === stop.id ? activeStop : undefined}
              >
                <div
                  className={s.marker}
                  draggable={daily && visible.length > 1}
                  title={
                    daily && visible.length > 1
                      ? "Drag to reorder, or open the stop for move buttons"
                      : undefined
                  }
                  onDragStart={(e) => {
                    dragging.current = stop.id;
                    e.dataTransfer.effectAllowed = "move";
                    e.dataTransfer.setData("application/x-ula-stop", stop.id);
                  }}
                  onDragEnd={() => {
                    dragging.current = null;
                    setDropId("");
                  }}
                >
                  <Icon size={18} />
                </div>
                <div className={"card " + s.body}>
                  <button
                    className={s.summary}
                    aria-expanded={expanded === stop.id}
                    onClick={() =>
                      setExpanded(expanded === stop.id ? undefined : stop.id)
                    }
                  >
                    <span className={s.line}>
                      <strong>
                        {!daily && (dayLabel(stop.day) || "Day " + stop.day)}{" "}
                        {stop.time || "Flexible"}
                      </strong>
                      <span className="muted">{stop.type}</span>
                    </span>
                    <span className={s.title}>{stop.title}</span>
                    <ChevronDown size={18} />
                  </button>
                  {warnings.has(stop.id) && (
                    <p className={s.warning}>{warnings.get(stop.id)}</p>
                  )}
                  {expanded === stop.id && (
                    <div className={s.more}>
                      {actions(stop)}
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
                      {src && (
                        <div className={s.map}>
                          <button
                            aria-expanded={map === stop.id}
                            onClick={() =>
                              setMap(map === stop.id ? "" : stop.id)
                            }
                          >
                            {map === stop.id ? "Hide map" : "View map"}
                          </button>
                          {map === stop.id && (
                            <iframe
                              title={"Map of " + stop.title}
                              src={src}
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </div>
                      )}
                      {!!stop.travelMinutes && (
                        <p className={s.line}>
                          <Car size={16} /> {stop.travelMinutes} min to get here
                        </p>
                      )}
                      {stop.checkout &&
                        Number.isFinite(Date.parse(stop.checkout)) && (
                          <p>
                            Check out{" "}
                            {dateFormat.format(new Date(stop.checkout))}
                          </p>
                        )}
                      {stop.details && <p>{stop.details}</p>}
                      {daily && visible.length > 1 && (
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
                  : tab === "Notes"
                    ? "No shared notes yet"
                    : tab === "Documents"
                      ? "No bookings yet"
                      : "No stops here yet"}
          </h3>
          <p className="muted">
            {tab === "Documents"
              ? "Add a stay or transport stop to your itinerary."
              : "Use Add " + noun + " above to get started."}
          </p>
        </div>
      )}
    </div>
  );
  return (
    <section className={s.plan}>
      {tabs.map((name) => {
        const [Icon, title, caption] = sections[name];
        const open = tab === name;
        return (
          <div key={name} className={s.section}>
            <button
              className={s.trigger}
              aria-expanded={open}
              aria-pressed={open}
              aria-label={title}
              onClick={(e) => {
                setTab(open ? undefined : name);
                setExpanded(undefined);
                setMap("");
                const button = e.currentTarget;
                requestAnimationFrame(() =>
                  button.scrollIntoView({ block: "nearest" }),
                );
              }}
            >
              <Icon size={21} />
              <span>
                {title}
                <small>{caption}</small>
              </span>
              <ChevronDown size={18} />
            </button>
            {open && content}
          </div>
        );
      })}
      <dialog
        className={s.modal}
        aria-labelledby="plan-editor-title"
        ref={modal}
        onCancel={() => setDraft(undefined)}
      >
        {draft && (
          <form onSubmit={save}>
            <div className={s.header}>
              <h2 id="plan-editor-title">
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
            <div className={s.editorBody}>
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
                          setDraft({
                            ...draft,
                            day: Number(event.target.value),
                          })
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
                      <input
                        type="time"
                        name="time"
                        defaultValue={draft.time}
                      />
                    </label>
                  </div>
                  {draft.type === "Stay" && Number.isFinite(start) && (
                    <label>
                      Check out
                      <input
                        type="date"
                        name="checkout"
                        min={
                          Number.isFinite(start)
                            ? dayDate(draft.day + 1)
                                .toISOString()
                                .slice(0, 10)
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
                    Travel time to this stop (minutes)
                    <input
                      type="number"
                      name="travelMinutes"
                      min="0"
                      max="1440"
                      defaultValue={draft.travelMinutes}
                    />
                  </label>
                  <details open={draft.lat != null}>
                    <summary>Map coordinates (optional)</summary>
                    <div className={s.fields}>
                      <label>
                        Latitude
                        <input
                          name="lat"
                          type="number"
                          step="any"
                          min="-85"
                          max="85"
                          defaultValue={draft.lat}
                        />
                      </label>
                      <label>
                        Longitude
                        <input
                          name="lng"
                          type="number"
                          step="any"
                          min="-180"
                          max="180"
                          defaultValue={draft.lng}
                        />
                      </label>
                    </div>
                    <small>
                      Opening a map shares these coordinates with OpenStreetMap.
                    </small>
                  </details>
                  <label>
                    Details
                    <textarea name="details" defaultValue={draft.details} />
                  </label>
                </>
              )}
              {"done" in draft && !personal && (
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
              {conflict && (
                <div className={s.warning} role="alert">
                  {latest ? (
                    <>
                      <strong>This note changed. Latest version</strong>
                      <p>{latest.title}</p>
                      <p>{latest.text}</p>
                      <button type="button" onClick={() => setDraft(latest)}>
                        Use my edits to replace this version
                      </button>
                    </>
                  ) : (
                    "This note was deleted. Save your edits as a new note."
                  )}
                </div>
              )}
              {error && (
                <div className={s.warning} role="alert">
                  {error}
                </div>
              )}
            </div>
            <button className="primary">
              {conflict
                ? "Save as a copy"
                : draft.id
                  ? "Save changes"
                  : "Add " + noun}
            </button>
          </form>
        )}
      </dialog>
    </section>
  );
}
