// What the skills web hangs in: the landing page's stone hall, seen as the
// scan it is made from. The same generator builds it (chooser/world), and here
// every sample is drawn as one small point, so the web is strung between two
// real columns with the rest of the hall running back behind it.
import * as THREE from "three";
import { BAY, HALF, KIND, START, type World } from "../chooser/world/generate";
import type { Ask } from "../chooser/world/world.worker";
import { CLOUD_FRAGMENT, CLOUD_VERTEX } from "./web-shaders";

const SPRINGING = 6.2, CROWN = 10.3; // the vault, in the hall's own metres
const LINE = START - BAY;            // the pair of columns the web hangs between

export interface Opening { halfWidth: number; floor: number; crown: number; z: number }

// Where the vault starts to curve in, in the web's units.
export const springing = (o: Opening) => o.floor + ((o.crown - o.floor) * SPRINGING) / CROWN;

type Uniforms = Record<"uTime" | "uScale" | "uRatio" | "uReveal" | "uRipple", { value: unknown }>;

// Resolves to null when the hall can't be built; the web hangs in haze then.
export async function loadHall(open: Opening, small: boolean, uniforms: Uniforms, signal: AbortSignal): Promise<THREE.Points | null> {
  let worker: Worker | null = null;
  try {
    worker = new Worker(new URL("../chooser/world/world.worker.ts", import.meta.url));
    const world = await new Promise<World>((ok, no) => {
      worker!.onmessage = (e: MessageEvent<World>) => ok(e.data);
      worker!.onerror = no;
      signal.addEventListener("abort", no);
      const ask: Ask = small ? { quality: 0.36, reach: 0.6 } : { quality: 0.9, reach: 1.1 };
      worker!.postMessage(ask);
    });
    return cloud(world, open, uniforms);
  } catch {
    return null;
  } finally {
    worker?.terminate();
  }
}

function cloud(w: World, open: Opening, uniforms: Uniforms) {
  const keep: number[] = [];
  for (let i = 0; i < w.count; i++) {
    // Nothing in front of the web, and none of the soft light: only points.
    if (w.position[i * 3 + 2] > LINE + 0.75) continue;
    if (w.normal[i * 4 + 3] === KIND.light && w.radius[i] > 0.1) continue;
    keep.push(i);
  }
  const n = keep.length, sx = open.halfWidth / HALF, sy = (open.crown - open.floor) / CROWN;
  const position = new Float32Array(n * 3), color = new Uint8Array(n * 4), size = new Float32Array(n);
  keep.forEach((i, k) => {
    position[k * 3] = w.position[i * 3] * sx;
    position[k * 3 + 1] = open.floor + w.position[i * 3 + 1] * sy;
    position[k * 3 + 2] = open.z + (w.position[i * 3 + 2] - LINE) * sx;
    for (let c = 0; c < 3; c++) color[k * 4 + c] = w.color[i * 4 + c];
    color[k * 4 + 3] = w.normal[i * 4 + 3] * 60; // the kind
    size[k] = w.radius[i] * sx;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(position, 3));
  g.setAttribute("aColor", new THREE.BufferAttribute(color, 4, true));
  g.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  const points = new THREE.Points(g, new THREE.ShaderMaterial({
    vertexShader: CLOUD_VERTEX, fragmentShader: CLOUD_FRAGMENT, uniforms,
    transparent: true, depthTest: false, depthWrite: false, // already sorted far to near
  }));
  points.frustumCulled = false;
  points.renderOrder = 1;
  return points;
}
