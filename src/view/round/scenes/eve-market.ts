import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { fuse } from '../fuse';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import type { SwitchMaker } from '../things';
import { bare, flame, icicles, lit, type Shine, shines, snowBlock, snowSheet, strung, TIMBER, timbered } from './eve-kit';
import { bulb, GAY as COLORS } from './eve-lights';
import { masonry } from './lodge-furniture';
import { alive, type Bench, box, BRASS, CREAM, curved, each, GAY, IRON, made, mix, nth, OAK, PINE, RED, ring, STONES, TAU } from './lodge-kit';

/** The Christmas market: parcels, tubs with carps, stalls under the snow, a pyramid that turns, and the gate with the first bell. */

const WHITE = tone('#fff6e8');

/** Parcels of the post, tied up with string. */
export const parcel: PieceMaker = (solid, { random }) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const paper = tone(random.pick(['#e0a868', '#d49a5c', '#ecb87a']));
  return made((bench) => {
    const m = bench('cloth');
    box(m, 0, -tall, 0, 0, w * 2, d * 2, paper, 0.12);
    const string = tone('#efe2c4');
    for (const x of [-w * 0.45, w * 0.4]) box(m, x, -tall + 0.03, 0.04, 0, 0.16, d * 2 + 0.08, string, 0.03);
    box(m, 0, -tall + 0.03, 0.04, d * 0.2, w * 2 + 0.08, 0.16, string, 0.03);
    // A label, a stamp and a sprig of fir under the string.
    box(m, w * 0.1, -tall * 0.72, -tall * 0.24, d + 0.02, w * 0.62, 0.05, WHITE, 0.01);
    for (const i of each(3)) box(bench('skin'), w * 0.06, -tall * 0.4 - i * tall * 0.1, -tall * 0.37 - i * tall * 0.1, d + 0.05, w * 0.4, 0.02, tone('#4a5a8a'), 0.004);
    box(m, w * 0.33, -tall * 0.4, -tall * 0.27, d + 0.05, 0.3, 0.03, RED[1] as Tone, 0.006);
    for (const i of each(7)) bench('moss').tube([[-w * 0.45, -tall * 0.4, d + 0.06], [-w * 0.45 + Math.sin(i - 3) * 0.7, -tall * 0.4 + 0.5 * Math.cos((i - 3) * 0.5), d + 0.14]], (t) => 0.07 * (1 - t) + 0.02, 4, tone('#3f7a48'));
    bench('skin').ball(-w * 0.45, -tall * 0.4, d + 0.16, 0.13, RED[1] as Tone, 8, 6);
  });
};

// ------------------------------------------------------------------------------------------- carps

/** A carp that lies along Z, its head at +Z; about 2.4 long. Its tail can move. */
export function carp(): { root: THREE.Group; tail: THREE.Object3D } {
  const root = new THREE.Group();
  const [back, belly] = [tone('#b48c3e'), tone('#f4cc7c')];
  root.add(
    made((bench) => {
      const m = bench('skin');
      m.lathe([0, 0, 1.15], [0, 0, -1], curved([[0, 0.001], [0.06, 0.16], [0.35, 0.36], [0.85, 0.5], [1.4, 0.42], [1.95, 0.2], [2.1, 0.15]]), 16, (t) => (t < 0.18 ? tone('#cc9e4a') : back), (_t, a) => 1 + 0.32 * Math.abs(Math.cos(a)) - 0.05);
      m.ball(0, -0.2, 0.25, [0.3, 0.32, 0.72], belly, 14, 10);
      for (const s of [-1, 1]) {
        m.ball(s * 0.27, 0.12, 0.86, 0.1, WHITE, 9, 7);
        m.ball(s * 0.33, 0.13, 0.9, 0.055, tone('#1c1a22'), 7, 5);
        m.tube([[s * 0.1, -0.08, 1.12], [s * 0.2, -0.2, 1.24]], 0.025, 4, belly);
        m.quad([[s * 0.3, -0.2, 0.5], [s * 0.75, -0.42, 0.1], [s * 0.66, -0.4, -0.12], [s * 0.3, -0.26, 0.1]], tone('#c8783a'), 1);
        m.quad([[s * 0.3, -0.26, 0.1], [s * 0.66, -0.4, -0.12], [s * 0.75, -0.42, 0.1], [s * 0.3, -0.2, 0.5]], tone('#c8783a'), 1);
      }
      // Scales as large as coins, as the noble ones have.
      for (const i of each(16)) for (const s of [-1, 1]) m.ball(s * (0.36 + 0.02 * (i % 3)), 0.2 - 0.17 * (i % 3), 0.5 - i * 0.075, [0.03, 0.085, 0.085], tone(i % 2 ? '#f0c460' : '#d0a042'), 7, 5);
      m.beam([0, 0.42, 0.4], [0, 0.52, -0.5], 0.05, 0.34, tone('#8a6a34'), 0.02);
    }),
  );
  const tail = made((bench) => {
    const m = bench('skin');
    for (const s of [-1, 1]) m.beam([0, 0, 0], [0, s * 0.42, -0.62], 0.05, 0.34, tone('#c8783a'), 0.02);
    m.beam([0, 0, 0.1], [0, 0, -0.34], 0.07, 0.24, back, 0.02);
  });
  tail.position.z = -0.95;
  root.add(tail);
  return { root, tail };
}

