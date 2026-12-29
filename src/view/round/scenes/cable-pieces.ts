import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import { useClimate } from '../../surface';
import { horn } from '../houses';
import { ice } from '../ice';
import { group, type PieceMaker } from '../pieces';
import { board, border, bough, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { icicles, snowCover, WINTER_PIECES } from '../winter-pieces';

/** What she stands on in round 8: cabins, seats and platforms of the cable car, wires, pinnacles, and the machines of the engine room. */

const SNOW = tone('#ffffff');
const IRON = tone('#5f6b78');
const DARK = tone('#3a424e');
const YELLOW = tone('#ffc21a');
const CREAM = tone('#fff0d2');
/** The world height below which clouds hide everything: pillars reach down to it. */
export const CLOUDS = -26;

const plain = (color: THREE.Color) => (_t: unknown, _a: unknown, _p: unknown, out: THREE.Color): THREE.Color => out.copy(color);
/** What is made here has no snow on it: things in a house, and stones that the wind has swept. */
export function bare<T>(make: () => T): T {
  useClimate({ clear: true });
  const made = make();
  useClimate({ clear: true, snow: true });
  return made;
}
const inside = (make: PieceMaker): PieceMaker => (solid, k) => bare(() => make(solid, k));
/** A bar of iron from one place to another. */
export const bar = (from: Vec, to: Vec, r: number, color = IRON): THREE.BufferGeometry => bough([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], () => r, (_t, _a, p, out) => mottled(out, color, p, 0.14, 1.2), { sides: 6, rows: 3, rough: 0 });
/** Bars that cross each other between two uprights. */
const lattice = (a: Vec, b: Vec, c: Vec, d: Vec, r: number, color: THREE.Color): THREE.BufferGeometry[] => [bar(a, d, r, color), bar(b, c, r, color)];

// ---------------------------------------------------------------------------------------- cabins

export interface CabinLook {
  halfX: number;
  halfZ: number;
  tall: number;
  color: string;
  /** Light behind its windows. */
  lit?: boolean;
  /** Old and forgotten: faded, with holes in its paint. */
  worn?: boolean;
  /** Windows along each side and in front. */
  panes?: readonly [side: number, front: number];
  /** Snow on its roof. */
  snow?: number;
  sign?: boolean;
}

/** A cabin of the cable car. Its origin is in the middle of its roof, on the snow. */
export function cabin({ halfX, halfZ, tall, color, lit = false, worn = false, panes = [3, 2], snow = 0.32, sign = false }: CabinLook, seed = 1): THREE.Group {
  const paint = tone(color);
  const shade = (out: THREE.Color, p: THREE.Vector3): THREE.Color => mottled(out, paint, p, worn ? 0.34 : 0.1, worn ? 0.8 : 1.4, seed);
  const at = new THREE.Vector3();
  const lacquer: THREE.BufferGeometry[] = [];
  const panel = (place: Vec, size: Vec, c?: THREE.Color): void => void lacquer.push(board(place, size, c ?? shade(new THREE.Color(), at.set(...place)), { bevel: 0.05 }));
  const [low, sill, head] = [-tall, -tall * 0.56, -snow - 0.52];
  const [x, z] = [halfX - 0.12, halfZ - 0.12];
  for (const side of [-1, 1]) {
    panel([side * x, (low + sill) / 2 + 0.1, 0], [0.22, sill - low - 0.2, z * 2]);
    panel([0, (low + sill) / 2 + 0.1, side * z], [x * 2, sill - low - 0.2, 0.22]);
    panel([side * x, head, 0], [0.24, 0.5, z * 2]);
    panel([0, head, side * z], [x * 2, 0.5, 0.24]);
    // A light band all around.
    panel([side * (x + 0.05), sill - 0.42, 0], [0.2, 0.24, z * 2 + 0.16], CREAM);
    panel([0, sill - 0.42, side * (z + 0.05)], [x * 2 + 0.16, 0.24, 0.2], CREAM);
  }
  const posts = (count: number, place: (t: number) => Vec): void => {
    for (let i = 0; i <= count; i++) panel(place((i / count) * 2 - 1), [0.26, head - sill, 0.26]);
  };
  for (const side of [-1, 1]) {
    posts(panes[0], (t) => [side * x, (sill + head) / 2, t * z]);
    posts(panes[1], (t) => [t * x, (sill + head) / 2, side * z]);
  }
  const root = group(part(join(lacquer), 'claw'));
  const glass = [-1, 1].flatMap((side) => [board([side * (x - 0.02), (sill + head) / 2, 0], [0.06, head - sill, z * 2 - 0.1], tone(lit ? '#ffcf7a' : '#4f749c'), { bevel: 0.01 }), board([0, (sill + head) / 2, side * (z - 0.02)], [x * 2 - 0.1, head - sill, 0.06], tone(lit ? '#ffcf7a' : '#4a6d94'), { bevel: 0.01 })]);
  root.add(part(join(glass), lit ? 'window' : 'glass'));
  // Roof, floor, bumpers.
  const iron = [board([0, -snow - 0.16, 0], [halfX * 2 + 0.24, 0.3, halfZ * 2 + 0.24], tone(worn ? '#8f8d8a' : '#d9dde4'), { bevel: 0.08 }), board([0, low + 0.1, 0], [halfX * 2 + 0.1, 0.34, halfZ * 2 + 0.1], DARK, { bevel: 0.06 })];
  for (const side of [-1, 1]) iron.push(bar([-halfX, low + 0.24, side * (halfZ + 0.14)], [halfX, low + 0.24, side * (halfZ + 0.14)], 0.12, DARK));
  root.add(part(join(iron), 'metal'));
  root.add(part(snowCover(halfX + 0.06, halfZ + 0.06, seed * 7.3, { thick: snow, square: 7, over: 0.2 }), 'snow'));
  if (sign) {
    const post = horn(0.62);
    post.position.set(0, (low + sill) / 2 + 0.15, halfZ + 0.12);
    root.add(post);
  }
  return root;
}

/** Layers of stone: each of them sticks out at its top, where snow stays, and falls back below. From 0 to 1. */
const layer = (deep: number): number => {
  const t = deep - Math.floor(deep);
  return t < 0.22 ? smooth(0, 0.22, t) : 1 - (t - 0.22) / 0.78;
};

/**
 * The face of a rock wall: from -halfX to halfX, from 0 down to -tall, and its relief towards +Z. `out`: how far it comes forward at its foot;
 * `before`: how far it stands in front of what is behind it, right below its edge.
 */
export function bluff(halfX: number, tall: number, o: { seed: number; relief: number; out?: number; before?: number; color: THREE.Color; edge?: number }): THREE.Mesh {
  const { seed, relief, out: far = 0, before = 0, color, edge = 0 } = o;
  const cols = Math.min(46, Math.round(halfX * 2.2) + 6);
  const rows = Math.min(84, Math.round(tall / 0.9) + 5);
  const face = (x: number, deep: number): number => {
    const ridges = 1 - Math.abs(fbm(x * 0.17 + seed, deep * 0.035, 0, 4) * 2.4);
    const at = deep / 7.4 + 1.6 * fbm(x * 0.045, 0.4, seed, 2) + seed;
    const steps = layer(at) * (0.35 + 1.3 * smooth(-0.12, 0.3, fbm(x * 0.13 + seed, Math.floor(at) * 2.7, 0, 2)));
    // Right at its upper edge it is as straight as what she stands on.
    return (relief * (0.6 * ridges + 0.5 * steps - 0.35) + 0.35 * fbm(x * 0.7, deep * 0.7, seed, 3)) * Math.min(1, edge + deep * 0.35) + before * smooth(0, 2.4, deep) + (far * deep) / tall - (Math.max(0, Math.abs(x) / halfX - 0.72) / 0.28) ** 2 * (relief + 1.6);
  };
  const wall = skin(rows, cols, (i, k, out) => {
    // The first row lies on the ground behind the edge.
    const [x, deep] = [lerp(halfX, -halfX, k / cols), tall * (Math.max(0, i - 1) / (rows - 2)) ** 1.15];
    out.set(x + Math.sign(x) * (deep / tall) * far * 0.8, -deep, i === 0 ? -0.6 : face(x, deep));
  }, (_i, _k, p, out) => {
    // Edges are light, and below each layer it is dark.
    const bend = face(p.x, -p.y) * 4 - face(p.x - 0.9, -p.y) - face(p.x + 0.9, -p.y) - face(p.x, 1.2 - p.y) - face(p.x, -p.y - 1.2);
    mottled(out, color, p, 0.3, 0.35, seed).multiplyScalar(Math.min(1.4, Math.max(0.4, 0.95 + bend * 0.5)));
  }, true);
  return part(wall, 'rock');
}

/** What it hangs from: two arms at its sides, so that one can run between them, and wheels on the cable above. */
export function hanger(halfX: number, high: number, long: number, lead = 0): THREE.Mesh {
  const iron: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) iron.push(bough([[side * (halfX - 0.1), -0.7, 0], [side * (halfX + 0.16), high * 0.34, 0], [side * halfX * 0.74, high * 0.76, 0], [side * 0.18, high - 0.3, 0]], () => 0.085, (_t, _a, p, out) => mottled(out, IRON, p, 0.12, 1), { sides: 7, rows: 14, rough: 0 }));
  iron.push(board([0, high - 0.24, 0], [0.42, 0.5, long], tone('#e2a81a'), { bevel: 0.08, tilt: lead }));
  for (let i = 0; i < 4; i++) {
    const z = lerp(-long / 2 + 0.24, long / 2 - 0.24, i / 3);
    iron.push(turned([0, 0, 0], [[-0.09, 0.05], [-0.08, 0.3], [0, 0.22], [0.08, 0.3], [0.09, 0.05]], plain(IRON), { sides: 12 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).translate(0, high + 0.12 - z * Math.tan(lead), z));
  }
  return part(join(iron), 'metal');
}

/** So high above the roof of the old cabin, and above the seats, the cable runs. */
export const ROPE = { car: 6.4, chair: 5.2 } as const;
/** World height of the cable at a way position. */
export type RopeAt = (s: number) => number;

/** The old red cabin itself. */
const cablecar: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const lead = Math.atan2(solid.call?.y ?? 0, solid.call?.s ?? 1);
  const g = group(cabin({ halfX, halfZ: halfS, tall: 5.4, color: '#c9281f', panes: [4, 3], snow: 0.28, sign: true, lit: true }, 3), hanger(halfX, ROPE.car, 3.4, lead));
  // Lamps at both ends, and skis in a rack.
  const lamps = [-1, 1].flatMap((side) => [-1, 1].map((end) => turned([0, 0, 0], [[-0.05, 0.02], [0, 0.26], [0.16, 0.24], [0.2, 0.02]], plain(tone('#ffe9b0')), { sides: 12 }).applyMatrix4(new THREE.Matrix4().makeRotationX((end * Math.PI) / 2)).translate(side * 2.4, -4.3, end * (halfS + 0.08))));
  g.add(part(join(lamps), 'window'));
  return g;
};

