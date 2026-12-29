"use client";

import { useEffect, useRef, useState } from "react";
import type { PopUp } from "./scene";

// The Portfolio tile's backdrop: the portfolio is a bound book, so here it
// opens, and a paper hall stands up off the plan on its pages. Decorative, and
// not a drawing of any real project. three.js loads after the page is up;
// reduced motion shows it open and still, and without WebGL there is a picture.
export default function PopUpBook() {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const el = ref.current, tile = el?.closest<HTMLElement>("section");
    if (!el || !tile) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)");
    let book: PopUp | null = null, dead = false, visible = false, raf = 0, last = 0, t = 0, end = 0;
    const look = { x: 0, y: 0 };

    const draw = (dt: number) => {
      // Reduced motion: the finished book, looked at from a little to one side.
      if (reduce.matches) book?.frame(end + 3, 1, { x: 0, y: 0 }, false);
      else book?.frame(t, dt, look, tile.hasAttribute("data-active"));
    };
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      t += dt;
      draw(dt);
    };
    const run = () => {
      cancelAnimationFrame(raf);
      if (!book || !visible) return;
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
    const onLost = (e: Event) => { e.preventDefault(); cancelAnimationFrame(raf); setFailed(true); };
    const seen = new IntersectionObserver(([e]) => { visible = e.isIntersecting; run(); });
    const sized = new ResizeObserver(() => { book?.resize(); draw(0); });

    (async () => {
      const signature = new Image();
      signature.src = "/logos/signature.png";
      const [scene] = await Promise.all([import("./scene"), signature.decode().catch(() => {})]);
      if (dead) return;
      end = scene.DONE;
      book = scene.mount(el, signature.naturalWidth ? signature : null);
      if (!book) return setFailed(true);
      book.resize();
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
      book?.dispose();
    };
  }, []);

  return (
    <div aria-hidden className="absolute inset-x-0 top-5 bottom-9 md:top-6 md:bottom-[4.5rem]">
      {failed
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src="/landing/portfolio.webp" alt="" className="h-full w-full object-contain" />
        : <canvas ref={ref} className="absolute inset-0 h-full w-full" />}
    </div>
  );
}
