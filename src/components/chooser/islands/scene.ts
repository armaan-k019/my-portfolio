// A floating place, built from two pages of the sketchbook: the crags and rope
// bridge of page 33, with the stacked house of page 32 standing on the big one.
// The sketches give the outlines; the depth behind them is made up. Everything is
// dabs of color, like the hall behind the tiles, and nothing is downloaded.
import * as THREE from "three";
import { clamp, mix, norm, smooth, type Building, type Tree, type V } from "./buildings/kit";
import { dome } from "./buildings/dome";
import { earth } from "./buildings/earth";
import { shell } from "./buildings/shell";

// null is the stacked house, drawn below.
export const BUILDINGS: Record<string, Building | null> = { house: null, dome, earth, shell };

export interface Scene {
  // t is seconds since the scene began; look is the pointer, -1 to 1 across the
  // tile; over is whether the tile is pointed at or focused.
  frame(t: number, dt: number, look: { x: number; y: number }, over: boolean): void;
  resize(): void;
  dispose(): void;
}
export const STILL = 13; // a moment, in seconds, that stands for the whole as a still

const SUN: V = norm([0.62, 0.66, 0.5]);
const ACROSS: V = norm([SUN[2], 0, -SUN[0]]);
const UP: V = [SUN[1] * ACROSS[2], SUN[2] * ACROSS[0] - SUN[0] * ACROSS[2], -SUN[1] * ACROSS[0]];
const PX = 1 / 330; // one pixel of the traced elevation

// The house, traced from the elevation on page 32 (left, right, bottom, top),
// with a back and front of its own. Lifted clear of zero at the left edge.
type Box = { lo: V; hi: V };
const box = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): Box => ({
  lo: [(x0 - 256) * PX, y0 * PX, z0 * PX], hi: [(x1 - 256) * PX, y1 * PX, z1 * PX],
});
const HOUSE: Box[] = [
  box(95, 180, 0, 139, -48, 30), box(180, 275, 0, 124, -52, 8), box(275, 404, 0, 145, -50, 40),
  box(75, 180, 139, 239, -40, 62), box(180, 277, 124, 239, -52, 38), box(277, 437, 145, 232, -58, 66),
  box(135, 280, 239, 326, -50, 26), box(135, 168, 326, 342, -50, 26), box(254, 280, 326, 342, -50, 26),
];
const HOUSE_AT: V = [0.02, 0, -0.12];

// Islands: middle of the top, its half widths, how deep the rock hangs.
type Island = { at: V; rx: number; rz: number; deep: number; seed: number; share: number };
const ISLANDS: Island[] = [
  { at: [0.42, -0.42, 0], rx: 0.83, rz: 0.5, deep: 0.74, seed: 1.7, share: 1 },
  { at: [-1.02, -0.52, 0.2], rx: 0.33, rz: 0.27, deep: 0.48, seed: 4.1, share: 0.3 },
  { at: [-0.8, 0.27, -0.3], rx: 0.24, rz: 0.19, deep: 0.36, seed: 8.3, share: 0.2 },
  { at: [1.13, 0.56, -0.35], rx: 0.17, rz: 0.14, deep: 0.28, seed: 11.9, share: 0.15 },
];

