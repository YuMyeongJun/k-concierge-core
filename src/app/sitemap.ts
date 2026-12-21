import type { MetadataRoute } from "next";
import { appUrl } from "@/lib/env";

/** The public pages, each with its English/Korean pair. Request and payment pages are private and left out. */
export default function sitemap(): MetadataRoute.Sitemap {
  const base = appUrl();
  const pair = (path: string, priority: number): MetadataRoute.Sitemap => {
    const languages = { en: `${base}${path || "/"}`, ko: `${base}/ko${path}` };
    return [
      { url: languages.en, changeFrequency: "weekly", priority, alternates: { languages } },
      { url: languages.ko, changeFrequency: "weekly", priority, alternates: { languages } },
    ];
  };
  return [...pair("", 1), ...pair("/request", 0.8), ...pair("/privacy", 0.2)];
}
