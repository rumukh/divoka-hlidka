import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import { type Point, type Tone, tones } from '../../mesher';
import { canvas, fitted, printed, star } from '../../scenes/books-print';
import { group, type PieceMaker } from '../pieces';
import { boulder, part, tone } from '../shapes';
import type { DangerMaker } from '../things';
import { alive, type Bench, box, BRASS, CREAM, DARK, each, IRON, made, mix, nth, OAK, picture, PINE, RED, ring, sheet, STEEL, STONES, TAU } from './lodge-kit';

/** Nimrod's toys, as large as houses for her: what she runs and rides on in the attic. All of it has been waiting there for fifty years. */

export const PAINT = tones('#d0403a', '#e8a832', '#3f7fc0', '#4f9a5a', '#8a5ab4', '#e0743a');
const FELT = tone('#5f9a4a');

// ---------------------------------------------------------------------------------------- bricks

/** The Czech alphabet, three letters on each brick. */
const ALPHABET = [['A', 'B', 'C'], ['Č', 'D', 'Ď'], ['E', 'F', 'G'], ['H', 'CH', 'I'], ['J', 'K', 'L'], ['M', 'N', 'O'], ['P', 'R', 'Ř'], ['S', 'Š', 'T']] as const;

const letters = (row: number): string =>
  printed(
    `brick${row}`,
    () => {
      const pen = canvas(768, 256, '#f3dfb0');
      pen.textAlign = 'center';
      nth(ALPHABET, row).forEach((letter, i) => {
        const x = 128 + i * 256;
        pen.fillStyle = `#${nth(PAINT, row + i).getHexString()}`;
        pen.fillRect(x - 114, 14, 228, 228);
        pen.fillStyle = '#fff4d8';
        fitted(pen, letter, 190, 200);
        pen.fillText(letter, x, 196);
      });
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

const starred = (row: number): string =>
  printed(
    `bricktop${row}`,
    () => {
      const pen = canvas(256, 256, `#${nth(PAINT, row + 3).getHexString()}`);
      pen.strokeStyle = pen.fillStyle = '#f6e2b2';
      pen.lineWidth = 12;
      pen.strokeRect(18, 18, 220, 220);
      star(pen, 128, 136, 78);
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

/** Flat bricks, piled up. */
export const cube: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: d } = solid;
  const count = Math.max(1, Math.round(-below / 1.6));
  const h = -below / count;
  return made((bench) => {
    for (const i of each(count)) {
      const row = i + (count * (count - 1)) / 2;
      const [high, low] = [-i * h, -(i + 1) * h + 0.04];
      const x = i === 0 ? 0 : 0.2 * Math.sin(i * 2.4 + count);
      box(bench('skin'), x, low, high, 0, w * 2, d * 2, nth(PAINT, row), 0.14, i);
      picture(bench, `skin|${letters(row)}`, x - w + 0.24, x + w - 0.24, low + 0.12, high - 0.16, d + 0.015);
    }
    sheet(bench, `skin|${starred(count)}`, -w + 0.2, w - 0.2, -d + 0.2, d - 0.2, 0.012);
  });
};

// ------------------------------------------------------------------------------- the jack in his box

/** He lies on his spring and looks at the ceiling. When she jumps he comes along a little. */
export const jack: PieceMaker = (solid) => {
  const w = solid.halfX;
  const tall = Math.min(1.4, solid.top - solid.bottom);
  const crate = made((bench) => {
    const m = bench('skin');
    const spots = [-0.6, 0, 0.6];
    for (const s of [-1, 1]) {
      box(m, s * (w - 0.12), -tall, -0.1, 0, 0.26, w * 2, PAINT[2] as Tone, 0.06);
      box(m, 0, -tall, -0.1, s * (w - 0.12), w * 2, 0.26, PAINT[2] as Tone, 0.06);
      for (const k of spots) {
        m.crystal([k * w, -tall / 2 - 0.05, s * (w + 0.01)], [0, 0, s], 0.1, 0.42, 4, PAINT[1] as Tone, PAINT[1] as Tone);
        m.crystal([s * (w + 0.01), -tall / 2 - 0.05, k * w], [s, 0, 0], 0.1, 0.42, 4, PAINT[1] as Tone, PAINT[1] as Tone);
      }
      for (const z of [-1, 1]) box(bench('gold'), s * w, -tall - 0.02, -0.04, z * w, 0.3, 0.3, BRASS[1] as Tone, 0.05);
    }
    box(m, 0, -tall, -tall + 0.2, 0, w * 2, w * 2, PAINT[2] as Tone, 0.02);
    // The lid has flown open to the left.
    m.beam([-w, -0.1, 0], [-w - 2.6, 2.4, 0], 0.22, w * 2, PAINT[0] as Tone, 0.06);
    bench('gold').tube([[w, -0.7, 0], [w + 0.7, -0.7, 0], [w + 0.7, -0.1, 0], [w + 1.1, -0.1, 0]], 0.1, 7, BRASS[0] as Tone);
    m.ball(w + 1.2, -0.1, 0, 0.24, PAINT[0] as Tone, 10, 7);
  });
  const coil = made((bench) => bench('metal').tube(each(49).map((i): Point => [Math.cos((i / 8) * TAU) * w * 0.52, i / 48, Math.sin((i / 8) * TAU) * w * 0.52]), 0.1, 6, STEEL[1] as Tone));
  coil.position.y = -tall + 0.2;
  const head = made((bench) => {
    const m = bench('skin');
    const r = w * 0.74;
    // A ruff, a face like a cushion, and a cap with two bells that lies around it.
    bench('cloth').lathe([0, -0.5, 0], [0, 1, 0], [[0, r * 0.5], [0.1, r * 1.32], [0.22, r * 1.36], [0.3, r * 0.6]], 54, (_t, i) => (i === 1 ? (RED[1] as Tone) : (CREAM[1] as Tone)), (_t, a) => 1 + 0.08 * Math.sin(a * 13));
    m.lathe([0, -0.4, 0], [0, 1, 0], [[0, r * 0.9], [0.16, r * 1.02], [0.3, r * 0.94], [0.38, r * 0.7], [0.4, r * 0.3], [0.4, 0.001]], 34, tone('#f4d2a8'));
    for (const s of [-1, 1]) {
      m.ball(s * 0.42, 0, -0.3, [0.17, 0.06, 0.26], IRON[2] as Tone, 10, 6);
      m.ball(s * 0.95, 0, 0.16, [0.3, 0.05, 0.26], tone('#ee8a72'), 10, 5);
      bench('cloth').tube([[s * 0.6, -0.12, -r * 0.8], [s * 1.5, -0.1, -r * 1.25], [s * 2.1, -0.24, -r * 1]], (t) => 0.42 * (1 - t * 0.75), 9, (s < 0 ? PAINT[0] : PAINT[3]) as Tone);
      bench('gold').ball(s * 2.2, -0.26, -r * 0.92, 0.2, BRASS[1] as Tone, 9, 7);
    }
    m.ball(0, 0.02, 0.06, [0.24, 0.12, 0.24], PAINT[0] as Tone, 11, 7);
    m.tube(each(9).map((i): Point => [Math.sin((i / 8 - 0.5) * 2.2) * 0.85, 0.02, 0.36 + Math.cos((i / 8 - 0.5) * 2.2) * 0.5]), 0.07, 6, RED[2] as Tone);
  });
  return alive(group(crate, coil, head), [coil, head], (_now, _dt, _away, kick) => {
    const high = 3 * kick * Math.max(0, Math.sin((1 - kick) * 9)) ** 2;
    head.position.y = high;
    head.rotation.z = 0.2 * Math.sin(kick * 13) * kick;
    coil.scale.y = tall - 0.55 + high;
  });
};

// ----------------------------------------------------------------------------------- the railway

/** A tree and a house as they stand beside toy trains. */
export function pine(bench: Bench, x: number, y: number, z: number, size: number, kind = 0): void {
  bench('wood').tube([[x, y, z], [x, y + 0.4 * size, z]], 0.12 * size, 6, DARK[1] as Tone);
  const green = nth([tone('#3f7a44'), tone('#2f6a4a'), tone('#5a8f3e')], kind);
  for (const [k, r] of [[0.3, 0.62], [0.85, 0.48], [1.35, 0.33]] as const) bench('cloth').lathe([x, y + k * size, z], [0, 1, 0], [[0, 0.02], [0.02 * size, r * size], [0.85 * size, 0.001]], 9, green);
}
export function cottage(bench: Bench, x: number, y: number, z: number, size: number, turn: number, kind: number): void {
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const at = (a: number, b: number, c: number): Point => [x + (a * cos + c * sin) * size, y + b * size, z + (c * cos - a * sin) * size];
  const m = bench('skin');
  const pane = bench('glow');
  const light = tone('#b87a2a');
  const wall = nth([CREAM[0], tone('#e8b87a'), tone('#d88a72'), tone('#a8c0d0'), tone('#e6d08a')] as Tone[], kind);
  const roof = nth([PAINT[0], tone('#8a3a30'), PAINT[2], tone('#7a5a3a')] as Tone[], kind * 3 + 1);
  const [w, d, h, top] = [0.8, 1.1, 1.1, 1.9];
  for (const s of [-1, 1]) {
    m.quad([at(-w * s, 0, d * s), at(w * s, 0, d * s), at(w * s, h, d * s), at(-w * s, h, d * s)], wall);
    m.quad([at(-w * s, h, d * s), at(w * s, h, d * s), at(0, top, d * s), at(0, top, d * s)], wall, 0.95);
    m.quad([at(w * s, 0, d * s), at(w * s, 0, -d * s), at(w * s, h, -d * s), at(w * s, h, d * s)], wall, 0.8);
    const [e, o] = [w + 0.2, d + 0.2];
    m.quad([at(e * s, h - 0.2, o * s), at(e * s, h - 0.2, -o * s), at(0, top + 0.12, -o * s), at(0, top + 0.12, o * s)], roof);
    for (const k of [-0.45, 0.45]) pane.quad([at(w * s * 1.02, 0.45, k + 0.2 * s), at(w * s * 1.02, 0.45, k - 0.2 * s), at(w * s * 1.02, 0.85, k - 0.2 * s), at(w * s * 1.02, 0.85, k + 0.2 * s)], light);
    pane.quad([at(-0.2 * s, 0.5, d * s * 1.02), at(0.2 * s, 0.5, d * s * 1.02), at(0.2 * s, 0.95, d * s * 1.02), at(-0.2 * s, 0.95, d * s * 1.02)], light);
  }
}

/** The mouth of a tunnel at the foot of something; it looks to +Z or to -Z. */
function mouth(bench: Bench, y: number, z: number, side: number): void {
  const r = 2.9;
  bench('skin').lathe([0, y, z], [0, 0, side], [[0, r], [0.02, 0.001]], 26, tone('#0c0910'));
  for (const i of each(11)) {
    const a = Math.PI * ((i + 0.5) / 11);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    bench('plaster').beam([cos * (r - 0.1), y + sin * (r - 0.1), z + side * 0.12], [cos * (r + 0.72), y + sin * (r + 0.72), z + side * 0.12], (Math.PI * r) / 11 + 0.02, 0.6, nth(STONES, i * 3), 0.1, i);
  }
}

/** A hill of felt, with a tunnel through it. */
export const hill: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const [wall, cap] = boulder(w, d, tall, (deep, place, out) => out.copy(FELT).multiplyScalar(0.62 + 0.4 * fbm(place.x * 0.4, place.y, place.z * 0.4, 2) + 0.3 * (1 - deep / tall)), (place, out) => out.copy(FELT).multiplyScalar(0.94 + 0.22 * fbm(place.x * 0.5, 2, place.z * 0.5, 2)), { square: 5, bulge: 0.5, rough: 0.12, edge: 0.5, sides: 44 });
  const more = made((bench) => {
    for (const s of [-1, 1]) mouth(bench, -tall, s * (d + 0.62), s);
    // Trees at the corners, and flowers that somebody has sewn on.
    for (const [i, [x, z]] of ([[-w + 1, -d + 0.8], [w - 0.9, -d + 1.1], [-w + 0.8, d - 1], [w - 1.2, d - 0.9]] as const).entries()) pine(bench, x, -0.05, z, 1.1 + 0.25 * (i % 2), i);
    for (const i of each(16)) {
      const [x, z] = [Math.cos(i * 2.4) * w * 0.86, Math.sin(i * 2.4) * d * 0.62];
      if (Math.abs(x) < 1.6) continue;
      for (const k of each(5)) bench('cloth').ball(x + Math.cos((k / 5) * TAU) * 0.16, 0.02, z + Math.sin((k / 5) * TAU) * 0.16, [0.12, 0.05, 0.12], nth([PAINT[0], CREAM[1], PAINT[4], PAINT[1]] as Tone[], i), 6, 4);
      bench('gold').ball(x, 0.05, z, [0.09, 0.05, 0.09], BRASS[1] as Tone, 6, 4);
    }
  });
  return group(part(wall, 'cloth'), part(cap, 'cloth'), more);
};

/** From one wagon to the next. Two of them must be as long as a hill, so that they can come out of one and vanish in the other. */
const PITCH = 7.7;

function wagon(bench: Bench, w: number, tall: number, n: number): void {
  const color = nth(PAINT, n * 5);
  const paint = bench('skin');
  const wood = bench('wood');
  const d = PITCH / 2 - 0.5;
  for (const i of each(5)) box(wood, 0, -0.16, 0, mix(d - 0.68, -d + 0.68, i / 4), w * 2 - 0.3, (d * 2) / 5 - 0.03, nth(PINE, i + n), 0.03, i * 3 + n);
  for (const s of [-1, 1]) {
    box(paint, s * (w - 0.1), -0.85, 0.12, 0, 0.26, d * 2 + 0.1, color, 0.05);
    box(paint, 0, -0.85, 0.05, s * d, w * 2 - 0.1, 0.24, color, 0.05);
    box(bench('gold'), s * (w + 0.05), -0.5, -0.38, 0, 0.05, d * 2 - 0.4, BRASS[1] as Tone, 0.01);
    for (const k of [-1, 1]) paint.lathe([s * (w - 0.45), -tall + 0.52, k * d * 0.6], [s, 0, 0], [[0, 0.5], [0.16, 0.5], [0.17, 0.4], [0.1, 0.36], [0.1, 0.12], [0.2, 0.001]], 16, (t) => (t > 0.3 && t < 0.7 ? (CREAM[0] as Tone) : (IRON[0] as Tone)));
    // What it carries lies at its edges.
    for (const k of each(2)) {
      const [x, z] = [s * (w - 0.62), (k ? 1 : -1) * d * 0.52 + s * 0.5];
      const kind = (n * 2 + k + (s > 0 ? 1 : 0)) % 4;
      if (kind === 0) {
        box(bench('cloth'), x, 0, 0.62, z, 0.66, 0.9, nth(PAINT, n + k + 1), 0.03);
        box(bench('gold'), x, 0, 0.64, z, 0.68, 0.14, BRASS[1] as Tone, 0.01);
      } else if (kind === 1) paint.ball(x, 0.34, z, 0.34, nth(PAINT, n + k * 2), 12, 9);
      else if (kind === 2) for (const q of [-0.3, 0.3]) wood.tube([[x - 0.1, 0.22, z + q - 0.1], [x + 0.1, 0.22, z + q + 0.9]], 0.2, 8, OAK[1] as Tone);
    }
  }
  box(bench('metal'), 0, -tall + 0.34, -0.8, 0, w * 1.5, d * 2 - 0.3, IRON[0] as Tone, 0.06);
  // The plate that leads to the next wagon.
  box(paint, 0, -0.2, -0.05, -d - 0.5, w * 1.5, 1.1, IRON[1] as Tone, 0.03);
}

/** Wagons without end: they come out of one hill and vanish in the next. */
export const train: PieceMaker = (solid) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  const count = Math.round((l * 2 + 3) / PITCH);
  const wagons = each(count).map((n) => made((bench) => wagon(bench, w, tall, n)));
  const speed = solid.belt?.s ?? 0;
  return alive(group(...wagons), wagons, (now) => {
    for (const [i, each1] of wagons.entries()) each1.position.set(0, 0.03 * Math.sin(now * 9 + i * 2), l - ((now * speed + i * PITCH) % (count * PITCH)));
  });
};

