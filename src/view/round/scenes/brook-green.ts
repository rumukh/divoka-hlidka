import type * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import type { Course, Reach } from './brook-course';
import { FAR_BOULDER, MOUND } from './brook-pieces';

/** What grows in the gorge: ferns and moss along the brook, stones at its banks, spruces on the ledges, and the golden wood at its edge. */

const FIRE = ['#ee9426', '#e0621e', '#cc3a22', '#f0ae34', '#e67a1c'] as const;
const GOLD = ['#f0b233', '#eb9f28', '#dd8a1f', '#f4c244'] as const;
const NEEDLES = ['#86a45c', '#6f9150', '#7a9c58'] as const;
const FERN = ['#8fab50', '#7a9a44', '#a9b456', '#6b8f40', '#98a24a'] as const;
const DRY = ['#d98a34', '#c8642a', '#e0a63c'] as const;
const CUSHIONS = ['#ffffff', '#d8e0c0', '#fff0b0', '#c8d8b8'] as const;

export interface Planter {
  random: Random;
  land: Land;
  course: Course;
  density: number;
  boulders: readonly string[];
  /** Room for something with this radius? */
  free(s: number, x: number, radius: number): boolean;
  put(model: string, s: number, x: number, scale: number | [number, number, number], o?: { y?: number; turn?: number; tilt?: number; lean?: number; color?: THREE.ColorRepresentation; far?: string; variant?: string; small?: boolean }): void;
  /** The same at a real height. */
  set(model: string, s: number, x: number, y: number, scale: number | [number, number, number], small: boolean): void;
  /** Something stands in the water there: it gets a collar of foam. */
  wade(s: number, x: number, level: number, half: number, power: number): void;
}

/** Trees at the upper edge of the gorge, and here and there a spruce or a birch at the foot of its walls. */
export function wood(p: Planter, from: number, to: number): void {
  const { random, land, course } = p;
  const kinds = [
    { model: 'oak_a', far: 'oak_lod', size: [0.6, 0.95], share: 3, colors: FIRE },
    { model: 'linden_a', far: 'linden_lod', size: [0.7, 1.15], share: 4, colors: GOLD },
    { model: 'birch_a', far: 'birch_lod', size: [0.7, 1.05], share: 3, colors: GOLD },
    { model: 'spruce_a', far: 'spruce_lod', size: [0.65, 1.05], share: 4, colors: null },
    { model: 'spruce_b', far: 'spruce_lod', size: [0.6, 1], share: 3, colors: null },
  ] as const;
  const total = kinds.reduce((sum, kind) => sum + kind.share, 0);
  const plant = (s: number, x: number, small: boolean): void => {
    let pick = random.range(0, total);
    const kind = kinds.find((each) => (pick -= each.share) <= 0) ?? kinds[0];
    const size = random.range(kind.size[0], kind.size[1]) * (small ? 0.62 : 1);
    if (!p.free(s, x, 1.1 * size)) return;
    // Farther away the light model is enough.
    const near = Math.abs(x) - land.width(clamp(s, 0, land.path.length)) < 30;
    const deep = Math.abs(x) > 105;
    p.put(near ? kind.model : deep ? (kind.colors ? 'round_far' : 'spruce_far') : kind.far, s, x, size, { y: -0.3, far: deep ? (kind.colors ? 'round_far' : 'spruce_far') : kind.far, ...(kind.colors ? { color: random.pick(kind.colors), variant: 'dry' } : { color: random.pick(NEEDLES) }) });
  };
  for (let s = from; s < to; s += random.range(0.7, 1.3) * (1.9 / p.density)) {
    for (const side of [-1, 1] as const) {
      const at = clamp(s, 0, land.path.length);
      const edge = land.width(at);
      const { near, high } = course.wall(at, side);
      // Behind the upper edge of the wall.
      const back = high > 7 ? near + 12.5 : near * 0.35 + 4;
      plant(s + random.range(-2, 2), side * (edge + back + 95 * random.next() ** 1.7), false);
      // On its ledges.
      if (high > 10 && random.next() < 0.13) plant(s, side * (edge + near + random.range(4.5, 7.5)), true);
      if (near > 9 && random.next() < 0.2) plant(s, side * (edge + random.range(4.5, near)), random.next() < 0.6);
    }
  }
}

