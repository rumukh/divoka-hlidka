import * as THREE from 'three';

import { noise3 } from '../core/noise';
import { Random } from '../core/rng';
import type { Entity } from '../game/types';
import type { Assets } from './assets';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { STUFF } from './openings';
import { materialName, surface } from './surface';
import { cog } from './wall-kit';

/**
 * Rings that hurt and arms that turn. Both are built once for each look and size and then shared. Own
 * coordinates: the middle is the origin, X right, Y up, Z towards the player.
 */

export interface Part {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  order?: number;
}

const part = (mesher: Mesher, material: THREE.Material): Part => ({ geometry: mesher.geometry(), material });
const ringPoint = (r: number, a: number, z = 0): Point => [Math.cos(a) * r, Math.sin(a) * r, z];
const TAU = Math.PI * 2;

// --------------------------------------------------------------------------------- rings

type Ring = (r: number, thick: number, rng: Random) => Part[];

const VINE = tones('#5f7f58', '#7a5a86', '#4f6a5a');
const THORN = tones('#8a5a72', '#ffd0dc');
const BLOSSOM = tones('#ff6fa8', '#ffb0d0');

const thorns: Ring = (r, thick, rng) => {
  const vines = new Mesher();
  const glow = new Mesher();
  const count = 72;
  for (let k = 0; k < 3; k++) {
    const phase = (k / 3) * TAU;
    const at = (i: number): Point => {
      const a = (i / count) * TAU;
      const w = a * 6 + phase;
      return ringPoint(r + Math.cos(w) * thick * 0.42, a, Math.sin(w) * thick * 0.42);
    };
    vines.tube(Array.from({ length: count }, (_, i) => at(i)), (t) => thick * (0.34 + 0.07 * Math.sin(t * 40 + k)), 7, VINE[k] as Tone, { closed: true });
  }
  for (let i = 0; i < 54; i++) {
    const a = ((i + rng.range(-0.3, 0.3)) / 54) * TAU;
    const b = rng.range(0, TAU);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const dir: Point = [cos * Math.cos(b) - sin * 0.35, sin * Math.cos(b) + cos * 0.35, Math.sin(b)];
    const from: Point = [cos * (r + Math.cos(b) * thick * 0.5), sin * (r + Math.cos(b) * thick * 0.5), Math.sin(b) * thick * 0.5];
    // Never farther than what hurts.
    vines.crystal(from, dir, thick * 0.62, thick * 0.15, 4, THORN[0] as Tone, THORN[1] as Tone, b, 1.4, 0.55);
  }
  for (let i = 0; i < 9; i++) {
    const a = ((i + rng.range(-0.25, 0.25)) / 9) * TAU;
    const p = ringPoint(r, a, thick * 0.75);
    glow.ball(p[0], p[1], p[2], thick * 0.17, BLOSSOM[0] as Tone, 7, 5);
    for (let k = 0; k < 5; k++) {
      const b = (k / 5) * TAU + i;
      glow.ball(p[0] + Math.cos(b) * thick * 0.24, p[1] + Math.sin(b) * thick * 0.24, p[2] - 0.04, [thick * 0.17, thick * 0.17, thick * 0.07], BLOSSOM[1] as Tone, 7, 4);
    }
  }
  return [part(vines, STUFF.skin()), part(glow, surface('petal'))];
};

const BRASS = tones('#d8a648', '#a87430', '#f0cc78');

