export type Stop = {
  id: string;
  day: number;
  title: string;
  time: string;
  place: string;
  type: string;
  details?: string;
  checkout?: string;
  lat?: number;
  lng?: number;
  travelMinutes?: number;
};
export type Note = { id: string; title: string; text: string };
export type Item = { id: string; title: string; done: boolean; owner: string };

export function noteChanged(original: Note, current?: Note) {
  return (
    !!original.id &&
    (!current ||
      original.title !== current.title ||
      original.text !== current.text)
  );
}

export const dayMs = 86400000;
// Compare calendar dates without daylight-saving shifts.
export function tripDay(
  { start, end }: { start: string; end: string },
  now = new Date(),
) {
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const first = Date.parse(start);
  const last = Date.parse(end);
  const day =
    Number.isFinite(first) && Number.isFinite(last)
      ? Math.max(1, 1 + Math.floor((Math.min(today, last) - first) / dayMs))
      : 1;
  return { day, today };
}

export function stayWarnings(stops: Stop[], start: number) {
  const warnings = new Map<string, string>();
  const stays = stops
    .filter((s) => s.type.toLowerCase() === "stay")
    .map((stop) => {
      const from = (stop.day - 1) * dayMs;
      // With no checkout specified, reserve just the arrival night.
      const until =
        stop.checkout && Number.isFinite(start)
          ? Date.parse(stop.checkout) - start
          : from + dayMs;
      return { stop, from, until };
    });
  stays.sort((a, b) => a.from - b.from);
  let previous: (typeof stays)[number] | undefined;
  for (const next of stays) {
    if (!(next.until > next.from)) {
      warnings.set(next.stop.id, "Check-out must follow check-in.");
      continue;
    }
    if (previous && previous.until > next.from) {
      warnings.set(next.stop.id, "Overlaps with " + previous.stop.title);
      warnings.set(previous.stop.id, "Overlaps with " + next.stop.title);
    }
    if (!previous || previous.until < next.until) previous = next;
  }
  return warnings;
}

export function mapUrl({ lat, lng }: Pick<Stop, "lat" | "lng">) {
  if (
    lat == null ||
    lng == null ||
    !(Math.abs(lat) <= 85 && Math.abs(lng) <= 180)
  )
    return;
  const params = new URLSearchParams({
    bbox: [
      Math.max(-180, lng - 0.015),
      lat - 0.01,
      Math.min(180, lng + 0.015),
      lat + 0.01,
    ].join(","),
    layer: "mapnik",
    marker: [lat, lng].join(","),
  });
  return "https://www.openstreetmap.org/export/embed.html?" + params;
}

export function personalItems(raw: string | null): Item[] {
  if (!raw) return [];
  const data = JSON.parse(raw);
  if (
    !Array.isArray(data) ||
    !data.every(
      (item) =>
        typeof item?.id === "string" &&
        typeof item.title === "string" &&
        typeof item.done === "boolean" &&
        item.owner === "",
    )
  )
    throw Error("Invalid packing list");
  return data;
}
