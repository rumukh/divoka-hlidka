import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import { useClimate } from '../../surface';
import { ice, iceMaterial } from '../ice';
import { bough, cushion, join, lerp, mottled, part, tone } from '../shapes';
import type { CoverMaker } from '../things';
import { mound } from '../winter-props';

/** Single things of round 7: slides of ice, a fallen tree, the lights around the rink, and a drift as deep as a house. */

const SNOW = tone('#ffffff');

/** Makes things that never dissolve in front of the camera. */
export function solid<T>(make: () => T): T {
  useClimate({ snow: true });
  const made = make();
  useClimate({ clear: true, snow: true });
  return made;
}

/** How deep the drift is: flat on top, soft at the edges. */
export const DRIFT = 2.15;

/** A drift into which one can fall without being seen again. */
export const bigdrift: CoverMaker = (room, { random }) => {
  const seed = random.range(0, 50);
  const root = new THREE.Group();
  root.add(solid(() => part(mound(room.halfX + 3, room.halfS + 2.6, (x, z) => DRIFT * (1 - smooth(0.52, 1, Math.hypot(x, z))) * (1 + 0.3 * smooth(0.35, 0.8, Math.hypot(x, z)) * fbm(x * 3 + seed, z * 3, 0, 3)), 40, 1.5), 'snow')));
  return root;
};

/** Gives the world position of a place at a real height. */
export type Point = (s: number, x: number, y: number, out?: THREE.Vector3) => THREE.Vector3;

/** Pieces of a slide that follow each other become one smooth band of ice between two walls of snow. */
export function slideBand(run: readonly Solid[], ground: (s: number) => number, point: Point): { root: THREE.Group; from: number; to: number } {
  const first = run[0] as Solid;
  const last = run[run.length - 1] as Solid;
  const [from, to] = [first.s - first.halfS, last.s + last.halfS];
  const line = new THREE.CatmullRomCurve3([new THREE.Vector3(from, 0, first.x), ...run.map(({ s, x }) => new THREE.Vector3(s, 0, x)), new THREE.Vector3(to, 0, last.x)]);
  const count = Math.round((to - from) / 1.4);
  const half = first.halfX;
  // Across: outer foot of the wall, its top, the edge of the ice, the ice itself, and the same again.
  const profile = [[-half - 1.7, -0.1], [-half - 0.75, 0.52], [-half - 0.1, 0.16], [-half + 0.5, 0.07], [0, 0.07], [half - 0.5, 0.07], [half + 0.1, 0.16], [half + 0.75, 0.52], [half + 1.7, -0.1]] as const;
  const origin = point(from, 0, ground(from)).clone();
  const v = new THREE.Vector3();
  const make = (columns: readonly (readonly [number, number])[], white: (i: number) => number, light: number): THREE.BufferGeometry => {
    const position: number[] = [];
    const color: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= count; j++) {
      const s = lerp(from, to, j / count);
      const { z: x } = line.getPoint(j / count);
      const fade = Math.min(1, j / 4, (count - j) / 4);
      columns.forEach(([dx, y], i) => {
        point(s, x + dx, ground(s) + (y > 0.1 ? y * fade * (0.85 + 0.3 * fbm(s * 0.3, i, 0, 2)) + 0.04 : y), v).sub(origin);
        position.push(v.x, v.y, v.z);
        color.push(white(i), 1, light);
        uv.push(dx, s);
      });
      if (j < count) for (let i = 0; i < columns.length - 1; i++) {
        const q = j * columns.length + i;
        index.push(q, q + 1, q + columns.length, q + 1, q + columns.length + 1, q + columns.length);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeVertexNormals();
    return g;
  };
  const root = new THREE.Group();
  root.add(part(join([make(profile.slice(0, 4), () => 1, 1), make(profile.slice(5), () => 1, 1)]), 'snow'));
  root.add(ice(make(profile.slice(2, 7), (i) => (i === 0 || i === 4 ? 0.9 : 0), 0.12), iceMaterial({ dust: 0.2, skates: 0.5 })));
  root.position.copy(origin);
  return { root, from, to };
}

/** A spruce that has fallen from one rock to the other, `reach` to each side. The wind blows the snow off it. */
export function fallenTree(reach: number, seed: number): THREE.Group {
  const random = new Random(`fallen${seed}`);
  const bark = tone('#6e5242');
  const root = new THREE.Group();
  root.add(part(bough([[-reach, -1.4, 0.6], [-reach * 0.4, 0.2, 0], [reach * 0.4, 0.5, -0.3], [reach, -0.4, 0.2]], (t) => 0.62 - 0.26 * t, (_t, _a, p, out) => mottled(out, bark, p, 0.24, 0.8), { sides: 11, rows: 26, rough: 0.09 }), 'bark', 'still'));
  const pads: THREE.BufferGeometry[] = [];
  for (let x = -reach + 1; x < reach - 1; x += random.range(1.4, 2.6)) pads.push(cushion(random.range(0.8, 1.4), 0.42, random, SNOW, { x, y: 0.68 - 0.9 * (x / reach) ** 2, thick: 0.34 }));
  root.add(part(join(pads), 'snow'));
  return root;
}

/** Whoever cuts a hole into the ice marks it with twigs, so that nobody falls in. */
export function holeMarks(seed: number): THREE.Group {
  const random = new Random(`hole${seed}`);
  const twigs: THREE.BufferGeometry[] = [];
  const rags: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2 + 0.3;
    const [x, z] = [Math.cos(a) * 2.9, Math.sin(a) * 2.9];
    twigs.push(bough([[x, -0.2, z], [x * 1.02, 0.8, z], [x * 1.05, 1.7, z * 1.02]], (t) => 0.06 * (1 - 0.6 * t), (_t, _a, p, out) => mottled(out, tone('#6b4d36'), p), { sides: 5, rows: 5 }));
    rags.push(cushion(0.24, 0.1, random, tone(i % 2 ? '#e2432e' : '#ffc21a'), { x: x * 1.05 + 0.18, z: z * 1.02, y: 1.4, thick: 0.12 }));
  }
  const root = new THREE.Group();
  root.add(part(join(twigs), 'bark', 'still'), part(join(rags), 'cloth'));
  return root;
}

