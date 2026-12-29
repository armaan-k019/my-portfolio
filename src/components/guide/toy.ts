import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// The house style for the site's characters (the guide birds, and Nansi on the
// skills web): glossy vinyl toys, mainly one color, with shade and light baked
// into the paint, a colored rim, and a small studio for the gloss to reflect.
// Each character's own file builds its figure out of these.

export const INK = 0x1c1d1a;
export const CHEEK = 0xf08c7a;
const SQUARENESS = 2.25; // 2 is an ellipsoid; higher is boxier, more toy than egg

export type ToyColors = {
  body: string; // the character's own color, most of what you see
  shade: string; // its shadows: deeper, and a step cooler in hue
  lit: string; // where the light lands: paler, and a step warmer
  belly: string; // the tummy patch
  tips: string; // bright ends: feathers, an antenna's ball, a spider's toes
  rim: string; // light catching the far edge
};

// A rounded, slightly boxy blob. `shape` reshapes it by height (-1 to 1).
// Vertices are merged first so no seam shows in the shading.
export function blob(rx: number, ry: number, rz: number, shape?: (v: THREE.Vector3, h: number) => void): THREE.BufferGeometry {
  const sphere = new THREE.SphereGeometry(1, 80, 60);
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

// How far forward a blob's surface is at (x, y), so a face can sit on it.
export function blobSurfaceZ(rx: number, ry: number, rz: number, x: number, y: number): number {
  const p = SQUARENESS;
  const rest = 1 - Math.abs(x / rx) ** p - Math.abs(y / ry) ** p;
  return rz * Math.pow(Math.max(0, rest), 1 / p);
}

export const VINYL = { roughness: 0.5, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.28 } as const;

export const ramp = THREE.MathUtils.smoothstep;

// How one point of a part is colored, each from 0 to 1.
export type Paint = { shade?: number; lit?: number; belly?: number; tips?: number };

// Colors a part point by point. Shade goes on last, so it falls across the
// patches as well as the body color.
export function painter(colors: ToyColors) {
  const c = Object.fromEntries(Object.entries(colors).map(([k, hex]) => [k, new THREE.Color(hex)])) as Record<keyof ToyColors, THREE.Color>;
  const out = new THREE.Color();
  const dark = new THREE.Color();
  return <G extends THREE.BufferGeometry>(geo: G, paint: (x: number, y: number, z: number) => Paint): G => {
    const pos = geo.getAttribute("position");
    const rgb = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const { shade = 0, lit = 0, belly = 0, tips = 0 } = paint(pos.getX(i), pos.getY(i), pos.getZ(i));
      out.copy(c.body).lerp(c.lit, lit).lerp(c.tips, tips).lerp(c.belly, belly);
      // On a patch the shade is the patch's own color darkened, tinted by the body's.
      dark.copy(out).multiply(c.body).lerp(c.shade, 1 - 0.6 * Math.max(belly, tips));
      out.lerp(dark, shade).toArray(rgb, i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    return geo;
  };
}

// A colored light catching the edge away from the key light, drawn in the
// shader so it hugs the silhouette from every angle.
export function addRim(mat: THREE.MeshPhysicalMaterial, color: string) {
  const uRim = { value: new THREE.Color(color) };
  mat.onBeforeCompile = (s) => {
    s.uniforms.uRim = uRim;
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uRim;").replace(
      "#include <opaque_fragment>",
      `float rimEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
      float rimSide = smoothstep(0.1, 0.9, dot(normal, normalize(vec3(0.85, 0.35, -0.1))));
      outgoingLight += uRim * smoothstep(0.4, 0.95, rimEdge) * rimSide;
      #include <opaque_fragment>`,
    );
  };
  mat.customProgramCacheKey = () => "toy-rim";
}

// Soft radial texture (shadow, cheeks, sparkles, thought dots, error cloud).
export function makeSoftTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.4, "rgba(255,255,255,0.5)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// What the glossy skin reflects: a dim room with a softbox up on the left, a
// strip light on the right, and the toy's own shade on the floor.
export function makeStudio(renderer: THREE.WebGLRenderer, colors: ToyColors): THREE.WebGLRenderTarget {
  const studio = new THREE.Scene();
  const made: { dispose(): void }[] = [];
  const add = (geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, power: number, at: [number, number, number]) => {
    const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(...at);
    if (at.some(Boolean)) mesh.lookAt(0, 0, 0);
    studio.add(mesh);
    made.push(geo, mat);
  };
  add(new THREE.SphereGeometry(12, 24, 16), 0xe8eef2, 0.45, [0, 0, 0]);
  add(new THREE.CircleGeometry(1.7, 32), 0xfff6e8, 14, [-3, 4.2, 4]);
  add(new THREE.PlaneGeometry(0.9, 4), colors.rim, 5, [5, 1.5, 0.5]);
  add(new THREE.CircleGeometry(9, 32), colors.shade, 0.8, [0, -4, 0]);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const target = pmrem.fromScene(studio, 0.03);
  pmrem.dispose();
  for (const d of made) d.dispose();
  return target;
}
