import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { fuse } from '../fuse';
import type { Room } from '../inside';
import { GINGER, heart } from '../market';
import { tone } from '../shapes';
import { sign } from './brook-build';
import { flame, type Shine } from './eve-kit';
import { Bulbs, GAY as BULBS } from './eve-lights';
import { coneLights, star } from './eve-things';
import { type Bench, box, BRASS, CREAM, each, GAY, made, mix, nth, OAK, PINE, RED, STEEL, TAU } from './lodge-kit';

/** The attic of the first house: here people hide their Christmas biscuits from the jay. Three mice guard them, and count. */

const [SUGAR, DOUGH, BROWN, JAM] = [tone('#fff6e6'), tone('#ecc98c'), tone('#6e3d20'), tone('#c4202c')];

/** Kinds of biscuits. Each lies flat with its middle at (0, 0, 0). */
const KINDS: readonly ((bench: Bench, p: Point, size: number, turn: number) => void)[] = [
  // Vanilla crescents, white with sugar.
  (bench, [x, y, z], size, turn) =>
    bench('cloth').tube(
      each(9).map((i): Point => {
        const a = turn + mix(-1.25, 1.25, i / 8);
        return [x + (Math.cos(a) - 0.6) * size, y + size * 0.24, z + Math.sin(a) * size];
      }),
      (t) => size * (0.1 + 0.2 * Math.sin(t * Math.PI)),
      7,
      SUGAR,
    ),
  // Two rounds with jam between them that looks out of a hole.
  (bench, [x, y, z], size, turn) => {
    const wave = (_t: number, a: number): number => 1 + 0.06 * Math.cos(a * 9 + turn);
    bench('cloth').lathe([x, y, z], [0, 1, 0], [[0, size * 0.8], [size * 0.12, size * 0.84], [size * 0.18, size * 0.76], [size * 0.19, 0.001]], 18, DOUGH, wave);
    bench('skin').lathe([x, y + size * 0.16, z], [0, 1, 0], [[0, size * 0.74], [size * 0.09, size * 0.72], [size * 0.1, 0.001]], 16, JAM);
    bench('cloth').lathe([x, y + size * 0.24, z], [0, 1, 0], [[0, size * 0.8], [size * 0.12, size * 0.84], [size * 0.18, size * 0.74], [size * 0.16, size * 0.32], [size * 0.02, size * 0.28]], 18, SUGAR, wave);
  },
  // Stars of gingerbread with icing.
  (bench, [x, y, z], size, turn) => {
    const wave = (k: number) => (_t: number, a: number): number => 1 + k * Math.cos(a * 6 + turn);
    bench('skin').lathe([x, y, z], [0, 1, 0], [[0, size * 0.7], [size * 0.16, size * 0.76], [size * 0.24, size * 0.68], [size * 0.25, 0.001]], 36, GINGER[1] as Tone, wave(0.24));
    bench('cloth').tube(each(24).map((i): Point => {
      const a = (i / 24) * TAU;
      const r = size * 0.52 * (1 + 0.24 * Math.cos(a * 6 + turn));
      return [x + Math.cos(a) * r, y + size * 0.25, z + Math.sin(a) * r];
    }), size * 0.05, 5, SUGAR, { closed: true });
  },
  // Balls of coconut.
  (bench, [x, y, z], size) => bench('snowcap').ball(x, y + size * 0.42, z, size * 0.44, SUGAR, 10, 8),
  // Beehives: a cone of dark dough on a small round.
  (bench, [x, y, z], size) => {
    bench('cloth').lathe([x, y, z], [0, 1, 0], [[0, size * 0.5], [size * 0.12, size * 0.5], [size * 0.14, 0.001]], 14, DOUGH);
    bench('skin').lathe([x, y + size * 0.12, z], [0, 1, 0], each(9).map((i): [number, number] => [i * size * 0.11, size * (0.42 * (1 - (i / 8) ** 1.7) + (i % 2 ? 0.035 : 0)) + 0.001]), 14, BROWN);
  },
];

/** A mountain of one kind, on a plate with a blue rim. It is about as high as she can jump. */
function mountain(kind: number, r: number, seed: number): THREE.Object3D {
  return made((bench) => {
    bench('skin').lathe([0, 0, 0], [0, 1, 0], [[0, r * 0.6], [0.1, r * 0.66], [0.3, r * 1.22], [0.4, r * 1.3], [0.36, r * 1.2], [0.2, r * 0.7], [0.18, 0.001]], 34, (t) => (t > 0.42 && t < 0.72 ? tone('#3a66ac') : CREAM[3] as Tone));
    const size = 0.62;
    for (const layer of each(6)) {
      const wide = r * (1 - layer / 6.2);
      const count = Math.max(1, Math.round((wide * wide) * 3.4));
      for (const i of each(count)) {
        const a = i * 2.4 + layer + seed;
        const out = wide * Math.sqrt((i + 0.4) / count) * 0.96;
        // The sides of the heap slant.
        (KINDS[kind] as (typeof KINDS)[number])(bench, [Math.cos(a) * out, 0.22 + layer * 0.34 + 0.14 * (1 - out / Math.max(wide, 0.1)), Math.sin(a) * out], size, a * 1.7);
      }
    }
  });
}

