import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { type Bench, block, plate, sag } from '../../scenes/town-kit';
import { dress } from '../../surface';
import { CREAM, PLANK, windowBox } from '../market';
import type { PieceMaker } from '../pieces';
import type { SwitchMaker } from '../things';
import { tone } from '../shapes';
import { ivyWall, paving } from './roofs-houses';
import { capstone, CLAYS, pantiles, PATINA, SANDSTONE, Wall } from './roofs-kit';
import { line, made } from './square-stalls';

/** What stands and hangs on the roofs: weathercocks to ride on, bedding, awnings, pipes, masts, a bridge, the dovecote. */

const IRON = new THREE.Color('#4c4a58');
const GOLD = tones('#e8b040', '#f4c860', '#c98c2c');
const ROPE = new THREE.Color('#d8bd86');
const COPPER = tones('#b0683c', '#8c5a3c', '#c47a48');

/** The model of the library with the golden cock. */
export function goldenCock(assets: Assets, scale: number): THREE.Object3D {
  const cock = dress(assets.clone('weathercock'));
  cock.position.set(0, 0, 0);
  cock.scale.setScalar(scale);
  return cock;
}

// --------------------------------------------------------------------------------- the compass

/** Letters of the four winds as strokes: sever, východ, jih, západ. */
const WINDS: readonly (readonly (readonly [number, number, number, number])[])[] = [
  [[0.5, 0.75, -0.4, 0.75], [-0.45, 0.75, -0.45, 0.05], [-0.45, 0, 0.45, 0], [0.45, 0, 0.45, -0.75], [0.45, -0.75, -0.5, -0.75]],
  [[-0.55, 0.8, 0, -0.8], [0.55, 0.8, 0, -0.8]],
  [[0.35, 0.8, 0.35, -0.5], [0.35, -0.5, 0, -0.8], [0, -0.8, -0.45, -0.55]],
  [[-0.5, 0.8, 0.5, 0.8], [0.5, 0.8, -0.5, -0.8], [-0.5, -0.8, 0.5, -0.8]],
];

/** One of the four platforms of the great weathercock: a plate of copper with the letter of its wind. */
const point: PieceMaker = (solid) =>
  made((bench) => {
    const m = bench('metal');
    const gold = bench('gold');
    const [w, l] = [solid.halfX, solid.halfS];
    capstone(m, 0, 0, 0, w, l, 0.28, COPPER[0] as Tone, 0.08);
    for (const s of [-1, 1]) {
      gold.beam([s * (w - 0.12), 0.03, l - 0.1], [s * (w - 0.12), 0.03, -l + 0.1], 0.2, 0.14, GOLD[0] as Tone, 0.04);
      gold.beam([-w + 0.1, 0.03, s * (l - 0.12)], [w - 0.1, 0.03, s * (l - 0.12)], 0.14, 0.2, GOLD[0] as Tone, 0.04);
    }
    for (const [x0, y0, x1, y1] of WINDS[solid.id % 4] as (typeof WINDS)[number]) gold.beam([x0, 0.02, -y0], [x1, 0.02, -y1], 0.12, 0.2, GOLD[1] as Tone, 0.02);
    m.lathe([0, -0.28, 0], [0, -1, 0], [[0, w * 0.7], [0.3, w * 0.32], [0.55, 0.14], [0.6, 0.001]], 12, COPPER[1] as Tone);
  });

/** A round plate on the very top of its mast. */
const hub: PieceMaker = (solid) =>
  made((bench) => {
    const r = Math.min(solid.halfX, solid.halfS);
    bench('metal').lathe([0, 0, 0], [0, -1, 0], [[0, 0.001], [0.001, r * 1.05], [0.16, r * 1.08], [0.3, r * 0.9], [0.5, r * 0.4], [0.9, 0.3], [1.9, 0.26]], 20, COPPER[0] as Tone);
    bench('gold').lathe([0, 0.02, 0], [0, 1, 0], [[-0.06, r * 1.1], [0.02, r * 1.1], [0.03, r * 0.9]], 24, GOLD[0] as Tone);
    bench('gold').ball(0, -1.1, 0, 0.62, GOLD[1] as Tone, 16, 10);
  });

