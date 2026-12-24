import Travelogue from "../../Travelogue";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <Travelogue kind="open" slug={(await params).slug} />;
}
