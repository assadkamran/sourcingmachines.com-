import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/seo";

// Private pages are not listed here. They need a sign-in and answer with noindex,
// which a search engine can only see if it may open them.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
