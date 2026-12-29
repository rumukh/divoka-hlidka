import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import type { Assets } from '../../assets';
import { lightShaft } from '../../air';
import type { Mesher, Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { type Bench, block, circle, CLOTH, forge, GOLD, sag } from '../../scenes/town-kit';
import { PLANK } from '../market';
import type { PieceMaker } from '../pieces';
import { tone } from '../shapes';
import type { DoorMaker } from '../things';
import { capstone, CLAYS, pantiles, PATINA, SANDSTONE, Wall } from './roofs-kit';
import { made } from './square-stalls';

/** The attic of the old granary: rafters, trunks and wardrobes to climb on, swings, and all that people forget under a roof. */

const OAK = tones('#a87850', '#94694a', '#ba885c', '#7e5a42');
const BOARDS = tones('#b88c64', '#a87c58', '#c89a70', '#9c7050');
const PLASTER = tones('#c8a684', '#b8967a');
const IRON = new THREE.Color('#4c4a58');
const LEATHER = tones('#9c5a34', '#7a4a3a', '#5a6a52', '#a87a3c', '#8a3c38');
const BRASS = GOLD[1] as Tone;
const ROPE = new THREE.Color('#d8bd86');

/** Heights above its floor: where the roof begins at both sides, the beams across, and the ridge. */
const KNEE = 3.4;
const TIE = 9.6;
const RIDGE = 18.6;

// ------------------------------------------------------------------------------ what one stands on

/** A travelling trunk with iron bands and a handle, or a pile of them. */
function trunkBox(bench: Bench, y: number, halfX: number, halfZ: number, high: number, seed: number): void {
  const m = bench('wood');
  const iron = bench('metal');
  const skin = LEATHER[seed % 5] as Tone;
  block(m, 0, y, 0, halfX * 2, high, halfZ * 2, skin, 0.12, seed);
  for (const x of [-0.72, 0, 0.72]) block(iron, x * halfX, y - 0.01, 0, 0.26, high + 0.03, halfZ * 2 + 0.08, IRON, 0.03);
  for (const s of [-1, 1]) {
    block(m, 0, y + high * 0.62, s * halfZ, halfX * 2 + 0.06, 0.14, 0.1, OAK[1] as Tone, 0.02);
    block(iron, 0, y + high * 0.5, s * (halfZ + 0.04), 0.6, 0.5, 0.1, BRASS, 0.04);
    iron.tube([[-0.5, y + high * 0.36, s * (halfZ + 0.06)], [-0.3, y + high * 0.22, s * (halfZ + 0.24)], [0.3, y + high * 0.22, s * (halfZ + 0.24)], [0.5, y + high * 0.36, s * (halfZ + 0.06)]], 0.06, 5, IRON);
  }
}

const coffer: PieceMaker = (solid) =>
  made((bench) => {
    const tall = solid.top - solid.bottom;
    const [w, l] = [solid.halfX, solid.halfS];
    const count = tall > 2.2 ? 3 : 1;
    let y = -tall;
    for (let i = 0; i < count; i++) {
      const high = i === count - 1 ? -y : tall / count;
      const k = count > 1 && i < count - 1 ? 0.92 : 1;
      trunkBox(bench, y, w * k, l * (count > 1 ? 1 - 0.03 * i : 1), high, solid.id + i * 2);
      y += high;
    }
  });

/** An old wardrobe with a cornice; one can climb it at its carving. */
const wardrobe: PieceMaker = (solid) =>
  made((bench) => {
    const tall = solid.top - solid.bottom;
    const [w, l] = [solid.halfX, solid.halfS];
    const m = bench('wood');
    const paint = [tones('#5a7a6a', '#7fa08a'), tones('#8a4a3c', '#b06a50'), tones('#54688c', '#7a90b4')][solid.id % 3] as Tone[];
    capstone(m, 0, 0, 0, w + 0.06, l + 0.06, 0.34, OAK[2] as Tone);
    block(m, 0, -0.62, 0, w * 2 - 0.2, 0.32, l * 2 - 0.2, OAK[0] as Tone, 0.06);
    block(m, 0, -tall, 0, w * 2 - 0.36, tall - 0.6, l * 2 - 0.36, paint[0] as Tone, 0.1, solid.id);
    block(m, 0, -tall, 0, w * 2, 0.5, l * 2, OAK[0] as Tone, 0.1);
    for (const out of [1, -1]) {
      const front = new Wall([0, 0, out * (l - 0.18)], [0, 0, out]);
      for (const s of [-1, 1]) {
        const [a, b] = [s > 0 ? 0.06 : -w + 0.32, s > 0 ? w - 0.32 : -0.06];
        front.slab(m, a, b, -tall + 0.66, -0.8, 0.1, paint[1] as Tone);
        front.slab(m, a + 0.26, b - 0.26, -tall + 0.94, -tall * 0.55, 0.08, paint[0] as Tone, 0.1);
        front.slab(m, a + 0.26, b - 0.26, -tall * 0.5, -1.06, 0.08, paint[0] as Tone, 0.1);
        // Painted flowers.
        const [cx, cy] = [(a + b) / 2, -tall * 0.27];
        for (let i = 0; i < 5; i++) {
          const q = (i / 5) * 6.28;
          const p = front.at(cx + Math.cos(q) * 0.24, cy + Math.sin(q) * 0.24, 0.2);
          m.ball(p[0], p[1], p[2], [0.15, 0.15, 0.05], tone(solid.id % 2 ? '#e8b0a0' : '#f0d48a'), 7, 4);
        }
        const c = front.at(cx, cy, 0.22);
        m.ball(c[0], c[1], c[2], [0.12, 0.12, 0.06], tone('#d8443a'), 7, 4);
        const h = front.at(s * 0.24, -tall * 0.5, 0.16);
        bench('metal').ball(h[0], h[1], h[2], 0.11, BRASS, 7, 5);
      }
    }
  });

/** The great beam under the ridge that leads through the whole attic. */
const beam: PieceMaker = (solid) =>
  made((bench) => {
    const m = bench('wood');
    const [w, l] = [solid.halfX, solid.halfS];
    const tall = solid.top - solid.bottom;
    const pieces = Math.max(1, Math.round((l * 2) / 10));
    for (let i = 0; i < pieces; i++) {
      const [z0, z1] = [l - (i / pieces) * l * 2, l - ((i + 1) / pieces) * l * 2];
      for (const s of [-1, 1]) m.beam([s * w * 0.5, -tall / 2, z0 - 0.02], [s * w * 0.5, -tall / 2, z1 + 0.02], w - 0.04, tall, OAK[(i + (s > 0 ? 2 : 0)) % 3] as Tone, 0.1, i * 3 + s);
      block(bench('metal'), 0, -tall - 0.03, z1, w * 2 + 0.1, tall + 0.06, 0.4, IRON, 0.04);
    }
  });

/** One of its posts, with braces, carved so that one can climb it. */
const post: PieceMaker = (solid) =>
  made((bench) => {
    const m = bench('wood');
    const tall = solid.top - solid.bottom;
    const r = solid.halfS;
    m.beam([0, -tall, 0], [0, -0.4, 0], r * 1.7, r * 1.7, OAK[0] as Tone, 0.12, solid.id);
    block(m, 0, -tall, 0, r * 2.7, 0.5, r * 2.7, SANDSTONE[1] as Tone, 0.1);
    for (let y = -tall + 1.1; y < -1; y += 0.85) block(m, 0, y, 0, r * 2 + 0.1, 0.2, r * 2 + 0.1, OAK[2] as Tone, 0.05);
    for (const s of [-1, 1]) m.beam([0, -tall * 0.42, s * 0.2], [0, -0.5, s * 2.3], 0.4, 0.44, OAK[1] as Tone, 0.06);
  });

/** A swing on long ropes from the beams. */
const swing: PieceMaker = (solid) =>
  made((bench) => {
    const [w, l] = [solid.halfX, solid.halfS];
    const m = bench('wood');
    for (let i = 0; i < 6; i++) m.beam([-w, -0.14, l - ((i + 0.5) * l * 2) / 6], [w, -0.14, l - ((i + 0.5) * l * 2) / 6], 0.28, (l * 2) / 6 - 0.06, PLANK[(i * 3) % 4] as Tone, 0.05, i);
    for (const s of [-1, 1]) {
      m.beam([s * w * 0.8, -0.42, l], [s * w * 0.8, -0.42, -l], 0.26, 0.26, OAK[1] as Tone, 0.05);
      for (const z of [-1, 1]) bench('cloth').tube([[s * w * 0.92, -0.1, z * l * 0.9], [s * w * 0.8, 6, z * 0.5], [s * w * 0.8, 11.5, 0]], 0.1, 6, ROPE);
      for (const z of [-1, 1]) bench('cloth').ball(s * w * 0.92, -0.45, z * l * 0.9, 0.2, ROPE, 8, 6);
    }
  });

export const ATTIC_PIECES: Readonly<Record<string, PieceMaker>> = { coffer, wardrobe, beam, post, swing };

/** The way to the hollow: a wardrobe whose doors stand ajar, with light in it. */
export const wardrobeDoor: DoorMaker = () =>
  made((bench) => {
    const m = bench('wood');
    const [w, h] = [1.75, 4.6];
    for (const s of [-1, 1]) {
      m.beam([s * w, -0.1, -0.3], [s * w, h, -0.3], 0.44, 1.2, OAK[0] as Tone, 0.08);
      // The open doors.
      m.beam([s * (w + 0.1), h / 2 + 0.05, 0.3], [s * (w + 0.75), h / 2 + 0.05, 1.7], h - 0.4, 0.14, tone('#5a7a6a'), 0.04);
      m.beam([s * (w + 0.16), h / 2 + 0.05, 0.42], [s * (w + 0.7), h / 2 + 0.05, 1.58], h - 1.2, 0.2, tone('#7fa08a'), 0.04);
      bench('metal').ball(s * (w + 0.56), h * 0.5, 1.66, 0.13, BRASS, 8, 6);
    }
    block(m, 0, h - 0.1, -0.3, w * 2 + 1, 0.5, 1.5, OAK[2] as Tone, 0.12);
    block(m, 0, h + 0.3, -0.3, w * 2 + 0.4, 0.3, 1.2, OAK[0] as Tone, 0.1);
    block(m, 0, -0.2, -0.3, w * 2 + 0.7, 0.34, 1.4, OAK[1] as Tone, 0.08);
    const glow = bench('window');
    glow.quad([[-w, 0.1, -0.6], [w, 0.1, -0.6], [w, h, -0.6], [-w, h, -0.6]], tone('#ff9a3c'), [0.75, 0.75, 0.22, 0.22]);
    // Coats that hang in the light.
    for (let i = 0; i < 5; i++) {
      const x = -1.3 + i * 0.64;
      const c = CLOTH[(i * 3 + 2) % 8] as Tone;
      bench('cloth').lathe([x, h - 0.5, -0.4], [0, -1, 0], [[0, 0.05], [0.1, 0.3], [0.5, 0.36], [1.7 + 0.3 * (i % 2), 0.42], [1.72 + 0.3 * (i % 2), 0.001]], 9, c);
    }
  });

// ------------------------------------------------------------------------------------- the room

/** Something forgotten, for the foot of the walls: a horse on rockers, a clock, a gramophone, skis, boxes, a tailor's dummy, a cradle. */
export const LUMBER = 8;
export function lumber(assets: Assets, kind: number): string {
  return forge(assets, `attic lumber ${kind}`, (bench) => {
    const m = bench('wood');
    const cloth = bench('cloth');
    const metal = bench('metal');
    const random = new Random(`lumber${kind}`);
    switch (kind % LUMBER) {
      case 0: {
        const white = tone('#f2e6d4');
        for (const x of [-0.55, 0.55]) m.tube(Array.from({ length: 11 }, (_, i): Point => { const a = (i / 10 - 0.5) * 1.6; return [x, 2.3 - Math.cos(a) * 2.2, Math.sin(a) * 2.2]; }), 0.14, 6, tone('#c8403c'));
        cloth.ball(0, 1.9, 0, [0.52, 0.6, 1.15], white, 14, 9);
        cloth.tube([[0, 2.1, 0.8], [0, 2.8, 1.15], [0, 3.3, 1.3]], (t) => 0.44 - 0.16 * t, 9, white);
        cloth.ball(0, 3.4, 1.62, [0.26, 0.28, 0.56], white, 10, 7);
        for (const x of [-0.13, 0.13]) cloth.crystal([x, 3.6, 1.3], [0, 1, -0.1], 0.36, 0.1, 4, white, white);
        for (let i = 0; i < 6; i++) cloth.ball(0, 2.5 + i * 0.22, 0.72 + i * 0.1, [0.11, 0.2, 0.18], tone('#c8403c'), 7, 5);
        cloth.tube([[0, 2, -1.05], [0, 1.9, -1.5], [0, 1.2, -1.6]], (t) => 0.2 * (1 - 0.6 * t), 6, tone('#c8403c'));
        for (const [x, z] of [[-0.36, -0.66], [0.36, -0.66], [-0.36, 0.66], [0.36, 0.66]] as const) cloth.tube([[x * 0.8, 1.6, z], [x * 1.4, 0.36, z * 1.3]], 0.14, 6, white);
        cloth.ball(0, 2.34, 0, [0.54, 0.2, 0.46], tone('#3f66b0'), 10, 6);
        break;
      }
      case 1: {
        block(m, 0, 0, 0, 1.9, 1.5, 1.2, OAK[0] as Tone, 0.12);
        block(m, 0, 1.5, 0, 1.4, 3.6, 0.9, OAK[1] as Tone, 0.1);
        block(m, 0, 5.1, 0, 2, 1.9, 1.2, OAK[0] as Tone, 0.12);
        m.ball(0, 7.1, 0, [1, 0.5, 0.56], OAK[2] as Tone, 14, 7);
        metal.lathe([0, 6.05, 0.6], [0, 0, 1], [[0, 0.78], [0.08, 0.76], [0.1, 0.62]], 20, BRASS);
        cloth.lathe([0, 6.05, 0.62], [0, 0, 1], [[0, 0.66], [0.02, 0.001]], 20, tone('#fbf2dc'));
        metal.beam([0, 6.05, 0.7], [0.3, 6.35, 0.7], 0.07, 0.04, IRON, 0.01);
        metal.beam([0, 6.05, 0.7], [-0.1, 6.5, 0.7], 0.06, 0.04, IRON, 0.01);
        block(bench('window'), 0, 2, 0.42, 0.9, 2.6, 0.08, tone('#5a4a3a'), 0.02);
        metal.lathe([0, 2.7, 0.5], [0, 0, 1], [[0, 0.3], [0.06, 0.26], [0.07, 0.001]], 14, BRASS);
        metal.beam([0, 2.9, 0.5], [0, 4.5, 0.5], 0.06, 0.04, BRASS, 0.01);
        break;
      }
      case 2: {
        trunkBox(bench, 0, 1.3, 0.8, 1.3, 2);
        block(m, 0, 1.32, 0, 1.3, 0.5, 1.2, OAK[2] as Tone, 0.08);
        metal.lathe([0, 1.84, 0], [0, 1, 0], [[0, 0.56], [0.05, 0.56], [0.06, 0.001]], 18, tone('#221e26'));
        metal.tube([[0.5, 1.9, -0.4], [0.5, 2.5, -0.5], [0.2, 2.9, -0.3]], 0.1, 7, BRASS);
        metal.lathe([0.2, 2.8, -0.3], [-0.5, 0.8, 0.6], [[0, 0.1], [0.5, 0.2], [1, 0.46], [1.3, 0.86], [1.36, 0.9], [1.3, 0.8], [0.8, 0.3]], 16, BRASS);
        break;
      }
      case 3: {
        for (const [x, a, c] of [[-0.4, 0.06, '#c8483c'], [0, -0.03, '#e0a43c'], [0.5, 0.1, '#4a7ab0']] as const) m.beam([x, 0, 0.5], [x + a * 5, 5.2, -0.5], 0.3, 0.09, tone(c), 0.03);
        m.beam([1.2, 0, 0.6], [1.6, 4.6, -0.4], 0.09, 0.09, OAK[2] as Tone, 0.02);
        metal.lathe([1.25, 0.5, 0.5], [0.08, 1, -0.2], [[0, 0.02], [0.02, 0.36], [0.06, 0.36], [0.08, 0.02]], 12, IRON);
        block(m, -1.6, 0, 0.3, 1.1, 0.16, 2.6, OAK[2] as Tone, 0.03);
        for (const s of [-0.4, 0.4]) m.tube([[-1.6 + s, 0.1, 1.7], [-1.6 + s, 0.12, -1], [-1.6 + s, 0.5, -1.5], [-1.6 + s, 1, -1.4]], 0.09, 5, tone('#b8483c'));
        break;
      }
      case 4: {
        const colors = tones('#c86a7a', '#e8c890', '#6a8ab8', '#8fb88a', '#e8e0d0');
        let y = 0;
        for (let i = 0; i < 4; i++) {
          const r = 1.05 - i * 0.17 + random.range(-0.05, 0.05);
          const h = random.range(0.55, 0.9);
          cloth.lathe([random.range(-0.1, 0.1), y, random.range(-0.1, 0.1)], [0, 1, 0], [[0, r * 0.94], [h * 0.68, r * 0.95], [h * 0.7, r * 1.03], [h, r * 1.03], [h + 0.01, 0.001]], 20, colors[(i * 2) % 5] as Tone);
          cloth.lathe([0, y, 0], [0, 1, 0], [[h * 0.3, r * 0.965], [h * 0.42, r * 0.965]], 20, colors[(i * 2 + 1) % 5] as Tone);
          y += h;
        }
        cloth.ball(1.5, 0.3, 0.2, [0.6, 0.34, 0.6], tone('#4a4458'), 14, 7);
        cloth.lathe([1.5, 0.02, 0.2], [0, 1, 0], [[0, 0.95], [0.05, 0.96], [0.09, 0.3]], 18, tone('#4a4458'));
        break;
      }
      case 5: {
        for (let i = 0; i < 3; i++) { const a = i * 2.09; m.tube([[0, 1.1, 0], [Math.cos(a) * 0.8, 0.05, Math.sin(a) * 0.8]], 0.08, 6, OAK[1] as Tone); }
        m.tube([[0, 0.9, 0], [0, 2, 0]], 0.1, 6, OAK[1] as Tone);
        cloth.lathe([0, 1.9, 0], [0, 1, 0], [[0, 0.62], [0.3, 0.68], [0.9, 0.42], [1.5, 0.66], [2, 0.6], [2.3, 0.3], [2.5, 0.18], [2.6, 0.2], [2.66, 0.001]], 18, tone('#d8b8a0'));
        cloth.lathe([0, 1.7, 0], [0, 1, 0], [[-0.7, 1.15], [0, 0.8], [0.9, 0.46], [0.94, 0.44]], 18, tone('#7a4a78'), (_t, a) => 1 + 0.06 * Math.sin(a * 9));
        cloth.tube(Array.from({ length: 12 }, (_, i): Point => { const a = (i / 11) * 6.28; return [Math.cos(a) * 0.3, 4.05 - 0.2 * Math.sin(a), Math.sin(a) * 0.3]; }), 0.05, 5, tone('#f0d060'));
        break;
      }
      case 6: {
        // Apples in the straw, for the winter.
        block(m, 0, 0.7, 0, 3, 0.16, 1.5, BOARDS[0] as Tone, 0.03);
        block(m, 0, 2, 0, 3, 0.16, 1.5, BOARDS[1] as Tone, 0.03);
        for (const x of [-1.45, 1.45]) block(m, x, 0, 0, 0.18, 3.2, 1.5, OAK[1] as Tone, 0.04);
        for (const y of [0.86, 2.16]) for (let i = 0; i < 22; i++) cloth.ball(random.range(-1.2, 1.2), y + 0.2, random.range(-0.55, 0.55), 0.2, random.pick(tones('#d8322a', '#e0b03c', '#9ab84a', '#e85a34')), 8, 6);
        break;
      }
      default: {
        // A wheel for spinning.
        const ring: Point[] = circle(0, 1.9, 1.2, 20, 0).map(([x, y]) => [0, y, x]);
        m.tube(ring, 0.12, 7, OAK[0] as Tone, { closed: true });
        for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.28; m.tube([[0, 1.9, 0], [0, 1.9 + Math.cos(a) * 1.15, Math.sin(a) * 1.15]], 0.06, 5, OAK[2] as Tone); }
        m.beam([0, 0.95, 1.4], [0, 0.6, -2], 0.7, 0.18, OAK[1] as Tone, 0.04);
        for (const [x, z] of [[-0.3, 1.2], [0.3, 1.2], [0, -1.8]] as const) m.tube([[x, 0.8, z], [x * 1.9, 0, z * 1.1]], 0.08, 6, OAK[1] as Tone);
        for (const x of [-0.3, 0.3]) m.beam([x, 0.8, 0], [x, 2.1, 0], 0.12, 0.14, OAK[2] as Tone, 0.02);
        m.tube([[0, 0.7, -1.7], [0, 2.9, -1.8]], 0.07, 6, OAK[2] as Tone);
        cloth.ball(0, 2.7, -1.8, [0.34, 0.56, 0.34], tone('#efe4d0'), 12, 8);
      }
    }
  });
}

