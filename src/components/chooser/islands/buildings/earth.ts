// A wall of rammed earth that coils inward and up around a tree. The layers are
// the lifts it is rammed in, and its upper courses open into a screen.
import { clamp, hash, mix, norm, type Building, type V } from "./kit";

const C: V = [0.04, 0, -0.15];
const TURNS = 1.8, START = 2.75, THICK = 0.052;
const LAYERS: V[] = [[0.86, 0.64, 0.4], [0.74, 0.43, 0.28], [0.93, 0.8, 0.59], [0.8, 0.53, 0.36], [0.6, 0.37, 0.26], [0.9, 0.71, 0.48]];

const spot = (u: number): [number, number] => {
  const a = START - u * TURNS * 6.2832, r = 0.57 - 0.42 * u;
  return [C[0] + Math.cos(a) * r, C[2] + Math.sin(a) * r * 0.58];
};
const tall = (u: number) => 0.09 + 0.5 * Math.pow(u, 1.25);

export const earth: Building = {
  trees: [
    { at: [-0.66, 0, -0.1], h: 0.4, r: 0.054, on: 0 }, { at: [0.71, 0, -0.02], h: 0.46, r: 0.058, on: 0 }, { at: [0.6, 0, 0.2], h: 0.22, r: 0.042, on: 0 },
  ],
  draw(put, rnd, density) {
    for (let k = 0; k < 46000 * density; k++) {
      const u = rnd(), h = tall(u), y = rnd() * 0.6;
      if (y > h) continue;
      const [x, z] = spot(u), [x2, z2] = spot(u + 0.002), dir = norm([x2 - x, 0, z2 - z]), face = rnd() < 0.62 ? 1 : -1;
      const n: V = [-dir[2] * face, 0, dir[0] * face];
      const along = u * 3.4; // about its length, in island units
      // Openings, one in two, in a band under the top once the wall is tall enough.
      const down = h - y, row = Math.floor((down - 0.04) / 0.046), cell = Math.floor(along / 0.034 + (row % 2) * 0.5);
      if (u > 0.34 && row >= 0 && row < 2 && cell % 2 === 0 && ((down - 0.04) / 0.046) % 1 > 0.3) {
        if (rnd() < 0.5) put([x + n[0] * THICK * 0.15, y, z + n[2] * THICK * 0.15], n, [0.3, 0.19, 0.14], 0.02, dir, 0.6, 0);
        continue;
      }
      const lift = (y + 0.007 * Math.sin(along * 9) + 0.004 * Math.sin(along * 23)) / 0.041, which = Math.max(0, Math.floor(lift));
      let c = mix(LAYERS[Math.floor(hash(which, 3) * LAYERS.length)], LAYERS[(which * 5 + 2) % LAYERS.length], 0.25 * rnd());
      if (lift % 1 < 0.13) c = mix(c, [0.45, 0.28, 0.2], 0.55); // the line between two lifts
      put([x + n[0] * THICK * 0.5, y, z + n[2] * THICK * 0.5], n, c, 0.027, dir, 0.34);
    }
    // The top of the wall, catching the light.
    for (let k = 0; k < 3000 * density; k++) {
      const u = rnd(), [x, z] = spot(u), [x2, z2] = spot(u + 0.002), dir = norm([x2 - x, tall(u + 0.002) - tall(u), z2 - z]), t = rnd() - 0.5;
      put([x - dir[2] * t * THICK, tall(u), z + dir[0] * t * THICK], [0, 1, 0], [0.98, 0.87, 0.68], 0.022, dir, 0.5);
    }
    for (const u of [0, 1]) for (let k = 0; k < 260 * density * (u ? 2.5 : 1); k++) {
      const [x, z] = spot(u), [x2, z2] = spot(u + 0.002), dir = norm([x2 - x, 0, z2 - z]), t = rnd() - 0.5, s = u ? 1 : -1, y = rnd() * tall(u);
      put([x - dir[2] * t * THICK, y, z + dir[0] * t * THICK], [dir[0] * s, 0, dir[2] * s], LAYERS[Math.floor(hash(Math.floor(y / 0.041), 3) * LAYERS.length)], 0.024, [0, 1, 0], 0.6);
    }
    // The tree it is built around, its crown clear of the wall.
    for (let k = 0; k < 420 * density; k++) {
      const y = rnd() * 0.74, a = rnd() * 6.2832;
      put([C[0] + Math.cos(a) * 0.014 + 0.02 * Math.sin(y * 5), y, C[2] + Math.sin(a) * 0.014], [Math.cos(a), 0, Math.sin(a)], [0.42, 0.3, 0.21], 0.022, [0, 1, 0], 0.4);
    }
    for (const [dx, dy, dz, r] of [[0, 0.8, 0, 0.15], [-0.14, 0.74, 0.03, 0.105], [0.15, 0.75, -0.02, 0.11], [0.03, 0.9, 0.02, 0.1]])
      for (let k = 0; k < 90000 * r * r * density; k++) {
        const a = rnd() * 6.2832, t = Math.asin(rnd() * 2 - 1), q = r * (0.82 + 0.25 * rnd());
        const n: V = [Math.cos(a) * Math.cos(t), Math.sin(t), Math.sin(a) * Math.cos(t)];
        put([C[0] + dx + n[0] * q, dy + n[1] * q * 0.85, C[2] + dz + n[2] * q], n, mix([0.27, 0.36, 0.2], [0.6, 0.66, 0.36], clamp(0.35 + 0.4 * n[1] + 0.5 * (rnd() - 0.5))), 0.034, [Math.sin(k), 0.5, Math.cos(k)], 0.42);
      }
  },
};
