"use client";

import { useEffect, useId, useRef, useState } from "react";
import * as THREE from "three";
import { buildBird, HEAD_Y, type BirdColors } from "./birdModel";

// The guide's mood, driven by the chat: idle between turns, thinking while a
// question is in flight, success when an answer lands, error when it fails.
export type GuideBirdState = "idle" | "thinking" | "loading" | "success" | "error";

// ---------------------------------------------------------------------------
// GuideBird3D: the animation half of the guide birds. birdModel.ts builds the
// figure; this file mounts it, lights it, and moves it. The motion began as the
// kazi lab scheduler bot (kazi_lab apps/web/components/scheduler/
// scheduler-bot.tsx). Every motion uses squash and stretch with cubic easing;
// states crossfade, never cut.
// ---------------------------------------------------------------------------

export type BotProfileName = "calm" | "curious" | "playful" | "focused";

export type BotTuning = {
  colors: BirdColors; // mainly `body`; the rest are its shading and accents
  eyeSize: number; // 0.7..1.4 multiplier; bigger = cuter up to a point
  bounceAmplitude: number; // 0.5..1.5 multiplier on loading/success vertical travel
  breathingSpeed: number; // 0.5..2 multiplier on the idle breath rate
  profile: BotProfileName; // personality preset (coefficient set, no new art)
  waddle: boolean; // idle locomotion on/off
  waddleRollDeg: number; // side-to-side body roll per step; raise = drunker sailor
  waddleSpeed: number; // step rate multiplier; raise = busier walk
  anticFrequency: number; // antic rate multiplier; raise = more of a ham
  wanderRadius: number; // how far from center it wanders (world units)
  headTilt: number; // resting head tilt in radians; positive leans to the viewer's left
  headgear: "antenna" | "crest"; // antenna nub vs a three-feather tuft
  glasses: boolean; // round wire glasses over the eyes
  build: number; // 0.9..1.15; above 1 = taller and slimmer, below = squatter
};

export const BOT_DEFAULTS: BotTuning = {
  colors: { body: "#2FA66C", shade: "#0B5563", lit: "#8FE388", belly: "#FFF0B8", tips: "#D5EB6A", rim: "#4FE0C4" },
  eyeSize: 1.0,
  bounceAmplitude: 1.0,
  breathingSpeed: 1.0,
  profile: "curious",
  waddle: true,
  waddleRollDeg: 8,
  waddleSpeed: 1.0,
  anticFrequency: 1.0,
  wanderRadius: 0.7,
  headTilt: 0,
  headgear: "antenna",
  glasses: false,
  build: 1,
};

// ---------------------------------------------------------------------------
// PERSONALITY PROFILES: coefficient sets over the existing animation
// parameters, no new art. anticWeights multiply the base weight of specific
// antics (unlisted antics keep weight 1).
// ---------------------------------------------------------------------------
type BotProfile = {
  breathMult: number; // idle breath rate multiplier
  blinkMult: number; // blink frequency multiplier
  anticIntervalMult: number; // higher = rarer antics
  waddleSpeedMult: number;
  waddleAmplMult: number; // roll/bob amplitude multiplier
  poseRateMult: number; // easing snappiness; higher = quicker transitions
  sparkleMult: number; // success/sneeze sparkle intensity
  wanderMult: number; // wander radius multiplier
  anticWeights: Record<string, number>;
};

export const PROFILES: Record<BotProfileName, BotProfile> = {
  calm: {
    breathMult: 0.75,
    blinkMult: 0.8,
    anticIntervalMult: 2.2,
    waddleSpeedMult: 0.7,
    waddleAmplMult: 0.7,
    poseRateMult: 0.8,
    sparkleMult: 0.6,
    wanderMult: 0.7,
    anticWeights: { stretch_yawn: 1.6, sit_stand: 1.6, spin_dizzy: 0.3, hop: 0.4, flutter_lift: 0.4 },
  },
  curious: {
    breathMult: 1.0,
    blinkMult: 1.1,
    anticIntervalMult: 1.0,
    waddleSpeedMult: 1.0,
    waddleAmplMult: 1.0,
    poseRateMult: 1.0,
    sparkleMult: 1.0,
    wanderMult: 1.1,
    anticWeights: { look_around: 3, follow_cursor: 3, sneeze: 0.7 },
  },
  playful: {
    breathMult: 1.2,
    blinkMult: 1.2,
    anticIntervalMult: 0.55,
    waddleSpeedMult: 1.35,
    waddleAmplMult: 1.3,
    poseRateMult: 1.1,
    sparkleMult: 1.8,
    wanderMult: 1.3,
    anticWeights: { hop: 2.5, flutter_lift: 2, spin_dizzy: 1.6, slip_recover: 1.4 },
  },
  focused: {
    breathMult: 0.9,
    blinkMult: 0.9,
    anticIntervalMult: 3.5,
    waddleSpeedMult: 0.9,
    waddleAmplMult: 0.8,
    poseRateMult: 1.5,
    sparkleMult: 0.8,
    wanderMult: 0.4,
    anticWeights: { look_around: 0.5, follow_cursor: 0.3, spin_dizzy: 0.1, hop: 0.3, slip_recover: 0.2, stretch_yawn: 0.5 },
  },
};

// When on, the profile shifts with lab state: executing or thinking states
// snap the coefficients to "focused" (the picker still owns idle).
const PROFILE_FOLLOWS_LAB_STATE = true;

// The imperative surface the guide uses to fire antics on demand.
export type BotApi = { fireAntic(name: string): void; antics: string[] };

// ---------------------------------------------------------------------------
// Fixed constants. Comments say what raising the value does visually.
// ---------------------------------------------------------------------------
const BOT_SIZE_PX = 120;
const PIXEL_RATIO_CAP = 2;
const HEADROOM = 0.3; // extra canvas above the bird, as a fraction of its size, so a jump is never cut off

const SHADOW_OPACITY = 0.36; // wide ground shadow; raise = heavier grounding
const CORE_OPACITY = 0.6; // the darker part right under the feet

// Animation timing (seconds unless noted). Everything eased, nothing linear.
const BREATH_PERIOD_S = 3.2; // idle breath cycle
const BREATH_AMPLITUDE = 0.03; // scale-Y swing 1.00..1.03
const BLINK_MIN_S = 3; // randomized blink interval band
const BLINK_MAX_S = 6;
const BLINK_CLOSE_S = 0.08; // one lid close or open takes this long
const DOUBLE_BLINK_CHANCE = 0.4; // fraction of blinks that come as a quick pair
const WEIGHT_SHIFT_S = 8; // idle lean interval (6..10s band)
const WEIGHT_SHIFT_RAD = 0.035; // ~2 degrees
const POSE_RATE = 8; // 1/s crossfade toward pose targets (~250ms transitions)
const THINK_TILT_RAD = 0.105; // ~6 degrees lean
const LOAD_BOUNCE_PERIOD_S = 0.9; // loading bounce cycle
const LOAD_BOUNCE_HEIGHT = 0.14; // hop height (x bounceAmplitude)
const LOAD_SQUASH = 0.1; // landing compression during loading
const SUCCESS_TOTAL_S = 1.2; // whole success beat, then back to idle motion
const SUCCESS_JUMP = 0.34; // jump height (x bounceAmplitude)
const ERROR_DEFLATE = 0.92; // scale-Y hold during error (8 percent down)
const ERROR_BOB_S = 2.2; // slow sad bob period
const HOVER_SCALE = 1.08;
const GAZE_RANGE = 0.03; // the dot eyes shift this far toward the cursor
const HEAD_TILT_RAD = 0.07; // idle head tilt, about 4 degrees either way

