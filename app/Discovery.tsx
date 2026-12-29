"use client";
import { sampleArt } from "./sampleArt";
import { coverFor } from "./cover";
import { useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Lightbulb,
  CalendarDays,
  Compass,
  Copy,
  MapPin,
  Plus,
  Search,
  Send,
  SlidersHorizontal,
  Ticket,
  Users,
  X,
} from "lucide-react";
import type { Listing, Session } from "./contracts";
import s from "./discovery.module.css";

const vibes = [
  { label: "All" },
  {
    label: "🏔️ Hill station",
    pattern:
      /hill|mountain|ooty|munnar|kodai|coorg|nilgiri|coonoor|yercaud|manali|himalaya|shimla|trek/i,
  },
  {
    label: "🏖️ Beach",
    pattern:
      /beach|coast|goa\b|pondicherry|puducherry|varkala|gokarna|seaside|mahabalipuram/i,
  },
  {
    label: "🚗 Road trip",
    pattern: /road ?trip|drive|driving|highway|bike ride/i,
  },
  {
    label: "🍜 Foodie",
    pattern:
      /food|restaurant|cafe|café|cuisine|breakfast|lunch|dinner|biryani/i,
  },
  { label: "💸 Under ₹1,500/day" },
  { label: "✨ Open to join" },
];
const typeLabels = ["Any destination", "Hill station", "Beach", "City"];
const defaults = {
  duration: 0,
  group: 0,
  low: 0,
  high: 10000,
  type: 0,
  sort: "Newest",
};
const rupees = (paise: number) =>
  "₹" + Math.round(paise / 100).toLocaleString("en-IN");
const gate = (path: string, signedIn: boolean) =>
  signedIn ? path : "/login?returnTo=" + encodeURIComponent(path);
function summary(listing: Listing, open: boolean) {
  const story = open ? undefined : listing.story;
  const preview = open ? listing.open : undefined;
  const item = story || preview;
  if (!item || (open && !preview?.seats)) return [];
  const days =
    story?.days || Math.max(0, ...(story?.plan || []).map((stop) => stop.day));
  const daily = days ? item.cost / days : undefined;
  const words = [
    listing.place,
    item.title,
    story?.text,
    preview?.details,
    ...(story?.plan || []).map((stop) => stop.title),
  ].join(" ");
  return [
    {
      story,
      preview,
      id: listing.id,
      item,
      days,
      daily,
      words,
      place: listing.place,
      path:
        "/trips/" +
        (open ? "open" : "public") +
        "/" +
        encodeURIComponent(listing.id),
    },
  ];
}
type Entry = ReturnType<typeof summary>[number];

const storageKey = "ula-saved-trips";
function readBookmarks(): Set<string> {
  try {
    const value = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
    if (Array.isArray(value))
      return new Set(value.filter((path) => typeof path === "string"));
  } catch {
    // Browsers may restrict storage.
  }
  return new Set();
}

