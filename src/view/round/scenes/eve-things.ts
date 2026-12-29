import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { fuse } from '../fuse';
import { group } from '../pieces';
import { tone } from '../shapes';
import { bare, bow, flame, icicles, mound, type Shine, snowBlock, strung, TIMBER } from './eve-kit';
import { GAY as BULBS, WARM } from './eve-lights';
import type { Built } from './eve-yard';
import { type Bench, box, BRASS, CREAM, each, GAY, GREEN, IRON, made, mix, nth, OAK, PINE, RED, STONES, TAU } from './lodge-kit';

/** What makes the streets and the square feel like Christmas: horses in front of sleighs, singers, ice, a stable, presents, stars. */

const built = (parts: readonly THREE.Object3D[], lights: Shine[] = []): Built => ({ root: fuse(parts, new THREE.Vector3()), lights });

/** A star of straw or of gold with eight points, its middle at a place; it looks to +Z and to -Z. */
export function star(bench: Bench, [x, y, z]: Point, r: number, color: Tone = BRASS[1] as Tone, surface = 'gold'): void {
  const m = bench(surface);
  const count = 16;
  const ring = each(count).map((i): Point => {
    const a = (i / count) * TAU + Math.PI / 2;
    const far = i % 4 === 0 ? r : i % 2 === 0 ? r * 0.66 : r * 0.3;
    return [x + Math.cos(a) * far, y + Math.sin(a) * far, z];
  });
  for (const side of [-1, 1]) {
    const tip: Point = [x, y, z + side * r * 0.22];
    ring.forEach((p, i) => {
      const q = ring[(i + 1) % count] as Point;
      const face: [Point, Point, Point, Point] = side > 0 ? [p, q, tip, tip] : [q, p, tip, tip];
      m.quad(face, i % 2 ? color : (BRASS[3] as Tone), 1);
    });
  }
}

/** Strings of lights over a street, each in two swags with a star in the middle. The places are in the space of the world. */
export function swags(places: readonly { a: Point; b: Point; size?: number }[]): Built {
  const lights: Shine[] = [];
  const stars: THREE.Object3D[] = [];
  const cords = made((bench) => {
    places.forEach(({ a, b, size = 1 }, i) => {
      const mid: Point = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2 - 1.2, (a[2] + b[2]) / 2];
      const sag = 1.6 * size;
      const colors = i % 3 === 1 ? [WARM] : BULBS;
      lights.push(...strung(bench, a, mid, sag, 1.35, colors, size), ...strung(bench, mid, b, sag, 1.35, colors, size));
      // The star turns its face to those who come.
      const turned = made((inner) => star(inner, [0, 0, 0], 1.25 * size));
      turned.position.set(mid[0], mid[1] - 1.1 * size, mid[2]);
      turned.rotation.y = -Math.atan2(b[2] - a[2], b[0] - a[0]);
      stars.push(turned);
      lights.push({ at: [mid[0], mid[1] - 1.1 * size, mid[2]], color: '#ffd070', size: 3.4 * size });
    });
  });
  return built([cords, ...stars], lights);
}

/** Many heaps of snow at once. */
export function heaps(places: readonly { at: THREE.Vector3; turn: number; wide: number; deep: number; tall: number }[]): THREE.Object3D {
  return fuse(
    places.map(({ at, turn, wide, deep, tall }, i) => {
      const one = mound(wide, deep, tall, (i % 9) + 1);
      one.position.copy(at);
      one.rotation.y = turn;
      return one;
    }),
    new THREE.Vector3(),
  );
}

/** Where the lights of a small lit tree are: around a cone `tall` high. */
export const coneLights = (tall: number, wide: number, seed: number): Shine[] =>
  each(Math.round(tall * 5)).map((i, _, all): Shine => {
    const t = (i + 0.5) / all.length;
    const a = i * 2.4 + seed;
    const r = wide * (1 - t) * 0.96 + 0.1;
    return { at: [Math.cos(a) * r, 0.5 + t * (tall - 0.7), Math.sin(a) * r], color: nth(BULBS, i + seed), size: 0.9 };
  });

