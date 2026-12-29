import * as THREE from 'three';

import type { Solid } from '../../../round/land';
import { type Point, type Tone, tones } from '../../mesher';
import { pumpkin as pumpkinOf, PUMPKINS } from '../market';
import type { PieceMaker } from '../pieces';
import { coal } from './station-iron';
import { type Bench, BRASS, COAL, IRON, made, NAVY, pane, pillow, PLANK, RED, ring, rod, spoked } from './station-kit';
import { boiler, cabin, chimney, coach, drive, EXPRESS, FOREST, headlamp, hull, LOCAL, loft, MAIL, nose, SOOT } from './station-trains';

/** Everything on wheels that she runs over: the museum coach, flat wagons, the sleeping engine, and the mail train from its last wagon to its front. */

const HAY = tones('#d9b25a', '#c99a42', '#e8c878');
const SIDES = tones('#a4533a', '#8f4632', '#b86247');
const WHEEL = new THREE.Color('#b8322e');
const WARM = new THREE.Color('#ffbe62');

/** Something whose rails lie `deep` below its upper side. */
function lowered(deep: number, build: (b: Bench) => void): THREE.Group {
  const root = made(build);
  for (const part of root.children) part.position.y -= deep;
  return root;
}
const deepOf = (solid: Solid, below: number): number => Math.max(-below, solid.top - solid.bottom);

/** Boards across a wagon. */
function floor(b: Bench, halfX: number, halfS: number, wide = 0.8, thick = 0.24): void {
  const count = Math.max(2, Math.round((halfS * 2) / wide));
  for (let i = 0; i < count; i++) pillow(b.of('wood'), [0, -thick / 2, -halfS + ((i + 0.5) * halfS * 2) / count], [halfX * 2, thick, (halfS * 2) / count - 0.04], 0.04, PLANK[(i * 3) % 4] as Tone, { fine: 1 });
}

/** Pairs of wheels; the rails are at `y`. */
function axles(b: Bench, zs: readonly number[], y: number, r = 0.95, tone: Tone = WHEEL): void {
  for (const z of zs) {
    for (const x of [-2.1, 2.1]) spoked(b, [x, y + r, z], r, 0.34, tone, IRON[2] as Tone, 7);
    rod(b.of('metal'), [-2.1, y + r, z], [2.1, y + r, z], 0.14, IRON[1] as Tone);
  }
}

/** Coach of the first railway of the country, which was drawn by horses: wood, black and yellow, with room on its roof. */
const horsecar: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const deep = solid.top - solid.bottom;
  return made((b) => {
    const wood = b.of('wood');
    const yellow = tones('#d9a23a', '#c28a2a');
    floor(b, halfX, halfS, 0.8, 0.18);
    pillow(wood, [0, -0.36, 0], [halfX * 1.94, 0.36, halfS * 1.97], 0.12, tones('#5a3522')[0] as Tone);
    // Three compartments with bulging sides, like three stage coaches in a row.
    for (const z of [-halfS * 0.64, 0, halfS * 0.64]) {
      const row = (dz: number, w: number, h: number): { z: number; y: number; w: number; h: number } => ({ z: z + halfS * dz, y: -deep * 0.44, w: halfX * w, h: deep * h });
      hull(b.of('metal'), [row(0.33, 0.8, 0.32), row(0.2, 0.94, 0.36), row(-0.2, 0.94, 0.36), row(-0.33, 0.8, 0.32)], 4, yellow[z === 0 ? 1 : 0] as Tone);
      for (const side of [-1, 1]) {
        const x = side * halfX * 0.955;
        const [low, high] = [-deep * 0.44, -deep * 0.2];
        b.of('window').quad(side > 0 ? [[x, low, z + 0.8], [x, low, z - 0.8], [x, high, z - 0.8], [x, high, z + 0.8]] : [[x, low, z - 0.8], [x, low, z + 0.8], [x, high, z + 0.8], [x, high, z - 0.8]], WARM);
        for (const y of [-0.46, -0.18]) wood.beam([x, deep * y, z + 0.95], [x, deep * y, z - 0.95], 0.2, 0.2, SOOT[0] as Tone);
        for (const e of [-0.88, 0, 0.88]) wood.beam([x, -deep * 0.45, z + e], [x, -deep * 0.19, z + e], 0.13, 0.16, SOOT[0] as Tone);
        b.of('gold').lathe([x, -deep * 0.62, z], [side, 0, 0], [[0, 0.42], [0.08, 0.36], [0.1, 0.01]], 14, BRASS[1] as Tone);
      }
    }
    pillow(b.of('metal'), [0, -deep * 0.84, 0], [halfX * 1.3, 0.34, halfS * 1.95], 0.08, SOOT[0] as Tone, { fine: 1 });
    axles(b, [-halfS * 0.6, halfS * 0.6], -deep, 0.95, yellow[0] as Tone);
    // The shaft for the horse, and a lantern.
    for (const x of [-0.8, 0.8]) rod(wood, [x, -deep * 0.8, -halfS], [x * 1.3, -deep * 0.86, -halfS - 3.4], 0.1, PLANK[0] as Tone);
    b.of('glow').lathe([-halfX + 0.3, -1.4, halfS + 0.1], [0, 1, 0], [[0, 0.18], [0.5, 0.26]], 6, WARM);
    b.of('gold').lathe([-halfX + 0.3, -0.9, halfS + 0.1], [0, 1, 0], [[0, 0.34], [0.26, 0.05]], 6, BRASS[0] as Tone);
  });
};

