import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Assets } from '../../assets';
import type { Point, Tone } from '../../mesher';
import { PUMPKINS, pumpkin as pumpkinOf } from '../market';
import type { PieceMaker } from '../pieces';
import type { DangerMaker } from '../things';
import { Bench, BRASS, CREAM, forged, IRON, LEATHER, made, NAVY, PAPER, pillow, PLANK, RED, rod, spoked, WHITE } from './station-kit';

/** Everything that travels: suitcases, parcels, sacks of mail, trolleys, umbrellas; and the giant stamp that waits for them. */

const STRING = new THREE.Color('#e9d9b0');
const STICKERS = ['#d8433a', '#f0b63a', '#3f7fc4', '#4f9a68', '#e88a3a', '#f4efe4'].map((c) => new THREE.Color(c));

/** A suitcase that lies on its side: straps, brass corners, a handle that looks at whoever comes, and stickers of far places. */
export function suitcase(b: Bench, at: Point, size: Point, tone: Tone, random: Random, turn = 0): void {
  const [w, h, l] = size;
  const skin = b.of('claw');
  const brass = b.of('gold');
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const put = (x: number, y: number, z: number): Point => [at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos];
  const dark = new THREE.Color().copy(tone).multiplyScalar(0.55);
  pillow(skin, at, size, Math.min(0.24, h * 0.2), tone, { turn, paint: (x, y, _z, base) => shade.copy(base).multiplyScalar(0.94 + 0.1 * Math.sin(x * 2.1 + y * 3 + w)) });
  // Where the lid begins, and two straps around it.
  pillow(skin, put(0, h * 0.16, 0), [w + 0.05, 0.09, l + 0.05], 0.04, dark, { turn, fine: 1 });
  for (const x of [-0.29, 0.29]) {
    pillow(skin, put(x * w, 0, 0), [w * 0.085, h + 0.07, l + 0.1], 0.05, dark, { turn, fine: 1 });
    pillow(brass, put(x * w, h * 0.02, l / 2 + 0.06), [w * 0.12, h * 0.17, 0.08], 0.03, BRASS[1] as Tone, { turn, fine: 1 });
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) pillow(brass, put((x * (w - 0.26)) / 2, (y * (h - 0.26)) / 2, l / 2 - 0.1), [0.34, 0.34, 0.3], 0.1, BRASS[0] as Tone, { turn, fine: 1 });
  const grip = [-0.42, -0.36, 0, 0.36, 0.42].map((x, i) => put(x, h * 0.05 + [0, 0.02, 0.06, 0.02, 0][i]!, l / 2 + [0.04, 0.24, 0.32, 0.24, 0.04][i]!));
  skin.tube(grip, 0.075, 7, dark);
  for (let i = 0; i < 3; i++) {
    const r = random.range(0.16, 0.27) * Math.min(1, h / 1.2);
    b.of('cloth').lathe(put(random.range(-0.17, 0.17) * w, random.range(-0.3, 0.02) * h, l / 2 + 0.01), [sin, 0, cos], [[0, r], [0.02, r], [0.024, r * 0.62], [0.026, 0.001]], 14, (_t, k) => (k < 2 ? WHITE : (STICKERS[(i + Math.floor(w * 7)) % STICKERS.length] as Tone)));
  }
}
const shade = new THREE.Color();