/** A horse that waits, with a blanket and bells; it looks to +Z. `chew`: how far its head is down. */
export function horse(coat: Tone, blanket: Tone, chew = 0): THREE.Object3D {
  return made((bench) => {
    const m = bench('skin');
    const mane = coat.clone().multiplyScalar(0.55);
    const down = chew * 1.5;
    m.tube([[0, 3, -2], [0, 3.1, -1.2], [0, 2.95, 0], [0, 3.1, 1.2], [0, 3.3, 1.7]], (t) => 0.92 - 0.12 * Math.sin(t * Math.PI) - 0.16 * Math.max(0, t - 0.8) * 5, 14, coat);
    m.ball(0, 3, -1.8, [0.86, 0.9, 0.7], coat, 12, 9);
    m.tube([[0, 3.3, 1.4], [0, 4.2 - down * 0.5, 2.2], [0, 5 - down, 2.6 + chew * 0.5]], (t) => 0.7 - 0.3 * t, 11, coat);
    m.tube([[0, 5.05 - down, 2.45 + chew * 0.5], [0, 4.85 - down, 3.1 + chew * 0.45], [0, 4.4 - down, 3.75 + chew * 0.3]], (t) => 0.42 - 0.12 * t, 11, coat);
    m.ball(0, 4.38 - down, 3.8 + chew * 0.3, [0.28, 0.25, 0.24], tone('#e8c8b8'), 9, 7);
    for (const s of [-1, 1]) {
      for (const [z, lean] of [[1.35, 0.12], [-1.75, -0.1]] as const) {
        m.tube([[s * 0.5, 2.6, z], [s * 0.52, 1.4, z + lean], [s * 0.52, 0.3, z + lean * 0.4]], (t) => 0.36 - 0.17 * t, 9, coat);
        m.lathe([s * 0.52, 0, z + lean * 0.4], [0, 1, 0], [[0, 0.3], [0.3, 0.24], [0.34, 0.001]], 9, tone('#3a3036'));
        // Tufts above the hooves.
        m.lathe([s * 0.52, 0.28, z + lean * 0.4], [0, 1, 0], [[0, 0.34], [0.3, 0.24], [0.36, 0.001]], 9, CREAM[1] as Tone);
      }
      m.ball(s * 0.33, 4.98 - down, 2.95 + chew * 0.45, 0.09, tone('#1e1a22'), 7, 5);
      m.crystal([s * 0.24, 5.3 - down, 2.5 + chew * 0.4], [s * 0.25, 1, -0.1], 0.6, 0.15, 5, coat, coat);
    }
    for (const i of each(9)) m.ball(0.1 * Math.sin(i * 2), mix(5.4 - down, 3.9 - down * 0.4, i / 8), mix(2.3, 1.2, i / 8) + chew * 0.3 * (1 - i / 8), [0.16, 0.34, 0.3], mane, 7, 5);
    m.tube([[0, 3.5, -2.4], [0, 3.2, -3], [0, 1.6, -3.1]], (t) => 0.2 + 0.16 * Math.sin(t * 3), 8, mane);
    // Blanket with a border, a collar with bells.
    const cloth = bench('cloth');
    for (const i of each(8)) {
      const [a0, a1] = [mix(-1.35, 1.35, i / 8), mix(-1.35, 1.35, (i + 1) / 8)];
      const p = (a: number, z: number): Point => [Math.sin(a) * 1.02, 3.02 + Math.cos(a) * 1.02 - (Math.abs(a) > 1.2 ? 0.5 : 0), z];
      cloth.quad([p(a0, 0.9), p(a1, 0.9), p(a1, -2.1), p(a0, -2.1)], blanket, 1);
      cloth.quad([p(a0, 0.92), p(a1, 0.92), p(a1, 0.7), p(a0, 0.7)].map(([x, y, z]): Point => [x * 1.02, y + 0.03, z]) as [Point, Point, Point, Point], CREAM[1] as Tone, 1);
    }
    bench('cloth').tube(each(16).map((i): Point => [Math.cos((i / 16) * TAU) * 0.86, 3.5 + Math.sin((i / 16) * TAU) * 0.8, 1.75 - Math.sin((i / 16) * TAU) * 0.35]), 0.14, 7, RED[1] as Tone, { closed: true });
    for (const i of each(7)) bench('gold').ball(Math.cos(Math.PI + (i / 6) * Math.PI) * 0.94, 3.45 + Math.sin(Math.PI + (i / 6) * Math.PI) * 0.86, 2.2 - 0.25 * Math.abs(i - 3), 0.13, BRASS[3] as Tone, 7, 5);
  });
}

