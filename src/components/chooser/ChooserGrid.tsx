"use client";

import { useRef, useState, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import type { Site } from "../../../content/sites";
import WorldBackdrop from "./world/WorldBackdrop";

export interface Tile {
  site: Site;
  visual: ReactNode;
  dark: boolean;
  // Tailwind classes for the tile's own surface behind the visual. See-through,
  // so the world shows softly behind it.
  surface: string;
}

// A point built world (WorldBackdrop) fills the stage, and four square tiles
// stand in a 2x2 grid at its center. Hovering a tile dims the other three and
// shows that site's line under the grid.
export default function ChooserGrid({ tiles }: { tiles: Tile[] }) {
  const [active, setActive] = useState<number | null>(null);
  // The building tile that was just clicked, which shows "Working on it".
  const [notice, setNotice] = useState<number | null>(null);
  const noticeTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const showNotice = (i: number) => {
    setNotice(i);
    clearTimeout(noticeTimer.current);
    noticeTimer.current = setTimeout(() => setNotice(null), 2400);
  };

  // The tile under the mouse leans toward it, a few degrees at most
  // (.site-tile in globals.css).
  const lean = (e: PointerEvent<HTMLElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--px", ((e.clientX - r.left) / r.width * 2 - 1).toFixed(3));
    e.currentTarget.style.setProperty("--py", ((e.clientY - r.top) / r.height * 2 - 1).toFixed(3));
  };
  const level = (e: PointerEvent<HTMLElement>) => {
    e.currentTarget.style.removeProperty("--px");
    e.currentTarget.style.removeProperty("--py");
  };

  const caption = active === null ? null : tiles[active].site;

  return (
    <div
      data-stage
      // The same air the world fades into, so nothing jumps when it arrives.
      className="relative flex-1 flex flex-col items-center justify-center px-4 pt-24 pb-6 md:pt-28 overflow-hidden upright:overflow-clip upright:justify-start upright:p-0 bg-[linear-gradient(180deg,#DEEAE5,#F7FAF5_52%,#F8FBF5)]"
    >
      {/* On a phone the world runs on behind Safari's toolbar, and this is the part
          above it: the tiles are sized to leave the birds their ground, and stay
          where they are when the toolbar goes. */}
      <div className="contents upright:sticky upright:top-0 upright:z-10 upright:flex upright:min-h-svh upright:flex-col upright:items-center upright:justify-center-safe upright:pt-24 upright:pb-20">
      <div
        data-tiles
        className="relative z-10 grid grid-cols-2 gap-3 md:gap-5 [--s:min(44vw,38vh)] upright:[--s:min(44vw,calc((100svh-15.75rem)/2))] md:[--s:min(34vw,36vh)]"
        onPointerLeave={() => setActive(null)}
      >
        {tiles.map((t, i) => (
          <section
            key={t.site.index}
            data-press
            data-active={active === i || undefined}
            style={{ "--i": i } as CSSProperties}
            onPointerMove={lean}
            onPointerLeave={level}
            // Mouse only: on an iPhone, a change made as a finger lands uses up
            // the tap, and the tile would need a second one to open.
            onPointerEnter={(e) => { if (e.pointerType === "mouse") setActive(i); }}
            onFocus={(e) => { if (e.target.matches(":focus-visible")) setActive(i); }}
            className={`site-tile group relative overflow-hidden w-[var(--s)] h-[var(--s)] ring-1 ring-ink/10 backdrop-blur-[2px] shadow-[0_2px_6px_rgba(22,36,26,0.12),0_30px_60px_-20px_rgba(22,36,26,0.5)] ${t.surface}`}
          >
            {/* After dark the tiles turn to solid paper, so what is on them still reads. */}
            <div aria-hidden className="pointer-events-none absolute inset-0 bg-[#EEF1E9] opacity-[calc(var(--night,0)*0.9)]" />
            <div className="absolute inset-0">{t.visual}</div>
            {t.dark && <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2 z-[15] bg-gradient-to-t from-[#121A16] to-transparent" />}
            <div className="site-tile-text pointer-events-none absolute inset-0 z-20 flex flex-col justify-between p-3 md:p-5">
              <div className="flex justify-between">
                <span className="flex items-baseline gap-2">
                  <span className={`coord ${t.dark ? "!text-[#3DD68C]" : "!text-ink"}`}>{t.site.index}</span>
                  {t.site.building && (
                    <span className="font-mono text-[9px] md:text-[10px] tracking-[0.14em] uppercase whitespace-nowrap px-1.5 py-0.5 bg-tan text-ink">
                      <span className="md:hidden">Building</span>
                      <span className="hidden md:inline">Under construction</span>
                    </span>
                  )}
                </span>
                <span className={`meta transition-transform duration-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 ${t.dark ? "!text-[#EFF4EF]" : "!text-darkblue"}`}>
                  {t.site.building ? null : t.site.external ? <>&#8599;</> : <>&#8594;</>}
                </span>
              </div>
              <div>
                <h2 className={`font-display font-semibold leading-none text-[clamp(1.35rem,3.2vw,2.75rem)] tracking-tight ${t.dark ? "text-[#EFF4EF]" : "text-darkblue"}`}>
                  {t.site.name}
                </h2>
                <p className={`meta mt-1.5 hidden md:block ${t.dark ? "!text-[#98A69C]" : "!text-ink"}`}>{t.site.note}</p>
              </div>
            </div>
            {/* The other tiles recede into the same haze as the world behind them,
                which also covers more of that world, so their names stay readable. */}
            <div aria-hidden className={`pointer-events-none absolute inset-0 z-20 bg-[#F3F7F1] transition-opacity duration-500 ${active === null || active === i ? "opacity-0" : "opacity-45"}`} />
            {t.site.building ? (
              <>
                <button
                  type="button"
                  onClick={() => showNotice(i)}
                  className="absolute inset-0 z-10 cursor-not-allowed"
                  aria-label={`${t.site.name}: under construction`}
                />
                <AnimatePresence>
                  {notice === i && (
                    <motion.div
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.25 }}
                      role="status"
                      className="pointer-events-none absolute inset-0 z-30 flex flex-col items-center justify-center gap-3 bg-[#0F1A12]/85"
                    >
                      <span aria-hidden className="h-3 w-2/3" style={{ backgroundImage: "repeating-linear-gradient(-45deg, var(--color-tan) 0 8px, transparent 8px 16px)" }} />
                      <span className="font-display text-[clamp(1.1rem,2.4vw,1.75rem)] font-semibold text-[#EFF4EF]">Working on it.</span>
                      <span className="meta !text-tan">Check back soon</span>
                    </motion.div>
                  )}
                </AnimatePresence>
              </>
            ) : t.site.external ? (
              <a href={t.site.href} className="absolute inset-0 z-10" aria-label={`${t.site.name}: ${t.site.blurb}`} />
            ) : (
              <Link href={t.site.href} className="absolute inset-0 z-10" aria-label={`${t.site.name}: ${t.site.blurb}`} />
            )}
          </section>
        ))}
      </div>
      <p className="relative z-10 mt-4 flex h-12 max-w-md items-start justify-center text-center text-sm leading-relaxed text-ink" aria-live="polite">
        <span className="bg-paper/90 px-3 py-1.5">
          {caption ? caption.blurb : <span className="eyebrow !text-ink">Choose a site</span>}
        </span>
      </p>
      </div>
      {/* Behind the tiles, but after them in the tab order. */}
      <WorldBackdrop />
    </div>
  );
}