// Waddle locomotion (idle only). Real weight-shift: roll into the planted
// side, alternating foot lifts, a small bob, squash on each plant.
const WADDLE_STEP_HZ = 2.1; // steps per second at waddleSpeed 1
const WADDLE_BOB = 0.035; // vertical bob per step; raise = bouncier walk
const WADDLE_FOOT_LIFT = 0.05; // foot nub lift height
const WADDLE_LEAN = 0.05; // forward lean into movement (radians)
const WADDLE_MOVE_SPEED = 0.28; // world units per second of travel
const WADDLE_FLIPPER_SWING = 0.22; // counter-swing amplitude
const WADDLE_TURN_RATE = 3.0; // 1/s easing of the facing direction
const WADDLE_MAX_YAW = 0.85; // radians; never fully turns its back
const WANDER_INTERVAL_S_MIN = 2.5; // idle seconds between wanders; lower = inhabits the space
const WANDER_INTERVAL_S_MAX = 7;
const WANDER_CHAIN_PROB = 0.5; // chance a wander continues into another leg (direction change)
const WANDER_CENTER_PULL = 0.45; // fraction of each target pulled toward center
const WANDER_MARGIN = 0.12; // container-edge margin in world units
// The bot walks a FLOOR LINE: wander depth is a small fraction of the lateral
// range, so it paces left and right rather than drifting through space.
const WANDER_Z_FACTOR = 0.12;

// Antics (idle only; real states always win and cancel gracefully).
const ANTIC_INTERVAL_S_MIN = 5; // band between antics at anticFrequency 1
const ANTIC_INTERVAL_S_MAX = 11;
const ANTIC_FADE_RATE = 8; // 1/s fade-out when a real state interrupts (~250ms)

const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeInCubic = (t: number) => t * t * t;
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
// Eased bump inside the window [a, b]: 0 outside, sine arc inside.
const win = (p: number, a: number, b: number) => (p < a || p > b ? 0 : Math.sin(Math.PI * ((p - a) / (b - a))));
// Smooth plateau: rises over [a1, a2], holds, falls over [b1, b2].
const plateau = (p: number, a1: number, a2: number, b1: number, b2: number) => smoothstep(a1, a2, p) * (1 - smoothstep(b1, b2, p));

// ---------------------------------------------------------------------------
// ANTICS: named, self-contained timelines with anticipation, action, and
// settle phases. Every pose function starts AND ends at neutral (p=0 and p=1
// produce zero offsets), so a completed antic hands back to idle seamlessly.
// p is 0..1 through the antic; r is a per-run random in [0, 1).
// ---------------------------------------------------------------------------
type AnticPose = {
  x?: number;
  y?: number;
  rotX?: number;
  rotY?: number;
  rotZ?: number;
  squashDelta?: number; // added to the squash target (volume-preserved)
  headTilt?: number; // added to the head's own tilt and nod
  headNod?: number;
  flipL?: number; // added to the wing targets; positive lifts away from the body
  flipR?: number;
  eyesClosed?: number; // 0..1
  gazeFollow?: number; // 0..1 extra cursor-follow weight
  sparkle?: boolean; // request a small sparkle burst
  footL?: number; // added foot lift (running)
  footR?: number;
};
type AnticDef = { name: string; duration: number; weight: number; pose: (p: number, r: number) => AnticPose };