/** A baking tray on two crates. Somebody has been here already: a few are missing, and there are crumbs. It looks to +Z. */
function tray(kind: number, seed: number): THREE.Object3D {
  return made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) for (const i of each(4)) box(wood, s * 1.4, i * 0.42, 0.38 + i * 0.42, 0, 1.2, 1.7, nth(PINE, i + seed + s), 0.05, i);
    box(bench('metal'), 0, 1.68, 1.78, 0, 5, 2.5, STEEL[1] as Tone, 0.04);
    for (const z of [-1.25, 1.25]) box(bench('metal'), 0, 1.7, 1.94, z, 5, 0.1, STEEL[3] as Tone, 0.03);
    for (const i of each(6)) for (const j of each(3)) {
      const p: Point = [mix(-2.05, 2.05, i / 5), 1.8, mix(-0.78, 0.78, j / 2)];
      if ((i * 5 + j * 3 + seed) % 7 === 0) for (const k of each(4)) bench('cloth').ball(p[0] + 0.24 * Math.sin(k * 2.4 + i), p[1] + 0.03, p[2] + 0.2 * Math.cos(k * 3.1), 0.05, DOUGH, 5, 4);
      else (KINDS[kind] as (typeof KINDS)[number])(bench, p, 0.4, i * 1.3 + j + seed);
    }
  });
}

/** Tins with lids, one on the other; the uppermost is open. */
function tins(seed: number): THREE.Object3D {
  return made((bench) => {
    let y = 0;
    for (const i of each(3)) {
      const r = 1.25 - i * 0.2;
      const tall = 0.95 - i * 0.1;
      const [paint, band] = [nth(GAY, i + seed), nth(GAY, i + seed + 3)];
      const x = 0.12 * Math.sin(i * 2 + seed);
      bench('skin').lathe([x, y, 0], [0, 1, 0], [[0, r], [tall * 0.36, r], [tall * 0.38, r * 1.005], [tall * 0.6, r * 1.005], [tall * 0.62, r], [tall, r], [tall - 0.02, r * 0.9], [tall * 0.6, r * 0.88], [tall * 0.58, 0.001]], 30, (t) => (t > 0.2 && t < 0.4 ? band : paint));
      if (i < 2) bench('metal').lathe([x, y + tall, 0], [0, 1, 0], [[-0.14, r * 1.04], [0.03, r * 1.04], [0.08, r * 0.98], [0.09, 0.001]], 30, BRASS[1] as Tone);
      else for (const k of each(9)) (KINDS[(k + seed) % KINDS.length] as (typeof KINDS)[number])(bench, [x + Math.cos(k * 2.4) * r * 0.5 * Math.sqrt(k / 8), y + tall * 0.66 + (k % 3) * 0.12, Math.sin(k * 2.4) * r * 0.5 * Math.sqrt(k / 8)], 0.44, k);
      y += tall + 0.09;
    }
    // The last lid leans beside them.
    bench('metal').lathe([1.5, 0.62, 0.5], [0.94, 0.34, 0], [[0, 0.78], [0.14, 0.8], [0.18, 0.74], [0.19, 0.001]], 26, BRASS[1] as Tone);
  });
}

/** Gingerbread, dried apples and stars on a cord from roof to roof. */
function cordOfSweets(half: number, seed: number): THREE.Object3D {
  const sag = (x: number): number => -1.1 * (1 - (x / half) ** 2);
  return made((bench) => {
    bench('cloth').tube(each(17).map((i): Point => [mix(-half, half, i / 16), sag(mix(-half, half, i / 16)), 0]), 0.04, 5, RED[1] as Tone);
    const count = Math.round(half * 1.5);
    for (const i of each(count)) {
      const x = mix(-half + 0.8, half - 0.8, i / (count - 1));
      const y = sag(x);
      bench('cloth').tube([[x, y, 0], [x, y - 0.42, 0]], 0.022, 4, RED[1] as Tone);
      const what = (i + seed) % 3;
      if (what === 0) heart(bench('skin'), x, y - 0.92, 0, 0.5, GINGER[i % 3] as Tone);
      else if (what === 1) bench('skin').tube(each(14).map((k): Point => [x + Math.cos((k / 14) * TAU) * 0.3, y - 0.76 + Math.sin((k / 14) * TAU) * 0.3, 0]), 0.11, 6, tone('#e8c070'), { closed: true });
      else star(bench, [x, y - 0.92, 0], 0.5, OAK[3] as Tone, 'skin');
    }
  });
}

