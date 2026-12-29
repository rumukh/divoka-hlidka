import * as THREE from 'three';

import { noise3 } from '../core/noise';
import { emptyFrame, type FlightPath } from '../core/path';
import { JET_WARNING } from '../game/obstacles';
import type { Entity } from '../game/types';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import type { Part } from './hoops';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { STUFF } from './openings';
import { surface } from './surface';

/**
 * Things that burst out again and again: geysers, steam, spores, bubbles, fountains of sparks, smoke,
 * lightning and gusts of wind. All jets of one look are drawn together: their sources (always visible, so that
 * one knows where to look), a column exactly as wide as what hurts, and drops, sparks or leaves around it.
 */

const MAX = 20;

export type Side = 'floor' | 'roof' | 'left' | 'right';

interface JetLook {
  /** Number of the look in the shader. */
  id: number;
  /** Particles of one jet. */
  drops: number;
  /** The source, for a jet that comes out along +Y from the origin; made for a radius of 1.6. */
  source(cave: boolean): Part[];
  /** How far the mouth lies outside the corridor. */
  back: number;
  /** Light at the mouth. */
  tone: string;
  /** Over how many units it thins out behind the end of what hurts. */
  tail: number;
}
/** How often a second a drop starts anew. */
const SPEEDS = [1.5, 1.2, 0.55, 0.8, 1.5, 0.6, 2.2, 1.0] as const;

const ROCK = tones('#d8c8b8', '#8a7aa8', '#5d5a90', '#a89ac0');
const METAL = tones('#c08a4a', '#8a6038', '#e0b468');
const part = (m: Mesher, material: THREE.Material): Part => ({ geometry: m.geometry(), material });
const TAU = Math.PI * 2;

/** A heap of stone with an opening at the top. */
function mound(m: Mesher, mouth: number, wild: number, colors: readonly Tone[]): void {
  const outline: [number, number][] = [[-9, 5.4], [-6, 4.2], [-3.6, 3.3], [-1.8, 2.7], [-0.7, 2.3], [-0.1, mouth + 0.42], [0.08, mouth + 0.12], [-0.1, mouth - 0.12], [-0.9, mouth - 0.25]];
  const tone = new THREE.Color();
  m.lathe([0, 0, 0], [0, 1, 0], outline, 26, (t, i) => tone.copy(colors[1] as Tone).lerp(colors[i > 4 ? 0 : 2] as Tone, i > 4 ? 0.85 : 0.5 * (1 - t)), (t, a) => 1 + wild * (noise3(Math.cos(a) * 2.2 + 5, Math.sin(a) * 2.2, t * 5) - 0.45) * (t < 0.72 ? 1 : 0.35));
}

function pipe(m: Mesher, wide: number): void {
  const flange = (at: number, r: number): [number, number][] => [[at - 0.28, wide], [at - 0.28, r], [at, r], [at, wide]];
  m.lathe([0, 0, 0], [0, 1, 0], [[-9, wide], ...flange(-3.4, wide * 1.35), ...flange(-0.5, wide * 1.4), [-0.05, wide], [0, wide * 0.94], [0, wide * 0.72], [-1.2, wide * 0.7]], 18, (_t, i) => METAL[i > 9 ? 1 : i % 5 === 2 || i % 5 === 3 ? 2 : 0] as Tone);
  for (const at of [-0.64, -3.54]) for (let k = 0; k < 8; k++) m.lathe([Math.cos((k / 8) * TAU) * wide * 1.2, at + 0.14, Math.sin((k / 8) * TAU) * wide * 1.2], [0, 1, 0], [[0, 0.12], [0.12, 0.1], [0.16, 0.001]], 6, METAL[2] as Tone);
}

const SKIN = tones('#c8a0d8', '#7a5a9c', '#ffe0a8', '#8f6ab8');

