import * as THREE from 'three';

import type { Entity } from '../../game/types';
import { type Bench, block, circle, CLOTH, disc, emblem, GOLD, IRON, plate, WOOD } from './town-kit';

/** Obstacles that several flights of the town have in common. Each is as large as what hurts. */

/** Signs of shops on an iron arm, from the wall of a house to the free end. */
export function signboards(bench: Bench, e: Entity, width: number): void {
  const metal = bench('metal');
  const wood = bench('wood');
  const gold = bench('gold');
  const left = e.low < -50;
  const end = left ? e.high : e.low;
  const way = left ? -1 : 1;
  const long = width + 5 - way * end;
  const r = e.radius;
  const top = r * 0.92;
  metal.tube([[end, top, 0], [end + way * long, top, 0]], 0.09, 6, IRON[1] as THREE.Color);
  metal.tube(Array.from({ length: 12 }, (_, i) => {
    const a = (i / 11) * Math.PI * 1.7;
    return [end - way * (0.05 + Math.sin(a) * 0.28), top + 0.28 - Math.cos(a) * 0.28, 0] as const;
  }), 0.05, 5, IRON[1] as THREE.Color);
  const size = r * 1.62;
  const count = Math.ceil((long - 1) / (size + 0.3));
  for (let i = 0; i < count; i++) {
    const x = end + way * (size / 2 + 0.12 + i * (size + 0.3));
    const y = -r + size / 2 + 0.05;
    const kind = (e.id + i * 5) % 6;
    const board = CLOTH[[2, 0, 4, 5, 6, 2][kind] as number] as THREE.Color;
    for (const dx of [-0.35, 0.35]) metal.tube([[x + dx * size, top, 0], [x + dx * size, y + size / 2, 0]], 0.04, 4, IRON[1] as THREE.Color);
    if (kind % 2) {
      plate(wood, disc(x, y, size / 2, 20), 0.14, 0.28, board, 1);
      gold.tube(circle(x, y, size / 2, 24, 0.1), 0.11, 6, GOLD[0] as THREE.Color, { closed: true });
    } else {
      block(wood, x, y - size / 2, 0, size * 0.94, size, 0.28, board, 0.08, i);
      const [a, b] = [size * 0.45, size * 0.48];
      for (const [p, q] of [[[-1, -1], [1, -1]], [[-1, 1], [1, 1]], [[-1, -1], [-1, 1]], [[1, -1], [1, 1]]] as const) gold.beam([x + p[0] * a, y + p[1] * b, 0.12], [x + q[0] * a, y + q[1] * b, 0.12], 0.13, 0.14, GOLD[0] as THREE.Color, 0.03);
    }
    emblem(gold, kind, x, y, size * 0.34, 0.24);
  }
}

/** A beam of an attic with iron bands. */
export function timber(bench: Bench, long: number, r: number, seed: number): void {
  const wood = bench('wood');
  wood.beam([-long, 0, 0], [long, 0, 0], r * 2, r * 2, WOOD[1] as THREE.Color, 0.16, seed);
  for (const x of [-long * 0.62, 0, long * 0.62]) block(bench('metal'), x, -r - 0.05, 0, 0.42, r * 2 + 0.1, r * 2 + 0.12, IRON[0] as THREE.Color, 0.05);
}

/** What a bell hangs on: its yoke, and an iron frame that reaches up to a beam `long` above its middle. `scale`: 1 = a bell with a radius of 3. */
export function yoke(bench: Bench, r: number, scale: number, long: number): void {
  const metal = bench('metal');
  const wood = bench('wood');
  const y = 3.4 * scale;
  wood.beam([-r * 0.86, y, 0], [r * 0.86, y, 0], 0.8, 0.9, WOOD[1] as THREE.Color, 0.1);
  wood.beam([0, y, -0.1], [0, long, -0.1], 0.34, 0.34, WOOD[2] as THREE.Color, 0.05);
  for (const x of [-0.62, 0.62]) metal.beam([x * r, y, 0], [x * 0.5, long, 0], 0.22, 0.22, IRON[1] as THREE.Color, 0.03);
  for (let k = 0; k < 4; k++) metal.beam([-0.6 * r * (1 - k * 0.18), y + 0.9 + k * 1.5, 0], [0.6 * r * (1 - k * 0.18), y + 0.9 + k * 1.5, 0], 0.2, 0.16, IRON[1] as THREE.Color, 0.03);
}