const ANTICS: AnticDef[] = [
  {
    name: "stretch_yawn",
    duration: 2.4,
    weight: 1,
    pose: (p) => ({
      squashDelta: -0.06 * win(p, 0, 0.22) + 0.14 * win(p, 0.22, 0.75),
      flipL: 1.5 * win(p, 0.25, 0.75),
      flipR: 1.5 * win(p, 0.25, 0.75),
      eyesClosed: win(p, 0.3, 0.72),
      rotX: -0.08 * win(p, 0.25, 0.75), // chin up into the yawn
    }),
  },
  {
    name: "spin_dizzy",
    duration: 2.8,
    weight: 1,
    pose: (p) => ({
      rotY: -0.45 * win(p, 0, 0.2) + (p >= 0.2 && p < 0.68 ? Math.PI * 2 * easeInOutCubic((p - 0.2) / 0.48) : p >= 0.68 ? Math.PI * 2 : 0),
      rotZ: p > 0.68 ? 0.16 * Math.sin((p - 0.68) * 34) * (1 - (p - 0.68) / 0.32) : 0,
      eyesClosed: 0.5 * win(p, 0.7, 0.95), // woozy after the spin
    }),
  },
  {
    name: "hop",
    duration: 1.1,
    weight: 1,
    pose: (p) => ({
      squashDelta: -0.13 * win(p, 0, 0.26) + 0.1 * win(p, 0.4, 0.6) - 0.11 * win(p, 0.72, 0.88),
      y: 0.16 * win(p, 0.26, 0.74),
    }),
  },
  {
    name: "look_around",
    duration: 3.0,
    weight: 1,
    pose: (p, r) => ({
      rotY: (r > 0.5 ? 1 : -1) * (0.5 * win(p, 0.05, 0.45) - 0.5 * win(p, 0.52, 0.92)),
      rotZ: 0.04 * win(p, 0.05, 0.45) - 0.04 * win(p, 0.52, 0.92),
    }),
  },
  {
    name: "slip_recover",
    duration: 1.9,
    weight: 0.8,
    pose: (p, r) => ({
      rotZ: (r > 0.5 ? 1 : -1) * (-0.34 * win(p, 0.05, 0.32) + 0.12 * win(p, 0.45, 0.7)),
      y: -0.05 * win(p, 0.1, 0.32),
      flipL: 0.9 * Math.sin(p * 40) * win(p, 0.08, 0.45),
      flipR: 0.9 * Math.sin(p * 40 + 1.3) * win(p, 0.08, 0.45),
    }),
  },
  {
    name: "follow_cursor",
    duration: 2.6,
    weight: 1,
    pose: (p) => ({ gazeFollow: win(p, 0.08, 0.92) }),
  },
  {
    name: "sneeze",
    duration: 1.7,
    weight: 0.7,
    pose: (p) => ({
      squashDelta: 0.08 * win(p, 0, 0.42) - 0.14 * win(p, 0.42, 0.62),
      rotX: -0.1 * win(p, 0, 0.42) + 0.32 * win(p, 0.42, 0.6),
      eyesClosed: smoothstep(0.15, 0.42, p) * (1 - smoothstep(0.6, 0.8, p)),
      sparkle: p >= 0.45 && p <= 0.5,
    }),
  },
  {
    name: "sit_stand",
    duration: 3.2,
    weight: 0.9,
    pose: (p) => ({
      squashDelta: -0.16 * plateau(p, 0.06, 0.22, 0.72, 0.92),
      flipL: 0.5 * plateau(p, 0.06, 0.22, 0.72, 0.92),
      flipR: 0.5 * plateau(p, 0.06, 0.22, 0.72, 0.92),
    }),
  },
  {
    name: "flutter_lift",
    duration: 1.9,
    weight: 0.9,
    pose: (p) => ({
      flipL: 1.1 * Math.sin(p * 52) * win(p, 0.08, 0.62),
      flipR: 1.1 * Math.sin(p * 52) * win(p, 0.08, 0.62),
      y: 0.1 * win(p, 0.22, 0.68),
      squashDelta: -0.08 * win(p, 0.68, 0.82),
    }),
  },
  {
    name: "peck_nod",
    duration: 2.2,
    weight: 1,
    pose: (p) => ({
      // Turns toward the panel edge (the dock sits to its right) and pecks
      // three times: anticipation lean, nods, settle back.
      rotY: 0.5 * plateau(p, 0.05, 0.2, 0.78, 0.95),
      rotX: (0.22 * Math.max(0, Math.sin((p - 0.22) * Math.PI * 6)) + 0.04) * plateau(p, 0.18, 0.26, 0.72, 0.85),
      squashDelta: -0.03 * plateau(p, 0.18, 0.26, 0.72, 0.85),
    }),
  },
  {
    name: "blink_stretch",
    duration: 2.8,
    weight: 1,
    pose: (p) => ({
      // A slow contented blink that melts into a gentle upward stretch.
      eyesClosed: plateau(p, 0.05, 0.3, 0.55, 0.8),
      squashDelta: 0.1 * win(p, 0.3, 0.85),
      rotX: -0.06 * win(p, 0.3, 0.85),
      flipL: 0.5 * win(p, 0.35, 0.85),
      flipR: 0.5 * win(p, 0.35, 0.85),
    }),
  },
  {
    name: "notice_wave",
    duration: 2.4,
    weight: 3, // the friendliest one, so it comes up most
    pose: (p) => ({
      // Notices the user: turns toward the cursor (gazeFollow drives the
      // turn), then one small friendly wave with the right wing.
      gazeFollow: plateau(p, 0.05, 0.2, 0.85, 0.98),
      flipR: (1.4 + 0.3 * Math.sin(p * 30)) * plateau(p, 0.28, 0.4, 0.7, 0.88),
      headTilt: 0.12 * plateau(p, 0.22, 0.4, 0.7, 0.9),
      rotZ: -0.04 * plateau(p, 0.28, 0.4, 0.7, 0.88),
    }),
  },
  {
    name: "faceplant",
    duration: 2.8,
    weight: 0.5,
    pose: (p) => ({
      // Trips, lies there a beat, pops back up and shakes it off.
      rotX: 0.95 * plateau(p, 0.08, 0.2, 0.5, 0.62),
      y: -0.06 * plateau(p, 0.08, 0.2, 0.5, 0.62),
      flipL: 1.4 * win(p, 0.06, 0.24),
      flipR: 1.4 * win(p, 0.06, 0.24),
      eyesClosed: plateau(p, 0.18, 0.22, 0.5, 0.58),
      rotY: 0.3 * Math.sin((p - 0.66) * 60) * win(p, 0.66, 0.9),
      squashDelta: -0.1 * win(p, 0.55, 0.68),
      sparkle: p >= 0.62 && p <= 0.66,
    }),
  },
  {
    name: "barrel_roll",
    duration: 1.8,
    weight: 0.45,
    pose: (p) => ({
      squashDelta: -0.12 * win(p, 0, 0.2) - 0.1 * win(p, 0.82, 0.96),
      y: 0.22 * win(p, 0.2, 0.84),
      rotZ: p >= 0.25 && p < 0.78 ? Math.PI * 2 * easeInOutCubic((p - 0.25) / 0.53) : p >= 0.78 ? Math.PI * 2 : 0,
      flipL: 1.2 * win(p, 0.2, 0.8),
      flipR: 1.2 * win(p, 0.2, 0.8),
    }),
  },
  {
    name: "moonwalk",
    duration: 3.4,
    weight: 0.45,
    pose: (p) => {
      const slide = plateau(p, 0.05, 0.12, 0.88, 0.95);
      const step = Math.sin(p * 44);
      return {
        rotY: 0.75 * slide, // faces right while gliding left
        x: -0.32 * Math.sin(Math.PI * p) * slide,
        footL: 0.06 * Math.max(0, step) * slide,
        footR: 0.06 * Math.max(0, -step) * slide,
        rotX: -0.08 * slide,
        flipR: 0.6 * slide,
      };
    },
  },
];