/** Poles with a line of little coloured lights from one to the next. `spots`: their feet; `gaps`: after these there is no line. */
export function garland(spots: readonly THREE.Vector3[], gaps: readonly number[]): THREE.Group {
  const random = new Random('garland');
  const poles: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  spots.forEach((p, i) => {
    poles.push(bough([[p.x, p.y - 0.3, p.z], [p.x, p.y + 2, p.z], [p.x + 0.05, p.y + 4.1, p.z]], () => 0.11, (_t, _a, q, out) => mottled(out, tone('#7a5a42'), q, 0.2, 1), { sides: 7, rows: 6 }));
    poles.push(cushion(0.2, 0.2, random, SNOW, { x: p.x, z: p.z, y: p.y + 4.12, thick: 0.18 }));
    const next = spots[i + 1];
    if (!next || gaps.includes(i)) return;
    const at = (t: number, up = 0): THREE.Vector3 => new THREE.Vector3(lerp(p.x, next.x, t), lerp(p.y, next.y, t) + 3.95 - 1.1 * Math.sin(t * Math.PI) + up, lerp(p.z, next.z, t));
    for (let k = 1; k < 12; k++) {
      const { x, y, z } = at(k / 12, -0.14);
      const color = tone(['#ff6a4a', '#ffc53d', '#6fd36a', '#5aa8ff'][k % 4] as string);
      const g = new THREE.IcosahedronGeometry(0.13, 1).translate(x, y, z);
      g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => color.toArray()).flat(), 3));
      lights.push(g);
    }
    poles.push(bough([0, 0.25, 0.5, 0.75, 1].map((t) => at(t).toArray() as [number, number, number]), () => 0.025, (_t, _a, _q, out) => out.copy(tone('#3a3230')), { sides: 4, rows: 16, rough: 0 }));
  });
  const root = new THREE.Group();
  root.add(part(join(poles), 'cloth'), part(join(lights), 'cap'));
  return root;
}