/** The railing in front, so that nobody runs over the edge. */
const rail: PieceMaker = ({ halfX }) => group(part(join([bar([-halfX, -0.06, 0], [halfX, -0.06, 0], 0.075, YELLOW), bar([-halfX, -0.5, 0], [halfX, -0.5, 0], 0.05, YELLOW), ...[-1, -0.34, 0.34, 1].map((t) => bar([halfX * t, -1.1, 0], [halfX * t, -0.04, 0], 0.07, YELLOW))]), 'claw'));

const COLORS = ['#d3352a', '#e8a21c', '#2f7fc4', '#3f9a5a'] as const;

const gondola = (rope: RopeAt): PieceMaker => (solid) => group(cabin({ halfX: solid.halfX, halfZ: solid.halfS, tall: 4.4, color: COLORS[solid.id % COLORS.length] as string, panes: [2, 2] }, solid.id), hanger(solid.halfX, rope(solid.s) - solid.top, 2.2));

/** Cabins that have been put away: they wait in the yard for the summer. */
const oldcabin: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const tall = Math.min(-k.below + 0.3, 6);
  const g = group(cabin({ halfX, halfZ: halfS, tall, color: random.pick(['#c9503a', '#d99a2e', '#4f86ad', '#6b9a6a']), worn: true, panes: [3, 2], snow: 0.44 }, solid.id));
  const drifts = [-1, 1].flatMap((side) => [cushion(1.1, halfS * 0.8, random, SNOW, { x: side * (halfX + 0.4), y: -tall + 0.25, thick: random.range(0.5, 1.1) }), cushion(halfX * 0.8, 0.9, random, SNOW, { z: side * (halfS + 0.3), y: -tall + 0.25, thick: random.range(0.4, 0.8) })]);
  g.add(part(join(drifts), 'snow'));
  const hang = icicles(random, 12, 1.1, (t) => [lerp(-halfX, halfX, t), -0.5, halfS + 0.14]);
  if (hang) g.add(ice(hang));
  return g;
};

