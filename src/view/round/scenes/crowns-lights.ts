import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import { lantern, roundWindow } from '../houses';
import { group } from '../pieces';
import { board, bough, disc, join, mottled, part, tone, turned, type Vec } from '../shapes';
import { cord, lashing } from './brook-kit';
import { slopeOf } from './crowns-built';
import { cone } from './crowns-nature';

/** What hangs in the crowns: large lanterns with six sides, bird houses with a light, cones. The origin is the end of the bough. */

const BRASS = '#7a5a44';
const GLOW = '#ffb648';

/** A lantern with a roof. The origin is its ring; its light is `LIGHT * size` below that. */
export const LIGHT = 1.5;
export function bigLantern(size = 1): THREE.Group {
  const metal: THREE.BufferGeometry[] = [];
  const paint = (color: string) => (_i: number, _a: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, tone(color), p, 0.16, 3);
  metal.push(turned([0, 0, 0], [[-0.28, 0.1], [-0.36, 0.24], [-0.5, 0.42], [-0.72, 0.86], [-0.8, 0.9], [-0.84, 0.78]], paint('#8a5c48'), { sides: 6 }));
  metal.push(turned([0, 0, 0], [[-2.3, 0.02], [-2.3, 0.74], [-2.18, 0.8], [-2.08, 0.66]], paint(BRASS), { sides: 6 }));
  const ring: Vec[] = Array.from({ length: 13 }, (_, i) => [Math.cos((i / 12) * Math.PI * 2) * 0.17, -0.12 + Math.sin((i / 12) * Math.PI * 2) * 0.17, 0]);
  metal.push(bough(ring, () => 0.045, (_t, _a, _p, out) => out.copy(tone(BRASS)), { sides: 6, rows: 20, rough: 0 }));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    metal.push(bough([[Math.cos(a) * 0.72, -0.8, Math.sin(a) * 0.72], [Math.cos(a) * 0.68, -1.45, Math.sin(a) * 0.68], [Math.cos(a) * 0.64, -2.12, Math.sin(a) * 0.64]], () => 0.06, (_t, _a, _p, out) => out.copy(tone(BRASS)), { sides: 5, rows: 4, rough: 0 }));
  }
  const panes = turned([0, 0, 0], [[-2.1, 0.6], [-1.75, 0.61], [-1.4, 0.63], [-0.82, 0.68]], (i, _a, _p, out) => out.copy(tone(GLOW)).multiplyScalar([1.15, 1.3, 1, 0.62][i] as number), { sides: 6 });
  const g = group(part(join(metal), 'wood'), part(panes, 'window'));
  g.scale.setScalar(size);
  return g;
}

/** A small bird house, `wide` across, its roof at the origin. */
export function smallHouse(random: Random, wide: number, color: string): THREE.Group {
  const walls: THREE.BufferGeometry[] = [];
  const [w, tall] = [wide / 2, wide * 1.15];
  const n = 4;
  for (let i = 0; i < n; i++) {
    const u = ((i + 0.5) / n) * 2 - 1;
    for (const z of [-1, 1]) {
      walls.push(board([u * w, -tall / 2 - 0.35 + (1 - Math.abs(u)) * 0.24 * wide, z * w], [(w * 2) / n - 0.02, tall + (1 - Math.abs(u)) * 0.5 * wide, 0.1], tone(color), { shift: i }));
      walls.push(board([z * w, -tall / 2 - 0.4, u * w], [0.1, tall, (w * 2) / n - 0.02], tone(color), { shift: i + 3 }));
    }
  }
  walls.push(board([0, -tall - 0.42, 0], [wide + 0.4, 0.14, wide + 0.4], tone('#6a4632')));
  walls.push(bough([[0, -tall * 0.92, w], [0, -tall * 0.92, w + 0.4], [0, -tall * 0.9, w + 0.8]], () => 0.07, (_t, _a, p, out) => mottled(out, tone('#a87c50'), p), { sides: 6, rows: 4, rough: 0 }));
  const roof: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) roof.push(...slopeOf(random, side, w * 1.5, w * 1.02, wide * 1.42, 0.12));
  roof.push(board([0, 0.14, 0], [0.24, 0.12, wide * 1.46], tone('#5c3c3c'), { bevel: 0.04 }));
  const window = roundWindow(wide * 0.24, { frame: '#6a4632' });
  window.position.set(0, -tall * 0.5, w + 0.12);
  return group(part(join(walls), 'wood'), part(join(roof), 'roof'), window);
}

/** What can hang on a bough, and how far below its end the light is. */
export interface Hanging {
  name: string;
  light: number;
  glow: number;
}

/** Registers them: lanterns on short and on long ropes, houses with a lantern below, a bunch of cones, and the lantern of a post. */
export function hangings(register: (name: string, object: THREE.Object3D) => void, random: Random): { lights: Hanging[]; houses: Hanging[]; cones: string; post: string } {
  const rope = (long: number): THREE.Mesh => part(join([cord([0, 0.5, 0], [0, -long, 0], 0, 0.075), lashing([0, -0.1, 0], 0.42, 4), lashing([0, -long + 0.3, 0], 0.12, 3)]), 'cloth');
  const lights = [3.4, 6].map((long, i) => {
    const light = bigLantern(1.12);
    light.position.y = -long;
    const name = `crown lantern ${i}`;
    register(name, group(rope(long), light));
    return { name, light: long + LIGHT * 1.12, glow: 1 };
  });
  const houses = [4.2, 2.6].map((long, i) => {
    const house = smallHouse(random, i ? 2.3 : 2, i ? '#b8845a' : '#c8965e');
    house.position.y = -long;
    house.rotation.y = i ? 0.5 : -0.35;
    const below = long + (i ? 3.4 : 3);
    const light = bigLantern(0.72);
    light.position.y = -below - 0.7;
    const name = `crown house ${i}`;
    register(name, group(rope(long), house, part(cord([0, -below + 0.4, 0], [0, -below - 0.75, 0], 0, 0.06), 'cloth'), light));
    return { name, light: below + 0.7 + LIGHT * 0.72, glow: 0.8 };
  });
  register('crown cones', group(part(join([cone([0, 0, 0], 0.75, random), cone([0.7, 0.1, 0.3], 0.62, random), cone([-0.4, 0.15, -0.5], 0.66, random)]), 'bark', 'still'), part(disc([0, 0.02, 0], [0, 1, 0], 0.1, tone(BRASS), tone(BRASS), 6), 'bark', 'still')));
  register('crown post', lantern({ size: 1.8 }));
  return { lights, houses, cones: 'crown cones', post: 'crown post' };
}
