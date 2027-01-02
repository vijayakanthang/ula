import Workspace from "@/features/workspace/Workspace";
import { notFound } from "next/navigation";
export { privateMetadata as metadata } from "@/lib/shared/search";

export default async function Page({
  params,
}: {
  params: Promise<{ id: string; tool?: string[] }>;
}) {
  const { id, tool = [] } = await params;
  const start = ["Home", "Plan", "Chat", "Money", "Memories", "Members"].find(
    (key) => key.toLowerCase() === (tool[0] ?? "home"),
  );
  if (
    !start ||
    tool.length > 1 ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(id) ||
    ["open", "public", "demo"].includes(id)
  )
    notFound();
  return <Workspace start={start} tripFromPath={id} />;
}
