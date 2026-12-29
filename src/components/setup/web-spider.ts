import * as THREE from "three";
import { addRim, blob, blobSurfaceZ, CHEEK, INK, makeSoftTexture, makeStudio, painter, ramp, VINYL, type Paint, type ToyColors } from "../guide/toy";

// Nansi, the spider on the skills web: the guide birds' cousin, built from the
// same kit (guide/toy.ts). A big head on a small body, one color with a pale
// tummy and bright toes, their dot eyes, cheeks, and smile, and eight stubby
// legs where they have wings. Always faces the visitor, leaning the way it
// walks, as they do.

const COLORS: ToyColors = { body: "#F0762B", shade: "#96294A", lit: "#FFC36B", belly: "#FFEBC4", tips: "#FFD447", rim: "#FF9BA8" };

export interface Spider {
  group: THREE.Group;
  height: number; // from the middle of the body to the top of the tuft
  lift(): number; // how far off the web a hop has it
  // way: the direction it is walking on screen, or null when it is sitting.
  // look: where the pointer is from here, -1 to 1. still: hold one pose, for
  // reduced motion.
  update(dt: number, at: THREE.Vector3, way: THREE.Vector3 | null, look: { x: number; y: number }, time: number, still: boolean): void;
  hop(): void;   // a jump, for a click
  wave(): void;  // a leg up, for hello
  cheer(): void; // happy eyes, on arriving
  pop(): void;   // turn up somewhere new
  dispose(): void;
}

// Heights from the feet; the figure hangs by its middle.
const HEAD = { x: 0.71, y: 0.62, z: 0.62, at: 1.16 };
const BODY = { x: 0.46, y: 0.42, z: 0.42, at: 0.4 };
const MIDDLE = 0.8;
const EYE = { x: 0.27, y: -0.03, r: 0.1 };

// Hip, knee, and foot of each leg on one side, front pair first.
const LEGS: [number, number, number][][] = [
  [[0.34, 0.62, 0.1], [1.0, 1.02, 0.3], [1.16, 0.5, 0.26]],
  [[0.4, 0.5, 0.06], [1.02, 0.66, 0.16], [1.16, 0.16, 0.16]],
  [[0.4, 0.36, 0.04], [0.92, 0.36, 0.14], [0.98, -0.1, 0.14]],
  [[0.28, 0.2, 0.12], [0.6, 0.12, 0.26], [0.58, -0.2, 0.24]],
];
const LEG_R = 0.088;

const headPaint = (x: number, y: number, z: number): Paint => {
  const toLight = (-0.5 * x) / HEAD.x + (0.72 * y) / HEAD.y + (0.48 * z) / HEAD.z;
  return { shade: 0.6 * ramp(-toLight, -0.1, 0.95), lit: 0.42 * ramp(toLight, 0.45, 1) };
};
const bodyPaint = (x: number, y: number, z: number): Paint => {
  const chin = 0.8 * ramp(y / BODY.y, 0.05, 0.75), seat = 0.6 * ramp(-y / BODY.y, 0.2, 1), far = 0.4 * ramp(x / BODY.x, 0.05, 0.75);
  return {
    shade: 1 - (1 - chin) * (1 - seat) * (1 - far),
    belly: z > 0 ? 1 - ramp(Math.hypot(x / 0.3, (y + 0.05) / 0.32), 0.88, 1.02) : 0,
  };
};

