export { privateMetadata as metadata } from "@/lib/shared/search";
import Workspace from "@/features/workspace/Workspace";
export default async function Invite({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return <Workspace start="Join" codeFromPath={(await params).code} />;
}
