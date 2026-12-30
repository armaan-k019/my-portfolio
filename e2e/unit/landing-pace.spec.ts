// When the landing world gives up detail (src/components/chooser/world/pace.ts).

import { test, expect } from "@playwright/test";
import { pacer } from "../../src/components/chooser/world/pace";

type Cost = (d: { quality: number; keep: number }) => number;
// `cost` is a frame's milliseconds at a given detail, on a screen of `dpr`.
function run(p: ReturnType<typeof pacer>, seconds: number, cost: Cost, dpr = 2) {
  let changes = 0;
  for (let ms = 0; ms < seconds * 1000;) {
    const ratio = Math.min(dpr, p.now.quality), f = cost({ quality: ratio, keep: p.now.keep });
    ms += f;
    if (p.frame(f, ratio)) changes++;
  }
  return changes;
}
const smooth: Cost = () => 16.7;
const heavy: Cost = (d) => Math.max(16.7, 30 * (d.quality / 1.5) * d.keep);

test("a smooth walk keeps every pixel and splat", () => {
  const p = pacer(1.5);
  expect(run(p, 160, smooth)).toBe(0);
  expect(p.now).toEqual({ quality: 1.5, keep: 1 });
});

test("a computer that struggles only later in the walk still gets less to draw", () => {
  const p = pacer(1.5);
  run(p, 60, smooth);
  run(p, 20, heavy);
  expect(heavy(p.now)).toBeLessThan(19.5);
});

test("on a 1x screen it thins the splats, having no spare pixels", () => {
  const p = pacer(1.5);
  run(p, 20, heavy, 1);
  run(p, 20, (d) => Math.max(16.7, 26 * d.keep), 1);
  expect(p.now.keep).toBeLessThan(1);
});

test("a passing hitch costs no detail, wherever it falls", () => {
  for (let offset = 0; offset < 90; offset++) {
    const p = pacer(1.5);
    const frames = (n: number, ms: number) => { for (let i = 0; i < n; i++) p.frame(ms, p.now.quality); };
    frames(180 + offset, 16.7);
    frames(45, 40);
    frames(600, 16.7);
    expect(p.now, `starting ${offset} frames in`).toEqual({ quality: 1.5, keep: 1 });
  }
});

test("when less detail does not help, it is put back and left alone for a while", () => {
  const p = pacer(1.5);
  run(p, 30, smooth);
  const changes = run(p, 60, () => 33); // something else has the graphics chip
  expect(p.now).toEqual({ quality: 1.5, keep: 1 });
  expect(changes).toBeLessThanOrEqual(4); // down and back, twice at most
});