/** Puts up the room bay by bay along the way: floor, knee walls, rafters, laths, windows in the roof. `add` takes each finished bay. */
export function atticRoom(land: Land, from: number, to: number, add: (root: THREE.Object3D, from: number, to: number) => void): { lanterns: THREE.Vector3[]; hatches: { s: number; side: number }[] } {
  const { path } = land;
  const lanterns: THREE.Vector3[] = [];
  const hatches: { s: number; side: number }[] = [];
  const bay = 8;
  const count = Math.round((to - from) / bay);
  const each = (to - from) / count;
  const v = new THREE.Vector3();
  for (let start = 0; start < count; start += 3) {
    const n = Math.min(3, count - start);
    const s0 = from + start * each;
    const floor = land.ground(Math.min(to - 1, Math.max(from + 1, s0 + 1)));
    const origin = new THREE.Vector3();
    path.point(s0, 0, 0, origin);
    origin.y = floor;
    const at = (s: number, x: number, y: number): Point => {
      path.point(s, x, 0, v);
      return [v.x - origin.x, y, v.z - origin.z];
    };
    const random = new Random(`attic${start}`);
    const root = made((bench) => {
      const m = bench('wood');
      for (let b = 0; b < n; b++) {
        const [a, z] = [s0 + b * each, s0 + (b + 1) * each];
        const wide = land.width(a) + 0.4;
        room(m, bench, at, a, z, wide, random, (start + b) % 2 === 0 ? ((start + b) % 4 === 0 ? 1 : -1) : 0);
        if ((start + b) % 2 === 0) hatches.push({ s: (a + z) / 2, side: (start + b) % 4 === 0 ? 1 : -1 });
        truss(m, bench, at, a + 0.5, wide);
        if ((start + b) % 2 === 1) {
          const side = (start + b) % 4 === 1 ? 1 : -1;
          const p = at(a + 0.5, side * 4.6, TIE - 2.1);
          lanternAt(bench, p, TIE - 0.6);
          lanterns.push(new THREE.Vector3(origin.x + p[0], floor + p[1] - 0.2, origin.z + p[2]));
        }
      }
    });
    root.position.copy(origin);
    add(root, s0, s0 + n * each);
  }
  return { lanterns, hatches };
}

