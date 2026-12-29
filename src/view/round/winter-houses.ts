import * as THREE from 'three';

import { Random } from '../../core/rng';
import { fuse } from './fuse';
import { flip, horn, lantern, roundWindow } from './houses';
import { ice } from './ice';
import { Powder } from './powder';
import { board, bough, boulder, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from './shapes';
import { icicles, snowCover } from './winter-pieces';

/** What people have built in the snow: fences, a hut of logs, a feeder for the deer, signs. Everything looks towards +Z. */

const SNOW = tone('#ffffff');

/** A fence of round posts and rails through several places, each with snow on it. Coordinates are those of the group. */
export function fence(points: readonly Vec[], seed = 1): THREE.Group {
  const random = new Random(`fence${seed}`);
  const wood: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const brown = tone('#9a7350');
  points.forEach(([x, y, z], i) => {
    const lean = random.range(-0.09, 0.09);
    const tall = random.range(1.35, 1.6);
    wood.push(bough([[x, y - 0.4, z], [x + lean * 0.5, y + tall * 0.5, z], [x + lean, y + tall, z]], () => 0.21, (_t, _a, p, out) => mottled(out, brown, p, 0.24, 1), { sides: 8, rows: 5, rough: 0.08, seed: i }));
    snow.push(turned([x + lean, y + tall - 0.06, z], [[-0.06, 0.2], [0.02, 0.29], [0.2, 0.25], [0.32, 0.12], [0.35, 0.01]], (k, _a, _p, out) => out.copy(SNOW).multiplyScalar(k === 0 ? 0.75 : 1), { sides: 9, wobble: 0.2, seed: i }));
    const next = points[i + 1];
    if (!next || random.next() < 0.06) return;
    for (const high of [0.52, 1.08]) {
      const from: Vec = [x, y + high + random.range(-0.07, 0.07), z];
      const to: Vec = [next[0], next[1] + high + random.range(-0.07, 0.07), next[2]];
      const mid: Vec = [(x + next[0]) / 2, (from[1] + to[1]) / 2 - 0.05, (z + next[2]) / 2];
      wood.push(bough([from, mid, to], (t) => 0.1 + 0.02 * t, (_t, _a, p, out) => mottled(out, brown, p, 0.24, 1), { sides: 7, rows: 6, rough: 0.08, seed: i + high }));
      if (high > 1) snow.push(bough([[lerp(from[0], to[0], 0.1), lerp(from[1], to[1], 0.1) + 0.12, lerp(from[2], to[2], 0.1)], [mid[0], mid[1] + 0.14, mid[2]], [lerp(from[0], to[0], 0.9), lerp(from[1], to[1], 0.9) + 0.12, lerp(from[2], to[2], 0.9)]], (t) => 0.12 * Math.min(1, t * 8, (1 - t) * 8) + 0.01, (_t, _a, _p, out) => out.copy(SNOW), { sides: 7, rows: 9, rough: 0.3, seed: i }));
    }
  });
  const g = new THREE.Group();
  g.add(part(join(wood), 'bark', 'still'), part(join(snow), 'snow'));
  return g;
}

/** A signpost with boards of the post. */
export function signpost(boards: readonly { turn: number; color: string }[]): THREE.Group {
  const wood = [bough([[0, -0.4, 0], [0.04, 1.4, 0], [0, 3.1, 0]], () => 0.15, (_t, _a, p, out) => mottled(out, tone('#7c5a3e'), p, 0.2, 1), { sides: 8, rows: 8 })];
  const snow = [cushion(0.24, 0.24, new Random('sign'), SNOW, { y: 3.1, thick: 0.2 })];
  boards.forEach(({ turn, color }, i) => {
    const y = 2.7 - i * 0.62;
    const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
    wood.push(board([cos * 0.75, y, sin * 0.75], [1.9, 0.46, 0.12], tone(color), { turn: -turn, bevel: 0.05 }));
    snow.push(cushion(0.9, 0.13, new Random(`s${i}`), SNOW, { y: 0, thick: 0.12 }).rotateY(-turn).translate(cos * 0.75, y + 0.23, sin * 0.75));
  });
  const g = new THREE.Group();
  g.add(part(join(wood), 'wood'), part(join(snow), 'snow'));
  return g;
}

/** Two slopes of a roof with boards, a thick cover of snow and icicles. `half` = half length along X, `deep` = half depth, `rise` = height of the ridge above the eaves. */
export function roof(random: Random, half: number, deep: number, rise: number, y: number, thick: number): THREE.Group {
  const g = new THREE.Group();
  const wood = tone('#7a5a42');
  const boards: THREE.BufferGeometry[] = [];
  const long = Math.hypot(deep, rise);
  const tilt = Math.atan2(rise, deep);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      boards.push(board([0, y + rise * t, side * deep * (1 - t)], [half * 2, 0.14, long / 4 + 0.1], mottled(new THREE.Color(), wood, new THREE.Vector3(i, side, 3), 0.16), { tilt: side * tilt, shift: i * 1.7 }));
    }
    // The snow: a thick quilt that hangs over the eaves.
    const rows = 9;
    const across = 26;
    const quilt = skin(rows * 2, across, (i, k, out) => {
      const top = i < rows;
      const t = top ? i / (rows - 1) : (2 * rows - 1 - i) / (rows - 1);
      const x = lerp(-half - 0.16, half + 0.16, k / across);
      const edge = Math.min(1, (k / across) * 9, (1 - k / across) * 9);
      const swell = thick * (0.72 + 0.4 * Math.sin(x * 0.9 + side) * Math.sin(t * 3 + x * 0.4) + 0.2) * (top ? 1 : 0) * (0.35 + 0.65 * Math.sqrt(edge)) * Math.min(1, (1 - t) * 6 + 0.35);
      const down = t * (long + 0.32 + 0.16 * Math.sin(x * 1.7 + side * 2));
      out.set(x, y + rise + 0.1 - down * Math.sin(tilt) + swell * Math.cos(tilt), side * (down * Math.cos(tilt) + swell * Math.sin(tilt)));
    }, (i, _k, _p, out) => out.copy(SNOW).multiplyScalar(i < rows ? 1 : 0.72), true);
    g.add(part(side > 0 ? quilt : flip(quilt), 'snow'));
    const hang = icicles(random, Math.round(half * 4.4), 1.3, (t) => [lerp(-half, half, t), y - 0.02, side * (deep + 0.16)]);
    if (hang) g.add(ice(hang));
  }
  g.add(part(join(boards), 'wood'));
  g.add(part(bough([[-half - 0.1, y + rise + 0.32, 0], [0, y + rise + 0.4, 0], [half + 0.1, y + rise + 0.32, 0]], (t) => thick * 0.62 * Math.min(1, 0.5 + t * 6, 0.5 + (1 - t) * 6), (_t, _a, _p, out) => out.copy(SNOW), { sides: 10, rows: 16, rough: 0.2 }), 'snow'));
  return g;
}

