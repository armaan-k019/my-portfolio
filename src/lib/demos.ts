// Passwords are stored client-side and are not cryptographically secure.
// This is intentional - this is a portfolio demo system, not a security-critical application.
// Do not store sensitive information in demo pages.

export interface DemoConfig {
  company: string;
  role: string;
  accentColor: string;
  logo?: string;
  headline: string;
  pitch: string;
  url: string; // where the code leads
}

export const demos: Record<string, DemoConfig> = {
  // ── Mayo Dental Family Dentistry - website redesign client deliverable ──────
  "mayodentalkeer": {
    company: "Mayo Dental Family Dentistry",
    role: "Web Design Client",
    accentColor: "#2B7A78",
    headline: "Website redesign for a real dental practice",
    pitch: "A full website redesign for Mayo Dental Family Dentistry - a real client deliverable, not a concept.",
    url: "/demos/mayo-dental",
  },

  // ── Midjourney — prompt autopsy + 3D parallax viewer ──────────────────────
  "midjourney": {
    company: "Midjourney",
    role: "Prompt Research",
    accentColor: "#FF3366",
    headline: "Prompt Autopsy + 3D Parallax",
    pitch: "Paste any Midjourney prompt and image URL. Get a full token-by-token autopsy showing which words drove which visual choices, a reusable style DNA block, and a live 3D parallax scene reconstructed from your image.",
    url: "/demos/midjourney",
  },

  // ── Terranox: access code only, not on the public grid ───────────────────
  "terranox_2026": {
    company: "Terranox",
    role: "Exploration Analytics",
    accentColor: "#B8862A",
    headline: "Where to drill next",
    pitch: "A survey planner that weighs geochemistry, geophysics, and drilling against a budget, then argues for one next move and shows what it would take to change its mind.",
    url: "/demos/terranox",
  },

  // ── Whop: access code only, not on the public grid ───────────────────────
  "whop_2026": {
    company: "Whop",
    role: "Growth Engineering",
    accentColor: "#FF6243",
    headline: "Page Roaster",
    pitch: "Paste a Whop product page and get a blunt read on the copy, pricing, conversion path, and affiliate setup, with specific rewrites rather than generic advice.",
    url: "/demos/whop",
  },
};
