import { projects } from "../../../../content/projects";
import { ogCard, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-card";

// Bespoke project page, so the [slug] card does not apply here.
export const alt = "Project by Armaan Kazi";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default function Image() {
  const project = projects.find((p) => p.slug === "options-consistency");
  return ogCard({ eyebrow: "Project", title: project?.title ?? "Project", subtitle: project?.blurb });
}