export interface Hut {
  root: THREE.Group;
  smoke: Powder;
  /** Places of its lights, in its own space. */
  lamps: THREE.Vector3[];
}

/** A hut of logs with a stone chimney, warm windows and a sign of the post. About 11 wide, 8 deep and 9 tall. */
export function logHut(o: { seed?: number; post?: boolean } = {}): Hut {
  const { seed = 1, post = true } = o;
  const random = new Random(`hut${seed}`);
  const root = new THREE.Group();
  const [w, d, tall] = [5.2, 3.9, 4.4];
  const timber = tone('#8a5f3e');
  const logs: THREE.BufferGeometry[] = [];
  const ends: THREE.BufferGeometry[] = [];
  const caulk: THREE.BufferGeometry[] = [];
  const rows = 8;
  const r = tall / rows / 2;
  for (let i = 0; i < rows; i++) {
    const y = r + i * r * 2;
    for (const side of [-1, 1]) {
      for (const [along, reach, away] of [['x', w, d], ['z', d, w]] as const) {
        const over = 0.55 + random.range(-0.08, 0.1);
        const at = (t: number): Vec => (along === 'x' ? [t * (reach + over), y + (along === 'x' ? 0 : r), side * away] : [side * away, y + r, t * (reach + over)]);
        logs.push(bough([at(-1), at(0), at(1)], () => r * 1.08, (_t, _a, p, out) => mottled(out, timber, p, 0.22, 0.6, i + side), { sides: 9, rows: 8, rough: 0.05, seed: i * 3 + side }));
        for (const end of [-1, 1]) ends.push(disc(at(end), along === 'x' ? [end, 0, 0] : [0, 0, end], r * 1.05, tone('#d9b07c'), tone('#8a5f3a'), 9));
      }
    }
    caulk.push(board([0, y, 0], [w * 2 - 0.1, r * 1.9, d * 2 - 0.1], tone('#6d5444'), { bevel: 0.01 }));
  }
  root.add(part(join(logs), 'bark', 'still'), part(join(ends), 'wood'), part(join(caulk), 'wood'));
  // The gables: boards that get shorter towards the ridge.
  const gables: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (let i = 0; i < 8; i++) {
    const z = lerp(-d, d, (i + 0.5) / 8);
    const high = 3.4 * (1 - Math.abs(z) / (d + 0.6));
    gables.push(board([side * (w + 0.02), tall + high / 2, z], [0.2, high, (d * 2) / 8 - 0.03], mottled(new THREE.Color(), tone('#a5764c'), new THREE.Vector3(i, side, 0), 0.18), { shift: i * 1.4 }));
  }
  root.add(part(join(gables), 'wood'));
  root.add(roof(random, w + 0.9, d + 1.1, 4, tall - 0.2, 0.62));
  // Door and windows at the front.
  const door = [0, 1, 2, 3].map((i) => board([-0.72 + i * 0.48, 1.35, d + 0.42], [0.46, 2.7, 0.14], mottled(new THREE.Color(), tone('#c8622a'), new THREE.Vector3(i, 7, 0), 0.12), { shift: i * 2.3 }));
  door.push(board([0, 2.8, d + 0.44], [2.5, 0.26, 0.3], tone('#6b4a2e')), board([-1.12, 1.4, d + 0.44], [0.24, 2.8, 0.26], tone('#6b4a2e')), board([1.12, 1.4, d + 0.44], [0.24, 2.8, 0.26], tone('#6b4a2e')));
  root.add(part(join(door), 'wood'), part(turned([0.5, 1.35, d + 0.52], [[-0.1, 0.01], [0, 0.1], [0.1, 0.01]], (_i, _a, _p, out) => out.copy(tone('#ffc21a')), { sides: 8 }), 'gold'));
  for (const x of [-3.3, 3.3]) {
    const window = roundWindow(0.82, { frame: '#6b4a2e', light: '#ffb850' });
    window.position.set(x, 2.35, d + 0.42);
    const sill = part(cushion(0.95, 0.24, random, SNOW, { y: 0, thick: 0.2 }), 'snow');
    sill.position.set(x, 1.36, d + 0.55);
    const shelf = part(board([x, 1.3, d + 0.5], [1.9, 0.14, 0.42], tone('#7c5836')), 'wood');
    root.add(window, sill, shelf);
  }
  for (const side of [-1, 1]) {
    const window = roundWindow(0.8, { frame: '#6b4a2e', light: '#ffb850' });
    window.position.set(side * (w + 0.42), 2.35, 0.3);
    window.rotation.y = side * (Math.PI / 2);
    root.add(window);
  }
  if (post) {
    const sign = horn(0.82);
    sign.position.set(0, 3.75, d + 0.72);
    root.add(sign);
  }
  // A step, a bench with a cover of snow, wood for the winter.
  const yard = [board([0, 0.12, d + 1.3], [3, 0.24, 1.5], tone('#9a7350')), board([3.5, 0.62, d + 1], [2.2, 0.12, 0.6], tone('#a5764c')), board([2.6, 0.3, d + 1], [0.14, 0.6, 0.5], tone('#7c5836')), board([4.4, 0.3, d + 1], [0.14, 0.6, 0.5], tone('#7c5836'))];
  root.add(part(join(yard), 'wood'));
  root.add(part(join([cushion(1.3, 0.55, random, SNOW, { y: 0.24, z: d + 1.35, thick: 0.1 }), cushion(1, 0.27, random, SNOW, { y: 0.68, x: 3.5, z: d + 1, thick: 0.16 })]), 'snow'));
  const pile: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 5; row++) for (let i = 0; i < 9 - (row % 2); i++) {
    const [x, y] = [-w - 0.95, 0.2 + row * 0.36];
    const z = -2.4 + i * 0.42 + (row % 2) * 0.2;
    pile.push(bough([[x - 0.5, y, z], [x, y, z], [x + 0.45, y, z]], () => 0.19, (_t, _a, p, out) => mottled(out, tone('#8a6446'), p, 0.2), { sides: 7, rows: 3, seed: i }), disc([x - 0.5, y, z], [-1, 0, 0], 0.18, tone('#e6c08a'), tone('#9a6c40'), 7));
  }
  root.add(part(join(pile), 'wood'), part(cushion(0.62, 1.9, random, SNOW, { x: -w - 0.95, z: -0.8, y: 1.92, thick: 0.3 }), 'snow'));
  // The chimney.
  const chimney = [0, 1, 2, 3, 4].map((i) => {
    const [wall, cap] = boulder(0.66, 0.62, 1.05, (_deep, p, out) => mottled(out, tone('#8f8a92'), p, 0.24, 1.2, i), (p, out) => mottled(out, tone('#8f8a92'), p, 0.2), { square: 4, seed: seed + i * 3, bulge: 0.05, rough: 0.12, edge: 0.14, sides: 14 });
    return join([wall, cap]).translate(2.4, tall + 5.2 - i * 0.98, -1.1);
  });
  root.add(part(join(chimney), 'rock'), part(snowCover(0.74, 0.7, 3, { thick: 0.34, square: 3 }).translate(2.4, tall + 5.36, -1.1), 'snow'));
  const smoke = new Powder({ count: 34, box: [0.5, 9, 0.5], size: 1.15, mode: 'cloud', speed: 9, color: '#d9dfee' });
  smoke.mesh.position.set(2.4, tall + 5.4, -1.1);
  smoke.power = 0.7;
  root.add(smoke.mesh);
  const lamps = [new THREE.Vector3(-1.7, 3.05, d + 1), new THREE.Vector3(1.7, 3.05, d + 1)];
  for (const at of lamps) {
    const lamp = lantern({ size: 1.3 });
    lamp.position.copy(at);
    root.add(lamp);
  }
  return { root: fuse([root], new THREE.Vector3()), smoke, lamps };
}

