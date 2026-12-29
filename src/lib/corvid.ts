// The read-only corvid snapshot the Lab tile draws. The file is written by the lab
// itself (kazi_lab: `pnpm --filter web export:public <path>`) and committed
// here; nothing on this site talks to the lab's database.
import type { LabFieldData } from "@/components/chooser/LabField";
import raw from "../../content/corvid-snapshot.json";

// The parts of the snapshot this site reads; the file holds more.
interface CorvidSnapshot {
  nodes: { community: number | null; p: [number, number, number] }[];
  edges: [number, number, number][]; // [from, to, weight]
}

const corvid = raw as unknown as CorvidSnapshot;

// Community hues, the same order the lab's own field uses.
const COMMUNITY_COLORS = ["#4a8cf0", "#2ba36a", "#7a2f9e", "#c4302b", "#0a7f92", "#bd7f0a", "#3f3fa6", "#d4508f", "#748f1b", "#5a6678"];
const UNASSIGNED_COLOR = "#7a857a";

const TILE_LINKS_PER_PAIR = 9; // strongest links kept for each pair of fields

type Vec = [number, number, number];
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// Turns the map to show its widest side, long side across, as the lab does.
// The stored axes are t-SNE output and mean nothing, so any turn is as true.
function widestFace(points: Vec[]): (p: Vec) => Vec {
  const mean = [0, 1, 2].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length) as Vec;
  const centered = points.map((p) => p.map((v, k) => v - mean[k]) as Vec);
  // The direction the points spread furthest along, leaving out any already found.
  const longest = (found?: Vec): Vec => {
    let v: Vec = [0.6, 0.5, 0.62];
    for (let step = 0; step < 60; step++) {
      const next: Vec = [0, 0, 0];
      for (const p of centered) {
        const s = dot(p, v);
        for (let k = 0; k < 3; k++) next[k] += p[k] * s;
      }
      const drop = found ? dot(next, found) : 0;
      const out = next.map((x, k) => x - drop * (found?.[k] ?? 0)) as Vec;
      const size = Math.hypot(...out) || 1;
      v = out.map((x) => x / size) as Vec;
    }
    return v;
  };
  const x = longest(), y = longest(x);
  const z: Vec = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  return (p) => {
    const c = p.map((v, k) => v - mean[k]) as Vec;
    return [dot(c, x), dot(c, y), dot(c, z)];
  };
}

// The snapshot reduced to what the Lab tile draws: every paper's place and
// field color, and the strongest links between each pair of fields.
export function labFieldData(): LabFieldData {
  const slot = (community: number | null) =>
    community === null || community < 0 ? COMMUNITY_COLORS.length : community % COMMUNITY_COLORS.length;
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(", ");
  const kept = new Map<string, number>();
  const links = [...corvid.edges]
    .sort((a, b) => b[2] - a[2])
    .filter(([from, to]) => {
      const a = corvid.nodes[from].community, b = corvid.nodes[to].community;
      if (a === null || b === null || a === b) return false;
      const pair = a < b ? `${a}:${b}` : `${b}:${a}`;
      const n = kept.get(pair) ?? 0;
      kept.set(pair, n + 1);
      return n < TILE_LINKS_PER_PAIR;
    })
    .map(([from, to]): [number, number] => [from, to]);
  // Scaled into a unit sphere, with far papers eased inward so one outlier does
  // not shrink the rest of the map.
  const turn = widestFace(corvid.nodes.map((n) => n.p));
  const turned = corvid.nodes.map((n) => turn(n.p));
  const reach = Math.max(...turned.map((p) => Math.hypot(...p)));
  const place = (p: Vec) => {
    const r = Math.hypot(...p) / reach;
    const k = r > 0 ? r ** 0.7 / (r * reach) : 0;
    return p.map((v) => Math.round(v * k * 1000) / 1000) as Vec;
  };
  return {
    colors: [...COMMUNITY_COLORS, UNASSIGNED_COLOR].map(rgb),
    points: corvid.nodes.map((n, i) => [...place(turned[i]), slot(n.community)]),
    links,
  };
}
