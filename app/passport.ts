import type { Trip } from "./model";

// Derived only from the current session. Leaving a trip removes its contribution.
export function passport(trips: Trip[]) {
  const stamps = new Map<
    string,
    { place: string; visits: number; last: string }
  >();
  let completed = 0;
  for (const trip of trips) {
    const self = trip.self;
    if (
      trip.id === "demo" ||
      trip.stage !== "Completed" ||
      !self ||
      trip.departed?.includes(self) ||
      !trip.members.some((m) => m.id === self && m.role !== "Guest")
    )
      continue;
    completed++;
    const place = trip.place.trim().replace(/\s+/g, " ");
    if (!place) continue;
    const key = place.toLowerCase();
    const stamp = stamps.get(key) ?? { place, visits: 0, last: "" };
    stamp.visits++;
    if (trip.end > stamp.last) stamp.last = trip.end;
    stamps.set(key, stamp);
  }
  return {
    completed,
    stamps: [...stamps.values()].sort(
      (a, b) => b.last.localeCompare(a.last) || a.place.localeCompare(b.place),
    ),
  };
}
