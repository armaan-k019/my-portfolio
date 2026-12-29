// Shaders for the skills web. Colours are written as they should appear (sRGB),
// so none of these pass through the renderer's colour conversion.

// The morning behind the web: haze, brightest where the sun comes in.
const HAZE = /* glsl */ `
vec3 haze(vec2 p) {
  vec3 low = vec3(0.45, 0.58, 0.47), high = vec3(0.80, 0.88, 0.80);
  vec3 c = mix(low, high, smoothstep(-1.0, 1.1, p.y * 0.8 + p.x * 0.25));
  vec2 d = p - vec2(0.62, 0.72);
  return mix(c, vec3(1.0, 0.985, 0.90), exp(-dot(d, d) * 1.3) * 0.85);
}
`;

export const SKY_VERTEX = "varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 1.0, 1.0); }";
export const SKY_FRAGMENT = `varying vec2 vP; ${HAZE} void main() { gl_FragColor = vec4(haze(vP), 1.0); }`;

// Painted splats: soft ellipses for the stone, the ivy, and the blurred garden.
export const SPLAT_VERTEX = /* glsl */ `
attribute vec4 aColor;
attribute vec4 aShape;  // size, angle, narrowness, softness
uniform float uScale, uTime, uMaxPx;
varying vec4 vColor;
varying vec4 vShape;
void main() {
  vec3 p = position;
  // Leaves stir; stone (hard, round) does not.
  float leaf = step(aShape.z, 0.8) * step(aShape.w, 0.6);
  p.xy += leaf * 0.035 * vec2(sin(uTime * 1.1 + p.x * 1.7 + p.y), cos(uTime * 0.9 + p.y * 1.3));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = min(uMaxPx, aShape.x * uScale / -mv.z);
  vColor = aColor;
  vShape = aShape;
  vShape.y += leaf * 0.12 * sin(uTime * 0.8 + p.x * 3.0);
}
`;
export const SPLAT_FRAGMENT = /* glsl */ `
varying vec4 vColor;
varying vec4 vShape;
void main() {
  vec2 d = gl_PointCoord * 2.0 - 1.0;
  float c = cos(vShape.y), s = sin(vShape.y);
  d = vec2(c * d.x + s * d.y, (c * d.y - s * d.x) / vShape.z);
  float r = length(d);
  float a = vColor.a * (1.0 - smoothstep(1.0 - vShape.w, 1.0, r));
  if (a < 0.004) discard;
  // Out of focus lights are a touch brighter at the rim.
  float rim = step(0.9, vShape.w) * 0.0 + smoothstep(0.55, 0.9, r) * 0.05;
  gl_FragColor = vec4(vColor.rgb + rim, a);
}
`;

