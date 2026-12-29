import * as THREE from 'three';

import type { Mesher, Point, Tone } from '../../mesher';
import { group, type PieceMaker } from '../pieces';
import { bough, boulder, join, mottled, part, tone } from '../shapes';
import { type Add, type Bench, box, BRASS, candle, CREAM, DARK, each, flames, IRON, leg, made, mix, nth, OAK, patchwork, RED, ring, SILVER, STEEL, STONES } from './lodge-kit';

/** Furniture that stands along the walls of more than one room. Everything looks to +Z and has its foot at the origin, if nothing else is said. */

const WHITE = new THREE.Color(1, 1, 1);

/** Rough blocks of stone in courses. */
export function masonry(m: Mesher, x0: number, x1: number, low: number, high: number, front: number, deep: number, o: { course?: number; tones?: readonly Tone[] } = {}): void {
  const { course = 1.25, tones = STONES } = o;
  const rows = Math.max(1, Math.round((high - low) / course));
  const h = (high - low) / rows;
  for (const j of each(rows)) {
    const wide = x1 - x0;
    const count = Math.max(1, Math.round(wide / (course * 1.9)));
    const shift = j % 2 ? 0.5 / count : 0;
    let from = 0;
    for (const i of each(count + (shift ? 1 : 0))) {
      const to = Math.min(1, (i + 1) / count - shift);
      const jut = 0.09 * Math.sin(i * 7.3 + j * 3.1 + x0);
      m.board(x0 + from * wide, x0 + to * wide, [low + j * h, low + j * h], [low + (j + 1) * h, low + (j + 1) * h], front + jut, deep + jut, nth(tones, i * 3 + j * 5 + Math.round(x0)), 0.12, i * 2.7 + j);
      from = to;
      if (from >= 1) break;
    }
  }
}

/** The great fireplace: `wide` = its opening. Returns where the fire has to burn. */
export function fireplace(bench: Bench, add: Add, x: number, wide: number, tall: number, ceiling: number): { at: Point; wide: number; tall: number } {
  const stone = bench('plaster');
  const wood = bench('wood');
  const w = wide / 2;
  const deep = 4;
  // Dark inside.
  const soot = tone('#1a1210');
  stone.quad([[x - w - 0.2, 0, 0.2], [x + w + 0.2, 0, 0.2], [x + w + 0.2, tall + 1, 0.2], [x - w - 0.2, tall + 1, 0.2]], soot, 1);
  for (const s of [-1, 1]) stone.quad([[x + s * w, 0, s < 0 ? 0.2 : deep], [x + s * w, 0, s < 0 ? deep : 0.2], [x + s * w, tall + 1, s < 0 ? deep : 0.2], [x + s * w, tall + 1, s < 0 ? 0.2 : deep]], tone('#3a2a22'), 1);
  for (const s of [-1, 1]) {
    masonry(stone, Math.min(x + s * w, x + s * (w + 3.2)), Math.max(x + s * w, x + s * (w + 3.2)), 0, tall - 1.4, deep, deep);
    box(stone, x + s * (w + 1.6), tall - 1.5, tall - 0.5, deep / 2 + 0.2, 4, deep + 0.7, nth(STONES, 3), 0.2);
  }
  // An arch of wedges.
  const count = 11;
  for (const i of each(count)) {
    const a = Math.PI * (1 - (i + 0.5) / count);
    const [cos, sin] = [Math.cos(a), Math.sin(a) * 0.5];
    const [p, q] = [[x + cos * w, tall - 2.6 + sin * w, deep / 2 + 0.25], [x + cos * (w + 1.7), tall - 2.4 + sin * (w + 3.6), deep / 2 + 0.25]] as const;
    stone.beam(p, q, ((Math.PI * w) / count) * 0.92, deep + 0.2, nth(STONES, i % 2 ? 1 : 3), 0.12, i);
  }
  masonry(stone, x - w - 3.2, x + w + 3.2, tall - 0.5, tall + 2, deep - 0.25, deep - 0.3);
  box(wood, x, tall + 2, tall + 2.8, deep / 2 + 0.4, wide + 8.4, deep + 1.4, nth(DARK, 1), 0.2, 3);
  box(wood, x, tall + 1.5, tall + 2.05, deep / 2 + 0.2, wide + 7.6, deep + 0.8, nth(DARK, 3), 0.16, 5);
  // The chimney goes up to the ceiling and becomes narrower.
  const rows = 6;
  for (const j of each(rows)) {
    const k = j / rows;
    const half = mix(w + 2.4, w * 0.86, Math.min(1, k * 2.4));
    masonry(stone, x - half, x + half, mix(tall + 2.8, ceiling, k), mix(tall + 2.8, ceiling, (j + 1) / rows), mix(deep - 0.6, deep - 1.5, k), 3, { course: 1.7, tones: [STONES[1], STONES[3], STONES[0], STONES[1]] as Tone[] });
  }
  box(stone, x, 0, 0.4, deep / 2 + 0.3, wide + 7.6, deep + 0.6, nth(STONES, 0), 0.14);
  // Logs on two iron dogs.
  const logs: THREE.BufferGeometry[] = [];
  for (const [i, [dx, y, z, turn, long]] of ([[0, 0.95, 1.7, 0.06, 0.8], [0.2, 0.95, 2.6, -0.08, 0.72], [-0.2, 1.75, 2.1, 0.12, 0.66], [0.5, 2.4, 2.2, -0.3, 0.42]] as const).entries()) {
    const half = wide * 0.5 * long;
    logs.push(bough([[x + dx - half, y - half * turn, z], [x + dx, y, z + 0.1], [x + dx + half, y + half * turn, z]], () => 0.46, (t, a, place, out) => mottled(out, tone(Math.sin(a) > -0.2 && t > 0.15 && t < 0.85 ? '#4a2a1c' : '#d8541c'), place, 0.4, 1.2, i), { sides: 9, rows: 12, seed: i, rough: 0.12 }));
  }
  add(part(join(logs), 'bark', 'still'));
  const iron = bench('metal');
  for (const s of [-1, 1]) {
    iron.beam([x + s * w * 0.62, 0.7, 0.8], [x + s * w * 0.62, 0.7, deep - 0.2], 0.24, 0.24, IRON[1] as Tone, 0.04);
    iron.lathe([x + s * w * 0.62, 0.4, deep - 0.1], [0, 1, 0], [[0, 0.5], [0.12, 0.3], [0.8, 0.16], [1.6, 0.2], [1.8, 0.42], [2.2, 0.44], [2.5, 0.001]], 9, IRON[0] as Tone);
  }
  return { at: [x, 1.1, 2.1], wide: wide * 0.94, tall: tall * 0.84 };
}

