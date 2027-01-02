import { social, initial, notify, type Community } from "../social";
import { NextRequest } from "next/server";
import { z } from "zod";
import { identify } from "../accounts";
import { keys, read, save } from "../store";
import { publicVisible } from "../safety";
import type { Thread, Contribution } from "../discussions";
const json = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (message: string, status = 400) => json({ message }, status);
const conflict = () =>
  fail("The conversation changed. Refresh and try again.", 409);
const uuid = z.uuid();
const text = z.string().trim().min(1).max(320);
const schema = z.object({
  action: z.enum(["post", "reply", "interest", "remove", "report"]),
  id: uuid.optional(),
  place: text.max(60).optional(),
  text: text.optional(),
});
async function handle(req: NextRequest) {
  const { user } = await identify(req);
  const uid: string | undefined = user?.id;
  const trip = req.nextUrl.searchParams.get("trip");
  const story = !!trip && req.nextUrl.searchParams.get("kind") === "story";
  const mine = uid ? await social(uid) : initial();
  let leader: string | undefined;
  let host = false;
  if (trip !== null) {
    if (!uuid.safeParse(trip).success) return fail("Invalid trip");
    const record = (await read("trip-" + trip))?.data;
    if (
      !record?.trip?.[story ? "story" : "open"] ||
      !publicVisible(record, uid)
    )
      return fail("Listing unavailable", 404);
    const lead = record.trip.members.find(
      (m: { role: string }) => m.role === "Leader",
    );
    if (lead)
      leader = Object.keys(record.users).find(
        (id) => record.users[id] === lead.id,
      );
    host =
      !!uid &&
      record.trip.members.some(
        (m: { id: string; role: string }) =>
          m.id === record.users[uid] && m.role === "Leader",
      );
  }
  const keyFor = (id: string) =>
    story
      ? "discussion-story-" + trip
      : trip
        ? "discussion-trip-" + trip
        : "discussion-idea-" + id;
  const empty: Thread = {
    id: trip || "",
    author: "",
    name: "",
    place: "",
    text: "",
    flags: [],
    interested: [],
    replies: [],
    created: 0,
  };
  if (req.method === "GET") {
    const profiles = new Map<string, Community>();
    const visible = (c: Contribution) =>
      !mine.blocked.includes(c.author) &&
      !(uid && profiles.get(c.author)?.blocked.includes(uid));
    const present = (c: Contribution) => ({
      id: c.id,
      name: c.name,
      handle:
        profiles.get(c.author)?.handle === c.handle ? c.handle : undefined,
      text: c.text,
      host: c.host,
      canRemove: !!uid && (uid === c.author || user?.staff),
      reported: !!uid && c.flags.includes(uid),
      reports: user?.staff ? c.flags.length : undefined,
    });
    const posts = [];
    const ids = trip
      ? [keyFor(trip)]
      : (await keys("discussion-idea-")).sort().reverse();
    for (let i = 0; i < ids.length && posts.length < 30; i += 6) {
      for (const row of await Promise.all(ids.slice(i, i + 6).map(read))) {
        const t: Thread = row?.data ?? empty;
        if (!t.id) continue;
        const authors = new Set(
          [t, ...t.replies]
            .filter(
              (c) => c.author && (uid || c.handle) && !profiles.has(c.author),
            )
            .map((c) => c.author),
        );
        await Promise.all(
          [...authors].map(async (author) =>
            profiles.set(author, await social(author)),
          ),
        );
        if (!visible(t)) continue;
        posts.push({
          ...present(t),
          place: t.place,
          created: t.created,
          count: t.interested.length,
          interested: !!uid && t.interested.includes(uid),
          replies: t.replies.filter(visible).map(present),
        });
      }
    }
    return json({
      user: user
        ? {
            id: uid,
            name: user.name,
            handle: mine.handle,
            unread: mine.inbox.filter((a) => a.time > mine.seen).length,
          }
        : null,
      posts: posts.slice(0, 30),
    });
  }
  if (!uid) return fail("Sign in to contribute.", 401);
  const ct = (req.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  if (ct !== "application/json" || req.headers.get("sec-fetch-site") === "cross-site")
    return fail("Same-site requests only", 403);
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return fail("Check your message and try again.");
  const { action, id, text: message, place } = parsed.data;
  const entry: Contribution = {
    id: crypto.randomUUID(),
    author: uid,
    handle: mine.handle,
    name: user.name,
    text: message || "",
    flags: [],
    host,
  };
  if (action === "post" || action === "reply") {
    if (!message) return fail("Write a message first.");
    const key = "social-limit-" + uid;
    const prior = await read(key);
    const times: number[] = (prior?.data.times || []).filter(
      (time: number) => time > Date.now() - 600000,
    );
    if (
      times.length >= 12 ||
      !(await save(key, { times: [...times, Date.now()] }, prior?.etag))
    )
      return fail("Please wait before posting again.", 429);
  }
  if (action === "post") {
    if (trip || !place) return fail("Add a destination.");
    const post: Thread = {
      ...entry,
      place,
      created: Date.now(),
      interested: [],
      replies: [],
    };
    return (await save(keyFor(post.created + "-" + post.id), post))
      ? json({ ok: true })
      : conflict();
  }
  const thread = req.nextUrl.searchParams.get("thread");
  if (!thread || (!/^\d{13}-[a-f0-9-]{36}$/.test(thread) && !trip))
    return fail("Choose a discussion.");
  const key = keyFor(thread);
  const row = await read(key);
  const post: Thread = row?.data ?? empty;
  if (!post.id) return fail("Discussion unavailable", 404);
  const recipient = trip ? leader : post.author;
  if (
    recipient &&
    (action === "reply" || action === "interest") &&
    (mine.blocked.includes(recipient) ||
      (await social(recipient)).blocked.includes(uid))
  )
    return fail("This discussion is unavailable.", 403);
  let updated: Thread | {} = post;
  if (action === "reply") {
    if (post.replies.length >= 60) return fail("This conversation is full.");
    post.replies.push(entry);
  } else if (action === "interest" && (!trip || story)) {
    post.interested = post.interested.includes(uid)
      ? post.interested.filter((v) => v !== uid)
      : [...post.interested, uid];
  } else {
    const item =
      post.id === id && !trip ? post : post.replies.find((r) => r.id === id);
    if (!item) return fail("Choose a message.");
    if (action === "remove" && (item.author === uid || user.staff)) {
      if (item === post) updated = {};
      else post.replies = post.replies.filter((c) => c.id !== id);
    } else if (action === "report") {
      if (!item.flags.includes(uid)) item.flags.push(uid);
    } else return fail("Action unavailable.", 403);
  }
  if (!(await save(key, updated, row?.etag))) return conflict();
  if (
    recipient &&
    (action === "reply" ||
      (action === "interest" && post.interested.includes(uid)))
  ) {
    await notify(recipient, {
      kind: story ? "story" : trip ? "question" : action,
      thread: trip || post.id,
      time: Date.now(),
      by: uid,
    }).catch(() => console.warn("Could not deliver community activity"));
  }
  return json({ ok: true });
}
export { handle as GET, handle as POST };