// Deterministic PRNG so blink/weight-shift schedules are stable per mount.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Soft radial texture (shadow, cheeks, sparkles, thought dots, error cloud).
function makeSoftTexture(): THREE.CanvasTexture {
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
// strip light on the right, and the bird's own shade on the floor.
function makeStudio(renderer: THREE.WebGLRenderer, colors: BirdColors): THREE.WebGLRenderTarget {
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

// The same bird as a flat drawing, for browsers without WebGL.
function FlatBird({ colors, headgear, glasses }: Pick<BotTuning, "colors" | "headgear" | "glasses">) {
  const id = useId();
  const ref = (name: string) => `url(#${id}${name})`;
  const { body, shade, lit, belly, tips, rim } = colors;
  return (
    <svg viewBox="0 0 100 100" aria-hidden="true" className="absolute inset-0 h-full w-full overflow-visible">
      <defs>
        {/* The light sits up and to the left, as in the 3D version. */}
        <radialGradient id={`${id}head`} cx="0.33" cy="0.22" r="0.88">
          <stop offset="0" stopColor={lit} />
          <stop offset="0.38" stopColor={body} />
          <stop offset="0.62" stopColor={body} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
        <radialGradient id={`${id}body`} cx="0.4" cy="0.6" r="0.62">
          <stop offset="0.3" stopColor={body} />
          <stop offset="1" stopColor={shade} />
        </radialGradient>
        <radialGradient id={`${id}belly`} cx="0.4" cy="0.45" r="0.75">
          <stop offset="0.4" stopColor={belly} />
          <stop offset="1" stopColor={body} />
        </radialGradient>
        <linearGradient id={`${id}chin`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={shade} stopOpacity="0.75" />
          <stop offset="0.45" stopColor={shade} stopOpacity="0" />
        </linearGradient>
        <linearGradient id={`${id}wingL`} gradientUnits="userSpaceOnUse" x1="34" y1="65" x2="29" y2="77">
          <stop offset="0" stopColor={shade} stopOpacity="0.8" />
          <stop offset="0.3" stopColor={body} />
          <stop offset="0.75" stopColor={body} />
          <stop offset="0.9" stopColor={tips} />
        </linearGradient>
        <linearGradient id={`${id}wingR`} gradientUnits="userSpaceOnUse" x1="66" y1="65" x2="77" y2="54">
          <stop offset="0" stopColor={shade} stopOpacity="0.8" />
          <stop offset="0.3" stopColor={body} />
          <stop offset="0.75" stopColor={body} />
          <stop offset="0.9" stopColor={tips} />
        </linearGradient>
        <radialGradient id={`${id}gloss`}>
          <stop offset="0" stopColor="#fff" stopOpacity="0.75" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}ground`}>
          <stop offset="0" stopColor={shade} stopOpacity="0.5" />
          <stop offset="1" stopColor={shade} stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="53" cy="90" rx="29" ry="6" fill={ref("ground")} />
      <path d="M31 72 L15 66 L17 77 Z" fill={shade} stroke={shade} strokeWidth="5" strokeLinejoin="round" />
      <path d="M15 66 L17 77" stroke={tips} strokeWidth="5" strokeLinecap="round" />
      {headgear === "crest" ? (
        <>
          <path d="M48 20L42 13M48 20L55 13M48 20L48 9" stroke={body} strokeWidth="6" strokeLinecap="round" />
          <path d="M42 13h0M55 13h0M48 9h0" stroke={tips} strokeWidth="6" strokeLinecap="round" />
        </>
      ) : (
        <>
          <path d="M50 19L52 9" stroke={shade} strokeWidth="2.2" strokeLinecap="round" />
          <circle cx="52" cy="8" r="3.4" fill={tips} />
        </>
      )}
      <path d="M41 88h5M54 88h5" stroke="#E0A85A" strokeWidth="7" strokeLinecap="round" />
      <path d="M42 58H58Q67 60 67 74Q66 86 50 86Q34 86 33 74Q33 60 42 58Z" fill={ref("body")} />
      <ellipse cx="49" cy="73" rx="11.5" ry="11.5" fill={ref("belly")} />
      <path d="M42 58H58Q67 60 67 74Q66 86 50 86Q34 86 33 74Q33 60 42 58Z" fill={ref("chin")} />
      <path d="M34 65L29 76" stroke={ref("wingL")} strokeWidth="9" strokeLinecap="round" />
      <path d="M66 65L76 55" stroke={ref("wingR")} strokeWidth="9" strokeLinecap="round" />
      <rect x="23" y="18" width="54" height="44" rx="21" fill={ref("head")} />
      <path d="M66 23.5Q75 29 75 40Q75 50 68 56" fill="none" stroke={rim} strokeWidth="1.4" strokeLinecap="round" opacity="0.4" />
      <ellipse cx="38" cy="26" rx="9" ry="5" fill={ref("gloss")} transform="rotate(-22 38 26)" />
      <ellipse cx="33" cy="48" rx="4" ry="2.6" fill="#F08C7A" opacity="0.5" />
      <ellipse cx="67" cy="48" rx="4" ry="2.6" fill="#F08C7A" opacity="0.5" />
      {glasses && <path d="M33 42a7 7 0 1 0 14 0a7 7 0 1 0-14 0M53 42a7 7 0 1 0 14 0a7 7 0 1 0-14 0M47 41q3-2.5 6 0" fill="none" stroke="#2A2723" strokeWidth="1.6" />}
      <circle cx="40" cy="42" r="2.9" fill="#1C1D1A" />
      <circle cx="60" cy="42" r="2.9" fill="#1C1D1A" />
      <circle cx="39.1" cy="41" r="0.9" fill="#fff" />
      <circle cx="59.1" cy="41" r="0.9" fill="#fff" />
      <path d="M45.5 46.5H54.5L50 51.5Z" fill="#E0A85A" stroke="#E0A85A" strokeWidth="2" strokeLinejoin="round" />
      <path d="M46 54.5Q50 57.5 54 54.5" fill="none" stroke="#1C1D1A" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}

export function GuideBird3D({
  state,
  onClick,
  size = BOT_SIZE_PX,
  title,
  tuning,
  registerApi,
}: {
  state: GuideBirdState;
  onClick?: () => void;
  size?: number;
  title?: string;
  tuning?: Partial<BotTuning>;
  // Lets the guide fire antics on demand by name.
  registerApi?: (api: BotApi | null) => void;
}) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const stateRef = useRef<GuideBirdState>(state);
  const stateEnteredAtRef = useRef<number>(0);
  const tuningRef = useRef<BotTuning>({ ...BOT_DEFAULTS, ...tuning });
  const [noWebGL, setNoWebGL] = useState(false);

  useEffect(() => {
    if (stateRef.current !== state) {
      stateRef.current = state;
      stateEnteredAtRef.current = performance.now();
    }
  }, [state]);

  useEffect(() => {
    tuningRef.current = { ...BOT_DEFAULTS, ...tuning };
  }, [tuning]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 20);
    // A slight three-quarter view from above so the body reads as a volume
    // (top of the head, one flank) rather than a flat front.
    camera.position.set(0.85, 0.75, 4.45);
    camera.lookAt(0, 0.0, 0);

    // No WebGL (disabled, blocked, or a lost context): fall back to the flat
    // bird below instead of throwing and taking the page down with it.
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      setNoWebGL(true);
      return;
    }
    // Neutral keeps the toy's colors as picked; filmic curves gray them out.
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, PIXEL_RATIO_CAP));
    // The canvas is taller than the bird's box and overflows upward. The box
    // keeps its size and takes the clicks.
    const room = Math.round(size * HEADROOM);
    camera.setViewOffset(size, size, 0, -room, size, size + room);
    renderer.setSize(size, size + room);
    renderer.domElement.style.position = "absolute";
    renderer.domElement.style.bottom = "0";
    renderer.domElement.style.pointerEvents = "none";
    mount.appendChild(renderer.domElement);

    const disposables: { dispose(): void }[] = [];
    const track = <T extends { dispose(): void }>(x: T): T => {
      disposables.push(x);
      return x;
    };

    // A toy-photo rig: a warm key from the upper left that casts real shadows, a
    // low sky fill whose underside is the bird's own cool shade (so shadows stay
    // colorful, not gray), and a small studio for the gloss to reflect.
    const look = tuningRef.current;
    scene.add(new THREE.HemisphereLight(0xffffff, new THREE.Color(look.colors.shade), 1.5));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.6);
    key.position.set(-2.6, 3.8, 3.1);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    key.shadow.radius = 5;
    key.shadow.normalBias = 0.03;
    Object.assign(key.shadow.camera, { left: -1.8, right: 1.8, top: 1.8, bottom: -1.8, near: 1, far: 10 });
    scene.add(key);
    track(key.shadow);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    scene.environment = track(makeStudio(renderer, look.colors)).texture;
    scene.environmentIntensity = 0.75;

    const softTex = track(makeSoftTexture());

    // Scene graph: root sits at the GROUND so squash pivots at the feet, not
    // the belly. content holds the body one lift up.
    const GROUND_Y = -1.02;
    const BODY_LIFT = 0.9;
    const root = new THREE.Group();
    root.position.set(0, GROUND_Y, 0);
    scene.add(root);
    const content = new THREE.Group();
    content.position.y = BODY_LIFT;
    root.add(content);
    const lean = new THREE.Group(); // rotZ/rotX pose leans
    content.add(lean);

    // The figure. Its origin is the ground; lean pivots at mid height, so
    // spins and rolls turn about the middle.
    const bird = buildBird(
      { colors: look.colors, headgear: look.headgear, glasses: look.glasses },
      softTex,
      track,
    );
    bird.figure.position.y = -BODY_LIFT;
    lean.add(bird.figure);
    for (const e of bird.eyes) e.group.scale.setScalar(look.eyeSize);
    bird.head.rotation.z = look.headTilt;
    const [eyeL, eyeR] = bird.eyes;
    // Wing angles are measured away from the body: 0 hangs straight down, and
    // about 2.1 is as high as a wing goes before it meets the head.
    const WING_REST = 0.42;
    const WING_MAX = 2.15;
    const TAIL_Z = bird.tail.rotation.z;
    const SHOULDER_X = bird.wingR.position.x;
    const poseWing = (wing: THREE.Group, side: -1 | 1, angle: number) => {
      const a = Math.min(WING_MAX, Math.max(-0.1, angle));
      wing.rotation.z = side * a;
      // A raised wing reaches out and stretches a little, so it clears the big
      // head and a wave can be seen.
      const lift = smoothstep(0.9, 1.9, a);
      wing.position.x = side * (SHOULDER_X + 0.1 * lift);
      wing.scale.setScalar(1 + 0.22 * lift);
    };
    const poseWings = (l: number, r: number) => {
      poseWing(bird.wingL, -1, l);
      poseWing(bird.wingR, 1, r);
    };
    poseWings(WING_REST, WING_REST);

    // Ground shadow: soft ellipse that widens on squash, fades on jumps.
    const shadowColor = new THREE.Color(look.colors.shade).multiplyScalar(0.25);
    const shadowGeo = track(new THREE.PlaneGeometry(1, 1));
    const shadowMat = track(new THREE.MeshBasicMaterial({ map: softTex, color: shadowColor, transparent: true, opacity: SHADOW_OPACITY, depthWrite: false }));
    const shadow = new THREE.Mesh(shadowGeo, shadowMat);
    shadow.rotation.x = -Math.PI / 2;
    shadow.position.set(0, GROUND_Y + 0.005, 0.1);
    shadow.scale.set(1.5, 1.0, 1);
    scene.add(shadow);
    // A small dark core right under the feet, which is what makes it stand on
    // the page. A child, so it follows and fades with the wide one.
    const coreMat = track(shadowMat.clone());
    coreMat.opacity = CORE_OPACITY;
    const core = new THREE.Mesh(shadowGeo, coreMat);
    core.position.z = 0.002;
    core.scale.set(0.66, 0.6, 1);
    shadow.add(core);

    // Thinking dots, error cloud, success sparkles: small sprite effects.
    const dotMats: THREE.SpriteMaterial[] = [];
    const dots: THREE.Sprite[] = [];
    for (let i = 0; i < 3; i++) {
      const m = track(new THREE.SpriteMaterial({ map: softTex, color: 0xdfe7ee, transparent: true, opacity: 0, depthWrite: false }));
      dotMats.push(m);
      const d = new THREE.Sprite(m);
      d.position.set(0.72 + i * 0.17, HEAD_Y + 0.42 + i * 0.12, 0.2);
      d.scale.setScalar(0.09 + i * 0.02);
      root.add(d);
      dots.push(d);
    }
    const cloudMat = track(new THREE.SpriteMaterial({ map: softTex, color: 0x8a95a0, transparent: true, opacity: 0, depthWrite: false }));
    const errorCloud = new THREE.Sprite(cloudMat);
    errorCloud.position.set(0, HEAD_Y + 0.8, 0);
    errorCloud.scale.set(0.5, 0.32, 1);
    root.add(errorCloud);
    const SPARKLE_COUNT = 5;
    const sparkles: { sprite: THREE.Sprite; mat: THREE.SpriteMaterial; dir: THREE.Vector3 }[] = [];
    const sparkleRand = mulberry32(777);
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const m = track(new THREE.SpriteMaterial({ map: softTex, color: 0x7fe0a8, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
      const s = new THREE.Sprite(m);
      s.scale.setScalar(0.1);
      root.add(s);
      sparkles.push({
        sprite: s,
        mat: m,
        dir: new THREE.Vector3(sparkleRand() * 2 - 1, 0.6 + sparkleRand() * 0.7, sparkleRand() * 0.6 - 0.3).normalize(),
      });
    }

    // -----------------------------------------------------------------------
    // Animation. Continuous values ease toward per-state targets; one-shot
    // beats (success jump, blink) run on small local timelines.
    // -----------------------------------------------------------------------
    const rand = mulberry32(20260819);
    let nextBlinkAt = performance.now() + 2000;
    let blinkQueue = 0;
    let blinkStart = 0;
    let nextShiftAt = performance.now() + 4000;
    let shiftDir = 1;
    let hovered = false;
    const gaze = new THREE.Vector2(0, 0);

    const cur = {
      squash: 1, // scale-Y factor; X/Z compensate for volume
      y: 0,
      rotZ: 0,
      rotX: 0,
      rotY: 0, // antic body turn (spin, look-around, cursor follow)
      flipL: WING_REST,
      flipR: WING_REST,
      headTilt: look.headTilt,
      headNod: 0,
      eyeArc: 0, // 0 open eyes, 1 happy arcs (crossfaded by visibility swap at 0.5)
      eyeSad: 0, // 0..1 outer-corner-down rotation
      eyeOpen: 1, // blink scale
      dotsOpacity: 0,
      cloudOpacity: 0,
      hoverScale: 1,
    };

    const setEyes = (arc: boolean) => {
      eyeL.open.visible = !arc;
      eyeR.open.visible = !arc;
      eyeL.arc.visible = arc;
      eyeR.arc.visible = arc;
    };

    let sparkleStart = -1;

    // -----------------------------------------------------------------------
    // ANTICS ENGINE. Idle-only by default; real states always win: an antic
    // in progress fades out over ~250ms instead of cutting. Never the same
    // antic twice in a row.
    // -----------------------------------------------------------------------
    let activeAntic: AnticDef | null = null;
    let anticStart = 0;
    let anticSeed = 0;
    let anticFade = 0;
    let anticForced = false; // an antic the guide fires plays even outside idle
    let lastAnticName = "";
    let nextAnticAt = performance.now() + 5000;
    const pickAntic = (prof: BotProfile): AnticDef => {
      const pool = ANTICS.filter((a) => a.weight > 0 && a.name !== lastAnticName);
      const weights = pool.map((a) => a.weight * (prof.anticWeights[a.name] ?? 1));
      const total = weights.reduce((s, w) => s + w, 0);
      let r = rand() * total;
      for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
      }
      return pool[pool.length - 1];
    };
    const startAntic = (def: AnticDef, forced: boolean) => {
      activeAntic = def;
      anticStart = performance.now();
      anticSeed = rand();
      anticForced = forced;
      lastAnticName = def.name;
    };

    // -----------------------------------------------------------------------
    // WADDLE ENGINE. Wanders a short distance during idle, stays inside the
    // container with a margin, and every target is pulled toward center so it
    // never parks in a corner.
    // -----------------------------------------------------------------------
    let posX = 0;
    let posZ = 0;
    let yaw = 0;
    let walkPhase = 0;
    let walkAmp = 0; // eases 0..1 so the waddle starts and stops softly
    let wandering = false;
    let wanderX = 0;
    let wanderZ = 0;
    let nextWanderAt = performance.now() + 4000;
    const feetBaseY = bird.feet.map((f) => f.position.y);

    registerApi?.({
      fireAntic: (name: string) => {
        const def = ANTICS.find((a) => a.name === name);
        if (def && !reducedMotion) startAntic(def, true);
      },
      antics: ANTICS.map((a) => a.name),
    });

    let raf = 0;
    let disposed = false;
    let lastT = performance.now();
    let lastState: GuideBirdState = stateRef.current;

    const animate = () => {
      if (disposed) return;
      raf = requestAnimationFrame(animate);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastT) / 1000);
      lastT = now;
      const t = tuningRef.current;
      const s = stateRef.current;
      if (s !== lastState) {
        lastState = s;
        if (s === "success") sparkleStart = -1;
      }
      const sinceEntry = (now - stateEnteredAtRef.current) / 1000;
      // Personality: a coefficient set over the same parameters. When the lab
      // is actually working (loading/thinking), focus wins the coefficients.
      const profName: BotProfileName = PROFILE_FOLLOWS_LAB_STATE && (s === "loading" || s === "thinking") ? "focused" : t.profile;
      const prof = PROFILES[profName];
      const k = 1 - Math.exp(-POSE_RATE * prof.poseRateMult * dt); // ~250ms crossfade

      // Per-state targets.
      let tgSquash = 1;
      let tgY = 0;
      let tgRotZ = 0;
      let tgRotX = 0;
      let tgFlipL = WING_REST;
      let tgFlipR = WING_REST;
      let tgTilt = t.headTilt;
      let tgNod = 0;
      let tgArc = 0;
      let tgSad = 0;
      let tgDots = 0;
      let tgCloud = 0;

      const breath = 1 + BREATH_AMPLITUDE * 0.5 * (1 + Math.sin((now / 1000 / (BREATH_PERIOD_S / Math.max(0.2, t.breathingSpeed * prof.breathMult))) * Math.PI * 2));

      if (s === "idle") {
        tgSquash = breath;
        if (now > nextShiftAt) {
          nextShiftAt = now + (WEIGHT_SHIFT_S + (rand() * 4 - 2)) * 1000;
          shiftDir = -shiftDir;
        }
        tgRotZ = shiftDir * WEIGHT_SHIFT_RAD;
        tgTilt = t.headTilt - shiftDir * HEAD_TILT_RAD; // the head tips the other way, as birds do
        tgNod = 0.03 * Math.sin(now / 900);
        tgFlipL = WING_REST + 0.06 * Math.sin(now / 1300);
        tgFlipR = WING_REST + 0.06 * Math.sin(now / 1300 + 1.1);
      } else if (s === "thinking") {
        tgSquash = breath;
        tgRotX = -THINK_TILT_RAD * 0.7; // lean back
        tgRotZ = THINK_TILT_RAD; // tilt
        tgFlipR = 2 + 0.12 * Math.sin(now / 160); // scratching its head
        tgTilt = t.headTilt - THINK_TILT_RAD;
        tgNod = -0.08; // looking up for the answer
        tgDots = 1;
      } else if (s === "loading") {
        const p = (sinceEntry % LOAD_BOUNCE_PERIOD_S) / LOAD_BOUNCE_PERIOD_S;
        tgY = t.bounceAmplitude * LOAD_BOUNCE_HEIGHT * 4 * p * (1 - p);
        const impact = Math.exp(-Math.pow(Math.min(p, 1 - p) / 0.07, 2));
        tgSquash = 1 + 0.08 * Math.sin(Math.PI * p) - LOAD_SQUASH * impact;
        tgArc = 1;
        const flap = 0.32 * Math.sin(Math.PI * 2 * p);
        tgFlipL = WING_REST + 0.45 + flap;
        tgFlipR = WING_REST + 0.45 + flap;
      } else if (s === "success") {
        const p = Math.min(1, sinceEntry / SUCCESS_TOTAL_S);
        tgArc = 1;
        tgFlipL = 2.05; // both wings up
        tgFlipR = 2.05;
        if (p < 0.18) {
          const q = easeInOutCubic(p / 0.18);
          tgSquash = 1 - 0.15 * q; // anticipation crouch
        } else if (p < 0.55) {
          const q = easeOutCubic((p - 0.18) / 0.37);
          tgY = t.bounceAmplitude * SUCCESS_JUMP * q;
          tgSquash = 0.85 + 0.27 * q; // stretch at the apex
          if (sparkleStart < 0 && p > 0.4) sparkleStart = now;
        } else if (p < 0.82) {
          const q = easeInCubic((p - 0.55) / 0.27);
          tgY = t.bounceAmplitude * SUCCESS_JUMP * (1 - q);
          tgSquash = 1.12 - 0.24 * q; // land into squash
        } else {
          tgSquash = 0.88 + 0.12 * easeOutCubic((p - 0.82) / 0.18);
        }
        if (p >= 1) {
          tgArc = 0;
          tgFlipL = WING_REST;
          tgFlipR = WING_REST;
          tgSquash = breath;
        }
      } else if (s === "error") {
        tgSquash = ERROR_DEFLATE + 0.015 * Math.sin((sinceEntry / ERROR_BOB_S) * Math.PI * 2); // deflated slow bob
        tgFlipL = 0.1; // drooped
        tgFlipR = 0.1;
        tgNod = 0.14; // chin down
        tgSad = 1;
        tgCloud = 1;
      }

      // ---------------------------------------------------------------------
      // WADDLE (idle only; real states pull the bot back toward center).
      // ---------------------------------------------------------------------
      let wRoll = 0;
      let wBob = 0;
      let wLean = 0;
      let wFlip = 0;
      let wSquash = 0;
      let footL = 0;
      let footR = 0;
      let targetYaw = 0;
      const waddling = s === "idle" && t.waddle && !reducedMotion && !activeAntic;
      if (waddling && !wandering && now >= nextWanderAt) {
        const R = Math.max(0.1, t.wanderRadius * prof.wanderMult);
        // Center pull: targets shrink toward 0 so it never parks in a corner.
        wanderX = Math.max(-(R - WANDER_MARGIN), Math.min(R - WANDER_MARGIN, (rand() * 2 - 1) * R * (1 - WANDER_CENTER_PULL)));
        wanderZ = (rand() * 2 - 1) * R * WANDER_Z_FACTOR * (1 - WANDER_CENTER_PULL);
        wandering = true;
      }
      if (wandering && waddling) {
        const dx = wanderX - posX;
        const dz = wanderZ - posZ;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.03) {
          if (rand() < WANDER_CHAIN_PROB) {
            // Chain into another leg: a direction change mid-wander.
            const R = Math.max(0.1, t.wanderRadius * prof.wanderMult);
            wanderX = Math.max(-(R - WANDER_MARGIN), Math.min(R - WANDER_MARGIN, (rand() * 2 - 1) * R * (1 - WANDER_CENTER_PULL)));
            wanderZ = (rand() * 2 - 1) * R * WANDER_Z_FACTOR * (1 - WANDER_CENTER_PULL);
          } else {
            wandering = false;
            nextWanderAt = now + (WANDER_INTERVAL_S_MIN + rand() * (WANDER_INTERVAL_S_MAX - WANDER_INTERVAL_S_MIN)) * 1000;
          }
        } else {
          const sp = WADDLE_MOVE_SPEED * t.waddleSpeed * prof.waddleSpeedMult;
          const step = Math.min(dist, sp * dt);
          posX += (dx / dist) * step;
          posZ += (dz / dist) * step;
          walkAmp += (1 - walkAmp) * Math.min(1, dt * 5); // ease into the walk
          targetYaw = Math.max(-WADDLE_MAX_YAW, Math.min(WADDLE_MAX_YAW, Math.atan2(dx, 0.9)));
        }
      } else {
        walkAmp += (0 - walkAmp) * Math.min(1, dt * 4); // settle softly
        if (s !== "idle") {
          wandering = false;
          posX += (0 - posX) * Math.min(1, dt * 2);
          posZ += (0 - posZ) * Math.min(1, dt * 2);
        }
      }
      if (walkAmp > 0.01) {
        walkPhase += dt * Math.PI * 2 * WADDLE_STEP_HZ * t.waddleSpeed * prof.waddleSpeedMult;
        const rollRad = ((t.waddleRollDeg * Math.PI) / 180) * prof.waddleAmplMult;
        const sPh = Math.sin(walkPhase);
        wRoll = sPh * rollRad * walkAmp;
        wBob = Math.abs(sPh) * WADDLE_BOB * prof.waddleAmplMult * walkAmp;
        wSquash = -0.05 * Math.pow(1 - Math.abs(sPh), 6) * walkAmp; // squash on each plant
        wLean = -WADDLE_LEAN * walkAmp; // lean into the walk
        wFlip = Math.sin(walkPhase + Math.PI) * WADDLE_FLIPPER_SWING * walkAmp; // counter-swing
        footL = Math.max(0, sPh) * WADDLE_FOOT_LIFT * walkAmp;
        footR = Math.max(0, -sPh) * WADDLE_FOOT_LIFT * walkAmp;
      }
      yaw += (targetYaw - yaw) * Math.min(1, dt * WADDLE_TURN_RATE);
      // Hard bound: the bot is always fully visible in its home region.
      {
        const maxR = Math.max(0.1, t.wanderRadius * prof.wanderMult);
        posX = Math.max(-maxR, Math.min(maxR, posX));
        posZ = Math.max(-maxR * WANDER_Z_FACTOR, Math.min(maxR * WANDER_Z_FACTOR, posZ));
      }

      // ---------------------------------------------------------------------
      // ANTICS (idle only unless the guide fires one). Real states always
      // win: the fade takes an in-progress antic out over ~250ms.
      // ---------------------------------------------------------------------
      if (s === "idle" && !reducedMotion && !activeAntic && now >= nextAnticAt && t.anticFrequency > 0) {
        startAntic(pickAntic(prof), false);
        nextAnticAt =
          now +
          (((ANTIC_INTERVAL_S_MIN + rand() * (ANTIC_INTERVAL_S_MAX - ANTIC_INTERVAL_S_MIN)) * prof.anticIntervalMult) /
            Math.max(0.1, t.anticFrequency)) *
            1000;
      }
      let aPose: AnticPose = {};
      const anticAllowed = activeAntic !== null && (s === "idle" || anticForced);
      anticFade += ((anticAllowed ? 1 : 0) - anticFade) * Math.min(1, dt * ANTIC_FADE_RATE);
      if (activeAntic) {
        const ap = (now - anticStart) / (activeAntic.duration * 1000);
        if (ap >= 1) {
          activeAntic = null;
          anticForced = false;
          // Full turns (spin, barrel roll) end a whole turn away from rest;
          // drop the turn so the ease back does not unwind it.
          const TURN = Math.PI * 2;
          cur.rotY -= TURN * Math.round(cur.rotY / TURN);
          cur.rotZ -= TURN * Math.round(cur.rotZ / TURN);
        } else {
          aPose = activeAntic.pose(ap, anticSeed);
          if (!anticAllowed && anticFade < 0.02) {
            activeAntic = null;
            anticForced = false;
            aPose = {};
          }
        }
      }
      const af = anticFade;
      if (aPose.sparkle && now - sparkleStart > 700) sparkleStart = now;

      // Compose waddle + antic over the state targets.
      tgSquash += wSquash + (aPose.squashDelta ?? 0) * af;
      tgY += wBob + (aPose.y ?? 0) * af;
      tgRotZ += wRoll + (aPose.rotZ ?? 0) * af;
      tgRotX += wLean + (aPose.rotX ?? 0) * af;
      tgFlipL += wFlip + (aPose.flipL ?? 0) * af;
      tgFlipR += -wFlip + (aPose.flipR ?? 0) * af;
      tgTilt += (aPose.headTilt ?? 0) * af;
      tgNod += (aPose.headNod ?? 0) * af;
      const tgRotY = (aPose.rotY ?? 0) * af + gaze.x * 0.45 * (aPose.gazeFollow ?? 0) * af;

      // Ease everything (crossfade, never cut).
      cur.squash += (tgSquash - cur.squash) * k;
      cur.y += (tgY - cur.y) * (s === "loading" || s === "success" ? 1 : k); // timeline states own their y exactly
      cur.rotZ += (tgRotZ - cur.rotZ) * k;
      cur.rotX += (tgRotX - cur.rotX) * k;
      cur.rotY += (tgRotY - cur.rotY) * k;
      cur.flipL += (tgFlipL - cur.flipL) * k;
      cur.flipR += (tgFlipR - cur.flipR) * k;
      cur.headTilt += (tgTilt - cur.headTilt) * k * 0.6; // the head follows a beat late
      cur.headNod += (tgNod - cur.headNod) * k * 0.6;
      cur.eyeArc += (tgArc - cur.eyeArc) * k;
      cur.eyeSad += (tgSad - cur.eyeSad) * k;
      cur.dotsOpacity += (tgDots - cur.dotsOpacity) * k;
      cur.cloudOpacity += (tgCloud - cur.cloudOpacity) * k;
      cur.hoverScale += ((hovered ? HOVER_SCALE : 1) - cur.hoverScale) * k;

      // Blink scheduling (idle and thinking only; error holds lids low).
      if (s === "idle" || s === "thinking") {
        if (now >= nextBlinkAt && blinkQueue === 0) {
          blinkQueue = rand() < DOUBLE_BLINK_CHANCE ? 2 : 1;
          blinkStart = now;
          nextBlinkAt = now + ((BLINK_MIN_S + rand() * (BLINK_MAX_S - BLINK_MIN_S)) * 1000) / prof.blinkMult;
        }
      }
      let eyeOpenTarget = 1;
      if (blinkQueue > 0) {
        const bp = (now - blinkStart) / 1000;
        const one = BLINK_CLOSE_S * 2;
        if (bp < BLINK_CLOSE_S) eyeOpenTarget = 1 - easeInOutCubic(bp / BLINK_CLOSE_S);
        else if (bp < one) eyeOpenTarget = easeInOutCubic((bp - BLINK_CLOSE_S) / BLINK_CLOSE_S);
        else {
          blinkQueue -= 1;
          blinkStart = now + 70; // beat between the two blinks of a pair
        }
      }
      if (s === "error") eyeOpenTarget = 0.55; // heavy-lidded sad
      if (aPose.eyesClosed) eyeOpenTarget = Math.min(eyeOpenTarget, 1 - aPose.eyesClosed * af);
      cur.eyeOpen += (eyeOpenTarget - cur.eyeOpen) * Math.min(1, dt * 40);

      // Apply pose. Squash preserves volume: X/Z widen as Y compresses. The
      // waddle owns root x/z; the yaw turns the whole content group.
      const sq = Math.max(0.5, cur.squash);
      const xz = cur.hoverScale / Math.sqrt(sq);
      // build stretches from the ground up, so the feet stay planted.
      const bw = 1 / Math.sqrt(t.build);
      root.scale.set(xz * bw, sq * cur.hoverScale * t.build, xz * bw);
      root.position.set(posX + (aPose.x ?? 0) * af, GROUND_Y + cur.y, posZ);
      content.rotation.y = yaw;
      lean.rotation.z = cur.rotZ;
      lean.rotation.x = cur.rotX;
      lean.rotation.y = cur.rotY;
      poseWings(cur.flipL, cur.flipR);
      bird.head.rotation.z = cur.headTilt;
      bird.head.rotation.x = cur.headNod;
      bird.head.position.y = HEAD_Y + 0.012 * Math.sin(now / 700);
      bird.tail.rotation.z = TAIL_Z + 0.08 * Math.sin(now / 520) + 0.25 * walkAmp * Math.sin(walkPhase);
      bird.mouth.scale.y = 1 - 1.7 * cur.eyeSad; // the smile turns over
      bird.feet[0].position.y = feetBaseY[0] + footL + (aPose.footL ?? 0) * af;
      bird.feet[1].position.y = feetBaseY[1] + footR + (aPose.footR ?? 0) * af;

      // Eyes: arcs crossfade with open eyes at the halfway point; sad tilts
      // outer corners down; gaze shifts the whole face subtly (antic
      // cursor-follow boosts the gaze weight).
      setEyes(cur.eyeArc > 0.5);
      const gazeBoost = 1 + 3 * (aPose.gazeFollow ?? 0) * af;
      const thinkLook = s === "thinking" ? 0.06 : 0;
      for (const e of [eyeL, eyeR]) {
        e.open.scale.y = Math.max(0.06, cur.eyeOpen);
        e.group.rotation.z = e.side * -0.24 * cur.eyeSad;
        e.group.position.x = e.x + gaze.x * GAZE_RANGE * gazeBoost - (s === "thinking" ? 0.03 : 0);
        e.group.position.y = e.y + gaze.y * GAZE_RANGE * gazeBoost + thinkLook;
      }

      // Effects.
      for (let i = 0; i < dots.length; i++) {
        dotMats[i].opacity = cur.dotsOpacity * (0.35 + 0.3 * Math.sin(now / 400 + i * 0.9));
        dots[i].position.y = HEAD_Y + 0.42 + i * 0.12 + 0.02 * Math.sin(now / 600 + i);
      }
      cloudMat.opacity = cur.cloudOpacity * 0.55;
      errorCloud.position.y = HEAD_Y + 0.8 + 0.02 * Math.sin(now / 900);
      if (sparkleStart > 0) {
        const sp = (now - sparkleStart) / 600;
        if (sp > 1) sparkleStart = 0;
        else {
          for (const sk of sparkles) {
            sk.mat.opacity = 0.9 * Math.min(1.5, prof.sparkleMult) * (1 - easeInCubic(sp));
            sk.sprite.position.copy(sk.dir).multiplyScalar(0.6 + sp * 0.9);
            sk.sprite.position.y += BODY_LIFT + 0.4;
            sk.sprite.scale.setScalar(0.08 + 0.1 * easeOutCubic(sp));
          }
        }
      } else {
        for (const sk of sparkles) sk.mat.opacity = 0;
      }

      // Shadow follows squash and altitude.
      const jumpNorm = clamp01(cur.y / (SUCCESS_JUMP || 1));
      shadow.position.set(posX, GROUND_Y + 0.005, 0.1 + posZ); // the shadow travels with the waddle
      shadow.scale.set(1.5 * (1 + (1 - sq) * 0.6) * (1 - 0.22 * jumpNorm), 1.0 * (1 + (1 - sq) * 0.6) * (1 - 0.22 * jumpNorm), 1);
      shadowMat.opacity = SHADOW_OPACITY * (1 - 0.55 * jumpNorm);
      coreMat.opacity = CORE_OPACITY * (1 - 0.85 * jumpNorm);

      renderer.render(scene, camera);
    };

    // Reduced motion: one static pose per state, no loop.
    const renderStatic = () => {
      const st = stateRef.current;
      cur.hoverScale = 1;
      const b = tuningRef.current.build;
      root.scale.set(1 / Math.sqrt(b), b, 1 / Math.sqrt(b));
      lean.rotation.set(0, 0, 0);
      poseWings(WING_REST, WING_REST);
      bird.mouth.scale.y = st === "error" ? -0.7 : 1;
      setEyes(st === "loading" || st === "success");
      eyeL.open.scale.y = 1;
      eyeR.open.scale.y = 1;
      cloudMat.opacity = st === "error" ? 0.55 : 0;
      for (const m of dotMats) m.opacity = st === "thinking" ? 0.5 : 0;
      if (st === "thinking") {
        lean.rotation.z = THINK_TILT_RAD;
        poseWings(WING_REST, 2);
      } else if (st === "success") {
        poseWings(2.05, 2.05);
      } else if (st === "error") {
        const bw = 1.02 / Math.sqrt(tuningRef.current.build);
        root.scale.set(bw, ERROR_DEFLATE * tuningRef.current.build, bw);
        poseWings(0.1, 0.1);
        eyeL.group.rotation.z = 0.24;
        eyeR.group.rotation.z = -0.24;
      }
      renderer.render(scene, camera);
    };

    const onPointerMove = (ev: PointerEvent) => {
      const rect = mount.getBoundingClientRect();
      gaze.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      gaze.y = -(((ev.clientY - rect.top) / rect.height) * 2 - 1);
    };
    const onEnter = () => {
      hovered = true;
    };
    const onLeave = () => {
      hovered = false;
      gaze.set(0, 0);
    };

    if (!reducedMotion) {
      mount.addEventListener("pointermove", onPointerMove);
      mount.addEventListener("pointerenter", onEnter);
      mount.addEventListener("pointerleave", onLeave);
      animate();
    } else {
      renderStatic();
      const interval = window.setInterval(() => {
        if (lastState !== stateRef.current) {
          lastState = stateRef.current;
          renderStatic();
        }
      }, 250);
      disposables.push({ dispose: () => window.clearInterval(interval) });
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (!reducedMotion) {
        mount.removeEventListener("pointermove", onPointerMove);
        mount.removeEventListener("pointerenter", onEnter);
        mount.removeEventListener("pointerleave", onLeave);
      }
      registerApi?.(null);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === mount) mount.removeChild(renderer.domElement);
    };
    // The scene mounts once per size; state and tuning flow through refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [size]);

  return (
    <div
      ref={mountRef}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-label={title ?? "site guide"}
      title={title ?? "site guide"}
      onClick={onClick}
      onKeyDown={(e) => {
        if (onClick && (e.key === "Enter" || e.key === " ")) onClick();
      }}
      className={`relative${onClick ? " cursor-pointer" : ""}`}
      style={{ width: size, height: size }}
    >
      {noWebGL && <FlatBird {...BOT_DEFAULTS} {...tuning} />}
    </div>
  );
}