/** What turns with the four platforms: arms with scrolls, a golden ball, and the cock. Its origin is on the level of the platforms. */
export function compassRose(assets: Assets, radius: number, cock: boolean): THREE.Group {
  const root = made((bench) => {
    const m = bench('metal');
    const gold = bench('gold');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2;
      const [x, z] = [Math.sin(a), -Math.cos(a)];
      const at = (r: number, y: number, side = 0): Point => [x * r - z * side, y, z * r + x * side];
      m.tube([at(0.5, -0.36), at(radius - 1.2, -0.42)], 0.14, 7, IRON);
      m.tube([at(0.4, -1.5), at(radius * 0.4, -1.3), at(radius - 1.5, -0.5)], 0.09, 6, IRON);
      for (const side of [-1, 1]) m.tube(Array.from({ length: 13 }, (_, k): Point => {
        const t = k / 12;
        const q = t * 4.6;
        return at(radius * 0.42 + Math.cos(q) * 0.6 * (1 - t * 0.7), -0.42, side * (0.12 + Math.sin(q) * 0.62 * (1 - t * 0.7)));
      }), 0.06, 5, IRON);
    }
    gold.ball(0, -0.5, 0, 0.78, GOLD[1] as Tone, 18, 12);
    m.lathe([0, 0.1, 0], [0, 1, 0], [[0, 0.5], [0.12, 0.42], [0.2, 0.2], [1.3, 0.16]], 12, IRON);
  });
  if (cock) {
    const bird = goldenCock(assets, 1.45);
    bird.position.y = 1.1;
    root.add(bird);
  }
  return root;
}

/** The mast below it, from the street up. */
export const compassMast = (tall: number): THREE.Group =>
  made((bench) => {
    const m = bench('metal');
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, 1.6], [0.6, 1.6], [0.9, 1.1], [tall * 0.45, 0.7], [tall * 0.46, 0.9], [tall * 0.48, 0.9], [tall * 0.5, 0.55], [tall - 1.3, 0.32], [tall - 1.1, 0.5], [tall - 0.9, 0.3], [tall - 0.6, 0.3]], 14, IRON);
  });

// ---------------------------------------------------------------------------------------- cloth