/** A tub of staves with a carp in it. On its water she is thrown up by the tail of the fish. */
export const carptub: PieceMaker = (solid, { random }) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = solid.top - solid.bottom;
  const staves = made((bench) => {
    const wood = bench('wood');
    const n = 26;
    for (const i of each(n)) {
      const [a0, a1] = [(i / n) * TAU + 0.012, ((i + 1) / n) * TAU - 0.012];
      const p = (a: number, q: number, y: number): Point => [Math.cos(a) * q, y, Math.sin(a) * q];
      const color = nth(PINE, i * 3);
      const top = 0.02 + 0.03 * ((i * 0.618) % 1);
      wood.quad([p(a1, r * 0.94, -tall), p(a0, r * 0.94, -tall), p(a0, r + 0.1, top), p(a1, r + 0.1, top)], color, [0.7, 0.7, 1, 1]);
      wood.quad([p(a0, r - 0.26, top), p(a1, r - 0.26, top), p(a1, r + 0.1, top), p(a0, r + 0.1, top)].reverse() as [Point, Point, Point, Point], color, 1.08);
      wood.quad([p(a0, r - 0.26, -0.7), p(a1, r - 0.26, -0.7), p(a1, r - 0.26, top), p(a0, r - 0.26, top)], color, 0.6);
    }
    for (const y of [-tall * 0.24, -tall * 0.8]) bench('metal').tube(ring(0, y, 0, r * (1.0 + 0.03 * (1 + y / tall)) + 0.06, 30), 0.09, 6, IRON[3] as Tone, { closed: true });
  });
  const water = bare(() =>
    made((bench) => {
      const m = bench('glass');
      const deep = [tone('#0f4a5e'), tone('#2a7a8c'), tone('#7ac4cc')] as const;
      m.lathe([0, -0.28, 0], [0, 1, 0], [[0, r - 0.24], [0.02, r * 0.62], [0.03, r * 0.58], [0.05, 0.001]], 30, (t) => (t < 0.4 ? deep[0] : deep[1]));
      for (const q of [0.4, 0.66]) bench('cloth').tube(ring(0.3, -0.24, 0.2, r * q, 26), 0.035, 4, deep[2], { closed: true });
    }),
  );
  const { root: fish, tail } = bare(carp);
  fish.scale.setScalar(1.15);
  const phase = random.range(0, 6);
  const root = group(staves, water, fish);
  // Round and round it swims. When she lands, it leaps.
  return alive(root, [fish, tail], (now, _dt, _away, kick) => {
    const a = now * 0.7 + phase;
    const leap = Math.sin(Math.min(1, (1 - kick) * 1.5) * Math.PI) * (kick > 0 ? 1 : 0);
    fish.position.set(Math.cos(a) * r * 0.48, -0.34 + 2.3 * leap + 0.05 * Math.sin(now * 2), Math.sin(a) * r * 0.48);
    fish.rotation.set(-0.9 * leap * Math.cos((1 - kick) * 3), -a, 0.25 * Math.sin(now * 1.7) + 1.2 * leap, 'YXZ');
    tail.rotation.y = 0.5 * Math.sin(now * (7 + 20 * kick));
  });
};

// ------------------------------------------------------------------------------------------ stalls

const STRIPES = [['#c8323a', '#fff2e2'], ['#2f7a55', '#fff2e2'], ['#2f5aa8', '#fff2e2'], ['#d8902a', '#fff2e2']] as const;

/** What lies on the counter of a stall: hearts of gingerbread, wreaths, glass balls, candles, stars. */
function wares(bench: Bench, x0: number, x1: number, y: number, z: number, kind: number): Shine[] {
  const list: Shine[] = [];
  const count = Math.round((x1 - x0) / 0.72);
  for (const i of each(count)) {
    const x = mix(x0 + 0.4, x1 - 0.4, i / Math.max(1, count - 1));
    const row = i % 2 ? 0.3 : -0.25;
    switch ((kind + (i >> 2)) % 4) {
      case 0:
        bench('skin').ball(x, y + 0.12, z + row, [0.3, 0.09, 0.3], tone('#a8622c'), 12, 6);
        bench('cloth').tube(ring(x, y + 0.2, z + row, 0.2, 10), 0.035, 4, WHITE, { closed: true });
        break;
      case 1:
        bench('skin').ball(x, y + 0.27, z + row, 0.27, nth(GAY, i), 12, 9);
        bench('gold').ball(x, y + 0.55, z + row, 0.07, BRASS[1] as Tone, 6, 5);
        break;
      case 2:
        bench('cloth').lathe([x, y, z + row], [0, 1, 0], [[0, 0.14], [0.6, 0.13], [0.62, 0.001]], 8, nth([CREAM[1], RED[1], tone('#3a6a4a')] as Tone[], i));
        if (i % 3 === 0) list.push(flame(x, y + 0.78, z + row, 1.3));
        break;
      default:
        bench('moss').tube(ring(x, y + 0.14, z + row, 0.26, 12), 0.12, 6, tone('#3f7a48'), { closed: true });
        bench('skin').ball(x + 0.2, y + 0.26, z + row + 0.14, 0.09, RED[1] as Tone, 7, 5);
    }
  }
  return list;
}