type Place = (s: number, x: number, y: number) => Point;

/** One bay: boards of the floor, the walls and the inside of the roof; `hatch`: the side on which there is a window in it. */
function room(m: Mesher, bench: Bench, at: Place, a: number, z: number, wide: number, random: Random, hatch: number): void {
  const rows = Math.round(wide * 2.1);
  for (let i = 0; i < rows; i++) {
    const [x0, x1] = [-wide + (i / rows) * wide * 2, -wide + ((i + 1) / rows) * wide * 2];
    const cut = random.range(a + 1.5, z - 1.5);
    for (const [p, q] of [[a, cut], [cut, z]] as const) {
      const y = random.range(-0.05, 0);
      m.quad([at(p + 0.03, x0 + 0.03, y), at(p + 0.03, x1 - 0.03, y), at(q - 0.03, x1 - 0.03, y), at(q - 0.03, x0 + 0.03, y)], random.pick(BOARDS), random.range(0.78, 1.08), [i, a]);
    }
  }
  m.quad([at(a, -wide, -0.14), at(a, wide, -0.14), at(z, wide, -0.14), at(z, -wide, -0.14)], OAK[3] as Tone, 0.4);
  const wall = bench('plaster');
  for (const s of [-1, 1]) {
    // Low walls with a plinth, then the slope with laths and the backs of the tiles.
    const quad = (p: Point, q: Point, r: Point, t: Point, c: Tone, l: number | readonly [number, number, number, number], b: Mesher = m): void => b.quad(s > 0 ? [q, p, t, r] : [p, q, r, t], c, l);
    quad(at(a, s * wide, 0), at(z, s * wide, 0), at(z, s * wide, KNEE), at(a, s * wide, KNEE), PLASTER[s > 0 ? 0 : 1] as Tone, [0.7, 0.7, 1, 1], wall);
    const slope = (k: number, out = 0): [x: number, y: number] => [s * (wide * (1 - k) + 0.1) - s * out * 0.68, KNEE + (RIDGE - KNEE) * k - out * 0.74];
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const [x0, y0] = slope(i / steps);
      const [x1, y1] = slope((i + 1) / steps);
      const open = s === hatch && i >= 2 && i < 4;
      if (!open) quad(at(a, x0, y0), at(z, x0, y0), at(z, x1, y1), at(a, x1, y1), CLAYS[1]?.[(i * 3 + Math.round(a)) % 6] as Tone, 0.5, wall);
      else {
        const [p, q] = [(a + z) / 2 - 1.7, (a + z) / 2 + 1.7];
        quad(at(a, x0, y0), at(p, x0, y0), at(p, x1, y1), at(a, x1, y1), CLAYS[1]?.[2] as Tone, 0.5, wall);
        quad(at(q, x0, y0), at(z, x0, y0), at(z, x1, y1), at(q, x1, y1), CLAYS[1]?.[4] as Tone, 0.5, wall);
        quad(at(p, x0, y0), at(q, x0, y0), at(q, x1, y1), at(p, x1, y1), tone('#7a96f0'), 0.62, bench('window'));
      }
      const [lx, ly] = slope((i + 0.96) / steps, 0.16);
      const b0 = at(a, lx, ly);
      const b1 = at(z, lx, ly);
      m.beam(b0, b1, 0.14, 0.24, BOARDS[(i + (s > 0 ? 1 : 0)) % 4] as Tone, 0.02, i);
    }
    // Rafters.
    for (const k of [0.12, 0.37, 0.62, 0.87]) {
      const c = a + (z - a) * k;
      if (s === hatch && k > 0.3 && k < 0.7) continue;
      const [x0, y0] = slope(0, 0.3);
      const [x1, y1] = slope(1, 0.3);
      m.beam(at(c, x0, y0), at(c, x1, y1), 0.42, 0.42, OAK[(Math.round(c) + (s > 0 ? 1 : 0)) % 3] as Tone, 0.06, c);
    }
  }
}

