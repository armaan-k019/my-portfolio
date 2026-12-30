"use client";

import { useEffect, useRef, useState } from "react";
import type { Probe, Scene } from "./render";
import { cut, EDGES, type Slab, type World } from "./generate";
import type { Mood } from "./journey";
import type { Ask, AskSlab } from "./world.worker";

// The chooser's background: a stone hall built from a few hundred
// thousand splats, which the camera walks through slowly, from day through
// dusk and lantern light to the next morning. Where the pointer rests on it, the
// point under it is measured and its x, y, z shown.
// Decorative. three.js and the world load after the page is up; reduced motion,
// a phone (whose memory the four tiles already need), a missing or crawling GPU,
// or a failure shows a still picture of the same world.
type State = "waiting" | "live" | "still";

const STILL = "/landing/world";
const AXIS = 0.9; // metres, the length of the probe's axes

export default function WorldBackdrop() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const markRef = useRef<SVGSVGElement>(null);
  const labelRef = useRef<HTMLSpanElement>(null);
  const [state, setState] = useState<State>("waiting");
  const [reduced, setReduced] = useState<boolean | null>(null);
  const [paused, setPaused] = useState(false);
  const pausedRef = useRef(false);

  useEffect(() => {
    const q = matchMedia("(prefers-reduced-motion: reduce)");
    const read = () => setReduced(q.matches);
    read();
    q.addEventListener("change", read);
    return () => q.removeEventListener("change", read);
  }, []);

  useEffect(() => {
    if (reduced === null) return;
    const canvas = canvasRef.current, stage = canvas?.closest<HTMLElement>("[data-stage]");
    const small = Math.min(screen.width, screen.height) < 700;
    if (reduced || small || !canvas || !stage) { setState("still"); return; }
    setState("waiting");

    const fine = matchMedia("(pointer: fine)").matches;
    const ask: Ask = { quality: (navigator.hardwareConcurrency ?? 8) <= 4 ? 0.5 : 0.85, reach: 1.5 };
    let scene: Scene | null = null;
    const workers: Worker[] = [];
    let raf = 0, dead = false, visible = true;
    let tilesLeft = Infinity;
    let pointer: { x: number; y: number } | null = null, shown: Probe | null = null, tick = 0;

    // Tells the page over the world how dark it is behind it: --night runs 0 to
    // 1, --veil is the haze behind the signature, and data-night is there while
    // light ink reads better than dark, which ends sooner than it begins.
    const page = stage.parentElement ?? stage;
    const tell = (m: Pick<Mood, "night" | "reverse" | "veil"> | null) => {
      if (!m) {
        page.style.removeProperty("--night");
        page.style.removeProperty("--veil");
        page.removeAttribute("data-night");
        return;
      }
      page.style.setProperty("--night", m.night.toFixed(2));
      page.style.setProperty("--veil", m.veil.map((v) => Math.round(v * 255)).join(" "));
      page.toggleAttribute("data-night", m.reverse > (page.hasAttribute("data-night") ? 0.75 : 0.85));
    };

    // The finer world the walk needs, made in the background a slab at a time,
    // nearest first.
    const furnish = (world: World) => {
      const queue = EDGES.map((_, i) => i);
      const hands = Math.min(3, Math.max(1, (navigator.hardwareConcurrency ?? 4) - 2));
      const reach = Math.min(1.5, Math.max(0.65, (screen.width / screen.height) * 0.62));
      const next = (w: Worker) => {
        const i = queue.shift();
        if (i === undefined) return w.terminate();
        const near = EDGES[i], far = EDGES[i + 1] ?? -Infinity;
        w.onmessage = (e: MessageEvent<Slab>) => {
          if (dead) return;
          scene?.furnish(i, e.data);
          next(w);
        };
        const job: AskSlab = { quality: ask.quality, reach, piece: { near, far, base: cut(world, near, far), add: i < EDGES.length - 1 } };
        w.postMessage(job);
      };
      for (let k = 0; k < hands; k++) {
        const w = new Worker(new URL("./world.worker.ts", import.meta.url));
        // Without every slab there is nowhere to walk to: drift by the door.
        w.onerror = () => { queue.length = 0; scene?.stay(); };
        workers.push(w);
        next(w);
      }
    };

    const fail = () => {
      if (dead) return;
      cancelAnimationFrame(raf);
      workers.forEach((w) => w.terminate());
      scene?.dispose();
      scene = null;
      tell(null);
      setState("still");
    };

    // The measured point: its three axes, a line down to the floor, its x y z.
    const drawMark = () => {
      const mark = markRef.current, label = labelRef.current;
      if (!mark || !label || !scene) return;
      const on = shown !== null;
      mark.style.opacity = label.style.opacity = on ? "1" : "0";
      if (!shown) return;
      const { x, y, z } = shown;
      const o = scene.project(x, y, z);
      const ends = [[x + AXIS, y, z], [x, y + AXIS, z], [x, y, z + AXIS], [x, 0, z]] as const;
      const lines = mark.querySelectorAll("line");
      ends.forEach((e, i) => {
        const p = scene!.project(e[0], e[1], e[2]), l = lines[i];
        l.setAttribute("x1", o[0].toFixed(1)); l.setAttribute("y1", o[1].toFixed(1));
        l.setAttribute("x2", p[0].toFixed(1)); l.setAttribute("y2", p[1].toFixed(1));
      });
      const c = mark.querySelector("circle")!;
      c.setAttribute("cx", o[0].toFixed(1)); c.setAttribute("cy", o[1].toFixed(1));
      const f = (v: number) => (v < 0 ? "\u2212" : "") + Math.abs(v).toFixed(2);
      label.textContent = `x ${f(x)}  y ${f(y)}  z ${f(z)}`;
      // Beside the point, but never under a tile or off the edge.
      const right = (o[0] < tilesLeft ? tilesLeft : stage.clientWidth) - label.offsetWidth - 8;
      label.style.transform = `translate(${Math.max(8, Math.min(o[0] + 14, right)).toFixed(1)}px, ${(o[1] + 12).toFixed(1)}px)`;
    };

    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (!scene) return;
      if (pausedRef.current) {
        if (shown) { shown = null; drawMark(); }
        return;
      }
      scene.frame(now);
      if (!scene) return; // it gave up on this frame
      if (fine && ++tick % 3 === 0) {
        shown = pointer ? scene.pick(pointer.x, pointer.y) : null;
        scene.probe(shown);
      }
      drawMark();
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (visible && scene) raf = requestAnimationFrame(loop);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = stage.getBoundingClientRect();
      const x = e.clientX - r.left, y = e.clientY - r.top;
      scene?.look({ x: (x / r.width) * 2 - 1, y: 1 - (y / r.height) * 2 });
      // Over a tile the tile has the pointer, not the world behind it.
      pointer = (e.target as Element).closest("section, a, button") ? null : { x, y };
    };
    const onLeave = () => { pointer = null; scene?.look(null); };
    const onScroll = () => scene?.scroll(Math.min(1, scrollY / Math.max(1, innerHeight * 0.5)));

    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
    const measure = () => {
      const tiles = stage.querySelector("[data-tiles]");
      tilesLeft = tiles ? tiles.getBoundingClientRect().left - stage.getBoundingClientRect().left : Infinity;
    };
    const sized = new ResizeObserver(() => {
      scene?.resize();
      measure();
      // Resizing clears the canvas, and nothing else would redraw it.
      if (pausedRef.current) scene?.frame(performance.now());
    });

    const begin = async () => {
      try {
        const worker = new Worker(new URL("./world.worker.ts", import.meta.url));
        workers.push(worker);
        const built = new Promise<World>((ok, no) => {
          worker.onmessage = (e: MessageEvent<World>) => ok(e.data);
          worker.onerror = no;
        });
        worker.postMessage(ask);
        const [world, { mount }] = await Promise.all([built, import("./render")]);
        worker.terminate();
        if (dead) return;
        scene = mount(canvas, world, { onFail: fail, maxRatio: 1.5, onMood: tell });
        if (!scene) return fail();
        setState("live");
        seen.observe(stage);
        sized.observe(canvas);
        run();
        furnish(world);
      } catch {
        fail();
      }
    };
    begin();
    stage.addEventListener("pointermove", onMove);
    stage.addEventListener("pointerleave", onLeave);
    addEventListener("scroll", onScroll, { passive: true });
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      seen.disconnect();
      sized.disconnect();
      workers.forEach((w) => w.terminate());
      tell(null);
      stage.removeEventListener("pointermove", onMove);
      stage.removeEventListener("pointerleave", onLeave);
      removeEventListener("scroll", onScroll);
      scene?.dispose();
    };
  }, [reduced]);

  const still = (
    <picture>
      <source media="(max-aspect-ratio: 4/5)" srcSet={`${STILL}-phone.webp`} />
      <img src={`${STILL}-desktop.webp`} alt="" className="absolute inset-0 h-full w-full object-cover" />
    </picture>
  );

  return (
    <>
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {state === "still" && still}
        <noscript>{still}</noscript>
        {reduced === false && state !== "still" && (
          <canvas ref={canvasRef} data-world={state} className={`absolute inset-0 h-full w-full transition-opacity duration-1000 ${state === "live" ? "opacity-100" : "opacity-0"}`} />
        )}
        {/* Morning haze behind the signature, so it reads whatever drifts past. */}
        <div className="absolute inset-x-0 top-0 h-52 bg-[radial-gradient(ellipse_min(46vw,360px)_120px_at_50%_64px,rgb(var(--veil,247_250_245)/0.92)_30%,rgb(var(--veil,247_250_245)/0))] transition-opacity duration-700 in-data-night:opacity-0" />
        <div className="absolute inset-x-0 top-0 h-52 bg-[radial-gradient(ellipse_min(46vw,360px)_120px_at_50%_64px,rgba(13,19,27,0.55)_20%,rgba(13,19,27,0))] opacity-0 transition-opacity duration-700 in-data-night:opacity-100" />
        {reduced === false && (
          <>
            <svg ref={markRef} className="absolute inset-0 h-full w-full transition-opacity duration-300" style={{ opacity: 0 }}>
              <line stroke="#A65F1C" strokeWidth="1.5" />
              <line stroke="var(--color-terracotta)" strokeWidth="1.5" />
              <line className="stroke-darkblue in-data-night:stroke-[#8FC3A0]" strokeWidth="1.5" />
              <line className="stroke-ink in-data-night:stroke-[#EFF4EF]" strokeWidth="1" strokeDasharray="2 4" />
              <circle r="3" fill="var(--color-paper)" stroke="var(--color-ink)" strokeWidth="1.25" />
            </svg>
            <span ref={labelRef} className="absolute left-0 top-0 whitespace-pre bg-paper/90 px-1.5 py-0.5 font-mono text-[11px] tnum text-ink transition-opacity duration-300" style={{ opacity: 0 }} />
          </>
        )}
      </div>
      {state === "live" && (
        <button
          type="button"
          onClick={() => { pausedRef.current = !paused; setPaused(!paused); }}
          className="absolute bottom-3 left-3 z-20 bg-paper/85 px-2.5 py-1.5 font-mono text-[11px] text-ink transition-colors hover:bg-paper md:bottom-4 md:left-4"
        >
          {paused ? "Resume motion" : "Pause motion"}
        </button>
      )}
    </>
  );
}
