"use client";
import { useState, useEffect } from "react";
import PublicShell from "../PublicShell";
import s from "./ideas.module.css";
type Item = {
  id: string;
  name: string;
  text: string;
  host?: boolean;
  handle?: string;
  canRemove: boolean;
  reported: boolean;
  reports?: number;
};
type Post = Item & {
  created: number;
  place: string;
  count: number;
  interested: boolean;
  replies: Item[];
};
type Data = {
  user?: { id: string; name: string; handle?: string; unread?: number };
  posts: Post[];
};
export default function Board({
  trip,
  story = false,
}: {
  trip?: string;
  story?: boolean;
}) {
  const [data, set] = useState<Data>();
  const [error, warn] = useState("");
  const [busy, lock] = useState(false);
  const [question, ask] = useState(false);
  useEffect(
    () => ask(new URLSearchParams(location.search).get("question") === "1"),
    [],
  );
  const [query, search] = useState("");
  const url =
    "/api/ideas" + (trip ? "?trip=" + trip + (story ? "&kind=story" : "") : "");
  const login =
    "/login?returnTo=" +
    encodeURIComponent(
      trip
        ? (story ? "/trips/public/" : "/trips/open/") + trip + "#questions"
        : "/ideas?compose=1",
    );
  useEffect(() => {
    const c = new AbortController();
    fetch(url, { signal: c.signal })
      .then(async (r) => {
        if (!r.ok) throw Error();
        set(await r.json());
      })
      .catch(() => {
        if (!c.signal.aborted)
          warn("Couldn’t load the discussion. Refresh to retry.");
      });
    return () => c.abort();
  }, [url]);
  const user = data?.user;
  async function act(
    action: string,
    p?: Post,
    id?: string,
    form?: HTMLFormElement,
  ) {
    if (!user) {
      location.assign(login);
      return;
    }
    if (busy) return;
    if (action === "remove" && !confirm("Delete this post and any replies?"))
      return;
    lock(true);
    warn("");
    try {
      const create = (action === "create" || action === "host") && p;
      const res = await fetch(
        create
          ? "/api"
          : url +
              (p
                ? (trip ? "&" : "?") + "thread=" + p.created + "-" + p.id
                : ""),
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(
            create
              ? {
                  action: "create",
                  data: {
                    place: create.place,
                    name: create.place + " getaway",
                    start: "",
                    end: "",
                    guests: [],
                  },
                }
              : {
                  action,
                  id,
                  ...(form ? Object.fromEntries(new FormData(form)) : {}),
                },
          ),
        },
      );
      const result = await res.json();
      if (!res.ok) throw Error(result.message || "Unable to save.");
      if (create) {
        try {
          localStorage.setItem("ula-last", result.id);
        } catch {}
        location.assign(
          action === "host"
            ? "/trips?host=" + result.id + "#Members"
            : "/trips#Home",
        );
        return;
      }
      form?.reset();
      if (action === "post") search("");
      const fresh = await fetch(url);
      if (!fresh.ok) throw Error("Saved. Refresh to see the discussion.");
      set(await fresh.json());
    } catch (e) {
      warn(e instanceof Error ? e.message : "Please retry.");
    } finally {
      lock(false);
    }
  }
  function controls(p: Post, c: Item) {
    return (
      <>
        {!!c.reports && <strong>{c.reports} reports</strong>}
        {c.canRemove ? (
          <button disabled={busy} onClick={() => act("remove", p, c.id)}>
            Delete
          </button>
        ) : (
          <button
            disabled={busy || c.reported}
            onClick={() => act("report", p, c.id)}
          >
            {c.reported ? "Reported" : "Report"}
          </button>
        )}
      </>
    );
  }
  const posts = data?.posts.filter((p) =>
    [p.place, p.text].join(" ").toLowerCase().includes(query.toLowerCase()),
  );
  useEffect(() => {
    if (data && location.hash.startsWith("#idea-"))
      document
        .getElementById(location.hash.slice(1))
        ?.scrollIntoView({ block: "center" });
  }, [data]);
  useEffect(() => {
    if (
      !trip &&
      user &&
      new URLSearchParams(location.search).get("compose") === "1"
    )
      document.getElementById("idea-destination")?.focus();
  }, [trip, user?.id]);
  const author = (c: Item) =>
    c.handle ? (
      <a href={"/u/" + c.handle}>
        {c.name} · @{c.handle}
      </a>
    ) : (
      c.name
    );
  const board = (
    <section id="questions" className={s.board}>
      {trip ? (
        <>
          <h2>{story ? "Travelogue discussion" : "Questions for the host"}</h2>
          <p>
            Public discussion. Keep exact dates, meeting points and contact
            details private.
          </p>
        </>
      ) : (
        <>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              flexWrap: "wrap",
            }}
          >
            <a href="/explore">← Explore trips</a>
            {user && (
              <a href="/community">
                Activity{user.unread ? " (" + user.unread + ")" : ""} & profile
              </a>
            )}
          </div>
          <h1>Trip ideas</h1>
          <p>Float a plan, find company and decide the details together.</p>
          {user ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act("post", undefined, undefined, e.currentTarget);
              }}
            >
              <label>
                Destination
                <input
                  id="idea-destination"
                  name="place"
                  placeholder="Varkala, Kerala"
                  maxLength={60}
                  required
                />
              </label>
              <label>
                {question ? "Your travel question" : "Your idea"}
                <textarea
                  name="text"
                  maxLength={320}
                  required
                  placeholder={
                    question
                      ? "What would you like to know?"
                      : "A long weekend in February, ₹4,000 each. Who’s up for surfing?"
                  }
                />
              </label>
              <small>
                Public as {user.name}
                {user.handle ? " · @" + user.handle : ""}. Keep phone numbers
                and exact plans private.
              </small>
              <button className={s.primary} disabled={busy}>
                {question ? "Post question" : "Post idea"}
              </button>
            </form>
          ) : (
            data && (
              <a className={s.primary} href={login}>
                Sign in to share an idea
              </a>
            )
          )}
          <input
            type="search"
            id="discovery-search"
            aria-label="Search ideas"
            placeholder="Search recent ideas"
            value={query}
            onChange={(e) => search(e.target.value)}
          />
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Loading discussion…</p>}
      {posts?.length === 0 && (
        <p>
          {query
            ? "No matching ideas."
            : "No ideas yet. Be the first to suggest a getaway."}
        </p>
      )}
      {posts?.map((p) => (
        <article id={"idea-" + p.id} key={p.id}>
          {!trip && (
            <>
              <small>
                {author(p)} · {new Date(p.created).toLocaleDateString("en-IN")}
              </small>
              <h2>{p.place}</h2>
              <p>{p.text}</p>
              <div>
                <button
                  disabled={busy}
                  aria-pressed={p.interested}
                  onClick={() => act("interest", p)}
                >
                  {p.interested ? "Count me out" : "I’m interested"} · {p.count}{" "}
                  interested
                </button>
                <button disabled={busy} onClick={() => act("create", p)}>
                  Create private trip
                </button>
                <button disabled={busy} onClick={() => act("host", p)}>
                  Draft open trip
                </button>
                {controls(p, p)}
              </div>
              <small>
                Only the destination is copied. Review before publishing or
                inviting anyone.
              </small>
            </>
          )}
          {story && (
            <button
              disabled={busy}
              aria-pressed={p.interested}
              onClick={() => act("interest", p)}
            >
              {p.interested ? "Liked" : "Like"} · {p.count}
            </button>
          )}
          {trip && !story && !p.replies.length && (
            <p>Ask about the pace, transport or shared costs.</p>
          )}
          {p.replies.map((c) => (
            <section key={c.id}>
              <strong>
                {author(c)}
                {c.host ? " · Host" : ""}
              </strong>
              <p>{c.text}</p>
              {controls(p, c)}
            </section>
          ))}
          {user ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void act("reply", p, undefined, e.currentTarget);
              }}
            >
              <label>
                {trip ? "Public question or reply" : "Public reply"}
                <textarea
                  name="text"
                  rows={2}
                  maxLength={320}
                  required
                  placeholder={
                    "Posting as " +
                    user.name +
                    (user.handle ? " · @" + user.handle : "")
                  }
                />
              </label>
              <button disabled={busy}>Post reply</button>
            </form>
          ) : (
            <a href={login}>
              Sign in to {trip && !story ? "ask a question" : "reply"}
            </a>
          )}
        </article>
      ))}
    </section>
  );
  return trip ? (
    board
  ) : (
    <PublicShell directory user={user}>
      {board}
    </PublicShell>
  );
}
