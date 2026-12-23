"use client";
import { useState } from "react";
import { Compass, MapPin, Copy, Send, Bookmark } from "lucide-react";
import type { Shared, Listing } from "./contracts";
import s from "./explore.module.css";

const money = (amount: number) => "₹" + (amount / 100).toLocaleString("en-IN");
type Entry = {
  onReport: (message: string) => void;
  listing: Listing;
  stories: boolean;
} & Pick<Shared, "session" | "go" | "act">;

function Card({ onReport, listing, stories, session, go, act }: Entry) {
  const { id, place } = listing;
  const story = stories ? listing.story : undefined;
  const open = stories ? undefined : listing.open;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);

  const [start, setStart] = useState("");
  const [friends, setFriends] = useState("");
  const [text, setText] = useState("");
  const guests = friends
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
  const invalid =
    guests.length > 80 ||
    guests.some((x) => x.length > 80) ||
    new Set(guests.map((x) => x.toLowerCase())).size !== guests.length;
  const item = story || open;
  if (!item) return null;
  const joined = open && session.trips.some((t) => t.id === id);
  return (
    <article className={"card stack " + s.entry}>
      <div className={s.location}>
        <MapPin size={16} />
        {place}
        {story && (
          <button
            className={s.save}
            aria-pressed={!!listing.saved}
            onClick={() =>
              session.user
                ? act("saveStory", { id, saved: !listing.saved }).catch(
                    () => {},
                  )
                : go("Account")
            }
          >
            <Bookmark
              size={16}
              fill={listing.saved ? "currentColor" : "none"}
            />
            {listing.saved ? "Saved" : "Save story"}
          </button>
        )}
      </div>
      <h3>{item.title}</h3>
      {!!story?.names?.length && (
        <small>Shared by {story.names.join(", ")}</small>
      )}
      <div className="row">
        <strong>{money(item.cost)} per person</strong>
        {open && (
          <span className="positive">
            {open.seats} {open.seats === 1 ? "seat" : "seats"} left
          </span>
        )}
      </div>
      {!!story?.photos.length && (
        <div className={s.photos}>
          {story.photos.map((src, i) => (
            <img
              loading="lazy"
              key={i}
              src={src}
              alt={place + " · Trip photo " + (i + 1)}
            />
          ))}
        </div>
      )}
      <p className={s.description}>{story?.text ?? open?.details}</p>
      {!!story?.plan.length && (
        <details>
          <summary>
            Itinerary · {story.plan.length}{" "}
            {story.plan.length === 1 ? "stop" : "stops"}
          </summary>
          {story.plan.map((stop, i) => (
            <div className={s.stop} key={i}>
              <strong>Day {stop.day}</strong>
              <span>{stop.title}</span>
            </div>
          ))}
        </details>
      )}
      {joined ? (
        <span className="muted">You’re on this trip</span>
      ) : open && listing.pending ? (
        <div role="status" className="positive stack">
          Request sent · Awaiting approval
          <button onClick={() => act("withdraw", { id }).catch(() => {})}>
            Withdraw request
          </button>
        </div>
      ) : !editing ? (
        <button
          className="primary"
          onClick={() => (session.user ? setEditing(true) : go("Account"))}
        >
          {story ? <Copy size={16} /> : <Send size={16} />}
          {story ? "Reuse this trip" : "Request to join"}
        </button>
      ) : (
        <form
          className="stack"
          onSubmit={async (e) => {
            e.preventDefault();
            if (busy || invalid) return;
            const data = new FormData(e.currentTarget);
            setBusy(true);
            try {
              if (story)
                await act("create", {
                  source: id,
                  place,
                  name: String(data.get("name")).trim(),
                  start,
                  end: data.get("end"),
                  guests,
                });
              else {
                await act("request", { id, text: text.trim() });
              }
              setEditing(false);
            } catch {
              /* Shared action handler displays errors. */
            } finally {
              setBusy(false);
            }
          }}
        >
          {story ? (
            <>
              <label>
                Trip name
                <input
                  required
                  name="name"
                  maxLength={80}
                  pattern=".*\S.*"
                  defaultValue={story.title.slice(0, 80)}
                />
              </label>
              <div className={s.dates}>
                <label>
                  Start date
                  <input
                    type="date"
                    name="start"
                    required
                    value={start}
                    onChange={(e) => setStart(e.target.value)}
                  />
                </label>
                <label>
                  End date
                  <input type="date" name="end" required min={start} />
                </label>
              </div>
              <label>
                Guests (optional)
                <textarea
                  placeholder="Names separated by commas"
                  value={friends}
                  onChange={(e) => setFriends(e.target.value)}
                />
              </label>
              {invalid ? (
                <p className="negative">
                  Use up to 80 unique names, each 80 characters or fewer.
                </p>
              ) : (
                <p className="muted">
                  We’ll copy the itinerary
                  {story.cost
                    ? " and set a budget of " +
                      money(story.cost * (1 + guests.length)) +
                      " for " +
                      (guests.length + 1)
                    : ""}
                  . Photos and personal details stay private.
                </p>
              )}
            </>
          ) : (
            <label>
              Introduce yourself
              <textarea
                required
                value={text}
                maxLength={80}
                onChange={(e) => setText(e.target.value)}
              />
              <span className="muted">
                {text.length}/80 · The organizers will see your name and
                message.
              </span>
            </label>
          )}
          <div className="row">
            <button
              disabled={busy || (story ? invalid : !text.trim())}
              className="primary"
            >
              {story ? "Create trip" : "Send request"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => setEditing(false)}
            >
              Cancel
            </button>
          </div>
        </form>
      )}
      {session.user && (
        <details className={s.safety}>
          <summary>Report or block trip</summary>
          <div className="stack">
            <p className="muted">
              Blocking hides both listings for you. Pending requests stay active
              until withdrawn.
            </p>
            <button
              onClick={() =>
                act("blockTrip", { id, blocked: true }).catch(() => {})
              }
            >
              Block trip
            </button>
            {listing.reported ? (
              <p>Report submitted</p>
            ) : (
              <form
                className="stack"
                onSubmit={(e) => {
                  e.preventDefault();
                  const reason = String(
                    new FormData(e.currentTarget).get("reason"),
                  ).trim();
                  if (reason)
                    act("report", { id, reason })
                      .then(() =>
                        onReport("Report submitted. The trip is now blocked."),
                      )
                      .catch(() => {});
                }}
              >
                <label>
                  What happened?
                  <input
                    name="reason"
                    required
                    pattern=".*\S.*"
                    maxLength={300}
                    placeholder="Describe the concern for moderators"
                  />
                </label>
                <button>Report and block trip</button>
              </form>
            )}
          </div>
        </details>
      )}
    </article>
  );
}

