import Travelogue from "../../Travelogue";
export default async function Page({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  return <Travelogue kind="public" slug={(await params).slug} />;
}
