import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Hollow } from '../../../round/round';
import type { Assets } from '../../assets';
import { type Point, type Tone, tones } from '../../mesher';
import type { Room } from '../inside';
import { type Bench, BRASS, IRON, LEATHER, made, NAVY, pane, pillow, PLANK, RED, ring, rod, WHITE } from './station-kit';
import { HEAPS, luggageHeap } from './station-luggage';

/** The lost property office: a cabin trunk is its door, and inside waits everything that somebody has left on a train. */

const COLORS = tones('#c8302e', '#24387a', '#f0b63a', '#2f6a58', '#7d2436', '#4f9ac4', '#e88a3a');
const FIDDLE = tones('#a4562a', '#c4743a', '#7d3c1c');
/** The door of the lost property office: a cabin trunk as tall as a house, a little open, with warm light inside. It looks to +Z. */
export function trunkDoor(_hollow: Hollow): THREE.Object3D {
  return made((b) => {
    const skin = b.of('claw');
    const [w, h, d] = [3.6, 4.2, 1.6];
    const tone = LEATHER[4] as Tone;
    // One half stands, the other one is its door.
    for (const [x, y, sx, sy] of [[0, h - 0.12, w, 0.24], [0, 0.12, w, 0.24], [-w / 2 + 0.12, h / 2, 0.24, h], [w / 2 - 0.12, h / 2, 0.24, h]] as const) pillow(skin, [x, y, -d / 2], [sx, sy, d], 0.08, tone, { fine: 1 });
    pillow(skin, [0, h / 2, -d], [w, h, 0.2], 0.08, tone, { fine: 1 });
    const glow = b.of('window');
    const light = (k: number): Tone => pane(new THREE.Color('#ff9c3c'), k);
    glow.quad([[-w / 2 + 0.24, 0.2, -d + 0.14], [w / 2 - 0.24, 0.2, -d + 0.14], [w / 2 - 0.24, h * 0.55, -d + 0.14], [-w / 2 + 0.24, h * 0.55, -d + 0.14]], light(1), [1.15, 1.15, 0.7, 0.7]);
    glow.quad([[-w / 2 + 0.24, h * 0.55, -d + 0.14], [w / 2 - 0.24, h * 0.55, -d + 0.14], [w / 2 - 0.24, h - 0.2, -d + 0.14], [-w / 2 + 0.24, h - 0.2, -d + 0.14]], light(1), [0.7, 0.7, 0.25, 0.25]);
    // Coats, an umbrella and a glove hang in it.
    for (const [x, long, color] of [[-1.05, 1.5, '#7d2436'], [-0.4, 1.2, '#2f6a58'], [1.1, 1.7, '#24387a']] as const) pillow(b.of('cloth'), [x, h - 0.5 - long / 2, -d + 0.5], [0.62, long, 0.24], 0.11, new THREE.Color(color), { fine: 2 });
    b.of('gold').tube([[-w / 2 + 0.3, h - 0.42, -d + 0.5], [w / 2 - 0.3, h - 0.42, -d + 0.5]], 0.06, 6, BRASS[1] as Tone);
    // The other half has swung open to the right.
    const open = 1.15;
    const [c, s] = [Math.cos(open), Math.sin(open)];
    const at = (u: number, y: number, v: number): Point => [w / 2 + u * c + v * s, y, u * s - v * c + 0.05];
    pillow(skin, at(w / 2, h / 2, 0.42), [w, h, 0.84], 0.12, LEATHER[1] as Tone, { fine: 1, turn: -open });
    for (const y of [h * 0.26, h * 0.74]) pillow(skin, at(w / 2, y, 0.42), [w + 0.06, 0.26, 0.92], 0.05, LEATHER[2] as Tone, { fine: 1, turn: -open });
    for (const u of [0.2, w - 0.2]) for (const y of [0.24, h - 0.24]) pillow(b.of('gold'), at(u, y, 0.42), [0.5, 0.5, 0.94], 0.12, BRASS[0] as Tone, { fine: 1, turn: -open });
    for (const x of [-1, 1]) for (const y of [0.24, h - 0.24]) pillow(b.of('gold'), [x * (w / 2 - 0.16), y, -0.2], [0.46, 0.5, 0.5], 0.12, BRASS[0] as Tone, { fine: 1 });
    for (const [u, y, color] of [[0.9, 2.8, '#d8433a'], [2, 1.7, '#f0b63a'], [2.7, 3.1, '#3f7fc4']] as const) b.of('cloth').lathe(at(u, y, 0.86), [s, 0, -c], [[0, 0.4], [0.03, 0.36], [0.04, 0.01]], 14, new THREE.Color(color));
  });
}

