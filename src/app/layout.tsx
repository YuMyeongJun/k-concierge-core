import type { Metadata, Viewport } from "next";
import "./globals.css"; // first: declares the cascade-layer order
import { Providers } from "@/components/Providers";
import { appUrl } from "@/lib/env";
import { SEO } from "@/lib/seo";

const naverVerification = process.env.NAVER_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(appUrl()),
  title: { default: SEO.en.title, template: "%s · K-Concierge AI" },
  description: SEO.en.description,
  applicationName: "K-Concierge AI",
  openGraph: { siteName: "K-Concierge AI", type: "website", title: SEO.en.title, description: SEO.en.description },
  twitter: { card: "summary_large_image", title: SEO.en.title, description: SEO.en.description },
  // Search Console and Naver Search Advisor each hand out a code to prove the site is yours.
  verification: {
    ...(process.env.GOOGLE_SITE_VERIFICATION?.trim() ? { google: process.env.GOOGLE_SITE_VERIFICATION.trim() } : {}),
    ...(naverVerification ? { other: { "naver-site-verification": naverVerification } } : {}),
  },
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "K-Concierge", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

/**
 * Runs before first paint: applies a saved colour mode so the page never flashes
 * the wrong one, marks the document as scripted so scroll reveals may start hidden, and
 * remembers a `?ref=` tag for this tab so a request can say which channel it came from.
 */
const bootScript = `(function(){try{var d=document.documentElement;d.dataset.js="1";var m=localStorage.getItem("kc-mode");if(m==="light"||m==="dark"){d.dataset.theme=m}var r=new URLSearchParams(location.search).get("ref");if(r&&/^[a-z0-9-]{1,30}$/.test(r)){sessionStorage.setItem("kc-ref",r)}}catch(e){}})()`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: bootScript }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
