"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import Modal from "./Modal";
import { workEntries, SHOW_WORK_SUMMARIES, type WorkEntry } from "../../content/work";

function LogoWithFallback({ src, alt, imageClassName }: { src: string; alt: string; imageClassName?: string }) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return (
      <span className="text-sm font-semibold text-center leading-snug text-darkblue">
        {alt}
      </span>
    );
  }

  return (
    <Image
      src={src}
      alt={alt}
      width={160}
      height={100}
      className={imageClassName ?? "object-contain max-h-20 w-auto"}
      onError={() => setFailed(true)}
    />
  );
}

// A role string like "A → B" is a progression; split it into its steps.
const steps = (role: string) => role.split("→").map((t) => t.trim());

const columns = [
  { title: "Professional", entries: workEntries.filter((e) => !e.type) },
  { title: "Organizations", entries: workEntries.filter((e) => e.type === "studentOrg") },
  { title: "Research", entries: workEntries.filter((e) => e.type === "research") },
  { title: "Awards", entries: workEntries.filter((e) => e.type === "award") },
].filter((col) => col.entries.length > 0);

// Still going, by its own dates. These get a thin green outline.
const isCurrent = (entry: WorkEntry) => /present|ongoing/i.test(entry.dates);

// Static class names so Tailwind generates them.
const lgCols: Record<number, string> = { 3: "lg:grid-cols-3", 4: "lg:grid-cols-4 lg:gap-x-8" };

export default function WorkSection() {
  const [selected, setSelected] = useState<WorkEntry | null>(null);

  return (
    <>
      <div className={`grid md:grid-cols-2 ${lgCols[columns.length] ?? "lg:grid-cols-3"} gap-x-12 gap-y-14`}>
        {columns.map((col) => (
          <section key={col.title}>
            <h2 className="font-display text-xl font-semibold text-ink mb-1">{col.title}</h2>
            <hr className="rule mb-2" />
            <ul className="divide-y divide-line">
              {col.entries.map((entry) => {
                const roles = steps(entry.role);
                const current = isCurrent(entry);
                return (
                  <li key={entry.name} className={`reveal ${current ? "py-1.5" : ""}`}>
                    <button
                      onClick={() => setSelected(entry)}
                      aria-haspopup="dialog"
                      className={`group grid w-full max-md:w-[calc(100%+1rem)] grid-cols-[1fr_auto] items-baseline gap-x-3 -mx-2 px-2 text-left cursor-pointer transition-colors hover:bg-terracotta/5 focus-visible:bg-terracotta/5 ${current ? "py-2.5 ring-1 ring-terracotta/45" : "py-4"}`}
                    >
                      <span className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                        <span className="font-display text-lg font-semibold text-ink group-hover:text-terracotta group-focus-visible:text-terracotta row-title">
                          {entry.name}
                        </span>
                        {roles.length === 1 ? (
                          <>
                            {entry.role && <span className="text-sm text-brown-light">{entry.role}</span>}
                            {entry.dates && <span className="meta whitespace-nowrap basis-full">{entry.dates}</span>}
                          </>
                        ) : (
                          <span className="flex flex-col gap-0.5">
                            {roles.map((r, i) => (
                              <span key={r} className="text-sm text-brown-light" style={{ paddingLeft: `${i}rem` }}>
                                {i > 0 && <span className="text-terracotta mr-1.5">&rarr;</span>}
                                {r}
                              </span>
                            ))}
                            <span className="meta whitespace-nowrap mt-1">{entry.dates}</span>
                          </span>
                        )}
                      </span>
                      <span aria-hidden className="meta text-sm leading-none transition-[color,rotate] duration-300 ease-[var(--ease-out-expo)] group-hover:rotate-90 group-hover:text-terracotta group-focus-visible:rotate-90 group-focus-visible:text-terracotta">+</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>

      <Modal open={!!selected} onClose={() => setSelected(null)} titleId="work-modal-title">
        {selected && (
          <div>
            <div className="flex items-center gap-4 mb-4">
              {selected.logo && (
                <div className="w-10 h-10 flex items-center justify-center overflow-hidden">
                  <LogoWithFallback src={selected.logo} alt={selected.name} imageClassName="object-contain max-h-10 max-w-10 w-auto h-auto" />
                </div>
              )}
              <div>
                <h3 id="work-modal-title" className="font-display text-xl font-semibold text-ink">
                  {selected.link ? (
                    <a
                      href={selected.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="underline underline-offset-4 decoration-1 decoration-terracotta/50 hover:text-terracotta hover:decoration-terracotta transition-colors"
                    >
                      {selected.name}
                      <span aria-hidden className="ml-1.5 text-base text-terracotta">&#8599;</span>
                      <span className="sr-only"> (opens in a new tab)</span>
                    </a>
                  ) : (
                    selected.name
                  )}
                </h3>
                {steps(selected.role).map((r, i) => (
                  <p key={r} className="text-sm text-brown-light" style={{ paddingLeft: `${i}rem` }}>
                    {i > 0 && <span className="text-terracotta mr-1.5">&rarr;</span>}
                    {r}
                  </p>
                ))}
              </div>
            </div>
            <hr className="rule mb-4" />
            {selected.dates && <p className="text-xs text-brown-light mb-4">{selected.dates}</p>}
            {SHOW_WORK_SUMMARIES && <p className="text-sm text-brown-light">{selected.summary}</p>}
            {selected.links && (
              <div className="flex flex-wrap gap-x-5 gap-y-2 mt-5">
                {selected.links.map((link) =>
                  link.url.startsWith("/") ? (
                    <Link
                      key={link.url}
                      href={link.url}
                      className="text-sm font-medium text-terracotta underline underline-offset-4 decoration-1 hover:text-terracotta-dark transition-colors"
                    >
                      {link.label}{" "}&rarr;
                    </Link>
                  ) : (
                    <a
                      key={link.url}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm font-medium text-terracotta underline underline-offset-4 decoration-1 hover:text-terracotta-dark transition-colors"
                    >
                      {link.label}{" "}&rarr;
                    </a>
                  ),
                )}
              </div>
            )}
          </div>
        )}
      </Modal>
    </>
  );
}
