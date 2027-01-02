import { redirect } from "next/navigation";
export { privateMetadata as metadata } from "@/lib/shared/search";
export default function Saved() {
  redirect("/explore?saved=1");
}
