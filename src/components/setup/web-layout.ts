import type { SkillGraph } from "@/lib/skills-graph";

// Where everything hangs in the skills web. The most connected file sits at
// the hub, each family takes a slice of the circle sized by how many it has,
// and within a slice the better connected hang nearer the middle. Same data
// in, same web out, on every load.

export type Vec3 = [number, number, number];

export interface WebLayout {
  positions: Vec3[];      // by node index
  radius: number[];       // drop size, from the file's length
  families: Map<string, Vec3>; // where each family's name goes, past its last drop
  reach: number;          // the web's radius
}

export const REACH = 8.6;
const INNER = 2.5;
const SQUASH = 0.86; // a web is a little wider than it is tall
const TURN = Math.PI / 2;

// mulberry32: a small seeded generator, so the layout never changes between loads
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The web is a shallow funnel: its rim leans toward the visitor.
export const funnel = (x: number, y: number) => 2.6 * ((x * x + y * y) / (REACH * REACH)) - 0.9;

export function layoutWeb(graph: SkillGraph): WebLayout {
  const rand = rng(20261229);
  const n = graph.nodes.length;
  const index = new Map(graph.nodes.map((s, i) => [s.id, i]));
  const degree = new Array<number>(n).fill(0);
  for (const e of graph.edges) {
    degree[index.get(e.source)!]++;
    degree[index.get(e.target)!]++;
  }
  const hub = degree.indexOf(Math.max(...degree));
  const radius = graph.nodes.map((s) => 0.2 + Math.sqrt(s.lines) / 62);

  // Slices, in the graph's own family order.
  const members = graph.families.map((f) => graph.nodes.map((_, i) => i).filter((i) => i !== hub && graph.nodes[i].family === f.id));
  const share = members.map((m) => m.length + 1.6);
  const total = share.reduce((a, b) => a + b, 0) || 1;
  const x = new Array<number>(n).fill(0), y = new Array<number>(n).fill(0);
  const homeX = [...x], homeY = [...y];
  const middle: number[] = [];
  let from = TURN;
  graph.families.forEach((_, f) => {
    const width = (share[f] / total) * Math.PI * 2;
    middle.push(from + width / 2);
    const order = [...members[f]].sort((a, b) => degree[b] - degree[a]);
    order.forEach((i, k) => {
      // Nearer the hub the better connected; side to side, a golden step apart.
      const out = order.length === 1 ? 0.62 : Math.sqrt((k + 0.5) / order.length);
      const r = INNER + (REACH - INNER - 0.5) * out;
      const a = from + width * (0.14 + 0.72 * ((k * 0.618 + 0.5) % 1));
      homeX[i] = Math.cos(a) * r;
      homeY[i] = Math.sin(a) * r * SQUASH;
      x[i] = homeX[i] + (rand() - 0.5) * 0.1;
      y[i] = homeY[i] + (rand() - 0.5) * 0.1;
    });
    from += width;
  });

  // Nudge apart anything that would touch, without letting it wander.
  for (let it = 0; it < 160; it++) {
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
      const dx = x[i] - x[j], dy = y[i] - y[j], d = Math.hypot(dx, dy) || 0.01;
      const min = radius[i] + radius[j] + 0.62;
      if (d >= min) continue;
      const push = ((min - d) / d) * 0.25;
      if (i !== hub) { x[i] += dx * push; y[i] += dy * push; }
      if (j !== hub) { x[j] -= dx * push; y[j] -= dy * push; }
    }
    for (let i = 0; i < n; i++) if (i !== hub) {
      x[i] += (homeX[i] - x[i]) * 0.02;
      y[i] += (homeY[i] - y[i]) * 0.02;
    }
  }

  const positions = graph.nodes.map((_, i): Vec3 => [x[i], y[i], funnel(x[i], y[i]) + (rand() - 0.5) * 0.5]);
  const families = new Map(graph.families.map((f, k): [string, Vec3] => {
    const a = middle[k], r = REACH + 0.7;
    const px = Math.cos(a) * r, py = Math.sin(a) * r * SQUASH;
    return [f.id, [px, py, funnel(px, py)]];
  }));
  return { positions, radius, families, reach: REACH };
}
