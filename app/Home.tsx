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
} from "lucide-react";
import type { Props, Member } from "./model";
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
  const day = !t.start
    ? 1
    : Math.max(
        1,
        Math.min(
          Math.floor((Date.now() - Date.parse(t.start)) / 86400000) + 1,
          1 + (Date.parse(t.end) - Date.parse(t.start)) / 86400000,
        ),
      );
  const stops = t.stops.filter((s) => s.day === day);
  const packed = t.items.filter((x) => x.done).length;
  const date = !t.start
    ? ""
    : new Date(Date.parse(t.start) + (day - 1) * 86400000).toLocaleDateString(
        "en-GB",
        {
          day: "numeric",
          month: "short",
          weekday: "short",
          timeZone: "UTC",
        },
      );
  return (
    <div className="home">
      <section className="hero">
        <div className="stage">
          <i />
          {t.stage}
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
        <div className="crew">
          <button
            className="faces"
            onClick={() => go("Members")}
            aria-label="View members"
          >
            {t.members.slice(0, 6).map((m) => (
              <Face key={m.id} member={m} />
            ))}
          </button>
          <button className="invite" onClick={() => go("Members")}>
            <Plus size={16} /> Invite
          </button>
        </div>
      </section>
      <div className="dash">
        <section className="card itinerary">
          <div className="between">
            <h2>Itinerary</h2>
            <button className="link" onClick={() => go("Plan")}>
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
              <button key={s.id} className="stop" onClick={() => go("Plan")}>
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
            <button onClick={() => go("Plan")}>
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
            <button
              disabled={
                !!t.tracker && t.tracker !== me.id && me.role !== "Leader"
              }
              className="primary wide"
              onClick={() => go("Expense")}
            >
              <Plus size={18} /> Add expense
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
              Open chat <ArrowRight />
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
    </div>
  );
}
