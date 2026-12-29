"use client";

import { useEffect, useRef } from "react";

// The Lab tile's backdrop: the lab's own map of papers, swaying slowly, drawn
// the way the lab draws it. Each bead is a paper in its field's color, each
// curve a link that crosses from one field to another, shading from one color
// to the other, with a signal travelling along a few of them. The fine dust is
// texture around the papers, not data. The papers and links are a reduced copy
// of the committed corvid snapshot (see labFieldData in src/lib/corvid.ts).
// Decorative only. Reduced motion draws one frame.
export interface LabFieldData {
  colors: string[]; // "r, g, b"
  points: [x: number, y: number, z: number, color: number][]; // within a unit sphere
  links: [from: number, to: number][]; // only between different fields
}

const GROUND = "244, 248, 241"; // what the far side sinks into
const TILT = 0.12;
const SWAY = 0.55;       // radians either side of the map's widest face
const SWAY_MS = 46_000;  // one full sway
const DEPTH = 3.4;       // camera distance, in map radii
const PULSE_EVERY = 9;   // one link in this many carries a signal
const PULSE_MS = 4200;
const DUST_PER_POINT = 16;
const BEAD = 48;         // sprite size, px

// A lit bead: highlight up and to the left, shaded edge.
function beadSprite(color: string) {
  const s = document.createElement("canvas");
  s.width = s.height = BEAD;
  const g = s.getContext("2d")!;
  const c = BEAD / 2;
  const [r, gr, b] = color.split(",").map(Number);
  const mix = (to: number, k: number) => [r, gr, b].map((v) => Math.round(v + (to - v) * k)).join(", ");
  const grad = g.createRadialGradient(c * 0.68, c * 0.6, 0, c, c, c);
  grad.addColorStop(0, `rgb(${mix(255, 0.82)})`);
  grad.addColorStop(0.3, `rgb(${mix(255, 0.3)})`);
  grad.addColorStop(0.62, `rgb(${color})`);
  grad.addColorStop(1, `rgb(${mix(0, 0.42)})`);
  g.fillStyle = grad;
  g.beginPath();
  g.arc(c, c, c - 1, 0, Math.PI * 2);
  g.fill();
  return s;
}

function glowSprite(color: string) {
  const s = document.createElement("canvas");
  s.width = s.height = 64;
  const g = s.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, `rgba(${color}, 0.3)`);
  grad.addColorStop(0.4, `rgba(${color}, 0.09)`);
  grad.addColorStop(1, `rgba(${color}, 0)`);
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return s;
}

