import * as THREE from 'three';

import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { townsman } from '../market-people';
import { fuse } from '../fuse';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import { dress } from '../../surface';
import type { CoverMaker, DangerMaker } from '../things';
import { snowball } from '../winter-dangers';
import { SNOWY } from '../winter-trees';
import { bare, flame, icicles, PLASTER, type Shine, shines, snowBlock, snowSheet, strung, timbered } from './eve-kit';
import { type Bench, box, each, GAY, IRON, made, mix, nth, OAK, PINE, RED, STONES, TAU } from './lodge-kit';

/** A snowball fight and a castle of snow, people who learn to skate, and the yard in which Nimrod builds his machine. */

const ICE = [tone('#a8d0f4'), tone('#c8e4fc'), tone('#86b4e4')] as const;

/** A flag of the children: a carrot on red, or a star on blue. */
function flag(bench: Bench, x: number, y: number, z: number, tall: number, kind: number): void {
  bench('wood').tube([[x, y, z], [x, y + tall, z]], 0.09, 6, PINE[2] as Tone);
  const color = kind % 2 ? tone('#2f62b4') : RED[1] as Tone;
  const p = (a: number, b: number): Point => [x + a * 2, y + tall - 0.1 - b * 1.2 + 0.12 * Math.sin(a * 5), z + 0.16 * Math.sin(a * 6)];
  for (const i of each(5)) for (const s of [0, 1]) {
    const q: [Point, Point, Point, Point] = [p(i / 5, 1), p((i + 1) / 5, 1), p((i + 1) / 5, 0), p(i / 5, 0)];
    bench('cloth').quad(s ? [q[1], q[0], q[3], q[2]] : q, color, s ? 0.8 : 1);
  }
  for (const s of [-1, 1]) for (const i of each(5)) bench('skin').crystal([x + 1, y + tall - 0.7, z + s * 0.14], [Math.cos((i / 5) * TAU), Math.sin((i / 5) * TAU), 0], 0.4, 0.09, 4, tone('#ffd060'), tone('#fff0b0'));
}

/** A wall of snow bricks, just high enough to hide behind. */
export const snowwall: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = group();
  const rows = 2;
  const count = Math.round(w * 1.1);
  for (const r of each(rows)) for (const i of each(count)) {
    const wide = w / count;
    const brick = group(...snowBlock(wide * 0.99, d * (1 - 0.08 * r), tall / rows, { square: 6, flare: 0.02, rough: 0.05, seed: i * 3 + r }));
    brick.position.set(mix(-w + wide, w - wide, i / (count - 1)), -tall + ((r + 1) * tall) / rows, 0);
    g.add(brick);
  }
  // A heap of balls that are ready.
  for (const i of each(6)) {
    const ball = snowball(0.34, i);
    ball.position.set(w - 1.6 + (i % 3) * 0.6 + (i > 2 ? 0.3 : 0), -tall + 0.32 + (i > 4 ? 1 : i > 2 ? 0.5 : 0), -d - 0.7);
    g.add(ball);
  }
  return g;
};

/** A window in a wall of snow: an arch with warm light in it, a frame of snow, and icicles as its bars. */
function hole(bench: Bench, x: number, y: number, z: number, size = 1): void {
  const arch = each(11).map((i): Point => [x + Math.cos((i / 10) * Math.PI) * 0.72 * size, y + 1.1 * size + Math.sin((i / 10) * Math.PI) * 0.72 * size, z]);
  const light = bench('window');
  const warm = tone('#ffb054');
  light.quad([[x - 0.72 * size, y, z], [x + 0.72 * size, y, z], [x + 0.72 * size, y + 1.1 * size, z], [x - 0.72 * size, y + 1.1 * size, z]], warm, [1.1, 1.1, 0.9, 0.9]);
  for (const i of each(5)) light.quad([[x, y + 1.1 * size, z], arch[i * 2] as Point, arch[i * 2 + 1] as Point, arch[i * 2 + 2] as Point], warm, 0.85);
  bench('snowcap').tube([[x + 0.8 * size, y - 0.1, z], ...arch.map(([a, b, c]): Point => [x + (a - x) * 1.12, y + (b - y) * 1.06, c]), [x - 0.8 * size, y - 0.1, z]], 0.17 * size, 7, tone('#e4ecff'));
  for (const i of [-1, 0, 1]) bench('glass').crystal([x + i * 0.36 * size, y + (i ? 1.66 : 1.8) * size, z + 0.08], [0, -1, 0], 1.75 * size, 0.07 * size, 5, tone('#cfe4ff'), tone('#ffffff'));
}

