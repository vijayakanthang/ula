import { indexMember, memberTrips, inviteKey } from "./lookups";
import { identityProviders } from "./providers";
import { publish, projection } from "./publication";
import { notifyChat } from "./pushService";
import { after } from "next/server";
import { stage, attachPhotos, photoBytes, removePhotos, sweep } from "./media";
import {
  safetyAction,
  publicVisible,
  collectListing,
  type Safety,
} from "./safety";
import type { Session, Listing } from "../contracts";
import { membership, validInvite, inviteLifetime } from "../membership";
import { memberView, photoURL } from "./view";
import { NextRequest, NextResponse } from "next/server";
import { randomBytes } from "node:crypto";
import { accounts, identify } from "./accounts";
import { z } from "zod";
import { apply, check } from "../access";
import { keys, read, save } from "./store";
import type { Member, Trip } from "../model";

const token = () => randomBytes(6).toString("hex").toUpperCase();

const name = z.string().trim().min(1).max(80);
const guest = (s: string): Member => ({
  id: crypto.randomUUID(),
  name: name.parse(s),
  role: "Guest",
});
const error = (message: string, status = 400) =>
  NextResponse.json({ message }, { status });
type RecordTrip = {
  safety?: Safety;
  published_trips?: Listing;
  clones?: number;
  trip: Trip;
  users: Record<string, string>;
  ops?: string[];
  pending: Record<string, string>;
};
const conflict = () => error("This trip changed. Refresh and try again.", 409);
// Keep private images out of sync responses. Re-evaluate membership and publication on every read.
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const tripId = z.uuid().safeParse(params.get("trip"));
  if (!tripId.success) return new Response(null, { status: 404 });
  const record = await read("trip-" + tripId.data);
  if (!record?.data.trip) return new Response(null, { status: 404 });
  const { trip, users } = record.data as RecordTrip;
  const { user } = await identify(req);
  const photo = trip.photos.find((p) => p.id === params.get("photo"));
  if (
    !photo ||
    !(
      (user && users[user.id]) ||
      ((publicVisible(record.data, user?.id) || user?.staff) &&
        photo.consent &&
        trip.story?.photoIds.includes(photo.id))
    )
  )
    return new Response(null, { status: 404 });
  const bytes = await photoBytes(photo.src, params.get("size"));
  if (!bytes) return new Response(null, { status: 404 });
  return new Response(bytes, {
    headers: {
      "Content-Type": "image/jpeg",
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    },
  });
}
export async function POST(req: NextRequest) {
  try {
    if (
      req.headers.get("content-type") !== "application/json" ||
      req.headers.get("sec-fetch-site") === "cross-site"
    )
      return error("Same-site requests only", 403);
    const { action, data: d = {} } = await req.json();
    const identity = await identify(req);
    const { user } = identity;
    if (
      [
        "login",
        "register",
        "recover",
        "logout",
        "recoveryKey",
        "password",
        "revokeSessions",
        "profile",
        "deleteAccount",
      ].includes(action)
    )
      return await accounts(req, action, d, identity);
    if (action === "load") {
      const trips: Trip[] = [],
        listings: Listing[] = [];
      const community: Pick<
        Session,
        "listings" | "blocked" | "reviews" | "withdrawals"
      > = { listings, blocked: [], reviews: [], withdrawals: [] };
      const quick = !!user && d?.membersOnly === true;
      const sources = quick ? await memberTrips(user.id) : await keys("trip-");
      const known = new Set(user && !quick ? await memberTrips(user.id) : []);
      for (const k of sources) {
        const record = await read(k);
        if (!record?.data.trip) continue;
        const { trip: t, users } = record.data as RecordTrip;
        const me = user && t.members.find((m) => m.id === users[user.id]);
        if (me) {
          if (!quick && !known.has(k)) await indexMember(user.id, t.id);
          trips.push(memberView(t, me));
        }
        if (quick) continue;
        collectListing(
          community,
          record.data,
          projection(record.data, user?.id),
          user?.id,
        );
      }
      return NextResponse.json(
        { trips, user, ...community },
        { headers: { "Cache-Control": "private, no-store" } },
      );
    }
    if (action === "preview") {
      const code = z
        .string()
        .regex(/^[a-zA-Z0-9]{12}$/)
        .parse(d.code)
        .toUpperCase();
      const k = await inviteKey(code);
      if (k) {
        const t: Trip = (await read(k))?.data?.trip;
        if (t && validInvite(t, code))
          return NextResponse.json({
            name: t.name,
            leader: t.members.find((m) => m.role === "Leader")?.name,
            start: t.start,
            end: t.end,
            guest: t.members.find((m) => t.claims?.[m.id] === code)?.name,
          });
      }
      return error("Invite not found or expired.");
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
          start: z.union([z.iso.date(), z.literal("")]),
          end: z.union([z.iso.date(), z.literal("")]),
          guests: z.array(name).max(80),
          budgetPaise: z.number().int().positive().max(1e11).optional(),
          planningNote: z.string().trim().max(600).optional(),
        })
        .parse(d);
      check(
        (!v.start && !v.end) ||
          (v.end >= v.start &&
            Date.parse(v.end) - Date.parse(v.start) <= 365 * 86400000),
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
        codeExpires: Date.now() + inviteLifetime,
        members: [leader, ...v.guests.map(guest)],
        expenses: [],
        payments: [],
        budget: v.budgetPaise
          ? { amount: v.budgetPaise, version: 1, by: leader.id, votes: {} }
          : null,
        stops: [],
        items: [],
        notes: v.planningNote
          ? [
              {
                id: crypto.randomUUID(),
                title: "Trip preferences",
                text: v.planningNote,
              },
            ]
          : [],
        messages: [],
        photos: [],
        requests: [],
      };
      if (d.source) {
        const source = (await read("trip-" + z.uuid().parse(d.source)))?.data;
        check(source?.trip && publicVisible(source, user.id));
        const s = projection(source, user.id).story!;
        check(s);
        t.stops = s.plan.map((p: any) => ({
          day: p.day,
          title: p.title,
          id: crypto.randomUUID(),
          place: "",
          type: p.food ? "Food" : "Activity",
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
      await indexMember(user.id, t.id);
      check(
        await save("trip-" + t.id, {
          trip: t,
          users: { [user.id]: leader.id },
          pending: {},
        }),
      );
      if (d.source) {
        // Counting is best effort. Never retry a committed clone on a counter conflict.
        try {
          const key = "trip-" + d.source;
          const original = await read(key);
          if (original?.data.trip?.story)
            await save(
              key,
              { ...original.data, clones: (original.data.clones ?? 0) + 1 },
              original.etag,
            );
        } catch {}
      }
      return NextResponse.json({ id: t.id });
    }
    let key = action === "join" ? "" : "trip-" + z.uuid().parse(d.id),
      code = "";
    if (action === "join") {
      code = name.parse(d.code).toUpperCase();
      key = (await inviteKey(code)) || "";
      if (!key) return error("Invite not found or already used.");
    }
    const current = await read(key);
    check(key.startsWith("trip-") && current?.data.trip);
    const r: RecordTrip = current.data,
      t = r.trip;
    const m = t.members.find((x) => x.id === r.users[user.id]);
    // Only return a committed, member-filtered snapshot on explicit request.
    function result() {
      if (action === "update" && d.returnTrip === true && m)
        return NextResponse.json(
          { id: t.id, trip: memberView(r.trip, m) },
          { headers: { "Cache-Control": "private, no-store" } },
        );
      return NextResponse.json({ id: t.id });
    }
    const safety = safetyAction(r, user.id, action, d);
    if (action === "join") {
      if (!validInvite(t, code))
        return error("This invitation expired or was revoked.");
      if (m) return NextResponse.json({ id: t.id });
      const target = t.members.find(
        (x) => t.claims?.[x.id] === code && x.role === "Guest",
      );
      if (target) {
        target.role = "Member";
        delete t.claims![target.id];
        delete t.claimExpires?.[target.id];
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
      if (
        identityProviders().phone &&
        !identity.account?.data.identities?.phone
      )
        return error("Verify your phone before requesting a seat.", 403);
      check(
        !m &&
          publicVisible(r, user.id) &&
          t.open &&
          t.open.seats > 0 &&
          !Object.values(r.pending).includes(user.id),
      );
      const id = crypto.randomUUID();
      t.requests.push({ id, name: user.name, text: name.parse(d.text) });
      r.pending[id] = user.id;
    } else if (!safety) {
      if (!m) return error("Members only", 403);
      if (d.owner) check(d.owner === user.id);
      const op = d.op ? user.id + ":" + z.uuid().parse(d.op) : null;
      if (action === "stagePhoto") {
        const old = t.photos.find((p) => p.id === d.photo);
        if (old) {
          check(old.author === m.id);
          return NextResponse.json({ src: photoURL(t, old.id) });
        }
        const src = await stage(t, user.id, d.photo, d.src);
        await sweep(t).catch(() => console.warn("Photo cleanup deferred"));
        return NextResponse.json({ src });
      }
      if (op && r.ops?.includes(op)) return result();
      if (op) r.ops = [op, ...(r.ops || [])].slice(0, 128);
      if (t.revision !== d.revision) return conflict();
      if (action === "deleteTrip") {
        check(
          m.role === "Leader" &&
            Object.keys(r.users).length === 1 &&
            !t.open &&
            !t.story,
        );
        if (!(await save(key, { removed: true }, current.etag)))
          return conflict();
        await removePhotos(t).catch(() =>
          console.warn("Trip media cleanup failed"),
        );
        return NextResponse.json({});
      }
      if (action === "update") {
        if (Array.isArray(d.patch?.photos))
          for (const p of d.patch.photos) {
            if (p.src === photoURL(t, p.id))
              p.src = t.photos.find((old) => old.id === p.id)?.src;
          }
        r.trip = apply(t, m, d.patch);
        if (
          d.patch.story !== undefined ||
          d.patch.open !== undefined ||
          (!r.trip.story && !r.trip.open)
        )
          r.published_trips = publish(r.trip);
        if (d.patch.photos) await attachPhotos(t, r.trip, user.id);
      } else if (!membership(r, m, action, d, token)) {
        check(m.role === "Leader" || m.role === "Co-leader");
        if (action === "guest") t.members.push(guest(d.name));
        else if (action === "decide") {
          const uid = r.pending[z.uuid().parse(d.request)];
          const requester = t.requests.find((x) => x.id === d.request);
          check(uid && requester);
          if (z.boolean().parse(d.accept)) {
            check(t.open?.seats > 0 && !r.users[uid]);
            const member = { ...newMember("Member"), name: requester.name };
            await indexMember(uid, t.id);
            r.users[uid] = member.id;
            t.members.push(member);
            if (--t.open.seats === 0) t.open = null;
            if (r.published_trips) r.published_trips.open = t.open ?? undefined;
          }
          delete r.pending[d.request];
          t.requests = t.requests.filter((x) => x.id !== d.request);
        } else return error("Unknown action");
      }
    }
    const section: Record<string, string> = {
      stops: "Plan",
      notes: "Plan",
      items: "Plan",
      expenses: "Money",
      payments: "Money",
      budget: "Money",
      photos: "Memories",
      messages: "Chat",
      stage: "Members",
      story: "Memories",
    };
    const field =
      action === "update" &&
      Object.keys(d.patch || {}).find((k) => Object.hasOwn(section, k));
    if (
      field ||
      [
        "join",
        "guest",
        "transfer",
        "acceptTransfer",
        "leave",
        "remove",
      ].includes(action)
    ) {
      const event = {
        id: crypto.randomUUID(),
        time: new Date().toISOString(),
        page: field ? section[field] : "Members",
        text: field ? m!.name + " updated " + field : "Trip membership changed",
      };
      r.trip.events = [event, ...(t.events || [])].slice(0, 40);
    }
    if (!safety || action === "withdraw")
      r.trip.revision = (t.revision || 0) + 1;
    if (Buffer.byteLength(JSON.stringify(r)) > 4200000)
      return error("Trip storage full. Use smaller photos.");
    if (action === "join") await indexMember(user.id, t.id);
    if (!(await save(key, r, current.etag))) return conflict();
    if (action === "update" && d.patch.messages) {
      const previous = new Set(t.messages.map((m) => m.id));
      if (r.trip.messages.some((m) => !previous.has(m.id)))
        after(() => notifyChat(r.trip.id, user.id));
    }
    if (action === "update" && d.patch.photos)
      await removePhotos(t, r.trip).catch(() =>
        console.warn("Photo cleanup deferred"),
      );
    return result();
  } catch (e) {
    if (
      e instanceof z.ZodError ||
      (e instanceof Error && e.message === "Invalid change")
    )
      return error("Check your entries and permissions.");
    return error("Unable to save. Please retry.", 500);
  }
}
