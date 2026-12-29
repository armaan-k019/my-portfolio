// The skills web, live: dewdrops on silk, strung across an ivy covered arch of
// the same stone hall as the landing page. Every drop is a file, every
// coloured thread a real reference between two files, and pulling one moves
// the ones it is tied to. The pale silk behind is only the web's frame.
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import type { SkillGraph } from "@/lib/skills-graph";
import { funnel, layoutWeb, REACH, rng } from "./web-layout";
import { makeSpider } from "./web-spider";
import {
  DROP_FRAGMENT, DROP_VERTEX, RIPPLES, RIPPLE_SPEED, SKY_FRAGMENT, SKY_VERTEX,
  SPLAT_FRAGMENT, SPLAT_VERTEX, THREAD_FRAGMENT, THREAD_VERTEX,
} from "./web-shaders";

export interface Focus { selected: string | null; hovered: string | null; family: string | null }
export interface WebScene {
  setFocus(f: Focus): void;
  setPaused(p: boolean): void;
  dispose(): void;
}
interface Options {
  reduced: boolean;
  onHover(id: string | null): void;
  onPick(id: string | null): void;
  onLost(): void;
}

const STEPS = 22;               // pieces per thread
const IDLE = 0.35, DIM = 0.07;  // how present a thread is
const HOLD_MS = 170;            // how long a finger rests on a drop to take hold of it
const PULL = 3.4;               // how far a drop can be dragged

