import * as THREE from 'three';

import { lantern } from '../houses';
import { group } from '../pieces';
import { bough, join, part } from '../shapes';
import { flags, type Place, sign, stand } from './brook-build';
import { cord, lashing, Timber } from './brook-kit';
import { CABLE } from './crowns-built';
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

/** The last house of the round: a branch office of the post with a horn above the door. */
function office(p: Treetops): void {
  const s = p.start('home') + 30;
  const y = p.land.ground(s);
  for (const [at, x] of [[8, 7.6], [8, -7.6], [46, 7.4], [46, -7.4]] as const) {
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
