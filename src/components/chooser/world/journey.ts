// The walk down the hall as a day: what the light is doing at each metre.
// It starts and ends on the light the world was baked in, so the first view is
// that picture untouched and the loop closes on it. Pure numbers, no three.js.
import { LOOP } from "./generate";

export const PACE = 0.62; // metres a second, a slow stroll

type C = [number, number, number];
export interface Mood {
  low: C; high: C;        // the air at the horizon and overhead
  glow: C; haze: number;  // the bright place in it, and how strong
  fog: number;            // metres before distance dissolves
  sun: C;                 // the high sun, and by night the moon in its place
  west: C;                // the low sun
  sky: C; bounce: C;      // open sky, and light back up off the floor
  mote: C; shaft: number; // specks in the air, and the beams they hang in
  water: C;
  ink: C;                 // survey lines
  dusk: number;           // 1 when the glow sits where the low sun is
  disc: number;           // the low sun itself
  stars: number;
  lamp: number;
  veil: C;                // the haze behind the signature, tinted like the air
  night: number;          // 1 when it is dark enough that the tiles should be solid paper
  reverse: number;        // 1 when what is written straight on it should be light
}

const DAY: Mood = {
  low: [0.972, 0.984, 0.962], high: [0.862, 0.915, 0.892], glow: [1, 0.992, 0.945], haze: 0.85, fog: 84,
  sun: [1.5, 1.42, 1.2], west: [0, 0, 0], sky: [0.78, 0.94, 0.92], bounce: [1.2, 1.1, 0.86],
  mote: [1, 1, 1], shaft: 1, water: [1, 1, 1], ink: [0.1, 0.24, 0.16],
  dusk: 0, disc: 0, stars: 0, lamp: 0, veil: [0.969, 0.98, 0.961], night: 0, reverse: 0,
};

const GOLD: Mood = {
  ...DAY, low: [0.985, 0.86, 0.69], high: [0.66, 0.735, 0.78], glow: [1, 0.87, 0.6], haze: 0.95, fog: 88,
  sun: [0.34, 0.29, 0.22], west: [2.9, 1.85, 0.9], sky: [0.52, 0.56, 0.64], bounce: [1, 0.68, 0.42],
  mote: [1, 0.86, 0.6], shaft: 0.7, water: [1, 0.88, 0.74], veil: [1, 0.94, 0.83], dusk: 1, disc: 1,
};

const EMBER: Mood = {
  ...GOLD, low: [0.9, 0.56, 0.43], high: [0.33, 0.38, 0.52], glow: [1, 0.6, 0.32], haze: 0.9, fog: 82,
  sun: [0.02, 0.02, 0.03], west: [2, 0.86, 0.34], sky: [0.25, 0.27, 0.37], bounce: [0.4, 0.24, 0.18],
  mote: [1, 0.66, 0.42], shaft: 0.3, water: [0.82, 0.58, 0.54], ink: [0.2, 0.2, 0.2], veil: [0.98, 0.79, 0.68], reverse: 1,
};

const BLUE: Mood = {
  ...EMBER, low: [0.27, 0.3, 0.42], high: [0.1, 0.14, 0.25], glow: [0.6, 0.38, 0.38], haze: 0.55, fog: 74,
  sun: [0.04, 0.055, 0.09], west: [0, 0, 0], sky: [0.085, 0.11, 0.19], bounce: [0.04, 0.05, 0.08],
  mote: [0.8, 0.7, 0.55], shaft: 0.05, water: [0.3, 0.34, 0.47], ink: [0.5, 0.6, 0.66], veil: [0.9, 0.66, 0.6], disc: 0, stars: 0.35, lamp: 1, night: 1,
};