/** A sleigh with two seats behind its horse. It looks to +Z; `kind` decides its colours. */
export function horseSleigh(kind: number): Built {
  const lights: Shine[] = [];
  const paint = nth([RED[1], GREEN[1], tone('#2f62b4')] as Tone[], kind);
  const animal = horse(nth([tone('#8a5a38'), tone('#d8c4a4'), tone('#4a3a3a')] as Tone[], kind), nth([GREEN[1], RED[1], tone('#e0a030')] as Tone[], kind), kind === 1 ? 1 : kind === 2 ? 0.4 : 0);
  animal.position.set(0, 0, 4.6);
  const sleigh = made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      bench('metal').tube([[s * 1.3, 0.16, -4.6], [s * 1.3, 0.12, 0.6], [s * 1.3, 0.5, 1.8], [s * 1.3, 1.5, 2.4], [s * 1.3, 2.2, 2], [s * 1.3, 2, 1.5]], 0.11, 7, IRON[3] as Tone);
      for (const z of [-3.8, -0.4]) wood.beam([s * 1.3, 0.15, z], [s * 1.1, 1.3, z], 0.16, 0.16, paint, 0.04);
      // The shafts.
      wood.tube([[s * 1.2, 1.3, 1.4], [s * 1.25, 2.3, 4], [s * 1.05, 2.8, 6.1]], 0.09, 6, OAK[1] as Tone);
      wood.quad(s > 0 ? [[1.45, 1.3, 0.9], [1.45, 1.3, -4.4], [1.6, 2.9, -4.9], [1.55, 2.2, 1.1]] : [[-1.45, 1.3, -4.4], [-1.45, 1.3, 0.9], [-1.55, 2.2, 1.1], [-1.6, 2.9, -4.9]], paint, 1);
      bench('gold').tube([[s * 1.55, 2.2, 1.1], [s * 1.6, 2.4, -1.6], [s * 1.62, 2.9, -4.9]], 0.08, 6, BRASS[1] as Tone);
    }
    box(wood, 0, 1.2, 1.4, -1.8, 2.9, 5.4, paint, 0.08);
    wood.quad([[-1.45, 1.3, 0.95], [1.45, 1.3, 0.95], [1.55, 2.3, 1.2], [-1.55, 2.3, 1.2]], paint, 1);
    for (const z of [-1.4, -4.2]) {
      box(bench('cloth'), 0, 1.4, 2.1, z, 2.7, 1.2, RED[2] as Tone, 0.16);
      box(bench('cloth'), 0, 2.1, 3.5, z - 0.6, 2.7, 0.3, RED[2] as Tone, 0.12);
      bench('moss').tube([[-1.3, 2.2, z + 0.3], [0, 2.4, z + 0.5], [1.3, 2.2, z + 0.3]], 0.3, 8, nth([CREAM[2], tone('#6a86a8')] as Tone[], kind), { bump: (t, a) => 1 + 0.2 * Math.sin(t * 60) * Math.sin(a * 5) });
    }
    // A lantern on a bent arm.
    bench('metal').tube([[1.5, 2.2, 1], [1.9, 3.6, 1.2], [2.3, 3.8, 1.5]], 0.07, 6, IRON[1] as Tone);
    lights.push(flame(2.3, 3.4, 1.5, 3, '#ffb347'));
    bench('metal').lathe([2.3, 3.05, 1.5], [0, 1, 0], [[0, 0.24], [0.08, 0.26], [0.1, 0.1]], 8, IRON[1] as Tone);
    lights.push(...strung(bench, [1.62, 2.7, 1], [1.68, 3, -4.8], 0.5, 0.9), ...strung(bench, [-1.62, 2.7, 1], [-1.68, 3, -4.8], 0.5, 0.9));
  });
  return built([animal, sleigh], lights);
}

