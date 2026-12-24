import Workspace from "../../Workspace";
export default async function Invite({
  params,
}: {
  params: Promise<{ code: string }>;
}) {
  return <Workspace start="Join" codeFromPath={(await params).code} />;
}
