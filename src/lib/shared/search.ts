import type { Metadata } from "next";

// Always point previews and crawlers to the production origin.
export const origin = "https://suttrula.netlify.app";
export const privateMetadata: Metadata = {
  robots: { index: false, follow: false },
};
export function discoverable(
  path: string,
  title: string,
  description: string,
  image = "/share/ula",
): Metadata {
  const url = origin + path;
  const images = [
    { url: origin + image, width: 1200, height: 630, alt: title },
  ];
  return {
    title,
    description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      siteName: "Ula",
      url,
      title,
      description,
      images,
    },
    twitter: { card: "summary_large_image", title, description, images },
  };
}
