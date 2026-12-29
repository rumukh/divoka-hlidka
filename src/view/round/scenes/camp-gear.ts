import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import { fuse } from '../fuse';
import { board, border, bough, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';

/** What the camp of the hunters is made of: canvas with patches, boxes, barrels, ropes and lanterns. Everything is a little crooked. */

export const TAU = Math.PI * 2;
export const SNOW = tone('#ffffff');
export const GAY = ['#c8372e', '#3f7fc0', '#e8a828', '#5a9a4a', '#a34a8c', '#f0e6cc'] as const;
const WOOD = tone('#c48f58');
const DARK = tone('#94683f');
const IRON = tone('#5a5f74');

export const grain = (color: THREE.Color, amount = 0.2) => (_t: number, _a: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, color, p, amount, 1);
/** Another shade of the same wood. */
const shade = (color: THREE.Color, random: Random, amount = 0.14): THREE.Color => color.clone().multiplyScalar(1 + random.range(-amount, amount));

/** Everything as one mesh for each material. What moves inside a piece must not go through here. */
export const compact = (root: THREE.Object3D): THREE.Group => fuse([root], new THREE.Vector3());

/** A wooden box with a frame: middle, size, and a turn around Y. */
export function crate(random: Random, [x, y, z]: Vec, [w, h, d]: Vec, turn = 0, color = WOOD): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [board([0, 0, 0], [w * 0.95, h * 0.97, d * 0.95], shade(color, random, 0.2).multiplyScalar(0.8), { bevel: 0.02, shift: random.range(0, 9) })];
  const rail = 0.15 * Math.min(1.2, Math.max(0.7, h / 2));
  const frame = shade(color, random);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) parts.push(board([(sx * (w - rail)) / 2, 0, (sz * (d - rail)) / 2], [rail * 1.25, h, rail * 1.25], frame, { bevel: 0.03, shift: random.range(0, 9) }));
    for (const sy of [-1, 1]) parts.push(board([(sx * (w - rail * 0.6)) / 2, (sy * (h - rail)) / 2, 0], [rail * 0.7, rail * 1.3, d - rail * 2], frame, { bevel: 0.025, shift: random.range(0, 9) }), board([0, (sy * (h - rail)) / 2, (sx * (d - rail * 0.6)) / 2], [w - rail * 2, rail * 1.3, rail * 0.7], frame, { bevel: 0.025, shift: random.range(0, 9) }));
  }
  const slant = Math.atan2(h - rail * 2, w - rail * 2);
  for (const sz of [-1, 1]) parts.push(board([0, 0, (sz * (d - rail * 0.5)) / 2], [Math.hypot(w, h) - rail * 3, rail * 1.2, rail * 0.6], frame, { roll: sz * slant * (random.next() < 0.5 ? 1 : -1), bevel: 0.025 }));
  return join(parts).applyMatrix4(new THREE.Matrix4().makeRotationY(turn).setPosition(x, y, z));
}

/** Staves and hoops of a barrel that stands on `at`: [wood, iron]. */
export function cask(at: Vec, r: number, tall: number, seed = 0): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const wood = turned(at, [[0, r * 0.2], [0.01, r * 0.84], [tall * 0.22, r * 0.96], [tall * 0.5, r], [tall * 0.78, r * 0.96], [tall, r * 0.85], [tall - 0.02, r * 0.78], [tall - 0.12, r * 0.76], [tall - 0.12, 0.01]], (i, a, p, out) => mottled(out, WOOD, p, 0.2, 1.5, seed).multiplyScalar((i > 6 ? 0.8 : 1) * (0.84 + 0.2 * Math.abs(Math.sin(a * 7)))), { sides: 21 });
  const iron = join([0.12, 0.34, 0.68, 0.9].map((t) => {
    const w = r * (0.86 + 0.14 * Math.sin(t * Math.PI)) + 0.03;
    return turned([at[0], at[1] + tall * t, at[2]], [[-0.07, w - 0.03], [-0.05, w], [0.05, w], [0.07, w - 0.03]], (_i, _a, _p, out) => out.copy(IRON), { sides: 21 });
  }));
  return [wood, iron];
}