/** A parcel in brown paper with string and a red seal. */
export function parcelOf(b: Bench, at: Point, size: Point, random: Random, turn = 0, tone: Tone = PAPER[random.int(0, 2)] as Tone): void {
  const [w, h, l] = size;
  pillow(b.of('cloth'), at, size, 0.1, tone, { turn, fine: 1 });
  const bow = b.of('cloth');
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  const put = (x: number, y: number, z: number): Point => [at[0] + x * cos + z * sin, at[1] + y, at[2] - x * sin + z * cos];
  const x = random.range(-0.12, 0.12) * w;
  const z = random.range(-0.12, 0.12) * l;
  pillow(bow, put(x, 0, 0), [0.1, h + 0.05, l + 0.05], 0.03, STRING, { turn, fine: 1 });
  pillow(bow, put(0, 0, z), [w + 0.05, h + 0.05, 0.1], 0.03, STRING, { turn, fine: 1 });
  for (const s of [-1, 1]) bow.tube([put(x, h / 2 + 0.03, z), put(x + s * 0.2, h / 2 + 0.17, z + 0.08), put(x + s * 0.32, h / 2 + 0.03, z + 0.14)], 0.035, 5, STRING);
  if (random.next() < 0.6) pillow(bow, put(-w * 0.2, h * 0.05, l / 2), [w * 0.36, h * 0.3, 0.05], 0.02, WHITE, { turn, fine: 1 });
}

/** A sack of mail, tied up and a little tired. It stands on its bottom at `at`. */
export function mailSack(b: Bench, at: Point, size: number, random: Random): void {
  const cloth = b.of('cloth');
  const tone = random.next() < 0.75 ? new THREE.Color('#cdbfa4').multiplyScalar(random.range(0.88, 1.08)) : new THREE.Color('#5d74a8');
  const lean = [random.range(-0.14, 0.14), random.range(-0.14, 0.14)] as const;
  const seed = random.range(0, 9);
  cloth.lathe(at, [lean[0], 1, lean[1]], ([[0, 0.02], [0.02, 0.62], [0.2, 0.86], [0.75, 0.94], [1.25, 0.8], [1.6, 0.46], [1.74, 0.24], [1.86, 0.3], [2.06, 0.44], [2.02, 0.2]] as const).map(([y, r]) => [y * size, r * size] as const), 16, tone, (t, a) => 1 + (0.07 * Math.sin(a * 5 + seed) + 0.05 * Math.sin(a * 3 - seed)) * (t < 0.6 ? 1 : 1.8));
  b.of('gold').lathe([at[0] + lean[0] * 1.72 * size, at[1] + 1.7 * size, at[2] + lean[1] * 1.72 * size], [lean[0], 1, lean[1]], [[0, 0.27 * size], [0.09 * size, 0.3 * size], [0.14 * size, 0.25 * size]], 12, BRASS[2] as Tone);
}

// ------------------------------------------------------------------------- what she jumps onto

/** One suitcase, or a pile of them, as high as it has to be. The top one lies exactly where she lands. */
const suitcases = (loose: number): PieceMaker => (solid, { random, below }) => {
  const tall = Math.min(solid.top - solid.bottom, -below + 0.1);
  const count = Math.max(1, Math.round(tall / 1.5));
  const each = tall / count;
  return made((b) => {
    for (let i = 0; i < count; i++) {
      const top = i === 0;
      const w = solid.halfX * 2 * (top ? 1 : random.range(0.94, 1.12));
      const l = solid.halfS * 2 * (top ? 1 : random.range(0.94, 1.1));
      suitcase(b, [top ? 0 : random.range(-0.2, 0.2) * loose, -each * (i + 0.5), top ? 0 : random.range(-0.2, 0.2) * loose], [w, each * 0.985, l], LEATHER[random.int(0, LEATHER.length - 1)] as Tone, random, top ? 0 : random.range(-0.16, 0.16) * loose);
    }
  });
};

