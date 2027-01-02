import { useEffect, useState, useRef } from "react";
import { ChevronLeft, Send, Search } from "lucide-react";
import type { Shared } from "./contracts";
import { coverFor } from "./cover";
import styles from "./inbox.module.css";
type Contact = { name: string; handle: string };
type Message = { id: string; mine: boolean; time: number; text: string };
function Conversation({
  contact,
  close,
}: {
  contact: Contact;
  close: () => void;
}) {
  const [messages, set] = useState<Message[]>([]),
    [draft, write] = useState(""),
    [busy, lock] = useState(false),
    [notice, warn] = useState(""),
    [reload, refresh] = useState(0);
  const list = useRef<HTMLDivElement>(null),
    key = useRef("");
  useEffect(() => {
    const c = new AbortController();
    let running = false;
    async function update() {
      if (document.hidden || running) return;
      running = true;
      try {
        const res = await fetch(
          "/api/direct?handle=" + encodeURIComponent(contact.handle),
          { signal: c.signal },
        );
        if (!res.ok) {
          set([]);
          warn(
            "Conversation unavailable. Check that you still follow each other.",
          );
          return;
        }
        const data = await res.json();
        set(data.messages);
      } catch {
        if (!c.signal.aborted)
          warn("Could not refresh. Check your connection.");
      } finally {
        running = false;
      }
    }
    void update();
    const timer = setInterval(update, 8000);
    return () => {
      clearInterval(timer);
      c.abort();
    };
  }, [contact.handle, reload]);
  useEffect(() => {
    if (list.current) list.current.scrollTop = list.current.scrollHeight;
  }, [messages.at(-1)?.id]);
  return (
    <section className={styles.panel}>
      <button onClick={close}>
        <ChevronLeft size={18} /> {contact.name}
      </button>
      <div
        ref={list}
        role="log"
        aria-label="Conversation"
        className={styles.log}
      >
        {messages.map((m) => (
          <p key={m.id} className={m.mine ? styles.mine : ""}>
            {m.text}
            <small>
              {m.mine ? "You" : contact.name} ·{" "}
              {new Date(m.time).toLocaleString()}
            </small>
          </p>
        ))}
      </div>
      <p role="status">{notice}</p>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !draft.trim()) return;
          lock(true);
          warn("");
          key.current ||= crypto.randomUUID();
          try {
            const res = await fetch("/api/direct", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                handle: contact.handle,
                id: key.current,
                text: draft,
              }),
            });
            if (!res.ok) {
              warn(
                res.status === 429
                  ? "Please wait a minute before sending."
                  : "Message not sent. Check the connection and try again.",
              );
              return;
            }
            key.current = "";
            write("");
            refresh((n) => n + 1);
          } catch {
            warn("Unable to confirm delivery. Retry when connected.");
          } finally {
            lock(false);
          }
        }}
      >
        <input
          aria-label="Direct message"
          placeholder="Message"
          maxLength={1000}
          value={draft}
          disabled={busy}
          onChange={(e) => {
            write(e.target.value);
            key.current = "";
          }}
        />
        <button
          aria-label="Send direct message"
          disabled={busy || !draft.trim()}
        >
          <Send size={19} />
        </button>
      </form>
    </section>
  );
}
export default function Inbox({ session }: Shared) {
  const [personal, change] = useState(true),
    [contacts, set] = useState<Contact[]>([]),
    [focus, open] = useState<Contact>(),
    [query, search] = useState(""),
    [next, more] = useState<number | null>(0),
    [status, show] = useState("");
  async function load(offset: number) {
    show("Loading…");
    try {
      const res = await fetch("/api/direct?offset=" + offset);
      if (!res.ok) throw Error();
      const data = await res.json();
      set((old) => (offset ? [...old, ...data.contacts] : data.contacts));
      more(data.next);
      show("");
    } catch {
      show("Unable to load contacts.");
    }
  }
  useEffect(() => {
    void load(0);
  }, []);
  const match = (text: string) =>
    text.toLowerCase().includes(query.trim().toLowerCase());
  const trips = session.trips
    .filter((t) => match(t.name + " " + t.place))
    .sort((a, b) =>
      String(b.messages.at(-1)?.time ?? "").localeCompare(
        String(a.messages.at(-1)?.time ?? ""),
      ),
    );
  const people = contacts.filter((c) => match(c.name + " " + c.handle));
  if (focus)
    return <Conversation contact={focus} close={() => open(undefined)} />;
  return (
    <section className={styles.panel}>
      <div className={styles.tabs}>
        {["Personal", "Trip groups"].map((t, j) => (
          <button
            key={t}
            aria-pressed={personal === !j}
            onClick={() => {
              change(!j);
              search("");
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <label>
        <Search size={19} />
        <input
          type="search"
          placeholder={personal ? "Search contacts" : "Search trips"}
          aria-label="Search conversations"
          value={query}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      {personal ? (
        <>
          <p>
            Message travellers who follow you back. Each person’s latest 500
            sent messages are retained across chats.
          </p>
          {people.map((c) => (
            <button
              className={styles.entry}
              key={c.handle}
              onClick={() => open(c)}
            >
              <span className="face">{c.name[0]}</span>
              <span>
                {c.name}
                <small>@{c.handle}</small>
              </span>
            </button>
          ))}
          {status ? (
            <p role="status">{status}</p>
          ) : (
            !people.length && (
              <p>
                No matching mutual follows.{" "}
                <a href="/community">Manage your public profile</a>
              </p>
            )
          )}
          {next !== null && status !== "Loading…" && (
            <button onClick={() => load(next)}>
              {status ? "Retry" : "Load more contacts"}
            </button>
          )}
        </>
      ) : (
        <>
          {trips.map((t) => (
            <a
              key={t.id}
              className={styles.entry}
              href={"/trips/" + encodeURIComponent(t.id) + "/chat"}
            >
              <img src={coverFor(t.place)} alt="" />
              <span>
                {t.name}
                <small>
                  {t.messages.at(-1)?.text || t.place || "Start a conversation"}
                </small>
              </span>
            </a>
          ))}
          {!trips.length && (
            <p>
              No matching groups. <a href="/trips">View my trips</a>
            </p>
          )}
        </>
      )}
    </section>
  );
}