// A rock's outline at an angle: a few broad facets with small bites out of them.
function rim(s: number, a: number) {
  return 1 + 0.09 * Math.sin(a * 3 + s) + 0.06 * Math.sin(a * 5 + s * 2.3) + 0.035 * Math.sin(a * 11 + s * 5) + 0.02 * Math.sin(a * 23 + s);
}
// The rock under a top: short rough walls at the lip, then a few separate spikes,
// as it is drawn, rather than one cone. Distances are in half widths of the top.
const SPIKES: V[] = [[0.16, 0.05, 1], [-0.42, 0.2, 0.66], [0.58, 0.1, 0.6], [-0.1, -0.35, 0.7], [-0.72, -0.1, 0.38]];
function hang(i: Island, x: number, z: number) {
  const a = Math.atan2(z, x);
  const step = Math.floor((a * 4.3 + i.seed) * 1.3); // facets that hang by different amounts
  let d = 0.2 + 0.1 * Math.abs(Math.sin(step * 7.1)) + 0.03 * Math.sin(a * 17 + i.seed);
  for (const [sx, sz, h] of SPIKES) {
    const far = Math.hypot(x - sx, (z - sz) * 0.8) / (0.3 + 0.26 * h);
    d = Math.max(d, h * Math.pow(Math.max(0, 1 - far * (0.94 + 0.08 * Math.sin(a * 13 + sx * 9))), 0.78));
  }
  return -i.deep * d;
}
// A point on the rock: v below 0.45 is the wall at the lip, above it the underside.
const WALL = 0.45;
function side(i: Island, a: number, v: number): V {
  const wall = v < WALL, r = wall ? 1 - 0.1 * (v / WALL) ** 2 : 0.9 * Math.sqrt(1 - (v - WALL) / (1 - WALL));
  const R = rim(i.seed, a) * r, x = Math.cos(a) * R, z = Math.sin(a) * R;
  return [x * i.rx, hang(i, x, z) * (wall ? v / WALL : 1), z * i.rz];
}
const ground = (i: Island, x: number, z: number) => 0.016 * Math.sin(x * 7 + i.seed) + 0.012 * Math.sin(z * 11 + i.seed * 2);

const TREES: Tree[] = [
  // On the big island, where page 32 scribbles them: before the walls and behind.
  { at: [-0.42, 0, 0.16], h: 0.4, r: 0.062, on: 0 }, { at: [-0.25, 0, 0.13], h: 0.33, r: 0.05, on: 0 }, { at: [-0.08, 0, 0.09], h: 0.36, r: 0.05, on: 0 },
  { at: [0.63, 0, 0.0], h: 0.5, r: 0.07, on: 0 }, { at: [0.53, 0, 0.19], h: 0.28, r: 0.05, on: 0 }, { at: [0.24, 0, -0.4], h: 1.1, r: 0.11, on: 0 },
  { at: [-0.1, 0, -0.06], h: 0.36, r: 0.07, on: 1 }, { at: [0.02, 0, -0.03], h: 0.24, r: 0.05, on: 2 },
];

// Whether anything stands between a point (in its island's space) and the sun.
function shaded(p: V, on: number): boolean {
  if (on === 0) for (const b of HOUSE) {
    let near = 1e-3, far = 9;
    for (let k = 0; k < 3; k++) {
      const o = p[k] - HOUSE_AT[k], a = (b.lo[k] - o) / SUN[k], c = (b.hi[k] - o) / SUN[k];
      near = Math.max(near, Math.min(a, c));
      far = Math.min(far, Math.max(a, c));
    }
    if (far > near + 0.004) return true;
  }
  for (const t of TREES) if (t.on === on) {
    // An upright ellipsoid, squashed to a sphere.
    const k = (t.r / (t.h / 2)), o: V = [p[0] - t.at[0], (p[1] - t.h * 0.54) * k, p[2] - t.at[2]], d: V = [SUN[0], SUN[1] * k, SUN[2]];
    const a = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, b = o[0] * d[0] + o[1] * d[1] + o[2] * d[2], c = o[0] ** 2 + o[1] ** 2 + o[2] ** 2 - t.r ** 2;
    const q = b * b - a * c;
    if (c > 0 && b < 0 && q > 0) return true;
  }
  return false;
}

interface Cloud { pos: number[]; col: number[]; grain: number[]; dab: number[]; part: number[] }