/** A wing chair. `cloth` = its surface with variant. */
export function armchair(bench: Bench, add: Add, cloth: string, color: Tone, size = 1): void {
  const [name, variant = ''] = cloth.split('|') as [string, string?];
  const pad = (hx: number, hz: number, tall: number, x: number, y: number, z: number, o: { tilt?: number; square?: number } = {}): void => {
    const [wall, cap] = boulder(hx * size, hz * size, tall * size, (_d, _p, out) => out.copy(color), (_p, out) => out.copy(color).multiplyScalar(1.08), { square: o.square ?? 5, bulge: 0.12 * size, rough: 0.03, edge: 0.34 * size, sides: 26 });
    for (const g of [wall, cap]) {
      const mesh = part(g, name, variant);
      mesh.position.set(x * size, y * size, z * size);
      mesh.rotation.x = o.tilt ?? 0;
      add(mesh);
    }
  };
  pad(1.9, 1.9, 1.1, 0, 2.5, 0.2);
  pad(1.95, 0.55, 4.6, 0, 6.6, -1.7, { tilt: -0.14 });
  for (const s of [-1, 1]) {
    pad(0.52, 1.9, 2.8, s * 2.25, 3.7, 0.1);
    pad(0.4, 0.95, 2.4, s * 2.1, 6, -1.1, { tilt: -0.1 });
  }
  const wood = bench('wood');
  for (const x of [-2, 2]) for (const z of [-1.6, 1.7]) leg(wood, x * size, z * size, 0, 1 * size, 0.24 * size, DARK[0] as Tone);
}

