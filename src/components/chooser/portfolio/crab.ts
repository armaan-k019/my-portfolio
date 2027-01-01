// A hermit crab that wears a building: the guide birds' and Nansi's cousin, from
// the same toy kit. Its shell is the turned stack of L shaped floors drawn on
// page 37 of the sketchbook ("figure 02.5: turn"), cream walls under blue decks.
// It scuttles, ducks inside now and then, and turns its floors for company.
import * as THREE from "three";
import { addRim, blob, blobSurfaceZ, INK, makeSoftTexture, makeStudio, painter, ramp, VINYL, type Paint, type ToyColors } from "../../guide/toy";
import type { Scene } from "./TileScene";

export const STILL = 3.2;

const COLORS: ToyColors = { body: "#F0586A", shade: "#7A2263", lit: "#FFAE8C", belly: "#FFE6CF", tips: "#FFE0B0", rim: "#FFA9C4" };
const HEAD = { x: 0.46, y: 0.37, z: 0.42 };
const FLOOR = 0.27, GAP = 0.035;

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export function mount(el: HTMLCanvasElement): Scene | null {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas: el, alpha: true, antialias: true });
  } catch {
    return null;
  }
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  const trash: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(22, 1, 0.1, 40);
  scene.environment = track(makeStudio(renderer, COLORS)).texture;
  scene.environmentIntensity = 0.7;
  scene.add(new THREE.HemisphereLight(0xffffff, 0x8a7f93, 1.35));
  const key = new THREE.DirectionalLight(0xfff1dc, 2.7);
  key.position.set(-2.8, 4.4, 3.6);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.radius = 4;
  key.shadow.normalBias = 0.02;
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 1, far: 12 });
  track(key.shadow);
  scene.add(key);

  const paint = painter(COLORS);
  const vinyl = track(new THREE.MeshPhysicalMaterial({ ...VINYL, vertexColors: true }));
  addRim(vinyl, COLORS.rim);
  const solid = (c: number, roughness = 0.5) => track(new THREE.MeshPhysicalMaterial({ ...VINYL, roughness, color: c }));
  const wall = solid(0xfdf3e0), glass = solid(0x1f4e78, 0.15), lamp = track(new THREE.MeshStandardMaterial({ color: 0xffc768, emissive: 0xffa53a, emissiveIntensity: 0.45 }));
  const decks = [solid(0x2b7fc4), solid(0x1c9aa6), solid(0x3a6fd0), solid(0x1c9aa6)], leaf = solid(0x3f9a57), leafLit = solid(0x8cc63f);
  const ink = track(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.3 })), line = track(new THREE.MeshBasicMaterial({ color: INK })), white = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const soft = track(makeSoftTexture());
  const put = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material | THREE.Material[], x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = mat !== white && mat !== line;
    to.add(m);
    return m;
  };

  const crab = new THREE.Group(), body = new THREE.Group(), head = new THREE.Group(), shell = new THREE.Group();
  scene.add(crab);
  crab.add(body);
  body.add(head, shell);
  head.position.set(-0.78, 0.42, 0.3);
  head.rotation.y = -0.16;
  shell.position.set(0.3, 0.3, -0.05);

  // ---- The building. Each floor is an L, turned a little past the one below.
  const L: [number, number][] = [[-0.74, -0.56], [0.02, -0.56], [0.02, -0.04], [0.74, -0.04], [0.74, 0.56], [-0.74, 0.56]];
  const pane = track(new THREE.BoxGeometry(0.085, 0.13, 0.02)), slab = new THREE.Shape(L.map(([x, y]) => new THREE.Vector2(x, y)));
  const joint = track(new THREE.CylinderGeometry(0.34, 0.34, 0.14, 28));
  const puff = track(new THREE.IcosahedronGeometry(0.075, 3));
  const floors = [0, 1, 2, 3].map((i) => {
    const at = new THREE.Group(), size = 1 - i * 0.145;
    const geo = track(new THREE.ExtrudeGeometry(slab, { depth: FLOOR - 0.06, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 5, curveSegments: 4 }));
    geo.rotateX(-Math.PI / 2);
    geo.translate(0, 0.03, 0);
    const block = put(at, geo, [decks[i], wall]);
    block.scale.set(size, 1, size);
    // Windows, along every wall.
    L.forEach(([x0, y0], k) => {
      const [x1, y1] = L[(k + 1) % L.length], long = Math.hypot(x1 - x0, y1 - y0) * size, n = Math.floor((long - 0.1) / 0.15);
      const dx = (x1 - x0) / (long / size), dy = (y1 - y0) / (long / size);
      for (let w = 0; w < n; w++) {
        const s = (w - (n - 1) / 2) * 0.15;
        // Outward from the wall; the plan's y runs away from the viewer.
        const mx = ((x0 + x1) / 2) * size + dx * s + dy * (0.03 * size + 0.002), my = ((y0 + y1) / 2) * size + dy * s - dx * (0.03 * size + 0.002);
        put(at, pane, (w * 7 + k * 3 + i * 5) % 6 === 0 ? lamp : glass, mx, FLOOR / 2, -my).rotation.y = Math.atan2(dy, dx);
      }
    });
    // Something growing on the terrace the next floor leaves bare.
    for (const [x, y, s] of [[-0.62, -0.42, 1], [-0.5, -0.47, 0.7], [0.63, 0.08, 1], [0.52, 0.06, 0.65], [0.6, 0.44, 0.9]] as const)
      put(at, puff, s > 0.8 ? leaf : leafLit, x * size, FLOOR + 0.035 * s, -y * size).scale.setScalar(s * (i === 3 ? 0.8 : 1));
    // The dark joint it turns on.
    if (i) put(at, joint, glass, 0, -GAP, 0).scale.set(size, 1, size);
    at.position.y = i * (FLOOR + GAP);
    shell.add(at);
    return at;
  });

  // ---- The crab.
  const headPaint = (x: number, y: number, z: number): Paint => {
    const toLight = (-0.5 * x) / HEAD.x + (0.72 * y) / HEAD.y + (0.48 * z) / HEAD.z;
    const tummy = z > 0 ? 1 - ramp(Math.hypot(x / 0.3, (y + 0.3) / 0.15), 0.85, 1.05) : 0;
    return { shade: 0.6 * ramp(-toLight, -0.1, 0.95), lit: 0.42 * ramp(toLight, 0.45, 1), belly: tummy };
  };
  put(head, track(paint(blob(HEAD.x, HEAD.y, HEAD.z), headPaint)), vinyl);
  const front = (x: number, y: number) => blobSurfaceZ(HEAD.x, HEAD.y, HEAD.z, x, y);
  const curve = (w: number, dip: number, r: number) => track(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(-w, 0, -0.01), new THREE.Vector3(0, dip, 0.015), new THREE.Vector3(w, 0, -0.01)), 18, r, 8, false));
  put(head, curve(0.1, -0.15, 0.017), line, 0, 0.06, front(0, 0.02) + 0.014);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: soft, color: 0xffc2a8, transparent: true, opacity: 0.8, depthWrite: false })));
    cheek.position.set(s * 0.25, 0.05, front(0.25, 0.05) + 0.07);
    cheek.scale.set(0.2, 0.14, 1);
    head.add(cheek);
  }
  // Eyes up on stalks, with the birds' dots on them.
  const stalk = track(paint(new THREE.CapsuleGeometry(0.052, 0.2, 6, 14), (_x, y) => ({ shade: 0.4 * ramp(-y, -0.02, 0.12) })));
  const ball = track(paint(new THREE.SphereGeometry(0.15, 32, 24), (x, y) => ({ lit: 0.45 * ramp(y - x, 0.06, 0.2), shade: 0.35 * ramp(-y, 0.02, 0.14) })));
  const dot = track(new THREE.SphereGeometry(0.088, 24, 18)), glint = track(new THREE.SphereGeometry(0.028, 10, 8)), arc = curve(0.08, 0.13, 0.022);
  const eyes = [-1, 1].map((s) => {
    const at = new THREE.Group(), top = new THREE.Group(), open = new THREE.Group();
    at.position.set(s * 0.2, HEAD.y - 0.06, 0.1);
    at.rotation.z = -s * 0.16;
    put(at, stalk, vinyl, 0, 0.08);
    top.position.y = 0.27;
    put(top, ball, vinyl);
    put(open, dot, ink).scale.set(1, 1.14, 0.42);
    put(open, glint, white, -0.022, 0.034, 0.033);
    put(open, glint, white, 0.028, -0.034, 0.028).scale.setScalar(0.5);
    open.position.z = 0.135;
    const happy = put(top, arc, line, 0, -0.03, 0.155);
    happy.visible = false;
    top.add(open);
    at.add(top);
    head.add(at);
    return { at, top, open, happy, s };
  });

  // Claws: an arm, a round palm, and two fingers that open and shut.
  const arm = track(paint(new THREE.CapsuleGeometry(0.07, 0.22, 6, 16), () => ({ shade: 0.3 })));
  const palm = track(paint(blob(0.2, 0.17, 0.14), (x, y) => ({ lit: 0.4 * ramp(y - x, 0.05, 0.25), shade: 0.5 * ramp(-y, 0.02, 0.17) })));
  const finger = track(paint(blob(0.085, 0.2, 0.085, (v, h) => { const w = 1 - 0.55 * Math.max(0, h); v.x = v.x * w + 0.07 * h * h; v.z *= w; }), (_x, y) => ({ tips: ramp(y, 0.03, 0.12) })));
  const claws = ([-1, 1] as const).map((s) => {
    const at = new THREE.Group(), hand = new THREE.Group(), thumb = new THREE.Group(), big = s < 0 ? 1.18 : 0.92;
    at.position.set(s * 0.36, -0.12, 0.2);
    put(at, arm, vinyl, s * 0.1, 0.02, 0.06).rotation.z = -s * 1.1;
    hand.position.set(s * 0.24, 0.12, 0.13);
    hand.scale.setScalar(big);
    put(hand, palm, vinyl).rotation.z = s * 0.3;
    const fixed = put(hand, finger, vinyl, s * 0.1, 0.19, 0);
    fixed.scale.x = -s;
    fixed.rotation.z = -s * 0.2;
    thumb.position.set(-s * 0.07, 0.08, 0.01);
    put(thumb, finger, vinyl, 0, 0.12, 0).scale.set(s * 0.8, 0.82, 0.85);
    hand.add(thumb);
    at.add(hand);
    head.add(at);
    return { at, hand, thumb, s };
  });

  // Legs, from under the building: three a side, pale at the toes.
  const legs = [0, 1, 2].flatMap((k) => ([1, -1] as const).map((near) => {
    const at = new THREE.Group(), x = -0.3 + k * 0.42, spread = (k - 1) * 0.16;
    at.position.set(x, 0.3, near * 0.36);
    const end = new THREE.Vector3(spread, -0.27, near * 0.42);
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(spread * 0.5, 0.02, near * 0.24), new THREE.Vector3(spread * 0.9, -0.06, near * 0.38), end], false, "centripetal"), 24, 0.072, 14, false);
    put(at, track(paint(tube, (px, py, pz) => ({ shade: 0.5 * (1 - ramp(Math.abs(pz), 0.05, 0.3)), tips: 1 - ramp(Math.hypot(px - end.x, py - end.y, pz - end.z), 0.1, 0.16) }))), vinyl);
    put(at, track(paint(new THREE.SphereGeometry(0.085, 18, 14), () => ({ tips: 1 }))), vinyl, end.x, end.y + 0.02, end.z);
    body.add(at);
    return { at, k, near };
  }));
  // A soft tail end holds the house up, mostly out of sight.
  put(body, track(paint(blob(0.6, 0.18, 0.3), () => ({ shade: 0.6 }))), vinyl, 0.1, 0.3, 0);

  // Ground: a wide soft shadow and a darker one close in.
  const flat = track(new THREE.PlaneGeometry(1, 1));
  const shadows = ([[3.1, 1.75, 0.34], [2.1, 1.0, 0.42]] as const).map(([w, d, opacity], i) => {
    const m = new THREE.Mesh(flat, track(new THREE.MeshBasicMaterial({ map: soft, color: 0x3a2436, transparent: true, opacity, depthWrite: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.set(0.05, 0.002 + i * 0.002, 0.1);
    m.scale.set(w, d, 1);
    scene.add(m);
    return m;
  });

  const at = { x: 0, y: 0 };
  let near = 0, stride = 0, before = 0;
  // Where it has wandered to: two slow waves, held still between walks.
  const wander = (t: number) => 0.16 * (smooth(3, 5.4, t % 16) - smooth(10.5, 13, t % 16)) + 0.16;

  return {
    frame(t, dt, look, over) {
      const k = 1 - Math.exp(-dt * 5);
      at.x += (look.x - at.x) * k;
      at.y += (look.y - at.y) * k;
      near += ((over ? 1 : 0) - near) * k;
      const x = wander(t), speed = dt > 0 ? (x - before) / dt : 0, going = Math.min(1, Math.abs(speed) * 9);
      before = x;
      stride += dt * 17 * Math.sign(speed) * going;

      const arrive = dt === 0 && t === STILL ? 1 : smooth(0, 0.9, t);
      // Ducks in once a round, unless someone is there to look at.
      const round = t % 16, tuck = Math.max((smooth(7, 7.35, round) - smooth(8.7, 9.3, round)) * (1 - near), 1 - smooth(0.9, 1.7, t) * (dt === 0 && t === STILL ? 0 : 1) - (dt === 0 && t === STILL ? 1 : 0));
      const step = Math.abs(Math.sin(stride)) * going;

      crab.position.x = x + near * 0.1;
      crab.scale.setScalar(0.6 + 0.4 * arrive);
      body.position.y = step * 0.045 - tuck * 0.13 + Math.sin(t * 2) * 0.008;
      body.rotation.z = Math.sin(stride) * 0.025 * going;
      shadows.forEach((m) => { m.position.x = x + 0.05; });

      // The floors trail each other as it walks, and turn out when it has company.
      floors.forEach((f, i) => {
        f.rotation.y = -0.12 - i * 0.3 - near * i * 0.52 + Math.sin(t * 0.5 - i * 0.6) * 0.05 + at.x * 0.07 * i;
        f.position.y = i * (FLOOR + GAP + near * 0.05) * arrive;
        f.rotation.z = Math.sin(stride - i * 0.7) * 0.02 * going;
      });

      head.position.x = -0.78 + tuck * 0.95;
      head.position.z = 0.3 - tuck * 0.3;
      head.position.y = 0.42 - tuck * 0.2;
      head.scale.setScalar(1 - tuck * 0.85);
      head.rotation.y = -0.16 + at.x * 0.3 * (1 - tuck);
      head.rotation.x = at.y * 0.12;
      head.rotation.z = Math.sin(t * 0.7) * 0.03;
      const blink = t % 3.7 < 0.13 && t > 1 ? 0.1 : 1, glad = near > 0.5;
      for (const e of eyes) {
        e.at.rotation.z = -e.s * 0.16 + Math.sin(t * 1.3 + e.s) * 0.04 - at.x * 0.1;
        e.at.scale.y = 1 - tuck * 0.9;
        e.top.rotation.y = at.x * 0.45;
        e.top.rotation.x = at.y * 0.35;
        e.open.visible = !glad;
        e.happy.visible = glad;
        e.open.scale.y = blink;
      }
      for (const c of claws) {
        const hi = near * (c.s < 0 ? 0.4 + 0.2 * Math.sin(t * 9) : 0.25);
        c.at.rotation.z = -c.s * hi + Math.sin(t * 1.6 + c.s) * 0.05;
        c.at.position.y = -0.12 + near * 0.05;
        // A snip now and then.
        const snip = Math.max(0, Math.sin(t * 7)) * (Math.sin(t * 0.9 + c.s) > 0.75 ? 1 : 0);
        c.thumb.rotation.z = c.s * (0.34 - snip * 0.3 + near * 0.12);
      }
      for (const l of legs) {
        const phase = stride + l.k * 2.1 + (l.near > 0 ? 0 : Math.PI);
        l.at.rotation.y = Math.sin(phase) * 0.28 * going;
        l.at.rotation.x = -l.near * Math.max(0, Math.cos(phase)) * 0.3 * going;
        l.at.position.y = 0.3 + tuck * 0.13;
        l.at.scale.z = 1 - tuck * 0.35;
      }

      const turn = at.x * 0.1, high = 0.27 - at.y * 0.05, far = 9.3;
      camera.position.set(Math.sin(turn) * Math.cos(high) * far, 0.72 + Math.sin(high) * far, Math.cos(turn) * Math.cos(high) * far);
      camera.lookAt(0, 0.72, 0);
      renderer.render(scene, camera);
    },
    resize() {
      const w = Math.max(1, el.clientWidth), h = Math.max(1, el.clientHeight);
      renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.setViewOffset(w, h, 0, h * (w < 240 ? 0.04 : 0.095), w, h); // above the title
    },
    dispose() {
      trash.forEach((x) => x.dispose());
      renderer.dispose();
    },
  };
}
