import * as THREE from 'three';

import { horn, lantern, roundWindow } from '../houses';
import { group } from '../pieces';
import { board, bough, disc, join, part, tone, type Vec } from '../shapes';
import { flags, type Place, sign, stand } from './brook-build';
import { cord, lashing, Timber } from './brook-kit';
import { CABLE, slopeOf, WALLS } from './crowns-built';
import type { Watchers } from './crowns-life';
import { barkAt } from './crowns-pines';

/** What stands and hangs along the way in the treetops: signs, bunting, the cable of the basket, posts for the ropes, and hollows with eyes. */

export interface Treetops extends Place {
  watchers: Watchers;
  /** A trunk beside the way, whose branches begin at the real height `y`. */
  trunk(s: number, x: number, y: number): void;
}

/** Zone, way position in it, side, and height above the way: somebody sits there and watches. */
const EYES: readonly (readonly [zone: string, at: number, side: -1 | 1, high: number])[] = [
  ['canopy', 119, -1, 1.5],
  ['houses', 62, 1, 11],
  ['tower', 40, -1, 4.6],
  ['ropes', 104, 1, 9],
  ['owls', 28, -1, 4],
  ['marten', 12, -1, 3.4],
];

/** Zone, way position, place across, and what is written there. */
const SIGNS: readonly (readonly [zone: string, at: number, x: number, text: string, wide: number, color: string])[] = [
  ['canopy', 11, 6.4, 'DOLŮ SE NEKOUKEJ!', 2.9, '#f0e2c0'],
  ['houses', 7, 7.4, 'VOLNÉ POKOJE', 2.3, '#f6d88a'],
  ['winds', 8, 8.6, 'VÝTAH', 1.35, '#cfe4f0'],
  ['tower', 7, 7.6, 'DATLÍ VĚŽ', 1.8, '#f0e2c0'],
  ['owls', 7, 8.6, 'TICHO, LOVÍ SE', 2.4, '#d8d0f0'],
  ['tube', 7, 5.6, 'KLOUZAČKA', 1.9, '#cfe4f0'],
  ['snapped', 4.6, 6, 'MOST: ZÍTRA OPRAVÍM', 3.2, '#f4b08a'],
];

/** Small flags from one side to the other: zone, way position, and height above the way. */
const FLAGS: readonly (readonly [zone: string, at: number, high: number])[] = [
  ['canopy', 2, 7.4],
  ['perch', 26, 6.6],
  ['houses', 224, 7],
  ['pondlet', 28, 7],
  ['doctor', 48, 7],
  ['ropes', 251, 7.4],
  ['trip', 5, 6.8],
  ['home', 20, 7],
  ['home', 36, 7],
];

/** Hollows in trunks beside the way, and in them two eyes. */
function eyes(p: Treetops): void {
  for (const [zone, at, side, high] of EYES) {
    const s = p.start(zone) + at;
    const y = p.land.ground(s) + high;
    const x = side * 16.6;
    p.trunk(s, x, y - 2);
    // On the side of the trunk that one sees when one comes.
    const [across, back] = [-side * 0.62, 0.78];
    p.watchers.add(s, p.point(s - back * 2.62, x + across * 2.62, y), p.towards(s, -side * 0.62));
  }
}

/** The rope on which the basket runs, from one trunk to another. */
function cable(p: Treetops): void {
  const s = p.start('ropes');
  const y = p.land.ground(s + 4);
  const from = [s + 42, -1.4, y + 1 + CABLE + 0.45 - 0.5] as const;
  const to = [s + 101, -1.4, y + 5 + CABLE + 0.45 + 0.4] as const;
  const a = p.point(...from);
  const b = p.point(...to).sub(a);
  const root = group(part(join([cord([0, 0, 0], [b.x, b.y, b.z], 0.4, 0.14, '#a89478')]), 'cloth'));
  root.position.copy(a);
  p.still(root, from[0], to[0], true);
  // At both ends a beam between two trunks carries it.
  for (const [at, x, high] of [from, to]) {
    for (const side of [-1, 1]) p.trunk(at, side * 15, high - 6);
    const beam = group(part(join([bough([[-13.4, -0.6, 0], [0, 0.1, 0], [16.2, -0.6, 0]], () => 0.42, (_t, _a, q, out) => barkAt(0.7, q, out, at), { sides: 10, rows: 20, rough: 0.05 })]), 'bark', 'still'), part(join([lashing([0, 0.1, 0], 0.62, 5)].map((g) => g.applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2)))), 'cloth'));
    stand(p, beam, at, x, { y: high, reach: 3 });
  }
}

/** Posts at both ends of the ropes on which she runs. */
function posts(p: Treetops): void {
  const ends: readonly (readonly [zone: string, at: number, x: number, y: number])[] = [['ropes', 12.4, 0, 0], ['ropes', 37, -1.6, 1], ['tower', 63.6, 0.4, 27], ['marten', 122.4, 0, 15.8], ['marten', 146.6, -1, 15.2]];
  for (const [zone, at, x, y] of ends) {
    const s = p.start(zone) + at;
    const base = p.land.ground(p.start(zone) + 4);
    const g = new Timber().add([-1.5, -0.6, 0], [-1.5, 1.5, 0], 0.2, { seed: at, color: '#8a5a3c' }).add([1.5, -0.6, 0], [1.5, 1.5, 0], 0.2, { seed: at + 1, color: '#8a5a3c' }).add([-1.8, -0.24, 0], [1.8, -0.24, 0], 0.24, { seed: at + 2, color: '#7a4e34' }).build();
    g.add(part(join([lashing([0, -0.24, 0], 0.34, 4).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 0, 0))]), 'cloth'));
    stand(p, g, s, x, { y: base + y, reach: 2 });
  }
}

