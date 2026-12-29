import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import { lerp, mottled, part, skin, tone, type Vec } from '../shapes';
import { icicles } from '../winter-pieces';
import { cluster, facets, glowIce, hewn, icy, together } from './aurora-ice';

/** The inside of the glacier: smooth hollows as melting water leaves them, layers of ice from many winters, columns, and the two mouths. */

/** World position of a place on the way at a real height. */
export type At = (s: number, x: number, y: number, out?: THREE.Vector3) => THREE.Vector3;

export interface CaveSize {
  from: number;
  to: number;
  /** World height of the floor at a way position. */
  floor(s: number): number;
  /** Half width at the floor and height of the vault above it, for a place in the cave (units from `from`). */
  wide(at: number): number;
  tall(at: number): number;
  /** How far the walls go down below the floor: far where it is broken. */
  foot(s: number): number;
}

/** A point of the vault: `a` 0 = floor on the right, half a circle later the floor on the left. */
function vault(size: CaveSize, s: number, a: number, grow = 1): [x: number, y: number] {
  const at = s - size.from;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  // Upright walls below, a round roof above.
  const k = (Math.abs(cos) ** 2.6 + Math.abs(sin) ** 2.6) ** (-1 / 2.6);
  return [cos * k * size.wide(at) * grow, sin * k * size.tall(at) * grow];
}

/** The same with the hollows that melting water has left. */
function wall(size: CaveSize, s: number, a: number, seed: number): [x: number, y: number] {
  const [x, y] = vault(size, s, a);
  const u = a * 5 + seed;
  const cup = Math.abs(fbm(s * 0.085 + seed, u * 0.5, 0, 2)) * 5.5 + Math.abs(fbm(s * 0.19, u * 1.1, 7, 2)) * 2.4;
  const open = 1 - smooth(size.from + 9, size.from, s) - smooth(size.to - 9, size.to, s);
  const grow = 1 + (cup * (0.3 + 0.7 * Math.max(0, Math.sin(a))) * open) / Math.max(8, Math.hypot(x, y));
  return [x * grow, y * grow];
}

const BELOW = 0.16;

/** The walls and the roof, seen from inside. */
export function caveWalls(size: CaveSize, at: At, seed: number): { root: THREE.Group; from: number; to: number }[] {
  const around = 46;
  const step = 2.2;
  const pieces: { root: THREE.Group; from: number; to: number }[] = [];
  const material = glowIce({ floor: true, double: true, glow: 0.62, deep: '#0a3a78', bright: '#45b9dc' });
  const p = new THREE.Vector3();
  const long = 44;
  for (let start = size.from; start < size.to - 1; start += long) {
    const end = Math.min(size.to, start + long);
    const rows = Math.ceil((end - start) / step) + 1;
    const origin = at(start, 0, size.floor(start)).clone();
    const g = skin(rows, around, (i, n, out) => {
      const s = lerp(start, end, i / (rows - 1));
      const a = lerp(-BELOW, Math.PI + BELOW, n / around);
      const [x, y] = wall(size, s, a, seed);
      at(s, x, size.floor(s) + y - (n === 0 || n === around ? size.foot(s) : 0), p).sub(origin);
      out.copy(p);
    }, (i, n, _p, out) => {
      const s = lerp(start, end, i / (rows - 1));
      const a = lerp(-BELOW, Math.PI + BELOW, n / around);
      // Every winter has left a layer; between them there is dust.
      const high = Math.sin(a) * size.tall(s - size.from) + 2.4 * fbm(s * 0.03, a, seed, 2) + s * 0.06;
      const layer = 0.5 + 0.5 * Math.sin(high * 1.9);
      const thin = smooth(0.32, 0.62, 0.5 + fbm(s * 0.05 + seed, a * 1.6, 3, 3));
      out.setRGB(0.25 * smooth(0.86, 1, layer) + 0.55 * smooth(0.25, 0.02, Math.sin(a)) * smooth(0.2, 0.6, 0.5 + fbm(s * 0.2, a * 3, 1, 2)), 0.62 + 0.38 * layer, 0.12 + 0.8 * thin * (0.45 + 0.55 * layer));
    }, true);
    const root = new THREE.Group();
    root.add(icy(g, material));
    root.position.copy(origin);
    pieces.push({ root, from: start, to: end });
  }
  return pieces;
}

