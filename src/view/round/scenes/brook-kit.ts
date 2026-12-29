import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import { board, border, boulder, bough, disc, join, lerp, level, mottled, part, skin, tone, type Vec } from '../shapes';

/** What the gorge is made of: round wet stones, moss that hangs over their edges, logs, cords. */

export const MOSS = '#7f9a26';
export const STONE = '#8d897c';
export const BARK = '#6e5240';
export const TIMBER = '#b98a58';
export const OLD = '#7c5c3e';
const DARK_MOSS = tone('#4d641c');
const YELLOW_MOSS = tone('#a9b03a');

/** The shape of a stone: what its moss has to know to lie on it. */
export interface StoneShape {
  halfX: number;
  halfZ: number;
  tall: number;
  seed: number;
  square: number;
  edge: number;
  bulge: number;
  rough: number;
}

/** How far the side of a stone is from its middle, so far below its top; as in `boulder`. */
function side({ halfX, halfZ, tall, seed, square, edge, bulge, rough }: StoneShape, cos: number, sin: number, deep: number): number {
  const rim = Math.min(edge, tall * 0.4);
  const r = border(halfX, halfZ, cos, sin, square);
  const t = Math.max(0, (deep - rim) / (tall - rim));
  const n = fbm(cos * r * 0.45 + seed * 3.1, -deep * 0.45 + seed, sin * r * 0.45, 3);
  return r + bulge * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5) + (n * rough * 1.6 + rough * 0.4) * Math.min(1, t * 12);
}

/** Moss that lies over the top of a stone and hangs down at its sides, here more and there less. `drop`: how far. */
export function drape(stone: StoneShape, random: Random, o: { drop?: number; thick?: number; sides?: number; color?: string } = {}): THREE.BufferGeometry {
  const { halfX, halfZ, square, edge, tall } = stone;
  const { drop = 0.9, thick = 0.1, sides = 40, color = MOSS } = o;
  const seed = random.range(0, 60);
  const base = tone(color);
  const rim = Math.min(edge, tall * 0.4);
  const g = skin(
    8,
    sides,
    (i, k, out) => {
      const a = (k / sides) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      if (i < 4) {
        const r = border(halfX, halfZ, cos, sin, square) * ([0.001, 0.45, 0.8, 0.97][i] as number);
        out.set(cos * r, [thick, thick * 1.1, thick, thick * 0.7 - rim * 0.12][i] as number, sin * r);
        out.y += 0.05 * fbm(out.x * 0.9 + seed, 0, out.z * 0.9, 2);
        return;
      }
      const rag = Math.max(0.05, 0.62 + 1.2 * fbm(cos * 1.9 + seed, 1, sin * 1.9, 3) + 0.26 * Math.sin(a * (sides > 50 ? 9 : 5) + seed) + (sides > 50 ? 0.12 * Math.sin(a * 21 + seed * 2) : 0));
      const deep = rim * 0.6 + Math.min(drop, tall * 0.8) * rag * ([0.12, 0.45, 0.8, 1][i - 4] as number);
      const r = side(stone, cos, sin, deep) + ([0.12, 0.15, 0.12, -0.03][i - 4] as number);
      out.set(cos * r, -deep, sin * r);
    },
    (i, _k, p, out) => {
      mottled(out, base, p, 0.24, 0.9, seed);
      const n = fbm(p.x * 0.55 + seed, p.y * 0.5, p.z * 0.55, 3);
      if (i < 5) out.lerp(YELLOW_MOSS, Math.max(0, n) * 0.9);
      else out.lerp(DARK_MOSS, [0.25, 0.5, 0.8][i - 5] as number);
    },
  );
  return level(g);
}

export interface Stone {
  rock: THREE.BufferGeometry[];
  moss: THREE.BufferGeometry;
}

/** A round stone with a level top, dark and wet at its foot, and with moss on it. The origin is the middle of its top. */
export function cobble(halfX: number, halfZ: number, tall: number, random: Random, o: { square?: number; color?: string; edge?: number; bulge?: number; rough?: number; wet?: number; sides?: number; drop?: number; thick?: number } = {}): Stone {
  const { square = 3, color = STONE, edge = 0.4, bulge = 0.5, rough = 0.28, wet = 1, sides = Math.max(24, Math.min(80, Math.round((halfX + halfZ) * 6))), drop = 0.9, thick = 0.1 } = o;
  const seed = random.range(0, 90);
  const base = tone(color);
  const rock = boulder(
    halfX,
    halfZ,
    tall,
    (deep, p, out) => {
      mottled(out, base, p, 0.26, 0.55, seed);
      out.multiplyScalar(lerp(1.04, lerp(0.86, 0.5, wet), Math.min(1, deep / 1.8)));
      // Moss creeps down in stripes.
      const green = fbm(p.x * 0.7 + seed, p.y * 0.25, p.z * 0.7, 3) + 0.22 - deep * 0.09;
      if (green > 0) out.lerp(DARK_MOSS, Math.min(0.6, green * 1.4));
    },
    (p, out) => mottled(out, base, p, 0.2, 0.6, seed).multiplyScalar(1.1),
    { square, seed, bulge, rough, edge, sides },
  );
  return { rock, moss: drape({ halfX, halfZ, tall, seed, square, edge, bulge, rough }, random, { drop, thick, sides: Math.round(sides * (sides > 22 ? 2.1 : 1.15)) }) };
}