/** A flat wagon that is being shunted. */
const flatcar: PieceMaker = (solid) => {
  const { halfX, halfS, top } = solid;
  return made((b) => {
    floor(b, halfX, halfS);
    for (const side of [-1, 1]) {
      pillow(b.of('metal'), [side * (halfX - 0.1), -0.42, 0], [0.26, 0.6, halfS * 2], 0.06, SOOT[0] as Tone, { fine: 1 });
      for (let z = -halfS + 1; z < halfS; z += 1.5) b.of('gold').ball(side * (halfX + 0.04), -0.4, z, 0.1, BRASS[2] as Tone, 7, 5);
      for (const x of [-1.7, 1.7]) b.of('metal').lathe([x, -0.5, side * halfS], [0, 0, side], [[0, 0.2], [0.8, 0.2], [0.8, 0.5], [0.92, 0.46], [0.96, 0.01]], 12, IRON[1] as Tone);
    }
    axles(b, [-halfS * 0.55, halfS * 0.55], -top + 0.07, Math.min(0.95, (top - 0.4) / 2));
  });
};

/** Between two wagons: a plate, two pairs of buffers and a chain. */
const coupling: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    const m = b.of('metal');
    pillow(m, [0, -0.12, 0], [halfX * 2, 0.24, halfS * 2], 0.06, IRON[2] as Tone, { fine: 1 });
    for (let x = -halfX + 0.5; x < halfX; x += 0.8) for (let z = -halfS + 0.4; z < halfS; z += 0.7) m.ball(x, 0, z, [0.16, 0.045, 0.1], IRON[0] as Tone, 6, 4);
    for (const x of [-2.4, 2.4]) {
      rod(m, [x, -0.85, halfS], [x, -0.85, -halfS], 0.2, IRON[1] as Tone, 9);
      for (const z of [0.16, -0.16]) m.lathe([x, -0.85, z], [0, 0, Math.sign(z)], [[-0.12, 0.66], [0.02, 0.62]], 16, NAVY[2] as Tone);
    }
    for (let i = -3; i <= 3; i++) {
      const low = -0.9 - Math.cos(i * 0.44) * 0.5;
      m.tube(ring(10, (a) => (i % 2 ? [Math.cos(a) * 0.2, low, i * 0.42 + Math.sin(a) * 0.3] : [0, low + Math.cos(a) * 0.2, i * 0.42 + Math.sin(a) * 0.3])), 0.07, 6, IRON[0] as Tone, { closed: true });
    }
  });
};