/** The sign of a stop for sleighs, and hay for the horses. It looks to +Z. */
export function sleighStop(): Built {
  const lights: Shine[] = [];
  const root = made((bench) => {
    const wood = bench('wood');
    wood.lathe([0, -0.2, 0], [0, 1, 0], [[0, 0.24], [6, 0.18], [6.2, 0.3], [6.4, 0.001]], 9, TIMBER[1]);
    wood.beam([-0.2, 5.4, 0], [3.4, 5.4, 0], 0.22, 0.22, TIMBER[1], 0.05);
    box(wood, 1.9, 3.2, 5.1, 0, 3, 0.2, tone('#28508c'), 0.06);
    // A sleigh, painted in white.
    bench('cloth').tube([[0.8, 3.75, 0.14], [2.6, 3.7, 0.14], [3, 3.95, 0.14], [2.9, 4.2, 0.14]], 0.06, 5, CREAM[3] as Tone);
    bench('cloth').quad([[1, 3.95, 0.13], [2.5, 3.95, 0.13], [2.6, 4.4, 0.13], [0.85, 4.75, 0.13]], CREAM[3] as Tone, 1);
    // A clock that is right.
    bench('gold').lathe([0, 7.2, 0], [0, 0, 1], [[-0.3, 0.001], [-0.3, 1], [0.24, 1], [0.3, 0.86], [0.22, 0.84]], 22, BRASS[1] as Tone);
    bench('cloth').lathe([0, 7.2, 0.2], [0, 0, 1], [[0, 0.86], [0.02, 0.001]], 22, CREAM[3] as Tone);
    for (const [a, long] of [[0.5, 0.6], [2.2, 0.42]] as const) bench('metal').beam([0, 7.2, 0.26], [Math.sin(a) * long, 7.2 + Math.cos(a) * long, 0.26], 0.08, 0.04, IRON[2] as Tone, 0.01);
    lights.push(flame(0, 7.2, 0.6, 3.6, '#ffd890'));
    const straw = bench('cloth');
    for (const i of each(70)) {
      const a = i * 2.4;
      const r = 1.7 * Math.sqrt(((i * 0.618) % 1));
      const p: Point = [-3 + Math.cos(a) * r, 0.1 + 0.9 * (1 - r / 1.8), 0.6 + Math.sin(a) * r];
      straw.beam(p, [p[0] + Math.cos(a * 3) * 0.9, p[1] + 0.25 * Math.sin(i), p[2] + Math.sin(a * 3) * 0.9], 0.07, 0.05, nth([PINE[1], PINE[3], tone('#d8a848')] as Tone[], i), 0.01);
    }
  });
  return built([root], lights);
}