/** A mountain of luggage: whatever fits together, with a lid of flat suitcases to stand on. */
const mountain: PieceMaker = (solid, { random }) => {
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom;
  return made((b) => {
    // The top is a floor of six flat ones.
    for (let i = 0; i < 2; i++) for (let k = 0; k < 3; k++) suitcase(b, [(i - 0.5) * halfX, -0.6, (k - 1) * ((halfS * 2) / 3)], [halfX * 0.985, 1.2, (halfS * 2) / 3 - 0.04], LEATHER[(i * 3 + k * 2) % LEATHER.length] as Tone, random);
    for (let y = -1.2; y > -tall + 0.4; ) {
      const h = random.range(1.2, 1.9);
      const room = Math.min(h, y + tall);
      for (const [x, z, w, l] of [[-0.52, 0.5, 0.94, 0.94], [0.5, 0.46, 0.92, 0.98], [-0.5, -0.5, 0.98, 0.9], [0.52, -0.52, 0.9, 0.92]] as const) {
        const size: Point = [halfX * w, room * 0.98, halfS * l];
        const at: Point = [x * halfX + random.range(-0.12, 0.12), y - room / 2, z * halfS + random.range(-0.1, 0.1)];
        const kind = random.next();
        if (kind < 0.62) suitcase(b, at, size, LEATHER[random.int(0, LEATHER.length - 1)] as Tone, random, random.range(-0.06, 0.06));
        else parcelOf(b, at, size, random, random.range(-0.06, 0.06));
      }
      y -= room;
    }
  });
};

/** A trolley with brass rails, loaded with parcels up to its edge. */
const mailcart: PieceMaker = (solid, { random }) => {
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom - 0.2;
  const bed = -tall + 1.75;
  return made((b) => {
    trolleyBody(b, halfX, halfS, bed, tall);
    // The load: two layers, level on top.
    const layers = [[bed + 0.12, (bed + 0.12) / 2 + 0.02], [(bed + 0.12) / 2 + 0.02, 0]] as const;
    layers.forEach(([low, high], n) => {
      const across = n === 1 ? 2 : 3;
      for (let i = 0; i < across; i++) {
        for (let k = 0; k < 3; k++) {
          const w = (halfX * 2 - 0.5) / across;
          const l = (halfS * 2 - 0.7) / 3;
          parcelOf(b, [(i - (across - 1) / 2) * w, (low + high) / 2, (k - 1) * l], [w * 0.97, high - low - (n === 1 ? 0 : 0.03), l * 0.97], random, n === 1 ? 0 : random.range(-0.04, 0.04), i === 1 && k === 0 && n === 1 ? new THREE.Color('#b8302c') : undefined);
        }
      }
    });
  });
};

/** Bed, wheels and rails of a trolley; `bed` = height of its boards, `tall` = how far the ground is below 0. */
function trolleyBody(b: Bench, halfX: number, halfS: number, bed: number, tall: number): void {
  const wood = b.of('wood');
  const count = Math.round(halfX * 2.2);
  for (let i = 0; i < count; i++) wood.beam([-halfX + ((i + 0.5) * halfX * 2) / count, bed, halfS], [-halfX + ((i + 0.5) * halfX * 2) / count, bed, -halfS], (halfX * 2) / count - 0.05, 0.2, PLANK[i % 4] as Tone, 0.04, i * 1.3);
  const iron = b.of('metal');
  for (const x of [-1, 1]) iron.beam([x * (halfX - 0.14), bed - 0.24, halfS + 0.05], [x * (halfX - 0.14), bed - 0.24, -halfS - 0.05], 0.24, 0.3, NAVY[1] as Tone);
  const r = Math.min(1, (bed + tall - 0.3) * 0.72);
  for (const x of [-1, 1]) for (const z of [-1, 1]) spoked(b, [x * (halfX - 0.5), -tall + r, z * (halfS - r - 0.1)], r, 0.26, NAVY[2] as Tone, IRON[1] as Tone, 7);
  // Rails of brass at both ends.
  for (const z of [-1, 1]) {
    const high = Math.min(-0.25, bed + 2.4);
    const line: Point[] = [[-halfX + 0.12, bed, z * halfS], [-halfX + 0.12, high - 0.3, z * halfS], [-halfX + 0.42, high, z * halfS], [halfX - 0.42, high, z * halfS], [halfX - 0.12, high - 0.3, z * halfS], [halfX - 0.12, bed, z * halfS]];
    b.of('gold').tube(line, 0.085, 7, BRASS[0] as Tone);
    for (const x of [-0.5, 0, 0.5]) rod(b.of('gold'), [x * halfX, bed, z * halfS], [x * halfX, high, z * halfS], 0.05, BRASS[2] as Tone, 6);
  }
}

