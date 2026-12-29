import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Land } from '../../round/land';
import type { Round } from '../../round/round';
import type { Assets } from '../assets';
import { type Mesher, type Point, type Tone, tones } from '../mesher';
import { type Bench, circle, forge } from '../scenes/town-kit';
import { materialName, type MoonShadow, surface } from '../surface';
import { apple, bunch, BLOOMS, heart, GINGER, PLANK, pretzel, BREADS } from './market';

/**
 * The people of the little town: traders and customers, 3.4 to 4 units tall. They stand around, shift their weight, and turn round when a
 * postwoman comes by who is no taller than their boots.
 */

const SKIN = tones('#f0bf98', '#e0a57c', '#f6d2b2', '#c98a62');
const HAIR = tones('#5a3a24', '#8a5a30', '#2f2622', '#c9a05a', '#d8d4d0', '#a8502a');
const WHITE = new THREE.Color('#f6eee0');
const DARK = new THREE.Color('#2e2830');
const BOOT = new THREE.Color('#4a3226');
const ROSE = new THREE.Color('#e88a72');

type Hat = 'none' | 'felt' | 'flat' | 'bowler' | 'straw' | 'scarf' | 'wool' | 'bun' | 'plaits' | 'band';
type Arm = 'down' | 'hold' | 'hip' | 'up' | 'behind' | 'play';

interface Look {
  tall: number;
  wide: number;
  skin: number;
  hair: number;
  hat: Hat;
  hatTone: string;
  coat: string;
  /** Trousers, or a skirt in this colour. */
  legs?: string;
  skirt?: string;
  apron?: string;
  vest?: string;
  shawl?: string;
  beard?: 'moustache' | 'full';
  left: Arm;
  right: Arm;
  holds?: 'basket' | 'flowers' | 'pretzel' | 'heart' | 'stick' | 'balloon' | 'umbrella' | 'trumpet' | 'clarinet' | 'horn' | 'drum';
}

const LOOKS: readonly Look[] = [
  { tall: 3.8, wide: 1.05, skin: 1, hair: 0, hat: 'felt', hatTone: '#6b4a30', coat: '#efe4d0', vest: '#7a5234', legs: '#5a4a40', beard: 'moustache', left: 'hip', right: 'down' },
  { tall: 3.5, wide: 1.1, skin: 0, hair: 1, hat: 'scarf', hatTone: '#c83a3a', coat: '#8a5a48', skirt: '#4a5a86', apron: '#f2e6d0', left: 'hold', right: 'down', holds: 'basket' },
  { tall: 3.9, wide: 1, skin: 2, hair: 2, hat: 'flat', hatTone: '#5f6a4a', coat: '#4f6a4e', legs: '#4a4038', shawl: '#c8862e', left: 'down', right: 'behind' },
  { tall: 3.3, wide: 1.15, skin: 0, hair: 4, hat: 'bun', hatTone: '#ffffff', coat: '#6a4a6e', skirt: '#54424e', shawl: '#b06a7a', left: 'down', right: 'hold', holds: 'stick' },
  { tall: 3.7, wide: 1.2, skin: 1, hair: 5, hat: 'straw', hatTone: '#d9b060', coat: '#f0e6d4', legs: '#6a5240', apron: '#3f6a8a', beard: 'full', left: 'hold', right: 'hold' },
  { tall: 2.6, wide: 0.82, skin: 2, hair: 3, hat: 'plaits', hatTone: '#d8434a', coat: '#d8b04a', skirt: '#c04a4a', left: 'down', right: 'up', holds: 'balloon' },
  { tall: 2.4, wide: 0.82, skin: 0, hair: 1, hat: 'flat', hatTone: '#7a5a3c', coat: '#5a7a9a', legs: '#6a5a4a', left: 'hold', right: 'down', holds: 'pretzel' },
  { tall: 3.8, wide: 1.1, skin: 2, hair: 2, hat: 'bowler', hatTone: '#2f2a30', coat: '#4a4454', legs: '#3c3840', vest: '#8a3a44', beard: 'moustache', left: 'hold', right: 'behind', holds: 'umbrella' },
  { tall: 3.6, wide: 0.95, skin: 0, hair: 5, hat: 'straw', hatTone: '#e2c078', coat: '#7f9a6a', skirt: '#a8604a', left: 'hold', right: 'hold', holds: 'flowers' },
  { tall: 3.7, wide: 1.05, skin: 3, hair: 2, hat: 'wool', hatTone: '#b8452e', coat: '#9a6a3a', legs: '#4a4a5a', shawl: '#e8d8b0', beard: 'full', left: 'hold', right: 'down', holds: 'heart' },
  // The brass band.
  { tall: 3.7, wide: 1.1, skin: 0, hair: 0, hat: 'band', hatTone: '#27386e', coat: '#b8303a', vest: '#b8303a', legs: '#f2ead8', beard: 'moustache', left: 'play', right: 'play', holds: 'trumpet' },
  { tall: 3.6, wide: 0.95, skin: 2, hair: 5, hat: 'band', hatTone: '#27386e', coat: '#b8303a', legs: '#f2ead8', left: 'play', right: 'hold', holds: 'clarinet' },
  { tall: 3.8, wide: 1.25, skin: 1, hair: 2, hat: 'band', hatTone: '#27386e', coat: '#b8303a', vest: '#b8303a', legs: '#f2ead8', beard: 'full', left: 'hold', right: 'hold', holds: 'horn' },
  { tall: 3.6, wide: 1, skin: 3, hair: 0, hat: 'band', hatTone: '#27386e', coat: '#b8303a', legs: '#f2ead8', left: 'hold', right: 'hold', holds: 'drum' },
];
/** Kinds of those who come to the market: 0 to 9. */
export const TOWNSPEOPLE = 10;
/** Kinds that play in the brass band. */
export const MUSICIANS = [10, 11, 12, 13] as const;

