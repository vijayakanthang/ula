import {canTransition} from './membership'
import {recordLedger,receiptSchema,personalSchema} from './ledger'
import { isDeepStrictEqual as same } from "node:util";
import { z } from "zod";
import { allocate, outstanding, sum, suggestions } from "./finance";
import type { Trip, Member } from "./model";
const str = z.string().max(6000),
  id = z.string().regex(/^[\w-]{1,80}$/),
  num = z.number().int().nonnegative().max(1e11),
  amount = num.positive();
const row = z.object({ id }),
  amounts = z.record(id, num);
const label = z.string().trim().min(1).max(80);
const message = row
  .extend({
    author: id,
    text: str.trim().min(1),
    time: z.iso.datetime(),
    reply: id.optional(),
    photo: id.optional(),
    expense: id.optional(),
    pinned: z.boolean().optional(),
    reactions: z.record(id, z.enum(["👍", "❤️", "😂", "🎉", "👀"])).optional(),
    options: z
      .array(z.string().trim().min(1).max(120))
      .min(2)
      .max(8)
      .optional(),
    votes: z.record(id, num).optional(),
  })
  .strict();
const fields = z
  .object({
    nameConsent:z.record(id,z.boolean()),name: label,
    place: label,
    start:z.union([z.iso.date(),z.literal("")]),
    end:z.union([z.iso.date(),z.literal("")]),
    stage: z.enum(["Planning", "Active", "Settling", "Completed", "Cancelled"]),
    stops: z.array(
      row.extend({
        day: amount,
        title: str,
        time: str,
        place: str,
        type: str,
        details: str.optional(),
        checkout: str.optional(),lat:z.number().min(-85).max(85).optional(),lng:z.number().min(-180).max(180).optional(),travelMinutes:z.number().int().min(0).max(1440).optional(),
      }),
    ),
    notes: z.array(row.extend({ title: str, text: str })),
    items: z.array(row.extend({ title: str, done: z.boolean(), owner: str })),
    messages: z.array(message),
    members: z.array(
      row.extend({
        name: str,
        role: z.enum(["Leader", "Co-leader", "Member", "Guest"]),
        upi: str.optional(),
      }),
    ),
personal:z.array(personalSchema), expenses: z.array(
      row.extend({
        title: str,
receipt:receiptSchema.optional(),disputedBy:z.array(id).optional(), category: str,
        date: str,
        amount,
        paid: amounts,
        split: amounts,
        mode: z.enum(["Equal", "Exact", "Percent", "Shares"]),
        weights: amounts,
        by: id,
      }),
    ),
    payments: z.array(
      row.extend({ from: id, to: id, amount, confirmed: z.boolean() }),
    ),
    tracker: str,
    budget: z.object({
      amount,
categories:z.record(id,amount).optional(), version: amount,
      by: id,
      votes: z.record(id, z.boolean()),
    }),
    photos: z.array(
      row.extend({
        author: id,
        src: z.string().regex(/^(data:image\/jpeg;base64,|media-[a-f0-9-]{36}-[0-9]+-[a-f0-9]{64}$)/),
        title: str,
        day: amount,
        place: str,
        price: str,
        consent: z.boolean(),
        likes: z.array(id),
        comments: z.array(row.extend({ author: id, text: str })),
      }),
    ),
    story: z
      .object({
        title: str,
        text: str,
        stays: z.string().max(600).optional(),
        packing: z.string().max(600).optional(),
        photoIds: z.array(id),
        plan: z.array(z.object({ day: amount.max(366), title: str, food:z.boolean().optional() })),
        cost: num,
      })
      .nullable(),
    open: z
      .object({ title: str, seats: amount, details: str, cost: num })
      .nullable(),
  })
  .partial()
  .strict();
