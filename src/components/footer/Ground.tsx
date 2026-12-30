"use client";

import { useEffect, useRef } from "react";
import { frameFor, groundAt, place, project, scatter, TONES, type Cloud } from "./terrain";

// The ground the page ends on: a section through the Georgia Tech campus,
// drawn like the hero's (a heavy cut line, hatched below) with the land north
// of it as a point cloud behind. The links hang from the line as stations, the
// guide birds come to stand on it (data-perch), and where a mouse points the
// land gives its real coordinates and height. Draws only when something
// changes. Reduced motion starts it finished.

const INKS: [string, number][] = [ // color, opacity; see TONES in terrain.ts
  ["45,90,39", 0.7], ["74,122,68", 0.62], ["107,158,104", 0.58], ["107,158,104", 0.4],
  ["22,36,26", 0.85], ["45,90,39", 0.75],
];
const ARRIVE_MS = 1700;
const REACH = 16; // px from the pointer to the nearest point

const ease = (t: number) => 1 - Math.pow(1 - t, 4);
const clamp = (t: number) => Math.min(1, Math.max(0, t));

export default function Ground() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const readingRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current, reading = readingRef.current, footer = canvas?.closest("footer");
    const ctx = canvas?.getContext("2d");
    if (!canvas || !reading || !footer || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)"), mouse = matchMedia("(hover: hover) and (pointer: fine)");
    let w = 0, h = 0, ratio = 1, frame = frameFor(1), cloud: Cloud = scatter(0, 0), density = 0, xy = new Float32Array(0);
    let stations: { x: number; top: number; el: Element }[] = [];
    let arrived = still.matches ? 1 : 0, started = 0, raf = 0, probe = -1, lit: Element | null = null;

    const layout = () => {
      const box = footer.getBoundingClientRect();
      if (!box.width) return;
      ratio = Math.min(devicePixelRatio || 1, 2);
      const count = box.width < 640 ? 6500 : Math.min(18000, Math.round(box.width * 13));
      // The points are about to move, so what was being read no longer holds.
      probe = -1;
      reading.style.opacity = "0";
      w = box.width; h = box.height;
      frame = frameFor(w);
      canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio);
      if (count !== density) cloud = scatter((density = count), box.width < 640 ? 120 : 250);
      xy = new Float32Array(cloud.count * 2);
      for (let i = 0; i < cloud.count; i++) xy.set(project(frame, cloud.spot[i * 3], cloud.spot[i * 3 + 1], cloud.spot[i * 3 + 2]), i * 2);
      // Links on one line each get a stake from the ground; wrapped ones don't.
      const links = [...footer.querySelectorAll("[data-station]")].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left - box.left + r.width / 2, top: r.top - box.top, el };
      });
      stations = links.every((l) => Math.abs(l.top - links[0].top) < 2) ? links : [];
      // Where the birds stand, for BirdGuide: they keep to the right edge.
      footer.dataset.perch = groundAt(frame, w - (w < 640 ? 74 : 108)).toFixed(1);
      draw();
    };

    const draw = () => {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      ctx.clearRect(0, 0, w, h);
      if (arrived <= 0) return;
      // The land behind, tone by tone. It arrives from the west with the line.
      const dot = w < 640 ? 1.1 : 1.25;
      for (let tone = 0; tone < TONES; tone++) {
        const [rgb, alpha] = INKS[tone];
        ctx.fillStyle = `rgb(${rgb})`;
        const size = tone === 4 ? dot * 1.1 : tone === 5 ? dot * 0.85 : dot;
        // Four steps of haze by distance keeps color changes few.
        for (let haze = 0; haze < 4; haze++) {
          ctx.globalAlpha = alpha * (1 - haze * 0.22);
          for (let i = 0; i < cloud.count; i++) {
            if (cloud.tone[i] !== tone) continue;
            const north = cloud.spot[i * 3 + 1];
            if (Math.min(3, Math.floor(north * 4)) !== haze) continue;
            const t = arrived >= 1 ? 1 : ease(clamp((arrived * 1.9 - cloud.spot[i * 3] * 0.6 - cloud.loose[i] * 0.3)));
            if (t <= 0) continue;
            // At its edges the survey stops, so the land thins out.
            const u = cloud.spot[i * 3], rim = Math.max((north - 0.76) * 3.6, north * (0.09 - Math.min(u, 1 - u)) * 14);
            if (cloud.loose[i] < rim) continue;
            const fall = (1 - t) * (24 + cloud.loose[i] * 60);
            ctx.fillRect(xy[i * 2] - size / 2, xy[i * 2 + 1] - fall - size / 2, size, size);
          }
        }
      }
      ctx.globalAlpha = 1;

      const edge = arrived >= 1 ? w : ease(clamp(arrived * 1.25)) * w;
      // The earth, hatched as the hero hatches its cut, each stroke fading out.
      ctx.lineWidth = 1;
      for (let x = -20; x < edge + 24; x += w < 640 ? 7 : 8) {
        const y = groundAt(frame, x), run = w < 640 ? 17 : 24;
        const fade = ctx.createLinearGradient(x, y, x - run, y + run);
        fade.addColorStop(0, "rgba(45,90,39,0.55)");
        fade.addColorStop(1, "rgba(45,90,39,0)");
        ctx.strokeStyle = fade;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x - run, y + run); ctx.stroke();
      }
      for (const s of stations) {
        if (s.x > edge) continue;
        const on = s.el === lit, y = groundAt(frame, s.x);
        ctx.strokeStyle = on ? "#A65F1C" : "rgba(45,90,39,0.5)";
        ctx.lineWidth = on ? 1.5 : 1;
        ctx.beginPath(); ctx.moveTo(s.x, y - (on ? 16 : 0)); ctx.lineTo(s.x, s.top - 3); ctx.stroke();
      }
      // The cut.
      ctx.strokeStyle = "#2D5A27";
      ctx.lineWidth = w < 640 ? 2.5 : 3;
      ctx.lineJoin = "round";
      ctx.beginPath();
      for (let x = 0; x <= edge; x += 3) ctx.lineTo(x, groundAt(frame, x));
      if (edge >= w) ctx.lineTo(w, groundAt(frame, w));
      ctx.stroke();
      for (const s of stations) {
        if (s.x > edge) continue;
        const on = s.el === lit, y = groundAt(frame, s.x);
        ctx.beginPath();
        ctx.arc(s.x, on ? y - 16 : y, on ? 4 : 3, 0, Math.PI * 2);
        ctx.fillStyle = on ? "#A65F1C" : "#FBFCFA";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = on ? "#A65F1C" : "#2D5A27";
        ctx.stroke();
      }
      if (probe >= 0) {
        const x = xy[probe * 2], y = xy[probe * 2 + 1];
        ctx.strokeStyle = ctx.fillStyle = "#A65F1C";
        ctx.lineWidth = 1.25;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 22); ctx.stroke();
        ctx.beginPath(); ctx.arc(x, y, 2.6, 0, Math.PI * 2); ctx.fill();
      }
    };
    // While the ground is arriving every frame is drawn anyway, and taking its
    // place would leave it half finished.
    const arriving = () => started > 0 && arrived < 1;
    const redraw = () => {
      if (arriving()) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(draw);
    };

    const arrive = (now: number) => {
      arrived = clamp((now - started) / ARRIVE_MS);
      draw();
      if (arrived < 1) raf = requestAnimationFrame(arrive);
    };
    const seen = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting) return;
      seen.disconnect();
      if (arrived < 1) { cancelAnimationFrame(raf); started = performance.now(); raf = requestAnimationFrame(arrive); }
    }, { threshold: 0.25 });

    const read = (x: number, y: number) => {
      let best = -1, near = REACH * REACH;
      for (let i = 0; i < cloud.count; i++) {
        const d = (xy[i * 2] - x) ** 2 + (xy[i * 2 + 1] - y) ** 2;
        if (d < near) { near = d; best = i; }
      }
      if (best === probe) return;
      probe = best;
      reading.style.opacity = best < 0 ? "0" : "1";
      if (best >= 0) {
        const [u, north, metres] = cloud.spot.subarray(best * 3, best * 3 + 3), p = place(u, north);
        reading.textContent = `${p.lat.toFixed(4)}° N  ${Math.abs(p.lng).toFixed(4)}° W  ${metres.toFixed(1)} m`;
        const half = reading.offsetWidth / 2 + 6;
        reading.style.transform = `translate(${(Math.min(w - half, Math.max(half, xy[best * 2])) - half + 6).toFixed(1)}px, ${(xy[best * 2 + 1] - 46).toFixed(1)}px)`;
      }
      redraw();
    };
    const onMove = (e: PointerEvent) => {
      if (!mouse.matches || e.pointerType !== "mouse" || arrived < 1) return;
      const r = footer.getBoundingClientRect();
      read(e.clientX - r.left, e.clientY - r.top);
    };
    const onLeave = () => read(-999, -999);
    const onLink = (e: Event) => {
      const el = e.type === "pointerout" || e.type === "focusout" ? null : (e.target as Element).closest("[data-station]");
      if (el !== lit) { lit = el; redraw(); }
    };
    const onStill = () => { if (still.matches && arrived < 1) { arrived = 1; redraw(); } };

    layout();
    const sized = new ResizeObserver(layout);
    sized.observe(footer);
    // Link widths settle once the typeface is in.
    document.fonts.ready.then(layout);
    seen.observe(footer);
    footer.addEventListener("pointermove", onMove);
    footer.addEventListener("pointerleave", onLeave);
    for (const t of ["pointerover", "pointerout", "focusin", "focusout"]) footer.addEventListener(t, onLink);
    still.addEventListener("change", onStill);
    return () => {
      cancelAnimationFrame(raf);
      sized.disconnect();
      seen.disconnect();
      footer.removeEventListener("pointermove", onMove);
      footer.removeEventListener("pointerleave", onLeave);
      for (const t of ["pointerover", "pointerout", "focusin", "focusout"]) footer.removeEventListener(t, onLink);
      still.removeEventListener("change", onStill);
      delete footer.dataset.perch;
    };
  }, []);

  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      <span ref={readingRef} className="absolute left-0 top-0 whitespace-pre bg-paper px-1.5 py-0.5 font-mono text-[11px] tnum text-ink transition-opacity duration-200" style={{ opacity: 0 }} />
    </div>
  );
}