/** The mountain around a mouth: rock with snow on it, a rim of ice, and icicles. `ahead` 1: one goes in here, -1: one comes out. `level`: places on it for trees. */
export function caveMouth(size: CaveSize, at: At, ahead: 1 | -1, random: Random): { root: THREE.Group; level: THREE.Vector3[] } {
  const s0 = ahead > 0 ? size.from : size.to;
  const around = 40;
  const origin = at(s0, 0, size.floor(s0)).clone();
  const p = new THREE.Vector3();
  const seed = random.range(0, 40);
  // Away from the mouth: how far back it lies, and how much wider it is.
  const rings = [[0.6, 1.0], [-0.9, 1.05], [-1.5, 1.2], [-1.2, 1.42], [-0.2, 1.7], [1.8, 2], [4.6, 2.3], [9, 2.6], [15, 2.9], [23, 3.2], [33, 3.5], [46, 3.9]] as const;
  const place = (i: number, n: number, out: THREE.Vector3): THREE.Vector3 => {
    const [back, grow] = rings[i] as readonly [number, number];
    const a = lerp(-0.1, Math.PI + 0.1, n / around);
    const [x, y] = vault(size, s0, a, 1);
    // Crags of all sizes, and a summit that does not stand in the middle.
    const crag = i > 1 ? fbm(Math.cos(a) * 2.6 + seed, i * 0.42, Math.sin(a) * 2.6, 5) * Math.min(1, i / 4) : 0;
    const off = 1 + 0.3 * Math.min(1, i / 7) * Math.sin(a * 2.2 + seed);
    const wide = 1 + (grow - 1) * (0.72 + 0.5 * Math.abs(Math.cos(a)));
    const s = s0 + ahead * (back + crag * 7);
    return at(s, x * wide * (1 + crag * 0.3), size.floor(s0) + y * (1 + (grow - 1) * 1.02 * off) * (1 + crag * 0.55), out).sub(origin);
  };
  const g = skin(rings.length, around, (i, n, out) => void place(i, ahead > 0 ? around - n : n, out), (i, n, q, out) => {
    if (i < 2) out.copy(tone('#6f86b8')).multiplyScalar(0.8);
    else mottled(out, tone('#9da2c4'), q, 0.3, 0.24, seed + n * 0.01);
  }, true);
  const root = new THREE.Group();
  root.add(part(g, 'rock'));
  // A frame of ice, and the icicles for which such places are known.
  const rim = skin(4, around, (i, n, out) => {
    const m = ahead > 0 ? n : around - n;
    const a = lerp(-0.06, Math.PI + 0.06, m / around);
    const [x, y] = vault(size, s0, a, [1.03, 0.985, 0.97, 1.0][i]);
    const lump = 1 - 0.035 * Math.max(0, fbm(m * 0.6, seed, i, 2) + 0.3);
    at(s0 + ahead * ([-1.15, -1.0, 0.2, 1.6][i] as number), x * lump, size.floor(s0) + y * lump, p).sub(origin);
    out.copy(p);
  }, (i, n, _p, out) => out.setRGB(i === 0 ? 0.7 : 0.1, 1, 0.55 + 0.45 * Math.sin(n * 1.7) ** 2), true);
  root.add(icy(rim, glowIce({ floor: true, double: true })));
  const drops = icicles(random, 46, 4.4, (t) => {
    const [x, y] = vault(size, s0, lerp(0.42, Math.PI - 0.42, t), 0.985);
    const q = at(s0 + ahead * (-0.7 + 1.6 * ((t * 7.3) % 1)), x, size.floor(s0) + y, p).sub(origin);
    return [q.x, q.y, q.z];
  });
  if (drops) root.add(icy(drops));
  root.position.copy(origin);
  const level: THREE.Vector3[] = [];
  const normal = g.getAttribute('normal');
  for (let i = 5; i < rings.length - 1; i++) for (let n = 6; n < around - 6; n++) {
    const k = i * (around + 1) + n;
    if (normal.getY(k) > 0.62) level.push(p.fromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute, k).clone().add(origin));
  }
  return { root, level };
}

/** A column where an icicle and what it has dripped upon have met. Its origin is on the floor. */
export function column(tall: number, r: number, seed: number): THREE.BufferGeometry {
  const rows = Math.round(tall / 1.1) + 3;
  const sides = 11;
  return skin(rows, sides, (i, k, out) => {
    const t = i / (rows - 1);
    const a = (k / sides) * Math.PI * 2;
    const y = tall * (1 - t);
    // Wide at its foot and at the roof, with rings like a candle.
    const waist = 0.36 + 0.64 * Math.abs(t * 2 - 0.92) ** 1.7;
    const w = r * waist * (1 + 0.13 * Math.sin(y * 2.3 + seed) + 0.1 * Math.sin(a * 3 + y * 0.5 + seed) + 0.16 * fbm(Math.cos(a) * 2 + seed, y * 0.3, Math.sin(a) * 2, 2));
    out.set(Math.cos(a) * w + 0.5 * Math.sin(y * 0.16 + seed), y, Math.sin(a) * w + 0.4 * Math.cos(y * 0.2 + seed));
  }, (i, k, p, out) => out.setRGB(0.3 * Math.max(0, Math.sin(p.y * 2.3 + seed)) ** 4, 1, 0.45 + 0.55 * Math.abs(Math.sin(k * 0.9 + i * 0.25 + seed))));
}

