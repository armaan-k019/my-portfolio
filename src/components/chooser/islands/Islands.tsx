"use client";

import { useEffect, useRef, useState } from "react";
import type { Scene } from "./scene";

// The Portfolio tile's backdrop: floating islands from the sketchbook (scene.ts).
// three.js loads after the page is up, and draws only while the tile is on screen.
// Reduced motion gets one settled frame, and no WebGL gets a picture of it.
export default function Islands({ building = "house" }: { building?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current, tile = el?.closest<HTMLElement>("section");
    if (!el || !tile) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let scene: Scene | null = null, dead = false, visible = false, raf = 0, last = 0, t = 0, end = 0;
    const look = { x: 0, y: 0 };

    const draw = (dt: number) => {
      if (reduce.matches) scene?.frame(end, 0, { x: 0, y: 0 }, false);
      else scene?.frame(t, dt, look, tile.hasAttribute("data-active"));
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      t += dt;
      draw(dt);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (!scene || !visible) return;
      if (reduce.matches) return draw(0);
      last = performance.now();
      raf = requestAnimationFrame(loop);
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      const r = tile.getBoundingClientRect();
      look.x = ((e.clientX - r.left) / r.width) * 2 - 1;
      look.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    };
    const onLeave = () => { look.x = look.y = 0; };
    // The picture takes over for good, so the scene goes.
    const onLost = () => { cancelAnimationFrame(raf); scene?.dispose(); scene = null; setFailed(true); };
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
    const sized = new ResizeObserver(() => { scene?.resize(); draw(0); });

    (async () => {
      const mod = await import("./scene");
      if (dead) return;
      end = mod.STILL;
      const made = mod.mount(el, building);
      if (!made) return setFailed(true);
      scene = made;
      scene.resize();
      seen.observe(el);
      sized.observe(el);
    })().catch(() => { if (!dead) setFailed(true); });

    tile.addEventListener("pointermove", onMove);
    tile.addEventListener("pointerleave", onLeave);
    el.addEventListener("webglcontextlost", onLost);
    reduce.addEventListener("change", run);
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      seen.disconnect();
      sized.disconnect();
      tile.removeEventListener("pointermove", onMove);
      tile.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("webglcontextlost", onLost);
      reduce.removeEventListener("change", run);
      scene?.dispose();
    };
  }, [building]);

  return failed
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={`/landing/portfolio${building === "house" ? "" : `-${building}`}.webp`} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
    : <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
