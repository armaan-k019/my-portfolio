"use client";

import { usePathname } from "next/navigation";
import { sectionFor } from "@/lib/sections";

// The Website section is set in one plain sans, Inter, headings and labels
// included. This marks its pages; the rules, with the sizes and spacing that
// suit a sans, are under "Plain type" in globals.css. The chooser at / and the
// other sections keep the serif and the monospace.
export default function PlainType() {
  const pathname = usePathname();
  if (pathname === "/" || sectionFor(pathname).id !== "website") return null;
  return <span hidden className="plain-type" />;
}
