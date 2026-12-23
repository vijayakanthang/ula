"use client";
import { useState, useRef, useEffect } from "react";
import {
  ChartColumn,
  Pin,
  Reply,
  SmilePlus,
  Send,
  Plus,
  X,
} from "lucide-react";
import { uid, type Props } from "./model";
import s from "./chat.module.css";

type Message = {
  id: string;
  author: string;
  time: string;
  text: string;
  reply?: string;
  pinned?: boolean;
  reactions?: Record<string, string>;
  options?: string[];
  votes?: Record<string, number>;
};
const destinations = ["Packing", "Note", "Place"] as const;

export default function Chat({ trip, me, update, go }: Props) {
  const messages: Message[] = trip.messages;
  const [reply, setReply] = useState<Message>();
  const [menu, setMenu] = useState("");
  const [draft, setDraft] = useState("");
  const [poll, setPoll] = useState(false);
  const [count, setCount] = useState(2);
  const [save, setSave] = useState<Message>();
  const [kind, setKind] = useState<(typeof destinations)[number]>("Packing");
  const [status, setStatus] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (save) dialog.current?.showModal();
    else dialog.current?.close();
  }, [save]);
  useEffect(() => {
    if (feed.current) feed.current.scrollTop = feed.current.scrollHeight;
  }, [messages.length]);
  function patch(m: Message, data: Partial<Message>) {
    update({
      messages: messages.map((row) => (row === m ? { ...row, ...data } : row)),
    });
  }
  function jump(id: string) {
    document.getElementById("chat-" + id)?.focus();
  }
  const name = (id: string) =>
    me.id === id
      ? "You"
      : trip.members.find((x) => x.id === id)?.name || "Traveler";
  return (
    <section className={"card stack " + s.chat}>
      <div className="row">
        <h2>Trip chat</h2>
        <span className="muted">{trip.members.length} people</span>
      </div>
      {messages
        .filter((m) => m.pinned)
        .map((m) => (
          <button className={s.quote} key={m.id} onClick={() => jump(m.id)}>
            <Pin size={14} /> {m.text}
          </button>
        ))}
      <div className={s.feed} ref={feed} role="log" aria-label="Messages">
        {!messages.length && (
          <p className="muted">
            Start the conversation or put a question to a vote.
          </p>
        )}
        {messages.map((m) => {
          const parent = messages.find((row) => row.id === m.reply);
          const reactions = m.reactions || {};
          const votes = m.votes || {};
          const react = (emoji: string) => {
            const next = { ...reactions };
            if (next[me.id] === emoji) delete next[me.id];
            else next[me.id] = emoji;
            patch(m, { reactions: next });
            setMenu("");
          };
          return (
            <article
              key={m.id}
              id={"chat-" + m.id}
              tabIndex={-1}
              className={m.author === me.id ? s.mine : s.other}
            >
              <div className={s.meta}>
                <strong>{name(m.author)}</strong>{" "}
                <time>
                  {new Date(m.time).toLocaleString("en-IN", {
                    day: "numeric",
                    month: "short",
                    hour: "numeric",
                    minute: "2-digit",
                  })}
                </time>
              </div>
              <div className={s.bubble}>
                {parent && (
                  <button className={s.quote} onClick={() => jump(parent.id)}>
                    {name(parent.author)} · {parent.text}
                  </button>
                )}
                <div>{m.text}</div>
                {m.options?.map((option, i) => {
                  const total = Object.values(votes).filter(
                    (v) => v === i,
                  ).length;
                  return (
                    <button
                      className={s.option}
                      key={i}
                      aria-pressed={votes[me.id] === i}
                      onClick={() =>
                        patch(m, { votes: { ...votes, [me.id]: i } })
                      }
                    >
                      <span>{option}</span>
                      <b>{total}</b>
                    </button>
                  );
                })}
                {m.options && (
                  <small>{Object.keys(votes).length} voted · Choose one</small>
                )}
              </div>
              <div className={s.actions}>
                {Array.from(new Set(Object.values(reactions))).map((emoji) => (
                  <button
                    key={emoji}
                    aria-pressed={reactions[me.id] === emoji}
                    onClick={() => react(emoji)}
                  >
                    {emoji}{" "}
                    {Object.values(reactions).filter((x) => x === emoji).length}
                  </button>
                ))}
                <button
                  aria-label="React"
                  title="React"
                  onClick={() => setMenu(menu === m.id ? "" : m.id)}
                >
                  <SmilePlus size={16} />
                </button>
                <button
                  title="Reply"
                  onClick={() => {
                    setReply(m);
                    input.current?.focus();
                  }}
                >
                  <Reply size={15} />
                  Reply
                </button>
                <button
                  aria-pressed={!!m.pinned}
                  onClick={() => patch(m, { pinned: !m.pinned })}
                >
                  <Pin size={14} />
                  {m.pinned ? "Unpin" : "Pin"}
                </button>
                <button
                  onClick={() => {
                    setSave(m);
                    setStatus("");
                  }}
                >
                  <Plus size={14} />
                  Add to plan
                </button>
                <button
                  onClick={() => {
                    const amount =
                      m.text
                        .match(
                          /(?:₹|INR|Rs[.]?)\s*([0-9,]+(?:\.\d{1,2})?)/i,
                        )?.[1]
                        ?.replaceAll(",", "") || "";
                    sessionStorage.setItem(
                      "ula-expense:" + trip.id,
                      JSON.stringify({ title: m.text.slice(0, 100), amount }),
                    );
                    go("Expense");
                  }}
                >
                  Draft expense
                </button>
              </div>
              {menu === m.id && (
                <div className={s.actions}>
                  {["👍", "❤️", "😂", "🎉", "👀"].map((e) => (
                    <button key={e} onClick={() => react(e)}>
                      {e}
                    </button>
                  ))}
                </div>
              )}
            </article>
          );
        })}
      </div>
      <div role="status" hidden={!status}>
        {status}
      </div>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          if (!draft.trim()) return;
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
          update({
            messages: [
              ...messages,
              {
                id: uid(),
                time: new Date().toISOString(),
                author: me.id,
                text: draft.trim(),
                ...(reply && { reply: reply.id }),
                ...(poll && { options, votes: {} }),
              },
            ],
          });
          setDraft("");
          setReply(undefined);
          setPoll(false);
          setCount(2);
          setStatus("");
          setMenu("");
          input.current?.focus();
        }}
      >
        {reply && (
          <button
            type="button"
            className={s.quote}
            onClick={() => setReply(undefined)}
          >
            <X size={14} /> Replying to {name(reply.author)} · {reply.text}
          </button>
        )}
        <div className={s.compose}>
          <button
            type="button"
            aria-pressed={poll}
            onClick={() => {
              setPoll(!poll);
              setCount(2);
              setStatus("");
              input.current?.focus();
            }}
          >
            <ChartColumn size={17} />
            {poll ? "Cancel" : "Poll"}
          </button>
          <input
            ref={input}
            required
            maxLength={6000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            aria-label={poll ? "Question" : "Message"}
            placeholder={poll ? "Ask a question" : "Write a message…"}
          />
          <button
            className="primary"
            aria-label={poll ? "Send poll" : "Send message"}
            disabled={!draft.trim()}
          >
            <Send size={17} />
          </button>
        </div>
        {poll && (
          <>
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
              <button type="button" onClick={() => setCount(count + 1)}>
                Add option
              </button>
            )}
          </>
        )}
      </form>
      <dialog
        className={s.dialog}
        ref={dialog}
        onCancel={() => setSave(undefined)}
      >
        {save && (
          <form
            className="stack"
            onSubmit={(e) => {
              e.preventDefault();
              const data = new FormData(e.currentTarget);
              const read = (key: string) => String(data.get(key) || "").trim();
              const base = { id: uid(), title: read("title") };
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
