import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Only the public pages. Karigar accounts, confirm links, records and owner pages are private by design. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = siteUrl();
  return [
    { url: new URL("/", base).toString(), changeFrequency: "weekly", priority: 1 },
    { url: new URL("/demo", base).toString(), changeFrequency: "monthly", priority: 0.8 },
    { url: new URL("/accuracy", base).toString(), changeFrequency: "monthly", priority: 0.5 },
  ];
}