/** A rack with hay under a roof: here the gamekeeper feeds the deer. About 6 wide and 4.6 tall. */
export function feeder(): THREE.Group {
  const random = new Random('feeder');
  const root = new THREE.Group();
  const wood = tone('#8a6446');
  const parts: THREE.BufferGeometry[] = [];
  for (const x of [-2.5, 2.5]) for (const z of [-1, 1]) parts.push(bough([[x, -0.4, z], [x * 0.98, 1.6, z * 0.96], [x * 0.96, 3.2, z * 0.9]], () => 0.17, (_t, _a, p, out) => mottled(out, wood, p, 0.24, 1), { sides: 8, rows: 6, seed: x + z }));
  parts.push(board([0, 0.62, 0], [5.2, 0.16, 1.5], wood), board([0, 0.86, 0.75], [5.2, 0.4, 0.12], wood), board([0, 0.86, -0.75], [5.2, 0.4, 0.12], wood));
  // Rungs in the shape of a V, with hay between them.
  for (let i = 0; i < 15; i++) {
    const x = lerp(-2.3, 2.3, i / 14);
    for (const side of [-1, 1]) parts.push(bough([[x, 1.25, side * 0.12], [x, 1.8, side * 0.5], [x, 2.4, side * 0.88]], () => 0.045, (_t, _a, p, out) => mottled(out, tone('#a98258'), p), { sides: 5, rows: 4, rough: 0 }));
  }
  for (const side of [-1, 1]) parts.push(board([0, 2.4, side * 0.88], [5, 0.12, 0.12], wood));
  root.add(part(join(parts), 'bark', 'still'));
  const hay: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 7; i++) hay.push(turned([lerp(-2, 2, i / 6), 2.05, random.range(-0.1, 0.1)], [[-0.75, 0.1], [-0.3, 0.5], [0.1, 0.72], [0.5, 0.5], [0.75, 0.05]], (_k, a, p, out) => mottled(out, tone(Math.sin(a * 13) > 0 ? '#d8bc6a' : '#c0a04e'), p, 0.3, 3), { sides: 12, wobble: 0.5, seed: i * 4 }));
  for (let i = 0; i < 90; i++) {
    const [x, z] = [random.range(-2.5, 2.5), random.range(-0.9, 0.9)];
    const y = random.range(1.7, 2.7);
    hay.push(board([x, y, z], [0.03, 0.02, random.range(0.5, 0.95)], tone(random.pick(['#e6cc7c', '#cfb05c', '#b8963f'])), { turn: random.range(0, 3), tilt: random.range(-0.7, 0.7), bevel: 0.004 }));
  }
  root.add(part(join(hay), 'cloth'));
  root.add(roof(random, 3.2, 1.75, 1.25, 3.1, 0.5));
  const more = part(join([cushion(1.6, 0.9, random, tone('#cdb060'), { x: 1.2, z: 1.6, y: 0.02, thick: 0.16 }), cushion(0.9, 0.7, random, tone('#d8bc6a'), { x: -1.7, z: 1.5, y: 0.02, thick: 0.12 })]), 'cloth');
  root.add(more);
  return root;
}
