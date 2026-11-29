// Three.js scene for the hero section cut. Imported dynamically by
// SectionCut.tsx so three never lands in the shared bundle.
import * as THREE from "three";
import { LineSegments2 } from "three/examples/jsm/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/examples/jsm/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/examples/jsm/lines/LineMaterial.js";
import { bird, crossings, figure, type Model } from "./geometry";
import { linesLeft, makeParticles } from "./particles";

const NEAR_BAND = 8;        // metres behind the cut drawn in ink, the rest in hairline
const HATCH = 0.16;         // poché hatch spacing in metres
// Three depths, three unmistakable weights: the cut, the near bay, and
// hairlines beyond that fade out with distance.
const CUT_WIDTH = 3.5;      // cut outline, CSS px
const NEAR_WIDTH = 1.6;     // near bay, CSS px
const FAR_FADE = 45;        // metres beyond the near bay over which far lines fade
const FAR_FLOOR = 0.35;     // share of the hairline alpha left at the fade's end
const TRAIL = 8;            // earlier cut positions kept as a fading wake
const TRAIL_MS = 600;       // how long a wake section takes to fade out
const TRAIL_STEP = 2.5;     // metres the cut must move before it leaves a wake
const IDLE_AFTER = 8000;    // ms without pointer movement before the model turns
const IDLE_RAMP = 2500;     // ms over which the idle turn eases up to speed
const IDLE_SPEED = 5;       // degrees of azimuth per second at full speed
// The scroll breakup: points sampled from the drawing on a fine pointer,
// fewer on touch so phones stay smooth.
const POINTS_LIVE = 26000;
const POINTS_TOUCH = 9000;
const SCATTER_SPAN = 0.7;  // share of the canvas height scrolled to scatter fully

// Named orthographic views as [azimuth, elevation] in degrees. Azimuth -90 is
// the camera on the -X side looking along +X, so the elevation is the section
// seen face on; plan at azimuth 0 keeps +X running left to right.
const PLAN = [0, 90], AXON = [-45, 30], ELEVATION = [-90, 0];

const smooth = (t: number) => t * t * (3 - 2 * t);
// Pointer height to view: plateaus hold each named view, smoothstep blends
// between. The axonometric holds across the middle 40% of the hero so the view
// stays put unless the pointer clearly moves up or down.
function viewAt(y: number): [number, number] {
  const seg = (a: number[], b: number[], t: number): [number, number] => {
    const k = smooth(Math.min(1, Math.max(0, t)));
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  };
  return y < 0.5 ? seg(PLAN, AXON, (y - 0.1) / 0.2) : seg(AXON, ELEVATION, (y - 0.7) / 0.2);
}

// Tailwind emits the theme tokens as hex; --color-line carries its alpha as
// an 8-digit hex (#2d5a271a), which THREE.Color does not read.
function token(name: string) {
  const raw = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  const hex = raw.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/i);
  if (hex) return { color: new THREE.Color(`#${hex[1]}`), alpha: hex[2] ? parseInt(hex[2], 16) / 255 : 1 };
  const rgb = raw.match(/rgba?\(([^)]+)\)/);
  if (rgb) {
    const [r, g, b, a = "1"] = rgb[1].split(",").map((s) => s.trim());
    return { color: new THREE.Color(`rgb(${r}, ${g}, ${b})`), alpha: parseFloat(a) };
  }
  return { color: new THREE.Color(raw || "#000"), alpha: 1 };
}

// Hairlines whose alpha falls off with distance past `edge.value` along X.
function fadingMat(t: { color: THREE.Color; alpha: number }, clip: THREE.Plane[], edge: { value: number }) {
  const m = lineMat(t, clip);
  m.transparent = true;
  m.onBeforeCompile = (shader) => {
    shader.uniforms.uEdge = edge;
    shader.vertexShader = shader.vertexShader
      .replace("#include <common>", "#include <common>\nvarying float vX;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvX = (modelMatrix * vec4(position, 1.0)).x;");
    shader.fragmentShader = shader.fragmentShader
      .replace("#include <common>", `#include <common>\nvarying float vX;\nuniform float uEdge;`)
      .replace("#include <opaque_fragment>", `#include <opaque_fragment>\ngl_FragColor.a *= mix(1.0, ${FAR_FLOOR.toFixed(2)}, clamp((vX - uEdge) / ${FAR_FADE.toFixed(1)}, 0.0, 1.0));`);
  };
  return m;
}