/** A stage of snow for those who sing: an arch of twigs with lights, a stand with notes. It looks to +Z. */
export function choirStage(): Built {
  const lights: Shine[] = [];
  const step = group(...snowBlock(4.6, 2.6, 0.8, { square: 4, flare: 0.1, seed: 5 }));
  step.position.y = 0.7;
  const root = made((bench) => {
    const arch = each(19).map((i): Point => [Math.cos(Math.PI - (i / 18) * Math.PI) * 5, 0.6 + Math.sin((i / 18) * Math.PI) * 6.6, -1.6]);
    bench('wood').tube(arch, 0.18, 7, TIMBER[0]);
    bench('moss').tube(arch, 0.44, 8, GREEN[1] as Tone, { bump: (t, a) => 1 + 0.3 * Math.sin(t * 170) * Math.sin(a * 5) });
    arch.forEach((p, i) => {
      if (i % 2) lights.push({ at: [p[0], p[1], p[2] + 0.5], color: nth(BULBS, i >> 1), size: 1.2 });
      else bench('skin').ball(p[0], p[1], p[2] + 0.46, 0.16, RED[1] as Tone, 7, 5);
    });
    star(bench, [0, 7.4, -1.2], 1.2);
    lights.push({ at: [0, 7.4, -1], color: '#ffd070', size: 4 });
    const wood = bench('wood');
    wood.beam([0, 0.6, 1.9], [0, 2.1, 1.9], 0.14, 0.14, OAK[1] as Tone, 0.03);
    wood.beam([-0.7, 2.3, 1.8], [0.7, 2.3, 1.8], 0.7, 0.08, OAK[1] as Tone, 0.03);
    bench('cloth').quad([[-0.55, 2, 2.05], [0.55, 2, 2.05], [0.55, 2.7, 1.75], [-0.55, 2.7, 1.75]], CREAM[3] as Tone, 1);
  });
  return built([step, root], lights);
}

/** A tile of ice between two points of the way, given by its four corners: smooth and clear, with the marks of skates. */
export function ice(rows: readonly (readonly [Point, Point])[]): THREE.Object3D {
  return bare(() =>
    made((bench) => {
      const m = bench('glass');
      const n = 6;
      for (let i = 0; i < rows.length - 1; i++) {
        const [[a, b], [c, d]] = [rows[i] as readonly [Point, Point], rows[i + 1] as readonly [Point, Point]];
        const on = (p: Point, q: Point, k: number): Point => [mix(p[0], q[0], k), mix(p[1], q[1], k), mix(p[2], q[2], k)];
        for (const k of each(n)) m.quad([on(a, b, k / n), on(a, b, (k + 1) / n), on(c, d, (k + 1) / n), on(c, d, k / n)], tone('#93c8f2'), 0.9);
      }
      const last = rows.length - 1;
      for (const i of each(46)) {
        const [r, k] = [((i * 0.618) % 1) * (last - 1), 0.1 + 0.8 * ((i * 0.383) % 1)];
        const [[a, b], [c, d]] = [rows[Math.floor(r)] as readonly [Point, Point], rows[Math.floor(r) + 1] as readonly [Point, Point]];
        const p = (u: number, v: number): Point => {
          const side = Math.min(1, Math.max(0, k + v * 0.12));
          const f = Math.min(1, Math.max(0, u));
          return [mix(mix(a[0], b[0], side), mix(c[0], d[0], side), f), a[1] + 0.02, mix(mix(a[2], b[2], side), mix(c[2], d[2], side), f)];
        };
        const bow = Math.sin(i * 1.7);
        bench('cloth').tube(each(11).map((q) => p(q / 10, bow * Math.sin((q / 10) * Math.PI))), 0.016, 3, tone('#d8ecff'));
      }
    }),
  );
}

/** Presents in a heap. */
export function presents(seed: number, count = 7): Built {
  const parts = each(count).map((i) => {
    const [w, h, d] = [1 + 0.9 * ((i * 0.618 + seed * 0.3) % 1), 0.8 + 0.8 * ((i * 0.383 + seed * 0.2) % 1), 1 + 0.7 * ((i * 0.754 + seed * 0.1) % 1)];
    const one = made((bench) => {
      const color = nth(GAY, i + seed);
      const band = nth(GAY, i + seed + 3);
      box(bench('cloth'), 0, 0, h, 0, w * 2, d * 2, color, 0.06, i);
      box(bench('cloth'), 0, -0.01, h + 0.03, 0, 0.3, d * 2 + 0.06, band, 0.02);
      box(bench('cloth'), 0, -0.01, h + 0.03, 0, w * 2 + 0.06, 0.3, band, 0.02);
      bow(bench, [0, h + 0.1, 0], 0.62, band, 0.9);
    });
    const a = i * 2.4 + seed;
    const r = i === 0 ? 0 : 1.6 + 0.5 * (i % 3);
    one.position.set(Math.cos(a) * r, i > count - 3 ? 1.1 : 0, Math.sin(a) * r * 0.8);
    one.rotation.y = i * 1.1;
    return one;
  });
  return built(parts);
}

