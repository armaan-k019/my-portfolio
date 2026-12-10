import { getResearchEntries, getResearchEntry } from "@/lib/mdx";
import { ogCard, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-card";

export const alt = "Research by Armaan Kazi";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams() {
  return getResearchEntries().map((entry) => ({ slug: entry.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getResearchEntry(slug);
  const eyebrow = entry?.conference ? `Research · ${entry.conference}` : "Research";
  return ogCard({ eyebrow, title: entry?.title ?? "Research", subtitle: entry?.authors });
}
