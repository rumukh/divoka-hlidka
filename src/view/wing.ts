import * as THREE from 'three';

import type { WingLook } from '../game/looks';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/**
 * A bat wing: arm and finger bones with a membrane between them. The geometry lies flat (x points
 * out from the shoulder, z forward); the vertex shader folds it at the joints, bends it for the wing
 * beat and lets the membrane belly out with the air.
 */

type V2 = readonly [number, number];
const S: V2 = [0, 0];
const E: V2 = [0.44, -0.22];
const W: V2 = [1.02, 0.42];
const ANKLE: V2 = [-0.12, -0.84];

interface Finger {
  tip: V2;
  bend: number;
  fold: number;
}
/** `fold` turns every finger until all of them lie side by side along the arm. */
const fingers = (...tips: readonly (readonly [x: number, z: number, bend: number])[]): Finger[] =>
  tips.map(([x, z, bend], k) => ({ tip: [x, z], bend, fold: ([-2.002, -2.003, -1.924, -1.885][k] as number) - Math.atan2(z - W[1], x - W[0]) }));

/** Outlines of the wings: that of the first bat, a long and narrow one for speed, a broad and round one. */
const SHAPES = {
  long: [
    { tip: [1.98, 0.36], bend: 0.05, fold: -1.94 },
    { tip: [2.72, -0.02], bend: 0.12, fold: -1.75 },
    { tip: [2.16, -1.0], bend: 0.1, fold: -1.03 },
    { tip: [1.2, -1.28], bend: 0.05, fold: -0.42 },
  ],
  narrow: fingers([2.06, 0.34, 0.05], [2.96, -0.12, 0.13], [2.02, -0.74, 0.08], [1.14, -0.98, 0.04]),
  broad: fingers([1.82, 0.32, 0.05], [2.44, -0.2, 0.14], [2.04, -1.14, 0.12], [1.12, -1.42, 0.06]),
} satisfies Record<string, readonly Finger[]>;
export type WingShape = keyof typeof SHAPES;

/** Distance from the shoulder to the tip. */
export const wingReach = (shape: WingShape): number => SHAPES[shape][1].tip[0] - 0.12;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp2 = (a: V2, b: V2, t: number): V2 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];

/** Point on finger `k` (0 = leading edge) at `t` from the wrist to the tip. */
function pointOn(f: Finger, t: number): V2 {
  const [x, z] = lerp2(W, f.tip, t);
  const dx = f.tip[0] - W[0];
  const dz = f.tip[1] - W[1];
  const length = Math.hypot(dx, dz);
  const bow = f.bend * Math.sin(Math.PI * t * 0.9);
  return [x - (dz / length) * bow, z + (dx / length) * bow];
}

function arm(t: number): V2 {
  return t < 0.42 ? lerp2(S, E, t / 0.42) : lerp2(E, W, (t - 0.42) / 0.58);
}

