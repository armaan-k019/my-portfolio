import { notFound } from "next/navigation";
import Link from "next/link";
import { getResearchEntries, getResearchEntry } from "@/lib/mdx";
import { MDXRemote } from "next-mdx-remote/rsc";
import { Authors, PaperLinks } from "@/components/PaperFacts";

export function generateStaticParams() {
  return getResearchEntries().map((e) => ({ slug: e.slug }));
}

// A search-result-length description from the summary.
function summarize(text: string, max = 200): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > max ? `${flat.slice(0, max - 1).trimEnd()}…` : flat;
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getResearchEntry(slug);
  return entry
    ? { title: `${entry.title} | Armaan Kazi`, description: summarize(entry.abstract) }
    : { title: "Not Found" };
}

export default async function ResearchPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const entry = getResearchEntry(slug);
  if (!entry) notFound();

  return (
    <div className="max-w-3xl mx-auto px-6 py-16">
      <Link
        href="/home#research"
        className="tap text-sm text-terracotta hover:text-terracotta-dark transition-colors mb-8 inline-block"
      >
        &larr; Back to research
      </Link>
      <article>
        <header className="mb-8">
          <div className="flex items-center gap-3 mb-3 flex-wrap">
            <h1 className="font-display display-md font-semibold text-ink">{entry.title}</h1>
          </div>
          <div className="flex items-center gap-3 mb-2 flex-wrap">
            {entry.venue && (
              <span className="text-sm text-terracotta font-medium">{entry.venue}</span>
            )}
            {entry.status && (
              <span className="text-sm text-brown-light">{entry.status}</span>
            )}
          </div>
          {entry.authors && <Authors names={entry.authors} className="text-brown-light leading-relaxed mt-3" />}
          {entry.conferenceDates && <p className="meta mt-2">{entry.conferenceDates}</p>}
        </header>
        <div className="prose">
          {entry.preview && <p>{entry.preview}</p>}
          <MDXRemote source={entry.content} />
        </div>
        <PaperLinks entry={entry} />
        {entry.keywords && (
          <p className="text-xs text-brown-light mt-6">
            <span className="font-semibold text-brown">Keywords:</span> {entry.keywords}
          </p>
        )}
        {entry.footer && (
          <div className="border-t border-tan/30 pt-4 mt-6">
            <p className="text-xs text-brown-light italic">{entry.footer}</p>
          </div>
        )}
      </article>
    </div>
  );
}
