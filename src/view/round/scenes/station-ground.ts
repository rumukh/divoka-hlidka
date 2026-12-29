import * as THREE from 'three';

import { type Tone, tones } from '../../mesher';
import { SAND } from './station-house';
import { CREAM, IRON } from './station-kit';
import { type Corner, type LineOptions, lines, type Site, spot } from './station-site';

/** Pavement, edges of platforms, and other ground that is not the country itself. */

const KERB = tones('#b3a9a6', '#8d8488');

/**
 * A level piece of ground with the stones of the way itself. `outline`: rows of places on both sides, [s, x left, x right], as the ground
 * goes on along the way.
 */
export function pavement(site: Site, rows: readonly (readonly [s: number, left: number, right: number])[], y: (s: number) => number, bare = 0): void {
  const { land } = site;
  const position: number[] = [];
  const index: number[] = [];
  const v = new THREE.Vector3();
  const n = 5;
  rows.forEach(([s, left, right], j) => {
    for (let i = 0; i < n; i++) {
      spot(land, s, left + ((right - left) * i) / (n - 1), y(s), v);
      position.push(v.x, v.y, v.z);
      if (j < rows.length - 1 && i < n - 1) {
        const q = j * n + i;
        index.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
    }
  });
  site.still(ground(site, position, index, 1 - bare), (rows[0] as readonly number[])[0] as number, (rows[rows.length - 1] as readonly number[])[0] as number);
}

/** A level mesh of the ground of the country; `way` 1 = as on the way itself. */
function ground(site: Site, position: readonly number[], index: readonly number[], way: number): THREE.Mesh {
  const count = position.length / 3;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(count * 3).map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(count * 3).fill(1), 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  g.setAttribute('aWay', new THREE.BufferAttribute(new Float32Array(count).fill(way), 1));
  g.setIndex([...index]);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, site.country.material);
  mesh.userData.own = true;
  return mesh;
}

/** The pavement around a round pit: rows of places from the pit outwards. */
export function plate(site: Site, rows: readonly (readonly THREE.Vector3[])[], s: number, reach: number): void {
  const n = (rows[0] as readonly unknown[]).length;
  const position: number[] = [];
  const index: number[] = [];
  rows.forEach((row, j) =>
    row.forEach((p, i) => {
      position.push(p.x, p.y, p.z);
      if (j === rows.length - 1 || i === n - 1) return;
      const q = j * n + i;
      index.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
    }),
  );
  site.still(ground(site, position, index, 1), s - reach, s + reach);
}

/** Pavement beside the way, `x0` to `x1` beyond its edge. */
export function strip(site: Site, from: number, to: number, side: -1 | 1, x0: number, x1: number, y = 0.03): void {
  const { land } = site;
  const rows: [number, number, number][] = [];
  for (let s = from; s < to + 3; s += 6) {
    const at = Math.min(s, to);
    const w = land.width(clamp(at, 0, land.path.length));
    rows.push(side > 0 ? [at, w + x0, w + x1] : [at, -w - x1, -w - x0]);
  }
  for (let i = 0; i < rows.length - 1; i += 22) pavement(site, rows.slice(i, i + 23), (s) => land.ground(clamp(s, 0, land.path.length)) + y);
}

/** The edge of a platform beside the way: a kerb with a white line, and the wall down to the tracks. */
export function edge(site: Site, from: number, to: number, side: -1 | 1, deep = 2.6): void {
  const right: readonly Corner[] = [[-0.75, 0.05], [0.5, 0.05], [0.62, -0.08], [0.5, -0.32], [0.4, -0.34], [0.4, -deep]];
  const line: readonly Corner[] = [[-1.5, 0.045], [-1.1, 0.045]];
  const turned = (corners: readonly Corner[]): Corner[] => (side > 0 ? [...corners] : [...corners].reverse().map(([x, y]) => [-x, y]));
  along(site, from, to, side, [
    { stuff: 'stone', tone: KERB[0] as Tone, corners: turned(right) },
    { stuff: 'cloth', tone: CREAM[0] as Tone, corners: turned(line), light: 0.9 },
  ]);
}

/** `lines` whose cross-section counts from the edge of the way. */
export function along(site: Site, from: number, to: number, side: -1 | 1, parts: Parameters<typeof lines>[3], o: LineOptions = {}): void {
  lines(site, from, to, parts, { ...o, x: (s) => side * site.land.width(clamp(s, 0, site.land.path.length)) });
}

/** Another platform, beyond the tracks: `x0` to `x1` from the edge of the way. */
export function platform(site: Site, from: number, to: number, side: -1 | 1, x0: number, x1: number, deep = 2.6): void {
  const [a, b] = side > 0 ? [x0, x1] : [-x1, -x0];
  along(site, from, to, side, [
    { stuff: 'stone', tone: KERB[1] as Tone, corners: [[a, -deep], [a, -0.3], [a - 0.2, -0.28], [a - 0.2, 0.03], [a + 0.9, 0.05]] },
    { stuff: 'stone', tone: KERB[1] as Tone, corners: [[b - 0.9, 0.05], [b + 0.2, 0.03], [b + 0.2, -0.28], [b, -0.3], [b, -deep]] },
    { stuff: 'cloth', tone: CREAM[0] as Tone, corners: [[a + 1.1, 0.045], [a + 1.5, 0.045]], light: 0.9 },
    { stuff: 'cloth', tone: CREAM[0] as Tone, corners: [[b - 1.5, 0.045], [b - 1.1, 0.045]], light: 0.9 },
  ]);
  strip(site, from, to, side, x0 + 0.7, x1 - 0.7, 0.035);
}

/** A low wall with a fence of iron on it, `far` beyond the edge of the way. */
export function fence(site: Site, from: number, to: number, side: -1 | 1, far: number): void {
  const out = side * far;
  along(site, from, to, side, [
    { stuff: 'stone', tone: SAND[1] as Tone, corners: [[out - 0.4, -3], [out - 0.4, 1.1], [out - 0.55, 1.15], [out - 0.55, 1.4], [out + 0.55, 1.4], [out + 0.55, 1.15], [out + 0.4, 1.1], [out + 0.4, -3]] },
    { stuff: 'metal', tone: IRON[1] as Tone, corners: [[out - 0.08, 3.1], [out - 0.08, 3.26], [out + 0.08, 3.26], [out + 0.08, 3.1], [out - 0.08, 3.1]] },
    { stuff: 'metal', tone: IRON[1] as Tone, corners: [[out - 0.06, 1.9], [out - 0.06, 2], [out + 0.06, 2], [out + 0.06, 1.9], [out - 0.06, 1.9]] },
  ]);
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
