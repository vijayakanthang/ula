import { dayMs, tripDay } from "./planning";
import {
  ArrowUpRight,
  MapPin,
  CalendarDays,
  Plus,
  TrainFront,
  Utensils,
  BedDouble,
  Camera,
  ChevronRight,
  ArrowRight,
  Wallet,
  Backpack,
  CalendarPlus,
  MessageCircle,
  Images,
  Compass,
} from "lucide-react";
import type { Props, Member } from "./model";
import styles from "./home.module.css";
import { coverFor } from "./cover";
import { balances } from "./finance";
export function Face({ member }: { member: Member }) {
  const pic = [32, 22, 44, 75, 12, 68][Number(member.id.replace("demo", ""))];
  return (
    <span
      className="face"
      title={member.name}
      style={pic ? { backgroundImage: "url(/" + pic + ".webp)" } : {}}
    >
      {!pic && member.name[0]}
    </span>
  );
}
const money = (v: number) =>
  "₹" + (v / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
const dt = (s: string, year = false) =>
  new Date(s + "T12:00:00").toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: year ? "numeric" : undefined,
  });
export default function Home({ trip: t, me, go }: Props) {
  const paid = t.expenses.reduce((n, e) => n + e.amount, 0),
    net = balances(t)[me.id],
    limit = t.budget?.amount;
  const now = new Date();
  const { day: currentDay, today } = tripDay(t, now);
  const time = now.toTimeString().slice(0, 5);
  const start = Date.parse(t.start);
  const until = (start - today) / dayMs;
  const status =
    ["Planning", "Active"].includes(t.stage) && t.start
      ? until > 1
        ? "In " + until + " days"
        : until === 1
          ? "Tomorrow"
          : until === 0
            ? "Today"
            : today <= Date.parse(t.end)
              ? "Day " + currentDay
              : ""
      : "";
  const remaining = t.stops.filter((stop) => {
    const date = start + (stop.day - 1) * dayMs;
    return (
      date > today || (date === today && (!stop.time || stop.time >= time))
    );
  });
  // Keep the user's stop order within the earliest remaining day.
  const upcoming = remaining.length > 0;
  const day = upcoming
    ? Math.min(...remaining.map((stop) => stop.day))
    : currentDay;
  const stops = (upcoming ? remaining : t.stops).filter(
    (stop) => stop.day === day,
  );
  function openPlan(stopId?: string, add = false) {
    go("Plan");
    history.replaceState(
      { ...history.state, plan: { day: add ? currentDay : day, stopId, add } },
      "",
    );
  }
  const canInvite =
    t.id !== "demo" &&
    (me.role === "Leader" || me.role === "Co-leader") &&
    !["Completed", "Cancelled"].includes(t.stage);
  function openMembers(action: "invite" | "listing") {
    go("Members");
    history.replaceState({ ...history.state, membersAction: action }, "");
  }
  const travellers = t.members.filter((m) => !t.departed?.includes(m.id));
  const packed = t.items.filter((x) => x.done).length;
  const date = !t.start
    ? ""
    : new Date(start + (day - 1) * dayMs).toLocaleDateString("en-GB", {
        day: "numeric",
        month: "short",
        weekday: "short",
        timeZone: "UTC",
      });
  return (
    <div className={"home " + styles.overview}>
      <section
        className={"hero " + styles.banner}
        style={
          {
            "--trip-cover":
              "url(" +
              (t.id === "demo" ? "/samples/13.webp" : coverFor(t.place)) +
              ")",
          } as React.CSSProperties
        }
      >
        <div className="stage">
          <i />
          {t.stage}
          {status && " · " + status}
        </div>
        <h1>{t.name}</h1>
        <div className="details">
          <span>
            <MapPin />
            {t.place}
          </span>
          <span>
            <CalendarDays />
            {t.start ? dt(t.start) + " – " + dt(t.end, true) : "Dates flexible"}
          </span>
        </div>
      </section>
      <div className={"crew " + styles.crew}>
        <button
          className="faces"
          onClick={() => go("Members")}
          aria-label="View members"
        >
          {travellers.slice(0, 4).map((m) => (
            <Face key={m.id} member={m} />
          ))}
          <span>
            {travellers.length}{" "}
            {travellers.length === 1 ? "traveller" : "travellers"}
          </span>
        </button>
        {canInvite ? (
          <button
            className="invite"
            onClick={() => openMembers("invite")}
            aria-haspopup="dialog"
          >
            <Plus size={16} /> Invite friends
          </button>
        ) : (
          <button className="invite" onClick={() => go("Members")}>
            Members
          </button>
        )}
      </div>
      <div className="dash">
        <section className="card itinerary">
          <div className="between">
            <h2>{upcoming ? "Up next" : "Itinerary"}</h2>
            <button className="link" onClick={() => openPlan()}>
              View plan <ArrowRight />
            </button>
          </div>
          <div className="day">
            <span>Day {day}</span>
            {date}
          </div>
          {stops.slice(0, 4).map((s) => {
            const Icon =
              s.type === "Stay"
                ? BedDouble
                : s.type === "Food"
                  ? Utensils
                  : s.type === "Transport"
                    ? TrainFront
                    : Camera;
            return (
              <button
                key={s.id}
                className="stop"
                onClick={() => openPlan(s.id)}
              >
                <span className={"tile " + s.type}>
                  <Icon />
                </span>
                <span>
                  <strong>{s.title}</strong>
                  <small>{s.place || s.type}</small>
                </span>
                <time>{s.time}</time>
              </button>
            );
          })}
          {!stops.length && (
            <button onClick={() => openPlan(undefined, true)}>
              <Plus /> Add your first stop
            </button>
          )}
        </section>
        <div className="stack">
          <section className="card finances">
            <div className="between">
              <h2>Trip spending</h2>
              <button
                aria-label="Open money"
                className="round"
                onClick={() => go("Money")}
              >
                <ArrowUpRight />
              </button>
            </div>
            <div className="sum">
              {money(paid)} {limit > 0 && <small>of {money(limit)}</small>}
            </div>
            {limit > 0 && (
              <>
                <div className="meter">
                  <div
                    style={{ width: Math.min(100, (paid / limit) * 100) + "%" }}
                  />
                </div>
                <div className="between muted">
                  <small>{Math.round((paid / limit) * 100)}% used</small>
                  <small>
                    {money(Math.abs(limit - paid))}{" "}
                    {paid <= limit ? "left" : "over"}
                  </small>
                </div>
              </>
            )}
            <button className="balance" onClick={() => go("Balances")}>
              <Wallet size={19} />
              <span>
                {net > 0
                  ? "You get back"
                  : net < 0
                    ? "You owe"
                    : "Your balance"}
              </span>
              <b className={net < 0 ? "negative" : "positive"}>
                {money(Math.abs(net))}
              </b>
              <ChevronRight size={16} />
            </button>
          </section>
          <button className="card compact" onClick={() => go("Packing")}>
            <span className="tile">
              <Backpack />
            </span>
            <span>
              <strong>Packing list</strong>
              <small>
                {packed} of {t.items.length} packed
              </small>
            </span>
            <ChevronRight />
          </button>
        </div>
        <section className="card chats">
          <div className="between">
            <h2>Trip chat</h2>
            <button className="link" onClick={() => go("Chat")}>
              View all <ArrowRight />
            </button>
          </div>
          {t.messages
            .slice(-2)
            .reverse()
            .map((x) => {
              const author = t.members.find((m) => m.id === x.author);
              return (
                author && (
                  <button className="msg" key={x.id} onClick={() => go("Chat")}>
                    <Face member={author} />
                    <span>
                      <strong>{author.name}</strong>
                      <small>{x.text}</small>
                    </span>
                  </button>
                )
              );
            })}
          {!t.messages.length && (
            <button onClick={() => go("Chat")}>Start a conversation</button>
          )}
        </section>
      </div>
      <div className={styles.shortcuts} role="group" aria-label="Quick actions">
        <button onClick={() => openPlan(undefined, true)}>
          <CalendarPlus size={20} />
          Add stop
        </button>
        <button
          disabled={!!t.tracker && t.tracker !== me.id && me.role !== "Leader"}
          className={styles.expense}
          onClick={() => go("Expense")}
        >
          <Wallet size={20} /> Add expense
        </button>
        <button className={styles.chat} onClick={() => go("Chat")}>
          <MessageCircle size={20} />
          Open chat
        </button>
        <button className={styles.album} onClick={() => go("Memories")}>
          <Images size={20} />
          Photos
        </button>
      </div>
      {t.stage === "Completed" && (
        <button className={styles.host} onClick={() => go("Memories")}>
          <Images />
          <span>
            Relive your trip
            <small>
              {t.photos.length} photos ·{" "}
              {t.story
                ? "View your story"
                : "Create a travelogue from the album"}
            </small>
          </span>
          <ArrowRight />
        </button>
      )}
      {canInvite && t.requests.length > 0 && (
        <button className={styles.host} onClick={() => go("Members")}>
          <Compass />
          <strong>Review join requests · {t.requests.length}</strong>
          <ChevronRight />
        </button>
      )}
      {canInvite && me.role === "Leader" && (
        <button className={styles.host} onClick={() => openMembers("listing")}>
          <Compass size={22} />
          <span>
            <strong>{t.open ? "Manage listing" : "Open trip"}</strong>
            <small>
              {t.open
                ? t.open.seats + " seats available on Explore"
                : "Find travel companions on Explore. You approve each request."}
            </small>
          </span>
          <ChevronRight size={19} />
        </button>
      )}
    </div>
  );
}