/** Ferns, bushes, grass and stones beside the way and on the ledges. */
export function undergrowth(p: Planter, from: number, to: number, lush: (s: number) => number): void {
  const { random, land, course } = p;
  for (const side of [-1, 1] as const) {
    for (let s = from; s < to; s += random.range(0.55, 1.35) * (0.8 / p.density)) {
      const at = clamp(s, 0, land.path.length);
      const edge = land.width(at);
      const { near } = course.wall(at, side);
      const kind = random.next();
      const green = lush(at);
      const tone = (): string => random.pick(random.next() < 0.9 * green ? FERN : DRY);
      if (kind < 0.42) {
        const size = random.range(0.34, 0.8);
        const x = side * (edge + 0.5 + size + near * 0.95 * random.next() ** 1.8);
        if (p.free(s, x, 0.4 * size)) p.put('fern_a', s, x, size, { small: true, y: -0.05, color: tone() });
      } else if (kind < 0.62) {
        const size = random.range(0.7, 1.4);
        const x = side * (edge + 0.4 + 6 * random.next() ** 2);
        if (p.free(s, x, 0.3)) p.put(random.pick(['grass_a', 'grass_b']), s, x, size, { small: true, y: -0.05, color: tone() });
      } else if (kind < 0.74) {
        const size = random.range(0.4, 0.95);
        const x = side * (edge + 1.4 + size + near * 0.9 * random.next() ** 1.5);
        if (p.free(s, x, size)) p.put(random.pick(['bush_a', 'bush_b']), s, x, size, { small: true, y: -0.1, color: tone() });
      } else if (kind < 0.86) {
        // Stones with moss, small ones near the way and large ones at the foot of the wall.
        const far = random.next();
        const size = random.range(0.45, 0.9) + 1.7 * far ** 2 * random.next();
        const x = side * (edge + 0.6 + size * 1.2 + (near + 1) * far);
        if (p.free(s, x, size)) p.put(random.pick(p.boulders), s, x, size, { small: size < 1, far: FAR_BOULDER, y: -0.25 * size, tilt: random.range(-0.12, 0.12) });
      } else {
        // On the ledges and on the walls themselves.
        const x = side * (edge + near + random.range(1, 9));
        const size = random.range(0.6, 1.3);
        if (p.free(s, x, size * 0.5)) p.put(random.pick(['fern_a', 'fern_a', 'bush_a', 'bush_b']), s, x, size, { small: false, y: -0.15, color: tone(), tilt: random.range(-0.1, 0.3) });
      }
      // Rocks that stick out of the wall: they hide how smooth it is.
      if (random.next() < 0.3) {
        const x = side * (edge + near + random.range(-1, 11));
        const size = random.range(1.3, 3.6);
        if (p.free(s, x, size * 0.9)) p.put(random.pick(p.boulders), s, x, [size * random.range(0.8, 1.3), size * random.range(0.7, 1.2), size], { far: FAR_BOULDER, y: -0.75 * size, tilt: random.range(-0.2, 0.2), lean: random.range(-0.2, 0.2) });
      }
    }
  }
}

