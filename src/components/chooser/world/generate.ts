// The world behind the chooser, as a list of splats: a vaulted stone hall,
// open on its right side to grass, trees, a lake and hills. Nothing is loaded.
// Every splat is sampled from the geometry described here, then lit once by
// marching a ray toward the sun and a few short ones around the point, so the
// arch shaped patches of light on the floor are real shadows of these arches.
//
// Units are metres. X runs right, Y up, and the hall runs along -Z, away from
// the camera. Pure and seeded: same input, same world. Runs in world.worker.ts.

export interface World {
  count: number;
  position: Float32Array; // xyz
  normal: Int8Array;      // xyz, then the kind (see KIND)
  color: Uint8Array;      // sRGB, then opacity
  radius: Float32Array;   // metres
}

export const KIND = { stone: 0, leaf: 1, light: 2, water: 3 } as const;

// The hall. Column centres stand at x = +/-HALF, every BAY metres from START.
export const HALF = 5.5;
export const BAY = 6;
export const START = 9;
export const BAYS = 11;
export const SPRING = 5;        // where the arches start
const END = START - BAYS * BAY;
const COL_R = 0.42;
const ARCH = 2.45;              // arcade arch radius
const RISE = 4.1;               // vault rise above VAULT_Y
const VAULT_Y = 6.2;
const WALL = 0.38;              // half thickness of the arcade wall
const AISLE = 5;                // the left aisle's width
const OUTER = -HALF - AISLE;
const LAKE_Y = -1.5;

// Towards the sun: over the viewer's right shoulder, so the faces we see are lit.
const SUN = norm([0.8, 0.56, 0.4]);

type V = [number, number, number];
function norm(v: V): V {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, v: number) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a: number, b: number, t: number) => a + (b - a) * t;

function hash(x: number, y: number, z: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(z | 0, 2147483647 - 1234567);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function noise(x: number, y: number, z: number) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const s = (t: number) => t * t * (3 - 2 * t);
  const fx = s(x - ix), fy = s(y - iy), fz = s(z - iz);
  const l = (dy: number, dz: number) => mix(hash(ix, iy + dy, iz + dz), hash(ix + 1, iy + dy, iz + dz), fx);
  return mix(mix(l(0, 0), l(1, 0), fy), mix(l(0, 1), l(1, 1), fy), fz);
}
const fbm = (x: number, y: number, z: number) =>
  noise(x, y, z) * 0.55 + noise(x * 2.1 + 7, y * 2.1, z * 2.1) * 0.3 + noise(x * 4.3, y * 4.3 + 3, z * 4.3) * 0.15;

// Which bay a depth is in, and how far it is from that bay's middle.
const bayOf = (z: number) => Math.floor((START - z) / BAY);
const alongBay = (z: number) => START - z - bayOf(z) * BAY - BAY / 2;

// How much of the vault is left at a point: 1 whole, 0 gone. Most bays are
// open to the sky between their ribs, and the edges around them are ragged.
const OPEN_BAYS = [0, 2, 3, 4, 6, 7, 9];
function vaultLeft(x: number, z: number) {
  const b = (START - z) / BAY;
  let d = 9;
  for (const o of OPEN_BAYS) d = Math.min(d, Math.abs(b - (o + 0.5)) - 0.5);
  return smooth(-0.22, 0.12, d + (fbm(x * 0.55, 3, z * 0.55) - 0.5) * 0.9);
}

const vaultY = (x: number, v: number) => VAULT_Y + RISE * Math.max(
  Math.sqrt(Math.max(0, 1 - (x / HALF) ** 2)),
  Math.sqrt(Math.max(0, 1 - (v / (BAY / 2)) ** 2)) * 0.94,
);
const archY = (v: number, r = ARCH) => (Math.abs(v) < r ? SPRING + Math.sqrt(r * r - v * v) : SPRING);

// Ground outside the hall, from the distance to its footprint.
function ground(x: number, z: number) {
  const dx = Math.max(x - HALF - 0.8, OUTER - 0.8 - x, 0), dz = Math.max(END - z, 0);
  const s = Math.hypot(dx, dz);
  const roll = (fbm(x * 0.12, 1, z * 0.12) - 0.5) * 1.1 * smooth(0, 6, s);
  const bank = -0.12 - 2.4 * smooth(3.5, 17, s);
  const ridge = 1 - Math.abs(noise(x * 0.021 + 3, 5, z * 0.021) * 2 - 1);
  const hills = smooth(50, 130, s) * (12 + 44 * ridge * ridge + 9 * fbm(x * 0.06, 9, z * 0.06));
  return bank + roll + hills;
}