/** A thick feather bed over a rack, put out to air. Only the bed gives way under her. */
const quilt: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const colors = [tones('#d8485a', '#fbeede'), tones('#4f86c8', '#f6f2e6'), tones('#e8a03c', '#fdf2da')][solid.id % 3] as Tone[];
  const cloth = made((bench) => {
    const m = bench('cloth');
    const n = 15;
    const at = (i: number, j: number): { p: Point; y: number } => {
      const [u, v] = [(i / n) * 2 - 1, (j / n) * 2 - 1];
      const edge = Math.min(1, (1 - Math.max(Math.abs(u), Math.abs(v))) * 4);
      const puff = 0.2 * Math.abs(Math.sin((i / n) * Math.PI * 5) * Math.sin((j / n) * Math.PI * 5));
      const y = -0.16 + puff * edge - 0.5 * (1 - edge) ** 2;
      return { p: [u * (w + 0.16), y, -v * (l + 0.16)], y };
    };
    const normal = new THREE.Vector3();
    const first = m.size;
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      const { p, y } = at(i, j);
      const [a, b, c, d] = [at(Math.min(n, i + 1), j), at(Math.max(0, i - 1), j), at(i, Math.min(n, j + 1)), at(i, Math.max(0, j - 1))];
      normal.set(-(a.y - b.y) * 2.4, 1, (c.y - d.y) * 2.4).normalize();
      m.vertex(p[0], p[1], p[2], normal.x, normal.y, normal.z, p[0], p[2], colors[(Math.floor((i / n) * 4.99) + Math.floor((j / n) * 4.99)) % 2] as Tone, 0.9 + y * 0.7);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const q = first + j * (n + 1) + i;
      m.triangle(q, q + 1, q + n + 1);
      m.triangle(q + 1, q + n + 2, q + n + 1);
    }
    // Its sides hang down, and two pillows lie at the back.
    for (const [sx, sz] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) for (let i = 0; i < 5; i++) {
      const [a, b] = [(i / 5) * 2 - 1, ((i + 1) / 5) * 2 - 1];
      const q = (t: number, y: number, o: number): Point => (sx ? [sx * (w + 0.16 + o), y, -t * (l + 0.16)] : [t * (w + 0.16), y, sz * (l + 0.16 + o)]);
      m.quad([q(a, -1.05 - 0.12 * (i % 2), 0.05), q(b, -1.05 - 0.12 * ((i + 1) % 2), 0.05), q(b, -0.62, 0), q(a, -0.62, 0)], colors[i % 2] as Tone, [0.66, 0.66, 0.92, 0.92]);
    }
  });
  const rack = made((bench) => {
    const wood = bench('wood');
    const down = Math.max(k.below, -9);
    for (const x of [-1, 1]) for (const z of [-1, 1]) wood.beam([x * (w - 0.5), down, z * (l - 0.5)], [x * (w - 0.5), -0.5, z * (l - 0.5)], 0.34, 0.34, PLANK[2] as Tone, 0.06);
    for (const x of [-1, 1]) wood.beam([x * (w - 0.5), -0.75, l], [x * (w - 0.5), -0.75, -l], 0.3, 0.3, PLANK[0] as Tone, 0.06);
    for (const z of [-1, 1]) wood.beam([-w, -1, z * (l - 0.5)], [w, -1, z * (l - 0.5)], 0.3, 0.3, PLANK[1] as Tone, 0.06);
    if (down < -3) for (const z of [-1, 1]) wood.beam([-w + 0.5, down + 0.4, z * (l - 0.5)], [w - 0.5, -1.4, z * (l - 0.5)], 0.22, 0.22, PLANK[2] as Tone, 0.05);
  });
  const root = new THREE.Group();
  root.add(cloth, rack);
  root.userData.springs = cloth;
  return root;
};

const STRIPES = [tones('#d23a42', '#fbeed6'), tones('#3a68c0', '#f8eedb'), tones('#e89a34', '#fcefd6'), tones('#3f9468', '#f8eedb')];

/** An awning from house to house across a street, a trampoline for whoever falls. */
const canopy: PieceMaker = (solid) => {
  const [w, l] = [solid.halfX, solid.halfS];
  const colors = STRIPES[solid.id % 4] as Tone[];
  const dip = (u: number): number => -0.42 * (1 - u * u);
  const cloth = made((bench) => {
    const m = bench('cloth');
    const [cols, rows] = [22, 5];
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const at = (a: number, b: number): Point => {
        const u = (a / cols) * 2 - 1;
        return [u * w, 0.1 + dip(u) + 0.05 * Math.sin(b * 2.4), l - (b / rows) * l * 2];
      };
      const u = ((i + 0.5) / cols) * 2 - 1;
      m.quad([at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)], colors[i % 2] as Tone, 0.92 + 0.14 * Math.abs(u));
      if (j > 0) continue;
      for (const [z, s] of [[l, 1], [-l, -1]] as const) {
        const [a, b] = [at(i, 0), at(i + 1, 0)];
        const mid = (a[0] + b[0]) / 2;
        const low = (a[1] + b[1]) / 2 - 0.85;
        const face: [Point, Point, Point, Point] = [[a[0], a[1] - 0.55, z], [mid, low, z + 0.05 * s], [b[0], b[1] - 0.55, z], [mid, (a[1] + b[1]) / 2, z]];
        m.quad([[a[0], a[1] - 0.55, z], [b[0], b[1] - 0.55, z], [b[0], b[1], z], [a[0], a[1], z]], colors[i % 2] as Tone, 0.85);
        m.quad([face[0], face[1], face[2], face[2]], colors[i % 2] as Tone, 0.78);
      }
    }
  });
  const ropes = made((bench) => {
    const m = bench('cloth');
    for (const s of [-1, 1]) {
      bench('wood').beam([s * w, 0.06, l], [s * w, 0.06, -l], 0.24, 0.24, PLANK[2] as Tone, 0.05);
      for (const z of [-0.8, 0, 0.8]) m.tube([[s * w, 0.06, z * l], [s * (w + 6.4), 2.8, z * l * 0.9]], 0.07, 5, ROPE);
    }
  });
  const root = new THREE.Group();
  root.add(cloth, ropes);
  root.userData.springs = cloth;
  return root;
};

