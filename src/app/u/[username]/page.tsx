import Community from "@/features/community/Community";
export const metadata = {
  title: "Traveller profile · Ula",
  robots: { index: false, follow: false },
};
export default async function Page({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  return <Community handle={(await params).username} />;
}
