import { identityProviders } from "../providers";
import type { NextRequest } from "next/server";
import { identify } from "../accounts";
import { discoveryKeys, notePrivate, read } from "../store";
import { collectListing, publicVisible } from "../safety";
import { projection } from "../publication";
import type { Listing } from "../../contracts";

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
export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const cursor = params.get("cursor");
  const id = params.get("id"),
    kind = params.get("kind");
  if (
    (cursor !== null &&
      (id !== null || !/^[a-z0-9_-]{1,100}$/i.test(cursor))) ||
    (id !== null && !/^[a-z0-9_-]{1,100}$/i.test(id)) ||
    (kind !== null && !["public", "open"].includes(kind))
  )
    return new Response(null, { status: 400 });
  const { user, account } = await identify(req);
  const listings: Listing[] = [];
  const sources = id
    ? ["trip-" + id]
    : (await discoveryKeys())
        .filter((k) => !cursor || k > "trip-" + cursor)
        .sort();
  scan: for (let offset = 0; offset < sources.length; offset += 8) {
    const batch = await Promise.all(
      sources.slice(offset, offset + 8).map((key) => read(key)),
    );
    for (const entry of batch) {
      const record = entry?.data;
      if (!record?.trip || !publicVisible(record)) {
        if (record?.trip) notePrivate("trip-" + record.trip.id, entry?.etag);
        continue;
      }
      if (!publicVisible(record, user?.id)) continue;
      const listing = projection(record, user?.id, kind);
      if (!listing.story && !listing.open) continue;
      if (!id) compact(listing);
      collectListing({ listings }, record, listing, user?.id);
      // Stop after one extra public result. A cursor never reveals a private record ID.
      if (listings.length > pageSize) break scan;
    }
  }
  return Response.json(
    {
      nextCursor: listings.length > pageSize ? listings[pageSize - 1].id : null,
      listings: listings.slice(0, pageSize),
      phoneRequired: identityProviders().phone,
      trips: [],
      user: user
        ? {
            id: user.id,
            name: user.name,
            googleOnly: user.googleOnly,
            phoneVerified: !!account?.data.identities?.phone,
          }
        : null,
    },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