/** A table for packing, with a top of boards and parcels below. */
const table: PieceMaker = (solid, { random }) => {
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom - 0.2;
  return made((b) => {
    const wood = b.of('wood');
    const n = Math.round(halfS * 2.4);
    for (let i = 0; i < n; i++) wood.beam([-halfX, -0.12, halfS - ((i + 0.5) * halfS * 2) / n], [halfX, -0.12, halfS - ((i + 0.5) * halfS * 2) / n], (halfS * 2) / n - 0.04, 0.24, PLANK[(i * 3) % 4] as Tone, 0.05, i * 2.1);
    for (const x of [-1, 1]) for (const z of [-1, 1]) b.of('metal').beam([x * (halfX - 0.3), -0.2, z * (halfS - 0.3)], [x * (halfX - 0.3), -tall, z * (halfS - 0.3)], 0.32, 0.32, NAVY[0] as Tone, 0.05);
    wood.beam([-halfX + 0.2, -tall + 0.6, 0], [halfX - 0.2, -tall + 0.6, 0], halfS * 1.8, 0.16, PLANK[2] as Tone, 0.04);
    for (let i = 0; i < 3; i++) parcelOf(b, [(i - 1) * halfX * 0.6, -tall + 1.25, random.range(-0.3, 0.3)], [halfX * 0.5, random.range(0.9, 1.2), halfS * 1.1], random, random.range(-0.1, 0.1));
  });
};

const CLOTHS = [['#d8433a', '#f4efe4'], ['#2f55a8', '#f0b63a'], ['#f0b63a', '#f4efe4'], ['#3f8f74', '#f4efe4'], ['#a03a78', '#f7c8d8']] as const;

/** An umbrella on an iron foot. `userData.opens` is folded until she comes near. */
const umbrella: PieceMaker = (solid, { random, below }) => {
  const r = solid.halfX * 1.1;
  const colors = (CLOTHS[Math.floor(Math.abs(solid.s)) % CLOTHS.length] as readonly string[]).map((c) => new THREE.Color(c));
  const root = made((b) => {
    const iron = b.of('metal');
    rod(iron, [0, 0.1, 0], [0, below + 0.3, 0], 0.09, IRON[1] as Tone, 8);
    iron.lathe([0, below, 0], [0, 1, 0], [[0, 0.95], [0.16, 0.95], [0.28, 0.5], [0.7, 0.2], [0.9, 0.12]], 16, NAVY[1] as Tone);
    // The crook hangs beside the foot.
    b.of('claw').tube([[0, below + 1.2, 0], [0, below + 0.75, 0.05], [0.12, below + 0.5, 0.1], [0.36, below + 0.5, 0.12], [0.46, below + 0.78, 0.12]], 0.13, 8, LEATHER[0] as Tone);
  });
  const opens = made((b) => {
    const cloth = b.of('cloth');
    const n = 8;
    const steps = 5;
    const place = (i: number, t: number, drop: number): Point => {
      const a = (i / n) * Math.PI * 2 + 0.2;
      return [Math.cos(a) * r * t, 0.16 - 0.95 * t ** 2.3 - drop, Math.sin(a) * r * t];
    };
    for (let i = 0; i < n; i++) {
      const tone = colors[i % 2] as Tone;
      for (let k = 0; k < steps; k++) {
        const [a, c] = [k / steps, (k + 1) / steps];
        // The cloth hangs a little between two ribs.
        const mid = (t: number): Point => {
          const [p, q] = [place(i, t, 0), place(i + 1, t, 0)];
          return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 - 0.09 * t, (p[2] + q[2]) / 2];
        };
        cloth.quad([place(i, c, 0), mid(c), mid(a), place(i, a, 0)], tone, [1, 0.94, 0.96, 1]);
        cloth.quad([mid(c), place(i + 1, c, 0), place(i + 1, a, 0), mid(a)], tone, [0.94, 1, 1, 0.96]);
      }
      const rib = Array.from({ length: 6 }, (_, k) => place(i, k / 5, 0.03));
      b.of('metal').tube(rib, 0.03, 5, IRON[0] as Tone);
      b.of('gold').ball(...place(i, 1.01, 0.02), 0.08, BRASS[0] as Tone, 6, 5);
    }
    b.of('gold').lathe([0, 0.12, 0], [0, 1, 0], [[0, 0.16], [0.08, 0.1], [0.34, 0.03], [0.4, 0.001]], 10, BRASS[1] as Tone);
  });
  opens.name = 'opens';
  opens.rotation.y = random.range(0, 0.7);
  root.add(opens);
  root.userData.opens = opens;
  return root;
};

