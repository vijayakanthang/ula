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
  Plus,
  Ticket,
  House,
  MessagesSquare,
  CalendarDays,
  Wallet,
  Images,
  Users,
  BriefcaseBusiness,
  Menu,
  X,
  UserRound,
} from "lucide-react";
import Home from "./Home";
import { recordLedger } from "./ledger";
import { outbox, canQueue, overlay, type Pending } from "./outbox";
import { demo } from "./seed";
import type { Trip } from "./model";
import type { Session, Shared } from "./contracts";
const pages = {
  Notifications,
  Welcome: dynamic(() => import("./Welcome")),
  Moderation: dynamic(() => import("./Explore").then((m) => m.Moderation)),
  Home,
  Trips: dynamic(() => import("./Trips")),
  Explore: dynamic(() => import("./Explore")),
  Plan: dynamic(() => import("./Plan")),
  Money: dynamic(() => import("./Money")),
  Memories: dynamic(() => import("./Memories")),
  Members: dynamic(() => import("./Members")),
  Chat: dynamic(() => import("./Chat")),
  Account: dynamic(() => import("./Account")),
};
const library = ["Explore", "Trips", "Create", "Join"];
const inside = ["Home", "Plan", "Chat", "Money", "Memories", "Members"];
const protectedPages = [
  "Create",
  "Join",
  "Trips",
  "Notifications",
  "Moderation",
];
const nav = {
  Create: Plus,
  Join: Ticket,
  Notifications: Bell,
  Trips: BriefcaseBusiness,
  Explore: Compass,
  Home: House,
  Chat: MessagesSquare,
  Plan: CalendarDays,
  Money: Wallet,
  Memories: Images,
  Members: Users,
};
const label = (s: string) =>
  (
    ({
      Home: "Trip home",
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
export default function App() {
  const [session, setSession] = useState<Session>({ trips: [], listings: [] }),
    [sample, setSample] = useState(demo),
    [id, select] = useState("demo");
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState("Explore"),
    [menu, setMenu] = useState(false),
    [notice, setNotice] = useState(""),
    [invite, setInvite] = useState("");
  useTripAlerts(session);
  const [saving, setSaving] = useState(false);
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
      const state = { tripId };
      if (mode === "replace" || location.hash === "#" + name)
        history.replaceState(state, "", location.pathname + "#" + name);
      else history.pushState(state, "", location.pathname + "#" + name);
    }
    setMenu(false);
    setPage(name);
    window.scrollTo(0, 0);
  }
  const [feedVisit, setFeedVisit] = useState(0);
  function go(name: string, intent?: import("./model").Reader) {
    if (name === "Explore" && page === "Explore") setFeedVisit((n) => n + 1);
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
  async function refresh() {
    const n = ++generation.current;
    const s = await api("load");
    if (n === generation.current) setSession(s);
    return s;
  }
  useEffect(() => {
    try {
      const saved = localStorage.getItem("ula-demo");
      if (saved) setSample(JSON.parse(saved));
    } catch {}
    const code = new URLSearchParams(location.search).get("invite") || "";
    if (code && /^[a-z0-9]{12}$/i.test(code)) {
      setInvite(code);
      try {
        sessionStorage.setItem("ula.join", code);
      } catch {}
      history.replaceState({}, "", location.pathname + "#Join");
    }
    function restorePage() {
      const state = history.state?.tripId;
      if (state) select(state);
      navigate(route(location.hash.slice(1)), "restore");
    }
    window.addEventListener("popstate", restorePage);
    restorePage();
    let active = true;
    refresh()
      .then((s: Session) => {
        if (!active) return;
        let last = history.state?.tripId;
        try {
          last ||= localStorage.getItem("ula-last");
        } catch {}
        if (last && s.trips.some((t) => t.id === last)) select(last);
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
      })
      .catch(() => setNotice("Connection unavailable. Try again when online."))
      .finally(() => {
        if (active) setReady(true);
      });
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => {
      active = false;
      window.removeEventListener("popstate", restorePage);
    };
  }, []);
  useEffect(() => {
    if (!ready) return;
    if (!owner && protectedPages.includes(page)) {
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
  const chatConnected = useRef(false);
  const chatRevision = serverTrip?.revision;
  const chatSelf = serverTrip?.self;
  useEffect(() => {
    if (current !== "Chat" || !owner || !chatSelf || !window.EventSource)
      return;
    let stream: EventSource | undefined;
    function close() {
      stream?.close();
      stream = undefined;
      chatConnected.current = false;
    }
    function connect() {
      close();
      if (document.hidden || !navigator.onLine) return;
      const params = new URLSearchParams({
        trip: id,
        since: String(chatRevision ?? 0),
      });
      const source = new EventSource("/api/chat?" + params);
      stream = source;
      source.onopen = () => {
        if (stream === source) chatConnected.current = true;
      };
      source.onerror = () => {
        if (stream !== source) return;
        chatConnected.current = false;
        // Normal stream expiry reconnects automatically. A terminal error
        // (e.g. removed membership) requires a fresh session snapshot.
        if (source.readyState === EventSource.CLOSED && !busy.current) {
          refresh().catch(() => {});
        }
      };
      source.addEventListener("revoked", () => {
        if (stream !== source) return;
        close();
        if (!busy.current) refresh().catch(() => {});
      });
      source.onmessage = (event) => {
        if (stream !== source || busy.current) return;
        const updated: Trip = JSON.parse(event.data);
        if (updated.id !== id || updated.self !== chatSelf) {
          close();
          refresh().catch(() => {});
          return;
        }
        // Invalidate any earlier background load that could replace this snapshot.
        generation.current++;
        setSession((prev) =>
          prev.user?.id !== owner
            ? prev
            : {
                ...prev,
                trips: prev.trips.map((t) =>
                  t.id === id && (t.revision ?? 0) < (updated.revision ?? 0)
                    ? updated
                    : t,
                ),
              },
        );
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
  }, [id, current, owner, chatRevision, chatSelf]);
  useEffect(() => {
    const timer = setInterval(() => {
      if (
        !chatConnected.current &&
        (!document.hidden || browserAlertsEnabled(owner)) &&
        !busy.current &&
        (owner || id !== "demo" || current === "Trips" || current === "Explore")
      )
        refresh().catch(() => {});
    }, 12000);
    return () => clearInterval(timer);
  }, [id, current, owner]);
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
          await api("update", await stagePhotos(edit));
        } catch (e) {
          if (!(e instanceof TypeError)) throw e;
          setPending(await outbox(owner, edit));
          return;
        }
        await refresh().catch(() => setNotice("Saved. Reconnect to refresh."));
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
          navigate("Explore", "replace", "demo");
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
  const props: Shared = { trip, me, update, act, go, session, invite };
  const link = (key: string, compact = false) => {
    const Icon = nav[key as keyof typeof nav];
    return (
      <button
        key={key}
        data-page={key}
        aria-label={
          !compact && key === "Create"
            ? "Start a new trip"
            : !compact && key === "Join"
              ? "Enter invite code"
              : undefined
        }
        className={current === key ? "active" : ""}
        aria-current={current === key ? "page" : undefined}
        onClick={() => go(key)}
      >
        <Icon aria-hidden size={21} />
        {compact
          ? (
              {
                Home: "Home",
                Trips: "Trips",
                Create: "Create",
                Join: "Join",
                Memories: "Album",
              } as Record<string, string>
            )[key] || label(key)
          : label(key)}
      </button>
    );
  };
  const contextTrip =
    inTrip ||
    ((current === "Notifications" || current === "Account") && !!serverTrip);
  const sidebarAccount = (
    <button
      onClick={() => go("Account")}
      className={current === "Account" ? "active" : ""}
    >
      <UserRound size={20} />
      {owner ? "My account" : "Sign in"}
    </button>
  );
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
          <button className="brand" onClick={() => go("Explore")}>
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
        <nav aria-label="Travel">
          {["Explore", "Trips"].map((k) => link(k))}
        </nav>
        <hr />
        {contextTrip ? (
          <>
            <button className="switcher" onClick={() => go("Trips")}>
              <span />
              <strong>
                {trip.name}
                <small>{trip.id === "demo" ? "Sample trip" : trip.stage}</small>
              </strong>
              <ChevronRight size={15} />
            </button>
            <nav aria-label="Trip tools">{inside.map((k) => link(k))}</nav>
          </>
        ) : (
          <>
            <div className="eyebrow">Get started</div>
            <nav aria-label="Trip actions">
              {["Create", "Join"].map((k) => link(k))}
            </nav>
            {owner && session.trips.length > 0 && (
              <>
                <hr />
                <div className="eyebrow">Your trips</div>
                <nav aria-label="Quick access">
                  {session.trips.slice(0, 4).map((t) => (
                    <button
                      key={t.id}
                      className="shortcut"
                      onClick={() =>
                        void act("select", { id: t.id }).catch(() => {})
                      }
                    >
                      <span>{t.place[0]}</span>
                      <strong>{t.name}</strong>
                    </button>
                  ))}
                </nav>
              </>
            )}
          </>
        )}
        <div className="spacer" />
        <nav className="sideFoot" aria-label="Personal">
          {session.user?.staff && (
            <button onClick={() => go("Moderation")}>Moderation</button>
          )}
          {sidebarAccount}
        </nav>
      </aside>
      <main inert={menu}>
        {!chat && (
          <header className="top">
            <button
              className="mobile"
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
                {current !== "Home" && (
                  <>
                    <ChevronRight className="crumb" size={15} />
                    <b className="crumb">{label(current)}</b>
                  </>
                )}
              </>
            ) : (
              <b className="sectionTitle">
                {current === "Explore"
                  ? "Explore"
                  : current === "Account" && !owner
                    ? "Ula"
                    : label(current)}
              </b>
            )}
            <div className="spacer" />
            {inTrip && trip.id === "demo" && (
              <button className="sample" onClick={() => go("Explore")}>
                Exit demo
              </button>
            )}
            {inTrip && (
              <button aria-label="Trip members" onClick={() => go("Members")}>
                <Users size={21} />
              </button>
            )}
            {owner && (
              <button
                aria-label="Notifications"
                className="bell"
                onClick={() => go("Notifications")}
              >
                <Bell />
              </button>
            )}
            {current === "Account" && !owner ? (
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
        )}
        {notice && (
          <button role="alert" className="notice" onClick={() => setNotice("")}>
            {notice}
            <X size={16} />
          </button>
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
            <p role="status">Opening Ula…</p>
          ) : (
            <Page
              key={trip.id + page + (session.user?.id || "") + feedVisit}
              {...props}
              initial={page}
            />
          )}
        </div>
      </main>
      {!chat && page !== "Account" && (
        <nav
          className="bottom"
          inert={menu}
          aria-label={inTrip ? "Trip navigation" : "Main navigation"}
        >
          {(inTrip ? inside.slice(0, 5) : library).map((k) => link(k, true))}
        </nav>
      )}
    </div>
  );
}
