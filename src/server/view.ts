import { visibleLedger } from "@/lib/domain/ledger";
import type { Trip, Member } from "@/lib/domain/model";

export function photoURL(t: Trip, id: string) {
  return "/api?trip=" + t.id + "&photo=" + encodeURIComponent(id);
}

// Both initial loads and live updates must apply the same privacy filters.
export function memberView(t: Trip, me: Member): Trip {
  return {
    ...visibleLedger(t, me.id),
    self: me.id,
    photos: t.photos.map((p) => ({ ...p, src: photoURL(t, p.id) })),
    ...(me.role === "Member"
      ? {
          claimExpires: undefined,
          claims: undefined,
          code: undefined,
          requests: [],
        }
      : {}),
  } as Trip;
}
