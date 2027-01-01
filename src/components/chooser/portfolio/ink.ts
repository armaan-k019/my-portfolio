// Five drawings from the sketchbook, hung in the air as one cloud of ink. Every
// fleck is a pixel of real pen line, pushed toward or away from you along the
// line you would see it down. So each drawing is whole from one standing point
// only, and falls apart into loose strokes from anywhere else. The view circles
// the cloud, stopping where a drawing comes together.
// The pictures are cut from public/sketchbook: pages 33, 38, 37, and 32.
import * as THREE from "three";
import type { Scene } from "./TileScene";

export const STILL = 2.4;

const DRAWINGS = ["b", "c", "a", "d", "e"].map((k) => `/landing/ink-${k}.webp`);
const APART = (Math.PI * 2) / DRAWINGS.length; // angle from one standing point to the next
const HOLD = 3.4, MOVE = 3.6, STEP = HOLD + MOVE;
const FAR = 6; // how far back you stand
const WIDE = 1.84, TALL = 1.14; // the room a drawing has

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Pen colors, held to one strength so they carry on a pale ground.
function deepen(r: number, g: number, b: number): [number, number, number] {
  const lo = Math.min(r, g, b), k = 0.78 / Math.max(r, g, b);
  return [(r - lo * 0.6) * k, (g - lo * 0.6) * k * 0.86, (b - lo * 0.6) * k];
}

// Reads a drawing's ink into `n` flecks: where each is, how deep, what color.
async function read(src: string, n: number, which: number) {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = img.naturalWidth;
  c.height = img.naturalHeight;
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(img, 0, 0);
  const { data, width: w, height: h } = g.getImageData(0, 0, c.width, c.height);
  const ink: number[] = [];
  for (let i = 0; i < w * h; i++) if (data[i * 4 + 3] > 110) ink.push(i);
  if (!ink.length) throw new Error(`no ink in ${src}`);

  const scale = Math.min(WIDE / w, TALL / h), turn = which * APART, cos = Math.cos(turn), sin = Math.sin(turn);
  const pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n);
  let seed = 11 + which;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let k = 0; k < n; k++) {
    const i = ink[Math.floor(((k + rnd()) / n) * ink.length)];
    const x = ((i % w) + rnd() - w / 2) * scale, y = (h / 2 - Math.floor(i / w) - rnd()) * scale;
    const r = data[i * 4] / 255, gr = data[i * 4 + 1] / 255, b = data[i * 4 + 2] / 255;
    const vivid = Math.max(r, gr, b) - Math.min(r, gr, b);
    // Depth runs in broad sheets, so strokes stay whole as they part, and the
    // colored hatching hangs in a layer of its own.
    let d = 0.13 * Math.sin(x * 3.1 + which * 2) + 0.1 * Math.sin(y * 5.3 - x * 1.7 + which) + 0.05 * Math.sin((x - y) * 9);
    if (vivid > 0.22) d += r > b ? 0.16 : gr > b ? -0.17 : -0.1;
    d += (rnd() - 0.5) * 0.012;
    // Along the line of sight from that drawing's standing point, FAR away: twice
    // the distance needs twice the size to cover the same spot.
    const q = 1 + d * 0.5, X = x * q, Y = y * q, pz = FAR * (1 - q);
    pos.set([X * cos + pz * sin, Y, -X * sin + pz * cos], k * 3);
    col.set(vivid > 0.22 ? deepen(r, gr, b) : [0.07, 0.1, 0.13], k * 3);
    size[k] = q;
  }
  return { pos, col, size };
}

const VERT = /* glsl */ `
  attribute vec3 aNext; attribute vec3 aInk; attribute vec3 aInkNext; attribute vec3 aMeta;
  uniform float uPx, uGo, uArrive;
  varying vec3 vColor;
  void main() {
    // Each fleck leaves for the next drawing in its own time, by a curved way.
    float go = smoothstep(0.0, 1.0, clamp(uGo * 1.7 - aMeta.z * 0.7, 0.0, 1.0));
    vec3 p = mix(position, aNext, go);
    float a = aMeta.z * 43.0, loose = go * (1.0 - go) * 4.0;
    p += vec3(sin(a), sin(a * 1.7), cos(a * 1.3)) * loose * 0.16;
    p += vec3(sin(a * 3.0), 1.4 + sin(a), cos(a * 2.0)) * (1.0 - uArrive) * (0.3 + aMeta.z) * 0.5;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    vColor = mix(aInk, aInkNext, go);
    gl_PointSize = uPx * mix(aMeta.x, aMeta.y, go) / -mv.z * (1.0 - 0.3 * loose) * uArrive;
  }`;
const FRAG = /* glsl */ `
  varying vec3 vColor;
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    if (dot(q, q) > 1.0) discard;
    gl_FragColor = vec4(vColor, 1.0);
  }`;

export async function mount(el: HTMLCanvasElement): Promise<Scene | null> {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: false });
  } catch {
    return null;
  }
  renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
  const n = el.clientWidth < 240 ? 11000 : 22000;
  const drawings = await Promise.all(DRAWINGS.map((src, i) => read(src, n, i))).catch((e) => { renderer.dispose(); throw e; });
  const pos = drawings.map((d) => new THREE.BufferAttribute(d.pos, 3));
  const col = drawings.map((d) => new THREE.BufferAttribute(d.col, 3));
  const meta = drawings.map((d, i) => {
    const a = new Float32Array(n * 3), after = drawings[(i + 1) % drawings.length].size;
    for (let k = 0; k < n; k++) a.set([d.size[k], after[k], (k * 0.618034) % 1], k * 3);
    return new THREE.BufferAttribute(a, 3);
  });
  const geo = new THREE.BufferGeometry();
  const show = (i: number) => {
    const j = (i + 1) % drawings.length;
    geo.setAttribute("position", pos[i]);
    geo.setAttribute("aNext", pos[j]);
    geo.setAttribute("aInk", col[i]);
    geo.setAttribute("aInkNext", col[j]);
    geo.setAttribute("aMeta", meta[i]);
  };
  let shown = 0;
  show(0);
  const u = { uPx: { value: 1 }, uGo: { value: 0 }, uArrive: { value: 1 } };
  const mat = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: u });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  const scene = new THREE.Scene();
  scene.add(points);
  const camera = new THREE.PerspectiveCamera(20, 1, 0.1, 40);
  const at = { x: 0, y: 0 };

  return {
    frame(t, dt, look) {
      const k = 1 - Math.exp(-dt * 3.5);
      at.x += (look.x - at.x) * k;
      at.y += (look.y - at.y) * k;
      const step = Math.floor(t / STEP), i = step % drawings.length, into = t - step * STEP;
      if (i !== shown) show((shown = i));
      const move = smooth(HOLD, STEP, into);
      u.uGo.value = smooth(HOLD + MOVE * 0.18, STEP - MOVE * 0.18, into);
      u.uArrive.value = dt === 0 && t === STILL ? 1 : smooth(0, 1.8, t);
      // Never quite still: a breath either side of the standing point. The pointer
      // walks you off it.
      const turn = (i + move) * APART + Math.sin(t * 0.9) * 0.015 + at.x * 0.5, high = at.y * -0.3;
      camera.position.set(Math.sin(turn) * Math.cos(high) * FAR, Math.sin(high) * FAR, Math.cos(turn) * Math.cos(high) * FAR);
      camera.lookAt(0, 0, 0);
      renderer.render(scene, camera);
    },
    resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setPixelRatio(Math.min((devicePixelRatio || 1) * 1.5, 3));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, 0, h * (w < 240 ? 0.03 : 0.06), w, h);
      // A fleck is about as wide as the pen line it came from.
      u.uPx.value = ((h * renderer.getPixelRatio()) / (2 * Math.tan((camera.fov * Math.PI) / 360))) * 0.0066;
    },
    dispose() {
      geo.dispose();
      mat.dispose();
      renderer.dispose();
    },
  };
}