/** The cabin through which she runs: its floor, its sides and its roof are separate. */
const opencabin: PieceMaker = ({ halfX, halfS }) => {
  const planks = Array.from({ length: 8 }, (_, i) => board([-halfX + ((i + 0.5) * halfX * 2) / 8, -0.07, 0], [(halfX * 2) / 8 - 0.03, 0.14, halfS * 2 - 0.1], mottled(new THREE.Color(), tone('#b98a5c'), new THREE.Vector3(i * 3, 0, 1), 0.16), { shift: i * 1.7 }));
  return group(part(join(planks), 'wood'), part(join([board([0, -0.34, 0], [halfX * 2 + 0.16, 0.36, halfS * 2 + 0.1], tone('#c9281f'), { bevel: 0.08 }), board([0, -0.6, 0], [halfX * 1.6, 0.3, halfS * 1.7], DARK, { bevel: 0.05 })]), 'claw'));
};
const cabinwall: PieceMaker = ({ halfS, top, bottom }) => {
  const tall = top - bottom;
  const red = tone('#c9281f');
  const boards = [board([0, -tall * 0.8, 0], [0.3, tall * 0.4, halfS * 2], red, { bevel: 0.05 }), board([0, -tall * 0.62, 0], [0.38, 0.18, halfS * 2], CREAM, { bevel: 0.04 }), board([0, -0.3, 0], [0.3, 0.6, halfS * 2], red, { bevel: 0.05 })];
  for (let i = 0; i <= 4; i++) boards.push(board([0, -tall * 0.36, lerp(-halfS + 0.13, halfS - 0.13, i / 4)], [0.3, tall * 0.56, 0.26], red, { bevel: 0.05 }));
  return group(part(join(boards), 'claw'));
};
const cabinroof = (rope: RopeAt): PieceMaker => ({ halfX, halfS, id, s, top }) => group(part(board([0, -0.36, 0], [halfX * 2 + 0.3, 0.3, halfS * 2 + 0.3], tone('#d9dde4'), { bevel: 0.08 }), 'metal'), part(snowCover(halfX + 0.06, halfS + 0.06, id, { thick: 0.3, square: 7, over: 0.2 }), 'snow'), hanger(halfX, rope(s) - top, 2.4));

