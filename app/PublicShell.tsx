"use client";
import Theme from "./Theme";
import { useEffect, useState } from "react";
import {
  Bell,
  Lightbulb,
  House,
  Compass,
  BriefcaseBusiness,
  UserRound,
  Search,
} from "lucide-react";
import type { Session } from "./contracts";
import s from "./publicShell.module.css";
export default function PublicShell({
  user,
  children,
  directory = false,
}: {
  user?: Session["user"] | null;
  children: React.ReactNode;
  directory?: boolean;
}) {
  const login = (path: string) => "/login?returnTo=" + encodeURIComponent(path);
  const trips = user ? "/trips" : login("/trips");
  const account = user ? "/trips#Account" : "/login";
  const [unread, setUnread] = useState(0);
  const uid = user?.id;
  useEffect(() => {
    setUnread(0);
    if (!uid) return;
    let controller: AbortController;
    function refresh() {
      controller?.abort();
      controller = new AbortController();
      const { signal } = controller;
      fetch("/api/community?summary=1", { cache: "no-store", signal })
        .then(async (response) => (response.ok ? response.json() : null))
        .then((data) => {
          if (!signal.aborted)
            setUnread(Number.isInteger(data?.unread) ? data.unread : 0);
        })
        .catch(() => {});
    }
    refresh();
    function restore(event: PageTransitionEvent) {
      if (event.persisted) refresh();
    }
    window.addEventListener("pageshow", restore);
    return () => {
      controller.abort();
      window.removeEventListener("pageshow", restore);
    };
  }, [uid]);
  const activity = user && (
    <a
      href="/community"
      className={s.activity}
      aria-label={unread ? "Activity, " + unread + " unread" : "Activity"}
    >
      <Bell aria-hidden />
      <span>Activity</span>
      {unread > 0 && <b>{unread}</b>}
    </a>
  );
  const avatar = user && (
    <span aria-hidden className={s.avatar}>
      {Array.from(user.name.trim())[0]?.toUpperCase()}
    </span>
  );
  const brand = (
    <a href="/" className={s.logo}>
      <img src="/icon.svg" width="34" height="34" alt="" />
      Ula
    </a>
  );
  const links = (mobile = false) => (
    <>
      {!mobile && (
        <a href="/" aria-current={!directory ? "page" : undefined}>
          <House />
          Home
        </a>
      )}
      <a
        href="/explore"
        aria-current={directory ? "page" : mobile ? "location" : undefined}
      >
        <Compass />
        Explore
      </a>
      <a href={trips}>
        <BriefcaseBusiness />
        My Trips
      </a>
      {!mobile && (
        <>
          <a href="/ideas">
            <Lightbulb />
            Trip ideas
          </a>
          {activity}
        </>
      )}
      <a href={account} aria-label="Account">
        {!mobile && avatar ? avatar : <UserRound />}
        {!mobile && user ? (
          <span className={s.identity}>
            <strong>{user.name}</strong>Account &amp; settings
          </span>
        ) : (
          "Account"
        )}
      </a>
    </>
  );
  return (
    <div className={s.shell}>
      <aside>
        <div className="themeBrand">
          {brand}
          <Theme compact />
        </div>
        <nav aria-label="Global">{links()}</nav>
      </aside>
      <header>
        <Theme compact />
        {brand}
        {activity}
        <button
          type="button"
          aria-label="Search trips"
          onClick={() => {
            const field = document.getElementById("discovery-search");
            if (!field) location.assign("/explore?search=1");
            else {
              field.scrollIntoView({ block: "center" });
              field.focus({ preventScroll: true });
            }
          }}
        >
          <Search />
        </button>
        <a
          className={user ? s.signed : s.sign}
          href={account}
          aria-label={user ? "My account" : undefined}
        >
          {avatar || "Sign in"}
        </a>
      </header>
      <main>
        {children}
        <footer className={s.resources}>
          <a href="/about">About Ula</a>
          <a href="/destinations/pondicherry">Pondicherry guide</a>
          <a href="/destinations/kodaikanal">Kodaikanal guide</a>
          <a href="/privacy">Privacy</a>
        </footer>
      </main>
      <nav aria-label="Main navigation" className={"bottom " + s.island}>
        {links(true)}
      </nav>
    </div>
  );
}
