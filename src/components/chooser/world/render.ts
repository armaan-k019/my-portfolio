// Draws the world: every splat is a soft disc lying on its surface, blended
// back to front in the order the generator sorted them. Loaded on demand.
import * as THREE from "three";
import { BAY, BAYS, HALF, KIND, SPRING, START, type World } from "./generate";

// The colour of the air at a point on the screen. The sky and the fog share
// it, so distance dissolves into exactly what is behind it.
const AIR = /* glsl */ `
uniform vec2 uGlow;
uniform float uAspect;
vec3 air(vec2 ndc) {
  vec3 low = vec3(0.972, 0.984, 0.962), high = vec3(0.862, 0.915, 0.892);
  vec3 c = mix(low, high, smoothstep(-0.05, 1.15, ndc.y));
  vec2 d = (ndc - uGlow) * vec2(uAspect, 1.0);
  float g = exp(-dot(d, d) * 1.1);
  return mix(c, vec3(1.0, 0.992, 0.945), g * 0.85);
}
`;

const VERTEX = /* glsl */ `
attribute vec4 aNormal;   // xyz, kind
attribute vec4 aColor;    // sRGB, opacity
attribute float aRadius;
uniform float uScale;     // pixels per metre at one metre
uniform float uMaxPx;
uniform float uTime;
uniform float uReveal;    // 0 loose points, 1 the finished world
uniform float uMirror;    // 1 while drawing the reflection in the wet floor
uniform float uKeep;      // share of splats drawn, lowered on slow machines
uniform vec4 uProbe;      // the point under the pointer, and how present it is
varying vec4 vColor;
varying vec3 vN;
varying float vPeak;
${AIR}
float rand(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 p = position;
  vec3 n = aNormal.xyz;
  float kind = floor(aNormal.w * 127.0 + 0.5);
  float r1 = rand(position.xyz), r2 = rand(position.zxy + 3.1), r3 = rand(position.yzx + 7.7);
  float gone = step(uKeep, r3);
  // Leaves stir, and light drifts.
  if (kind == 1.0) p += vec3(sin(uTime * 0.9 + p.x * 0.7 + p.y * 1.3), 0.0, cos(uTime * 0.7 + p.z * 0.8)) * 0.018 * clamp(p.y + 1.0, 0.0, 4.0);
  if (kind == 2.0) p += vec3(sin(uTime * 0.13 + r1 * 40.0), sin(uTime * 0.17 + r2 * 40.0), cos(uTime * 0.11 + r1 * 40.0)) * 0.35;
  // The world arrives as loose points that settle onto their surfaces, near
  // stone first, then the distance.
  float far = clamp((6.0 - p.z) / 70.0, 0.0, 1.0);
  float k = clamp(uReveal * 2.1 - far * 0.7 - r1 * 0.4, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  p += (vec3(r1, r2, r3) - vec3(0.5, 0.25, 0.5)) * (1.0 - k) * vec3(2.4, 3.2, 2.4);
  // The scanned patch around the pointer lifts off its surface a little.
  float hot = uProbe.w * (1.0 - smoothstep(0.0, 1.5, distance(p, uProbe.xyz)));
  if (kind > 1.5) hot = 0.0;
  p += n * hot * hot * r2 * 0.16;
  if (uMirror > 0.5) {
    if (p.y < 0.04 || p.y > 12.0 || p.x > ${(HALF + 6).toFixed(1)} || kind == 2.0) gone = 1.0;
    p.y = -p.y; n.y = -n.y;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  float radius = aRadius * mix(0.16, 1.0, k * k) * mix(1.0, 0.42, hot) / sqrt(uKeep);
  float px = 2.0 * radius * uScale / max(depth, 0.01) * (kind == 2.0 ? 1.0 : 1.45);
  float small = min(1.0, px / 1.6);
  gl_PointSize = clamp(px, 1.6, uMaxPx);
  // The disc's tilt against the ray that reaches it, not the camera's axis:
  // off to the sides those differ, and walls there would thin to slivers.
  vec3 vn = normalize(normalMatrix * n), ray = normalize(-mv.xyz);
  float face = dot(vn, ray);
  if (kind == 0.0 && face < -0.05) gone = 1.0; // the far side of a column
  vN = kind == 2.0 ? vec3(0.0, 0.0, 1.0) : vec3(vn.xy - ray.xy * (vn.z + face) / (1.0 + ray.z), face);
  vec3 c = mix(aColor.rgb, vec3(0.80, 0.50, 0.20), hot * 0.72);
  // While loose, points are green ink on paper.
  c = mix(vec3(0.24, 0.40, 0.26), c, k);
  float a = aColor.a * small * small * smoothstep(0.9, 2.6, depth) * mix(0.55, 1.0, k) * min(1.0, uReveal * 8.0);
  if (uMirror > 0.5) { a *= exp(p.y * 0.05); c = c * vec3(0.90, 0.95, 0.91) + 0.02; }
  // Fog once per splat, not per pixel: splats are small and there are many.
  c = mix(c, air(gl_Position.xy / gl_Position.w), 1.0 - exp(-pow(max(depth, 0.0) / 84.0, 1.25)));
  vColor = vec4(c, a);
  vPeak = kind == 2.0 ? 1.0 : 2.3;
  if (gone > 0.5 || depth < 0.9 || a < 0.004) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying vec3 vN;
varying float vPeak;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  d.y = -d.y;
  // Where this pixel falls on the splat's own disc, so a splat on the floor
  // lies flat instead of facing the camera.
  float dz = dot(vN.xy, d) / max(abs(vN.z), 0.2);
  float q = 1.0 - dot(d, d) - dz * dz;
  if (q <= 0.0) discard;
  float a = vColor.a * min(1.0, vPeak * q * q);
  gl_FragColor = vec4(vColor.rgb * a, a);
}
`;

