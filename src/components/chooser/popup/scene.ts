// The Portfolio tile's model: a green cloth book that opens and stands a small
// vaulted hall up off its pages, over the plan it is drawn from. All of it is
// paper: flat cut layers, folded trees, curled vaults. Loaded on demand.
import * as THREE from "three";

const PAGE = 1.72;        // one page, across
const DEEP = 2.3;         // and front to back
const BOARD = 0.05;       // cover board
const SPRING = 0.62;      // where the arches start to curve
const BAY = 0.72;         // arch to arch
const ARCH = 0.27;        // arch radius
const BACK = -0.62, FRONT = 0.02; // the hall's two walls, front to back

const PAPER = 0xfffcf3, CREAM = 0xefe6d2, CLOTH = "#2c4629", FOIL = "#d4a96a", INK = "#2c3e50";

// The open page's surface: it dives into the gutter and thins to the edge.
const rise = (x: number) => 0.03 + 0.12 * (1 - Math.exp(-Math.abs(x) * 9)) - 0.035 * (x / PAGE) ** 2;
const ease = (t: number) => 1 - Math.pow(1 - t, 3);
const inOut = (t: number) => t * t * (3 - 2 * t);
// Paper springs a little past upright and settles.
const settle = (t: number) => (t >= 1 ? 1 : 1 - Math.exp(-6 * t) * Math.cos(7.5 * t));
const span = (t: number, a: number, b: number) => Math.min(1, Math.max(0, (t - a) / (b - a)));

function canvas(w: number, h: number) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")!] as const;
}
function texture(c: HTMLCanvasElement) {
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// The plan the hall is raised from, drawn at the same scale and in the same
// place as the model: columns cut black, vaults dashed corner to corner.
function planTexture() {
  const K = 440;
  const [c, g] = canvas(PAGE * 2 * K, DEEP * K);
  g.fillStyle = "#fbf7ec";
  g.fillRect(0, 0, c.width, c.height);
  g.setTransform(K, 0, 0, K, c.width / 2, c.height / 2);
  const line = (w: number, a: number, dash: number[], ...p: number[]) => {
    g.lineWidth = w; g.globalAlpha = a; g.setLineDash(dash); g.beginPath();
    for (let i = 0; i < p.length; i += 4) { g.moveTo(p[i], p[i + 1]); g.lineTo(p[i + 2], p[i + 3]); }
    g.stroke(); g.setLineDash([]); g.globalAlpha = 1;
  };
  g.strokeStyle = g.fillStyle = INK;
  // Sheet border and the setting-out grid.
  g.lineWidth = 0.008; g.globalAlpha = 0.4; g.strokeRect(-PAGE + 0.09, -DEEP / 2 + 0.09, PAGE * 2 - 0.18, DEEP - 0.18); g.globalAlpha = 1;
  const xs = [-1.5, -0.5, 0.5, 1.5].map((k) => k * BAY), zs = [BACK, FRONT, FRONT + 0.52];
  for (const x of xs) line(0.005, 0.5, [0.05, 0.02, 0.01, 0.02], x, -0.98, x, 0.96);
  for (const z of zs) line(0.005, 0.5, [0.05, 0.02, 0.01, 0.02], -1.5, z, 1.5, z);
  for (const x of xs) { g.lineWidth = 0.007; g.beginPath(); g.arc(x, 1.0, 0.045, 0, 7); g.stroke(); }
  // Vaults, dashed; columns, solid.
  for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++)
    line(0.007, 0.65, [0.03, 0.022], xs[i], zs[j], xs[i + 1], zs[j + 1], xs[i + 1], zs[j], xs[i], zs[j + 1]);
  for (const x of xs) for (const z of zs) g.fillRect(x - 0.055, z - 0.055, 0.11, 0.11);
  // Steps, and the trees as rings.
  for (let i = 0; i < 5; i++) line(0.006, 0.7, [], -0.36, FRONT + 0.6 + i * 0.05, 0.36, FRONT + 0.6 + i * 0.05);
  g.strokeStyle = "#2d5a27";
  for (const [x, z] of TREES) for (const r of [0.15, 0.09]) { g.lineWidth = 0.008; g.globalAlpha = 0.6; g.beginPath(); g.arc(x, z, r, 0, 7); g.stroke(); }
  // The section line.
  g.strokeStyle = "#a65f1c";
  line(0.012, 0.9, [0.09, 0.03, 0.02, 0.03], -1.55, -0.3, 1.55, -0.3);
  return texture(c);
}

