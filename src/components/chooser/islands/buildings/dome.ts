// A small domed hall with two curved arcades: the stone hall behind the tiles,
// seen whole and from outside. Round arches, ribs, and a tiled dome.
import { hash, mix, norm, type Building, type Put, type V } from "./kit";

const STONE: V = [0.97, 0.92, 0.81], SHADE: V = [0.74, 0.69, 0.6], TILE: V = [0.78, 0.5, 0.36], DARK: V = [0.6, 0.36, 0.27];
const C: V = [0.03, 0, -0.15];
const R = 0.3, WALL = 0.045, BASE = 0.05, SPRING = 0.28, TOP = 0.5, RISE = 0.34;
const BAY = Math.PI / 4;

// An arched wall along a line: where(s) gives a place s along it and the way out.
function arcade(put: Put, rnd: () => number, density: number, o: {
  length: number; bay: number; half: number; spring: number; foot: number; top: number; thick: number;
  where: (s: number) => { x: number; z: number; nx: number; nz: number };
}) {
  const open = (s: number, y: number) => {
    const d = Math.abs((((s % o.bay) + o.bay) % o.bay) - o.bay / 2);
    return d < o.half && y < o.spring + 1.12 * Math.sqrt(Math.max(0, o.half * o.half - d * d)) ? 1 : 0;
  };
  for (const face of [1, -1]) for (let k = 0, m = o.length * (o.top - o.foot) * 46000 * density; k < m; k++) {
    const s = rnd() * o.length, y = o.foot + rnd() * (o.top - o.foot);
    if (open(s, y)) continue;
    const w = o.where(s), off = (face * o.thick) / 2;
    // Courses, with a joint now and then, and a paler ring of stones round each arch.
    const course = Math.floor(y / 0.032), block = Math.floor(s / 0.06 + (course % 2) * 0.5);
    let c = mix(STONE, SHADE, 0.34 * hash(course, block));
    if ((y / 0.032) % 1 < 0.16) c = mix(c, SHADE, 0.6);
    const d = Math.abs((((s % o.bay) + o.bay) % o.bay) - o.bay / 2);
    if (y > o.spring && Math.hypot(d, (y - o.spring) / 1.12) < o.half + 0.016) c = [1, 0.96, 0.87];
    put([w.x + w.nx * off, y, w.z + w.nz * off], [w.nx * face, 0, w.nz * face], c, 0.022, [-w.nz, 0, w.nx], 0.55);
  }
  // The thickness of the wall inside each arch.
  const bays = Math.round(o.length / o.bay);
  for (let b = 0; b < bays; b++) for (let k = 0; k < 330 * density * (o.half / 0.08); k++) {
    const a = rnd() * 2 - 1, t = rnd() - 0.5, mid = (b + 0.5) * o.bay, straight = rnd() < 0.55;
    const u = straight ? Math.sign(a) : Math.sin((a * Math.PI) / 2), y = straight ? o.foot + rnd() * (o.spring - o.foot) : o.spring + 1.12 * o.half * Math.cos((a * Math.PI) / 2);
    const w = o.where(mid + u * o.half);
    put([w.x + w.nx * t * o.thick, y, w.z + w.nz * t * o.thick], norm([w.nz * u, straight ? 0 : -1, -w.nx * u]), mix(STONE, SHADE, 0.55), 0.02, [0, 1, 0], 0.6);
  }
}

const ring = (put: Put, rnd: () => number, n: number, r0: number, r1: number, y: number, h: number, c: V) => {
  for (let k = 0; k < n; k++) {
    const a = rnd() * 6.2832, top = rnd() < 0.5, r = top ? r0 + rnd() * (r1 - r0) : r1;
    put([C[0] + Math.cos(a) * r, top ? y + h : y + rnd() * h, C[2] + Math.sin(a) * r], top ? [0, 1, 0] : [Math.cos(a), 0, Math.sin(a)], mix(c, SHADE, rnd() * 0.2), 0.02, [-Math.sin(a), 0, Math.cos(a)], 0.45);
  }
};