export function wingGeometry(shape: WingShape = 'long'): THREE.BufferGeometry {
  const tips: readonly Finger[] = SHAPES[shape];
  const finger = (k: number, t: number): V2 => pointOn(tips[k] as Finger, t);
  const position: number[] = [];
  /** x: billow, y: hand fold angle, z: forearm weight, w: upper arm weight. */
  const rig: number[] = [];
  /** x: bone (1) or membrane (0), y: distance to the trailing edge, z: panel number, w: across panel. */
  const info: number[] = [];
  const index: number[] = [];

  const grid = (
    nu: number,
    nv: number,
    panel: number,
    at: (u: number, v: number) => V2,
    joints: (u: number, v: number) => [number, number, number],
    billow: (u: number, v: number) => number,
    edge: (u: number, v: number) => number,
  ): void => {
    const start = position.length / 3;
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const u = i / nu;
        const v = j / nv;
        const [x, z] = at(u, v);
        position.push(x, 0, z);
        rig.push(billow(u, v), ...joints(u, v));
        info.push(0, edge(u, v), panel, u);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = start + j * (nu + 1) + i;
        const b = a + nu + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
  };

  // Between the fingers.
  for (let k = 0; k < 3; k++) {
    const scallop = [0.04, 0.13, 0.15][k] as number;
    const near = tips[k] as Finger;
    const far = tips[k + 1] as Finger;
    grid(
      k === 0 ? 5 : 12,
      16,
      k,
      (u, v) => {
        const w = v * (1 - scallop * 4 * u * (1 - u));
        return lerp2(finger(k, w), finger(k + 1, w), u);
      },
      (u) => [lerp(near.fold, far.fold, u), 1, 1],
      (u, v) => 4 * u * (1 - u) * v * (k === 0 ? 0.25 : 1),
      (_u, v) => v,
    );
  }
  // Between the arm, the last finger and the body.
  grid(
    18,
    16,
    3,
    (u, v) => {
      const top = arm(u);
      const last = finger(3, 1);
      const [bx, bz] = lerp2(ANKLE, last, u);
      const bow = 0.3 * 4 * u * (1 - u);
      const bottom: V2 = [bx, bz + bow * 0.62];
      const side = u > 0.999 ? finger(3, v) : lerp2(top, bottom, v);
      return side;
    },
    (u, v) => {
      const fore = u < 0.42 ? 0 : 1;
      const smooth = Math.min(1, Math.max(0, (u - 0.3) / 0.35));
      return [(tips[3] as Finger).fold * v * u ** 3, lerp(fore === 1 ? smooth : smooth * 0.6, u, v), lerp(Math.min(1, u * 3), u, v)];
    },
    (u, v) => 4 * u * (1 - u) * Math.min(1, v * 1.6) * 1.15,
    (_u, v) => v,
  );
  // In front of the elbow.
  grid(
    12,
    4,
    4,
    (u, v) => {
      const front = lerp2(S, W, u);
      const bow = 0.06 * Math.sin(Math.PI * u);
      return lerp2([front[0] - bow * 0.5, front[1] + bow * 0.7], arm(u), v);
    },
    (u, v) => {
      const smooth = Math.min(1, Math.max(0, (u - 0.3) / 0.35));
      return [0, lerp(u, smooth, v), Math.min(1, u * 3)];
    },
    (u, v) => Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * 0.3,
    () => 0,
  );

  // Bones.
  const bone = (points: V2[], radii: number[], joints: (i: number) => [number, number, number]): void => {
    const sides = 7;
    const start = position.length / 3;
    points.forEach(([x, z], i) => {
      const a = points[Math.max(0, i - 1)] as V2;
      const b = points[Math.min(points.length - 1, i + 1)] as V2;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / length;
      const nz = (b[0] - a[0]) / length;
      for (let s = 0; s < sides; s++) {
        const angle = (s / sides) * Math.PI * 2;
        const r = radii[i] as number;
        position.push(x + nx * Math.cos(angle) * r, Math.sin(angle) * r, z + nz * Math.cos(angle) * r);
        rig.push(0, ...joints(i));
        info.push(1, 0, 5, s / sides);
      }
    });
    for (let i = 0; i < points.length - 1; i++) {
      for (let s = 0; s < sides; s++) {
        const a = start + i * sides + s;
        const b = start + i * sides + ((s + 1) % sides);
        index.push(a, b, a + sides, b, b + sides, a + sides);
      }
    }
  };
  const steps = (n: number): number[] => Array.from({ length: n + 1 }, (_, i) => i / n);
  const armT = steps(18);
  bone(
    armT.map((t) => arm(t)),
    armT.map((t) => lerp(0.085, 0.042, t) * (1 + 0.35 * Math.exp(-(((t - 0.42) * 9) ** 2)))),
    (i) => {
      const t = armT[i] as number;
      return [0, Math.min(1, Math.max(0, (t - 0.3) / 0.35)), Math.min(1, t * 3)];
    },
  );
  tips.forEach((f, k) => {
    const t = steps(12);
    bone(
      t.map((v) => finger(k, v)),
      t.map((v) => lerp(0.038, 0.009, v) * (1 + 0.45 * (Math.exp(-(((v - 0.36) * 14) ** 2)) + Math.exp(-(((v - 0.68) * 14) ** 2))))),
      () => [f.fold, 1, 1],
    );
  });
  // Thumb.
  bone(
    [W, [W[0] + 0.02, W[1] + 0.09], [W[0] + 0.07, W[1] + 0.17], [W[0] + 0.14, W[1] + 0.19]],
    [0.036, 0.03, 0.02, 0.003],
    () => [0, 1, 1],
  );

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aRig', new THREE.Float32BufferAttribute(rig, 4));
  geometry.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  geometry.setIndex(index);
  return geometry;
}