/** A windowed box on the roof of a coach: light comes up from below. */
const skylight: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    const m = b.of('metal');
    const outline = ([[-halfX - 0.1, -0.5], [-halfX - 0.06, -0.22], [-halfX + 0.4, -0.05], [0, 0], [halfX - 0.4, -0.05], [halfX + 0.06, -0.22], [halfX + 0.1, -0.5]] as const).map(([x, y]) => [x, y] as const);
    loft(m, outline, halfS, -halfS, MAIL.roof[0] as Tone, 1.05);
    for (const z of [halfS - 0.3, 0, -halfS + 0.3]) loft(b.of('gold'), outline.map(([x, y]) => [x * 1.012, y + 0.04] as const), z + 0.12, z - 0.12, BRASS[0] as Tone);
    pillow(m, [0, -1.05, 0], [halfX * 1.9, 1.2, halfS * 1.96], 0.08, NAVY[0] as Tone, { fine: 1 });
    const light = pane(WARM, 1.1);
    const glass = b.of('window');
    for (const side of [-1, 1]) {
      const x = side * halfX * 0.965;
      for (let z = halfS - 0.9; z > -halfS + 0.6; z -= 1.5) {
        glass.quad(side > 0 ? [[x, -1.3, z + 0.5], [x, -1.3, z - 0.5], [x, -0.62, z - 0.5], [x, -0.62, z + 0.5]] : [[x, -1.3, z - 0.5], [x, -1.3, z + 0.5], [x, -0.62, z + 0.5], [x, -0.62, z - 0.5]], light);
        b.of('gold').beam([x, -1.4, z + 0.72], [x, -0.5, z + 0.72], 0.1, 0.12, BRASS[2] as Tone, 0.02);
      }
      const z = side * halfS * 0.99;
      for (const at of [-1.4, 0, 1.4]) glass.quad([[at - 0.5 * side, -1.3, z], [at + 0.5 * side, -1.3, z], [at + 0.5 * side, -0.62, z], [at - 0.5 * side, -0.62, z]], light);
    }
  });
};

/** A barrel on wheels, as long as a house: staves, hoops of brass and a tap. */
const tank: PieceMaker = (solid) => {
  const { halfS } = solid;
  const deep = solid.top - solid.bottom + 0.8;
  const [w, h] = [3.5, 3.05];
  return made((b) => {
    const wood = b.of('wood');
    const n = 34;
    const rows = [1, 0.96, 0.5, 0, -0.5, -0.96, -1];
    const at = (a: number, t: number): Point => {
      const belly = 1 - 0.07 * t * t;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 / (Math.abs(c) ** 2.5 + Math.abs(s) ** 2.5) ** 0.4;
      return [c * k * w * belly, -h + s * k * h * belly, t * halfS];
    };
    for (let i = 0; i < n; i++) {
      const [a0, a1] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      for (let j = 0; j < rows.length - 1; j++) wood.quad([at(a1, rows[j] as number), at(a0, rows[j] as number), at(a0, rows[j + 1] as number), at(a1, rows[j + 1] as number)], PLANK[(i * 3) % 4] as Tone, 0.82 + 0.2 * Math.max(0, Math.sin(a0)), [i * 1.3, j * 4]);
    }
    for (const t of [-0.97, -0.72, -0.42, 0.42, 0.72, 0.97]) {
      const k = 1 - 0.07 * t * t;
      const hoop = (dz: number, out: number): { z: number; y: number; w: number; h: number } => ({ z: t * halfS + dz, y: -h, w: w * k + out, h: h * k + out });
      hull(b.of('gold'), [hoop(0.24, 0.01), hoop(0.19, 0.06), hoop(-0.19, 0.06), hoop(-0.24, 0.01)], 2.5, BRASS[0] as Tone);
    }
    for (const side of [1, -1]) {
      const z = side * halfS * 0.985;
      const [near, far] = [{ z, y: -h, w: 0.02, h: 0.02 }, { z: z - 0.01, y: -h, w: w * 0.92, h: h * 0.92 }];
      hull(wood, side > 0 ? [near, far] : [{ ...far, z }, { ...near, z: z - 0.01 }], 2.5, PLANK[2] as Tone);
    }
    // The bung is a lid of brass, low enough to run over it.
    b.of('gold').lathe([0, -0.06, 0], [0, 1, 0], [[0, 1.3], [0.1, 1.2], [0.14, 0.01]], 20, BRASS[1] as Tone);
    b.of('gold').tube([[0, -h - 1.5, halfS], [0, -h - 1.5, halfS + 0.7], [0, -h - 2.1, halfS + 0.75]], 0.24, 8, BRASS[1] as Tone);
    pillow(b.of('metal'), [0, -deep + 2, 0], [6.4, 0.6, halfS * 2 + 0.6], 0.1, SOOT[0] as Tone, { fine: 1 });
    for (let z = -halfS + 2; z < halfS; z += 5.2) pillow(wood, [0, -deep + 2.7, z], [6.2, 1.4, 1], 0.12, tones('#5a3522')[0] as Tone, { fine: 1 });
    axles(b, [-halfS + 4, -halfS + 6.6, halfS - 6.6, halfS - 4], -deep);
  });
};

