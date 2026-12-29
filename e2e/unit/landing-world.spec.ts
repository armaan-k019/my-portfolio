// Unit checks for the world behind the chooser at / (src/components/chooser/world).

import { test, expect } from "@playwright/test";
import { generate, KIND } from "../../src/components/chooser/world/generate";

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
