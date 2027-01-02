import type { MetadataRoute } from "next";
import { origin } from "@/lib/shared/search";
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/api/", "/auth/"] },
    sitemap: origin + "/sitemap.xml",
  };
}
