import { cachedSample, reconcile, samples } from "./sampleFeed";
import { discoveryKeys, notePrivate, read } from "./store";
import { collectListing, publicVisible } from "./safety";
import { projection } from "./publication";
import type { Listing } from "@/lib/domain/contracts";

const pageSize = 12;
function compact(listing: Listing) {
  const story = listing.story;
  if (story) {
    // Keep the searchable text, but leave album, author names and planning detail behind.
    story.photos = story.photos.slice(0, 1);
    story.days ||= Math.max(0, ...story.plan.map((p) => p.day));
    story.text = [story.text, ...story.plan.map((p) => p.title)].join(" ");
    story.plan = [];
    delete story.names;
    delete story.stays;
    delete story.packing;
  }
}
export async function listingPage(
  uid?: string,
  id: string | null = null,
  kind: string | null = null,
  cursor: string | null = null,
  signal?: AbortSignal,
) {
  const listings: Listing[] = [];
  const versions =
    !uid &&
    !id &&
    kind !== "open" &&
    process.env.SUPABASE_SECRET_KEY &&
    process.env.ULA_SAMPLE_INDEX !== "off"
      ? new Map<string, string>()
      : undefined;
  const sources = id
    ? ["trip-" + id]
    : (await discoveryKeys(versions))
        .filter((k) => !cursor || k > "trip-" + cursor)
        .sort();
  scan: for (let offset = 0; offset < sources.length; offset += 8) {
    signal?.throwIfAborted();
    const batch = await Promise.all(
      sources.slice(offset, offset + 8).map(async (key) => {
        const cached = versions && cachedSample(key, versions.get(key));
        return cached ? { cached } : await read(key);
      }),
    );
    if (versions)
      void reconcile(
        batch.flatMap((entry) =>
          entry &&
          !("cached" in entry) &&
          entry.etag &&
          samples.includes(entry.data?.trip?.id)
            ? [{ data: entry.data, etag: entry.etag }]
            : [],
        ),
      );
    for (const entry of batch) {
      if (entry && "cached" in entry) {
        compact(entry.cached);
        listings.push({
          ...entry.cached,
          saved: false,
          savedOpen: false,
          reported: false,
        });
        if (listings.length > pageSize) break scan;
        continue;
      }
      const record = entry?.data;
      if (!record?.trip || !publicVisible(record)) {
        if (record?.trip) notePrivate("trip-" + record.trip.id, entry?.etag);
        continue;
      }
      if (uid && !publicVisible(record, uid)) continue;
      const listing = projection(record, uid, kind, !id);
      if (!listing.story && !listing.open) continue;
      if (!id) compact(listing);
      collectListing({ listings }, record, listing, uid);
      // Stop after one extra public result. A cursor never reveals a private record ID.
      if (listings.length > pageSize) break scan;
    }
  }
  return {
    nextCursor: listings.length > pageSize ? listings[pageSize - 1].id : null,
    listings: listings.slice(0, pageSize),
  };
}
