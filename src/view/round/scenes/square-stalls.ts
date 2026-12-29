import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { type Bench, block, build, circle, plate, sag } from '../../scenes/town-kit';
import { dress } from '../../surface';
import { awningCloth, barrel, BLOOMS, bunch, CHEESES, cheese, CREAM, crate, flowerPot, GINGER, goods, hangers, heart, lampion, PLANK, POTS, pumpkin, PUMPKINS, STALLS, STRIPES, windowBox } from '../market';
import type { PieceKit, PieceMaker } from '../pieces';
import { board, join, part, tone } from '../shapes';

/** What she runs, jumps and climbs on at the market: roofs of stalls, counters, scales, carts, crates, cheese. */

const IRON = new THREE.Color('#4a4650');
const BRASS = new THREE.Color('#d9a23c');
const ROPE = new THREE.Color('#d8bd86');
const STONE = tones('#d8c8ae', '#c8b698', '#e4d6be', '#b8a68a');
const WHEELS = tones('#f2c040', '#eaa52e', '#c8432e', '#f0cf6a');
const HOLES = new THREE.Color('#c98a2c');

/** A model made of parts, with the surfaces of the game. */
export const made = (make: (bench: Bench) => void): THREE.Group => dress(build(make)) as THREE.Group;
/** Which side of the way it is on: -1 left, 1 right. */
const sideOf = (solid: Solid): number => Math.sign(solid.x) || 1;

/** Only there so that she can stand on it; another piece draws it. */
export const hidden: PieceMaker = () => new THREE.Group();

/** Turns what looks to +Z towards the middle of the way. */
function inwards(what: THREE.Object3D, solid: Solid): THREE.Group {
  const root = new THREE.Group();
  what.rotation.y = (-sideOf(solid) * Math.PI) / 2;
  root.add(what);
  return root;
}

// ----------------------------------------------------------------------------------- roofs of stalls

/** The striped roof of a stall on its poles, leaning towards the way. What gives way under her is in `userData.springs`. */
const awning = (colors: string): PieceMaker => (solid, k) => {
  const [half, deep] = [solid.halfS + 0.1, solid.halfX * 2 + 0.2];
  const rise = Math.abs(solid.riseX) * solid.halfX;
  const cloth = made((bench) => awningCloth(bench('cloth'), { half, deep, z: -deep / 2, back: rise + 0.14, front: -rise + 0.14, colors: STRIPES[colors] as readonly [string, string], stripes: 11 }));
  const frame = made((bench) => {
    const wood = bench('wood');
    for (const x of [-half + 0.35, half - 0.35]) {
      block(wood, x, k.below, -deep / 2 + 0.25, 0.24, rise - k.below - 0.05, 0.24, PLANK[2] as Tone, 0.05);
      block(wood, x, k.below, deep / 2 - 0.35, 0.22, -rise - k.below, 0.22, PLANK[2] as Tone, 0.05);
      wood.beam([x, rise - 0.08, -deep / 2 + 0.2], [x, -rise + 0.02, deep / 2 - 0.2], 0.14, 0.14, PLANK[1] as Tone, 0.02);
    }
    wood.beam([-half + 0.2, -rise - 0.04, deep / 2 - 0.32], [half - 0.2, -rise - 0.04, deep / 2 - 0.32], 0.15, 0.15, PLANK[1] as Tone, 0.02);
    hangers(bench, solid.id, half - 0.7, -rise - 0.1, deep / 2 - 0.3);
  });
  const inner = new THREE.Group();
  inner.add(cloth, frame);
  const root = inwards(inner, solid);
  root.userData.springs = cloth;
  return root;
};

/** The table of a stall with a cloth and goods at its back. */
const stall: PieceMaker = (solid, k) => {
  const [half, deep] = [solid.halfS, solid.halfX * 2];
  const tall = -k.below;
  const colors = solid.id % 2 ? (['#c8343c', '#fbeed6'] as const) : (['#fbeed6', '#e8d8b8'] as const);
  return inwards(
    made((bench) => {
      table(bench, half, deep, tall, colors);
      goods(bench, solid.id % STALLS, -half + 0.2, half - 0.2, 0, -deep / 2 + 0.42, k.random);
    }),
    solid,
  );
};

/** A table whose upper side is at y = 0, with a cloth all around that falls in folds. */
function table(bench: Bench, half: number, deep: number, tall: number, colors: readonly [string, string]): void {
  const m = bench('cloth');
  const [a, b] = [tone(colors[0]), tone(colors[1])];
  block(bench('wood'), 0, -0.2, 0, half * 2, 0.2, deep, PLANK[3] as Tone, 0.05);
  const skirt = (p: readonly [number, number], q: readonly [number, number]): void => {
    const long = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const n = Math.max(2, Math.round(long / 0.55));
    const [nx, nz] = [(q[1] - p[1]) / long, -(q[0] - p[0]) / long];
    for (let i = 0; i < n; i++) {
      const at = (t: number, out: number, y: number): Point => [p[0] + (q[0] - p[0]) * t - nx * out, y, p[1] + (q[1] - p[1]) * t - nz * out];
      const [t0, t1] = [i / n, (i + 1) / n];
      const mid = (t0 + t1) / 2;
      const color = i % 2 ? b : a;
      m.quad([at(t0, 0, -tall + 0.05), at(mid, 0.14, -tall + 0.05), at(mid, 0.03, -0.1), at(t0, 0, -0.1)], color, [0.68, 0.84, 1.04, 0.94]);
      m.quad([at(mid, 0.14, -tall + 0.05), at(t1, 0, -tall + 0.05), at(t1, 0, -0.1), at(mid, 0.03, -0.1)], color, [0.84, 0.68, 0.94, 1.04]);
    }
  };
  const [x, z] = [half - 0.02, deep / 2 - 0.02];
  skirt([-x, z], [x, z]);
  skirt([x, z], [x, -z]);
  skirt([x, -z], [-x, -z]);
  skirt([-x, -z], [-x, z]);
}

/** A long counter to run along: a table with boxes of fruit at both edges, on which one can step. */
const counter: PieceMaker = (solid, k) => {
  const root = new THREE.Group();
  const [half, long] = [solid.halfX, solid.halfS * 2];
  const pieces = Math.ceil(long / 14);
  for (let i = 0; i < pieces; i++) {
    const l = long / pieces;
    const g = made((bench) => {
      const inner = l / 2 + 0.01;
      table(bench, inner, half * 2, -k.below, i % 2 ? ['#3561b8', '#f8eedb'] : ['#c8343c', '#fbeed6']);
      const boxes = Math.round(l / 1.7);
      for (const side of [-1, 1]) {
        for (let n = 0; n < boxes; n++) {
          const x = -inner + ((n + 0.5) * inner * 2) / boxes;
          const z = side * (half - 0.5);
          const w = (inner * 2) / boxes - 0.1;
          crate(bench, x, 0, z, w, 0.36, 0.94, n);
          const kind = (n * 3 + i + (side > 0 ? 2 : 0)) % 6;
          const colors = [tones('#d8322a', '#e85a34'), tones('#8fb23c', '#b4c84a'), tones('#f0a030', '#f7bc48'), tones('#8a3a78', '#a04a8a'), tones('#c99a5a', '#b8844a'), tones('#f3e8d8', '#e8d0d8')][kind] as Tone[];
          for (let q = 0; q < 12; q++) bench('skin').ball(x + ((q % 4) - 1.5) * (w / 4.3), 0.3 + 0.03 * ((q * 5) % 3), z + (Math.floor(q / 4) - 1) * 0.27, 0.17, k.random.pick(colors), 7, 5);
        }
      }
    });
    g.position.z = -solid.halfS + (i + 0.5) * l;
    g.rotation.y = Math.PI / 2;
    root.add(g);
  }
  return root;
};

