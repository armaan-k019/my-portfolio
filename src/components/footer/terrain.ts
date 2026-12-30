import { campusGround as g } from "../../../content/campus-ground";

// The footer's geometry: the campus ground as heights, and where any spot of it
// lands on the page. The cut runs west to east through the middle of the
// survey, and what lies north of it recedes behind.

const N = g.size;
export const CUT = (N - 1) / 2; // the row the section is cut along
const RECEDE = 0.36;            // how much narrower the far side is
export const low = Math.min(...g.metres.slice(CUT * N, CUT * N + N));

// Catmull-Rom between samples, so the ground is smooth but passes through
// every measured point.
const spline = (a: number, b: number, c: number, d: number, t: number) =>
  b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
const at = (r: number, c: number) => g.metres[Math.min(N - 1, Math.max(0, r)) * N + Math.min(N - 1, Math.max(0, c))];

// Height at a spot: u runs 0 to 1 west to east, north 0 to 1 from the cut to
// the survey's northern edge.
export function height(u: number, north: number): number {
  const x = u * (N - 1), y = CUT * (1 - north);
  const c = Math.floor(x), r = Math.floor(y), tx = x - c, ty = y - r;
  const row = (k: number) => spline(at(r + k, c - 1), at(r + k, c), at(r + k, c + 1), at(r + k, c + 2), tx);
  return spline(row(-1), row(0), row(1), row(2), ty);
}

export const place = (u: number, north: number) => ({
  lat: g.lat + north * CUT * g.latStep,
  lng: g.lng + (u - 0.5) * (N - 1) * g.lngStep,
});

export interface Frame {
  width: number;
  base: number;  // where the lowest ground on the cut sits, px from the top
  rise: number;  // px per metre
  depth: number; // how far up the far edge sits, px
}
// The drawing at this width, and the room it needs above the footer's text.
export function frameFor(width: number): Frame {
  const small = width < 640;
  return { width, base: small ? 150 : 196, rise: small ? 1.9 : 2.7, depth: small ? 74 : 104 };
}

export function project(f: Frame, u: number, north: number, metres = height(u, north)): [number, number] {
  const near = 1 / (1 + RECEDE * north);
  return [(0.5 + (u - 0.5) * near) * f.width, f.base - (1 - near) * (f.depth / (1 - 1 / (1 + RECEDE))) - (metres - low) * f.rise * near];
}
export const groundAt = (f: Frame, x: number) => project(f, Math.min(1, Math.max(0, x / f.width)), 0)[1];

export interface Cloud {
  count: number;
  spot: Float32Array;  // u, north, metres
  tone: Uint8Array;    // index into the drawing's inks
  loose: Float32Array; // a random per point, for how it arrives
}
export const TONES = 6; // 0 to 3 shaded ground, dark to light; 4 and 5 contours, near and far

// Where the ground crosses every even 2 m: walk a fine grid and mark each edge
// the contour passes through, which leaves an even string of points.
function contours(across: number, back: number): [number, number, number][] {
  const out: [number, number, number][] = [], m: number[][] = [];
  for (let r = 0; r <= back; r++) m.push(Array.from({ length: across + 1 }, (_, c) => height(c / across, r / back)));
  const cross = (a: number, b: number, mark: (t: number, level: number) => void) => {
    for (let level = Math.ceil(Math.min(a, b) / 2) * 2; level <= Math.max(a, b); level += 2) if (a !== b) mark((level - a) / (b - a), level);
  };
  for (let r = 0; r <= back; r++) for (let c = 0; c <= across; c++) {
    if (c < across) cross(m[r][c], m[r][c + 1], (t, level) => out.push([(c + t) / across, r / back, level]));
    if (r < back) cross(m[r][c], m[r + 1][c], (t, level) => out.push([c / across, (r + t) / back, level]));
  }
  return out;
}

// Points scattered over the ground, denser near the cut and shaded by the slope
// they sit on, with the contours strung among them.
export function scatter(ground: number, across: number): Cloud {
  let a = 20260922;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const lines = ground ? contours(across, Math.round(across / 2.6)) : [], count = ground + lines.length;
  const spot = new Float32Array(count * 3), tone = new Uint8Array(count), loose = new Float32Array(count);
  const wide = (N - 1) * g.spacing, deep = CUT * g.spacing;
  lines.forEach((p, k) => {
    spot.set(p, (ground + k) * 3);
    tone[ground + k] = p[1] < 0.4 ? 4 : 5;
    loose[ground + k] = rand();
  });
  for (let i = 0; i < ground; i++) {
    const u = rand(), north = rand() ** 1.25, m = height(u, north);
    const e = 0.004, east = (height(Math.min(1, u + e), north) - height(Math.max(0, u - e), north)) / (2 * e * wide);
    const up = (height(u, Math.min(1, north + e)) - height(u, Math.max(0, north - e))) / (2 * e * deep);
    spot.set([u, north, m], i * 3);
    loose[i] = rand();
    tone[i] = Math.min(3, Math.max(0, Math.floor(1.6 + (east * 0.8 - up * 0.6) * 9 + north * 1.4 + (rand() - 0.5) * 0.8)));
  }
  return { count, spot, tone, loose };
}