/** The living crib: a stable of old boards with hay, a manger, a star with a tail on its roof, and a donkey made of wood. It looks to +Z. */
export function crib(): Built {
  const lights: Shine[] = [];
  const [w, h, d] = [6.4, 5, 5];
  const root = made((bench) => {
    const wood = bench('wood');
    for (const x of [-w, w]) for (const z of [-d, 0]) wood.tube([[x, -0.3, z], [x + 0.1, h * 0.5, z], [x, h, z]], 0.3, 7, TIMBER[(x > 0 ? 1 : 0) + (z < 0 ? 2 : 0)] as Tone);
    for (const i of each(17)) box(wood, mix(-w, w, i / 16), -0.2, h - 0.2 + 0.3 * Math.sin(i * 2.7), -d - 0.1, 0.72, 0.14, nth([OAK[0], OAK[2], TIMBER[3]] as Tone[], i), 0.03, i);
    for (const s of [-1, 1]) for (const i of each(6)) box(wood, s * (w + 0.1), -0.2, h * 0.62 + 0.2 * Math.sin(i * 3), mix(-d + 0.5, -0.6, i / 5), 0.14, 0.8, nth([OAK[0], OAK[2]] as Tone[], i), 0.03, i);
    wood.beam([-w - 0.6, h, 0.1], [w + 0.6, h, 0.1], 0.5, 0.5, TIMBER[1], 0.08);
    for (const s of [-1, 1]) wood.beam([s * (w + 1.2), h - 0.3, 0.4], [0, h + 4.2, 0.4], 0.44, 0.44, TIMBER[0], 0.08);
    for (const i of each(9)) wood.beam([mix(-w, w, i / 8), h, 0.2], [mix(-w, w, i / 8), h + 4 * (1 - Math.abs(mix(-1, 1, i / 8))), 0.2], 0.24, 0.12, OAK[1] as Tone, 0.03);
    // A lantern, a manger, and much hay.
    wood.beam([0, h, 0.1], [0, h - 0.7, 0.1], 0.06, 0.06, IRON[1] as Tone, 0.01);
    lights.push(flame(0, h - 1.1, 0.1, 4.6, '#ffb040'));
    for (const s of [-1, 1]) {
      wood.quad(s > 0 ? [[-1.3, 1, -1.6], [1.3, 1, -1.6], [1.6, 2, -0.9], [-1.6, 2, -0.9]] : [[1.3, 1, -1.6], [-1.3, 1, -1.6], [-1.6, 2, -2.3], [1.6, 2, -2.3]], OAK[1] as Tone, 1);
      for (const z of [-2.2, -1]) wood.beam([s * 1.2, 0, z], [-s * 1.2 * 0.1 + s * 1.1, 1.3, z * 0.6 - 0.6], 0.18, 0.18, OAK[2] as Tone, 0.04);
    }
    const straw = bench('cloth');
    const blade = (x: number, y: number, z: number, i: number): void => straw.beam([x, y, z], [x + Math.cos(i * 2.1) * 0.8, y + 0.12 + 0.2 * Math.sin(i), z + Math.sin(i * 2.1) * 0.8], 0.08, 0.05, nth([PINE[1], PINE[3], tone('#d8a848'), tone('#e8c470')] as Tone[], i), 0.01);
    for (const i of each(46)) blade(1.4 * Math.sin(i * 1.7), 1.7 + 0.3 * ((i * 0.618) % 1), -1.6 + 0.6 * Math.cos(i * 2.9), i);
    for (const i of each(150)) blade(mix(-w + 0.6, w - 0.6, (i * 0.618) % 1), 0.05 + 0.5 * ((i * 0.27) % 1) * (i % 3 === 0 ? 1 : 0.2), mix(-d + 0.4, 1, (i * 0.383) % 1), i);
    for (const [x, z, y] of [[-4.6, -3.4, 0], [-4.4, -1.8, 0], [-4.7, -2.8, 1.5], [4.8, -3.6, 0]] as const) {
      box(straw, x, y, y + 1.5, z, 2.3, 1.5, tone('#dcb25c'), 0.24, x);
      for (const o of [-0.5, 0.5]) box(straw, x + o, y - 0.01, y + 1.53, z, 0.08, 1.54, RED[1] as Tone, 0.02);
    }
    // The star with its tail.
    star(bench, [0, h + 6, 0.6], 1.7);
    for (const i of each(5)) bench('gold').crystal([0.9 + i * 0.1, h + 6.2 + i * 0.35, 0.5], [1, 0.42 + i * 0.09, 0], 4.4 - Math.abs(i - 2) * 0.9, 0.12, 5, BRASS[3] as Tone, BRASS[1] as Tone);
    wood.beam([0, h + 4, 0.4], [0, h + 5, 0.5], 0.14, 0.14, TIMBER[1], 0.03);
    lights.push({ at: [0, h + 6, 0.9], color: '#ffd070', size: 6 }, ...each(5).map((i): Shine => ({ at: [1.6 + i * 0.75, h + 6.5 + i * 0.36, 0.7], color: '#ffc860', size: 1.6 - i * 0.2 })));
    icicles(bench, [-w - 1, h - 0.2, 0.7], [-1, h + 3.6, 0.7], 0.7, 0.8, 1);
    icicles(bench, [1, h + 3.6, 0.7], [w + 1, h - 0.2, 0.7], 0.7, 0.8, 2);
  });
  const donkey = horse(tone('#9a8f94'), tone('#b06a3a'), 0.75);
  donkey.scale.set(0.72, 0.66, 0.66);
  donkey.position.set(-2.9, 0, -3.4);
  donkey.rotation.y = 0.9;
  const roof = group(...[-1, 1].map((s) => {
    const sheet = group(...snowBlock(4.6, d * 0.62, 0.5, { square: 8, flare: 0, seed: 6 + s }));
    sheet.position.set(s * (w + 1.2) * 0.5, h + 2.35, -d * 0.42);
    sheet.rotation.z = -s * Math.atan2(4.5, w + 1.2);
    return sheet;
  }));
  return built([root, donkey, roof], lights);
}