/** Two joined tubes: an arm or a leg. */
function limb(m: Mesher, a: Point, b: Point, c: Point, r: number, tone: Tone): void {
  m.tube([a, [(a[0] + b[0] * 3) / 4, (a[1] + b[1] * 3) / 4, (a[2] + b[2] * 3) / 4], [(c[0] + b[0] * 3) / 4, (c[1] + b[1] * 3) / 4, (c[2] + b[2] * 3) / 4], c], (t) => r * (1.12 - 0.25 * t), 8, tone);
}

/** Somebody of the town. The model looks towards +Z. */
export function townsman(assets: Assets, kind: number): string {
  return forge(assets, `market_person_${kind}`, (bench) => {
    const o = LOOKS[kind % LOOKS.length] as Look;
    const k = o.tall / 3.8;
    // One surface for everything: there are many of them.
    const cloth = bench('cloth');
    const skin = cloth;
    const face = SKIN[o.skin] as Tone;
    const hair = HAIR[o.hair] as Tone;
    const coat = new THREE.Color(o.coat);
    const [hip, chest] = [1.42 * k, 2.62 * k];
    const w = 0.5 * k * o.wide;
    // Feet, legs or a skirt.
    for (const s of [-1, 1]) skin.ball(s * 0.27 * k, 0.12 * k, 0.12 * k, [0.17 * k, 0.15 * k, 0.32 * k], BOOT, 9, 6);
    if (o.legs) for (const s of [-1, 1]) limb(cloth, [s * 0.24 * k, hip + 0.1, 0], [s * 0.29 * k, 0.72 * k, 0.05], [s * 0.27 * k, 0.2 * k, 0.02], 0.22 * k * o.wide, new THREE.Color(o.legs));
    if (o.skirt) {
      const tone = new THREE.Color(o.skirt);
      cloth.lathe([0, 0.2 * k, 0], [0, 1, 0], [[0, w * 1.5], [0.05, w * 1.62], [0.7 * k, w * 1.25], [1.3 * k, w * 0.9], [1.42 * k, w * 0.8]], 16, (t) => c1.copy(tone).multiplyScalar(0.78 + 0.28 * t), (t, a) => 1 + 0.06 * (1 - t) * Math.sin(a * 8));
    }
    // The trunk, a little rounder in front.
    cloth.lathe([0, hip - 0.18 * k, 0], [0, 1, 0], [[0, w * (o.skirt ? 0.8 : 1.12)], [0.12 * k, w * 1.12], [0.5 * k, w * 1.08], [0.95 * k, w * 1.02], [1.24 * k, w * 0.72], [1.36 * k, w * 0.36], [1.37 * k, 0.001]], 14, (t) => c1.copy(coat).multiplyScalar(0.84 + 0.2 * t), (_t, a) => 1 + 0.07 * Math.cos(a));
    if (o.vest) {
      const tone = new THREE.Color(o.vest);
      cloth.lathe([0, hip - 0.1 * k, 0], [0, 1, 0], [[0, w * 1.16], [0.5 * k, w * 1.13], [0.95 * k, w * 1.07], [1.14 * k, w * 0.86]], 14, tone, (_t, a) => 1 + 0.07 * Math.cos(a));
      for (let i = 0; i < 3; i++) skin.ball(0, hip + 0.1 + i * 0.26 * k, w * 1.25 - i * 0.02, 0.04 * k, GOLD, 6, 4);
    }
    if (o.apron) {
      const tone = new THREE.Color(o.apron);
      const low = o.skirt ? 0.42 * k : 0.75 * k;
      const far = (y: number): number => (o.skirt ? w * (1.72 - 0.62 * ((y - 0.2 * k) / (hip - 0.2 * k))) : w * 1.24);
      for (let i = 0; i < 4; i++) {
        const [x0, x1] = [-w * 0.72 + (w * 1.44 * i) / 4, -w * 0.72 + (w * 1.44 * (i + 1)) / 4];
        cloth.quad([[x0, low, far(low) + 0.02 * (i % 2)], [x1, low, far(low) + 0.02 * ((i + 1) % 2)], [x1, hip + 0.1 * k, w * 1.18], [x0, hip + 0.1 * k, w * 1.18]], tone, [0.85, 0.85, 1.02, 1.02]);
      }
      cloth.tube(circle(0, 0, w * 1.13, 14).map(([x, z]): Point => [x, hip + 0.1 * k, z]), 0.045 * k, 5, tone, { closed: true });
      cloth.quad([[-w * 0.5, hip + 0.1 * k, w * 1.2], [w * 0.5, hip + 0.1 * k, w * 1.2], [w * 0.42, chest - 0.35 * k, w * 1.14], [-w * 0.42, chest - 0.35 * k, w * 1.14]], tone, 1);
    }
    if (o.shawl) {
      const tone = new THREE.Color(o.shawl);
      if (o.skirt) cloth.lathe([0, chest - 0.62 * k, 0], [0, 1, 0], [[0, w * 1.24], [0.34 * k, w * 1.05], [0.58 * k, w * 0.6]], 14, tone, (t, a) => 1 + 0.05 * (1 - t) * Math.sin(a * 9));
      else {
        cloth.tube(circle(0, 0, 0.3 * k, 12).map(([x, z]): Point => [x, chest - 0.06 * k, z]), 0.12 * k, 7, tone, { closed: true });
        cloth.beam([0.12 * k, chest - 0.1 * k, w * 0.86], [0.2 * k, chest - 0.85 * k, w * 1.2], 0.22 * k, 0.07, tone, 0.03);
      }
    }
    // Head: nose, eyes, cheeks, ears.
    const y = chest + 0.46 * k;
    const r = 0.41 * Math.sqrt(k);
    skin.tube([[0, chest - 0.1 * k, 0], [0, y - r * 0.6, 0.02]], 0.16 * k, 8, face);
    skin.ball(0, y, 0.02, [r * 0.94, r * 1.05, r * 0.96], face, 14, 10);
    skin.ball(0, y - r * 0.1, r * 1.02, [r * 0.2, r * 0.19, r * 0.26], c2.copy(face).lerp(ROSE, 0.4), 8, 6);
    for (const s of [-1, 1]) {
      skin.ball(s * r * 0.36, y + r * 0.16, r * 0.88, [r * 0.11, r * 0.16, r * 0.08], DARK, 7, 5);
      skin.ball(s * r * 0.5, y - r * 0.24, r * 0.76, [r * 0.24, r * 0.18, r * 0.12], c2.copy(face).lerp(ROSE, 0.55), 7, 5);
      skin.ball(s * r * 0.95, y - r * 0.02, 0, [r * 0.13, r * 0.24, r * 0.18], face, 6, 5);
      cloth.tube([[s * r * 0.2, y + r * 0.5, r * 0.9], [s * r * 0.4, y + r * 0.52, r * 0.85], [s * r * 0.56, y + r * 0.42, r * 0.76]], r * 0.05, 4, hair);
    }
    // Hair on the back of the head.
    cloth.ball(0, y + r * 0.12, -r * 0.16, [r * 1.03, r * 1.02, r * 0.95], hair, 12, 8);
    if (o.beard === 'moustache') for (const s of [-1, 1]) cloth.tube([[0, y - r * 0.34, r * 1.02], [s * r * 0.36, y - r * 0.42, r * 0.94], [s * r * 0.66, y - r * 0.26, r * 0.78]], (t) => r * (0.13 - 0.09 * t), 6, hair);
    if (o.beard === 'full') cloth.ball(0, y - r * 0.56, r * 0.4, [r * 0.7, r * 0.66, r * 0.62], hair, 11, 8);
    headgear(bench, o, y, r, k, hair);
    // Arms.
    const hands: Point[] = [];
    for (const s of [-1, 1] as const) {
      const pose = s < 0 ? o.right : o.left;
      const from: Point = [s * w * 0.92, chest - 0.3 * k, 0];
      const [elbow, hand]: [Point, Point] =
        pose === 'down' ? [[s * (w + 0.24 * k), chest - 0.95 * k, -0.04], [s * (w + 0.16 * k), hip - 0.08 * k, 0.2 * k]]
        : pose === 'hold' ? [[s * (w + 0.22 * k), chest - 0.86 * k, 0.12 * k], [s * w * 0.62, chest - 0.78 * k, w * 1.65]]
        : pose === 'hip' ? [[s * (w + 0.52 * k), chest - 0.78 * k, -0.06], [s * w * 1.06, hip + 0.06 * k, 0.12 * k]]
        : pose === 'up' ? [[s * (w + 0.3 * k), chest - 0.1 * k, 0.2 * k], [s * (w + 0.16 * k), chest + 0.66 * k, 0.42 * k]]
        : pose === 'play' ? [[s * (w + 0.36 * k), chest - 0.42 * k, 0.36 * k], [s * w * 0.3, chest + 0.12 * k, w * 1.72]]
        : [[s * (w + 0.26 * k), chest - 0.8 * k, -0.2 * k], [s * w * 0.3, hip + 0.02, -w * 1.2]];
      limb(cloth, from, elbow, hand, 0.17 * k, coat);
      skin.ball(hand[0], hand[1], hand[2], 0.15 * k, face, 8, 6);
      hands[s < 0 ? 0 : 1] = hand;
    }
    holds(bench, o, hands, k, w, kind);
  });
}
const c1 = new THREE.Color();
const c2 = new THREE.Color();
const BAND_RED = new THREE.Color('#c8343c');
const GOLD = new THREE.Color('#e0ac48');