/** The great frame of beams that carries the roof. */
function truss(m: Mesher, bench: Bench, at: Place, s: number, wide: number): void {
  const beamOf = (x0: number, y0: number, x1: number, y1: number, thick: number, c: number): void => m.beam(at(s, x0, y0), at(s, x1, y1), thick, thick, OAK[c] as Tone, 0.1, x0 + y0);
  const inner = (y: number): number => wide * (1 - (y - KNEE) / (RIDGE - KNEE));
  beamOf(-inner(TIE) - 0.2, TIE, inner(TIE) + 0.2, TIE, 0.95, 0);
  beamOf(0, TIE, 0, RIDGE - 0.2, 0.75, 1);
  for (const k of [-1, 1]) {
    beamOf(k * (wide - 0.5), 0, k * (wide - 0.5), KNEE + 0.2, 0.9, 1);
    beamOf(k * (wide - 0.1), KNEE - 0.1, 0, RIDGE - 0.1, 0.85, 0);
    beamOf(k * (wide - 0.7), KNEE - 1.6, k * (wide - 3.9), KNEE + 2.7, 0.6, 2);
    beamOf(k * 3.2, TIE, 0, TIE + 3.2, 0.5, 2);
  }
  block(bench('metal'), ...at(s, 0, TIE - 0.52), 0.6, 1.04, 0.1, IRON, 0.03);
}