/** A round table with a lamp under a shade, and a cup beside it. The light is at [0, tall + 2.4, 0]. */
export function lampTable(bench: Bench, x: number, z: number, tall: number, shade: Tone, r = 1.5): Point {
  const wood = bench('wood');
  wood.lathe([x, 0, z], [0, 1, 0], [[0, r * 0.7], [0.18, r * 0.66], [0.4, 0.26], [tall * 0.5, 0.2], [tall * 0.7, 0.36], [tall - 0.3, 0.22], [tall - 0.2, r], [tall, r], [tall, 0.001]], 18, DARK[1] as Tone);
  const gold = bench('gold');
  gold.lathe([x - r * 0.2, tall, z], [0, 1, 0], [[0, 0.46], [0.1, 0.42], [0.3, 0.12], [0.8, 0.22], [1.3, 0.1], [2, 0.08]], 12, BRASS[1] as Tone);
  bench('glow').lathe([x - r * 0.2, tall + 1.7, z], [0, 1, 0], [[0, 1.12], [1.25, 0.58]], 16, new THREE.Color(shade).multiplyScalar(0.4));
  bench('cap|matt').lathe([x + r * 0.5, tall, z + 0.3], [0, 1, 0], [[0, 0.16], [0.06, 0.3], [0.34, 0.34], [0.3, 0.28], [0.1, 0.2]], 12, CREAM[1] as Tone);
  return [x - r * 0.2, tall + 2.2, z];
}

/** A sideboard with doors, `wide` across. */
export function sideboard(bench: Bench, x: number, z: number, wide: number, tall: number, deep: number, tones: readonly Tone[] = DARK): void {
  const wood = bench('wood');
  const gold = bench('gold');
  box(wood, x, 0.6, tall - 0.4, z, wide, deep, nth(tones, 1), 0.12, x);
  box(wood, x, tall - 0.45, tall, z + 0.1, wide + 0.6, deep + 0.5, nth(tones, 3), 0.14, x + 1);
  box(wood, x, 0.3, 0.9, z + 0.05, wide + 0.3, deep + 0.3, nth(tones, 0), 0.12, x + 2);
  for (const s of [-1, 1]) wood.lathe([x + s * (wide / 2 - 0.3), 0, z + deep / 2 - 0.3], [0, 1, 0], [[0, 0.26], [0.2, 0.34], [0.4, 0.2]], 9, nth(tones, 0));
  const doors = Math.max(1, Math.round(wide / 2.6));
  for (const i of each(doors)) {
    const w = (wide - 0.4) / doors;
    const at = x - wide / 2 + 0.2 + (i + 0.5) * w;
    box(wood, at, 1.05, tall - 0.8, z + deep / 2 + 0.03, w - 0.24, 0.14, nth(tones, 0), 0.05, i);
    box(wood, at, 1.4, tall - 1.15, z + deep / 2 + 0.1, w - 0.95, 0.14, nth(tones, 3), 0.1, i + 4);
    gold.ball(at + (i % 2 ? -1 : 1) * (w / 2 - 0.3), (tall + 0.6) / 2, z + deep / 2 + 0.24, 0.12, BRASS[1] as Tone, 8, 6);
  }
}

/** A gramophone with a horn of brass that looks up to +Z. `size` 1 = its box is 2 units wide. */
export function gramophone(bench: Bench, x: number, y: number, z: number, size: number): void {
  const wood = bench('wood');
  const gold = bench('gold');
  const at = (a: number, b: number, c: number): Point => [x + a * size, y + b * size, z + c * size];
  box(wood, x, y, y + 0.9 * size, z, 2.1 * size, 2.1 * size, DARK[1] as Tone, 0.1);
  box(wood, x, y + 0.86 * size, y + 1.02 * size, z, 2.3 * size, 2.3 * size, DARK[3] as Tone, 0.06);
  bench('skin').lathe(at(0, 1.02, 0.1), [0, 1, 0], [[0, 0.9 * size], [0.06 * size, 0.9 * size], [0.06 * size, 0.001]], 26, tone('#1c1a22'));
  bench('skin').lathe(at(0, 1.09, 0.1), [0, 1, 0], [[0, 0.3 * size], [0.005, 0.3 * size], [0.006, 0.001]], 18, RED[1] as Tone);
  const line: Point[] = [at(0, 1.3, -0.95), at(0, 2.1, -1.15), at(0, 2.9, -0.8), at(0, 3.3, 0), at(0, 3.5, 0.9), at(0, 3.6, 1.5)];
  gold.tube(line, (t) => (0.1 + 0.25 * t + 1.2 * Math.max(0, t - 0.45) ** 1.7 * 2.2) * size, 22, (t) => nth(BRASS, t > 0.86 ? 3 : t > 0.5 ? 1 : 0), { caps: false, bump: (t, a) => 1 + 0.06 * t * Math.sin(a * 8) });
  gold.tube([at(-0.9, 1.1, 0.6), at(-0.3, 1.2, 0.35), at(0, 1.3, -0.95)], 0.05 * size, 5, BRASS[0] as Tone);
}

