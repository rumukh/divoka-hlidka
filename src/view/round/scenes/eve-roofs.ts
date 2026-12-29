import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import type { SwitchMaker } from '../things';
import { bare, flame, icicles, lit, PLASTER, type Shine, shines, snowBlock, snowSheet, strung, TIMBER, timbered } from './eve-kit';
import { GAY as COLORS } from './eve-lights';
import { bellOn } from './eve-market';
import { alive, box, BRASS, CREAM, each, GAY, IRON, made, mix, nth, OAK, PINE, RED, STONES, TAU } from './lodge-kit';

/** Over the roofs: gables under thick snow, chimneys that are warm, a crane with baskets full of ornaments, and snow that slides. */

const BRICK = [tone('#b8604a'), tone('#a5503c'), tone('#c87458'), tone('#94442f')] as const;

/** A drift of snow that leads up. */
export const drift: PieceMaker = (solid) => group(...snowBlock(solid.halfX, solid.halfS, 4, { riseS: solid.riseS, flare: 0.35, square: 3, seed: 4 }));
/** Snow so soft that she bounces on it. */
export const softdrift: PieceMaker = (solid) => {
  const heap = group(...snowBlock(solid.halfX, solid.halfS, solid.top - solid.bottom + 0.4, { flare: 0.5, square: 2.6, rough: 0.14, seed: 6 }));
  const root = group(heap);
  return alive(root, [heap], (_now, _dt, _away, kick) => {
    heap.scale.y = 1 - 0.34 * kick * kick * Math.cos((1 - kick) * 12);
  });
};

/** A shed at the foot of the house, with firewood under its eaves. */
export const shed: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = group(
    ...snowBlock(w + 0.2, d + 0.2, 0.8, { square: 7, flare: 0, seed: 8 }),
    made((bench) => {
      const wood = bench('wood');
      box(wood, 0, below, -0.7, 0, w * 2 - 1, d * 2 - 1.2, TIMBER[2], 0.1);
      for (const s of [-1, 1]) for (const i of each(12)) box(wood, mix(-w + 0.8, w - 0.8, i / 11), below, -0.8, s * (d - 0.55), (w * 2 - 1.2) / 12 - 0.04, 0.2, nth(OAK, i * 3 + s), 0.04, i);
      for (const s of [-1, 1]) for (const i of each(10)) box(wood, s * (w - 0.5), below, -0.8, mix(-d + 0.8, d - 0.8, i / 9), 0.2, (d * 2 - 1.4) / 10 - 0.04, nth(OAK, i * 2 + s), 0.04, i);
      for (const s of [-1, 1]) for (const i of each(4)) box(wood, s * (w - 0.2), below, -0.7, mix(-d + 0.5, d - 0.5, i / 3), 0.4, 0.4, nth(TIMBER as readonly Tone[], i), 0.06, i);
      // Logs, a door with a heart, a lantern.
      for (const i of each(22)) {
        const [x, y] = [-w + 1.5 + (i % 6) * 0.62 + (Math.floor(i / 6) % 2) * 0.3, below + 0.3 + Math.floor(i / 6) * 0.52];
        bench('bark').lathe([x, y, d - 0.5], [0, 0, 1], [[0, 0.3], [0.9, 0.3]], 9, OAK[2] as Tone);
        bench('skin').lathe([x, y, d + 0.4], [0, 0, 1], [[0, 0.28], [0.01, 0.001]], 9, PINE[i % 4] as Tone);
      }
      box(wood, w * 0.4, below, below + 2.8, d - 0.38, 1.7, 0.2, RED[0] as Tone, 0.06);
      bench('window').ball(w * 0.4, below + 2.1, d - 0.26, [0.2, 0.2, 0.03], tone('#ffb24a'), 10, 6);
      list.push(flame(w * 0.4, below + 3.3, d + 0.1, 2.4), ...strung(bench, [-w, -0.8, d + 0.14], [w, -0.8, d + 0.14], 0.5, 1));
      icicles(bench, [-w, -0.75, d + 0.2], [w, -0.75, d + 0.2], 0.9, 0.8, 2);
    }),
  );
  return shines(root, list);
};