/** A hen that sits in the straw. It looks to +Z. */
export function hen(b: Bench, [x, y, z]: Point, turn: number, tone: Tone): void {
  const m = b.of('skin');
  const at = (u: number, v: number, w: number): Point => [x + u * Math.cos(turn) + w * Math.sin(turn), y + v, z - u * Math.sin(turn) + w * Math.cos(turn)];
  const ball = (u: number, v: number, w: number, r: Point, c: Tone): void => m.ball(...at(u, v, w), r, c, 12, 9);
  ball(0, 0.42, 0, [0.46, 0.42, 0.46], tone);
  ball(0, 0.62, -0.42, [0.24, 0.32, 0.24], tone);
  ball(0, 0.86, 0.34, [0.23, 0.3, 0.23], tone);
  ball(0, 1.12, 0.42, [0.19, 0.19, 0.19], tone);
  for (const u of [-0.07, 0, 0.07]) ball(0, 1.32, 0.42 + u, [0.055, 0.1, 0.055], RED);
  m.lathe(at(0, 1.1, 0.58), [Math.sin(turn), -0.2, Math.cos(turn)], [[0, 0.07], [0.17, 0.005]], 7, tones('#f0a030')[0] as Tone);
  for (const u of [-0.12, 0.12]) ball(u, 1.17, 0.54, [0.035, 0.035, 0.035], COAL[2] as Tone);
  for (const u of [-0.4, 0.4]) ball(u, 0.46, -0.02, [0.12, 0.26, 0.36], new THREE.Color().copy(tone).multiplyScalar(0.82));
}