const cogRing: Ring = (r, thick) => {
  const m = new Mesher();
  const teeth = Math.round(r * 5.2);
  const [r0, r1] = [r - thick, r + thick * 0.45];
  const deep = Math.min(0.9, thick * 1.1);
  const n = 72;
  const quadRing = (a0: number, a1: number, z: number, tone: Tone, light: number): void => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
      m.quad([ringPoint(a0, a, z), ringPoint(a1, a, z), ringPoint(a1, b, z), ringPoint(a0, b, z)], tone, light);
    }
  };
  quadRing(r0, r1, deep / 2, BRASS[0] as Tone, 1);
  quadRing(r0 + thick * 0.35, r1 - thick * 0.3, deep / 2 + 0.05, BRASS[2] as Tone, 1.05);
  m.tube(Array.from({ length: n }, (_, i) => ringPoint(r0 + 0.02, (i / n) * TAU, 0)), 0.001, 3, BRASS[1] as Tone, { closed: true });
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    m.quad([ringPoint(r1, a, -deep / 2), ringPoint(r1, b, -deep / 2), ringPoint(r1, b, deep / 2), ringPoint(r1, a, deep / 2)], BRASS[1] as Tone, 0.8);
    m.quad([ringPoint(r0, b, -deep / 2), ringPoint(r0, a, -deep / 2), ringPoint(r0, a, deep / 2), ringPoint(r0, b, deep / 2)], BRASS[2] as Tone, 0.7);
  }
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * TAU;
    m.beam(ringPoint(r1 - 0.05, a), ringPoint(r + thick, a), ((TAU * r) / teeth) * 0.52, deep, BRASS[0] as Tone, 0.06);
  }
  for (let i = 0; i < 16; i++) {
    const p = ringPoint((r0 + r1) / 2, ((i + 0.5) / 16) * TAU, deep / 2 + 0.05);
    m.lathe(p, [0, 0, 1], [[0, thick * 0.17], [0.08, thick * 0.13], [0.11, 0.001]], 6, BRASS[1] as Tone);
  }
  return [part(m, STUFF.gold())];
};

const PAPER = tones('#ff8a3c', '#ff5a6a', '#ffc04a', '#ff7ab8', '#5ad8c0', '#ffa050');

const lampions: Ring = (r, thick) => {
  const paper = new Mesher();
  const gold = new Mesher();
  const count = Math.round((TAU * r) / (thick * 2.35));
  gold.tube(Array.from({ length: 64 }, (_, i) => ringPoint(r, (i / 64) * TAU)), 0.06, 5, BRASS[1] as Tone, { closed: true });
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + TAU / 4;
    const [x, y] = ringPoint(r, a);
    const s = thick * (i % 2 ? 0.92 : 1);
    const tone = PAPER[i % PAPER.length] as Tone;
    paper.lathe([x, y, 0], [0, 1, 0], [[-0.82, 0.34], [-0.7, 0.62], [-0.4, 0.9], [0, 1], [0.4, 0.9], [0.7, 0.62], [0.82, 0.34]].map(([h, w]) => [(h as number) * s, (w as number) * s]), 16, tone, (_t, k) => 0.96 + 0.04 * Math.cos(k * 8));
    for (const side of [-1, 1]) gold.lathe([x, y, 0], [0, side, 0], [[0.78, 0.36], [0.9, 0.36], [0.94, 0.16], [0.99, 0.001]].map(([h, w]) => [(h as number) * s, (w as number) * s]), 10, BRASS[0] as Tone);
  }
  return [part(paper, paperMaterial()), part(gold, STUFF.gold())];
};

let paper: THREE.ShaderMaterial | null = null;
/** Paper with a light behind it. */
export function paperMaterial(): THREE.ShaderMaterial {
  paper ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: /* glsl */ `attribute vec3 color; varying vec3 vC, vN, vW; varying float vSeed; void main() { vC = color; vN = mat3(modelMatrix) * normal; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vSeed = color.r * 7.0 + color.g * 13.0 + modelMatrix[3].x; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC, vN, vW; varying float vSeed;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float f = max(dot(N, V), 0.0);
        vec3 c = mix(vC * 0.5, vC * 1.5 + vec3(0.65, 0.42, 0.14), pow(f, 1.5)) * (1.05 + 0.1 * sin(uTime * 6.0 + vSeed));
        float d = distance(vW, cameraPosition);
        c = mix(c, hazeColor(-V), hazeAmount(cameraPosition, -V, d) * 0.5);
        gl_FragColor = vec4(c + echoLight(vW, N) * 0.4, 1.0);
      }`,
  });
  return paper;
}

const HEMP = tones('#d8b478', '#b8905a', '#c0504a', '#f0e0c0');

