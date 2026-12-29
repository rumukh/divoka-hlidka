import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Point, Tone } from '../../mesher';
import { useClimate } from '../../surface';
import { boulder, mottled, part, tone } from '../shapes';
import { type Bulb, GAY, garland, WARM } from './eve-lights';
import { type Bench, box, CREAM, each, mix, nth } from './lodge-kit';

/** What the things of Christmas Eve have in common: soft snow, walls of timber and plaster, lit windows, and lights that belong to a thing. */

/** Something on which no snow lies: water, glass, what is below a roof. */
export function bare<T>(make: () => T): T {
  useClimate({ clear: true });
  const made = make();
  useClimate({ clear: true, snow: true });
  return made;
}

/** A light of a thing, in the space of that thing. */
export interface Shine {
  at: Point;
  color: string;
  size?: number;
}
/** The lights of a piece. Those of pieces that stand still are drawn all together, the others move with it. */
export function shines<T extends THREE.Object3D>(root: T, list: readonly Shine[]): T {
  root.userData.shines = [...((root.userData.shines as Shine[] | undefined) ?? []), ...list];
  return root;
}
export const bulbsOf = (root: THREE.Object3D): Bulb[] => ((root.userData.shines as Shine[] | undefined) ?? []).map(({ at, color, size }) => ({ at: new THREE.Vector3(...at), color, ...(size ? { size } : {}) }));

/** A flame or a lamp, a little larger than a bulb. */
export const flame = (x: number, y: number, z: number, size = 2.2, color = WARM): Shine => ({ at: [x, y, z], color, size });

const [SNOW, SHADE] = [tone('#eef3ff'), tone('#a9bbe2')];

export interface SnowOptions {
  /** How much wider it is at its foot, and how round its corners are. */
  flare?: number;
  square?: number;
  rough?: number;
  seed?: number;
  /** Rise of the upper side along the way and to the right. */
  riseS?: number;
  riseX?: number;
  color?: string;
}

/** A block of packed snow whose upper side is level at y = 0 (or leans); soft edges, and wider below. */
export function snowBlock(halfX: number, halfS: number, tall: number, o: SnowOptions = {}): THREE.Mesh[] {
  const { flare = 0.1, square = 5, rough = 0.05, seed = 1, riseS = 0, riseX = 0, color } = o;
  const white = color ? tone(color) : SNOW;
  const [wall, cap] = boulder(
    halfX,
    halfS,
    tall,
    (deep, place, out) => mottled(out, white, place, 0.06, 0.5, seed).lerp(SHADE, Math.min(0.5, 0.1 + deep * 0.05)),
    (place, out) => mottled(out, white, place, 0.05, 0.5, seed),
    { square, rough, bulge: 0.05, edge: 0.42, seed, riseS, riseX, sides: Math.max(28, Math.round((halfX + halfS) * 5)) },
  );
  // It grows by the same width on all sides, however long it is.
  const wide = flare * Math.min(halfX, halfS);
  for (const p of [wall, cap].map((shape) => shape.getAttribute('position'))) for (let i = 0; i < p.count; i++) {
    const k = wide * Math.min(1, Math.max(0, -p.getY(i) / tall)) ** 0.8;
    p.setX(i, p.getX(i) * (1 + k / halfX));
    p.setZ(i, p.getZ(i) * (1 + k / halfS));
  }
  return [part(wall, 'snowcap'), part(cap, 'snowcap')];
}

