// Draws the world: every splat is a soft disc lying on its surface, blended
// back to front in the order the generator sorted them. Loaded on demand.
//
// The world is drawn in slabs across the hall. At first they hold only what is
// seen from the door; once `furnish` has replaced each with its finer version,
// the camera sets off down the hall. The next hall is this one drawn again,
// LOOP metres on, and on reaching its door the walk starts over unseen.
import * as THREE from "three";
import { BAY, BAYS, cut, DOOR, EDGES, FADE, HALF, IN_WAY, KIND, LEVELS, lists, LOOP, MID, NEAR, REF, REFLECTS, SPRING, START, type Slab, type World } from "./generate";
import { lampsLitTo, moodAt, nextHall, PACE, plainDay, shoreLeft, sunHeight, treesLeft, type Mood } from "./journey";

// The colour of the air at a point on the screen. The sky and the fog share
// it, so distance dissolves into exactly what is behind it.
const AIR = /* glsl */ `
uniform vec2 uGlow;
uniform float uAspect;
uniform vec3 uAirLow, uAirHigh, uGlowColor;
uniform float uHaze;
vec3 air(vec2 ndc) {
  vec3 c = mix(uAirLow, uAirHigh, smoothstep(-0.05, 1.15, ndc.y));
  vec2 d = (ndc - uGlow) * vec2(uAspect, 1.0);
  float g = exp(-dot(d, d) * 1.1);
  return mix(c, uGlowColor, g * uHaze);
}
`;

