// Run with node tests/backend.mjs against an isolated local development server.
import assert from "node:assert/strict";

function client() {
  let cookie = "";
  return async (action, data = {}, status = 200) => {
    const res = await fetch("http://127.0.0.1:3000/api", {
      method: "POST",
      headers: { "Content-Type": "application/json", cookie },
      body: JSON.stringify({ action, data }),
    });
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    const body = await res.json();
    assert.equal(res.status, status, action + " " + (body.message ?? ""));
    return body;
  };
}
const account = (name) => ({
  name,
  email: crypto.randomUUID() + "@example.org",
  password: crypto.randomUUID(),
  birth_date: "1990-01-01",
});
const leader = client(),
  friend = client(),
  visitor = client(),
  other = client(),
  anonymous = client();
const owner = account("Leader"),
  peer = account("Peer"),
  reader = account("Visitor");
await leader("register", { ...owner, birth_date: "2020-01-01" }, 400);
await leader("register", owner);
await other("login", owner);
await leader("revokeSessions", { current: owner.password });
assert.equal((await other("load")).user, null);
await leader("profile", { current: owner.password, name: "Host" });
assert.equal((await leader("load")).user.name, "Host");
await leader("recoveryKey", { current: "wrong" }, 400);
const stale = await leader("recoveryKey", { current: owner.password });
const { code } = await leader("recoveryKey", { current: owner.password });
const reset = { email: owner.email, password: crypto.randomUUID(), code };
await other("recover", { ...reset, code: stale.code }, 400);
await other("recover", reset);
assert.equal((await leader("load")).user, null);
await leader("recover", reset, 400);
await leader("login", owner, 400);
await leader("login", reset);
owner.password = crypto.randomUUID();
await leader("password", { current: reset.password, password: owner.password });
assert.equal((await other("load")).user, null);
await other("login", reset, 400);
await other("login", owner);
console.log(
  "Recovery key rotation and reuse, password change and session invalidation passed",
);

await friend("register", peer);
await visitor("register", reader);
const { id } = await leader("create", {
  name: "Backend test",
  place: "Ooty",
  start: "",
  end: "",
  guests: ["Peer"],
});
const lookup = async (client, field = "trips") =>
  (await client("load"))[field].find((x) => x.id === id);
const change = async (client, action, data = {}, status) =>
  client(
    action,
    { id, revision: (await lookup(client)).revision, ...data },
    status,
  );
const patch = (client, patch, status) =>
  change(client, "update", { patch }, status);
await leader("deleteAccount", { current: owner.password }, 400);
const trip = await lookup(leader),
  host = trip.self,
  guest = trip.members[1].id;
await change(leader, "revoke");
await visitor("join", { code: trip.code }, 400);
await change(leader, "invite", { guest });
const claim = (await lookup(leader)).claims[guest];
assert.equal((await anonymous("preview", { code: claim })).guest, "Peer");
await friend("join", { code: claim });
assert.equal((await lookup(friend)).self, guest);
await visitor("join", { code: claim }, 400);
await change(friend, "invite", {}, 400);
await change(leader, "guestManager", { member: guest });
await change(leader, "transfer", { member: guest });
await change(leader, "acceptTransfer", {}, 400);
await change(friend, "cancelTransfer");
await change(leader, "transfer", { member: guest });
await change(friend, "acceptTransfer");
assert.equal((await lookup(friend)).guestManager, undefined);
await change(friend, "leave", {}, 400);
await change(friend, "transfer", { member: host });
await change(leader, "acceptTransfer");
console.log(
  "Revocation, guest claims, transfer authorization and acceptance passed",
);