export const dome: Building = {
  trees: [
    { at: [-0.52, 0, -0.33], h: 0.66, r: 0.07, on: 0 }, { at: [0.6, 0, -0.34], h: 0.58, r: 0.068, on: 0 }, { at: [0.72, 0, 0.0], h: 0.36, r: 0.05, on: 0 }, { at: [0.5, 0, 0.2], h: 0.2, r: 0.04, on: 0 },
  ],
  draw(put, rnd, density) {
    for (let i = 0; i < 3; i++) ring(put, rnd, 620 * density, 0.2, 0.4 - i * 0.03, i * 0.017, 0.017, STONE);
    arcade(put, rnd, density, {
      length: R * 2 * Math.PI, bay: R * BAY, half: 0.077, spring: SPRING, foot: BASE, top: TOP, thick: WALL,
      // An arch faces straight out.
      where: (s) => { const a = s / R + Math.PI / 2 - BAY / 2; return { x: C[0] + Math.cos(a) * R, z: C[2] + Math.sin(a) * R, nx: Math.cos(a), nz: Math.sin(a) }; },
    });
    ring(put, rnd, 900 * density, 0.24, R + 0.045, TOP, 0.024, [1, 0.96, 0.87]);
    // The dome: tile between stone ribs, a little taller than round.
    for (let k = 0; k < 7800 * density; k++) {
      const a = rnd() * 6.2832, t = Math.asin(rnd() * 0.985), rib = Math.abs(((a / (Math.PI / 6)) % 1) - 0.5) * (Math.PI / 6) * Math.cos(t) * R < 0.0105;
      const r = (R + 0.012 + (rib ? 0.009 : 0)) * Math.cos(t), y = TOP + 0.024 + RISE * Math.sin(t);
      const row = Math.floor(t / 0.075);
      const c = rib ? STONE : mix(TILE, DARK, 0.75 * hash(row, Math.floor(a * 18)) * ((t / 0.075) % 1 < 0.25 ? 1.3 : 0.6));
      put([C[0] + Math.cos(a) * r, y, C[2] + Math.sin(a) * r], norm([Math.cos(a) * Math.cos(t), Math.sin(t) * 0.9, Math.sin(a) * Math.cos(t)]), c, 0.024, [-Math.cos(a) * Math.sin(t), Math.cos(t), -Math.sin(a) * Math.sin(t)], rib ? 0.4 : 0.6);
    }
    // The lantern on top.
    const up = TOP + 0.024 + RISE * 0.975;
    ring(put, rnd, 200 * density, 0, 0.062, up, 0.014, STONE);
    for (let k = 0; k < 420 * density; k++) {
      const a = rnd() * 6.2832, y = rnd() * 0.075, gap = Math.sin(a * 6) > 0.1;
      put([C[0] + Math.cos(a) * 0.04, up + 0.014 + y, C[2] + Math.sin(a) * 0.04], [Math.cos(a), 0, Math.sin(a)], gap ? [0.3, 0.27, 0.25] : STONE, 0.015, [0, 1, 0], 0.4);
    }
    for (let k = 0; k < 330 * density; k++) {
      const a = rnd() * 6.2832, v = Math.sqrt(rnd());
      put([C[0] + Math.cos(a) * 0.055 * v, up + 0.089 + 0.085 * (1 - v), C[2] + Math.sin(a) * 0.055 * v], norm([Math.cos(a), 0.6, Math.sin(a)]), mix(TILE, DARK, rnd() * 0.5), 0.017, [0, 1, 0], 0.5);
    }
    // Two arms curve back from it.
    for (const side of [-1, 1]) {
      const at = (s: number) => {
        const a = (s / 0.45) * (Math.PI / 2);
        return { x: C[0] + side * (R + 0.02 + 0.34 * Math.sin(a)), z: C[2] + 0.1 - 0.16 * (1 - Math.cos(a)), nx: side * 0.2 * Math.sin(a), nz: 0.3 * Math.cos(a) };
      };
      const where = (s: number) => { const w = at(s), l = Math.hypot(w.nx, w.nz) || 1; return { ...w, nx: w.nx / l, nz: w.nz / l }; };
      arcade(put, rnd, density, { length: 0.45, bay: 0.15, half: 0.05, spring: 0.16, foot: 0, top: 0.28, thick: 0.05, where });
      for (let k = 0; k < 620 * density; k++) {
        const s = rnd() * 0.45, t = rnd() * 2 - 1, w = where(s);
        put([w.x + w.nx * t * 0.045, 0.28 + 0.035 * (1 - Math.abs(t)), w.z + w.nz * t * 0.045], norm([w.nx * t, 0.8, w.nz * t]), mix(TILE, DARK, 0.6 * hash(Math.floor(s / 0.02))), 0.021, [w.nx, 0, w.nz], 0.5);
      }
    }
  },
};