const LINE_VERTEX = /* glsl */ `
attribute float aFade;
uniform float uReveal;
varying float vA;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = clamp(70.0 / -mv.z, 2.0, 9.0);
  vA = aFade * exp(mv.z / 26.0) * smoothstep(1.0, 4.0, -mv.z) * smoothstep(0.0, 0.25, uReveal);
}
`;
const LINE_FRAGMENT = /* glsl */ `
uniform vec3 uInk;
uniform float uDot;
varying float vA;
void main() {
  float a = vA;
  if (uDot > 0.5) { vec2 d = gl_PointCoord * 2.0 - 1.0; a *= 1.0 - smoothstep(0.35, 1.0, length(d)); a *= 1.8; }
  gl_FragColor = vec4(uInk * a, a);
}
`;

// The survey lines the hall is set out from: column centres carried up past
// the vaults and down through the floor, the springing line, and the bays.
function survey() {
  const pos: number[] = [], fade: number[] = [], node: number[] = [], nodeFade: number[] = [];
  const seg = (a: number[], b: number[], fa: number, fb: number) => {
    const n = 8;
    for (let i = 0; i < n; i++) for (const t of [i / n, (i + 1) / n]) {
      pos.push(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t);
      fade.push(fa + (fb - fa) * t);
    }
  };
  const mark = (x: number, y: number, z: number) => { node.push(x, y, z); nodeFade.push(1); };
  const end = START - BAYS * BAY;
  for (let b = 1; b < BAYS; b++) {
    const z = START - b * BAY;
    for (const x of [-HALF, HALF]) {
      seg([x, SPRING, z], [x, 15, z], 0.8, 0);
      mark(x, SPRING, z);
    }
    seg([HALF, 0.02, z], [HALF + 9, 0.02, z], 0.7, 0);
    seg([-HALF, SPRING, z], [HALF, SPRING, z], 0.55, 0.55);
    mark(HALF, 0.02, z);
  }
  for (const x of [-HALF, HALF]) seg([x, SPRING, START], [x, SPRING, end - 12], 0.8, 0.4);
  seg([HALF, 0.02, START], [HALF, 0.02, end - 12], 0.7, 0.4);
  return { pos, fade, node, nodeFade };
}

export interface Probe { x: number; y: number; z: number; sx: number; sy: number }
export interface Scene {
  frame(now: number): void;
  resize(): void;
  // Pointer over the stage, -1..1 each way, or null when it leaves.
  look(p: { x: number; y: number } | null): void;
  // The nearest splat under a point of the canvas, in CSS pixels.
  pick(x: number, y: number): Probe | null;
  probe(p: Probe | null): void;
  // Where a world point lands on the canvas, in CSS pixels.
  project(x: number, y: number, z: number): [number, number];
  scroll(progress: number): void;
  dispose(): void;
}