// -------------------------------------------------------------------------------- crates and carts

const boxes = (count: number): PieceMaker => (solid, k) =>
  made((bench) => {
    const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below, 8));
    const each = tall / count;
    const [w, d] = [solid.halfX * 2, solid.halfS * 2];
    for (let i = 0; i < count; i++) {
      const shift = i ? k.random.range(-0.12, 0.12) : 0;
      crate(bench, shift, -(i + 1) * each + 0.04, -shift, w, each - 0.06, d, solid.id + i);
    }
    // A lid of boards, on which one can stand.
    const n = Math.round(w / 0.62);
    for (let i = 0; i < n; i++) block(bench('wood'), -w / 2 + ((i + 0.5) * w) / n, -0.13, 0, w / n - 0.04, 0.13, d, PLANK[(i + solid.id) % 4] as Tone, 0.03, i);
    // Whatever is painted on it: a star of the market.
    plate(bench('cloth'), star(0, -each / 2, Math.min(0.55, each * 0.3)), d / 2 + 0.03, 0.03, tone('#f7e6c4'));
  });

const star = (x: number, y: number, r: number): [number, number][] =>
  Array.from({ length: 10 }, (_, i) => {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    return [x + Math.cos(a) * r * (i % 2 ? 0.45 : 1), y + Math.sin(a) * r * (i % 2 ? 0.45 : 1)];
  });

/** A wheel of a cart: its axle lies along X. Turns when the cart moves, see `userData.wheels`. */
function cartWheel(r: number): THREE.Group {
  return made((bench) => {
    const wood = bench('wood');
    wood.tube(circle(0, 0, r * 0.9, 20).map(([a, b]): Point => [0, a, b]), r * 0.11, 6, PLANK[2] as Tone, { closed: true });
    bench('metal').tube(circle(0, 0, r * 0.98, 20).map(([a, b]): Point => [0, a, b]), r * 0.05, 5, IRON, { closed: true });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      wood.beam([0, 0, 0], [0, Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88], 0.1 * r, 0.12 * r, PLANK[1] as Tone, 0.02);
    }
    wood.lathe([-0.16, 0, 0], [1, 0, 0], [[0, 0.001], [0.001, r * 0.2], [0.32, r * 0.2], [0.321, 0.001]], 10, PLANK[2] as Tone);
  });
}

/** A handcart with high wheels, boards on top, and whatever is brought to the market below them. */
const cart = (load: 'hay' | 'crates' | 'none'): PieceMaker => (solid, k) => {
  const root = new THREE.Group();
  const [w, l] = [solid.halfX, solid.halfS];
  // Its wheels stand the way it moves.
  const long = solid.move ? Math.abs(solid.move.s ?? 0) >= Math.abs(solid.move.x ?? 0) : l >= w;
  const [across, along] = long ? [w, l] : [l, w];
  const tall = -k.below;
  const inner = made((bench) => {
    const wood = bench('wood');
    const low = Math.min(1.5, tall * 0.62);
    const n = Math.round((across * 2) / 0.6);
    if (load === 'hay') {
      // The load itself is what she stands on.
      for (let i = 0; i < 7; i++) for (const s of [-1, 1]) wood.beam([s * across, -tall + low + 0.1, along - 0.3 - (i * (along * 2 - 0.6)) / 6], [s * (across + 0.12), -0.7, along - 0.3 - (i * (along * 2 - 0.6)) / 6], 0.12, 0.12, PLANK[i % 4] as Tone, 0.02);
      for (const s of [-1, 1]) for (const y of [-tall + low + 0.5, -0.8]) wood.beam([s * (across + 0.08), y, -along], [s * (across + 0.08), y, along], 0.12, 0.16, PLANK[1] as Tone, 0.02);
    } else for (let i = 0; i < n; i++) wood.beam([-across + ((i + 0.5) * across * 2) / n, -0.09, along], [-across + ((i + 0.5) * across * 2) / n, -0.09, -along], (across * 2) / n - 0.05, 0.18, PLANK[(i + solid.id) % 4] as Tone, 0.03, i);
    wood.beam([0, -tall + low, along + 0.2], [0, -tall + low, -along - 0.2], 0.3, 0.24, PLANK[2] as Tone, 0.04);
    for (const z of [-along + 0.2, along - 0.2]) wood.beam([-across, -tall + low + 0.1, z], [across, -tall + low + 0.1, z], 0.22, 0.22, PLANK[2] as Tone, 0.04);
    for (const s of [-1, 1]) {
      wood.beam([s * across * 0.72, -tall + low + 0.12, along], [s * across * 0.5, -tall + low + 0.5, along + 2.3], 0.17, 0.17, PLANK[1] as Tone, 0.04);
      if (load !== 'hay') for (const z of [-along + 0.2, along - 0.2]) wood.beam([s * (across - 0.12), -tall + low, z], [s * (across - 0.12), -0.1, z], 0.18, 0.18, PLANK[2] as Tone, 0.03);
    }
    wood.beam([-across * 0.55, -tall + low + 0.5, along + 2.25], [across * 0.55, -tall + low + 0.5, along + 2.25], 0.13, 0.13, PLANK[2] as Tone, 0.03);
    if (load === 'crates') for (let i = 0; i < 3; i++) crate(bench, 0, -tall + low + 0.2, -along + 1 + (i * (along * 2 - 2)) / 2, across * 1.7, Math.max(0.6, tall - low - 0.7), 1.7, i);
  });
  if (load === 'hay') inner.add(hayload(across, along, tall - Math.min(1.5, tall * 0.62) - 0.2, k.random));
  root.add(inner);
  const wheels: THREE.Object3D[] = [];
  const r = Math.min(1.25, tall * 0.5);
  for (const s of [-1, 1]) {
    const wheel = cartWheel(r);
    wheel.position.set(s * (across + 0.2), -tall + r, -along * 0.2);
    inner.add(wheel);
    wheels.push(wheel);
  }
  if (!long) inner.rotation.y = Math.PI / 2;
  root.userData.wheels = wheels;
  root.userData.wheelRadius = r;
  return root;
};

/** Hay with a level top at y = 0 and hanging sides. */
function hayload(halfX: number, halfZ: number, tall: number, random: Random): THREE.Mesh {
  const shapes: THREE.BufferGeometry[] = [];
  const straw = ['#e3bb5a', '#d4a544', '#efcf78', '#c79436'];
  shapes.push(board([0, -tall / 2 - 0.06, 0], [halfX * 2, tall, halfZ * 2], tone('#d9ae4c'), { bevel: 0.3 }));
  // Single bunches stick out everywhere.
  const count = Math.round(halfX * halfZ * 14);
  for (let i = 0; i < count; i++) {
    const top = i % 3 !== 0;
    const side = random.pick([-1, 1]);
    const at = top ? [random.range(-1, 1) * halfX, random.range(-0.05, 0.02), random.range(-1, 1) * halfZ] : random.next() < 0.6 ? [side * (halfX + 0.05), -random.range(0.1, tall), random.range(-1, 1) * halfZ] : [random.range(-1, 1) * halfX, -random.range(0.1, tall), side * (halfZ + 0.05)];
    shapes.push(board(at as [number, number, number], [random.range(0.05, 0.1), 0.05, random.range(0.7, 1.5)], tone(random.pick(straw)), { turn: random.range(0, 6.3), tilt: top ? random.range(-0.12, 0.12) : random.range(0.5, 1.4), roll: random.range(-0.3, 0.3), bevel: 0.01 }));
  }
  return part(join(shapes), 'cloth');
}