const LOOKS: Readonly<Record<string, JetLook>> = {
  geyser: {
    id: 0, drops: 48, back: 0.9, tone: '#8fe8ff', tail: 3,
    source: (cave) => {
      const stone = new Mesher();
      mound(stone, 1.45, 0.3, ROCK);
      const pool = new Mesher();
      pool.lathe([0, -0.32, 0], [0, 1, 0], [[0, 1.5], [0.03, 0.8], [0.04, 0.001]], 20, POOL);
      return [part(stone, STUFF.rock(cave)), part(pool, surface('glow'))];
    },
  },
  steam: {
    id: 1, drops: 26, back: 1.6, tone: '#ffb070', tail: 3.5,
    source: () => {
      const metal = new Mesher();
      pipe(metal, 1.0);
      return [part(metal, STUFF.gold())];
    },
  },
  spores: {
    id: 2, drops: 80, back: 0.8, tone: '#d8ff7a', tail: 4,
    source: () => {
      const skin = new Mesher();
      const glow = new Mesher();
      skin.lathe([0, 0, 0], [0, 1, 0], [[-8, 0.9], [-4, 1.0], [-3, 1.5], [-2, 2.2], [-1.0, 2.35], [-0.35, 1.95], [0.02, 1.45], [0.1, 1.2], [-0.15, 1.05], [-0.8, 0.95]], 22, (t, i) => (i > 6 ? (SKIN[2] as Tone) : sporeTone.copy(SKIN[1] as Tone).lerp(SKIN[0] as Tone, t * 1.2).multiplyScalar(0.16 + 0.9 * t * t)), (t, a) => 1 + 0.05 * Math.cos(a * 9) * (t > 0.3 && t < 0.8 ? 1 : 0));
      glow.lathe([0, -0.45, 0], [0, 1, 0], [[0, 1.1], [0.05, 0.5], [0.06, 0.001]], 18, SPORE);
      for (let i = 0; i < 16; i++) {
        const [a, h] = [(i / 16) * TAU * 2.4, -0.6 - (i % 4) * 0.42];
        const r = 2.0 + (h > -0.8 ? 0 : 0.22);
        glow.ball(Math.cos(a) * r, h, Math.sin(a) * r, 0.13 + (i % 3) * 0.05, SPORE, 7, 5);
      }
      return [part(skin, surface('cap')), part(glow, surface('glow'))];
    },
  },
  bubbles: {
    id: 3, drops: 34, back: 0.9, tone: '#a8f0ff', tail: 3,
    source: (cave) => {
      const stone = new Mesher();
      mound(stone, 1.1, 0.42, tones('#8fa8a0', '#5a7a78', '#3f5a68', '#7f9a90'));
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * TAU + 0.2;
        stone.ball(Math.cos(a) * 1.9, -0.7 - (i % 3) * 0.3, Math.sin(a) * 1.9, [0.5, 0.42, 0.5], (i % 2 ? ROCK[0] : ROCK[3]) as Tone, 8, 6);
      }
      return [part(stone, STUFF.rock(cave))];
    },
  },
  sparks: {
    id: 4, drops: 84, back: 0.7, tone: '#ffc860', tail: 3,
    source: () => {
      const tube = new Mesher();
      const gold = new Mesher();
      const stripes = tones('#d8405a', '#fff0d8');
      const n = 20;
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
        for (let j = 0; j < 9; j++) {
          const [y0, y1] = [-6.3 + j * 0.7, -5.6 + j * 0.7];
          const s = (k: number, y: number): Point => [Math.cos(k + y * 0.5) * 0.95, y, Math.sin(k + y * 0.5) * 0.95];
          tube.quad([s(b, y0), s(a, y0), s(a, y1), s(b, y1)], stripes[Math.floor(i / 5) % 2] as Tone, 0.7 + j * 0.035);
        }
      }
      for (const y of [0, -3.1, -6.2]) gold.lathe([0, y, 0], [0, 1, 0], [[-0.3, 0.9], [-0.3, 1.16], [0.02, 1.16], [0.02, 0.7], [-0.5, 0.66]], 20, METAL[2] as Tone);
      gold.lathe([0, -6.4, 0], [0, 1, 0], [[-2.4, 1.6], [-0.4, 1.5], [0, 1.0]], 8, METAL[1] as Tone);
      return [part(tube, surface('cloth')), part(gold, STUFF.gold())];
    },
  },
  smoke: {
    id: 5, drops: 64, back: 0.8, tone: '#ff9a5a', tail: 8,
    source: () => {
      const brick = new Mesher();
      const clay = new Mesher();
      brick.beam([0, -9, 0], [0, -1.5, 0], 3.0, 3.0, BRICK[0] as Tone, 0.1);
      brick.beam([0, -1.9, 0], [0, -1.3, 0], 3.5, 3.5, BRICK[1] as Tone, 0.12);
      clay.lathe([0, 0, 0], [0, 1, 0], [[-1.4, 1.3], [-0.5, 1.12], [-0.25, 1.12], [-0.2, 1.3], [0.02, 1.3], [0.02, 1.0], [-0.9, 0.95]], 18, BRICK[2] as Tone);
      const ember = new Mesher();
      ember.lathe([0, -0.8, 0], [0, 1, 0], [[0, 1.0], [0.02, 0.001]], 16, EMBER);
      return [part(brick, STUFF.stone()), part(clay, surface('cloth')), part(ember, surface('glow'))];
    },
  },
  bolt: {
    id: 6, drops: 24, back: 2.4, tone: '#a89aff', tail: 22,
    source: () => [],
  },
  gust: {
    id: 7, drops: 42, back: 2.2, tone: '#cfe8ff', tail: 5,
    source: () => [],
  },
};
const POOL = new THREE.Color('#1f8fa8');
const SPORE = new THREE.Color('#c8ff5a');
const sporeTone = new THREE.Color();
const BRICK = tones('#b87a68', '#8a6a78', '#c87a52');
const EMBER = new THREE.Color('#ff7a2a');

const VERTEX_HEAD = /* glsl */ `
attribute vec4 aBase, aAxis, aState;
varying vec2 vP; varying vec4 vS; varying vec3 vW; varying vec2 vSize;
uniform float uTime;
`;

/** The column. vP.x: across in radii, vP.y: units from the mouth. vS: what it does (0 quiet, 1 warning, 2 on, 3 over), how far, seed, seconds. */
const COLUMN_VERTEX = /* glsl */ `
${VERTEX_HEAD}
void main() {
  vec3 eye = normalize(cameraPosition - (aBase.xyz + aAxis.xyz * aAxis.w * 0.5));
  vec3 side = normalize(cross(aAxis.xyz, eye));
  float along = position.y * (aAxis.w + TAIL + 2.0) - 2.0;
  vP = vec2(position.x * 3.4, along);
  vS = aState; vSize = vec2(aBase.w, aAxis.w);
  vW = aBase.xyz + aAxis.xyz * along + side * vP.x * aBase.w;
  gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
}`;