/** A suit of armour on its base, `tall` high to the crown of its helmet, holding a halberd if `arms` says so. */
export function knight(bench: Bench, tall: number, color: Tone, arms: boolean): void {
  const k = tall / 5;
  const m = bench('metal');
  const cloth = bench('cloth');
  const gold = bench('gold');
  const [bright, mid, dark] = [STEEL[1], STEEL[0], STEEL[2]] as [Tone, Tone, Tone];
  const p = (x: number, y: number, z: number): Point => [x * k, y * k, z * k];
  const line = (rows: readonly (readonly [number, number])[]): [number, number][] => rows.map(([a, b]) => [a * k, b * k]);
  for (const s of [-1, 1]) {
    m.lathe(p(s * 0.42, 0, 0), [0, 1, 0], line([[0, 0.3], [0.2, 0.34], [0.9, 0.24], [1.1, 0.35], [1.3, 0.28], [2.1, 0.36]]), 12, (t) => (t > 0.45 && t < 0.62 ? bright : mid));
    m.ball(...p(s * 0.42, 0.14, 0.3), [0.27 * k, 0.18 * k, 0.48 * k], bright, 9, 6);
    // Two rows of plates on the shoulders.
    m.ball(...p(s * 0.86, 3.42, 0), [0.42 * k, 0.36 * k, 0.42 * k], bright, 12, 8);
    m.ball(...p(s * 0.94, 3.2, 0), [0.36 * k, 0.3 * k, 0.38 * k], mid, 12, 8);
    const hand = arms && s > 0 ? p(1.05, 2.35, 0.62) : p(s * 0.98, 2, 0.5);
    m.tube([p(s * 0.94, 3.2, 0), p(s * 1.12, 2.55, 0.1), hand], (t) => (0.22 - 0.04 * t) * k, 9, (t) => (t > 0.4 && t < 0.6 ? bright : mid));
    m.ball(...hand, 0.23 * k, dark, 9, 7);
  }
  m.lathe(p(0, 1.9, 0), [0, 1, 0], line([[0, 0.8], [0.24, 0.64], [0.4, 0.56], [0.9, 0.8], [1.4, 0.76], [1.66, 0.42], [1.7, 0.001]]), 18, (t) => (t > 0.4 && t < 0.7 ? bright : mid), (t, a) => 1 + (t > 0.35 && t < 0.8 ? 0.05 * Math.max(0, Math.cos(a)) : 0));
  cloth.lathe(p(0, 1.62, 0), [0, 1, 0], line([[0, 0.9], [0.5, 0.67]]), 18, color, (_t, a) => 1 + 0.05 * Math.sin(a * 9));
  // The helmet: whoever looks into the visor sees only the dark.
  m.lathe(p(0, 3.52, 0), [0, 1, 0], line([[0, 0.32], [0.14, 0.45], [0.66, 0.46], [0.98, 0.27], [1.06, 0.001]]), 18, (t) => (t > 0.5 ? bright : mid), (_t, a) => 1 + 0.12 * Math.max(0, Math.cos(a)) ** 6);
  box(cloth, 0, 3.86 * k, 3.98 * k, 0.44 * k, 0.6 * k, 0.12 * k, tone('#0c0e1a'), 0.01);
  for (const x of [-0.18, 0, 0.18]) box(cloth, x * k, 3.6 * k, 3.8 * k, 0.45 * k, 0.05 * k, 0.1 * k, tone('#0c0e1a'), 0.005);
  gold.tube(ring(0, 4.12 * k, 0, 0.47 * k, 16), 0.045 * k, 5, BRASS[1] as Tone, { closed: true });
  cloth.tube([p(0, 4.5, -0.05), p(0, 5, -0.16), p(0, 4.96, -0.62), p(0, 4.4, -0.9)], (t) => 0.19 * k * (1 - t * 0.5), 8, color);
  if (arms) halberd(bench, 1.05 * k, 0.62 * k, 6.4 * k, k);
}