/** The wall of the castle, with battlements; whoever has claws gets up on it. */
export const snowcastle: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const list: Shine[] = [];
  const g = group(...snowBlock(w, d, tall, { square: 9, flare: 0.05, rough: 0.08, seed: 21 }));
  g.add(
    made((bench) => {
      const snow = bench('snowcap');
      const shade = [tone('#c4d4f4'), tone('#dfe8fc'), tone('#b2c6ec')] as const;
      // Joints between the blocks, holes to climb in, and windows of ice with a candle behind them.
      for (const r of each(6)) box(snow, 0, -tall + 0.75 + r * 0.86, -tall + 0.83 + r * 0.86, d + 0.08, w * 2 - 1.3, 0.12, shade[0], 0.02);
      for (const r of each(6)) for (const i of each(9)) box(snow, mix(-w + 0.8, w - 0.8, (i + (r % 2) * 0.5) / 8.5), -tall + r * 0.86, -tall + 0.8 + r * 0.86, d + 0.08, 0.08, 0.12, shade[2], 0.02);
      for (const x of [-5.6, 5.6]) {
        hole(bench, x, -3.5, d + 0.16);
        list.push(flame(x, -2.9, d + 0.5, 2.6, '#ffb868'));
      }
      for (const s of [-1, 1]) {
        flag(bench, s * (w - 1), 1.6, 0, 3.4, s + 1);
        list.push(...strung(bench, [s * (w - 0.6), 1.3, d + 0.2], [s * 1.2, 0.3, d + 0.2], 0.5, 1));
      }
    }),
  );
  for (const i of each(5)) {
    const x = mix(-w + 1.1, w - 1.1, i / 4);
    if (Math.abs(x) < 2.6) continue;
    const merlon = group(...snowBlock(1.05, 0.7, 1.5, { square: 6, flare: 0.04, seed: i }));
    merlon.position.set(x, 1.4, d - 0.8);
    g.add(merlon);
  }
  return shines(g, list);
};

/** The keep of the castle: round towers at its corners, and the beginning of the slide. */
export const snowtower: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const list: Shine[] = [];
  const g = group(...snowBlock(w, d, tall, { square: 8, flare: 0.06, rough: 0.08, seed: 23 }));
  for (const x of [-1, 1]) {
    const post = group(...snowBlock(1.1, 1.1, 2.4, { square: 2.2, flare: 0, seed: x + 4 }));
    post.position.set(x * (w - 0.6), 2.3, d - 0.9);
    g.add(post);
  }
  g.add(
    made((bench) => {
      for (const r of each(11)) box(bench('snowcap'), 0, -tall + 0.75 + r * 0.9, -tall + 0.83 + r * 0.9, d + 0.08, w * 2 - 1.3, 0.12, tone('#c4d4f4'), 0.02);
      hole(bench, 0, -3.8, d + 0.18, 1.15);
      list.push(flame(0, -3.1, d + 0.5, 3, '#ffb868'));
      flag(bench, w - 0.6, 2.2, d - 0.9, 4, 1);
      // A crown of icicles, stuck in upside down.
      for (const x of [-1, 1]) for (const i of each(9)) bench('glass').crystal([x * (w - 0.6) + Math.cos((i / 9) * TAU) * 0.8, 2.2, d - 0.9 + Math.sin((i / 9) * TAU) * 0.8], [Math.cos((i / 9) * TAU) * 0.2, 1, Math.sin((i / 9) * TAU) * 0.2], 1.1, 0.13, 5, tone('#cfe4ff'), tone('#ffffff'));
    }),
  );
  return shines(g, list);
};

