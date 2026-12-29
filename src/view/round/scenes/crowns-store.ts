import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Room } from '../inside';
import { group } from '../pieces';
import { board, bough, clamp, join, mottled, part, tone, turned, type Vec } from '../shapes';
import { sign, writing } from './brook-build';
import { Timber } from './brook-kit';
import { cone } from './crowns-nature';

/** The secret winter store of Zrzka: heaps of nuts, cones, mushrooms on strings. If anybody asks, all of it is pebbles. */

/** A hazelnut that lies somewhere. */
function nut(at: Vec, r: number, random: Random): THREE.BufferGeometry {
  const brown = tone(random.pick(['#c07a34', '#a8642a', '#d08a40', '#b87030']));
  return turned([0, 0, 0], [[-r, 0.001], [-r * 0.86, r * 0.6], [-r * 0.3, r * 0.98], [r * 0.35, r * 0.86], [r * 0.9, r * 0.36], [r * 1.12, 0.001]], (i, _a, p, out) => (i < 2 ? out.copy(tone('#ead0a0')) : mottled(out, brown, p, 0.14, 4)), { sides: 9 })
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(random.range(0, 6), random.range(0, 6), random.range(0, 6))).setPosition(...at));
}

/** Many of them in a heap; half of it leans against the wall. */
function heap(random: Random, wide: number, high: number): THREE.Mesh {
  const nuts: THREE.BufferGeometry[] = [turned([0, 0, 0], [[-0.1, wide * 0.94], [high * 0.35, wide * 0.7], [high * 0.75, wide * 0.32], [high * 0.92, 0.001]], (_i, _a, p, out) => mottled(out, tone('#8a5426'), p, 0.3, 3), { sides: 16, wobble: 0.08 })];
  for (let i = 0; i < Math.round(wide * wide * 24); i++) {
    const a = random.range(-0.4, Math.PI + 0.4);
    const t = Math.sqrt(random.next());
    const r = random.range(0.17, 0.24);
    nuts.push(nut([Math.cos(a) * wide * t, high * clamp(1 - t ** 1.15, 0, 1) + r * 0.6, Math.sin(a) * wide * t], r, random));
  }
  return part(join(nuts), 'skin', 'matt');
}

/** Slices of mushroom on a string from one beam to the next. */
function garland(random: Random, wide: number): THREE.Group {
  const caps: THREE.BufferGeometry[] = [];
  for (let i = 1; i < 14; i++) {
    const t = i / 14;
    const [x, y] = [(t - 0.5) * wide, -3.4 * t * (1 - t)];
    const r = random.range(0.17, 0.27);
    caps.push(turned([x, y - 0.12, 0], [[-r * 1.2, r * 0.3], [-r * 0.3, r * 0.34], [-r * 0.24, r], [r * 0.2, r * 0.92], [r * 0.66, r * 0.4], [r * 0.7, 0.001]], (j, _a, _p, out) => out.copy(tone(j < 2 ? '#f4e6c8' : i % 3 ? '#b87a44' : '#d8a060')), { sides: 9, wobble: 0.08, seed: i }));
  }
  const line: Vec[] = Array.from({ length: 9 }, (_, i) => [(i / 8 - 0.5) * wide, -3.4 * (i / 8) * (1 - i / 8), 0]);
  return group(part(bough(line, () => 0.035, (_t, _a, _p, out) => out.copy(tone('#d8bd86')), { sides: 4, rows: 22, rough: 0 }), 'cloth'), part(join(caps), 'cap', 'matt'));
}

/** Cones, laid on top of each other as neatly as cannon balls. */
function pyramid(random: Random): THREE.Mesh {
  const cones: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 4; row++) for (let i = 0; i < 4 - row; i++) cones.push(cone([0, 0, 0], 0.62, random).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2 - 0.1).setPosition((i - (3 - row) / 2) * 0.68, 0.32 + row * 0.56, 0.45)));
  return part(join(cones), 'bark', 'still');
}

