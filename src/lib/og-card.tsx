import { ImageResponse } from "next/og";

// Social preview cards (Open Graph and Twitter). One layout for every page so
// a shared link from any section reads as the same site: paper ground, ink
// title, the forest-green rule, and the domain in small caps.
export const OG_SIZE = { width: 1200, height: 630 };
export const OG_CONTENT_TYPE = "image/png";

const PAPER = "#FBFCFA";
const INK = "#16241A";
const GREEN = "#2D5A27";
const MUTED = "#4A6B4A";

interface Card {
  eyebrow: string;
  title: string;
  subtitle?: string;
}

function clip(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

export function ogCard({ eyebrow, title, subtitle }: Card): ImageResponse {
  const titleSize = title.length < 40 ? 84 : title.length < 80 ? 64 : 50;
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          background: PAPER,
          color: INK,
          padding: "72px 80px",
          borderLeft: `16px solid ${GREEN}`,
        }}
      >
        <div style={{ display: "flex", fontSize: 26, letterSpacing: 4, textTransform: "uppercase", color: GREEN }}>
          {clip(eyebrow, 60)}
        </div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 600, lineHeight: 1.08, letterSpacing: -2 }}>
            {clip(title, 160)}
          </div>
          {subtitle && (
            <div style={{ display: "flex", fontSize: 30, lineHeight: 1.35, color: MUTED, maxWidth: 980 }}>
              {clip(subtitle, 150)}
            </div>
          )}
        </div>
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            borderTop: `2px solid rgba(45, 90, 39, 0.18)`,
            paddingTop: 24,
            fontSize: 24,
            color: MUTED,
          }}
        >
          <span>Armaan Kazi</span>
          <span style={{ letterSpacing: 3 }}>ARMAANKAZI.COM</span>
        </div>
      </div>
    ),
    OG_SIZE,
  );
}