/** An open wagon full of straw, with pumpkins, hens in baskets, and room for a cat. */
const openwagon: PieceMaker = (solid, { random }) => {
  const { halfX, halfS } = solid;
  const deep = 3.4;
  return made((b) => {
    const wood = b.of('wood');
    floor(b, halfX, halfS, 0.9);
    // Straw on the floor, thicker at the walls.
    for (let i = 0; i < 90; i++) {
      const [x, z] = [random.range(-1, 1) * (halfX - 0.7), random.range(-1, 1) * (halfS - 0.6)];
      b.of('litter').ball(x, 0.02, z, [random.range(0.6, 1.3), 0.06 + 0.34 * (Math.abs(x) / halfX) ** 6, random.range(0.6, 1.3)], HAY[i % 3] as Tone, 9, 5);
    }
    for (const side of [-1, 1]) {
      const x = side * (halfX - 0.02);
      for (let k = 0; k < 4; k++) {
        pillow(wood, [x, 0.35 + k * 0.72, 0], [0.22, 0.68, halfS * 2], 0.05, SIDES[k % 3] as Tone, { fine: 1 });
        pillow(wood, [0, 0.35 + k * 0.72, side * (halfS - 0.1)], [halfX * 2, 0.68, 0.22], 0.05, SIDES[k % 3] as Tone, { fine: 1 });
      }
      for (let z = -halfS + 0.4; z <= halfS; z += 3.9) pillow(b.of('metal'), [x + side * 0.16, 1.2, z], [0.2, 3.1, 0.34], 0.05, SOOT[1] as Tone, { fine: 1 });
      pillow(b.of('gold'), [x, 2.92, 0], [0.34, 0.12, halfS * 2], 0.04, BRASS[2] as Tone, { fine: 1 });
      // Along the walls: pumpkins, and baskets with hens.
      for (let i = 0; i < 9; i++) {
        const z = halfS - 2.4 - i * 3.6 + random.range(-0.5, 0.5);
        const px = side * (halfX - 1);
        const what = (i + (side > 0 ? 1 : 0)) % 3;
        if (what === 0) {
          const r = random.range(0.55, 0.8);
          pumpkinOf(b.of('skin'), px, r * 0.7, z, r, PUMPKINS[random.int(0, 3)] as Tone);
          pumpkinOf(b.of('skin'), px - side * 0.2, r * 0.4, z + 1.05, r * 0.6, PUMPKINS[random.int(0, 4)] as Tone);
        } else if (what === 1) {
          wood.lathe([px, 0, z], [0, 1, 0], [[0, 0.62], [0.1, 0.78], [0.62, 0.92], [0.7, 0.98], [0.66, 0.84], [0.3, 0.7]], 14, PLANK[3] as Tone);
          hen(b, [px, 0.34, z], side > 0 ? -1.2 : 1.2, tones('#f4ead8', '#c0683a', '#5a4038')[(i + 1) % 3] as Tone);
        }
      }
    }
    pillow(b.of('metal'), [0, -0.5, 0], [halfX * 1.9, 0.6, halfS * 2], 0.1, SOOT[0] as Tone, { fine: 1 });
    axles(b, [-halfS + 4, -halfS + 6.6, halfS - 6.6, halfS - 4], -deep);
  });
};

/** Bales of hay. */
const hay: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  const h = solid.top - solid.bottom;
  return made((b) => {
    for (const [i, x] of [-0.5, 0.5].entries()) {
      pillow(b.of('litter'), [x * halfX, -h / 2, 0], [halfX - 0.04, h, halfS * 2], 0.22, HAY[i] as Tone, { fine: 2 });
      for (const z of [-0.5, 0.5]) pillow(b.of('cloth'), [x * halfX, -h / 2, z * halfS], [halfX, h + 0.05, 0.1], 0.03, SIDES[1] as Tone, { fine: 1 });
    }
    for (let i = 0; i < 26; i++) {
      const [u, v] = [((i * 0.618) % 1) * 2 - 1, ((i * 0.755) % 1) * 2 - 1];
      b.of('cloth').tube([[u * halfX, -0.02, v * halfS], [u * halfX + 0.2 * Math.sin(i), 0.14, v * halfS + 0.24 * Math.cos(i)]], 0.02, 4, HAY[2] as Tone);
    }
  });
};

/** Height of the roofs above the rails. */
const TALL = 9.2;
/** A coach for people that sways on the rails. */
const swaying: PieceMaker = (solid) => lowered(TALL, (b) => coach(b, { long: solid.halfS * 2, livery: solid.id % 2 ? EXPRESS : LOCAL, kind: 'people' }));
/** A coach of the mail train that lies along the way: its roof is what she runs on. */
export const mailcoach = (long: number, last = false): THREE.Group => lowered(TALL, (b) => coach(b, { long, livery: MAIL, last }));