export function check(ok: unknown) {
  if (!ok) throw Error("Invalid change");
}
export function apply(t: Trip, m: Member, raw: unknown): Trip {
  const p = fields.parse(raw),
    leader = m.role === "Leader",
    admin = leader || m.role === "Co-leader",
    self = m.id;
  const next = { ...t, ...p };
  for (const v of Object.values(p))
    if (Array.isArray(v)) check(new Set(v.map((r) => r.id)).size === v.length);
  if(p.stage){check(canTransition(t.stage,p.stage)); if(p.stage!=="Completed")next.story=null}
  if (p.stage || p.open !== undefined || p.tracker !== undefined) check(leader);
  if (["Completed", "Cancelled"].includes(next.stage)) {
    check(!p.open);
    next.open = null;
  }
  check((!next.start&&!next.end)||Date.parse(next.end) - Date.parse(next.start) <= 365 * 86400000);
  if (p.stops) check(p.stops.every((stop) => stop.day <= 366));
  if (next.stage === "Completed")
    check(!outstanding(next) && !next.payments.some((x) => !x.confirmed));
  if (p.tracker)
    check(t.members.some((x) => x.id === p.tracker && x.role !== "Guest"));
  if (p.messages) {
    const others = (values: Record<string, unknown> = {}) =>
      Object.fromEntries(
        Object.entries(values).filter(([key]) => key !== self),
      );
    check(p.messages.length >= t.messages.length);
    p.messages.forEach((v, i) => {
      const old = t.messages[i];
      const { pinned, reactions, votes, ...content } = v;
      if (old)
        check(
          same(
            { ...old, pinned, reactions, votes },
            { ...content, pinned, reactions, votes },
          ),
        );
      else {
        check(
          v.author === self &&
            (!v.reply || t.messages.some((x) => x.id === v.reply)),
        );
        check([v.options, v.photo, v.expense].filter(Boolean).length <= 1);
        if (v.photo) check(next.photos.some((x) => x.id === v.photo));
        if (v.expense) check(next.expenses.some((x) => x.id === v.expense));
        if (v.options)
          check(
            new Set(v.options.map((x) => x.toLowerCase())).size ===
              v.options.length,
          );
      }
      check(
        same(others(old?.reactions), others(reactions)) &&
          same(others(old?.votes), others(votes)),
      );
      if (votes)
        check(
          v.options && Object.values(votes).every((n) => n < v.options!.length),
        );
    });
  }
  if (["name", "place", "start", "end"].some((k) => k in p))
    check(admin && next.end >= next.start);
  if(p.nameConsent)check(same({...t.nameConsent,[self]:p.nameConsent[self]},p.nameConsent))
  if (p.members) {
    check(t.members.length === p.members.length);
    p.members.forEach((v, i) => {
      const old = t.members[i];
      check(
        old.id === v.id &&
          old.name === v.name &&
          (v.id === self || v.upi === old.upi),
      );
      if (v.role !== old.role)
        check(
          leader &&
            ["Member", "Co-leader"].includes(v.role) &&
            ["Member", "Co-leader"].includes(old.role),
        );
    });
  }
  const can = (who: string) =>
    self === who ||
    ((leader||t.guestManager===self) && t.members.some((x) => x.id === who && x.role === "Guest"));
  if (p.payments) {
    const prev = t.payments.filter((old) => {
      if (p.payments!.some((v) => v.id === old.id)) return true;
      check(!old.confirmed && (can(old.from) || can(old.to)));
      return false;
    });
    if (prev.length !== t.payments.length) check(same(prev, p.payments));
    check(
      p.payments.length >= prev.length && p.payments.length <= prev.length + 1,
    );
    p.payments.forEach((v, i) => {
      const old = prev[i];
      if (old)
        check(
          same(old, v) ||
            (!old.confirmed &&
              can(old.to) &&
              same({ ...old, confirmed: true }, v)),
        );
      else
        check(
          !v.confirmed &&
            can(v.from) &&
            suggestions(t).some(
              (s) =>
                s.amount === v.amount && s.from === v.from && s.to === v.to,
            ),
        );
    });
  }
  if (p.expenses) {
    const canLog=!t.tracker||self===t.tracker||leader
    for(const old of t.expenses)if(!canLog||(!admin&&old.by!==self))check(p.expenses.some(x=>same({...x,disputedBy:undefined},{...old,disputedBy:undefined})))
    for(const e of p.expenses){
      if(!t.expenses.some(x=>x.id===e.id))check(canLog)
      const old=[...t.expenses,...(t.deletedExpenses||[])].find(x=>x.id===e.id)
      check(e.by === (old?.by ?? self));
      // Former members can settle existing balances, but cannot incur new charges.
      for (const id of t.departed ?? []) {
        check(e.paid[id] === old?.paid[id] && e.split[id] === old?.split[id]);
        if (Object.hasOwn(e.weights, id)) check(old && Object.hasOwn(old.weights, id));
      }
      const weights = Object.fromEntries(
        t.members
          .filter((m) => Object.hasOwn(e.weights, m.id))
          .map((m) => [m.id, e.weights[m.id]]),
      );
      check(
        same(weights, e.weights) && Object.values(e.paid).every((v) => v > 0),
      );
      try {
        check(same(e.split, allocate(e.amount, e.mode, weights)));
      } catch {
        check(false);
      }
      for (const group of [e.paid, e.split])
        check(
          sum(group) === e.amount &&
            Object.keys(group).every((k) => t.members.some((x) => x.id === k)),
        );
    }
  }
  if (p.budget) {
    const b = p.budget,
      old = t.budget;
    if (old && b.version === old.version)
      check(
        same(b, { ...old, votes: { ...old.votes, [self]: b.votes[self] } }),
      );
    else
      check(
        admin &&
          b.version === (old?.version || 0) + 1 &&
          b.by === self &&
          !Object.keys(b.votes).length,
      );
  }
  if (p.photos) {
    const others = (likes: string[]) => likes.filter((x) => x !== self);
    const comments = (rows: { author: string }[]) =>
      rows.filter((x) => x.author !== self);
    for (const old of t.photos)
      if (old.author !== self) check(p.photos.some((x) => x.id === old.id));
    for (const v of p.photos) {
      const old = t.photos.find((x) => x.id === v.id);
      if (old)
        check(
          same(
            {
              ...old,
              comments: v.comments,
              likes: v.likes,
              consent: old.author === self ? v.consent : old.consent,
            },
            v,
          ),
        );
      else check(v.author === self);
      check(
        new Set(v.likes).size === v.likes.length &&
          same(others(v.likes), others(old?.likes || [])),
      );
      check(
        new Set(v.comments.map((c) => c.id)).size === v.comments.length &&
          same(comments(v.comments), comments(old?.comments || [])),
      );
    }
  }
  if (p.story !== undefined) check(leader);
  if (next.story) {
    if (p.story) check(next.stage === "Completed");
    next.story = {
      ...next.story,
      photoIds: next.story.photoIds.filter((k: string) =>
        next.photos.some((x) => x.id === k && x.consent),
      ),
    };
  }
  return recordLedger(t,next,self);
}
