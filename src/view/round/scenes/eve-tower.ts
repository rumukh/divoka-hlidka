import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { fuse } from '../fuse';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import { bare, flame, icicles, type Shine, shines, snowBlock, strung } from './eve-kit';
import { WARM } from './eve-lights';
import { alive, type Bench, box, BRASS, COPPER, curved, each, IRON, made, mix, nth, OAK, PINE, RED, ring, STONES, TAU } from './lodge-kit';

/** The bell tower: open on both sides, with bells from the largest to the smallest inside, and the great one below the dome. */

const WALL = tone('#e6cf9f');
const PATINA = [tone('#5a9a86'), tone('#74b49e'), tone('#468070')] as const;

/** Steps in front of the tower, with candles in glasses at both ends. */
export const churchsteps: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const list: Shine[] = [];
  const root = made((bench) => {
    const stone = bench('plaster');
    for (const i of each(3)) box(stone, 0, -tall, -(i * tall) / 3, 0, w * 2 + i, d * 2 + i * 1.4, nth(STONES, i + 1), 0.12, i);
    for (const s of [-1, 1]) for (const i of each(4)) {
      const [x, z] = [s * (w - 0.6 - (i % 2) * 0.7), d - 0.7 - i * 1.7];
      bench('glass').lathe([x, 0, z], [0, 1, 0], [[0, 0.24], [0.6, 0.28]], 10, nth([tone('#e85a4a'), tone('#f0b040')] as Tone[], i));
      bench('cloth').lathe([x, 0, z], [0, 1, 0], [[0, 0.16], [0.4, 0.15], [0.42, 0.001]], 8, tone('#fff4e0'));
      list.push(flame(x, 0.6, z, 1.7, i % 2 ? WARM : '#ff8a4a'));
    }
  });
  return shines(root, list);
};

/** A bell of the carillon below a yoke of oak: she lands on the yoke, and it swings and throws her up. */
export const chime: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  // The higher it hangs, the smaller it is.
  const size = THREE.MathUtils.lerp(2.5, 1.35, THREE.MathUtils.clamp((-below - 2) / 28, 0, 1));
  const side = solid.x < 0 ? -1 : 1;
  const bell = bare(() =>
    made((bench) => {
      const m = bench('gold');
      m.lathe([0, -size * 1.95, 0], [0, 1, 0], curved([[0, size * 1.02], [0.1 * size, size], [0.5 * size, size * 0.76], [1.1 * size, size * 0.64], [1.5 * size, size * 0.52], [1.7 * size, size * 0.2]], 3), 30, (t) => (t < 0.12 || (t > 0.3 && t < 0.36) || (t > 0.62 && t < 0.7) ? BRASS[3] as Tone : BRASS[1] as Tone));
      m.tube(ring(0, -size * 1.3, 0, size * 0.8, 26), 0.07, 5, BRASS[3] as Tone, { closed: true });
      bench('metal').ball(0, -size * 2, 0, size * 0.2, IRON[3] as Tone, 10, 8);
    }),
  );
  const yoke = bare(() =>
    made((bench) => {
      const wood = bench('wood');
      for (const i of each(5)) box(wood, 0, -0.3, 0, mix(-d + 0.5, d - 0.5, i / 4), w * 2, (d * 2) / 5 - 0.06, nth(OAK, i * 3), 0.07, i);
      for (const s of [-1, 1]) box(bench('metal'), s * (w - 0.5), -0.36, 0.03, 0, 0.3, d * 2 + 0.06, IRON[1] as Tone, 0.04);
      bench('cloth').lathe([0, 0, 0], [0, 1, 0], [[0, w * 0.62], [0.08, w * 0.62], [0.12, w * 0.5], [0.121, 0.001]], 26, RED[1] as Tone);
      bench('gold').tube(ring(0, 0.06, 0, w * 0.62, 26), 0.07, 5, BRASS[3] as Tone, { closed: true });
    }),
  );
  const beam = made((bench) => {
    // A strong beam from wall to wall carries it, with braces.
    const wood = bench('wood');
    for (const z of [-d + 0.7, d - 0.7]) {
      wood.beam([side * (10 - Math.abs(solid.x)), -0.75, z], [-side * w, -0.75, z], 0.5, 0.5, OAK[2] as Tone, 0.08);
      wood.beam([side * (10 - Math.abs(solid.x)), -4.4, z], [side * (w - 0.6), -0.9, z], 0.4, 0.4, OAK[1] as Tone, 0.07);
    }
  });
  const root = group(beam, yoke, bell);
  return alive(root, [bell, yoke], (now, _dt, _away, kick) => {
    const k = kick > 0 ? kick : 0;
    bell.rotation.x = 0.02 * Math.sin(now * 0.9 + solid.id) + 0.6 * k * Math.sin((1 - k) * 16);
    yoke.position.y = -0.5 * k * k * Math.max(0, Math.cos((1 - k) * 10));
  });
};