/** Planks that lead up to a cart. */
const ramp: PieceMaker = (solid, k) =>
  made((bench) => {
    const wood = bench('wood');
    const [w, l] = [solid.halfX * 2, solid.halfS];
    const y = (z: number): number => -solid.riseS * z;
    const n = Math.round(w / 0.7);
    for (let i = 0; i < n; i++) wood.beam([-w / 2 + ((i + 0.5) * w) / n, y(l) - 0.08, l], [-w / 2 + ((i + 0.5) * w) / n, y(-l) - 0.08, -l], w / n - 0.05, 0.16, PLANK[i % 4] as Tone, 0.03, i * 2);
    for (let i = 1; i < 7; i++) {
      const z = l - (i * l * 2) / 7;
      wood.beam([-w / 2 + 0.1, y(z) + 0.03, z], [w / 2 - 0.1, y(z) + 0.03, z], 0.1, 0.12, PLANK[2] as Tone, 0.02);
    }
    for (const s of [-1, 1]) block(wood, s * (w / 2 - 0.3), k.below, -l + 0.4, 0.26, y(-l) - k.below - 0.2, 0.26, PLANK[2] as Tone, 0.04);
  });

// ------------------------------------------------------------------------------------------ goods

const bigPumpkin: PieceMaker = (solid) =>
  made((bench) => {
    // A level place on top, where the stalk has been.
    const r = solid.halfX * 1.12;
    pumpkin(bench('skin'), 0, -r * 1.36, 0, r, PUMPKINS[solid.id % 4] as Tone, 0.72);
  });

/** Cheeses one upon the other. She climbs them. */
const cheesestack: PieceMaker = (solid) =>
  made((bench) => {
    const m = bench('skin');
    const tall = solid.top - solid.bottom;
    const n = Math.max(1, Math.round(tall / 0.86));
    for (let i = 0; i < n; i++) {
      const h = tall / n;
      const off = i === n - 1 ? 0 : 0.07;
      const [x, z, r] = [Math.sin(i * 2.4 + solid.id) * off, Math.cos(i * 1.9) * off, solid.halfS * (i % 2 ? 0.96 : 1.02)];
      const color = WHEELS[(i * 2 + solid.id + (i === n - 1 ? 1 : 0)) % 4] as Tone;
      cheese(m, x, -tall + i * h, z, r, h - 0.03, color, 24);
      // Holes, and a label on every second one.
      for (let j = 0; j < 9; j++) {
        const a = j * 0.72 + i;
        const size = 0.07 + 0.05 * ((j * 5) % 3);
        m.ball(x + Math.cos(a) * r, -tall + (i + 0.3 + 0.13 * ((j * 7) % 4)) * h, z + Math.sin(a) * r, [size, size, size], HOLES, 7, 5);
      }
    }
  });

/** One big cheese lying on its side: a step in the cellar. */
const wheel: PieceMaker = (solid) =>
  made((bench) => {
    const tall = Math.max(0.9, solid.top - solid.bottom);
    const n = Math.max(1, Math.round((solid.top - solid.bottom + 0.4) / 1));
    for (let i = 0; i < n; i++) cheese(bench('skin'), 0, -tall + (i * tall) / n, 0, solid.halfX * (1.04 - 0.03 * i), tall / n - 0.03, CHEESES[(solid.id + i) % 5] as Tone, 28);
  });

/** A pan of the town scales. The beam and the post are in `userData` of the scenery. */
const pan: PieceMaker = (solid) =>
  made((bench) => {
    const r = solid.halfX;
    const wood = bench('wood');
    const n = 7;
    for (let i = 0; i < n; i++) {
      const x = -r + ((i + 0.5) * r * 2) / n;
      wood.beam([x, -0.1, r], [x, -0.1, -r], (r * 2) / n - 0.05, 0.2, PLANK[i % 4] as Tone, 0.03, i);
    }
    for (const s of [-1, 1]) {
      wood.beam([-r - 0.1, -0.3, s * r * 0.8], [r + 0.1, -0.3, s * r * 0.8], 0.26, 0.2, PLANK[2] as Tone, 0.04);
      bench('metal').beam([s * r, -0.02, -r], [s * r, -0.02, r], 0.12, 0.3, IRON, 0.03);
    }
    // Four chains lead up to a ring.
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let i = 0; i < 9; i++) {
      const [t0, t1] = [i / 9, (i + 1) / 9];
      const at = (t: number): Point => [sx * r * 0.94 * (1 - t), 0.1 + 6.4 * t, sz * r * 0.94 * (1 - t)];
      bench('gold').tube([at(t0), at(t1)], i % 2 ? 0.06 : 0.09, 5, BRASS);
    }
  });

/** The post and the beam of the big scales. `far`: from one pan to the other, `high`: the axle above the ground. The origin of the beam is its axle; it lies along Z. */
export function balance(far: number, high: number): { post: THREE.Group; beam: THREE.Group } {
  const half = far / 2;
  const post = made((bench) => {
    // It stands beside the way and reaches over it.
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      wood.beam([s * 5.4, 0, 0], [s * 4.2, high + 0.4, 0], 0.7, 0.7, PLANK[2] as Tone, 0.1);
      for (const z of [-1, 1]) wood.beam([s * 5.6, 0, z * 2], [s * 5, high * 0.36, 0], 0.34, 0.34, PLANK[1] as Tone, 0.06);
      block(bench('plaster'), s * 5.4, 0, 0, 1.6, 0.8, 1.6, STONE[1] as Tone, 0.12);
      bench('gold').ball(s * 4.2, high + 1, 0, 0.55, BRASS, 12, 9);
    }
    wood.beam([-4.6, high, 0], [4.6, high, 0], 0.6, 0.6, PLANK[0] as Tone, 0.1);
  });
  const beam = made((bench) => {
    const m = bench('gold');
    m.tube([[0, -0.5, half + 0.6], [0, 0.1, half * 0.5], [0, 0.34, 0], [0, 0.1, -half * 0.5], [0, -0.5, -half - 0.6]], (t) => 0.2 + 0.16 * Math.sin(t * Math.PI), 9, BRASS);
    for (const z of [-1, 1]) {
      m.ball(0, -0.5, z * (half + 0.62), 0.3, BRASS, 10, 8);
      m.tube([[0, -0.5, z * half], [0, -1.5, z * half]], 0.1, 6, BRASS);
    }
    // The tongue points upwards when both are equally heavy.
    m.lathe([0, 0.2, 0], [0, 1, 0], [[0, 0.24], [1.9, 0.03]], 8, tone('#c8303a'));
    m.lathe([-0.5, 0, 0], [1, 0, 0], [[0, 0.001], [0.01, 0.62], [0.99, 0.62], [1, 0.001]], 20, BRASS);
  });
  return { post, beam };
}