/** A flap of the sorting machine: a steel lid with warning stripes. `userData.leaf` turns around its far edge. */
const flap: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const root = made((b) => {
    const iron = b.of('metal');
    for (const x of [-1, 1]) iron.beam([x * (halfX + 0.28), -0.14, halfS + 0.12], [x * (halfX + 0.28), -0.14, -halfS - 0.12], 0.34, 0.5, NAVY[0] as Tone, 0.06);
    rod(iron, [-halfX - 0.3, -0.2, -halfS], [halfX + 0.3, -0.2, -halfS], 0.14, BRASS[2] as Tone, 9);
  });
  const leaf = made((b) => {
    const plate = b.of('metal');
    pillow(plate, [0, -0.13, halfS], [halfX * 2, 0.24, halfS * 2 - 0.1], 0.06, IRON[2] as Tone, { fine: 1 });
    // Yellow and dark stripes along the edge that opens.
    const n = 9;
    for (let i = 0; i < n; i++) {
      const [a, c] = [-halfX + (i / n) * halfX * 2, -halfX + ((i + 1) / n) * halfX * 2];
      b.of('cloth').quad([[a, 0.005, halfS * 2 - 0.12], [c, 0.005, halfS * 2 - 0.12], [c + 0.3 > halfX ? halfX : c + 0.3, 0.005, halfS * 2 - 0.75], [a + 0.3 > halfX ? halfX : a + 0.3, 0.005, halfS * 2 - 0.75]], i % 2 ? new THREE.Color('#2b2c36') : new THREE.Color('#f0b428'));
    }
    // An envelope is stamped into it, so that it is clear what falls here.
    for (const [x0, z0, x1, z1] of [[-1, 0.62, 1, 0.62], [1, 0.62, 1, 1.5], [1, 1.5, -1, 1.5], [-1, 1.5, -1, 0.62], [-1, 0.62, 0, 1.15], [0, 1.15, 1, 0.62]] as const) rod(b.of('gold'), [x0 * 0.9, 0.01, halfS * z0], [x1 * 0.9, 0.01, halfS * z1], 0.045, BRASS[0] as Tone, 5);
  });
  leaf.position.z = -halfS;
  root.add(leaf);
  root.userData.leaf = leaf;
  return root;
};

const crate: PieceMaker = (solid, { random }) => {
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom - 0.1;
  return made((b) => {
    const wood = b.of('wood');
    pillow(wood, [0, -tall / 2, 0], [halfX * 2 - 0.16, tall - 0.12, halfS * 2 - 0.16], 0.06, PLANK[2] as Tone, { fine: 1 });
    const n = Math.max(3, Math.round(tall / 0.62));
    for (let i = 0; i < n; i++) {
      const y = -tall + ((i + 0.5) * tall) / n;
      for (const z of [-1, 1]) wood.beam([-halfX, y, z * (halfS - 0.05)], [halfX, y, z * (halfS - 0.05)], tall / n - 0.07, 0.14, PLANK[(i + (z > 0 ? 1 : 0)) % 4] as Tone, 0.03, i);
      for (const x of [-1, 1]) wood.beam([x * (halfX - 0.05), y, -halfS], [x * (halfX - 0.05), y, halfS], 0.14, tall / n - 0.07, PLANK[(i + 2) % 4] as Tone, 0.03, i);
    }
    const boards = Math.round(halfS * 2.2);
    for (let i = 0; i < boards; i++) wood.beam([-halfX, -0.07, -halfS + ((i + 0.5) * halfS * 2) / boards], [halfX, -0.07, -halfS + ((i + 0.5) * halfS * 2) / boards], (halfS * 2) / boards - 0.05, 0.14, PLANK[(i * 3 + 1) % 4] as Tone, 0.03, i * 1.7);
    for (const x of [-1, 1]) for (const z of [-1, 1]) wood.beam([x * (halfX - 0.06), 0.01, z * (halfS - 0.06)], [x * (halfX - 0.06), -tall, z * (halfS - 0.06)], 0.36, 0.36, PLANK[1] as Tone, 0.05, random.range(0, 5));
  });
};