/** Everything that stands at the walls and hangs from the roof. */
export function caveThings(size: CaveSize, at: At, random: Random, seed: number, keep: (s: number, x: number) => boolean): { root: THREE.Group; from: number; to: number }[] {
  const all: { root: THREE.Group; from: number; to: number }[] = [];
  const violet = glowIce({ light: '#b48aff', bright: '#c9c4ff', deep: '#5a58d0', glow: 3 });
  const green = glowIce({ light: '#6affe0', bright: '#b0fff0', deep: '#2f9fb8', glow: 3 });
  const p = new THREE.Vector3();
  for (let start = size.from + 3; start < size.to - 4; start += 30) {
    const end = Math.min(size.to - 4, start + 30);
    const origin = at(start, 0, size.floor(start)).clone();
    const ice: THREE.BufferGeometry[] = [];
    const bright: [THREE.BufferGeometry[], THREE.BufferGeometry[]] = [[], []];
    const put = (g: THREE.BufferGeometry, s: number, x: number, y: number): THREE.BufferGeometry => {
      at(s, x, y, p).sub(origin);
      return g.translate(p.x, p.y, p.z);
    };
    for (const side of [-1, 1]) {
      for (let s = start; s < end; s += random.range(5, 9)) {
        const at_ = s - size.from;
        const wide = size.wide(at_);
        const x = side * (wide - random.range(1.4, 3.4));
        if (!keep(s, x)) continue;
        const y = size.floor(s);
        const what = random.next();
        if (what < 0.36) ice.push(put(column(size.tall(at_) * random.range(0.8, 0.95), random.range(0.9, 1.7), s), s, x, y - 0.4));
        else if (what < 0.8) bright[random.next() < 0.6 ? 0 : 1].push(put(cluster(random, 7, random.range(3, 6.5), 1.9), s, x, y));
        else ice.push(put(facets(hewn(random.range(1, 2), random.range(1, 1.8), random.range(1.4, 3), s, { flare: 0.3 })).translate(0, 1.6, 0), s, x, y));
      }
    }
    const roof = icicles(random, 44, 5.2, (t) => {
      const s = start + ((t * 11.3) % 1) * (end - start);
      const [x, y] = wall(size, s, lerp(0.5, Math.PI - 0.5, t), seed);
      const q = at(s, x, size.floor(s) + y, p).sub(origin);
      return [q.x, q.y, q.z] as Vec;
    });
    if (roof) ice.push(roof);
    const root = new THREE.Group();
    if (ice.length > 0) root.add(icy(together(ice)));
    bright.forEach((list, i) => list.length > 0 && root.add(icy(together(list), i ? violet : green)));
    root.position.copy(origin);
    all.push({ root, from: start, to: end });
  }
  return all;
}

/** Both walls of a crevasse: ice that gets bluer and brighter the deeper one looks. */
export function crevasse(hole: { from: number; to: number; y: number }, edge: (s: number, x: number) => number, at: At, o: { reach?: number; light?: string } = {}): THREE.Group {
  const { reach = 46, light = '#3dffb0' } = o;
  const material = glowIce({ floor: true, double: true, light, glow: 0.95, deep: '#0a3f7c', bright: '#58d0e4' });
  const root = new THREE.Group();
  const middle = (hole.from + hole.to) / 2;
  const origin = at(middle, 0, edge(hole.from - 1, 0)).clone();
  const p = new THREE.Vector3();
  const columns = 44;
  for (const side of [-1, 1] as const) {
    const rows = Math.max(4, Math.round((edge(hole.from - 1, 0) - hole.y) / 3));
    const g = skin(rows, columns, (i, n, out) => {
      const x = lerp(-reach, reach, side < 0 ? n / columns : 1 - n / columns);
      const beyond = Math.max(0, Math.abs(x) - 14);
      const bend = fbm(x * 0.035, hole.from * 0.1, 3, 2) * Math.min(7, Math.max(0, beyond - 1.5) * 0.4);
      const t = i / (rows - 1);
      const top = side < 0 ? edge(hole.from + bend - 1.2, x) : edge(hole.to + bend * 0.6 + 1.2, x);
      const deep = Math.max(1, top - hole.y);
      const rough = 0.8 * fbm(x * 0.32, t * deep * 0.12, hole.from, 3) * Math.min(1, t * 6);
      const s = side < 0 ? hole.from + bend + 0.1 + 1.6 * t + rough : hole.to + bend * 0.6 - 0.1 - 1.6 * t - rough;
      at(s, x, top - 0.06 - deep * t, p).sub(origin);
      out.copy(p);
    }, (i, n, _p, out) => {
      const t = i / (rows - 1);
      out.setRGB(0.8 * smooth(0.16, 0, t), 1, (0.35 + 0.65 * smooth(0.05, 0.7, t)) * (0.55 + 0.45 * Math.abs(Math.sin(n * 0.8 + hole.from))));
    }, true);
    root.add(icy(facets(g), material));
  }
  root.position.copy(origin);
  return root;
}
