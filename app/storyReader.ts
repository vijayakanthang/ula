import { cache } from "react";
import { cookies } from "next/headers";
import { read } from "./api/store";
import { projection } from "./api/publication";
import { publicVisible } from "./api/safety";
import type { Listing } from "./contracts";

export async function publicStory(slug: string): Promise<Listing | undefined> {
  if (!/^[a-z0-9_-]{1,100}$/i.test(slug)) return;
  const data = (await read("trip-" + slug))?.data;
  if (!data?.trip?.story || data.trip.id !== slug || !publicVisible(data))
    return;
  const listing = projection(data, undefined, "public");
  return listing.story ? listing : undefined;
}

// Account-specific blocking and membership must be resolved by discovery.
// React's cache deduplicates metadata and page reads for just this request.
export const anonymousStory = cache(async (slug: string) => {
  if ((await cookies()).has("ula")) return;
  return publicStory(slug);
});
