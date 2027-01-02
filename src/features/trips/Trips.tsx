"use client";
import { useEffect, useRef, useState } from "react";
import {
  TrainFront,
  ArrowRight,
  CalendarDays,
  Users,
  Plus,
  Ticket,
} from "lucide-react";
import { Face } from "@/features/home/Home";
import { dayMs, tripDay } from "@/lib/domain/planning";
import type { Trip } from "@/lib/domain/model";
import type { Shared } from "@/lib/domain/contracts";
import s from "@/styles/modules/trips.module.css";

const blank = {
  name: "",
  place: "",
  start: "",
  end: "",
  friends: "",
  step: 0,
  hosting: false,
};
const groups = [
  ["Ongoing", "Active", "Settling"],
  ["Upcoming", "Planning"],
  ["Past", "Completed", "Cancelled"],
];
const date = (value: string) =>
  new Date(value + "T00:00:00").toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
function Readiness({ trip }: { trip: Trip }) {
  if (!["Planning", "Active"].includes(trip.stage)) return null;
  const { today } = tripDay(trip);
  const days = (Date.parse(trip.start) - today) / dayMs;
  const countdown =
    days === 0
      ? "Starts today"
      : days === 1
        ? "Starts tomorrow"
        : days > 1
          ? "In " + days + " days"
          : "";
  const packed = trip.items.filter((item) => item.done).length;
  return (
    <span className={s.readiness}>
      {countdown && <b>{countdown}</b>}
      <span>
        {trip.stops.length
          ? trip.stops.length +
            " " +
            (trip.stops.length === 1 ? "stop" : "stops")
          : "No stops yet"}
      </span>
      {trip.items.length > 0 && (
        <span>
          {packed}/{trip.items.length} packed
        </span>
      )}
    </span>
  );
}
export default function Trips(props: Shared & { initial?: string }) {
  return <Library key={props.session.user?.id} {...props} />;
}
function Library({
  session: { user, trips },
  invite,
  go,
  act,
  initial,
}: Shared & { initial?: string }) {
  const storage = "ula.tripDraft." + user?.id;
  const [draft, setDraft] = useState(blank);
  const editing = initial === "Create";
  const joining = initial === "Join";
  const [filter, setFilter] = useState("All");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(true);
  const [code, setCode] = useState(invite);
  const title = useRef<HTMLHeadingElement>(null);
  const [retry, setRetry] = useState(0);
  const complete = /^[a-z0-9]{12}$/i.test(code);
  const [preview, setPreview] = useState<
    | {
        name: string;
        leader: string;
        start: string;
        end: string;
        guest?: string;
      }
    | null
    | "offline"
  >();
  useEffect(() => {
    setPreview(undefined);
    if (!joining || !complete) return;
    const ctrl = new AbortController();
    fetch("/api", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "preview", data: { code } }),
      signal: ctrl.signal,
    })
      .then((r) => {
        if (r.status === 400) return null;
        if (!r.ok) throw Error();
        return r.json();
      })
      .then((x) => {
        if (!ctrl.signal.aborted) setPreview(x);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) setPreview("offline");
      });
    return () => ctrl.abort();
  }, [code, joining, complete, retry]);
  useEffect(() => {
    try {
      const previous = localStorage.getItem(storage);
      const next = { ...blank, ...(previous ? JSON.parse(previous) : {}) };
      if (
        editing &&
        new URLSearchParams(location.search).get("mode") === "open"
      )
        next.hosting = true;
      setDraft(next);
      setCode(invite || sessionStorage.getItem("ula.join") || "");
    } catch {
      setSaved(false);
    }
  }, [storage, invite, editing]);
  function change(patch: Partial<typeof blank>) {
    const next = { ...draft, ...patch };
    setDraft(next);
    try {
      localStorage.setItem(storage, JSON.stringify(next));
      setSaved(true);
    } catch {
      setSaved(false);
    }
  }
  const { name, place, start, end, friends, step } = draft;
  const guests = friends
    .split(/[,\n]/)
    .map((v) => v.trim())
    .filter(Boolean);
  useEffect(() => {
    if (editing) title.current?.focus();
  }, [step, editing]);
  const dateError =
    !end && !start
      ? ""
      : !end || !start
        ? "Choose both dates, or leave both blank."
        : end < start
          ? "Choose an end date on or after the start date."
          : Date.parse(end) - Date.parse(start) > 365 * 86400000
            ? "Trips can last up to 366 days."
            : "";
  const valid = name.trim() && place.trim() && !dateError;
  const tooMany = guests.length > 80 || guests.some((g) => g.length > 80);
  const duplicate =
    new Set(guests.map((g) => g.toLowerCase())).size !== guests.length;
  async function run(action: string, data: object) {
    if (busy) return;
    setBusy(true);
    try {
      await act(action, data);
      if (action === "create" && draft.hosting)
        history.replaceState(
          { ...history.state, membersAction: "listing" },
          "",
        );
      if (action === "create") localStorage.removeItem(storage);
      if (action === "join") sessionStorage.removeItem("ula.join");
    } catch {
      /* The parent displays request errors. */
    } finally {
      setBusy(false);
    }
  }
  if (editing && user)
    return (
      <form
        className={"card stack " + s.wizard}
        onSubmit={(e) => {
          e.preventDefault();
          if (!valid) return change({ step: 0 });
          if (step > 0 && (duplicate || tooMany)) return change({ step: 1 });
          if (step < 2) return change({ step: step + 1 });
          void run("create", {
            ...(draft.hosting && { page: "Members" }),
            name: name.trim(),
            place: place.trim(),
            start,
            end,
            guests,
          });
        }}
      >
        <div className={s.split}>
          <strong>Step {step + 1} of 3</strong>
          <button type="button" disabled={busy} onClick={() => go("Trips")}>
            Close
          </button>
        </div>
        <div
          className={s.progress}
          role="progressbar"
          aria-label="Trip setup"
          aria-valuemin={0}
          aria-valuemax={3}
          aria-valuenow={step + 1}
        >
          <TrainFront
            size={20}
            aria-hidden
            style={{ left: ((step + 1) * 100) / 3 + "%" }}
          />
          {[0, 1, 2].map((i) => (
            <span key={i} data-filled={i <= step} />
          ))}
        </div>
        <h2 key={"title-" + step} ref={title} tabIndex={-1}>
          {["Trip details", "Who’s coming?", "Review your trip"][step]}
        </h2>
        {step === 0 ? (
          <>
            <label>
              Trip name
              <input
                required
                maxLength={80}
                value={name}
                onChange={(e) => change({ name: e.target.value })}
                placeholder="A weekend in the hills"
              />
            </label>
            <label>
              Destination
              <input
                required
                maxLength={80}
                value={place}
                onChange={(e) => change({ place: e.target.value })}
                placeholder="Munnar, Kerala"
              />
            </label>
            <small>Leave both dates empty to decide later.</small>
            <div className={s.dates}>
              <label>
                Start date
                <input
                  type="date"
                  value={start}
                  onChange={(e) => change({ start: e.target.value })}
                />
              </label>
              <label>
                End date
                <input
                  type="date"
                  min={start}
                  value={end}
                  onChange={(e) => change({ end: e.target.value })}
                />
              </label>
            </div>
            {dateError && (
              <div role="alert" className="negative">
                {dateError}
              </div>
            )}
          </>
        ) : step === 1 ? (
          <>
            <p>
              You’ll lead this trip. Add guests for expense splits or invite
              friends after creating the trip.
            </p>
            <label>
              Guest names (optional)
              <textarea
                rows={4}
                placeholder="Priya, Arun"
                value={friends}
                onChange={(e) => change({ friends: e.target.value })}
              />
            </label>
            <small className="muted">
              Separate names with commas or new lines.
            </small>
            {tooMany && (
              <div role="alert" className="negative">
                Add up to 80 guests with up to 80 characters per name.
              </div>
            )}
            {duplicate && (
              <div role="alert" className="negative">
                Use distinct names so you can tell guests apart.
              </div>
            )}
          </>
        ) : null}
        {(step === 2 || draft.hosting) && (
          <div className={s.hostMode}>
            <label>
              <input
                type="checkbox"
                checked={draft.hosting}
                onChange={(e) => change({ hosting: e.target.checked })}
              />
              Review an open listing after creation
            </label>
            <small>
              Your trip stays private until you publish a separate preview.
            </small>
          </div>
        )}
        {(step > 0 || !!name.trim() || !!place.trim()) && (
          <section
            key={"ticket-" + step}
            className={s.review}
            aria-label="Trip ticket preview"
          >
            <small className={s.ticketHead}>
              <Ticket size={16} aria-hidden />{" "}
              {step === 2 ? "Trip summary" : "Draft ticket"}
            </small>
            <h3>{name.trim() || "Your trip"}</h3>
            <span>{place.trim() || "Destination undecided"}</span>
            <span className={s.ticketDate}>
              {dateError
                ? "Dates incomplete"
                : start
                  ? date(start) + " – " + date(end)
                  : "Dates flexible"}
            </span>
            {step === 2 ? (
              <>
                <span>Leader · {user.name}</span>
                <span>Guests · {guests.join(", ") || "None yet"}</span>
              </>
            ) : (
              step === 1 && (
                <span>
                  {guests.length + 1}{" "}
                  {guests.length ? "travellers" : "traveller"} including you
                </span>
              )
            )}
          </section>
        )}
        <div className={s.actions}>
          {step > 0 && (
            <button
              type="button"
              disabled={busy}
              onClick={() => change({ step: step - 1 })}
            >
              Back
            </button>
          )}
          <button
            key={step}
            className="primary"
            disabled={busy || !valid || (step > 0 && (duplicate || tooMany))}
          >
            {busy
              ? "Creating…"
              : step === 2
                ? draft.hosting
                  ? "Create trip & review listing"
                  : "Create trip"
                : step === 1 && !guests.length
                  ? "Skip"
                  : "Continue"}{" "}
            <ArrowRight size={17} />
          </button>
        </div>
        <small className="muted">
          {saved
            ? "Drafts save on this device."
            : "Storage unavailable. Keep this page open to retain your draft."}
        </small>
      </form>
    );
  if (joining)
    return (
      <section className={"stack " + s.wizard}>
        <button className={s.back} onClick={() => go("Trips")}>
          ← My trips
        </button>{" "}
        <form
          className={"card stack " + s.joinOnly}
          onSubmit={(e) => {
            e.preventDefault();
            if (!complete || !preview || preview === "offline") return;
            const value = code.trim();
            if (!user) {
              try {
                sessionStorage.setItem("ula.join", value);
              } catch {}
              return go("Account");
            }
            void run("join", { code: value });
          }}
        >
          <h3>
            <Ticket size={20} /> Join a trip
          </h3>
          <label>
            Invite code
            <input
              autoCapitalize="characters"
              spellCheck={false}
              autoComplete="off"
              aria-describedby="invite-feedback"
              value={code}
              required
              pattern="[a-zA-Z0-9]{12}"
              title="Enter a 12-character invite code"
              placeholder="12-character code"
              onChange={(e) => {
                let value = e.target.value.trim();
                if (value.includes("/invite/"))
                  value = value.split("/invite/")[1].split(/[?#]/)[0];
                else if (value.includes("?invite="))
                  value =
                    new URLSearchParams(value.slice(value.indexOf("?"))).get(
                      "invite",
                    ) || "";
                if (code !== value) setPreview(undefined);
                setCode(value);
              }}
            />
          </label>
          <div id="invite-feedback" aria-live="polite">
            {!complete ? (
              <small className="muted">
                Paste your invite link or enter the 12-character code.
              </small>
            ) : preview === "offline" ? (
              <div className={s.split}>
                <small>
                  Couldn’t check this invite. Check your connection.
                </small>
                <button type="button" onClick={() => setRetry((n) => n + 1)}>
                  Retry
                </button>
              </div>
            ) : preview === undefined ? (
              <small>Checking invite…</small>
            ) : preview === null ? (
              <small role="alert">
                Invite unavailable. Ask for a fresh link.
              </small>
            ) : (
              preview && (
                <div className={s.review}>
                  <small className={s.ticketHead}>
                    <Ticket size={16} aria-hidden />
                    Trip invitation
                  </small>
                  <strong>
                    {preview.name} · Led by {preview.leader}
                  </strong>
                  <span className={s.ticketDate}>
                    {preview.start
                      ? date(preview.start) + " – " + date(preview.end)
                      : "Dates flexible"}
                  </span>
                  {preview.guest && (
                    <span>
                      Joining will claim {preview.guest}’s existing share.
                    </span>
                  )}
                </div>
              )
            )}
          </div>
          <button
            disabled={busy || !complete || !preview || preview === "offline"}
            className="primary"
          >
            {busy ? "Joining…" : user ? "Join trip" : "Sign in to join"}
          </button>
        </form>
      </section>
    );
  const hasDraft = Object.values(draft).some(Boolean);
  const sections = groups
    .map(([title, ...stages]) => ({
      title,
      items: trips
        .filter((t) => stages.includes(t.stage))
        .sort((a, b) =>
          title === "Past"
            ? b.start.localeCompare(a.start)
            : (a.start || "~").localeCompare(b.start || "~"),
        ),
    }))
    .filter((group) => group.items.length);
  const selected = sections.some((group) => group.title === filter)
    ? filter
    : "All";
  return (
    <section className={"stack " + s.library}>
      <div className={s.libraryHead}>
        <div>
          <h2>My trips</h2>
          <p>
            {trips.length
              ? "Pick up where you left off."
              : "Plan your first trip or join your friends."}
          </p>
        </div>
        <div className={s.actions}>
          <button disabled={busy} onClick={() => go("Join")}>
            <Ticket size={18} />
            Join trip
          </button>
          <button
            className="primary"
            disabled={busy}
            onClick={() => go("Create")}
          >
            <Plus size={18} />
            {hasDraft ? "Resume draft" : "Create trip"}
          </button>
        </div>
      </div>
      <div>
        <div className="stack">
          {!trips.length && (
            <div className="card stack">
              <h3>Where to next?</h3>
              <span className="muted">
                Browse public itineraries for inspiration.
              </span>
              <button onClick={() => go("Explore")}>
                Explore stories <ArrowRight size={16} />
              </button>
            </div>
          )}
          {sections.length > 1 && (
            <div role="group" className={s.filters} aria-label="Filter trips">
              {["All", ...sections.map((g) => g.title)].map((label) => (
                <button
                  key={label}
                  aria-pressed={label === selected}
                  onClick={() => setFilter(label)}
                >
                  {label}
                </button>
              ))}
            </div>
          )}
          {sections.map(({ title, items }) => {
            return (
              (selected === "All" || title === selected) && (
                <div key={title} className={s.group}>
                  <h3>{title}</h3>
                  {items.map((t) => {
                    const crew = t.members.filter(
                      (m) => !t.departed?.includes(m.id),
                    );
                    return (
                      <button
                        className={"card " + s.trip}
                        disabled={busy}
                        key={t.id}
                        onClick={() => run("select", { id: t.id })}
                      >
                        <span className="stack">
                          <span className={s.crew}>
                            <small>{t.stage}</small>
                            <span aria-hidden="true">
                              {crew.slice(0, 4).map((m) => (
                                <Face key={m.id} member={m} />
                              ))}
                            </span>
                          </span>
                          <strong>{t.name}</strong>
                          {t.place}
                          <span className="muted">
                            <CalendarDays size={15} />{" "}
                            {t.start
                              ? date(t.start) + " – " + date(t.end)
                              : "Dates flexible"}{" "}
                            · <Users size={15} /> {crew.length}
                          </span>
                          <Readiness trip={t} />
                          {t.requests.length > 0 && (
                            <b className={s.requests}>
                              Join requests · {t.requests.length}
                            </b>
                          )}
                          {t.stage === "Completed" && (
                            <b className={s.requests}>
                              {t.photos.length} photos ·{" "}
                              {t.story ? "Story published" : "Trip recap"}
                            </b>
                          )}
                        </span>
                        <ArrowRight size={20} />
                      </button>
                    );
                  })}
                </div>
              )
            );
          })}
          <button
            className={s.demo}
            disabled={busy}
            onClick={() => run("select", { id: "demo" })}
          >
            Explore the demo trip <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </section>
  );
}