/** A bench of the chair lift. It hangs from a bow, so that she can jump through. */
const chair: PieceMaker = (solid) => {
  const { halfX, halfS, id } = solid;
  const slats = Array.from({ length: 7 }, (_, i) => board([0, -0.06, lerp(-halfS + 0.3, halfS - 0.3, i / 6)], [halfX * 2 - 0.2, 0.12, (halfS * 2) / 7 - 0.08], mottled(new THREE.Color(), tone('#c08a52'), new THREE.Vector3(i * 2.3, id, 0), 0.18), { shift: i * 2.1 }));
  const iron: THREE.BufferGeometry[] = [];
  const paint = tone(COLORS[id % COLORS.length] as string);
  for (const side of [-1, 1]) {
    iron.push(bar([side * (halfX - 0.2), -0.2, halfS], [side * (halfX - 0.2), -0.2, -halfS], 0.09, paint));
    iron.push(bough([[side * (halfX - 0.1), -0.2, 0], [side * (halfX + 0.12), 1.4, 0], [side * halfX * 0.9, 3, 0], [side * 0.3, 3.7, 0]], () => 0.085, plain(paint), { sides: 7, rows: 13, rough: 0 }));
  }
  iron.push(bar([0, 3.6, 0], [0, ROPE.chair - 0.1, 0], 0.1, paint), board([0, ROPE.chair, 0], [0.24, 0.3, 0.8], DARK, { bevel: 0.05 }));
  return group(part(join([...slats, ...iron, cushion(halfX * 0.6, halfS * 0.4, new Random(`chair${id}`), SNOW, { x: halfX * 0.2, z: halfS * 0.3, y: -0.01, thick: 0.09 })]), 'claw'));
};

// ------------------------------------------------------------------------------ what stands there