/** A halberd that stands upright at (x, z). */
export function halberd(bench: Bench, x: number, z: number, long: number, k: number): void {
  const m = bench('metal');
  const y = long;
  bench('wood').tube([[x, 0, z], [x, y, z]], 0.09 * k, 7, OAK[2] as Tone);
  const blade = (points: readonly (readonly [number, number])[]): void => {
    const flat = points.map(([a, b]): [number, number] => [x + a * k, y + b * k]);
    const middle = flat.reduce((sum, [a, b]) => [sum[0] + a / flat.length, sum[1] + b / flat.length] as [number, number], [0, 0] as [number, number]);
    for (const s of [1, -1]) {
      const centre = m.vertex(middle[0], middle[1], z + s * 0.07 * k, 0, 0, s, 0, 0, STEEL[1] as Tone, 1.1);
      const rim = flat.map(([a, b]) => m.vertex(a, b, z + s * 0.012 * k, 0, 0, s, a, -b, STEEL[0] as Tone));
      flat.forEach((_, i) => {
        const [a, b] = [rim[i] as number, rim[(i + 1) % rim.length] as number];
        if (s > 0) m.triangle(centre, a, b);
        else m.triangle(centre, b, a);
      });
    }
  };
  blade([[0.05, -1.2], [0.5, -1.5], [0.98, -1.05], [1, -0.4], [0.6, -0.1], [0.05, -0.4]]);
  blade([[-0.05, -0.5], [-0.72, -0.8], [-0.05, -1.05]]);
  m.crystal([x, y - 0.1 * k, z], [0, 1, 0], 1.3 * k, 0.15 * k, 4, STEEL[0] as Tone, STEEL[3] as Tone);
  bench('gold').lathe([x, y - 1.75 * k, z], [0, 1, 0], [[0, 0.1 * k], [0.06 * k, 0.17 * k], [0.24 * k, 0.17 * k], [0.3 * k, 0.1 * k]], 9, BRASS[1] as Tone);
}