/** A slide of ice between two banks of snow. */
export const iceslide: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d, riseS } = solid;
  const list: Shine[] = [];
  const at = (z: number): number => -riseS * z;
  const g = group();
  const ice = bare(() =>
    made((bench) => {
      const m = bench('glass');
      const n = 16;
      for (const i of each(n)) {
        const [z0, z1] = [mix(-d, d, i / n), mix(-d, d, (i + 1) / n)];
        for (const k of each(4)) {
          const [x0, x1] = [mix(-w + 0.5, w - 0.5, k / 4), mix(-w + 0.5, w - 0.5, (k + 1) / 4)];
          m.quad([[x0, at(z1) + 0.02, z1], [x1, at(z1) + 0.02, z1], [x1, at(z0) + 0.02, z0], [x0, at(z0) + 0.02, z0]], nth(ICE as readonly Tone[], i * 2 + k), 0.9 + 0.1 * ((i + k) % 2));
        }
      }
    }),
  );
  g.add(ice);
  for (const s of [-1, 1]) for (const i of each(6)) {
    const [z0, z1] = [mix(d, -d, i / 6), mix(d, -d, (i + 1) / 6)];
    const z = (z0 + z1) / 2;
    const bank = group(...snowBlock(0.62, Math.abs(z1 - z0) / 2 + 0.2, Math.max(1.2, at(z) - below + 0.9), { square: 5, flare: 0.05, riseS, seed: i + s * 3 + 5 }));
    bank.position.set(s * w, at(z) + 0.7, z);
    g.add(bank);
  }
  g.add(
    made((bench) => {
      for (const s of [-1, 1]) for (const i of each(4)) {
        const [z0, z1] = [mix(d, -d + 0.6, i / 4), mix(d, -d + 0.6, (i + 1) / 4)];
        list.push(...strung(bench, [s * w, at(z0) + 0.86, z0], [s * w, at(z1) + 0.86, z1], 0.1, 1.3));
      }
    }),
  );
  return shines(g, list);
};

/** A snowball in flight. */
export const throwball: DangerMaker = (d) => {
  const root = snowball(typeof d.size === 'number' ? d.size : 0.6, d.id);
  return {
    root,
    update(_power, _turn, now) {
      root.children.forEach((child) => child.rotation.set(now * 7, now * 5, 0));
    },
  };
};

/** Somebody on skates who has not learnt yet how to stop: arms out, legs apart. */
export const skater =
  (assets: Assets): DangerMaker =>
  (d) => {
    const body = dress(assets.clone(townsman(assets, [5, 6, 1, 8][d.id % 4] as number)));
    body.position.set(0, 0.16, 0);
    const lean = new THREE.Group();
    lean.add(body);
    lean.position.y = -1.2;
    const skates = made((bench) => {
      for (const s of [-1, 1]) {
        bench('metal').beam([s * 0.28, 0.07, 0.62], [s * 0.28, 0.07, -0.5], 0.05, 0.14, IRON[3] as Tone, 0.01);
        bench('metal').tube([[s * 0.28, 0.08, 0.6], [s * 0.28, 0.16, 0.76], [s * 0.28, 0.3, 0.74]], 0.035, 5, IRON[3] as Tone);
      }
      // A chair to hold on to, as beginners do.
      const wood = bench('wood');
      box(wood, 0, 0.9, 1.02, 1.5, 0.9, 0.8, PINE[1] as Tone, 0.03);
      for (const x of [-1, 1]) for (const z of [-1, 1]) wood.tube([[x * 0.4, 0.04, 1.5 + z * 0.36], [x * 0.4, z < 0 ? 1.8 : 0.9, 1.5 + z * 0.36]], 0.05, 5, OAK[0] as Tone);
      for (const y of [1.4, 1.75]) wood.beam([-0.4, y, 1.14], [0.4, y, 1.14], 0.16, 0.06, OAK[0] as Tone, 0.02);
    });
    lean.add(skates);
    const root = group(lean);
    const before = new THREE.Vector3();
    return {
      root,
      update(_power, _turn, now, dt) {
        const dx = root.position.x - before.x;
        const dz = root.position.z - before.z;
        before.copy(root.position);
        if (Math.hypot(dx, dz) > 1e-4) {
          const goal = Math.atan2(dx, dz) - root.rotation.y;
          lean.rotation.y += Math.atan2(Math.sin(goal - lean.rotation.y), Math.cos(goal - lean.rotation.y)) * (1 - Math.exp(-dt * 5));
        }
        lean.rotation.z = 0.12 * Math.sin(now * 5 + d.id);
        lean.rotation.x = 0.1 * Math.sin(now * 3.3 + d.id * 2);
      },
    };
  };