/** A stall of the market with a flat roof under the snow: she runs over it. */
export const stallroof: PieceMaker = (solid, { below, random }) => {
  const { halfX: w, halfS: d } = solid;
  const kind = random.int(0, 3);
  const [red, white] = (STRIPES[kind] as readonly [string, string]).map(tone) as [Tone, Tone];
  const list: Shine[] = [];
  const root = group(
    ...snowBlock(w + 0.05, d + 0.05, 0.75, { square: 7, flare: 0.02, seed: solid.id % 9 }),
    bare(() =>
      made((bench) => {
        const wood = bench('wood');
        const inner = w - 0.5;
        for (const x of [-1, 1]) for (const z of [-1, 1]) box(wood, x * inner, below, -0.6, z * (d - 0.5), 0.34, 0.34, nth(OAK, x + z + 2), 0.06, x);
        // The counter goes all around, with planks in front of it.
        for (const z of [-1, 1]) {
          box(wood, 0, below + 1.42, below + 1.62, z * (d - 0.35), w * 2 - 0.2, 1.1, PINE[1] as Tone, 0.05, z);
          for (const i of each(6)) box(wood, mix(-inner + 0.4, inner - 0.4, i / 5), below + 0.05, below + 1.42, z * (d - 0.16), (inner * 2) / 6 - 0.04, 0.16, nth(PINE, i * 3 + z), 0.04, i);
          list.push(...wares(bench, -inner, inner, below + 1.62, z * (d - 0.35), kind + z + 1));
        }
        for (const x of [-1, 1]) for (const i of each(6)) box(wood, x * (w - 0.3), below + 0.05, below + 1.6, mix(-d + 0.8, d - 0.8, i / 5), 0.16, (d * 2) / 6 - 0.2, nth(PINE, i * 2 + x), 0.04, i);
        // A valance with scallops, and hearts that hang below it.
        const cloth = bench('cloth');
        const flap = (a: Point, b: Point, out: Point, i: number): void => {
          const color = i % 2 ? red : white;
          const m: Point = [(a[0] + b[0]) / 2 + out[0] * 0.3, a[1] - 1.05, (a[2] + b[2]) / 2 + out[2] * 0.3];
          const [c, e]: [Point, Point] = [[b[0] + out[0] * 0.2, b[1] - 0.7, b[2] + out[2] * 0.2], [a[0] + out[0] * 0.2, a[1] - 0.7, a[2] + out[2] * 0.2]];
          for (const [p, q, r2, s] of [[e, c, b, a], [a, b, c, e]] as const) cloth.quad([p, q, r2, s], color, [0.8, 0.8, 1, 1]);
          cloth.quad([e, m, c, c], color, 0.8);
        };
        const n = 10;
        for (const i of each(n)) for (const s of [-1, 1]) {
          const [a, b] = [mix(-w, w, i / n), mix(-w, w, (i + 1) / n)];
          flap(s > 0 ? [a, -0.5, d] : [b, -0.5, -d], s > 0 ? [b, -0.5, d] : [a, -0.5, -d], [0, 0, s], i);
          const [e, f] = [mix(-d, d, i / n), mix(-d, d, (i + 1) / n)];
          flap(s > 0 ? [w, -0.5, f] : [-w, -0.5, e], s > 0 ? [w, -0.5, e] : [-w, -0.5, f], [s, 0, 0], i);
        }
        for (const s of [-1, 1]) {
          list.push(...strung(bench, [-w, -0.46, s * (d + 0.32)], [w, -0.46, s * (d + 0.32)], 0.2, 0.95));
          list.push(flame(s * (w - 1.6), -1.9, 0, 3.4, '#ffa640'));
        }
        // Somebody's lantern in the middle.
        bench('glow').lathe([0, -1.9, 0], [0, 1, 0], [[0, 0.001], [0.05, 0.3], [0.5, 0.36], [0.56, 0.001]], 10, tone('#d8983c'));
        for (const i of each(5)) bench('skin').ball(mix(-inner + 0.6, inner - 0.6, i / 4), -1.6, d - 0.5, [0.34, 0.32, 0.08], tone('#a8622c'), 12, 8);
      }),
    ),
    made((bench) => icicles(bench, [-w, -0.66, d + 0.06], [w, -0.66, d + 0.06], 0.9, 0.7, solid.id)),
  );
  return shines(root, list);
};