function build(density: number, building: Building | null): Cloud {
  const trees = building ? [...building.trees, ...TREES.filter((t) => t.on !== 0)] : TREES;
  let s = 20270101;
  const rnd = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const out: Cloud = { pos: [], col: [], grain: [], dab: [], part: [] };
  const swell = 1 / Math.sqrt(density); // fewer dabs, each a little larger

  // One dab. `on` is the island it belongs to (or a pair and how far between them),
  // `grain` the way it is brushed, `thin` how narrow it is.
  type Dab = [p: V, n: V, c: V, on: number | [number, number, number], size: number, grain: V, thin: number, light?: number];
  const waiting: Dab[] = [], cast = new Map<number, number>();
  // The stacked house is lit as it is drawn. The others wait until everything is
  // down, so that whatever stands nearest the sun can shade what is behind it.
  const put = (...dab: Dab) => { if (building) waiting.push(dab); else paint(dab); };
  const paint = ([p, n, c, on, size, grain, thin, light]: Dab) => {
    const [a, b, k] = typeof on === "number" ? [on, on, 0] : on;
    const A = ISLANDS[a].at;
    const at = (typeof on === "number" ? [p[0] + A[0], p[1] + A[1], p[2] + A[2]] : p) as V;
    const face = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    const off: V = [p[0] + n[0] * 0.006, p[1] + n[1] * 0.006, p[2] + n[2] * 0.006];
    let lit = light ?? face;
    if (typeof on === "number" && lit > 0) {
      if (building) lit *= (cast.get(cell(off, on)) ?? -9) > depth(off) + 0.035 ? 0.1 : 1;
      else if (light === undefined && shaded(off, on)) lit = 0;
    }
    const sky = 0.5 + 0.5 * n[1];
    const j = 0.9 + rnd() * 0.2;
    // Warm sun, cool shade.
    const l: V = [0.4 + 0.13 * sky + 0.72 * lit, 0.44 + 0.14 * sky + 0.64 * lit, 0.5 + 0.16 * sky + 0.47 * lit];
    out.pos.push(...at);
    out.col.push(...([0, 1, 2].map((q) => clamp(c[q] * l[q] * j)) as V));
    out.grain.push(...grain);
    out.dab.push(size * swell * (0.75 + rnd() * 0.5), thin, rnd());
    out.part.push(a, b, k);
  };
  // The view from the sun: how near to it the nearest dab is, cell by cell.
  const depth = (p: V) => p[0] * SUN[0] + p[1] * SUN[1] + p[2] * SUN[2];
  const cell = (p: V, on: number, dx = 0, dy = 0) =>
    (Math.floor((p[0] * ACROSS[0] + p[2] * ACROSS[2]) / 0.018 + dx) + 500) * 4000 + (Math.floor((p[0] * UP[0] + p[1] * UP[1] + p[2] * UP[2]) / 0.018 + dy) + 500) * 4 + on;

  const grass: V = [0.56, 0.63, 0.34], moss: V = [0.34, 0.45, 0.25], straw: V = [0.82, 0.77, 0.52];
  const stone: V = [0.96, 0.92, 0.82], earth: V = [0.62, 0.47, 0.32], cleft: V = [0.5, 0.49, 0.46];

  ISLANDS.forEach((i, on) => {
    // The top: a meadow, worn to a path in front of the house and at the bridge.
    for (let k = 0, n = 8000 * i.share * density; k < n; k++) {
      const a = rnd() * 6.2832, r = Math.sqrt(rnd()), R = rim(i.seed, a) * r * 1.01;
      const x = Math.cos(a) * i.rx * R, z = Math.sin(a) * i.rz * R;
      let c = mix(grass, moss, smooth(0.35, 0.75, 0.5 + 0.5 * Math.sin(x * 9 + Math.sin(z * 13 + i.seed) * 1.6) * (0.6 + rnd() * 0.6)));
      if (rnd() < 0.09) c = straw;
      const path = on === 0 ? smooth(0.055, 0.03, Math.abs(z - 0.2 - 0.05 * Math.sin(x * 6)) ) * smooth(0.1, 0.0, x - 0.1) : 0;
      if (rnd() < path * 0.85) c = stone;
      put([x, ground(i, x, z), z], [0, 1, 0], c, on, 0.03, [1, 0, 0.3], 0.5);
      // Blades that stand up out of it.
      if (rnd() < 0.16 && path < 0.3) put([x, ground(i, x, z) + 0.012, z], [0.2, 0.9, 0.3], mix(c, straw, 0.25), on, 0.03, [0.25 * (rnd() - 0.5), 1, 0], 0.2);
    }
    // The sides, brushed downward: turf over the lip, then pale rock, dark in its clefts.
    for (let k = 0, n = 13000 * i.share * density; k < n; k++) {
      const a = rnd() * 6.2832, v = rnd() * 0.998, e = 0.012;
      const p = side(i, a, v), q = side(i, a + e, v), w = side(i, a, Math.min(0.9999, v + e));
      const du: V = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], dv: V = [w[0] - p[0], w[1] - p[1], w[2] - p[2]];
      let n2 = norm([du[1] * dv[2] - du[2] * dv[1], du[2] * dv[0] - du[0] * dv[2], du[0] * dv[1] - du[1] * dv[0]]);
      if (n2[0] * Math.cos(a) + n2[2] * Math.sin(a) < 0) n2 = [-n2[0], -n2[1], -n2[2]];
      const facet = Math.sin(a * 19 + i.seed * 3 + Math.sin(v * 5)) * 0.5 + 0.5;
      let c = mix(stone, cleft, smooth(0.72, 1, facet) * 0.85);
      const down = -p[1];
      c = mix(c, earth, smooth(0.1, 0.02, down) * 0.7 + 0.1 * rnd());
      if (down < 0.018 + 0.035 * facet * rnd()) c = mix(moss, grass, rnd());
      put(p, n2, mix(c, cleft, clamp(down * 0.5)), on, 0.036, v < WALL ? dv : [0, 1, 0], 0.38);
    }
  });

  // The house. Boards run upright, with a dark joint between them, as on page 32.
  const wood: V = [0.86, 0.62, 0.41], pale: V = [0.94, 0.77, 0.56], joint: V = [0.36, 0.23, 0.15], roof: V = [0.9, 0.86, 0.76];
  if (building) building.draw((p, n, c, size, grain, thin, light) => put(p, n, c, 0, size, grain, thin, light), rnd, density);
  else HOUSE.forEach((b, which) => {
    const d = [0, 1, 2].map((k) => b.hi[k] - b.lo[k]) as V;
    const faces: [number, number][] = [[2, 1], [2, 0], [0, 1], [0, 0], [1, 1], [1, 0]];
    for (const [axis, far] of faces) {
      const [u, w] = axis === 1 ? [0, 2] : axis === 0 ? [2, 1] : [0, 1];
      const n: V = [0, 0, 0];
      n[axis] = far ? 1 : -1;
      const back = axis === 2 && !far;
      for (let k = 0, m = d[u] * d[w] * 42000 * (back ? 0.4 : 1) * density; k < m; k++) {
        const p: V = [0, 0, 0];
        p[axis] = far ? b.hi[axis] : b.lo[axis];
        p[u] = b.lo[u] + rnd() * d[u];
        p[w] = b.lo[w] + rnd() * d[w];
        let c: V = axis === 1 ? (far ? roof : joint) : mix(wood, pale, 0.5 + 0.5 * Math.sin(Math.floor(p[u] / 0.031) * 12.9898 + which * 3));
        if (axis !== 1) {
          const board = ((p[u] + 9) / 0.031) % 1;
          if (board < 0.17) { p[u] -= (board - 0.085) * 0.031; c = joint; }
          // A line of shadow where one volume meets the next.
          const edge = Math.min(p[w] - b.lo[w], b.hi[w] - p[w], p[u] - b.lo[u], b.hi[u] - p[u]);
          if (edge < 0.006) c = mix(joint, wood, 0.25);
        }
        put([p[0] + HOUSE_AT[0], p[1] + HOUSE_AT[1], p[2] + HOUSE_AT[2]], n, c, 0, axis === 1 ? 0.024 : 0.026, axis === 1 ? [1, 0, 0] : [0, 1, 0], axis === 1 ? 0.6 : c === joint ? 0.2 : 0.42);
      }
    }
  });
  // Tall slots of glass, set between the boards.
  const glass: V = [0.16, 0.25, 0.3];
  if (!building) for (const [x, y, h, z] of [[300, 30, 84, 40], [318, 30, 84, 40], [336, 30, 84, 40], [300, 162, 50, 66], [392, 162, 50, 66], [410, 162, 50, 66], [98, 158, 60, 62], [116, 158, 60, 62], [222, 258, 50, 26], [240, 258, 50, 26], [212, 0, 84, 8], [224, 0, 84, 8]] as const)
    for (let k = 0; k < h * 1.5 * density; k++)
      put([(x + rnd() * 11 - 256) * PX + HOUSE_AT[0], (y + rnd() * h) * PX, z * PX + HOUSE_AT[2] + 0.004], [0, 0, 1], rnd() < 0.2 ? [0.62, 0.78, 0.85] : glass, 0, 0.022, [0, 1, 0], 0.45, 0.35);

  for (const t of trees) {
    for (let k = 0, m = 3000 * t.h * Math.sqrt(t.r / 0.06) * density; k < m; k++) {
      const a = rnd() * 6.2832, v = rnd(), w = Math.pow(Math.sin(Math.PI * Math.pow(v, 0.72)), 0.62) * (0.8 + 0.3 * rnd() + 0.16 * Math.sin(v * 17 + a * 2 + t.h * 40));
      const n = norm([Math.cos(a), 0.35 + 0.5 * v, Math.sin(a)]);
      const c = mix([0.17, 0.29, 0.15], [0.44, 0.55, 0.26], clamp(0.2 + 0.5 * v + 0.5 * (rnd() - 0.4)));
      const light = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
      put([t.at[0] + Math.cos(a) * t.r * w, t.h * (0.1 + 0.9 * v), t.at[2] + Math.sin(a) * t.r * w], n, c, t.on, 0.038, [0.35 * Math.cos(a), 1, 0.35 * Math.sin(a)], 0.36, light);
    }
    for (let k = 0; k < 24 * density; k++) put([t.at[0], rnd() * t.h * 0.16, t.at[2]], [1, 0, 0], [0.35, 0.25, 0.17], t.on, 0.02, [0, 1, 0], 0.35);
  }

  // The bridge sags between the two lips; each dab knows how far across it is, so
  // the bridge gives when the islands drift.
  const rope: V = [0.42, 0.3, 0.2], plank: V = [0.88, 0.64, 0.4];
  for (const edge of [-1, 1]) for (let k = 0; k < 420 * density; k++) {
    const u = rnd(), [p, across] = walk(u);
    put([p[0] + across[0] * edge * 0.048, p[1] + 0.105, p[2] + across[2] * edge * 0.048], [0, 1, 0], rope, [1, 0, u], 0.018, [1, -0.3, 0], 0.32, 0.4);
  }
  for (let n = 0; n <= 17; n++) {
    const u = n / 17, [p, across] = walk(u);
    for (let k = 0; k < 60 * density; k++) {
      const w = rnd() * 2 - 1;
      put([p[0] + across[0] * w * 0.052 + (rnd() - 0.5) * 0.02, p[1], p[2] + across[2] * w * 0.052], [0, 1, 0], plank, [1, 0, u], 0.018, across, 0.4, 0.75);
    }
    for (const edge of [-1, 1]) for (let k = 0; k < 9 * density; k++)
      put([p[0] + across[0] * edge * 0.048, p[1] + rnd() * 0.105, p[2] + across[2] * edge * 0.048], [0, 0, 1], rope, [1, 0, u], 0.015, [0, 1, 0], 0.3, 0.35);
  }
  for (const [p, , , on] of waiting) if (typeof on === "number") for (const dx of [-0.5, 0.5]) for (const dy of [-0.5, 0.5]) {
    const at = cell(p, on, dx, dy), d = depth(p);
    if (d > (cast.get(at) ?? -9)) cast.set(at, d);
  }
  waiting.forEach(paint);
  return out;
}