/** An old lantern on a chain. */
function lanternAt(bench: Bench, [x, y, z]: Point, top: number): void {
  const m = bench('metal');
  for (let q = y + 0.9; q < top; q += 0.3) m.ball(x, q, z, [0.05, 0.17, 0.05], IRON, 5, 3);
  m.lathe([x, y, z], [0, 1, 0], [[-0.62, 0.001], [-0.61, 0.4], [-0.5, 0.42], [-0.48, 0.3]], 8, IRON);
  bench('glow').lathe([x, y, z], [0, 1, 0], [[-0.48, 0.26], [0, 0.34], [0.32, 0.28], [0.33, 0.001]], 8, tone('#ffb050'));
  m.lathe([x, y, z], [0, 1, 0], [[0.3, 0.46], [0.36, 0.44], [0.7, 0.12], [0.86, 0.05]], 8, IRON);
  for (let i = 0; i < 4; i++) { const a = (i / 4) * 6.28 + 0.4; m.tube([[x + Math.cos(a) * 0.36, y - 0.5, z + Math.sin(a) * 0.36], [x + Math.cos(a) * 0.4, y + 0.34, z + Math.sin(a) * 0.4]], 0.035, 4, IRON); }
}

/** Blue evening light that falls through a window in the roof onto the floor. */
export function skyShaft(from: THREE.Vector3, to: THREE.Vector3): THREE.Mesh {
  const shaft = lightShaft('#8ea6ff', 1.7, 3.1, from.distanceTo(to), 0.5);
  shaft.position.copy(from);
  shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), to.clone().sub(from).normalize());
  return shaft;
}

