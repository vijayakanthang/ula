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
  ChevronDown,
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
import Home, { Face } from "./Home";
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
const nav = {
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
  s === "Home" ? "Trip home" : s === "Trips" ? "My trips" : s;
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
  const [page, setPage] = useState("Home"),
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
  const Page = pages[current as keyof typeof pages] ?? Home;
  function go(name: string, record = true) {
    if (record && location.hash !== "#" + name)
      history.pushState({}, "", "#" + name);
    setMenu(false);

    setPage(name);
    window.scrollTo(0, 0);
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
    function restorePage() {
      const target = location.hash.slice(1);
      go(
        Object.hasOwn(pages, target) ||
          ["Packing", "Balances", "Expense"].includes(target)
          ? target
          : "Home",
        false,
      );
    }
    window.addEventListener("popstate", restorePage);
    if (!code) restorePage();
    if (code && !invite) {
      setInvite(code);
      go("Trips", false);
      history.replaceState({}, "", location.pathname + "#Trips");
    }
    const last = localStorage.getItem("ula-last");
    refresh()
      .then((s) => {
        if (last && s.trips.some((t: Trip) => t.id === last)) select(last);
      })
      .catch(() => setNotice("Offline. Your sample trip is available."));
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator)
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    return () => window.removeEventListener("popstate", restorePage);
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
    if (current === "Explore" || current === "Trips") refresh().catch(() => {});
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
        go(data.page || "Home");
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
        go("Trips");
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
  const link = (key: string) => {
    const Icon = nav[key as keyof typeof nav];
    return (
      <button
        key={key}
        className={current === key ? "active" : ""}
        onClick={() => go(key)}
      >
        <Icon />
        {label(key)}
      </button>
    );
  };
  return (
    <div className="app">
      {menu && (
        <button
          className="veil"
          aria-label="Close navigation"
          onClick={() => setMenu(false)}
        />
      )}
      <aside className={menu ? "side visible" : "side"}>
        <button className="brand" onClick={() => go("Welcome")}>
          <img width="38" height="38" src="/icon.svg" alt="" />
          Ula
        </button>
        <nav>
          {["Trips", "Explore"].map(link)}
          {session.user?.staff && (
            <button onClick={() => go("Moderation")}>Moderation</button>
          )}
        </nav>
        <hr />
        <div className="eyebrow">Current trip</div>
        <button className="switcher" onClick={() => go("Trips")}>
          <span />
          <strong>{trip.name}</strong>
          <ChevronDown size={16} />
        </button>
        <nav>{Object.keys(nav).slice(2).map(link)}</nav>
        <div className="spacer" />
        <nav>
          <button onClick={() => go("Account")}>
            <UserRound />
            {session.user ? "My account" : "Sign in"}
          </button>
        </nav>
      </aside>
      <main>
        <header className="top">
          <button
            className="mobile"
            onClick={() => setMenu(true)}
            aria-label="Menu"
          >
            <Menu />
          </button>
          <button className="crumb" onClick={() => go("Trips")}>
            My trips
          </button>
          <ChevronRight className="crumb" size={15} />
          <b>{label(current)}</b>
          <div className="spacer" />
          {trip.id === "demo" && (
            <button className="sample" onClick={() => go("Trips")}>
              Sample trip
            </button>
          )}
          <button
            aria-label="Notifications"
            className="bell"
            onClick={() => go("Notifications")}
          >
            <Bell />
          </button>
          <button
            className="profile"
            aria-label="Account"
            onClick={() => go("Account")}
          >
            {session.user ? (
              <span className="face">{session.user.name[0]}</span>
            ) : (
              <Face member={me} />
            )}
          </button>
        </header>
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
          <Page
            key={trip.id + page + (session.user?.id || "")}
            {...props}
            initial={page}
          />
        </div>
      </main>
      <nav className="bottom">
        {["Home", "Chat", "Plan", "Money", "Memories"].map(link)}
      </nav>
    </div>
  );
}