/** A gantry of beams, from which garlic and sausages hang. */
const gantry: PieceMaker = (solid, k) =>
  made((bench) => {
    const wood = bench('wood');
    const [w, l] = [solid.halfX, solid.halfS];
    const n = Math.round((w * 2) / 0.6);
    for (let i = 0; i < n; i++) wood.beam([-w + ((i + 0.5) * w * 2) / n, -0.1, l], [-w + ((i + 0.5) * w * 2) / n, -0.1, -l], (w * 2) / n - 0.05, 0.2, PLANK[i % 4] as Tone, 0.03, i);
    for (const z of [-l + 0.4, l - 0.4]) {
      for (const s of [-1, 1]) {
        block(wood, s * (w + 1.9), k.below, z, 0.32, -k.below - 0.2, 0.32, PLANK[2] as Tone, 0.06);
        wood.beam([s * (w + 1.9), -2.2, z], [s * (w - 0.2), -0.35, z], 0.2, 0.2, PLANK[1] as Tone, 0.04);
      }
      wood.beam([-w - 2.2, -0.34, z], [w + 2.2, -0.34, z], 0.3, 0.3, PLANK[1] as Tone, 0.05);
    }
    const m = bench('skin');
    for (const s of [-1, 1]) {
      wood.beam([s * (w + 0.8), -0.5, l], [s * (w + 0.8), -0.5, -l], 0.12, 0.12, PLANK[1] as Tone, 0.02);
      for (let i = 0; i < Math.round(l * 2); i++) {
        const z = l - 0.5 - i;
        if (i % 3 === 0) m.tube(Array.from({ length: 11 }, (_, j): Point => [s * (w + 0.8), -0.6 - Math.sin((j / 10) * Math.PI) * 0.95, z - 0.36 + (j / 10) * 0.72]), 0.13, 7, tone('#a8402c'));
        else if (i % 3 === 1) heart(m, s * (w + 0.8), -1.15, z, 0.5, GINGER[i % 3] as Tone);
        else for (let j = 0; j < 6; j++) m.ball(s * (w + 0.8) + (j % 2 ? 0.1 : -0.1), -0.7 - j * 0.17, z, 0.15, j % 3 ? CREAM : tone('#e4c8d8'), 6, 5);
      }
    }
  });

/** A board that floats in the basin of the carps. */
const float: PieceMaker = (solid) =>
  made((bench) => {
    const wood = bench('wood');
    const [w, l] = [solid.halfX, solid.halfS];
    for (let i = 0; i < 5; i++) wood.beam([-w + ((i + 0.5) * w * 2) / 5, -0.12, l], [-w + ((i + 0.5) * w * 2) / 5, -0.12, -l], (w * 2) / 5 - 0.06, 0.24, PLANK[(i + solid.id) % 4] as Tone, 0.04, i);
    for (const s of [-1, 1]) {
      wood.beam([-w, -0.34, s * l * 0.6], [w, -0.34, s * l * 0.6], 0.26, 0.22, PLANK[2] as Tone, 0.05);
      barrel(bench, s * w * 0.62, -1.3, 0, 0.7, 1);
    }
  });

// ------------------------------------------------------------------------------------ houses, walls

/** A balcony of stone with an iron railing, boxes of flowers and brackets below. */
const balcony: PieceMaker = (solid, k) => {
  const [half, deep] = [solid.halfS, solid.halfX * 2];
  const root = inwards(
    made((bench) => {
      const stone = bench('plaster');
      block(stone, 0, -0.42, 0, half * 2 + 0.2, 0.42, deep + 0.1, STONE[0] as Tone, 0.1);
      block(stone, 0, -0.66, -0.1, half * 2 - 0.3, 0.26, deep - 0.3, STONE[1] as Tone, 0.08);
      for (const x of [-half * 0.72, half * 0.72]) {
        block(stone, x, -1.2, -deep / 2 + 0.8, 0.6, 0.6, 1.5, STONE[2] as Tone, 0.12);
        block(stone, x, -1.7, -deep / 2 + 0.45, 0.5, 0.55, 0.8, STONE[1] as Tone, 0.12);
      }
      const iron = bench('metal');
      const rail = (p: Point, q: Point): void => {
        iron.tube([p, q], 0.055, 6, IRON);
        const n = Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.42);
        for (let i = 0; i <= n; i++) {
          const [x, z] = [p[0] + ((q[0] - p[0]) * i) / n, p[2] + ((q[2] - p[2]) * i) / n];
          iron.tube([[x, 0, z], [x + 0.06 * Math.sin(i * 1.7), 0.5, z], [x, p[1], z]], 0.026, 4, IRON);
        }
      };
      // Open at both ends: that is where she comes and goes.
      rail([-half, 1.05, deep / 2 - 0.08], [half, 1.05, deep / 2 - 0.08]);
      // A door behind it.
      block(bench('wood'), 0, 0, -deep / 2 - 0.2, 1.9, 3.2, 0.5, tone(['#4f7a62', '#8a4a3a', '#5a6a92'][solid.id % 3] as string), 0.06);
      block(stone, 0, 3.2, -deep / 2 - 0.1, 2.4, 0.3, 0.5, STONE[2] as Tone, 0.06);
      plate(bench('window'), [[-0.62, 1.2], [0.62, 1.2], [0.62, 2.8], [-0.62, 2.8]], -deep / 2 + 0.16, 0.04, tone('#c98a3a'), 0.6);
    }),
    solid,
  );
  const side = sideOf(solid);
  for (let i = 0; i < Math.round(half); i++) k.grow(windowBox(k.assets, (solid.id + i) % 4), [-side * (deep / 2 - 0.02), 0.34, -half + 1 + i * 2.05], 0.92, { turn: -(side * Math.PI) / 2, color: '#ffffff' });
  return root;
};

/** A lattice with ivy on a wall, and a ledge above it. */
const trellis: PieceMaker = (solid, k) => {
  const tall = Math.min(solid.top - solid.bottom, -k.below + 0.2);
  const [hx, hs] = [solid.halfX, solid.halfS];
  // On a wall beside the way, or across it.
  const beside = hs > hx;
  const [half, deep] = beside ? [hs, hx] : [hx, hs];
  const g = made((bench) => {
    const wood = bench('wood');
    block(bench('plaster'), 0, -0.4, 0, half * 2 + 0.3, 0.4, deep * 2 + 0.24, STONE[0] as Tone, 0.1);
    block(bench('plaster'), 0, -tall, -0.12, half * 2 - 0.2, tall - 0.4, Math.max(0.2, deep * 2 - 0.3), STONE[1] as Tone, 0.06);
    for (let x = -half + 0.4; x <= half - 0.3; x += 0.95) wood.beam([x, -tall, deep + 0.02], [x, -0.4, deep + 0.02], 0.12, 0.09, PLANK[3] as Tone, 0.02);
    for (let y = -tall + 0.5; y < -0.5; y += 0.95) wood.beam([-half + 0.2, y, deep + 0.09], [half - 0.2, y, deep + 0.09], 0.12, 0.09, PLANK[1] as Tone, 0.02);
    for (let i = 0; i < half * tall * 0.24; i++) bunch(bench, k.random.range(-half, half) * 0.9, -k.random.range(0.5, tall - 0.4), deep + 0.3, 0.34, BLOOMS[(solid.id + i) % 2] as readonly Tone[], k.random, 5);
  });
  // Ivy, thick at its edges and thin where one climbs.
  const side = beside ? sideOf(solid) : 0;
  for (let i = 0; i < half * tall * 3.4; i++) {
    const edge = k.random.next() < 0.66;
    const x = edge ? k.random.pick([-1, 1]) * half * k.random.range(0.62, 1.04) : k.random.range(-half, half);
    const y = -k.random.range(0, tall);
    const out = deep + 0.02;
    const at: readonly [number, number, number] = beside ? [-side * out, y, side * x] : [x, y, out];
    const size = k.random.range(0.15, edge ? 0.32 : 0.2);
    k.grow(k.random.pick(['bush_a', 'bush_b']), at, beside ? [size, size * 1.1, size] : [size, size * 1.1, size * 0.7], { turn: beside ? (-side * Math.PI) / 2 : 0, color: k.random.pick(['#d4e8a4', '#e8f0b0', '#f8e08a', '#ffc27a', '#c8dc98']) });
  }
  return beside ? inwards(g, solid) : g;
};

