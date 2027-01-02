// What every building on the big island is drawn with.
export type V = [number, number, number];
export type Tree = { at: V; h: number; r: number; on: number };

// One dab of color on the big island: where, which way it faces, its color, its
// size, the way it is brushed, how narrow it is, and its light if not the sun's.
export type Put = (p: V, n: V, c: V, size: number, grain: V, thin: number, light?: number) => void;

export interface Building {
  trees: Tree[]; // on the big island, placed for this building
  draw(put: Put, rnd: () => number, density: number): void;
}

export const norm = ([x, y, z]: V): V => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
export const mix = (a: V, b: V, k: number): V => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
export const clamp = (x: number) => Math.min(1, Math.max(0, x));
export const smooth = (a: number, b: number, x: number) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// The same number for the same place every time, 0 to 1.
export const hash = (a: number, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };
