// The read-only corvid snapshot shown at /lab. The file is written by the lab
// itself (kazi_lab: `pnpm --filter web export:public <path>`) and committed
// here; nothing on this site talks to the lab's database.
import type { LabFieldData } from "@/components/chooser/LabField";
import raw from "../../content/corvid-snapshot.json";

export interface CorvidNode {
  label: string;
  community: number | null;
  bridge: boolean;
  influence: number;
  p: [number, number, number];
}

export interface CorvidFinding {
  between: [string, string];
  via: string[];
  score: number;
  papers: number;
  aPapers: string[];
  cPapers: string[];
}

export interface CorvidLibrary {
  name: string;
  papers: number;
  stages: Record<string, string>;
}

export interface CorvidSnapshot {
  name: string;
  exportedAt: string;
  webBuiltAt: string | null;
  counts: { papers: number; communities: number; findings: number; libraries: number };
  communities: { index: number; label: string; size: number | null }[];
  nodes: CorvidNode[];
  edges: [number, number, number][]; // [from, to, weight]
  findings: CorvidFinding[];
  libraries: CorvidLibrary[];
}

export const corvid = raw as unknown as CorvidSnapshot;

// Community hues, the same order the lab's own field uses.
export const COMMUNITY_COLORS = ["#7da2d9", "#8fc4a5", "#c79bd9", "#d98f8f", "#76bcc4", "#ccb37a", "#9b90d9", "#d9a3c0", "#90b878", "#8a95a8"];
export const UNASSIGNED_COLOR = "#8a95a8";

export function communityColor(index: number | null): string {
  return index === null || index < 0 ? UNASSIGNED_COLOR : COMMUNITY_COLORS[index % COMMUNITY_COLORS.length];
}

const FIELD_NAMES = new Map(corvid.communities.map((c) => [c.index, c.label]));

export function communityLabel(index: number): string {
  return FIELD_NAMES.get(index) ?? `field ${index}`;
}

const TILE_LINKS_PER_PAIR = 9; // strongest links kept for each pair of fields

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
  const reach = Math.max(...corvid.nodes.map((n) => Math.hypot(...n.p)));
  const place = (p: [number, number, number]) => {
    const r = Math.hypot(...p) / reach;
    const k = r > 0 ? r ** 0.7 / (r * reach) : 0;
    return p.map((v) => Math.round(v * k * 1000) / 1000) as [number, number, number];
  };
  return {
    colors: [...COMMUNITY_COLORS, UNASSIGNED_COLOR].map(rgb),
    points: corvid.nodes.map((n) => [...place(n.p), slot(n.community)]),
    links,
  };
}