/** A ladder that leans at a platform. */
const ladder: PieceMaker = (solid) =>
  made((bench) => {
    const wood = bench('wood');
    const tall = solid.top - solid.bottom;
    const w = solid.halfX - 0.1;
    const at = (t: number, x: number): Point => [x, -tall * t, solid.halfS + 0.9 * t - 0.1];
    for (const s of [-1, 1]) wood.beam(at(-0.04, s * w * 0.9), at(1, s * w), 0.2, 0.2, PLANK[1] as Tone, 0.04, s);
    for (let i = 1; i < tall / 0.7; i++) wood.tube([at((i * 0.7) / tall, -w), at((i * 0.7) / tall, w)], 0.09, 6, PLANK[3] as Tone);
  });

/** A lamp post, climbed up to its arm. */
const lamppost: PieceMaker = (solid) =>
  made((bench) => {
    const tall = solid.top - solid.bottom - 4;
    const m = bench('metal');
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, 0.8], [0.3, 0.82], [0.5, 0.6], [1.2, 0.5], [1.4, 0.36], [tall - 0.6, 0.3], [tall - 0.3, 0.52], [tall - 0.12, 0.56], [tall, 0.5], [tall + 0.001, 0.001]], 14, IRON);
    for (const s of [-1, 1]) {
      m.tube([[0, -1.4, 0], [s * 1, -1.0, 0], [s * 1.5, -0.5, 0], [s * 1.5, -0.9, 0]], 0.09, 7, IRON);
      bench('glow').lathe([s * 1.5, -1.75, 0], [0, 1, 0], [[0, 0.14], [0.6, 0.3], [0.61, 0.001]], 8, tone('#ffc46a'));
      m.lathe([s * 1.5, -1.15, 0], [0, 1, 0], [[0, 0.38], [0.24, 0.12], [0.36, 0.05]], 8, IRON);
    }
  });

// ---------------------------------------------------------------------------------------- flowers

/** A step of the pyramid of flowers: boards, and pots along its edges. */
const tier: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const tall = Math.min(solid.top - solid.bottom, -k.below);
  const g = made((bench) => {
    const wood = bench('wood');
    const n = Math.round((l * 2) / 1.1);
    for (let i = 0; i < n; i++) wood.beam([-w, -0.1, l - ((i + 0.5) * l * 2) / n], [w, -0.1, l - ((i + 0.5) * l * 2) / n], 0.2, (l * 2) / n - 0.05, PLANK[(i + solid.id) % 4] as Tone, 0.03, i);
    for (let i = 0; i < Math.round(w * 2 / 0.8); i++) for (const s of [-1, 1]) block(wood, -w + 0.4 + i * 0.8, -tall, s * (l - 0.1), 0.72, tall - 0.22, 0.14, PLANK[(i * 3 + solid.id) % 4] as Tone, 0.03, i);
    for (let i = 0; i < Math.round(l * 2 / 0.8); i++) for (const s of [-1, 1]) wood.beam([s * (w - 0.1), -tall, l - 0.4 - i * 0.8], [s * (w - 0.1), -0.22, l - 0.4 - i * 0.8], 0.14, 0.72, PLANK[(i * 5 + solid.id) % 4] as Tone, 0.03, i);
  });
  // Pots stand along the sides and at the back; the front stays free for her.
  const pot = (x: number, z: number): void => k.grow(flowerPot(k.assets, k.random.int(0, POTS - 1)), [x, 0, z], k.random.range(0.82, 1.1), { color: '#ffffff' });
  for (let z = -l + 0.8; z < l - 0.4; z += 1.5) for (const s of [-1, 1]) pot(s * (w - 0.7), z);
  for (let x = -w + 2; x < w - 1.4; x += 1.6) if (Math.abs(x) > 2) pot(x, l - 0.7);
  return g;
};

/** A large umbrella over a stall. */
const parasol: PieceMaker = (solid, k) => {
  const r = solid.halfX * 1.1;
  const [a, b] = STRIPES.amber as readonly [string, string];
  const cloth = made((bench) => {
    const m = bench('cloth');
    const n = 12;
    const at = (i: number, far: number, y: number): Point => [Math.cos((i / n) * Math.PI * 2) * far, y, Math.sin((i / n) * Math.PI * 2) * far];
    const rows = [[0.05, 0.36], [r * 0.4, 0.26], [r * 0.75, 0.02], [r, -0.34]] as const;
    for (let i = 0; i < n; i++) {
      const color = tone(i % 2 ? a : b);
      for (let j = 0; j < 3; j++) {
        const [r0, y0] = rows[j + 1] as readonly [number, number];
        const [r1, y1] = rows[j] as readonly [number, number];
        m.quad([at(i + 1, r0, y0), at(i, r0, y0), at(i, r1, y1), at(i + 1, r1, y1)], color, [0.9, 0.9, 1.05, 1.05]);
      }
      const [p, q] = [at(i, r, -0.34), at(i + 1, r, -0.34)];
      m.quad([[q[0] * 1.01, q[1] - 0.5, q[2] * 1.01], [p[0] * 1.01, p[1] - 0.5, p[2] * 1.01], p, q], color, 0.86);
    }
  });
  const frame = made((bench) => {
    bench('wood').tube([[0, k.below, 0], [0, 0.5, 0]], 0.13, 8, PLANK[1] as Tone);
    for (let i = 0; i < 6; i++) bench('wood').beam([0, -1.3, 0], [Math.cos(i * 1.047) * r * 0.8, -0.16, Math.sin(i * 1.047) * r * 0.8], 0.06, 0.06, PLANK[2] as Tone, 0.01);
    bench('gold').ball(0, 0.56, 0, 0.16, BRASS, 8, 6);
  });
  const root = new THREE.Group();
  root.add(cloth, frame);
  root.userData.springs = cloth;
  return root;
};

