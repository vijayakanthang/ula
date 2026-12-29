"use client";
import {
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
      <a href={account}>
        <UserRound />
        Account
      </a>
    </>
  );
  return (
    <div className={s.shell}>
      <aside>
        {brand}
        <nav aria-label="Global">{links()}</nav>
      </aside>
      <header>
        {brand}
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
          className={s.sign}
          href={account}
          aria-label={user ? "My account" : undefined}
        >
          {user ? user.name.slice(0, 1) : "Sign in"}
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
