import { NextRequest } from "next/server";
import { hosted, listing } from "@/server/hosting";
import { z } from "zod";
import { identify } from "@/server/accounts";
import { keys, read, save } from "@/server/store";
import { initial, social, socialKey, type Community } from "@/server/social";
const json = (value: unknown, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
const fail = (message: string, status = 400) => json({ message }, status);
const handle = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9_]{2,23}$/);
const tripFields = {
  id: z.string().regex(/^[a-z0-9_-]{1,100}$/i),
  kind: z.enum(["public", "open"]),
};
const input = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("publish"),
    handle,
    name: z.string().trim().min(1).max(60),
    bio: z.string().trim().max(200),
    cover: z.enum(["hills", "coast", "journey", "getaway"]).optional(),
    interests: z.string().trim().max(80).optional(),
  }),
  z.object({
    action: z.enum(["follow", "unfollow", "block", "unblock", "report"]),
    handle,
  }),
  z.object({ action: z.enum(["feature", "unfeature"]), ...tripFields }),
  z.object({ action: z.enum(["hide", "seen"]) }),
]);
const nameKey = (name: string) => "traveller-" + name;
async function resolve(name: string) {
  const ref = await read(nameKey(name));
  const uid = ref?.data.uid;
  if (!uid) return;
  const current = await social(uid);
  if (current.handle !== name) return;
  return { uid, current };
}
export async function GET(req: NextRequest) {
  const { user } = await identify(req);
  const viewer = user ? { id: user.id, name: user.name } : null;
  const mine = user ? await social(user.id) : initial();
  const params = req.nextUrl.searchParams;
  if (params.get("summary") === "1") {
    if (!user) return fail("Sign in to see your activity.", 401);
    return json({
      unread: mine.inbox.filter((item) => item.time > mine.seen).length,
    });
  }
  if (params.has("id")) {
    const result = z.object(tripFields).safeParse(Object.fromEntries(params));
    if (!result.success) return fail("Invalid trip");
    const { id, kind } = result.data;
    const item = await listing(id, kind, user?.id);
    if (!item || mine.blocked.includes(item.uid)) return json({});
    const own = item.uid === user?.id;
    const profile = own ? mine : await social(item.uid);
    if (profile.blocked.includes(user?.id)) return json({});
    const linked =
      profile.handle &&
      profile.hosted?.some((h) => h.id === id && h.kind === kind);
    return json({
      own: own || undefined,
      handle: linked ? profile.handle : undefined,
      canShare: own ? !!profile.handle : undefined,
    });
  }
  const name = req.nextUrl.searchParams.get("handle");
  if (name !== null) {
    const valid = handle.safeParse(name);
    const target = valid.success ? await resolve(valid.data) : undefined;
    if (!target || target.current.blocked.includes(user?.id))
      return fail("Profile unavailable.", 404);
    const blocked = mine.blocked.includes(target.uid);
    const {
      name: display,
      bio,
      handle: slug,
      cover,
      interests,
    } = target.current;
    return json({
      user: viewer,
      trips: blocked ? [] : await hosted(target.uid, target.current, user?.id),
      blocked,
      own: target.uid === user?.id,
      following: mine.following.includes(slug!),
      profile: blocked
        ? { handle: slug }
        : { name: display, bio, handle: slug, cover, interests },
    });
  }
  if (!user) return fail("Sign in to see your community activity.", 401);
  if (params.has("blocked")) {
    const result = z.coerce
      .number()
      .int()
      .nonnegative()
      .safeParse(params.get("blocked"));
    if (!result.success) return fail("Invalid page");
    const offset = result.data;
    const slice = mine.blocked.slice(offset, offset + 12);
    const people = await Promise.all(
      slice.map(async (uid) => (await social(uid)).handle),
    );
    const next = offset + slice.length;
    return json({
      handles: people.filter(Boolean),
      next: next < mine.blocked.length ? next : null,
    });
  }
  if (params.has("following")) {
    const offset = z.coerce
      .number()
      .int()
      .min(0)
      .max(250)
      .safeParse(params.get("following"));
    if (!offset.success) return fail("Invalid page");
    const names = mine.following.slice(offset.data, offset.data + 6);
    const pages = await Promise.all(
      names.map(async (handle) => {
        const target = await resolve(handle);
        if (
          !target ||
          mine.blocked.includes(target.uid) ||
          target.current.blocked.includes(user.id)
        )
          return [];
        return hosted(target.uid, target.current, user.id, true);
      }),
    );
    const next = offset.data + names.length;
    return json({
      trips: pages.flat().sort((a, b) => b.shared - a.shared),
      next: next < mine.following.length ? next : null,
    });
  }
  const inbox = mine.inbox.map(({ kind, thread, time }) => ({
    kind,
    thread,
    time,
  }));
  if (params.has("inbox")) return json({ inbox, seen: mine.seen });
  const reports = user.staff
    ? (await keys("profile-report-")).map((k) => k.slice(15))
    : [];
  const active = await hosted(user.id, mine, user.id);
  return json({
    user: viewer,
    reserved: mine.handle ?? (await read("alias-" + user.id))?.data.handle,
    profile: {
      name: mine.name,
      bio: mine.bio,
      handle: mine.handle,
      cover: mine.cover,
      interests: mine.interests,
    },
    inbox,
    featured: mine.hosted?.map(
      (t) => active.find((a) => a.id === t.id && a.kind === t.kind) ?? t,
    ),
    seen: mine.seen,
    following: mine.following,
    reports,
  });
}
export async function POST(req: NextRequest) {
  if (
    req.headers.get("content-type") !== "application/json" ||
    req.headers.get("sec-fetch-site") === "cross-site"
  )
    return fail("Same-site requests only", 403);
  const { user } = await identify(req);
  if (!user) return fail("Sign in to continue.", 401);
  const result = input.safeParse(await req.json().catch(() => null));
  if (!result.success)
    return fail("Check your handle and public profile fields.");
  const data = result.data;
  const key = socialKey(user.id);
  const row = await read(key);
  const mine: Community = row?.data ?? initial();
  if (data.action === "publish") {
    const claimKey = "alias-" + user.id;
    const reserved = await read(claimKey);
    if (reserved?.data.handle && reserved.data.handle !== data.handle)
      return fail("Use your existing public handle to republish.");

    const ref = nameKey(data.handle);
    const owner = await read(ref);
    if (
      owner ? owner.data.uid !== user.id : !(await save(ref, { uid: user.id }))
    )
      return fail("This handle is unavailable.", 409);
    if (!reserved && !(await save(claimKey, { handle: data.handle })))
      return fail("Refresh to check your handle.", 409);
    Object.assign(mine, {
      name: data.name,
      handle: data.handle,
      bio: data.bio,
      cover: data.cover ?? mine.cover,
      interests: data.interests ?? mine.interests,
    });
  } else if (data.action === "hide") {
    delete mine.handle;
    delete mine.name;
    delete mine.bio;
    delete mine.cover;
    delete mine.interests;
    delete mine.hosted;
  } else if (data.action === "feature" || data.action === "unfeature") {
    const rest = (mine.hosted ?? []).filter(
      (h) => h.id !== data.id || h.kind !== data.kind,
    );
    if (data.action === "feature") {
      if (
        !mine.handle ||
        (await listing(data.id, data.kind, user.id))?.uid !== user.id
      )
        return fail(
          "Only the current host with a public profile can link this trip.",
          403,
        );
      if (rest.length >= 8)
        return fail(
          "Remove a featured trip first. You can feature up to eight trips.",
        );
      rest.unshift({ id: data.id, kind: data.kind, shared: Date.now() });
    }
    mine.hosted = rest;
  } else if (data.action === "seen") {
    mine.seen = Date.now();
  } else if ("handle" in data) {
    const name = data.handle;
    if (data.action === "unfollow")
      mine.following = mine.following.filter((h) => h !== name);
    else {
      const target = await resolve(name);
      if (!target || target.uid === user.id)
        return fail("Profile unavailable.", 404);
      if (data.action === "unblock")
        mine.blocked = mine.blocked.filter((id) => id !== target.uid);
      else if (data.action === "follow") {
        if (
          target.current.blocked.includes(user.id) ||
          mine.blocked.includes(target.uid)
        )
          return fail("Profile unavailable.", 404);
        if (mine.following.length >= 250)
          return fail("Following limit reached.");
        mine.following = [...new Set([...mine.following, name])];
      } else {
        if (data.action === "report") {
          const report = "profile-report-" + name;
          await save(report, { time: Date.now() });
        }
        mine.blocked = [...new Set([...mine.blocked, target.uid])];
        mine.following = mine.following.filter((h) => h !== name);
        mine.inbox = mine.inbox.filter((a) => a.by !== target.uid);
      }
    }
  }
  return (await save(key, mine, row?.etag))
    ? json({ ok: true })
    : fail("Activity changed. Refresh and retry.", 409);
}