const sign = (): string =>
  printed(
    'horni dolni',
    () => {
      const pen = canvas(512, 128, '#27508c');
      pen.strokeStyle = pen.fillStyle = '#f6efd8';
      pen.lineWidth = 8;
      pen.strokeRect(10, 10, 492, 108);
      pen.textAlign = 'center';
      fitted(pen, 'HORNÍ DOLNÍ', 440, 78);
      pen.fillText('HORNÍ DOLNÍ', 256, 90);
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

/** The platform of the little station in the mountain. Two have been waiting here for a long time. */
export const station: PieceMaker = (solid) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  const g = made((bench) => {
    const wood = bench('wood');
    const m = bench('skin');
    for (const i of each(8)) box(wood, 0, -tall, 0, mix(l - 0.62, -l + 0.62, i / 7), w * 2, (l * 2) / 8 - 0.04, nth(PINE, i), 0.05, i * 2);
    box(m, -w + 0.3, 0, 0.015, 0, 0.3, l * 2 - 0.3, PAINT[1] as Tone, 0);
    for (const z of [-2.2, 2.2]) wood.tube([[w - 0.1, 0, z], [w - 0.1, 3.6, z]], 0.12, 7, CREAM[1] as Tone);
    bench('metal').tube([[w - 0.2, 0, -l + 0.7], [w - 0.2, 3.4, -l + 0.7], [w - 0.7, 3.7, -l + 0.7]], 0.09, 6, IRON[1] as Tone);
    bench('glow').ball(w - 0.8, 3.4, -l + 0.7, 0.3, tone('#d89a40'), 11, 8);
    // On a bench a duck and a tin bear with a suitcase.
    box(wood, w - 0.6, 0.55, 0.68, 0.1, 0.9, 3, OAK[1] as Tone, 0.03);
    for (const z of [-1.1, 1.3]) box(wood, w - 0.6, 0, 0.56, z, 0.7, 0.2, OAK[0] as Tone, 0.02);
    m.ball(w - 0.65, 1.02, 0.8, [0.3, 0.34, 0.42], PAINT[1] as Tone, 11, 8);
    m.ball(w - 0.8, 1.5, 0.6, 0.23, PAINT[1] as Tone, 10, 8);
    m.crystal([w - 0.98, 1.46, 0.52], [-1, -0.1, -0.3], 0.28, 0.11, 4, PAINT[5] as Tone, PAINT[5] as Tone);
    m.ball(w - 0.62, 1.05, -0.5, [0.34, 0.42, 0.3], tone('#8a5a34'), 11, 8);
    m.ball(w - 0.7, 1.68, -0.5, 0.28, tone('#9a6a40'), 11, 8);
    for (const s of [-1, 1]) m.ball(w - 0.66, 1.92, -0.5 + s * 0.22, 0.1, tone('#8a5a34'), 7, 5);
    box(m, w - 1.25, 0, 0.5, -0.5, 0.3, 0.66, PAINT[0] as Tone, 0.05);
  });
  const board = made((bench) => picture(bench, `skin|${sign()}`, -2.3, 2.3, 2.5, 3.65, 0));
  board.rotation.y = -Math.PI / 2;
  board.position.x = w - 0.24;
  g.add(board);
  return g;
};

/** An arm with red and white stripes that comes down across the rails. */
export const signal: DangerMaker = (d) => {
  const half = d.size[1];
  const [post, long] = [-half - 0.6, half * 2 + 0.2];
  const mast = made((bench) => {
    bench('metal').lathe([post, -4.4, 0], [0, 1, 0], [[0, 0.5], [0.3, 0.46], [0.5, 0.2], [6.6, 0.16], [6.7, 0.34], [6.9, 0.3], [7.3, 0.001]], 12, IRON[1] as Tone);
    box(bench('skin'), post, 1, 2.1, 0.22, 0.6, 0.4, IRON[0] as Tone, 0.06);
  });
  const arm = made((bench) => {
    const m = bench('skin');
    for (const i of each(8)) box(m, 0.5 + i * (long / 8), -0.3, 0.3, 0, long / 8, 0.24, (i % 2 ? CREAM[1] : PAINT[0]) as Tone, 0.02);
    m.lathe([long + 0.4, 0, -0.14], [0, 0, 1], [[0, 0.001], [0.001, 0.52], [0.26, 0.52], [0.27, 0.001]], 22, PAINT[0] as Tone);
    box(m, -0.4, -0.4, 0.4, 0, 1.1, 0.4, IRON[1] as Tone, 0.06);
  });
  arm.position.x = post;
  const light = (color: string): THREE.Group => made((bench) => bench('glow').ball(post, 1.55, 0.42, [0.2, 0.2, 0.12], tone(color), 10, 7));
  const [red, green] = [light('#e02818'), light('#28a848')];
  const up = 1.25;
  let angle = up;
  let speed = 0;
  return {
    root: group(mast, arm, red, green),
    update: (power, _turn, now, dt) => {
      const step = Math.min(dt, 0.033);
      if (power === 2) {
        speed -= 26 * step;
        angle += speed * step;
        if (angle < 0) {
          angle = 0;
          speed *= -0.3;
        }
      } else {
        speed = 0;
        angle += (up - 0.12 * power * (1 + Math.sin(now * 26)) - angle) * (1 - Math.exp(-step * 5));
      }
      arm.rotation.z = angle;
      red.visible = power === 2 || (power > 0 && Math.sin(now * 20) > 0);
      green.visible = !red.visible;
    },
  };
};

// ------------------------------------------------------------------------------- up near the roof

/** Boards that hang from the roof on ropes. */
export const rafter: PieceMaker = (solid) => {
  const { halfX: w, halfS: l } = solid;
  return made((bench) => {
    const wood = bench('wood');
    const rope = bench('cloth');
    for (const i of each(4)) box(wood, mix(-w + w / 4, w - w / 4, i / 3), -0.3, 0, 0, w / 2 - 0.05, l * 2, nth(OAK, i), 0.06, i * 3);
    for (const s of [-1, 1]) {
      const z = s * (l - 0.9);
      box(wood, 0, -0.75, -0.28, z, w * 2 + 0.9, 0.6, DARK[1] as Tone, 0.1, s);
      for (const x of [-1, 1]) {
        rope.tube([[x * (w + 0.3), -0.7, z], [x * (w + 0.3), 6, z], [x * w, 22, z]], 0.1, 6, PINE[1] as Tone, { caps: false });
        rope.tube(ring(x * (w + 0.3), -0.2, z, 0.17, 8), 0.11, 5, PINE[0] as Tone, { closed: true });
      }
    }
  });
};

/** One of the boats of the big wheel. It hangs from an axle so high above its floor. */
export const PIVOT = 2.6;
export const gondola: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const color = nth(PAINT, solid.id * 2 + 1);
  return made((bench) => {
    const paint = bench('skin');
    const gold = bench('gold');
    for (const i of each(4)) box(bench('wood'), 0, -0.24, 0, mix(d - d / 4, -d + d / 4, i / 3), w * 2 - 0.2, d / 2 - 0.03, nth(PINE, i), 0.04, i * 3);
    // A hull below, like that of a boat.
    paint.lathe([0, -0.2, 0], [0, -1, 0], [[0, 1], [0.2, 0.94], [0.7, 0.62], [0.95, 0.001]], 32, (t) => (t < 0.4 ? color : (CREAM[1] as Tone)), (_t, a) => (Math.abs(Math.cos(a) / d) ** 5 + Math.abs(Math.sin(a) / w) ** 5) ** -0.2);
    for (const s of [-1, 1]) {
      box(paint, s * (w - 0.08), -0.3, 0.55, 0, 0.2, d * 2 - 0.5, color, 0.06);
      box(gold, s * (w - 0.08), 0.52, 0.68, 0, 0.32, d * 2 - 0.3, BRASS[1] as Tone, 0.05);
      for (const z of [-1, 1]) gold.tube([[s * w, 0.5, z * (d - 0.5)], [s * (w + 0.16), PIVOT, 0]], 0.09, 6, BRASS[0] as Tone);
      gold.ball(s * (w + 0.18), PIVOT, 0, 0.26, BRASS[1] as Tone, 10, 7);
    }
  });
};

