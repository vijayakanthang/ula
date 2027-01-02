import Travelogue from "@/features/trips/Travelogue";
import { anonymousStory } from "@/server/storyReader";
import { discoverable, privateMetadata, origin } from "@/lib/shared/search";

type Props = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: Props) {
  const { slug } = await params;
  const listing = await anonymousStory(slug);
  if (!listing?.story) return privateMetadata;
  const { title, text } = listing.story;
  return discoverable(
    "/trips/public/" + slug,
    title + " · " + listing.place + " · Ula",
    text.slice(0, 160) || "Plan your own trip to " + listing.place,
    "/share/" + slug,
  );
}
export default async function Page({ params }: Props) {
  const { slug } = await params;
  const listing = await anonymousStory(slug);
  const story = listing?.story;
  return (
    <>
      {story && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "Article",
              headline: story.title,
              url: origin + "/trips/public/" + slug,
              description: story.text.slice(0, 160),
              image: origin + "/share/" + slug,
            }).replace(/</g, "\\u003c"),
          }}
        />
      )}
      <Travelogue kind="public" slug={slug} initialListing={listing} />
    </>
  );
}