/** The pipe that brings the rain down; now it is full of ice. */
export const pipe: PieceMaker = (solid) => {
  const long = solid.top - solid.bottom;
  const r = solid.halfS;
  return made((bench) => {
    const m = bench('metal');
    m.tube([[0, 0.1, 0], [0, -long + 0.2, 0]], r * 0.8, 12, IRON[3] as Tone);
    for (const i of each(Math.round(long / 1.5))) m.lathe([0, -0.6 - i * 1.5, 0], [0, 1, 0], [[0, r * 0.8], [0.03, r * 1.05], [0.16, r * 1.05], [0.19, r * 0.8]], 12, tone('#9aa6bc'));
    m.lathe([0, -0.1, 0], [0, 1, 0], [[0, r * 0.8], [0.4, r * 1.7], [0.5, r * 1.7]], 12, IRON[3] as Tone);
    for (const i of each(7)) bench('glass').crystal([Math.sin(i * 2.4) * r * 0.7, -1.2 - i * 1.2, Math.cos(i * 2.4) * r * 0.7], [0, -1, 0], 0.9, 0.08, 5, tone('#cfe4ff'), tone('#ffffff'));
  });
};

/** A house whose ridge leads along the way; the script calls its two slopes `slope`, they are drawn here. */
export const snowhouse: PieceMaker = (solid) => {
  const { halfS: d } = solid;
  const [half, steep, tall] = [6, 0.6, solid.top - solid.bottom];
  const eaves = -0.06 - steep * (half - 1.4);
  const tint = PLASTER[solid.id % 5] as Tone;
  const list: Shine[] = [];
  const root = new THREE.Group();
  // The snow: level on the ridge, down on both sides, thick at the eaves.
  root.add(...snowBlock(1.44, d + 0.1, 0.7, { square: 9, flare: 0.5, seed: 2 }));
  for (const s of [-1, 1]) {
    const [x0, x1, y0, y1] = [s * 1.3, s * (half + 0.5), -0.42, eaves - 0.4 - steep * 0.5];
    root.add(snowSheet(s > 0 ? [[x1, y1, d + 0.2], [x1, y1, -d - 0.2], [x0, y0, -d - 0.2], [x0, y0, d + 0.2]] : [[x1, y1, -d - 0.2], [x1, y1, d + 0.2], [x0, y0, d + 0.2], [x0, y0, -d - 0.2]], 0.44, s + 3));
  }
  root.add(
    made((bench) => {
      const wood = bench('wood');
      for (const z of [1, -1]) {
        // A gable at both ends, with a window below its top and a board along its edges.
        const face = made((inner) => {
          timbered(inner, -half + 0.5, half - 0.5, -tall, eaves - 0.2, 0, { tint, seed: solid.id });
          const m = inner('plaster');
          const [a, b, c]: [Point, Point, Point] = [[-half + 0.5, eaves - 0.2, 0], [half - 0.5, eaves - 0.2, 0], [0, -0.7, 0]];
          m.quad([a, b, c, c], tint, 1);
          for (const s of [-1, 1]) inner('wood').beam([s * (half + 0.3), eaves - 0.7, 0.4], [0, -0.35, 0.4], 0.44, 0.34, TIMBER[3], 0.08);
          lit(inner, 0, eaves + 0.1, 0.02, 1.3, 1.5, 1);
        });
        face.position.z = z * (d - 0.2);
        face.rotation.y = z > 0 ? 0 : Math.PI;
        root.add(face);
        // Lights along the edges of the roof, as in every street tonight.
        for (const s of [-1, 1]) list.push(...strung(bench, [s * (half + 0.2), eaves - 0.9, z * (d + 0.24)], [0, -0.55, z * (d + 0.24)], 0.16, 0.9));
      }
      for (const s of [-1, 1]) {
        const wall = made((inner) => timbered(inner, -d + 0.4, d - 0.4, -tall, eaves - 0.2, 0, { tint, seed: solid.id + 3 }));
        wall.position.x = s * (half - 0.5);
        wall.rotation.y = (s * Math.PI) / 2;
        root.add(wall);
        box(wood, s * (half + 0.3), eaves - 0.86, eaves - 0.5, 0, 0.3, d * 2 + 0.3, TIMBER[1], 0.06, s);
        list.push(...strung(bench, [s * (half + 0.62), eaves - 0.62, d], [s * (half + 0.62), eaves - 0.62, -d], 0.2, 1.25));
        icicles(bench, [s * (half + 0.7), eaves - 0.75, d], [s * (half + 0.7), eaves - 0.75, -d], 1.2, 1, s + 4);
      }
      // A dormer on the right slope, and a small warm chimney on the left one.
      box(bench('plaster'), -3.6, -2.6, 0.9, -d * 0.3, 1.3, 1.3, BRICK[0], 0.08);
      box(bench('plaster'), -3.6, 0.8, 1.05, -d * 0.3, 1.6, 1.6, BRICK[2], 0.06);
    }),
  );
  return shines(root, list);
};
/** Drawn by the house, or by nobody. */
export const slope: PieceMaker = () => group();

