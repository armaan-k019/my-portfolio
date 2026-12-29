import * as THREE from "three";

// A small vinyl toy of a spider that lives on the skills web: round, orange,
// big eyes, eight stubby legs. It walks along references to whatever is
// picked, and strolls when nothing is.
export interface Spider {
  group: THREE.Group;
  // heading: the way it is walking, or null when it is sitting. still: no
  // breathing, blinking, or growing in, for reduced motion.
  update(dt: number, at: THREE.Vector3, heading: number | null, time: number, still: boolean): void;
  hop(): void;
  pop(): void;
  dispose(): void;
}

export function makeSpider(size: number): Spider {
  const trash: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => { trash.push(x); return x; };
  const vinyl = (color: number, rough = 0.28) => keep(new THREE.MeshPhysicalMaterial({ color, roughness: rough, clearcoat: 1, clearcoatRoughness: 0.18, transparent: true }));
  // Marked transparent only so it is drawn after the drops, in front of them.
  const skin = vinyl(0xe8862e), pale = vinyl(0xffd9a3), white = vinyl(0xffffff, 0.2), black = vinyl(0x14140f, 0.12), cheek = vinyl(0xf2a08a);

  const group = new THREE.Group(), body = new THREE.Group();
  group.add(body);
  group.scale.setScalar(size);
  const ball = keep(new THREE.SphereGeometry(1, 32, 24));
  const add = (to: THREE.Object3D, m: THREE.Material, r: [number, number, number], p: [number, number, number]) => {
    const mesh = new THREE.Mesh(ball, m);
    mesh.scale.set(...r);
    mesh.position.set(...p);
    to.add(mesh);
    return mesh;
  };
  add(body, skin, [0.62, 0.66, 0.5], [0, -0.42, 0]);
  add(body, pale, [0.34, 0.36, 0.1], [0, -0.46, 0.43]);
  const head = new THREE.Group();
  head.position.set(0, 0.28, 0.16);
  body.add(head);
  add(head, skin, [0.6, 0.54, 0.5], [0, 0, 0]);
  const eyes = [-1, 1].map((s) => {
    const e = new THREE.Group();
    e.position.set(s * 0.23, 0.08, 0.42);
    head.add(e);
    add(e, white, [0.19, 0.21, 0.12], [0, 0, 0]);
    add(e, black, [0.12, 0.14, 0.08], [-s * 0.02, 0, 0.08]);
    add(e, white, [0.04, 0.045, 0.03], [0.04, 0.06, 0.15]);
    return e;
  });
  for (const s of [-1, 1]) add(head, cheek, [0.09, 0.06, 0.04], [s * 0.36, -0.13, 0.36]);
  const smile = new THREE.Mesh(keep(new THREE.TorusGeometry(0.09, 0.02, 8, 20, Math.PI)), black);
  smile.position.set(0, -0.1, 0.47);
  smile.rotation.z = Math.PI;
  head.add(smile);

  // Legs: a thigh up and out from the body, a shin down to the thread.
  const thigh = keep(new THREE.CapsuleGeometry(0.075, 0.5, 6, 14)), shin = keep(new THREE.CapsuleGeometry(0.06, 0.5, 6, 14));
  const legs = [-1, 1].flatMap((s) => [0, 1, 2, 3].map((k) => {
    const hip = new THREE.Group();
    const rest = [0.75, 0.25, -0.2, -0.7][k];
    hip.position.set(s * 0.42, 0.06 - k * 0.17, 0);
    const a = new THREE.Mesh(thigh, skin);
    a.rotation.set(0, 0, Math.PI / 2 - s * 0.3);
    a.position.set(s * 0.27, 0.06, 0.1);
    const knee = new THREE.Group();
    knee.position.set(s * 0.54, 0.14, 0.14);
    const b = new THREE.Mesh(shin, skin);
    b.position.set(s * 0.11, -0.25, -0.08);
    b.rotation.set(0.25, 0, s * 0.36);
    knee.add(b);
    hip.add(a, knee);
    body.add(hip);
    return { hip, rest: rest * s, s, k };
  }));

  let turn = 0, stride = 0, going = 0, jump = 0, blink = 2, grow = 1;
  const drift = new THREE.Vector3();
  let first = true;
  return {
    group,
    update(dt, at, heading, time, still) {
      const k = 1 - Math.exp(-dt * 12);
      if (first) { drift.copy(at); first = false; }
      drift.lerp(at, dt === 0 ? 0 : heading === null ? k * 0.7 : k * 1.0);
      going += ((heading === null ? 0 : 1) - going) * k;
      // Turn the short way round; upright when sitting.
      const want = heading ?? Math.sin(time * 0.9) * 0.08;
      turn += Math.atan2(Math.sin(want - turn), Math.cos(want - turn)) * k * 0.6;
      stride += dt * 17 * going;
      jump = Math.max(0, jump - dt * 1.7);
      grow = still ? 1 : Math.min(1, grow + dt * 3);
      const up = Math.sin(jump * Math.PI);
      group.position.copy(drift);
      group.position.z += up * 1.6;
      group.rotation.set(-0.12, 0, turn + (jump > 0 ? (1 - jump) * Math.PI * 2 : 0));
      const breath = Math.sin(time * 2.3) * 0.015, squash = up * 0.1;
      group.scale.set(size * grow * (1 + breath - squash), size * grow * (1 - breath + squash), size * grow);
      body.position.z = Math.abs(Math.sin(stride)) * 0.05 * going;
      for (const l of legs) {
        const step = Math.sin(stride + l.k * 1.7 + (l.s > 0 ? Math.PI : 0));
        l.hip.rotation.z = l.rest + step * 0.3 * going + Math.sin(time * 1.4 + l.k) * 0.03;
        l.hip.position.z = Math.max(0, step) * 0.14 * going;
      }
      if (!still) blink -= dt;
      if (blink < -0.14) blink = 2 + ((time * 7.3) % 3);
      const lid = blink < 0 ? 0.12 : 1;
      for (const e of eyes) e.scale.y += (lid - e.scale.y) * Math.min(1, dt * 40);
    },
    hop() { jump = 1; },
    pop() { grow = 0.2; first = true; },
    dispose() { trash.forEach((x) => x.dispose()); },
  };
}