function Card({
  entry,
  priority,
  signedIn,
  saved,
  toggle,
  saving,
}: {
  entry: Entry;
  priority: boolean;
  signedIn: boolean;
  saved: boolean;
  saving: boolean;
  toggle: (entry: Entry) => void;
}) {
  const { story, preview, item, days, daily, place, path } = entry;
  const cover =
    story?.photos?.[0] || (story ? sampleArt(entry.id)[0] : undefined);
  const action = preview ? "Request to join" : "Clone this plan";
  return (
    <article className={s.card}>
      <a className={s.view} href={path}>
        <div className={s.cover}>
          <img
            loading={priority ? "eager" : "lazy"}
            fetchPriority={priority ? "high" : "auto"}
            alt=""
            src={
              cover?.startsWith("/api?")
                ? cover + "&size=card"
                : cover || coverFor(place)
            }
          />
          {preview ? (
            <span className={s.open}>
              Open Trip · {preview.seats}{" "}
              {preview.seats === 1 ? "seat" : "seats"} left
            </span>
          ) : (
            story?.verified && (
              <span className={s.verified}>
                <BadgeCheck size={16} /> Verified Costs
              </span>
            )
          )}
          <span className={s.cost}>
            {rupees(daily ?? item.cost)}{" "}
            <small>/ person{daily != null ? " / day" : ""}</small>
          </span>
        </div>
        <div className={s.body}>
          <div className={s.place}>
            <MapPin size={16} />
            {place}
            <svg
              width="62"
              height="23"
              aria-hidden="true"
              viewBox="0 0 62 23"
              fill="none"
            >
              <path
                d="M5 16C20 -20 40 44 57 6"
                stroke="currentColor"
                strokeDasharray="3 3"
              />
              <circle cx="5" cy="16" r="3" fill="currentColor" />
              <circle cx="57" cy="6" r="3" fill="currentColor" />
            </svg>
          </div>
          <h3>{item.title}</h3>
          <div className={s.meta}>
            {days > 0 && (
              <span>
                <CalendarDays size={15} />
                {days} {days === 1 ? "day" : "days"}
              </span>
            )}
            {story?.travellers != null && (
              <span>
                <Users size={15} />
                {story.travellers}{" "}
                {story.travellers === 1 ? "traveller" : "travellers"}
              </span>
            )}
            {story?.clones != null && (
              <span>
                <Copy size={15} />
                {story.clones} {story.clones === 1 ? "clone" : "clones"}
              </span>
            )}
            {preview && <span>Join by request</span>}
          </div>
        </div>
        <span className={s.more}>
          View trip <ArrowRight size={18} />
        </span>
      </a>
      <button
        className={s.bookmark}
        type="button"
        aria-label={"Save trip · " + item.title}
        disabled={saving}
        title={
          signedIn
            ? saved
              ? "Remove from account"
              : "Save to account"
            : saved
              ? "Remove from this device"
              : "Save on this device"
        }
        aria-pressed={saved}
        onClick={() => toggle(entry)}
      >
        <Bookmark size={19} fill={saved ? "currentColor" : "none"} />
      </button>
      <a
        className={s.action}
        aria-label={action + " · " + item.title}
        title={action}
        href={gate(path + "?intent=" + (preview ? "join" : "clone"), signedIn)}
      >
        {preview ? <Send size={19} /> : <Copy size={19} />}
      </a>
    </article>
  );
}

