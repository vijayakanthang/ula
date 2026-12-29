import { isDeepStrictEqual } from "node:util";
import type { Listing } from "../contracts";
import { projection } from "./publication";
import { publicVisible } from "./safety";
export const samples = [
  "20693479-9feb-4292-bbed-505b433cab97",
  "4e171636-4089-445c-a054-bc18a9f88f55",
];
type Row = { source_etag: string; snapshot: Listing };
export async function sampleRows(): Promise<Row[]> {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (
    !key ||
    (process.env.NEXT_PUBLIC_SUPABASE_URL &&
      process.env.NEXT_PUBLIC_SUPABASE_URL.replace(/\/$/, "") !==
        "https://qhhburqsuqcbphksvkav.supabase.co")
  )
    return [];
  const res = await fetch(
    "https://qhhburqsuqcbphksvkav.supabase.co/rest/v1/rpc/ula_sample_feed",
    {
      method: "POST",
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(2500),
      headers: {
        apikey: key,
        "Content-Type": "application/json",
        ...(key.startsWith("eyJ") ? { Authorization: "Bearer " + key } : {}),
      },
      body: "{}",
    },
  );
  if (!res.ok) throw new Error("Sample feed status " + res.status);
  const rows = await res.json();
  if (!Array.isArray(rows) || rows.length > 2)
    throw new Error("Unexpected sample count");
  return rows;
}
export function sampleCopy(data: Parameters<typeof publicVisible>[0]) {
  if (!publicVisible(data) || data.trip.open || !data.trip.story) return;
  return JSON.parse(
    JSON.stringify(projection(data, undefined, "public")),
  ) as Listing;
}
// Only promote a database row after exact comparison with the current public projection.
// Never wait for Postgres on a cold feed request.
let nextRefresh = 0;
const verified = new Map<string, Row>();
export function cachedSample(key: string, etag?: string) {
  const row = verified.get(key);
  if (etag && row?.source_etag === etag && Date.now() < nextRefresh)
    return structuredClone(row.snapshot);
}
export async function reconcile(
  entries: { data: Parameters<typeof publicVisible>[0]; etag: string }[],
  load = sampleRows,
) {
  if (Date.now() < nextRefresh || !entries.length) return;
  nextRefresh = Date.now() + 60000;
  verified.clear();
  try {
    const rows = await load();
    for (const { data, etag } of entries) {
      const id = data.trip.id;
      const row = rows.find(
        (r) => r.source_etag === etag && r.snapshot.id === id,
      );
      if (
        samples.includes(id) &&
        row &&
        isDeepStrictEqual(row.snapshot, sampleCopy(data))
      )
        verified.set("trip-" + id, row);
    }
  } catch {
    /* Missing or unavailable index leaves the source of truth in use. */
  }
}
