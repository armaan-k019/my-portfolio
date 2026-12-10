import { getBlogPost, getBlogPosts } from "@/lib/mdx";
import { ogCard, OG_CONTENT_TYPE, OG_SIZE } from "@/lib/og-card";

export const alt = "Journal post by Armaan Kazi";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export function generateStaticParams() {
  return getBlogPosts().map((post) => ({ slug: post.slug }));
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = getBlogPost(slug);
  return ogCard({ eyebrow: "Journal", title: post?.title ?? "Journal", subtitle: post?.excerpt });
}