/** The big wheel: two rims with lamps, `half` to each side, so that the way between them stays free. It turns around X, once in `period` seconds. */
export function bigWheel(r: number, half: number, period: number): { root: THREE.Group; turn: (now: number) => void } {
  const on = (x: number, a: number, k: number): Point => [x, Math.cos(a) * k, Math.sin(a) * k];
  const rims = made((bench) => {
    const paint = bench('skin');
    const gold = bench('gold');
    for (const s of [-1, 1]) {
      const x = s * half;
      paint.tube(each(48).map((i) => on(x, (i / 48) * TAU, r)), 0.2, 7, PAINT[0] as Tone, { closed: true });
      paint.tube(each(36).map((i) => on(x, (i / 36) * TAU, r * 0.62)), 0.12, 6, PAINT[1] as Tone, { closed: true });
      for (const i of each(8)) {
        const [a, b] = [(i / 8) * TAU, ((i + 0.5) / 8) * TAU];
        paint.beam(on(x, a, 0.5), on(x, a, r), 0.26, 0.26, CREAM[1] as Tone, 0.05);
        paint.beam(on(x, a, r * 0.62), on(x, b, r), 0.14, 0.14, PAINT[1] as Tone, 0.03);
      }
      for (const i of each(24)) bench('glow').ball(...on(x + s * 0.24, ((i + 0.5) / 24) * TAU, r), 0.17, nth([tone('#e89a30'), tone('#d8402c'), tone('#3f9a5a'), tone('#3f7ad0')], i), 8, 6);
      for (const i of each(4)) gold.ball(...on(x, (i / 4) * TAU, r), 0.36, BRASS[1] as Tone, 10, 8);
      gold.lathe([x, 0, 0], [s, 0, 0], [[-0.2, 0.9], [0.2, 0.9], [0.36, 0.6], [0.6, 0.5], [0.7, 0.001]], 18, BRASS[1] as Tone);
    }
  });
  return { root: group(rims), turn: (now) => void (rims.rotation.x = (-now / period) * TAU) };
}