const COLUMN_FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vS; varying vec3 vW; varying vec2 vSize;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
uniform float uGentle;
uniform vec3 uTone;
float tex(vec2 p) { return texture2D(uNoise, p).r; }
float fine(vec2 p) { return texture2D(uNoise, p).g; }
// A layer of bubbles that rise: how bright their skin is, and how much they cover. Only whole ones, inside the column.
vec2 foam(vec2 p, float cell, float speed, float salt, float shift) {
  p.x += 0.22 * sin(p.y * 0.55 + salt) + 0.12 * sin(p.y * 1.3 - uTime * 4.0);
  p = vec2(p.x, p.y - uTime * speed) / cell; p.x += shift;
  p.y += hash12(vec2(floor(p.x), salt)) * 9.0;
  vec2 id = floor(p), q = fract(p) - 0.5;
  float h = hash12(id + salt), size = 0.22 + 0.2 * h;
  vec2 o = (vec2(hash12(id + salt + 31.7), hash12(id + salt + 57.3)) - 0.5) * (1.0 - 2.0 * size);
  q = (q - o) / size;
  float r = length(q), whole = step((abs(id.x + 0.5 + o.x - shift) + size) * cell, vSize.x * 1.05) * step(0.18, h);
  float skin = smoothstep(0.5, 0.92, r) * smoothstep(1.03, 0.95, r) * (0.62 + 0.38 * q.y) + 1.4 * smoothstep(0.3, 0.1, length(q - vec2(-0.34, 0.42)));
  return vec2(skin, smoothstep(1.02, 0.95, r) * 0.2 + skin * 0.45) * whole;
}
void main() {
  float state = vS.x, k = vS.y, seed = vS.z, age = vS.w;
  float x = vP.x, y = vP.y, ax = abs(x);
  float on = step(1.5, state) * step(state, 2.5), over = step(2.5, state), warn = step(0.5, state) * step(state, 1.5) * k;
  float tall = vSize.y;
  vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
  vec3 air = uAmbientTop * 1.5 + uMoonColor * 0.55 + lampLight(vW, -ray) * 0.45 + sparkLight(vW, -ray) * 0.35;
  // c covers what is behind it by the share a; glow is only added.
  vec3 c = vec3(0.0), glow = vec3(0.0); float a = 0.0;
  float power = on + over * (1.0 - k);
  // The front shoots out at once; at the end everything thins out quickly.
  float front = on > 0.5 ? smoothstep(age * 95.0 + 0.5, age * 95.0 - 5.0, y) : 1.0;
  float inside = smoothstep(-0.7, -0.2, y);
  // The far end is ragged and thins out behind what hurts.
  float rough = tex(vec2(x * 0.11 + seed * 3.0, y * 0.05 - uTime * 0.9));
  float end = smoothstep(tall + TAIL, tall + 0.1, y + (rough - 0.4) * TAIL * 0.8) * smoothstep(tall + TAIL, tall + TAIL * 0.45, y);

  #if LOOK == 0
    // Water: strands that race upwards, foam at the foot, a crown at the top.
    float flow = uTime * 2.6;
    float s1 = tex(vec2(x * 0.16 + seed, y * 0.022 - flow * 0.32));
    float s2 = fine(vec2(x * 0.42 + seed * 2.0, y * 0.05 - flow * 0.6));
    float strands = smoothstep(0.3, 0.75, s1 * 0.6 + s2 * 0.45);
    float wide = 0.97 + 0.12 * (s2 - 0.5) + 0.35 * exp(-max(y, 0.0) * 1.1) + 0.55 * smoothstep(tall - 2.5, tall + TAIL * 0.7, y);
    float shape = 0.55 + 0.45 * sqrt(max(1.0 - ax * ax, 0.0));
    c = mix(vec3(0.05, 0.3, 0.42), vec3(0.8, 0.97, 1.05), 0.25 + 0.75 * strands) * (air * 1.1 + vec3(0.34, 0.42, 0.48)) * shape;
    c += vec3(0.12, 0.3, 0.34) * smoothstep(0.5, 1.0, ax) * strands;
    a = smoothstep(wide, wide - 0.28, ax) * front * inside * end * (0.62 + 0.38 * strands) * power;
    // Before: the pool swells and boils.
    float dome = 0.25 + warn * (1.1 + 0.5 * sin(uTime * 23.0 + seed * 9.0) + 1.2 * fine(vec2(x * 0.3, uTime * 0.9)));
    float boil = smoothstep(dome, dome - 0.5, y / max(0.15, 1.0 - ax * ax * 0.8)) * smoothstep(1.02, 0.9, ax) * inside * (1.0 - on) * (0.35 + 0.6 * warn);
    c = mix(c, vec3(0.75, 0.95, 1.0) * (air + 0.4) * (0.6 + 0.7 * s2), boil * (1.0 - a) / max(a + boil * (1.0 - a), 0.001));
    a += boil * (1.0 - a);
    glow += uTone * exp(-abs(y) * 1.5 - x * x * 1.2) * (0.1 + 0.5 * warn);
  #elif LOOK == 1
    // Steam: narrow at the pipe, full width before it reaches the corridor.
    float px = x / mix(0.5, 1.0, smoothstep(-0.2, 1.6, y));
    float n = tex(vec2(px * 0.15 + seed, y * 0.035 - uTime * 0.95)) * 0.6 + fine(vec2(px * 0.3 - seed, y * 0.075 - uTime * 1.5)) * 0.45;
    c = vec3(1.0, 0.95, 0.9) * (air * 1.15 + vec3(0.3, 0.28, 0.3)) * (0.62 + 0.6 * n);
    a = smoothstep(1.12, 0.55, abs(px) + (n - 0.5) * 0.3 + (rough - 0.45) * 0.5) * inside * front * end * (0.55 + 0.45 * smoothstep(0.3, 0.65, n)) * power;
    float puff = smoothstep(1.0, 0.2, length(vec2(px * 1.2, (y - 0.7 * warn) / (0.4 + 1.6 * warn)))) * warn * smoothstep(0.2, 0.6, n + 0.2 * sin(uTime * 31.0));
    a = max(a, puff * 0.8);
    glow += vec3(1.0, 0.45, 0.16) * exp(-abs(y) * 2.2 - px * px * 1.6) * (0.12 + 1.1 * warn + 0.5 * on);
  #elif LOOK == 2
    // Spores: golden clouds that billow upwards.
    float n = tex(vec2(x * 0.09 + seed, y * 0.032 - uTime * 0.42)) * 0.7 + fine(vec2(x * 0.2 + seed, y * 0.07 - uTime * 0.7)) * 0.35;
    float billow = smoothstep(0.3, 0.72, n), body = smoothstep(1.12, 0.35, ax + (rough - 0.45) * 0.4) * inside * front * end * power;
    c = vec3(0.09, 0.2, 0.03); a = body * 0.42;
    glow = mix(vec3(0.07, 0.26, 0.02), vec3(0.58, 0.5, 0.09), billow * (1.0 - 0.45 * ax)) * (0.35 + 0.85 * billow) * body;
    glow += uTone * exp(-abs(y - 0.2) * 1.1 - x * x * 1.5) * (0.22 + 1.2 * warn * (0.75 + 0.25 * sin(uTime * 18.0)));
  #elif LOOK == 3
    float n = tex(vec2(x * 0.18 + seed, y * 0.05 - uTime * 0.7));
    // The water between the bubbles has no edge of its own; the bubbles alone show how wide it is.
    float wide = 0.92 + 0.06 * sin(y * 1.9 - uTime * 11.0 + seed * 40.0) + 0.05 * sin(y * 3.7 - uTime * 15.0) + (rough - 0.45) * 0.45;
    float core = clamp(1.0 - (ax * ax) / (wide * wide), 0.0, 1.0);
    float body = core * core * smoothstep(-0.5, 1.8, y) * inside * front * end * power;
    vec2 u = vec2(x * vSize.x, y + seed * 61.0);
    // Large ones in the middle, smaller ones around them.
    vec2 f = foam(u, 2.4, 11.0, 3.0, 0.5), g = foam(u, 1.3, 15.0, 11.0, 0.0), h = foam(u, 0.72, 20.0, 23.0, 0.5);
    vec3 skin = vec3(0.75, 0.98, 1.08) * (air + 0.62);
    float show = inside * front * end * power;
    c = mix(vec3(0.16, 0.5, 0.66) * (air + 0.4) * (0.5 + 0.9 * n), skin, clamp(f.x + g.x + h.x, 0.0, 1.0));
    a = clamp(body * (0.22 + 0.22 * n) + (f.y + g.y * 0.9 + h.y * 0.8) * show, 0.0, 0.92);
    glow += skin * (f.x + g.x * 0.8 + h.x * 0.6) * show * 0.3;
    glow += uTone * exp(-abs(y) * 1.4 - x * x * 1.7) * (0.12 + warn * 0.8);
  #elif LOOK == 4
    // A fountain of fire: white in the middle, golden threads around it.
    float threads = smoothstep(0.42, 0.85, fine(vec2(x * 0.5 + seed, y * 0.045 - uTime * 2.4)) * 0.7 + tex(vec2(x * 0.3 - seed, y * 0.03 - uTime * 1.7)) * 0.45);
    float body = smoothstep(1.05, 0.55, ax) * inside * front * smoothstep(tall + TAIL, tall - 4.0, y + (rough - 0.4) * 3.0) * power;
    glow = (vec3(1.5, 0.95, 0.35) * threads + vec3(1.0, 0.42, 0.1) * 0.35 + vec3(1.4, 1.2, 0.8) * exp(-x * x * 7.0) * smoothstep(9.0, 0.0, y)) * body * mix(0.7, 1.15, uGentle);
    a = body * 0.3;
    glow += vec3(1.5, 0.9, 0.35) * exp(-abs(y) * 2.6 - x * x * 3.5) * (0.1 + warn * (0.8 + 0.5 * sin(uTime * 41.0)) + on);
  #elif LOOK == 5
    // Smoke, with embers at its foot.
    float s1 = tex(vec2(x * 0.12 + seed, y * 0.05 - uTime * 0.36));
    float n = s1 * 0.65 + fine(vec2(x * 0.26 + seed, y * 0.1 - uTime * 0.6)) * 0.45;
    // Paler than any night sky behind it, because it hurts.
    c = mix(vec3(0.3, 0.25, 0.4), vec3(0.85, 0.78, 0.95), n) * (air * 0.9 + 0.42);
    c += vec3(1.3, 0.42, 0.1) * exp(-max(y, 0.0) * 0.3) * (0.35 + 0.8 * n);
    // The puffs around it make the picture; this only fills the gaps between them.
    a = smoothstep(1.02, 0.35, ax + (n - 0.5) * 0.4) * inside * front * end * 0.88 * power;
    float wisp = smoothstep(0.5 + warn * 0.4, 0.0, abs(x - 0.25 * sin(y * 1.3 - uTime * 2.0 + seed)) + 0.3 - 0.4 * n) * smoothstep(1.5 + 5.0 * warn, 0.0, y) * inside * (1.0 - on);
    a = max(a, wisp * (0.3 + 0.5 * warn));
    glow += vec3(1.4, 0.5, 0.12) * exp(-abs(y) * 1.7 - x * x * 1.6) * (0.16 + warn * (0.7 + 0.3 * sin(uTime * 25.0)));
  #elif LOOK == 6
    // Lightning: the way it takes changes a few times while it burns.
    float beat = floor(max(age, 0.0) * mix(5.0, 16.0, uGentle)) + floor(seed * 170.0);
    if (warn > 0.0) beat = floor(uTime * mix(6.0, 14.0, uGentle));
    float path = 0.0, wild = 1.0, q = y * 0.21;
    for (int i = 0; i < 4; i++) {
      float h0 = hash12(vec2(floor(q), beat + float(i) * 7.0)), h1 = hash12(vec2(floor(q) + 1.0, beat + float(i) * 7.0));
      path += (mix(h0, h1, fract(q)) - 0.5) * wild; wild *= 0.52; q *= 2.07;
    }
    float line = abs(x - path * 0.95), cell = floor(y * 0.33);
    float twig = smoothstep(0.075, 0.02, abs(x - path * 0.95 - (hash12(vec2(cell, beat)) - 0.5) * 2.0 * fract(y * 0.33))) * step(0.45, hash12(vec2(cell, beat + 3.0)));
    float fill = smoothstep(1.06, 0.72, ax), rim = smoothstep(1.68, 1.0, ax);
    front *= end;
    float burn = power * mix(0.62, 0.75 + 0.25 * sin(age * 70.0), uGentle) * inside * front;
    glow = (vec3(2.4, 2.3, 3.0) * smoothstep(0.17, 0.05, line) + vec3(0.75, 0.6, 1.9) * exp(-line * 2.4) * rim + vec3(1.2, 1.1, 2.2) * twig) * burn * mix(0.55, 1.0, uGentle);
    glow += vec3(0.32, 0.24, 0.85) * fill * burn * 0.75;
    a = fill * burn * 0.25;
    // Thin leaders feel their way down before.
    float reach = smoothstep(warn * (tall + 2.0), warn * (tall + 2.0) - 3.0, y);
    glow += vec3(0.8, 0.7, 1.7) * smoothstep(0.075, 0.015, line) * reach * step(0.02, warn) * (0.4 + 0.6 * uGentle * step(0.4, hash12(vec2(floor(uTime * 24.0), seed)))) * inside;
    glow += vec3(0.6, 0.5, 1.5) * exp(-max(y, 0.0) * 0.42 - x * x * 0.5) * rim * rim * (0.1 + warn + 0.8 * burn) * smoothstep(-2.0, 0.5, y);
  #else
    // Wind: tall bent threads.
    float s1 = fine(vec2(y * 0.02 - uTime * 0.85, x * 0.32 + 0.04 * sin(y * 0.5 + uTime * 3.0) + seed));
    float s2 = fine(vec2(y * 0.035 - uTime * 1.3, x * 0.7 + 0.06 * sin(y * 0.33 - uTime * 2.0) - seed));
    float threads = smoothstep(0.52, 0.78, s1) + 0.7 * smoothstep(0.56, 0.8, s2);
    float body = smoothstep(1.08, 0.6, ax) * smoothstep(-0.6, 3.4, y) * front * end * power;
    c = uTone * (air * 0.6 + 0.3);
    a = body * (0.12 + 0.22 * min(threads, 1.0));
    glow = (uAmbientTop * 1.2 + uMoonColor * 0.5 + 0.3) * threads * body * 0.55;
  #endif

  // A faint warm outline shows where it is going to be.
  // Soft and uneven, or else it would look like a box of glass.
  float side = (ax - 0.78 - (rough - 0.45) * 0.35) / 0.2;
  float mark = (exp(-side * side) * 0.26 + exp(-ax * ax * 2.2) * 0.1) * smoothstep(1.3, 0.95, ax) * smoothstep(-0.5, 1.5, y) * smoothstep(tall + 1.0, tall * 0.35, y);
  glow += vec3(1.0, 0.62, 0.24) * mark * warn * (0.6 + 0.4 * sin(y * 0.9 - uTime * 16.0)) * 0.65;

  float haze = hazeAmount(cameraPosition, ray, d);
  c = mix(c, hazeColor(ray), haze * 0.75);
  gl_FragColor = vec4(c * a + glow * (1.0 - 0.55 * haze), a) * smoothstep(1.5, 7.0, d);
}`;
const DROP_VERTEX = /* glsl */ `
${VERTEX_HEAD}
attribute vec4 aSeed;
/** vA: how strong it is; vMore: kind, seed, height over the mouth. */
varying float vA; varying vec3 vMore;
uniform float uGentle;
vec3 hash3(float n) { return fract(sin(vec3(n, n + 1.7, n + 4.1) * 78.233) * 43758.5453); }
void main() {
  vP = position.xy; vS = aState; vSize = vec2(aBase.w, aAxis.w);
  float state = aState.x, k = aState.y, r = aBase.w, tall = aAxis.w;
  float on = step(1.5, state) * step(state, 2.5), over = step(2.5, state), warn = step(0.5, state) * step(state, 1.5) * k;
  vec3 up = aAxis.xyz;
  vec3 eye = normalize(cameraPosition - aBase.xyz);
  vec3 side = normalize(cross(up, eye)), deep = cross(side, up);
  // Drops live again and again, each time somewhere else.
  float clock = uTime * SPEED * (0.75 + 0.5 * aSeed.w) + aSeed.x * 7.0 + aState.z * 3.0;
  float turn = floor(clock), t = fract(clock);
  vec3 h = hash3(turn * 0.37 + aSeed.x * 19.0 + aSeed.y * 7.0);
  float a = h.x * 6.2831853, busy = 0.0, size = 0.1, kind = h.y;
  vec3 p = vec3(0.0), round = side * cos(a) + deep * sin(a);
  vA = 1.0;
  #if LOOK == 0
    // Spray that flies off the column, and hops over the pool before.
    float from = (aSeed.z < 0.4 ? 1.0 : h.z) * tall * 0.95;
    float far = 1.0 + (1.2 + 2.6 * h.y) * t;
    vec3 fly = round * r * far + up * (from + 5.0 * t - 11.0 * t * t);
    vec3 hop = round * r * (0.4 + 0.9 * t) + up * ((1.2 + 5.5 * warn) * (0.4 + h.y) * t * (1.0 - t) * 2.4 - 0.2);
    p = mix(hop, fly, step(0.5, on + over));
    busy = on + over * (1.0 - k) + max(warn, 0.16 * step(h.z, 0.4)) * (1.0 - on);
    size = mix(0.1, 0.3, aSeed.w * aSeed.w) * (1.0 + 0.7 * on);
    vA = (1.0 - t) * smoothstep(0.0, 0.1, t);
  #elif LOOK == 1
    float go = t * (tall + TAIL * 0.5);
    p = up * go * mix(0.14, 1.0, on) + round * r * (0.6 + 0.6 * h.y) * smoothstep(-1.0, 3.0, go);
    busy = on + over * (1.0 - k) * 0.6 + warn * 0.8;
    size = r * (0.3 + 0.4 * h.z) * (0.5 + t);
    vA = 0.4 * (1.0 - t) * smoothstep(0.0, 0.15, t);
  #elif LOOK == 2
    // Bright grains, and between them soft clouds that swell on their way up.
    float cloud = step(aSeed.z, 0.34);
    float go = t * mix(3.5, tall + TAIL * 0.7, on);
    float w = r * mix(0.2 + 0.85 * sqrt(h.y), 0.45 * h.y, cloud);
    p = up * go + side * (cos(a) * w + sin(uTime * 1.6 + h.z * 9.0) * 0.3) + deep * sin(a) * w;
    busy = on + over * (1.0 - k) + max(warn, 0.3 * step(h.z, 0.35)) * (1.0 - on);
    size = mix(mix(0.14, 0.42, aSeed.w * aSeed.w), r * (0.55 + 0.5 * t) * mix(0.55, 1.0, on), cloud);
    vA = (1.0 - t * t) * smoothstep(0.0, 0.1, t) * (0.7 + 0.3 * sin(uTime * mix(9.0, 2.0, cloud) + h.x * 20.0));
    kind = mix(kind, 2.0 + h.z, cloud);
  #elif LOOK == 3
    // Bubbles that slip out of the column, and a few that rise all the time.
    float go = t * mix(3.0 + 3.0 * warn, tall + 1.5, on);
    float w = r * mix(0.8 * sqrt(h.y), 0.9 + 0.25 * h.y, on);
    p = up * go + side * (cos(a) * w + sin(uTime * 3.0 + h.z * 9.0) * 0.18) + deep * sin(a) * w;
    busy = on + over * (1.0 - k) + max(warn, 0.3 * step(h.z, 0.5)) * (1.0 - on);
    size = mix(0.12, 0.5, aSeed.w * aSeed.w) * (0.6 + 0.5 * t);
    vA = smoothstep(1.0, 0.85, t) * smoothstep(0.0, 0.08, t);
  #elif LOOK == 4
    float high = on > 0.5 ? tall * (0.55 + 0.6 * h.y) : 1.0 + 2.2 * warn;
    float w = r * (0.1 + 0.95 * h.z) * mix(1.0, t, 0.75);
    p = up * high * (1.0 - (1.0 - t) * (1.0 - t)) + round * w - up * t * t * high * 0.22;
    busy = on + over * (1.0 - k) + max(warn, 0.12) * (1.0 - on);
    size = mix(0.12, 0.26, aSeed.w);
    vA = (1.0 - t) * (0.6 + 0.4 * sin(uTime * 40.0 + h.x * 50.0));
  #elif LOOK == 5
    // Most are puffs of smoke that swell on their way up, some are embers.
    kind = step(0.25, aSeed.z);
    float go = t * mix(2.0 + 5.0 * warn, tall + TAIL, on);
    float swell = smoothstep(0.0, 5.0, go) + 0.8 * smoothstep(tall, tall + TAIL, go);
    p = up * (go - 0.3) + mix(round * r * 0.8 * (0.4 + h.y), side * cos(a) * r * 0.42 * (0.3 + swell) + deep * sin(a) * r * 0.3, kind);
    busy = on + over * (1.0 - k) + max(warn, mix(0.12, 0.35, kind)) * (1.0 - on);
    size = mix(0.07 + 0.09 * aSeed.w, r * mix(0.4, 0.5 + 0.34 * swell, on), kind);
    vA = smoothstep(0.0, 0.1, t) * mix(1.0 - t, smoothstep(1.0, 0.55, t) * mix(0.75, 0.95, on), kind);
    vA *= mix(1.0, step(go, aState.w * 95.0 + 1.0), on);
    h.z = go;
  #elif LOOK == 6
    // Vapour around the top, sparks where it strikes.
    kind = step(0.6, aSeed.z);
    vec3 cloud = side * (aSeed.x - 0.5) * r * 3.6 + deep * (aSeed.w - 0.5) * r * 2.4 + up * ((aSeed.y - 0.62) * 2.6 - 0.6);
    vec3 hit = up * tall * h.z + round * (0.3 + 2.4 * t) - up * (3.0 * t - 5.0 * t * t);
    p = mix(cloud, hit, kind);
    busy = mix(1.0, on, kind);
    size = mix(r * (0.8 + 0.5 * aSeed.w), 0.15, kind);
    vA = mix(0.95, 1.0 - t, kind);
  #else
    // A small cloud that blows, and leaves in the wind.
    kind = step(0.34, aSeed.z);
    float go = t * mix(2.5 + 2.0 * warn, tall + TAIL * 0.6, on);
    float w = r * sqrt(h.y) * 0.95;
    vec3 leaf = up * go + side * (cos(a) * w + sin(go * 0.55 + h.z * 9.0) * 0.35) + deep * sin(a) * w;
    float b = aSeed.x * 6.2831853, puffs = r * (0.35 + 0.65 * aSeed.w);
    vec3 cloud = side * cos(b) * puffs + deep * sin(b) * puffs * 0.8 - up * (0.6 + 1.5 * aSeed.y - 0.5 * warn - 0.7 * on);
    p = mix(cloud, leaf, kind);
    busy = mix(1.0, on + over * (1.0 - k) * 0.5 + max(warn, 0.2 * step(h.z, 0.5)) * (1.0 - on), kind);
    size = mix(r * (0.5 + 0.35 * aSeed.w) * (1.0 + 0.12 * warn * sin(uTime * 30.0)), 0.13 + 0.17 * aSeed.w, kind);
    vA = mix(0.85, smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.8, t), kind);
  #endif
  vMore = vec3(kind, aSeed.x * 7.0 + aSeed.y * 3.0, h.z);
  if (busy * (0.4 + 0.6 * aSeed.y) < 0.08 || aBase.w <= 0.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  vA *= min(1.0, busy * 1.3);
  vW = aBase.xyz + p;
  vec4 m = viewMatrix * vec4(vW, 1.0);
  vA *= smoothstep(1.2, 6.0, -m.z);
  vec2 q = position.xy;
  #if LOOK == 4
    // Sparks are drawn out along their way.
    vec2 way = normalize((viewMatrix * vec4(up * (0.6 - t) + (side * cos(a)) * 0.4, 0.0)).xy + vec2(1e-4, 0.0));
    q = position.x * vec2(way.y, -way.x) * 0.4 + position.y * way * 2.4;
  #elif LOOK == 7
    float b2 = uTime * (3.0 + 5.0 * h.y) + h.x * 9.0;
    q = mix(q, mat2(cos(b2), sin(b2), -sin(b2), cos(b2)) * (position.xy * vec2(1.0, 0.45 + 0.4 * sin(b2 * 1.3))), kind);
  #endif
  m.xy += q * size;
  gl_Position = projectionMatrix * m;
}`;

const DROP_FRAGMENT = /* glsl */ `
varying vec2 vP; varying vec4 vS; varying vec3 vW; varying vec2 vSize; varying float vA; varying vec3 vMore;
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
uniform vec3 uTone;
// A soft ball of cloud with light from above and its own rough edge.
vec4 puff(vec3 dark, vec3 light, vec3 air) {
  float n = texture2D(uNoise, vP * 0.23 + vMore.y).r * 0.62 + texture2D(uNoise, vP * 0.5 - vMore.y + uTime * 0.02).g * 0.38;
  float r = length(vP);
  return vec4(mix(dark, light, smoothstep(-0.75, 0.85, vP.y * 0.7 + vP.x * 0.2 + (n - 0.5) * 1.5)) * air * (0.7 + 0.5 * n), smoothstep(0.98, 0.3, r + (n - 0.42) * 0.75));
}
void main() {
  float r = length(vP), kind = vMore.x;
  if (r > 1.0) discard;
  vec3 ray = vW - cameraPosition; float d = length(ray); ray /= d;
  vec3 air = uAmbientTop * 1.4 + uMoonColor * 0.6 + sparkLight(vW, -ray) * 0.5;
  float haze = 1.0 - 0.6 * hazeAmount(cameraPosition, ray, d);
  float warn = step(0.5, vS.x) * step(vS.x, 1.5) * vS.y, on = step(1.5, vS.x) * step(vS.x, 2.5);
  // c covers by the share a, glow is only added.
  vec3 c = vec3(0.0), glow = vec3(0.0); float a = 0.0;
  #if LOOK == 0
    a = smoothstep(1.0, 0.4, r) * 0.85; c = vec3(0.85, 0.97, 1.0) * (air + 0.5) * (0.7 + 0.5 * vP.y);
  #elif LOOK == 1
    vec4 s = puff(vec3(0.6, 0.55, 0.62), vec3(1.0, 0.96, 0.95), air + 0.35);
    c = s.rgb; a = s.a;
  #elif LOOK == 2
    if (kind > 1.5) {
      float n = texture2D(uNoise, vP * 0.21 + vMore.y).r;
      glow = mix(vec3(0.16, 0.42, 0.05), vec3(0.55, 0.46, 0.1), kind - 2.0) * smoothstep(0.95, 0.1, r + (n - 0.45) * 0.9) * 0.5;
    } else glow = mix(vec3(0.55, 1.0, 0.2), vec3(1.0, 0.95, 0.5), kind) * (exp(-r * r * 7.0) + 1.6 * exp(-r * r * 50.0)) * smoothstep(1.0, 0.7, r);
  #elif LOOK == 3
    float skin = smoothstep(0.55, 0.9, r) * smoothstep(1.0, 0.93, r) * (0.62 + 0.38 * vP.y) + 1.4 * smoothstep(0.28, 0.08, length(vP - vec2(-0.35, 0.4)));
    a = clamp(0.12 + skin * 0.55, 0.0, 1.0) * smoothstep(1.0, 0.95, r); c = vec3(0.75, 0.98, 1.08) * (air + 0.6);
    glow = c * skin * 0.25;
  #elif LOOK == 4
    glow = mix(vec3(1.6, 0.7, 0.2), vec3(1.7, 1.4, 0.8), kind) * exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r) * 1.3;
  #elif LOOK == 5
    if (kind > 0.5) {
      vec4 s = puff(vec3(0.22, 0.17, 0.32), vec3(1.0, 0.92, 1.05), air + 0.42);
      float foot = exp(-max(vMore.z, 0.0) * 0.22);
      c = s.rgb + vec3(1.35, 0.46, 0.12) * foot * (0.35 + 0.5 * smoothstep(0.7, -0.8, vP.y)); a = s.a * 0.95;
    } else glow = vec3(1.6, 0.6, 0.16) * exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r);
  #elif LOOK == 6
    if (kind < 0.5) {
      vec4 s = puff(vec3(0.1, 0.08, 0.2), vec3(0.42, 0.37, 0.7), air + 0.3);
      a = s.a * 0.9;
      c = s.rgb + vec3(0.65, 0.55, 1.6) * (0.06 + warn + on * 0.9) * (0.35 + 0.4 * r) * smoothstep(0.7, -0.7, vP.y);
    } else glow = vec3(1.4, 1.3, 2.2) * exp(-r * r * 5.0) * smoothstep(1.0, 0.7, r);
  #else
    if (kind < 0.5) {
      vec4 s = puff(vec3(0.3, 0.34, 0.56), vec3(0.9, 0.94, 1.05), air + 0.25);
      a = s.a * 0.85; c = s.rgb + uTone * 0.4 * (warn + 0.5 * on) * smoothstep(1.0, 0.2, r);
    } else {
      // Leaves and petals.
      a = smoothstep(0.95, 0.8, length(vP * vec2(1.0, 1.0 + 0.8 * abs(vP.x))));
      c = mix(vec3(0.5, 0.72, 0.36), vec3(0.95, 0.7, 0.36), vMore.z) * (air + 0.35) * (0.8 + 0.3 * vP.y);
    }
  #endif
  gl_FragColor = vec4((c * a + glow) * haze, a) * vA;
}`;
/** All jets of one look. */
class Jets {
  readonly group = new THREE.Group();
  private readonly base = new Float32Array(MAX * 4);
  private readonly axis = new Float32Array(MAX * 4);
  private readonly state = new Float32Array(MAX * 4);
  private readonly columns: THREE.InstancedBufferAttribute[];
  private readonly drops: THREE.InstancedBufferAttribute[];
  private readonly column: THREE.InstancedBufferGeometry;
  private readonly spray: THREE.InstancedBufferGeometry;
  private readonly sources: THREE.InstancedMesh[] = [];
  private readonly made: THREE.Material[] = [];
  private count = 0;

  constructor(
    private readonly look: JetLook,
    cave: boolean,
    gentle: { value: number },
  ) {
    const attribute = (n: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    const uniforms = { ...shared(), uGentle: gentle, uTone: { value: new THREE.Color(look.tone) } };
    const material = (vertexShader: string, fragmentShader: string): THREE.ShaderMaterial => {
      const m = new THREE.ShaderMaterial({
        defines: { LOOK: look.id, TAIL: look.tail.toFixed(1), SPEED: (SPEEDS[look.id] as number).toFixed(2) },
        uniforms,
        vertexShader,
        fragmentShader,
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        // Colour times cover: so the same picture can cover and shine.
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
      });
      this.made.push(m);
      return m;
    };
    this.column = new THREE.InstancedBufferGeometry();
    this.column.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, 0, 0, 0.5, 0, 0, 0.5, 1, 0, -0.5, 1, 0], 3));
    this.column.setIndex([0, 1, 2, 0, 2, 3]);
    this.columns = ['aBase', 'aAxis', 'aState'].map((name) => {
      const a = attribute(MAX);
      this.column.setAttribute(name, a);
      return a;
    });
    this.spray = new THREE.InstancedBufferGeometry();
    this.spray.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    this.spray.setIndex([0, 1, 2, 0, 2, 3]);
    const { drops } = look;
    this.drops = ['aBase', 'aAxis', 'aState'].map((name) => {
      const a = attribute(MAX * drops);
      this.spray.setAttribute(name, a);
      return a;
    });
    const seed = new Float32Array(MAX * drops * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    this.spray.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    for (const [geometry, m, order] of [[this.column, material(COLUMN_VERTEX, COLUMN_FRAGMENT), 24], [this.spray, material(DROP_VERTEX, DROP_FRAGMENT), 25]] as const) {
      const mesh = new THREE.Mesh(geometry, m);
      mesh.frustumCulled = false;
      mesh.renderOrder = order;
      this.group.add(mesh);
    }
    for (const { geometry, material: stuff } of look.source(cave)) {
      const mesh = new THREE.InstancedMesh(geometry, stuff, MAX);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.sources.push(mesh);
      this.group.add(mesh);
    }
    this.end();
  }

  begin(): void {
    this.count = 0;
  }

  /** `floor`: where the ground is at this place, if the scenery knows. */
  add(e: Entity, from: Side, path: FlightPath, now: number, t: number, floor: number | null): void {
    if (this.count >= MAX || !e.cycle) return;
    const i = this.count++;
    const f = path.frame(e.s, frame);
    const { back } = this.look;
    // The end of the corridor it comes from, and the far end of the column.
    const upwards = from === 'floor' || from === 'left';
    const edge = e.flat ? f.width : f.height;
    const mouth = upwards ? (from === 'floor' && floor !== null ? floor : -edge - back) : edge + back;
    const end = upwards ? (e.high > 50 ? edge + 1.2 : e.high) : e.low < -50 ? -edge - 1.2 : e.low;
    const [x, y] = e.flat ? [mouth, e.y] : [e.x, mouth];
    const way = upwards ? 1 : -1;
    const [dx, dy] = e.flat ? [way, 0] : [0, way];
    const [px, py, pz] = [f.px + f.rx * x + f.ux * y, f.py + f.ry * x + f.uy * y, f.pz + f.rz * x + f.uz * y];
    const [ax, ay, az] = [f.rx * dx + f.ux * dy, f.ry * dx + f.uy * dy, f.rz * dx + f.uz * dy];
    const { period, on, phase } = e.cycle;
    const at = ((((now / period + phase) % 1) + 1) % 1) * period;
    const left = period - at;
    let [state, k, age] = [0, 0, at];
    if (at < on) state = 2;
    else if (left < JET_WARNING) [state, k] = [1, 1 - left / JET_WARNING];
    else if (at < on + 0.3) [state, k, age] = [3, (at - on) / 0.3, at - on];
    this.base.set([px, py, pz, e.radius], i * 4);
    this.axis.set([ax, ay, az, Math.abs(end - mouth)], i * 4);
    this.state.set([state, k, (e.id * 0.618) % 1, age], i * 4);
    if (this.sources.length > 0) {
      // Shaking a little before it bursts out.
      const size = e.radius / 1.6;
      const shake = state === 1 ? k * 0.05 : state === 2 ? 0.02 : 0;
      up.set(ax, ay, az);
      ahead.set(f.tx, f.ty, f.tz);
      side.crossVectors(up, ahead);
      basis.makeBasis(side, up, ahead);
      basis.scale(scale.set(size * (1 + shake * Math.sin(t * 47)), size * (1 - shake * Math.sin(t * 47 + 1)), size * (1 + shake * Math.sin(t * 53))));
      basis.setPosition(px, py, pz);
      for (const mesh of this.sources) mesh.setMatrixAt(i, basis);
    }
  }

  end(): void {
    const { count, look } = this;
    this.group.visible = count > 0;
    if (count > 0) {
      [this.base, this.axis, this.state].forEach((values, a) => {
        const column = this.columns[a] as THREE.InstancedBufferAttribute;
        (column.array as Float32Array).set(values);
        column.needsUpdate = true;
        const drop = this.drops[a] as THREE.InstancedBufferAttribute;
        const out = drop.array as Float32Array;
        for (let i = 0; i < count; i++) {
          const one = values.subarray(i * 4, i * 4 + 4);
          for (let k = 0; k < look.drops; k++) out.set(one, (i * look.drops + k) * 4);
        }
        drop.clearUpdateRanges();
        drop.addUpdateRange(0, count * look.drops * 4);
        drop.needsUpdate = true;
      });
    }
    this.column.instanceCount = count;
    this.spray.instanceCount = count * look.drops;
    for (const mesh of this.sources) {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    this.column.dispose();
    this.spray.dispose();
    for (const mesh of this.sources) {
      mesh.geometry.dispose();
      mesh.dispose();
    }
    for (const m of this.made) m.dispose();
  }
}
const frame = emptyFrame();
const basis = new THREE.Matrix4();
const up = new THREE.Vector3();
const ahead = new THREE.Vector3();
const side = new THREE.Vector3();
const scale = new THREE.Vector3();

export const JET_LOOKS = Object.keys(LOOKS);

/** All jets of a flight. */
export class JetField {
  readonly group = new THREE.Group();
  private readonly fields = new Map<string, Jets>();
  private readonly gentle: { value: number };

  constructor(
    looks: Iterable<string>,
    private readonly cave: boolean,
    gentle: boolean,
  ) {
    this.gentle = { value: gentle ? 0 : 1 };
    for (const look of looks) this.field(look);
  }

  private field(look: string): Jets {
    // Unknown looks become steam.
    const name = look in LOOKS ? look : 'steam';
    let found = this.fields.get(name);
    if (!found) {
      found = new Jets(LOOKS[name] as JetLook, this.cave, this.gentle);
      this.fields.set(name, found);
      this.group.add(found.group);
    }
    return found;
  }

  begin(): void {
    for (const field of this.fields.values()) field.begin();
  }

  add(e: Entity, from: Side, path: FlightPath, now: number, t: number, floor: number | null = null): void {
    this.field(e.look).add(e, from, path, now, t, floor);
  }

  end(): void {
    for (const field of this.fields.values()) field.end();
  }

  dispose(): void {
    for (const field of this.fields.values()) field.dispose();
  }
}
