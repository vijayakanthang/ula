import { z } from "zod";
import { check } from "@/lib/domain/access";
import type { Trip } from "@/lib/domain/model";
import type { Session, Listing } from "@/lib/domain/contracts";

// Private metadata lives alongside the trip and never inside the member payload.
export type Safety = {
  saved?: string[];
  savedOpen?: string[];
  blocked?: string[];
  reports?: Record<string, string>;
  hidden?: boolean;
};
type RecordTrip = {
  trip: Trip;
  pending: Record<string, string>;
  safety?: Safety;
};
const staff = (uid?: string) => !!uid && uid === process.env.ULA_MODERATOR_ID;
export function publicVisible({ safety, trip }: RecordTrip, uid?: string) {
  return (
    !!(trip.open || trip.story) &&
    !safety?.hidden &&
    !(uid && safety?.blocked?.includes(uid))
  );
}
export function collectListing(
  out: Pick<Session, "listings" | "blocked" | "reviews" | "withdrawals">,
  record: RecordTrip,
  listing: Listing,
  uid?: string,
) {
  const { safety } = record;
  const visible = publicVisible(record, uid);
  // A private trip might have changed destinations since it was published.
  const ref = {
    id: listing.id,
    place:
      (listing.open || listing.story) && !safety?.hidden
        ? listing.place
        : "Unavailable trip",
  };
  if (uid && safety?.blocked?.includes(uid)) out.blocked?.push(ref);
  if (listing.pending && (!visible || !listing.open?.seats))
    out.withdrawals?.push(ref);
  if (
    staff(uid) &&
    (safety?.hidden || Object.keys(safety?.reports ?? {}).length)
  ) {
    out.reviews?.push({
      listing: listing.story || listing.open ? listing : ref,
      hidden: !!safety?.hidden,
      reasons: Object.values(safety?.reports ?? {}),
    });
  }
  if (visible)
    out.listings.push({
      ...listing,
      savedOpen: !!uid && !!listing.open && !!safety?.savedOpen?.includes(uid),
      saved: !!uid && !!safety?.saved?.includes(uid),
      reported: !!uid && !!safety?.reports?.[uid],
    });
}
function toggle(ids: string[] = [], uid: string, on: boolean) {
  return on ? [...new Set([...ids, uid])] : ids.filter((x) => x !== uid);
}
export function safetyAction(
  record: RecordTrip,
  uid: string,
  action: string,
  data: unknown,
) {
  const s = record.safety ?? {};
  const { trip, pending } = record;
  switch (action) {
    case "withdraw": {
      const entry = Object.entries(pending).find(([, owner]) => owner === uid);
      check(entry);
      const id = entry![0];
      delete pending[id];
      trip.requests = trip.requests.filter((x) => x.id !== id);
      return true;
    }
    case "report": {
      check(publicVisible(record, uid) && !s.reports?.[uid]);
      const { reason } = z
        .object({ reason: z.string().trim().min(1).max(300) })
        .parse(data);
      s.reports = { ...s.reports, [uid]: reason };
      s.blocked = toggle(s.blocked, uid, true);
      break;
    }
    case "moderate": {
      check(staff(uid) && (s.hidden || Object.keys(s.reports ?? {}).length));
      const { hidden } = z.object({ hidden: z.boolean() }).parse(data);
      s.hidden = hidden;
      if (!hidden) delete s.reports;
      break;
    }
    case "blockTrip": {
      const { blocked } = z.object({ blocked: z.boolean() }).parse(data);
      check(blocked ? publicVisible(record, uid) : s.blocked?.includes(uid));
      s.blocked = toggle(s.blocked, uid, blocked);
      break;
    }
    case "saveOpen": {
      check(publicVisible(record, uid) && trip.open?.seats);
      const { saved } = z.object({ saved: z.boolean() }).parse(data);
      s.savedOpen = toggle(s.savedOpen, uid, saved);
      break;
    }
    case "saveStory": {
      check(publicVisible(record, uid) && trip.story);
      const { saved } = z.object({ saved: z.boolean() }).parse(data);
      s.saved = toggle(s.saved, uid, saved);
      break;
    }
    default:
      return false;
  }
  record.safety = s;
  return true;
}