/** The head of an animal on a board, made of paper. `kind`: 0 hare, 1 boar, 2 bear, 3 carp, 4 stag. It is on a wall, its middle at (x, y). */
export function trophy(bench: Bench, add: Add, x: number, y: number, size: number, kind: number): void {
  const wood = bench('wood');
  const at = (a: number, b: number, c: number): Point => [x + a * size, y + b * size, c * size];
  // The shield.
  wood.lathe(at(0, 0, 0), [0, 0, 1], [[0, 1.5 * size], [0.16 * size, 1.44 * size], [0.22 * size, 1.2 * size], [0.22 * size, 0.001]], 9, nth([DARK[1], OAK[2], DARK[3]] as Tone[], kind), (_t, a) => 1 + 0.12 * Math.cos(a * 2) + 0.05 * Math.cos(a * 3));
  bench('gold').lathe(at(0, 0, 0.16), [0, 0, 1], [[0, 1.36 * size], [0.08 * size, 1.32 * size], [0.02 * size, 1.24 * size]], 18, BRASS[1] as Tone, (_t, a) => 1 + 0.12 * Math.cos(a * 2) + 0.05 * Math.cos(a * 3));
  add(made((own) => {
    const m = own(`skin|${patchwork(kind + 1)}`);
    const plain = own('skin');
    const eye = (s: number, a: number, b: number, c: number, r: number): void => {
      plain.lathe(at(s * a, b, c), [s * 0.55, 0.1, 1], [[-0.05 * size, r * size], [0.07 * size, r * size], [0.1 * size, r * 0.86 * size], [0.05 * size, r * 0.6 * size], [0.05 * size, 0.001]], 12, CREAM[1] as Tone);
      plain.lathe(at(s * a, b, c + 0.05), [s * 0.55, 0.1, 1], [[0, r * 0.55 * size], [0.07 * size, r * 0.5 * size], [0.08 * size, 0.001]], 10, IRON[2] as Tone);
    };
    if (kind === 3) {
      // A carp that has been pinned to its board.
      m.tube([at(-1.35, 0.1, 0.4), at(-0.7, 0.12, 0.6), at(0, 0.1, 0.66), at(0.7, 0, 0.6), at(1.2, -0.04, 0.46)], (t) => nth([0.2, 0.52, 0.66, 0.5, 0.2], Math.round(t * 4)) * size, 12, WHITE);
      for (const s of [-1, 1]) m.beam(at(1.15, 0, 0.46), at(1.85, s * 0.55, 0.4), 0.4 * size, 0.08 * size, WHITE, 0.03);
      m.beam(at(-0.1, 0.6, 0.6), at(0.5, 0.95, 0.5), 0.3 * size, 0.08 * size, WHITE, 0.03);
      eye(-1, 0.86, 0.26, 0.98, 0.17);
      return;
    }
    m.tube([at(0, -0.35, 0.1), at(0, -0.15, 0.7), at(0, 0.1, 1.25)], (t) => (0.95 - 0.12 * t) * size, 13, WHITE);
    m.ball(...at(0, 0.2, 1.4), [0.84 * size, 0.8 * size, 0.86 * size], WHITE, 16, 12);
    const long = [0.75, 1.25, 0.95, 0, 1.15][kind] as number;
    m.tube([at(0, 0, 1.6), at(0, -0.12, 1.6 + long * 0.6), at(0, -0.16, 1.6 + long)], (t) => nth([0.62, 0.52, 0.4], Math.round(t * 2)) * size, 12, WHITE);
    plain.ball(...at(0, -0.02, 1.64 + long), [0.24 * size, 0.18 * size, 0.18 * size], tone(kind === 1 ? '#d88a8a' : '#3a2420'), 10, 7);
    for (const s of [-1, 1]) {
      eye(s, 0.42, 0.42, 1.98, 0.2);
      if (kind === 0) m.tube([at(s * 0.3, 0.85, 1.2), at(s * 0.42, 1.8, 1.1), at(s * 0.62, 2.7, 1.25)], (t) => 0.3 * size * Math.sin(0.5 + t * 2.4) + 0.02, 9, WHITE);
      else if (kind === 4) {
        plain.tube([at(s * 0.3, 0.9, 1.2), at(s * 0.9, 1.6, 1.1), at(s * 1, 2.7, 1.2)], (t) => (0.13 - 0.08 * t) * size, 7, CREAM[2] as Tone);
        for (const [a, b, c] of [[0.6, 1.25, 0.5], [0.98, 1.8, 0.6], [1.02, 2.2, 0.5]] as const) plain.tube([at(s * a, b, 1.12), at(s * (a - 0.3), b + c, 1.5)], (t) => (0.09 - 0.06 * t) * size, 6, CREAM[2] as Tone);
        m.tube([at(s * 0.6, 0.7, 1.2), at(s * 1.1, 0.85, 1.3), at(s * 1.4, 0.7, 1.4)], (t) => 0.2 * size * Math.sin(0.5 + t * 2.4) + 0.02, 8, WHITE);
      } else {
        m.ball(...at(s * 0.62, 0.92, 1.2), [0.3 * size, 0.34 * size, 0.18 * size], WHITE, 10, 7);
        if (kind === 1) plain.tube([at(s * 0.34, -0.3, 2.5), at(s * 0.5, 0, 2.75), at(s * 0.42, 0.28, 2.8)], (t) => (0.1 - 0.08 * t) * size, 7, CREAM[1] as Tone);
      }
    }
  }));
}

/** Rails for the toy train along the way: from `a` to `b` before the room's start, around x. */
export function rails(bench: Bench, x: number, a: number, b: number, y = 0): void {
  const wood = bench('wood');
  const metal = bench('metal');
  for (const i of each(Math.round((b - a) / 1.1))) box(wood, x, y + 0.02, y + 0.16, -a - (i + 0.5) * 1.1, 1.9, 0.46, nth(DARK, i * 3), 0.04, i);
  const pieces = Math.max(1, Math.round((b - a) / 6));
  for (const s of [-1, 1]) for (const i of each(pieces)) metal.beam([x + s * 0.62, y + 0.26, -mix(a, b, i / pieces)], [x + s * 0.62, y + 0.26, -mix(a, b, (i + 1) / pieces)], 0.12, 0.2, STEEL[2] as Tone, 0.03);
}

