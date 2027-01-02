"use client";
import { useState, useEffect, useRef } from "react";
import { Bell, ChevronRight, CheckCheck } from "lucide-react";
import type { Session, Shared } from "./contracts";
import type { Trip } from "./model";
import ChatPush from "./ChatPush";
import s from "./notifications.module.css";

type SocialInbox = {
  seen: number;
  inbox: {
    time: number;
    thread: string;
    kind: "story" | "reply" | "question" | "interest";
  }[];
};
type Entry = {
  key: string;
  trip: Trip;
  page: string;
  text: string;
  time?: string;
};
function entries(t: Trip) {
  const rows: Entry[] = [];
  function add(id: string, page: string, text: string, time?: string) {
    rows.push({ key: t.id + ":" + id, trip: t, page, text, time });
  }
  const me = t.members.find((m) => m.id === t.self) ?? t.members[0];
  const leader = me.role === "Leader";
  const admin = leader || me.role === "Co-leader";
  if (admin)
    for (const r of t.requests)
      add("join:" + r.id, "Members", r.name + " wants to join");
  if (t.transferTo === me.id)
    add("transfer:" + me.id, "Members", "Respond to the leadership offer");
  for (const p of t.payments) {
    const guest =
      (leader || me.id === t.guestManager) &&
      t.members.some((m) => m.id === p.to && m.role === "Guest");
    if (!p.confirmed && (p.to === me.id || guest))
      add(
        "payment:" + p.id,
        "Balances",
        "Confirm a payment from " +
          (t.members.find((m) => m.id === p.from)?.name ?? "a member"),
      );
  }
  if (t.budget && t.budget.votes[me.id] === undefined)
    add("budget:" + t.budget.version, "Money", "Vote on the trip budget");
  for (const e of t.expenses)
    if (e.disputedBy?.length && (admin || e.by === me.id))
      add("expense:" + e.id, "Money", "Review disputed expense · " + e.title);
  for (const item of t.items)
    if (item.owner === me.id && !item.done)
      add("pack:" + item.id, "Packing", "Pack " + item.title);
  for (const msg of t.messages)
    if (msg.options && msg.votes?.[me.id] === undefined)
      add("poll:" + msg.id, "Chat", "Vote in a poll · " + msg.text);
  for (const e of t.events ?? []) add("event:" + e.id, e.page, e.text, e.time);
  if (t.id === "demo") {
    const latest = t.messages.at(-1);
    if (latest) add("message:" + latest.id, "Chat", latest.text, latest.time);
  }
  return rows;
}

const preference = (id: string) => "ula.alerts." + id;
export function browserAlertsEnabled(user?: string): boolean {
  try {
    return (
      !!user &&
      "Notification" in window &&
      Notification.permission === "granted" &&
      localStorage.getItem(preference(user)) === "on"
    );
  } catch {
    return false;
  }
}
export function useTripAlerts(session: Session) {
  const previous = useRef<{ user: string; keys: Set<string> }>(undefined);
  useEffect(() => {
    const user = session.user?.id;
    if (!user) {
      previous.current = undefined;
      return;
    }
    const keys = new Set(session.trips.flatMap(entries).map((row) => row.key));
    const old = previous.current;
    previous.current = { user, keys };
    if (old?.user !== user || !document.hidden || !browserAlertsEnabled(user))
      return;
    try {
      if ([...keys].some((k) => !old.keys.has(k))) {
        new Notification("Ula", {
          body: "You have new trip activity.",
          tag: "ula-activity",
        });
      }
    } catch {
      /* Some browsers only support service worker notifications. */
    }
  }, [session]);
}