// ----------------------------------------------------------------------------------- from outside

/**
 * A gable of the granary from outside. `floor`: height of the attic's floor. Its origin is the middle of the wall at the height 0, and it looks to
 * +Z. `gate`: a wide door high up, otherwise a round window at the height of the floor. `below`: the street.
 */
export function granaryGable(o: { wide: number; floor: number; below: number; gate: { half: number; sill: number; high: number } | null; round: { r: number; y: number } | null; long: number; random: Random }): THREE.Group {
  const { wide, floor, below, gate, round, long, random } = o;
  const [knee, ridge] = [floor + KNEE + 0.6, floor + RIDGE + 0.7];
  return made((bench) => {
    const m = bench('plaster');
    const wood = bench('wood');
    const wall = new Wall([0, 0, 0], [0, 0, 1]);
    const back = new Wall([0, 0, -0.5], [0, 0, -1]);
    const cream = tone('#ead6b4');
    const edge = (y: number): number => (y <= knee ? wide : (wide * (ridge - y)) / (ridge - knee));
    // The wall in strips, each with the hole that belongs to it.
    const hole = (y: number): number => {
      if (gate && y >= gate.sill && y < gate.sill + gate.high) return gate.half;
      if (round && Math.abs(y - round.y) < round.r) return Math.sqrt(round.r ** 2 - (y - round.y) ** 2);
      return 0;
    };
    const step = 0.5;
    const start = Math.min(knee, gate ? gate.sill : floor + 0.4);
    wall.rise(m, -wide, wide, below, start, cream);
    for (let y = start; y < ridge - 0.01; y += step) {
      const y1 = Math.min(ridge, y + step);
      const [e0, e1] = [edge(y), edge(y1)];
      const [h0, h1] = [hole(y + 0.001), hole(y1 - 0.001)];
      const mid = Math.max(h0, h1);
      for (const side of [wall, back]) {
        if (mid === 0) side.face(m, [[-e0, y], [e0, y], [e1, y1], [-e1, y1]], cream, () => (side === wall ? 1 : 0.7));
        else for (const s of [-1, 1]) side.face(m, s > 0 ? [[h0, y], [e0, y], [e1, y1], [h1, y1]] : [[-e0, y], [-h0, y], [-h1, y1], [-e1, y1]], cream, () => (side === wall ? 1 : 0.7));
      }
    }
    for (const y of [knee - 0.6, floor - 0.4]) if (!gate || y < gate.sill) wall.slab(m, -wide, wide, y, y + 0.5, 0.26, SANDSTONE[2] as Tone);
    for (const s of [-1, 1]) for (let y = below; y < knee - 1; y += 1.3) wall.slab(m, s > 0 ? wide - (y % 2.6 < 1.3 ? 1.5 : 1) : -wide, s > 0 ? wide : -wide + (y % 2.6 < 1.3 ? 1.5 : 1), y, y + 1.2, 0.18, SANDSTONE[(Math.round(y) & 3) % 4] as Tone);
    if (gate) {
      const { half, sill, high } = gate;
      for (const s of [-1, 1]) {
        wood.beam([s * (half + 0.3), sill - 0.3, 0.1], [s * (half + 0.3), sill + high + 0.4, 0.1], 0.6, 1, OAK[0] as Tone, 0.08);
        // Its leaves stand wide open.
        wood.beam([s * (half + 0.8), sill + high / 2, 0.5], [s * (half + 3.2), sill + high / 2, 1.8], high - 0.2, 0.2, OAK[2] as Tone, 0.05);
        for (const y of [0.18, 0.5, 0.82]) wood.beam([s * (half + 0.8), sill + high * y, 0.66], [s * (half + 3.2), sill + high * y, 1.96], 0.4, 0.14, OAK[1] as Tone, 0.03);
      }
      wood.beam([-half - 1, sill + high + 0.4, 0.1], [half + 1, sill + high + 0.4, 0.1], 0.8, 1.1, OAK[1] as Tone, 0.1);
      wood.beam([-half - 0.6, sill - 0.24, 0.2], [half + 0.6, sill - 0.24, 0.2], 0.46, 1.5, OAK[1] as Tone, 0.08);
      // The beam with the pulley above it.
      wood.beam([0, sill + high + 1.6, -1], [0, sill + high + 1.6, 4.2], 0.6, 0.6, OAK[0] as Tone, 0.08);
      bench('metal').lathe([-0.2, sill + high + 0.9, 3.6], [1, 0, 0], [[0, 0.001], [0.001, 0.44], [0.12, 0.34], [0.28, 0.34], [0.4, 0.44], [0.401, 0.001]], 14, IRON);
      bench('cloth').tube([[half + 2, sill - 6, 2.4], [0.4, sill + high + 0.9, 3.6]], 0.07, 5, ROPE);
    }
    if (round) {
      wood.tube(circle(0, round.y, round.r + 0.22, 32, 0.1), 0.42, 9, OAK[0] as Tone, { closed: true });
      wood.tube(circle(0, round.y, round.r + 0.22, 32, -0.6), 0.42, 9, OAK[2] as Tone, { closed: true });
      // The two halves of the window are folded back.
      for (const s of [-1, 1]) {
        const at = (q: number, r: number): Point => [s * (round.r + 0.5 + Math.cos(q) * r * 0.32), round.y + Math.sin(q) * r, -0.7 - Math.cos(q) * r * 0.9];
        bench('window').tube([at(-1.4, round.r * 0.5), at(0, round.r * 0.6), at(1.4, round.r * 0.5)], 0.06, 4, tone('#ffb04a'));
        wood.tube(Array.from({ length: 11 }, (_, i) => at((i / 10 - 0.5) * Math.PI, round.r)), 0.16, 6, OAK[1] as Tone);
        wood.tube([at(-Math.PI / 2, round.r), at(Math.PI / 2, round.r)], 0.14, 6, OAK[1] as Tone);
        for (const q of [-0.5, 0, 0.5]) wood.tube([[s * (round.r + 0.5), round.y + q * round.r, -0.7], at(q, round.r)], 0.1, 5, OAK[1] as Tone);
      }
    }
    // Lit windows in the storeys below.
    for (let v = floor - 4; v > below + 2; v -= 5) for (const u of [-wide * 0.68, -wide * 0.24, wide * 0.24, wide * 0.68]) wall.window(bench, u, v, 1.7, 2.4, { lit: random.next() < 0.75, seed: Math.round(u + v), shutters: tone('#4f7a62') });
    // The roof as far as one sees it from here, with boards along its edge.
    const slope = Math.hypot(wide + 1, ridge - knee + 1);
    for (const s of [-1, 1]) {
      const dir: Point = [(s * (wide + 1)) / slope, -(ridge - knee + 1) / slope, 0];
      pantiles(m, { from: [0, ridge + 0.3, 0.9], along: [0, 0, -1], down: dir, long, deep: slope + 0.6, clay: CLAYS[0] as readonly Tone[], random, moss: 0.5 });
      wood.beam([0, ridge, 0.8], [dir[0] * slope, ridge + dir[1] * slope, 0.8], 0.7, 0.3, OAK[1] as Tone, 0.06);
      m.tube([[s * (wide + 1.4), knee - 1.1, 1], [s * (wide + 1.4), knee - 1.2, 1 - long]], 0.2, 6, PATINA[0] as Tone);
    }
    bench('cloth').tube(sag([-wide * 0.5, knee - 1, 0.4], [wide * 0.5, knee - 1, 0.4], 0.8, 10), 0.05, 4, ROPE);
  });
}
