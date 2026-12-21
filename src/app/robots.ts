import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

/** Customer request pages, payment pages, the control tower and the API are never to be indexed. */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: ["/r/", "/pay/", "/admin", "/api/"] }],
    sitemap: `${appUrl()}/sitemap.xml`,
  };
}