export interface WingPose {
  /** Bending angles: at the shoulder and additionally towards the tip. */
  lift: number;
  curl: number;
  /** 0 spread, 1 folded. */
  fold: number;
  billow: number;
  twist: number;
}

export function wingMaterial(look: WingLook, bone: string) {
  const uniforms = {
    ...shared(),
    uLift: { value: 0 },
    uCurl: { value: 0 },
    uFold: { value: 0 },
    uBillow: { value: 0 },
    uTwist: { value: 0 },
    uRoot: { value: new THREE.Color(look.root) },
    uTip: { value: new THREE.Color(look.tip) },
    uGlow: { value: new THREE.Color(look.glow) },
    uBone: { value: new THREE.Color(bone) },
    uPattern: { value: look.pattern },
    uPower: { value: look.power },
    uFlare: { value: 0 },
    uGhost: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec4 aRig;
      attribute vec4 aInfo;
      uniform float uTime, uLift, uCurl, uFold, uBillow, uTwist;
      varying vec3 vW, vN;
      varying vec2 vP;
      varying vec4 vInfo;
      vec2 turn(vec2 p, vec2 c, float a) {
        float s = sin(a), k = cos(a);
        p -= c;
        return c + vec2(p.x * k - p.y * s, p.x * s + p.y * k);
      }
      vec3 deform(vec3 p) {
        p.xz = turn(p.xz, vec2(1.02, 0.42), aRig.y * uFold);
        p.xz = turn(p.xz, vec2(0.44, -0.22), aRig.z * uFold * 0.95);
        p.xz = turn(p.xz, vec2(0.0), aRig.w * uFold * -0.75);
        float r = max(p.x, 0.0);
        float flutter = sin(uTime * 17.0 + p.x * 5.0 + p.z * 4.0) * 0.014 * aInfo.y * (1.0 - aInfo.x);
        float y = p.y + aRig.x * uBillow * 0.2 + flutter + p.z * uTwist * r;
        float b = uCurl / 2.6;
        float a = uLift;
        float x, h;
        if (abs(b) < 0.02) { x = cos(a) * r; h = sin(a) * r; }
        else { x = (sin(a + b * r) - sin(a)) / b; h = (cos(a) - cos(a + b * r)) / b; }
        float t = a + b * r;
        vec2 up = vec2(-sin(t), cos(t));
        return vec3((p.x < 0.0 ? p.x : x) + up.x * y, h + up.y * y, p.z);
      }
      void main() {
        vec3 p = deform(position);
        vec3 px = deform(position + vec3(0.02, 0.0, 0.0));
        vec3 pz = deform(position + vec3(0.0, 0.0, 0.02));
        vec3 n = normalize(cross(pz - p, px - p));
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        vN = mat3(modelMatrix) * n;
        vP = position.xz;
        vInfo = aInfo;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN;
      varying vec2 vP;
      varying vec4 vInfo;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uRoot, uTip, uGlow, uBone;
      uniform float uPattern, uPower, uFlare, uGhost;

      float starShape(vec2 p, float r) {
        float a = atan(p.x, p.y);
        float seg = 6.2831853 / 5.0;
        a = abs(mod(a + seg * 0.5, seg) - seg * 0.5);
        vec2 q = length(p) * vec2(sin(a), cos(a));
        vec2 tip = vec2(0.0, r), inner = r * 0.45 * vec2(sin(seg * 0.5), cos(seg * 0.5));
        vec2 e = inner - tip, w = q - tip;
        float s = e.x * w.y - e.y * w.x;
        return s / length(e);
      }
      float heartShape(vec2 p, float r) {
        p /= r; p.y -= 0.18; p.x = abs(p.x);
        float a = p.x * p.x + p.y * p.y - 0.42;
        return (a * a * a - p.x * p.x * p.y * p.y * p.y) > 0.0 ? 1.0 : -1.0;
      }
      // What one disc leaves of another.
      float moonShape(vec2 p, float r) { return max(length(p) - r, r * 0.86 - length(p - vec2(r * 0.44, r * 0.16))); }
      float pawShape(vec2 p) {
        p.x = abs(p.x);
        float d = length((p - vec2(0.0, -0.1)) * vec2(0.9, 1.15)) - 0.14;
        d = min(d, length((p - vec2(0.072, 0.15)) * vec2(1.25, 1.0)) - 0.064);
        return min(d, length((p - vec2(0.195, 0.04)) * vec2(1.25, 1.0)) - 0.058);
      }
      float flakeShape(vec2 p) {
        float a = atan(p.y, p.x), s = 6.2831853 / 6.0;
        a = mod(a + s * 0.5, s) - s * 0.5;
        vec2 q = vec2(cos(a), abs(sin(a))) * length(p);
        float arm = max(q.y - 0.018, q.x - 0.4);
        float twig = max(abs(q.y - (q.x - 0.2) * 0.9) - 0.018, max(0.2 - q.x, q.x - 0.32));
        return min(arm, twig);
      }
      vec2 spin(vec2 p, float a) { return mat2(cos(a), -sin(a), sin(a), cos(a)) * p; }

      void main() {
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        float isBone = step(0.5, vInfo.x);
        float out01 = clamp(vP.x / 2.6, 0.0, 1.0);
        float edge = vInfo.y;
        vec3 color = mix(uRoot, uTip, smoothstep(0.05, 0.95, out01 * 0.7 + edge * 0.38));
        float glow = 0.0;
        vec3 glowColor = uGlow;

        // Veins: fine branching lines, stretched along the fingers.
        float v1 = texture2D(uNoise, vec2(vInfo.w * 0.31 + vInfo.z * 0.37, edge * 0.16)).g;
        float vein = smoothstep(0.045, 0.0, abs(v1 - 0.5)) * 0.35 + smoothstep(0.03, 0.0, abs(texture2D(uNoise, vP * 0.42).r - 0.5)) * 0.35;
        float cloudy = texture2D(uNoise, vP * 0.21 + 0.3).r;
        color *= 0.8 + 0.4 * cloudy;

        if (uPattern < 0.5) {
          glow = smoothstep(0.55, 1.0, edge) * 0.35;
        } else if (uPattern < 1.5) {
          for (int i = 0; i < 2; i++) {
            float k = 3.2 + float(i) * 2.9;
            vec2 g = vP * k + float(i) * 7.3;
            vec2 id = floor(g);
            vec3 r = hash33(vec3(id, float(i) + 2.0));
            vec2 f = fract(g) - 0.5 - (r.xy - 0.5) * 0.45;
            float turn = r.z * 6.28;
            f = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * f;
            float s = starShape(f, 0.12 + 0.2 * r.x);
            glow += smoothstep(0.02, -0.03, s) * step(r.y, 0.62) * (0.6 + 0.4 * sin(uTime * 2.0 + r.z * 30.0));
          }
        } else if (uPattern < 2.5) {
          vec2 c = vInfo.z < 1.5 ? vec2(1.98, -0.3) : vInfo.z < 2.5 ? vec2(1.5, -0.42) : vec2(0.68, -0.42);
          float r = length((vP - c) * vec2(1.0, 1.15)) / (vInfo.z < 1.5 ? 0.3 : vInfo.z < 2.5 ? 0.26 : 0.32);
          float ring = smoothstep(1.0, 0.94, r);
          color = mix(color, vec3(0.03, 0.015, 0.05), ring);
          color = mix(color, uGlow, smoothstep(0.78, 0.72, r) * 0.9);
          color = mix(color, vec3(0.03, 0.01, 0.06), smoothstep(0.44, 0.38, r));
          glow = smoothstep(0.78, 0.7, r) * smoothstep(0.38, 0.46, r) * 0.8 + smoothstep(0.14, 0.08, length(vP - c - vec2(-0.05, 0.06)) * 3.0);
          color = mix(color, vec3(0.05, 0.02, 0.04), smoothstep(0.82, 0.96, edge) * 0.85);
          glow += smoothstep(0.86, 0.97, edge) * step(0.62, fract(vInfo.w * 4.0 + 0.3)) * 0.5;
        } else if (uPattern < 3.5) {
          float n = texture2D(uNoise, vec2(vInfo.w * 0.7 + vInfo.z * 0.31, edge * 0.28 - uTime * 0.09)).g;
          float f = smoothstep(0.28, 0.75, edge + (n - 0.5) * 0.9);
          color = mix(color, uTip, f);
          glow = f * 0.75;
          glowColor = mix(vec3(1.0, 0.25, 0.08), uGlow, smoothstep(0.55, 1.05, edge + (n - 0.5) * 0.7));
        } else if (uPattern < 4.5) {
          float w1 = texture2D(uNoise, vec2(vP.x * 0.19 - uTime * 0.02, vP.y * 0.08 + uTime * 0.013)).r;
          float w2 = texture2D(uNoise, vec2(vP.x * 0.4 + w1 * 0.6, uTime * 0.03)).r;
          float ribbon = smoothstep(0.42, 0.75, w2) * (0.4 + 0.6 * edge);
          glowColor = mix(vec3(0.45, 0.3, 1.0), uGlow, smoothstep(0.35, 0.65, w1));
          glow = ribbon * 0.95;
        } else if (uPattern < 5.5) {
          vec2 g = vP * 3.6;
          g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5;
          vec2 id = floor(g);
          vec3 r = hash33(vec3(id, 5.0));
          vec2 f = fract(g) - 0.5;
          f = mat2(cos(r.x - 0.5), -sin(r.x - 0.5), sin(r.x - 0.5), cos(r.x - 0.5)) * f;
          float hit = heartShape(-f.yx * vec2(1.0, -1.0), 0.3 + 0.14 * r.y) < 0.0 ? 1.0 : 0.0;
          glow = hit * (0.55 + 0.3 * sin(uTime * 3.0 + r.z * 20.0));
        } else if (uPattern < 6.5) {
          vec2 c = vP - vec2(1.35, -0.2);
          float a = atan(c.y, c.x) + length(c) * 3.2 - uTime * 0.12;
          float arms = 0.5 + 0.5 * cos(a * 2.0);
          float n = texture2D(uNoise, vP * 0.36 + vec2(uTime * 0.006, 0.0)).g;
          float mist = arms * smoothstep(0.25, 0.8, n) * exp(-length(c) * 0.7);
          glowColor = mix(uGlow, vec3(0.45, 0.75, 1.3), n);
          vec3 r = hash33(vec3(floor(vP * 26.0), 1.0));
          float dot1 = smoothstep(0.36, 0.0, length(fract(vP * 26.0) - 0.5)) * step(0.93, r.x);
          glow = mist * 0.95 + dot1 * (0.7 + 0.7 * sin(uTime * 3.0 + r.y * 40.0));
        } else if (uPattern < 7.5) {
          float t = fract(out01 * 0.85 + edge * 0.25 + 0.02);
          vec3 bow = clamp(abs(fract(vec3(t) + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0);
          color = mix(bow, vec3(1.0), 0.12) * 0.85;
          glowColor = bow;
          glow = 0.35 * smoothstep(0.35, 1.0, edge);
        } else if (uPattern < 8.5) {
          // Moons and stars in a pale mist.
          float mist = texture2D(uNoise, vP * 0.17 + vec2(uTime * 0.008, 0.0)).r;
          glow = smoothstep(0.4, 0.85, mist) * 0.14 + smoothstep(0.6, 1.0, edge) * 0.26;
          for (int i = 0; i < 2; i++) {
            vec2 g = vP * (2.1 + float(i) * 2.7) + float(i) * 5.7;
            vec3 r = hash33(vec3(floor(g), float(i) + 11.0));
            vec2 f = spin(fract(g) - 0.5 - (r.xy - 0.5) * 0.3, (r.z - 0.5) * 1.6);
            float s = i == 0 && r.x < 0.6 ? moonShape(f, 0.2 + 0.08 * r.y) : starShape(f, 0.1 + 0.15 * r.y);
            float on = step(r.z, i == 0 ? 0.82 : 0.5);
            glow += (smoothstep(0.02, -0.02, s) + 0.3 * exp(-max(s, 0.0) * 16.0)) * on * (0.74 + 0.26 * sin(uTime * 1.6 + r.y * 40.0));
          }
          glowColor = mix(uGlow, vec3(0.7, 0.78, 1.35), mist * 0.6);
        } else if (uPattern < 9.5) {
          // Ripples that run to the edge, like those on a pond.
          float n = texture2D(uNoise, vP * 0.3).r;
          float w = sin(edge * 21.0 - uTime * 1.5 + sin(vP.x * 3.7) * 1.5 + n * 4.0);
          float foam = smoothstep(0.5, 0.95, w) * smoothstep(0.2, 0.75, edge);
          color = mix(color, uTip * 1.15, foam * 0.6);
          glow = foam * 0.7 + smoothstep(0.8, 1.0, edge) * 0.35;
        } else if (uPattern < 10.5) {
          // Little horseshoes, the shape of his nose.
          vec2 g = vP * 2.9;
          g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5;
          vec3 r = hash33(vec3(floor(g), 3.0));
          vec2 f = spin(fract(g) - 0.5, (r.x - 0.5) * 0.8 + 1.2);
          float shoe = smoothstep(0.085, 0.05, abs((f.y < 0.0 ? length(f) : abs(f.x)) - 0.21)) * step(f.y, 0.2);
          color = mix(color, uGlow, shoe * 0.45);
          glow = shoe * 0.4 + smoothstep(0.6, 1.0, edge) * 0.3;
        } else if (uPattern < 11.5) {
          // Scales in rows, each row over the next one.
          vec2 g = vec2(vP.x, -vP.y) * 4.3;
          float row = floor((g.y - 0.56) * 2.0) + 1.0, r = 1.0, tone = 0.5;
          for (int i = 0; i < 3; i++) {
            float j = row + float(i), odd = 0.5 * mod(j, 2.0);
            float x = floor(g.x - odd) + 0.5 + odd;
            float d = length(vec2(g.x - x, g.y - j * 0.5)) / 0.56;
            if (d < r) {
              r = d;
              tone = hash12(vec2(x, j));
              break;
            }
          }
          float rim = smoothstep(0.76, 0.93, r);
          color *= mix(1.25, 0.6, r * r) * (0.8 + 0.4 * tone);
          color = mix(color, uGlow, rim * 0.4);
          glow = rim * 0.4 * smoothstep(0.0, 0.6, edge + 0.3) + smoothstep(0.75, 1.0, edge) * 0.4;
        } else if (uPattern < 12.5) {
          // Streaks along the fingers, made by the wind.
          float n = texture2D(uNoise, vec2(vInfo.w * 1.1 + vInfo.z * 0.37, edge * 0.06 - uTime * 0.03)).g;
          float streak = smoothstep(0.5, 0.78, n) * smoothstep(0.12, 0.9, edge);
          color = mix(color * 0.8, uTip * 1.25, streak * 0.75);
          glow = streak * 0.45 + pow(edge, 6.0) * 0.6;
        } else if (uPattern < 13.5) {
          // Thick skin: dark along the fingers, light bars between them.
          float across = 4.0 * vInfo.w * (1.0 - vInfo.w);
          float bars = smoothstep(0.3, 0.9, sin(edge * 17.0 + cloudy * 5.0) * 0.5 + 0.5) * smoothstep(0.35, 0.9, edge) * across;
          color = mix(color * 0.72, color * 1.22, smoothstep(0.1, 0.8, across));
          color = mix(color, uGlow, bars * 0.4);
          glow = bars * 0.22 + smoothstep(0.7, 1.0, edge) * 0.3;
        } else if (uPattern < 14.5) {
          // Prints of little paws on their way to the tips.
          vec2 g = vP * 2.5;
          g.x += step(1.0, mod(floor(g.y), 2.0)) * 0.5;
          vec3 r = hash33(vec3(floor(g), 7.0));
          vec2 f = fract(g) - 0.5;
          f = spin(vec2(-f.y, f.x), (r.x - 0.5) * 0.9);
          glow = smoothstep(0.015, -0.015, pawShape(f)) * step(r.y, 0.86) * (0.72 + 0.28 * sin(uTime * 2.0 + r.z * 30.0)) + smoothstep(0.75, 1.0, edge) * 0.3;
        } else {
          // Frost: snow crystals and fine needles that grow from the edge.
          float n = texture2D(uNoise, vP * 0.55).r;
          float cover = smoothstep(0.1, 0.95, edge + (n - 0.5) * 0.6);
          float needles = smoothstep(0.05, 0.0, abs(n - 0.5)) + 0.6 * smoothstep(0.05, 0.0, abs(texture2D(uNoise, vP * 1.5 + n).g - 0.5));
          for (int i = 0; i < 2; i++) {
            vec2 g = vP * (1.7 + float(i) * 1.9) + float(i) * 3.1;
            vec3 r = hash33(vec3(floor(g), float(i) + 21.0));
            float s = flakeShape(spin(fract(g) - 0.5 - (r.xy - 0.5) * 0.18, r.z * 6.0));
            glow += smoothstep(0.012, -0.008, s) * step(r.y, 0.75) * (0.7 + 0.3 * sin(uTime * 1.7 + r.x * 40.0));
          }
          color = mix(color, uTip, cover * 0.7);
          glow += needles * cover * 0.35 + smoothstep(0.82, 1.0, edge) * 0.4;
        }
        color = mix(color, color * 0.45 + uGlow * 0.08, vein);
        color = mix(color, uBone * (0.75 + 0.25 * N.y), isBone);
        glow *= 1.0 - isBone;

        vec3 L = uMoonDir;
        float diffuse = max(dot(N, L) * 0.62 + 0.38, 0.0);
        vec3 light = vec3(0.42, 0.4, 0.52) + uMoonColor * diffuse * 0.9 + ambientLight(N) * 1.5 + sparkLight(vW, N) * 0.9 + lampLight(vW, N) * 0.7;
        vec3 lit = color * light;
        // Moonlight shining through the skin.
        float through = pow(max(dot(-V, L), 0.0), 2.0) * 1.15 + max(dot(-N, L), 0.0) * 0.75;
        vec3 film = mix(color, uTip, 0.35);
        lit += film * film * uMoonColor * through * 1.9 * (1.0 - 0.75 * isBone) * (1.0 - 0.35 * vein);
        // Silky highlight and rim.
        vec3 H = normalize(L + V);
        lit += uMoonColor * pow(max(dot(N, H), 0.0), 38.0) * 0.35;
        float rim = pow(1.0 - abs(dot(N, V)), 3.0);
        lit += mix(uTip, uMoonColor, 0.5) * rim * 0.32;
        lit += glowColor * glow * uPower * (1.0 + 1.6 * uFlare);
        lit += uGlow * uFlare * smoothstep(0.72, 1.0, edge) * 1.3 * (1.0 - isBone);
        gl_FragColor = vec4(atmosphere(lit, vW, N) * uGhost, 1.0);
      }`,
  });
  return { material, uniforms };
}