/** Umbrellas that nobody has fetched, in a barrel. */
function umbrellas(b: Bench, random: Random): void {
  b.of('wood').lathe([0, 0, 0], [0, 1, 0], [[0, 0.9], [0.6, 1.02], [1.6, 0.96], [1.62, 0.84], [0.3, 0.8]], 16, PLANK[2] as Tone);
  for (const y of [0.3, 1.2]) b.of('gold').lathe([0, y, 0], [0, 1, 0], [[-0.06, 1], [0.06, 1.02]], 16, BRASS[2] as Tone);
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const far = 0.2 + 0.05 * i;
    const [x, z] = [Math.cos(a) * far, Math.sin(a) * far];
    const lean: Point = [x * 0.42, 1, z * 0.42];
    const long = random.range(2.6, 3.4);
    b.of('cloth').lathe([x, 0.5, z], lean, [[0, 0.04], [0.4, 0.13], [long * 0.62, 0.22], [long * 0.68, 0.05]], 9, COLORS[i % COLORS.length] as Tone, (_t, angle) => 1 + 0.14 * Math.sin(angle * 4));
    const top = new THREE.Vector3(...lean).normalize().multiplyScalar(long).add(new THREE.Vector3(x, 0.5, z));
    b.of('wood').tube([[x + lean[0] * long * 0.6, 0.5 + long * 0.6, z + lean[2] * long * 0.6], [top.x, top.y, top.z], [top.x + 0.12, top.y + 0.16, top.z], [top.x + 0.28, top.y + 0.02, top.z]], 0.06, 6, PLANK[i % 4] as Tone);
  }
}

/** The double bass of the band leans in the corner. It looks to +Z. */
function bass(b: Bench): void {
  const wood = b.of('metal');
  for (const [y, w, h] of [[1.5, 2.5, 2.4], [3.5, 1.9, 2]] as const) pillow(wood, [0, y, 0], [w, h, 0.95], 0.92, FIDDLE[0] as Tone, { fine: 4, full: 0.06 });
  pillow(wood, [0, 2.6, 0], [1.5, 1.4, 0.88], 0.4, FIDDLE[0] as Tone, { fine: 3 });
  for (const x of [-0.62, 0.62]) b.of('claw').tube([[x * 1.1, 2.0, 0.52], [x, 2.35, 0.55], [x * 0.9, 2.75, 0.52]], 0.05, 5, tones('#1d1218')[0] as Tone);
  pillow(b.of('wood'), [0, 5.3, 0.32], [0.34, 3.2, 0.3], 0.1, FIDDLE[2] as Tone, { fine: 1 });
  b.of('wood').tube(Array.from({ length: 10 }, (_, i): Point => [0, 6.9 + 0.3 * Math.sin(i * 0.6) * (1 - i / 14) + 0.1, 0.3 - 0.34 * Math.cos(i * 0.6) * (1 - i / 14)]), 0.13, 6, FIDDLE[2] as Tone);
  for (const x of [-0.11, -0.04, 0.04, 0.11]) rod(b.of('gold'), [x * 1.6, 1.5, 0.66], [x, 6.8, 0.52], 0.014, BRASS[1] as Tone, 4);
  pillow(b.of('wood'), [0, 1.9, 0.62], [0.8, 0.44, 0.1], 0.04, PLANK[3] as Tone, { fine: 1 });
  for (const [x, y] of [[-0.3, 6.5], [0.3, 6.5], [-0.3, 6.8], [0.3, 6.8]] as const) rod(b.of('gold'), [0, y, 0.2], [x, y, 0.2], 0.04, BRASS[0] as Tone, 5);
}

/** A line on which single gloves, scarves and a bear hang and wait for their people. */
function cord(b: Bench, half: number, random: Random): void {
  const at = (t: number): Point => [half * t, -0.7 * (1 - t * t), 0];
  b.of('cloth').tube(Array.from({ length: 15 }, (_, i) => at(-1 + i / 7)), 0.04, 5, tones('#e6cf9c')[0] as Tone);
  for (let i = 0; i < 9; i++) {
    const [x, y] = at(-0.86 + i * 0.215);
    const tone = COLORS[random.int(0, COLORS.length - 1)] as Tone;
    const cloth = b.of('cloth');
    if (i % 3 === 2) {
      for (let k = 0; k < 5; k++) pillow(cloth, [x + 0.05 * Math.sin(k), y - 0.3 - k * 0.42, 0], [0.62, 0.42, 0.1], 0.05, k % 2 ? WHITE : tone, { fine: 1 });
    } else {
      // A mitten hangs by its cuff.
      pillow(cloth, [x, y - 0.66, 0], [0.56, 0.8, 0.26], 0.24, tone, { fine: 3 });
      pillow(cloth, [x + 0.36, y - 0.6, 0], [0.26, 0.46, 0.22], 0.12, tone, { fine: 2, roll: -0.6 });
      pillow(cloth, [x, y - 0.2, 0], [0.5, 0.24, 0.24], 0.08, WHITE, { fine: 1 });
    }
    pillow(b.of('wood'), [x, y - 0.02, 0.04], [0.1, 0.26, 0.12], 0.03, PLANK[3] as Tone, { fine: 1 });
  }
}

