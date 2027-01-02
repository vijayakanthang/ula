import { read } from "./store";
import { publicVisible } from "./safety";
import { projection } from "./publication";
import type { Community } from "./social";
import type { Trip } from "@/lib/domain/model";

type Share = NonNullable<Community["hosted"]>[number];

// Profile references carry no trip content. Recheck both authorship and the
// matching public copy for every viewer, including followers.
export async function listing(
  id: string,
  kind: Share["kind"],
  viewer?: string,
) {
  const record = (await read("trip-" + id))?.data;
  if (!record?.trip || record.trip.id !== id || !publicVisible(record, viewer))
    return;
  const trip: Trip = record.trip;
  const leader = trip.members.find(
    (m) => m.role === "Leader" && !trip.departed?.includes(m.id),
  );
  if (!leader) return;
  const uid = Object.keys(record.users ?? {}).find(
    (key) => record.users[key] === leader.id,
  );
  if (!uid) return;
  const copy = projection(record, viewer, kind);
  const item = kind === "open" ? copy.open : copy.story;
  if (!item) return;
  return { uid, title: item.title, accepting: !!copy.open?.seats };
}
export async function hosted(
  uid: string,
  profile: Community,
  viewer?: string,
  latest = false,
) {
  const shares = profile.hosted ?? [];
  const selected = latest
    ? shares.filter((s) => s.kind === "open").slice(0, 1)
    : shares;
  const cards = await Promise.all(
    selected.map(async (share) => {
      const item = await listing(share.id, share.kind, viewer);
      if (item?.uid !== uid || (latest && !item.accepting)) return;
      return { ...share, title: item.title, handle: profile.handle };
    }),
  );
  return cards.filter((card) => card !== undefined);
}
