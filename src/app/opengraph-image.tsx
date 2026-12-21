import { ImageResponse } from "next/og";

export const alt = "K-Concierge AI: restaurant reservations in Korea, made for you in Korean";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** The card shown when the site is shared in a chat or on social media. */
export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between", padding: 72, background: "#0a0a0a", color: "#ffffff" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 20 }}>
          <div style={{ width: 64, height: 64, borderRadius: 16, background: "#ffffff", color: "#0a0a0a", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 38, fontWeight: 700 }}>K</div>
          <div style={{ fontSize: 34, fontWeight: 600 }}>K-Concierge AI</div>
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ fontSize: 76, fontWeight: 700, lineHeight: 1.08, letterSpacing: -2 }}>We book your table in Korea. In Korean.</div>
          <div style={{ fontSize: 34, color: "#b5b5b5" }}>Tell us what you want to eat. We find the place and make the call.</div>
        </div>
        <div style={{ display: "flex", fontSize: 30, color: "#b5b5b5" }}>kconcierge.app</div>
      </div>
    ),
    size,
  );
}
