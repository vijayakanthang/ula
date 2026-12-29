import { discoverable } from "../search";
import Board from "./Board";
export const metadata = discoverable(
  "/ideas",
  "Trip ideas · Ula",
  "Pitch a destination, find fellow travellers and turn an idea into a group trip.",
);
export default function Ideas() {
  return <Board />;
}