/** A soft heap of snow that runs out into the ground, `rx` by `rz` wide and `tall` high. */
export function mound(rx: number, rz: number, tall: number, seed = 1, sides = Math.max(20, Math.round((rx + rz) * 3))): THREE.Mesh {
  const rings = 11;
  const [position, color, index]: [number[], number[], number[]] = [[], [], []];
  const tint = new THREE.Color();
  for (let j = 0; j <= rings; j++) for (let i = 0; i <= sides; i++) {
    const a = ((i % sides) / sides) * Math.PI * 2;
    const out = j / rings;
    const wave = 1 + 0.4 * fbm(Math.cos(a) * 1.2 + seed * 3, Math.sin(a) * 1.2, seed, 2);
    const [x, z] = [Math.cos(a) * rx * out * wave, Math.sin(a) * rz * out * wave];
    const lumps = 1 + 0.45 * fbm(x * 0.35 + seed * 5, seed, z * 0.35, 3);
    const high = (0.5 + 0.5 * Math.cos(out * Math.PI)) ** 0.85;
    position.push(x, tall * high * lumps - 0.25 * out * out, z);
    tint.copy(SNOW).lerp(SHADE, 0.05 + 0.25 * out * out);
    color.push(tint.r, tint.g, tint.b);
    if (j < rings && i < sides) {
      const k = j * (sides + 1) + i;
      index.push(k, k + 1, k + sides + 1, k + 1, k + sides + 2, k + sides + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return part(g, 'snowcap');
}

/** A blanket of snow over a slanting board: from its lower to its upper edge, thick and with a soft rim. Coordinates of its four corners. */
export function snowSheet(corners: readonly [Point, Point, Point, Point], thick = 0.5, seed = 1): THREE.Mesh {
  const [a, b, c, d] = corners.map((p) => new THREE.Vector3(...p)) as [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3];
  const long = Math.max(4, Math.round(a.distanceTo(b) / 1.1));
  const high = Math.max(3, Math.round(b.distanceTo(c) / 1.1));
  const n = new THREE.Vector3().subVectors(b, a).cross(new THREE.Vector3().subVectors(d, a)).normalize();
  const position: number[] = [];
  const color: number[] = [];
  const index: number[] = [];
  const [p, q, tint] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Color()];
  const rows = high + 2;
  const cols = long + 2;
  for (let j = 0; j <= rows; j++) for (let i = 0; i <= cols; i++) {
    // One more row all around goes down over the edge.
    const [u, v] = [Math.min(1, Math.max(0, (i - 1) / long)), Math.min(1, Math.max(0, (j - 1) / high))];
    const rim = i === 0 || i === cols || j === 0 || j === rows;
    p.lerpVectors(a, b, u);
    q.lerpVectors(d, c, u);
    p.lerp(q, v);
    const edge = Math.min(u * long, (1 - u) * long, v * high, (1 - v) * high);
    const lift = rim ? -thick * 0.35 : thick * (0.62 + 0.38 * Math.min(1, edge)) + 0.12 * fbm(p.x * 0.5 + seed, p.y * 0.4, p.z * 0.5, 2) * Math.min(1, edge);
    if (rim) {
      const out = new THREE.Vector3().addScaledVector(new THREE.Vector3().subVectors(b, a).normalize(), i === 0 ? -0.1 : i === cols ? 0.1 : 0).addScaledVector(new THREE.Vector3().subVectors(d, a).normalize(), j === 0 ? -0.16 : 0);
      p.add(out);
    }
    p.addScaledVector(n, lift);
    position.push(p.x, p.y, p.z);
    tint.copy(SNOW).lerp(SHADE, rim ? 0.5 : 0.04 + 0.1 * fbm(p.x * 0.3, seed, p.z * 0.3, 2));
    color.push(tint.r, tint.g, tint.b);
    if (i < cols && j < rows) {
      const k = j * (cols + 1) + i;
      index.push(k, k + 1, k + cols + 1, k + 1, k + cols + 2, k + cols + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return part(g, 'snowcap');
}

/** A bow of ribbon that lies in the plane of X and Y with its knot at a place; `size` = half its width. */
export function bow(bench: Bench, [x, y, z]: Point, size: number, color: Tone, lie = 0): void {
  const m = bench('cloth');
  const at = (u: number, v: number, w: number): Point => [x + u * size, y + (v * Math.cos(lie) + w * Math.sin(lie)) * size, z + (w * Math.cos(lie) - v * Math.sin(lie)) * size];
  for (const s of [-1, 1]) {
    m.tube(each(13).map((i): Point => {
      const a = (i / 12) * Math.PI * 2;
      return at(s * (0.52 - 0.5 * Math.cos(a)), 0.16 * (1 - Math.cos(a)) * 0.5 + 0.3 * Math.sin(a) * (0.5 - 0.3 * Math.cos(a)), 0.1 * Math.sin(a * 0.5));
    }), 0.1 * size, 7, color);
    m.tube([at(0, 0, 0.04), at(s * 0.22, -0.3, 0.1), at(s * 0.34, -0.62, 0.06), at(s * 0.5, -0.86, 0.1)], (t) => 0.1 * size * (1 - 0.3 * t), 6, color);
  }
  m.ball(x, y, z + 0.05 * size, 0.15 * size, color, 9, 7);
}

export const TIMBER = [tone('#5a3a26'), tone('#6e4930'), tone('#472c1c'), tone('#80583a')] as const;
export const PLASTER = [tone('#d8a868'), tone('#c4685a'), tone('#8fb4a4'), tone('#a9a0cc'), tone('#e2c694')] as const;
const PANE = [tone('#ffb24a'), tone('#ff9e38'), tone('#ffc468')] as const;

/** A window with warm light behind it, seen from +Z; (x, y) is the middle of its sill. */
export function lit(bench: Bench, x: number, y: number, z: number, wide = 1.3, tall = 1.8, kind = 0): void {
  bench('window').quad([[x - wide / 2, y, z + 0.06], [x + wide / 2, y, z + 0.06], [x + wide / 2, y + tall, z + 0.06], [x - wide / 2, y + tall, z + 0.06]], nth(PANE as readonly Tone[], kind), [1, 1, 0.75, 0.75]);
  const wood = bench('wood');
  for (const s of [-1, 1]) box(wood, x + (s * wide) / 2, y - 0.1, y + tall + 0.1, z + 0.1, 0.16, 0.2, CREAM[2] as Tone, 0.03);
  box(wood, x, y - 0.26, y - 0.08, z + 0.2, wide + 0.5, 0.5, CREAM[2] as Tone, 0.04);
  box(wood, x, y + tall, y + tall + 0.2, z + 0.12, wide + 0.4, 0.3, CREAM[2] as Tone, 0.04);
  box(wood, x, y, y + tall, z + 0.1, 0.09, 0.1, CREAM[2] as Tone, 0.02);
  box(wood, x, y + tall * 0.58, y + tall * 0.58 + 0.09, z + 0.1, wide, 0.1, CREAM[2] as Tone, 0.02);
}

/** A wall of timber and plaster that looks to +Z: from x0 to x1 and from `low` to `top`, with windows. */
export function timbered(bench: Bench, x0: number, x1: number, low: number, top: number, z: number, o: { tint?: Tone; storey?: number; windows?: boolean; seed?: number } = {}): void {
  const { tint = PLASTER[0], storey = 4.4, windows = true, seed = 0 } = o;
  const wood = bench('wood');
  bench('plaster').quad([[x0, low, z], [x1, low, z], [x1, top, z], [x0, top, z]], tint, [0.85, 0.85, 1, 1]);
  const floors = Math.max(1, Math.round((top - low) / storey));
  const bays = Math.max(1, Math.round((x1 - x0) / 3));
  const at = (i: number): number => mix(x0 + 0.2, x1 - 0.2, i / bays);
  for (const i of each(bays + 1)) box(wood, at(i), low, top, z + 0.08, 0.42, 0.24, nth(TIMBER as readonly Tone[], i + seed), 0.06, i);
  for (const f of each(floors + 1)) {
    const y = Math.min(top - 0.24, mix(low, top, f / floors));
    box(wood, (x0 + x1) / 2, y, y + 0.44, z + 0.12, x1 - x0, 0.3, nth(TIMBER as readonly Tone[], f + 1), 0.06, f * 3);
  }
  for (const f of each(floors)) for (const i of each(bays)) {
    const [a, b] = [at(i), at(i + 1)];
    const [y, h] = [mix(low, top, f / floors) + 0.44, (top - low) / floors - 0.44];
    if (windows && (i * 3 + f * 5 + seed) % 4 !== 0 && h > 2.6 && b - a > 2) lit(bench, (a + b) / 2, y + h * 0.26, z + 0.02, Math.min(1.5, (b - a) * 0.5), Math.min(2.1, h * 0.56), i + f);
    else {
      // Braces instead, crossed or leaning.
      wood.beam([a + 0.1, y, z + 0.06], [b - 0.1, y + h, z + 0.06], 0.32, 0.18, nth(TIMBER as readonly Tone[], i + f), 0.05);
      if ((i + f) % 2) wood.beam([b - 0.1, y, z + 0.05], [a + 0.1, y + h, z + 0.05], 0.32, 0.18, nth(TIMBER as readonly Tone[], i + f + 1), 0.05);
    }
  }
}

/** A string of lights that belongs to a thing: draws the cord with its bulbs and returns their light. */
export const strung = (bench: Bench, a: Point, b: Point, sag: number, step = 1.3, colors: readonly string[] = GAY, size = 1): Shine[] => garland(bench, a, b, sag, step, colors, size).map(({ at, color }) => ({ at, color, size: 0.85 * size }));

/** Icicles along an edge. */
export function icicles(bench: Bench, a: Point, b: Point, every = 0.7, long = 0.8, seed = 0): void {
  const count = Math.max(2, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) / every));
  for (const i of each(count)) {
    const t = (i + 0.3 + 0.4 * ((i * 0.618 + seed) % 1)) / count;
    bench('glass').crystal([mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], [0, -1, 0], long * (0.35 + 0.9 * ((i * 0.383 + seed * 0.7) % 1)), 0.09, 5, tone('#cfe4ff'), tone('#ffffff'));
  }
}
