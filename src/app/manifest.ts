import type { MetadataRoute } from "next";

/** Lets visitors add the request app to their home screen. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "K-Concierge AI",
    short_name: "K-Concierge",
    description: "Your personal Korean AI desk.",
    start_url: "/request",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#0a0a0a",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
  };
}
