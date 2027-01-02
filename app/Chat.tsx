"use client";
import { Fragment, useState, useRef, useEffect } from "react";
import { dayMs, tripDay, type Stop } from "./planning";
import {
  ChevronLeft,
  ChevronRight,
  MessageSquarePlus,
  CalendarDays,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ChartColumn,
  Check,
  Ellipsis,
  ImagePlus,
  MessagesSquare,
  MapPin,
  Pin,
  Reply,
  Search,
  SlidersHorizontal,
  Plus,
  Users,
  Wallet,
  X,
} from "lucide-react";
import { uid, type Props } from "./model";
import { Face } from "./Home";
import { resize } from "./resize";
import s from "./chat.module.css";

type Message = {
  id: string;
  author: string;
  time: string;
  text: string;
  reply?: string;
  photo?: string;
  expense?: string;
  pinned?: boolean;
  reactions?: Record<string, string>;
  options?: string[];
  votes?: Record<string, number>;
};
const destinations = ["Packing", "Note", "Place"] as const;
const themes = ["Sunset", "Lagoon", "Lilac"] as const;
const reactions = ["👍", "❤️", "😂", "🎉", "👀"];
const colors = ["#8b4617", "#007369", "#af2966", "#6b48ac", "#1366a4"];
const price = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 0,
});
type Attachment = { photo: string; src?: string } | { expense: string };
type Panel =
  | { type: "photo"; id: string }
  | { type: "attach" | "pin" | "photos" | "expenses" | "itinerary" }
  | { type: "settings" | "pins" | "search" }
  | { type: "message"; id: string };
const dateLabel = (stamp: string) => {
  const date = new Date(stamp),
    reference = new Date();
  if (date.toDateString() === reference.toDateString()) return "Today";
  reference.setDate(reference.getDate() - 1);
  if (date.toDateString() === reference.toDateString()) return "Yesterday";
  return date.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

function LocationPin({
  send,
  cancel,
}: {
  send: (url: string) => void;
  cancel: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [pin, setPin] = useState<{
    lat: string;
    lng: string;
    accuracy: number;
  }>();
  function getPin() {
    if (!navigator.geolocation)
      return setError("Location is unavailable on this device.");
    setError("");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setBusy(false);
        setPin({
          lat: coords.latitude.toFixed(5),
          lng: coords.longitude.toFixed(5),
          accuracy: Math.ceil(coords.accuracy),
        });
      },
      (e) => {
        setBusy(false);
        setError(
          e.code === 1
            ? "Location access was denied. Check this site's location permission or cancel."
            : "Couldn’t get a location. Try again or cancel.",
        );
      },
      { timeout: 12000, maximumAge: 0 },
    );
  }
  return (
    <div className="stack">
      <p>
        Get a single location reading. If you share it, the pin stays in this
        trip’s chat. No live tracking.
      </p>
      <div role="status">
        {error ||
          (busy
            ? "Getting location…"
            : pin && (
                <span>
                  {pin.lat}, {pin.lng} · within about {pin.accuracy} m
                </span>
              ))}
      </div>
      {pin ? (
        <button
          className="primary"
          onClick={() =>
            send(
              "https://www.openstreetmap.org/?mlat=" +
                pin.lat +
                "&mlon=" +
                pin.lng,
            )
          }
        >
          Share pin with group
        </button>
      ) : (
        <button className="primary" disabled={busy} onClick={getPin}>
          Get location once
        </button>
      )}
      <button onClick={cancel}>Cancel</button>
    </div>
  );
}
function MessageText({ text }: { text: string }) {
  // Render a link only for our fixed, numeric pin format. Never load a map automatically.
  const pin =
    /^https:\/\/www\.openstreetmap\.org\/\?mlat=(-?\d{1,2}\.\d{5})&mlon=(-?\d{1,3}\.\d{5})$/.exec(
      text,
    );
  if (!pin || Math.abs(Number(pin[1])) > 90 || Math.abs(Number(pin[2])) > 180)
    return text;
  return (
    <a
      href={text}
      className={s.pinLink}
      target="_blank"
      rel="noopener noreferrer"
    >
      <MapPin size={20} />
      <span>
        View pin on OpenStreetMap
        <small>
          {pin[1]}, {pin[2]}
        </small>
      </span>
    </a>
  );
}

