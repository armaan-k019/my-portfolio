// Unit checks for the world behind the chooser at / (src/components/chooser/world).

import { test, expect } from "@playwright/test";
import { away, cut, DOOR, EDGES, FADE, fill, generate, KIND, LEVELS, LOOP, NEAR, REF } from "../../src/components/chooser/world/generate";
import { moodAt, nextHall, shoreLeft } from "../../src/components/chooser/world/journey";

const world = generate(0.15, 0.65);

test("the same input builds the same world", () => {
  const again = generate(0.15, 0.65);
  expect(again.count).toBe(world.count);
  expect(Buffer.from(again.position.buffer).equals(Buffer.from(world.position.buffer))).toBe(true);
  expect(Buffer.from(again.color.buffer).equals(Buffer.from(world.color.buffer))).toBe(true);
});

test("every splat has a finite place and a positive size", () => {
  expect(world.count).toBeGreaterThan(10_000);
  expect(world.position.every(Number.isFinite)).toBe(true);
  expect(world.radius.every((r) => Number.isFinite(r) && r > 0)).toBe(true);
});

test("splats run far to near, so blending needs no sorting while it plays", () => {
  // The broad filler splats are drawn up to 0.45 m early on purpose.
  let farthestSoFar = -Infinity, worst = 0;
  for (let i = 0; i < world.count; i++) {
    const z = world.position[i * 3 + 2];
    worst = Math.max(worst, farthestSoFar - z);
    farthestSoFar = Math.max(farthestSoFar, z);
  }
  expect(worst).toBeLessThan(0.46);
});

test("a phone's world stays within its budget", () => {
  expect(generate(0.7, 0.65).count).toBeLessThan(360_000);
});

test("the hall holds stone, leaves, water and light", () => {
  const kinds = new Set<number>();
  for (let i = 0; i < world.count; i++) kinds.add(world.normal[i * 4 + 3]);
  expect([...kinds].sort()).toEqual(Object.values(KIND).sort());
});

// The walk: slabs of finer splats, and the light along the way.

const slab = (i: number) => fill(0.15, 1, { near: EDGES[i], far: EDGES[i + 1], base: cut(world, EDGES[i], EDGES[i + 1]), add: true });

test("the slabs hold every splat seen from the door, once", () => {
  const counts = EDGES.map((near, i) => cut(world, near, EDGES[i + 1] ?? -Infinity).count);
  expect(counts.reduce((a, b) => a + b, 0)).toBe(world.count);
});

test("from the door, a finished slab looks just as it did before", () => {
  // Radius and presence at the door, as the vertex shader works them out.
  const near = EDGES[4], far = EDGES[5], before = cut(world, near, far), after = slab(4);
  const was: string[] = [], now: string[] = [];
  const row = (p: Float32Array, i: number, r: number) => [p[i * 3], p[i * 3 + 1], p[i * 3 + 2], r].map((v) => v.toFixed(3)).join();
  for (let i = 0; i < before.count; i++) was.push(row(before.position, i, before.radius[i]));
  for (let i = 0; i < after.count; i++) {
    const [x, y, z] = after.position.subarray(i * 3, i * 3 + 3), [least, slope, shows] = after.size.subarray(i * 3, i * 3 + 3);
    const d = Math.max(NEAR, away(x, y, z, DOOR - REF));
    if (d >= shows * FADE * 0.985) continue; // not yet, or only just starting to fade in
    now.push(row(after.position, i, Math.max(least, slope * d)));
  }
  // Splats beyond the frame may be added; none that was there may change.
  const there = new Set(now);
  expect(was.filter((r) => !there.has(r)).length).toBeLessThan(was.length * 0.002);
  // In the frame, that is: `generate` leaves out what lies beyond it.
  const inFrame = now.filter((r) => { const [x, , z] = r.split(",").map(Number); return Math.abs(x) < (8 - z) * 0.65 + 2.4; });
  expect(inFrame.length).toBeLessThanOrEqual(before.count);
  expect(after.count).toBeGreaterThan(before.count * 1.5);
});

test("each distance keeps a shorter list, still far to near", () => {
  const s = slab(6);
  expect(s.levels.length).toBe(LEVELS.length * 2 + 1); // and again for the reflection
  for (let l = 0; l < LEVELS.length * 2; l++) {
    const list = s.index.subarray(s.levels[l], s.levels[l + 1]);
    if (l % LEVELS.length) expect(list.length).toBeLessThan(s.levels[l] - s.levels[l - 1]);
    expect(list.every((v, i) => i === 0 || v > list[i - 1])).toBe(true);
  }
});

test("the light starts and ends as baked, and never jumps", () => {
  expect(moodAt(LOOP)).toEqual(moodAt(0));
  expect(moodAt(0).sun).toEqual([1.5, 1.42, 1.2]); // what `shade` bakes with
  expect(moodAt(0).sky).toEqual([0.78, 0.94, 0.92]);
  expect(moodAt(0).bounce).toEqual([1.2, 1.1, 0.86]);
  let worst = 0;
  for (let s = 0.1; s <= LOOP; s += 0.1) {
    const a = moodAt(s - 0.1), b = moodAt(s);
    for (const k of ["low", "high", "sky"] as const) for (let i = 0; i < 3; i++) worst = Math.max(worst, Math.abs(a[k][i] - b[k][i]));
  }
  expect(worst).toBeLessThan(0.02);
});

test("one hall is gone and the next is whole before the walk starts over", () => {
  expect(shoreLeft(0)).toBe(1);
  expect(nextHall(0)).toBe(0);
  expect(shoreLeft(LOOP)).toBe(0);
  expect(nextHall(LOOP)).toBe(1);
});