// ---------------------------------------------------------------------------------- small things

/** A few loose tiles on rotten laths: they break off soon after she has come. */
const looseTiles: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  return made((bench) => {
    pantiles(bench('plaster'), { from: [-w, -0.16, l], along: [1, 0, 0], down: [0, 0, -1], long: w * 2, deep: l * 2, clay: CLAYS[2] as readonly Tone[], random: k.random, moss: 0.62 });
    const wood = bench('wood');
    for (const x of [-0.62, 0, 0.62]) wood.beam([x * w, -0.34, l + 0.3], [x * w * 1.1, -0.42, -l - 0.35], 0.22, 0.16, PLANK[2] as Tone, 0.03);
    for (const z of [-0.6, 0.55]) wood.beam([-w - 0.2, -0.5, z * l], [w + 0.25, -0.46, z * l * 1.15], 0.14, 0.2, PLANK[0] as Tone, 0.03);
  });
};

/** A railing of iron bars between two points at the height 0. */
export function railing(bench: Bench, p: Point, q: Point, high = 1.15): void {
  const iron = bench('metal');
  iron.tube([[p[0], high, p[2]], [q[0], high, q[2]]], 0.07, 6, IRON);
  iron.tube([[p[0], 0.22, p[2]], [q[0], 0.22, q[2]]], 0.045, 5, IRON);
  const n = Math.max(2, Math.round(Math.hypot(q[0] - p[0], q[2] - p[2]) / 0.5));
  for (let i = 0; i <= n; i++) {
    const [x, z] = [p[0] + ((q[0] - p[0]) * i) / n, p[2] + ((q[2] - p[2]) * i) / n];
    iron.tube([[x, 0, z], [x + 0.05 * Math.sin(i * 1.9), high * 0.5, z], [x, high, z]], i % 4 === 0 ? 0.05 : 0.03, 4, IRON);
  }
}

/** Which side looks away from the way. */
const outer = (solid: Solid): number => Math.sign(solid.x) || 1;