/** A column of stone in the middle of a square; whatever stands on it comes at `top`. */
export function column(figure: THREE.Object3D, top = 11): Built {
  const lights: Shine[] = [];
  const base = made((bench) => {
    const stone = bench('plaster');
    for (const [y, r, h] of [[0, 4.2, 0.5], [0.5, 3.4, 0.5], [1, 2.6, 0.5]] as const) stone.lathe([0, y, 0], [0, 1, 0], [[0, r], [h - 0.1, r], [h, r - 0.1], [h + 0.02, 0.001]], 8, STONES[Math.round(y * 2) % 4] as Tone);
    stone.lathe([0, 1.5, 0], [0, 1, 0], [[0, 1.5], [0.3, 1.5], [0.4, 1.2], [2.2, 1.2], [2.4, 1.5], [2.6, 1.5], [2.7, 0.8], [3, 0.66], [top - 3, 0.54], [top - 2.7, 0.9], [top - 2.3, 1], [top - 2.1, 0.001]], 14, STONES[1] as Tone);
    for (const i of each(4)) {
      const a = (i / 4) * TAU + 0.4;
      const [x, z] = [Math.cos(a) * 3, Math.sin(a) * 3];
      stone.lathe([x, 1, z], [0, 1, 0], [[0, 0.3], [1.1, 0.24], [1.2, 0.36], [1.4, 0.3], [1.42, 0.001]], 9, STONES[3] as Tone);
      lights.push(flame(x, 2.9, z, 2.8));
      bench('glass').lathe([x, 2.4, z], [0, 1, 0], [[0, 0.2], [0.3, 0.34], [0.8, 0.3], [1, 0.2]], 9, tone('#ffd9a0'));
    }
  });
  figure.position.y = top - 0.6;
  return built([base, figure], lights);
}