interface Tree { x: number; z: number; y: number; h: number; r: number; tall: boolean }

function plantTrees(rnd: () => number): Tree[] {
  const trees: Tree[] = [];
  const add = (x: number, z: number, h: number, r: number, tall = false) =>
    trees.push({ x, z, y: ground(x, z), h, r, tall });
  // Placed by hand where they are seen between the arches, then a few more
  // along the shore and beyond the end of the hall.
  add(12.5, -3.5, 6.2, 2.1); add(10.6, -13.5, 7.4, 1.0, true); add(12, -15.4, 8.6, 1.1, true);
  add(15.5, -10, 5, 1.9); add(12.8, -25, 7.5, 2.5); add(17, -31, 9, 1.2, true); add(10.8, -39, 6.6, 2.3);
  add(-13.8, -5, 6.5, 2.2); add(-14.5, -17, 8.5, 1.2, true); add(-13.5, -29, 7, 2.4);
  for (let i = 0; i < 16; i++) {
    const a = rnd() * Math.PI, d = 8 + rnd() * 12;
    add(Math.cos(a) * (HALF + d), END - Math.sin(a) * d, 5 + rnd() * 4, 1.2 + rnd() * 1.3, rnd() < 0.35);
  }
  return trees.filter((t) => t.y > LAKE_Y + 0.15);
}

