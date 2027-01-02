"use client";
import { readDetails } from "@/lib/domain/open-listing";
import RegionMap from "@/components/ui/RegionMap";
import DiscoveryShortcut from "./DiscoveryShortcut";
import Link from "next/link";
import { ViewTransition } from "react";
import { sampleArt } from "@/lib/shared/sampleArt";
import TripShortlist from "./TripShortlist";
import { coverFor } from "@/lib/shared/cover";
import DiscoveryFilters from "./DiscoveryFilters";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Bookmark,
  Lightbulb,
  Sparkles,
  Grid2X2,
  Rows2,
  Share2,
  Check,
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
import type { Listing, Session } from "@/lib/domain/contracts";
import s from "@/styles/modules/discovery.module.css";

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
export type DiscoverySettings = typeof defaults;
const defaults = {
  month: "",
  departure: "",
  seats: 0,
  duration: 0,
  group: 0,
  low: 0,
  high: 10000,
  type: 0,
  sort: "Newest",
};
const number = new Intl.NumberFormat("en-IN");
const rupees = (paise: number) => "₹" + number.format(Math.round(paise / 100));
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
  ]
    .join(" ")
    .toLowerCase();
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
  const [shareStatus, setShareStatus] = useState("");
  useEffect(() => {
    if (!shareStatus) return;
    const timeout = window.setTimeout(() => setShareStatus(""), 2800);
    return () => window.clearTimeout(timeout);
  }, [shareStatus]);
  async function shareTrip() {
    const url = location.origin + path;
    if (navigator.share) {
      try {
        await navigator.share({ title: item.title, url });
        return;
      } catch (error) {
        if (error instanceof DOMException && error.name === "AbortError")
          return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareStatus("Link copied");
    } catch {
      window.prompt("Copy this public trip link", url);
    }
  }
  const cover =
    story?.photos?.[0] || (story ? sampleArt(entry.id)[0] : undefined);
  const action = preview ? "Request to join" : "Clone this plan";
  return (
    <article className={s.card}>
      <Link prefetch={false} className={s.view} href={path}>
        <div className={s.cover}>
          <ViewTransition
            name={"cover-" + entry.id}
            share="journey"
            default="none"
          >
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
          </ViewTransition>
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
      </Link>
      <button
        className={s.share}
        type="button"
        onClick={shareTrip}
        aria-label={"Share trip · " + item.title}
        title="Share trip"
      >
        {shareStatus ? <Check size={20} /> : <Share2 size={19} />}
      </button>
      <span role="status" className={s.shareStatus}>
        {shareStatus}
      </span>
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
  const [layout, setLayout] = useState<"grid" | "feed" | null>(null);
  const [narrow, setNarrow] = useState(false);
  const layoutKey = directory ? "ula-explore-layout" : "ula-home-layout";
  useEffect(() => {
    const media = matchMedia("(max-width: 628px)");
    const resize = () => setNarrow(media.matches);
    resize();
    media.addEventListener("change", resize);
    try {
      const value = localStorage.getItem(layoutKey);
      setLayout(value === "feed" || value === "grid" ? value : null);
    } catch {
      // The selected view remains usable without persistent storage.
    }
    return () => media.removeEventListener("change", resize);
  }, [layoutKey]);
  const view = layout ?? (narrow ? "feed" : "grid");
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [vibe, setVibe] = useState(0);
  const [filters, setFilters] = useState(defaults);
  const [bookmarks, setBookmarks] = useState<Set<string>>(new Set());
  const changes = useRef(new Map<string, boolean>());
  const [expandedHistory, expandHistory] = useState(false);
  const [personal, setPersonal] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const recentKey = "ula-recent:" + (session.user?.id ?? "guest");
  useEffect(() => {
    try {
      const data = JSON.parse(sessionStorage.getItem(recentKey) || "[]");
      setRecent(
        Array.isArray(data)
          ? data.filter((x) => typeof x === "string").slice(0, 6)
          : [],
      );
    } catch {
      setRecent([]);
    }
  }, [recentKey]);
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
  const [filtersRequested, setFiltersRequested] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const signedIn = !!session.user;
  useEffect(() => {
    if (directory) {
      document.documentElement.dataset.filtersReady = "true";
      if (
        dialog.current?.open ||
        document.documentElement.dataset.pendingFilters
      ) {
        setFiltersRequested(true);
        if (!dialog.current?.open) dialog.current?.showModal();
      }
      delete document.documentElement.dataset.pendingFilters;
    }
    const saved = history.state?.discovery;
    const params = new URLSearchParams(location.search);
    if (saved?.directory === directory) {
      setQuery(saved.query);
      setVibe(saved.vibe);
      setFilters(saved.filters);
      setOpen(saved.open);
      setSavedOnly(!!saved.savedOnly);
      setPersonal(!!saved.personal);
    } else if (directory) {
      setOpen(params.get("mode") === "open");
      setSavedOnly(params.get("saved") === "1");
    }
    if (directory && params.get("search") === "1")
      document.getElementById("discovery-search")?.focus();
  }, [directory]);
  // Keep search terms in this history entry, out of shared trip URLs.
  function rememberSearch() {
    history.replaceState(
      {
        ...history.state,
        discovery: {
          directory,
          query,
          vibe,
          filters,
          open,
          savedOnly,
          personal,
        },
      },
      "",
    );
  }
  const activeCount = [
    vibe,
    filters.type,
    filters.seats,
    filters.month,
    filters.departure,
    filters.duration,
    filters.group,
    filters.low || filters.high !== defaults.high,
  ].filter(Boolean).length;
  const hasSearch = personal || query.trim() || activeCount || savedOnly;
  const inOpen = open || vibe === 6;
  const needle = query.trim().toLowerCase();
  const list = useMemo(
    () =>
      session.listings.flatMap((l) =>
        summary(l, inOpen || (!directory && !l.story)),
      ),
    [session.listings, inOpen, directory],
  );
  const openTrips =
    !directory && !hasSearch
      ? session.listings.flatMap((l) => summary(l, true)).slice(0, 6)
      : [];
  const interests = useMemo(() => {
    const seeds = list.filter(
      (e) => bookmarks.has(e.path) || recent.includes(e.path),
    );
    const places = new Set(seeds.map((e) => e.place.toLowerCase()));
    const tags = vibes.filter(
      (v) => v.pattern && seeds.some((e) => v.pattern!.test(e.words)),
    );
    return new Set(
      list
        .filter(
          (e) =>
            !bookmarks.has(e.path) &&
            !recent.includes(e.path) &&
            (places.has(e.place.toLowerCase()) ||
              tags.some((v) => v.pattern!.test(e.words))),
        )
        .map((e) => e.path),
    );
  }, [list, bookmarks, recent]);
  const matching = list
    .filter(({ words, daily, days, story, path, preview }) => {
      if (filters.month || filters.departure) {
        const details = readDetails(preview?.details);
        if (
          filters.month &&
          !details.Month?.toLowerCase().includes(
            filters.month.slice(0, 3).toLowerCase(),
          )
        )
          return false;
        if (
          filters.departure &&
          !details["Departure city"]
            ?.toLowerCase()
            .includes(filters.departure.trim().toLowerCase())
        )
          return false;
      }
      if (filters.seats && (preview?.seats ?? 0) < filters.seats) return false;
      if (personal && !interests.has(path)) return false;
      if (savedOnly && !bookmarks.has(path)) return false;
      if (!words.includes(needle)) return false;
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
  const showRail = openTrips.length > 0 && matching.some((e) => e.story);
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
    setPersonal(false);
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
              {!directory && !panel ? (
                <>
                  <span aria-hidden="true">
                    {i === 0 ? <Sparkles size={21} /> : label.split(" ")[0]}
                  </span>
                  {i === 0 ? label : label.slice(label.indexOf(" ") + 1)}
                </>
              ) : (
                label
              )}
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
        placeholder={directory ? "Search trips" : "Search places or trips"}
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
              data-open-filters=""
              aria-haspopup="dialog"
              onClick={() => {
                setFiltersRequested(true);
                if (!dialog.current?.open) dialog.current?.showModal();
              }}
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
          <p>Find travel buddies, share costs and plan together.</p>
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
      {needle && (
        <div className={s.suggestions}>
          {Array.from(new Set(list.map((e) => e.place)))
            .filter(
              (p) =>
                p.toLowerCase().startsWith(needle) &&
                p.toLowerCase() !== needle,
            )
            .slice(0, 4)
            .map((p) => (
              <button key={p} onClick={() => setQuery(p)}>
                <MapPin size={16} />
                {p}
              </button>
            ))}
        </div>
      )}
      {!directory && <div className={s.categories}>{chips()}</div>}
      {!directory && session.user && !hasSearch && (
        <DiscoveryShortcut key={session.user.id} />
      )}
      {!directory && !hasSearch && !loading && !error && (
        <TripShortlist
          entries={matching}
          directory={false}
          remember={rememberSearch}
        />
      )}
      <div className={s.filterRow}>
        <button
          type="button"
          className={s.saved}
          aria-pressed={savedOnly}
          onClick={() => {
            setPersonal(false);
            setSavedOnly(!savedOnly);
          }}
        >
          <Bookmark size={16} fill={savedOnly ? "currentColor" : "none"} />{" "}
          {signedIn ? "Saved to account" : "Saved on this device"}
        </button>
        {(personal || interests.size > 0) && (
          <button
            className={s.saved}
            aria-pressed={personal}
            onClick={() => {
              setSavedOnly(false);
              setPersonal(!personal);
            }}
          >
            For you
          </button>
        )}
        {directory ? (
          chips()
        ) : (
          <>
            <a
              className={s.saved}
              href="/explore?mode=open"
              onClick={rememberSearch}
            >
              <Users size={16} /> Find travel buddies
            </a>
            <a className={s.saved} href="/ideas" onClick={rememberSearch}>
              <Lightbulb size={16} />
              Trip ideas
            </a>
          </>
        )}
      </div>
      {personal && (
        <p role="status">
          Trips like those you saved or viewed, based on destinations and travel
          style.
        </p>
      )}
      {!hasSearch &&
        recent.some((path) => list.some((e) => e.path === path)) && (
          <details
            className={s.recent}
            open={expandedHistory}
            onToggle={(e) => expandHistory(e.currentTarget.open)}
          >
            <summary>Recently viewed</summary>
            {expandedHistory &&
              recent.map((path) => {
                const entry = list.find((e) => e.path === path);
                return entry ? (
                  <a key={path} href={entry.path} onClick={rememberSearch}>
                    {entry.item.title}
                  </a>
                ) : null;
              })}
            <button
              onClick={() => {
                setRecent([]);
                try {
                  sessionStorage.removeItem(recentKey);
                } catch {}
              }}
            >
              Clear history
            </button>
          </details>
        )}
      {storageError && (
        <p role="alert">
          {signedIn
            ? "Couldn’t update your account. Refresh and try again."
            : "Couldn’t update saved trips. Check your browser’s storage permissions."}
        </p>
      )}
      {showRail && (
        <section className={s.buddies}>
          <div className={s.heading}>
            <h2>Open to join</h2>
            <a href="/explore?mode=open" onClick={rememberSearch}>
              See all <ArrowRight size={16} />
            </a>
          </div>
          <div className={s.rail}>
            {openTrips.map(({ path, place, preview, item }) => (
              <a key={path} href={path} onClick={rememberSearch}>
                <img alt="" src={coverFor(place)} loading="lazy" />
                <strong>{place}</strong>
                <span>
                  {preview!.seats} {preview!.seats === 1 ? "seat" : "seats"} ·{" "}
                  {rupees(item.cost)}
                </span>
              </a>
            ))}
          </div>
        </section>
      )}
      <div className={s.heading}>
        <h2>
          {inOpen
            ? "Open trips"
            : directory
              ? "Travelogues"
              : showRail
                ? "Travel stories"
                : "Community trips"}
        </h2>
        <div className={s.viewTools}>
          {!directory && (
            <a
              href={inOpen ? "/explore?mode=open" : "/explore"}
              onClick={rememberSearch}
            >
              Explore all <ArrowRight size={16} />
            </a>
          )}
          <div className={s.layouts} role="group" aria-label="Trip layout">
            {(["grid", "feed"] as const).map((type) => {
              const label = type === "grid" ? "Grid view" : "Feed view";
              return (
                <button
                  key={type}
                  type="button"
                  aria-pressed={view === type}
                  aria-label={label}
                  title={label}
                  onClick={() => {
                    setLayout(type);
                    try {
                      localStorage.setItem(layoutKey, type);
                    } catch {
                      /* Session only. */
                    }
                  }}
                >
                  {type === "grid" ? (
                    <Grid2X2 size={19} />
                  ) : (
                    <Rows2 size={19} />
                  )}
                </button>
              );
            })}
          </div>
        </div>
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
      {directory && matching.length > 0 && (
        <RegionMap places={Array.from(new Set(matching.map((e) => e.place)))} />
      )}
      {directory && !inOpen && !loading && !error && (
        <TripShortlist entries={matching} directory remember={rememberSearch} />
      )}
      {loading ? (
        <div
          className={s.grid}
          data-layout={layout ?? undefined}
          role="status"
          aria-label="Loading trips"
        >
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
          data-layout={layout ?? undefined}
          onClickCapture={(e) => {
            if (e.target instanceof Element) {
              const link = e.target.closest("a");
              if (!link) return;
              rememberSearch();
              if (list.some((item) => item.path === link.pathname)) {
                const next = [
                  link.pathname,
                  ...recent.filter((path) => path !== link.pathname),
                ].slice(0, 6);
                try {
                  sessionStorage.setItem(recentKey, JSON.stringify(next));
                } catch {}
              }
            }
          }}
        >
          {matching
            .filter(
              (e) => !showRail || !openTrips.some((o) => o.path === e.path),
            )
            .map((entry, index) => (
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
          id="trip-filters"
          onToggle={(event) => {
            if (event.currentTarget.open) setFiltersRequested(true);
          }}
          suppressHydrationWarning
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
            {filtersRequested && (
              <DiscoveryFilters
                filters={filters}
                setFilters={setFilters}
                open={open}
                reset={reset}
                count={matching.length}
              >
                {chips(true)}
              </DiscoveryFilters>
            )}
          </form>
        </dialog>
      )}
    </div>
  );
}