/** The tiled roof over the arcades of a row of houses. */
const arcade: PieceMaker = (solid, k) => {
  const root = new THREE.Group();
  const side = sideOf(solid);
  const [w, long] = [solid.halfX, solid.halfS * 2];
  const pieces = Math.ceil(long / 17);
  const l = long / pieces;
  const below = -k.below;
  for (let i = 0; i < pieces; i++) {
    const g = made((bench) => {
      const h = l / 2;
      // Tiles in rows, a gutter in front, the wall and arches below.
      bench('roof').quad([[-h, -0.02, w], [h, -0.02, w], [h, 0, -w], [-h, 0, -w]], tone('#c05a34'), [1, 1, 1.06, 1.06]);
      const n = Math.round(l / 0.56);
      for (let j = 0; j < n; j++) bench('roof').tube([[-h + (j + 0.5) * (l / n), -0.02, w - 0.5], [-h + (j + 0.5) * (l / n), -0.1, w + 0.22]], 0.2, 6, tone(j % 3 ? '#b8522e' : '#cc6a40'));
      bench('metal').tube([[-h, -0.32, w + 0.3], [h, -0.32, w + 0.3]], 0.17, 7, tone('#6a8a80'));
      const wall = bench('plaster');
      const tint = tone(['#ecca8a', '#dfa184', '#c9d2b6', '#e6d8bc'][i % 4] as string);
      const arches = 3;
      const wide = l / arches;
      for (let j = 0; j < arches; j++) {
        const x = -h + (j + 0.5) * wide;
        const r = wide * 0.36;
        const spring = below * 0.52;
        // The wall over each arch, in strips that follow its curve.
        for (let q = 0; q < 12; q++) {
          const [x0, x1] = [x - wide / 2 + (q * wide) / 12, x - wide / 2 + ((q + 1) * wide) / 12];
          const y = (at: number): number => (Math.abs(at - x) < r ? -below + spring + Math.sqrt(r * r - (at - x) ** 2) : -below);
          wall.quad([[x0, y(x0 + 0.001), w - 0.5], [x1, y(x1 - 0.001), w - 0.5], [x1, -0.4, w - 0.5], [x0, -0.4, w - 0.5]], tint, [0.86, 0.86, 1, 1]);
          if (Math.abs((x0 + x1) / 2 - x) < r) wall.quad([[x0, y(x0), w - 0.5], [x0, y(x0), w - 1.4], [x1, y(x1), w - 1.4], [x1, y(x1), w - 0.5]], STONE[0] as Tone, 0.7);
        }
        wall.tube(Array.from({ length: 13 }, (_, q): Point => [x - Math.cos((q / 12) * Math.PI) * r, -below + spring + Math.sin((q / 12) * Math.PI) * r, w - 0.45]), 0.2, 6, STONE[2] as Tone);
        for (const s of [-1, 1]) {
          block(wall, x + s * (r + 0.02), -below, w - 0.9, 0.36, spring, 1, STONE[2] as Tone, 0.08);
          block(wall, x + s * (r + 0.02), -below + spring - 0.2, w - 0.9, 0.6, 0.34, 1.2, STONE[0] as Tone, 0.08);
        }
        block(wall, x, -below + spring + r - 0.1, w - 0.5, 0.7, 0.8, 0.34, STONE[2] as Tone, 0.08);
      }
      // Dark below the arches.
      wall.quad([[-h, -below, -w + 0.3], [h, -below, -w + 0.3], [h, -0.5, -w + 0.3], [-h, -0.5, -w + 0.3]], tone('#8a6a54'), 0.55);
      block(wall, 0, -0.75, w - 0.42, l, 0.34, 0.5, STONE[2] as Tone, 0.06);
    });
    g.position.z = -solid.halfS + (i + 0.5) * l;
    g.rotation.y = (-side * Math.PI) / 2;
    root.add(g);
  }
  return root;
};

// -------------------------------------------------------------------------------------- flea market

/** Old furniture. `doors`: how many beside each other. */
const furniture = (kind: 'chest' | 'dresser' | 'wardrobe'): PieceMaker => (solid, k) =>
  inwards(
    made((bench) => {
      const wood = bench('wood');
      const [w, d, h] = [solid.halfS * 2, solid.halfX * 2, Math.min(solid.top - solid.bottom, -k.below + 0.1)];
      const color = tone({ chest: '#8a5a3a', dresser: '#6f8a86', wardrobe: '#a8623c' }[kind]);
      const trim = tone({ chest: '#c99a5a', dresser: '#d8c49a', wardrobe: '#d8a860' }[kind]);
      block(wood, 0, -0.24, 0, w, 0.24, d, trim, 0.08);
      block(wood, 0, -h, 0, w - 0.3, h - 0.24, d - 0.3, color, 0.08);
      block(wood, 0, -h, 0, w - 0.1, 0.34, d - 0.1, trim, 0.08);
      const front = d / 2 - 0.14;
      if (kind === 'chest') {
        for (const x of [-w * 0.3, w * 0.3]) block(bench('metal'), x, -h, front + 0.02, 0.22, h - 0.1, 0.06, IRON, 0.02);
        block(bench('gold'), 0, -0.75, front + 0.06, 0.4, 0.44, 0.1, BRASS, 0.04);
      } else if (kind === 'dresser') {
        for (let i = 0; i < 3; i++) {
          block(wood, 0, -h + 0.5 + i * ((h - 0.9) / 3), front + 0.04, w - 0.7, (h - 0.9) / 3 - 0.12, 0.1, trim, 0.05, i);
          for (const x of [-0.7, 0.7]) bench('gold').ball(x, -h + 0.5 + (i + 0.45) * ((h - 0.9) / 3), front + 0.16, 0.1, BRASS, 7, 5);
        }
      } else {
        for (const s of [-1, 1]) {
          block(wood, s * w * 0.225, -h + 0.5, front + 0.04, w * 0.42, h - 1.1, 0.12, trim, 0.06, s);
          plate(bench('cloth'), star(s * w * 0.225, -h * 0.42, 0.6), front + 0.14, 0.03, tone('#c8503c'));
          bench('gold').ball(s * 0.2, -h * 0.52, front + 0.18, 0.12, BRASS, 7, 5);
        }
        wood.tube(Array.from({ length: 11 }, (_, i): Point => [-w / 2 + (w * i) / 10, 0.02 - 0.12 * Math.abs(Math.sin((i / 10) * Math.PI)), front + 0.12]), 0.1, 6, trim);
      }
    }),
    solid,
  );

// -------------------------------------------------------------------------------- up to the castle

/** A platform that is pulled up and down on ropes. */
const hoist: PieceMaker = (solid) =>
  made((bench) => {
    const [w, l] = [solid.halfX, solid.halfS];
    const wood = bench('wood');
    for (let i = 0; i < 6; i++) wood.beam([-w + ((i + 0.5) * w * 2) / 6, -0.12, l], [-w + ((i + 0.5) * w * 2) / 6, -0.12, -l], (w * 2) / 6 - 0.05, 0.24, PLANK[i % 4] as Tone, 0.04, i);
    for (const s of [-1, 1]) wood.beam([-w - 0.15, -0.36, s * l * 0.7], [w + 0.15, -0.36, s * l * 0.7], 0.28, 0.26, PLANK[2] as Tone, 0.05);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) bench('cloth').tube([[sx * w, -0.2, sz * l], [sx * w * 0.5, 1.9, sz * l * 0.5], [0, 3.4, 0]], 0.06, 5, ROPE);
    bench('cloth').tube([[0, 3.4, 0], [0, 26, 0]], 0.08, 6, ROPE);
    bench('metal').lathe([-0.22, 3.4, 0], [1, 0, 0], [[0, 0.001], [0.001, 0.4], [0.14, 0.32], [0.3, 0.32], [0.44, 0.4], [0.441, 0.001]], 12, IRON);
    bench('cloth').lathe([w * 0.5, 0, -l * 0.45], [0, 1, 0], [[0, 0.5], [0.1, 0.62], [0.7, 0.6], [1, 0.36], [1.16, 0.44], [1.17, 0.001]], 10, tone('#d8b888'));
  });

/** A seat on ropes between two houses. */
const swing: PieceMaker = (solid) =>
  made((bench) => {
    const [w, l] = [solid.halfX, solid.halfS];
    for (let i = 0; i < 7; i++) bench('wood').beam([-w, -0.1, l - ((i + 0.5) * l * 2) / 7], [w, -0.1, l - ((i + 0.5) * l * 2) / 7], 0.2, (l * 2) / 7 - 0.05, PLANK[i % 4] as Tone, 0.03, i);
    for (const s of [-1, 1]) {
      bench('cloth').tube([[s * w, 0, -l * 0.8], [s * w, 4, 0], [s * w, 16, 0]], 0.09, 6, ROPE);
      bench('cloth').tube([[s * w, 0, l * 0.8], [s * w, 4, 0]], 0.08, 6, ROPE);
      for (let i = 0; i < 4; i++) lampion(bench, s * (w + 0.1), 5.4 + i * 2.4, 0, 0.42, tones('#ff6a3a', '#ffc83a', '#5aa8f0', '#f07aa8')[i] as Tone);
    }
  });