export default function Explore({ session, go, act }: Shared) {
  const [stories, setStories] = useState(true);
  const [query, setQuery] = useState("");
  const [confirmation, onReport] = useState("");
  const [saved, setSaved] = useState(false);
  const [limit, setLimit] = useState("");
  const [minimum, setMinimum] = useState("");
  const [sort, setSort] = useState("default");
  const filters =
    query.trim() || limit || minimum || saved || sort !== "default";
  function reset() {
    setQuery("");
    setLimit("");
    setMinimum("");
    setSaved(false);
    setSort("default");
  }
  const price = (l: Listing) => (stories ? l.story : l.open)?.cost ?? 0;
  const filtered = session.listings.filter((l) => {
    const item = stories ? l.story : l.open;
    if (!item || (!stories && !l.open?.seats) || (stories && saved && !l.saved))
      return false;
    if (limit && item.cost > Number(limit) * 100) return false;
    if (
      ((stories ? l.story?.plan.length : l.open?.seats) ?? 0) < Number(minimum)
    )
      return false;
    const words = [
      l.place,
      item.title,
      ...(stories
        ? [l.story?.text, ...(l.story?.plan.map((p) => p.title) ?? [])]
        : [l.open?.details]),
    ]
      .join(" ")
      .toLowerCase();
    return query
      .toLowerCase()
      .trim()
      .split(/\s+/)
      .every((w) => words.includes(w));
  });
  if (sort === "price") filtered.sort((a, b) => price(a) - price(b));
  if (sort === "place") filtered.sort((a, b) => a.place.localeCompare(b.place));
  return (
    <section className="stack">
      <div className={s.filters}>
        <div className="tabs">
          {["Stories", "Open trips"].map((name, i) => (
            <button
              key={name}
              aria-pressed={stories === (i === 0)}
              className={stories === (i === 0) ? "active" : ""}
              onClick={() => {
                setStories(i === 0);
                setMinimum("");
                setSaved(false);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <input
          type="search"
          placeholder="Search by destination or title"
          aria-label="Search by destination or title"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>
      <div className={s.refine}>
        <label>
          Max ₹ per person
          <input
            type="number"
            min="0"
            value={limit}
            placeholder="Any budget"
            onChange={(e) => setLimit(e.target.value)}
          />
        </label>
        <label>
          {stories ? "Minimum stops" : "Minimum seats"}
          <input
            type="number"
            min="0"
            value={minimum}
            placeholder="Any"
            onChange={(e) => setMinimum(e.target.value)}
          />
        </label>
        <label>
          Sort by
          <select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="default">Default</option>
            <option value="price">Lowest cost</option>
            <option value="place">Destination</option>
          </select>
        </label>
        {session.user && stories && (
          <button
            aria-pressed={saved}
            className={saved ? "primary" : ""}
            onClick={() => setSaved(!saved)}
          >
            Saved only
          </button>
        )}
        {filters && <button onClick={reset}>Reset filters</button>}
      </div>
      {!!session.withdrawals?.length && (
        <div className="card stack">
          <h3>Pending requests</h3>
          {session.withdrawals.map((l) => (
            <div className="row" key={l.id}>
              {l.place}
              <button
                onClick={() => act("withdraw", { id: l.id }).catch(() => {})}
              >
                Withdraw request
              </button>
            </div>
          ))}
        </div>
      )}
      {confirmation && (
        <div className="row" role="status">
          {confirmation}
          <button onClick={() => onReport("")}>Dismiss</button>
        </div>
      )}
      {!!session.blocked?.length && (
        <details className={"card " + s.safety}>
          <summary>Blocked trips ({session.blocked.length})</summary>
          {session.blocked.map((l) => (
            <div className="row" key={l.id}>
              {l.place}
              <button
                onClick={() =>
                  act("blockTrip", { id: l.id, blocked: false })
                    .then(() => onReport(""))
                    .catch(() => {})
                }
              >
                Unblock
              </button>
            </div>
          ))}
        </details>
      )}
      {filtered.length ? (
        <div className={s.cards}>
          {filtered.map((listing) => (
            <Card
              key={[listing.id, session.user?.id, stories].join("-")}
              {...{ listing, stories, session, go, act, onReport }}
            />
          ))}
        </div>
      ) : (
        <div className={"card stack " + s.empty}>
          <Compass size={40} strokeWidth={1.4} color="#c2410c" />
          <h3>
            {filters
              ? "No matches"
              : stories
                ? "No public stories yet"
                : "No open trips yet"}
          </h3>
          {filters ? (
            <button onClick={reset}>Clear search and filters</button>
          ) : (
            <>
              <p className="muted">
                {stories
                  ? "Published trip stories will appear here with photos, itineraries and costs per person."
                  : "When organizers offer seats on their trips, you can introduce yourself and ask to join."}
              </p>
              <button onClick={() => setStories(!stories)}>
                {stories ? "Browse open trips" : "Browse stories"}
              </button>
            </>
          )}
        </div>
      )}
    </section>
  );
}

export function Moderation({ session, act }: Shared) {
  if (!session.user?.staff) return <p>Moderator access required.</p>;
  return (
    <section className="stack">
      <h2>Moderation</h2>
      <p className="muted">
        Hiding a trip removes its story and open seats from Explore. Members
        retain access to their trip.
      </p>
      {!session.reviews?.length && (
        <p className="card">No reports to review.</p>
      )}
      {session.reviews?.map(({ listing: l, hidden, reasons }) => (
        <article className={"card stack " + s.entry} key={l.id}>
          <div className="row">
            <h3>{l.place}</h3>
            <strong>{hidden ? "Hidden" : "Awaiting review"}</strong>
          </div>
          {l.story && (
            <>
              <h4>{l.story.title}</h4>
              <p>{l.story.text}</p>
              {l.story.plan.map((stop, i) => (
                <p key={i}>
                  Day {stop.day} · {stop.title}
                </p>
              ))}
              <div className={s.photos}>
                {l.story.photos.map((src) => (
                  <img
                    key={src}
                    loading="lazy"
                    alt="Reported story"
                    src={src}
                  />
                ))}
              </div>
            </>
          )}
          {l.open && (
            <>
              <h4>{l.open.title}</h4>
              <p>{l.open.details}</p>
            </>
          )}
          <strong>Reports ({reasons.length})</strong>
          {reasons.map((reason, i) => (
            <p key={i}>{reason}</p>
          ))}
          <div className="row">
            {!hidden && (
              <button
                className="primary"
                onClick={() =>
                  act("moderate", { id: l.id, hidden: true }).catch(() => {})
                }
              >
                Hide trip
              </button>
            )}
            <button
              onClick={() =>
                act("moderate", { id: l.id, hidden: false }).catch(() => {})
              }
            >
              {hidden ? "Restore and resolve" : "Dismiss reports"}
            </button>
          </div>
        </article>
      ))}
    </section>
  );
}