/** A balcony high on a house: planks, a railing on its outer side, flowers. In the church it is of stone. */
const ledge: PieceMaker = (solid, k) => {
  const [w, l] = [solid.halfX, solid.halfS];
  if (solid.zone === 'spire') {
    return made((bench) => {
      const m = bench('plaster');
      capstone(m, 0, 0, 0, w + 0.1, l + 0.1, 0.5, SANDSTONE[2] as Tone);
      paving(bench, w - 0.2, l - 0.2, k.random);
      capstone(m, 0, -0.5, 0, w - 0.3, l - 0.3, 0.5, SANDSTONE[0] as Tone);
      for (const x of [-w * 0.7, 0, w * 0.7]) for (const y of [0, 1]) block(m, x, -1.9 - y * 0.9, l - 1.2 - y * 0.5, 0.8, 1, 1.6 - y * 0.6, SANDSTONE[1] as Tone, 0.15);
    });
  }
  const side = outer(solid);
  for (let i = 0; i < Math.round(l * 0.7); i++) k.grow(windowBox(k.assets, (solid.id + i) % 2), [side * (w + 0.12), 0.42, -l + 1.4 + i * 2.6], 1, { turn: (side * Math.PI) / 2, color: '#ffffff' });
  k.grow(ivyWall(k.assets, 1), [side * (w - 0.1), -0.3, 0], 0.8, { turn: (side * Math.PI) / 2, color: '#ffffff' });
  return made((bench) => {
    const wood = bench('wood');
    const count = Math.round(l * 2.1);
    for (let i = 0; i < count; i++) {
      const z = l - ((i + 0.5) * l * 2) / count;
      wood.beam([-w, -0.13, z], [w, -0.13, z], 0.26, (l * 2) / count - 0.05, PLANK[(i * 3) % 4] as Tone, 0.04, i);
    }
    for (const x of [-0.7, 0.7]) wood.beam([x * w, -0.42, l], [x * w, -0.42, -l], 0.3, 0.3, PLANK[2] as Tone, 0.05);
    for (const z of [-0.75, 0, 0.75]) wood.beam([side * (w - 0.2), -0.5, z * l], [-side * w, -3, z * l], 0.3, 0.3, PLANK[2] as Tone, 0.05);
    railing(bench, [side * (w - 0.06), 0, l], [side * (w - 0.06), 0, -l]);
  });
};

/** A drainpipe with its clamps and the funnel on top. */
const pipe: PieceMaker = (solid, k) =>
  made((bench) => {
    const tall = solid.top - solid.bottom;
    const r = solid.halfS;
    const m = bench('plaster');
    const [a, b] = [PATINA[0] as Tone, PATINA[2] as Tone];
    const down = Math.max(k.below, -tall - 12);
    m.tube([[0, -0.5, 0], [0.03, -tall * 0.5, 0.02], [-0.02, down, 0]], r * 0.86, 12, a);
    m.lathe([0, -0.9, 0], [0, 1, 0], [[0, r * 0.9], [0.25, r * 1.1], [0.7, r * 1.7], [0.86, r * 1.75], [0.9, r * 1.5], [0.72, r * 0.8]], 14, b);
    for (let y = -1.6; y > -tall; y -= 1.7) {
      m.lathe([0, y, 0], [0, 1, 0], [[-0.14, r * 0.8], [-0.12, r * 1.12], [0.12, r * 1.12], [0.14, r * 0.8]], 12, b);
      bench('metal').beam([0, y, 0], [0, y, -r * 2.2], 0.16, 0.12, IRON, 0.03);
    }
  });

/** The mast on a tower, with pegs to climb. */
const mast: PieceMaker = (solid) =>
  made((bench) => {
    const tall = solid.top - solid.bottom;
    const wood = bench('wood');
    const r = solid.halfS;
    wood.lathe([0, -tall, 0], [0, 1, 0], [[0, r * 1.5], [0.4, r * 1.5], [0.7, r], [tall, r * 0.8]], 12, PLANK[0] as Tone);
    for (let y = -tall + 1, i = 0; y < -0.4; y += 0.7, i++) {
      const a = i % 2 ? 0 : Math.PI / 2;
      const [x, z] = [Math.cos(a) * 1.05, Math.sin(a) * 1.05];
      wood.tube([[-x, y, -z], [x, y, z]], 0.1, 6, PLANK[3] as Tone);
    }
    for (let y = -tall + 2.4; y < -1; y += 3.2) bench('metal').lathe([0, y, 0], [0, 1, 0], [[-0.16, r * 0.8], [-0.14, r * 1.12], [0.14, r * 1.12], [0.16, r * 0.8]], 12, IRON);
    for (const s of [-1, 1]) for (const z of [-1, 1]) bench('cloth').tube(sag([0, -0.6, 0], [s * 2.8, -tall, z * 2.4], 0.2, 6), 0.05, 4, ROPE);
  });

