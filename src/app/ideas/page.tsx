import { discoverable } from "@/lib/shared/search";
import Board from "@/features/ideas/Board";
export const metadata = discoverable(
  "/ideas",
  "Trip ideas · Ula",
  "Pitch a destination, find fellow travellers and turn an idea into a group trip.",
);
export default function Ideas() {
  return <Board />;
}
