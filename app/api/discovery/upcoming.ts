import { memberTrips } from "../lookups";
import { read } from "../store";
import type { Trip } from "../../model";

// Index entries can outlive a member's access. Return only the selected card.
export async function upcoming(uid: string, signal: AbortSignal) {
  const keys = await memberTrips(uid);
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format();
  let next: Pick<Trip, "id" | "name" | "start" | "stage"> | undefined;
  for (const key of keys) {
    if (signal.aborted) break;
    const data = (await read(key))?.data;
    const trip: Trip | undefined = data?.trip;
    const member = data?.users?.[uid];
    if (!member || !trip?.members.some((m) => m.id === member)) continue;
    if (
      trip.stage !== "Active" &&
      !(trip.stage === "Planning" && (!trip.start || trip.end >= today))
    )
      continue;
    if (
      next &&
      (next.stage === trip.stage
        ? (next.start || "9999") <= (trip.start || "9999")
        : next.stage === "Active")
    )
      continue;
    const { id, name, start, stage } = trip;
    next = { id, name, start, stage };
  }
  return next;
}