/** A tall chimney of bricks: rough enough to climb, with lights wound around it. On its top the snow has melted. */
export const chimney: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = made((bench) => {
    const m = bench('plaster');
    const rows = Math.round(-below / 0.62);
    for (const r of each(rows)) {
      const y = -0.5 - r * 0.62;
      const k = 1 - 0.12 * (1 - Math.min(1, r / 5)) + 0.02 * Math.min(6, Math.max(0, r - 14));
      const off = (r % 2) * 0.5;
      for (const [nx, nz, half] of [[0, 1, w], [0, -1, w], [1, 0, d], [-1, 0, d]] as const) {
        const count = Math.max(2, Math.round(half * 1.5));
        for (const i of each(count + (off ? 1 : 0))) {
          const [a, b] = [Math.max(-half, mix(-half, half, (i - off) / count)), Math.min(half, mix(-half, half, (i + 1 - off) / count))];
          if (b - a < 0.1) continue;
          const mid = ((a + b) / 2) * k;
          const out = (nx ? w : d) * k - 0.14;
          const stick = 0.02 * ((i * 7 + r * 3) % 4);
          box(m, nx ? nx * (out + stick) : mid, y - 0.29, y + 0.29, nz ? nz * (out + stick) : mid, nx ? 0.3 : (b - a) * k - 0.05, nz ? 0.3 : (b - a) * k - 0.05, nth(BRICK as readonly Tone[], i * 3 + r * 5), 0.04, i);
        }
      }
    }
    box(m, 0, below, -0.6, 0, w * 1.8, d * 1.8, tone('#7a4436'), 0.05);
    box(m, 0, -0.56, -0.02, 0, w * 2, d * 2, STONES[1] as Tone, 0.12);
    box(m, 0, -0.9, -0.5, 0, w * 2 - 0.3, d * 2 - 0.3, STONES[2] as Tone, 0.1);
    // Four turns of lights.
    const turns = 4;
    const at = (t: number): Point => {
      const a = t * turns * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 / Math.max(Math.abs(c), Math.abs(s));
      return [c * k * (w + 0.12), -1.4 - t * 8, s * k * (d + 0.12)];
    };
    bench('cloth').tube(each(90).map((i) => at(i / 89)), 0.05, 4, tone('#1d3a2c'));
    for (const i of each(44)) {
      const color = nth(COLORS, i);
      const [x, y, z] = at((i + 0.5) / 44);
      bench('glow').ball(x * 1.02, y, z * 1.02, 0.1, tone(color), 7, 5);
      list.push({ at: [x * 1.04, y, z * 1.04], color, size: 0.9 });
    }
  });
  return shines(root, list);
};