export default function Notifications(props: Shared) {
  return <Inbox key={props.session.user?.id} {...props} />;
}
function Inbox({ session, trip, go, act }: Shared) {
  const user = session.user?.id;
  const storage = "ula.read." + (user ?? "sample");
  const [filter, setFilter] = useState("All");
  const [social, setSocial] = useState<SocialInbox>();
  const [retry, refresh] = useState(0);
  const [failed, fail] = useState(false);
  const [marking, setMarking] = useState(false);
  useEffect(() => {
    if (!user) return;
    const c = new AbortController();
    fail(false);
    fetch("/api/community?inbox=1", { signal: c.signal, cache: "no-store" })
      .then(async (r) => {
        if (!r.ok) throw Error();
        const data = await r.json();
        if (!c.signal.aborted) setSocial(data);
      })
      .catch(() => {
        if (!c.signal.aborted) fail(true);
      });
    return () => c.abort();
  }, [user, retry]);
  const [read, setRead] = useState(new Set<string>());
  const [enabled, setEnabled] = useState(false);
  const [supported, setSupported] = useState(false);
  const [notice, setNotice] = useState("");
  useEffect(() => {
    setSupported("Notification" in window);
    try {
      setRead(new Set(JSON.parse(localStorage.getItem(storage) ?? "[]")));
      setEnabled(browserAlertsEnabled(user));
    } catch {
      setNotice("Read status may be lost when you leave this page.");
    }
  }, [storage, user]);
  async function toggle() {
    if (!user) return;
    try {
      if (!enabled && (await Notification.requestPermission()) !== "granted") {
        setNotice(
          "Allow notifications in your browser settings to enable alerts.",
        );
        return;
      }
      localStorage.setItem(preference(user), enabled ? "off" : "on");
      setEnabled(!enabled);
      setNotice("");
    } catch {
      setNotice("Browser alerts are unavailable on this device.");
    }
  }
  // The workspace falls back to the sample when no real trip is selected.
  // Keep pending local edits for the selected trip without adding a demo inbox.
  const rows = session.trips.flatMap((t) =>
    entries(t.id === trip.id ? trip : t),
  );
  const unread = rows.filter((r) => !read.has(r.key)).length;
  function mark(keys: string[]) {
    const next = new Set([...read, ...keys]);
    setRead(next);
    try {
      localStorage.setItem(
        storage,
        JSON.stringify(rows.filter((r) => next.has(r.key)).map((r) => r.key)),
      );
    } catch {
      setNotice("Read status may be lost when you leave this page.");
    }
  }
  async function open(r: Entry) {
    mark([r.key]);
    if (r.trip.id === trip.id) go(r.page);
    else await act("select", { id: r.trip.id, page: r.page }).catch(() => {});
  }
  const showSocial = filter === "Social" || filter === "All";
  const socialUnread =
    social?.inbox.filter((row) => row.time > social.seen).length ?? 0;
  const actions = rows.filter(
    (r) =>
      !r.time &&
      filter !== "Social" &&
      (filter !== "Requests" || r.page === "Members"),
  );
  const history = rows
    .filter((r) => r.time && (filter === "All" || filter === "Trips"))
    .sort((a, b) => Date.parse(b.time!) - Date.parse(a.time!));
  return (
    <section className={s.center}>
      <div className={s.bar}>
        <div>
          <h2>Activity</h2>
          <small aria-live="polite">
            {unread} trip alerts · {socialUnread} social updates unread
          </small>
        </div>
        <button
          disabled={marking || (!unread && !socialUnread)}
          onClick={async () => {
            mark(rows.map((r) => r.key));
            if (!socialUnread || !social) return;
            setMarking(true);
            try {
              const r = await fetch("/api/community", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ action: "seen" }),
              });
              if (!r.ok) throw Error();
              setSocial({
                ...social,
                seen: Math.max(...social.inbox.map((a) => a.time)),
              });
            } catch {
              setNotice(
                "Couldn’t mark social updates as read. Please try again.",
              );
            } finally {
              setMarking(false);
            }
          }}
        >
          <CheckCheck size={18} />
          Mark all as read
        </button>
      </div>
      <div className={s.filters} role="group" aria-label="Filter activity">
        {["All", "Trips", "Social", "Requests"].map((label) => (
          <button
            key={label}
            aria-pressed={filter === label}
            onClick={() => setFilter(label)}
          >
            {label}
          </button>
        ))}
      </div>
      {user && supported && (
        <details className={s.preferences}>
          <summary>
            <Bell size={17} aria-hidden /> Alert settings
          </summary>
          <div className={s.bar}>
            <small>Get alerts while Ula is open in a background tab.</small>
            <button aria-pressed={enabled} onClick={toggle}>
              <Bell size={16} />
              Browser alerts {enabled ? "on" : "off"}
            </button>
          </div>
          <ChatPush user={user} />
        </details>
      )}
      {notice && <p role="status">{notice}</p>}
      {showSocial &&
        user &&
        (failed ? (
          <button onClick={() => refresh(retry + 1)}>
            Reload social updates
          </button>
        ) : !social ? (
          <p role="status">Loading social updates…</p>
        ) : (
          social.inbox.length > 0 && (
            <section className={s.list}>
              <h3>From the community</h3>
              {social.inbox.map((a, i) => (
                <a
                  key={i}
                  className={s.entry}
                  href={
                    a.kind === "story"
                      ? "/trips/public/" + a.thread + "#questions"
                      : a.kind === "question"
                        ? "/trips/open/" + a.thread + "#questions"
                        : "/ideas#idea-" + a.thread
                  }
                >
                  <span
                    className={s.dot}
                    data-unread={a.time > social.seen}
                    aria-label={a.time > social.seen ? "Unread" : "Read"}
                  />
                  <span>
                    {a.kind === "story"
                      ? "New activity on your travelogue"
                      : a.kind === "interest"
                        ? "Someone is interested in your idea"
                        : a.kind === "reply"
                          ? "A traveller replied to your idea"
                          : "New question on your open trip"}
                    <small>{new Date(a.time).toLocaleString("en-IN")}</small>
                  </span>
                  <ChevronRight size={18} />
                </a>
              ))}
            </section>
          )
        ))}
      {!actions.length &&
        !history.length &&
        (!showSocial || !user || social?.inbox.length === 0) && (
          <div className={"card " + s.empty}>
            <CheckCheck aria-hidden size={36} />
            <h3>You’re all caught up.</h3>
            {filter === "Social" ? (
              <>
                <p>
                  Replies, questions and interest in your ideas will appear
                  here.
                </p>
                <a href="/ideas">Visit trip ideas</a>
              </>
            ) : (
              <>
                <p>
                  {filter === "Requests"
                    ? "New membership requests will appear here."
                    : "Trip activity will appear here."}
                </p>
                <button onClick={() => go("Trips")}>View my trips</button>
              </>
            )}
          </div>
        )}
      {[actions, history].map(
        (group, i) =>
          group.length > 0 && (
            <section key={i} className={s.list}>
              <h3>{i ? "Recent activity" : "Needs your attention"}</h3>
              {group.map((r) => (
                <button key={r.key} className={s.entry} onClick={() => open(r)}>
                  <span
                    className={s.dot}
                    data-unread={!read.has(r.key)}
                    aria-label={read.has(r.key) ? "Read" : "Unread"}
                  />
                  <span>
                    <small>
                      {r.trip.name} · {r.page}
                    </small>
                    {r.text}
                    {r.time && (
                      <small>{new Date(r.time).toLocaleString()}</small>
                    )}
                  </span>
                  <ChevronRight size={18} />
                </button>
              ))}
            </section>
          ),
      )}
    </section>
  );
}