const NIGHT: Mood = {
  ...BLUE, low: [0.07, 0.092, 0.145], high: [0.028, 0.042, 0.082], glow: [0.13, 0.15, 0.22], haze: 0.5, fog: 66,
  sun: [0.075, 0.1, 0.16], sky: [0.032, 0.044, 0.078], bounce: [0.02, 0.022, 0.03],
  mote: [1, 0.78, 0.5], shaft: 0, water: [0.12, 0.15, 0.235], ink: [0.42, 0.55, 0.6], dusk: 0, stars: 1,
};

const EARLY: Mood = {
  ...NIGHT, low: [0.42, 0.45, 0.54], high: [0.25, 0.3, 0.41], glow: [0.72, 0.62, 0.6], haze: 0.7, fog: 21,
  sun: [0.02, 0.025, 0.04], sky: [0.19, 0.22, 0.31], bounce: [0.1, 0.11, 0.14],
  water: [0.46, 0.5, 0.59], ink: [0.3, 0.38, 0.42], veil: [0.88, 0.87, 0.87], stars: 0, lamp: 0.75,
};

const MIST: Mood = {
  ...DAY, low: [0.93, 0.89, 0.85], high: [0.78, 0.82, 0.85], glow: [1, 0.945, 0.85], haze: 0.9, fog: 14,
  sun: [0.5, 0.45, 0.38], sky: [0.68, 0.76, 0.8], bounce: [0.8, 0.75, 0.66], shaft: 0, veil: [0.95, 0.93, 0.905], water: [0.93, 0.92, 0.9],
};

const CLEARING: Mood = {
  ...DAY, low: [0.98, 0.968, 0.925], high: [0.845, 0.895, 0.89], fog: 46,
  sun: [1.42, 1.26, 0.98], sky: [0.76, 0.88, 0.88], mote: [1, 0.97, 0.9], shaft: 0.7, water: [0.99, 0.98, 0.96],
};

const KEYS: [number, Mood][] = [
  [0, DAY], [5, DAY], [14, GOLD], [23, EMBER], [31, BLUE], [38, NIGHT], [49, NIGHT],
  [56, EARLY], [63, MIST], [72, MIST], [84, CLEARING], [93, DAY], [LOOP, DAY],
];

// Whether the light is still, or again, just as it was baked.
export const plainDay = (s: number) => s <= KEYS[1][0] || s >= KEYS[KEYS.length - 2][0];

const ease = (t: number) => t * t * (3 - 2 * t);
const step = (a: number, b: number, v: number) => ease(Math.min(1, Math.max(0, (v - a) / (b - a))));

// `s` is metres walked since the start of this lap, 0 to LOOP.
export function moodAt(s: number): Mood {
  let i = 1;
  while (i < KEYS.length - 1 && s > KEYS[i][0]) i++;
  const [s0, a] = KEYS[i - 1], [s1, b] = KEYS[i], t = ease(Math.min(1, Math.max(0, (s - s0) / (s1 - s0))));
  const out = {} as Record<string, number | number[]>;
  for (const k of Object.keys(a) as (keyof Mood)[]) {
    const p = a[k], q = b[k];
    out[k] = typeof p === "number" ? p + ((q as number) - p) * t : p.map((v, j) => v + ((q as C)[j] - v) * t);
  }
  return out as unknown as Mood;
}

// The low sun's height, in degrees: it goes down behind the hills as you walk.
export const sunHeight = (s: number) => 19 - 17 * step(6, 30, s);
// Lanterns come on one after another down the hall. Those nearer than this
// depth are lit.
export const lampsLitTo = (s: number) => (s < 60 ? -14 - 50 * Math.min(1, Math.max(0, (s - 23) / 13)) : 1e4);
// The trees at the hall's end stand clear of the causeway, in the dark.
export const treesLeft = (s: number) => 1 - step(30, 42, s);
// Out on the causeway, in mist: this hall's far shore goes, and the next hall
// settles out of loose points.
export const shoreLeft = (s: number) => 1 - step(55, 63, s);
export const nextHall = (s: number) => Math.min(1, Math.max(0, (s - 57) / 21));