/** The engine of the toy train and its carriages, that go to +X; wheels stand on y = 0. */
function toyTrain(cars: number, size: number): THREE.Group {
  const places: [number, number, number, number][] = [];
  const g = made((bench) => {
    const paint = bench('skin');
    const gold = bench('gold');
    const p = (x: number, y: number, z: number): Point => [x * size, y * size, z * size];
    const wheels = (x: number, r: number): void => {
      for (const s of [-1, 1]) paint.lathe(p(x, r, s * 0.6), [0, 0, s], [[0, r * size], [0.14 * size, r * size], [0.15 * size, r * 0.7 * size], [0.1 * size, 0.001]], 14, IRON[0] as Tone);
    };
    const b = (x: number, low: number, high: number, wide: number, deep: number, color: Tone, bevel = 0.06): void => box(paint, x * size, low * size, high * size, 0, wide * size, deep * size, color, bevel * size);
    // The engine.
    b(0, 0.55, 0.85, 3.6, 1.5, IRON[1] as Tone);
    paint.lathe(p(-0.5, 1.45, 0), [1, 0, 0], [[0, 0.001], [0.001, 0.62 * size], [2.1 * size, 0.62 * size], [2.2 * size, 0.5 * size], [2.24 * size, 0.001]], 18, RED[1] as Tone);
    for (const x of [-0.1, 0.55, 1.2]) gold.lathe(p(x, 1.45, 0), [1, 0, 0], [[0, 0.63 * size], [0, 0.67 * size], [0.1 * size, 0.67 * size], [0.1 * size, 0.63 * size]], 18, BRASS[1] as Tone);
    b(-1.15, 0.85, 2.5, 1.2, 1.5, RED[0] as Tone);
    b(-1.15, 2.5, 2.7, 1.6, 1.8, IRON[0] as Tone);
    for (const s of [-1, 1]) box(bench('glow'), -1.15 * size, 1.75 * size, 2.3 * size, s * 0.76 * size, 0.66 * size, 0.04 * size, tone('#5a3410'), 0.01);
    paint.lathe(p(1.15, 2, 0), [0, 1, 0], [[0, 0.18 * size], [0.5 * size, 0.2 * size], [0.75 * size, 0.36 * size], [0.8 * size, 0.3 * size], [0.7 * size, 0.001]], 12, IRON[0] as Tone);
    gold.lathe(p(0.3, 2.02, 0), [0, 1, 0], [[0, 0.3 * size], [0.2 * size, 0.27 * size], [0.36 * size, 0.001]], 12, BRASS[1] as Tone);
    gold.lathe(p(1.72, 1.6, 0), [1, 0, 0], [[0, 0.1 * size], [0.1 * size, 0.26 * size], [0.22 * size, 0.28 * size], [0.18 * size, 0.2 * size]], 12, BRASS[1] as Tone);
    places.push([1.98 * size, 1.6 * size, 0, 1.3 * size]);
    for (const [x, r] of [[-1.2, 0.5], [0.1, 0.5], [1.2, 0.34]] as const) wheels(x, r);
    for (const i of each(5)) paint.beam(p(1.8, 0.7 - i * 0.12, -0.7 + i * 0.35), p(2.25, 0.25, (-0.7 + i * 0.35) * 0.6), 0.1 * size, 0.1 * size, IRON[1] as Tone, 0.01);
    for (const i of each(cars)) {
      const x = -3.7 - i * 3.6;
      b(x, 0.55, 0.8, 3.3, 1.4, IRON[1] as Tone);
      b(x, 0.8, 2.3, 3.1, 1.5, RED[i % 2 ? 0 : 1] as Tone);
      b(x, 2.3, 2.5, 3.4, 1.8, nth([IRON[1], DARK[1]] as Tone[], i));
      for (const s of [-1, 1]) {
        for (const k of [-1, 0, 1]) box(bench('glow'), (x + k * 0.92) * size, 1.4 * size, 2.05 * size, s * 0.76 * size, 0.6 * size, 0.04 * size, tone('#6a4214'), 0.01);
        box(gold, x * size, 1.08 * size, 1.17 * size, s * 0.76 * size, 3 * size, 0.04 * size, BRASS[1] as Tone, 0.01);
      }
      for (const k of [-1, 1]) wheels(x + k * 0.95, 0.32);
      b(x + 1.75, 0.6, 0.72, 0.4, 0.2, IRON[0] as Tone, 0.02);
    }
  });
  g.add(flames(places, '#ffd070'));
  return g;
}

/** The train that shuttles beside the table: one can ride on its carriages. The engine is in front of them. */
export const toytrain: PieceMaker = () => {
  const train = toyTrain(3, 1);
  train.rotation.y = Math.PI / 2;
  train.position.set(0, -2.5, -7.3);
  return group(train);
};

