"use client";

import { useEffect, useRef, useState } from "react";
import type { Mode } from "./scene";

import { COMPOSITIONS } from "./compositions";

// How to drive the drawing, per mode. Touch gets one still frame, and reduced
// motion holds the axonometric, so each hint names only what actually works.
const HINT: Record<Mode, [string, string][]> = {
  live: [["\u2194 MOVE", "slide the section cut"], ["\u2195 MOVE", "plan, axon, elevation"], ["\u2190 \u2192", "switch drawing"]],
  reduced: [["\u2194 MOVE", "slide the section cut"], ["\u2190 \u2192", "switch drawing"]],
  static: [["\u2190 \u2192", "switch drawing"]],
};
// With one composition there is nothing to switch to, so the arrows, the
// counter and their hint all drop out.
const SWITCHES = COMPOSITIONS.length > 1;
const hints = (mode: Mode) => HINT[mode].filter(([key]) => SWITCHES || key !== "\u2190 \u2192");

// Decorative canvas behind the hero text: a composition of ground and
// structure, sectioned by the pointer. three and each
// composition load on demand so the rest of the site never pays for them; if
// WebGL is missing, nothing renders and the hero stands as plain text.
// `breakup` lets the drawing come apart into points as the hero scrolls away
// (the home hero only; the chooser tile does not scroll). Reduced motion
// turns it off whatever the pointer.
export default function SectionCut({ breakup = false }: { breakup?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cutRef = useRef<HTMLSpanElement>(null);
  const viewRef = useRef<HTMLSpanElement>(null);
  const [failed, setFailed] = useState(false);
  // Set on the client with the mode, so the first frame and its readout
  // arrive together.
  const [index, setIndex] = useState<number | null>(null);
  const [contour, setContour] = useState<number | null>(null);
  // Touch and coarse pointers get one static frame; reduced motion keeps the
  // cut under the pointer but drops every autonomous movement. Re-read when
  // either preference changes while the page is open.
  const [mode, setMode] = useState<Mode | null>(null);
  const [reduced, setReduced] = useState(false);
  // Bumped when the WebGL context is lost: the canvas is keyed on it, so the
  // drawing starts over on a fresh canvas and context. A context that keeps
  // being lost gives up and leaves the hero as plain text.
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const fine = matchMedia("(pointer: fine)"), reduce = matchMedia("(prefers-reduced-motion: reduce)");
    const pick = () => {
      setMode(!fine.matches ? "static" : reduce.matches ? "reduced" : "live");
      setReduced(reduce.matches);
    };
    pick();
    setIndex(0);
    fine.addEventListener("change", pick);
    reduce.addEventListener("change", pick);
    return () => { fine.removeEventListener("change", pick); reduce.removeEventListener("change", pick); };
  }, []);

  useEffect(() => {
    if (index === null || mode === null) return;
    let dispose: (() => void) | null = null;
    let cancelled = false;
    const canvas = canvasRef.current;
    const host = canvas?.closest("section");
    const cut = cutRef.current, view = viewRef.current;
    if (!canvas || !host || !cut || !view) return;
    Promise.all([COMPOSITIONS[index](), import("./scene")])
      .then(([{ build }, { mount }]) => {
        if (cancelled) return;
        const m = build();
        setContour(m.contour ?? null);
        dispose = mount(canvas, host, mode, { cut, view }, m, () => {
          if (generation >= 2) setFailed(true);
          else setGeneration(generation + 1);
        }, breakup && !reduced);
        if (!dispose) setFailed(true);
      })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; dispose?.(); };
  }, [index, mode, generation, breakup, reduced]);

  // The renderer lives as long as its canvas: across compositions and modes,
  // released when the canvas is replaced, the hero gives up, or it unmounts. Declared after
  // the effect above so its cleanup runs after the scene's.
  useEffect(() => {
    const canvas = canvasRef.current;
    return () => { if (canvas) import("./scene").then(({ release }) => release(canvas)); };
  }, [generation, failed]);

  if (failed) return null;

  return (
    <div className="pointer-events-none md:absolute md:inset-0">
      <div aria-hidden className="relative h-[85vw] md:absolute md:inset-0 md:h-auto">
        {/* A soft wash of green and tan where the model sits, so the drawing
            reads as its own field and not as a faint texture on the page. */}
        <div data-wash className="absolute inset-0 bg-[radial-gradient(ellipse_45%_55%_at_70%_52%,color-mix(in_srgb,var(--color-terracotta)_11%,transparent),color-mix(in_srgb,var(--color-tan)_10%,transparent)_50%,transparent_78%)]" />
        <canvas key={generation} ref={canvasRef} className="absolute inset-0 w-full h-full" />
      </div>
      <div className="max-w-5xl mx-auto px-6 pb-8 md:pb-0 md:absolute md:inset-x-0 md:bottom-6 flex justify-end">
        <div className="grid justify-items-end gap-2">
          {mode !== null && hints(mode).length > 0 && (
            <div data-hint className="grid grid-cols-[auto_auto] gap-x-3 gap-y-0.5 items-baseline mb-2 pb-2 border-b border-[var(--color-line)]">
              <span className="eyebrow col-span-2 mb-1">Controls</span>
              {hints(mode).map(([key, does]) => (
                <span key={key} className="contents"><span className="meta">{key}</span><span className="coord">{does}</span></span>
              ))}
            </div>
          )}
          <dl className="grid grid-cols-[auto_auto_auto] gap-x-3 gap-y-1 items-baseline">
            {SWITCHES && (
              <>
                <dt className="meta" aria-hidden>{index === null ? "\u00a0" : `0${index + 1} / 0${COMPOSITIONS.length}`}</dt>
                <dd />
                <dd className="pointer-events-auto flex -my-1">
                  {index !== null && (
                    <>
                      <button type="button" onClick={() => setIndex((index + COMPOSITIONS.length - 1) % COMPOSITIONS.length)} aria-label={`0${((index + COMPOSITIONS.length - 1) % COMPOSITIONS.length) + 1} / 0${COMPOSITIONS.length}`} className="coord px-1.5 py-1 hover:text-terracotta-dark">&larr;</button>
                      <button type="button" onClick={() => setIndex((index + 1) % COMPOSITIONS.length)} aria-label={`0${((index + 1) % COMPOSITIONS.length) + 1} / 0${COMPOSITIONS.length}`} className="coord px-1.5 py-1 hover:text-terracotta-dark">&rarr;</button>
                    </>
                  )}
                </dd>
              </>
            )}
            <dt className="meta" aria-hidden>CONTOUR</dt><dd className="coord whitespace-pre min-w-[21ch]" aria-hidden>{contour === null ? "" : `${contour.toFixed(1)} m`}</dd><dd aria-hidden />
            <dt className="meta" aria-hidden>CUT</dt><dd className="coord whitespace-pre min-w-[21ch]" aria-hidden ref={cutRef} /><dd aria-hidden />
            <dt className="meta" aria-hidden>VIEW</dt><dd className="coord whitespace-pre min-w-[21ch]" aria-hidden ref={viewRef} /><dd aria-hidden />
          </dl>
        </div>
      </div>
    </div>
  );
}
