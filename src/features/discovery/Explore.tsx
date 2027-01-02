"use client";
import { useState, useEffect, useRef } from "react";
import {
  ArrowRight,
  ArrowLeft,
  Compass,
  MapPin,
  Copy,
  Send,
  Bookmark,
  Plus,
  Ticket,
  Route,
  TrainFront,
  Search,
  SlidersHorizontal,
  Users,
  BookOpen,
  X,
  Images,
  Sparkles,
  MountainSnow,
} from "lucide-react";
import type { Shared, Listing } from "@/lib/domain/contracts";
import s from "@/styles/modules/explore.module.css";

const money = (amount: number) => "₹" + (amount / 100).toLocaleString("en-IN");
type Focus = { id: string; editing?: boolean };
type Entry = {
  selected: Focus | null;
  focus: (value: Focus | null) => void;
  login: (value: Focus) => void;
  onReport: (message: string) => void;
  listing: Listing;
  stories: boolean;
} & Pick<Shared, "session" | "go" | "act">;

function Card({
  selected,
  focus,
  login,
  onReport,
  listing,
  stories,
  session,
  act,
}: Entry) {
  const { id, place } = listing;
  const story = stories ? listing.story : undefined;
  const open = stories ? undefined : listing.open;
  const editing = !!selected?.editing;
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
  const view = () => focus({ id });
  function startAction() {
    if (!session.user) login({ id, editing: true });
    else focus({ id, editing: true });
  }
  const readLabel = story ? "Read story" : "View trip";
  const seats = open && (
    <span className={s.seats}>
      <Users size={15} />
      {open.seats} {open.seats === 1 ? "seat" : "seats"} left
    </span>
  );
  return (
    <article
      className={"card stack " + s.entry + (selected ? " " + s.detail : "")}
    >
      {!!story?.photos.length ? (
        selected ? (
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
        ) : (
          <button
            className={s.cover}
            onClick={view}
            aria-label={readLabel + " · " + item.title}
          >
            <img
              loading="lazy"
              src={story.photos[0]}
              alt={place + " · Trip photo 1"}
            />
            {story.photos.length > 1 && (
              <span>
                <Images size={15} />
                {story.photos.length}
              </span>
            )}
          </button>
        )
      ) : (
        !selected && (
          <button
            className={s.postcard}
            onClick={view}
            aria-label={readLabel + " · " + item.title}
          >
            <MountainSnow size={58} />
            <span>{place}</span>
          </button>
        )
      )}
      <div className={s.location}>
        <span className={s.pin}>
          <MapPin size={16} />
          {place}
        </span>
        {story ? (
          <button
            className={s.save}
            aria-pressed={!!listing.saved}
            onClick={() =>
              session.user
                ? act("saveStory", { id, saved: !listing.saved }).catch(
                    () => {},
                  )
                : login({ id })
            }
          >
            <Bookmark
              size={16}
              fill={listing.saved ? "currentColor" : "none"}
            />
            {listing.saved ? "Saved" : "Save story"}
          </button>
        ) : (
          seats
        )}
      </div>
      <h3>
        {selected ? (
          item.title
        ) : (
          <button className={s.title} onClick={view}>
            {item.title}
          </button>
        )}
      </h3>
      {!!story?.names?.length && (
        <small className={selected ? "" : s.clamp}>
          Shared by {story.names.join(", ")}
        </small>
      )}
      <p
        style={{ whiteSpace: "pre-line" }}
        className={s.description + (selected ? "" : " " + s.clamp)}
      >
        {story?.text ?? open?.details}
      </p>
      <div className={s.meta}>
        <span>
          <strong>{money(item.cost)}</strong> per person
        </span>
        {!selected && !!story?.plan.length && (
          <span>
            <Route size={16} />
            {story.plan.length} {story.plan.length === 1 ? "stop" : "stops"}
          </span>
        )}
      </div>
      {!selected && (
        <button className={s.read} onClick={view}>
          {readLabel}
          <ArrowRight size={17} />
        </button>
      )}
      {selected && (
        <>
          {!!story?.plan.length && (
            <details open>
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
            <button
              className="primary"
              onClick={() => act("select", { id }).catch(() => {})}
            >
              Go to my trip <ArrowRight size={17} />
            </button>
          ) : open && listing.pending ? (
            <div role="status" className="positive stack">
              Request sent · Awaiting approval
              <button onClick={() => act("withdraw", { id }).catch(() => {})}>
                Withdraw request
              </button>
            </div>
          ) : !editing ? (
            <button className="primary" onClick={startAction}>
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
                  view();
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
                <button type="button" disabled={busy} onClick={view}>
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
                  Blocking hides both listings for you. Pending requests stay
                  active until withdrawn.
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
                            onReport(
                              "Report submitted. The trip is now blocked.",
                            ),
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
        </>
      )}
    </article>
  );
}

export default function Explore({ session, go, act }: Shared) {
  const [stories, setStories] = useState(true);
  const [selected, setSelected] = useState<Focus | null>(null);
  const [showFilters, toggleFilters] = useState(false);
  const detailTitle = useRef<HTMLButtonElement>(null);
  const restoreKey = "ula-explore-after-sign-in";
  function login(value: Focus) {
    go("Account", { value, stories });
  }
  useEffect(() => {
    function restore() {
      const reader = history.state?.reader;
      setStories(reader?.stories ?? true);
      setSelected(reader?.value ?? null);
      if (!reader?.value && reader?.scroll)
        requestAnimationFrame(() => window.scrollTo(0, reader.scroll));
    }
    restore();
    window.addEventListener("popstate", restore);
    return () => window.removeEventListener("popstate", restore);
  }, []);
  useEffect(() => {
    if (!session.user) return;
    try {
      const data = JSON.parse(sessionStorage.getItem(restoreKey) || "null");
      sessionStorage.removeItem(restoreKey);
      if (
        data?.until > Date.now() &&
        typeof data.stories === "boolean" &&
        typeof data.value?.id === "string"
      ) {
        history.replaceState(
          { ...history.state, reader: { stories: data.stories } },
          "",
        );
        history.pushState(
          { ...history.state, reader: { ...data, fromFeed: true } },
          "",
        );
        setStories(data.stories);
        setSelected(data.value);
      }
    } catch {}
  }, [session.user?.id]);
  function focus(value: Focus | null) {
    if (!value && history.state?.reader?.fromFeed) {
      history.back();
      return;
    }
    if (!selected && value) {
      history.replaceState(
        { ...history.state, reader: { stories, scroll: window.scrollY } },
        "",
      );
      history.pushState(
        { ...history.state, reader: { stories, value, fromFeed: true } },
        "",
      );
    } else {
      history.replaceState(
        {
          ...history.state,
          reader: { ...history.state?.reader, stories, value },
        },
        "",
      );
    }
    setSelected(value);
  }
  useEffect(() => {
    if (selected) {
      window.scrollTo(0, 0);
      detailTitle.current?.focus({ preventScroll: true });
    }
  }, [selected?.id]);
  const [query, setQuery] = useState("");
  const [confirmation, onReport] = useState("");
  const [saved, setSaved] = useState(false);
  const [limit, setLimit] = useState("");
  const [minimum, setMinimum] = useState("");
  const [sort, setSort] = useState("default");
  const advanced = !!(limit || minimum || saved || sort !== "default");
  const filters = query.trim() || advanced;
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
  const active =
    selected &&
    session.listings.find(
      (l) => l.id === selected.id && (stories ? l.story : l.open),
    );
  const actions = {
    session,
    stories,
    act,
    go,
    onReport,
    focus,
    login,
    selected,
  };
  if (selected)
    return (
      <section className={"stack " + s.reader}>
        <button
          ref={detailTitle}
          className={s.back}
          onClick={() => focus(null)}
        >
          <ArrowLeft size={18} /> Back to {stories ? "stories" : "open trips"}
        </button>
        {confirmation && <div role="status">{confirmation}</div>}
        {active ? (
          <Card listing={active} {...actions} />
        ) : (
          !confirmation && (
            <p className="card">
              This trip is no longer public or is hidden from your feed.
            </p>
          )
        )}
      </section>
    );
  const published = session.listings.some((l) =>
    stories ? l.story : l.open?.seats,
  );
  return (
    <section className={"stack " + s.feed}>
      <div className={s.hero}>
        <h1>
          Where to <em>next?</em>
        </h1>
        <p>Find a trip you love. Plan one together.</p>
        <div className={s.buttons}>
          <button className="primary" onClick={() => go("Create")}>
            <Plus size={18} />
            Create trip
          </button>
          <button onClick={() => go("Join")}>
            <Ticket size={18} />
            Join trip
          </button>
        </div>
      </div>
      <div className={s.filters}>
        <div className={s.tabs}>
          {["Stories", "Open trips"].map((name, i) => (
            <button
              key={name}
              aria-pressed={stories === (i === 0)}
              onClick={() => {
                setStories(i === 0);
                setMinimum("");
                setSaved(false);
              }}
            >
              {i === 0 ? <BookOpen size={17} /> : <Users size={17} />}
              {name}
            </button>
          ))}
        </div>
        {(published || filters) && (
          <div className={s.search}>
            <label>
              <Search size={18} />
              <input
                type="search"
                placeholder="Search trips"
                aria-label="Search by destination or title"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <button
              aria-expanded={showFilters}
              aria-label="Filters"
              title="Filters"
              className={advanced ? s.used : ""}
              onClick={() => toggleFilters(!showFilters)}
            >
              {showFilters ? <X size={17} /> : <SlidersHorizontal size={17} />}
            </button>
          </div>
        )}
      </div>
      {showFilters && (published || filters) && (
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
      )}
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
              listing={listing}
              {...actions}
            />
          ))}
        </div>
      ) : (
        <div className={s.empty}>
          {filters ? (
            <>
              <h3>No matches</h3>
              <button onClick={reset}>Clear search and filters</button>
            </>
          ) : (
            <>
              <div className={s.emptyCopy}>
                <span className={s.stamp}>
                  <Compass size={29} />
                </span>
                <div>
                  <h3>
                    {stories ? "No public stories yet" : "No open trips yet"}
                  </h3>
                  <p>
                    {stories
                      ? "When travelers publish their trips, you’ll find their photos, routes and costs here."
                      : "When groups have room for more, you’ll see available seats here."}
                  </p>
                </div>
              </div>
              <button className={s.switch} onClick={() => setStories(!stories)}>
                {stories ? "Browse open trips" : "Browse stories"}
                <ArrowRight size={17} />
              </button>
            </>
          )}
        </div>
      )}
      {!filters && (
        <div className={s.sample}>
          <div className={s.ticket}>
            <span className={s.badge}>
              <Sparkles size={15} />
              Sample trip
            </span>
            <h3>Ooty getaway</h3>
            <p>Explore a group itinerary, split expenses and try the chat.</p>
          </div>
          <div className={s.route} aria-hidden="true">
            <TrainFront size={27} />
            <span />
            <MapPin size={25} />
          </div>
          <button onClick={() => act("select", { id: "demo" }).catch(() => {})}>
            Try Ooty
            <ArrowRight size={17} />
          </button>
        </div>
      )}
    </section>
  );
}