/** Low plants on the way itself, near its edges: one runs through them. */
export function carpet(p: Planter, from: number, to: number): void {
  const { random, land } = p;
  for (let s = from; s < to; s += random.range(0.3, 1) * (0.26 / p.density)) {
    const wide = land.width(s);
    // They stand in groups.
    const group = fbm(s * 0.09, 3, 0, 2) * 0.7;
    const x = (random.next() < 0.5 + group ? -1 : 1) * wide * (0.46 + 0.58 * random.next() ** 0.7);
    if (land.hole(s, x) || land.near(s).some((solid) => Math.abs(solid.s - s) < solid.halfS + 0.2 && Math.abs(solid.x - x) < solid.halfX + 0.2)) continue;
    // Around the middle everything is lower.
    const share = Math.abs(x) / wide;
    const size = random.range(0.26, 0.5) * (0.35 + 0.75 * share ** 2);
    const kind = random.next();
    if (kind < 0.42) p.put(random.pick(['grass_a', 'grass_b']), s, x, size * 1.3, { small: true, y: -0.04, color: random.pick(FERN) });
    else if (kind < 0.7) p.put(MOUND, s, x, [random.range(0.35, 1.1), random.range(0.5, 1.4), random.range(0.35, 1.1)], { small: true, y: -0.03, color: random.pick(CUSHIONS) });
    else if (kind < 0.86) p.put('fern_a', s, x, size * 0.72, { small: true, y: -0.04, color: random.pick(random.next() < 0.85 ? FERN : DRY) });
    else if (share > 0.8) p.put(random.pick(p.boulders), s, x, size * 0.9, { small: true, y: -0.2 * size });
  }
}

/** Stones along the water: half in it, half on the bank. They never stand higher than the way. */
export function banks(p: Planter, reach: Reach): void {
  const { random, land } = p;
  const stone = (s: number, x: number, size: number): void => {
    const wide = land.width(s);
    const on = Math.abs(x) < wide + 0.3;
    // On the way itself they only cover the edge, and nearly nothing where she runs.
    const top = on ? land.ground(s) + random.range(-0.3, 0.4 * Math.min(1, Math.abs(x) / 7)) : reach.level(s) + random.range(0.25, 1.1) * size;
    p.set(random.pick(p.boulders), s, x, top - size * 1.25, size, size < 1);
  };
  const { from, to, left, right } = reach;
  if (left < -land.width(from) + 0.5 || right > land.width(from) - 0.5) {
    for (const end of [from, to]) {
      if (end === from ? land.hole(from - 1, 0) : land.hole(to + 1, 0)) continue;
      const out = end === from ? -1 : 1;
      if (Math.abs(land.ground(end + out) - reach.level(end)) > 3) continue;
      for (let x = left; x < right; x += random.range(0.7, 2.3) * (Math.abs(x) < 3 ? 1.6 : 1)) stone(end - out * random.range(-0.2, 0.7), x, 0.42 + 0.8 * random.next() ** 1.6);
    }
  }
  for (const [edge, out] of [[left, -1], [right, 1]] as const) {
    for (let s = from + 0.5; s < to; s += random.range(0.7, 2.2) + (random.next() < 0.2 ? 3 : 0)) {
      if (land.hole(s, edge + out * 1.5)) continue;
      const size = 0.45 + 1.15 * random.next() ** 1.8;
      const inner = Math.abs(edge) < land.width(s) + 1.5;
      const x = edge - out * random.range(0, 0.9);
      stone(s, x, inner ? size * 0.7 : size);
      if (reach.rough > 0.2 && random.next() < 0.6) p.wade(s, x, reach.level(s), size * (inner ? 0.75 : 1.05), reach.rough);
    }
  }
  // A few rocks in the water beside the way.
  for (let s = from + 3; s < to - 3; s += random.range(5, 11)) {
    const x = random.range(left + 1.5, right - 1.5);
    if (Math.abs(x) < land.width(s) + 1.2 || reach.rough < 0.2) continue;
    const size = random.range(0.8, 1.7);
    p.set(random.pick(p.boulders), s, x, reach.level(s) + size * random.range(0.1, 0.5) - size * 1.25, size, false);
    p.wade(s, x, reach.level(s), size * 1.15, reach.rough);
  }
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