/** A house of gingerbread, as large as a shed: icing on every edge, sweets as tiles. */
export const gingerhouse: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const list: Shine[] = [];
  const root = group(
    ...snowBlock(w + 0.1, d + 0.1, 0.6, { square: 6, flare: 0, seed: 5 }),
    bare(() =>
      made((bench) => {
        const dough = bench('skin');
        const ice = bench('cloth');
        const brown = [tone('#a8622c'), tone('#96531f'), tone('#b87238')] as const;
        box(dough, 0, -tall, -0.4, 0, w * 2 - 0.3, d * 2 - 0.3, brown[0], 0.2);
        for (const x of [-1, 1]) for (const z of [-1, 1]) ice.tube([[x * (w - 0.12), -tall, z * (d - 0.12)], [x * (w - 0.1), -0.5, z * (d - 0.1)]], 0.14, 7, WHITE);
        for (const s of [-1, 1]) {
          // Windows with a cross of icing, a door, and a row of sweets below the roof.
          for (const x of [-w * 0.5, w * 0.5]) {
            bench('window').quad(s > 0 ? [[x - 0.45, -tall * 0.62, d - 0.12], [x + 0.45, -tall * 0.62, d - 0.12], [x + 0.45, -tall * 0.34, d - 0.12], [x - 0.45, -tall * 0.34, d - 0.12]] : [[x + 0.45, -tall * 0.62, -d + 0.12], [x - 0.45, -tall * 0.62, -d + 0.12], [x - 0.45, -tall * 0.34, -d + 0.12], [x + 0.45, -tall * 0.34, -d + 0.12]], tone('#ffb24a'));
            const z = s * (d - 0.06);
            ice.tube([[x - 0.5, -tall * 0.63, z], [x + 0.5, -tall * 0.63, z], [x + 0.5, -tall * 0.32, z], [x, -tall * 0.24, z], [x - 0.5, -tall * 0.32, z]], 0.07, 5, WHITE, { closed: true });
            ice.tube([[x, -tall * 0.63, z], [x, -tall * 0.26, z]], 0.04, 4, WHITE);
            list.push(flame(x, -tall * 0.48, z, 1.6));
          }
          for (const i of each(7)) dough.ball(mix(-w + 0.5, w - 0.5, i / 6), -0.72, s * (d - 0.06), 0.22, nth(GAY, i), 10, 7);
          for (const i of each(5)) dough.ball(s * (w - 0.06), -0.72, mix(-d + 0.5, d - 0.5, i / 4), 0.22, nth(GAY, i + 3), 10, 7);
        }
        box(dough, 0, -tall, -tall * 0.36, d - 0.1, 1.1, 0.12, tone('#6e3a16'), 0.1);
        ice.tube([[-0.6, -tall, d - 0.02], [-0.6, -tall * 0.4, d - 0.02], [0, -tall * 0.28, d - 0.02], [0.6, -tall * 0.4, d - 0.02], [0.6, -tall, d - 0.02]], 0.08, 5, WHITE);
      }),
    ),
    // Two canes of sugar on its roof.
    made((bench) => {
      for (const s of [-1, 1]) for (const i of each(12)) {
        const at = (t: number): Point => (t < 0.6 ? [s * (w - 0.7), t * 3, -d + 0.8] : [s * (w - 0.7) - s * 0.4 * (1 - Math.cos(((t - 0.6) / 0.4) * Math.PI)), 1.8 + 0.4 * Math.sin(((t - 0.6) / 0.4) * Math.PI), -d + 0.8]);
        bench('cloth').tube([at(i / 12), at((i + 0.5) / 12), at((i + 1) / 12)], 0.15, 8, i % 2 ? RED[1] as Tone : WHITE);
      }
    }),
  );
  return shines(root, list);
};

/** A string of coloured lights thick enough to run on: two cords, twisted, with a bulb at every step. */
export const lights: PieceMaker = (solid) => {
  const { halfS, aside, sag, riseS } = solid;
  const at = (t: number, x = 0, y = 0): Point => [(aside / 2) * t + x, riseS * halfS * t - sag * (1 - t * t) + y, -halfS * t];
  const n = Math.round(halfS * 3);
  const list: Shine[] = [];
  const root = bare(() =>
    made((bench) => {
      const cloth = bench('cloth');
      for (const k of [0, 1]) cloth.tube(each(n + 1).map((i) => at(-1.004 + (2.008 * i) / n, 0.13 * Math.cos(i * 1.1 + k * Math.PI), -0.16 + 0.1 * Math.sin(i * 1.1 + k * Math.PI))), 0.1, 6, tone(k ? '#2f6a48' : '#24553a'));
      const count = Math.round(halfS * 2 / 1.15);
      for (const i of each(count)) {
        const [x, y, z] = at(-1 + (2 * (i + 0.5)) / count, i % 2 ? 0.3 : -0.3, -0.14);
        const color = nth(COLORS, i);
        bulb(bench, [x, y, z], color, 1.7);
        list.push({ at: [x, y - 0.4, z], color, size: 1.5 });
      }
    }),
  );
  return shines(root, list);
};

// ----------------------------------------------------------------------------------------- pyramid

/** A little wooden man of the mountains: a miner with a candle, or an angel with one. */
function figure(bench: Bench, x: number, y: number, z: number, kind: number, size: number): Shine {
  const m = bench('skin');
  const turn = Math.atan2(x, z);
  const [c, s] = [Math.cos(turn), Math.sin(turn)];
  const p = (a: number, h: number, b: number): Point => [x + (a * c + b * s) * size, y + h * size, z + (-a * s + b * c) * size];
  const angel = kind % 2 === 0;
  const coat = angel ? nth([tone('#f4ecd8'), tone('#a8c4e8'), tone('#e8b0b0')], kind >> 1) : tone('#2a2c34');
  m.lathe(p(0, 0, 0), [0, 1, 0], curved([[0, 0.5 * size], [0.1 * size, 0.52 * size], [1.1 * size, 0.3 * size], [1.6 * size, 0.24 * size], [1.7 * size, 0.1 * size]]), 14, coat);
  m.ball(...p(0, 1.98, 0), 0.26 * size, tone('#f0c49c'), 12, 9);
  if (angel) {
    for (const k of [-1, 1]) m.tube([p(k * 0.12, 1.4, -0.24), p(k * 0.62, 1.9, -0.36), p(k * 0.74, 1.3, -0.32), p(k * 0.3, 0.9, -0.24)], (t) => (0.05 + 0.13 * Math.sin(t * Math.PI)) * size, 6, tone('#f0c04a'));
    m.ball(...p(0, 2.12, -0.06), [0.29 * size, 0.2 * size, 0.29 * size], tone('#d8a03c'), 10, 7);
  } else {
    m.lathe(p(0, 2.14, 0), [0, 1, 0], [[0, 0.29 * size], [0.06 * size, 0.3 * size], [0.42 * size, 0.24 * size], [0.44 * size, 0.001]], 12, tone('#23303a'));
    for (const i of each(4)) m.ball(...p(0, 0.6 + i * 0.28, 0.42 - i * 0.05), 0.05 * size, BRASS[3] as Tone, 6, 4);
    m.lathe(p(0, 0.92, 0), [0, 1, 0], [[0, 0.42 * size], [0.1 * size, 0.41 * size]], 14, tone('#e8dcc0'));
  }
  for (const k of [-1, 1]) {
    m.tube([p(k * 0.24, 1.5, 0), p(k * 0.5, 1.2, 0.26), p(k * 0.4, 1.34, 0.56)], 0.08 * size, 6, coat);
    m.lathe(p(k * 0.4, 1.36, 0.58), [0, 1, 0], [[0, 0.06 * size], [0.36 * size, 0.055 * size], [0.38 * size, 0.001]], 6, WHITE);
  }
  return flame(...p(0.4, 1.9, 0.58), 0.9);
}