/** The stage where one gets on the big wheel, with a fence on both sides and a bell. */
export const quay: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    const paint = bench('skin');
    for (const i of each(3)) box(wood, 0, -0.3, 0, mix(d - d / 3, -d + d / 3, i / 2), w * 2, (d * 2) / 3 - 0.04, nth(PINE, i), 0.05, i * 2);
    for (const i of each(8)) box(paint, mix(-w, w, (i + 0.5) / 8), -tall, -0.3, 0, (w * 2) / 8 - 0.03, d * 2 - 0.2, (i % 2 ? CREAM[1] : PAINT[0]) as Tone, 0.04, i);
    for (const s of [-1, 1]) {
      for (const z of [-1, 1]) wood.tube([[s * (w - 0.2), 0, z * (d - 0.2)], [s * (w - 0.2), 1.7, z * (d - 0.2)]], 0.14, 7, PAINT[2] as Tone);
      wood.tube([[s * (w - 0.2), 1.6, d - 0.2], [s * (w - 0.2), 1.6, -d + 0.2]], 0.14, 7, PAINT[1] as Tone);
    }
    // The bell that is rung when a boat comes.
    wood.tube([[w - 0.4, 0, -d + 0.4], [w - 0.4, 3.4, -d + 0.4], [w - 1.2, 3.8, -d + 0.4]], 0.12, 7, PAINT[2] as Tone);
    bench('gold').lathe([w - 1.2, 3.7, -d + 0.4], [0, -1, 0], [[0, 0.06], [0.1, 0.24], [0.5, 0.34], [0.8, 0.54], [0.86, 0.5]], 16, BRASS[1] as Tone);
  });
};