/** The tree of the mice: a twig in a thimble, with lights, and with a wedge of cheese instead of a star. */
function mouseTree(): THREE.Object3D {
  const lights: Shine[] = [];
  const tree = made((bench) => {
    bench('metal').lathe([0, 0, 0], [0, 1, 0], [[0, 0.66], [0.8, 0.54], [0.9, 0.6], [0.92, 0.001]], 18, STEEL[3] as Tone);
    for (const i of each(5)) bench('moss').lathe([0, 0.9 + i * 0.52, 0], [0, 1, 0], [[0, 1.16 - i * 0.2], [0.12, 1.2 - i * 0.2], [0.86, 0.24 - i * 0.02], [0.9, 0.001]], 22, tone(i % 2 ? '#3f7a48' : '#4a8a52'), (t, a) => 1 + 0.12 * (1 - t) * Math.sin(a * 11 + i));
    const cheese = bench('skin');
    const y = 3.9;
    cheese.triangle(cheese.vertex(-0.4, y, 0.16, 0, 0, 1, 0, 0, tone('#f5cf62'), 1.1), cheese.vertex(0.42, y, 0.16, 0, 0, 1, 1, 0, tone('#f5cf62'), 1.1), cheese.vertex(0.42, y + 0.46, 0.16, 0, 0, 1, 1, 1, tone('#f5cf62'), 1.1));
    cheese.quad([[-0.4, y, 0.16], [0.42, y + 0.46, 0.16], [0.42, y + 0.46, -0.16], [-0.4, y, -0.16]], tone('#f7dc84'), 1.15);
    for (const [x, dy, r] of [[0.2, 0.16, 0.07], [0.02, 0.12, 0.045], [0.3, 0.3, 0.05]] as const) cheese.ball(x, y + dy, 0.16, r, tone('#c89a34'), 7, 5);
    lights.push(...coneLights(2.9, 1.15, 3).map(({ at: [x, h, z], color }): Shine => ({ at: [x, h + 0.7, z], color, size: 0.8 })), flame(0.1, 4.1, 0.4, 1.8));
  });
  tree.add(new Bulbs(lights.map(({ at, color, size }, i) => ({ at: new THREE.Vector3(...at), color: i % 3 ? color : nth(BULBS, i), ...(size ? { size } : {}) }))).mesh);
  return tree;
}

/** Fills the attic along its walls. */
export function biscuits(room: Room): void {
  const still = (what: THREE.Object3D): THREE.Object3D => fuse([what], new THREE.Vector3());
  const beside = (what: THREE.Object3D, s: number, side: 1 | -1, out: number, turn = -side * Math.PI * 0.5): void => room.add(what, s, side * (room.wall(s) - out), 0, turn);
  for (const [s, side, kind, r] of [[9, 1, 0, 1.5], [23, -1, 1, 1.6], [38, 1, 3, 1.4], [44, -1, 4, 1.5], [52, 1, 2, 1.6]] as const) beside(still(mountain(kind, r, s)), s, side, 2.1);
  for (const [s, side, kind] of [[8, -1, 1], [32, -1, 0], [30, 1, 2], [50, -1, 3]] as const) beside(still(tray(kind, s)), s, side, 2);
  for (const [s, side] of [[15, 1], [17, -1], [39, -1]] as const) beside(still(tins(s)), s, side, 1.8);
  for (const [i, s] of [6, 13, 20, 34, 41, 48].entries()) room.add(still(cordOfSweets(room.wall(s) * 0.62, i)), s + 3.5, 0, room.high * 0.72 - 0.1);
  for (const [s, x] of [[9, 4], [31, 4.6], [44, -4.4]] as const) room.lamp(s, x, 3.4, { reach: 10, halo: 0 });
  // Where the mice live.
  const home = room.long - 23;
  room.add(mouseTree(), home, room.wall(home) - 2.2, 0);
  room.add(sign('KŘIKLE NEDÁVAT!', 3, 1.3, '#f0e2c0'), 5, -(room.wall(5) - 3.6), 0, 0.5);
  room.add(sign('ZBÝVÁ: 412', 2, 1.2, '#f0e2c0'), home - 6, -(room.wall(home) - 3), 0, 0.5);
}