// ----------------------------------------------------------------------------------------- the yard

/** Christmas trees that nobody has bought, in a heap: good to hide in. */
export const firs: CoverMaker = (room, { assets }) => {
  const root = new THREE.Group();
  const [long, wide] = [room.halfS * 2, room.halfX * 2];
  const count = 9;
  for (const i of each(count)) {
    const a = (i / count) * TAU;
    const tree = dress(assets.clone(i % 3 ? SNOWY.firB : SNOWY.firA));
    const holder = group(tree);
    tree.position.set(0, 0, 0);
    // They lean against each other, with a hollow in the middle.
    holder.position.set(Math.sin(a) * wide * 0.4, -0.1, Math.cos(a) * long * 0.4);
    holder.rotation.set(0.36, a + Math.PI, 0, 'YXZ');
    holder.scale.setScalar(0.72 + 0.16 * ((i * 0.618) % 1));
    root.add(holder);
  }
  root.add(
    made((bench) => {
      // The sign of the seller: one star is left.
      bench('wood').tube([[wide * 0.5, 0, long * 0.4], [wide * 0.5, 2.6, long * 0.4]], 0.1, 6, PINE[2] as Tone);
      box(bench('wood'), wide * 0.5, 1.9, 2.8, long * 0.4 + 0.12, 1.7, 0.12, PINE[1] as Tone, 0.04);
      for (const i of each(3)) bench('moss').lathe([wide * 0.5 - 0.3, 2.02 + i * 0.2, long * 0.4 + 0.22], [0, 1, 0], [[0, 0.22 - i * 0.05], [0.26, 0.001]], 7, tone('#3f7a48'));
      bench('cloth').beam([wide * 0.5 + 0.1, 2.3, long * 0.4 + 0.2], [wide * 0.5 + 0.6, 2.4, long * 0.4 + 0.2], 0.1, 0.03, RED[1] as Tone, 0.01);
    }),
  );
  return fuse([root], new THREE.Vector3());
};

/** A crate from a sleigh, open at the front, with straw inside. */
export const crate: CoverMaker = (room) => {
  const [w, d, tall] = [room.halfX, room.halfS, 3];
  const root = new THREE.Group();
  root.add(
    made((bench) => {
      const wood = bench('wood');
      for (const s of [-1, 1]) for (const i of each(5)) box(wood, s * (w - 0.1), 0.1 + i * 0.58, 0.6 + i * 0.58, 0, 0.2, d * 2, nth(PINE, i * 3 + s), 0.05, i);
      for (const i of each(5)) box(wood, 0, 0.1 + i * 0.58, 0.6 + i * 0.58, -d + 0.1, w * 2, 0.2, nth(PINE, i * 2), 0.05, i);
      for (const i of each(6)) box(wood, 0, tall - 0.1, tall + 0.12, mix(-d + 0.4, d - 0.4, i / 5), w * 2 + 0.2, (d * 2) / 6 - 0.06, nth(OAK, i), 0.05, i);
      for (const x of [-1, 1]) for (const z of [-1, 1]) box(wood, x * (w - 0.1), 0, tall, z * (d - 0.1), 0.34, 0.34, OAK[1] as Tone, 0.05);
      for (const i of each(40)) bench('cloth').beam([mix(-w + 0.4, w - 0.4, (i * 0.618) % 1), 0.06 + 0.3 * ((i * 0.37) % 1), mix(-d + 0.4, d - 0.2, (i * 0.27) % 1)], [mix(-w + 0.4, w - 0.4, (i * 0.918) % 1), 0.2 + 0.4 * ((i * 0.77) % 1), mix(-d + 0.4, d, (i * 0.57) % 1)], 0.06, 0.04, tone('#e0b858'), 0.01);
    }),
  );
  const cap = group(...snowBlock(w + 0.1, d + 0.05, 0.4, { square: 7, flare: 0, seed: 3 }));
  cap.position.y = tall + 0.45;
  root.add(cap);
  return root;
};