/** Patches sewn onto a wall that looks along +Z. */
export function patches(random: Random, count: number, wide: number, tall: number, at: (x: number, y: number) => { p: Vec; turn: number; tilt: number }): THREE.BufferGeometry[] {
  return Array.from({ length: count }, () => {
    const { p, turn, tilt } = at(random.range(-0.42, 0.42) * wide, -random.range(0.25, 0.8) * tall);
    const size = random.range(0.5, 1);
    return board(p, [size, size * random.range(0.7, 1.1), 0.05], tone(random.pick(GAY)), { turn, tilt, roll: random.range(-0.3, 0.3), bevel: 0.02 });
  });
}

/** The way into a tent: warm light between two flaps. It looks along +Z, its foot is at the origin. */
export function doorway(random: Random, wide: number, tall: number, color: THREE.Color): THREE.Group {
  const g = new THREE.Group();
  const w = wide / 2;
  g.add(part(skin(5, 6, (i, k, out) => {
    const t = i / 4;
    out.set(lerp(w, -w, k / 6) * (0.12 + 0.88 * t ** 0.8), tall * (1 - t), 0);
  }, (i, k, _p, out) => out.copy(tone('#ffb24a')).multiplyScalar((0.55 + 0.6 * (i / 4)) * (1 - 0.35 * Math.abs(k / 3 - 1))), true), 'window'));
  const flaps = [-1, 1].map((side) => bough([[side * 0.06, tall + 0.08, 0.06], [side * w * 0.62, tall * 0.5, 0.16], [side * (w + 0.12), tall * 0.12, 0.2], [side * (w + 0.2), -0.05, 0.12]], (t) => 0.1 + 0.13 * t, grain(color.clone().multiplyScalar(0.9)), { sides: 6, rows: 8, rough: 0.2, seed: random.range(0, 9) }));
  g.add(part(join(flaps), 'cloth'));
  return g;
}

/** A lantern that hangs `long` below its place. There are hundreds of them: they are made of few pieces. */
export function hanging(at: Vec, long = 0.4, size = 1.15): THREE.Group {
  const g = new THREE.Group();
  const [x, z] = [at[0], at[2]];
  const y = at[1] - long - 0.24 * size;
  const iron = (_i: number, _a: number, _p: THREE.Vector3, out: THREE.Color): THREE.Color => out.copy(IRON).multiplyScalar(0.7);
  const parts = [turned([x, y, z], [[0.16 * size, 0.02], [0.02 * size, 0.2 * size], [-0.03 * size, 0.17 * size]], iron, { sides: 6 }), turned([x, y - 0.52 * size, z], [[-0.02, 0.06], [0, 0.17 * size], [0.06 * size, 0.17 * size]], iron, { sides: 6 }), bough([[x, at[1], z], [x, y + 0.1 * size, z]], () => 0.022, (_t, _a, _p, out) => out.copy(IRON), { sides: 3, rows: 2, rough: 0 })];
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + 0.4;
    parts.push(bough([[x + Math.cos(a) * 0.16 * size, y, z + Math.sin(a) * 0.16 * size], [x + Math.cos(a) * 0.16 * size, y - 0.48 * size, z + Math.sin(a) * 0.16 * size]], () => 0.02 * size, (_t, _a, _p, out) => out.copy(IRON).multiplyScalar(0.7), { sides: 3, rows: 2, rough: 0 }));
  }
  g.add(part(join(parts), 'metal'));
  g.add(part(turned([x, y - 0.45 * size, z], [[0, 0.03], [0.09 * size, 0.12 * size], [0.22 * size, 0.1 * size], [0.38 * size, 0.02]], (_i, _a, _p, out) => out.copy(tone('#ffb84a')), { sides: 7 }), 'glow'));
  return g;
}

/** A post in the snow. */
export const pole = (at: Vec, tall: number, r = 0.14, lean = 0, color = DARK): THREE.BufferGeometry => bough([[at[0], at[1] - 0.4, at[2]], [at[0] + lean * 0.5, at[1] + tall * 0.5, at[2]], [at[0] + lean, at[1] + tall, at[2]]], (t) => r * (1.05 - 0.15 * t), grain(color), { sides: 7, rows: 5, rough: 0.09, seed: at[0] + at[2] });

