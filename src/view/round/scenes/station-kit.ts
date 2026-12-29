import * as THREE from 'three';

import type { Assets } from '../../assets';
import { Mesher, type Point, type Tone, tones } from '../../mesher';
import { surface } from '../../surface';
import { join, part } from '../shapes';

/** The workshop of the railway: iron, brass, leather and wood. Everything at the station is made with these few helpers. */

export const NAVY = tones('#24387a', '#1b2a60', '#31499a', '#152049');
export const WINE = tones('#7d2436', '#651b2b', '#963048');
export const CREAM = tones('#f3e4c2', '#dcc79c');
export const IRON = tones('#3b425c', '#2b3148', '#525b7a');
export const BRASS = tones('#e0a63e', '#f2c566', '#b07a28');
export const LEATHER = tones('#8a4a26', '#a8622e', '#6b3420', '#b9803f', '#4f5f7a', '#8f3a3a', '#5e6b45');
export const PLANK = tones('#94683f', '#a97a4c', '#7d5633', '#b98a58');
export const PAPER = tones('#c9a06a', '#d8b27c', '#b88c56');
export const RED = new THREE.Color('#c8322e');
export const WHITE = new THREE.Color('#f4efe4');
export const COAL = tones('#23242e', '#30313d', '#181920');
export const WARM = new THREE.Color('#ffb64a');

/** Collects what something is made of, and joins it to one mesh for each material. */
export class Bench {
  private readonly straight = new Map<string, Mesher>();
  private readonly shaped = new Map<string, THREE.BufferGeometry[]>();

  /** Straight and turned parts of this material. */
  of(stuff: string): Mesher {
    let found = this.straight.get(stuff);
    if (!found) this.straight.set(stuff, (found = new Mesher()));
    return found;
  }

  /** Shapes that are finished already. */
  add(stuff: string, ...shapes: readonly THREE.BufferGeometry[]): void {
    this.shaped.set(stuff, [...(this.shaped.get(stuff) ?? []), ...shapes]);
  }

  private *parts(): Generator<readonly [stuff: string, geometry: THREE.BufferGeometry]> {
    for (const stuff of new Set([...this.straight.keys(), ...this.shaped.keys()])) {
      const straight = this.straight.get(stuff);
      const all = [...(straight && !straight.empty ? [straight.geometry()] : []), ...(this.shaped.get(stuff) ?? [])];
      if (all.length > 0) yield [stuff, join(all)];
    }
  }

  /** The finished thing. */
  root(): THREE.Group {
    const g = new THREE.Group();
    for (const [stuff, geometry] of this.parts()) {
      const [name, variant] = stuff.split('|') as [string, string | undefined];
      g.add(part(geometry, name, variant ?? ''));
    }
    return g;
  }

  /** Keeps it among the models of the library, so that it can stand in many places. */
  keep(assets: Assets, name: string): void {
    const root = new THREE.Group();
    for (const [stuff, geometry] of this.parts()) {
      const plain = new THREE.MeshBasicMaterial();
      plain.name = stuff.split('|')[0] as string;
      geometry.userData.shared = true;
      root.add(new THREE.Mesh(geometry, plain));
    }
    assets.register(name, root);
  }
}

export function made(build: (b: Bench) => void): THREE.Group {
  const bench = new Bench();
  build(bench);
  return bench.root();
}

/** A model that is made once and then used everywhere. Returns its name. */
export function forged(assets: Assets, name: string, build: (b: Bench) => void): string {
  if (!assets.has(name)) {
    const bench = new Bench();
    build(bench);
    bench.keep(assets, name);
  }
  return name;
}

const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();
const p = new THREE.Vector3();
const q = new THREE.Vector3();
const inner = new THREE.Vector3();

export interface PillowOptions {
  /** Turns around Y, X and Z. */
  turn?: number;
  tilt?: number;
  roll?: number;
  /** Steps of the rounding. */
  fine?: number;
  /** Swollen in the middle of its sides, in units: sacks and cushions. */
  full?: number;
  /** Colour at a place, seen from the middle. */
  paint?: (x: number, y: number, z: number, base: Tone) => Tone;
}