function headgear(bench: Bench, o: Look, y: number, r: number, k: number, hair: Tone): void {
  const m = bench('cloth');
  const tone = new THREE.Color(o.hatTone);
  switch (o.hat) {
    case 'felt':
      m.lathe([0, y + r * 0.42, -0.02], [0.06, 1, -0.1], [[0, r * 1.62], [r * 0.07, r * 1.6], [r * 0.16, r * 1.06], [r * 0.8, r * 0.9], [r * 0.98, r * 0.62], [r * 0.92, 0.001]], 16, (_t, i) => (i === 2 ? DARK : tone), (t, a) => (t < 0.1 ? 1 + 0.07 * Math.cos(a * 2) : 1));
      m.tube([[r * 0.9, y + r * 0.7, 0], [r * 1.15, y + r * 1.4, -0.1], [r * 1.05, y + r * 1.9, -0.25]], (t) => 0.07 * k * Math.sin(0.3 + t * 2.6), 5, new THREE.Color('#d8a03a'));
      break;
    case 'flat':
      m.ball(0, y + r * 0.62, 0, [r * 1.16, r * 0.42, r * 1.16], tone, 14, 8);
      m.ball(0, y + r * 0.42, r * 0.92, [r * 0.72, r * 0.1, r * 0.46], c1.copy(tone).multiplyScalar(0.85), 12, 6);
      break;
    case 'bowler':
      m.lathe([0, y + r * 0.48, 0], [0, 1, 0], [[0.02, r * 1.4], [0, r * 1.36], [r * 0.06, r * 1.04], [r * 0.5, r * 0.98], [r * 0.86, r * 0.7], [r * 1.0, r * 0.3], [r * 1.01, 0.001]], 16, tone);
      break;
    case 'straw':
      m.lathe([0, y + r * 0.44, 0], [0, 1, 0], [[-0.05, r * 1.95], [0.02, r * 1.9], [r * 0.12, r * 1.04], [r * 0.62, r * 0.94], [r * 0.8, r * 0.66], [r * 0.82, 0.001]], 18, (_t, i) => (i === 2 ? new THREE.Color('#b8443a') : tone), (t, a) => (t < 0.15 ? 1 + 0.04 * Math.sin(a * 5) : 1));
      break;
    case 'scarf':
      m.ball(0, y + r * 0.2, -r * 0.1, [r * 1.1, r * 1.08, r * 1.04], tone, 14, 9);
      m.lathe([0, y - r * 0.62, r * 0.42], [0, -1, 0.1], [[0, r * 0.3], [r * 0.24, r * 0.4], [r * 0.5, 0.02]], 7, tone);
      for (let i = 0; i < 14; i++) bench('cloth').ball(Math.cos(i * 2.4) * r * 0.95 * Math.sin(0.35 + i * 0.09), y + r * 0.24 + r * 1.06 * Math.cos(0.35 + i * 0.09), -r * 0.12 + Math.sin(i * 2.4) * r * 0.95 * Math.sin(0.35 + i * 0.09), r * 0.075, WHITE, 5, 4);
      break;
    case 'wool':
      m.lathe([0, y + r * 0.24, 0], [0, 1, 0], [[0, r * 1.12], [r * 0.26, r * 1.16], [r * 0.3, r * 1.06], [r * 0.8, r * 0.84], [r * 1.1, r * 0.4], [r * 1.12, 0.001]], 16, tone, (t, a) => 1 + (t < 0.3 ? 0.03 * Math.sin(a * 16) : 0));
      m.ball(0, y + r * 1.42, 0, r * 0.26, WHITE, 8, 6);
      break;
    case 'bun':
      m.ball(0, y + r * 0.86, -r * 0.42, r * 0.42, hair, 9, 7);
      break;
    case 'band':
      m.lathe([0, y + r * 0.42, 0], [0, 1, -0.06], [[0, r * 1.08], [r * 0.3, r * 1.1], [r * 0.32, r * 1.06], [r * 0.5, r * 1.16], [r * 0.74, r * 1.2], [r * 0.84, r * 1.0], [r * 0.85, 0.001]], 16, (_t, i) => (i < 2 ? BAND_RED : tone));
      m.ball(0, y + r * 0.5, r * 0.96, [r * 0.78, r * 0.08, r * 0.5], DARK, 12, 5);
      m.ball(0, y + r * 0.86, r * 1.08, [r * 0.2, r * 0.22, r * 0.08], GOLD, 8, 6);
      m.tube([[0, y + r * 1.1, r * 0.86], [0.02, y + r * 1.7, r * 0.84], [0.06, y + r * 2.2, r * 0.66]], (t) => r * 0.2 * Math.sin(0.4 + t * 2.4), 7, WHITE);
      break;
    case 'plaits':
      for (const s of [-1, 1]) {
        for (let i = 0; i < 5; i++) m.ball(s * r * (1.0 + i * 0.07), y - r * (0.2 + i * 0.34), -r * 0.16, r * (0.21 - i * 0.02), hair, 7, 5);
        m.ball(s * r * 1.32, y - r * 1.84, -r * 0.16, [r * 0.2, r * 0.12, r * 0.12], tone, 6, 5);
      }
      m.tube(circle(0, 0, r * 0.98, 12).slice(0, 7).map(([x, z]): Point => [x, y + r * 0.55, z - r * 0.1]), r * 0.09, 5, tone);
      break;
    default:
      break;
  }
}

