import { identityProviders } from "../providers";
import type { NextRequest } from "next/server";
import { identify } from "../accounts";
import { keys, read } from "../store";
import { collectListing, publicVisible } from "../safety";
import { projection } from "../publication";
import type { Listing } from "../../contracts";

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  const id = params.get("id"),
    kind = params.get("kind");
  if (
    (id !== null && !/^[a-z0-9_-]{1,100}$/i.test(id)) ||
    (kind !== null && !["public", "open"].includes(kind))
  )
    return new Response(null, { status: 400 });
  const { user, account } = await identify(req);
  const listings: Listing[] = [];
  const sources = id ? ["trip-" + id] : await keys("trip-");
  for (let offset = 0; offset < sources.length; offset += 8) {
    const batch = await Promise.all(
      sources.slice(offset, offset + 8).map((key) => read(key)),
    );
    for (const entry of batch) {
      const record = entry?.data;
      if (!record?.trip || !publicVisible(record, user?.id)) continue;
      const listing = projection(record, user?.id, kind);
      if (listing.story || listing.open)
        collectListing({ listings }, record, listing, user?.id);
    }
  }
  return Response.json(
    {
      listings,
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
