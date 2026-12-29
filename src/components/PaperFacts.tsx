import { Fragment } from "react";
import type { ResearchEntry } from "@/lib/mdx";

// Who wrote a paper, in the published order, with Armaan's name picked out.
export function Authors({ names, className = "" }: { names: string; className?: string }) {
  return (
    <p className={className}>
      <span className="sr-only">Authors: </span>
      {names.split(", ").map((name, i) => (
        <Fragment key={name}>
          {i > 0 && ", "}
          {name === "Armaan Kazi" ? <span className="font-semibold text-ink">{name}</span> : name}
        </Fragment>
      ))}
    </p>
  );
}

export function PaperLinks({ entry }: { entry: ResearchEntry }) {
  if (!entry.projectLink && !entry.projectLinks) return null;
  return (
    <div className="flex flex-wrap gap-2">
      {entry.projectLink && (
        <a
          href={entry.projectLink}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block px-4 py-2 text-sm font-medium bg-terracotta text-white hover:bg-terracotta-dark transition-colors"
        >
          View project &rarr;
        </a>
      )}
      {entry.projectLinks?.map((link) => (
        <a
          key={link.url}
          href={link.url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-block px-4 py-2 text-sm font-medium border border-darkblue text-darkblue hover:bg-darkblue hover:text-white transition-colors"
        >
          {link.label} &rarr;
        </a>
      ))}
    </div>
  );
}