/** The place at the edge of the square where nobody has put up any lights: a bench, a lamp that has gone out, a wheel of the machine. */
export function lonelyPlace(): Built {
  const root = made((bench) => {
    const metal = bench('metal');
    metal.lathe([3.4, -0.2, -1.4], [0, 1, 0], [[0, 0.6], [0.4, 0.5], [0.6, 0.24], [6.4, 0.16], [6.6, 0.3], [6.8, 0.14]], 10, IRON[1] as Tone);
    metal.lathe([3.4, 6.7, -1.4], [0, 1, 0], [[0, 0.2], [0.1, 0.42], [1.2, 0.62], [1.3, 0.8], [1.8, 0.2], [2, 0.001]], 6, IRON[1] as Tone);
    const wood = bench('wood');
    for (const i of each(3)) box(wood, 0, 1.5, 1.66, -1.9 + i * 0.46, 5, 0.38, OAK[i % 3] as Tone, 0.05, i);
    for (const i of each(2)) box(wood, 0, 2.2 + i * 0.6, 2.62 + i * 0.6, -2.3 - i * 0.12, 5, 0.14, OAK[i + 1] as Tone, 0.05, i);
    for (const s of [-1, 1]) metal.tube([[s * 2, 0, -0.8], [s * 2, 1.5, -1], [s * 2, 1.5, -2.2], [s * 2, 3.4, -2.6]], 0.1, 6, IRON[1] as Tone);
    for (const s of [-1, 1]) metal.tube([[s * 2, 1.5, -2], [s * 2, 0, -2.5]], 0.1, 6, IRON[1] as Tone);
    // The wheel leans against the bench.
    const r = 1.12;
    const at = (a: number, k: number): Point => [-3.2 + Math.cos(a) * k * r, 1.1 + Math.sin(a) * k * r * 0.94, -1 - Math.sin(a) * k * r * 0.34];
    metal.tube(each(20).map((i) => at((i / 20) * TAU, 1)), 0.14, 7, IRON[3] as Tone, { closed: true });
    for (const i of each(6)) metal.tube([at(0, 0), at((i / 6) * TAU, 1)], 0.08, 5, RED[1] as Tone);
  });
  const seat = group(...snowBlock(2.3, 0.6, 0.2, { square: 6, flare: 0, seed: 3 }));
  seat.position.set(0, 1.92, -1.5);
  return built([root, seat], []);
}

/** A kerb of snow with small lanterns around the ice, given by points in the space of the world. */
export function snowKerb(points: readonly Point[]): Built {
  const lights: Shine[] = [];
  const parts: THREE.Object3D[] = [];
  points.forEach((p, i) => {
    const q = points[Math.min(points.length - 1, i + 1)] as Point;
    if (q === p) return;
    const long = Math.hypot(q[0] - p[0], q[2] - p[2]);
    const one = mound(long * 0.62, 1.5, 1.1, i + 1);
    one.position.set((p[0] + q[0]) / 2, p[1], (p[2] + q[2]) / 2);
    one.rotation.y = -Math.atan2(q[2] - p[2], q[0] - p[0]);
    parts.push(one);
    if (i % 2) lights.push(flame(one.position.x, p[1] + 1.4, one.position.z, 2.4));
  });
  parts.push(
    made((bench) => {
      for (const { at } of lights) bench('glass').lathe([at[0], at[1] - 0.6, at[2]], [0, 1, 0], [[0, 0.24], [0.4, 0.34], [0.9, 0.3], [0.92, 0.2]], 9, tone('#ffd9a0'));
    }),
  );
  return built(parts, lights);
}