/** A little platform at the top of the mast, with a lantern. */
const crow: PieceMaker = (solid) =>
  made((bench) => {
    const [w, l] = [solid.halfX, solid.halfS];
    const wood = bench('wood');
    for (let i = 0; i < 7; i++) wood.beam([-w, -0.12, l - ((i + 0.5) * l * 2) / 7], [w, -0.12, l - ((i + 0.5) * l * 2) / 7], 0.24, (l * 2) / 7 - 0.05, PLANK[(i * 3) % 4] as Tone, 0.04, i);
    for (const s of [-1, 1]) wood.beam([s * w * 0.6, -0.4, l], [s * w * 0.6, -0.4, -l], 0.26, 0.3, PLANK[2] as Tone, 0.05);
    railing(bench, [-w + 0.05, 0, l - 0.2], [-w + 0.05, 0, -l + 0.2], 0.9);
    const [x, z] = [-w + 0.1, -l + 0.2];
    bench('metal').tube([[x, 0, z], [x, 2.6, z], [x + 0.3, 2.9, z], [x + 0.6, 2.7, z]], 0.06, 5, IRON);
    bench('glow').lathe([x + 0.6, 1.95, z], [0, 1, 0], [[0, 0.1], [0.05, 0.2], [0.42, 0.24], [0.46, 0.001]], 8, tone('#ffb85a'));
    bench('metal').lathe([x + 0.6, 2.4, z], [0, 1, 0], [[0, 0.32], [0.2, 0.1], [0.32, 0.03]], 8, IRON);
  });

/** A footbridge that is pulled up on chains until it lies between two roofs. */
const bridge: PieceMaker = (solid, k) =>
  made((bench) => {
    const [w, l] = [solid.halfX, solid.halfS];
    const wood = bench('wood');
    const count = Math.round(l * 2.3);
    for (let i = 0; i < count; i++) {
      const z = l - ((i + 0.5) * l * 2) / count;
      wood.beam([-w - k.random.range(0, 0.1), -0.13, z], [w + k.random.range(0, 0.1), -0.13, z], 0.26, (l * 2) / count - 0.06, PLANK[(i * 7) % 4] as Tone, 0.04, i);
    }
    for (const s of [-1, 1]) {
      wood.beam([s * w * 0.8, -0.5, l], [s * w * 0.8, -0.5, -l], 0.4, 0.46, PLANK[2] as Tone, 0.06);
      for (let i = 0; i <= 5; i++) wood.beam([s * (w + 0.1), -0.3, l - (i / 5) * l * 2], [s * (w + 0.16), 1.25, l - (i / 5) * l * 2], 0.18, 0.18, PLANK[1] as Tone, 0.04);
      for (let i = 0; i < 5; i++) bench('cloth').tube(sag([s * (w + 0.16), 1.15, l - (i / 5) * l * 2], [s * (w + 0.16), 1.15, l - ((i + 1) / 5) * l * 2], 0.26, 6), 0.07, 5, ROPE);
      for (const z of [-1, 1]) for (let y = 0; y < 26; y++) bench('metal').ball(s * (w + 0.4), 0.2 + y * 0.62, z * (l - 0.3), [y % 2 ? 0.16 : 0.07, 0.34, y % 2 ? 0.07 : 0.16], IRON, 6, 4);
    }
  });

