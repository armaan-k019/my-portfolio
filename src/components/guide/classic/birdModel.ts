import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// ---------------------------------------------------------------------------
// The bird as a soft vinyl toy: a big rounded head on a small body, split down
// the middle in two tones of one color (the head and the body swap sides), dot
// eyes, a small beak over a smile, stubby feathered wings, a tail, and toes.
// Procedural, no model files. This file only builds the figure; GuideBird3D
// moves it.
// ---------------------------------------------------------------------------

export type BirdLook = {
  deep: string; // the stronger of the two tones
  light: string; // the paler one
  headgear: "antenna" | "crest";
  glasses: boolean;
};

const INK = 0x1c1d1a;
const TAN = 0xe0a85a; // beak and feet, the site's tan a little warmer under light
const CHEEK = 0xf08c7a;

// Heights are measured from the ground.
export const HEAD_Y = 1.24;
const HEAD_RX = 0.71;
const HEAD_RY = 0.64;
const HEAD_RZ = 0.64;
const BODY_Y = 0.46;
const BODY_RX = 0.44;
const BODY_RY = 0.42;
const BODY_RZ = 0.4;
const SQUARENESS = 2.25; // 2 is an ellipsoid; higher is boxier, more toy than egg

// The face, relative to the head's center.
const EYE_X = 0.27;
const EYE_Y = -0.05;
const EYE_R = 0.074;
const BEAK_Y = -0.17;
const MOUTH_Y = -0.27;

export type BirdEye = { group: THREE.Group; open: THREE.Object3D; arc: THREE.Mesh; side: -1 | 1; x: number; y: number };

export type BirdFigure = {
  figure: THREE.Group; // origin on the ground
  head: THREE.Group;
  face: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  tail: THREE.Group;
  feet: THREE.Group[];
  eyes: [BirdEye, BirdEye];
  mouth: THREE.Mesh;
};

type Track = <T extends { dispose(): void }>(x: T) => T;

// A rounded, slightly boxy blob. `shape` reshapes it by height (-1 to 1).
// Vertices are merged first so no seam shows in the shading.
function blob(rx: number, ry: number, rz: number, shape?: (v: THREE.Vector3, h: number) => void): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, 48, 36);
  sphere.deleteAttribute("uv");
  sphere.deleteAttribute("normal");
  const geo = mergeVertices(sphere, 1e-4);
  sphere.dispose();
  const pos = geo.getAttribute("position") as THREE.BufferAttribute;
  const v = new THREE.Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    const p = SQUARENESS;
    const r = Math.pow(Math.abs(v.x) ** p + Math.abs(v.y) ** p + Math.abs(v.z) ** p, -1 / p);
    v.multiplyScalar(r);
    const h = v.y;
    v.set(v.x * rx, v.y * ry, v.z * rz);
    shape?.(v, h);
    pos.setXYZ(i, v.x, v.y, v.z);
  }
  geo.computeVertexNormals();
  return geo;
}

// How far forward the head's surface is at (x, y), so the face sits on it.
function headSurfaceZ(x: number, y: number): number {
  const p = SQUARENESS;
  const rest = 1 - Math.abs(x / HEAD_RX) ** p - Math.abs(y / HEAD_RY) ** p;
  return HEAD_RZ * Math.pow(Math.max(0, rest), 1 / p);
}

const VINYL = { roughness: 0.42, metalness: 0, clearcoat: 0.35, clearcoatRoughness: 0.4 } as const;