/** One floor of the pyramid: it turns with everybody who stands on it. The other half of the script is drawn here, too. */
export const disc: PieceMaker = (solid) => {
  const r = solid.halfX / 0.44;
  const off = -solid.x;
  const speed = Math.abs(solid.belt?.s ?? 2.6) / (r * 0.7);
  const list: Shine[] = [];
  const top = r < 5;
  const turning = bare(() =>
    made((bench) => {
      const wood = bench('wood');
      // Boards like the pieces of a cake, in two colours.
      const n = Math.round(r * 3.4);
      const p = (a: number, q: number, y: number): Point => [Math.cos(a) * q, y, Math.sin(a) * q];
      for (const i of each(n)) {
        const [a, b] = [(i / n) * TAU, ((i + 0.94) / n) * TAU];
        wood.quad([p(b, r, 0), p(a, r, 0), p(a, 0.6, 0), p(b, 0.6, 0)], nth(PINE, i * 3), [1, 1, 0.9, 0.9]);
        wood.quad([p(a, 0.6, -0.5), p(a, r - 0.2, -0.6), p(b, r - 0.2, -0.6), p(b, 0.6, -0.5)], PINE[2] as Tone, 0.6);
      }
      bench('cloth').lathe([0, -0.62, 0], [0, 1, 0], [[0, r - 0.2], [0.1, r + 0.1], [0.3, r + 0.16], [0.56, r + 0.1], [0.62, r - 0.05]], 48, (t) => (t > 0.3 && t < 0.72 ? RED[1] as Tone : tone('#2f7a55')));
      for (const i of each(Math.round(r * 2.6))) bench('gold').ball(...p((i / Math.round(r * 2.6)) * TAU, r + 0.16, -0.32), 0.13, BRASS[3] as Tone, 8, 6);
      // Figures stand near the middle, so that there is room to walk outside.
      const inner = top ? 0 : r - 3.6;
      const count = top ? 0 : Math.round(inner * 1.7);
      for (const i of each(count)) list.push(figure(bench, ...p((i / count) * TAU, inner - 0.5, 0), i + Math.round(r), 0.92));
    }),
  );
  const frame = bare(() =>
    made((bench) => {
      // The column in the middle, and the candles whose warmth turns everything.
      const wood = bench('wood');
      wood.lathe([0, -0.6, 0], [0, 1, 0], [[0, 0.5], [0.4, 0.6], [0.8, 0.36], [2.6, 0.3], [3.1, 0.5], [3.4, 0.4]], 12, OAK[1] as Tone);
      if (r > 9) for (const i of each(8)) {
        const a = (i / 8) * TAU + 0.2;
        const [x, z] = [Math.cos(a) * (r + 1.5), Math.sin(a) * (r + 1.5)];
        if (Math.abs(x) < 5) continue;
        bench('gold').lathe([x, -3.2, z], [0, 1, 0], [[0, 0.9], [0.16, 0.9], [0.24, 0.3], [2.2, 0.22], [2.3, 0.7], [2.5, 0.72], [2.5, 0.3]], 14, BRASS[1] as Tone);
        bench('cloth').lathe([x, -0.8, z], [0, 1, 0], [[0, 0.42], [1.7, 0.4], [1.8, 0.3], [1.76, 0.001]], 12, RED[1] as Tone);
        list.push(flame(x, 1.5, z, 4.2, '#ffac3c'));
      }
      if (!top) return;
      // A crown of arches above the last floor carries the great wings.
      for (const i of each(4)) {
        const a = (i / 4) * TAU + Math.PI / 4;
        const [x, z] = [Math.cos(a) * r * 0.96, Math.sin(a) * r * 0.96];
        wood.tube([[x, -0.4, z], [x * 1.02, 3.6, z * 1.02], [x * 0.7, 6.4, z * 0.7], [0, 7.4, 0]], 0.2, 8, OAK[1] as Tone);
        list.push(flame(x, 4.6, z, 2));
      }
      wood.lathe([0, 7, 0], [0, 1, 0], [[0, 0.5], [0.7, 0.6], [1, 0.3], [2, 0.2], [2.5, 0.001]], 12, RED[1] as Tone);
    }),
  );
  const wings = top
    ? bare(() =>
        made((bench) => {
          for (const i of each(12)) {
            const a = (i / 12) * TAU;
            const [c, s] = [Math.cos(a), Math.sin(a)];
            bench('wood').beam([c * 0.4, 0, s * 0.4], [c * 5, 0, s * 5], 0.1, 0.1, OAK[1] as Tone, 0.02);
            const w = 0.85;
            const leaf: [Point, Point, Point, Point] = [[c * 2.4 - s * w, -0.3, s * 2.4 + c * w], [c * 8.6 - s * w * 1.5, -0.42, s * 8.6 + c * w * 1.5], [c * 8.6 + s * w * 1.5, 0.42, s * 8.6 - c * w * 1.5], [c * 2.4 + s * w, 0.3, s * 2.4 - c * w]];
            bench('wood').quad(leaf, nth([PINE[1], PINE[3]] as Tone[], i), 1);
            bench('wood').quad([leaf[3], leaf[2], leaf[1], leaf[0]], PINE[2] as Tone, 0.8);
          }
        }),
      )
    : null;
  if (wings) wings.position.y = 7.6;
  const spin = group(turning, wings);
  const root = group();
  spin.position.x = frame.position.x = off;
  root.add(spin, frame);
  turning.userData.shines = [];
  shines(root, []);
  root.userData.turning = { spin, lights: list };
  return alive(root, [turning, ...(wings ? [wings] : [])], (now) => {
    turning.rotation.y = now * speed;
    if (wings) wings.rotation.y = now * 0.45;
  });
};
/** Drawn by its other half. */
export const dischalf: PieceMaker = () => group();