/** A mast of iron bars with four legs that spread downwards. `top` below 0. */
function mast(halfX: number, halfZ: number, top: number, tall: number, color: THREE.Color, spread = 0.045): THREE.BufferGeometry[] {
  const iron: THREE.BufferGeometry[] = [];
  const corner = (sx: number, sz: number, y: number): Vec => [sx * (halfX + (top - y) * spread), y, sz * (halfZ + (top - y) * spread)];
  const step = 3.4;
  const count = Math.max(1, Math.round(tall / step));
  for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) iron.push(bar(corner(sx, sz, top), corner(sx, sz, top - tall), 0.16, color));
  for (let i = 0; i < count; i++) {
    const [a, b] = [top - (tall * i) / count, top - (tall * (i + 1)) / count];
    for (const [[ax, az], [bx, bz]] of [[[-1, 1], [1, 1]], [[-1, -1], [1, -1]], [[-1, -1], [-1, 1]], [[1, -1], [1, 1]]] as const) {
      iron.push(...lattice(corner(ax, az, a), corner(bx, bz, a), corner(ax, az, b), corner(bx, bz, b), 0.07, color), bar(corner(ax, az, b), corner(bx, bz, b), 0.09, color));
    }
  }
  return iron;
}

/** A platform at the side of a pylon: boards with a yellow edge on a mast. */
const gantry: PieceMaker = (solid, k) => {
  const { halfX, halfS, top } = solid;
  const { random } = k;
  const count = Math.round((halfS * 2) / 0.7);
  const boards = Array.from({ length: count }, (_, i) => board([random.range(-0.04, 0.04), -0.08, -halfS + ((i + 0.5) * halfS * 2) / count], [halfX * 2, 0.16, (halfS * 2) / count - 0.05], mottled(new THREE.Color(), tone('#b08a62'), new THREE.Vector3(i * 1.9, solid.id, 0), 0.2), { shift: i * 1.7 }));
  const marks = Math.round(halfX * 2.2);
  const edge = [-1, 1].flatMap((side) => Array.from({ length: marks }, (_, i) => board([-halfX + ((i + 0.5) * halfX * 2) / marks, -0.24, side * (halfS + 0.05)], [(halfX * 2) / marks, 0.34, 0.12], i % 2 ? DARK : YELLOW, { bevel: 0.02 })));
  const deep = Math.min(Math.max(1, -k.below > 40 ? top - CLOUDS + 4 : -k.below), 120);
  const legs = mast(halfX * 0.5, halfS * 0.42, -0.4, deep, tone('#5f7a74'));
  const g = group(part(join(boards), 'wood'), part(join(edge), 'claw'), part(join(legs), 'metal'), part(cushion(halfX * 0.72, halfS * 0.6, random, SNOW, { y: -0.02, thick: 0.1, square: 4 }), 'snow'));
  const hang = icicles(random, Math.round(halfX * 3), 0.9, (t) => [lerp(-halfX, halfX, t), -0.42, halfS]);
  if (hang) g.add(ice(hang));
  return g;
};

/** A mast to be climbed, with a ladder at the side from which one comes. */
const pylon: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, -k.below + 0.3);
  const iron = mast(halfX - 0.2, halfS - 0.2, -0.3, tall, tone('#a8443a'), 0);
  const ladder: THREE.BufferGeometry[] = [-1, 1].map((side) => bar([side * 0.62, -tall, halfS + 0.06], [side * 0.62, 0.7, halfS + 0.06], 0.07, YELLOW));
  for (let y = -tall + 0.4; y < 0; y += 0.52) ladder.push(bar([-0.62, y, halfS + 0.06], [0.62, y, halfS + 0.06], 0.05, YELLOW));
  const deck = part(board([0, -0.16, 0], [halfX * 2, 0.3, halfS * 2], tone('#8f7a66'), { bevel: 0.05 }), 'wood');
  return group(part(join(iron), 'metal'), part(join(ladder), 'claw'), deck, part(cushion(halfX * 0.8, halfS * 0.7, k.random, SNOW, { y: -0.03, thick: 0.1 }), 'snow'));
};

/** Points of something that hangs between two places. */
const hangs = ({ halfS, aside, sag, riseS }: Solid) => (t: number, drop = 0): Vec => [(aside / 2) * t, riseS * halfS * t - sag * (1 - t * t) - drop, -halfS * t];