/** Logs in a stack. */
export const woodpile: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = group(...snowBlock(w, d, 0.4, { square: 7, flare: 0, seed: 6 }));
  g.add(
    made((bench) => {
      const [r, rows] = [0.42, Math.floor((tall - 0.3) / 0.76)];
      for (const y of each(rows)) for (const i of each(Math.floor((w * 2) / 0.86))) {
        const [x, h] = [-w + 0.44 + i * 0.86 + (y % 2) * 0.2, -tall + r + y * 0.76];
        if (x > w - 0.3) continue;
        bench('bark').lathe([x, h, d - 0.1], [0, 0, -1], [[0, r], [d * 2 - 0.2, r * 0.96]], 9, nth([OAK[2], OAK[0]] as Tone[], i + y));
        for (const s of [-1, 1]) bench('skin').lathe([x, h, s * (d - 0.1)], [0, 0, s], [[0, r * 0.95], [0.02, 0.001]], 10, nth(PINE, i * 2 + y));
      }
      for (const x of [-1, 1]) for (const z of [-1, 1]) box(bench('wood'), x * (w - 0.1), -tall, 0.1, z * (d - 0.5), 0.26, 0.26, OAK[1] as Tone, 0.05);
    }),
  );
  return g;
};

/** The roof of a low building beside the yard. */
export const shedroof: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const g = group(
    ...snowBlock(w + 0.1, d + 0.1, 0.7, { square: 7, flare: 0, seed: solid.id % 8 }),
    made((bench) => {
      timbered(bench, -w + 0.3, w - 0.3, below, -0.5, d - 0.3, { tint: PLASTER[solid.id % 5] as Tone, storey: 3.4, seed: solid.id });
      icicles(bench, [-w, -0.6, d + 0.12], [w, -0.6, d + 0.12], 0.7, 0.8, solid.id);
      list.push(...strung(bench, [-w - 0.1, -0.6, d], [-w - 0.1, -0.6, -d], 0.3, 1));
    }),
  );
  // The wall towards the yard.
  const wall = made((bench) => timbered(bench, -d + 0.3, d - 0.3, below, -0.5, 0, { tint: PLASTER[solid.id % 5] as Tone, storey: 3.4, seed: solid.id + 1 }));
  wall.position.x = -w + 0.3;
  wall.rotation.y = -Math.PI / 2;
  g.add(wall);
  return shines(g, list);
};

/** Sledges that children have left standing in a row. */
export const sledges: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const count = Math.round(w / 0.95);
    for (const i of each(count)) {
      const x = mix(-w + 0.8, w - 0.8, i / (count - 1));
      const paint = nth([RED[1], tone('#2f62b4'), tone('#2f8a5a'), tone('#e8a02e'), PINE[1]] as Tone[], i * 2);
      const wood = bench('wood');
      for (const s of [-1, 1]) {
        bench('metal').tube([[x + s * 0.56, -tall + 0.06, d - 0.1], [x + s * 0.56, -tall + 0.05, -d + 0.8], [x + s * 0.56, -tall + 0.5, -d + 0.2], [x + s * 0.54, -0.3, -d + 0.3]], 0.07, 6, IRON[3] as Tone);
        for (const z of [-0.7, 0.8]) wood.beam([x + s * 0.55, -tall + 0.08, z], [x + s * 0.5, -0.2, z], 0.12, 0.12, OAK[1] as Tone, 0.02);
      }
      for (const k of each(4)) box(wood, x - 0.48 + k * 0.32, -0.14, 0, 0.1, 0.28, d * 2 - 0.5, paint, 0.04, k);
      bench('cloth').tube([[x - 0.4, -0.1, -d + 0.4], [x - 0.2, -0.6, -d - 0.3], [x + 0.2, -0.6, -d - 0.4], [x + 0.4, -0.1, -d + 0.4]], 0.04, 4, tone('#d8c090'));
    }
  });
};