function holds(bench: Bench, o: Look, hands: readonly Point[], k: number, w: number, seed: number): void {
  const m = bench('cloth');
  const right = hands[0] as Point;
  const left = hands[1] as Point;
  switch (o.holds) {
    case 'basket': {
      const [x, y, z] = [left[0] + 0.1, left[1] - 0.72 * k, left[2] - 0.05];
      bench('cloth').lathe([x, y, z], [0, 1, 0], [[0, 0.001], [0.001, 0.3], [0.2, 0.42], [0.4, 0.46], [0.44, 0.44]], 12, (_t, i) => (i % 2 ? STRAW : STRAW2));
      bench('cloth').tube(Array.from({ length: 9 }, (_, i): Point => [x + Math.cos((i / 8) * Math.PI) * 0.42, y + 0.42 + Math.sin((i / 8) * Math.PI) * 0.42, z]), 0.035, 5, STRAW);
      for (let i = 0; i < 6; i++) apple(m, x + Math.cos(i * 2.4) * 0.22, y + 0.26, z + Math.sin(i * 2.4) * 0.22, 0.13, i % 2 ? RED : GREENISH);
      break;
    }
    case 'flowers':
      bunch(bench, 0, left[1] + 0.34 * k, w * 1.75, 0.46, BLOOMS[3] as readonly Tone[], new Random(`person${seed}`), 12);
      break;
    case 'pretzel':
      pretzel(m, left[0], left[1] + 0.26, left[2] + 0.16, 0.3, BREADS[0] as Tone);
      break;
    case 'heart':
      heart(m, left[0] - 0.05, left[1] + 0.26, left[2] + 0.2, 0.36, GINGER[1] as Tone);
      break;
    case 'stick':
      bench('cloth').tube([[right[0], 0.02, right[2] + 0.1], [right[0], right[1] + 0.05, right[2] + 0.02], [right[0], right[1] + 0.16, right[2] - 0.14]], 0.045, 6, PLANK[2] as Tone);
      break;
    case 'umbrella':
      bench('cloth').tube([[left[0], left[1] - 1.5 * k, left[2] + 0.1], [left[0], left[1] - 0.9 * k, left[2] + 0.06], [left[0], left[1] + 0.02, left[2]]], (t) => 0.03 + 0.09 * Math.sin(Math.min(1, t * 1.6) * Math.PI) ** 0.7, 7, DARK);
      break;
    case 'balloon': {
      const [x, y, z] = right;
      bench('cloth').tube([[x, y, z], [x + 0.05, y + 0.9, z], [x, y + 1.7, z - 0.05]], 0.012, 3, WHITE);
      m.lathe([x, y + 1.66, z - 0.05], [0, 1, 0], [[0, 0.03], [0.05, 0.08], [0.3, 0.42], [0.7, 0.54], [1.05, 0.36], [1.17, 0.001]], 14, new THREE.Color('#e83a48'));
      break;
    }
    case 'trumpet':
      brass(bench, [0, left[1] + 0.12 * k, w * 0.98], 0.05, 1.5 * k, 0.42 * k);
      break;
    case 'clarinet':
      m.tube([[0, chestOf(k) + 0.3 * k, w * 0.95], [0, chestOf(k) - 0.3 * k, w * 1.8], [0, chestOf(k) - 0.72 * k, w * 2.3]], (t) => 0.05 + 0.07 * Math.max(0, t - 0.8) * 5, 8, DARK);
      for (let i = 0; i < 6; i++) m.ball(0, chestOf(k) + 0.12 * k - i * 0.13 * k, w * (1.24 + i * 0.17), 0.05, GOLD, 6, 4);
      break;
    case 'horn': {
      // A euphonium: coils before the belly, and a bell that looks up over the shoulder.
      const [y, z] = [left[1], w * 1.75];
      bench('gold').tube(circle(0, y + 0.1, 0.46 * k, 18).map(([a, b]): Point => [a, b, z]), 0.09 * k, 7, GOLD, { closed: true });
      bench('gold').tube(circle(0.04, y + 0.16, 0.28 * k, 16).map(([a, b]): Point => [a, b, z + 0.12]), 0.07 * k, 6, GOLD, { closed: true });
      bench('gold').tube([[-0.4 * k, y, z], [-0.62 * k, y + 0.6 * k, z + 0.02], [-0.5 * k, chestOf(k) + 0.3 * k, z - 0.1], [0, chestOf(k) + 0.24 * k, w * 0.98]], 0.045, 6, GOLD);
      bench('gold').lathe([0.5 * k, y - 0.1, z], [0.12, 1, 0.12], [[0, 0.08 * k], [0.7 * k, 0.13 * k], [1.2 * k, 0.24 * k], [1.5 * k, 0.5 * k], [1.56 * k, 0.6 * k], [1.53 * k, 0.54 * k], [1.44 * k, 0.4 * k], [1.0 * k, 0.12 * k]], 18, GOLD);
      break;
    }
    case 'drum':
      for (const [y0, r0, tone] of [[0, 0.62, BAND_RED], [-0.02, 0.66, WHITE], [0.52, 0.66, WHITE]] as const) bench('cloth').lathe([0, 1.5 * k + y0, w * 1.2 + 0.62], [0, 1, 0.12], [[0, r0], [y0 ? 0.1 : 0.6, r0]], 18, tone);
      bench('cloth').lathe([0, 1.5 * k + 0.6, w * 1.2 + 0.68], [0, 1, 0.12], [[0, 0.63], [0.02, 0.001]], 18, WHITE);
      for (const s of [-1, 1]) m.tube([[s * w * 0.62, 1.86 * k, w * 1.65], [s * 0.16, 1.5 * k + 0.72, w * 1.2 + 0.8]], 0.035, 5, PLANK[1] as Tone);
      break;
    default:
      break;
  }
}
const chestOf = (k: number): number => 2.62 * k;