/** Two wires beside each other, with frost on them. */
const wire: PieceMaker = (solid, k) => {
  const at = hangs(solid);
  const steps = Array.from({ length: 9 }, (_, i) => i / 4 - 1);
  const iron = [-0.16, 0.16].map((x) => bough(steps.map((t): Vec => [at(t)[0] + x, at(t, 0.08)[1], at(t)[2]]), () => 0.07, (t, _a, _p, out) => out.copy(IRON).multiplyScalar(0.8 + 0.25 * Math.sin(t * 700)), { sides: 7, rows: 44, rough: 0 }));
  for (let t = -0.94; t < 0.95; t += 2.2 / solid.halfS) iron.push(board(at(t, 0.1), [0.52, 0.09, 0.2], DARK, { bevel: 0.02 }));
  const g = group(part(join(iron), 'metal'));
  const frost: THREE.BufferGeometry[] = [];
  for (let t = -0.95; t < 0.95; t += k.random.range(0.7, 1.7) / solid.halfS) frost.push(cushion(0.24, k.random.range(0.24, 0.5), k.random, SNOW, { x: at(t)[0], z: at(t)[2], y: at(t, 0.03)[1], thick: 0.07 }));
  g.add(part(join(frost), 'snow'));
  const hang = icicles(k.random, Math.round(solid.halfS), 0.6, (t) => at(t * 1.9 - 0.95, 0.12));
  if (hang) g.add(ice(hang));
  return g;
};

/** A chain in the rock, as on a path for climbers. */
const chain: PieceMaker = (solid, k) => {
  const at = hangs(solid);
  const links: THREE.BufferGeometry[] = [];
  const count = Math.round(solid.halfS * 2.9);
  const m = new THREE.Matrix4();
  for (let i = 0; i < count; i++) {
    const t = ((i + 0.5) / count) * 2 - 1;
    const [x, y, z] = at(t, 0.12);
    const ring = new THREE.TorusGeometry(0.2, 0.065, 6, 12).toNonIndexed();
    const color = new Float32Array(ring.getAttribute('position').count * 3);
    for (let n = 0; n < color.length; n += 3) color.set(IRON.clone().multiplyScalar(0.85 + 0.3 * (i % 2)).toArray(), n);
    ring.setAttribute('color', new THREE.BufferAttribute(color, 3));
    ring.applyMatrix4(m.makeScale(1, 1.5, 1)).applyMatrix4(m.makeRotationX(Math.PI / 2)).applyMatrix4(m.makeRotationZ(i % 2 ? 1.57 : 0)).applyMatrix4(m.makeRotationX(Math.atan2(at(t + 0.02)[1] - at(t - 0.02)[1], 0.04 * solid.halfS))).translate(x, y, z);
    links.push(ring);
  }
  const g = group(part(join(links), 'metal'));
  const pads: THREE.BufferGeometry[] = [];
  for (let t = -0.95; t < 0.95; t += k.random.range(0.9, 2) / solid.halfS) pads.push(cushion(0.17, k.random.range(0.24, 0.5), k.random, SNOW, { x: at(t)[0], z: at(t)[2], y: at(t)[1] - 0.02, thick: 0.1 }));
  g.add(part(join(pads), 'snow'));
  return g;
};

/** A pinnacle of rock that rises out of the clouds: wide below, just wide enough at its top. */
const needle: PieceMaker = (solid, k) => {
  const { halfX, halfS, top, id } = solid;
  const { random, season } = k;
  const tall = Math.min(Math.max(14, top - CLOUDS + 6), 150);
  const seed = random.range(0, 60);
  const base = tone(season.rock);
  const rows = Math.min(44, Math.round(tall / 2) + 8);
  const sides = 26;
  const reach = (a: number, deep: number): number => {
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const at = deep / 5.2 + 0.7 * fbm(cos * 0.9, seed, sin * 0.9, 2) + seed;
    const ledges = 1.1 * layer(at) * smooth(-0.2, 0.25, fbm(cos * 1.3 + seed, Math.floor(at) * 2.3, sin * 1.3, 2)) + 0.9 * fbm(cos * 1.4 + seed, deep * 0.16, sin * 1.4, 3) - 0.3;
    return border(halfX * 0.98, halfS * 0.98, cos, sin, 3.4) + deep * 0.1 + Math.min(1, deep * 0.5) * (0.3 + ledges);
  };
  const rock = skin(rows, sides, (i, n, out) => {
    const a = (n / sides) * Math.PI * 2;
    const deep = tall * (i / (rows - 1)) ** 1.5;
    out.set(Math.cos(a) * reach(a, deep), -0.35 - deep, Math.sin(a) * reach(a, deep));
  }, (_i, _n, p, out) => mottled(out, base, p, 0.3, 0.4, seed).multiplyScalar(Math.max(0.55, 1 + p.y * 0.004)));
  const g = group(part(rock, 'rock'), part(snowCover(halfX + 0.05, halfS + 0.05, id * 3.7, { thick: 0.55, square: 3.4 }), 'snow'));
  const hang = icicles(random, 7, 1.3, (t) => [lerp(-halfX, halfX, t) * 0.8, -0.5, halfS * 0.94]);
  if (hang) g.add(ice(hang));
  return g;
};