/** A stall of cheese at the end of the lane: this is where it begins. */
const cheesestall: PieceMaker = (solid, k) =>
  made((bench) => {
    const wood = bench('wood');
    const [w, l] = [solid.halfX, solid.halfS];
    for (let i = 0; i < 5; i++) wood.beam([-w, -0.1, l - ((i + 0.5) * l * 2) / 5], [w, -0.1, l - ((i + 0.5) * l * 2) / 5], 0.2, (l * 2) / 5 - 0.05, PLANK[i % 4] as Tone, 0.03, i);
    for (const x of [-w + 0.5, 0, w - 0.5]) for (const z of [-l + 0.3, l - 0.3]) block(wood, x, k.below, z, 0.34, -k.below - 0.2, 0.34, PLANK[2] as Tone, 0.05);
    const m = bench('skin');
    for (let i = 0; i < 9; i++) {
      const x = -w + 0.9 + i * ((w * 2 - 1.8) / 8);
      if (Math.abs(x) < 2.4) continue;
      for (let j = 0; j < 1 + ((i * 5) % 3); j++) cheese(m, x, j * 0.42, (i % 2 ? 0.9 : -0.9), 0.62, 0.4, CHEESES[(i + j) % 5] as Tone);
    }
  });

/** Barrels in a row across the lane: low enough to jump over. */
const barrels: PieceMaker = (solid) =>
  made((bench) => {
    const r = solid.halfS;
    const tall = solid.top - solid.bottom;
    const n = Math.floor((solid.halfX * 2) / (tall * 1.55));
    // They lie on their sides.
    for (let i = 0; i < n; i++) {
      const long = (solid.halfX * 2) / n;
      const x = -solid.halfX + (i + 0.5) * long;
      const belly = (t: number): number => (tall / 2) * (0.9 + 0.1 * Math.sin(t * Math.PI));
      bench('wood').lathe([x - long / 2 + 0.06, -tall / 2, 0], [1, 0, 0], [[0, 0.001], ...Array.from({ length: 7 }, (_, j): [number, number] => [((long - 0.12) * j) / 6, belly(j / 6)]), [long - 0.119, 0.001]], 16, PLANK[i % 4] as Tone);
      for (const t of [0.12, 0.36, 0.64, 0.88]) bench('metal').lathe([x - long / 2 + 0.06 + (long - 0.12) * t - 0.06, -tall / 2, 0], [1, 0, 0], [[0, belly(t)], [0.01, belly(t) + 0.04], [0.12, belly(t) + 0.04], [0.13, belly(t)]], 16, IRON);
    }
    // Wedges fill the solid at the sides.
    for (const s of [-1, 1]) bench('wood').beam([-solid.halfX, -tall + 0.12, s * (r - 0.1)], [solid.halfX, -tall + 0.12, s * (r - 0.1)], 0.24, 0.24, PLANK[2] as Tone, 0.05);
  });

/** Mattresses put out to air. */
const mattress: PieceMaker = (solid) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const tall = solid.top - solid.bottom;
  const cloth = made((bench) => {
    const m = bench('cloth');
    const layers = Math.max(1, Math.round(tall / 0.62));
    for (let j = 0; j < layers; j++) {
      const h = tall / layers;
      const y = -tall + j * h;
      const [a, b] = j % 2 ? [tone('#5a86c0'), CREAM] : [tone('#c85a5a'), CREAM];
      const n = 9;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [-w + (i * w * 2) / n, -w + ((i + 1) * w * 2) / n];
        m.board(x0, x1, [y + 0.03, y + 0.03], [y + h - 0.02, y + h - 0.02], l, l * 2, i % 2 ? b : a, 0.12);
      }
    }
  });
  const root = new THREE.Group();
  root.add(cloth);
  root.userData.springs = cloth;
  return root;
};

/** A large pillow in front of the mattress. */
const pillow: PieceMaker = (solid) =>
  made((bench) => {
    const m = bench('cloth');
    const [w, l] = [solid.halfX, solid.halfS];
    for (const s of [-1, 1]) {
      const x = s * w * 0.5;
      m.ball(x, -0.3, 0, [w * 0.53, 0.36, l * 1.12], CREAM, 18, 10);
      for (let i = 0; i < 4; i++) m.tube(Array.from({ length: 9 }, (_, j): Point => { const a = (j / 8) * Math.PI; return [x + (i - 1.5) * w * 0.2, -0.3 + Math.sin(a) * 0.37 * Math.sqrt(1 - ((i - 1.5) * 0.38) ** 2), Math.cos(a) * l * 1.13 * Math.sqrt(1 - ((i - 1.5) * 0.38) ** 2)]; }), 0.05, 4, tone('#5a86c0'));
    }
  });

/** A garden wall across the lane. */
const wall: PieceMaker = (solid, k) =>
  made((bench) => {
    const m = bench('stone');
    const tall = Math.min(solid.top - solid.bottom, -k.below + 0.4);
    block(m, 0, -tall, 0, solid.halfX * 2, tall - 0.3, solid.halfS * 2 - 0.2, STONE[1] as Tone, 0.1);
    const n = Math.round(solid.halfX);
    for (let i = 0; i < n; i++) block(bench('roof'), -solid.halfX + ((i + 0.5) * solid.halfX * 2) / n, -0.3, 0, (solid.halfX * 2) / n - 0.05, 0.3, solid.halfS * 2 + 0.1, tone(i % 2 ? '#b8542f' : '#c86640'), 0.1, i);
  });

/** The roof of a shed, with tiles and a gutter. */
const shed: PieceMaker = (solid, k) =>
  made((bench) => {
    const [w, l] = [solid.halfX, solid.halfS];
    bench('roof').quad([[-w - 0.15, -0.02, l + 0.1], [w + 0.15, -0.02, l + 0.1], [w + 0.15, 0, -l - 0.1], [-w - 0.15, 0, -l - 0.1]], tone('#b85832'), 1);
    const n = Math.round((w * 2) / 0.6);
    for (let i = 0; i < n; i++) bench('roof').tube([[-w + (i + 0.5) * ((w * 2) / n), -0.04, l - 0.3], [-w + (i + 0.5) * ((w * 2) / n), -0.14, l + 0.28]], 0.21, 6, tone(i % 3 ? '#b04e2c' : '#c8663e'));
    block(bench('wood'), 0, -0.4, 0, w * 2, 0.36, l * 2, PLANK[2] as Tone, 0.05);
    for (const x of [-w + 0.3, w - 0.3]) for (const z of [-l + 0.3, l - 0.3]) block(bench('wood'), x, k.below, z, 0.34, -k.below - 0.4, 0.34, PLANK[2] as Tone, 0.06);
    for (let i = 0; i < Math.round(w * 2 / 0.8); i++) block(bench('wood'), -w + 0.5 + i * 0.8, k.below, -l + 0.2, 0.74, -k.below - 0.4, 0.12, PLANK[i % 4] as Tone, 0.03, i);
  });