// Someone small, out for a walk: over the bridge, up the path, and back.
function person(): Cloud {
  const out: Cloud = { pos: [], col: [], grain: [], dab: [], part: [] };
  for (let k = 0; k < 150; k++) {
    const v = k / 150, a = k * 2.4, head = v > 0.8, r = head ? 0.013 : 0.011 + 0.006 * Math.sin(v * 3.4);
    const c: V = head ? [0.8, 0.6, 0.45] : v < 0.35 ? [0.2, 0.22, 0.25] : [0.78, 0.25, 0.17];
    const l = 0.8 + 0.25 * Math.cos(a - 0.7);
    out.pos.push(Math.cos(a) * r, head ? 0.082 + (v - 0.8) * 0.13 : v * 0.095, Math.sin(a) * r);
    out.col.push(c[0] * l, c[1] * l, c[2] * l);
    out.grain.push(0, 1, 0); out.dab.push(0.017, 0.7, v); out.part.push(0, 0, 0);
  }
  return out;
}
const PATH: V[] = [[-1.16, -0.5, 0.25], [-0.98, -0.51, 0.27], [-0.755, -0.505, 0.18], [-0.375, -0.415, 0.1], [-0.2, -0.41, 0.21], [0.1, -0.41, 0.24], [0.3, -0.41, 0.25]];
// Where they are, k of the way along, and how much of the spot is each island's.
function stroll(k: number, out: THREE.Vector3): number {
  const f = clamp(k) * (PATH.length - 1), i = Math.min(PATH.length - 2, Math.floor(f)), u = f - i;
  const [x, y, z] = i === 2 ? walk(u)[0] : mix(PATH[i], PATH[i + 1], u);
  out.set(x, y, z);
  return i < 2 ? 1 : i > 2 ? 0 : 1 - u;
}