/** Half way up: a floor of boards with ropes, a ladder and an old clock face that leans on the wall. */
export const loft: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = bare(() =>
    made((bench) => {
      const wood = bench('wood');
      for (const i of each(16)) box(wood, mix(-w + 0.55, w - 0.55, i / 15), -0.32, 0, 0, (w * 2) / 16 - 0.05, d * 2, nth(PINE, i * 5), 0.06, i * 2);
      for (const z of [-d + 0.6, 0, d - 0.6]) box(wood, 0, -1, -0.3, z, w * 2, 0.6, OAK[2] as Tone, 0.08, z);
      // Coils of rope, a face of the clock from the old days, candles on a barrel.
      for (const r of each(5)) bench('cloth').tube(ring(-w + 2, 0.12 + r * 0.2, -d + 2.2, 0.95 - 0.06 * r, 20), 0.12, 6, tone('#cfa86a'), { closed: true });
      bench('wood').lathe([w - 2, 0, -d + 2], [0, 1, 0], [[0, 0.8], [0.8, 1], [1.7, 0.82], [1.72, 0.001]], 16, OAK[0] as Tone);
      for (const [x, z] of [[w - 2.2, -d + 2], [w - 1.7, -d + 1.8]] as const) {
        bench('cloth').lathe([x, 1.7, z], [0, 1, 0], [[0, 0.14], [0.6, 0.13], [0.62, 0.001]], 8, tone('#fff4e0'));
        list.push(flame(x, 2.5, z, 2.4));
      }
      bench('skin').lathe([-w + 0.7, 2.2, 1.4], [1, 0.16, 0], [[0, 2.1], [0.12, 2.1], [0.14, 0.001]], 30, tone('#f0e2c0'));
      for (const i of each(12)) {
        const a = (i / 12) * TAU;
        bench('metal').beam([-w + 0.92, 2.2 + Math.cos(a) * 1.6, 1.4 + Math.sin(a) * 1.6], [-w + 0.92, 2.2 + Math.cos(a) * 1.9, 1.4 + Math.sin(a) * 1.9], 0.1, 0.1, IRON[2] as Tone, 0.01);
      }
      for (const [a, l] of [[0.9, 1.3], [3.6, 1.7]] as const) bench('metal').beam([-w + 0.96, 2.2, 1.4], [-w + 0.96, 2.2 + Math.cos(a) * l, 1.4 + Math.sin(a) * l], 0.12, 0.1, IRON[2] as Tone, 0.02);
    }),
  );
  return shines(root, list);
};