/** A counter with a bell and a big book, behind which nobody stands. */
function desk(b: Bench): void {
  const wood = b.of('wood');
  pillow(wood, [0, 0.9, 0], [4.6, 1.8, 1.2], 0.08, tones('#5a3522')[0] as Tone, { fine: 1 });
  pillow(wood, [0, 1.88, 0.06], [5, 0.2, 1.6], 0.06, PLANK[0] as Tone, { fine: 1 });
  for (const x of [-1.5, 0, 1.5]) pillow(wood, [x, 0.95, 0.62], [1.2, 1.2, 0.08], 0.04, PLANK[2] as Tone, { fine: 1 });
  b.of('gold').lathe([1.5, 1.98, 0.1], [0, 1, 0], [[0, 0.44], [0.06, 0.42], [0.26, 0.34], [0.38, 0.14], [0.44, 0.1], [0.5, 0.01]], 16, BRASS[1] as Tone);
  for (const e of [-1, 1]) pillow(b.of('cloth'), [-0.6 + e * 0.46, 2.06, 0.1], [0.9, 0.1, 1.1], 0.04, WHITE, { fine: 1, roll: e * 0.08 });
  b.of('metal').tube(ring(16, (a) => [-1.9 + Math.cos(a) * 0.3, 2.2, 0.1 + Math.sin(a) * 0.3]), 0.05, 5, IRON[2] as Tone, { closed: true });
  for (let i = 0; i < 5; i++) rod(b.of('gold'), [-1.9 + Math.cos(i * 1.26) * 0.3, 2.2, 0.1 + Math.sin(i * 1.26) * 0.3], [-1.9 + Math.cos(i * 1.26) * 0.4, 2, 0.1 + Math.sin(i * 1.26) * 0.4], 0.03, BRASS[0] as Tone, 4);
}

/** Fills the cellar with everything that has been lost. */
export function furnishLost(assets: Assets): (room: Room) => void {
  return (room) => {
    const { random } = room;
    for (let s = 7, i = 0; s < room.long - 6; s += 8.5, i++) {
      if (!room.quiet(s)) continue;
      const side = i % 2 ? 1 : -1;
      room.put(luggageHeap(assets, (i * 2) % HEAPS, random), s, side * (room.wall(s) - 1.9), 0.72, { turn: side * -1.2 + random.range(-0.3, 0.3) });
    }
    room.add(made((b) => umbrellas(b, random)), 13, -room.wall(13) + 1.5, 0);
    room.add(made((b) => umbrellas(b, random)), 52, room.wall(52) - 1.5, 0);
    room.add(made(bass), 31, room.wall(31) - 1.3, 0, -0.7);
    room.add(made(desk), 62, -room.wall(62) + 2.4, 0, 0.9);
    for (const s of [20, 48]) room.add(made((b) => cord(b, room.wall(s) - 0.6, random)), s, 0, room.high - 3.4);
    const board = made((b) => {
      for (const x of [-1.4, 1.4]) rod(b.of('gold'), [x, 0, 0], [x, 2, 0], 0.05, BRASS[2] as Tone, 5);
      pillow(b.of('metal'), [0, -0.8, 0], [4, 1.9, 0.2], 0.1, NAVY[0] as Tone, { fine: 1 });
      pillow(b.of('claw'), [0, -0.92, 0.12], [1.7, 0.9, 0.12], 0.1, RED, { fine: 1 });
      b.of('gold').tube([[-0.36, -0.46, 0.14], [-0.36, -0.24, 0.14], [0.36, -0.24, 0.14], [0.36, -0.46, 0.14]], 0.06, 6, BRASS[1] as Tone);
    });
    room.add(board, 9, 0, room.high - 3.2);
    room.lamp(62, -room.wall(62) + 3, 3.4, { color: '#ffc070', reach: 12, power: 1.1, halo: 0 });
    // Hay for the one who is not lost at all.
    room.add(made((b) => {
      for (let i = 0; i < 12; i++) b.of('litter').ball(random.range(-1.3, 1.3), 0.2 + random.range(0, 0.5), random.range(-1, 1), [random.range(0.5, 0.9), 0.4, random.range(0.5, 0.9)], tones('#d9b25a', '#c99a42', '#e8c878')[i % 3] as Tone, 9, 6);
    }), room.long - 17, room.wall(room.long - 17) - 1.6, 0);
  };
}