/** A pumpkin as large as an armchair. */
const pumpkin: PieceMaker = (solid, { random }) =>
  made((b) => {
    const r = Math.min(solid.halfX, solid.halfS) * 1.08;
    const tall = solid.top - solid.bottom;
    pumpkinOf(b.of('skin'), 0, -tall * 0.5 - 0.06, 0, r, PUMPKINS[random.int(0, 2)] as Tone, (tall * 0.5 + 0.06) / r);
  });

export const LUGGAGE_PIECES: Readonly<Record<string, PieceMaker>> = { suitcase: suitcases(1), wobble: suitcases(1.9), luggage: mountain, mailcart, table, umbrella, flap, crate, pumpkin };

// --------------------------------------------------------------------------------- what bumps

/** A giant rubber stamp under an iron frame. It comes down on everything that lies on the belt. */
const stamper: DangerMaker = (d) => {
  const [, wide, high] = d.size;
  const root = new THREE.Group();
  const frame = made((b) => {
    const iron = b.of('metal');
    for (const x of [-1, 1]) {
      iron.beam([x * (wide + 1.15), -high - 1.6, 0], [x * (wide + 1.15), 6.4, 0], 0.6, 0.8, NAVY[0] as Tone, 0.1);
      b.of('gold').ball(x * (wide + 1.15), 6.7, 0, 0.42, BRASS[0] as Tone, 12, 9);
      iron.beam([x * (wide + 1.15), 4.2, 0], [x * (wide - 0.4), 6.2, 0], 0.24, 0.3, NAVY[2] as Tone);
    }
    iron.beam([-wide - 1.6, 6.2, 0], [wide + 1.6, 6.2, 0], 0.7, 1, NAVY[1] as Tone, 0.1);
    // A round plate with the horn of the post.
    b.of('gold').lathe([0, 6.2, 0.5], [0, 0, 1], [[0, 0.95], [0.12, 0.95], [0.16, 0.8]], 24, BRASS[0] as Tone);
    b.of('claw').lathe([0, 6.2, 0.5], [0, 0, 1], [[0.12, 0.82], [0.15, 0.001]], 24, NAVY[1] as Tone);
  });
  const stamp = made((b) => {
    const wood = b.of('claw');
    const turned = [[0, wide * 0.92], [0.55, wide * 0.92], [0.7, wide * 0.7], [0.95, 0.5], [1.7, 0.34], [2.5, 0.42], [3, 0.66], [3.5, 0.76], [3.9, 0.6], [4.05, 0.001]] as const;
    wood.lathe([0, -high + 0.5, 0], [0, 1, 0], turned, 26, (_t, i) => (i < 3 ? (LEATHER[1] as Tone) : (LEATHER[0] as Tone)));
    b.of('gold').lathe([0, -high + 0.62, 0], [0, 1, 0], [[0, wide * 0.95], [0.22, wide * 0.95]], 26, BRASS[1] as Tone);
    b.of('skin').lathe([0, -high, 0], [0, 1, 0], [[0, 0.001], [0, wide * 0.9], [0.5, wide * 0.96]], 26, RED);
    rod(b.of('metal'), [0, 2.4, 0], [0, 6.6, 0], 0.2, BRASS[2] as Tone, 9);
  });
  root.add(frame, stamp);
  let at = 3;
  return {
    root,
    update: (power, _turn, now, dt) => {
      // It rises before it strikes: there is time to stop.
      const goal = power === 2 ? 0 : power > 0 ? 3 + power * 0.9 : 3;
      at += (goal - at) * (1 - Math.exp(-dt * (power === 2 ? 30 : 6)));
      stamp.position.set(power > 0 && power < 2 ? Math.sin(now * 50) * 0.05 * power : 0, at, 0);
      stamp.scale.y = power === 2 && at < 0.3 ? 0.94 : 1;
    },
  };
};