// The most pixels drawn per frame, so a very large window costs no more than a
// laptop's.
const MAX_PIXELS = 3_200_000;
const REVEAL_MS = 3200;
const WANDER_S = 72; // one slow walk down the hall and back

export function mount(canvas: HTMLCanvasElement, world: World, options: { onFail(): void; maxRatio: number; still?: boolean; clock?: number }): Scene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas, alpha: false, antialias: false, depth: false, stencil: false, powerPreference: "high-performance",
      // Without a real GPU this would crawl, so take the still picture instead.
      failIfMajorPerformanceCaveat: true,
    });
  } catch {
    return null;
  }
  renderer.autoClear = false;
  const lost = (e: Event) => { e.preventDefault(); options.onFail(); };
  canvas.addEventListener("webglcontextlost", lost);

  const camera = new THREE.PerspectiveCamera(56, 1, 0.1, 400);
  const maxPoint = renderer.getContext().getParameter(renderer.getContext().ALIASED_POINT_SIZE_RANGE)[1] as number;
  const uniforms = {
    uScale: { value: 1 }, uMaxPx: { value: Math.min(maxPoint, 420) }, uTime: { value: 0 }, uReveal: { value: 0 }, uMirror: { value: 0 },
    uKeep: { value: 1 }, uProbe: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGlow: { value: new THREE.Vector2(0.45, 0.15) }, uAspect: { value: 1 },
  };
  const blend = {
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  } as const;

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(world.position, 3));
  geo.setAttribute("aNormal", new THREE.BufferAttribute(world.normal, 4, true));
  geo.setAttribute("aColor", new THREE.BufferAttribute(world.color, 4, true));
  geo.setAttribute("aRadius", new THREE.BufferAttribute(world.radius, 1));
  const splat = (mirror: number) => {
    const m = new THREE.ShaderMaterial({ uniforms: { ...uniforms, uMirror: { value: mirror } }, vertexShader: VERTEX, fragmentShader: FRAGMENT, ...blend });
    const pts = new THREE.Points(geo, m);
    pts.frustumCulled = false;
    pts.renderOrder = mirror ? 1 : 2;
    return pts;
  };
  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 vP; ${AIR} void main() { gl_FragColor = vec4(air(vP), 1.0); }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 0;

  const s = survey();
  const lineMaterial = (dot: number) => new THREE.ShaderMaterial({
    uniforms: { uReveal: uniforms.uReveal, uInk: { value: new THREE.Color().setRGB(0.10, 0.24, 0.16) }, uDot: { value: dot } },
    vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, ...blend,
  });
  const attr = (g: THREE.BufferGeometry, p: number[], f: number[]) => {
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("aFade", new THREE.Float32BufferAttribute(f, 1));
    return g;
  };
  const lines = new THREE.LineSegments(attr(new THREE.BufferGeometry(), s.pos, s.fade), lineMaterial(0));
  const nodes = new THREE.Points(attr(new THREE.BufferGeometry(), s.node, s.nodeFade), lineMaterial(1));
  for (const o of [lines, nodes]) { o.frustumCulled = false; o.renderOrder = 3; }

  const scene = new THREE.Scene();
  const objects = [sky, splat(1), splat(0), lines, nodes];
  scene.add(...objects);

  // What the pointer can land on: a thinned list of the nearer surfaces.
  const picks: number[] = [];
  for (let i = 0; i < world.count; i++) {
    const kind = world.normal[i * 4 + 3];
    if (kind !== KIND.light && kind !== KIND.water && world.position[i * 3 + 2] > -40 && i % 7 === 0) picks.push(i);
  }

  let w = 1, h = 1, ratio = 1, quality = options.maxRatio;
  const size = () => {
    w = Math.max(1, canvas.clientWidth);
    h = Math.max(1, canvas.clientHeight);
    ratio = Math.min(devicePixelRatio || 1, quality, Math.max(0.75, Math.sqrt(MAX_PIXELS / (w * h))));
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    // A tall phone sees the vault and the floor rather than a narrow slot.
    camera.fov = camera.aspect < 0.8 ? 70 : 56;
    camera.updateProjectionMatrix();
    uniforms.uAspect.value = Math.max(0.8, camera.aspect * 0.7);
    uniforms.uScale.value = (h * ratio) / (2 * Math.tan((camera.fov * Math.PI) / 360));
  };
  size();

  const want = { x: 0, y: 0 }, at = { x: 0, y: 0 };
  let start = -1, last = 0, clock = options.clock ?? 0, probeOn = 0, dolly = 0, dollyWant = 0;
  // Smoothness: every 90 frames, if they ran late, give up some pixels, then
  // some splats. If that did not help, the limit is elsewhere (a phone saving
  // power, say), so put it back and stop trying.
  // A run of frames this slow means there is no real GPU: hand over to the still.
  let crawl = 0, crawled = 0;
  let frames = 0, spent = 0, before = 0, settled = false;
  const drop = { quality, keep: 1 };
  const govern = (ms: number) => {
    spent += ms;
    if (++frames < 90) return;
    const mean = spent / frames;
    frames = spent = 0;
    const keep = uniforms.uKeep;
    if (before && mean > before * 0.93) {
      quality = drop.quality; keep.value = drop.keep; settled = true;
      return size();
    }
    if (mean < 19.5) { settled = true; return; }
    before = mean; drop.quality = quality; drop.keep = keep.value;
    if (quality > 1) quality = Math.max(1, quality - 0.5);
    else if (keep.value > 0.4) keep.value *= 0.7;
    else settled = true;
    size();
  };
  const view = new THREE.Vector3(), target = new THREE.Vector3();

  const place = () => {
    const a = (clock / WANDER_S) * Math.PI * 2;
    camera.position.set(
      at.x * 0.85 + Math.sin(a * 1.7) * 0.22,
      1.95 - at.y * 0.3 + Math.sin(a * 2.3) * 0.08,
      4.6 - (1 - Math.cos(a)) * 2.4 - dolly * 5,
    );
    target.set(camera.position.x * 0.35 + at.x * 2.6 + 0.5, 3.3 + at.y * 1.2, camera.position.z - 20);
    camera.lookAt(target);
    camera.updateMatrixWorld();
  };

  const self: Scene = {
    frame(now) {
      if (start < 0) { start = now; last = now; }
      const raw = now - last, dt = Math.min(50, raw) / 1000;
      last = now;
      clock += dt;
      uniforms.uTime.value = clock;
      uniforms.uReveal.value = options.still ? 1 : Math.min(1, (now - start) / REVEAL_MS);
      const ease = 1 - Math.exp(-dt * 2.6);
      at.x += (want.x - at.x) * ease;
      at.y += (want.y - at.y) * ease;
      dolly += (dollyWant - dolly) * ease;
      const p = uniforms.uProbe.value;
      p.w += (probeOn - p.w) * (1 - Math.exp(-dt * 9));
      place();
      renderer.render(scene, camera);
      crawl = raw > 120 ? crawl + 1 : 0;
      crawled = raw > 120 ? crawled + raw : 0;
      if (crawl >= 4 && crawled > 1200) return options.onFail();
      if (!settled && uniforms.uReveal.value >= 1 && raw < 250) govern(raw);
    },
    resize: size,
    look(p) { want.x = p ? p.x : 0; want.y = p ? p.y : 0; },
    pick(x, y) {
      let best = -1, depth = 1e9, bx = 0, by = 0;
      const e = view, pos = world.position;
      for (const i of picks) {
        e.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).project(camera);
        if (e.z > 1) continue;
        const sx = (e.x * 0.5 + 0.5) * w, sy = (0.5 - e.y * 0.5) * h;
        const dx = sx - x, dy = sy - y;
        const d = camera.position.z - pos[i * 3 + 2];
        if (d > 1.5 && dx * dx + dy * dy < 260 && d < depth) { best = i; depth = d; bx = sx; by = sy; }
      }
      return best < 0 ? null : { x: pos[best * 3], y: pos[best * 3 + 1], z: pos[best * 3 + 2], sx: bx, sy: by };
    },
    probe(p) {
      probeOn = p ? 1 : 0;
      if (p) { const u = uniforms.uProbe.value; u.x = p.x; u.y = p.y; u.z = p.z; }
    },
    project(x, y, z) {
      view.set(x, y, z).project(camera);
      return [(view.x * 0.5 + 0.5) * w, (0.5 - view.y * 0.5) * h];
    },
    scroll(v) { dollyWant = v; },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      geo.dispose();
      for (const o of objects) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
      renderer.dispose();
    },
  };
  return self;
}
