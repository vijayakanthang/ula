import { test } from "node:test";
import assert from "node:assert/strict";
import { apply } from "@/lib/domain/access";
import { demo } from "@/lib/domain/seed";
test("trip access and private fields", () => {
  const t = demo(),
    m = t.members[1];
  m.role = "Member";
  for (const patch of [
    { stage: "Completed" },
    { members: [] },
    {
      payments: [
        {
          id: "x",
          from: m.id,
          to: t.members[0].id,
          confirmed: true,
          amount: 1,
        },
      ],
    },
    { story: { title: "Leak" } },
    { tracker: m.id },
  ]) {
    assert.throws(() => apply(t, m, patch));
  }
  assert.equal(apply(t, m, { items: [] }).items.length, 0);
});
test("chat preserves messages and restricts votes and reactions to their owner", () => {
  const t = demo(),
    m = t.members[0],
    other = t.members[1];
  const poll = {
    id: "poll",
    text: "Where?",
    author: m.id,
    time: new Date().toISOString(),
    options: ["Here", "There"],
    votes: {},
    reply: t.messages[0].id,
  };
  const append = (change: object) =>
    apply(t, m, { messages: [...t.messages, { ...poll, ...change }] });
  for (const change of [
    { author: other.id },
    { options: ["Here", "here"] },
    { votes: { [other.id]: 1 } },
    { votes: { [m.id]: 2 } },
    { reply: "missing" },
  ])
    assert.throws(() => append(change));
  const trip = append({});
  const reply = {
    ...poll,
    pinned: true,
    votes: { [other.id]: 1 },
    reactions: { [other.id]: "👍" },
  };
  const voted = apply(trip, other, { messages: [...t.messages, reply] });
  for (const change of [
    { votes: {} },
    { reactions: {} },
    { text: "Changed" },
    { author: other.id },
  ]) {
    assert.throws(() =>
      apply(voted, m, { messages: [...t.messages, { ...reply, ...change }] }),
    );
  }
  assert.throws(() => apply(voted, m, { messages: [] }));
});
test("photo consent, likes and comments belong to their respective authors", () => {
  const t = demo(),
    m = t.members[0],
    other = t.members[1];
  const photo = {
    id: "p",
    author: m.id,
    src: "data:image/jpeg;base64,abc",
    title: "",
    day: 1,
    place: "",
    price: "",
    consent: true,
    likes: [other.id],
    comments: [{ id: "c", author: other.id, text: "Nice" }],
  };
  t.photos = [photo];
  t.story = { photoIds: ["p"] };
  for (const change of [
    { likes: [] },
    { comments: [] },
    { src: "data:image/jpeg;base64,xyz" },
  ])
    assert.throws(() => apply(t, m, { photos: [{ ...photo, ...change }] }));
  assert.throws(() =>
    apply(t, other, { photos: [{ ...photo, consent: false }] }),
  );
  assert.deepEqual(
    apply(t, m, { photos: [{ ...photo, consent: false }] }).story.photoIds,
    [],
  );
  assert.equal(
    apply(t, other, { photos: [{ ...photo, likes: [], comments: [] }] })
      .photos[0].likes.length,
    0,
  );
});
test("enforces computed splits and checks balances of the resulting trip", () => {
  const t = demo(),
    m = t.members[0];
  assert.doesNotThrow(() => apply(t, m, { expenses: t.expenses }));
  const e = t.expenses[0];
  assert.throws(() => apply(t, m, { expenses: [{ ...e, split: e.paid }] }));
  t.expenses = [];
  assert.throws(() => apply(t, m, { stage: "Completed", expenses: [e] }));
  assert.throws(() => apply(t, m, { tracker: t.members[1].id }));
  assert.throws(() => apply(t, m, { end: "tomorrow" }));
});

test("departed members retain historical amounts but cannot incur new charges", () => {
  const t = demo();
  const [leader, former] = t.members;
  t.departed = [former.id];
  former.role = "Guest";
  const first = t.expenses[0];
  const edit = (row: object) =>
    apply(t, leader, { expenses: [row, ...t.expenses.slice(1)] });
  assert.doesNotThrow(() => edit({ ...first, title: "Corrected" }));
  assert.throws(() => edit({ ...first, id: "new" }));
  assert.throws(() => edit({ ...first, paid: { [former.id]: first.amount } }));
  const split = { ...first.split };
  split[leader.id]--;
  split[former.id]++;
  assert.throws(() => edit({ ...first, split, weights: split }));
});
test("chat cards can only reference this trip's album or shared expenses", () => {
  const t = demo(),
    m = t.members[0];
  const send = (attachment: object) =>
    apply(t, m, {
      messages: [
        ...t.messages,
        {
          id: "attachment",
          text: "Shared expense",
          author: m.id,
          time: new Date().toISOString(),
          ...attachment,
        },
      ],
    });
  const expense = t.expenses[0].id;
  assert.equal(send({ expense }).messages.at(-1).expense, expense);
  assert.throws(() => send({ expense: "private" }));
  assert.throws(() => send({ photo: "missing" }));
  assert.throws(() => send({ expense, options: ["One", "Two"] }));
  t.photos = [{ id: "tripPhoto" }];
  assert.equal(send({ photo: "tripPhoto" }).messages.at(-1).photo, "tripPhoto");
  assert.throws(() => send({ expense, photo: "tripPhoto" }));
});