/** The round house of the doves: one climbs up between its holes and stands on its cap. */
const dovecote: PieceMaker = (solid, k) => {
  const { random } = k;
  const r = solid.halfS;
  const tall = Math.min(solid.top - solid.bottom, -k.below + 0.4);
  return made((bench) => {
    const m = bench('plaster');
    const wall = tones('#f0e2c8', '#e4d2b4');
    const cap = CLAYS[0] as readonly Tone[];
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, r * 1.2], [1.5, r * 1.12], [tall * 0.6, r * 0.96], [tall - 1.4, r * 0.94]], 26, wall[0] as Tone);
    // A cap of tiles in rings, level on top.
    m.lathe([0, 0, 0], [0, 1, 0], [[-1.5, r * 0.9], [-1.36, r + 0.66], [-1.2, r + 0.7], [-1.16, r + 0.42], [-0.86, r + 0.38], [-0.82, r + 0.1], [-0.5, r + 0.04], [-0.46, r - 0.24], [-0.14, r - 0.3], [-0.1, r * 0.72], [0.02, r * 0.68], [0.03, 0.001]], 26, (_t, i) => cap[(i * 5) % 6] as Tone, (_t, a) => 1 + 0.018 * Math.sin(a * 26));
    for (const y of [-2.4, -5.4, -8.4]) {
      m.lathe([0, y - 0.3, 0], [0, 1, 0], [[-0.1, r * 0.9], [-0.08, r + 0.34], [0.12, r + 0.36], [0.14, r * 0.9]], 26, SANDSTONE[2] as Tone);
      for (let i = 0; i < 9; i++) {
        const a = (i / 9) * Math.PI * 2 + y;
        const out: Point = [Math.sin(a), 0, Math.cos(a)];
        const hole = new Wall([out[0] * r * 0.965, y, out[2] * r * 0.965], out);
        const arch = Array.from({ length: 7 }, (_, q): [number, number] => [Math.cos((q / 6) * Math.PI) * 0.3, 0.5 + Math.sin((q / 6) * Math.PI) * 0.3]);
        hole.face(m, [[-0.4, -0.05], [0.4, -0.05], [0.4, 0.55], [0.28, 0.86], [0, 0.96], [-0.28, 0.86], [-0.4, 0.55]], SANDSTONE[3] as Tone, () => 0.9, 0.05);
        const lit = random.next() < 0.4;
        hole.face(lit ? bench('window') : m, [[-0.3, 0], [0.3, 0], ...arch], lit ? tone('#ffb45a') : tone('#241c28'), () => (lit ? 0.8 : 1), 0.08);
      }
    }
  });
};

/** A bell on an iron arm. It swings when a cone has hit it. */
const gong: SwitchMaker = (each, { assets }) => {
  const root = new THREE.Group();
  const side = Math.sign(each.x) || 1;
  root.add(
    made((bench) => {
      const m = bench('metal');
      m.tube([[side * 6.4, 2.6, 0], [0, 2.6, 0], [-side * 0.5, 2.5, 0]], 0.12, 7, IRON);
      m.tube([[side * 6.4, 0.2, 0], [side * 3, 1.6, 0], [side * 0.8, 2.5, 0]], 0.09, 6, IRON);
      for (let i = 0; i < 3; i++) m.tube(Array.from({ length: 11 }, (_, q): Point => { const t = q / 10; const a = t * 5; return [side * (4.8 - i * 1.5) + Math.cos(a) * 0.4 * (1 - t * 0.6), 1.9 + i * 0.16 + Math.sin(a) * 0.4 * (1 - t * 0.6), 0]; }), 0.05, 5, IRON);
      plate(m, [[side * 6.3, -0.4], [side * 6.5, -0.4], [side * 6.5, 3.2], [side * 6.3, 3.2]].map(([x, y]) => [x as number, y as number] as const), 0.3, 0.6, IRON);
    }),
  );
  const swing = new THREE.Group();
  swing.position.y = 2.5;
  const bell = dress(assets.clone('bell'));
  bell.scale.setScalar(0.42);
  bell.position.set(0, -0.36, 0);
  swing.add(bell);
  root.add(swing);
  return {
    root,
    update: (since) => {
      swing.rotation.x = since < 0 ? 0 : 0.75 * Math.sin(since * 7) * Math.exp(-since * 0.8);
    },
  };
};