export function makeSpider(renderer: THREE.WebGLRenderer, size: number): Spider {
  const trash: { dispose(): void }[] = [];
  const track = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const paint = painter(COLORS);
  const envMap = track(makeStudio(renderer, COLORS)).texture;
  const soft = track(makeSoftTexture());

  // Marked transparent only so it is drawn after the drops, in front of them.
  const vinyl = track(new THREE.MeshPhysicalMaterial({ ...VINYL, vertexColors: true, envMap, envMapIntensity: 0.75, transparent: true }));
  addRim(vinyl, COLORS.rim);
  const ink = track(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.3, envMap, transparent: true }));
  const line = track(new THREE.MeshBasicMaterial({ color: INK, transparent: true }));
  const white = track(new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true }));

  // The birds' lights: a warm key from the upper left that casts real shadows,
  // and a fill whose underside is the spider's own shade.
  const group = new THREE.Group(), lean = new THREE.Group(), figure = new THREE.Group();
  const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
  key.position.set(-2.6, 3.8, 3.1).multiplyScalar(size);
  key.castShadow = true;
  key.shadow.mapSize.set(512, 512);
  key.shadow.radius = 4;
  key.shadow.normalBias = 0.03 * size;
  const reach = 1.9 * size;
  Object.assign(key.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: size, far: 10 * size });
  track(key.shadow);
  group.add(key, key.target, new THREE.HemisphereLight(0xffffff, new THREE.Color(COLORS.shade), 1.5), lean);
  lean.add(figure);
  figure.position.y = -MIDDLE;
  const put = (to: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = mat === vinyl;
    to.add(m);
    return m;
  };

  put(figure, track(paint(blob(BODY.x, BODY.y, BODY.z, (v, h) => { const w = 1 + 0.14 * Math.max(0, -h); v.x *= w; v.z *= w; }), bodyPaint)), vinyl, 0, BODY.at);

  const head = new THREE.Group(), face = new THREE.Group();
  head.position.y = HEAD.at;
  figure.add(head);
  head.add(face);
  put(head, track(paint(blob(HEAD.x, HEAD.y, HEAD.z), headPaint)), vinyl);
  const front = (x: number, y: number) => blobSurfaceZ(HEAD.x, HEAD.y, HEAD.z, x, y);

  // A cowlick: two soft curls, bright at the ends.
  const curl = track(paint(new THREE.CapsuleGeometry(0.088, 0.24, 8, 18, 8), (_x, y) => ({ shade: 0.5 * ramp(-y, -0.05, 0.15), tips: ramp(y, 0.02, 0.09) })));
  for (const [turn, tall] of [[-0.75, 0.8], [0.25, 1.05]]) {
    const at = new THREE.Group();
    at.position.set(-0.02, HEAD.y - 0.05, 0);
    at.rotation.z = turn;
    put(at, curl, vinyl, 0, 0.16 * tall).scale.set(1, tall, 0.85);
    head.add(at);
  }

  const dot = track(new THREE.SphereGeometry(EYE.r, 24, 18)), glint = track(new THREE.SphereGeometry(EYE.r * 0.32, 10, 8));
  const smile = (w: number, dip: number, r: number) => track(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-w, 0, -0.008), new THREE.Vector3(0, dip, 0.015), new THREE.Vector3(w, 0, -0.008)), 18, r, 8, false));
  const arc = smile(0.1, 0.16, 0.026);
  const eyes = [-1, 1].map((s) => {
    const at = new THREE.Group();
    at.position.set(s * EYE.x, EYE.y, front(EYE.x, EYE.y));
    at.rotation.y = s * 0.2;
    const open = new THREE.Group();
    put(open, dot, ink).scale.set(1, 1.14, 0.4);
    put(open, glint, white, -0.022, 0.036, 0.032).scale.z = 0.4;
    put(open, glint, white, 0.03, -0.038, 0.027).scale.set(0.5, 0.5, 0.3);
    const happy = put(at, arc, line, 0, -0.05, 0.02);
    happy.visible = false;
    at.add(open);
    face.add(at);
    return { at, open, happy, x: s * EYE.x };
  });
  put(face, smile(0.1, -0.15, 0.017), line, 0, -0.19, front(0, -0.22) + 0.012);
  for (const s of [-1, 1]) {
    const cheek = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: soft, color: CHEEK, transparent: true, opacity: 0.7, depthWrite: false })));
    cheek.position.set(s * 0.43, -0.19, front(0.43, -0.19) + 0.04);
    cheek.scale.set(0.25, 0.18, 1);
    face.add(cheek);
  }

  const toe = track(paint(new THREE.SphereGeometry(LEG_R * 1.22, 20, 16), () => ({ tips: 1 })));
  const legs = [-1, 1].flatMap((s) => LEGS.map(([hip, knee, foot], k) => {
    const from = (p: number[]) => new THREE.Vector3(s * (p[0] - hip[0]), p[1] - hip[1], p[2] - hip[2]);
    const end = from(foot), bend = from(knee), length = end.length();
    const tube = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(), bend.clone().multiplyScalar(0.55).add(new THREE.Vector3(0, 0.05, 0)), bend.clone().multiplyScalar(0.94), end], false, "centripetal"), 30, LEG_R, 16, false);
    const at = new THREE.Group();
    at.position.set(s * hip[0], hip[1], hip[2]);
    put(at, track(paint(tube, (x, y, z) => {
      const near = Math.hypot(x, y, z) / length;
      return { shade: 0.5 * (1 - ramp(near, 0.05, 0.6)), tips: 1 - ramp(Math.hypot(x - end.x, y - end.y, z - end.z), 0.13, 0.2) };
    })), vinyl);
    put(at, toe, vinyl, end.x, end.y, end.z);
    figure.add(at);
    return { at, s, k, z: hip[2] };
  }));
  group.traverse((o) => { o.renderOrder = 5; });

  let first = true, going = 0, stride = 0, jump = 0, hello = 0, glad = 0, grow = 1, blink = 2;
  const drift = new THREE.Vector3(), way2 = { x: 0, y: 0 }, gaze = { x: 0, y: 0 };
  return {
    group,
    height: (HEAD.at + HEAD.y + 0.32 - MIDDLE) * size,
    lift: () => lean.position.y,
    update(dt, at, way, look, time, still) {
      const k = 1 - Math.exp(-dt * 10);
      if (first) { drift.copy(at); first = false; }
      drift.lerp(at, way ? k : k * 0.7);
      going += ((way ? 1 : 0) - going) * k;
      way2.x += ((way?.x ?? 0) - way2.x) * k * 0.6;
      way2.y += ((way?.y ?? 0) - way2.y) * k * 0.6;
      gaze.x += (look.x - gaze.x) * k;
      gaze.y += (look.y - gaze.y) * k;
      stride += dt * 15 * going;
      jump = Math.max(0, jump - dt * 1.5);
      hello = Math.max(0, hello - dt * 0.6);
      glad = Math.max(0, glad - dt);
      grow = still ? 1 : Math.min(1, grow + dt * 3);

      const t = 1 - jump, up = jump > 0 ? Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 0.18) / 0.64))) : 0;
      const crouch = jump > 0 ? Math.max(0, 1 - Math.abs(t - 0.09) / 0.09) + Math.max(0, 1 - Math.abs(t - 0.9) / 0.1) : 0;
      const bob = Math.abs(Math.sin(stride)) * going;
      group.position.copy(drift);
      lean.position.set(0, (up * 0.7 + bob * 0.06) * size, up * 0.6 * size);
      const tall = 1 + (still ? 0 : Math.sin(time * 2) * 0.014) + up * 0.07 - crouch * 0.13 - bob * 0.03;
      lean.scale.set(size * grow * (2 - tall), size * grow * tall, size * grow);
      const wave = hello > 0 ? Math.sin(Math.PI * hello) : 0;
      lean.rotation.set(-way2.y * 0.28, way2.x * 0.6 + gaze.x * 0.16 * (1 - going), -way2.x * 0.22 + (still ? 0 : Math.sin(stride) * 0.05 * going) - wave * 0.05);
      head.rotation.set(-gaze.y * 0.1, gaze.x * 0.12, (still ? 0 : Math.sin(time * 0.55) * 0.05) + wave * 0.12);

      for (const l of legs) {
        const step = Math.sin(stride + l.k * Math.PI * 0.75 + (l.s > 0 ? Math.PI : 0)), waving = l.k === 0 && l.s > 0 ? wave : 0;
        l.at.rotation.z = l.s * (step * 0.2 * going + (still ? 0 : Math.sin(time * 1.3 + l.k * 1.4) * 0.025) + up * 0.28 + waving * (0.62 + 0.2 * Math.sin(time * 13)));
        l.at.position.z = l.z + Math.max(0, step) * 0.1 * going + waving * 0.2;
      }

      if (!still) blink -= dt;
      if (blink < -0.13) blink = 2.2 + ((time * 7.3) % 3);
      const happy = glad > 0 || up > 0.1, lid = blink < 0 ? 0.1 : 1;
      for (const e of eyes) {
        e.at.position.x = e.x + gaze.x * 0.03;
        e.at.position.y = EYE.y + gaze.y * 0.025;
        e.open.visible = !happy;
        e.happy.visible = happy;
        e.open.scale.y += (lid - e.open.scale.y) * Math.min(1, dt * 40);
      }
    },
    hop() { if (jump === 0) jump = 1; },
    wave() { if (hello === 0) hello = 1; },
    cheer() { glad = 1.4; },
    pop() { grow = 0.2; first = true; },
    dispose() { trash.forEach((x) => x.dispose()); },
  };
}
