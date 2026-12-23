import "@fontsource-variable/bricolage-grotesque/index.css";
import "@fontsource-variable/plus-jakarta-sans/index.css";
import "./styles.css";
export const metadata = {
  manifest: "/manifest.webmanifest",
  title: "Ula · Travel together",
  description:
    "Plan your days, share expenses and keep your group's travel memories together.",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <link
          rel="preload"
          as="image"
          href="/hills-mobile.webp"
          media="(max-width: 730px)"
        />
        <link
          rel="preload"
          as="image"
          href="/hills.webp"
          media="(min-width: 731px)"
        />
      </head>
      <body>{children}</body>
    </html>
  );
}