/** A terrace on a roof, with boards and a railing at its sides. */
const roofdeck: PieceMaker = (solid, k) =>
  made((bench) => {
    const wood = bench('wood');
    const [w, l] = [solid.halfX, solid.halfS];
    const n = Math.round((w * 2) / 0.62);
    for (let i = 0; i < n; i++) wood.beam([-w + ((i + 0.5) * w * 2) / n, -0.1, l], [-w + ((i + 0.5) * w * 2) / n, -0.1, -l], (w * 2) / n - 0.05, 0.2, PLANK[i % 4] as Tone, 0.03, i);
    for (const s of [-1, 1]) {
      for (let i = 0; i <= 4; i++) block(wood, s * (w - 0.1), 0, -l + 0.12 + (i * (l * 2 - 0.24)) / 4, 0.16, 1.15, 0.16, PLANK[2] as Tone, 0.03);
      wood.beam([s * (w - 0.1), 1.15, -l], [s * (w - 0.1), 1.15, l], 0.2, 0.14, PLANK[1] as Tone, 0.03);
    }
    // It stands on a house of its own.
    const tall = -k.below;
    block(bench('plaster'), 0, -tall, 0, w * 2 - 0.6, tall - 0.8, l * 2 - 0.6, tone('#e8b878'), 0.1);
    block(bench('plaster'), 0, -1.1, 0, w * 2 + 0.3, 0.6, l * 2 + 0.3, STONE[2] as Tone, 0.12);
    for (let y = -tall + 2; y < -3; y += 4.2) for (const x of [-w * 0.45, w * 0.45]) {
      plate(bench('window'), [[x - 0.6, y], [x + 0.6, y], [x + 0.6, y + 1.9], [x - 0.6, y + 1.9]], l - 0.24, 0.05, tone('#2c4260'), 1);
      for (const [p, q] of [[[x - 0.75, y - 0.1], [x + 0.75, y - 0.1]], [[x - 0.75, y + 2], [x + 0.75, y + 2]], [[x - 0.72, y], [x - 0.72, y + 2]], [[x + 0.72, y], [x + 0.72, y + 2]]] as const) bench('plaster').beam([...p, l - 0.24], [...q, l - 0.24], 0.24, 0.24, STONE[2] as Tone, 0.05);
    }
  });

// ------------------------------------------------------------------------------------------ ropes

/** A rope that follows what she runs on. `hang` puts something below it at each step. */
export const line = (color: string, thick: number, hang: (bench: Bench, x: number, y: number, z: number, i: number, k: PieceKit) => void, step: number): PieceMaker => (solid, k) =>
  made((bench) => {
    const { halfS, aside, sag: deep, riseS } = solid;
    const at = (t: number): Point => [(aside / 2) * t, riseS * halfS * t - deep * (1 - t * t) - thick, -halfS * t];
    const n = Math.max(8, Math.round(halfS * 1.4));
    bench('cloth').tube(Array.from({ length: n + 1 }, (_, i) => at(-1.01 + (2.02 * i) / n)), thick, 7, tone(color));
    const count = Math.floor((halfS * 2) / step);
    for (let i = 0; i < count; i++) {
      const [x, y, z] = at(-1 + (2 * (i + 0.5)) / count);
      hang(bench, x, y - thick, z, i, k);
    }
  });

const SHEETS = tones('#fff6e8', '#f2b8c0', '#8fb8e0', '#fff6e8', '#f0d488', '#b8d8b0');
/** Washing: shirts, socks and sheets along the line. */
const washing = line('#e8d8b0', 0.1, (bench, x, y, z, i, k) => {
  const m = bench('cloth');
  const color = SHEETS[(i * 5) % 6] as Tone;
  const wide = [1.5, 0.95, 0.5][i % 3] as number;
  const tall = [1.7, 1.3, 0.9][i % 3] as number;
  const swing = k.random.range(-0.12, 0.12);
  const at = (a: number, b: number): Point => [x + swing * b + 0.05 * Math.sin(a * 6 + i), y - b * tall, z - (a - 0.5) * wide];
  for (let c = 0; c < 4; c++) for (let r = 0; r < 3; r++) m.quad([at(c / 4, (r + 1) / 3), at((c + 1) / 4, (r + 1) / 3), at((c + 1) / 4, r / 3), at(c / 4, r / 3)], color, 1 - 0.07 * r + (c % 2 ? 0.05 : -0.03));
  if (i % 3 === 1) for (const s of [-1, 1]) m.quad([[x, y - 0.62, z - s * 0.82], [x, y - 0.3, z - s * 0.92], [x, y - 0.02, z - s * 0.44], [x, y - 0.34, z - s * 0.44]], color, 0.92);
  for (const s of [-1, 1]) bench('wood').beam([x, y + 0.12, z + s * wide * 0.36], [x, y - 0.16, z + s * wide * 0.36], 0.05, 0.08, PLANK[3] as Tone, 0.01);
}, 1.75);

/** A plait of garlic and onions. */
const garlic = line('#c9ae7a', 0.16, (bench, x, y, z, i) => {
  const m = bench('skin');
  const onion = i % 4 === 3;
  for (let j = 0; j < 3; j++) m.lathe([x + (j - 1) * 0.2, y - 0.02 - (j % 2) * 0.12, z + (j % 2 ? 0.1 : -0.1)], [(j - 1) * 0.5, -1, 0], [[0, 0.05], [0.12, 0.13], [0.26, 0.21], [0.4, 0.16], [0.5, 0.02]], 8, onion ? tone('#c8783a') : j % 2 ? CREAM : tone('#eadbe4'));
}, 0.5);

/** Lampions on a cord. */
const lampions = line('#8a6a48', 0.09, (bench, x, y, z, i) => lampion(bench, x, y - 0.68, z, 0.52, tones('#ff5a36', '#ffb02e', '#ffd84a', '#f07aa8', '#58a6f0', '#6ccf8a')[(i * 5) % 6] as Tone), 2.1);

/** Flags on a cord. */
const flags = line('#f0e0c0', 0.09, (bench, x, y, z, i) => {
  const m = bench('cloth');
  const color = tones('#d8323c', '#fff2dc', '#2f5cb4', '#f4b52c')[i % 4] as Tone;
  m.quad([[x, y, z + 0.5], [x + 0.05, y - 1.05, z + 0.02], [x + 0.05, y - 1.05, z - 0.02], [x, y, z - 0.5]], color, 1);
}, 1.15);

export const STALL_PIECES: Readonly<Record<string, PieceMaker>> = {
  part: hidden,
  awning: awning('red'),
  awning_b: awning('blue'),
  awning_c: awning('amber'),
  stall,
  counter,
  crate: boxes(1),
  crates: boxes(2),
  ramp,
  haycart: cart('hay'),
  handcart: cart('none'),
  handcart_big: cart('crates'),
  pumpkin: bigPumpkin,
  cheesestack,
  wheel,
  pan,
  gantry,
  float,
  balcony,
  trellis,
  ladder,
  lamppost,
  tier,
  parasol,
  arcade,
  chest: furniture('chest'),
  dresser: furniture('dresser'),
  wardrobe: furniture('wardrobe'),
  hoist,
  swing,
  cheesestall,
  barrels,
  mattress,
  pillow_big: pillow,
  wall,
  shed,
  roofdeck,
  washing,
  garlic,
  lampions,
  flags,
};

/** A cord that hangs down between two places, for whatever is not a piece. */
export const cord = (bench: Bench, from: Point, to: Point, deep: number, thick = 0.06): void => bench('cloth').tube(sag(from, to, deep, 14), thick, 5, ROPE);
