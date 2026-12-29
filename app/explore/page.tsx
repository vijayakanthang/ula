import { firstPage } from "../firstPage";
import { discoverable } from "../search";
import Feed from "../Feed";
export const metadata = discoverable(
  "/explore",
  "Explore travelogues and open trips · Ula",
  "Find travel companions, compare group itineraries and discover travel costs across India.",
);
export default async function Directory() {
  return <Feed directory initial={await firstPage()} />;
}