/** What she has won. There is still room beside it. */
function cups(): THREE.Group {
  const gold = (_i: number, a: number, _p: THREE.Vector3, out: THREE.Color): THREE.Color => out.copy(tone('#ffc83a')).multiplyScalar(0.95 + 0.05 * Math.sin(a * 6));
  const all = [0, 1, 2].map((i) => {
    const x = -0.95 + i * 0.95;
    const k = [0.8, 1.1, 0.7][i] as number;
    return turned([x, 0.1, 0.4], [[0, 0.24 * k], [0.08 * k, 0.24 * k], [0.12 * k, 0.07 * k], [0.36 * k, 0.07 * k], [0.46 * k, 0.24 * k], [0.86 * k, 0.32 * k], [0.86 * k, 0.27 * k], [0.5 * k, 0.05 * k]], gold, { sides: 16 });
  });
  const g = new Timber().plank([0, 0, 0.35], [3.2, 0.14, 0.8], '#9a6a40').plank([-1.2, -0.25, 0.25], [0.14, 0.4, 0.5], '#7a4c30').plank([1.2, -0.25, 0.25], [0.14, 0.4, 0.5], '#7a4c30').build();
  g.add(part(join(all), 'gold'));
  const words = writing('ZRZKA 1.', 0.3);
  words.position.set(0, -0.02, 0.77);
  g.add(words);
  return g;
}

/** Her sum on the wall: how many nuts a winter needs. */
function sum(): THREE.Group {
  const g = new Timber().plank([0, 0, 0], [4.4, 2.7, 0.14], '#8a5c34').build();
  g.add(part(board([0, 0, 0.05], [4.1, 2.4, 0.12], tone('#24382e'), { bevel: 0.02 }), 'skin'));
  for (const [text, y, size] of [['ZIMA', 0.72, 0.5], ['120 × 8 = moc', 0.02, 0.56], ['radši ještě přidat', -0.66, 0.4]] as const) {
    const words = writing(text, size, '#f4f4ec');
    words.position.set(0, y, 0.13);
    g.add(words);
  }
  return g;
}

export function winterStore(room: Room): void {
  const { random } = room;
  for (const [s, side, wide, high] of [[7, -1, 1.9, 1.5], [13, 1, 2.3, 1.9], [24, -1, 1.6, 1.3], [33, 1, 1.9, 1.5], [45, -1, 2.6, 2.2], [58, 1, 2.3, 1.9], [66, -1, 1.7, 1.3], [74, 1, 1.6, 1.2]] as const) room.add(heap(random, wide, high), s, side * (room.wall(s) - 0.3), 0, side * -Math.PI * 0.5);
  for (const [s, side] of [[19, -1], [39, 1], [52, 1], [70, -1]] as const) room.add(pyramid(random), s, side * (room.wall(s) - 0.9), 0, side * -Math.PI * 0.42);
  for (const s of [16, 34, 50, 64]) room.add(garland(random, room.wall(s) * 1.7), s, 0, room.high - 1.6);
  room.add(sign('KAMÍNKY', 1.5, 1.2, '#f0e2c0'), 42.4, -(room.wall(42) - 2.6), 0, 0.5);
  room.add(sign('TAKY KAMÍNKY', 2, 1.2, '#f0e2c0'), 55.4, room.wall(55) - 3, 0, -0.5);
  room.add(cups(), 29, room.wall(29) - 0.75, 2.6, -Math.PI / 2);
  room.add(sum(), 62, -(room.wall(62) - 0.55), 3.4, Math.PI / 2);
  // A stool, and the last nut that did not fit any more.
  room.add(group(part(turned([0, 0, 0], [[0, 0.6], [0.7, 0.52], [0.8, 0.58], [0.84, 0.001]], (_i, _a, p, out) => mottled(out, tone('#a8764a'), p, 0.2, 2), { sides: 14, wobble: 0.04 }), 'wood'), part(nut([0, 1.02, 0], 0.3, random), 'skin', 'matt')), 80, -(room.wall(80) - 1.4), 0);
}