/** The canvas of a stall in the street, heavy with snow: it throws whoever falls back up to the roofs. */
export const canopy: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const cloth = group(...snowBlock(w - 0.3, d - 0.3, 0.5, { square: 6, flare: 0, rough: 0.1, seed: solid.id % 7 }));
  const root = group(
    cloth,
    made((bench) => {
      for (const x of [-1, 1]) for (const z of [-1, 1]) bench('wood').tube([[x * (w - 0.4), below, z * (d - 0.4)], [x * (w - 0.4), -0.2, z * (d - 0.4)]], 0.16, 8, OAK[1] as Tone);
      for (const i of each(12)) for (const s of [-1, 1]) {
        const [a, b] = [mix(-w, w, i / 12), mix(-w, w, (i + 1) / 12)];
        const q: [Point, Point, Point, Point] = [[a, -1.2, s * d], [b, -1.2, s * d], [b, -0.3, s * (d - 0.1)], [a, -0.3, s * (d - 0.1)]];
        const color = i % 2 ? RED[1] as Tone : CREAM[1] as Tone;
        bench('cloth').quad(q, color);
        bench('cloth').quad([q[1], q[0], q[3], q[2]], color, 0.8);
      }
      list.push(...strung(bench, [-w, -1.2, d + 0.1], [w, -1.2, d + 0.1], 0.3, 1.1), flame(0, -2, 0, 3.6));
      // Boxes with apples and nuts under it.
      for (const i of each(5)) {
        const x = mix(-w + 1.5, w - 1.5, i / 4);
        box(bench('wood'), x, below, below + 1.1, 0, 1.7, 2.2, nth(PINE, i), 0.06, i);
        for (const k of each(9)) bench('skin').ball(x - 0.5 + (k % 3) * 0.5, below + 1.16, -0.6 + Math.floor(k / 3) * 0.6, 0.26, nth([GAY[0], GAY[1], OAK[0]] as Tone[], i), 8, 6);
      }
    }),
  );
  shines(root, list);
  return alive(root, [cloth], (_now, _dt, _away, kick) => {
    cloth.position.y = -1.3 * kick * kick * Math.max(0, Math.sin((1 - kick) * 9 + 0.6));
  });
};

