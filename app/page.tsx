"use client";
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
import { demo } from "./seed";
import type { Trip } from "./model";
import type { Session, Shared } from "./contracts";
const pages = {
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
    [invite, setInvite] = useState(""),
    [alerts, show] = useState(false);
  const [saving, setSaving] = useState(false);
  const busy = useRef(false),
    generation = useRef(0);
  const trip = session.trips.find((t) => t.id === id) ?? sample,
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
    show(false);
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
  useEffect(() => {
    if (current === "Explore" || current === "Trips") refresh().catch(() => {});
    const timer = setInterval(() => {
      if (
        !document.hidden &&
        !busy.current &&
        (id !== "demo" || current === "Trips" || current === "Explore")
      )
        refresh().catch(() => {});
    }, 12000);
    return () => clearInterval(timer);
  }, [id, current]);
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
        go("Home");
      } else if (["login", "register", "logout"].includes(action)) {
        if (action === "logout") {
          localStorage.removeItem("ula-last");
          select("demo");
        }
        go("Trips");
      }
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
      const t = { ...trip, ...patch };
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
        <button className="brand" onClick={() => go("Home")}>
          <img width="38" height="38" src="/icon.svg" alt="" />
          Ula
        </button>
        <nav>{["Trips", "Explore"].map(link)}</nav>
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
            onClick={() => show(!alerts)}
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
          {alerts && (
            <section className="card stack alerts">
              <h3>Notifications</h3>
              <button onClick={() => go("Members")}>
                {trip.requests.length} join requests
              </button>
              <button onClick={() => go("Money")}>
                {trip.payments.filter((x) => !x.confirmed).length} pending
                payments
              </button>
              <button onClick={() => go("Chat")}>
                {trip.messages.at(-1)?.text || "No messages"}
              </button>
            </section>
          )}
        </header>
        {notice && (
          <button role="alert" className="notice" onClick={() => setNotice("")}>
            {notice}
            <X size={16} />
          </button>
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
