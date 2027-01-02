export { privateMetadata as metadata } from "@/lib/shared/search";
import Travelogue from "@/features/trips/Travelogue";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <Travelogue kind="open" slug={(await params).slug} />;
}
