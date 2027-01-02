"use client";
import { usePathname } from "next/navigation";
import GlassNav from "./GlassNav";
import Theme from "./Theme";
import { useEffect, useState } from "react";
import { Bell, MessagesSquare, Search } from "lucide-react";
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
  const account = user ? "/profile" : "/login";
  const path = usePathname();
  const active = path.startsWith("/u/")
    ? "Profile"
    : directory || path !== "/"
      ? "Explore"
      : "Home";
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
      href="/activity"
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
  return (
    <div className={s.shell + " publicFrame"}>
      <aside>
        <div className="themeBrand">
          {brand}
          <Theme compact />
        </div>
        <GlassNav active={active} signedIn={!!user} activity={activity} />
      </aside>
      {path === "/" ? (
        <header>
          {brand}
          {activity || (
            <a
              className={s.activity}
              href="/login?returnTo=%2Factivity"
              aria-label="Notifications"
            >
              <Bell />
            </a>
          )}
          <a
            className={s.activity}
            href={user ? "/chat" : "/login?returnTo=%2Fchat"}
            aria-label="Messages"
          >
            <MessagesSquare />
          </a>
        </header>
      ) : path === "/explore" ? null : (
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
      )}
      <main>
        {children}
        <footer className={s.resources}>
          {(path === "/" || path === "/explore") && (
            <div className={s.mobileTheme}>
              <Theme compact />
            </div>
          )}
          <a href="/about">About Ula</a>
          <a href="/destinations/pondicherry">Pondicherry guide</a>
          <a href="/destinations/kodaikanal">Kodaikanal guide</a>
          <a href="/privacy">Privacy</a>
        </footer>
      </main>
      <GlassNav active={active} signedIn={!!user} mobile />
    </div>
  );
}
