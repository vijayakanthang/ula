"use client";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Feed from "@/features/discovery/Feed";
const Workspace = dynamic(() => import("@/features/workspace/Workspace"));
export default function Home({
  initial,
}: {
  initial?: import("@/features/discovery/Feed").FirstPage;
}) {
  const [legacy, setLegacy] = useState<boolean | null>(null);
  useEffect(() => {
    function check() {
      if (location.hash.toLowerCase() === "#about") {
        location.replace("/about");
        return;
      }
      const code = new URLSearchParams(location.search).get("invite");
      if (code && /^[a-z0-9]{12}$/i.test(code)) {
        location.replace("/invite/" + code);
        return;
      }
      setLegacy(
        !!location.hash || new URLSearchParams(location.search).has("invite"),
      );
    }
    check();
    window.addEventListener("hashchange", check);
    return () => window.removeEventListener("hashchange", check);
  }, []);
  return legacy ? (
    <Workspace />
  ) : (
    <>
      <link
        rel="preload"
        as="image"
        href="/assets/images/heroes/hills-mobile.webp"
        media="(max-width: 628px)"
      />
      <link
        rel="preload"
        as="image"
        href="/assets/images/heroes/hills.webp"
        media="(min-width: 629px)"
      />
      <Feed initial={initial} enabled={legacy === false} />
    </>
  );
}