export function mountWeb(host: HTMLElement, overlay: HTMLElement, graph: SkillGraph, opt: Options): WebScene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
  } catch {
    return null;
  }
  const el = renderer.domElement;
  el.style.cssText = "display:block;width:100%;height:100%;touch-action:pan-y;cursor:grab";
  host.insertBefore(el, overlay);

  const scene = new THREE.Scene(), rig = new THREE.Group();
  scene.add(rig);
  const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 200);
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };

  // A tall frame (a phone) gets a taller, narrower web.
  const aspect = host.clientWidth / Math.max(1, host.clientHeight), tall = aspect < 1;
  const sx = tall ? 0.8 : 1.14, sy = tall ? Math.min(1.5, Math.max(1.1, (sx / aspect) * 1.08)) : 0.98;
  const layout = layoutWeb(graph);
  const nodes = graph.nodes, N = nodes.length;
  const index = new Map(nodes.map((n, i) => [n.id, i]));
  const home = layout.positions.map(([x, y, z]) => new THREE.Vector3(x * sx, y * sy, z));
  const size = layout.radius.map((r) => r * (tall ? 1.12 : 1));
  const color = nodes.map((n) => new THREE.Color().setStyle(n.color, THREE.LinearSRGBColorSpace));
  const ends = graph.edges.map((e) => [index.get(e.source)!, index.get(e.target)!] as const);
  const E = ends.length;
  const tied: { node: number; edge: number }[][] = nodes.map(() => []);
  ends.forEach(([a, b], e) => { tied[a].push({ node: b, edge: e }); tied[b].push({ node: a, edge: e }); });
  const hub = tied.reduce((best, t, i) => (t.length > tied[best].length ? i : best), 0);

  const time = { value: 0 }, ratio = { value: 1 }, view = { value: new THREE.Vector2(1, 1) }, scale = { value: 1 };
  const ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4(0, 0, -99, 0));
  let nextRipple = 0;
  const rand = rng(71);

  // ── Behind the web ────────────────────────────────────────────────────────
  const sky = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), keep(new THREE.ShaderMaterial({ vertexShader: SKY_VERTEX, fragmentShader: SKY_FRAGMENT, depthTest: false, depthWrite: false })));
  sky.frustumCulled = false;
  sky.renderOrder = 0;
  scene.add(sky);

  type Splat = { p: [number, number, number]; c: [number, number, number, number]; s: [number, number, number, number] };
  const splats: Splat[] = [];
  const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t) as [number, number, number];
  // The garden, well out of focus.
  for (let i = 0; i < 90; i++) {
    const t = rand(), y = -11 + rand() * 24;
    const c = mix([0.36, 0.50, 0.36], y > 3 ? [0.90, 0.95, 0.84] : [0.62, 0.73, 0.50], t);
    splats.push({ p: [(rand() - 0.5) * 46, y, -16 + rand() * 6], c: [...c, 0.10 + rand() * 0.16], s: [2.2 + rand() * 4.2, 0, 1, 0.22 + rand() * 0.5] });
  }
  // The arch the web hangs in.
  const openX = REACH * sx + 1.15, archY = 0.5, openY = REACH * 0.86 * sy + 1.0 - archY;
  const jamb = (y: number) => (y < archY ? openX : openX * Math.sqrt(Math.max(0, 1 - ((y - archY) / openY) ** 2)));
  const SUN = [0.6, 0.8];
  const stone = (x: number, y: number, z: number, nx: number, ny: number, tone: number) => {
    const light = 0.5 + 0.5 * (nx * SUN[0] + ny * SUN[1]);
    const c = mix([0.47, 0.50, 0.43], [0.90, 0.89, 0.79], Math.min(1, light * 0.55 + tone * 0.5));
    splats.push({ p: [x, y, z], c: [...c, 0.8], s: [0.55 + rand() * 0.6, Math.atan2(ny, nx) + 1.57 + (rand() - 0.5) * 0.5, 0.6 + rand() * 0.2, 0.9] });
  };
  const COURSE = 1.25;
  for (let i = 0; i < 7600; i++) {
    // Along the edge of the opening, then outward into the wall.
    const out = rand() ** 1.5 * 9;
    const run = rand() * 2 - 1, side = run < 0 ? -1 : 1, k = Math.abs(run);
    let x: number, y: number, nx: number, along: number;
    if (k < 0.5) { // jambs
      y = archY - (k / 0.5) * 13;
      x = side * (openX + out); nx = -side; along = y;
    } else { // the arch itself
      const a = ((k - 0.5) / 0.5) * (Math.PI / 2);
      nx = -side * Math.cos(a);
      x = side * Math.cos(a) * (openX + out); y = archY + Math.sin(a) * (openY + out); along = a * (openY + openX) * 0.5;
    }
    const block = Math.floor(along / COURSE), joint = Math.abs(along / COURSE - block - 0.5) * 2;
    const ring = out < 1.5;
    if (ring && joint > 0.93 && rand() < 0.85) continue; // the joints between stones
    const tone = ((Math.sin(block * 12.9 + side * 3 + (ring ? 0 : Math.floor(out / 1.3) * 7)) * 43758.5) % 1 + 1) % 1;
    const soffit = out < 0.35 ? 0.35 : 0;
    stone(x, y, 1.5 + Math.min(out, 1.5) * 0.35 + rand() * 0.1, ring ? nx * -0.4 : 0, ring ? 0.5 : 0.1, tone * 0.7 - soffit + (ring ? 0.32 : 0));
  }
  splats.sort((a, b) => a.p[2] - b.p[2]);
  // Ivy, climbing the stone and trailing into the opening, drawn over it.
  const leafDark = [0.17, 0.33, 0.18], leafLight = [0.55, 0.70, 0.36];
  const vine = (x: number, y: number, dx: number, dy: number, n: number, spread: number) => {
    for (let i = 0; i < n; i++) {
      dx += (rand() - 0.5) * 0.1; dy += (rand() - 0.5) * 0.1 - 0.012;
      const l = Math.hypot(dx, dy) || 1;
      x += (dx / l) * 0.12; y += (dy / l) * 0.12;
      const thin = 1 - (i / n) * 0.7;
      for (let k = 0; k < 3; k++) {
        const ox = (rand() - 0.5) * spread * thin, oy = (rand() - 0.5) * spread * thin;
        const sun = Math.min(1, Math.max(0, 0.35 + ox * 0.35 + oy * 0.5 + (rand() - 0.5) * 0.7));
        splats.push({ p: [x + ox, y + oy, 2.2 + rand() * 0.5], c: [...mix(leafDark, leafLight, sun), 0.95], s: [0.26 + rand() * 0.26, rand() * 6.28, 0.5 + rand() * 0.22, 0.3] });
      }
    }
  };
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) vine(side * (openX + 0.4 + rand() * 2.4), -10 + rand() * 4, -side * (0.1 + rand() * 0.2), 1, 40 + rand() * 50, 1.1);
    for (let i = 0; i < 8; i++) {
      const y = archY + (0.35 + rand() * 0.62) * openY, x = side * (jamb(y) + 0.35);
      vine(x, y + 0.7, -side * 0.15, -1, 16 + rand() * 26, 0.7);
      vine(x + side * 0.6, y + 1.1, side * 0.6, 0.2, 30, 1.5);
    }
  }
  const splatGeo = keep(new THREE.BufferGeometry());
  splatGeo.setAttribute("position", new THREE.Float32BufferAttribute(splats.flatMap((s) => s.p), 3));
  splatGeo.setAttribute("aColor", new THREE.Float32BufferAttribute(splats.flatMap((s) => s.c), 4));
  splatGeo.setAttribute("aShape", new THREE.Float32BufferAttribute(splats.flatMap((s) => s.s), 4));
  const gl = renderer.getContext();
  const painted = new THREE.Points(splatGeo, keep(new THREE.ShaderMaterial({
    vertexShader: SPLAT_VERTEX, fragmentShader: SPLAT_FRAGMENT, transparent: true, depthTest: false, depthWrite: false,
    uniforms: { uScale: scale, uTime: time, uMaxPx: { value: Math.min(480, gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)[1] as number) } },
  })));
  painted.frustumCulled = false;
  painted.renderOrder = 1;
  rig.add(painted);

  // ── Silk ──────────────────────────────────────────────────────────────────
  const ribbon = (count: number, frame: boolean) => {
    const g = keep(new THREE.InstancedBufferGeometry());
    const u: number[] = [], side: number[] = [], idx: number[] = [];
    for (let i = 0; i <= STEPS; i++) { u.push(i / STEPS, i / STEPS); side.push(-1, 1); if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(u.length * 3), 3));
    g.setAttribute("aU", new THREE.Float32BufferAttribute(u, 1));
    g.setAttribute("aSide", new THREE.Float32BufferAttribute(side, 1));
    g.setIndex(idx);
    g.instanceCount = count;
    const data = Object.fromEntries(["aA", "aB", "aC", "aColorA", "aColorB", "aState"].map((k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(count * 3), 3);
      g.setAttribute(k, a);
      return [k, a];
    })) as Record<"aA" | "aB" | "aC" | "aColorA" | "aColorB" | "aState", THREE.InstancedBufferAttribute>;
    const mesh = new THREE.Mesh(g, keep(new THREE.ShaderMaterial({
      vertexShader: THREAD_VERTEX, fragmentShader: THREAD_FRAGMENT, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      uniforms: { uTime: time, uRatio: ratio, uView: view, uScale: scale, uFrame: { value: frame ? 1 : 0 }, uStill: { value: opt.reduced ? 1 : 0 }, uRipple: { value: ripples } },
    })));
    mesh.frustumCulled = false;
    rig.add(mesh);
    return { mesh, data };
  };

  // The frame: spokes out to the stone, and a spiral that sags between them.
  const SPOKES = tall ? 18 : 24, TURNS = 11;
  const spoke = Array.from({ length: SPOKES }, (_, i) => ((i + (rand() - 0.5) * 0.35) / SPOKES) * Math.PI * 2);
  const rim = (a: number) => { // where a spoke meets the stone
    const cx = Math.cos(a), cy = Math.sin(a);
    if (cy <= 0) return Math.min((openX + 0.2) / Math.max(0.001, Math.abs(cx)), 15);
    return 1 / Math.hypot(cx / (openX + 0.2), cy / (openY + archY + 0.1));
  };
  const on = (a: number, r: number) => { const x = Math.cos(a) * r, y = Math.sin(a) * r; return [x, y, funnel(x / sx, y / sy) - 0.25] as const; };
  const pieces: (readonly [readonly number[], readonly number[], readonly number[]])[] = [];
  for (const a of spoke) { const r = rim(a); pieces.push([on(a, 0.2), on(a, r), on(a, r * 0.5)]); }
  for (let t = 0; t < TURNS; t++) for (let i = 0; i < SPOKES; i++) {
    if (rand() < 0.04) continue; // a few gaps, as in any web
    const a = spoke[i], b = spoke[(i + 1) % SPOKES] + (i === SPOKES - 1 ? Math.PI * 2 : 0);
    const f = (k: number, ang: number) => (0.10 + 0.88 * (k / TURNS) ** 0.92) * Math.min(rim(ang), REACH * 1.1 * Math.hypot(Math.cos(ang) * sx, Math.sin(ang) * sy * 0.9));
    const ra = f(t + i / SPOKES, a), rb = f(t + (i + 1) / SPOKES, b);
    pieces.push([on(a, ra), on(b, rb), on((a + b) / 2, (ra + rb) * 0.5 * 0.93)]);
  }
  const frame = ribbon(pieces.length, true);
  pieces.forEach(([a, b, c], i) => {
    frame.data.aA.set(a, i * 3); frame.data.aB.set(b, i * 3); frame.data.aC.set(c, i * 3);
    frame.data.aState.set([0, 0, rand()], i * 3);
  });
  frame.mesh.renderOrder = 2;

  const threads = ribbon(E, false);
  threads.mesh.renderOrder = 3;
  const seed = ends.map(() => rand());
  ends.forEach(([a, b], e) => {
    color[a].toArray(threads.data.aColorA.array, e * 3);
    color[b].toArray(threads.data.aColorB.array, e * 3);
  });
  // How each thread bows: away from the hub, and a little toward the visitor.
  const bow = ends.map(([a, b], e) => {
    const m = home[a].clone().add(home[b]).multiplyScalar(0.5), d = home[a].distanceTo(home[b]);
    const across = new THREE.Vector3(home[b].y - home[a].y, home[a].x - home[b].x, 0).normalize();
    if (across.dot(m) < 0) across.negate();
    return across.multiplyScalar(d * (0.07 + seed[e] * 0.10)).add(new THREE.Vector3(0, -d * 0.03, d * 0.10));
  });

  // ── Drops ─────────────────────────────────────────────────────────────────
  const dropGeo = keep(new THREE.SphereGeometry(1, 36, 26));
  const drops = new THREE.InstancedMesh(dropGeo, keep(new THREE.ShaderMaterial({ vertexShader: DROP_VERTEX, fragmentShader: DROP_FRAGMENT, transparent: true })), N);
  dropGeo.setAttribute("aColor", new THREE.InstancedBufferAttribute(new Float32Array(color.flatMap((c) => c.toArray())), 3));
  const dropLevel = new THREE.InstancedBufferAttribute(new Float32Array(N).fill(1), 1);
  dropGeo.setAttribute("aLevel", dropLevel);
  drops.frustumCulled = false;
  drops.renderOrder = 4;
  rig.add(drops);
  trash.push(drops);

  // ── The spider ────────────────────────────────────────────────────────────
  rig.add(new THREE.HemisphereLight(0xffffff, 0x9fb59a, 2.0));
  const sunLight = new THREE.DirectionalLight(0xfff3d6, 2.6);
  sunLight.position.set(6, 9, 10);
  rig.add(sunLight);
  const spider = makeSpider(tall ? 0.72 : 0.62);
  spider.group.traverse((o) => { o.renderOrder = 5; });
  rig.add(spider.group);
  trash.push(spider);
  let perch = hub, walk: { path: { node: number; edge: number }[]; step: number; u: number; pace: number } | null = null, rest = 3.5;

  // ── Movement ──────────────────────────────────────────────────────────────
  const off = home.map(() => new THREE.Vector3()), vel = home.map(() => new THREE.Vector3());
  const now = home.map((h) => h.clone());
  const shake = new Float32Array(E);
  let held: { node: number; to: THREE.Vector3 } | null = null;

  const ripple = (x: number, y: number, amp: number) => {
    if (opt.reduced) return;
    ripples[nextRipple].set(x, y, time.value, amp);
    nextRipple = (nextRipple + 1) % RIPPLES;
  };
  const pluck = (i: number, strength: number) => {
    if (opt.reduced) return;
    vel[i].z += strength * 5;
    vel[i].y -= strength * 3;
    for (const t of tied[i]) shake[t.edge] = Math.min(0.3, shake[t.edge] + strength * 0.16);
    ripple(now[i].x, now[i].y, strength * 0.42);
  };

  const force = new THREE.Vector3(), d3 = new THREE.Vector3();
  const simulate = (dt: number) => {
    const h = dt / 2;
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < N; i++) {
        if (held?.node === i) { vel[i].copy(held.to).sub(off[i]).multiplyScalar(14); off[i].addScaledVector(vel[i], h); continue; }
        force.copy(off[i]).multiplyScalar(-46);
        // Each thread shares its ends' movement.
        const pull = 34 / Math.max(3, tied[i].length);
        for (const t of tied[i]) force.addScaledVector(d3.copy(off[t.node]).sub(off[i]), pull);
        const w = time.value;
        force.x += Math.sin(w * 0.8 + home[i].y * 0.7) * 0.9;
        force.y += Math.cos(w * 0.7 + home[i].x * 0.6) * 0.9;
        if (perch === i && !walk) force.y -= 7; // it weighs something
        vel[i].addScaledVector(force, h).multiplyScalar(Math.exp(-2.5 * h));
        off[i].addScaledVector(vel[i], h);
      }
    }
    for (let e = 0; e < E; e++) {
      const [a, b] = ends[e];
      shake[e] = Math.min(0.3, shake[e] * Math.exp(-2.4 * dt) + Math.max(0, d3.copy(vel[a]).sub(vel[b]).length() - 1.6) * dt * 0.09);
    }
  };

  const control = new THREE.Vector3();
  // A quadratic passes halfway to its control point, so the bow counts double.
  const bend = (e: number) => control.copy(now[ends[e][0]]).add(now[ends[e][1]]).multiplyScalar(0.5).addScaledVector(bow[e], 2);
  const along = (e: number, u: number, out: THREE.Vector3) => {
    const [a, b] = ends[e], v = 1 - u;
    bend(e);
    return out.copy(now[a]).multiplyScalar(v * v).addScaledVector(control, 2 * u * v).addScaledVector(now[b], u * u);
  };

  // The shortest way there over real references.
  const route = (from: number, to: number) => {
    const came = new Map<number, { node: number; edge: number }>([[from, { node: -1, edge: -1 }]]);
    const queue = [from];
    while (queue.length && !came.has(to)) {
      const i = queue.shift()!;
      for (const t of tied[i]) if (!came.has(t.node)) { came.set(t.node, { node: i, edge: t.edge }); queue.push(t.node); }
    }
    if (!came.has(to)) return null;
    const path: { node: number; edge: number }[] = [];
    for (let i = to; i !== from; i = came.get(i)!.node) path.unshift({ node: i, edge: came.get(i)!.edge });
    return path;
  };
  const send = (to: number, pace: number) => {
    // Mid-thread, it finishes the thread it is on first.
    const onto = walk ? walk.path[walk.step] : null;
    const path = route(onto ? onto.node : perch, to);
    if (opt.reduced || !path) { // nothing ties the two together, so it just turns up there
      walk = null; perch = to; spider.pop(); return;
    }
    const full = onto ? [onto, ...path] : path;
    if (!full.length) return;
    walk = { path: full, step: 0, u: onto ? walk!.u : 0, pace: Math.max(pace, full.length / 2.6) };
  };

  // ── Focus ─────────────────────────────────────────────────────────────────
  const level = new Float32Array(N).fill(1), levelTo = new Float32Array(N).fill(1), label = new Float32Array(N);
  const lit = new Float32Array(E).fill(IDLE), litTo = new Float32Array(E).fill(IDLE);
  let focus: Focus = { selected: null, hovered: null, family: null }, center = -1;
  let byRank: number[] = [];

  const mk = (text: string, cls: string) => {
    const s = document.createElement("span");
    s.textContent = text;
    s.className = `absolute left-0 top-0 whitespace-nowrap transition-opacity duration-300 ${cls}`;
    overlay.appendChild(s);
    return s;
  };
  const familyTags = graph.families.map((f) => {
    const s = mk(f.label, "bg-paper/85 px-1.5 py-0.5 font-mono text-[10.5px] text-ink");
    const [x, y, z] = layout.families.get(f.id)!;
    return { id: f.id, el: s, at: new THREE.Vector3(x * sx, y * sy, z), w: 0 };
  });
  const tags = nodes.map((n) => ({ el: mk(n.name, "rounded-[3px] bg-paper/95 px-1.5 py-0.5 font-mono text-[11px] text-ink shadow-[0_1px_3px_rgba(22,36,26,0.25)]"), w: 0 }));

  const setFocus = (f: Focus) => {
    const picked = f.selected && f.selected !== focus.selected ? index.get(f.selected) : undefined;
    const family = f.family && f.family !== focus.family ? f.family : null;
    focus = f;
    const id = f.hovered ?? f.selected;
    center = id ? index.get(id) ?? -1 : -1;
    byRank = nodes.map((_, i) => i).sort((a, b) => Number(b === center) - Number(a === center) || tied[b].length - tied[a].length);
    const near = new Set(center < 0 ? [] : tied[center].map((t) => t.node));
    nodes.forEach((n, i) => {
      const yes = center >= 0 ? i === center || near.has(i) : !f.family || n.family === f.family;
      levelTo[i] = yes ? 1 : 0.18;
      label[i] = yes && (center >= 0 || f.family) ? 1 : 0;
    });
    ends.forEach(([a, b], e) => {
      if (center >= 0) litTo[e] = a === center || b === center ? 1 : DIM;
      else if (f.family) litTo[e] = nodes[a].family === f.family || nodes[b].family === f.family ? 0.75 : DIM;
      else litTo[e] = IDLE;
    });
    const shown = center >= 0 ? nodes[center].family : f.family;
    // While names of drops are out, the family names stand back.
    familyTags.forEach((t) => { t.el.style.opacity = shown ? (t.id === shown ? "1" : "0") : "1"; });
    if (picked !== undefined) { pluck(picked, 1); send(picked, 1.5); }
    if (family) nodes.forEach((n, i) => { if (n.family === family) pluck(i, 0.35); });
  };

  // ── Camera ────────────────────────────────────────────────────────────────
  const controls = new OrbitControls(camera, el);
  controls.enableDamping = true;
  controls.enablePan = false;
  controls.enableZoom = false;
  controls.minAzimuthAngle = -0.85; controls.maxAzimuthAngle = 0.85;
  controls.minPolarAngle = Math.PI / 2 - 0.55; controls.maxPolarAngle = Math.PI / 2 + 0.4;
  controls.rotateSpeed = 0.55;
  el.style.touchAction = "pan-y"; // vertical swipes belong to the page
  let touched = false;
  const resize = () => {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight);
    ratio.value = Math.min(devicePixelRatio || 1, 2);
    renderer.setPixelRatio(ratio.value);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    view.value.set(w * ratio.value, h * ratio.value);
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    scale.value = (h * ratio.value) / (2 * tan);
    const fit = Math.max((REACH * 0.86 * sy + 1.1) / tan, (REACH * sx + (tall ? 0.7 : 1.9)) / (tan * camera.aspect)) + 1.5;
    if (!touched) camera.position.set(0, 0.6, fit);
    controls.minDistance = fit * 0.4;
    controls.maxDistance = fit * 1.02;
  };

  // ── Pointer ───────────────────────────────────────────────────────────────
  const world = new THREE.Vector3(), ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane();
  const project = (p: THREE.Vector3) => {
    world.copy(p).applyMatrix4(rig.matrixWorld).project(camera);
    return [(world.x * 0.5 + 0.5) * host.clientWidth, (0.5 - world.y * 0.5) * host.clientHeight] as const;
  };
  const local = (e: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top] as const; };
  const pick = (x: number, y: number, touch: boolean) => {
    let best = -1, near = 1e9;
    const px = scale.value / ratio.value / camera.position.distanceTo(controls.target);
    for (let i = 0; i < N; i++) {
      const [a, b] = project(now[i]), d = Math.hypot(a - x, b - y), r = Math.max(size[i] * px + 5, touch ? 20 : 11);
      if (d < r && d / r < near) { near = d / r; best = i; }
    }
    return best;
  };
  const onSpider = (x: number, y: number) => {
    const [a, b] = project(spider.group.position);
    return Math.hypot(a - x, b - y) < 24;
  };
  let down: { x: number; y: number; node: number } | null = null, hold: ReturnType<typeof setTimeout> | undefined;
  const drag = (e: PointerEvent) => {
    if (!held || !down) return;
    const r = el.getBoundingClientRect();
    ndc.set(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    ray.setFromCamera(ndc, camera);
    world.copy(home[held.node]).applyMatrix4(rig.matrixWorld);
    plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(d3).negate(), world);
    if (!ray.ray.intersectPlane(plane, world)) return;
    held.to.copy(rig.worldToLocal(world)).sub(home[held.node]).clampLength(0, PULL);
  };
  const onMove = (e: PointerEvent) => {
    if (held) return drag(e);
    if (down && Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) clearTimeout(hold);
    if (e.pointerType !== "mouse" || down) return;
    const [x, y] = local(e), i = pick(x, y, false);
    el.style.cursor = i >= 0 || onSpider(x, y) ? "pointer" : "grab";
    const id = i >= 0 ? nodes[i].id : null;
    if (id !== focus.hovered) { if (i >= 0) pluck(i, 0.22); opt.onHover(id); }
  };
  const take = (i: number) => {
    held = { node: i, to: off[i].clone() };
    controls.enabled = false;
    el.style.cursor = "grabbing";
  };
  // Before OrbitControls sees it: a press on a drop takes hold of the drop. A
  // finger has to rest on it a moment first, so a swipe still scrolls the page.
  const onDown = (e: PointerEvent) => {
    if (e.button !== 0 || !e.isPrimary) return;
    const [x, y] = local(e), i = pick(x, y, e.pointerType !== "mouse");
    down = { x: e.clientX, y: e.clientY, node: i };
    if (i >= 0 && !opt.reduced) {
      if (e.pointerType === "mouse") {
        // So letting go outside the web still lets go. Touch does this itself.
        el.setPointerCapture(e.pointerId);
        take(i);
      }
      else hold = setTimeout(() => { take(i); pluck(i, 0.3); }, HOLD_MS);
    } else {
      touched = true;
      controls.enableZoom = true;
    }
  };
  const onUp = (e: PointerEvent) => {
    const was = down;
    clearTimeout(hold);
    if (held) {
      const far = off[held.node].length();
      if (far > 0.4) { ripple(now[held.node].x, now[held.node].y, Math.min(0.8, far * 0.35)); for (const t of tied[held.node]) shake[t.edge] = Math.min(0.3, far * 0.12); }
      vel[held.node].multiplyScalar(0.2);
    }
    held = null; down = null;
    controls.enabled = true;
    el.style.cursor = "grab";
    if (!was || e.type === "pointercancel" || Math.hypot(e.clientX - was.x, e.clientY - was.y) > 6) return;
    const [x, y] = local(e);
    if (was.node < 0 && onSpider(x, y)) return opt.reduced ? undefined : spider.hop();
    const id = was.node >= 0 ? nodes[was.node].id : null;
    opt.onPick(id !== null && id === focus.selected ? null : id);
  };
  const onLeave = () => { controls.enableZoom = false; if (focus.hovered) opt.onHover(null); };
  // While a finger is pulling a drop, the page stays put.
  const onTouch = (e: TouchEvent) => { if (held && e.cancelable) e.preventDefault(); };
  const onLost = (e: Event) => { e.preventDefault(); stop(); opt.onLost(); };
  el.addEventListener("pointerdown", onDown, true);
  el.addEventListener("pointermove", onMove);
  el.addEventListener("pointerup", onUp);
  el.addEventListener("pointercancel", onUp);
  el.addEventListener("pointerleave", onLeave);
  el.addEventListener("touchmove", onTouch, { passive: false });
  el.addEventListener("webglcontextlost", onLost);

  // ── Each frame ────────────────────────────────────────────────────────────
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s3 = new THREE.Vector3(), look = new THREE.Vector3(), spot = new THREE.Vector3(), ahead = new THREE.Vector3();
  let paused = false, raf = 0, last = 0, gust = 5;

  const place = (t: { el: HTMLSpanElement; w: number }, p: THREE.Vector3, opacity: number, w: number, h: number, dy: number) => {
    const show = opacity > 0.02;
    t.el.style.display = show ? "block" : "none";
    if (!show) return;
    if (!t.w) t.w = t.el.offsetWidth;
    const [x, y] = project(p);
    const half = t.w / 2 + 6;
    t.el.style.transform = `translate(${(Math.min(w - half, Math.max(half, x)) - t.w / 2).toFixed(1)}px, ${Math.min(h - 26, Math.max(6, y + dy)).toFixed(1)}px)`;
  };

  const render = (dt: number) => {
    const k = 1 - Math.exp(-dt * 7);
    if (!paused) {
      if (!opt.reduced) {
        time.value += dt;
        simulate(dt);
        if ((gust -= dt) < 0) { gust = 5 + rand() * 4; ripple((rand() - 0.5) * 14, (rand() - 0.5) * 11, 0.22); }
      }
    }
    const t = time.value;
    // The web leans with the air rather than spinning, so it can be read.
    if (!opt.reduced) rig.rotation.set(Math.sin(t * 0.21) * 0.02, Math.sin(t * 0.16) * 0.085, 0);
    look.set(0, 0, 0);
    if (focus.selected && index.has(focus.selected)) look.copy(home[index.get(focus.selected)!]).multiplyScalar(tall ? 0.18 : 0.28).setZ(0);
    controls.target.lerp(look, opt.reduced ? 1 : k * 0.4);
    controls.update();
    rig.updateMatrixWorld();

    for (let i = 0; i < N; i++) {
      now[i].copy(home[i]).add(off[i]);
      for (const r of ripples) if (r.w > 0) {
        const age = t - r.z;
        if (age > 5) { r.w = 0; continue; }
        const w = Math.hypot(now[i].x - r.x, now[i].y - r.y) - age * RIPPLE_SPEED;
        now[i].z += r.w * Math.exp(-age * 1.5) * Math.exp(-w * w * 0.35) * Math.sin(w * 2.2);
      }
      level[i] += (levelTo[i] - level[i]) * k;
      dropLevel.array[i] = level[i];
      // A drop stretches the way it is moving.
      const fast = Math.min(0.22, vel[i].length() * 0.018), r = size[i] * (i === center ? 1.22 : 1);
      s3.set(r * (1 - fast * 0.5), r * (1.05 + fast), r);
      drops.setMatrixAt(i, m4.compose(now[i], q.identity(), s3));
    }
    drops.instanceMatrix.needsUpdate = true;
    dropLevel.needsUpdate = true;
    const { aA, aB, aC, aState } = threads.data;
    for (let e = 0; e < E; e++) {
      lit[e] += (litTo[e] - lit[e]) * k;
      now[ends[e][0]].toArray(aA.array, e * 3);
      now[ends[e][1]].toArray(aB.array, e * 3);
      bend(e).toArray(aC.array, e * 3);
      aState.array[e * 3] = lit[e]; aState.array[e * 3 + 1] = shake[e]; aState.array[e * 3 + 2] = seed[e];
    }
    for (const a of [aA, aB, aC, aState]) a.needsUpdate = true;

    // The spider walks the references.
    const step = paused ? 0 : dt;
    let heading: number | null = null;
    if (walk) {
      const leg = walk.path[walk.step], forward = ends[leg.edge][1] === leg.node;
      walk.u += step * walk.pace;
      const u = Math.min(1, walk.u), eased = u * u * (3 - 2 * u);
      along(leg.edge, forward ? eased : 1 - eased, spot);
      along(leg.edge, forward ? Math.min(1, eased + 0.04) : Math.max(0, 0.96 - eased), ahead);
      if (ahead.distanceToSquared(spot) > 1e-6) heading = Math.atan2(ahead.y - spot.y, ahead.x - spot.x) - Math.PI / 2;
      shake[leg.edge] = Math.max(shake[leg.edge], 0.03);
      spot.z += 0.35;
      if (walk.u >= 1) {
        perch = leg.node;
        pluck(perch, 0.25);
        walk.u = 0;
        if (++walk.step >= walk.path.length) { walk = null; rest = 4 + rand() * 4; }
      }
    } else {
      spot.copy(now[perch]);
      spot.y += size[perch] + 0.3; spot.z += 0.4;
      if (!opt.reduced && !focus.selected && (rest -= step) < 0 && tied[perch].length) {
        const t2 = tied[perch][Math.floor(rand() * tied[perch].length)];
        walk = { path: [t2], step: 0, u: 0, pace: 0.55 };
      }
    }
    spider.update(step, spot, heading, t, opt.reduced);

    renderer.render(scene, camera);

    const w = host.clientWidth, h = host.clientHeight;
    // On a narrow frame the family names would sit on each other; the list under it names them.
    familyTags.forEach((f) => place(f, f.at, w < 640 ? 0 : 1, w, h, -10));
    const px = scale.value / ratio.value / camera.position.distanceTo(controls.target);
    // Names go down in order, the picked one first, and one that would cover
    // another goes above its drop or waits; the panel lists them all. A phone
    // names only what was tapped.
    const put: [number, number, number][] = [];
    for (const i of byRank) {
      const tag = tags[i];
      if (!label[i] || (w < 640 && i !== center)) { place(tag, now[i], 0, w, h, 0); continue; }
      const [x, y] = project(now[i]), drop = size[i] * px + 5;
      if (!tag.w) { tag.el.style.display = "block"; tag.w = tag.el.offsetWidth; }
      const dy = [drop, -drop - 21].find((d) => put.every(([a, b, half]) => Math.abs(a - x) > half + tag.w / 2 + 3 || Math.abs(b - y - d) > 22));
      place(tag, now[i], dy === undefined ? 0 : 1, w, h, dy ?? 0);
      if (dy === undefined) continue;
      put.push([x, y + dy, tag.w / 2]);
      tag.el.style.fontWeight = i === center ? "600" : "400";
    }
  };
  const loop = (ms: number) => {
    raf = requestAnimationFrame(loop);
    const dt = Math.min(0.04, (ms - last) / 1000);
    last = ms;
    render(dt);
  };
  const stop = () => { cancelAnimationFrame(raf); raf = 0; };
  resize();
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  const io = new IntersectionObserver(([e]) => {
    stop();
    if (e.isIntersecting) { last = performance.now(); raf = requestAnimationFrame(loop); }
  });
  io.observe(host);

  return {
    setFocus,
    setPaused(p) { paused = p; },
    dispose() {
      stop();
      clearTimeout(hold);
      io.disconnect();
      ro.disconnect();
      controls.dispose();
      trash.forEach((x) => x.dispose());
      renderer.dispose();
      el.remove();
      overlay.replaceChildren();
    },
  };
}
