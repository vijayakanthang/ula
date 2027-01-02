import { z } from "zod";
import type { Trip } from "../src/lib/domain/model";

// Whitelist nested JSON as well as columns. Never spread untrusted source rows
// into SQL inserts, including message metadata, receipts, invites or UPI IDs.
const id = z.string().regex(/^[\w-]{1,80}$/);
const text = z
  .string()
  .refine((v) => !v.includes("\0") && !/data:[^,]*;base64,/i.test(v));
const positive = z.int().positive();
const amounts = z.record(id, z.int().nonnegative());
const date = z.union([z.iso.date(), z.literal("")]);
const expense = z.object({
  id,
  by: id,
  title: text,
  amount: positive,
  category: text,
  date: text,
  mode: z.enum(["Equal", "Exact", "Percent", "Shares"]),
  paid: amounts,
  split: amounts,
  weights: amounts,
  disputedBy: z.array(id).optional(),
  archived: z.boolean().optional(),
});
const source = z.object({
  users: z.record(z.guid(), id),
  trip: z.object({
    id: z.guid(),
    name: text,
    place: text,
    start: date,
    end: date,
    stage: text,
    revision: z.int().nonnegative().default(0),
    members: z.array(
      z.object({
        id,
        name: text,
        role: z.enum(["Leader", "Co-leader", "Member", "Guest"]),
      }),
    ),
    departed: z.array(id).default([]),
    nameConsent: z.record(id, z.boolean()).default({}),
    stops: z.array(
      z.object({
        id,
        day: positive,
        title: text,
        time: text,
        place: text,
        type: text,
        details: text.optional(),
        checkout: text.optional(),
        lat: z.number().optional(),
        lng: z.number().optional(),
        travelMinutes: z.int().optional(),
      }),
    ),
    expenses: z.array(expense),
    personal: z.array(expense).default([]),
    payments: z.array(
      z.object({
        id,
        from: id,
        to: id,
        amount: positive,
        confirmed: z.boolean(),
      }),
    ),
    messages: z.array(
      z.object({
        id,
        author: id,
        time: z.iso.datetime(),
        text,
        photo: id.optional(),
        expense: id.optional(),
        reply: id.optional(),
        pinned: z.boolean().optional(),
        reactions: z.record(id, text).optional(),
        votes: amounts.optional(),
        options: z.array(text).optional(),
      }),
    ),
    photos: z.array(
      z.object({
        id,
        author: id,
        src: z.string(),
        title: text,
        consent: z.boolean(),
      }),
    ),
  }),
});
function check(valid: unknown) {
  if (!valid) throw Error("Invalid staging reference or constraint");
}
function unique(rows: { id: string }[]) {
  check(new Set(rows.map((r) => r.id)).size === rows.length);
}
export function tripRows(record: {
  trip: Trip;
  users: Record<string, string>;
}) {
  const parsed = source.safeParse(record);
  if (!parsed.success) throw Error("Invalid staging trip fields");
  const { trip: t, users } = parsed.data;
  const trip_id = t.id;
  check(!!t.start === !!t.end && t.start <= t.end);
  const members = new Set(t.members.map((m) => m.id));
  const departed = new Set(t.departed);
  const profiles = new Map<string, string>();
  for (const [uid, member] of Object.entries(users)) {
    check(
      members.has(member) && !profiles.has(member) && !departed.has(member),
    );
    profiles.set(member, uid);
  }
  const expenses = [...t.expenses, ...t.personal];
  for (const rows of [
    t.members,
    t.stops,
    expenses,
    t.payments,
    t.messages,
    t.photos,
  ])
    unique(rows);
  check(new Set(t.photos.map((p) => p.src)).size === t.photos.length);
  return {
    trips: [
      {
        id: trip_id,
        name: t.name,
        destination: t.place,
        start_date: t.start || null,
        end_date: t.end || null,
        stage: t.stage,
        revision: t.revision,
      },
    ],
    memberships: t.members.map((m) => {
      const left = departed.has(m.id);
      const profile_id = profiles.get(m.id) ?? null;
      check(!profile_id || m.role !== "Guest");
      return {
        trip_id,
        member_id: m.id,
        profile_id,
        display_name: m.name,
        role: m.role,
        name_consent: !left && t.nameConsent[m.id] === true,
        // Legacy records only identify former members, never a departure time.
        departed_at: left ? "-infinity" : null,
      };
    }),
    itinerary_items: t.stops.map(({ id, day, ...detail }, position) => ({
      trip_id,
      id,
      day_number: day,
      position,
      detail,
    })),
    expenses: expenses.map(
      ({ id, by, amount, title, ...allocation }, index) => {
        check(members.has(by));
        for (const group of [allocation.paid, allocation.split]) {
          check(Object.keys(group).every((k) => members.has(k)));
          check(Object.values(group).reduce((a, b) => a + b, 0) === amount);
        }
        return {
          trip_id,
          id,
          author: by,
          amount_paise: amount,
          personal: index >= t.expenses.length,
          title,
          allocation,
          receipt_key: null,
        };
      },
    ),
    payments: t.payments.map(({ id, from, to, amount, confirmed }) => {
      check(from !== to && members.has(from) && members.has(to));
      return {
        trip_id,
        id,
        payer: from,
        payee: to,
        amount_paise: amount,
        confirmed,
      };
    }),
    messages: t.messages.map(({ id, author, time, ...body }) => {
      check(members.has(author));
      return { trip_id, id, author, body, created_at: time };
    }),
    photos: t.photos.map(({ id, author, src, title, consent }) => {
      check(members.has(author));
      if (
        !src.startsWith("media-" + trip_id + "-") ||
        !/^media-[a-f0-9-]{36}-[0-9]+-[a-f0-9]{64}$/.test(src)
      )
        throw Error("Photo requires a trip-scoped storage key");
      return {
        trip_id,
        id,
        author,
        object_key: src,
        thumb_key: null,
        card_key: null,
        caption: title,
        consent: !departed.has(author) && consent,
      };
    }),
  };
}
export type TripRows = ReturnType<typeof tripRows>;