/** A trumpet that looks to the front from its mouthpiece on. */
function brass(bench: Bench, [x, y, z]: Point, r: number, long: number, bell: number): void {
  const m = bench('gold');
  m.lathe([x, y, z], [0, 0.06, 1], [[0, r * 1.6], [0.08, r], [long * 0.62, r * 1.1], [long * 0.82, bell * 0.4], [long * 0.96, bell * 0.86], [long, bell], [long * 0.97, bell * 0.8], [long * 0.7, r]], 16, GOLD);
  m.tube([[x, y - 0.02, z + long * 0.2], [x, y - 0.3, z + long * 0.22], [x, y - 0.3, z + long * 0.6], [x, y - 0.02, z + long * 0.62]], r, 6, GOLD);
  for (let i = 0; i < 3; i++) m.lathe([x, y - 0.32, z + long * (0.34 + i * 0.09)], [0, 1, 0], [[0, 0.05], [0.42, 0.05], [0.44, 0.07], [0.47, 0.001]], 7, WHITE);
}
const STRAW = new THREE.Color('#c99a52');
const STRAW2 = new THREE.Color('#a87a3c');
const RED = new THREE.Color('#d8322a');
const GREENISH = new THREE.Color('#a8bc40');

// --------------------------------------------------------------------------------------- crowd

