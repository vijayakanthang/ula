"use client";
import Notifications, {
  useTripAlerts,
  browserAlertsEnabled,
} from "./Notifications";
import { stagePhotos } from "./upload";
import dynamic from "next/dynamic";
import { useState, useEffect, useRef } from "react";
import {
  Bell,
  Compass,
  ChevronRight,
  House,
  Settings,
  Heart,
  BriefcaseBusiness,
  Menu,
  X,
  UserRound,
} from "lucide-react";
import { usePathname } from "next/navigation";
import QuickCalc from "./QuickCalc";
import GlassNav, { CreateMenu } from "./GlassNav";
import Home from "./Home";
import { recordLedger } from "./ledger";
import { outbox, canQueue, overlay, type Pending } from "./outbox";
import { demo } from "./seed";
import type { Trip } from "./model";
import type { Session, Shared } from "./contracts";
function Opening() {
  return (
    <div role="status" className="opening">
      Opening Ula…
    </div>
  );
}
const pages = {
  Notifications,
  Inbox: dynamic(() => import("./Inbox")),
  Welcome: dynamic(() => import("./Welcome")),
  Moderation: dynamic(() => import("./Explore").then((m) => m.Moderation)),
  Home,
  Trips: dynamic(() => import("./Trips")),
  Explore: dynamic(() => import("./Explore")),
  Plan: dynamic(() => import("./Plan"), { loading: Opening }),
  Money: dynamic(() => import("./Money"), { loading: Opening }),
  Memories: dynamic(() => import("./Memories"), { loading: Opening }),
  Members: dynamic(() => import("./Members"), { loading: Opening }),
  Chat: dynamic(() => import("./Chat"), { loading: Opening }),
  Account: dynamic(() => import("./Account")),
};

const inside = ["Home", "Plan", "Chat", "Money", "Memories", "Members"];
const protectedPages = [
  "Inbox",
  "Create",
  "Join",
  "Trips",
  "Notifications",
  "Moderation",
];
const nav = {
  Account: UserRound,
  Notifications: Bell,
  Trips: BriefcaseBusiness,
  Explore: Compass,
};
const label = (s: string) =>
  (
    ({
      Home: "Trip home",
      Inbox: "Chat",
      Trips: "My trips",
      Create: "Create trip",
      Join: "Join trip",
    }) as Record<string, string>
  )[s] || s;
const route = (name: string) =>
  Object.hasOwn(pages, name) ||
  ["Create", "Join", "Packing", "Balances", "Expense"].includes(name)
    ? name
    : "Explore";
