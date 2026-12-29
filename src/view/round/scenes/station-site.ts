import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import type { MoonShadow } from '../../surface';
import type { Country } from '../country';
import type { Steam } from '../steam';
import type { Mirrors } from '../wet';
import { Bench } from './station-kit';

/** What the builders of the station get to work with: the way, the library, and places to put things. */
export interface Site {
  assets: Assets;
  land: Land;
  country: Country;
  random: Random;
  shadow: MoonShadow | null;
  mirrors: Mirrors;
  steam: Steam;
  /** Puts a model of the library at a real height. Without a turn it looks back along the way, towards whoever comes. */
  put(model: string, s: number, x: number, y: number, turn?: number, scale?: number | [number, number, number]): void;
  /** The same at a point of the world. */
  world(model: string, s: number, at: THREE.Vector3, turn: number, scale: number | [number, number, number]): void;
  lamp(at: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power?: number, flicker?: number, halo?: number): void;
  /** Adds something that never moves, and hides it while it is far away. */
  still(root: THREE.Object3D, from: number, to: number): void;
  /** Way position of a zone. */
  zone(name: string): { from: number; to: number; long: number };
}

/** Angle for a model at `s` that looks across the way: from the left side to the right (-1), or from the right side to the left (1). */
export const across = (land: Land, s: number, side: number): number => -land.path.heading(s) - (side * Math.PI) / 2;

/** World point in way space at a real height. */
export function spot(land: Land, s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
  land.path.point(s, x, 0, out);
  out.y = y;
  return out;
}

/** A place of a cross-section: to the right, and upwards from the height of the line. */
export type Corner = readonly [x: number, y: number];

export interface LineOptions {
  /** Distance of the rows. */
  step?: number;
  /** Height from which the cross-section counts; otherwise that of the ground. */
  y?: (s: number) => number;
  /** Where on the way it lies; otherwise in its middle. */
  x?: (s: number) => number;
  light?: number;
  /** Hidden while it is far away: pieces of this length. */
  piece?: number;
}

/**
 * Draws cross-sections along the way: platforms, walls, cornices, roofs, wires. Seen along the way their corners go clockwise around whatever
 * is solid. Everything with the same ends is one thing.
 */
export function lines(site: Site, from: number, to: number, parts: readonly { stuff: string; tone: Tone; corners: readonly Corner[]; light?: number }[], o: LineOptions = {}): void {
  const { land } = site;
  const { step = 4, piece = 130 } = o;
  const high = o.y ?? ((s: number) => land.ground(s));
  const [a, b] = [new THREE.Vector3(), new THREE.Vector3()];
  const point = (s: number, [x, y]: Corner, out: THREE.Vector3): Point => {
    spot(land, s, x + (o.x?.(s) ?? 0), high(s) + y, out);
    return [out.x, out.y, out.z];
  };
  for (let start = from; start < to - 0.01; start += piece) {
    const end = Math.min(to, start + piece);
    const rows = Math.max(1, Math.round((end - start) / step));
    const bench = new Bench();
    for (const { stuff, tone, corners, light = o.light ?? 1 } of parts) {
      const m = bench.of(stuff);
      let run = 0;
      for (let i = 0; i < corners.length - 1; i++) {
        const [p, q] = [corners[i] as Corner, corners[i + 1] as Corner];
        for (let k = 0; k < rows; k++) {
          const [s0, s1] = [start + ((end - start) * k) / rows, start + ((end - start) * (k + 1)) / rows];
          m.quad([point(s0, p, a), point(s0, q, b), point(s1, q, a), point(s1, p, b)], tone, light, [run, -s0]);
        }
        run += Math.hypot(q[0] - p[0], q[1] - p[1]);
      }
    }
    site.still(bench.root(), start, end);
  }
}

/** Calls `each` in equal steps from one place to the other, in the middle of every step. */
export function every(from: number, to: number, step: number, each: (s: number, i: number, wide: number) => void): void {
  const count = Math.max(1, Math.round((to - from) / step));
  const wide = (to - from) / count;
  for (let i = 0; i < count; i++) each(from + (i + 0.5) * wide, i, wide);
}