/** The tender of the mail train: a box of coal behind the engine, with a ladder at its back. */
const mailtender: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    const m = b.of('metal');
    pillow(m, [0, -3, 0], [halfX * 2, 5.7, halfS * 2], 0.16, NAVY[0] as Tone);
    for (const side of [-1, 1]) {
      for (const y of [-0.8, -5]) pillow(b.of('gold'), [side * (halfX + 0.01), y, 0], [0.08, 0.12, halfS * 1.94], 0.03, BRASS[0] as Tone, { fine: 1 });
      pillow(m, [side * (halfX - 0.16), 0.1, 0], [0.4, 0.4, halfS * 2], 0.12, NAVY[2] as Tone, { fine: 1 });
      for (let z = -halfS + 1; z < halfS; z += 1.5) b.of('gold').ball(side * (halfX + 0.03), -0.35, z, 0.1, BRASS[2] as Tone, 7, 5);
      rod(m, [side * (halfX - 0.5), -5.7, halfS + 0.14], [side * (halfX - 0.5), 0.1, halfS + 0.14], 0.12, BRASS[2] as Tone, 7);
    }
    coal(b, halfX - 0.4, halfS - 0.2, 0.06, 190, 1.25);
    // Rungs over the whole back wall.
    for (let y = -5.4, i = 0; y < -0.1; y += 0.66, i++) rod(b.of('gold'), [-halfX + 0.5, y, halfS + 0.14], [halfX - 0.5, y, halfS + 0.14], 0.1, BRASS[i % 2] as Tone, 7);
    pillow(m, [0, -5.9, 0], [halfX * 1.9, 0.6, halfS * 2], 0.1, SOOT[0] as Tone, { fine: 1 });
    axles(b, [-halfS + 4, -halfS + 6.8, halfS - 6.8, halfS - 4], -8);
  });
};

/** A heap of coal with a level top. */
const heapOfCoal: PieceMaker = (solid) => {
  const { halfX, halfS } = solid;
  return made((b) => {
    coal(b, halfX, halfS, 0.04, 44, 1.3);
    const m = b.of('claw');
    for (let i = 0; i < 90; i++) {
      const a = i * 2.39996;
      const down = (i % 5) / 5;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const k = 1 / Math.max(Math.abs(c), Math.abs(s)) ** 0.8;
      const r = 0.34 + 0.16 * Math.sin(i * 3.7);
      pillow(m, [c * k * (halfX - 0.2 + down * 1.5), -0.3 - down * 2.6, s * k * (halfS - 0.2 + down * 1.1)], [r * 2, r * 1.7, r * 1.9], r * 0.3, COAL[i % 3] as Tone, { turn: i, tilt: i * 0.7, fine: 1 });
    }
    m.lathe([0, -3, 0], [0, 1, 0], [[0, halfX * 1.5], [2.7, halfX * 0.95]], 12, COAL[2] as Tone);
  });
};

/** Cab, boiler, domes and front of the engine that pulls the mail train. */
const mailcab: PieceMaker = ({ halfX, halfS }) =>
  lowered(10.4, (b) => {
    cabin(b, { z0: halfS - 0.5, z1: -halfS + 0.4, half: halfX, top: 10.4, floor: 2.6, body: NAVY });
    pillow(b.of('metal'), [0, 2.2, 0], [halfX * 1.8, 0.7, halfS * 2], 0.1, SOOT[0] as Tone, { fine: 1 });
    // A whistle of brass at the edge of the roof.
    b.of('gold').lathe([2.9, 10, -halfS + 1], [0, 1, 0], [[0, 0.2], [0.5, 0.18], [0.55, 0.3], [1.3, 0.3], [1.4, 0.1], [1.7, 0.01]], 12, BRASS[1] as Tone);
  });

const RING = [[0.2, 0.01], [0.16, 0.06], [-0.16, 0.06], [-0.2, 0.01]] as const;
const mailboiler: PieceMaker = ({ halfS }) =>
  lowered(8, (b) => {
    const [y, w, h] = [5, 3.3, 3];
    hull(b.of('metal'), [{ z: halfS + 0.5, y, w, h }, { z: -halfS - 0.3, y, w, h }], 2.7, NAVY[0] as Tone);
    for (let z = halfS - 1; z > -halfS; z -= 5) hull(b.of('gold'), RING.map(([dz, out]) => ({ z: z + dz, y, w: w + out, h: h + out })), 2.7, BRASS[0] as Tone);
    for (const side of [-1, 1]) {
      rod(b.of('gold'), [side * 3.42, 6.6, halfS], [side * 3.42, 6.6, -halfS], 0.11, BRASS[1] as Tone, 7);
      for (let z = halfS - 2; z > -halfS; z -= 4) rod(b.of('gold'), [side * 3, 6.6, z], [side * 3.42, 6.6, z], 0.08, BRASS[2] as Tone, 5);
      pillow(b.of('metal'), [side * 3.7, 3, 0], [1.6, 0.24, halfS * 2], 0.05, SOOT[1] as Tone, { fine: 1 });
    }
    drive(b, [11, 6.6, 2.2], 2, [-6, -9.4], 2.2);
  });

