import test from "node:test";
import assert from "node:assert/strict";
import { demo } from "@/lib/domain/seed";
import { membership, validInvite, canTransition } from "@/lib/domain/membership";
import { outstanding } from "@/lib/domain/finance";

function setup() {
  const trip = demo();
  const [leader, member, other, guest] = trip.members;
  member.role = other.role = "Member";
  const users: Record<string, string> = {
    first: leader.id,
    second: member.id,
    third: other.id,
  };
  let i = 0;
  const run = (
    actor: typeof leader,
    action: string,
    data: { member?: string; guest?: string } = {},
  ) => membership({ trip, users }, actor, action, data, () => String(++i));
  return { trip, users, leader, member, other, guest, run };
}

test("only a nominated account can accept leadership", () => {
  const { trip, leader, member, other, guest, run } = setup();
  assert.throws(() => run(member, "transfer", { member: other.id }));
  assert.throws(() => run(leader, "transfer", { member: guest.id }));
  run(leader, "transfer", { member: member.id });
  assert.throws(() => run(other, "acceptTransfer"));
  run(member, "cancelTransfer");
  assert.throws(() => run(member, "acceptTransfer"));
  run(leader, "transfer", { member: member.id });
  run(member, "acceptTransfer");
  assert.equal(leader.role, "Co-leader");
  assert.equal(member.role, "Leader");
  assert.equal(trip.transferTo, undefined);
});

test("departures retain obligations and revoke access", () => {
  const { trip, users, leader, member, other, guest, run } = setup();
  const before = outstanding(trip);
  assert.ok(before);
  assert.throws(() => run(member, "remove", { member: other.id }));
  assert.throws(() => run(leader, "leave"));
  assert.throws(() => run(member, "guestManager", { member: member.id }));
  assert.throws(() => run(leader, "guestManager", { member: guest.id }));
  run(leader, "guestManager", { member: member.id });
  assert.equal(trip.guestManager, member.id);
  trip.tracker = member.id;
  run(member, "leave");
  assert.equal(trip.tracker, undefined);
  assert.equal(trip.guestManager, undefined);
  assert.equal(users.second, undefined);
  assert.throws(() => run(leader, "invite", { guest: member.id }));
  run(leader, "invite");
  run(leader, "remove", { member: other.id });
  assert.equal(users.third, undefined);
  assert.equal(trip.code, undefined);
  assert.equal(outstanding(trip), before);
});

test("invite links expire, rotate and revoke independently", () => {
  const { trip, leader, member, guest, run } = setup();
  assert.throws(() => run(member, "invite"));
  run(leader, "invite");
  const first = trip.code!;
  assert.ok(validInvite(trip, first));
  assert.equal(validInvite(trip, first, trip.codeExpires), false);
  run(leader, "invite");
  assert.equal(validInvite(trip, first), false);
  run(leader, "invite", { guest: guest.id });
  const claim = trip.claims![guest.id];
  assert.ok(validInvite(trip, claim));
  assert.equal(validInvite(trip, claim, trip.claimExpires![guest.id]), false);
  run(leader, "revoke", { guest: guest.id });
  assert.equal(validInvite(trip, claim), false);
  assert.ok(validInvite(trip, trip.code!));
  run(leader, "revoke");
  assert.equal(trip.code, undefined);
});

test("closed trips reopen through controlled stages", () => {
  assert.ok(canTransition("Completed", "Settling"));
  assert.ok(canTransition("Cancelled", "Planning"));
  assert.ok(!canTransition("Completed", "Active"));
  assert.ok(!canTransition("Cancelled", "Completed"));
});

for (const action of ["leave", "remove"]) {
  test(action + " clears private expenses and withdraws publication consent", () => {
    const { trip, leader, member, run } = setup();
    trip.personal = [
      { ...trip.expenses[0], by: member.id, receipt: "private" },
      { ...trip.expenses[1], by: leader.id },
    ];
    trip.nameConsent = { [member.id]: true, [leader.id]: true };
    trip.photos = [
      { id: "a", author: member.id, consent: true },
      { id: "b", author: leader.id, consent: true },
    ];
    trip.story = { photoIds: ["a", "b"] };
    run(action === "leave" ? member : leader, action, { member: member.id });
    assert.deepEqual(trip.personal.map((e) => e.by), [leader.id]);
    assert.deepEqual(trip.nameConsent, { [leader.id]: true });
    assert.deepEqual(trip.photos.map((p) => p.consent), [false, true]);
    assert.deepEqual(trip.story.photoIds, ["b"]);
  });
}