// Silk: every thread is a curve given by its two ends and a control point,
// drawn as a ribbon a few pixels wide, beaded with dew. u runs from the file
// that makes the reference to the file it names, and so does the light on it.
export const RIPPLES = 4;
export const RIPPLE_SPEED = 9;
export const THREAD_VERTEX = /* glsl */ `
attribute float aU, aSide;
attribute vec3 aA, aB, aC, aColorA, aColorB;
attribute vec3 aState;  // level, shake, seed
uniform float uTime, uRatio, uFrame, uScale;
uniform vec2 uView;
uniform vec4 uRipple[${RIPPLES}];
varying float vU, vSide, vLevel, vSeed, vRun, vPx, vHalf;
varying vec3 vColor;
vec3 at(float u) {
  float v = 1.0 - u;
  vec3 p = v * v * aA + 2.0 * v * u * aC + u * u * aB;
  float bow = sin(3.14159 * u);
  // A plucked thread hums.
  p += normalize(aC - 0.5 * (aA + aB) + vec3(0.0, 0.001, 0.0)) * aState.y * (bow * sin(uTime * 34.0 + aState.z * 9.0) + 0.5 * sin(6.28318 * u) * sin(uTime * 55.0));
  if (uFrame > 0.5) {
    p.xy += 0.03 * vec2(sin(uTime * 0.7 + p.y * 0.6), cos(uTime * 0.6 + p.x * 0.5));
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 r = uRipple[i];
      float age = uTime - r.z, d = distance(p.xy, r.xy), w = d - age * ${RIPPLE_SPEED.toFixed(1)};
      if (r.w > 0.0) p.z += r.w * exp(-age * 1.5) * exp(-w * w * 0.35) * sin(w * 2.2);
    }
  }
  return p;
}
void main() {
  vec3 p = at(aU), q = at(min(1.0, aU + 0.02)), o = at(max(0.0, aU - 0.02));
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  vec4 cp = projectionMatrix * mv;
  vec4 cq = projectionMatrix * modelViewMatrix * vec4(q, 1.0), co = projectionMatrix * modelViewMatrix * vec4(o, 1.0);
  vec2 dir = (cq.xy / cq.w - co.xy / co.w) * uView;
  dir = dir / max(length(dir), 1e-5);
  vLevel = aState.x;
  vHalf = (2.6 + 2.4 * vLevel) * uRatio;
  cp.xy += vec2(-dir.y, dir.x) * aSide * vHalf / uView * 2.0 * cp.w;
  gl_Position = cp;
  vU = aU; vSide = aSide; vSeed = aState.z;
  vRun = aU * distance(aA, aB);
  vPx = uScale / -mv.z;
  vColor = mix(aColorA, aColorB, smoothstep(0.15, 0.85, aU));
}
`;
export const THREAD_FRAGMENT = /* glsl */ `
uniform float uTime, uRatio, uFrame, uStill;
varying float vU, vSide, vLevel, vSeed, vRun, vPx, vHalf;
varying vec3 vColor;
void main() {
  float across = vSide * vHalf;
  float core = (uFrame > 0.5 ? 0.42 : 0.5 + 0.75 * vLevel) * uRatio;
  float line = 1.0 - smoothstep(core, core + uRatio, abs(across));
  // Dew, strung along the thread.
  float gap = uFrame > 0.5 ? 0.34 : 0.5;
  float cell = vRun / gap + vSeed;
  float rnd = fract(sin(floor(cell) * 91.7 + vSeed * 13.1) * 4375.5);
  vec2 d = vec2((fract(cell) - 0.5) * gap * vPx, across);
  float size = (0.55 + rnd * 1.15 + vLevel * 0.9) * uRatio;
  float dew = 1.0 - smoothstep(size - 0.5 * uRatio, size + 0.5 * uRatio, length(d));
  float spark = 1.0 - smoothstep(0.0, size * 0.75, length(d - vec2(-0.3, 0.3) * size));
  if (uFrame > 0.5) {
    float a = max(line * 0.34, dew * (0.35 + 0.5 * rnd));
    gl_FragColor = vec4(vec3(1.0, 1.0, 0.985), a);
    if (a < 0.01) discard;
    return;
  }
  // Light runs the way the reference points.
  float run = fract(vU * 0.8 - uTime * (0.10 + 0.32 * step(0.8, vLevel)) + vSeed);
  float glint = uStill > 0.5 ? 0.0 : exp(-pow((run - 0.5) * 13.0, 2.0)) * (0.35 + vLevel);
  vec3 silk = mix(vec3(1.0), vColor, 0.62 + 0.38 * vLevel);
  vec3 c = mix(silk, vec3(1.0, 0.99, 0.92), clamp(glint * 0.8 + spark * dew * 0.8, 0.0, 1.0));
  float strength = vLevel < 0.35 ? vLevel / 0.35 * 0.62 : mix(0.62, 1.0, (vLevel - 0.35) / 0.65);
  float a = max(line * 0.85, dew * 0.95) * strength + line * glint * 0.5 * strength;
  if (a < 0.01) discard;
  gl_FragColor = vec4(c, min(1.0, a));
}
`;

// Dewdrops: glass lit from behind. A drop turns the view upside down, so the
// sky sits at its foot and the shade at its crown.
export const DROP_VERTEX = /* glsl */ `
attribute vec3 aColor;
attribute float aLevel;
varying vec3 vN, vV, vColor;
varying float vLevel;
void main() {
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * mat3(instanceMatrix) * normal);
  vV = normalize(-mv.xyz);
  vColor = aColor;
  vLevel = aLevel;
  gl_Position = projectionMatrix * mv;
}
`;
export const DROP_FRAGMENT = /* glsl */ `
varying vec3 vN, vV, vColor;
varying float vLevel;
void main() {
  vec3 n = normalize(vN), v = normalize(vV);
  float face = max(dot(n, v), 0.0);
  float up = n.y * 0.75 + n.x * 0.25;
  vec3 deep = vColor * 0.62, lit = mix(vColor, vec3(1.0), 0.42);
  vec3 c = mix(lit, deep, smoothstep(-0.75, 0.6, up));
  c = mix(c, vColor, 0.35);
  // Light gathers low, on the side away from the sun.
  c += vec3(1.0, 0.97, 0.85) * pow(max(dot(n, normalize(vec3(-0.55, -0.7, 0.35))), 0.0), 5.0) * 0.42;
  c = mix(c, vColor * 0.42, pow(1.0 - face, 3.2) * 0.75);
  // The window: one sharp highlight and a small one under it.
  vec3 h = normalize(vec3(0.42, 0.62, 0.72));
  c = mix(c, vec3(1.0), smoothstep(0.955, 0.985, dot(n, h)) * 0.95);
  c = mix(c, vec3(1.0), smoothstep(0.988, 0.997, dot(n, normalize(vec3(0.12, 0.72, 0.68)))) * 0.7);
  float a = smoothstep(0.0, 0.16, face) * mix(0.26, 1.0, vLevel);
  gl_FragColor = vec4(c, a);
}
`;