const steamdome: PieceMaker = ({ halfX }) => {
  const r = halfX * 1.12;
  return made((b) => {
    b.of('gold').lathe([0, -1.5, 0], [0, 1, 0], [[-0.4, r * 1.3], [0, r * 1.12], [0.16, r], [1, r * 0.99], [1.32, r * 0.93], [1.5, r * 0.8], [1.5, 0.01]], 26, BRASS[0] as Tone);
    b.of('metal').lathe([0, 0, 0], [0, 1, 0], [[-0.02, r * 0.62], [0.05, r * 0.58], [0.05, 0.01]], 20, NAVY[2] as Tone);
  });
};

/** Places of the two chimneys at the front of the engine, from the middle of its last piece: x, height above it, z. */
export const CHIMNEYS = { x: 3.1, y: 3.8, z: 7.5 };

const mailfront: PieceMaker = ({ halfS, halfX }) =>
  lowered(8, (b) => {
    const m = b.of('metal');
    const [y, w, h] = [5, 3.5, 3];
    const front = -4;
    hull(m, [{ z: halfS + 0.2, y, w, h }, { z: front, y, w, h }, { z: front - 0.3, y, w: w * 0.92, h: h * 0.92 }], 2.7, SOOT[0] as Tone);
    for (const z of [halfS - 0.4, front + 0.3]) hull(b.of('gold'), RING.map(([dz, out]) => ({ z: z + dz * 1.5, y, w: w + out, h: h + out })), 2.7, BRASS[0] as Tone);
    for (const side of [-1, 1]) chimney(b, [side * CHIMNEYS.x, 7.2, CHIMNEYS.z], 0.95, 4.6);
    // The balcony at the very front, with a railing of brass and big lamps.
    const long = halfS + front + 0.4;
    for (let i = 0; i < 11; i++) pillow(b.of('wood'), [0, 7.88, front + 0.4 - ((i + 0.5) * long) / 11], [halfX * 2, 0.24, long / 11 - 0.04], 0.04, PLANK[(i * 3) % 4] as Tone, { fine: 1 });
    pillow(m, [0, 7.5, (front - halfS) / 2], [halfX * 1.96, 0.5, halfS + front], 0.1, NAVY[0] as Tone, { fine: 1 });
    const rim: Point[] = [[-halfX, 9, front - 0.6], [-halfX, 9, -halfS + 0.6], [-halfX + 0.8, 9, -halfS], [halfX - 0.8, 9, -halfS], [halfX, 9, -halfS + 0.6], [halfX, 9, front - 0.6]];
    b.of('gold').tube(rim, 0.12, 8, BRASS[1] as Tone);
    b.of('gold').tube(rim.map(([x, ry, z]): Point => [x, ry - 0.5, z]), 0.07, 6, BRASS[0] as Tone);
    for (const [x, , z] of rim) rod(b.of('gold'), [x, 7.9, z], [x, 9, z], 0.09, BRASS[2] as Tone, 6);
    for (let i = 1; i < 6; i++) {
      const x = -halfX + 0.8 + (i * (halfX * 2 - 1.6)) / 6;
      rod(b.of('gold'), [x, 7.9, -halfS], [x, 9, -halfS], 0.06, BRASS[2] as Tone, 6);
    }
    for (const side of [-1, 1]) for (const z of [front - 1, -halfS + 1.4]) m.beam([side * halfX * 0.8, 1.8, z + 2], [side * halfX * 0.9, 7.3, z], 0.3, 0.3, NAVY[1] as Tone);
    pillow(m, [0, 2, -4], [5.6, 1, halfS * 1.4], 0.12, SOOT[1] as Tone, { fine: 1 });
    nose(b, -halfS + 1.2, 3.6, 2.2);
    headlamp(b, [0, 6.5, -halfS + 0.6], 0.8);
    drive(b, [8.6, 4.2], 2, [-2, -5.4], 2.2);
  });

