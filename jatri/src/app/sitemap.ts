import type { MetadataRoute } from "next";
import { PUBLIC_SITE_ORIGIN } from "@/lib/publicSite";

const publicPaths = [
  "/", "/book", "/fleet", "/explore", "/safety", "/faq", "/contact",
  "/terms", "/privacy", "/cookies", "/payment-terms",
  "/partner-terms", "/cancellation-refund", "/grievance",
];

export default function sitemap(): MetadataRoute.Sitemap {
  // Do not claim a page changed on every request. Add lastModified only when
  // a page has a reliable content modification date.
  return publicPaths.map((pathname) => ({
    url: new URL(pathname, PUBLIC_SITE_ORIGIN).href,
  }));
}
