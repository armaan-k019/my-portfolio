"use client";

import { useEffect, useRef, useState } from "react";

// Runs a three.js scene behind a tile: loads it after the page is up, draws only
// while the tile is on screen, and passes on where the pointer is. Reduced motion
// gets one settled frame, and no WebGL gets a picture of that same frame.
export interface Scene {
  // t is seconds since the scene began; look is the pointer, -1 to 1 across the
  // tile; over is whether this tile is the one pointed at or focused.
  frame(t: number, dt: number, look: { x: number; y: number }, over: boolean): void;
  resize(): void;
  dispose(): void;
}
export interface SceneModule {
  STILL: number; // a moment, in seconds, that stands for the whole as a still
  mount(el: HTMLCanvasElement): Scene | null | Promise<Scene | null>;
}

export default function TileScene({ load, still }: { load: () => Promise<SceneModule>; still: string }) {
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
      const mod = await load();
      if (dead) return;
      end = mod.STILL;
      const made = await mod.mount(el);
      if (dead) return made?.dispose();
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
  }, [load]);

  return failed
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={still} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover" />
    : <canvas ref={ref} aria-hidden className="absolute inset-0 h-full w-full" />;
}
