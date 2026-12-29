"use client";
import { useState } from "react";
export type Card = {
  id: string;
  kind: "open" | "public";
  title: string;
  handle: string;
  shared: number;
};
export function Hosted({
  trips,
  following = false,
}: {
  trips: Card[];
  following?: boolean;
}) {
  if (!trips.length) return null;
  return (
    <section>
      <h2>{following ? "Open trips from hosts you follow" : "Trips I host"}</h2>
      {trips.map((t) => (
        <div key={t.kind + t.id}>
          <a href={"/trips/" + t.kind + "/" + t.id}>
            {following
              ? "@" + t.handle
              : t.kind === "open"
                ? "Open trip"
                : "Travelogue"}{" "}
            · {t.title}
          </a>
        </div>
      ))}
    </section>
  );
}
export function Following() {
  const [offset, page] = useState<number | null>(0);
  const [trips, set] = useState<Card[]>([]);
  const [busy, lock] = useState(false);
  const [error, warn] = useState(false);
  async function load() {
    lock(true);
    warn(false);
    try {
      const r = await fetch("/api/community?following=" + offset);
      if (!r.ok) throw Error();
      const data = await r.json();
      set([...trips, ...data.trips].sort((a, b) => b.shared - a.shared));
      page(data.next);
    } catch {
      warn(true);
    } finally {
      lock(false);
    }
  }
  return (
    <>
      <Hosted trips={trips} following />
      {offset !== 0 && !trips.length && (
        <p>No featured open trips from these hosts yet.</p>
      )}
      {error && <p role="alert">Couldn’t load trips. Please try again.</p>}
      {offset !== null && (
        <button type="button" disabled={busy} onClick={load}>
          {busy
            ? "Checking trips…"
            : offset
              ? "Check more hosts"
              : "Find open trips from people I follow"}
        </button>
      )}
    </>
  );
}