function returnPage() {
  try {
    const name = sessionStorage.getItem("ula.return");
    sessionStorage.removeItem("ula.return");
    if (name && name !== "Account") return route(name);
  } catch {}
  return "Trips";
}
async function api(action: string, data?: unknown) {
  if (document.querySelector('meta[name="ula-preview"]')) {
    if (action === "load") return { trips: [], listings: [] };
    throw Error("Shared accounts require the full deployment.");
  }
  const r = await fetch("/api", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, data }),
  });
  const body = await r.json();
  if (!r.ok) throw Error(body.message);
  return body;
}
export default function App({
  start = "Explore",
  codeFromPath = "",
  tripFromPath = "",
}: {
  start?: string;
  codeFromPath?: string;
  tripFromPath?: string;
}) {
  const pathname = usePathname();
  const [session, setSession] = useState<Session>({ trips: [], listings: [] }),
    [sample, setSample] = useState(demo),
    [id, select] = useState("demo");
  const [loadFailed, setLoadFailed] = useState(false);
  const [attempt, retry] = useState(0);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState(start),
    [menu, setMenu] = useState(false),
    [notice, setNotice] = useState(""),
    [invite, setInvite] = useState("");
  useTripAlerts(session);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<{
    current: number;
    total: number;
    cancel: () => void;
  }>();
  const busy = useRef(false),
    generation = useRef(0);
  const [pending, setPending] = useState<Pending[]>([]);
  const [syncError, setSyncError] = useState("");
  const owner = session.user?.id;
  const myQueue = pending.filter((x) => x.owner === owner);
  const serverTrip = session.trips.find((t) => t.id === id);
  const trip = serverTrip ? overlay(serverTrip, myQueue) : sample,
    me = trip.members.find((m) => m.id === trip.self) ?? trip.members[0];
  const current =
    page === "Expense" || page === "Balances"
      ? "Money"
      : page === "Packing"
        ? "Plan"
        : page;
  const swipe = useRef<{ x: number; y: number } | undefined>(undefined);
  const inTrip = inside.includes(current);
  const chat = current === "Chat";
  const Page =
    pages[
      (page === "Join" || page === "Create"
        ? "Trips"
        : current) as keyof typeof pages
    ] ?? Home;
  function navigate(
    name: string,
    mode: "push" | "replace" | "restore",
    tripId = id,
  ) {
    if (mode !== "restore") {
      const state = { tripId, fromTrip: name === "Chat" && inTrip && !chat };
      const base = start === "Explore" ? location.pathname : "/trips";
      const destination =
        tripId !== "demo" && inside.includes(name)
          ? "/trips/" +
            encodeURIComponent(tripId) +
            (name === "Home" ? "" : "/" + name.toLowerCase())
          : name === "Trips"
            ? "/trips"
            : name === "Create"
              ? "/trips/new"
              : name === "Join"
                ? "/trips/join"
                : base + "#" + name;
      if (mode === "replace" || location.hash === "#" + name)
        history.replaceState(state, "", destination);
      else history.pushState(state, "", destination);
    }
    setMenu(false);
    setPage(name);
    window.scrollTo(0, 0);
  }
  const [feedVisit, setFeedVisit] = useState(0);
  function go(name: string, intent?: import("./model").Reader) {
    if (owner && (name === "Account" || name === "Notifications")) {
      location.assign(name === "Account" ? "/profile" : "/activity");
      return;
    }
    if (name === "BackFromChat") {
      if (history.state?.fromTrip) {
        history.back();
        return;
      }
      name = "Home";
    }
    if (name === "Chat" && inTrip && !chat) {
      history.replaceState(
        { ...history.state, tripId: id, scrollY: window.scrollY },
        "",
      );
    }
    if (name === "Explore" && page === "Explore") setFeedVisit((n) => n + 1);
    if (start !== "Explore" && name === "Explore") {
      location.assign("/explore");
      return;
    }
    let target = route(name);
    if (!owner && (protectedPages.includes(target) || target === "Account")) {
      const next = target === "Account" ? page : target;
      if (next !== "Account")
        try {
          const reader = intent ?? history.state?.reader;
          const key = "ula-explore-after-sign-in";
          if (next === "Explore" && reader?.value)
            sessionStorage.setItem(
              key,
              JSON.stringify({ ...reader, until: Date.now() + 30 * 60000 }),
            );
          else sessionStorage.removeItem(key);
          sessionStorage.setItem("ula.return", next);
        } catch {}
      target = "Account";
    } else if (target !== "Account") {
      try {
        sessionStorage.removeItem("ula.return");
        sessionStorage.removeItem("ula-explore-after-sign-in");
      } catch {}
    }
    navigate(target, "push");
  }
  function mergeTrip(updated: Trip) {
    // Invalidate any earlier background load that could replace this snapshot.
    generation.current++;
    setSession((prev) =>
      prev.user?.id !== owner
        ? prev
        : {
            ...prev,
            trips: prev.trips.map((t) =>
              t.id === updated.id &&
              t.self === updated.self &&
              (t.revision ?? 0) < (updated.revision ?? 0)
                ? updated
                : t,
            ),
          },
    );
  }
  async function refresh(membersOnly = false) {
    const n = ++generation.current;
    const s = await api(
      "load",
      membersOnly ? { membersOnly: true } : undefined,
    );
    if (n === generation.current)
      setSession((prev) =>
        membersOnly && s.user && prev.user?.id === s.user.id
          ? { ...prev, trips: s.trips, user: s.user }
          : s,
      );
    return s;
  }
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ula-demo");
      if (saved) setSample(JSON.parse(saved));
    } catch {}
    const code =
      codeFromPath || new URLSearchParams(location.search).get("invite") || "";
    if (code && /^[a-z0-9]{1,32}$/i.test(code)) {
      setInvite(code);
      try {
        sessionStorage.setItem("ula.join", code);
      } catch {}
      if (!codeFromPath)
        history.replaceState({}, "", location.pathname + "#Join");
    }
    function restorePage() {
      const [, root, segment, tool] = location.pathname.split("/");
      const workspace =
        root === "trips" &&
        segment &&
        !["new", "join", "open", "public"].includes(segment);
      const state = workspace ? segment : history.state?.tripId;
      const fallback = workspace
        ? inside.find((k) => k.toLowerCase() === tool) || "Home"
        : root !== "trips"
          ? start
          : segment === "new"
            ? "Create"
            : segment === "join"
              ? "Join"
              : "Trips";
      if (state) select(state);
      navigate(
        location.hash === "#Sample"
          ? "Home"
          : route(location.hash.slice(1) || fallback),
        "restore",
      );
      const y = history.state?.scrollY;
      if (y) requestAnimationFrame(() => window.scrollTo(0, y));
    }
    window.addEventListener("popstate", restorePage);
    restorePage();
    let active = true;
    refresh()
      .then((s: Session) => {
        if (!active) return;
        if (!s.user && (tripFromPath || start === "Account")) {
          location.replace(
            "/login?returnTo=" +
              encodeURIComponent(
                location.pathname + location.search + location.hash,
              ),
          );
          return;
        }
        if (tripFromPath && !s.trips.some((t) => t.id === tripFromPath)) {
          location.replace("/trips");
          return;
        }
        let last =
          tripFromPath ||
          new URLSearchParams(location.search).get("host") ||
          history.state?.tripId;
        try {
          last ||= localStorage.getItem("ula-last");
        } catch {}
        if (
          location.hash !== "#Sample" &&
          last &&
          s.trips.some((t) => t.id === last)
        )
          select(last);
        if (s.user && location.hash === "#Trips") {
          const target = returnPage();
          try {
            setInvite(sessionStorage.getItem("ula.join") || "");
          } catch {}
          navigate(
            target,
            "replace",
            s.trips.some((t) => t.id === last) ? last : "demo",
          );
        }
        if (
          location.hash !== "#Sample" &&
          inside.includes(location.hash.slice(1)) &&
          !s.trips.some((t) => t.id === last) &&
          history.state?.tripId !== "demo" &&
          s.user
        )
          navigate("Trips", "replace", "demo");
        setReady(true);
      })
      .catch(() => {
        if (!active) return;
        if (location.hash === "#Sample") setReady(true);
        else setLoadFailed(true);
      });
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      active = false;
      window.removeEventListener("popstate", restorePage);
    };
  }, [attempt]);
  useEffect(() => {
    if (!ready) return;
    if (!owner && protectedPages.includes(page)) {
      if (start !== "Explore") {
        location.replace(
          "/login?returnTo=" +
            encodeURIComponent(
              location.pathname + location.search + location.hash,
            ),
        );
        return;
      }
      try {
        sessionStorage.setItem("ula.return", page);
      } catch {}
      navigate("Account", "replace");
    } else if (inTrip && id !== "demo" && !serverTrip) {
      select("demo");
      navigate(owner ? "Trips" : "Explore", "replace", "demo");
    }
  }, [ready, page, owner, id, serverTrip, inTrip]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenu(false);
    };
    const button = document.querySelector<HTMLButtonElement>(".top .mobile");
    document.querySelector<HTMLButtonElement>(".side .closeMenu")?.focus();
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("keydown", close);
      button?.focus();
    };
  }, [menu]);
  useEffect(() => {
    const resize = () => {
      if (innerWidth > 960) setMenu(false);
    };
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  // One member-filtered stream covers the entire trip, including join decisions.
  // Remember the last handshake through normal serverless reconnect gaps.
  const lastStreamOpen = useRef(0);
  const liveRevision = serverTrip?.revision;
  const liveSelf = serverTrip?.self;
  useEffect(() => {
    if (!inTrip || id === "demo" || !owner || !liveSelf || !window.EventSource)
      return;
    let stream: EventSource | undefined;
    function close() {
      stream?.close();
      stream = undefined;
      lastStreamOpen.current = 0;
    }
    function connect() {
      close();
      if (document.hidden || !navigator.onLine) return;
      const params = new URLSearchParams({
        trip: id,
        since: String(liveRevision ?? 0),
        mode: chat ? "chat" : "workspace",
        events: "1",
      });
      const source = new EventSource("/api/chat?" + params);
      stream = source;
      source.onopen = () => {
        if (stream === source) lastStreamOpen.current = Date.now();
      };
      source.onerror = () => {
        if (stream !== source) return;
        // Normal stream expiry reconnects automatically. A terminal error
        // (e.g. removed membership) requires a fresh session snapshot.
        if (source.readyState === EventSource.CLOSED) {
          close();
          if (!busy.current) refresh(true).catch(() => {});
        }
      };
      // Invalidation carries no trip data. A new authenticated read checks
      // membership and reapplies privacy filters. On a busy or failed read,
      // EventSource reconnects with the unchanged revision and retries.
      let refreshing = false;
      source.addEventListener("changed", async () => {
        if (stream !== source || busy.current || refreshing) return;
        refreshing = true;
        try {
          await refresh(true);
        } catch {
          if (stream === source) lastStreamOpen.current = 0;
        } finally {
          refreshing = false;
        }
      });
      source.addEventListener("revoked", () => {
        if (stream !== source) return;
        close();
        if (!busy.current) refresh().catch(() => {});
      });
      source.onmessage = (event) => {
        if (stream !== source || busy.current) return;
        const updated: Trip = JSON.parse(event.data);
        if (updated.id !== id || updated.self !== liveSelf) {
          close();
          refresh().catch(() => {});
          return;
        }
        mergeTrip(updated);
      };
    }
    connect();
    document.addEventListener("visibilitychange", connect);
    window.addEventListener("online", connect);
    window.addEventListener("offline", close);
    return () => {
      close();
      document.removeEventListener("visibilitychange", connect);
      window.removeEventListener("online", connect);
      window.removeEventListener("offline", close);
    };
  }, [id, inTrip, chat, owner, liveRevision, liveSelf]);
  useEffect(() => {
    const membersOnly = !!owner && inTrip;
    let loading = false;
    let lastLoad = Date.now();
    const timer = setInterval(
      async () => {
        if (loading || busy.current || !navigator.onLine) return;
        if (
          !owner &&
          id === "demo" &&
          current !== "Trips" &&
          current !== "Explore"
        )
          return;
        const now = Date.now();
        // A healthy stream sends only the current trip. Reconcile other trips
        // less often for opted-in alerts, even when this tab is backgrounded.
        if (document.hidden || now - lastStreamOpen.current < 10000) {
          if (!browserAlertsEnabled(owner) || now - lastLoad < 60000) return;
        }
        lastLoad = now;
        loading = true;
        try {
          await refresh(membersOnly);
        } catch {
          // Retry on the next tick if the stream has not recovered.
        } finally {
          loading = false;
        }
      },
      membersOnly ? 6000 : 12000,
    );
    return () => clearInterval(timer);
  }, [id, current, inTrip, owner]);
  useEffect(() => {
    let active = true;
    setSyncError("");
    if (owner)
      outbox(owner)
        .then((q) => {
          if (active) setPending(q);
        })
        .catch(() => setNotice("Offline drafts unavailable in this browser."));
    else setPending([]);
    return () => {
      active = false;
    };
  }, [owner]);
  useEffect(() => {
    if (!owner || !pending.length) return;
    const uid = owner;
    async function retry() {
      if (busy.current || !navigator.onLine) return;
      busy.current = true;
      setSaving(true);
      generation.current++;
      try {
        for (const row of pending.filter((x) => x.owner === uid)) {
          await api("update", await stagePhotos(row));
          setPending(await outbox(uid, row.op));
        }
        setSyncError("");
        await refresh();
      } catch (e) {
        setSyncError(e instanceof Error ? e.message : "Sync failed");
      } finally {
        busy.current = false;
        setSaving(false);
      }
    }
    const timer = setTimeout(() => {
      if (!syncError) void retry();
    }, 500);
    window.addEventListener("online", retry);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
    };
  }, [owner, pending, syncError]);
  async function act(action: string, data: any = {}) {
    if (busy.current) {
      setNotice("Still saving. Please retry.");
      throw Error("Saving");
    }
    busy.current = true;
    setSaving(true);
    generation.current++;
    setNotice("");
    try {
      const waiting = myQueue.filter((x) => x.id === trip.id);
      if (action === "update" && owner && canQueue(data.patch)) {
        const edit: Pending = {
          op: crypto.randomUUID(),
          owner,
          id: trip.id,
          revision: waiting.length
            ? waiting.at(-1)!.revision + 1
            : trip.revision!,
          patch: data.patch,
          time: Date.now(),
        };
        try {
          if (waiting.length || !navigator.onLine)
            throw new TypeError("Offline");
          // Cancellation is only available while staging. Once committed, the
          // album refresh or offline retry must finish normally.
          const controller = new AbortController();
          const staged = await stagePhotos(edit, {
            signal: controller.signal,
            report: (current, total) =>
              setUploading({
                current,
                total,
                cancel: () => controller.abort(),
              }),
          }).finally(() => setUploading(undefined));
          const saved = await api("update", { ...staged, returnTrip: true });
          if (
            saved.trip?.id === trip.id &&
            saved.trip.self === trip.self &&
            saved.trip.revision > edit.revision
          ) {
            mergeTrip(saved.trip);
            return;
          }
        } catch (e) {
          if (e instanceof DOMException && e.name === "AbortError")
            throw Error("Upload cancelled. No photos added.");
          if (!(e instanceof TypeError)) throw e;
          setPending(await outbox(owner, edit));
          return;
        }
        // Older deployments acknowledge writes with the ID only.
        await refresh(true).catch(() =>
          setNotice("Saved. Reconnect to refresh."),
        );
        return;
      }
      if (waiting.length && !["logout", "select"].includes(action))
        throw Error("Sync pending changes first.");
      const res =
        action === "select"
          ? data
          : await api(action, {
              id: trip.id,
              revision: trip.revision,
              ...data,
            });
      if (action !== "select") await refresh();
      if (["join", "create", "select"].includes(action)) {
        localStorage.setItem("ula-last", res.id);
        select(res.id);
        setInvite("");
        navigate(
          route(data.page || "Home"),
          action === "select" ? "push" : "replace",
          res.id,
        );
      } else if (
        [
          "login",
          "register",
          "recover",
          "logout",
          "deleteAccount",
          "leave",
          "deleteTrip",
        ].includes(action)
      ) {
        if (
          ["logout", "deleteAccount", "leave", "deleteTrip"].includes(action)
        ) {
          localStorage.removeItem("ula-last");
          select("demo");
        }
        if (action === "logout" || action === "deleteAccount") {
          try {
            sessionStorage.removeItem("ula.return");
            sessionStorage.removeItem("ula.join");
          } catch {}
          setInvite("");
          if (start !== "Explore") location.replace("/");
          else navigate("Explore", "replace", "demo");
        } else if (action === "leave" || action === "deleteTrip")
          navigate("Trips", "replace", "demo");
        else navigate(returnPage(), "replace");
      }
      return res;
    } catch (e) {
      setNotice(e instanceof Error ? e.message : "Could not save.");
      await refresh().catch(() => {});
      throw e;
    } finally {
      busy.current = false;
      setSaving(false);
    }
  }
  function update(patch: Partial<Trip>) {
    if (trip.id === "demo") {
      const t = recordLedger(trip, { ...trip, ...patch }, me.id);
      try {
        localStorage.setItem("ula-demo", JSON.stringify(t));
        setSample(t);
      } catch {
        setNotice("Device storage full. Try smaller photos.");
      }
    } else act("update", { patch }).catch(() => {});
  }
  if (loadFailed)
    return (
      <main className="loadError">
        <section className="card stack">
          <img src="/icon.svg" alt="Ula" width="40" height="40" />
          <h1>We couldn’t load your trips</h1>
          <p role="alert">
            Check your connection and try again. You’ll stay on this page.
          </p>
          <button
            className="primary"
            onClick={() => {
              setLoadFailed(false);
              retry((n) => n + 1);
            }}
          >
            Try again
          </button>
          <a href="/">Go to home</a>
        </section>
      </main>
    );
  const props: Shared = { trip, me, update, act, go, session, invite };
  const link = (key: string) => {
    const Icon = nav[key as keyof typeof nav];
    const active =
      current === key ||
      (key === "Trips" && (inTrip || ["Join", "Create"].includes(page)));
    return (
      <button
        key={key}
        data-page={key}
        className={active ? "active" : ""}
        aria-current={
          active ? (current === key ? "page" : "location") : undefined
        }
        onClick={() => go(key)}
      >
        {Icon && <Icon aria-hidden size={22} />}
        {key === "Home" ? "Overview" : label(key)}
      </button>
    );
  };
  const active =
    current === "Inbox"
      ? "Chat"
      : current === "Account"
        ? pathname === "/settings"
          ? "Settings"
          : "Profile"
        : current === "Explore"
          ? "Explore"
          : current === "Notifications"
            ? "Activity"
            : "My Trips";
  return (
    <div
      className={"app" + (chat ? " chatMode" : "") + (menu ? " menuOpen" : "")}
    >
      {menu && (
        <button
          className="veil"
          aria-label="Dismiss menu"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "side visible" : "side"} aria-label="Sidebar">
        <div className="brandRow">
          <button className="brand" onClick={() => location.assign("/")}>
            <img width="36" height="36" src="/icon.svg" alt="" />
            Ula
          </button>
          <button
            className="closeMenu"
            aria-label="Close navigation"
            onClick={() => setMenu(false)}
          >
            <X />
          </button>
        </div>
        <GlassNav active={active} signedIn={!!owner} />
        {inTrip && (
          <button className="currentTrip" onClick={() => go("Home")}>
            <House size={18} />
            <strong>{trip.name}</strong>
          </button>
        )}
        <div className="spacer" />
        <nav className="sideFoot" aria-label="Personal">
          {session.user?.staff && (
            <button onClick={() => go("Moderation")}>Moderation</button>
          )}
        </nav>
      </aside>
      <main
        inert={menu}
        onTouchStart={(e) => {
          swipe.current = undefined;
          if (
            !inTrip ||
            current === "Members" ||
            saving ||
            e.touches.length !== 1 ||
            document.querySelector("dialog[open]")
          )
            return;
          const t = e.touches[0];
          if (t.clientX < 28 || t.clientX > innerWidth - 28) return;
          let el = e.target as HTMLElement;
          if (
            el.closest(
              "input,textarea,select,button,a,video,canvas,[draggable=true],[role=slider],[role=dialog]",
            )
          )
            return;
          while (el && el !== e.currentTarget) {
            if (
              el.scrollWidth > el.clientWidth + 2 &&
              /auto|scroll/.test(getComputedStyle(el).overflowX)
            )
              return;
            el = el.parentElement!;
          }
          swipe.current = { x: t.clientX, y: t.clientY };
        }}
        onTouchCancel={() => {
          swipe.current = undefined;
        }}
        onTouchEnd={(e) => {
          const start = swipe.current;
          swipe.current = undefined;
          if (
            !start ||
            saving ||
            e.changedTouches.length !== 1 ||
            window.getSelection()?.toString()
          )
            return;
          const t = e.changedTouches[0],
            dx = t.clientX - start.x;
          const index = inside.indexOf(current) + (dx < 0 ? 1 : -1);
          if (
            index >= 0 &&
            index < 5 &&
            Math.abs(dx) > 78 &&
            Math.abs(t.clientY - start.y) < Math.abs(dx) * 0.38
          )
            go(inside[index]);
        }}
      >
        <header className="top">
          {current === "Money" && <QuickCalc />}
          {current === "Home" && (
            <button
              aria-label="Trip members"
              title="Trip settings and members"
              onClick={() => go("Members")}
            >
              <Settings size={21} />
            </button>
          )}

          <button
            className={inTrip ? "mobile tripMenu" : "mobile"}
            onClick={() => setMenu(true)}
            aria-label="Menu"
            aria-expanded={menu}
          >
            <Menu />
          </button>
          {inTrip ? (
            <>
              <button className="crumb" onClick={() => go("Trips")}>
                My trips
              </button>
              <ChevronRight className="crumb" size={15} />
              <button className="tripTitle" onClick={() => go("Home")}>
                {trip.name}
              </button>
            </>
          ) : (
            <b className="sectionTitle">
              {current === "Explore"
                ? "Explore"
                : current === "Account" && !owner
                  ? "Ula"
                  : ["Account", "Notifications"].includes(current)
                    ? active
                    : label(current)}
            </b>
          )}
          <div className="spacer" />
          {inTrip && trip.id === "demo" && (
            <button className="sample" onClick={() => go("Explore")}>
              Exit demo
            </button>
          )}
          {inTrip && current !== "Home" && (
            <button aria-label="Trip members" onClick={() => go("Members")}>
              <Settings size={21} />
            </button>
          )}
          {owner && current === "Trips" && (
            <button
              aria-label="Saved trips"
              onClick={() => location.assign("/saved")}
            >
              <Heart />
            </button>
          )}
          {owner && !inTrip && (
            <button
              aria-label="Notifications"
              className="bell"
              onClick={() => go("Notifications")}
            >
              <Bell />
            </button>
          )}
          {inTrip ||
          current === "Trips" ||
          current === "Inbox" ? null : current === "Account" && !owner ? (
            <button className="loginLink" onClick={() => go("Explore")}>
              Back to Explore
            </button>
          ) : (
            <button
              className={owner ? "profile" : "loginLink"}
              aria-label="Account"
              onClick={() => go("Account")}
            >
              {session.user ? (
                <span className="face">{session.user.name[0]}</span>
              ) : (
                <>
                  <UserRound size={17} />
                  Sign in
                </>
              )}
            </button>
          )}
        </header>
        {current === "Trips" && owner && !menu && (
          <CreateMenu trips={session.trips} />
        )}
        {inTrip && (
          <nav className="tripTools" aria-label="Trip tools">
            {inside.filter((k) => k !== "Members").map((k) => link(k))}
          </nav>
        )}
        {notice && (
          <button role="alert" className="notice" onClick={() => setNotice("")}>
            {notice}
            <X size={16} />
          </button>
        )}
        {uploading && (
          <div className="card row">
            <span role="status">
              Photos uploaded · {uploading.current} of {uploading.total}
            </span>
            <button onClick={uploading.cancel}>Cancel upload</button>
          </div>
        )}
        {myQueue.length > 0 && (
          <section className="card stack sync" role="status">
            <strong>{myQueue.length} unsynced edits on this device</strong>
            {syncError ||
              "Reconnect to sync. Edits remain in this browser until sent."}
            {syncError && (
              <div className="row">
                <button
                  onClick={() => {
                    setSyncError("");
                    setPending([...pending]);
                  }}
                >
                  Retry
                </button>
                <a
                  download="ula-unsynced.json"
                  href={
                    "data:application/json;charset=utf-8," +
                    encodeURIComponent(JSON.stringify(myQueue))
                  }
                >
                  Download my edits
                </a>
                <button
                  onClick={async () => {
                    if (
                      confirm(
                        "Discard all unsynced edits and reload the shared version?",
                      )
                    ) {
                      for (const row of myQueue)
                        await outbox(row.owner, row.op);
                      setPending([]);
                      await refresh();
                    }
                  }}
                >
                  Discard local edits
                </button>
              </div>
            )}
          </section>
        )}
        <div className="content" inert={saving}>
          {(!ready && page !== "Explore") ||
          (!owner && protectedPages.includes(page)) ||
          (inTrip && id !== "demo" && !serverTrip) ? (
            <Opening />
          ) : (
            <Page
              key={trip.id + page + (session.user?.id || "") + feedVisit}
              {...props}
              initial={page}
            />
          )}
        </div>
      </main>
      {!chat && !["Create", "Join"].includes(page) && (
        <GlassNav mobile active={active} signedIn={!!owner} inert={menu} />
      )}
    </div>
  );
}