const rope: Ring = (r, thick) => {
  const m = new Mesher();
  const count = 96;
  for (let k = 0; k < 3; k++) {
    const phase = (k / 3) * TAU;
    m.tube(
      Array.from({ length: count }, (_, i) => {
        const a = (i / count) * TAU;
        const w = a * 16 + phase;
        return ringPoint(r + Math.cos(w) * thick * 0.4, a, Math.sin(w) * thick * 0.4);
      }),
      thick * 0.5, 7, k === 1 ? (HEMP[1] as Tone) : (HEMP[0] as Tone), { closed: true },
    );
  }
  // Bound with red cloth in four places.
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + TAU / 8;
    const wide = 0.34 / r;
    m.tube(Array.from({ length: 5 }, (_, k) => ringPoint(r, a + (k / 4 - 0.5) * wide * 2)), (t) => thick * (0.98 + 0.05 * Math.sin(t * Math.PI)), 12, HEMP[2] as Tone);
    for (const side of [-1, 1]) m.tube([ringPoint(r, a, thick * 0.9), ringPoint(r + side * thick * 0.4, a - 0.05, thick * 1.0), ringPoint(r + side * thick * 0.7, a - 0.16, thick * 0.8)], (t) => thick * 0.2 * (1 - 0.5 * t), 5, HEMP[2] as Tone);
  }
  return [part(m, STUFF.cloth())];
};

const IRON = tones('#b09488', '#ff8a44', '#cf9068', '#ffc088');

const WORN = new THREE.Color('#ffd2a0');

const rust: Ring = (r, thick) => {
  const m = new Mesher();
  const n = 84;
  // A flat band of iron with a raised edge on both sides.
  const outline: [number, number][] = [[-1, -0.55], [1, -0.55], [1, 0.55], [0.72, 0.62], [0.62, 0.36], [-0.62, 0.36], [-0.72, 0.62], [-1, 0.55]];
  const seed = r * 3;
  const tone = new THREE.Color();
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
    const patch = noise3(Math.cos(a) * 2.4 + seed, Math.sin(a) * 2.4, 1.5);
    outline.forEach(([w0, z0], k) => {
      const [w1, z1] = outline[(k + 1) % outline.length] as [number, number];
      tone.copy(IRON[2] as Tone).lerp(IRON[1] as Tone, Math.min(1, Math.max(0, patch * 2 - 0.35)));
      // Worn bright where hands and carts have rubbed along the edges.
      const worn = k === 2 || k === 6 || k === 1 || k === 7;
      if (worn) tone.lerp(WORN, 0.75);
      m.quad([ringPoint(r + w0 * thick, a, z0 * thick), ringPoint(r + w1 * thick, a, z1 * thick), ringPoint(r + w1 * thick, b, z1 * thick), ringPoint(r + w0 * thick, b, z0 * thick)], tone, worn ? 1.5 : k > 1 && k < 7 ? 1.15 : 0.7, [i, k]);
    });
  }
  for (let i = 0; i < 14; i++) m.lathe(ringPoint(r, ((i + 0.5) / 14) * TAU, thick * 0.34), [0, 0, 1], [[0, thick * 0.3], [thick * 0.16, thick * 0.24], [thick * 0.22, 0.001]], 6, IRON[3] as Tone);
  return [part(m, STUFF.metal())];
};

let swirl: THREE.ShaderMaterial | null = null;
/** A whirl of cloud with sparks running through it. */
function swirlMaterial(): THREE.ShaderMaterial {
  swirl ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `attribute vec3 aRing; varying vec2 vP; varying vec3 vR, vW; void main() { vP = position.xy; vR = aRing; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vR, vW;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      void main() {
        // vR: radius of the ring, half thickness, number of the layer (0 to 1).
        float r = length(vP), a = atan(vP.y, vP.x) / 6.2831853;
        float across = (r - vR.x) / vR.y;
        float turn = a + uTime * (0.16 + 0.05 * vR.z) + across * 0.035;
        float n = texture2D(uNoise, vec2(turn * 2.0, across * 0.16 + vR.z * 0.37)).r * 0.6 + texture2D(uNoise, vec2(turn * 5.0 + 0.3, across * 0.4 - uTime * 0.05)).g * 0.4;
        float body = 1.0 - abs(across) + (n - 0.5) * 0.9;
        float alpha = smoothstep(0.0, 0.5, body);
        if (alpha < 0.01) discard;
        float relief = clamp((n - texture2D(uNoise, vec2(turn * 2.0 + 0.012, across * 0.16 + 0.05 + vR.z * 0.37)).r) * 3.0 + 0.5, 0.0, 1.0);
        vec3 c = mix(uAmbientBottom + vec3(0.03, 0.02, 0.09), uAmbientTop * 1.3 + uMoonColor * 0.4 + vec3(0.1, 0.08, 0.2), relief * 0.7 + n * 0.3);
        c += vec3(0.55, 0.42, 1.4) * smoothstep(0.55, 0.0, body) * 0.7;
        // Sparks along the ring.
        float wave = (texture2D(uNoise, vec2(turn * 6.0, uTime * 0.7 + vR.z)).g - 0.5) * 1.6;
        float arc = smoothstep(0.075, 0.0, abs(across - wave)) * step(0.45, texture2D(uNoise, vec2(turn * 1.7 - uTime * 0.9, vR.z)).r);
        c += vec3(1.5, 1.35, 2.6) * arc * 1.5;
        vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
        c = mix(c, hazeColor(ray), hazeAmount(cameraPosition, ray, d) * 0.5);
        gl_FragColor = vec4(c + echoLight(vW, -ray) * 0.5, min(1.0, alpha + arc) * 0.92 * smoothstep(1.0, 6.0, d));
      }`,
  });
  return swirl;
}