/** A box with round edges: its middle, its size, and the radius of its edges. */
export function pillow(m: Mesher, at: Point, size: Point, r: number, tone: Tone, o: PillowOptions = {}): void {
  const { turn = 0, tilt = 0, roll = 0, fine = 2, full = 0, paint } = o;
  const half = [size[0] / 2, size[1] / 2, size[2] / 2] as const;
  const round = Math.min(r, half[0] * 0.96, half[1] * 0.96, half[2] * 0.96);
  matrix.makeRotationFromEuler(euler.set(tilt, turn, roll, 'YXZ')).setPosition(at[0], at[1], at[2]);
  const line = (h: number): number[] => {
    const all = Array.from({ length: fine + 1 }, (_, i) => -h + (round * i) / fine);
    const more = full > 0 ? [0] : [];
    return [...all, ...more, ...all.map((v) => -v).reverse()];
  };
  for (let axis = 0; axis < 3; axis++) {
    const [u, v] = [(axis + 1) % 3, (axis + 2) % 3] as const;
    const [us, vs] = [line(half[u] as number), line(half[v] as number)];
    for (const side of [1, -1]) {
      const first = m.size;
      for (const b of vs) {
        for (const a of us) {
          p.setComponent(axis, side * (half[axis] as number));
          p.setComponent(u, a);
          p.setComponent(v, b);
          inner.set(Math.max(-half[0] + round, Math.min(half[0] - round, p.x)), Math.max(-half[1] + round, Math.min(half[1] - round, p.y)), Math.max(-half[2] + round, Math.min(half[2] - round, p.z)));
          q.subVectors(p, inner).normalize();
          p.copy(inner).addScaledVector(q, round);
          if (full > 0) {
            const swell = full * Math.max(0, 1 - (a / (half[u] as number)) ** 2) * Math.max(0, 1 - (b / (half[v] as number)) ** 2);
            p.addScaledVector(q, swell);
          }
          const shade = (0.8 + 0.2 * q.y) * (0.86 + 0.14 * Math.min(1, (p.y + half[1]) / Math.max(0.3, half[1])));
          const color = paint ? paint(p.x, p.y, p.z, tone) : tone;
          const [uu, vv] = axis === 1 ? [p.x, p.z] : axis === 0 ? [p.z, -p.y] : [p.x, -p.y];
          p.applyMatrix4(matrix);
          q.transformDirection(matrix);
          m.vertex(p.x, p.y, p.z, q.x, q.y, q.z, uu, vv, color, shade);
        }
      }
      const n = us.length;
      for (let j = 0; j < vs.length - 1; j++) {
        for (let i = 0; i < n - 1; i++) {
          const k = first + j * n + i;
          if (side > 0) {
            m.triangle(k, k + 1, k + n);
            m.triangle(k + 1, k + n + 1, k + n);
          } else {
            m.triangle(k, k + n, k + 1);
            m.triangle(k + 1, k + n, k + n + 1);
          }
        }
      }
    }
  }
}

/** A tube between two places. */
export const rod = (m: Mesher, from: Point, to: Point, r: number, tone: Tone, sides = 7): void => m.tube([from, to], r, sides, tone);

/** A girder of two beams with crossed bars between them, from one place to another. `high`: distance of the beams. */
export function lattice(m: Mesher, from: Point, to: Point, high: number, tone: Tone, thick = 0.22): void {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const count = Math.max(1, Math.round(long / Math.max(1.2, high * 1.1)));
  const at = (t: number, up: number): Point => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + up, from[2] + (to[2] - from[2]) * t];
  m.beam(at(0, 0), at(1, 0), thick * 1.4, thick * 1.4, tone, 0.04);
  m.beam(at(0, -high), at(1, -high), thick * 1.4, thick * 1.4, tone, 0.04);
  for (let i = 0; i < count; i++) {
    const [a, b] = [i / count, (i + 1) / count];
    m.beam(at(a, 0), at(b, -high), thick * 0.6, thick * 0.6, tone, 0.02);
    m.beam(at(a, -high), at(b, 0), thick * 0.6, thick * 0.6, tone, 0.02);
  }
}

/** A wheel with spokes that stands along the way; its axle points to X. */
export function spoked(b: Bench, at: Point, r: number, wide: number, tone: Tone, rim: Tone, spokes = 8): void {
  const m = b.of('metal');
  m.lathe(at, [1, 0, 0], [[-wide / 2, r * 0.84], [-wide / 2, r], [wide / 2, r], [wide / 2, r * 0.84], [-wide / 2, r * 0.84]], 22, rim);
  m.lathe(at, [1, 0, 0], [[-wide * 0.7, 0.01], [-wide * 0.7, r * 0.2], [wide * 0.7, r * 0.2], [wide * 0.7, 0.01]], 12, tone);
  for (let i = 0; i < spokes; i++) {
    const a = (i / spokes) * Math.PI * 2;
    m.beam([at[0], at[1] + Math.cos(a) * r * 0.15, at[2] + Math.sin(a) * r * 0.15], [at[0], at[1] + Math.cos(a) * r * 0.88, at[2] + Math.sin(a) * r * 0.88], r * 0.12, wide * 0.4, tone, 0.02);
  }
}

/** A pane with light behind it. */
export const pane = (tone: Tone, k = 1): Tone => new THREE.Color().copy(tone).multiplyScalar(k);

/** A material of its own that somebody changes while the round is walked: signals, windows that go out. */
export const lightOf = (variant: string): THREE.ShaderMaterial => surface('glow', variant);

/** Same place, other values: for lists of points. */
export const ring = (count: number, make: (a: number, i: number) => Point): Point[] => Array.from({ length: count }, (_, i) => make((i / count) * Math.PI * 2, i));
