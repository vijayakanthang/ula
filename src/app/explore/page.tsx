import { firstPage } from "@/server/firstPage";
import { discoverable } from "@/lib/shared/search";
import Feed from "@/features/discovery/Feed";
export const metadata = discoverable(
  "/explore",
  "Explore travelogues and open trips · Ula",
  "Find travel companions, compare group itineraries and discover travel costs across India.",
);
export default async function Directory() {
  return <Feed directory initial={await firstPage()} />;
}
