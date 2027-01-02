import { ImageResponse } from "next/og";
import { publicStory } from "@/server/storyReader";
export const dynamic = "force-dynamic";
// Never share personal photos or member names through social caches.
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ slug: string }> },
) {
  const { slug } = await params;
  const listing = slug === "ula" ? undefined : await publicStory(slug);
  if (slug !== "ula" && !listing?.story)
    return new Response(null, { status: 404 });
  const story = listing?.story;
  const subtitle =
    story && listing
      ? listing.place.slice(0, 36) +
        (story.days ? "   /   " + story.days + " days" : "") +
        "   /   INR " +
        Math.round(story.cost / 100).toLocaleString("en-IN") +
        " per person"
      : "Travel stories   /   Shared costs   /   Open trips";
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        padding: 68,
        background: "#fff2de",
        color: "#133c33",
        fontWeight: 700,
      }}
    >
      <div style={{ display: "flex", fontSize: 68, color: "#b83b12" }}>Ula</div>
      <div
        style={{
          display: "flex",
          fontSize: 70,
          lineHeight: 1.1,
          maxWidth: 1050,
          wordBreak: "break-word",
        }}
      >
        {story
          ? Array.from(story.title).slice(0, 62).join("")
          : "Where’s your next ula?"}
      </div>
      <div style={{ display: "flex", fontSize: 32, color: "#0e5f56" }}>
        {subtitle}
      </div>
    </div>,
    {
      width: 1200,
      height: 630,
      headers: { "Cache-Control": "private, no-store" },
    },
  );
}