/** A wall of rock to be climbed, with veins of ice. */
const cliff: PieceMaker = (solid, k) => {
  const { halfX, halfS, id } = solid;
  const tall = Math.max(solid.top - solid.bottom, -k.below + 0.6);
  const face = bluff(halfX + 2.6, tall, { seed: id * 1.7, relief: 0.55, color: tone(k.season.rock) });
  face.position.z = halfS - 0.12;
  const veins: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(halfX / 1.7); i++) {
    const x = k.random.range(-1, 1) * halfX;
    const [from, to] = [k.random.range(0, tall * 0.4), k.random.range(tall * 0.55, tall)];
    const r = k.random.range(0.22, 0.5);
    veins.push(bough([0, 0.35, 0.7, 1].map((t): Vec => [x + 0.5 * Math.sin(t * 5 + i), -lerp(from, to, t), halfS - 0.06 + 0.1 * t]), (t) => r * (0.5 + 0.7 * Math.sin(Math.PI * Math.min(1, t + 0.15))), (t, _a, _p, out) => out.setRGB(t < 0.1 ? 0.8 : 0.25, 1, 0.55), { sides: 8, rows: 16, rough: 0.2, seed: i }));
  }
  const g = group(face, part(snowCover(halfX + 0.2, halfS + 0.1, id, { thick: 0.7, square: 8, over: 0.12 }), 'snow'));
  if (veins.length > 0) g.add(ice(join(veins)));
  const hang = icicles(k.random, Math.round(halfX * 2.6), 2, (t) => [lerp(-halfX, halfX, t), -0.5, halfS + 0.02]);
  if (hang) g.add(ice(hang));
  return g;
};

