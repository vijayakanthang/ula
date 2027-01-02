import { readFileSync } from "node:fs";
// Run only against an isolated local server. Creates two disposable accounts.
import assert from "node:assert/strict";
function client() {
  let cookie = "";
  return async (action, data = {}, expected = 200, suffix = "") => {
    const res = await fetch("http://127.0.0.1:3000/api" + suffix, {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify(suffix ? { action, ...data } : { action, data }),
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const body = await res.json();
    assert.equal(res.status, expected, action + ": " + body.message);
    return body;
  };
}
const a = client(),
  b = client(),
  outside = client();
const account = (name) => ({
  name,
  email: crypto.randomUUID() + "@example.org",
  password: crypto.randomUUID(),
  birth_date: "1990-01-01",
});
const first = account("Leader");
await a("register", first);
await b("register", account("Friend"));
const { id } = await a("create", {
  name: "Test journey",
  place: "Ooty",
  start: "2027-01-15",
  end: "2027-01-18",
  guests: ["Friend"],
});
const get = async (f) => (await f("load")).trips.find((t) => t.id === id);
assert.equal(await get(outside), undefined);
let t = await get(a);
const guest = t.members[1].id;
await a("invite", { id, revision: t.revision, guest });
const code = (await get(a)).claims[guest];
await b("join", { code });
t = await get(b);
assert.equal(t.self, guest);
assert.equal(t.code, undefined);
await b(
  "update",
  { id, revision: t.revision, patch: { stage: "Completed" } },
  400,
);
const message = {
  id: crypto.randomUUID(),
  author: guest,
  time: new Date().toISOString(),
  text: "Meet at the station",
};
const edit = {
  id,
  op: crypto.randomUUID(),
  returnTrip: true,
  revision: t.revision,
  patch: { messages: [message] },
};
const updated = await b("update", edit);
assert.equal(updated.trip.self, guest);
assert.equal(updated.trip.code, undefined);
assert.equal(updated.trip.claims, undefined);
assert.deepEqual(updated.trip.messages, [message]);
assert.deepEqual(await b("update", edit), updated);
assert.deepEqual(updated.trip, await get(b));
await a("update", { id, revision: t.revision, patch: { notes: [] } }, 409);
t = await get(a);
assert.deepEqual(t.messages, [message]);
const expense = {
  id: crypto.randomUUID(),
  title: "Lunch",
  category: "Food",
  date: t.start,
  amount: 10001,
  paid: { [t.self]: 10001 },
  split: { [t.self]: 5001, [guest]: 5000 },
  mode: "Equal",
  weights: { [t.self]: 1, [guest]: 1 },
  by: t.self,
};
await a("update", { id, revision: t.revision, patch: { expenses: [expense] } });
t = await get(b);
const pay = {
  id: crypto.randomUUID(),
  from: guest,
  to: t.members[0].id,
  amount: 5000,
  confirmed: false,
};
await b("update", { id, revision: t.revision, patch: { payments: [pay] } });
t = await get(a);
pay.confirmed = true;
await a("update", { id, revision: t.revision, patch: { payments: [pay] } });
await a("logout");
assert.equal(await get(a), undefined);
await a("login", first);
assert.equal((await get(a)).payments[0].confirmed, true);
console.log(
  "Private trips, guest claims, roles, chat, conflicts, expenses, confirmed transfers and sign-in passed",
);
const photo = {
  id: crypto.randomUUID(),
  author: guest,
  src:
    "data:image/jpeg;base64," +
    readFileSync("tests/sample.jpg").toString("base64"),
  title: "Private caption",
  day: 1,
  place: "",
  price: "",
  likes: [],
  comments: [],
  consent: true,
};
await b("update", {
  id,
  revision: (await get(b)).revision,
  patch: { photos: [photo] },
});
const photoURL = (await get(a)).photos[0].src;
const readPhoto = () => fetch("http://127.0.0.1:3000" + photoURL);
assert.equal((await readPhoto()).status, 404);
const publish = async (story) =>
  a("update", {
    id,
    revision: (await get(a)).revision,
    patch: { stage: "Completed", story },
  });
await publish({
  title: "Hill journey",
  text: "A wonderful ride",
  photoIds: [photo.id],
  cost: 5001,
  plan: [],
});
const listing = (await outside("load")).listings.find((x) => x.id === id);
assert.deepEqual(listing.story.photos, [photoURL]);
assert(!JSON.stringify(listing).includes(photo.title));
assert.equal((await readPhoto()).status, 200);
const discussion = "/ideas?kind=story&trip=" + id + "&thread=" + id;
await b("interest", {}, 200, discussion);
await b("reply", { text: "Great route!" }, 200, discussion);
const publicThread = () => fetch("http://127.0.0.1:3000/api" + discussion);
const { posts } = await (await publicThread()).json();
assert.equal(posts[0].count, 1);
assert.equal(posts[0].replies[0].text, "Great route!");
assert.equal(posts[0].replies[0].author, undefined);
await publish(null);
assert.equal((await publicThread()).status, 404);
await b("reply", { text: "Hidden" }, 404, discussion);
assert.equal((await readPhoto()).status, 404);
console.log("Private image, publication and revocation passed");
