// One thin shell of concrete, curved both ways but made only of straight lines,
// with a hall under it behind glass. It pinches at the middle and lifts at the ends.
import { mix, norm, type Building, type V } from "./kit";

const C: V = [0.03, 0, -0.1], TURN = -0.66, LONG = 0.4;
const cos = Math.cos(TURN), sin = Math.sin(TURN);
const PALE: V = [0.98, 0.95, 0.88], LINE: V = [0.77, 0.72, 0.64], WOOD: V = [0.86, 0.6, 0.38];

// Across (-1 to 1 from foot to foot) and along (-1 back to 1 front).
function local(a: number, l: number): V {
  const end = l * l, wide = 0.27 + 0.2 * end, high = 0.4 + (l > 0 ? 0.46 : 0.32) * end;
  // The crown leans out over the door.
  const y = high * (1 - a * a);
  return [a * wide, y, l * LONG * (1 + (l > 0 ? 0.28 : 0.1) * end * (1 - a * a))];
}
const place = ([x, y, z]: V): V => [C[0] + x * cos + z * sin, y, C[2] - x * sin + z * cos];
const turn = ([x, y, z]: V): V => [x * cos + z * sin, y, -x * sin + z * cos];

export const shell: Building = {
  trees: [
    { at: [0.7, 0, -0.14], h: 0.56, r: 0.064, on: 0 }, { at: [0.66, 0, 0.06], h: 0.36, r: 0.05, on: 0 }, { at: [-0.6, 0, -0.08], h: 0.44, r: 0.056, on: 0 }, { at: [0.56, 0, 0.16], h: 0.27, r: 0.046, on: 0 },
  ],
  draw(put, rnd, density) {
    for (let k = 0; k < 30000 * density; k++) {
      const a = rnd() * 2 - 1, l = rnd() * 2 - 1, e = 0.01, p = local(a, l), q = local(a + e, l), w = local(a, l + e);
      const da: V = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], dl: V = [w[0] - p[0], w[1] - p[1], w[2] - p[2]];
      let n = norm([da[1] * dl[2] - da[2] * dl[1], da[2] * dl[0] - da[0] * dl[2], da[0] * dl[1] - da[1] * dl[0]]);
      if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
      const under = rnd() < 0.45, edge = 1 - Math.abs(l) < 0.035;
      // The boards it was cast on: two families of straight lines that cross.
      const one = Math.abs((((a + l * 0.55) * 6.5) % 1 + 1) % 1 - 0.5), two = Math.abs((((a - l * 0.55) * 6.5) % 1 + 1) % 1 - 0.5);
      let c = one > 0.455 || two > 0.455 ? LINE : PALE;
      if (edge) c = [1, 0.98, 0.93];
      if (under) c = mix(WOOD, [0.6, 0.38, 0.24], one > 0.42 ? 0.7 : 0);
      const s = under ? -0.03 : 0.008, side: V = under ? [-n[0], -n[1], -n[2]] : n;
      put(place([p[0] + n[0] * s, p[1] + n[1] * s, p[2] + n[2] * s]), turn(side), c, 0.029, turn(norm(one < two ? dl : da)), 0.62, under ? 0.22 : undefined);
    }
    // The lip at each mouth, so the thinness shows.
    for (const l of [-1, 1]) for (let k = 0; k < 620 * density; k++) {
      const a = rnd() * 2 - 1, p = local(a, l);
      put(place([p[0], p[1] - rnd() * 0.02, p[2]]), turn([0, 0, l]), [1, 0.97, 0.9], 0.019, turn(norm([1, -2 * a, 0])), 0.45, l > 0 ? 0.75 : undefined);
    }
    // Glass, set back from each mouth, between timber posts.
    for (const at of [0.5, -0.55]) {
      const wide = local(1, at)[0], high = local(0, at)[1], z = at * LONG;
      for (let k = 0; k < 2600 * density; k++) {
        const a = rnd() * 2 - 1, y = rnd() * high;
        if (y > high * (1 - a * a) - 0.012) continue;
        const post = Math.abs((((a * wide) / 0.058) % 1 + 1) % 1 - 0.5) > 0.4 || Math.abs(y - 0.19) < 0.007;
        const c: V = post ? WOOD : mix([0.96, 0.72, 0.4], [0.2, 0.34, 0.42], Math.min(1, y / 0.2 + 0.25 * rnd()));
        put(place([a * wide, y, z + (post ? 0.008 : 0)]), turn([0, 0, Math.sign(at)]), c, 0.021, [0, 1, 0], post ? 0.35 : 0.5, 0.6);
      }
    }
    // A stone floor that runs out to meet the path.
    for (let k = 0; k < 1700 * density; k++) {
      const a = rnd() * 2 - 1, l = rnd() * 2.3 - 1, wide = 0.3 + 0.16 * Math.min(1, l * l);
      put(place([a * wide, 0.018, l * LONG]), [0, 1, 0], mix(PALE, LINE, 0.25 + 0.5 * rnd()), 0.026, turn([1, 0, 0]), 0.5);
    }
  },
};