// A point along the bridge, and the direction across it.
function walk(u: number): [V, V] {
  const a: V = [-0.755, -0.505, 0.18], b: V = [-0.375, -0.415, 0.1];
  const p = mix(a, b, u);
  p[1] -= 0.085 * 4 * u * (1 - u);
  return [p, norm([-(b[2] - a[2]), 0, b[0] - a[0]])];
}

const VERT = /* glsl */ `
  attribute vec3 aGrain; attribute vec3 aDab; attribute vec3 aPart; attribute vec3 color;
  uniform float uPx, uSettle, uRing, uLoose; uniform vec3 uDrift[4];
  varying vec3 vColor; varying vec2 vTurn; varying float vThin;
  void main() {
    vec3 p = position;
    float r = aDab.z;
    // Dabs arrive from below as loose points, the near ones first.
    float in1 = clamp((uSettle * 1.5 - r * 0.3 - (p.y + 1.2) * 0.1) , 0.0, 1.0);
    in1 = 1.0 - pow(1.0 - in1, 3.0);
    vec3 off = vec3(sin(r * 91.0), sin(r * 57.0) - 0.6, cos(r * 73.0));
    p += off * (1.0 - in1) * 0.5;
    p += mix(uDrift[int(aPart.x)], uDrift[int(aPart.y)], aPart.z);
    // A measuring pulse runs out from the house over everything it meets.
    float d = length(p.xz - vec2(0.44, -0.1)) + max(0.0, -p.y - 0.4) * 0.7;
    float ring = exp(-pow((d - uRing) * 15.0, 2.0)) * uLoose;
    p.y += ring * 0.035;
    p += off * ring * 0.03;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vec2 g = (modelViewMatrix * vec4(aGrain, 0.0)).xy;
    vTurn = normalize(g + vec2(1e-5, 0.0));
    vThin = mix(1.0, aDab.y, in1);
    vColor = mix(color, vec3(0.99, 0.93, 0.74), ring * 0.75);
    gl_PointSize = max(1.5, aDab.x * uPx / -mv.z * mix(0.3, 1.0, in1));
  }`;