/** Pots, plates and candles on a shelf at the height `y`, from x0 to x1. Returns the flames. */
export function onShelf(bench: Bench, x0: number, x1: number, y: number, z: number, kinds: readonly ('plate' | 'candle' | 'jar' | 'mug' | 'pine')[]): [number, number, number, number][] {
  const lit: [number, number, number, number][] = [];
  kinds.forEach((kind, i) => {
    const x = mix(x0, x1, (i + 0.5) / kinds.length);
    if (kind === 'plate') bench('skin').lathe([x, y + 0.75, z - 0.2], [0, 0.22, 1], [[0, 0.3], [0.06, 0.7], [0.12, 0.76], [0.08, 0.5], [0.06, 0.001]], 18, (t) => (t > 0.35 && t < 0.7 ? tone('#3a62a8') : (CREAM[1] as Tone)));
    else if (kind === 'candle') {
      bench('gold').lathe([x, y, z], [0, 1, 0], [[0, 0.36], [0.08, 0.32], [0.2, 0.1], [0.6, 0.14], [0.8, 0.1], [0.9, 0.24], [0.96, 0.22]], 12, BRASS[1] as Tone);
      const [a, b, c] = candle(bench('cap|matt'), x, y + 0.92, z, 0.95);
      lit.push([a, b, c, 0.75]);
    } else if (kind === 'jar') bench('skin').lathe([x, y, z], [0, 1, 0], [[0, 0.36], [0.1, 0.46], [0.6, 0.48], [0.8, 0.34], [0.86, 0.4], [1, 0.38], [1.06, 0.14], [1.16, 0.001]], 13, tone(nth(['#c8562c', '#3a6a5a', '#c89a3a'], i)));
    else if (kind === 'mug') {
      bench('metal').lathe([x, y, z], [0, 1, 0], [[0, 0.32], [0.08, 0.34], [0.66, 0.28], [0.72, 0.3], [0.7, 0.24], [0.3, 0.22]], 12, SILVER[2] as Tone);
      bench('metal').tube([[x + 0.27, y + 0.6, z], [x + 0.55, y + 0.5, z], [x + 0.3, y + 0.16, z]], 0.05, 5, SILVER[0] as Tone);
    } else for (const k of [-0.3, 0.3]) bench('wood').lathe([x + k, y, z + k * 0.4], [0, 1, 0], [[0, 0.16], [0.16, 0.3], [0.46, 0.24], [0.72, 0.001]], 9, DARK[3] as Tone, (t, a) => 1 + 0.16 * Math.sin(a * 5 + t * 14));
  });
  return lit;
}

/** A balustrade along X from x0 to x1 (its front to +Z), on a floor at the heights `y0` and `y1`. */
export function balustrade(bench: Bench, x0: number, x1: number, y0: number, y1: number, z: number, o: { tall?: number; tones?: readonly Tone[]; posts?: boolean } = {}): void {
  const { tall = 2.6, tones = DARK, posts = true } = o;
  const wood = bench('wood');
  const wide = x1 - x0;
  const count = Math.max(2, Math.round(wide / 0.95));
  const y = (k: number): number => mix(y0, y1, k);
  for (const i of each(count)) {
    const k = (i + 0.5) / count;
    wood.lathe([mix(x0, x1, k), y(k) + 0.2, z], [0, 1, 0], [[0, 0.17], [tall * 0.14, 0.12], [tall * 0.34, 0.25], [tall * 0.52, 0.11], [tall * 0.82, 0.16], [tall * 0.86, 0.1]], 7, nth(tones, 1));
  }
  wood.beam([x0, y0 + 0.12, z], [x1, y1 + 0.12, z], 0.34, 0.5, nth(tones, 0), 0.07);
  wood.beam([x0, y0 + tall, z], [x1, y1 + tall, z], 0.36, 0.72, nth(tones, 3), 0.12);
  if (!posts) return;
  const bays = Math.max(1, Math.round(wide / 9));
  for (const i of each(bays + 1)) {
    const k = i / bays;
    const x = mix(x0, x1, k);
    box(wood, x, y(k) - 0.1, y(k) + tall + 0.35, z, 0.62, 0.62, nth(tones, 0), 0.08, i);
    wood.ball(x, y(k) + tall + 0.72, z, 0.36, nth(tones, 3), 10, 7);
  }
}
