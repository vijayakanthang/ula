import { firstPage } from "./firstPage";
import Landing from "./Landing";
import { discoverable } from "./search";
export const metadata = discoverable(
  "/",
  "Ula · Plan trips with friends and meet travel buddies",
  "Find open trips and travel stories across India, compare daily costs and plan your next getaway together.",
);
export default async function Home() {
  return <Landing initial={await firstPage()} />;
}