function lineMat(t: { color: THREE.Color; alpha: number }, clip: THREE.Plane[]) {
  return new THREE.LineBasicMaterial({
    color: t.color, opacity: t.alpha, transparent: t.alpha < 1,
    depthTest: false, depthWrite: false, clippingPlanes: clip,
  });
}

// live: pointer drives the cut, render loop runs while the hero is visible.
// reduced: fixed axonometric; the cut still follows the pointer, rendered on demand.
// static: one axonometric frame, re-rendered only on resize.
export type Mode = "live" | "reduced" | "static";

export interface Readout { cut: HTMLElement; view: HTMLElement }

// One renderer per canvas, kept across compositions and modes. A renderer
// holds per context state (programs, placeholder textures, framebuffers)
// that its dispose() does not free, so a renderer per mount leaked all of it
// into the shared context on every switch until the browser gave up.
const renderers = new WeakMap<HTMLCanvasElement, THREE.WebGLRenderer>();

// Frees the canvas's renderer and its context, once the canvas is done.
export function release(canvas: HTMLCanvasElement) {
  const r = renderers.get(canvas);
  if (!r) return;
  renderers.delete(canvas);
  r.dispose();
  try { r.forceContextLoss(); } catch { /* already lost */ }
}

// scatter: the drawing comes apart into points as the hero scrolls away.
// The caller leaves it off under reduced motion.
export function mount(canvas: HTMLCanvasElement, host: HTMLElement, mode: Mode, readout: Readout, m: Model, onLost: () => void, scatter = false) {
  let shared = renderers.get(canvas);
  if (!shared) {
    try {
      shared = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    } catch {
      return null;
    }
    shared.localClippingEnabled = true;
    renderers.set(canvas, shared);
  }
  const renderer = shared;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  // Everything this mount allocates on the GPU, disposed on teardown while
  // the renderer is still alive so their programs are released with them.
  const materials: THREE.Material[] = [];
  const own = <T extends THREE.Material>(mat: T) => { materials.push(mat); return mat; };

  const ink = token("--color-ink");
  const cut = token("--color-terracotta");

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(m.lines, 3));
  const siteGeo = new THREE.BufferGeometry();
  siteGeo.setAttribute("position", new THREE.Float32BufferAttribute(m.site, 3));

  // Clipping planes keep the positive side: x >= cut, and so on.
  const keepBehind = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);
  const nearEnd = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0);
  const farStart = new THREE.Plane(new THREE.Vector3(1, 0, 0), 0);

  const scene = new THREE.Scene();
  // The line drawing, kept apart from the points so the breakup can fade it as one.
  const drawing = new THREE.Group();
  scene.add(drawing);
  const farEdge = { value: 0 };
  // Structure beyond the near bay: thin ink, fading with distance, always
  // stronger than the ground drawing beside it.
  const far = new THREE.LineSegments(geo, own(fadingMat({ color: ink.color, alpha: 0.45 }, [farStart], farEdge)));
  const nearMat = own(new LineMaterial({ color: ink.color, linewidth: NEAR_WIDTH, depthTest: false, clippingPlanes: [keepBehind, nearEnd] }));
  const nearGeo = new LineSegmentsGeometry();
  nearGeo.setPositions(m.lines);
  const near = new LineSegments2(nearGeo, nearMat);
  near.frustumCulled = false;
  // Ground lines (contours and survey marks): mid weight between the
  // structure's ink and the hairlines, fading with distance like the far.
  const site = new THREE.LineSegments(siteGeo, own(fadingMat({ color: ink.color, alpha: 0.22 }, [keepBehind], farEdge)));
  const hatchGeo = new THREE.BufferGeometry();
  const hatch = new THREE.LineSegments(hatchGeo, own(lineMat({ color: cut.color, alpha: 0.35 }, [])));
  // Cut buffers are allocated once and rewritten in place as the pointer
  // moves; they only grow (by doubling, disposing the old GPU buffers) when a
  // cut needs more room than they have.
  const outlineGeo = new LineSegmentsGeometry();
  const outlineMat = own(new LineMaterial({ color: cut.color, linewidth: CUT_WIDTH, transparent: true, depthTest: false }));
  const outline = new LineSegments2(outlineGeo, outlineMat);
  site.renderOrder = 0; far.renderOrder = 1; near.renderOrder = 2; hatch.renderOrder = 3; outline.renderOrder = 4;
  drawing.add(site, far, near, hatch, outline);

  // People share the building's near and far materials and cutting planes,
  // so the cut reveals them exactly as it reveals the structure. Walkers and
  // birds only exist in live mode; the other modes show the standing figures
  // alone, since everything else in the drawing is still.
  const walkers = mode === "live" ? m.people?.walkers ?? [] : [];
  const birds = mode === "live" ? m.birds ?? [] : [];
  const standing = m.people?.standing ?? [];
  // The secondary system: thin ink in the near bay, fainter beyond.
  const detailGeo = new THREE.BufferGeometry();
  detailGeo.setAttribute("position", new THREE.Float32BufferAttribute(m.detail ?? [], 3));
  const detailNear = new THREE.LineSegments(detailGeo, own(lineMat({ color: ink.color, alpha: 0.6 }, [keepBehind, nearEnd])));
  const detailFar = new THREE.LineSegments(detailGeo, own(fadingMat({ color: ink.color, alpha: 0.2 }, [farStart], farEdge)));
  detailNear.frustumCulled = detailFar.frustumCulled = false;
  detailNear.renderOrder = 2; detailFar.renderOrder = 1;
  drawing.add(detailNear, detailFar);

  const peopleGeo = new THREE.BufferGeometry();
  const peopleBuf = new Float32Array(((walkers.length + standing.length) * 8 + birds.length * 2) * 6);
  peopleGeo.setAttribute("position", new THREE.BufferAttribute(peopleBuf, 3));
  const peopleNear = new LineSegments2(new LineSegmentsGeometry(), nearMat);
  const peopleFar = new THREE.LineSegments(peopleGeo, far.material);
  peopleNear.frustumCulled = peopleFar.frustumCulled = false;
  peopleNear.renderOrder = 2; peopleFar.renderOrder = 1;
  drawing.add(peopleNear, peopleFar);
  const figs: number[] = [];
  function placePeople(t: number) {
    figs.length = 0;
    for (const w of walkers) figure(figs, w(t));
    for (const s of standing) figure(figs, s);
    for (const b of birds) bird(figs, b(t));
    peopleBuf.set(figs);
    (peopleGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
    fillSegs(peopleNear, figs);
  }

  const bx = m.bounds;
  const center = new THREE.Vector3(
    (bx.min[0] + bx.max[0]) / 2, (bx.min[1] + bx.max[1]) / 2, (bx.min[2] + bx.max[2]) / 2,
  );
  const radius = new THREE.Vector3(...bx.max).sub(new THREE.Vector3(...bx.min)).length() / 2;
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, radius * 8);

  let hatchCap = 0;
  hatch.frustumCulled = false;
  outline.frustumCulled = false;
  function writeHatch(pts: number[]) {
    const n = pts.length / 3;
    if (n > hatchCap) {
      hatchCap = Math.max(n, hatchCap * 2, 1024);
      hatchGeo.dispose();
      hatchGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(hatchCap * 3), 3));
    }
    const attr = hatchGeo.getAttribute("position") as THREE.BufferAttribute;
    (attr.array as Float32Array).set(pts);
    attr.needsUpdate = true;
    hatchGeo.setDrawRange(0, n);
  }
  // Write heavy-line segments into a LineSegments2 in place; its buffer only
  // grows (by doubling, disposing the old one) when it runs out of room.
  const caps = new WeakMap<LineSegments2, number>();
  function fillSegs(obj: LineSegments2, segs: number[]) {
    const n = segs.length / 6;
    const cap = caps.get(obj) ?? 0;
    // A fresh geometry has no instance buffer yet, so allocate on first use
    // even when there is nothing to draw.
    if (n > cap || cap === 0) {
      const next = Math.max(n, cap * 2, 256);
      caps.set(obj, next);
      obj.geometry.dispose();
      const g = new LineSegmentsGeometry();
      g.setPositions(new Float32Array(next * 6));
      obj.geometry = g;
    }
    const g = obj.geometry as LineSegmentsGeometry;
    // setPositions lays each segment out as start xyz then end xyz, the same
    // order the cut writes, in one interleaved buffer.
    const data = (g.getAttribute("instanceStart") as THREE.InterleavedBufferAttribute).data;
    (data.array as Float32Array).set(segs);
    data.needsUpdate = true;
    g.instanceCount = n;
  }

  // The wake: earlier cut sections that fade out over TRAIL_MS, live mode only.
  const trail = mode === "live" ? Array.from({ length: TRAIL }, () => {
    const mat = own(new LineMaterial({ color: cut.color, linewidth: 1, transparent: true, depthTest: false, opacity: 0 }));
    const obj = new LineSegments2(new LineSegmentsGeometry(), mat);
    obj.frustumCulled = false;
    obj.renderOrder = 3.5;
    obj.visible = false;
    drawing.add(obj);
    return { obj, mat, born: -Infinity };
  }) : [];
  let trailAt = NaN, trailNext = 0;
  function leaveWake(x: number, segs: number[]) {
    if (!trail.length || Math.abs(x - trailAt) < TRAIL_STEP) return;
    trailAt = x;
    const slot = trail[trailNext];
    trailNext = (trailNext + 1) % TRAIL;
    fillSegs(slot.obj, segs);
    slot.born = performance.now();
  }
  function fadeWake(now: number) {
    for (const t of trail) {
      const k = 1 - (now - t.born) / TRAIL_MS;
      t.obj.visible = k > 0;
      t.mat.opacity = Math.max(0, k) * 0.55 * left;
    }
  }

  // The breakup. Every line material keeps its own opacity and is scaled by
  // how much of the drawing is left; the wake already scales its own.
  const particles = scatter ? makeParticles(m, mode === "live" ? POINTS_LIVE : POINTS_TOUCH, ink.color, cut.color, NEAR_BAND) : null;
  if (particles) scene.add(particles.points);
  const wakeMats = new Set<THREE.Material>(trail.map((t) => t.mat));
  const fadeable = scatter ? materials.filter((mt) => !wakeMats.has(mt)).map((mt) => ({ mt, base: mt.opacity })) : [];
  for (const { mt } of fadeable) mt.transparent = true;
  let left = 1, progress = 0, target = 0, settling = false;
  // 0 while the canvas sits where it loads, 1 once SCATTER_SPAN of it has
  // scrolled past. A canvas that loads low on the page (phones, where the
  // drawing sits under the text) starts once its top reaches a quarter of
  // the way down the viewport.
  function scrollTarget() {
    const r = canvas.getBoundingClientRect();
    if (!r.height) return 0;
    const start = Math.min(r.top + window.scrollY, window.innerHeight * 0.25);
    // A short canvas (the phone's drawing is 85vw tall) still gets a
    // scroll long enough to watch.
    const span = Math.max(r.height, window.innerHeight * 0.6) * SCATTER_SPAN;
    return Math.min(1, Math.max(0, (start - r.top) / span));
  }
  function setLeft(k: number) {
    if (k === left) return;
    left = k;
    for (const { mt, base } of fadeable) mt.opacity = base * k;
    drawing.visible = k > 0.001;
  }

  let station = NaN;
  function setCut(x: number) {
    if (Math.abs(x - station) < 1e-4) return;
    station = x;
    keepBehind.constant = -x;
    nearEnd.constant = x + NEAR_BAND;
    farStart.constant = -(x + NEAR_BAND);
    farEdge.value = x + NEAR_BAND;

    const rects: number[] = [];
    const hatchPts: number[] = [];
    for (const p of m.solids) {
      const zs = crossings(p.poly, x);
      for (let i = 0; i + 1 < zs.length; i += 2) sectionOf(x, p.y0, p.y1, zs[i], zs[i + 1], rects, hatchPts);
    }
    if (m.ground) {
      // The ground in section: its profile, and earth hatched down to the
      // datum at a coarser spacing than the structure's poché.
      const { h, z0, z1, water } = m.ground;
      const STEP = 0.5, EARTH = 0.9;
      // Hatch this section's earth to 2 m below its own lowest point, so a
      // deep drop elsewhere on the site does not bury every section.
      let low = Infinity;
      for (let z = z0; z <= z1 + 1e-6; z += STEP) low = Math.min(low, h(x, z));
      const base = Math.floor(low) - 2;
      let zp = z0, yp = h(x, z0);
      rects.push(x, base, z0, x, yp, z0);
      for (let z = z0 + STEP; z <= z1 + 1e-6; z += STEP) {
        const y = h(x, z);
        rects.push(x, yp, zp, x, y, z);
        // Standing water: its surface drawn light across the strip.
        const wy = water ? water(x, z - STEP / 2) : NaN;
        if (wy > Math.min(y, yp)) hatchPts.push(x, wy, zp, x, wy, z);
        // Lines y = z + c through this strip, clipped to base and profile.
        const cLo = base - z, cHi = Math.max(yp, y) - zp;
        for (let c = Math.ceil(cLo / EARTH) * EARTH; c <= cHi; c += EARTH) {
          // Keep the part of the line below the profile, which is linear
          // across the strip: (1 - k) z <= q.
          let za = Math.max(zp, base - c), zb = z;
          const k = (y - yp) / (z - zp), q = yp - k * zp - c;
          if (Math.abs(1 - k) < 1e-6) { if (q < 0) continue; }
          else if (1 - k > 0) zb = Math.min(zb, q / (1 - k));
          else za = Math.max(za, q / (1 - k));
          if (zb - za > 1e-3) hatchPts.push(x, za + c, za, x, zb + c, zb);
        }
        zp = z; yp = y;
      }
      rects.push(x, yp, zp, x, base, zp, x, base, zp, x, base, z0);
    }
    fillSegs(outline, rects);
    writeHatch(hatchPts);
    leaveWake(x, rects);
  }

  function aim(azDeg: number, elDeg: number) {
    const az = THREE.MathUtils.degToRad(azDeg), el = THREE.MathUtils.degToRad(elDeg);
    const d = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
    camera.up.set(-Math.sin(el) * Math.sin(az), Math.cos(el), -Math.sin(el) * Math.cos(az));
    camera.position.copy(center).addScaledVector(d, radius * 4);
    camera.lookAt(center);
  }

  function resize() {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    const aspect = w / h;
    const half = radius * 1.05;
    // Wide canvases put the model right of centre, clear of the hero text.
    const c = aspect > 1.3 ? 0.72 : 0.5;
    const width = 2 * half * aspect;
    camera.left = -c * width; camera.right = (1 - c) * width;
    camera.top = half; camera.bottom = -half;
    camera.updateProjectionMatrix();
    outlineMat.resolution.set(w, h);
    nearMat.resolution.set(w, h);
    for (const t of trail) t.mat.resolution.set(w, h);
    particles?.resize(renderer.getPixelRatio());
  }

  function render() { renderer.render(scene, camera); }

  // Pointer X across the hero sweeps the cut from just before the building to
  // just short of its far end, so some of the model always remains.
  const cutMin = bx.min[0] - 0.5, cutMax = bx.max[0] - 1;
  let pointer: { x: number; y: number } | null = null;
  let client: { x: number; y: number } | null = null;   // null once the pointer leaves
  let lastMove = performance.now();
  const onMove = (e: PointerEvent) => {
    if (e.pointerType === "touch") return;
    const r = host.getBoundingClientRect();
    pointer = { x: (e.clientX - r.left) / r.width, y: (e.clientY - r.top) / r.height };
    client = { x: e.clientX, y: e.clientY };
    lastMove = performance.now();
    if (mode === "reduced") request();
  };
  const onLeave = () => { client = null; if (mode === "reduced") request(); };

  // The station whose section sits under the cursor: project the model's X
  // axis (through its centre) to the canvas and find where the cursor falls
  // along it, clamped to the model's ends. Seen end on (the elevation) the
  // axis collapses to a point and no station is under the cursor, so the
  // mapping blends to the cursor's share of the canvas width instead.
  const axisA = new THREE.Vector3(), axisB = new THREE.Vector3();
  function stationUnder(cx: number, cy: number, share: number) {
    const r = canvas.getBoundingClientRect();
    const toPx = (v: THREE.Vector3) => v.project(camera).set((v.x + 1) / 2 * r.width, (1 - v.y) / 2 * r.height, 0);
    toPx(axisA.set(bx.min[0], center.y, center.z));
    toPx(axisB.set(bx.max[0], center.y, center.z));
    const ux = axisB.x - axisA.x, uy = axisB.y - axisA.y, len2 = ux * ux + uy * uy;
    const px = cx - r.left, py = cy - r.top;
    const along = len2 > 1 ? ((px - axisA.x) * ux + (py - axisA.y) * uy) / len2 : 0;
    const projected = bx.min[0] + along * (bx.max[0] - bx.min[0]);
    const fallback = cutMin + Math.min(1, Math.max(0, share)) * (cutMax - cutMin);
    const k = Math.min(1, Math.max(0, (Math.sqrt(len2) - 40) / 120));
    return Math.min(cutMax, Math.max(cutMin, projected * k + fallback * (1 - k)));
  }

  // Camera state in degrees. Live mode eases toward the pointer's view and
  // adds an idle orbit; the other modes hold the axonometric.
  let az = AXON[0], el = AXON[1], orbit = 0, last = performance.now();

  function frame() {
    const now = performance.now();
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;

    if (mode === "live") {
      const [tAz, tEl] = pointer ? viewAt(pointer.y) : [AXON[0], AXON[1]];
      const k = 1 - Math.exp(-8 * dt);
      az += (tAz - az) * k;
      el += (tEl - el) * k;
      const idle = now - lastMove - IDLE_AFTER;
      if (idle > 0) orbit += IDLE_SPEED * smooth(Math.min(1, idle / IDLE_RAMP)) * dt;
      else {
        orbit = ((((orbit + 180) % 360) + 360) % 360) - 180; // unwind the short way
        orbit *= Math.exp(-3 * dt);
      }
    }
    aim(az + orbit, el);
    // The camera is placed first so the cursor is projected against this frame.
    // Once the pointer leaves the hero the cut stays where it was left.
    if (pointer && client) setCut(stationUnder(client.x, client.y, pointer.x));
    else if (!pointer) setCut(m.featured);
    if (particles) {
      // Ease toward the scroll position so a flick reads as a gust, not a jump.
      progress += (target - progress) * (1 - Math.exp(-10 * dt));
      if (Math.abs(target - progress) < 1e-3) progress = target;
      settling = progress !== target;
      particles.update(progress, mode === "live" ? now / 1000 : 0, station);
      setLeft(linesLeft(progress));
    }
    fadeWake(now);
    if (walkers.length || birds.length) placePeople(now / 1000);
    render();
    report();
  }

  // Readout, derived from the scene as rendered this frame. The DOM is only
  // written when a formatted string changes.
  const shown = { cut: "", view: "" };
  const write = (k: keyof Readout, v: string) => { if (shown[k] !== v) readout[k].textContent = shown[k] = v; };
  const f = (n: number, d: number) => (n < 0 ? "-" : "+") + Math.abs(n).toFixed(d);
  const offset = new THREE.Vector3();

  function report() {
    write("cut", `x ${f(station, 2)} m`);
    offset.copy(camera.position).sub(center).normalize();
    const cAz = THREE.MathUtils.radToDeg(Math.atan2(offset.x, offset.z));
    const cEl = THREE.MathUtils.radToDeg(Math.asin(offset.y));
    write("view", `az ${f(cAz, 1)}\u00b0  el ${f(cEl, 1)}\u00b0`);
  }

  // Loop control: live mode runs continuously while visible; the other modes
  // only render on request.
  let raf = 0, visible = true, lost = false;
  const running = () => mode === "live" && visible && !lost && document.visibilityState === "visible";
  // A breakup still easing toward the scroll position keeps the loop going
  // in every mode until it settles.
  function tick() { raf = 0; if (lost) return; frame(); if (running() || settling) raf = requestAnimationFrame(tick); }
  function request() { if (!raf && !lost) raf = requestAnimationFrame(tick); }

  // A lost context: stop drawing at once and hand back to the component,
  // which starts over on a fresh canvas rather than leave the hero blank.
  const onContextLost = (e: Event) => {
    e.preventDefault();
    lost = true;
    cancelAnimationFrame(raf); raf = 0;
    onLost();
  };
  canvas.addEventListener("webglcontextlost", onContextLost);

  // intersectionRatio, not isIntersecting: when the hero only touches the
  // viewport edge it counts as intersecting and the loop would keep running.
  const io = new IntersectionObserver(([e]) => {
    visible = e.intersectionRatio > 0;
    if (running()) request();
  }, { threshold: [0, 0.001] });
  const onVis = () => { if (running()) request(); };
  // A resize (a phone turning, the hero's height changing) moves where the
  // breakup starts and ends, so the scroll progress is read again.
  const ro = new ResizeObserver(() => { resize(); if (particles) target = scrollTarget(); request(); });
  io.observe(host);
  ro.observe(canvas);
  document.addEventListener("visibilitychange", onVis);
  const onScroll = () => {
    const next = scrollTarget();
    if (next !== target) { target = next; request(); }
  };
  if (particles) {
    window.addEventListener("scroll", onScroll, { passive: true });
    // The start point also depends on the viewport height, which can change
    // without the canvas resizing (a phone's URL bar collapsing).
    window.addEventListener("resize", onScroll, { passive: true });
    // A page that loads already scrolled starts already scattered.
    progress = target = scrollTarget();
  }
  if (mode !== "static") {
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
  }

  placePeople(0);
  resize();
  request();

  return () => {
    lost = true;
    cancelAnimationFrame(raf); raf = 0;
    io.disconnect(); ro.disconnect();
    document.removeEventListener("visibilitychange", onVis);
    canvas.removeEventListener("webglcontextlost", onContextLost);
    host.removeEventListener("pointermove", onMove);
    host.removeEventListener("pointerleave", onLeave);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    particles?.dispose();
    geo.dispose(); siteGeo.dispose(); hatchGeo.dispose(); outline.geometry.dispose(); peopleGeo.dispose(); detailGeo.dispose();
    nearGeo.dispose(); peopleNear.geometry.dispose();
    for (const t of trail) t.obj.geometry.dispose();
    for (const mat of materials) mat.dispose();
    scene.clear();
  };
}

// One interval of a prism's section: a rectangle in YZ on the plane x = cut,
// pushed as four outline segments plus a 45 degree hatch clipped to it.
function sectionOf(x: number, y0: number, y1: number, z0: number, z1: number, rects: number[], hatch: number[]) {
  rects.push(
    x, y0, z0, x, y0, z1, x, y0, z1, x, y1, z1,
    x, y1, z1, x, y1, z0, x, y1, z0, x, y0, z0,
  );
  // Lines y - z = c for c spanning the rectangle, clipped to its edges.
  const cMin = y0 - z1, cMax = y1 - z0;
  for (let c = Math.ceil(cMin / HATCH) * HATCH; c <= cMax; c += HATCH) {
    const za = Math.max(z0, y0 - c), zb = Math.min(z1, y1 - c);
    if (zb - za < 1e-6) continue;
    hatch.push(x, za + c, za, x, zb + c, zb);
  }
}