const VERTEX = /* glsl */ `
attribute vec4 aNormal;   // xyz, kind
attribute vec4 aColor;    // sRGB, opacity
attribute vec4 aLight;    // the light it was baked in: sun, open sky; then low sun, lanterns
attribute vec3 aSize;     // smallest radius, radius per metre away, how near before it shows
uniform float uScale;     // pixels per metre at one metre
uniform float uMaxPx;
uniform float uTime;
uniform float uReveal;    // 0 loose points, 1 the finished world
uniform float uMirror;    // 1 while drawing the reflection in the wet floor
uniform float uKeep;      // share of splats drawn, lowered on slow machines
uniform vec4 uProbe;      // the point under the pointer, and how present it is
uniform float uShift;     // 0 for this hall, -LOOP for the next
uniform float uShore;     // how much of this hall's far shore is left
uniform float uTrees;     // and of the trees where the causeway runs
uniform float uRef;       // detail is finest around this depth
uniform float uFog, uDay;
uniform vec3 uSun, uWest, uSky, uBounce, uWater;
uniform vec4 uMote;
uniform float uLamp, uLit; // lantern light, and the depth they are lit from
varying vec4 vColor;
varying vec3 vN;
varying float vPeak;
${AIR}
float rand(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
void main() {
  vec3 p = position;
  p.z += uShift;
  vec3 n = aNormal.xyz;
  float kind = floor(aNormal.w * 127.0 + 0.5);
  // Finer splats fade in as the camera nears them, and the coarse ones shrink.
  float d = max(${NEAR.toFixed(1)}, distance(vec3(p.x * 0.8, p.yz), vec3(0.0, 2.2, uRef)));
  float near = 1.0 - smoothstep(aSize.z, aSize.z * ${FADE.toFixed(2)}, d);
  if (kind == ${IN_WAY.toFixed(1)}) { kind = 1.0; near *= uTrees; }
  // Most of what is not drawn is known by now, which keeps the walk cheap.
  if (near <= 0.0 || p.z > cameraPosition.z + 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  float r1 = rand(position.xyz), r2 = rand(position.zxy + 3.1), r3 = rand(position.yzx + 7.7);
  float gone = step(uKeep, r3);
  // Leaves stir, and light drifts.
  if (kind == 1.0) p += vec3(sin(uTime * 0.9 + p.x * 0.7 + p.y * 1.3), 0.0, cos(uTime * 0.7 + p.z * 0.8)) * 0.018 * clamp(p.y + 1.0, 0.0, 4.0);
  if (kind == 2.0) p += vec3(sin(uTime * 0.13 + r1 * 40.0), sin(uTime * 0.17 + r2 * 40.0), cos(uTime * 0.11 + r1 * 40.0)) * 0.35;
  // The world arrives as loose points that settle onto their surfaces, near
  // stone first, then the distance.
  float far = clamp((6.0 - position.z) / 70.0, 0.0, 1.0);
  float k = clamp(uReveal * 2.1 - far * 0.7 - r1 * 0.4, 0.0, 1.0);
  k = 1.0 - pow(1.0 - k, 3.0);
  p += (vec3(r1, r2, r3) - vec3(0.5, 0.25, 0.5)) * (1.0 - k) * vec3(2.4, 3.2, 2.4);
  // The scanned patch around the pointer lifts off its surface a little.
  float hot = uProbe.w * (1.0 - smoothstep(0.0, 1.5, distance(p, uProbe.xyz)));
  if (kind > 1.5) hot = 0.0;
  p += n * hot * hot * r2 * 0.16;
  float lit = uLamp * smoothstep(uLit - 1.5, uLit + 1.5, p.z);
  if (uMirror > 0.5) {
    if (p.y < ${REFLECTS.low} || p.y > ${REFLECTS.high.toFixed(1)} || p.x > ${REFLECTS.right.toFixed(1)} || kind == 2.0) gone = 1.0;
    p.y = -p.y; n.y = -n.y;
  }
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  float depth = -mv.z;
  float radius = max(aSize.x, aSize.y * d) * mix(0.16, 1.0, k * k) * mix(1.0, 0.42, hot) / sqrt(uKeep);
  float px = 2.0 * radius * uScale / max(depth, 0.01) * (kind == 2.0 || kind == 4.0 ? 1.0 : 1.45);
  float small = min(1.0, px / 1.6);
  gl_PointSize = clamp(px, 1.6, uMaxPx);
  if (abs(gl_Position.x) > gl_Position.w + gl_PointSize * 0.02 * gl_Position.w || abs(gl_Position.y) > gl_Position.w + gl_PointSize * 0.02 * gl_Position.w) gone = 1.0;
  if (gone > 0.5) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  // The disc's tilt against the ray that reaches it, not the camera's axis:
  // off to the sides those differ, and walls there would thin to slivers.
  vec3 vn = normalize(normalMatrix * n), ray = normalize(-mv.xyz);
  float face = dot(vn, ray);
  if (kind == 0.0 && face < -0.05) gone = 1.0; // the far side of a column
  vN = kind == 2.0 || kind == 4.0 ? vec3(0.0, 0.0, 1.0) : vec3(vn.xy - ray.xy * (vn.z + face) / (1.0 + ray.z), face);
  vec3 c = aColor.rgb;
  float a = aColor.a;
  if (kind < 1.5 && uDay < 0.5) {
    // Baked colour, times how the light now compares with the light it was
    // baked in. By plain day that is 1, and this is skipped.
    float sky = (0.34 + 0.16 * aNormal.y) * (0.12 + 0.88 * aLight.y);
    float bounce = max(0.0, 0.35 - aNormal.y * 0.35) * 0.5 * exp(-max(0.0, position.y) / 9.0);
    vec3 baked = aLight.x * vec3(1.5, 1.42, 1.2) + sky * vec3(0.78, 0.94, 0.92) + bounce * vec3(1.2, 1.1, 0.86);
    float flame = aLight.w * aLight.w * 3.0 * lit * (1.0 + 0.05 * sin(uTime * 2.3 + position.z * 1.7));
    vec3 now = aLight.x * uSun + aLight.z * uWest + sky * uSky + bounce * uBounce + flame * vec3(1.25, 0.66, 0.27);
    c *= pow(now / baked, vec3(1.0 / 1.9));
  } else if (kind < 1.5) {
  } else if (kind == 2.0) {
    c *= uMote.rgb;
    a *= aColor.a > 0.5 ? mix(0.45, 1.0, uMote.a) : uMote.a;
  } else if (kind == 3.0) c *= uWater;
  else a *= lit;
  // A soft halo keeps its profile; everything else in a lantern is crisp.
  vPeak = kind == 2.0 || (kind == 4.0 && aColor.a < 0.5) ? 1.0 : 2.3;
  c = mix(c, vec3(0.80, 0.50, 0.20), hot * 0.72);
  // While loose, points are green ink on paper.
  c = mix(vec3(0.24, 0.40, 0.26), c, k);
  a *= near * small * small * smoothstep(0.9, 2.6, depth) * mix(0.55, 1.0, k) * min(1.0, uReveal * 8.0);
  if (uMirror > 0.5) { a *= exp(p.y * 0.05); c = c * vec3(0.90, 0.95, 0.91) + 0.02; }
  // Fog once per splat, not per pixel: splats are small and there are many.
  c = mix(c, air(gl_Position.xy / gl_Position.w), 1.0 - exp(-pow(max(depth, 0.0) / uFog, 1.25)));
  if (uShift == 0.0 && position.z < ${MID.toFixed(1)}) a *= uShore;
  vColor = vec4(c, a);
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

// Stars, on a dome that travels with the camera.
function dome() {
  const pos: number[] = [], bright: number[] = [];
  for (let i = 0; i < 520; i++) {
    const u = (i * 0.61803) % 1, v = (i * 0.75488 + 0.31) % 1, k = (i * 0.56984 + 0.17) % 1;
    const a = (u - 0.5) * 2.7, e = 0.12 + v * 1.1;
    pos.push(Math.sin(a) * Math.cos(e) * 300, Math.sin(e) * 300, -Math.cos(a) * Math.cos(e) * 300);
    bright.push(0.2 + 0.8 * k ** 4);
  }
  return { pos, bright };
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
  // Slab `i` of the walk (EDGES), finer than what is there now.
  furnish(i: number, slab: Slab): void;
  // Give up on the walk, and drift about near the door instead.
  stay(): void;
  dispose(): void;
}

// The most pixels drawn per frame, so a very large window costs no more than a
// laptop's.
const MAX_PIXELS = 3_200_000;
const REVEAL_MS = 3200;
const WANDER_S = 72; // one slow walk a few metres in and back, when it stays by the door

export function mount(canvas: HTMLCanvasElement, world: World, options: { onFail(): void; maxRatio: number; still?: boolean; clock?: number; onMood?(m: Mood): void }): Scene | null {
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
  const c3 = (c: number[]) => ({ value: new THREE.Vector3(c[0], c[1], c[2]) });
  const day = moodAt(0);
  const uniforms = {
    uAirLow: c3(day.low), uAirHigh: c3(day.high), uGlowColor: c3(day.glow), uHaze: { value: day.haze }, uFog: { value: day.fog },
    uSun: c3(day.sun), uWest: c3(day.west), uSky: c3(day.sky), uBounce: c3(day.bounce), uWater: c3(day.water), uInk: c3(day.ink),
    uMote: { value: new THREE.Vector4(1, 1, 1, 1) }, uLamp: { value: 0 }, uLit: { value: 1e4 },
    uDay: { value: 1 }, uShore: { value: 1 }, uTrees: { value: 1 }, uRef: { value: DOOR - REF }, uDisc: { value: new THREE.Vector3(0, 0, 0) }, uStars: { value: 0 },
    uScale: { value: 1 }, uMaxPx: { value: Math.min(maxPoint, 420) }, uTime: { value: 0 }, uReveal: { value: 0 }, uMirror: { value: 0 },
    uKeep: { value: 1 }, uProbe: { value: new THREE.Vector4(0, 0, 0, 0) },
    uGlow: { value: new THREE.Vector2(0.45, 0.15) }, uAspect: { value: 1 },
  };
  const blend = {
    transparent: true, depthTest: false, depthWrite: false, blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  } as const;

  // This hall and the next, each drawn as a reflection and then for real.
  const settling = { value: 0 }; // the next hall's own uReveal
  const copy = (mirror: number, shift: number) => new THREE.ShaderMaterial({
    uniforms: { ...uniforms, uMirror: { value: mirror }, uShift: { value: shift }, ...(shift ? { uReveal: settling } : {}) },
    vertexShader: VERTEX, fragmentShader: FRAGMENT, ...blend,
  });
  const paint = [0, -LOOP].map((shift) => [copy(1, shift), copy(0, shift)]);

  const scene = new THREE.Scene();
  type Block = { near: number; far: number; position: Float32Array; levels: Uint32Array; geos: THREE.BufferGeometry[]; points: THREE.Points[]; picks: number[] };
  const blocks: Block[] = [];
  const setBlock = (i: number, slab: Slab) => {
    const old = blocks[i];
    if (old) { old.geos.forEach((g) => g.dispose()); scene.remove(...old.points); }
    const attributes: [string, THREE.BufferAttribute][] = [
      ["position", new THREE.BufferAttribute(slab.position, 3)],
      ["aNormal", new THREE.BufferAttribute(slab.normal, 4, true)],
      ["aColor", new THREE.BufferAttribute(slab.color, 4, true)],
      ["aLight", new THREE.BufferAttribute(slab.light, 4, true)],
      ["aSize", new THREE.BufferAttribute(slab.size, 3)],
    ];
    const index = new THREE.BufferAttribute(slab.index, 1);
    // Only the positions are needed again here (to point at); the rest lives on
    // the GPU alone once it is there.
    for (const a of [index, ...attributes.slice(1).map(([, a]) => a)]) a.onUpload(() => { (a as { array: unknown }).array = null; });
    const points: THREE.Points[] = [];
    // The far shore belongs to this hall only: from the next, it is long gone.
    const geos = (i < EDGES.length - 1 ? paint : [paint[0]]).flatMap((materials, hall) => materials.map((m, pass) => {
      const g = new THREE.BufferGeometry();
      for (const [name, a] of attributes) g.setAttribute(name, a);
      g.setIndex(index);
      const p = new THREE.Points(g, m);
      p.frustumCulled = false;
      // Far to near: the next hall, then this one, each from its far slab in.
      p.renderOrder = 100 * (pass * 2 + 2 - hall) - i;
      points.push(p);
      return g;
    }));
    scene.add(...points);
    const picks: number[] = [];
    const every = slab.levels.length > 3 ? 12 : 7;
    if (i < EDGES.length - 1) for (let k = 0; k < slab.count; k += every) {
      if (slab.normal[k * 4 + 3] === KIND.stone || slab.normal[k * 4 + 3] === KIND.leaf) picks.push(k);
    }
    blocks[i] = { near: EDGES[i], far: EDGES[i + 1] ?? -1e9, position: slab.position, levels: slab.levels, geos, points, picks };
  };
  // What is there before the walk: the view from the door, as it was built.
  EDGES.forEach((near, i) => {
    const w = cut(world, near, EDGES[i + 1] ?? -1e9), size = new Float32Array(w.count * 3);
    for (let k = 0; k < w.count; k++) { size[k * 3] = w.radius[k]; size[k * 3 + 2] = 1e6; }
    setBlock(i, { ...w, size, ...lists(w, size) });
  });

  const sky = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms, depthTest: false, depthWrite: false,
      vertexShader: "varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }",
      fragmentShader: `varying vec2 vP; uniform vec3 uDisc; ${AIR}
        void main() {
          vec2 d = (vP - uDisc.xy) * vec2(uAspect / 0.7, 1.0);
          float sun = uDisc.z * (1.0 - smoothstep(0.052, 0.060, length(d)));
          gl_FragColor = vec4(mix(air(vP), mix(vec3(1.0, 0.97, 0.86), uGlowColor, 0.35), sun), 1.0);
        }`,
    }),
  );
  sky.frustumCulled = false;
  sky.renderOrder = 0;

  const s = survey();
  const lineMaterial = (dot: number, hall: number) => new THREE.ShaderMaterial({
    uniforms: { uReveal: hall ? settling : uniforms.uReveal, uInk: uniforms.uInk, uDot: { value: dot } },
    vertexShader: LINE_VERTEX, fragmentShader: LINE_FRAGMENT, ...blend,
  });
  const attr = (g: THREE.BufferGeometry, p: number[], f: number[]) => {
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("aFade", new THREE.Float32BufferAttribute(f, 1));
    return g;
  };
  const lineGeo = attr(new THREE.BufferGeometry(), s.pos, s.fade), nodeGeo = attr(new THREE.BufferGeometry(), s.node, s.nodeFade);
  const drawn = [0, 1].map((hall) => {
    const pair = [new THREE.LineSegments(lineGeo, lineMaterial(0, hall)), new THREE.Points(nodeGeo, lineMaterial(1, hall))];
    for (const o of pair) { o.frustumCulled = false; o.renderOrder = 500; o.position.z = -LOOP * hall; }
    return pair;
  });
  const night = dome();
  const stars = new THREE.Points(attr(new THREE.BufferGeometry(), night.pos, night.bright), new THREE.ShaderMaterial({
    uniforms: { uStars: uniforms.uStars, uSize: { value: 2 } },
    vertexShader: "attribute float aFade; uniform float uStars, uSize; varying float vA; void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = uSize * (0.7 + aFade); vA = aFade * uStars; }",
    fragmentShader: "varying float vA; void main() { float a = vA * (1.0 - smoothstep(0.3, 1.0, length(gl_PointCoord * 2.0 - 1.0))); gl_FragColor = vec4(vec3(0.86, 0.91, 1.0) * a, a); }",
    ...blend,
  }));
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  scene.add(sky, stars, ...drawn.flat());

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
    (stars.material as THREE.ShaderMaterial).uniforms.uSize.value = 2 * ratio;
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
  let probed = 0;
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

  // Metres walked this lap, and how far the walk has got under way: nothing
  // moves until every slab is in.
  let walked = 0, going = 0, missing = EDGES.length, walk = true, wander = 0, told = -1;
  // A depth in the hall is in two places while the next one shows. This is
  // the one ahead of the camera.
  const ahead = (z: number) => (walk && z > camera.position.z - 0.9 ? z - LOOP : z);

  const light = (m: Mood) => {
    const u = uniforms;
    u.uAirLow.value.fromArray(m.low); u.uAirHigh.value.fromArray(m.high); u.uGlowColor.value.fromArray(m.glow);
    u.uHaze.value = m.haze; u.uFog.value = m.fog;
    u.uSun.value.fromArray(m.sun); u.uWest.value.fromArray(m.west); u.uSky.value.fromArray(m.sky); u.uBounce.value.fromArray(m.bounce);
    u.uWater.value.fromArray(m.water); u.uInk.value.fromArray(m.ink);
    u.uDay.value = plainDay(walked) ? 1 : 0;
    u.uMote.value.set(m.mote[0], m.mote[1], m.mote[2], m.shaft);
    u.uLamp.value = m.lamp; u.uLit.value = lampsLitTo(walked); u.uStars.value = m.stars;
    // The low sun stands off to the right, over the lake.
    const e = (sunHeight(walked) * Math.PI) / 180, a = 0.5;
    view.set(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)).multiplyScalar(300).add(camera.position).project(camera);
    u.uGlow.value.set(0.45 + (view.x - 0.45) * m.dusk, 0.15 + (view.y - 0.15) * m.dusk);
    u.uDisc.value.set(view.x, view.y, m.disc);
    // Told only when it has moved enough to see: the page restyles on it.
    const key = Math.round((m.night + m.reverse + m.veil[2]) * 60);
    if (key !== told) { told = key; options.onMood?.(m); }
  };

  // Which slabs to draw, and how finely.
  const show = () => {
    const z = camera.position.z, ref = uniforms.uRef.value;
    settling.value = walk ? nextHall(walked) : 0;
    uniforms.uShore.value = walk ? shoreLeft(walked) : 1;
    uniforms.uTrees.value = walk ? treesLeft(walked) : 1;
    drawn[1].forEach((o) => { o.visible = settling.value > 0; });
    stars.visible = uniforms.uStars.value > 0;
    stars.position.copy(camera.position);
    for (const b of blocks) b.geos.forEach((g, k) => {
      const hall = k >> 1, mirror = k % 2 === 0;
      const near = b.near - hall * LOOP, far = b.far - hall * LOOP;
      const on = far < z && (hall ? settling.value > 0 : b.near > MID || uniforms.uShore.value > 0);
      b.points[k].visible = on;
      if (!on) return;
      const l = b.levels, each = (l.length - 1) / 2;
      let level = 0;
      while (level < each - 1 && LEVELS[level + 1] <= Math.max(ref - near, far - ref)) level++;
      if (mirror) level += each;
      g.setDrawRange(l[level], l[level + 1] - l[level]);
    });
  };

  const place = () => {
    const a = (clock / WANDER_S) * Math.PI * 2;
    camera.position.set(
      at.x * 0.85 + Math.sin(a * 1.7) * 0.22,
      1.95 - at.y * 0.3 + Math.sin(a * 2.3) * 0.08,
      DOOR - (1 - Math.cos(a)) * 2.4 * wander - (walk ? walked : 0) - dolly * 5,
    );
    target.set(camera.position.x * 0.35 + at.x * 2.6 + 0.5, 3.3 + at.y * 1.2, camera.position.z - 20);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    uniforms.uRef.value = DOOR - REF + (camera.position.z - DOOR) * (walk ? going : 0);
  };

  const self: Scene = {
    frame(now) {
      if (start < 0) { start = now; last = now; }
      const raw = now - last, dt = Math.min(50, raw) / 1000;
      last = now;
      clock += dt;
      if (!walk) wander = Math.min(1, wander + dt / 8);
      uniforms.uTime.value = clock;
      uniforms.uReveal.value = options.still ? 1 : Math.min(1, (now - start) / REVEAL_MS);
      const ease = 1 - Math.exp(-dt * 2.6);
      at.x += (want.x - at.x) * ease;
      at.y += (want.y - at.y) * ease;
      dolly += (dollyWant - dolly) * ease;
      // Set off gently once there is somewhere to go.
      if (missing <= 0 && uniforms.uReveal.value >= 1) {
        going = Math.min(1, going + dt / 5);
        walked = (walked + PACE * going * going * (3 - 2 * going) * dt) % LOOP;
      }
      const p = uniforms.uProbe.value;
      p.w += (probeOn - p.w) * (1 - Math.exp(-dt * 9));
      place();
      p.z = ahead(probed);
      light(moodAt(walked));
      show();
      renderer.render(scene, camera);
      crawl = raw > 120 ? crawl + 1 : 0;
      crawled = raw > 120 ? crawled + raw : 0;
      if (crawl >= 4 && crawled > 1200) return options.onFail();
      if (!settled && (missing <= 0 || !walk) && uniforms.uReveal.value >= 1 && raw < 250) govern(raw);
    },
    resize: size,
    look(p) { want.x = p ? p.x : 0; want.y = p ? p.y : 0; },
    pick(x, y) {
      let best: Float32Array | null = null, at = 0, depth = 1e9, bx = 0, by = 0;
      const e = view, here = camera.position.z;
      for (const b of blocks) {
        // Only what is close enough to point at, in whichever hall that is.
        const z0 = b.far > here ? -LOOP : 0;
        if (here - (b.near + z0) > 40 || (z0 && settling.value < 1)) continue;
        const pos = b.position;
        for (const i of b.picks) {
          const z = ahead(pos[i * 3 + 2]), d = here - z;
          if (d < 1.5 || d > 40 || d > depth) continue;
          e.set(pos[i * 3], pos[i * 3 + 1], z).project(camera);
          if (e.z > 1) continue;
          const sx = (e.x * 0.5 + 0.5) * w, sy = (0.5 - e.y * 0.5) * h;
          const dx = sx - x, dy = sy - y;
          if (dx * dx + dy * dy < 260) { best = pos; at = i; depth = d; bx = sx; by = sy; }
        }
      }
      return best && { x: best[at * 3], y: best[at * 3 + 1], z: best[at * 3 + 2], sx: bx, sy: by };
    },
    probe(p) {
      probeOn = p ? 1 : 0;
      if (p) { const u = uniforms.uProbe.value; u.x = p.x; u.y = p.y; probed = p.z; }
    },
    project(x, y, z) {
      view.set(x, y, ahead(z)).project(camera);
      return [(view.x * 0.5 + 0.5) * w, (0.5 - view.y * 0.5) * h];
    },
    scroll(v) { dollyWant = v; },
    furnish(i, slab) { setBlock(i, slab); missing--; },
    stay() { walk = false; },
    dispose() {
      canvas.removeEventListener("webglcontextlost", lost);
      for (const b of blocks) b.geos.forEach((g) => g.dispose());
      paint.flat().forEach((m) => m.dispose());
      for (const o of [sky, stars, ...drawn.flat()]) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
      renderer.dispose();
    },
  };
  return self;
}