const storm: Ring = (r, thick) => {
  const position: number[] = [];
  const ring: number[] = [];
  const index: number[] = [];
  const n = 64;
  const layers = 3;
  for (let k = 0; k < layers; k++) {
    const first = position.length / 3;
    for (let i = 0; i <= n; i++) {
      for (const w of [-1.45, 1.45]) {
        position.push(...ringPoint(Math.max(0, r + w * thick), (i / n) * TAU, (k - 1) * thick * 0.6));
        ring.push(r, thick, k / layers);
      }
      if (i < n) {
        const q = first + i * 2;
        index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('aRing', new THREE.Float32BufferAttribute(ring, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return [{ geometry: g, material: swirlMaterial(), order: 17 }];
};

const RINGS: Readonly<Record<string, Ring>> = { thorns, cog: cogRing, lampions, rope, storm, rust };
/** Colour of the soft light inside the ring, and turns per second of the ring itself (it only looks alive). */
export const RING_LIGHT: Readonly<Record<string, string>> = { thorns: '#ff9ac8', cog: '#ffd98a', lampions: '#ffb050', rope: '#ffd9a0', storm: '#b89aff', rust: '#ffb27a' };
export const RING_SPIN: Readonly<Record<string, number>> = { cog: 0.07, thorns: 0.012, lampions: -0.02, storm: 0, rust: 0.02 };

/** The parts of a ring. Unknown looks become a ring of rope. */
export const hoopParts = (e: Entity): Part[] => (RINGS[e.look] ?? rope)(e.long, e.radius, new Random(`${e.look}${e.long}`));

// ---------------------------------------------------------------------------------- arms

/** Half of the middle that hurts, as a multiple of the half thickness of an arm (see `gapTo`). */
const HUB = 1.6;

type Arms = (m: { wood: Mesher; metal: Mesher; gold: Mesher; cloth: Mesher; skin: Mesher }, long: number, half: number, rng: Random) => void;

const TIMBER = tones('#a8764c', '#8a5c40', '#c09060');
const STEEL = tones('#98a0b8', '#6c7490', '#d8def0');
const BARK = tones('#7a6070', '#9a7a6a', '#c8a888');

/** One arm along +X from the middle. Plain but decent; used until there is a model, and for unknown looks. */
const ARMS: Readonly<Record<string, Arms>> = {
  root: (m, long, half, rng) => {
    const bend = rng.range(0, 6);
    const at = (t: number, k: number): Point => [long * t, Math.sin(t * 5 + bend + k * 2) * half * 0.34 * t, Math.cos(t * 4 + k * 2.1 + bend) * half * 0.36];
    for (let k = 0; k < 3; k++) m.skin.tube(Array.from({ length: 9 }, (_, i) => at((i / 8) * (k ? 0.72 + k * 0.1 : 0.97), k)), (t) => half * (0.62 - 0.42 * t) * (k ? 0.8 : 1), 7, BARK[k] as Tone, { bump: (t, a) => 1 + 0.14 * Math.sin(a * 3 + t * 12) });
  },
  drill: (m, long, half) => {
    m.metal.lathe([0, 0, 0], [1, 0, 0], [[0, half * 0.8], [long * 0.72, half * 0.72], [long * 0.74, half], [long * 0.8, half], [long * 0.99, 0.02]], 10, (t) => (t > 0.7 ? (STEEL[2] as Tone) : (STEEL[1] as Tone)));
    m.metal.tube(Array.from({ length: 40 }, (_, i): Point => { const t = i / 39; const a = t * 26; return [long * (0.08 + 0.64 * t), Math.cos(a) * half * 0.8, Math.sin(a) * half * 0.8]; }), half * 0.17, 5, STEEL[0] as Tone);
  },
  paddle: (m, long, half) => {
    m.wood.beam([0, 0, 0], [long * 0.98, 0, 0], half * 0.9, half * 0.9, TIMBER[1] as Tone);
    for (const z of [-1, 1]) m.wood.beam([long * 0.45, 0, z * half * 1.6], [long * 0.98, 0, z * half * 1.6], half * 1.6, half * 0.4, TIMBER[0] as Tone);
    for (let i = 0; i < 4; i++) m.wood.beam([long * (0.52 + i * 0.135), 0, -half * 2.2], [long * (0.52 + i * 0.135), 0.001, half * 2.2], half * 1.9, half * 0.3, TIMBER[2] as Tone);
  },
  sail: (m, long, half) => {
    m.wood.beam([0, 0, 0], [long * 0.98, 0, 0], half * 0.6, half * 0.6, TIMBER[1] as Tone);
    for (let i = 0; i < 7; i++) m.wood.beam([long * (0.24 + i * 0.12), -half * 0.95, 0.08], [long * (0.24 + i * 0.12), half * 0.95, 0.08], 0.12, 0.12, TIMBER[0] as Tone, 0.03);
    for (const y of [-1, 1]) m.wood.beam([long * 0.24, y * half * 0.9, 0.08], [long * 0.96, y * half * 0.9, 0.08], 0.12, 0.12, TIMBER[0] as Tone, 0.03);
    m.cloth.quad([[long * 0.26, -half * 0.84, 0.0], [long * 0.95, -half * 0.84, 0.0], [long * 0.95, half * 0.84, 0.0], [long * 0.26, half * 0.84, 0.0]], SAIL, [0.8, 0.9, 1.05, 0.95]);
  },
  hand: (m, long, half) => {
    m.gold.beam([0, 0, 0], [long * 0.72, 0, 0], half * 1.1, half * 0.5, BRASS[0] as Tone, 0.05);
    m.gold.tube(Array.from({ length: 18 }, (_, i): Point => [long * 0.68 + Math.cos((i / 18) * TAU) * half * 0.75, Math.sin((i / 18) * TAU) * half * 0.75, 0]), half * 0.24, 6, BRASS[2] as Tone, { closed: true });
    m.gold.crystal([long * 0.74, 0, 0], [1, 0, 0], long * 0.25, half * 0.8, 4, BRASS[0] as Tone, BRASS[2] as Tone, 0, 1.2, 0.8);
  },
  propeller: (m, long, half) => {
    const n = 10;
    const first = m.gold.size;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const w = half * (0.55 + 0.5 * Math.sin(Math.min(1, t * 1.15) * Math.PI)) * (t > 0.9 ? 1 - (t - 0.9) * 5 : 1);
      const twist = 1.05 - t * 0.75;
      for (const side of [-1, 1]) m.gold.vertex(long * t * 0.99, Math.cos(twist) * w * side, Math.sin(twist) * w * side, 0, -Math.sin(twist), Math.cos(twist), 0, 0, (t > 0.86 ? BRASS[2] : STRIPE) as Tone, side > 0 ? 1.1 : 0.8);
      if (i < n) {
        const q = first + i * 2;
        m.gold.triangle(q, q + 2, q + 1);
        m.gold.triangle(q + 1, q + 2, q + 3);
      }
    }
    m.gold.tube([[0, 0, 0], [long * 0.6, 0, 0]], (t) => half * 0.4 * (1 - 0.7 * t), 7, BRASS[1] as Tone);
  },
  halberd: (m, long, half) => {
    m.wood.beam([0, 0, 0], [long * 0.8, 0, 0], half * 0.55, half * 0.55, TIMBER[1] as Tone);
    m.metal.crystal([long * 0.74, 0, 0], [1, 0, 0], long * 0.25, half * 0.42, 4, STEEL[0] as Tone, STEEL[2] as Tone, 0, 1.4, 0.8);
    m.metal.crystal([long * 0.76, 0, 0], [0.15, 1, 0], half * 1.05, half * 0.7, 4, STEEL[1] as Tone, STEEL[2] as Tone, 0.8, 0.2, 1.3);
    m.metal.crystal([long * 0.76, 0, 0], [0.1, -1, 0], half * 0.95, half * 0.3, 4, STEEL[1] as Tone, STEEL[2] as Tone, 0.8, 1, 0.5);
  },
};
const SAIL = new THREE.Color('#f0e2c8');
const STRIPE = new THREE.Color('#c8506a');

const HUBS: Readonly<Record<string, 'wood' | 'iron' | 'gold'>> = { root: 'wood', drill: 'iron', paddle: 'wood', sail: 'wood', hand: 'gold', propeller: 'gold', halberd: 'iron' };
export const TIP_LIGHT: Readonly<Record<string, string>> = { root: '#c8ff8a', drill: '#ff8a4a', paddle: '#9fe0ff', sail: '#ffd080', hand: '#ffe08a', propeller: '#ff9a6a', halberd: '#cfe0ff' };

/** Arms have to be seen well against the night, so they shine a little more than the landscape. */
const LIVELY: Readonly<Record<string, () => THREE.Material>> = { wood: STUFF.timber, bark: STUFF.bough, metal: STUFF.metal, gold: STUFF.gold, cloth: STUFF.cloth, skin: STUFF.skin };
const stuff = (name: string): THREE.Material => LIVELY[name]?.() ?? surface(name);

/** Several copies of model parts in one geometry for each material. */
function melt(pieces: readonly { geometry: THREE.BufferGeometry; material: string; matrix: THREE.Matrix4 }[]): Part[] {
  const groups = new Map<string, typeof pieces>();
  for (const piece of pieces) groups.set(piece.material, [...(groups.get(piece.material) ?? []), piece]);
  return [...groups].map(([name, list]) => {
    const position: number[] = [];
    const normal: number[] = [];
    const uv: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    const v = new THREE.Vector3();
    const turn = new THREE.Matrix3();
    for (const { geometry: g, matrix } of list) {
      const first = position.length / 3;
      const [p, n, t, c] = [g.getAttribute('position'), g.getAttribute('normal'), g.getAttribute('uv'), g.getAttribute('color')];
      turn.getNormalMatrix(matrix);
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).applyMatrix4(matrix);
        position.push(v.x, v.y, v.z);
        v.fromBufferAttribute(n, i).applyMatrix3(turn).normalize();
        normal.push(v.x, v.y, v.z);
        uv.push(t ? t.getX(i) : 0, t ? t.getY(i) : 0);
        color.push(c ? c.getX(i) : 1, c ? c.getY(i) : 1, c ? c.getZ(i) : 1);
      }
      if (g.index) for (let i = 0; i < g.index.count; i++) index.push(first + g.index.getX(i));
      else for (let i = 0; i < p.count; i++) index.push(first + i);
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    out.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    out.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    out.setIndex(index);
    out.computeBoundingSphere();
    return { geometry: out, material: stuff(name) };
  });
}

/** All arms of a rotor and its hub. The arms are as long and as thick as what hurts. */
export function rotorParts(e: Entity, assets: Assets): Part[] {
  const { arms, long, radius: half, look } = e;
  const pieces: { geometry: THREE.BufferGeometry; material: string; matrix: THREE.Matrix4 }[] = [];
  const turn = (i: number): THREE.Matrix4 => new THREE.Matrix4().makeRotationZ((i / arms) * TAU);
  const out: Part[] = [];
  const own = { wood: new Mesher(), metal: new Mesher(), gold: new Mesher(), cloth: new Mesher(), skin: new Mesher() };
  if (assets.has(`arm_${look}`)) {
    const size = new THREE.Matrix4().makeScale(long / 10, half, half);
    for (let i = 0; i < arms; i++) for (const { geometry, material, matrix } of assets.parts(`arm_${look}`)) pieces.push({ geometry, material: materialName(material), matrix: turn(i).multiply(size).multiply(matrix) });
  } else {
    const rng = new Random(`${look}${arms}`);
    const single = { wood: new Mesher(), metal: new Mesher(), gold: new Mesher(), cloth: new Mesher(), skin: new Mesher() };
    (ARMS[look] ?? (ARMS.root as Arms))(single, long, half, rng);
    for (const [name, m] of Object.entries(single)) {
      if (m.empty) continue;
      const g = m.geometry();
      for (let i = 0; i < arms; i++) pieces.push({ geometry: g, material: name, matrix: turn(i) });
    }
  }
  const hub = `hub_${HUBS[look] ?? 'wood'}`;
  if (assets.has(hub)) {
    const box = new THREE.Box3().setFromObject(assets.get(hub));
    const wide = (box.max.x - box.min.x) / 2;
    const size = new THREE.Matrix4().makeScale((HUB * half) / wide, (HUB * half) / wide, (HUB * half) / wide);
    for (const { geometry, material, matrix } of assets.parts(hub)) pieces.push({ geometry, material: materialName(material), matrix: size.clone().multiply(matrix) });
  } else if ((HUBS[look] ?? 'wood') === 'wood') {
    own.wood.lathe([0, 0, -half], [0, 0, 1], [[0, HUB * half * 0.9], [half * 1.6, HUB * half], [half * 2, HUB * half * 0.8], [half * 2.3, 0.01]], 14, TIMBER[0] as Tone);
    own.metal.tube(Array.from({ length: 20 }, (_, i) => ringPoint(HUB * half * 0.96, (i / 20) * TAU, half * 0.75)), half * 0.12, 5, STEEL[1] as Tone, { closed: true });
  } else {
    const m = HUBS[look] === 'gold' ? own.gold : own.metal;
    cog(m, HUB * half, 12, half * 1.2, (HUBS[look] === 'gold' ? BRASS[1] : STEEL[1]) as Tone, 3);
    m.lathe([0, 0, 0], [0, 0, 1], [[0, half * 0.9], [half * 0.8, half * 0.7], [half * 1.1, 0.01]], 12, (HUBS[look] === 'gold' ? BRASS[2] : STEEL[0]) as Tone);
  }
  out.push(...melt(pieces));
  for (const [name, m] of Object.entries(own)) if (!m.empty) out.push(part(m, stuff(name)));
  return out;
}

let wake: THREE.ShaderMaterial | null = null;

/** Faint light that every arm draws behind it: shows at a glance which way it turns. And a glow at its end. */
export function wakePart(e: Entity): Part {
  wake ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 color; varying vec2 vP; varying vec3 vC; varying float vNear; void main() { vP = uv; vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vNear = smoothstep(1.0, 8.0, distance(w.xyz, cameraPosition)); gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vC; varying float vNear;
      void main() {
        // x: 1 at the arm, 0 at the end of its wake; from 2 on: the glow at the tip.
        float a = vP.x < 1.5 ? pow(max(vP.x, 0.0), 2.2) * 0.24 * smoothstep(0.0, 0.5, vP.y) * (0.7 + 0.3 * sin(vP.y * 40.0)) : pow(max(1.0 - length(vP - vec2(4.0, 0.0)), 0.0), 2.4) * 0.8;
        gl_FragColor = vec4(vC * a * vNear, 1.0);
      }`,
  });
  const { arms, long, radius: half, spin, look } = e;
  const tone = new THREE.Color(TIP_LIGHT[look] ?? '#ffd080');
  const position: number[] = [];
  const uv: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const back = -Math.sign(spin || 1) * Math.min(0.9, (TAU / arms) * 0.62);
  const push = (p: Point, u: number, v: number): number => {
    position.push(...p);
    uv.push(u, v);
    color.push(tone.r, tone.g, tone.b);
    return position.length / 3 - 1;
  };
  for (let i = 0; i < arms; i++) {
    const a = (i / arms) * TAU;
    const n = 8;
    for (let k = 0; k <= n; k++) {
      const q = a + (back * k) / n;
      const at = push(ringPoint(half * HUB, q), 1 - k / n, 0);
      push(ringPoint(long, q), 1 - k / n, 1);
      if (k < n) index.push(at, at + 1, at + 2, at + 1, at + 3, at + 2);
    }
    const tip = ringPoint(long * 0.96, a, half * 0.8);
    const size = half * 2;
    const at = push([tip[0] - size, tip[1] - size, tip[2]], 3, -1);
    push([tip[0] + size, tip[1] - size, tip[2]], 5, -1);
    push([tip[0] + size, tip[1] + size, tip[2]], 5, 1);
    push([tip[0] - size, tip[1] + size, tip[2]], 3, 1);
    index.push(at, at + 1, at + 2, at, at + 2, at + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  return { geometry: g, material: wake, order: 20 };
}