export default function Chat({ trip, me, update, go }: Props) {
  const messages: Message[] = trip.messages;
  const [selectedDay, selectDay] = useState(() => tripDay(trip).day);
  const dayCount = Math.max(
    1,
    1 + (Date.parse(trip.end) - Date.parse(trip.start)) / dayMs || 1,
    ...trip.stops.map((stop) => stop.day),
  );
  const day = Math.min(selectedDay, dayCount);
  const stops: Stop[] = trip.stops
    .filter((stop) => stop.day === day)
    .sort((a, b) => (a.time || "99").localeCompare(b.time || "99"));
  function addStop(stop: Stop) {
    if (panel?.type === "itinerary") dismiss();
    const line = ["Day " + day, stop.time, stop.title, stop.place]
      .filter(Boolean)
      .join(" · ");
    const value = draft ? draft + "\n" + line : line;
    if (value.length > 6000) {
      setStatus("Shorten your message before adding a stop.");
      return;
    }
    setDraft(value);
    requestAnimationFrame(() => {
      const el = input.current;
      if (!el) return;
      el.style.height = "auto";
      el.style.height = el.scrollHeight + "px";
      el.focus();
      el.setSelectionRange(value.length, value.length);
    });
  }
  const pinned = messages.filter((m) => m.pinned).reverse();
  const [reply, setReply] = useState<Message>();
  const [panel, setPanel] = useState<Panel>();
  const [query, setQuery] = useState("");
  const draftKey = "ula-chat-draft:" + trip.id + ":" + me.id;
  const [draft, setDraft] = useState(() => {
    try {
      return sessionStorage.getItem(draftKey) ?? "";
    } catch {
      return "";
    }
  });
  useEffect(() => {
    try {
      if (draft) sessionStorage.setItem(draftKey, draft);
      else sessionStorage.removeItem(draftKey);
    } catch {
      /* The composer still works when storage is disabled. */
    }
  }, [draft, draftKey]);
  const [poll, setPoll] = useState(false);
  const [attachment, setAttachment] = useState<Attachment>();
  const [reading, setReading] = useState(false);
  const [fileError, setFileError] = useState("");
  const swipe = useRef<{ x: number; y: number } | null>(null);
  const photos = new Map(trip.photos.map((p) => [p.id, p]));
  const expenses = new Map(trip.expenses.map((e) => [e.id, e]));
  const [count, setCount] = useState(2);
  const [save, setSave] = useState<Message>();
  const [kind, setKind] = useState<(typeof destinations)[number]>("Packing");
  const [status, setStatus] = useState("");
  const [firstUnread, setFirstUnread] = useState<string>();
  const latestMessage = useRef(messages.at(-1)?.id);
  const [above, setAbove] = useState(false);
  const themeKey = "ula-chat-theme:" + trip.id + ":" + me.id;
  const [theme, setTheme] = useState<string>(() => {
    try {
      return localStorage.getItem(themeKey) || themes[0];
    } catch {
      return themes[0];
    }
  });
  const input = useRef<HTMLTextAreaElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const controls = useRef<HTMLDialogElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const follow = useRef(true);
  const active =
    panel?.type === "message"
      ? messages.find((m) => m.id === panel.id)
      : undefined;
  const people = trip.members.filter((m) => !trip.departed?.includes(m.id));
  const byId = new Map(messages.map((m) => [m.id, m]));
  useEffect(() => {
    if (save) dialog.current?.showModal();
    else dialog.current?.close();
  }, [save]);
  useEffect(() => {
    if (panel) controls.current?.showModal();
    else controls.current?.close();
  }, [panel]);
  useEffect(() => {
    if (!status) return;
    const handle = setTimeout(() => setStatus(""), 4500);
    return () => clearTimeout(handle);
  }, [status]);
  function bottom() {
    follow.current = true;
    setAbove(false);
    setFirstUnread(undefined);
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }
  useEffect(() => {
    const previous = latestMessage.current;
    latestMessage.current = messages.at(-1)?.id;
    if (follow.current) bottom();
    else if (previous && previous !== latestMessage.current) {
      const index = messages.findIndex((m) => m.id === previous);
      if (index >= 0) setFirstUnread((old) => old ?? messages[index + 1]?.id);
    }
  }, [messages.length, reply, poll, pinned.length]);
  useEffect(() => {
    if (!feed.current) return;
    const resize = new ResizeObserver(() => {
      if (follow.current) bottom();
    });
    resize.observe(feed.current);
    return () => resize.disconnect();
  }, []);
  function patch(m: Message, data: Partial<Message>) {
    update({
      messages: messages.map((row) =>
        row.id === m.id ? { ...row, ...data } : row,
      ),
    });
  }
  function dismiss() {
    controls.current?.close();
    setPanel(undefined);
    setQuery("");
  }
  function attach(item: Attachment) {
    dismiss();
    setAttachment(item);
    input.current?.focus();
  }
  function startReply(message: Message) {
    dismiss();
    setReply(message);
    input.current?.focus();
  }
  function jump(id: string) {
    dismiss();
    const el = document.getElementById("chat-" + id);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "center" });
  }
  function react(m: Message, emoji: string) {
    const next = { ...m.reactions };
    if (next[me.id] === emoji) delete next[me.id];
    else next[me.id] = emoji;
    dismiss();
    patch(m, { reactions: next });
  }
  function togglePoll() {
    setPoll(!poll);
    setCount(2);
    setStatus("");
    input.current?.focus();
  }
  const name = (id: string) =>
    me.id === id
      ? "You"
      : trip.members.find((x) => x.id === id)?.name || "Traveler";
  const results =
    panel?.type === "search"
      ? messages
          .filter((m) =>
            m.text.toLowerCase().includes(query.trim().toLowerCase()),
          )
          .reverse()
      : pinned;
  const schedule = (
    <section className={s.schedule}>
      <div className={s.scenery}>
        <h3>
          <CalendarDays size={18} />
          Itinerary
        </h3>
        <div className={s.pager}>
          <button
            aria-label="Previous day"
            disabled={day <= 1}
            onClick={() => selectDay(day - 1)}
          >
            <ChevronLeft size={17} />
          </button>
          <strong aria-live="polite">
            Day {day} of {dayCount}
          </strong>
          <button
            aria-label="Next day"
            disabled={day >= dayCount}
            onClick={() => selectDay(day + 1)}
          >
            <ChevronRight size={17} />
          </button>
        </div>
      </div>
      {stops.length ? (
        <>
          <p>Select a stop to add it to your message.</p>
          {stops.map((stop) => (
            <button
              className={s.stop}
              key={stop.id}
              aria-label={"Add " + stop.title + " to message"}
              onClick={() => addStop(stop)}
            >
              <span>
                <small>
                  {stop.time || "Time flexible"} · {stop.type}
                </small>
                {stop.title}
              </span>
              <MessageSquarePlus size={17} />
            </button>
          ))}
        </>
      ) : (
        <p>No stops planned for this day.</p>
      )}
      <button
        className={s.openPlan}
        onClick={() => {
          go("Plan");
          history.replaceState({ ...history.state, plan: { day } }, "");
        }}
      >
        View day in Plan <ChevronRight size={16} />
      </button>
    </section>
  );
  const panelTitle =
    panel?.type === "pin"
      ? "Share a location pin"
      : panel?.type === "itinerary"
        ? "Trip itinerary"
        : panel?.type === "attach"
          ? "Add to message"
          : panel?.type === "photos"
            ? "Share a photo"
            : panel?.type === "expenses"
              ? "Share an expense"
              : panel?.type === "photo"
                ? "Trip photo"
                : panel?.type === "settings"
                  ? "Chat settings"
                  : panel?.type === "pins"
                    ? "Pinned messages"
                    : panel?.type === "search"
                      ? "Search messages"
                      : "Message actions";
  return (
    <section className={s.chat} data-theme={theme} aria-label="Trip chat">
      <div className={s.conversation}>
        <header className={s.header}>
          <button
            aria-label="Back to trip"
            title="Back to trip"
            onClick={() => go("BackFromChat")}
          >
            <ArrowLeft size={22} />
          </button>
          <button
            className={s.group}
            onClick={() => go("Members")}
            aria-label={"View members of " + trip.name}
          >
            <span>
              <span className={s.desktopTitle}>Trip chat</span>
              <strong className={s.mobileTitle}>{trip.name}</strong>
              <small>
                {people.length === 1 ? "1 member" : people.length + " members"}{" "}
                · <span className={s.mobileTitle}>Group chat</span>
                <span className={s.desktopTitle}>{trip.place}</span>
              </small>
            </span>
          </button>
          <button
            aria-label="Search messages"
            title="Search messages"
            onClick={() => setPanel({ type: "search" })}
          >
            <Search size={20} />
          </button>
          <button
            aria-label="Chat settings"
            title="Chat settings"
            onClick={() => setPanel({ type: "settings" })}
          >
            <SlidersHorizontal size={20} />
          </button>
        </header>
        <button
          className={s.dayStrip}
          aria-label="Open itinerary"
          aria-haspopup="dialog"
          onClick={() => setPanel({ type: "itinerary" })}
        >
          <CalendarDays size={18} />
          <span>Day {day} · Itinerary</span>
          <small>
            {stops.length} {stops.length === 1 ? "stop" : "stops"}
          </small>
          <ChevronRight size={17} />
        </button>
        {!!pinned.length && (
          <button
            className={s.pinned}
            onClick={() =>
              pinned.length === 1
                ? jump(pinned[0].id)
                : setPanel({ type: "pins" })
            }
          >
            <Pin size={16} />
            <strong>
              {pinned.length > 1 ? pinned.length + " pins" : "Pinned"}
            </strong>
            <span>{pinned[0].text}</span>
          </button>
        )}
        <div className={s.thread}>
          <div
            className={s.feed}
            ref={feed}
            role="log"
            aria-label="Messages"
            onScroll={(e) => {
              const el = e.currentTarget;
              follow.current =
                el.scrollHeight - el.clientHeight - el.scrollTop < 75;
              setAbove(!follow.current);
              if (follow.current) setFirstUnread(undefined);
            }}
          >
            {!messages.length && (
              <div className={s.empty}>
                <span>
                  <MessagesSquare size={32} />
                </span>
                <h2>Start the conversation</h2>
                <p>Share a plan with the group or vote on what to do next.</p>
                <div>
                  <button
                    onClick={() => {
                      input.current?.focus();
                      if (!draft) setDraft("Hey everyone! 👋");
                    }}
                  >
                    👋 Say hello
                  </button>
                  <button
                    onClick={() => {
                      if (!poll && !attachment) togglePoll();
                      else input.current?.focus();
                    }}
                  >
                    <ChartColumn size={16} />
                    Start a poll
                  </button>
                </div>
              </div>
            )}
            {messages.map((m, index) => {
              const photo = photos.get(m.photo);
              const expense = expenses.get(m.expense);
              const parent = m.reply ? byId.get(m.reply) : undefined;
              const votes = m.votes || {};
              const counts = Object.values(votes);
              const authorIndex = trip.members.findIndex(
                (x) => x.id === m.author,
              );
              const author = trip.members[authorIndex];
              const mine = m.author === me.id;
              const date = dateLabel(m.time);
              const stamp = (
                <div className={s.time}>
                  {m.pinned && <Pin size={12} aria-label="Pinned" />}
                  <time
                    dateTime={m.time}
                    title={new Date(m.time).toLocaleString()}
                  >
                    {new Date(m.time).toLocaleTimeString("en-IN", {
                      hour: "numeric",
                      minute: "2-digit",
                    })}
                  </time>
                </div>
              );
              const newDay =
                !index || date !== dateLabel(messages[index - 1].time);
              return (
                <Fragment key={m.id}>
                  {newDay && (
                    <div className={s.day}>
                      <span>{date}</span>
                    </div>
                  )}
                  {m.id === firstUnread && (
                    <div className={s.day}>
                      <span>New messages</span>
                    </div>
                  )}
                  <article
                    onContextMenu={(e) => {
                      if (
                        (e.target as Element).closest("a, button") ||
                        window.getSelection()?.toString()
                      )
                        return;
                      e.preventDefault();
                      swipe.current = null;
                      setPanel({ type: "message", id: m.id });
                    }}
                    id={"chat-" + m.id}
                    tabIndex={-1}
                    onTouchStart={(e) => {
                      const touch = e.touches[0];
                      swipe.current =
                        e.touches.length === 1
                          ? { x: touch.clientX, y: touch.clientY }
                          : null;
                    }}
                    onTouchEnd={(e) => {
                      const start = swipe.current;
                      swipe.current = null;
                      const touch = e.changedTouches[0];
                      if (
                        start &&
                        touch.clientX - start.x > 55 &&
                        Math.abs(touch.clientY - start.y) < 30
                      ) {
                        e.stopPropagation();
                        startReply(m);
                      }
                    }}
                    className={mine ? s.mine : s.other}
                  >
                    {author &&
                      (mine ? (
                        <span className={s.selfFace}>
                          <Face member={author} />
                        </span>
                      ) : (
                        <Face member={author} />
                      ))}
                    <div className={s.body}>
                      <div className={s.bubble}>
                        <div className={s.meta}>
                          <strong
                            style={
                              mine
                                ? undefined
                                : {
                                    color: `light-dark(${colors[authorIndex % colors.length]}, #ffd0a9)`,
                                  }
                            }
                          >
                            {name(m.author)}
                          </strong>
                          <div className={s.desktopTime}>{stamp}</div>
                          <button
                            className={s.quickReply}
                            aria-label={"Reply to " + name(m.author)}
                            title="Reply"
                            onClick={() => startReply(m)}
                          >
                            <Reply size={16} />
                          </button>
                          <button
                            aria-label="Message actions"
                            title="Message actions"
                            onClick={() =>
                              setPanel({ type: "message", id: m.id })
                            }
                          >
                            <Ellipsis size={17} />
                          </button>
                        </div>
                        {parent && (
                          <button
                            className={s.quote}
                            onClick={() => jump(parent.id)}
                          >
                            {name(parent.author)} · {parent.text}
                          </button>
                        )}
                        {m.photo &&
                          (photo ? (
                            <button
                              className={s.photo}
                              onClick={() =>
                                setPanel({ type: "photo", id: photo.id })
                              }
                            >
                              <img
                                alt={photo.title || "View trip photo"}
                                src={photo.src}
                              />
                            </button>
                          ) : (
                            <small>Photo removed</small>
                          ))}
                        {m.expense &&
                          (expense ? (
                            <button
                              className={s.expense}
                              onClick={() => go("Money")}
                            >
                              <Wallet size={18} />
                              <span>
                                {expense.title}
                                <strong>
                                  {price.format(expense.amount / 100)}
                                </strong>
                              </span>
                            </button>
                          ) : (
                            <small>Expense removed</small>
                          ))}
                        {((!m.photo && !m.expense) ||
                          m.text !==
                            (m.photo ? "Photo" : "Shared expense")) && (
                          <div className={s.text}>
                            <MessageText text={m.text} />
                          </div>
                        )}
                        {m.options?.map((option, i) => {
                          const total = counts.filter((v) => v === i).length;
                          return (
                            <button
                              className={s.option}
                              key={i}
                              aria-pressed={votes[me.id] === i}
                              onClick={() =>
                                patch(m, { votes: { ...votes, [me.id]: i } })
                              }
                            >
                              <i
                                style={{
                                  width:
                                    (100 * total) / (counts.length || 1) + "%",
                                }}
                              />
                              {votes[me.id] === i && <Check size={15} />}
                              <span>{option}</span>
                              <b>{total}</b>
                            </button>
                          );
                        })}
                        {m.options && (
                          <>
                            <small>{counts.length} voted · Choose one</small>
                            {counts.length > 0 && (
                              <button
                                disabled={trip.stops.some(
                                  (stop) => stop.id === "poll-" + m.id,
                                )}
                                onClick={() => {
                                  const totals = m.options!.map(
                                    (_, i) =>
                                      counts.filter((v) => v === i).length,
                                  );
                                  const best = Math.max(...totals);
                                  const leaders = m.options!.filter(
                                    (_, i) => totals[i] === best,
                                  );
                                  const winner =
                                    leaders.length === 1
                                      ? leaders[0]
                                      : undefined;
                                  setKind("Place");
                                  setSave({
                                    ...m,
                                    text: winner || "",
                                    options: winner ? undefined : leaders,
                                  });
                                }}
                              >
                                {trip.stops.some(
                                  (stop) => stop.id === "poll-" + m.id,
                                )
                                  ? "In plan"
                                  : "Plan poll result"}
                              </button>
                            )}
                          </>
                        )}
                        <div className={s.mobileTime}>{stamp}</div>
                      </div>
                      {m.reactions && (
                        <div className={s.reactions}>
                          {Array.from(new Set(Object.values(m.reactions))).map(
                            (emoji) => (
                              <button
                                key={emoji}
                                aria-pressed={m.reactions?.[me.id] === emoji}
                                onClick={() => react(m, emoji)}
                              >
                                {emoji}{" "}
                                {
                                  Object.values(m.reactions || {}).filter(
                                    (x) => x === emoji,
                                  ).length
                                }
                              </button>
                            ),
                          )}
                        </div>
                      )}
                    </div>
                  </article>
                </Fragment>
              );
            })}
          </div>
          {above && (
            <button
              onClick={bottom}
              className={s.latest}
              aria-label="Jump to latest message"
            >
              <ArrowDown size={19} />
            </button>
          )}
        </div>
        {status && (
          <div role="status" className={s.status}>
            {status}
          </div>
        )}
        <form
          className={s.composer}
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.trim() && !attachment) return;
            const photo =
              attachment && "photo" in attachment ? attachment : undefined;
            const expense =
              attachment && "expense" in attachment
                ? attachment.expense
                : undefined;
            if (
              (expense && !expenses.has(expense)) ||
              (photo && !photo.src && !photos.has(photo.photo))
            ) {
              setAttachment(undefined);
              setStatus("This item was removed. Choose another attachment.");
              return;
            }
            const options = new FormData(e.currentTarget)
              .getAll("choice")
              .map((x) => String(x).trim());
            if (
              poll &&
              (!options.every(Boolean) ||
                new Set(options.map((x) => x.toLowerCase())).size !==
                  options.length)
            ) {
              setStatus("Give each option a different name.");
              return;
            }
            follow.current = true;
            update({
              ...(photo?.src && {
                photos: [
                  ...trip.photos,
                  {
                    id: photo.photo,
                    src: photo.src,
                    author: me.id,
                    day: tripDay(trip).day,
                    title: "",
                    place: "",
                    price: "",
                    consent: false,
                    likes: [],
                    comments: [],
                  },
                ],
              }),
              messages: [
                ...messages,
                {
                  id: uid(),
                  time: new Date().toISOString(),
                  author: me.id,
                  text: draft.trim() || (photo ? "Photo" : "Shared expense"),
                  ...(photo && { photo: photo.photo }),
                  ...(expense && { expense }),
                  ...(reply && { reply: reply.id }),
                  ...(poll && { options, votes: {} }),
                },
              ],
            });
            setAttachment(undefined);
            setDraft("");
            setReply(undefined);
            setPoll(false);
            setCount(2);
            setStatus("");
            if (input.current) {
              input.current.style.height = "";
              input.current.focus();
            }
          }}
        >
          {attachment && (
            <button
              type="button"
              className={s.pending}
              aria-label="Remove attachment"
              onClick={() => setAttachment(undefined)}
            >
              {"photo" in attachment ? (
                <>
                  <img
                    src={attachment.src || photos.get(attachment.photo)?.src}
                    alt=""
                  />
                  {attachment.src ? "Save to Memories and send" : "Trip photo"}
                </>
              ) : (
                <>
                  <Wallet size={18} />
                  {expenses.get(attachment.expense)?.title || "Shared expense"}
                </>
              )}
              <X size={18} />
            </button>
          )}
          {reply && (
            <button
              type="button"
              className={s.quote}
              onClick={() => setReply(undefined)}
            >
              <X size={14} /> Replying to {name(reply.author)} · {reply.text}
            </button>
          )}
          {poll && (
            <div className={s.options}>
              {Array.from({ length: count }, (_, i) => (
                <input
                  key={i}
                  required
                  name="choice"
                  maxLength={120}
                  placeholder={"Option " + (i + 1)}
                  aria-label={"Option " + (i + 1)}
                />
              ))}
              {count < 8 && (
                <button
                  type="button"
                  onClick={(e) => {
                    setCount(count + 1);
                    const container = e.currentTarget.parentElement;
                    requestAnimationFrame(() =>
                      container?.querySelectorAll("input")[count]?.focus(),
                    );
                  }}
                >
                  <Plus size={15} />
                  Add option
                </button>
              )}
            </div>
          )}
          <div className={s.compose}>
            <button
              type="button"
              title={poll ? "Cancel poll" : "Add attachment"}
              aria-label={poll ? "Cancel poll" : "Add attachment"}
              onClick={poll ? togglePoll : () => setPanel({ type: "attach" })}
            >
              {poll ? <X size={20} /> : <Plus size={22} />}
            </button>
            <textarea
              ref={input}
              required={!attachment}
              rows={1}
              maxLength={6000}
              value={draft}
              onChange={(e) => {
                const el = e.currentTarget;
                setDraft(el.value);
                el.style.height = "auto";
                el.style.height = el.scrollHeight + "px";
              }}
              onKeyDown={(e) => {
                if (
                  e.key === "Enter" &&
                  !e.shiftKey &&
                  !e.nativeEvent.isComposing &&
                  window.matchMedia("(pointer:fine)").matches
                ) {
                  e.preventDefault();
                  e.currentTarget.form?.requestSubmit();
                }
              }}
              aria-label={poll ? "Question" : "Message"}
              placeholder={poll ? "Ask a question…" : "Message the group…"}
            />
            <button
              className={s.send}
              aria-label={poll ? "Send poll" : "Send message"}
              title={poll ? "Send poll" : "Send message"}
              disabled={!draft.trim() && !attachment}
            >
              <ArrowUp size={22} />
            </button>
          </div>
        </form>
      </div>
      <aside className={s.board} aria-label="Trip itinerary">
        {panel?.type !== "itinerary" && schedule}
        <button className={s.crew} onClick={() => go("Members")}>
          <span className={s.faces}>
            {people.slice(0, 4).map((person) => (
              <Face key={person.id} member={person} />
            ))}
          </span>
          {people.length} {people.length === 1 ? "traveller" : "travellers"}{" "}
          <ChevronRight size={16} />
        </button>
      </aside>
      <dialog
        className={s.dialog}
        data-panel={panel?.type}
        ref={controls}
        aria-label={panelTitle}
        onCancel={dismiss}
      >
        <div className={s.dialogTitle}>
          <h3>{panelTitle}</h3>
          <button aria-label="Close" onClick={dismiss}>
            <X size={18} />
          </button>
        </div>
        {panel?.type === "itinerary" && schedule}
        {panel?.type === "pin" && (
          <LocationPin
            cancel={dismiss}
            send={(text) => {
              dismiss();
              follow.current = true;
              update({
                messages: [
                  ...messages,
                  {
                    id: uid(),
                    time: new Date().toISOString(),
                    author: me.id,
                    text,
                  },
                ],
              });
            }}
          />
        )}
        {panel?.type === "attach" && (
          <>
            <button
              className={s.row}
              onClick={() => setPanel({ type: "itinerary" })}
            >
              Trip itinerary
            </button>
            <button
              className={s.row}
              onClick={() => {
                setFileError("");
                setPanel({ type: "photos" });
              }}
            >
              <ImagePlus size={21} />
              Photo
            </button>
            <button
              className={s.row}
              onClick={() => setPanel({ type: "expenses" })}
            >
              <Wallet size={21} />
              Expense card
            </button>
            <button className={s.row} onClick={() => setPanel({ type: "pin" })}>
              <MapPin size={21} /> Location pin
            </button>
            <button
              className={s.row}
              onClick={() => {
                dismiss();
                setAttachment(undefined);
                togglePoll();
              }}
            >
              <ChartColumn size={21} />
              Poll
            </button>
          </>
        )}
        {panel?.type === "photo" && (
          <img
            className={s.full}
            src={photos.get(panel.id)?.src}
            alt={photos.get(panel.id)?.title || "Trip photo"}
          />
        )}
        {panel?.type === "photos" && (
          <>
            <small>
              New photos are saved to your trip’s private Memories when you
              send.
            </small>
            <input
              aria-label="Upload photo"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              disabled={reading}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                setReading(true);
                setFileError("");
                try {
                  const src = await resize(file);
                  if (controls.current?.open && e.target.isConnected)
                    attach({ photo: uid(), src });
                } catch {
                  setFileError("Choose a valid JPEG, PNG or WebP photo.");
                } finally {
                  setReading(false);
                }
              }}
            />
            <div role="status">{reading ? "Preparing photo…" : fileError}</div>
            <div className={s.album}>
              {trip.photos.map((p) => (
                <button
                  key={p.id}
                  disabled={reading}
                  className={s.photo}
                  onClick={() => attach({ photo: p.id })}
                >
                  <img src={p.src} alt={p.title || "Select trip photo"} />
                </button>
              ))}
            </div>
          </>
        )}
        {panel?.type === "expenses" && (
          <>
            {!trip.expenses.length && (
              <small>Add a shared expense in Money first.</small>
            )}
            {trip.expenses.map((e) => (
              <button
                key={e.id}
                className={s.expense}
                onClick={() => attach({ expense: e.id })}
              >
                <Wallet size={18} />
                <span>
                  {e.title}
                  <strong>{price.format(e.amount / 100)}</strong>
                </span>
              </button>
            ))}
          </>
        )}
        {panel?.type === "settings" && (
          <>
            <small>Chat colors on this device</small>
            <div className={s.themes}>
              {themes.map((color) => (
                <button
                  key={color}
                  data-theme={color}
                  aria-pressed={theme === color}
                  onClick={() => {
                    setTheme(color);
                    try {
                      localStorage.setItem(themeKey, color);
                    } catch {
                      setStatus(
                        "Chat color applies until you leave this page.",
                      );
                    }
                  }}
                >
                  <i>{theme === color && <Check size={17} />}</i>
                  {color}
                </button>
              ))}
            </div>
            <button className={s.row} onClick={() => go("Members")}>
              <Users size={18} />
              Members ({people.length})
            </button>
            <button
              className={s.row}
              disabled={!pinned.length}
              onClick={() => setPanel({ type: "pins" })}
            >
              <Pin size={18} />
              Pinned messages ({pinned.length})
            </button>
          </>
        )}
        {(panel?.type === "search" || panel?.type === "pins") && (
          <>
            {panel.type === "search" && (
              <input
                aria-label="Search messages"
                type="search"
                placeholder="Find a message…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            )}
            <div className={s.results}>
              {!results.length && <small>No matching messages.</small>}
              {results.map((item) => (
                <button key={item.id} onClick={() => jump(item.id)}>
                  <small>
                    {name(item.author)} · {dateLabel(item.time)}
                  </small>
                  <span>{item.text}</span>
                </button>
              ))}
            </div>
          </>
        )}
        {active && (
          <>
            <div className={s.preview}>{active.text}</div>
            <div role="group" aria-label="React" className={s.emojis}>
              {reactions.map((emoji) => (
                <button
                  key={emoji}
                  aria-pressed={active.reactions?.[me.id] === emoji}
                  onClick={() => react(active, emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
            <button
              className={s.row}
              onClick={() => {
                startReply(active);
              }}
            >
              <Reply size={18} />
              Reply
            </button>
            <button
              className={s.row}
              aria-pressed={!!active.pinned}
              onClick={() => {
                dismiss();
                patch(active, { pinned: !active.pinned });
              }}
            >
              <Pin size={18} />
              {active.pinned ? "Unpin" : "Pin"}
            </button>
            <button
              className={s.row}
              onClick={() => {
                dismiss();
                setSave({ ...active, options: undefined });
                setStatus("");
              }}
            >
              <Plus size={18} />
              Add to plan
            </button>
            <button
              className={s.row}
              onClick={() => {
                dismiss();
                const amount =
                  active.text
                    .match(/(?:₹|INR|Rs[.]?)\s*([0-9,]+(?:\.\d{1,2})?)/i)?.[1]
                    ?.replaceAll(",", "") || "";
                try {
                  sessionStorage.setItem(
                    "ula-expense:" + trip.id,
                    JSON.stringify({
                      title: active.text.slice(0, 100),
                      amount,
                    }),
                  );
                  go("Expense");
                } catch {
                  setStatus("Enable browser storage to draft an expense.");
                }
              }}
            >
              <Wallet size={18} />
              Draft expense
            </button>
          </>
        )}
      </dialog>
      <dialog
        className={s.dialog}
        ref={dialog}
        aria-label="Add to plan"
        onCancel={() => setSave(undefined)}
      >
        {save && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const read = (key: string) => String(data.get(key) || "").trim();
              const poll =
                kind === "Place" &&
                trip.messages.some((m) => m.id === save.id && m.options);
              const base = {
                id: poll ? "poll-" + save.id : uid(),
                title: read("winner") || read("title"),
              };
              if (poll && trip.stops.some((stop) => stop.id === base.id)) {
                setSave(undefined);
                setStatus("Already in plan");
                return;
              }
              if (kind === "Packing")
                update({
                  items: [...trip.items, { ...base, owner: "", done: false }],
                });
              else if (kind === "Note")
                update({
                  notes: [...trip.notes, { ...base, text: read("body") }],
                });
              else
                update({
                  stops: [
                    ...trip.stops,
                    {
                      ...base,
                      type: "Activity",
                      day: Number(read("day")),
                      time: read("time"),
                      place: read("place"),
                    },
                  ],
                });
              setStatus(
                "Added to " +
                  (kind === "Place"
                    ? "Day " + read("day")
                    : kind === "Note"
                      ? "Notes"
                      : "Packing"),
              );
              setSave(undefined);
            }}
          >
            <h3>Add to plan</h3>
            <div className="tabs">
              {destinations.map((x) => (
                <button
                  type="button"
                  key={x}
                  className={kind === x ? "active" : ""}
                  onClick={() => setKind(x)}
                >
                  {x}
                </button>
              ))}
            </div>
            {save.options && kind === "Place" ? (
              <label>
                Tied result
                <select name="winner" required defaultValue="">
                  <option value="">Choose a stop</option>
                  {save.options.map((o, i) => (
                    <option key={i}>{o}</option>
                  ))}
                </select>
              </label>
            ) : (
              <label>
                Title
                <input
                  key={kind}
                  name="title"
                  required
                  pattern=".*\S.*"
                  maxLength={6000}
                  defaultValue={
                    kind === "Note" ? save.text.slice(0, 50) : save.text
                  }
                />
              </label>
            )}
            {kind === "Note" && (
              <label>
                Note
                <textarea
                  name="body"
                  maxLength={6000}
                  defaultValue={save.text}
                />
              </label>
            )}
            {kind === "Place" && (
              <>
                <label>
                  Location
                  <input
                    name="place"
                    maxLength={6000}
                    defaultValue={save.text}
                  />
                </label>
                <label>
                  Day
                  <input
                    type="number"
                    name="day"
                    min={1}
                    max={
                      Math.max(
                        1,
                        1 +
                          (Date.parse(trip.end) - Date.parse(trip.start)) /
                            86400000,
                      ) || 1
                    }
                    defaultValue={1}
                    required
                  />
                </label>
                <label>
                  Time
                  <input
                    type="time"
                    name="time"
                    defaultValue="09:00"
                    required
                  />
                </label>
              </>
            )}
            <div className="row">
              <button type="button" onClick={() => setSave(undefined)}>
                Cancel
              </button>
              <button className="primary">Save</button>
            </div>
          </form>
        )}
      </dialog>
    </section>
  );
}
