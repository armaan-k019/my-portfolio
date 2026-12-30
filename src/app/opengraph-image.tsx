import { ogCard, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-card";

// Default social preview for every page without its own.
export const alt = "Armaan Kazi: website, architecture portfolio, research lab, and workflow";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  return ogCard({
    eyebrow: "Georgia Tech · CS and Architecture",
    title: "Armaan Kazi",
    subtitle: "Website, architecture portfolio, research lab, and workflow.",
  });
}
