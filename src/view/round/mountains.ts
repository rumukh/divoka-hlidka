import * as THREE from 'three';

import { fbm, noise3, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { FlightPath } from '../../core/path';
import { surface } from '../surface';
import { lerp, tone } from './shapes';

/** Mountains far behind everything: rocky massifs with snow in their gullies. Where the climate of the round has snow, it lies on them by itself. */

export interface PeakLook {
  /** Half size on the ground, and height. */
  radius: number;
  tall: number;
  seed: number;
  /** How many summits, and how steep they are: 1 = a cone. */
  summits?: number;
  steep?: number;
  /** Cells along one side. */
  fine?: number;
  /** Colours of the rock: in the shade of its gullies and on its edges. */
  dark?: string;
  light?: string;
}

const ridged = (x: number, y: number, z: number): number => {
  let sum = 0;
  let weight = 1;
  let amplitude = 0.5;
  let f = 1;
  for (let i = 0; i < 5; i++) {
    let n = 1 - Math.abs(noise3(x * f + i * 7.3, y, z * f - i * 3.1) * 2 - 1);
    n = n * n * weight;
    weight = Math.min(1, Math.max(0, n * 1.7));
    sum += n * amplitude;
    amplitude *= 0.52;
    f *= 2.07;
  }
  return sum;
};

/** One massif. Its origin is in the middle of its foot. */
export function peak({ radius, tall, seed, summits = 3, steep = 1.25, fine = 64, dark = '#54607e', light = '#a9a3b4' }: PeakLook): THREE.BufferGeometry {
  const random = new Random(`peak${seed}`);
  const tops = Array.from({ length: summits }, (_, i) => {
    const a = random.range(0, 6.28);
    const out = i === 0 ? 0 : random.range(0.22, 0.5);
    return { x: Math.cos(a) * out, z: Math.sin(a) * out * 0.8, high: i === 0 ? 1 : random.range(0.5, 0.86), wide: i === 0 ? 0.95 : random.range(0.45, 0.7) };
  });
  const height = (u: number, v: number): number => {
    // The outline is ragged, and ridges run down from every summit.
    const wu = u + fbm(u * 2.2 + seed, 3, v * 2.2, 3) * 0.14;
    const wv = v + fbm(u * 2.2, 9 + seed, v * 2.2, 3) * 0.14;
    let most = 0;
    for (const { x, z, high, wide } of tops) most = Math.max(most, high * Math.max(0, 1 - Math.hypot(wu - x, wv - z) / wide) ** steep);
    const rough = ridged(u * 2.6 + seed * 1.7, seed, v * 2.6);
    const edge = smooth(1, 0.72, Math.hypot(u, v));
    return tall * edge * (most * (0.6 + 0.62 * rough) + 0.07 * rough * most ** 0.4);
  };
  const n = fine + 1;
  const position = new Float32Array(n * n * 3);
  const uv = new Float32Array(n * n * 2);
  const color = new Float32Array(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const [u, v] = [(i / fine) * 2 - 1, (j / fine) * 2 - 1];
    const k = j * n + i;
    const y = height(u, v);
    position.set([u * radius, y, v * radius], k * 3);
    uv.set([(u + v * 0.6) * radius * 0.35, y * 0.35], k * 2);
  }
  const at = (i: number, j: number): number => position[(Math.min(fine, Math.max(0, j)) * n + Math.min(fine, Math.max(0, i))) * 3 + 1] as number;
  const [low, high] = [tone(dark), tone(light)];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i;
    // Edges are lighter than gullies.
    const bend = (at(i, j) * 4 - at(i - 1, j) - at(i + 1, j) - at(i, j - 1) - at(i, j + 1)) / (tall * 0.07);
    const t = Math.min(1, Math.max(0, 0.45 + bend * 0.5 + fbm(i * 0.21 + seed, j * 0.21, 0, 2) * 0.35));
    color.set([lerp(low.r, high.r, t), lerp(low.g, high.g, t), lerp(low.b, high.b, t)], k * 3);
  }
  const index: number[] = [];
  for (let j = 0; j < fine; j++) for (let i = 0; i < fine; i++) {
    const q = j * n + i;
    // Nothing below the ground.
    if (Math.max(position[q * 3 + 1] as number, position[(q + 1) * 3 + 1] as number, position[(q + n) * 3 + 1] as number, position[(q + n + 1) * 3 + 1] as number) < 0.01) continue;
    if ((i + j) % 2) index.push(q, q + n, q + 1, q + 1, q + n, q + n + 1);
    else index.push(q, q + n, q + n + 1, q, q + n + 1, q + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

export interface Place {
  /** Way position, distance to the right of the way, and world height of its foot. */
  s: number;
  x: number;
  y: number;
  /** Which of the massifs, its size, and its turn. */
  kind: number;
  size: number;
  turn?: number;
}

/** Several massifs along a way. Each geometry is used many times. */
export class Range {
  readonly group = new THREE.Group();
  private readonly all: { mesh: THREE.Mesh; s: number }[] = [];

  constructor(path: FlightPath, kinds: readonly PeakLook[], places: readonly Place[], private readonly ahead = 1300, private readonly back = 260) {
    const shapes = kinds.map(peak);
    const v = new THREE.Vector3();
    for (const { s, x, y, kind, size, turn = 0 } of places) {
      const mesh = new THREE.Mesh(shapes[kind % shapes.length] as THREE.BufferGeometry, surface('rock', 'far'));
      path.point(s, x, 0, v);
      mesh.position.set(v.x, y, v.z);
      mesh.scale.set(size, size, size);
      mesh.rotation.y = turn;
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.name = 'peak';
      this.group.add(mesh);
      this.all.push({ mesh, s });
    }
  }

  update(s: number): void {
    for (const each of this.all) each.mesh.visible = each.s > s - this.back && each.s < s + this.ahead;
  }

  dispose(): void {
    for (const { mesh } of this.all) mesh.geometry.dispose();
  }
}