const receipt = "data:image/jpeg;base64,/9j/2Q==";
const row = (by) => ({
  id: crypto.randomUUID(),
  by,
  title: "Lunch",
  amount: 200,
  category: "Food",
  date: "2027-01-15",
  mode: "Equal",
  paid: { [by]: 200 },
  split: { [by]: 200 },
  weights: { [by]: 1 },
  receipt,
});
const mine = row(host);
await patch(leader, { personal: [mine] });
assert.deepEqual((await lookup(friend)).personal, []);
await patch(friend, { personal: [mine] }, 400);
await patch(friend, { personal: [row(guest)] });
assert.deepEqual((await lookup(leader)).personal, [mine]);
const shared = {
  ...row(host),
  split: { [host]: 100, [guest]: 100 },
  weights: { [host]: 1, [guest]: 1 },
};
const update = {
  id,
  revision: (await lookup(leader)).revision,
  patch: { expenses: [shared] },
  op: crypto.randomUUID(),
};
await leader("update", update);
await leader("update", update);
await leader("update", { ...update, op: crypto.randomUUID() }, 409);
await patch(leader, { stage: "Completed" }, 400);
await patch(leader, { expenses: [{ ...shared, disputedBy: [guest] }] }, 400);
await patch(friend, { expenses: [{ ...shared, disputedBy: [guest] }] });
await patch(friend, { expenses: [shared] });
await patch(leader, { expenses: [] });
assert.deepEqual((await lookup(leader)).deletedExpenses, [shared]);
await patch(leader, { expenses: [{ ...shared, title: "Changed" }] }, 400);
await patch(leader, { expenses: [shared] });
const pay = {
  id: crypto.randomUUID(),
  from: guest,
  to: host,
  amount: 100,
  confirmed: false,
};
await patch(friend, { payments: [pay] });
pay.confirmed = true;
await patch(friend, { payments: [pay] }, 400);
await patch(leader, { payments: [pay] });
const { ledgerHistory } = await lookup(friend);
assert.deepEqual(
  ledgerHistory.map((x) => x.action),
  [
    "Confirmed",
    "Added",
    "Restored",
    "Deleted",
    "Resolved",
    "Disputed",
    "Added",
  ],
);
assert(!JSON.stringify(ledgerHistory).includes(receipt));
console.log(
  "Private expenses, retry protection, disputes, restoration and payment audit passed",
);

await patch(leader, {
  open: { title: "Open seats", seats: 1, details: "Day trip", cost: 200 },
});
const discovery = await fetch(
  "http://127.0.0.1:3000/api/discovery?kind=open&id=" + id,
);
if ((await discovery.json()).phoneRequired) {
  await visitor(
    "request",
    { id, text: "Interested", phoneVerified: true },
    403,
  );
  // Provision a verified identity only in the disposable local account fixture.
  const { readFileSync, writeFileSync } = await import("node:fs");
  const { createHash } = await import("node:crypto");
  const readerKey =
    ".data/account-" + createHash("sha256").update(reader.email).digest("hex");
  const verified = JSON.parse(readFileSync(readerKey, "utf8"));
  verified.data.identities = {
    phone: createHash("sha256").update(crypto.randomUUID()).digest("hex"),
  };
  writeFileSync(readerKey, JSON.stringify(verified));
}
await visitor("request", { id, text: "Interested" });
await visitor("deleteAccount", { current: reader.password }, 400);
await visitor("blockTrip", { id, blocked: true });
assert.equal(await lookup(visitor, "listings"), undefined);
assert(await lookup(visitor, "withdrawals"));
await visitor("withdraw", { id });
assert.deepEqual((await lookup(leader)).requests, []);
await visitor("blockTrip", { id, blocked: false });
await patch(leader, {
  stage: "Completed",
  story: {
    title: "Trip report",
    text: "Our journey",
    plan: [],
    photoIds: [],
    cost: 100,
  },
});
await visitor("saveStory", { id, saved: true });
assert.equal((await lookup(visitor, "listings")).saved, true);
assert.equal((await lookup(anonymous, "listings")).saved, false);
const reason = crypto.randomUUID();
await visitor("report", { id, reason });
assert(await lookup(visitor, "blocked"));
assert.equal(await lookup(visitor, "listings"), undefined);
assert(!JSON.stringify(await leader("load")).includes(reason));
await visitor("moderate", { id, hidden: true }, 400);
await visitor("blockTrip", { id, blocked: false });
assert.equal((await lookup(visitor, "listings")).reported, true);
await visitor("report", { id, reason }, 400);
await visitor("saveStory", { id, saved: false });
await patch(leader, { stage: "Planning" }, 400);
await patch(leader, { stage: "Settling" });
assert.equal(await lookup(anonymous, "listings"), undefined);
await visitor("saveStory", { id, saved: true }, 400);
console.log(
  "Requests, withdrawal, blocking, private reports and publication controls passed",
);

await change(leader, "invite");
const invite = (await lookup(leader)).code;
await visitor("join", { code: invite });
await change(leader, "remove", { member: (await lookup(visitor)).self });
assert.equal(await lookup(visitor), undefined);
await visitor("join", { code: invite }, 400);
await change(friend, "leave");
assert.equal(await lookup(friend), undefined);
assert((await lookup(leader)).departed.includes(guest));
assert.deepEqual((await lookup(leader)).expenses, [shared]);
await change(leader, "deleteTrip");
assert.equal(await lookup(leader), undefined);
for (const [client, credentials] of [
  [leader, owner],
  [friend, peer],
  [visitor, reader],
]) {
  await client("deleteAccount", { current: credentials.password });
  await client("login", credentials, 400);
}
assert.equal((await other("load")).user, null);
console.log("Removal, departure history, trip and account deletion passed");