function ReviewAction({
  listing,
  hide,
  hidden,
  act,
}: {
  listing: Listing;
  hide: boolean;
  hidden: boolean;
  act: Shared["act"];
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const label = hide
    ? "Hide trip"
    : hidden
      ? "Restore and resolve"
      : "Dismiss reports";
  return (
    <>
      <button
        className={hide ? "primary" : undefined}
        onClick={() => dialog.current?.showModal()}
      >
        {label}
      </button>
      <dialog ref={dialog} className={s.confirm} aria-label={label}>
        <form
          method="dialog"
          className="stack"
          onSubmit={(e) => {
            if (
              (e.nativeEvent as SubmitEvent).submitter?.getAttribute(
                "value",
              ) === "confirm"
            )
              void act("moderate", { id: listing.id, hidden: hide }).catch(
                () => {},
              );
          }}
        >
          <h3>
            {label} · {listing.place}
          </h3>
          <p>
            {hide
              ? "This trip will disappear from public listings. Members will still have access."
              : hidden
                ? "This trip will become public again and all reports will be cleared."
                : "All reports for this trip will be cleared. The listing will stay public."}
          </p>
          <div className="row">
            <button autoFocus>Cancel</button>
            <button className="primary" value="confirm">
              {label}
            </button>
          </div>
        </form>
      </dialog>
    </>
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
              <p style={{ whiteSpace: "pre-line" }}>{l.open.details}</p>
            </>
          )}
          <strong>Reports ({reasons.length})</strong>
          {reasons.map((reason, i) => (
            <p key={i}>{reason}</p>
          ))}
          <div className="row">
            {!hidden && (
              <ReviewAction listing={l} hide hidden={hidden} act={act} />
            )}
            <ReviewAction listing={l} hide={false} hidden={hidden} act={act} />
          </div>
        </article>
      ))}
    </section>
  );
}