/** The gallery below the great bell, with a balustrade of stone on both sides. */
export const gallery: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = made((bench) => {
    const stone = bench('plaster');
    box(stone, 0, -1.1, 0, 0, w * 2 + 0.6, d * 2 + 0.4, STONES[1] as Tone, 0.16);
    box(stone, 0, -1.7, -1.1, 0, w * 2, d * 2 - 0.4, STONES[2] as Tone, 0.12);
    for (const s of [-1, 1]) {
      const x = s * (w - 0.5);
      for (const i of each(9)) stone.lathe([x, 0, mix(-d + 0.7, d - 0.7, i / 8)], [0, 1, 0], [[0, 0.26], [0.16, 0.26], [0.2, 0.14], [0.6, 0.27], [1.05, 0.13], [1.2, 0.22]], 9, nth(STONES, i));
      box(stone, x, 1.2, 1.5, 0, 0.7, d * 2, STONES[3] as Tone, 0.08, s);
      for (const z of [-d + 0.3, d - 0.3]) box(stone, x, 0, 1.9, z, 0.9, 0.9, STONES[1] as Tone, 0.1, z);
      list.push(...strung(bench, [x - s * 0.4, 1.3, d - 0.6], [x - s * 0.4, 1.3, -d + 0.6], 0.5, 1));
    }
    icicles(bench, [-w, -1.1, -d - 0.2], [w, -1.1, -d - 0.2], 0.9, 1.2, 3);
  });
  return shines(root, list);
};

/** Floors of the tower: where the loft and the gallery are, above the ground. */
export interface TowerSize {
  /** Half its width, and how long it is along the way; its front is at z = long / 2. */
  half: number;
  long: number;
  loft: number;
  gallery: number;
}