/** A tower of scaffolding, from which the streets are decorated: a platform with a crane. */
export const turret: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = group(
    ...snowBlock(w - 0.5, d - 0.5, 0.32, { square: 8, flare: 0, rough: 0.05, seed: 9 }),
    made((bench) => {
      const wood = bench('wood');
      for (const i of each(9)) box(wood, 0, -0.62, -0.26, mix(-d + 0.5, d - 0.5, i / 8), w * 2, (d * 2) / 9 - 0.06, nth(PINE, i * 3), 0.05, i);
      const [a, b] = [w - 0.5, d - 0.5];
      for (const x of [-1, 1]) for (const z of [-1, 1]) wood.beam([x * (a + 1.4), below, z * (b + 1)], [x * a, -0.6, z * b], 0.5, 0.5, nth(OAK, x + z + 2), 0.08);
      const floors = 4;
      const p = (x: number, z: number, t: number): Point => [x * mix(a + 1.4, a, t), mix(below, -0.6, t), z * mix(b + 1, b, t)];
      for (const f of each(floors)) {
        const [t0, t1] = [f / floors, (f + 1) / floors];
        for (const s of [-1, 1]) {
          wood.beam(p(-1, s, t0), p(1, s, t1), 0.26, 0.2, OAK[2] as Tone, 0.05);
          wood.beam(p(1, s, t0), p(-1, s, t1), 0.26, 0.2, OAK[1] as Tone, 0.05);
          wood.beam(p(s, -1, t0), p(s, 1, t1), 0.2, 0.26, OAK[2] as Tone, 0.05);
          wood.beam(p(-1, s, t1), p(1, s, t1), 0.3, 0.3, OAK[0] as Tone, 0.05);
          wood.beam(p(s, -1, t1), p(s, 1, t1), 0.3, 0.3, OAK[0] as Tone, 0.05);
        }
        list.push(...strung(bench, p(-1, 1.02, t1), p(1, 1.02, t1), 0.8, 1.2));
      }
      // A rail on both sides, and the arm of the crane with its wheel.
      for (const s of [-1, 1]) {
        for (const i of each(6)) wood.tube([[s * (w - 0.2), -0.3, mix(-d + 0.4, d - 0.4, i / 5)], [s * (w - 0.2), 1.3, mix(-d + 0.4, d - 0.4, i / 5)]], 0.11, 6, OAK[1] as Tone);
        wood.beam([s * (w - 0.2), 1.3, -d + 0.3], [s * (w - 0.2), 1.3, d - 0.3], 0.18, 0.18, OAK[0] as Tone, 0.04);
        list.push(...strung(bench, [s * (w - 0.1), 1.2, d - 0.4], [s * (w - 0.1), 1.2, -d + 0.4], 0.4, 1));
      }
      for (const s of [-1, 1]) wood.beam([s * (w - 1), -0.4, -d + 1], [s * 1.4, 7.2, -d + 0.4], 0.34, 0.34, OAK[2] as Tone, 0.07);
      wood.beam([0, 7.2, d * 0.4], [0, 7.6, -d - 3], 0.44, 0.44, OAK[1] as Tone, 0.08);
      bench('metal').lathe([-0.2, 7.5, -d - 2.6], [1, 0, 0], [[0, 0.001], [0, 0.6], [0.08, 0.7], [0.14, 0.5], [0.26, 0.5], [0.32, 0.7], [0.4, 0.6], [0.4, 0.001]], 18, IRON[3] as Tone);
      list.push(flame(0, 6.6, -d - 0.4, 3.4));
      // A box with stars that have not found their place yet.
      box(wood, -w + 2, -0.2, 0.9, d - 2.4, 2, 2, PINE[1] as Tone, 0.08, 4);
      for (const i of each(7)) bench('gold').crystal([-w + 2, 1, d - 2.4], [Math.cos((i / 7) * TAU), 0.5, Math.sin((i / 7) * TAU)], 1, 0.14, 4, BRASS[1] as Tone, BRASS[3] as Tone);
    }),
  );
  return shines(root, list);
};

/** The bell of the crane: a small ship's bell on a post. */
export const hoistbell: SwitchMaker = () =>
  bellOn(0.62, (bench) => {
    const wood = bench('wood');
    wood.tube([[0.9, -1.2, 0], [0.9, 0.7, 0]], 0.12, 8, OAK[1] as Tone);
    wood.beam([1, 0.62, 0], [-0.2, 0.5, 0], 0.2, 0.2, OAK[0] as Tone, 0.04);
    wood.beam([0.9, 0, 0], [0.3, 0.5, 0], 0.14, 0.14, OAK[2] as Tone, 0.03);
    bench('metal').tube([[0, 0.14, 0], [0, 0.5, 0]], 0.04, 5, IRON[3] as Tone);
    bench('cloth').tube([[0, -0.9, 0], [0.04, -1.3, 0.02]], 0.05, 5, RED[1] as Tone);
  });

