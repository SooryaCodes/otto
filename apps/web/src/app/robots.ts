import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

/** Signed links (a karigar's account, a confirm link, a lender's record) and owner pages stay out of search. */
export default function robots(): MetadataRoute.Robots {
  const base = siteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: ["/a$", "/a?", "/c/", "/records/", "/bench", "/board", "/lots", "/approvals", "/login", "/sample-photo"],
    },
    sitemap: new URL("/sitemap.xml", base).toString(),
  };
}