/** The engine that sleeps in the shed: three pieces and its chimney. */
const tender: PieceMaker = (solid, { below }) => {
  const { halfX, halfS } = solid;
  const deep = deepOf(solid, below);
  return made((b) => {
    pillow(b.of('metal'), [0, -deep / 2 - 0.35, 0], [halfX * 2, deep - 1.3, halfS * 2], 0.14, FOREST[0] as Tone);
    for (const side of [-1, 1]) for (const y of [-0.7, -deep + 1.4]) pillow(b.of('gold'), [side * halfX, y, 0], [0.08, 0.1, halfS * 1.9], 0.03, BRASS[0] as Tone, { fine: 1 });
    coal(b, halfX - 0.16, halfS - 0.16, 0.02, 80, 1.1);
    axles(b, [-2.6, 0, 2.6], -deep, 0.9);
  });
};
const cab: PieceMaker = (solid, { below }) => {
  const deep = deepOf(solid, below);
  return lowered(deep, (b) => cabin(b, { z0: solid.halfS - 0.5, z1: -solid.halfS + 0.3, half: solid.halfX, top: deep, floor: 1.8, body: FOREST }));
};
const sleeping: PieceMaker = (solid, { below }) => {
  const deep = deepOf(solid, below);
  const { halfS } = solid;
  return lowered(deep, (b) => {
    const h = 1.95;
    boiler(b, { from: halfS + 0.3, to: -halfS + 0.2, y: deep - h, w: 2.9, h, body: FOREST });
    for (const side of [-1, 1]) {
      pillow(b.of('metal'), [side * 2.9, 2.1, 0], [1.4, 0.2, halfS * 1.9], 0.05, SOOT[1] as Tone, { fine: 1 });
      rod(b.of('gold'), [side * 2.9, deep - 1, halfS - 0.4], [side * 2.9, deep - 1, -halfS + 4], 0.08, BRASS[1] as Tone, 6);
      b.of('gold').lathe([side * 2.2, deep - 0.5, 6], [side * 0.3, 1, 0], [[0, 0.18], [0.6, 0.16], [0.62, 0.3], [1, 0.3], [1.1, 0.02]], 10, BRASS[1] as Tone);
    }
    drive(b, [7, 3.8, 0.6], 1.45, [-7.4], 2.1);
    nose(b, -halfS - 0.4, 2.9, 1.7);
    headlamp(b, [0, deep - 0.3, -halfS + 0.4], 0.5);
  });
};
const stack: PieceMaker = (solid) => {
  const r = solid.halfS;
  return made((b) => {
    chimney(b, [0, -3.2, 0], r * 0.92, 3.2);
    // A grid lies on it, against sparks: one can stand there.
    for (let i = -3; i <= 3; i++) {
      const long = Math.sqrt(1 - (i / 4) ** 2) * r;
      b.of('metal').beam([(i * r) / 4, -0.05, long], [(i * r) / 4, -0.05, -long], 0.1, 0.12, IRON[2] as Tone, 0.02);
      b.of('metal').beam([-long, -0.07, (i * r) / 4], [long, -0.07, (i * r) / 4], 0.1, 0.12, IRON[2] as Tone, 0.02);
    }
  });
};

export const WAGON_PIECES: Readonly<Record<string, PieceMaker>> = { horsecar, flatcar, coupling, lantern: skylight, tank, openwagon, hay, swaying, mailtender, coal: heapOfCoal, mailcab, mailboiler, dome: steamdome, mailfront, tender, cab, boiler: sleeping, chimney: stack };