/** A basket full of glowing glass balls. It comes up from the street on its rope. */
export const basket: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const root = bare(() =>
    made((bench) => {
      const m = bench('cloth');
      // A lid of boards in the middle to stand on, a woven rim, and balls on both sides.
      for (const i of each(5)) box(bench('wood'), mix(-w * 0.8, w * 0.8, i / 4), -0.22, 0, 0, (w * 1.7) / 5, d * 1.7, nth(PINE, i * 2), 0.05, i);
      const oval = (q: number, y: number, count = 40): Point[] => each(count).map((i): Point => {
        const a = (i / count) * TAU;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        const k = (Math.abs(c) ** 4 + Math.abs(s) ** 4) ** -0.25;
        return [c * k * w * q, y, s * k * d * q];
      });
      for (const r of each(9)) m.tube(oval(1.02 - 0.02 * r - 0.06 * Math.max(0, r - 5), -0.1 - r * 0.24), 0.14, 5, nth([tone('#b8854a'), tone('#a06c36'), tone('#c99a5c')], r), { closed: true, bump: (t) => 1 + 0.35 * Math.sin(t * 40 * Math.PI + r * Math.PI) });
      m.tube(oval(1.06, 0.02), 0.2, 6, tone('#8a5a2c'), { closed: true });
      for (const i of each(14)) {
        const a = (i / 14) * TAU;
        const [x, z] = [Math.cos(a) * (w + 0.12), Math.sin(a) * (d + 0.12)];
        const color = nth(COLORS, i);
        bench('skin').ball(x, -0.5 - (i % 2) * 0.55, z, 0.4, nth(GAY, i), 12, 9);
        list.push({ at: [x * 1.06, -0.5 - (i % 2) * 0.55, z * 1.06], color, size: 1.7 });
      }
      // The ropes go up to the cable.
      for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube([[x * w * 0.86, 0, z * d * 0.86], [x * w * 0.4, 5, z * d * 0.4], [0, 8.4, 0]], 0.07, 5, tone('#d8c090'));
      m.tube([[0, 8.4, 0], [0, 34, 0]], 0.09, 5, tone('#d8c090'));
      bench('metal').ball(0, 8.5, 0, 0.26, IRON[3] as Tone, 9, 7);
    }),
  );
  return shines(root, list);
};

/** Lumps of snow that slide down a slope of the half sizes `w` and `d`, again and again. */
function sliding(w: number, d: number, riseS: number, speed: number): { root: THREE.Group; move(now: number): void } {
  const count = Math.round((w * d) / 7);
  const lumps = each(count).map((i) => {
    const r = 0.5 + 0.7 * ((i * 0.618) % 1);
    const lump = group(...snowBlock(r * 1.4, r, 0.4, { square: 2.5, flare: 0.3, rough: 0.16, seed: i }));
    lump.userData.at = (i * 0.37) % 1;
    lump.position.x = mix(-w + 1, w - 1, (i * 0.754) % 1);
    return lump;
  });
  const root = group(...lumps);
  return {
    root,
    move(now) {
      for (const lump of lumps) {
        const t = ((lump.userData.at as number) + (now * Math.abs(speed)) / (d * 2)) % 1;
        const z = speed < 0 ? mix(-d, d, t) : mix(d, -d, t);
        lump.position.z = z;
        lump.position.y = -riseS * z + 0.14 * Math.sin(Math.min(1, t * 8, (1 - t) * 8) * 1.57) - 0.1;
      }
    },
  };
}

/** The front half of a long roof: the snow on it slides down towards her. */
export const snowslide: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d, riseS } = solid;
  const list: Shine[] = [];
  const slide = sliding(w, d, riseS, -4);
  const low = -riseS * d;
  const root = group(
    ...snowBlock(w, d, 0.6, { riseS, square: 9, flare: 0, rough: 0.1, seed: 11 }),
    slide.root,
    made((bench) => {
      timbered(bench, -w + 0.4, w - 0.4, below, low - 0.5, d - 0.3, { tint: PLASTER[4], storey: 5, seed: 1 });
      box(bench('wood'), 0, low - 0.9, low - 0.4, d + 0.1, w * 2 + 0.4, 0.5, TIMBER[1], 0.1);
      for (const s of [-1, 1]) {
        const x = s * (w - 0.4);
        const q: [Point, Point, Point, Point] = [[x, below, d - 0.3], [x, below, -d], [x, riseS * d - 0.6, -d], [x, low - 0.6, d - 0.3]];
        bench('plaster').quad(s > 0 ? q : [q[1], q[0], q[3], q[2]], PLASTER[4], [0.85, 0.85, 1, 1]);
        for (const i of each(4)) box(bench('wood'), x + s * 0.06, below, -riseS * mix(d - 0.6, -d + 0.4, i / 3) - 0.8, mix(d - 0.6, -d + 0.4, i / 3), 0.24, 0.42, nth(TIMBER as readonly Tone[], i), 0.05, i);
      }
      list.push(...strung(bench, [-w, low - 0.7, d + 0.4], [w, low - 0.7, d + 0.4], 0.7, 1));
      icicles(bench, [-w, low - 0.5, d + 0.36], [w, low - 0.5, d + 0.36], 0.7, 1.3, 5);
    }),
  );
  shines(root, list);
  return alive(root, slide.root.children, (now) => slide.move(now));
};

