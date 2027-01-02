import { useEffect, useState } from "react";
import { ArrowUpRight } from "lucide-react";
import type { Trip } from "./model";
import s from "./discovery.module.css";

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
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Kolkata",
  }).format();
  const days = (Date.parse(trip.start) - Date.parse(today)) / 86400000;
  const label =
    trip.stage === "Active"
      ? "Continue your trip"
      : !trip.start
        ? "Continue planning"
        : days === 0
          ? "Starts today"
          : days < 0
            ? "View plan"
            : "In " + days + (days === 1 ? " day" : " days");
  return (
    <a className={s.shortcut} href={"/trips/" + encodeURIComponent(trip.id)}>
      <div>
        <small>
          {label}
          {trip.start && days >= 0
            ? " · " +
              new Date(trip.start + "T00:00:00").toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              })
            : ""}
        </small>
        <strong>{trip.name}</strong>
      </div>
      <ArrowUpRight size={20} />
    </a>
  );
}
