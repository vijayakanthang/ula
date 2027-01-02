export { privateMetadata as metadata } from "@/lib/shared/search";
import Workspace from "@/features/workspace/Workspace";
export default function Page() {
  return <Workspace start="Notifications" />;
}