export default function LabField({ data }: { data: LabFieldData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { colors, points, links } = data;
    const beads = colors.map(beadSprite);
    const glows = colors.map(glowSprite);
    let w = 0, h = 0, raf = 0;

    // Dust, scattered close around each paper. Seeded, so it is the same on
    // every load.
    let seed = 7;
    const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const spread = () => (rand() + rand() + rand() - 1.5) * 0.15;
    const all: LabFieldData["points"] = [...points];
    for (const [x, y, z, c] of points)
      for (let k = 0; k < DUST_PER_POINT; k++) all.push([x + spread(), y + spread(), z + spread(), c]);

    const sx = new Float32Array(all.length);
    const sy = new Float32Array(all.length);
    const near = new Float32Array(all.length); // 0 far, 1 near
    const order = points.map((_, i) => i);

    const resize = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const draw = (t: number) => {
      const a = SWAY * Math.sin((t / SWAY_MS) * Math.PI * 2);
      const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(TILT), st = Math.sin(TILT);
      // Sits above the tile's title, which takes the bottom of the square.
      const cx = w / 2, cy = h * 0.42, scale = Math.min(w, h) * 0.43;
      all.forEach(([x, y, z], i) => {
        const rx = x * ca + z * sa, rz = z * ca - x * sa;
        const ry = y * ct - rz * st, d = y * st + rz * ct;
        const p = DEPTH / (DEPTH - d);
        sx[i] = cx + rx * scale * p;
        sy[i] = cy - ry * scale * p;
        near[i] = Math.min(1, Math.max(0, (d + 1) / 2));
      });
      const unit = Math.max(0.75, Math.min(w, h) / 320);

      const ground = ctx.createRadialGradient(cx, cy, 0, cx, cy, Math.max(w, h) * 0.75);
      ground.addColorStop(0, "#FFFFFF");
      ground.addColorStop(0.5, `rgb(${GROUND})`);
      ground.addColorStop(1, "#E6EFE1");
      ctx.fillStyle = ground;
      ctx.fillRect(0, 0, w, h);

      points.forEach(([, , , c], i) => {
        const r = (8 + near[i] * 8) * unit;
        ctx.globalAlpha = 0.2 + near[i] * 0.3;
        ctx.drawImage(glows[c], sx[i] - r, sy[i] - r, r * 2, r * 2);
      });

      for (let i = points.length; i < all.length; i++) {
        ctx.globalAlpha = 0.2 + near[i] * 0.45;
        ctx.fillStyle = `rgb(${colors[all[i][3]]})`;
        const s = (0.45 + near[i] * 0.5) * unit;
        ctx.fillRect(sx[i], sy[i], s, s);
      }
      ctx.globalAlpha = 1;

      ctx.lineCap = "round";
      links.forEach(([i, j], k) => {
        // Bow each link outward from the middle of the map.
        const qx = (sx[i] + sx[j]) / 2 + ((sx[i] + sx[j]) / 2 - cx) * 0.22;
        const qy = (sy[i] + sy[j]) / 2 + ((sy[i] + sy[j]) / 2 - cy) * 0.22;
        const depth = (near[i] + near[j]) / 2;
        const grad = ctx.createLinearGradient(sx[i], sy[i], sx[j], sy[j]);
        const alpha = 0.16 + 0.4 * depth;
        grad.addColorStop(0, `rgba(${colors[points[i][3]]}, ${alpha})`);
        grad.addColorStop(1, `rgba(${colors[points[j][3]]}, ${alpha})`);
        ctx.strokeStyle = grad;
        ctx.lineWidth = (0.45 + 0.55 * depth) * unit;
        ctx.beginPath();
        ctx.moveTo(sx[i], sy[i]);
        ctx.quadraticCurveTo(qx, qy, sx[j], sy[j]);
        ctx.stroke();
        if (still || k % PULSE_EVERY) return;
        const u = (t / PULSE_MS + k * 0.137) % 1, v = 1 - u;
        ctx.fillStyle = `rgba(${colors[points[u < 0.5 ? i : j][3]]}, ${Math.sin(u * Math.PI)})`;
        ctx.beginPath();
        ctx.arc(v * v * sx[i] + 2 * v * u * qx + u * u * sx[j], v * v * sy[i] + 2 * v * u * qy + u * u * sy[j], 1.5 * unit, 0, Math.PI * 2);
        ctx.fill();
      });

      // Far beads first, so near ones sit in front.
      order.sort((i, j) => near[i] - near[j]);
      for (const i of order) {
        const r = (1 + near[i] * 1.15) * unit;
        ctx.globalAlpha = 0.4 + near[i] * 0.6;
        ctx.drawImage(beads[points[i][3]], sx[i] - r, sy[i] - r, r * 2, r * 2);
      }
      ctx.globalAlpha = 1;

      // The foot fades out under the tile's title.
      const fade = ctx.createLinearGradient(0, h * 0.6, 0, h * 0.9);
      fade.addColorStop(0, `rgba(${GROUND}, 0)`);
      fade.addColorStop(1, `rgba(${GROUND}, 0.94)`);
      ctx.fillStyle = fade;
      ctx.fillRect(0, h * 0.6, w, h * 0.4);
    };

    const step = (t: number) => {
      draw(t);
      raf = requestAnimationFrame(step);
    };

    resize();
    draw(0);
    const ro = new ResizeObserver(() => { resize(); draw(still ? 0 : performance.now()); });
    ro.observe(canvas);
    if (!still) raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [data]);

  return <canvas ref={canvasRef} aria-hidden className="absolute inset-0 w-full h-full" />;
}
