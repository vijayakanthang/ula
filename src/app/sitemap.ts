import type { MetadataRoute } from "next";
import { origin } from "@/lib/shared/search";
import { guides } from "@/features/destinations/guides";
import { keys, read } from "@/server/store";
import { publicVisible } from "@/server/safety";

export const dynamic = "force-dynamic";
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const paths = [
    "/",
    "/about",
    "/explore",
    "/ideas",
    "/terms",
    "/privacy",
    ...guides.map((g) => "/destinations/" + g.slug),
  ];
  const ids = await keys("trip-");
  for (let i = 0; i < ids.length; i += 8) {
    const entries = await Promise.all(ids.slice(i, i + 8).map(read));
    for (const row of entries) {
      const data = row?.data;
      if (
        data?.trip?.story &&
        (!data.published_trips || data.published_trips.story) &&
        publicVisible(data) &&
        /^[a-z0-9_-]{1,100}$/i.test(data.trip.id)
      )
        paths.push("/trips/public/" + data.trip.id);
    }
  }
  return paths.map((path) => ({ url: origin + path }));
}
