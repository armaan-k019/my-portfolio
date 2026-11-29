// The hero drawing as a cloud of points that comes apart as the hero scrolls
// away and settles back onto its lines on the way back. Every point is
// sampled from the drawing's own segments, so at rest the cloud sits exactly
// on the lines it replaces. All motion is computed in the vertex shader from
// one progress value, so scrolling costs a uniform write and nothing else.
import * as THREE from "three";
import type { Model } from "./geometry";

// Points per metre of line, before the budget scales them. The structure is
// sampled densest, the secondary system lighter, the ground lightest, so the
// building still reads first once it is all dots.
const DENSITY = { lines: 1, detail: 0.6, site: 0.3 };

// 3D simplex noise (Ashima Arts / Stefan Gustavson, MIT licence), and a curl
// built as the cross product of two of its gradients, which is divergence
// free: points swirl and fold around each other instead of bunching up.
const NOISE = /* glsl */ `
vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
vec4 permute(vec4 x) { return mod289(((x * 34.0) + 1.0) * x); }
vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }
float snoise(vec3 v) {
  const vec2 C = vec2(1.0 / 6.0, 1.0 / 3.0);
  const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
  vec3 i = floor(v + dot(v, C.yyy));
  vec3 x0 = v - i + dot(i, C.xxx);
  vec3 g = step(x0.yzx, x0.xyz);
  vec3 l = 1.0 - g;
  vec3 i1 = min(g.xyz, l.zxy);
  vec3 i2 = max(g.xyz, l.zxy);
  vec3 x1 = x0 - i1 + C.xxx;
  vec3 x2 = x0 - i2 + C.yyy;
  vec3 x3 = x0 - D.yyy;
  i = mod289(i);
  vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0)) + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
  float n_ = 0.142857142857;
  vec3 ns = n_ * D.wyz - D.xzx;
  vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
  vec4 x_ = floor(j * ns.z);
  vec4 y_ = floor(j - 7.0 * x_);
  vec4 x = x_ * ns.x + ns.yyyy;
  vec4 y = y_ * ns.x + ns.yyyy;
  vec4 h = 1.0 - abs(x) - abs(y);
  vec4 b0 = vec4(x.xy, y.xy);
  vec4 b1 = vec4(x.zw, y.zw);
  vec4 s0 = floor(b0) * 2.0 + 1.0;
  vec4 s1 = floor(b1) * 2.0 + 1.0;
  vec4 sh = -step(h, vec4(0.0));
  vec4 a0 = b0.xzyw + s0.xzyw * sh.xxyy;
  vec4 a1 = b1.xzyw + s1.xzyw * sh.zzww;
  vec3 p0 = vec3(a0.xy, h.x);
  vec3 p1 = vec3(a0.zw, h.y);
  vec3 p2 = vec3(a1.xy, h.z);
  vec3 p3 = vec3(a1.zw, h.w);
  vec4 norm = taylorInvSqrt(vec4(dot(p0, p0), dot(p1, p1), dot(p2, p2), dot(p3, p3)));
  p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
  vec4 m = max(0.6 - vec4(dot(x0, x0), dot(x1, x1), dot(x2, x2), dot(x3, x3)), 0.0);
  m = m * m;
  return 42.0 * dot(m * m, vec4(dot(p0, x0), dot(p1, x1), dot(p2, x2), dot(p3, x3)));
}
vec3 gradN(vec3 p) {
  const float e = 0.08;
  float n = snoise(p);
  return vec3(snoise(p + vec3(e, 0.0, 0.0)) - n, snoise(p + vec3(0.0, e, 0.0)) - n, snoise(p + vec3(0.0, 0.0, e)) - n) / e;
}
vec3 curl(vec3 p) { return cross(gradN(p), gradN(p + vec3(31.4, -17.2, 9.7))); }
`;

const VERTEX = /* glsl */ `
uniform float uProgress;  // 0 assembled, 1 fully scattered
uniform float uTime;      // seconds, frozen where the drawing does not animate
uniform float uCut;       // section station: points in front of it are hidden
uniform float uNear;      // depth of the inked near bay behind the cut
uniform float uX0;        // the building's near end along X
uniform float uSpan;      // the building's length along X
uniform float uAmp;       // how far a fully scattered point travels, metres
uniform float uSize;      // point diameter, device px
uniform vec3 uCenter;
attribute vec4 aSeed;     // x, y, w: per point randoms; z: 0 structure, 1 detail, 2 ground
varying float vAlpha;
varying float vWarm;
${NOISE}
void main() {
  vec3 home = position;
  // The breakup sweeps along the building from its near end, the same axis
  // the section cut travels, with each point's own jitter on top.
  float sweep = clamp((home.x - uX0) / uSpan, 0.0, 1.0);
  // Each point's window is wide and its motion grows with the square of
  // its progress, so the first stretch of scroll barely loosens the lines
  // and the effect builds the further down the page goes.
  float delay = sweep * 0.25 + aSeed.x * 0.25;
  float t = smoothstep(delay, 1.0, uProgress);
  float k = t * t;
  vec3 q = home * 0.05 + vec3(0.0, t * 0.9, uTime * 0.035);
  vec3 c = curl(q);
  c /= 1.0 + 0.35 * length(c);
  // Drift up and away from the model's centre, like dust lifting off a cut face.
  vec3 out_ = normalize(vec3(home.x - uCenter.x, 0.0, home.z - uCenter.z) + 1e-4);
  vec3 off = c * uAmp * 0.55 * k * (0.5 + aSeed.w)
           + vec3(0.0, 1.0, 0.0) * uAmp * 0.3 * k * t * (0.3 + aSeed.y)
           + out_ * uAmp * 0.25 * k * aSeed.y;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(home + off, 1.0);
  gl_PointSize = uSize * (1.0 + k * 0.5 * aSeed.w);
  // The line drawing's depth grading: inked near bay, hairlines fading beyond,
  // and nothing in front of the cut.
  float past = home.x - uCut;
  float a = past < uNear ? 0.9 : mix(0.5, 0.22, clamp((past - uNear) / 45.0, 0.0, 1.0));
  a *= aSeed.z > 1.5 ? 0.45 : aSeed.z > 0.5 ? 0.7 : 1.0;
  // Points fade as they travel, so the drawing thins away rather than
  // ending as a full cloud.
  vAlpha = a * step(uCut, home.x) * (1.0 - 0.9 * smoothstep(0.2, 1.0, t));
  // A few points warm toward the cut colour as they leave.
  vWarm = k * step(0.82, aSeed.y);
}
`;