function coverTexture(signature: HTMLImageElement | null) {
  const K = 300, w = PAGE * K, h = DEEP * K;
  const [c, g] = canvas(w, h);
  g.fillStyle = CLOTH;
  g.fillRect(0, 0, w, h);
  g.globalAlpha = 0.05;
  for (let i = 0; i < h; i += 3) { g.fillStyle = i % 2 ? "#fff" : "#000"; g.fillRect(0, i, w, 1); }
  g.globalAlpha = 1;
  g.strokeStyle = FOIL;
  g.lineWidth = 5; g.strokeRect(38, 38, w - 76, h - 76);
  g.lineWidth = 1.5; g.strokeRect(50, 50, w - 100, h - 100);
  if (signature) {
    const sw = w * 0.6, sh = (sw * signature.height) / signature.width;
    const [s, sg] = canvas(sw, sh);
    sg.drawImage(signature, 0, 0, sw, sh);
    sg.globalCompositeOperation = "source-in";
    sg.fillStyle = FOIL;
    sg.fillRect(0, 0, sw, sh);
    g.drawImage(s, (w - sw) / 2, h * 0.4 - sh / 2);
  }
  return texture(c);
}

// Cypress positions on the spread, x and z.
const TREES: [number, number, number][] = [[-1.42, -0.42, 1.12], [1.42, -0.5, 1.2], [-1.36, 0.42, 0.78], [1.4, 0.36, 0.86], [1.12, 0.84, 0.52]];

export interface PopUp {
  // t is seconds since the book was put down; look is the pointer, -1 to 1.
  frame(t: number, dt: number, look: { x: number; y: number }, lifted: boolean): void;
  resize(): void;
  dispose(): void;
}
export const DONE = 4.6; // seconds until the hall is standing