/** A wooden angel flies around the pyramid and carries whoever sits down between its wings. */
export const angel: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const body = bare(() =>
    made((bench) => {
      const m = bench('skin');
      const wood = bench('wood');
      // It lies in the air, arms ahead with a candle; its wings are the seat. It flies towards -Z.
      for (const s of [-1, 1]) for (const i of each(5)) {
        const z = mix(-r * 0.8, r * 0.86, i / 4);
        const w = r * (1.1 - 0.12 * Math.abs(i - 1.6));
        wood.beam([s * 0.3, -0.1, z], [s * w, -0.1 + 0.08 * i, z + 0.2], (r * 1.9) / 5, 0.16, nth([tone('#f0c04a'), tone('#e0a838'), tone('#f8d880')], i), 0.05, i);
      }
      wood.lathe([0, -0.5, r * 1.2], [0, 0.02, -1], curved([[0, 0.62], [0.4, 0.6], [1.6, 0.44], [r * 1.9, 0.36], [r * 2.1, 0.2]]), 14, (t) => (t < 0.12 ? BRASS[3] as Tone : tone('#e8e0f4')));
      m.ball(0, -0.2, -r * 1.16, 0.44, tone('#f0c49c'), 14, 10);
      m.ball(0, -0.02, -r * 1.1, [0.48, 0.4, 0.46], tone('#b0702c'), 12, 9);
      for (const s of [-1, 1]) {
        m.ball(s * 0.16, -0.2, -r * 1.16 - 0.4, 0.05, tone('#2a2430'), 6, 4);
        m.ball(s * 0.26, -0.32, -r * 1.16 - 0.34, [0.09, 0.06, 0.04], tone('#e88a72'), 7, 5);
        m.tube([[s * 0.34, -0.5, -r * 0.8], [s * 0.5, -0.75, -r * 1.2], [s * 0.14, -0.7, -r * 1.55]], 0.13, 7, tone('#e8e0f4'));
      }
      m.lathe([0, -0.9, -r * 1.6], [0, 1, 0], [[0, 0.12], [0.7, 0.11], [0.72, 0.001]], 8, WHITE);
      bench('gold').tube(ring(0, 0.52, -r * 1.12, 0.4, 14), 0.05, 5, BRASS[3] as Tone, { closed: true });
      for (const s of [-1, 1]) bench('cloth').tube([[s * r * 0.6, 0, 0.2], [s * r * 0.3, 4, 0.1], [0, 8, 0]], 0.05, 4, RED[1] as Tone);
    }),
  );
  const root = group(body);
  shines(root, [flame(0, 0.1, -r * 1.6, 1.8)]);
  return alive(root, [body], (_now, _dt, { s, x }) => {
    // Always along its circle.
    body.rotation.y = -Math.atan2(x, s) - Math.PI / 2;
    body.rotation.z = 0.07;
  });
};

