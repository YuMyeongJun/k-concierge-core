import type { Metadata, Viewport } from "next";
import "./globals.css"; // first: declares the cascade-layer order
import { Providers } from "@/components/Providers";

export const metadata: Metadata = {
  title: { default: "K-Concierge AI: your personal Korean AI desk", template: "%s · K-Concierge AI" },
  description:
    "A concierge desk for visitors to Korea. Korean phone reservations, clinic and beauty bookings, business interpreters, shopping and urgent local help.",
  manifest: "/manifest.webmanifest",
  appleWebApp: { capable: true, title: "K-Concierge", statusBarStyle: "default" },
};

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

/**
 * Runs before first paint: applies a saved colour mode so the page never flashes
 * the wrong one, and marks the document as scripted so scroll reveals may start hidden.
 */
const bootScript = `(function(){try{var d=document.documentElement;d.dataset.js="1";var m=localStorage.getItem("kc-mode");if(m==="light"||m==="dark"){d.dataset.theme=m}}catch(e){}})()`;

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
