import { firstPage } from "@/server/firstPage";
import Landing from "@/features/landing/Landing";
import { discoverable } from "@/lib/shared/search";
export const metadata = discoverable(
  "/",
  "Ula · Plan trips with friends and meet travel buddies",
  "Find open trips and travel stories across India, compare daily costs and plan your next getaway together.",
);
export default async function Home() {
  return <Landing initial={await firstPage()} />;
}
