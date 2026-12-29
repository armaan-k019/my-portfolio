"use client";

import { useEffect, useRef } from "react";

// The Lab tile's backdrop: the lab's own map of papers, turning slowly. Each
// point is a paper in its field's color; the lit arcs are links that cross from
// one field to another, with a pulse travelling along a few of them. The data
// is a reduced copy of the committed corvid snapshot (see labFieldData in
// src/lib/corvid.ts). Decorative only. Reduced motion draws one frame.
export interface LabFieldData {
  colors: string[]; // "r, g, b"
  points: [x: number, y: number, z: number, color: number][]; // within a unit sphere
  links: [from: number, to: number][]; // only between different fields
}

const BG = "#0C120E";
const TILT = 0.32;
const SPEED = 0.00009;   // radians per ms
const DEPTH = 3.2;       // camera distance, in map radii
const PULSE_EVERY = 14;  // one link in this many carries a pulse
const PULSE_MS = 3600;

export default function LabField({ data }: { data: LabFieldData }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const { colors, points, links } = data;
    let w = 0, h = 0, raf = 0;

    // Soft round glow per field, drawn once and stamped under every point.
    const glows = colors.map((c) => {
      const s = document.createElement("canvas");
      s.width = s.height = 64;
      const g = s.getContext("2d")!;
      const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      grad.addColorStop(0, `rgba(${c}, 0.5)`);
      grad.addColorStop(0.35, `rgba(${c}, 0.14)`);
      grad.addColorStop(1, `rgba(${c}, 0)`);
      g.fillStyle = grad;
      g.fillRect(0, 0, 64, 64);
      return s;
    });

    const resize = () => {
      const dpr = Math.min(devicePixelRatio, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const sx = new Float32Array(points.length);
    const sy = new Float32Array(points.length);
    const near = new Float32Array(points.length); // 0 far, 1 near

    const draw = (t: number) => {
      const a = 0.6 + t * SPEED;
      const ca = Math.cos(a), sa = Math.sin(a), ct = Math.cos(TILT), st = Math.sin(TILT);
      // Sits above the tile's title, which takes the bottom of the square.
      const cx = w / 2, cy = h * 0.46, scale = Math.min(w, h) * 0.375;
      points.forEach(([x, y, z], i) => {
        const rx = x * ca + z * sa, rz = z * ca - x * sa;
        const ry = y * ct - rz * st, d = y * st + rz * ct;
        const p = DEPTH / (DEPTH - d);
        sx[i] = cx + rx * scale * p;
        sy[i] = cy - ry * scale * p;
        near[i] = Math.min(1, Math.max(0, (d + 1) / 2));
      });

      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = BG;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";

      ctx.lineWidth = 0.7;
      links.forEach(([i, j], k) => {
        // Bow each link outward from the middle of the map.
        const qx = (sx[i] + sx[j]) / 2 + ((sx[i] + sx[j]) / 2 - cx) * 0.12;
        const qy = (sy[i] + sy[j]) / 2 + ((sy[i] + sy[j]) / 2 - cy) * 0.12;
        const alpha = 0.1 + 0.2 * ((near[i] + near[j]) / 2);
        const grad = ctx.createLinearGradient(sx[i], sy[i], sx[j], sy[j]);
        grad.addColorStop(0, `rgba(${colors[points[i][3]]}, ${alpha})`);
        grad.addColorStop(1, `rgba(${colors[points[j][3]]}, ${alpha})`);
        ctx.strokeStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx[i], sy[i]);
        ctx.quadraticCurveTo(qx, qy, sx[j], sy[j]);
        ctx.stroke();
        if (still || k % PULSE_EVERY) return;
        const u = (t / PULSE_MS + k * 0.137) % 1, v = 1 - u;
        ctx.fillStyle = `rgba(239, 244, 239, ${0.9 * Math.sin(u * Math.PI)})`;
        ctx.beginPath();
        ctx.arc(v * v * sx[i] + 2 * v * u * qx + u * u * sx[j], v * v * sy[i] + 2 * v * u * qy + u * u * sy[j], 1.3, 0, Math.PI * 2);
        ctx.fill();
      });

      const unit = Math.min(w, h) / 320;
      points.forEach(([, , , c], i) => {
        const r = (0.8 + near[i] * 1.3) * Math.max(0.75, unit);
        ctx.globalAlpha = 0.35 + near[i] * 0.65;
        ctx.drawImage(glows[c], sx[i] - r * 7, sy[i] - r * 7, r * 14, r * 14);
        ctx.fillStyle = `rgb(${colors[c]})`;
        ctx.beginPath();
        ctx.arc(sx[i], sy[i], r, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1;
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