/** Bed sheets on a line under the roof. In the dark some of them look as if they had eyes. */
const sheets = line('#e8d8b0', 0.09, (bench, x, y, z, i, k) => {
  const m = bench('cloth');
  const [wide, tall] = [2.7, k.random.range(2.9, 3.5)];
  const color = tone(['#fbf6ec', '#f2ecf8', '#f8f0e0'][i % 3] as string);
  const seed = k.random.range(0, 6);
  const at = (u: number, v: number): Point => [x + v * 0.16 * Math.sin(u * 7 + seed), y - v * tall + 0.12 * Math.sin(u * 5 + seed) * v, z - (u - 0.5) * wide * (1 + 0.1 * v)];
  const [cols, rows] = [8, 5];
  for (let c = 0; c < cols; c++) for (let r = 0; r < rows; r++) m.quad([at(c / cols, (r + 1) / rows), at((c + 1) / cols, (r + 1) / rows), at((c + 1) / cols, r / rows), at(c / cols, r / rows)], color, 0.98 - 0.05 * r + 0.07 * Math.sin((c / cols) * 7 + seed));
  if (i % 3 === 1) {
    const dark = tone('#2c2834');
    for (const [u, v, a, b] of [[0.34, 0.3, 0.2, 0.32], [0.64, 0.3, 0.2, 0.32], [0.49, 0.52, 0.17, 0.24]] as const) {
      const p = at(u, v);
      m.ball(p[0], p[1], p[2], [0.07, b, a], dark, 12, 8);
    }
  }
  for (const u of [0.1, 0.5, 0.9]) bench('wood').beam([x, y + 0.14, z - (u - 0.5) * wide], [x, y - 0.18, z - (u - 0.5) * wide], 0.07, 0.1, PLANK[3] as Tone, 0.02);
}, 3.1);

export const ROOF_THINGS: Readonly<Record<string, PieceMaker>> = { sheets, point, hub, quilt, canopy, tiles: looseTiles, ledge, pipe, mast, crow, bridge, dovecote };
export const ROOF_SWITCHES: Readonly<Record<string, SwitchMaker>> = { gong };

/** The nest of the stork on a chimney: sticks in all directions. Its origin is the middle of its rim. */
export const storkNest = (seed = 'nest'): THREE.Group =>
  made((bench) => {
    const random = new Random(seed);
    const wood = bench('wood');
    const twigs = tones('#7a5a40', '#94704e', '#5e4634', '#a8845c');
    for (let i = 0; i < 150; i++) {
      const a = random.range(0, 6.28);
      const y = random.range(-1.2, 0.12);
      const r = 1.9 + (y + 1.2) * 0.5 + random.range(-0.3, 0.24);
      const turn = a + Math.PI / 2 + random.range(-0.5, 0.5);
      const half = random.range(0.6, 1.3);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      const rise = random.range(-0.2, 0.2);
      wood.tube([[x - Math.cos(turn) * half, y - rise, z - Math.sin(turn) * half], [x + Math.cos(a) * 0.12, y, z + Math.sin(a) * 0.12], [x + Math.cos(turn) * half, y + rise, z + Math.sin(turn) * half]], random.range(0.045, 0.09), 4, twigs[i % 4] as Tone);
    }
    wood.lathe([0, -1.3, 0], [0, 1, 0], [[0, 1.6], [0.6, 1.95], [1.2, 2.1], [1.24, 1.9], [0.9, 1.2], [0.8, 0.001]], 18, twigs[2] as Tone);
    for (let i = 0; i < 26; i++) {
      const a = random.range(0, 6.28);
      const r = random.range(0.2, 1.7);
      bench('cloth').tube([[Math.cos(a) * r, -0.34, Math.sin(a) * r], [Math.cos(a + 0.5) * r * 0.8, -0.24, Math.sin(a + 0.5) * r * 0.8]], 0.05, 4, CREAM);
    }
  });