/** A porch with a balcony of timber; its front is a trellis with frozen roses. */
export const balcony: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = group(
    ...snowBlock(w - 0.1, d - 0.1, 0.4, { square: 8, flare: 0, rough: 0.03, seed: 2 }),
    made((bench) => {
      const wood = bench('wood');
      timbered(bench, -w + 0.2, w - 0.2, below, -0.5, d - 0.36, { tint: tone('#c4685a'), storey: 4.4, windows: false, seed: 1 });
      // The trellis.
      for (const i of each(8)) wood.beam([mix(-w + 0.5, w - 0.5, i / 7), below, d - 0.05], [mix(-w + 0.5, w - 0.5, i / 7), -0.4, d - 0.05], 0.14, 0.14, CREAM[2] as Tone, 0.03);
      for (const i of each(9)) wood.beam([-w + 0.3, mix(below + 0.6, -0.8, i / 8), d + 0.03], [w - 0.3, mix(below + 0.6, -0.8, i / 8), d + 0.03], 0.14, 0.14, CREAM[2] as Tone, 0.03);
      for (const i of each(5)) {
        const x = mix(-w + 0.8, w - 0.8, i / 4);
        bench('bark').tube(each(7).map((k): Point => [x + 0.7 * Math.sin(k * 1.4 + i * 2), mix(below, -0.8, k / 6), d + 0.14]), (t) => 0.12 - 0.07 * t, 6, TIMBER[2]);
        for (const k of each(6)) bench('petal').ball(x + 0.7 * Math.sin(k * 1.2 + i * 2 + 0.5), mix(below + 1, -0.9, k / 5), d + 0.24, 0.2, nth([RED[1], tone('#f0d0d8'), RED[3]] as Tone[], i + k), 8, 6);
      }
      for (const s of [-1, 1]) {
        box(wood, s * (w - 0.24), below, -0.3, 0, 0.5, d * 2 - 0.5, TIMBER[1], 0.1, s);
        for (const i of each(9)) wood.lathe([s * (w - 0.24), 0, mix(-d + 0.3, d - 0.3, i / 8)], [0, 1, 0], [[0, 0.1], [0.3, 0.17], [0.7, 0.08], [1.1, 0.13], [1.3, 0.09]], 7, nth(TIMBER as readonly Tone[], i));
        box(wood, s * (w - 0.24), 1.3, 1.5, 0, 0.34, d * 2 - 0.2, TIMBER[3], 0.05, s);
        list.push(...strung(bench, [s * (w - 0.06), 1.26, d - 0.1], [s * (w - 0.06), 1.26, -d + 0.1], 0.3, 1));
      }
      list.push(...strung(bench, [-w + 0.2, -0.5, d + 0.22], [w - 0.2, -0.5, d + 0.22], 0.7, 1));
      for (const s of [-1, 1]) lit(bench, s * 2, below + 2.4, -d + 0.2, 1.4, 2.2, s + 2);
    }),
  );
  return shines(root, list);
};

// ----------------------------------------------------------------------------------- the first gate

const SANDSTONE = [tone('#c8b49c'), tone('#d2bfa6'), tone('#bda891'), tone('#cdb9a0')] as const;

/** Half of the gate tower: a pier of stone with a passage beside it. The left one also draws the arch above. */
export const gatepier: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const parts: THREE.Object3D[] = [];
  const side = solid.x < 0 ? -1 : 1;
  parts.push(
    made((bench) => {
      const stone = bench('plaster');
      // The same wall in front and, turned around, at the back.
      for (const turn of [0, Math.PI]) {
        const front = made((inner) => masonry(inner('plaster'), -w, w, below, 0, d - 0.7, 0.7, { course: 1.3, tones: SANDSTONE }));
        front.rotation.y = turn;
        parts.push(front);
      }
      for (const s of [-1, 1]) box(stone, s * (w - 0.4), below, 0, 0, 0.84, d * 2 - 0.5, SANDSTONE[(s + 2) % 4] as Tone, 0.14, s);
      if (side > 0) {
        // The arch, a timbered storey above it, and a steep roof.
        const mid = -solid.x;
        const half = Math.abs(solid.x) + w;
        for (const z of [-1, 1]) for (const i of each(9)) {
          const [a0, a1] = [(i / 9) * Math.PI, ((i + 1) / 9) * Math.PI];
          const r = Math.abs(solid.x) - w;
          const p = (a: number, q: number): Point => [mid + Math.cos(a) * q, -4.6 + Math.sin(a) * q, z * (d + 0.02)];
          const face: [Point, Point, Point, Point] = [p(a1, r), p(a0, r), p(a0, r + 1), p(a1, r + 1)];
          stone.quad(z > 0 ? face : (face.reverse() as [Point, Point, Point, Point]), nth(STONES, i * 3), 1.05);
        }
        for (const z of [-1, 1]) {
          const r = Math.abs(solid.x) - w + 0.9;
          for (const i of each(12)) {
            const [x0, x1] = [mix(-r, r, i / 12), mix(-r, r, (i + 1) / 12)];
            const y = -4.6 + Math.sqrt(Math.max(0, r * r - ((x0 + x1) / 2) ** 2));
            const q: [Point, Point, Point, Point] = [[mid + x0, y, z * d], [mid + x1, y, z * d], [mid + x1, 0.4, z * d], [mid + x0, 0.4, z * d]];
            stone.quad(z > 0 ? q : [q[1], q[0], q[3], q[2]], nth(STONES, i), 0.9);
          }
        }
        const upper = made((inner) => timbered(inner, -half, half, 0.4, 6.4, 0, { tint: tone('#e2c694'), storey: 3, seed: 2 }));
        upper.position.set(mid, 0, d + 0.6);
        const back = upper.clone();
        back.position.z = -d - 0.6;
        back.rotation.y = Math.PI;
        parts.push(upper, back);
        for (const s of [-1, 1]) box(bench('plaster'), mid + s * half, 0.4, 6.4, 0, 0.3, d * 2 + 1.2, tone('#d8b884'), 0.05);
        box(bench('wood'), mid, 0, 0.6, 0, half * 2 + 0.6, d * 2 + 1.8, TIMBER[1], 0.12);
        const [e, top, out] = [half + 0.7, 14.4, d + 1.5];
        parts.push(snowSheet([[mid - e, 6, out], [mid + e, 6, out], [mid + e * 0.7, top, 0], [mid - e * 0.7, top, 0]], 0.7, 1), snowSheet([[mid + e, 6, -out], [mid - e, 6, -out], [mid - e * 0.7, top, 0], [mid + e * 0.7, top, 0]], 0.7, 2));
        for (const s of [-1, 1]) parts.push(snowSheet(s > 0 ? [[mid + e, 6, out], [mid + e, 6, -out], [mid + e * 0.7, top, -0.1], [mid + e * 0.7, top, 0.1]] : [[mid - e, 6, -out], [mid - e, 6, out], [mid - e * 0.7, top, 0.1], [mid - e * 0.7, top, -0.1]], 0.7, 3));
        bench('gold').tube([[mid, top, 0], [mid, top + 3, 0]], 0.09, 6, BRASS[1] as Tone);
        bench('gold').ball(mid, top + 1.4, 0, 0.34, BRASS[3] as Tone, 10, 8);
        icicles(bench, [mid - e, 5.8, out + 0.1], [mid + e, 5.8, out + 0.1], 0.8, 1, 3);
        list.push(...strung(bench, [mid - half, 5.4, d + 0.95], [mid, 5.4, d + 0.95], 0.9, 1.1), ...strung(bench, [mid, 5.4, d + 0.95], [mid + half, 5.4, d + 0.95], 0.9, 1.1));
      }
      // A torch at the side of the passage.
      bench('metal').tube([[-side * (w + 0.1), -6.6, d + 0.1], [-side * (w - 0.2), -7, d + 0.7], [-side * (w - 0.2), -6, d + 0.8]], 0.1, 6, IRON[3] as Tone);
      list.push(flame(-side * (w - 0.2), -5.6, d + 0.8, 3.6, '#ff9c3a'));
    }),
  );
  return shines(fuse(parts, new THREE.Vector3()), list);
};

