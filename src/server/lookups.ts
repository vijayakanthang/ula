import { keys, read, save } from "./store";
import { validInvite } from "@/lib/domain/membership";
import { createHash } from "node:crypto";
import type { Trip } from "@/lib/domain/model";

// Hints only. Stale entries never grant access. Recheck current membership
// and invite validity on the authoritative trip after every lookup.
const memberPrefix = (uid: string) => "member-" + uid + "-";
export async function indexMember(uid: string, id: string) {
  await save(memberPrefix(uid) + id, { id });
}
export async function memberTrips(uid: string) {
  const prefix = memberPrefix(uid);
  return (await keys(prefix)).map((k) => "trip-" + k.slice(prefix.length));
}
export async function inviteKey(code: string) {
  if (!/^[A-Z0-9]{12}$/.test(code)) return;
  const lookup = "invite-" + createHash("sha256").update(code).digest("hex");
  const hint = await read(lookup);
  if (hint?.data.key) {
    const trip: Trip = (await read(hint.data.key))?.data.trip;
    if (trip && validInvite(trip, code)) return hint.data.key as string;
  }
  for (const key of await keys("trip-")) {
    const trip: Trip = (await read(key))?.data.trip;
    if (trip && validInvite(trip, code)) {
      await save(lookup, { key }, hint?.etag);
      return key;
    }
  }
}
