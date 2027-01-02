import type { Listing } from "@/lib/domain/contracts";
import type { Trip } from "@/lib/domain/model";
import { photoURL } from "./view";

// Intersect current consent with the frozen publication in the host's order.
function album(
  t: Trip,
  ids: string[],
  published?: string[],
  coverOnly = false,
) {
  const allowed = new Set(t.photos.filter((p) => p.consent).map((p) => p.id));
  const snapshot = published && new Set(published);
  const urls: string[] = [];
  for (const id of ids) {
    if (!allowed.delete(id)) continue;
    const url = photoURL(t, id);
    if (snapshot && !snapshot.has(url)) continue;
    urls.push(url);
    if (coverOnly) break;
  }
  return urls;
}

// This projection is persisted atomically with publication in the same blob.
// It contains no financial rows, member ids, dates, messages or private stops.
export function publish(t: Trip): Listing | undefined {
  if (!t.story && !t.open) return;
  const out: Listing = { id: t.id, place: t.place };
  const s = t.story;
  if (s) {
    const travellers = t.members.length;
    const total = t.expenses.reduce((sum, e) => sum + e.amount, 0);
    const verified =
      !!total &&
      Math.round(total / travellers) === s.cost &&
      t.expenses.every((e) => !e.disputedBy?.length);
    const days =
      t.start && t.end
        ? 1 + Math.round((Date.parse(t.end) - Date.parse(t.start)) / 86400000)
        : s.plan.reduce(
            (n: number, p: { day: number }) => Math.max(n, p.day),
            1,
          );
    out.story = {
      title: s.title,
      text: s.text,
      cost: s.cost,
      plan: s.plan,
      photos: album(t, s.photoIds),
      names: t.members
        .filter((m) => t.nameConsent?.[m.id] && !t.departed?.includes(m.id))
        .map((m) => m.name),
      stays: s.stays,
      packing: s.packing,
      days,
      travellers,
      publishedAt: Date.now(),
      verified,
      total: verified ? total : undefined,
    };
  }
  if (t.open) {
    const { title, details, seats, cost } = t.open;
    out.open = { title, details, seats, cost };
  }
  return out;
}

export function projection(
  record: {
    trip: Trip;
    published_trips?: Listing;
    pending: Record<string, string>;
    clones?: number;
  },
  uid?: string,
  kind?: string | null,
  coverOnly = false,
): Listing {
  const t = record.trip;
  // Older blobs already hold a publish-only copy in story/open. They do not
  // receive calculated totals or inferred dates until a host republishes.
  const copy = record.published_trips ?? {
    story: t.story,
    open: t.open,
    place: t.place,
  };
  const out: Listing = { id: t.id, place: copy.place };
  if (kind !== "open" && t.story && copy.story) {
    const {
      title,
      text,
      cost,
      plan,
      days,
      travellers,
      verified,
      total,
      publishedAt,
      packing,
      stays,
    } = copy.story;
    out.story = {
      title,
      text,
      cost,
      days,
      travellers,
      verified,
      total,
      publishedAt,
      packing,
      stays,
      clones: record.clones ?? 0,
      plan: plan.map(
        ({
          day,
          title,
          food,
        }: {
          day: number;
          title: string;
          food?: boolean;
        }) => ({
          food,
          day,
          title,
        }),
      ),
      names: t.members
        .filter((m) => t.nameConsent?.[m.id] && !t.departed?.includes(m.id))
        .map((m) => m.name)
        .filter(
          (name) =>
            !record.published_trips || copy.story?.names?.includes(name),
        ),
      photos: album(
        t,
        t.story.photoIds,
        record.published_trips ? (copy.story.photos ?? []) : undefined,
        coverOnly,
      ),
    };
  }
  if (kind !== "public" && t.open && copy.open) {
    const { title, seats, details, cost } = copy.open;
    out.open = { title, seats, details, cost };
  }
  out.pending = !!uid && Object.values(record.pending).includes(uid);
  return out;
}