/** A rope between places; it sags by itself where the places say so. */
export const cord = (points: readonly Vec[], r = 0.05, color = '#d9bf88'): THREE.BufferGeometry => bough(points, () => r, (t, _a, _p, out) => out.copy(tone(color)).multiplyScalar(0.84 + 0.16 * Math.sin(t * points.length * 40)), { sides: 4, rows: Math.max(4, Math.round(points.length * 2.4)), rough: 0 });

/** Signs without words: the hunters are not good at writing. `kind`: a crossed-out squirrel, an arrow, a skull that smiles. */
export function sign(kind: 'forbidden' | 'arrow' | 'danger', seed: number): THREE.Group {
  const g = new THREE.Group();
  const lean = 0.14 * Math.sin(seed * 5);
  const wood = [pole([0, 0, 0], 2.5, 0.13, lean, DARK), board([lean, 2.2, 0.16], kind === 'arrow' ? [2.2, 0.8, 0.12] : [1.7, 1.5, 0.12], tone('#d8b27c'), { roll: 0.1 * Math.sin(seed * 3), bevel: 0.05, shift: seed })];
  if (kind === 'arrow') wood.push(board([lean + 1.05, 2.2, 0.16], [0.62, 0.62, 0.12], tone('#d8b27c'), { roll: Math.PI / 4, bevel: 0.04 }));
  g.add(part(join(wood), 'wood'));
  const paint: THREE.BufferGeometry[] = [];
  const dab = (x: number, y: number, rx: number, ry: number, color: string, z = 0.25): void => void paint.push(turned([0, 0, 0], [[-0.02, 0.01], [-0.01, 1], [0.01, 0.96], [0.02, 0.01]], (_i, _a, _p, out) => out.copy(tone(color)), { sides: 16 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).applyMatrix4(new THREE.Matrix4().makeScale(rx, ry, 1)).translate(lean + x, 2.2 + y, z));
  if (kind === 'forbidden') {
    dab(0, -0.12, 0.26, 0.34, '#6a4a34');
    dab(0, 0.26, 0.2, 0.19, '#6a4a34');
    dab(-0.15, 0.44, 0.07, 0.1, '#6a4a34');
    dab(0.15, 0.44, 0.07, 0.1, '#6a4a34');
    dab(0.38, 0, 0.16, 0.36, '#6a4a34');
    for (let i = 0; i < 18; i++) dab(Math.cos((i / 18) * TAU) * 0.62, Math.sin((i / 18) * TAU) * 0.62, 0.13, 0.13, '#d63228', 0.27);
    paint.push(board([lean, 2.2, 0.28], [1.24, 0.16, 0.04], tone('#d63228'), { roll: 0.78, bevel: 0.01 }));
  } else if (kind === 'danger') {
    dab(0, 0.1, 0.42, 0.38, '#f4ead2');
    dab(0, -0.26, 0.26, 0.17, '#f4ead2');
    dab(-0.16, 0.12, 0.1, 0.12, '#2c2430', 0.28);
    dab(0.16, 0.12, 0.1, 0.12, '#2c2430', 0.28);
    for (let i = 0; i < 6; i++) dab(-0.2 + i * 0.08, -0.12 - 0.05 * Math.sin((i / 5) * Math.PI), 0.045, 0.045, '#2c2430', 0.29);
  } else {
    dab(-0.55, 0, 0.12, 0.12, '#c8372e');
    paint.push(board([lean + 0.1, 2.2, 0.25], [1.1, 0.14, 0.04], tone('#c8372e'), { bevel: 0.01 }), board([lean + 0.55, 2.32, 0.25], [0.42, 0.12, 0.04], tone('#c8372e'), { roll: -0.7, bevel: 0.01 }), board([lean + 0.55, 2.08, 0.25], [0.42, 0.12, 0.04], tone('#c8372e'), { roll: 0.7, bevel: 0.01 }));
  }
  g.add(part(join(paint), 'cloth'));
  return compact(g);
}

/** Long underpants with little hearts, as only Nimrod has them. They hang from y = 0. */
export function underpants(seed: number): THREE.BufferGeometry {
  const cream = tone('#f6eedc');
  const leg = (side: number): THREE.BufferGeometry => bough([[side * 0.2, -0.3, 0], [side * 0.3, -1.1, 0.05 * Math.sin(seed)], [side * 0.36, -1.95, 0.1 * Math.sin(seed + 1)]], (t) => 0.24 - 0.07 * t, (t, _a, p, out) => mottled(out, t > 0.92 ? tone('#c8372e') : cream, p, 0.06, 2), { sides: 10, rows: 12, rough: 0.12, seed: seed + side, flat: 0 });
  const parts = [leg(-1), leg(1), bough([[-0.36, -0.12, 0], [0, -0.16, 0], [0.36, -0.12, 0]], () => 0.22, (_t, _a, p, out) => mottled(out, cream, p, 0.06, 2), { sides: 10, rows: 8, rough: 0.1 }), bough([[-0.42, 0, 0], [0, -0.03, 0], [0.42, 0, 0]], () => 0.09, (_t, _a, _p, out) => out.copy(tone('#c8372e')), { sides: 7, rows: 6, rough: 0 })];
  for (let i = 0; i < 16; i++) {
    const side = i % 2 ? 1 : -1;
    const y = -0.35 - Math.floor(i / 4) * 0.42;
    const front = i % 4 < 2 ? 1 : -1;
    const x = side * (0.24 + 0.05 * -y) + 0.05 * Math.sin(i * 3);
    for (const h of [-1, 1]) parts.push(board([x + h * 0.035, y, front * 0.22], [0.1, 0.16, 0.05], tone('#e2432e'), { roll: h * 0.6, bevel: 0.02 }));
  }
  return join(parts);
}

/** A sock with stripes, hanging from y = 0. */
export function sock(random: Random): THREE.BufferGeometry {
  const [a, b] = [tone(random.pick(GAY)), tone(random.pick(GAY))];
  const big = random.range(0.85, 1.2);
  return bough([[0, 0, 0], [0, -0.45 * big, 0], [0.02, -0.78 * big, 0.03], [0.24 * big, -0.95 * big, 0.05]], (t) => (0.15 - 0.03 * Math.abs(t - 0.4)) * big, (t, _a, _p, out) => out.copy(Math.sin(t * 24) > 0 ? a : b), { sides: 8, rows: 14, rough: 0.05, seed: random.range(0, 20) });
}

/** A shirt that hangs by its sleeves. */
export function shirt(random: Random): THREE.BufferGeometry {
  const color = tone(random.pick(GAY));
  const plaid = (p: THREE.Vector3, out: THREE.Color): THREE.Color => out.copy(color).multiplyScalar(0.82 + 0.2 * Math.sign(Math.sin(p.x * 17)) + 0.16 * Math.sign(Math.sin(p.y * 17)));
  return join([
    bough([[0, -0.1, 0], [0, -0.7, 0.03], [0, -1.3, 0]], (t) => 0.42 + 0.05 * t, (_t, _a, p, out) => plaid(p, out), { sides: 12, rows: 9, rough: 0.12, flat: 0.5 }),
    ...[-1, 1].map((side) => bough([[side * 0.3, -0.16, 0], [side * 0.75, -0.05, 0], [side * 0.95, -0.6, 0.04]], () => 0.14, (_t, _a, p, out) => plaid(p, out), { sides: 8, rows: 9, rough: 0.12 })),
  ]);
}

/** Snow that has blown against the foot of something: one bank all around it. */
export const drift = (random: Random, halfX: number, halfZ: number, y: number, sides = 22): THREE.BufferGeometry => {
  const seed = random.range(0, 60);
  return skin(4, sides, (i, k, out) => {
    const a = (k / sides) * TAU;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const wave = fbm(cos * 1.7 + seed, 0, sin * 1.7, 3);
    const r = border(halfX, halfZ, cos, sin, 3.4) + ([-0.5, -0.05, 0.6, 1.25][i] as number) * (1 + 0.9 * wave);
    out.set(cos * r, y + ([0.5, 0.46, 0.24, -0.12][i] as number) * (1 + 1.3 * wave), sin * r);
  }, (_i, _k, _p, out) => out.copy(SNOW));
};