/** The gate of iron: it goes up into the tower when the bell has rung. */
export const portcullis: PieceMaker = (solid) => {
  const { halfX: w } = solid;
  const tall = solid.top - solid.bottom;
  return bare(() =>
    made((bench) => {
      const m = bench('metal');
      for (const i of each(10)) {
        const x = mix(-w + 0.3, w - 0.3, i / 9);
        m.beam([x, -tall + 0.5, 0], [x, 0, 0], 0.24, 0.24, nth([IRON[1], IRON[3]] as Tone[], i), 0.05);
        m.lathe([x, -tall + 0.55, 0], [0, -1, 0], [[0, 0.17], [0.5, 0.001]], 6, IRON[3] as Tone);
      }
      for (const i of each(6)) {
        const y = mix(-tall + 0.9, -0.3, i / 5);
        m.beam([-w + 0.1, y, 0.1], [w - 0.1, y, 0.1], 0.24, 0.18, IRON[1] as Tone, 0.04);
        for (const k of each(10)) m.ball(mix(-w + 0.3, w - 0.3, k / 9), y, 0.22, 0.11, IRON[3] as Tone, 6, 4);
      }
      // The arms of the town: a squirrel would fit through, if it were not for the wreath.
      bench('moss').tube(ring(0, 0, 0, 1.5, 22).map(([x, , z]): Point => [x, -tall * 0.42 + z, 0.34]), 0.42, 8, tone('#3f7a48'), { closed: true, bump: (t, a) => 1 + 0.25 * Math.sin(t * 150) * Math.sin(a * 5) });
      for (const i of each(8)) bench('skin').ball(Math.cos((i / 8) * TAU) * 1.5, -tall * 0.42 + Math.sin((i / 8) * TAU) * 1.5, 0.78, 0.17, RED[1] as Tone, 8, 6);
      for (const s of [-1, 1]) bench('cloth').beam([0, -tall * 0.42 - 1.4, 0.8], [s * 0.6, -tall * 0.42 - 2.6, 0.8], 0.4, 0.06, RED[1] as Tone, 0.02);
    }),
  );
};

/** A bell on an arm of iron. It swings after it has been hit; `long` = how far its arm reaches up. */
export function bellOn(size: number, arm: (bench: Bench) => void): { root: THREE.Group; update(since: number): void } {
  const swinging = made((bench) => {
    bench('gold').lathe([0, -1.5 * size, 0], [0, 1, 0], curved([[0, size], [0.12 * size, 0.94 * size], [0.5 * size, 0.7 * size], [1.05 * size, 0.6 * size], [1.36 * size, 0.42 * size], [1.48 * size, 0.001]], 3), 22, (t) => (t < 0.14 || (t > 0.5 && t < 0.62) ? BRASS[3] as Tone : BRASS[1] as Tone));
    bench('metal').ball(0, -1.56 * size, 0, 0.2 * size, IRON[3] as Tone, 10, 7);
    bench('gold').tube([[-0.16 * size, 0, 0], [0, 0.26 * size, 0], [0.16 * size, 0, 0]], 0.07 * size, 6, BRASS[1] as Tone);
  });
  const root = group(swinging, made(arm));
  return {
    root,
    update(since) {
      swinging.rotation.x = since < 0 ? 0.03 * Math.sin(performance.now() * 0.0011) : 0.95 * Math.sin(since * 6.4) * Math.exp(-since * 0.42);
    },
  };
}

/** The bell above the gate. Its rope is a stiff icicle. */
export const gatebell: SwitchMaker = () => {
  const { root, update } = bellOn(1.15, (bench) => {
    const m = bench('metal');
    m.tube([[0, 0.3, 0], [0, 1.1, 0], [0, 1.9, -1.4], [0, 2.1, -4.6]], 0.12, 7, IRON[3] as Tone);
    m.tube([[0, 1, -0.3], [0, 0.4, -1.6], [0, 0.2, -4.6]], 0.08, 6, IRON[1] as Tone);
    bench('glass').crystal([0, -1.9, 0], [0, -1, 0], 2.4, 0.12, 5, tone('#cfe4ff'), tone('#ffffff'));
  });
  return { root, update };
};
