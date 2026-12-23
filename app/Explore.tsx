"use client";
import { useState } from "react";
import { Compass, MapPin, Copy, Send } from "lucide-react";
import type { Shared, Listing } from "./contracts";
import s from "./explore.module.css";

const money = (amount: number) => "₹" + (amount / 100).toLocaleString("en-IN");
type Entry = {
  listing: Listing;
  stories: boolean;
} & Pick<Shared, "session" | "go" | "act">;

function Card({ listing, stories, session, go, act }: Entry) {
  const { id, place } = listing;
  const story = stories ? listing.story : undefined;
  const open = stories ? undefined : listing.open;
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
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
      </div>
      <h3>{item.title}</h3>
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
      ) : open && (sent || listing.pending) ? (
        <p role="status" className="positive">
          Request sent · Awaiting approval
        </p>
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
                setSent(true);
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
    </article>
  );
}

export default function Explore({ session, go, act }: Shared) {
  const [stories, setStories] = useState(true);
  const [query, setQuery] = useState("");
  const filtered = session.listings
    .filter((l) => (stories ? l.story : (l.open?.seats ?? 0) > 0))
    .filter((l) =>
      [l.place, stories ? l.story?.title : l.open?.title]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
    );
  return (
    <section className="stack">
      <div className={s.filters}>
        <div className="tabs">
          {["Stories", "Open trips"].map((name, i) => (
            <button
              key={name}
              aria-pressed={stories === (i === 0)}
              className={stories === (i === 0) ? "active" : ""}
              onClick={() => setStories(i === 0)}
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
      {filtered.length ? (
        <div className={s.cards}>
          {filtered.map((listing) => (
            <Card
              key={[listing.id, session.user?.id, stories].join("-")}
              {...{ listing, stories, session, go, act }}
            />
          ))}
        </div>
      ) : (
        <div className={"card stack " + s.empty}>
          <Compass size={40} strokeWidth={1.4} color="#c2410c" />
          <h3>
            {query.trim()
              ? "No matches"
              : stories
                ? "No public stories yet"
                : "No open trips yet"}
          </h3>
          {query.trim() ? (
            <button onClick={() => setQuery("")}>Clear search</button>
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