const box = (make: (b: Bench, size: Point, random: Random) => void, tilt = 0): DangerMaker => (d, { random }) => {
  const [a, w, h] = d.size;
  const root = new THREE.Group();
  const inner = made((b) => make(b, [w * 2, h * 2, a * 2], random));
  inner.rotation.x = tilt;
  root.add(inner);
  return { root };
};

/** A barrel that rolls across the platform. */
const barrel: DangerMaker = (d) => {
  const r = d.size[0];
  const inner = made((b) => {
    const wood = b.of('wood');
    wood.lathe([0, 0, 1.25 * r], [0, 0, -1], [[0, 0.01], [0, r * 0.74], [0.02, r * 0.8], [0.6 * r, r * 0.95], [1.25 * r, r], [1.9 * r, r * 0.95], [2.48 * r, r * 0.8], [2.5 * r, r * 0.74], [2.5 * r, 0.01]], 22, (_t, i) => PLANK[i % 2 ? 0 : 1] as Tone, (_t, a) => 1 + 0.012 * Math.cos(a * 14));
    for (const z of [-0.95, -0.42, 0.42, 0.95]) b.of('metal').lathe([0, 0, z * r + 0.08], [0, 0, -1], [[0, r * (1.035 - 0.17 * z * z)], [0.16, r * (1.035 - 0.17 * z * z)]], 22, IRON[1] as Tone);
    b.of('gold').lathe([0, 0, 1.27 * r], [0, 0, 1], [[0, 0.16], [0.14, 0.13], [0.16, 0.001]], 9, BRASS[0] as Tone);
  });
  const root = new THREE.Group();
  root.add(inner);
  const way = Math.sign(d.run?.x ?? 1);
  return { root, update: (_power, turn) => void (inner.rotation.z = (-turn / r) * way) };
};

/** A little electric cart with a train of luggage behind it. It drives across the way. */
const trolley: DangerMaker = (d, { random }) => {
  const [a, w, h] = d.size;
  const way = Math.sign(d.run?.x ?? 1);
  const inner = made((b) => {
    // Built along X, its front to the right.
    pillow(b.of('claw'), [w * 0.72, -h * 0.35, 0], [w * 0.5, h * 0.9, a * 1.8], 0.25, new THREE.Color('#d9862a'));
    pillow(b.of('claw'), [w * 0.52, h * 0.5, 0], [w * 0.12, h * 1.1, a * 1.7], 0.1, new THREE.Color('#b86a1e'));
    for (const z of [-0.6, 0.6]) b.of('glow').ball(w * 0.99, -h * 0.25, z * a, 0.22, new THREE.Color('#fff0c0'), 9, 7);
    for (const x of [-0.66, 0.02]) {
      b.of('wood').beam([(x - 0.3) * w, -h * 0.5, 0], [(x + 0.3) * w, -h * 0.5, 0], 0.24, a * 1.9, PLANK[1] as Tone);
      suitcase(b, [x * w, h * 0.02, 0], [w * 0.5, h * 0.8, a * 1.6], LEATHER[random.int(0, 5)] as Tone, random);
      mailSack(b, [(x - 0.06) * w, h * 0.36, random.range(-0.3, 0.3)], 0.72, random);
    }
    for (const x of [-0.86, -0.46, -0.16, 0.22, 0.58, 0.88]) for (const z of [-1, 1]) b.of('metal').lathe([x * w, -h + 0.42, z * (a * 0.8)], [0, 0, 1], [[-0.12, 0.01], [-0.12, 0.42], [0.12, 0.42], [0.12, 0.01]], 14, IRON[1] as Tone);
  });
  inner.rotation.y = way > 0 ? 0 : Math.PI;
  const root = new THREE.Group();
  root.add(inner);
  return { root, update: (_p, _t, now) => void (inner.position.y = 0.03 * Math.sin(now * 23)) };
};