/** The counter of a stall right across the lane: she runs over it, below its roof. */
export const counter: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const list: Shine[] = [];
  const g = group();
  g.add(
    bare(() =>
      made((bench) => {
        const wood = bench('wood');
        box(wood, 0, -0.3, 0, 0, w * 2, d * 2, PINE[1] as Tone, 0.06);
        for (const i of each(9)) for (const s of [-1, 1]) box(wood, s * (w - 0.12), below, -0.3, mix(-d + 0.6, d - 0.6, i / 8), 0.2, (d * 2) / 9 - 0.05, nth(PINE, i * 3 + s), 0.04, i);
        for (const i of each(6)) for (const s of [-1, 1]) box(wood, mix(-w + 0.5, w - 0.5, i / 5), below, -0.3, s * (d - 0.1), (w * 2) / 6 - 0.05, 0.2, nth(PINE, i * 2 + s), 0.04, i);
        // Hearts, houses and stars of gingerbread at the edges; the middle is free for her.
        for (const s of [-1, 1]) for (const i of each(14)) {
          const [x, z] = [s * (w - 0.5), mix(-d + 0.6, d - 0.6, i / 13)];
          if (i % 3) {
            bench('skin').ball(x, 0.3, z, [0.12, 0.3, 0.32], tone('#a8622c'), 12, 8);
            bench('cloth').tube(each(9).map((k): Point => [x - s * 0.12, 0.3 + 0.2 * Math.sin((k / 8) * TAU), z + 0.22 * Math.cos((k / 8) * TAU)]), 0.035, 4, tone('#fff6e8'));
          } else {
            bench('skin').ball(x, 0.34, z, 0.34, nth(GAY, i), 12, 9);
          }
        }
        for (const x of [-1, 1]) for (const z of [-1, 1]) wood.beam([x * (w + 0.5), below, z * (d - 0.5)], [x * (w + 0.5), 5, z * (d - 0.5)], 0.3, 0.3, OAK[1] as Tone, 0.05);
        list.push(flame(0, 4, d * 0.5, 3.2), flame(0, 4, -d * 0.5, 3.2));
        for (const s of [-1, 1]) list.push(...strung(bench, [-w - 0.8, 4.7, s * d], [w + 0.8, 4.7, s * d], 0.4, 0.9), ...strung(bench, [s * (w + 0.8), 4.7, d], [s * (w + 0.8), 4.7, -d], 0.6, 1.1));
      }),
    ),
  );
  for (const s of [-1, 1]) g.add(snowSheet(s > 0 ? [[w + 1.2, 4.7, d + 0.5], [w + 1.2, 4.7, -d - 0.5], [0, 6.6, -d - 0.5], [0, 6.6, d + 0.5]] : [[-w - 1.2, 4.7, -d - 0.5], [-w - 1.2, 4.7, d + 0.5], [0, 6.6, d + 0.5], [0, 6.6, -d - 0.5]], 0.5, s + 2));
  return shines(g, list);
};

/** Boxes from a sleigh, tied together. */
export const sleighbox: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = group(...snowBlock(w, d, 0.4, { square: 8, flare: 0, seed: 2 }));
  g.add(
    made((bench) => {
      const wood = bench('wood');
      for (const [x0, x1, y0, y1, k] of [[-w, 0.2, -tall, -tall * 0.45, 0], [0.3, w, -tall, -tall * 0.35, 1], [-w * 0.8, w * 0.7, -tall * 0.44, -0.2, 2]] as const) {
        box(wood, (x0 + x1) / 2, y0, y1, 0, x1 - x0, d * 2 - 0.2, nth(PINE, k * 2), 0.07, k);
        for (const s of [-1, 1]) for (const y of [y0 + 0.18, y1 - 0.18]) box(wood, (x0 + x1) / 2, y - 0.12, y + 0.12, s * (d - 0.06), x1 - x0, 0.14, OAK[k] as Tone, 0.03, k);
        bench('cloth').beam([(x0 + x1) / 2, y0, d + 0.03], [(x0 + x1) / 2, y1, d + 0.03], 0.16, 0.06, STONES[3] as Tone, 0.02);
      }
    }),
  );
  return g;
};