// `reach` is how far to the sides the view goes, as a slope. A phone sees a
// narrow slice, so it can have the same detail from far fewer splats.
export function generate(quality: number, reach = 1.5, seed = 19): World {
  let s = seed >>> 0;
  const rnd = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const trees = plantTrees(rnd);

  // Is this point inside the building? (Trees are handled in `lit`.)
  const solid = (x: number, y: number, z: number): boolean => {
    if (z < START && z > END) {
      const v = alongBay(z), ax = Math.abs(x);
      const edge = BAY / 2 - Math.abs(v);
      if (y < SPRING) {
        if (y < 0) return true;
        if (edge * edge + (ax - HALF) ** 2 < COL_R * COL_R) return true;
        if (Math.abs(x - OUTER) < WALL && edge < 0.6) return true;
      } else if (y < VAULT_Y + RISE + 0.5) {
        if (Math.abs(ax - HALF) < WALL && y > archY(v) && y < VAULT_Y + 2.6) return true;
        if (ax < HALF) {
          const c = vaultY(x, v);
          if (y > c && y < c + 0.5 && vaultLeft(x, z) > 0.5) return true;
        }
      }
      if (x < -HALF && x > OUTER - WALL) {
        if (Math.abs(x - OUTER) < WALL && y > 2.9 + Math.sqrt(Math.max(0, 1.7 * 1.7 - v * v)) && y < 6.6) return true;
        const u = (x + HALF + AISLE / 2) / (AISLE / 2);
        const c = 4.4 + 1.9 * Math.sqrt(Math.max(0, 1 - u * u));
        if (y > c && y < c + 0.4) return true;
      }
    }
    return false;
  };

  const lit = (p: V, n: V): number => {
    // A slightly different sun for every splat gives shadows a soft edge.
    const d: V = [SUN[0] + (rnd() - 0.5) * 0.035, SUN[1] + (rnd() - 0.5) * 0.035, SUN[2] + (rnd() - 0.5) * 0.035];
    const x = p[0] + n[0] * 0.06, y = p[1] + n[1] * 0.06, z = p[2] + n[2] * 0.06;
    for (let t = 0.22; t < 26; t += 0.26) {
      const xx = x + d[0] * t, yy = y + d[1] * t;
      // Above the vaults, or out past the right arcade: only trees are left.
      if (yy > 11 || xx > HALF + 0.7) break;
      if (solid(xx, yy, z + d[2] * t)) return 0;
    }
    // Leaves let some of the light through.
    for (const t of trees) {
      const cx = t.x - x, cy = t.y + t.h * (t.tall ? 0.52 : 0.68) - y, cz = t.z - z;
      const along = cx * d[0] + cy * d[1] + cz * d[2];
      if (along < 0.6) continue;
      const ry = t.h * (t.tall ? 0.48 : 0.34);
      const ox = (cx - along * d[0]) / t.r, oy = (cy - along * d[1]) / ry, oz = (cz - along * d[2]) / t.r;
      if (ox * ox + oy * oy + oz * oz < 1 && rnd() < 0.7) return 0;
    }
    return 1;
  };

  const open = (p: V, n: V): number => {
    if (p[0] > HALF + 5 || p[2] < END - 5) return 0.9; // open country
    let clear = 0;
    const rays = 5, far = 4;
    for (let i = 0; i < rays; i++) {
      const d = norm([n[0] + (rnd() - 0.5) * 1.9, n[1] + (rnd() - 0.5) * 1.9, n[2] + (rnd() - 0.5) * 1.9]);
      let hit = 1;
      for (let k = 1; k <= 5; k++) {
        const t = 0.15 + (far * k * k) / 25;
        if (solid(p[0] + d[0] * t, p[1] + d[1] * t, p[2] + d[2] * t)) { hit = t / far; break; }
      }
      clear += Math.min(1, hit);
    }
    return clear / rays;
  };

  const px: number[] = [], nk: number[] = [], col: number[] = [], rad: number[] = [], key: number[] = [];
  const spread = 1 / Math.sqrt(quality);
  const push = (p: V, n: V, c: V, a: number, r: number, kind: number, behind = 0) => {
    px.push(p[0], p[1], p[2]);
    nk.push(n[0] * 127, n[1] * 127, n[2] * 127, kind);
    col.push(clamp(c[0]) * 255, clamp(c[1]) * 255, clamp(c[2]) * 255, clamp(a) * 255);
    rad.push(r);
    key.push(p[2] - behind);
  };

  // Light on a surface: warm sun, cool green sky, and a little bounce back up
  // from the bright floor so the vaults are never black.
  const shade = (albedo: V, p: V, n: V): V => {
    const ndl = Math.max(0, n[0] * SUN[0] + n[1] * SUN[1] + n[2] * SUN[2]);
    const sun = ndl > 0 ? lit(p, n) * ndl : 0;
    const ao = open(p, n);
    const sky = (0.34 + 0.16 * n[1]) * (0.12 + 0.88 * ao);
    const bounce = Math.max(0, 0.35 - n[1] * 0.35) * 0.5 * Math.exp(-Math.max(0, p[1]) / 9);
    const g = (v: number) => Math.pow(clamp(v), 1 / 1.9);
    return [
      g(albedo[0] * (sun * 1.5 + sky * 0.78 + bounce * 1.2)),
      g(albedo[1] * (sun * 1.42 + sky * 0.94 + bounce * 1.1)),
      g(albedo[2] * (sun * 1.20 + sky * 0.92 + bounce * 0.86)),
    ];
  };

  // Splats get sparser and larger with distance, so near stone is crisp and
  // the far end costs little.
  const NEAR = 7;
  const thin = (x: number, y: number, z: number) => {
    const d = Math.hypot(x * 0.8, y - 2.2, z - 1.5);
    return clamp((NEAR / Math.max(NEAR, d)) ** 2, 0.02, 1);
  };
  const seen = (x: number, z: number) => z < 8 && Math.abs(x) < (8 - z) * reach + 2.5;

  // Sample a surface: `at` maps two randoms to a point, its normal and albedo.
  const DENSITY = 480 * quality;
  const surface = (area: number, peak: number, at: () => { p: V; n: V; c: V; keep?: number; a?: number } | null, fill = true) => {
    const n = Math.floor(area * DENSITY * peak + rnd());
    for (let i = 0; i < n; i++) {
      const q = at();
      if (!q || !seen(q.p[0], q.p[2])) continue;
      const w = thin(q.p[0], q.p[1], q.p[2]);
      if (rnd() * peak > w) continue;
      const keep = q.keep ?? 1;
      // Where the scan runs out, splats thin to specks and drift off the
      // surface they came from.
      if (keep < 1 && rnd() > keep * 0.85 + 0.1) continue;
      const loose = (1 - keep) ** 2;
      // One in nine is a broad soft splat set just inside the surface, which
      // closes the gaps between the fine ones. It is drawn before them.
      if (fill && keep > 0.9 && rnd() < 0.11) {
        const d = 0.07, c = shade(q.c, q.p, q.n);
        push([q.p[0] - q.n[0] * d, q.p[1] - q.n[1] * d, q.p[2] - q.n[2] * d], q.n, [c[0] * 0.94, c[1] * 0.94, c[2] * 0.94], q.a ?? 0.96, (0.13 * spread) / Math.sqrt(w), KIND.stone, 0.45);
        continue;
      }
      const p: V = [q.p[0] + (rnd() - 0.5) * loose * 1.6, q.p[1] + (rnd() - 0.3) * loose * 2, q.p[2] + (rnd() - 0.5) * loose * 1.6];
      const r = (0.039 * spread * mix(1, 0.3, loose) * (0.8 + rnd() * 0.5)) / Math.sqrt(w);
      push(p, q.n, shade(q.c, q.p, q.n), q.a ?? 0.96, r, KIND.stone);
    }
  };

  // Pale limestone laid in courses: each block its own tone, darker joints,
  // staining toward the ground and moss where it is damp.
  const stone = (along: number, y: number, id: number, course = 0.46, len = 0.95): V => {
    const row = Math.floor(y / course), off = (row & 1) * 0.5;
    const cell = Math.floor(along / len + off);
    const tone = 0.6 + 0.24 * hash(cell, row, id) + 0.1 * (fbm(along * 1.7, y * 1.7, id) - 0.5);
    const joint = Math.min(y / course - row, 1 - (y / course - row)) * course < 0.028 ||
      Math.min(along / len + off - cell, 1 - (along / len + off - cell)) * len < 0.022;
    const k = joint ? tone * 0.58 : tone;
    const moss = smooth(0.52, 0.72, fbm(along * 0.7 + id, y * 0.45, id * 3.1)) * smooth(4.2, 0.2, y) * 0.75;
    return [mix(k, 0.2, moss), mix(k * 0.985, 0.27, moss), mix(k * 0.9, 0.13, moss)];
  };

  const peakAt = (x: number, y: number, z0: number, z1: number) =>
    Math.max(thin(x, y, z0), thin(x, y, z1), z0 > 3 && z1 < 3 ? thin(x, y, 3) : 0);

  for (let b = 0; b < BAYS; b++) {
    const zc = START - b * BAY - BAY / 2, z0 = zc + BAY / 2, z1 = zc - BAY / 2;
    const near = peakAt(0, 2.2, z0, z1);

    // Floor: flagstones, with shallow water standing in the hollows.
    surface(2 * HALF * BAY * 0.7, near, () => {
      const x = (rnd() * 2 - 1) * (HALF + 0.6), z = zc + (rnd() - 0.5) * BAY;
      const wet = smooth(0.46, 0.55, fbm(x * 0.32 + 4, 2, z * 0.22));
      const c = stone(x, z + 200, 7, 1, 1);
      const k = mix(0.95, 0.42, wet);
      return { p: [x, 0, z], n: [0, 1, 0], c: [c[0] * k, c[1] * k, c[2] * k], a: mix(0.96, 0.055, wet) };
    });
    // The aisle floor.
    surface(AISLE * BAY, peakAt(-7, 0, z0, z1), () => {
      const x = -HALF - 0.5 - rnd() * (AISLE - 0.4), z = zc + (rnd() - 0.5) * BAY;
      return { p: [x, 0, z], n: [0, 1, 0], c: stone(x, z + 200, 8, 1, 1) };
    });

    for (const side of [-1, 1]) {
      const X = side * HALF, near2 = peakAt(X, 3, z0, z1);
      // Column, with a base and a flared capital.
      surface(2 * Math.PI * COL_R * SPRING * 2.2, peakAt(X, 2.5, z0, z0 - 0.4), () => {
        const a = rnd() * Math.PI * 2, y = rnd() * SPRING;
        const base = y < 0.5 ? 0.2 * smooth(0.5, 0.16, y) : 0;
        const cap = y > SPRING - 0.7 ? 0.24 * smooth(SPRING - 0.7, SPRING - 0.08, y) : 0;
        const ring = Math.abs(y - (SPRING - 0.78)) < 0.05 ? 0.06 : 0;
        const r = COL_R + base + cap + ring;
        const n = norm([Math.cos(a), base > 0 ? 0.5 : cap > 0 ? -0.45 : 0, Math.sin(a)]);
        return { p: [X + Math.cos(a) * r, y, z0 + Math.sin(a) * r], n, c: stone(a * 0.7, y, b * 2 + side + 20, 0.62, 2.2) };
      });
      // Arcade wall above the arches, both faces.
      const top = VAULT_Y + 2.6;
      for (const face of [-1, 1]) surface(BAY * (top - SPRING) * 1.3, near2, () => {
        const v = (rnd() - 0.5) * BAY, y = SPRING + rnd() * (top - SPRING);
        const lip = archY(v);
        if (y < lip) return null;
        // The arch is picked out by a ring of wedge stones.
        const rr = Math.hypot(v, y - SPRING);
        const ringed = rr < ARCH + 0.42 && Math.abs(v) < ARCH + 0.42;
        const c = ringed ? stone(Math.atan2(y - SPRING, v) * ARCH, 3.6, 40 + b, 9, 0.52) : stone(v + b * BAY, y, 50 + side);
        const proud = ringed ? 0.05 : 0;
        const z = zc - v;
        const keep = face * side > 0 || y < VAULT_Y + 0.6 ? 1 : mix(1, 0.25, smooth(VAULT_Y + 0.6, top, y) * (1 - vaultLeft(X * 0.9, z)));
        return { p: [X + face * (WALL + proud), y, z], n: [face, 0, 0], c, keep };
      });
      // Underside of each arch.
      surface(Math.PI * ARCH * WALL * 2, near2, () => {
        const a = rnd() * Math.PI, x = X + (rnd() * 2 - 1) * WALL;
        return { p: [x, SPRING + Math.sin(a) * ARCH, zc - Math.cos(a) * ARCH], n: [0, -Math.sin(a), Math.cos(a)], c: stone(a * ARCH, 3.6, 40 + b, 9, 0.52) };
      });
    }

    // Groin vault over the nave, fading to loose points where it is broken.
    surface(2 * HALF * BAY * 1.15, peakAt(0, 9, z0, z1), () => {
      const x = (rnd() * 2 - 1) * HALF, v = (rnd() - 0.5) * BAY, z = zc - v;
      const keep = vaultLeft(x, z);
      if (keep < 0.03) return null;
      const y = vaultY(x, v), e = 0.02;
      const dx = (vaultY(x + e, v) - vaultY(x - e, v)) / (2 * e), dv = (vaultY(x, v + e) - vaultY(x, v - e)) / (2 * e);
      const n = norm([clamp(dx, -6, 6), -1, -clamp(dv, -6, 6)]);
      const c = stone(x, z + 200, 60 + b, 0.5, 0.9);
      return { p: [x, y, z], n, c, keep };
    });
    // Ribs along the groins and between bays, standing proud of the vault.
    surface(34 * 0.34 * 4.5, peakAt(0, 9, z0, z1), () => {
      const which = rnd() * 3, t = rnd() * 2 - 1;
      const x = t * HALF, v = which < 1 ? t * (BAY / 2) : which < 2 ? -t * (BAY / 2) : -BAY / 2;
      const y = VAULT_Y + RISE * Math.sqrt(Math.max(0, 1 - t * t));
      const z = zc - v, a = rnd() * Math.PI, rr = which < 2 ? 0.13 : 0.24;
      const keep = Math.max(vaultLeft(x, z), 0.95);
      if (keep < 0.04) return null;
      return { p: [x + Math.cos(a) * rr * 0.4, y - Math.sin(a) * rr, z + Math.cos(a) * rr], n: norm([-t * 0.3, -Math.sin(a), Math.cos(a)]), c: stone(t * 8, 3.6, 70 + b, 9, 0.6), keep };
    }, false);

    // The left aisle: its vault, and an outer wall with a window in each bay.
    surface(AISLE * BAY * 1.4, peakAt(-8, 5, z0, z1), () => {
      const a = rnd() * Math.PI, z = zc + (rnd() - 0.5) * BAY;
      const x = -HALF - AISLE / 2 + Math.cos(a) * (AISLE / 2 - 0.2), y = 4.4 + Math.sin(a) * 1.9;
      return { p: [x, y, z], n: norm([-Math.cos(a), -Math.sin(a), 0]), c: stone(a * 2.6, z + 200, 80, 0.5, 0.9) };
    });
    surface(BAY * 5.6, peakAt(OUTER, 3, z0, z1), () => {
      const v = (rnd() - 0.5) * BAY, y = rnd() * 5.6;
      const openTop = 2.9 + Math.sqrt(Math.max(0, 1.7 * 1.7 - v * v));
      if (Math.abs(v) < 1.7 && y > 0.9 && y < openTop) return null;
      return { p: [OUTER + WALL, y, zc - v], n: [1, 0, 0], c: stone(v + b * BAY, y, 90) };
    });

    // Ivy: hanging from the broken vault edges and climbing some columns.
    const side = b % 2 ? 1 : -1;
    const ivy = Math.floor(12000 * quality * near);
    for (let i = 0; i < ivy; i++) {
      const y = rnd() ** 0.8 * (SPRING + 2), a = rnd() * Math.PI * 2;
      if (fbm(a * 1.1, y * 0.5, b * 7) < 0.46 + y * 0.018) continue;
      const r = y > SPRING - 0.5 ? COL_R + 0.3 : COL_R + 0.06 + rnd() * 0.1;
      const n = norm([Math.cos(a) + rnd() - 0.5, 0.5 + rnd() * 0.6, Math.sin(a) + rnd() - 0.5]);
      const p: V = [side * HALF + Math.cos(a) * r, y, z0 + Math.sin(a) * r];
      if (!seen(p[0], p[2])) continue;
      const g = 0.45 + rnd() * 0.75;
      push(p, n, shade([0.15 * g, 0.25 * g, 0.09 * g], p, n), 0.95, (0.026 + rnd() * 0.022) * spread / Math.sqrt(near), KIND.leaf);
    }
  }

  // Ground, lake and hills: even in angle and in the logarithm of distance,
  // which is even on screen.
  const land = Math.floor(74000 * quality);
  for (let i = 0; i < land; i++) {
    const d = 5 * Math.pow(46, rnd()), a = (rnd() * 2 - 1) * 1.02;
    const x = Math.sin(a) * d, z = 5 - Math.cos(a) * d;
    if (z > END - 0.6 && x < HALF + 0.35 && x > OUTER - 0.5) continue;
    if (z > END && x < 0 && rnd() < 0.6) continue;
    const y = ground(x, z), r = 0.0105 * d * spread * (0.8 + rnd() * 0.6);
    if (y < LAKE_Y) {
      // Still water: bright under the sky, with long soft streaks.
      const streak = noise(x * 0.05, 4, z * 0.6 + x * 0.05), k = 0.78 + streak * 0.17;
      push([x, LAKE_Y, z], [0, 1, 0], [k * 0.86, k * 0.98, k * 0.94], 0.9, r * 1.5, KIND.water);
      continue;
    }
    const e = 0.3 + d * 0.01;
    const n = norm([(ground(x - e, z) - ground(x + e, z)) / (2 * e), 1, (ground(x, z - e) - ground(x, z + e)) / (2 * e)]);
    const patch = fbm(x * 0.22, 6, z * 0.22), shore = smooth(0.5, 0, y - LAKE_Y);
    const g = 0.75 + patch * 0.7 + (rnd() - 0.5) * 0.25;
    const wood = smooth(0.48, 0.62, fbm(x * 0.045, 2, z * 0.045)) * smooth(40, 80, d);
    const c: V = [mix(mix(0.21, 0.36, patch) * g, 0.09, wood), mix(0.30 * g, 0.18, wood), mix(0.12 * g, 0.11, wood)];
    const cs: V = [mix(c[0], 0.62, shore), mix(c[1], 0.58, shore), mix(c[2], 0.46, shore)];
    push([x, y, z], n, shade(cs, [x, y, z], n), 0.97, r * (d > 60 ? 1.35 : 1), KIND.stone);
    // Grass blades and small flowers close to the hall.
    if (d < 34 && shore < 0.2) {
      const blades = d < 18 ? 6 : 2;
      for (let k = 0; k < blades; k++) {
        const hgt = rnd() * (0.18 + 0.4 * patch), bx = x + (rnd() - 0.5) * r * 4, bz = z + (rnd() - 0.5) * r * 4;
        const bn = norm([rnd() - 0.5, 0.7, rnd() - 0.5]);
        const flower = rnd() < 0.05 && patch > 0.5;
        const h = 0.6 + (hgt / 0.5) * 0.7;
        const bc: V = flower ? (rnd() < 0.5 ? [0.95, 0.92, 0.84] : [0.86, 0.58, 0.26]) : [0.25 * h, 0.35 * h, 0.12 * h];
        push([bx, ground(bx, bz) + hgt, bz], bn, shade(bc, [bx, y + hgt, bz], bn), 0.95, r * (flower ? 0.42 : 0.4), KIND.leaf);
      }
    }
  }

  // Trees: a trunk, and leaves gathered into clumps on the crown's surface.
  for (const t of trees) {
    const d = Math.hypot(t.x, t.z - 3), w = clamp((13 / Math.max(d, 13)) ** 2, 0.03, 1);
    const cy = t.y + t.h * (t.tall ? 0.52 : 0.68), ry = t.h * (t.tall ? 0.48 : 0.34);
    const leaves = Math.floor(8000 * w * quality * (t.r / 2 + 0.5));
    const clumps = Array.from({ length: t.tall ? 26 : 20 }, () => {
      const a = rnd() * Math.PI * 2, u = rnd() * 2 - 1, k = Math.sqrt(1 - u * u), out = 0.55 + rnd() * 0.3;
      return [Math.cos(a) * k * out, u * out, Math.sin(a) * k * out, 0.22 + rnd() * 0.24];
    });
    const hue = rnd();
    for (let i = 0; i < leaves; i++) {
      const c = clumps[Math.floor(rnd() * clumps.length)];
      const a = rnd() * Math.PI * 2, u = rnd() * 2 - 1, k = Math.sqrt(1 - u * u), rr = c[3] * (0.75 + rnd() * 0.35);
      const n: V = norm([Math.cos(a) * k, u, Math.sin(a) * k]);
      const p: V = [t.x + (c[0] + n[0] * rr) * t.r, cy + (c[1] + n[1] * rr) * ry, t.z + (c[2] + n[2] * rr) * t.r];
      if (!seen(p[0], p[2])) continue;
      const g = 0.55 + rnd() * 0.7;
      const alb: V = [mix(0.12, 0.2, hue) * g, mix(0.23, 0.28, hue) * g, 0.09 * g];
      push(p, n, shade(alb, p, n), 0.95, (0.045 + rnd() * 0.035) * spread / Math.sqrt(w), KIND.leaf);
    }
    const bark = Math.floor(260 * w * quality);
    for (let i = 0; i < bark; i++) {
      const a = rnd() * Math.PI * 2, y = rnd() * t.h * 0.55, r = 0.16 * (1 - y / t.h);
      const n: V = [Math.cos(a), 0, Math.sin(a)], p: V = [t.x + n[0] * r, t.y + y, t.z + n[2] * r];
      push(p, n, shade([0.3, 0.27, 0.2], p, n), 0.95, 0.07 * spread / Math.sqrt(w), KIND.stone);
    }
  }

  // Sunlight hanging in the air: kept only where a ray from it reaches the
  // sun, so the shafts are cut by the same arches as the floor.
  const motes = Math.floor(9000 * Math.sqrt(quality));
  for (let i = 0; i < motes; i++) {
    const p: V = [(rnd() * 2 - 1) * HALF, rnd() * 9, 2 - rnd() * 46];
    if (solid(p[0], p[1], p[2]) || !lit(p, [0, 0, 0])) continue;
    const speck = rnd() < 0.12;
    push(p, [0, 0, 1], [1, 0.96, 0.84], speck ? 0.8 : 0.07, speck ? 0.012 + rnd() * 0.012 : 0.45 + rnd() * 0.4, KIND.light);
  }

  // Far to near. The camera always looks down -Z, so this one order is right
  // from everywhere it goes and the splats never need sorting again.
  const count = rad.length;
  const order = new Uint32Array(count);
  for (let i = 0; i < count; i++) order[i] = i;
  order.sort((a, b) => key[a] - key[b]);
  const w: World = {
    count,
    position: new Float32Array(count * 3), normal: new Int8Array(count * 4),
    color: new Uint8Array(count * 4), radius: new Float32Array(count),
  };
  for (let i = 0; i < count; i++) {
    const j = order[i];
    for (let k = 0; k < 3; k++) w.position[i * 3 + k] = px[j * 3 + k];
    for (let k = 0; k < 4; k++) { w.normal[i * 4 + k] = nk[j * 4 + k]; w.color[i * 4 + k] = col[j * 4 + k]; }
    w.radius[i] = rad[j];
  }
  return w;
}