const FRAG = /* glsl */ `
  varying vec3 vColor; varying vec2 vTurn; varying float vThin;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    q.y = -q.y;
    vec2 e = vec2(dot(q, vTurn), dot(q, vec2(-vTurn.y, vTurn.x)) / vThin);
    if (dot(e, e) > 1.0) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`;

export function mount(el: HTMLCanvasElement, name: string): Scene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: false });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace; // the dabs are mixed as they are shown
  const small = el.clientWidth < 240;
  const geometry = (c: Cloud) => {
    const g = new THREE.BufferGeometry();
    for (const [name, a] of [["position", c.pos], ["color", c.col], ["aGrain", c.grain], ["aDab", c.dab], ["aPart", c.part]] as const)
      g.setAttribute(name, new THREE.BufferAttribute(new Float32Array(a), 3));
    return g;
  };
  const geo = geometry(build(small ? 0.55 : 1, BUILDINGS[name] ?? null)), figure = geometry(person());
  const drift = ISLANDS.map(() => new THREE.Vector3());
  const u = { uPx: { value: 1 }, uSettle: { value: 0 }, uRing: { value: 0 }, uLoose: { value: 0 }, uDrift: { value: drift } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  // The walker shares the brush, but not the drift: that is added below.
  const own = mat.clone();
  own.uniforms.uDrift.value = ISLANDS.map(() => new THREE.Vector3());
  const walker = new THREE.Points(figure, own);
  walker.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points, walker);
  const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 40);
  const at = { x: 0, y: 0 };
  const aim = new THREE.Vector3(0.1, -0.16, 0);
  let near = 0, pulse = 9, was = false;

  return {
    frame(t, dt, look, over) {
      const k = 1 - Math.exp(-dt * 3);
      at.x += (look.x - at.x) * k;
      at.y += (look.y - at.y) * k;
      near += ((over ? 1 : 0) - near) * k;
      if (over && !was) pulse = 0;
      was = over;
      pulse += dt;
      u.uSettle.value = Math.min(1, t / 2.6);
      u.uRing.value = pulse * 0.95;
      u.uLoose.value = pulse < 2.4 ? 1 - smooth(1.5, 2.4, pulse) : 0;
      // Each rock rides its own slow swell.
      drift.forEach((d, i) => d.set(0.012 * Math.sin(t * 0.31 + i * 2), (i ? 0.035 : 0.016) * Math.sin(t * 0.55 + i * 1.9), 0));
      // Forty seconds there and back, with a stop at each end.
      const lap = (Math.max(0, t - 4) / 20) % 2, going = lap < 1, leg = smooth(0.06, 0.94, going ? lap : 2 - lap);
      const mine = stroll(leg * 0.999, walker.position);
      walker.position.addScaledVector(drift[1], mine).addScaledVector(drift[0], 1 - mine);
      walker.position.y += 0.006 * Math.abs(Math.sin(leg * 90));
      own.uniforms.uSettle.value = clamp((t - 2) / 1.5);
      own.uniforms.uPx.value = u.uPx.value;
      const turn = 0.16 + Math.sin(t * 0.17) * 0.26 + at.x * 0.42, high = 0.3 + Math.sin(t * 0.13) * 0.03 - at.y * 0.13, far = 7.45 - near * 0.25;
      camera.position.set(aim.x + Math.sin(turn) * Math.cos(high) * far, aim.y + Math.sin(high) * far, aim.z + Math.cos(turn) * Math.cos(high) * far);
      camera.lookAt(aim);
      renderer.render(scene, camera);
    },
    resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      // Drawn larger than shown, which is what smooths the edges of the dabs.
      renderer.setPixelRatio(Math.min((devicePixelRatio || 1) * 1.5, 3));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, 0, h * (w < 240 ? 0.03 : 0.085), w, h); // above the title
      const px = h * renderer.getPixelRatio();
      u.uPx.value = px / (2 * Math.tan((camera.fov * Math.PI) / 360));
    },
    dispose() {
      for (const x of [geo, figure, mat, own]) x.dispose();
      renderer.dispose();
    },
  };
}