/** The tower around all of this. Its origin is on the ground in its middle; -Z along the way. */
export function bellTower({ half, long, loft: middle, gallery: top }: TowerSize): { root: THREE.Group; bell: THREE.Group; lights: Shine[] } {
  const list: Shine[] = [];
  const parts: THREE.Object3D[] = [];
  const front = long / 2;
  const eaves = top + 12;
  /** An arch in a wall that looks to +Z, as wide as 2 * r, from `low` to `high`, and the wall around it. */
  const arch = (bench: Bench, r: number, low: number, spring: number, high: number, w: number, z: number): void => {
    const stone = bench('plaster');
    const n = 14;
    for (const s of [-1, 1]) {
      const [a, b] = [Math.min(s * r, s * w), Math.max(s * r, s * w)];
      stone.quad([[a, low, z], [b, low, z], [b, spring, z], [a, spring, z]], WALL, [0.8, 0.8, 1, 1]);
      for (const k of each(Math.round((spring - low) / 2.4))) box(stone, s * (w - 0.7), low + k * 2.4, low + k * 2.4 + 1.2, z, 1.5, 0.3, STONES[(k + 1) % 4] as Tone, 0.06, k);
      box(stone, s * (r + 0.35), low, spring, z + 0.1, 0.7, 0.5, STONES[3] as Tone, 0.08, s);
    }
    for (const i of each(n)) {
      const [a0, a1] = [(i / n) * Math.PI, ((i + 1) / n) * Math.PI];
      const p = (a: number, q: number): Point => [Math.cos(a) * q, spring + Math.sin(a) * q, z + 0.12];
      stone.quad([p(a1, r), p(a0, r), p(a0, r + 0.9), p(a1, r + 0.9)], nth(STONES, i * 3), 1.06);
      const [x0, x1] = [mix(-w, w, i / n), mix(-w, w, (i + 1) / n)];
      const at = (x: number): number => (Math.abs(x) < r + 0.5 ? spring + Math.sqrt(Math.max(0, (r + 0.5) ** 2 - x * x)) : spring);
      stone.quad([[x0, Math.min(high, at(x0)), z], [x1, Math.min(high, at(x1)), z], [x1, high, z], [x0, high, z]], WALL, 1);
    }
  };
  const sides = made((bench) => {
    const stone = bench('plaster');
    for (const s of [-1, 1]) {
      // Side walls: three storeys of tall windows, seen from inside and from outside.
      const rows = [[0, middle], [middle, top], [top, eaves]] as const;
      for (const [low, high] of rows) {
        const count = 2;
        for (const i of each(count)) {
          const [z0, z1] = [mix(front, -front, i / count), mix(front, -front, (i + 1) / count)];
          const [c, r] = [(z0 + z1) / 2, 2.6];
          const [sill, spring] = [low + 3, high - 4.6];
          const face = (a: number, b: number, y0: number, y1: number, k = 1): void => {
            const q: [Point, Point, Point, Point] = [[s * half, y0, a], [s * half, y0, b], [s * half, y1, b], [s * half, y1, a]];
            stone.quad(s > 0 ? q : [q[1], q[0], q[3], q[2]], WALL, k);
            const inner: [Point, Point, Point, Point] = [[s * (half - 0.7), y0, b], [s * (half - 0.7), y0, a], [s * (half - 0.7), y1, a], [s * (half - 0.7), y1, b]];
            stone.quad(s > 0 ? inner : [inner[1], inner[0], inner[3], inner[2]], WALL, 0.8 * k);
          };
          face(z0, c + r, low, high);
          face(c - r, z1, low, high);
          face(c + r, c - r, low, sill);
          for (const k of each(8)) {
            const [a, b] = [mix(r, -r, k / 8), mix(r, -r, (k + 1) / 8)];
            const y = spring + Math.sqrt(Math.max(0, r * r - ((a + b) / 2) ** 2));
            face(c + a, c + b, y, high);
          }
          // A frame of stone, and bars.
          stone.tube([[s * (half + 0.05), sill, c + r], [s * (half + 0.05), spring, c + r], ...each(7).map((k): Point => [s * (half + 0.05), spring + Math.sin(((k + 1) / 8) * Math.PI) * r, c + Math.cos(((k + 1) / 8) * Math.PI) * r]), [s * (half + 0.05), spring, c - r], [s * (half + 0.05), sill, c - r]], 0.3, 6, STONES[3] as Tone);
          for (const k of [-0.33, 0.33]) box(bench('wood'), s * (half - 0.35), sill, spring + r * 0.9, c + k * r * 1.2, 0.2, 0.2, OAK[2] as Tone, 0.04);
          list.push(flame(s * (half - 1.1), sill + 0.6, c - 3.4, 2.8));
        }
      }
      for (const y of [middle, top, eaves]) box(stone, s * (half + 0.1), y - 0.5, y + 0.3, 0, 0.9, long + 0.8, STONES[1] as Tone, 0.14, y);
      for (const z of [-front, front]) for (const k of each(Math.round(eaves / 2.4))) box(stone, s * (half - 0.2), k * 2.4, k * 2.4 + 1.2, z, 1.6, 1.6, STONES[(k + 2) % 4] as Tone, 0.1, k);
    }
  });
  parts.push(sides);
  for (const turn of [0, Math.PI]) {
    const face = made((bench) => {
      // One great arch for the whole height of the bells, and one for the gallery.
      arch(bench, half - 2, 0, top - half - 0.6, top - 0.6, half, front);
      arch(bench, half - 3.4, top - 0.6, top + 5, eaves, half, front);
      box(bench('plaster'), 0, eaves - 0.5, eaves + 0.6, front + 0.2, half * 2 + 1.6, 1.2, STONES[1] as Tone, 0.16);
    });
    face.rotation.y = turn;
    parts.push(face);
  }
  parts.push(
    made((bench) => {
      // The dome: copper gone green, in the shape of an onion, with a lantern and a golden star.
      const m = bench('metal');
      const r = half + 0.9;
      m.lathe([0, eaves + 0.5, 0], [0, 1, 0], curved([[0, r * 1.02], [0.8, r * 1.08], [3.4, r * 0.98], [6.4, r * 0.66], [8.4, r * 0.42], [9.6, r * 0.34]], 4), 8, (t) => nth(PATINA as readonly Tone[], Math.floor(t * 9)), (_t, a) => 1 + 0.02 * Math.cos(a * 8));
      bench('plaster').lathe([0, eaves + 10, 0], [0, 1, 0], [[0, r * 0.32], [4.4, r * 0.3], [4.6, r * 0.4], [4.8, r * 0.4]], 8, WALL);
      for (const i of each(8)) {
        const a = ((i + 0.5) / 8) * TAU;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const [q, w] = [r * 0.32, 0.72];
        bench('window').quad([[c * q + s * w, eaves + 10.8, s * q - c * w], [c * q - s * w, eaves + 10.8, s * q + c * w], [c * q - s * w, eaves + 13.6, s * q + c * w], [c * q + s * w, eaves + 13.6, s * q - c * w]], tone('#ffb24a'));
        list.push(flame(c * (q + 0.4), eaves + 12.2, s * (q + 0.4), 2.4));
      }
      m.lathe([0, eaves + 14.8, 0], [0, 1, 0], curved([[0, r * 0.42], [0.8, r * 0.46], [2.6, r * 0.3], [4.4, r * 0.1], [8.6, 0.12]], 4), 8, (t) => nth(PATINA as readonly Tone[], Math.floor(t * 7)));
      bench('gold').ball(0, eaves + 23.4, 0, 0.5, BRASS[3] as Tone, 12, 9);
      for (const i of each(8)) bench('gold').crystal([0, eaves + 25.2, 0], [Math.cos((i / 8) * TAU), Math.sin((i / 8) * TAU), 0], i % 2 ? 1 : 1.7, 0.2, 4, BRASS[1] as Tone, BRASS[3] as Tone);
      bench('gold').tube([[0, eaves + 23, 0], [0, eaves + 25, 0]], 0.1, 6, BRASS[1] as Tone);
      // The frame in which the great bell hangs.
      const wood = bench('wood');
      for (const z of [-3.6, 3.6]) {
        wood.beam([-half + 0.4, top + 10.4, z - 8], [half - 0.4, top + 10.4, z - 8], 0.9, 0.9, OAK[1] as Tone, 0.12);
        for (const s of [-1, 1]) wood.beam([s * (half - 0.8), top + 5, z - 8], [s * 3.4, top + 10, z - 8], 0.5, 0.5, OAK[2] as Tone, 0.08);
      }
    }),
  );
  for (const s of [-1, 1]) for (const z of [-front - 0.7, front + 0.7]) parts.push(made((bench) => list.push(...strung(bench, [s * half, eaves - 0.4, z], [0, eaves - 0.4, z], 1.4, 1.2))));
  const root = fuse(parts, new THREE.Vector3());
  const bell = bare(() =>
    made((bench) => {
      const m = bench('gold');
      m.lathe([0, -6.4, 0], [0, 1, 0], curved([[0, 3.4], [0.3, 3.3], [1.4, 2.6], [3.2, 2.1], [4.6, 1.8], [5.4, 1.1], [5.7, 0.4]], 4), 34, (t) => (t < 0.08 || (t > 0.2 && t < 0.25) || (t > 0.62 && t < 0.68) ? BRASS[3] as Tone : COPPER[3] as Tone));
      for (const y of [-5, -2.8]) m.tube(ring(0, y, 0, y < -4 ? 2.9 : 2.2, 34), 0.1, 5, BRASS[3] as Tone, { closed: true });
      for (const i of each(10)) m.ball(Math.cos((i / 10) * TAU) * 2.5, -3.9, Math.sin((i / 10) * TAU) * 2.5, [0.3, 0.42, 0.3], BRASS[3] as Tone, 8, 6);
      bench('metal').ball(0, -6.7, 0, 0.72, IRON[3] as Tone, 14, 10);
      bench('metal').tube([[0, -2, 0], [0, -6.6, 0]], 0.2, 7, IRON[1] as Tone);
      bench('wood').beam([-3, -0.2, 0], [3, -0.2, 0], 1.1, 1.1, OAK[0] as Tone, 0.14);
      // The rope with its red handle: it hangs down to her.
      bench('cloth').tube([[0, -7.2, 0], [0.1, -8.6, 0], [0, -10.4, 0]], 0.11, 6, tone('#d8c090'));
      bench('cloth').lathe([0, -11.6, 0], [0, 1, 0], curved([[0, 0.12], [0.2, 0.26], [0.9, 0.24], [1.3, 0.14]]), 12, RED[1] as Tone);
    }),
  );
  // Snow on the ledges.
  for (const s of [-1, 1]) {
    const ledge = group(...snowBlock(0.6, front, 0.3, { square: 9, flare: 0 }));
    ledge.position.set(s * (half + 0.3), eaves + 0.75, 0);
    root.add(ledge);
  }
  return { root, bell, lights: list };
}