/** A drum of cable that nobody needs now. */
const spool: PieceMaker = ({ halfX, halfS }, k) => {
  const r = Math.min(-k.below / 2 + 0.05, halfS * 0.98);
  const wood = tone('#b08a5e');
  const flanges = [-1, 1].flatMap((side) => [disc([side * halfX, -r, 0], [side, 0, 0], r, mottled(new THREE.Color(), wood, new THREE.Vector3(side, 0, 0), 0.1), tone('#7c5a3a'), 22), turned([0, 0, 0], [[-0.14, r * 0.98], [0.14, r * 0.98]], (_i, _a, p, out) => mottled(out, wood, p, 0.2), { sides: 22 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).translate(side * (halfX - 0.14), -r, 0)]);
  const coil = turned([0, 0, 0], Array.from({ length: 23 }, (_, i): [number, number] => [lerp(-halfX + 0.28, halfX - 0.28, i / 22), r * (i % 2 ? 0.9 : 0.83)]), (i, _a, _p, out) => out.copy(IRON).multiplyScalar(i % 2 ? 1.05 : 0.6), { sides: 22 }).applyMatrix4(new THREE.Matrix4().makeRotationZ(Math.PI / 2)).translate(0, -r, 0);
  return group(part(join(flanges), 'wood'), part(coil, 'metal'), part(cushion(halfX * 0.94, r * 0.62, k.random, SNOW, { y: -0.06, thick: 0.16, square: 5, lift: (_x, z) => -(z * z) / (r * 2.4) }), 'snow'));
};

/** One board of the hanging bridge. */
const plankOf: PieceMaker = ({ halfX, halfS, id }, k) => {
  const boards = Array.from({ length: 4 }, (_, i) => board([k.random.range(-0.12, 0.12), -0.08, lerp(-halfS, halfS, (i + 0.5) / 4)], [halfX * 2, 0.15, (halfS * 2) / 4 - 0.09], mottled(new THREE.Color(), tone('#a5825c'), new THREE.Vector3(i * 2.7, id, 0), 0.24), { shift: id + i * 1.3, turn: k.random.range(-0.025, 0.025) }));
  for (const side of [-1, 1]) boards.push(board([side * halfX * 0.72, -0.22, 0], [0.16, 0.14, halfS * 2 + 0.16], tone('#6f5038')));
  return group(part(join(boards), 'wood'));
};

// ---------------------------------------------------------------------------------- the machines

/** Slats of a belt: the scenery moves them (`slats`). */
const drivebelt: PieceMaker = ({ halfX, halfS, belt }) => {
  const g = group(part(join([board([0, -0.24, 0], [halfX * 2 - 0.1, 0.3, halfS * 2], tone('#3f4650'), { bevel: 0.06 }), ...[-1, 1].map((side) => board([side * (halfX - 0.04), -0.1, 0], [0.18, 0.36, halfS * 2 + 0.3], tone('#7f8b98'), { bevel: 0.05 }))]), 'cloth'));
  // Arrows show which way it runs. They follow each other at a distance of 1, as `update` of the round moves them on by that.
  const arrows = Array.from({ length: Math.round(halfS * 2) - 1 }, (_, i) => [-1, 1].map((side) => board([side * halfX * 0.3, -0.045, 0], [halfX * 0.72, 0.09, 0.26], YELLOW, { bevel: 0.03 }).rotateY(side * Math.sign(belt?.s ?? 1) * -0.5).translate(0, 0, halfS - 1 - i))).flat();
  const slats = part(join(arrows), 'claw');
  slats.name = 'slats';
  g.add(slats);
  // A little higher than the floor around it.
  return group(g.translateY(0.06));
};

/** A counterweight of the cable car. */
const weight: PieceMaker = ({ halfX, halfS, top, bottom }) => {
  const tall = top - bottom;
  const iron = tone('#4f5a68');
  const blocks = [0, 1, 2].map((i) => board([0, -tall * ((i + 0.5) / 3), 0], [halfX * 2 - i * 0.3, tall / 3 - 0.08, halfS * 2 - i * 0.3], mottled(new THREE.Color(), iron, new THREE.Vector3(i, 0, 0), 0.12), { bevel: 0.12 }));
  const marks = Array.from({ length: 9 }, (_, i) => board([lerp(-halfX + 0.4, halfX - 0.4, i / 8), -tall / 6, halfS + 0.03], [halfX / 5.2, 0.42, 0.06], i % 2 ? DARK : YELLOW, { bevel: 0.02 }));
  const chains = [-1, 1].flatMap((side) => [bar([side * (halfX - 0.5), -0.2, 0], [side * (halfX - 0.5), 14, 0], 0.09, IRON)]);
  return group(part(join([...blocks, ...chains]), 'metal'), part(join(marks), 'claw'));
};

/** A boiler that lies on its side. */
const boiler: PieceMaker = ({ halfX, halfS }, k) => {
  const r = halfX * 1.02;
  const copper = tone('#c47a4a');
  const drum = turned([0, 0, 0], [[-halfS, 0.02], [-halfS * 0.98, r * 0.6], [-halfS * 0.9, r * 0.94], [-halfS * 0.84, r], [halfS * 0.84, r], [halfS * 0.9, r * 0.94], [halfS * 0.98, r * 0.6], [halfS, 0.02]], (_i, _a, p, out) => mottled(out, copper, p, 0.16, 1.1), { sides: 26 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).translate(0, -r, 0);
  const bands = [-0.7, -0.25, 0.2, 0.66].map((t) => turned([0, 0, 0], [[-0.12, r * 0.98], [-0.1, r * 1.04], [0.1, r * 1.04], [0.12, r * 0.98]], plain(DARK), { sides: 26 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2)).translate(0, -r, t * halfS));
  const feet = [-0.6, 0.6].map((t) => board([0, k.below / 2 - r * 0.6, t * halfS], [halfX * 1.5, -k.below - r, 0.7], tone('#8c4a3a')));
  const gauge = [disc([r * 0.7, -r * 0.5, halfS * 0.4], [0.8, 0.5, 0.2], 0.42, CREAM, CREAM, 16)];
  return group(part(join([drum, ...bands]), 'metal'), part(join(feet), 'rock'), part(join(gauge), 'skin'));
};

export const cablePieces = (rope: RopeAt): Readonly<Record<string, PieceMaker>> => ({
  ...WINTER_PIECES,
  cablecar,
  rail,
  gondola: gondola(rope),
  oldcabin,
  opencabin,
  cabinwall,
  cabinroof: cabinroof(rope),
  chair,
  gantry,
  pylon,
  wire,
  chain,
  needle,
  spool,
  board: plankOf,
  drivebelt: inside(drivebelt),
  weight: inside(weight),
  boiler: inside(boiler),
  treetop: WINTER_PIECES.bough as PieceMaker,
  cliff,
  slide: () => group(),
});

/** Iron and paint, for everything else that belongs to the cable car. */
export const METALS = { IRON, DARK, YELLOW, CREAM } as const;