/** A stone somewhere: its middle, its half sizes and its height. */
export function rubble(at: Vec, halfX: number, halfZ: number, tall: number, random: Random, turn = random.range(0, 6.28)): Stone {
  const move = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(random.range(-0.12, 0.12), turn, random.range(-0.12, 0.12))).setPosition(at[0], at[1] + tall * 0.8, at[2]);
  const small = Math.min(halfX, halfZ);
  const stone = cobble(halfX, halfZ, tall, random, { square: 2.3, edge: small * 0.45, bulge: small * 0.3, rough: small * 0.16, sides: 18, drop: tall * 0.34, thick: 0.08 });
  for (const each of [...stone.rock, stone.moss]) each.applyMatrix4(move);
  return stone;
}

/** Rings of a cut log at both ends of a line. */
export function ends(from: Vec, to: Vec, r0: number, r1 = r0): THREE.BufferGeometry[] {
  const axis: Vec = [from[0] - to[0], from[1] - to[1], from[2] - to[2]];
  const sides = Math.max(7, Math.min(16, Math.round(6 + r0 * 8)));
  return [disc(from, axis, r0 * 0.97, tone('#e8c48e'), tone('#8d623a'), sides), disc(to, [-axis[0], -axis[1], -axis[2]], r1 * 0.97, tone('#e8c48e'), tone('#8d623a'), sides)];
}

/** A straight log from one place to another: bark, and the discs at its ends. */
export function pole(from: Vec, to: Vec, radius: number, o: { color?: string; seed?: number; thin?: number; sides?: number; rows?: number; bend?: number } = {}): { bark: THREE.BufferGeometry; ends: THREE.BufferGeometry[] } {
  const { color = BARK, seed = 0, thin = 0.86, sides = 9, bend = 0.12 } = o;
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  const rows = o.rows ?? Math.max(4, Math.min(16, Math.round(long * 0.8)));
  const middle: Vec = [(from[0] + to[0]) / 2 + Math.sin(seed * 5) * bend, (from[1] + to[1]) / 2 + Math.sin(seed * 9 + 1) * bend, (from[2] + to[2]) / 2 + Math.cos(seed * 7) * bend];
  const base = tone(color);
  return { bark: bough([from, middle, to], (t) => radius * lerp(1, thin, t), (_t, _a, p, out) => mottled(out, base, p, 0.24, 0.9, seed), { sides, rows, seed }), ends: ends(from, to, radius, radius * thin) };
}

/** Many logs as two meshes. */
export class Timber {
  private readonly barks: THREE.BufferGeometry[] = [];
  private readonly woods: THREE.BufferGeometry[] = [];

  add(from: Vec, to: Vec, radius: number, o: Parameters<typeof pole>[3] = {}): this {
    const { bark, ends: discs } = pole(from, to, radius, o);
    this.barks.push(bark);
    this.woods.push(...discs);
    return this;
  }

  /** A sawn board. */
  plank(at: Vec, size: Vec, color = TIMBER, o: Parameters<typeof board>[3] = {}): this {
    this.woods.push(board(at, size, mottled(new THREE.Color(), tone(color), new THREE.Vector3(at[0] * 2.7, at[1] * 3.1, at[2] * 1.9), 0.18, 1), { shift: at[0] + at[2] * 0.7, ...o }));
    return this;
  }

  wood(...shapes: THREE.BufferGeometry[]): this {
    this.woods.push(...shapes);
    return this;
  }

  build(): THREE.Group {
    const g = new THREE.Group();
    if (this.barks.length > 0) g.add(part(join(this.barks), 'bark', 'still'));
    if (this.woods.length > 0) g.add(part(join(this.woods), 'wood'));
    return g;
  }
}

/** A rope from one place to another. */
export function cord(from: Vec, to: Vec, sag = 0.3, radius = 0.06, color = '#d8bd86'): THREE.BufferGeometry {
  const long = Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]);
  return bough([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - sag, (from[2] + to[2]) / 2], to], () => radius, (t, _a, _p, out) => out.copy(tone(color)).multiplyScalar(0.84 + 0.16 * Math.sin(t * long * 26)), { sides: 5, rows: Math.max(5, Math.round(long * 1.2)), rough: 0 });
}

/** A few windings of rope around a post. */
export function lashing(at: Vec, radius: number, turns = 3): THREE.BufferGeometry {
  const points: Vec[] = Array.from({ length: turns * 10 + 1 }, (_, i) => {
    const a = (i / 10) * Math.PI * 2;
    return [at[0] + Math.cos(a) * radius, at[1] + (i / 10 - turns / 2) * 0.13, at[2] + Math.sin(a) * radius];
  });
  return bough(points, () => 0.07, (t, _a, _p, out) => out.copy(tone('#d8bd86')).multiplyScalar(0.85 + 0.15 * Math.sin(t * 90)), { sides: 5, rows: turns * 12, rough: 0 });
}
