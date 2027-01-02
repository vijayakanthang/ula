import { useEffect, useState } from "react";
import { BriefcaseBusiness, ArrowUpRight } from "lucide-react";
import type { Trip } from "@/lib/domain/model";
import s from "@/styles/modules/discovery.module.css";

export default function DiscoveryShortcut() {
  const [trip, setTrip] =
    useState<Pick<Trip, "id" | "name" | "start" | "stage">>();
  useEffect(() => {
    const controller = new AbortController();
    fetch("/api/discovery?summary=upcoming", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (response.ok) setTrip((await response.json()).upcoming);
      })
      .catch(() => {}); // The public feed remains usable if the shortcut can't load.
    return () => controller.abort();
  }, []);
  if (!trip) return null;
  return (
    <a className={s.shortcut} href={"/trips/" + encodeURIComponent(trip.id)}>
      <BriefcaseBusiness size={22} />
      <div>
        <small>
          {trip.stage === "Active"
            ? "Continue your trip"
            : "Coming up · " +
              new Date(trip.start + "T00:00:00").toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })}
        </small>
        <strong>{trip.name}</strong>
      </div>
      <ArrowUpRight size={20} />
    </a>
  );
}
