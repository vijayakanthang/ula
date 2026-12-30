import { redirect } from "next/navigation";
export { privateMetadata as metadata } from "../search";
export default function Saved() {
  redirect("/explore?saved=1");
}