export const LUGGAGE_DANGERS: Readonly<Record<string, DangerMaker>> = {
  stamper,
  parcel: box((b, size, random) => parcelOf(b, [0, 0, 0], size, random)),
  case: box((b, size, random) => suitcase(b, [0, 0, 0], size, LEATHER[random.int(0, LEATHER.length - 1)] as Tone, random), 0.455),
  barrel,
  trolley,
};

// ----------------------------------------------------------------------------- what stands around

/** Heaps for the edges of the platforms: 0 suitcases, 1 parcels, 2 sacks, 3 a trolley with sacks, 4 a hat box on trunks. */
export const HEAPS = 5;
export function luggageHeap(assets: Assets, kind: number, random: Random): string {
  return forged(assets, `station_heap_${kind}`, (b) => {
    if (kind === 0) {
      suitcase(b, [0, 0.9, 0], [3.4, 1.8, 1.5], LEATHER[0] as Tone, random, 0.1);
      suitcase(b, [0.3, 2.35, 0], [2.6, 1.1, 1.4], LEATHER[4] as Tone, random, -0.15);
      suitcase(b, [-2.3, 0.62, 0.5], [1.6, 1.24, 2.2], LEATHER[3] as Tone, random, 0.4);
      b.of('claw').lathe([0.4, 2.9, 0], [0, 1, 0], [[0, 0.72], [0.62, 0.72], [0.62, 0.8], [0.86, 0.8], [0.9, 0.001]], 18, (_t, i) => (i < 2 ? (CREAM[0] as Tone) : RED));
    } else if (kind === 1) {
      for (const [x, y, z, w, h, l, turn] of [[-1.1, 0.75, 0, 2, 1.5, 1.8, 0.1], [1.1, 0.6, 0.2, 1.9, 1.2, 2, -0.2], [0, 1.95, 0, 1.7, 0.9, 1.5, 0.3], [-2.5, 0.5, 0.7, 1.2, 1, 1.2, 0.5], [0.9, 1.7, 0.2, 1, 1, 1, 0.1]] as const) parcelOf(b, [x, y, z], [w, h, l], random, turn, x === 0 ? new THREE.Color('#b8302c') : undefined);
    } else if (kind === 2) {
      for (const [x, y, z, s] of [[-1.2, 0, 0.2, 1.05], [0.5, 0, -0.2, 1.2], [1.9, 0, 0.6, 0.95], [-0.3, 0, 1.2, 0.85], [0.3, 1.5, 0.2, 0.9]] as const) mailSack(b, [x, y, z], s, random);
    } else if (kind === 3) {
      trolleyBody(b, 1.7, 3, 1.5, 0.05);
      for (const [x, z, s] of [[-0.7, -1.7, 0.95], [0.7, -1.5, 1.05], [-0.6, 0.1, 1.1], [0.75, 0.3, 0.95], [-0.7, 1.8, 0.9], [0.65, 1.9, 1]] as const) mailSack(b, [x, 1.6, z], s, random);
    } else {
      suitcase(b, [0, 0.75, 0], [2.8, 1.5, 1.8], LEATHER[5] as Tone, random, -0.08);
      suitcase(b, [-0.2, 1.95, 0], [2.2, 0.9, 1.6], LEATHER[1] as Tone, random, 0.2);
      suitcase(b, [2.1, 0.9, 0.2], [1.1, 1.8, 1.9], LEATHER[2] as Tone, random, -0.2);
      parcelOf(b, [-0.1, 2.75, 0], [1.3, 0.7, 1.1], random, 0.4);
    }
  });
}