/** Where everybody wants to get to: the branch office of the post, a house in the last giant pine, with a horn above its door. */
function office(p: Treetops): void {
  const { land, random } = p;
  const end = land.path.length;
  const y = land.ground(end - 1);
  const [w, tall, deep] = [5.6, 6.4, 9];
  const timber = new Timber();
  // The square goes on under the house.
  for (let i = 0; i < 16; i++) timber.plank([0, -0.1, 7.4 - i * 1.05], [19 + random.range(-0.4, 0.4), 0.2, 1], random.pick(['#a8a098', '#98908a', '#b8b0a6']), { shift: i });
  const gable = (u: number): number => tall + (1 - Math.abs(u)) * 5.6;
  for (let i = 0; i < 17; i++) {
    const u = ((i + 0.5) / 17) * 2 - 1;
    timber.plank([u * w, gable(u) / 2, 0], [(w * 2) / 17 - 0.03, gable(u), 0.24], random.pick(WALLS), { shift: i * 1.7 });
  }
  for (const x of [-1, 1]) for (let i = 0; i < 10; i++) timber.plank([x * w, tall / 2, -((i + 0.5) / 10) * deep], [0.24, tall, deep / 10 - 0.03], random.pick(WALLS), { shift: i });
  for (const x of [-1, 1]) timber.add([x * (w + 0.1), -0.4, 0.2], [x * (w + 0.05), tall + 0.3, 0.2], 0.34, { seed: x, color: '#6a4632' });
  timber.add([-w - 0.6, tall + 0.1, 0.24], [w + 0.6, tall + 0.1, 0.24], 0.26, { seed: 5, color: '#6a4632' });
  const house = timber.build();
  const roof: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) roof.push(...slopeOf(random, side, w + 1.5, 6.9, deep + 3, gable(0) + 0.35));
  roof.push(board([0, gable(0) + 0.42, 0], [0.6, 0.22, deep + 3.2], tone('#6c4644'), { bevel: 0.06 }));
  const slope = part(join(roof), 'roof');
  slope.position.z = -deep / 2 + 0.5;
  // A round door stands open, and it is warm inside.
  const arch: Vec[] = Array.from({ length: 17 }, (_, i) => {
    const a = -0.35 + (i / 16) * (Math.PI + 0.7);
    return [Math.cos(a) * 1.72, 1.9 + Math.sin(a) * 1.8, 0.24];
  });
  const door = part(join(Array.from({ length: 5 }, (_, i) => {
    const x = -1.2 + i * 0.6;
    const high = 1.9 + Math.sqrt(Math.max(0, 1.6 ** 2 - x * x));
    return board([x, high / 2, 0], [0.57, high, 0.16], tone('#e2701e'), { shift: i, bevel: 0.03 });
  })), 'wood');
  door.position.set(-2.6, 0, 1.15);
  door.rotation.y = 1.15;
  house.add(
    slope,
    door,
    part(disc([0, 1.85, 0.16], [0, 0, 1], 1.62, tone('#ffd07a'), tone('#ff9a3c'), 26), 'window'),
    part(board([0, 0.62, 0.15], [3.1, 1.2, 0.06], tone('#ffa84a'), { bevel: 0.01 }), 'window'),
    part(bough(arch, () => 0.24, (_t, _a, q, out) => barkAt(0.9, q, out, 3), { sides: 9, rows: 40, rough: 0.08 }), 'bark', 'still'),
  );
  for (const [x, high, r] of [[-3.7, 3.4, 0.95], [3.7, 3.4, 0.95], [0, 8.6, 1.35]] as const) {
    const window = roundWindow(r, { frame: '#6a4632', box: r < 1 });
    window.position.set(x, high, 0.2);
    house.add(window);
  }
  const sign = horn(1.05);
  sign.position.set(0, 5.35, 0.5);
  house.add(sign);
  for (const x of [-1, 1]) {
    const light = lantern({ size: 2 });
    light.position.set(x * 2.4, 4.9, 0.9);
    house.add(light);
    p.lamp(p.point(end + 5.6, x * 2.4, y + 4.2), 11, 1);
  }
  stand(p, house, end + 7, 0, { y, reach: 12 });
  p.trunk(end + 12, 0.01, y + 2);
  for (const [at, x] of [[8, 7.6], [8, -7.6], [40, 7.6], [40, -7.6]] as const) {
    const g = new Timber().add([0, -0.4, 0], [0, 3.8, 0], 0.2, { seed: x, color: '#8a5a3c' }).build();
    const light = lantern({ size: 2 });
    light.position.set(0, 4.5, 0);
    g.add(light);
    stand(p, g, p.start('home') + at, x, { y, reach: 2 });
    p.lamp(p.point(p.start('home') + at, x, y + 3.9), 11, 1);
  }
}

export function treetops(p: Treetops): void {
  for (const [zone, at, x, text, wide, color] of SIGNS) {
    const s = p.start(zone) + at;
    stand(p, sign(text, wide, 1.7, color), s, x, { y: p.land.ground(s), turn: -0.32, reach: 3 });
  }
  for (const [zone, at, high] of FLAGS) {
    const s = p.start(zone) + at;
    const [y, w] = [p.land.ground(s) + high, p.land.width(s) + 3];
    for (const side of [-1, 1]) p.trunk(s, side * (w + 2.4), y - 5);
    flags(p, [s, -w, y], [s + 0.5, w, y - 0.4], 2.4);
  }
  eyes(p);
  cable(p);
  posts(p);
  office(p);
}
