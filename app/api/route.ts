import { NextRequest, NextResponse } from "next/server";
import { createHash, randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
import { apply, check } from "../access";
import { keys, read, save } from "./store";
import type { Member, Trip } from "../model";
const derive = promisify(scrypt);
const token = () => randomBytes(6).toString("hex").toUpperCase();
const hash = (s: string) => createHash("sha256").update(s).digest("hex");
const name = z.string().trim().min(1).max(80);
const guest = (s: string): Member => ({
  id: crypto.randomUUID(),
  name: name.parse(s),
  role: "Guest",
});
const error = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });
type RecordTrip = {
  trip: Trip;
  users: Record<string, string>;
  pending: Record<string, string>;
};
const conflict = () => error("This trip changed. Refresh and try again.", 409);
async function identify(req: NextRequest) {
  const sid = req.cookies.get("ula")?.value;
  const session = sid ? await read("session-" + hash(sid)) : null;
  const user = session?.data?.expiry > Date.now() ? session?.data.user : null;

  return { sid, session, user };
}
function photoURL(t: Trip, id: string) {
  return "/api?trip=" + t.id + "&photo=" + encodeURIComponent(id);
}
// Keep private images out of sync responses. Re-evaluate membership and publication on every read.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tripId = z.uuid().safeParse(params.get("trip"));
  if (!tripId.success) return new Response(null, { status: 404 });
  const record = await read("trip-" + tripId.data);
  if (!record) return new Response(null, { status: 404 });
  const { trip, users } = record.data as RecordTrip;
  const { user } = await identify(req);
  const photo = trip.photos.find((p) => p.id === params.get("photo"));
  if (
    !photo ||
    !(
      (user && users[user.id]) ||
      (photo.consent && trip.story?.photoIds.includes(photo.id))
    )
  )
    return new Response(null, { status: 404 });
  return new Response(
    new Uint8Array(Buffer.from(photo.src.split(",")[1], "base64")),
    {
      headers: {
        "Content-Type": "image/jpeg",
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, no-store",
      },
    },
  );
}
export async function POST(req: NextRequest) {
  try {
    if (
      req.headers.get("content-type") !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return error("Same-site requests only", 403);
    const { action, data: d = {} } = await req.json();
    const { sid, session, user } = await identify(req);
    if (action === "login" || action === "register") {
      const email = z
        .string()
        .trim()
        .email()
        .max(254)
        .parse(d.email)
        .toLowerCase();
      const password = z.string().min(10).max(128).parse(d.password);
      const key = "account-" + hash(email),
        account = (await read(key))?.data;
      const salt = account?.salt || randomBytes(16).toString("hex");
      const digest = (await derive(password, salt, 64)) as Buffer;
      let profile = account?.profile;
      if (action === "register") {
        check(d.adult === true);
        profile = { name: name.parse(d.name), id: crypto.randomUUID() };
        if (
          !(await save(key, { salt, profile, digest: digest.toString("hex") }))
        )
          return error("Unable to register. Try signing in.");
      } else if (
        !account ||
        !timingSafeEqual(Buffer.from(account.digest, "hex"), digest)
      )
        return error("Check your email and password.");
      const value = randomBytes(32).toString("hex"),
        ttl = 2592000;
      check(
        await save("session-" + hash(value), {
          user: profile,
          expiry: Date.now() + ttl * 1000,
        }),
      );
      const res = NextResponse.json({});
      res.cookies.set("ula", value, {
        httpOnly: true,
        path: "/",
        secure: req.nextUrl.protocol === "https:",
        sameSite: "lax",
        maxAge: ttl,
      });
      return res;
    }
    if (action === "logout") {
      if (sid && session)
        await save("session-" + hash(sid), { expiry: 0 }, session.etag);
      const res = NextResponse.json({});
      res.cookies.delete("ula");
      return res;
    }
    if (action === "load") {
      const trips: Trip[] = [],
        listings = [];
      for (const k of await keys("trip-")) {
        const record = await read(k);
        if (!record) continue;
        const { trip: t, users } = record.data as RecordTrip;
        const me = user && t.members.find((m) => m.id === users[user.id]);
        if (me)
          trips.push({
            ...t,
            self: me.id,
            photos: t.photos.map((p) => ({ ...p, src: photoURL(t, p.id) })),
            ...(me.role === "Member"
              ? { claims: undefined, code: undefined, requests: [] }
              : {}),
          } as Trip);
        if (t.open || t.story) {
          const s = t.story;
          listings.push({
            pending:
              !!user && Object.values(record.data.pending).includes(user.id),
            id: t.id,
            place: t.place,
            open: t.open,
            story: s
              ? {
                  title: s.title,
                  text: s.text,
                  plan: s.plan,
                  cost: s.cost,
                  photos: t.photos
                    .filter((p) => p.consent && s.photoIds.includes(p.id))
                    .map((p) => photoURL(t, p.id)),
                }
              : undefined,
          });
        }
      }
      return NextResponse.json(
        { trips, user, listings },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (!user) return error("Sign in to continue.", 401);
    const newMember = (role: Member["role"]): Member => ({
      id: crypto.randomUUID(),
      name: user.name,
      role,
    });
    if (action === "create") {
      const v = z
        .object({
          name,
          place: name,
          start: z.iso.date(),
          end: z.iso.date(),
          guests: z.array(name).max(80),
        })
        .parse(d);
      check(
        v.end >= v.start &&
          Date.parse(v.end) - Date.parse(v.start) <= 365 * 86400000,
      );
      const leader = newMember("Leader");
      const t: Trip = {
        id: crypto.randomUUID(),
        name: v.name,
        place: v.place,
        start: v.start,
        end: v.end,
        stage: "Planning",
        revision: 1,
        code: token(),
        members: [leader, ...v.guests.map(guest)],
        expenses: [],
        payments: [],
        budget: null,
        stops: [],
        items: [],
        notes: [],
        messages: [],
        photos: [],
        requests: [],
      };
      if (d.source) {
        const s = (await read("trip-" + z.uuid().parse(d.source)))?.data.trip
          .story;
        check(s);
        t.stops = s.plan.map((p: any) => ({
          ...p,
          id: crypto.randomUUID(),
          place: "",
          type: "Activity",
          time: "09:00",
        }));
        if (s.cost)
          t.budget = {
            amount: s.cost * t.members.length,
            version: 1,
            by: leader.id,
            votes: {},
          };
      }
      check(
        await save("trip-" + t.id, {
          trip: t,
          users: { [user.id]: leader.id },
          pending: {},
        }),
      );
      return NextResponse.json({ id: t.id });
    }
    let key = action === "join" ? "" : "trip-" + z.uuid().parse(d.id),
      code = "";
    if (action === "join") {
      code = name.parse(d.code).toUpperCase();
      key = "";
      for (const k of await keys("trip-")) {
        const trip = (await read(k))?.data?.trip;
        if (
          trip &&
          (trip.code === code ||
            Object.values(trip.claims || {}).includes(code))
        ) {
          key = k;
          break;
        }
      }
      if (!key) return error("Invite not found or already used.");
    }
    const current = await read(key);
    check(key.startsWith("trip-") && current);
    const r: RecordTrip = current.data,
      t = r.trip;
    const m = t.members.find((x) => x.id === r.users[user.id]);
    if (action === "join") {
      if (m) return NextResponse.json({ id: t.id });
      const target = t.members.find(
        (x) => t.claims?.[x.id] === code && x.role === "Guest",
      );
      if (target) {
        target.role = "Member";
        delete t.claims![target.id];
      } else {
        check(code === t.code);
        t.members.push(newMember("Member"));
      }
      r.users[user.id] = target?.id || t.members.at(-1)!.id;
      t.requests = t.requests.filter((x) => {
        if (r.pending[x.id] !== user.id) return true;
        delete r.pending[x.id];
        return false;
      });
    } else if (action === "request") {
      check(
        !m &&
          t.open &&
          t.open.seats > 0 &&
          !Object.values(r.pending).includes(user.id),
      );
      const id = crypto.randomUUID();
      t.requests.push({ id, name: user.name, text: name.parse(d.text) });
      r.pending[id] = user.id;
    } else {
      if (!m) return error("Members only", 403);
      if (t.revision !== d.revision) return conflict();
      if (action === "update") {
        if (Array.isArray(d.patch?.photos))
          for (const p of d.patch.photos) {
            if (p.src === photoURL(t, p.id))
              p.src = t.photos.find((old) => old.id === p.id)?.src;
          }
        r.trip = apply(t, m, d.patch);
      } else {
        check(m.role === "Leader" || m.role === "Co-leader");
        if (action === "invite") {
          check(t.members.some((x) => x.id === d.guest && x.role === "Guest"));
          t.claims = { ...t.claims, [d.guest]: token() };
        } else if (action === "guest") t.members.push(guest(d.name));
        else if (action === "decide") {
          const uid = r.pending[z.uuid().parse(d.request)];
          const requester = t.requests.find((x) => x.id === d.request);
          check(uid && requester);
          if (z.boolean().parse(d.accept)) {
            check(t.open?.seats > 0 && !r.users[uid]);
            const member = { ...newMember("Member"), name: requester.name };
            r.users[uid] = member.id;
            t.members.push(member);
            if (--t.open.seats === 0) t.open = null;
          }
          delete r.pending[d.request];
          t.requests = t.requests.filter((x) => x.id !== d.request);
        } else return error("Unknown action");
      }
    }
    r.trip.revision = (t.revision || 0) + 1;
    if (Buffer.byteLength(JSON.stringify(r)) > 4200000)
      return error("Trip storage full. Use smaller photos.");
    if (!(await save(key, r, current.etag))) return conflict();
    return NextResponse.json({ id: t.id });
  } catch (e) {
    if (
      e instanceof z.ZodError ||
      (e instanceof Error && e.message === "Invalid change")
    )
      return error("Check your entries and permissions.");
    return error("Unable to save. Please retry.", 500);
  }
}