/** And its back half: so long and so steep that one slides down on one's tail. */
export const longroof: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d, riseS } = solid;
  const list: Shine[] = [];
  const slide = sliding(w, d, riseS, 6);
  const root = group(
    ...snowBlock(w, d, 0.6, { riseS, square: 12, flare: 0, rough: 0.05, seed: 12 }),
    slide.root,
    made((bench) => {
      for (const s of [-1, 1]) {
        const x = s * (w - 0.2);
        const top = (z: number): number => Math.max(below + 0.2, -riseS * z - 0.6);
        for (const i of each(8)) {
          const [z0, z1] = [mix(d, -d, i / 8), mix(d, -d, (i + 1) / 8)];
          const q: [Point, Point, Point, Point] = [[x, below, z0], [x, below, z1], [x, top(z1), z1], [x, top(z0), z0]];
          if (top(z0) < below + 0.6) continue;
          bench('plaster').quad(s > 0 ? q : [q[1], q[0], q[3], q[2]], PLASTER[4], [0.85, 0.85, 1, 1]);
          box(bench('wood'), x + s * 0.06, below, top(z0) - 0.1, z0 - 0.3, 0.24, 0.42, nth(TIMBER as readonly Tone[], i), 0.05, i);
        }
        // A rim of planks keeps her on the slide, with lights all the way down.
        const rim = (z: number): Point => [s * (w + 0.16), -riseS * z + 0.5, z];
        bench('wood').beam(rim(d), rim(-d + 1), 0.24, 0.5, OAK[0] as Tone, 0.06);
        for (const i of each(4)) list.push(...strung(bench, rim(mix(d, -d + 1, i / 4)), rim(mix(d, -d + 1, (i + 1) / 4)), 0.3, 1.2));
      }
    }),
  );
  shines(root, list);
  return alive(root, slide.root.children, (now) => slide.move(now));
};

/** The dormer through which one gets into the attic: a small gable with an open window. */
export function dormer(): { root: THREE.Group; lights: Shine[] } {
  const list: Shine[] = [];
  const root = made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) box(wood, s * 1.3, -1.2, 2, -0.6, 0.3, 1.6, TIMBER[1], 0.06, s);
    box(wood, 0, 1.9, 2.2, -0.6, 3, 1.7, TIMBER[3], 0.06);
    bench('window').quad([[-1.15, -0.2, -0.9], [1.15, -0.2, -0.9], [1.15, 1.9, -0.9], [-1.15, 1.9, -0.9]], tone('#ff9e38'), [1, 1, 0.6, 0.6]);
    for (const s of [-1, 1]) {
      const wing = [[s * 1.15, 0, 0.2], [s * 2.1, 0, 0.9]] as const;
      wood.beam([...wing[0]], [...wing[1]], 0.14, 0.1, CREAM[2] as Tone, 0.02);
      wood.beam([wing[0][0], 1.8, wing[0][2]], [wing[1][0], 1.8, wing[1][2]], 0.14, 0.1, CREAM[2] as Tone, 0.02);
      wood.beam([wing[1][0], 0, wing[1][2]], [wing[1][0], 1.8, wing[1][2]], 0.12, 0.1, CREAM[2] as Tone, 0.02);
    }
    list.push(flame(0, 1.2, -0.3, 3), ...strung(bench, [-1.5, 2, 0.4], [1.5, 2, 0.4], 0.3, 0.7));
  });
  root.add(snowSheet([[-1.9, 2, -1.8], [0, 3.2, -1.8], [0, 3.2, 0.5], [-1.9, 2, 0.5]], 0.3, 1), snowSheet([[0, 3.2, -1.8], [1.9, 2, -1.8], [1.9, 2, 0.5], [0, 3.2, 0.5]], 0.3, 2));
  return { root, lights: list };
}