export function mount(el: HTMLCanvasElement, signature: HTMLImageElement | null): PopUp | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(27, 1, 0.1, 40);

  scene.add(new THREE.HemisphereLight(0xf4f8ff, 0xe2d3b2, 2.0));
  const sun = new THREE.DirectionalLight(0xffedcc, 2.5);
  sun.position.set(-3.2, 4.6, 3.4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.radius = 3.5;
  sun.shadow.bias = -0.0022;
  sun.shadow.normalBias = 0.03;
  Object.assign(sun.shadow.camera, { left: -2.6, right: 2.6, top: 2.6, bottom: -2.6, near: 1, far: 12 });
  scene.add(sun);

  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const mat = (color: THREE.ColorRepresentation, more: THREE.MeshStandardMaterialParameters = {}) =>
    keep(new THREE.MeshStandardMaterial({ color, roughness: 0.92, side: THREE.DoubleSide, ...more }));
  const add = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, cast = true) => {
    const mesh = new THREE.Mesh(keep(geo), m);
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    to.add(mesh);
    return mesh;
  };

  const paper = mat(PAPER), cream = mat(CREAM), shade = mat(0xeee3c9), cloth = mat(CLOTH), foil = mat(0xe3b062, { roughness: 0.5 });
  const greens = [mat(0x3f6b3c), mat(0x5a8a52), mat(0x2f5533)];

  const floor = add(scene, new THREE.PlaneGeometry(9, 9), keep(new THREE.ShadowMaterial({ opacity: 0.24, color: 0x1a2a1a })), false);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -BOARD;

  // The two halves of the open book. The left one starts folded over the right.
  const book = new THREE.Group();
  scene.add(book);
  const plan = keep(planTexture()), cover = keep(coverTexture(signature));
  const printed = mat(0xffffff, { map: plan });
  const half = (side: 1 | -1) => {
    const g = new THREE.Group();
    book.add(g);
    const board = add(g, new THREE.BoxGeometry(PAGE + 0.07, BOARD, DEEP + 0.14), cloth);
    board.position.set(side * (PAGE + 0.07) / 2, -BOARD / 2, 0);
    if (side < 0) {
      const face = add(g, new THREE.PlaneGeometry(PAGE + 0.07, DEEP + 0.14), mat(0xffffff, { map: cover }), false);
      face.rotation.set(Math.PI / 2, 0, Math.PI);
      face.rotation.order = "XYZ";
      face.position.set(-(PAGE + 0.07) / 2, -BOARD - 0.002, 0);
    }
    // The block of pages under the open one, and the printed page itself.
    const outline = new THREE.Shape();
    outline.moveTo(0, 0);
    const N = 26;
    for (let i = 0; i <= N; i++) outline.lineTo((side * PAGE * i) / N, rise((PAGE * i) / N));
    outline.lineTo(side * PAGE, 0);
    const block = add(g, new THREE.ExtrudeGeometry(outline, { depth: DEEP, bevelEnabled: false }), cream);
    block.position.z = -DEEP / 2;
    const top = new THREE.PlaneGeometry(PAGE, DEEP, N, 1);
    const p = top.attributes.position, uv = top.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      const x = side * (p.getX(i) + PAGE / 2) , z = -p.getY(i);
      p.setXYZ(i, x, rise(x) + 0.003, z);
      uv.setXY(i, 0.5 + x / (2 * PAGE), 0.5 - z / DEEP);
    }
    top.computeVertexNormals();
    // Both halves' normals must point up; the left one is wound the other way.
    const n = top.attributes.normal;
    for (let i = 0; i < n.count; i++) if (n.getY(i) < 0) n.setXYZ(i, -n.getX(i), -n.getY(i), -n.getZ(i));
    if (side < 0) top.setIndex([...top.index!.array].reverse());
    add(g, top, printed, false);
    return g;
  };
  half(1);
  const left = half(-1);

  // Everything that stands up: hinged at its foot, folded flat to start.
  type Leaf = { pivot: THREE.Group; at: number; z: number; spread: number };
  const leaves: Leaf[] = [];
  const stand = (z: number, at: number, spread: number, y = 0.115) => {
    const pivot = new THREE.Group();
    pivot.position.set(0, y, z);
    book.add(pivot);
    leaves.push({ pivot, at, z, spread });
    return pivot;
  };
  const cut = (to: THREE.Object3D, shape: THREE.Shape, m: THREE.Material, z = 0) => {
    const mesh = add(to, new THREE.ExtrudeGeometry(shape, { depth: 0.022, bevelEnabled: false, curveSegments: 28 }), m);
    mesh.position.z = z - 0.011;
    return mesh;
  };

  // Hills and a foil sun, at the back.
  const far = stand(-0.96, 0.0, -0.16);
  const hills = (seed: number, h: number) => {
    const s = new THREE.Shape();
    s.moveTo(-1.6, 0);
    for (let i = 0; i <= 40; i++) {
      const x = -1.6 + i * 0.08;
      s.lineTo(x, h * (0.62 + 0.3 * Math.sin(x * 1.5 + seed) + 0.12 * Math.sin(x * 4.1 + seed * 2)) * Math.min(1, (1.62 - Math.abs(x)) * 2.6));
    }
    s.lineTo(1.6, 0);
    return s;
  };
  const disc = new THREE.Shape();
  disc.absarc(0, 0, 0.36, 0, Math.PI * 2);
  const sunDisc = cut(far, disc, foil, -0.05);
  sunDisc.position.x = 0.62;
  cut(far, hills(0.4, 0.98), mat(0xc4d3bd), 0);
  cut(far, hills(2.6, 0.62), mat(0xa3bb9c), 0.05);

  // An arcade: a wall of three arches under a stepped top.
  const arcade = (top: number, crown: number) => {
    const w = 1.5 * BAY + 0.13;
    const s = new THREE.Shape();
    s.moveTo(-w, 0); s.lineTo(-w, top); s.lineTo(-0.5 * BAY, top); s.lineTo(-0.5 * BAY, top + crown * 0.35);
    s.lineTo(0, top + crown); s.lineTo(0.5 * BAY, top + crown * 0.35); s.lineTo(0.5 * BAY, top); s.lineTo(w, top); s.lineTo(w, 0);
    for (const k of [1, 0, -1]) {
      // Open to the floor, so the wall reads as four piers.
      const x = k * BAY;
      s.lineTo(x + ARCH, 0); s.lineTo(x + ARCH, SPRING);
      s.absarc(x, SPRING, ARCH, 0, Math.PI, false);
      s.lineTo(x - ARCH, 0);
    }
    s.closePath();
    return s;
  };
  const ring = (r0: number, r1: number) => {
    const s = new THREE.Shape();
    s.absarc(0, 0, r1, 0, Math.PI, false);
    s.absarc(0, 0, r0, Math.PI, 0, true);
    s.closePath();
    return s;
  };
  const wall = (z: number, at: number, spread: number, m: THREE.Material, top: number, crown: number) => {
    const g = stand(z, at, spread);
    cut(g, arcade(top, crown), m);
    for (const k of [-1, 0, 1]) {
      const r = cut(g, ring(ARCH, ARCH + 0.035), foil, 0.016);
      r.position.x = k * BAY; r.position.y = SPRING;
    }
    // Capitals.
    for (const k of [-1.5, -0.5, 0.5, 1.5]) add(g, new THREE.BoxGeometry(BAY - ARCH * 2 + 0.05, 0.035, 0.07), paper).position.set(k * BAY, SPRING - 0.02, 0);
    return g;
  };
  wall(BACK, 0.5, -0.05, shade, 1.08, 0.42);
  const front = wall(FRONT, 1.0, 0.05, paper, 1.02, 0.3);
  const eye = new THREE.Shape();
  eye.absarc(0, 1.1, 0.06, 0, Math.PI * 2);
  cut(front, eye, cloth, 0.014);

  // Curled sheets between the two walls: the vaults, seen through the arches.
  const vaults = new THREE.Group();
  book.add(vaults);
  vaults.position.set(0, 0.115 + SPRING, (BACK + FRONT) / 2);
  const length = FRONT - BACK;
  for (const k of [-1, 0, 1]) {
    const v = add(vaults, new THREE.CylinderGeometry(ARCH + 0.03, ARCH + 0.03, length, 26, 1, true, -Math.PI / 2, Math.PI), k ? cream : paper);
    v.rotation.x = -Math.PI / 2;
    v.position.x = k * BAY;
  }

  // A low screen of columns in front, half the height, so the hall shows over it.
  const porch = stand(FRONT + 0.52, 1.5, 0.16);
  for (const k of [-1.5, -0.5, 0.5, 1.5]) {
    const h = k === 1.5 ? 0.26 : k === -1.5 ? 0.52 : 0.44;
    add(porch, new THREE.CylinderGeometry(0.052, 0.06, h, 18), paper).position.set(k * BAY, h / 2, 0);
    add(porch, new THREE.BoxGeometry(0.16, 0.035, 0.16), foil).position.set(k * BAY, h, 0);
  }
  const steps = stand(FRONT + 0.72, 1.55, 0.2, 0.09);
  for (let i = 0; i < 3; i++) add(steps, new THREE.BoxGeometry(0.72, 0.035, 0.1 + i * 0.07), i % 2 ? cream : paper).position.set(0, 0.1 - i * 0.034, -0.05 + i * 0.035);

  // Folded trees: two cut sheets, slotted together.
  TREES.forEach(([x, z, h], i) => {
    const g = stand(z, 1.2 + i * 0.16, z > 0 ? 0.12 : -0.03, rise(x));
    const s = new THREE.Shape();
    s.moveTo(-0.018, 0); s.lineTo(-0.018, h * 0.12);
    s.bezierCurveTo(-h * 0.2, h * 0.16, -h * 0.17, h * 0.55, 0, h);
    s.bezierCurveTo(h * 0.17, h * 0.55, h * 0.2, h * 0.16, 0.018, h * 0.12);
    s.lineTo(0.018, 0);
    const m = greens[i % 3];
    const a = cut(g, s, m), b = cut(g, s, m);
    b.rotation.y = Math.PI / 2;
    b.position.set(-0.011, 0, 0);
    g.position.x = x;
    a.position.x = 0;
  });

  // Two people, for scale.
  const people = stand(FRONT + 0.98, 1.95, 0.22, 0.125);
  for (const [x, h, m] of [[-0.62, 0.25, mat(0x1e3a5f)], [-0.5, 0.21, mat(0xa65f1c)]] as const) {
    const s = new THREE.Shape();
    s.moveTo(-h * 0.13, 0); s.lineTo(-h * 0.17, h * 0.55); s.quadraticCurveTo(-h * 0.17, h * 0.76, 0, h * 0.77);
    s.quadraticCurveTo(h * 0.17, h * 0.76, h * 0.17, h * 0.55); s.lineTo(h * 0.13, 0); s.lineTo(h * 0.02, 0); s.lineTo(0, h * 0.35); s.lineTo(-h * 0.02, 0);
    cut(people, s, m).position.x = x;
    const head = new THREE.Shape();
    head.absarc(x, h * 0.9, h * 0.115, 0, Math.PI * 2);
    cut(people, head, m);
  }

  const at = { x: 0, y: 0 };
  let lift = 0, still = false;
  const aim = new THREE.Vector3();

  return {
    frame(t, dt, look, lifted) {
      const k = 1 - Math.exp(-dt * 4);
      at.x += (look.x - at.x) * k;
      at.y += (look.y - at.y) * k;
      const before = lift;
      lift += ((lifted ? 1 : 0) - lift) * k;
      const moving = t < DONE || Math.abs(lift - before) > 0.0004;

      const open = inOut(span(t, 0.7, 2.0));
      left.rotation.z = -Math.PI * (1 - open);
      left.position.y = 0.17 * (1 - open);
      book.position.x = -PAGE / 2 * (1 - open);
      for (const l of leaves) {
        const up = settle(span(t, 1.75 + l.at * 0.75, 3.3 + l.at * 0.75));
        l.pivot.rotation.x = -(Math.PI / 2) * (1 - up);
        l.pivot.position.z = l.z + l.spread * lift;
        l.pivot.visible = open > 0.55;
        // Flat against the page there is no room for a tree to be round.
        l.pivot.scale.setScalar(0.25 + 0.75 * Math.min(1, ease(span(t, 1.6 + l.at * 0.75, 2.4 + l.at * 0.75))));
      }
      const curl = ease(span(t, 3.3, 4.2));
      vaults.visible = curl > 0;
      vaults.scale.set(1, Math.max(0.001, curl), Math.max(0.001, curl) * (1 + lift * 0.1 / length));
      sunDisc.position.y = 0.46 + 0.6 * ease(span(t, 2.6, 4.4)) + lift * 0.12;

      // The light is fixed to the book, so only a move of the paper redraws shadows.
      if (moving || !still) renderer.shadowMap.needsUpdate = true;
      still = !moving;

      // The camera does the drifting.
      const turn = at.x * 0.3 + Math.sin(t * 0.42) * 0.16, high = 0.5 - at.y * 0.12 + Math.sin(t * 0.31) * 0.02;
      const far2 = 8.1 - lift * 0.55;
      camera.position.set(Math.sin(turn) * Math.cos(high) * far2, Math.sin(high) * far2 + 0.4, Math.cos(turn) * Math.cos(high) * far2);
      camera.lookAt(aim.set(0, 0.42 + open * 0.12, 0));
      renderer.render(scene, camera);
    },
    resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      // Keep the whole spread in view whatever the tile's proportions.
      camera.fov = camera.aspect > 1.15 ? 26 : Math.min(40, 30 / camera.aspect);
      camera.updateProjectionMatrix();
    },
    dispose() {
      trash.forEach((x) => x.dispose());
      sun.shadow.map?.dispose();
      renderer.dispose();
    },
  };
}