export default function Discovery({
  session,
  loadMore,
  more,
  directory,
  loading,
  error,
}: {
  session: Session;
  loadMore?: () => void;
  more: "idle" | "loading" | "error";
  directory: boolean;
  loading: boolean;
  error: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [vibe, setVibe] = useState(0);
  const [filters, setFilters] = useState(defaults);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const changes = useRef(new Map<string, boolean>());
  const [savedOnly, setSavedOnly] = useState(false);
  const [saving, setSaving] = useState(false);
  const [storageError, setStorageError] = useState(false);
  useEffect(() => {
    if (session.user) {
      const saved = new Set(
        session.listings
          .flatMap((l) => [
            ...(l.saved ? summary(l, false) : []),
            ...(l.savedOpen ? summary(l, true) : []),
          ])
          .map((e) => e.path),
      );
      for (const [path, on] of changes.current)
        if (on) saved.add(path);
        else saved.delete(path);
      setBookmarks(saved);
      return;
    }
    const sync = () => setBookmarks(readBookmarks());
    sync();
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [session]);
  async function toggleBookmark({ id, path, preview }: Entry) {
    if (saving) return;
    const next = session.user ? new Set(bookmarks) : readBookmarks();
    if (next.has(path)) next.delete(path);
    else next.add(path);
    try {
      if (session.user) {
        setSaving(true);
        const response = await fetch("/api", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: preview ? "saveOpen" : "saveStory",
            data: { id, saved: next.has(path) },
          }),
        });
        if (!response.ok) throw Error();
        changes.current.set(path, next.has(path));
      } else localStorage.setItem(storageKey, JSON.stringify([...next]));
      setBookmarks((prev) => {
        if (!session.user) return next;
        const merged = new Set(prev);
        if (next.has(path)) merged.add(path);
        else merged.delete(path);
        return merged;
      });
      setStorageError(false);
    } catch {
      setStorageError(true);
    } finally {
      setSaving(false);
    }
  }
  const dialog = useRef<HTMLDialogElement>(null);
  const signedIn = !!session.user;
  useEffect(() => {
    const saved = history.state?.discovery;
    const params = new URLSearchParams(location.search);
    if (saved?.directory === directory) {
      setQuery(saved.query);
      setVibe(saved.vibe);
      setFilters(saved.filters);
      setOpen(saved.open);
      setSavedOnly(!!saved.savedOnly);
    } else if (directory) {
      setOpen(params.get("mode") === "open");
    }
    if (directory && params.get("search") === "1")
      document.getElementById("discovery-search")?.focus();
  }, [directory]);
  // Keep search terms in this history entry, out of shared trip URLs.
  function rememberSearch() {
    history.replaceState(
      {
        ...history.state,
        discovery: { directory, query, vibe, filters, open, savedOnly },
      },
      "",
    );
  }
  const activeCount = [
    vibe,
    filters.type,
    filters.duration,
    filters.group,
    filters.low || filters.high !== defaults.high,
  ].filter(Boolean).length;
  const hasSearch = query.trim() || activeCount || savedOnly;
  const inOpen = open || vibe === 6;
  const list = session.listings.flatMap((l) =>
    summary(l, inOpen || (!directory && !l.story)),
  );
  const matching = list
    .filter(({ words, daily, days, story, path }) => {
      if (savedOnly && !bookmarks.has(path)) return false;
      if (!words.toLowerCase().includes(query.trim().toLowerCase()))
        return false;
      if (vibes[vibe].pattern && !vibes[vibe].pattern.test(words)) return false;
      if (vibe === 5 && (daily == null || daily >= 150000)) return false;
      const type =
        filters.type === 3
          ? /city|chennai|mumbai|bengaluru|bangalore|madurai|kochi|delhi|hyderabad/i
          : vibes[filters.type].pattern;
      if (type && !type.test(words)) return false;
      if (
        filters.duration &&
        (!days || (days <= 2 ? 1 : days <= 5 ? 2 : 3) !== filters.duration)
      )
        return false;
      if (
        filters.group &&
        (!story?.travellers ||
          (story.travellers <= 2 ? 1 : story.travellers <= 5 ? 2 : 3) !==
            filters.group)
      )
        return false;
      if (filters.low && (daily == null || daily < filters.low * 100))
        return false;
      if (filters.high < 10000 && (daily == null || daily > filters.high * 100))
        return false;
      return true;
    })
    .sort((a, b) => {
      if (filters.sort === "Popular")
        return (b.story?.clones ?? 0) - (a.story?.clones ?? 0);
      if (open || filters.sort === "Lowest budget")
        return (a.daily ?? a.item.cost) - (b.daily ?? b.item.cost);
      return (b.story?.publishedAt ?? 0) - (a.story?.publishedAt ?? 0);
    });
  // Search and filters cover the entire directory, including matches on later pages.
  const needMore =
    !!hasSearch ||
    filters.sort !== defaults.sort ||
    open ||
    matching.length === 0;
  useEffect(() => {
    if (needMore && more === "idle" && loadMore) loadMore();
  }, [needMore, more, loadMore]);
  const reset = () => {
    setSavedOnly(false);
    setVibe(0);
    setQuery("");
    setFilters(defaults);
  };
  const chips = (panel = false) => (
    <div
      className={panel ? s.pills : s.strip}
      role="group"
      aria-label="Trip vibes"
    >
      {vibes.map(
        ({ label }, i) =>
          (!directory || i !== 6) &&
          !(open && i === 5) && (
            <button
              key={label}
              type="button"
              aria-pressed={vibe === i}
              onClick={() => setVibe(i)}
            >
              {label}
            </button>
          ),
      )}
    </div>
  );
  const search = (
    <div className={s.search}>
      <Search size={19} />
      <input
        id="discovery-search"
        aria-label="Search trips"
        type="search"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search Kodaikanal, Pondicherry, road trips..."
      />
    </div>
  );
  return (
    <div className={s.discovery}>
      {directory ? (
        <section className={s.directory}>
          <h1>Explore</h1>
          <div className={s.switch}>
            {["Published Travelogues", "Open Trips"].map((title, i) => (
              <button
                key={title}
                aria-pressed={open === !!i}
                onClick={() => {
                  if (open === !!i) return;
                  setFilters(defaults);
                  if (vibe === 5) setVibe(0);
                  setOpen(!!i);
                }}
              >
                {title}
              </button>
            ))}
            <a href="/ideas" onClick={rememberSearch}>
              Trip ideas
            </a>
          </div>
          <div className={s.tools}>
            {search}
            <button
              aria-haspopup="dialog"
              onClick={() => dialog.current?.showModal()}
            >
              <SlidersHorizontal size={18} /> Filters
              {activeCount > 0 && " (" + activeCount + ")"}
            </button>
          </div>
        </section>
      ) : (
        <section className={s.hero}>
          <h1>
            Where’s your next <em>ula?</em>
          </h1>
          <p>
            Discover real itineraries, compare costs and find people to travel
            with.
          </p>
          {search}
          <div className={s.cta}>
            <a href={gate("/trips/new", signedIn)}>
              <Plus size={18} />
              Plan a trip
            </a>
            <a href={gate("/trips/join", signedIn)}>
              <Ticket size={18} />
              Join with code
            </a>
            <a href="/explore?mode=open" onClick={rememberSearch}>
              <Users size={18} /> Find travel buddies
            </a>
            <a href="/ideas" onClick={rememberSearch}>
              <Lightbulb size={18} /> Share an idea
            </a>
          </div>
          <svg aria-hidden="true" viewBox="0 0 300 85" fill="none">
            <path
              d="M7 67C102 -15 175 101 117 62S190 12 268 37"
              stroke="#9b310b"
              strokeWidth="2"
              strokeDasharray="6 5"
            />
            <circle cx="7" cy="67" r="5" fill="#c94812" />
            <path d="M260 31l36 10-38 10 6-10-4-10Z" fill="#18594d" />
          </svg>
        </section>
      )}
      <div className={s.filterRow}>
        <button
          type="button"
          className={s.saved}
          aria-pressed={savedOnly}
          onClick={() => setSavedOnly(!savedOnly)}
        >
          <Bookmark size={16} fill={savedOnly ? "currentColor" : "none"} />{" "}
          {signedIn ? "Saved to account" : "Saved on this device"}
        </button>
        {chips()}
      </div>
      {storageError && (
        <p role="alert">
          {signedIn
            ? "Couldn’t update your account. Refresh and try again."
            : "Couldn’t update saved trips. Check your browser’s storage permissions."}
        </p>
      )}
      <div className={s.heading}>
        <h2>
          {inOpen
            ? "Open trips"
            : directory
              ? "Travelogues"
              : "Trips from the community"}
        </h2>
        {!directory && (
          <a
            href={inOpen ? "/explore?mode=open" : "/explore"}
            onClick={rememberSearch}
          >
            Explore all <ArrowRight size={16} />
          </a>
        )}
      </div>
      {!loading && !error && directory && (
        <div className={s.results}>
          <span role="status">
            {matching.length} {matching.length === 1 ? "trip" : "trips"}
            {loadMore ? " loaded" : ""}
            {open ? " · Lowest budget first" : ""}
          </span>
          {hasSearch && matching.length > 0 ? (
            <button onClick={reset}>Clear filters</button>
          ) : null}
        </div>
      )}
      {loading ? (
        <div className={s.grid} role="status" aria-label="Loading trips">
          {[1, 2, 3].map((i) => (
            <div className={s.skeleton} key={i} />
          ))}
        </div>
      ) : error ? (
        <div className={s.empty} role="alert">
          We couldn’t load trips.
          <button onClick={() => location.reload()}>Try again</button>
        </div>
      ) : matching.length ? (
        <div
          className={s.grid}
          onClickCapture={(e) => {
            if (e.target instanceof Element && e.target.closest("a"))
              rememberSearch();
          }}
        >
          {matching.map((entry, index) => (
            <Card
              priority={index === 0}
              key={entry.path}
              entry={entry}
              signedIn={signedIn}
              saved={bookmarks.has(entry.path)}
              saving={saving}
              toggle={toggleBookmark}
            />
          ))}
        </div>
      ) : loadMore ? null : (
        <div className={s.empty} role="status">
          <Compass size={38} />
          <h3>
            {savedOnly && !bookmarks.size
              ? signedIn
                ? "No trips saved to your account yet"
                : "No trips saved on this device yet"
              : hasSearch
                ? "No trips match those filters yet"
                : inOpen
                  ? "No open trips yet"
                  : "No public stories yet"}
          </h3>
          {hasSearch ? (
            <button onClick={reset}>Clear filters</button>
          ) : (
            <p>
              {inOpen
                ? "Check back when hosts share new plans."
                : "When travellers publish their stories, you’ll find their routes, photos and costs here."}
            </p>
          )}
        </div>
      )}
      {loadMore && (
        <div className={s.demo}>
          {more === "error" && (
            <span role="alert">Couldn’t load more trips.</span>
          )}
          <button disabled={more === "loading"} onClick={loadMore}>
            {more === "loading"
              ? "Loading more trips…"
              : more === "error"
                ? "Retry"
                : "Load more trips"}
          </button>
        </div>
      )}
      {!directory && (
        <div className={s.demo}>
          Curious how Ula works?{" "}
          <a href="/trips#Sample">
            Try Ooty <ArrowRight size={16} />
          </a>
        </div>
      )}
      {directory && (
        <dialog
          ref={dialog}
          className={s.dialog}
          aria-labelledby="filter-title"
        >
          <form method="dialog">
            <div className={s.heading}>
              <h2 id="filter-title">Filters</h2>
              <button aria-label="Close filters">
                <X size={20} />
              </button>
            </div>
            {!open && (
              <>
                <fieldset>
                  <legend>Budget per day</legend>
                  <label>
                    From {rupees(filters.low * 100)}
                    <input
                      type="range"
                      min={0}
                      max={10000}
                      step={100}
                      value={filters.low}
                      onChange={(e) =>
                        setFilters({
                          ...filters,
                          low: Math.min(+e.target.value, filters.high),
                        })
                      }
                    />
                  </label>
                  <label>
                    To{" "}
                    {filters.high === 10000
                      ? "any amount"
                      : rupees(filters.high * 100)}
                    <input
                      type="range"
                      min={0}
                      max={10000}
                      step={100}
                      value={filters.high}
                      onChange={(e) =>
                        setFilters({
                          ...filters,
                          high: Math.max(+e.target.value, filters.low),
                        })
                      }
                    />
                  </label>
                </fieldset>
                {(["duration", "group"] as const).map((k) => (
                  <fieldset key={k}>
                    <legend>
                      {k === "duration" ? "Duration" : "Group size"}
                    </legend>
                    <div className={s.pills}>
                      {["Any", "1–2", "3–5", "6+"].map((n, i) => (
                        <button
                          type="button"
                          key={n}
                          aria-pressed={filters[k] === i}
                          onClick={() => setFilters({ ...filters, [k]: i })}
                        >
                          {n}
                          {k === "duration" && i > 0 ? " days" : ""}
                        </button>
                      ))}
                    </div>
                  </fieldset>
                ))}
              </>
            )}
            <label>
              Destination type
              <select
                value={filters.type}
                onChange={(e) =>
                  setFilters({ ...filters, type: +e.target.value })
                }
              >
                {typeLabels.map((label, i) => (
                  <option key={label} value={i}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <fieldset>
              <legend>Vibes</legend>
              {chips(true)}
            </fieldset>
            {!open && (
              <label>
                Sort by
                <select
                  value={filters.sort}
                  onChange={(e) =>
                    setFilters({ ...filters, sort: e.target.value })
                  }
                >
                  {["Newest", "Popular", "Lowest budget"].map((label) => (
                    <option key={label}>{label}</option>
                  ))}
                </select>
              </label>
            )}
            <div className={s.tools}>
              <button type="button" onClick={reset}>
                Clear filters
              </button>
              <button className="primary">
                Show trips ({matching.length})
              </button>
            </div>
          </form>
        </dialog>
      )}
    </div>
  );
}