// Two tones meeting at a crisp line, drawn in the shader so the edge stays
// sharp at any size. `splitX` is GLSL for the line's x at height h (-1 to 1).
// `shade` darkens the part tucked under the head.
function twoTone(left: string, right: string, ry: number, splitX: string, shade: string, key: string): THREE.MeshPhysicalMaterial {
  const mat = new THREE.MeshPhysicalMaterial(VINYL);
  const uLeft = { value: new THREE.Color(left) };
  const uRight = { value: new THREE.Color(right) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uLeft = uLeft;
    s.uniforms.uRight = uRight;
    s.vertexShader = s.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vToy;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvToy = position;");
    s.fragmentShader = s.fragmentShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vToy;\nuniform vec3 uLeft;\nuniform vec3 uRight;")
      .replace(
        "#include <color_fragment>",
        `#include <color_fragment>
        float h = vToy.y / ${ry.toFixed(3)};
        float splitD = vToy.x - (${splitX});
        float splitW = max(fwidth(splitD), 1e-4);
        diffuseColor.rgb = mix(uLeft, uRight, smoothstep(-splitW, splitW, splitD)) * (${shade});`,
      );
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}

// The head's line runs down the brow, steps across at the beak, then falls away
// to the chin, like a face in profile.
const HEAD_SPLIT =
  "mix(-0.02, -0.25, smoothstep(-0.25, 1.0, h)) + 0.12 * (1.0 - smoothstep(-0.36, -0.24, h)) + 0.16 * (1.0 - smoothstep(-1.0, -0.36, h))";
const BODY_SPLIT = "0.03 + 0.03 * h";

// A wing: one stubby paddle with two feather tips behind it. Hangs down from
// its shoulder.
function makeWing(side: -1 | 1, mat: THREE.Material, paddle: THREE.BufferGeometry, tip: THREE.BufferGeometry): THREE.Group {
  const pivot = new THREE.Group();
  const main = new THREE.Mesh(paddle, mat);
  main.position.y = -0.24;
  pivot.add(main);
  for (const [dx, dy, turn] of [
    [-0.075, -0.38, -0.35],
    [-0.125, -0.26, -0.6],
  ]) {
    const feather = new THREE.Mesh(tip, mat);
    feather.position.set(side * dx, dy, -0.015);
    feather.rotation.z = side * turn;
    pivot.add(feather);
  }
  pivot.position.set(side * BODY_RX * 0.86, BODY_Y + 0.2, 0.04);
  return pivot;
}

export function buildBird(look: BirdLook, softTex: THREE.Texture, track: Track): BirdFigure {
  const solid = (hex: string | number) => track(new THREE.MeshPhysicalMaterial({ ...VINYL, color: new THREE.Color(hex) }));
  const deepMat = solid(look.deep);
  const lightMat = solid(look.light);
  const tanMat = solid(TAN);
  const inkMat = track(new THREE.MeshStandardMaterial({ color: INK, roughness: 0.3 }));
  const lineMat = track(new THREE.MeshBasicMaterial({ color: INK }));

  const figure = new THREE.Group();

  // Body: light on the left, deep on the right, a little wider at the seat.
  const bodyGeo = track(
    blob(BODY_RX, BODY_RY, BODY_RZ, (v, h) => {
      const w = 1 + 0.12 * Math.max(0, -h) - 0.1 * Math.max(0, h);
      v.x *= w;
      v.z *= w;
    }),
  );
  const body = new THREE.Mesh(
    bodyGeo,
    track(twoTone(look.light, look.deep, BODY_RY, BODY_SPLIT, "mix(1.0, 0.72, smoothstep(0.1, 0.75, h))", "bird-body")),
  );
  body.position.y = BODY_Y;
  figure.add(body);

  // Tail: three soft feathers behind, angled so they show past the hip.
  const tailGeo = track(new THREE.CapsuleGeometry(0.085, 0.3, 6, 16));
  const tail = new THREE.Group();
  for (const turn of [-0.42, 0, 0.42]) {
    const pivot = new THREE.Group();
    pivot.rotation.z = turn;
    const feather = new THREE.Mesh(tailGeo, deepMat);
    feather.position.y = 0.24;
    feather.scale.z = 0.6;
    pivot.add(feather);
    tail.add(pivot);
  }
  tail.position.set(-0.3, BODY_Y - 0.12, -0.2);
  tail.rotation.set(-0.3, 0, 1.3);
  figure.add(tail);

  // Feet: a short leg and three round toes.
  const legGeo = track(new THREE.CapsuleGeometry(0.115, 0.08, 6, 18));
  const toeGeo = track(new THREE.SphereGeometry(0.075, 18, 14));
  const feet = ([-1, 1] as const).map((side) => {
    const foot = new THREE.Group();
    const leg = new THREE.Mesh(legGeo, side < 0 ? lightMat : deepMat);
    leg.position.y = 0.13;
    foot.add(leg);
    for (const [i, x] of [-0.085, 0, 0.085].entries()) {
      const toe = new THREE.Mesh(toeGeo, tanMat);
      toe.position.set(x, 0.045, i === 1 ? 0.13 : 0.1);
      toe.scale.set(0.8, 0.62, 1.5);
      toe.rotation.y = (i - 1) * 0.35;
      foot.add(toe);
    }
    foot.position.set(side * 0.2, 0, 0.06);
    figure.add(foot);
    return foot;
  });

  // Wings: each takes the tone of the body side it hangs from.
  const paddleGeo = track(
    blob(0.13, 0.29, 0.09, (v, h) => {
      v.x *= 1 - 0.22 * Math.max(0, h); // narrower at the shoulder
    }),
  );
  const tipGeo = track(new THREE.CapsuleGeometry(0.058, 0.12, 6, 14));
  const wingL = makeWing(-1, lightMat, paddleGeo, tipGeo);
  const wingR = makeWing(1, deepMat, paddleGeo, tipGeo);
  figure.add(wingL, wingR);

  // Head: tones swapped, deep on the left.
  const head = new THREE.Group();
  head.position.y = HEAD_Y;
  figure.add(head);
  const headGeo = track(blob(HEAD_RX, HEAD_RY, HEAD_RZ));
  head.add(new THREE.Mesh(headGeo, track(twoTone(look.deep, look.light, HEAD_RY, HEAD_SPLIT, "1.0", "bird-head"))));

  if (look.headgear === "crest") {
    // A tuft of three feathers, swept back.
    const crest = new THREE.Group();
    for (const [i, turn] of [0.62, 0.05, -0.52].entries()) {
      const pivot = new THREE.Group();
      pivot.rotation.z = turn;
      const feather = new THREE.Mesh(tailGeo, i === 2 ? lightMat : deepMat);
      feather.scale.set(1, i === 1 ? 0.95 : 0.74, 0.8);
      feather.position.y = i === 1 ? 0.17 : 0.12;
      pivot.add(feather);
      crest.add(pivot);
    }
    crest.position.set(-0.08, HEAD_RY - 0.05, -0.02);
    crest.rotation.x = -0.2;
    head.add(crest);
  } else {
    const antenna = new THREE.Group();
    const stem = new THREE.Mesh(track(new THREE.CapsuleGeometry(0.024, 0.14, 4, 10)), deepMat);
    stem.position.y = 0.06;
    const ball = new THREE.Mesh(track(new THREE.SphereGeometry(0.075, 20, 16)), deepMat);
    ball.position.y = 0.19;
    antenna.add(stem, ball);
    antenna.position.set(0, HEAD_RY - 0.02, 0);
    antenna.rotation.z = -0.14;
    head.add(antenna);
  }

  const face = new THREE.Group();
  head.add(face);

  // Dot eyes, with a happy arc that takes their place when pleased.
  const eyeGeo = track(new THREE.SphereGeometry(EYE_R, 24, 18));
  const glintGeo = track(new THREE.SphereGeometry(EYE_R * 0.26, 10, 8));
  const glintMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const arcGeo = track(
    new THREE.TubeGeometry(
      new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.095, -0.03, 0), new THREE.Vector3(0, 0.12, 0.02), new THREE.Vector3(0.095, -0.03, 0)),
      16,
      0.024,
      8,
      false,
    ),
  );
  const makeEye = (side: -1 | 1): BirdEye => {
    const group = new THREE.Group();
    const x = side * EYE_X;
    group.position.set(x, EYE_Y, headSurfaceZ(EYE_X, EYE_Y));
    group.rotation.y = side * 0.2; // follow the curve of the face
    const open = new THREE.Group();
    const dot = new THREE.Mesh(eyeGeo, inkMat);
    dot.scale.set(1, 1.12, 0.4);
    const glint = new THREE.Mesh(glintGeo, glintMat);
    glint.position.set(-0.02, 0.032, 0.028);
    glint.scale.z = 0.4;
    open.add(dot, glint);
    const arc = new THREE.Mesh(arcGeo, lineMat);
    arc.position.z = 0.02;
    arc.visible = false;
    group.add(open, arc);
    face.add(group);
    return { group, open, arc, side, x, y: EYE_Y };
  };
  const eyes: [BirdEye, BirdEye] = [makeEye(-1), makeEye(1)];

  if (look.glasses) {
    const wireMat = track(new THREE.MeshStandardMaterial({ color: 0x2a2723, roughness: 0.35, metalness: 0.3 }));
    const ringGeo = track(new THREE.TorusGeometry(0.17, 0.02, 12, 40));
    const glasses = new THREE.Group();
    for (const side of [-1, 1] as const) {
      const ring = new THREE.Mesh(ringGeo, wireMat);
      ring.position.set(side * EYE_X, 0, -0.01);
      ring.rotation.y = side * 0.2;
      glasses.add(ring);
    }
    const bridge = new THREE.Mesh(
      track(
        new THREE.TubeGeometry(
          new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.105, 0.02, 0.02), new THREE.Vector3(0, 0.08, 0.05), new THREE.Vector3(0.105, 0.02, 0.02)),
          12,
          0.018,
          8,
          false,
        ),
      ),
      wireMat,
    );
    glasses.add(bridge);
    glasses.position.set(0, EYE_Y, headSurfaceZ(EYE_X, EYE_Y) + 0.05);
    face.add(glasses);
  }

  // Beak: short and round. The smile sits just under it.
  const beakGeo = track(
    blob(0.1, 0.07, 0.15, (v) => {
      const out = Math.max(0, v.z / 0.15);
      v.x *= 1 - 0.55 * out * out;
      v.y = v.y * (1 - 0.35 * out) - 0.03 * out * out; // tip dips a little
    }),
  );
  const beak = new THREE.Mesh(beakGeo, tanMat);
  beak.position.set(0, BEAK_Y, headSurfaceZ(0, BEAK_Y) + 0.01);
  face.add(beak);
  const mouth = new THREE.Mesh(
    track(
      new THREE.TubeGeometry(
        new THREE.QuadraticBezierCurve3(new THREE.Vector3(-0.09, 0.025, -0.008), new THREE.Vector3(0, -0.055, 0.01), new THREE.Vector3(0.09, 0.025, -0.008)),
        18,
        0.016,
        8,
        false,
      ),
    ),
    lineMat,
  );
  mouth.position.set(0, MOUTH_Y, headSurfaceZ(0, MOUTH_Y) + 0.012);
  face.add(mouth);

  for (const side of [-1, 1] as const) {
    const cheek = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: softTex, color: CHEEK, transparent: true, opacity: 0.4, depthWrite: false })));
    cheek.position.set(side * 0.42, EYE_Y - 0.15, headSurfaceZ(0.42, EYE_Y - 0.15) + 0.04);
    cheek.scale.set(0.24, 0.17, 1);
    face.add(cheek);
  }

  return { figure, head, face, wingL, wingR, tail, feet, eyes, mouth };
}