interface Bystander {
  kind: number;
  s: number;
  at: THREE.Vector3;
  turn: number;
  scale: number;
  phase: number;
  /** Turned towards her so far, and how excited: 1 = hops. */
  now: number;
  glad: number;
}

/** Everybody who stands beside the way. They are drawn together, and only the near ones move. */
export class Crowd {
  readonly group = new THREE.Group();
  private readonly people: Bystander[] = [];
  private readonly meshes: { kind: number; mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly size = new THREE.Vector3();
  private readonly hero = new THREE.Vector3();
  /** Until when everybody cheers. */
  private party = 0;

  constructor(
    private readonly assets: Assets,
    private readonly land: Land,
    private readonly random: Random,
    /** How far ahead they are drawn. */
    private readonly view = 170,
  ) {}

  /** `y`: real height of the ground there. `turn`: direction in the world in which they look. */
  add(kind: number, s: number, x: number, y: number, turn: number, scale = 1): void {
    const at = new THREE.Vector3();
    this.land.path.point(s, x, 0, at);
    at.y = y;
    this.people.push({ kind: kind % LOOKS.length, s, at, turn, scale, phase: this.random.range(0, 40), now: turn, glad: 0 });
  }

  build(shadow: MoonShadow | null): void {
    this.people.sort((a, b) => a.s - b.s);
    for (let kind = 0; kind < LOOKS.length; kind++) {
      const all = this.people.filter((each) => each.kind === kind).length;
      if (all === 0) continue;
      for (const { geometry, material, matrix } of this.assets.parts(townsman(this.assets, kind))) {
        const mesh = new THREE.InstancedMesh(geometry, surface(materialName(material)), all);
        mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        mesh.frustumCulled = false;
        mesh.count = 0;
        this.group.add(mesh);
        this.meshes.push({ kind, mesh, matrix });
        shadow?.casters.add(mesh);
      }
    }
  }

  /** Everybody within `far` cheers for so many seconds. */
  cheer(seconds: number): void {
    this.party = Math.max(this.party, seconds);
  }

  update(dt: number, round: Round, time: number): void {
    const { body } = round;
    const { m, q, e, p, size, hero, meshes } = this;
    this.party = Math.max(0, this.party - dt);
    round.path.point(body.s, body.x, body.y, hero);
    const counts = new Map<number, number>();
    for (const each of this.people) {
      if (each.s < body.s - 30 || each.s > body.s + this.view) continue;
      const far = Math.hypot(hero.x - each.at.x, hero.z - each.at.z);
      const near = far < 15;
      const goal = near ? Math.atan2(hero.x - each.at.x, hero.z - each.at.z) : each.turn;
      each.now += Math.atan2(Math.sin(goal - each.now), Math.cos(goal - each.now)) * (1 - Math.exp(-dt * 3.4));
      const glad = far < 60 && this.party > 0 ? 1 : near ? 0.35 : 0;
      each.glad += (glad - each.glad) * (1 - Math.exp(-dt * 5));
      const t = time + each.phase;
      const hop = Math.abs(Math.sin(t * 5.2)) * 0.34 * each.glad;
      e.set(0.02 * Math.sin(t * 0.9), each.now + 0.1 * Math.sin(t * 0.43) * (1 - each.glad), 0.035 * Math.sin(t * 1.1) + 0.06 * Math.sin(t * 5.2) * each.glad, 'YXZ');
      const breath = 1 + 0.008 * Math.sin(t * 1.8);
      m.compose(p.copy(each.at).setY(each.at.y + hop), q.setFromEuler(e), size.set(each.scale, each.scale * breath * (1 - 0.05 * each.glad * Math.cos(t * 10.4)), each.scale));
      const i = counts.get(each.kind) ?? 0;
      counts.set(each.kind, i + 1);
      for (const { kind, mesh, matrix } of meshes) if (kind === each.kind) mesh.setMatrixAt(i, moved.multiplyMatrices(m, matrix));
    }
    for (const { kind, mesh } of meshes) {
      mesh.count = counts.get(kind) ?? 0;
      mesh.visible = mesh.count > 0;
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.dispose();
  }
}
const moved = new THREE.Matrix4();