const FRAGMENT = /* glsl */ `
uniform vec3 uInk;
uniform vec3 uWarm;
uniform float uFade;
varying float vAlpha;
varying float vWarm;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float r = dot(d, d);
  if (r > 0.25) discard;
  gl_FragColor = vec4(mix(uInk, uWarm, vWarm), vAlpha * uFade * (1.0 - smoothstep(0.12, 0.25, r)));
  #include <colorspace_fragment>
}
`;

export interface Particles {
  points: THREE.Points;
  // progress 0..1, time in seconds, the current cut station.
  update(progress: number, time: number, cut: number): void;
  resize(pixelRatio: number): void;
  dispose(): void;
}

// Even steps along each segment with a random start, so at rest the points
// read as a dotted version of the line rather than noise around it.
function sample(segs: number[], perMetre: number, kind: number, pos: number[], seed: number[]) {
  for (let i = 0; i + 5 < segs.length; i += 6) {
    const ax = segs[i], ay = segs[i + 1], az = segs[i + 2];
    const dx = segs[i + 3] - ax, dy = segs[i + 4] - ay, dz = segs[i + 5] - az;
    const len = Math.hypot(dx, dy, dz);
    const n = Math.floor(len * perMetre + Math.random());
    const start = Math.random();
    for (let k = 0; k < n; k++) {
      const f = (k + start) / n;
      pos.push(ax + dx * f, ay + dy * f, az + dz * f);
      seed.push(Math.random(), Math.random(), kind, Math.random());
    }
  }
}

const length = (segs: number[]) => {
  let s = 0;
  for (let i = 0; i + 5 < segs.length; i += 6) s += Math.hypot(segs[i + 3] - segs[i], segs[i + 4] - segs[i + 1], segs[i + 5] - segs[i + 2]);
  return s;
};

export function makeParticles(m: Model, budget: number, ink: THREE.Color, warm: THREE.Color, near: number): Particles {
  const detail = m.detail ?? [];
  const weighted = length(m.lines) * DENSITY.lines + length(detail) * DENSITY.detail + length(m.site) * DENSITY.site;
  const scale = weighted > 0 ? budget / weighted : 0;
  const pos: number[] = [], seed: number[] = [];
  sample(m.lines, DENSITY.lines * scale, 0, pos, seed);
  sample(detail, DENSITY.detail * scale, 1, pos, seed);
  sample(m.site, DENSITY.site * scale, 2, pos, seed);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("aSeed", new THREE.Float32BufferAttribute(seed, 4));

  const bx = m.bounds;
  const radius = new THREE.Vector3(...bx.max).sub(new THREE.Vector3(...bx.min)).length() / 2;
  const uniforms = {
    uProgress: { value: 0 }, uTime: { value: 0 }, uCut: { value: m.featured }, uNear: { value: near },
    uX0: { value: bx.min[0] }, uSpan: { value: Math.max(1, bx.max[0] - bx.min[0]) },
    uAmp: { value: radius * 0.5 }, uSize: { value: 2 },
    uCenter: { value: new THREE.Vector3((bx.min[0] + bx.max[0]) / 2, (bx.min[1] + bx.max[1]) / 2, (bx.min[2] + bx.max[2]) / 2) },
    uInk: { value: ink }, uWarm: { value: warm }, uFade: { value: 0 },
  };
  const mat = new THREE.ShaderMaterial({
    uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    transparent: true, depthTest: false, depthWrite: false,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = false;
  points.renderOrder = 5;

  return {
    points,
    update(progress, time, cut) {
      uniforms.uProgress.value = progress;
      uniforms.uTime.value = time;
      uniforms.uCut.value = cut;
      // The dots fade in over the first stretch of scroll while the lines
      // thin out slowly beneath them, so the drawing turns to dots gradually.
      uniforms.uFade.value = THREE.MathUtils.smoothstep(progress, 0, 0.15);
      points.visible = progress > 0;
    },
    resize(pixelRatio) { uniforms.uSize.value = 1.7 * pixelRatio; },
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

// How much of the line drawing is left at a given progress.
export const linesLeft = (progress: number) => 1 - THREE.MathUtils.smoothstep(progress, 0.05, 0.6);
