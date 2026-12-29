"use client";

import { useState } from "react";
import Modal from "./Modal";
import { Authors, PaperLinks } from "./PaperFacts";
import type { ResearchEntry } from "@/lib/mdx";

const when = (date: string) =>
  date === "Ongoing" ? date : new Date(date).toLocaleDateString("en-US", { year: "numeric", month: "short", timeZone: "UTC" });

export default function ResearchSection({ entries }: { entries: ResearchEntry[] }) {
  const [selected, setSelected] = useState<ResearchEntry | null>(null);

  return (
    <>
      <div style={{ borderTop: "var(--rule)" }}>
        {entries.map((entry) => {
          return (
            <button
              key={entry.slug}
              onClick={() => setSelected(entry)}
              style={{ borderBottom: "var(--rule)" }}
              className="reveal group block w-full text-left py-5"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <h3 className="font-display text-lg font-semibold text-darkblue leading-snug mb-1 row-title group-hover:text-terracotta">{entry.title}</h3>
                  {(entry.conference || entry.status) && (
                    <p className="flex flex-wrap items-baseline gap-x-2 mb-1.5">
                      {entry.conference && (
                        <span className="text-base font-semibold text-terracotta">{entry.conference}</span>
                      )}
                      {entry.status && <span className="meta text-terracotta/80">{entry.status}</span>}
                      <span className="meta sm:hidden">{when(entry.date)}</span>
                    </p>
                  )}
                  {entry.disclaimer && (
                    <p className="text-xs text-brown-light italic mb-1.5">{entry.disclaimer}</p>
                  )}
                  {entry.authors && <Authors names={entry.authors} className="text-sm text-brown-light leading-relaxed mb-1.5" />}
                  <p className="text-sm text-brown-light leading-relaxed max-w-3xl">{entry.preview}</p>
                </div>
                <span className="meta hidden whitespace-nowrap shrink-0 mt-1 sm:block">{when(entry.date)}</span>
              </div>
            </button>
          );
        })}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} titleId="research-modal-title">
        {selected && (
          <div>
            <div className="mb-4">
              <h3 id="research-modal-title" className="font-display text-xl font-semibold text-ink leading-snug">{selected.title}</h3>
              {(selected.conference || selected.status) && (
                <p className="flex flex-wrap items-baseline gap-x-2 mt-1.5">
                  {selected.conference && (
                    <span className="text-base font-semibold text-terracotta">{selected.conference}</span>
                  )}
                  {selected.status && <span className="meta text-terracotta/80">{selected.status}</span>}
                </p>
              )}
              {selected.disclaimer && (
                <p className="text-xs text-brown-light italic mt-1.5">{selected.disclaimer}</p>
              )}
            </div>
            <hr className="rule mb-4" />

            {selected.authors && <Authors names={selected.authors} className="text-sm text-brown-light leading-relaxed mb-3" />}
            {selected.preview && <p className="text-sm text-brown leading-relaxed mb-5">{selected.preview}</p>}
            <PaperLinks entry={selected} />

            {selected.footer && (
              <p className="text-xs text-brown-light italic mt-4">{selected.footer}</p>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