/** A trunk that has been at sea. */
export const seachest: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    box(wood, 0, -tall, -0.75, 0, w * 2 - 0.2, d * 2 - 0.2, OAK[2] as Tone, 0.12);
    box(wood, 0, -0.72, 0, 0, w * 2, d * 2, OAK[0] as Tone, 0.24, 3);
    for (const x of [-w + 0.4, -w * 0.4, w * 0.4, w - 0.4]) {
      box(bench('metal'), x, -tall, 0.04, 0, 0.5, d * 2 + 0.12, IRON[1] as Tone, 0.05);
      for (const z of [-1, 1]) for (const y of [-0.35, -1, -tall + 0.3]) gold.ball(x, y, z * (d + 0.08), 0.1, BRASS[1] as Tone, 7, 5);
    }
    box(gold, 0, -1.2, -0.4, d + 0.08, 1, 0.2, BRASS[1] as Tone, 0.08);
    box(bench('skin'), 0, -1.06, -0.8, d + 0.2, 0.14, 0.04, IRON[2] as Tone, 0.01);
    // Labels of places it has been to.
    for (const [i, [x, z]] of ([[-2.4, 0.4], [1.9, -0.6], [2.8, 0.9]] as const).entries()) box(bench('cloth'), x, 0, 0.012, z, 1.4, 1, nth(PAINT, i * 2), 0);
  });
};
