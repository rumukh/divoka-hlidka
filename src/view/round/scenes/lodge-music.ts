import * as THREE from 'three';

import type { Mesher, Point, Tone } from '../../mesher';
import { canvas, printed } from '../../scenes/books-print';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import { armchair, balustrade, sideboard } from './lodge-furniture';
import { alive, type Bench, box, BRASS, COPPER, CREAM, curved, damask, DARK, each, GREEN, IRON, made, mix, nightPane, nth, OAK, RED, ring, runner, sheet, TAU } from './lodge-kit';
import { polished, portrait, type Room, type WallLook } from './lodge-rooms';
import { sconce } from './lodge-salon';
import type { LodgeSite } from './lodge-site';

/** The music room: drums, a piano whose keys are as wide as a path, a gramophone like a merry-go-round, and an organ at the end. */

const TEAL = [tone('#2f7f7c'), tone('#3f9a94'), tone('#1f5a5c'), tone('#7cc4ba')] as const;
const IVORY = [tone('#e8dcc0'), tone('#f4ead2'), tone('#cdbf9e'), tone('#fff8e8')] as const;
/** White keys are darker than one thinks: so much light falls on them. */
const KEY = [tone('#bfb195'), tone('#a89a7e')] as const;
const EBONY = [tone('#1c1a22'), tone('#2a2730'), tone('#121016'), tone('#3e3a46')] as const;

// ------------------------------------------------------------------------------------- the drums

/** A drum with cords around it. Its skin throws her up. */
export const drum: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.04;
  const tall = solid.top - solid.bottom;
  const color = (solid.id % 2 ? RED[1] : TEAL[0]) as Tone;
  return made((bench) => {
    const m = bench('skin');
    const gold = bench('gold');
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, r * 0.96], [tall - 0.1, r * 0.96]], 40, color);
    bench('cloth').lathe([0, -0.14, 0], [0, 1, 0], [[0, r * 0.98], [0.1, r * 0.96], [0.14, r * 0.8], [0.14, 0.001]], 40, IVORY[1]);
    // A ring where the sticks have hit it for years.
    bench('cloth').lathe([0, 0.005, 0], [0, 1, 0], [[0, r * 0.42], [0.002, r * 0.3], [0.001, 0.001]], 30, IVORY[2]);
    for (const y of [-0.32, -tall + 0.02]) m.lathe([0, y, 0], [0, 1, 0], [[0, r * 0.97], [0.02, r * 1.05], [0.34, r * 1.05], [0.36, r * 0.97]], 40, IVORY[1]);
    const count = 14;
    const on = (a: number, y: number): Point => [Math.cos(a) * r * 1.0, y, Math.sin(a) * r * 1.0];
    for (const i of each(count)) {
      const [a, b, c] = [(i / count) * TAU, ((i + 0.5) / count) * TAU, ((i + 1) / count) * TAU];
      gold.tube([on(a, -0.3), on(b, -tall + 0.3)], 0.055, 4, BRASS[1] as Tone);
      gold.tube([on(b, -tall + 0.3), on(c, -0.3)], 0.055, 4, BRASS[1] as Tone);
      gold.ball(...on(a, -0.16), 0.11, BRASS[3] as Tone, 7, 5);
    }
  });
};

// ------------------------------------------------------------------------------------- the piano

/** Black keys lie between these white ones, counted from C. */
const BLACK = [0, 1, 3, 4, 5] as const;

/** A white key across the way, with a black one behind it. It goes down when she jumps from it. */
export const key: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const number = Math.round(solid.s / (d * 2 + 0.1));
  const white = made((bench) => {
    const m = bench(polished('skin', 0.5, 'ivory'));
    box(m, -1.8, -0.8, 0, 0, w * 2 + 3.6, d * 2 - 0.12, KEY[0], 0.16);
    box(m, w - 0.02, -0.8, -0.1, 0, 0.2, d * 2 - 0.3, KEY[1], 0.06);
  });
  const black = (BLACK as readonly number[]).includes(number % 7) ? made((bench) => box(bench(polished('skin', 0.6, 'ebony')), -w - 1.6, -0.5, 0.62, -d, 4.4, d * 1.05, EBONY[0], 0.2)) : null;
  return alive(group(white, black), [white], (_now, _dt, _away, kick) => {
    white.position.y = -0.3 * kick * kick;
  });
};

/** What Nimrod has composed: a march for himself. There are no pauses in it. */
const score = (): string =>
  printed(
    'score',
    () => {
      const [w, h] = [576, 1024];
      const pen = canvas(w, h, '#f6ecd2');
      pen.strokeStyle = pen.fillStyle = '#2a2226';
      pen.textAlign = 'center';
      pen.font = "bold 34px Georgia, 'Times New Roman', serif";
      pen.fillText('NIMRODŮV POCHOD', w / 2, 58);
      for (const j of each(8)) {
        const y = 100 + j * 114;
        pen.lineWidth = 2.5;
        for (const k of each(5)) {
          pen.beginPath();
          pen.moveTo(34, y + k * 13);
          pen.lineTo(w - 34, y + k * 13);
          pen.stroke();
        }
        // A treble clef, roughly.
        pen.lineWidth = 5;
        pen.beginPath();
        pen.arc(58, y + 34, 11, 0, TAU * 0.8);
        pen.moveTo(60, y + 62);
        pen.quadraticCurveTo(54, y + 20, 66, y - 8);
        pen.stroke();
        let last: [number, number] | null = null;
        for (const i of each(13)) {
          const x = 104 + i * 34;
          const at = y + 8 + 6.5 * Math.round(3.4 + 3.2 * Math.sin(i * 0.9 + j * 1.7));
          pen.beginPath();
          pen.ellipse(x, at, 9, 6.6, -0.35, 0, TAU);
          pen.fill();
          pen.lineWidth = 3;
          pen.beginPath();
          pen.moveTo(x + 8, at);
          pen.lineTo(x + 8, at - 38);
          pen.stroke();
          if (i % 2 && last) {
            pen.lineWidth = 8;
            pen.beginPath();
            pen.moveTo(last[0] + 8, last[1] - 38);
            pen.lineTo(x + 8, at - 38);
            pen.stroke();
          }
          last = i % 2 ? null : [x, at];
        }
      }
      pen.fillStyle = 'rgba(150, 100, 40, 0.12)';
      pen.fillRect(0, 0, w, h);
      return pen.canvas;
    },
    { fromTop: true },
  );

/** The music lies on a slanting desk: a ramp. */
export const pianolid: PieceMaker = (solid) => {
  const { halfX: w, halfS: l, riseS } = solid;
  const inner = made((bench) => {
    const wood = bench(polished('wood', 0.4));
    const long = l * Math.hypot(1, riseS);
    box(wood, 0, -0.6, -0.06, 0, w * 2 + 0.6, long * 2 + 0.3, DARK[1] as Tone, 0.16);
    for (const s of [-1, 1]) {
      sheet(bench, `cloth|${score()}`, s < 0 ? -w + 0.25 : 0.04, s < 0 ? -0.04 : w - 0.25, -long + 0.3, long - 0.4, 0.004);
      box(bench('gold'), s * (w + 0.12), -0.3, 0.16, 0, 0.3, long * 2 + 0.2, BRASS[1] as Tone, 0.08);
    }
    box(wood, 0, -0.5, 0.2, long + 0.1, w * 2 + 0.7, 0.4, DARK[3] as Tone, 0.1, 2);
  });
  inner.rotation.x = Math.atan(riseS);
  return group(inner);
};

// ------------------------------------------------------------------------------- the gramophone

const grooves = (): string =>
  printed(
    'grooves',
    () => {
      const n = 1024;
      const pen = canvas(n, n, '#17151c');
      const m = n / 2;
      for (let r = 170; r < 500; r += 3) {
        pen.strokeStyle = r % 60 < 5 ? 'rgba(90, 88, 104, 0.9)' : `rgba(${r % 6 ? '60, 58, 72' : '20, 18, 26'}, 0.55)`;
        pen.lineWidth = 1.4;
        pen.beginPath();
        pen.arc(m, m, r, 0, TAU);
        pen.stroke();
      }
      // What it mirrors: two wedges of light, so that one sees it turn.
      for (const a of [0.5, 0.5 + Math.PI]) {
        const light = pen.createConicGradient(a - 0.45, m, m);
        light.addColorStop(0, 'rgba(255, 236, 200, 0)');
        light.addColorStop(0.07, 'rgba(255, 236, 200, 0.34)');
        light.addColorStop(0.14, 'rgba(255, 236, 200, 0)');
        light.addColorStop(1, 'rgba(255, 236, 200, 0)');
        pen.fillStyle = light;
        pen.beginPath();
        pen.arc(m, m, 505, 0, TAU);
        pen.fill();
      }
      pen.fillStyle = '#b02030';
      pen.beginPath();
      pen.arc(m, m, 168, 0, TAU);
      pen.fill();
      pen.strokeStyle = pen.fillStyle = '#f2cf86';
      pen.lineWidth = 6;
      pen.beginPath();
      pen.arc(m, m, 152, 0, TAU);
      pen.stroke();
      pen.textAlign = 'center';
      pen.font = "bold 44px Georgia, 'Times New Roman', serif";
      pen.fillText('NIMROD', m, m - 58);
      pen.font = "italic 27px Georgia, 'Times New Roman', serif";
      pen.fillText('zpívá sám sobě', m, m + 86);
      pen.beginPath();
      pen.arc(m, m, 17, 0, TAU);
      pen.fill();
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

/** The record turns, and whoever stands on its left half is carried on. This half draws all of it. */
export const record: PieceMaker = (solid) => {
  const r = solid.halfS;
  const tall = solid.top - solid.bottom;
  const x = solid.halfX;
  const chest = made((bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    const w = r * 1.04;
    box(wood, x, -tall + 0.5, -0.62, 0, w * 2, w * 2, DARK[1] as Tone, 0.2);
    box(wood, x, -tall, -tall + 0.7, 0, w * 2 + 0.7, w * 2 + 0.7, DARK[3] as Tone, 0.2, 2);
    box(wood, x, -0.95, -0.45, 0, w * 2 + 0.7, w * 2 + 0.7, DARK[3] as Tone, 0.18, 4);
    for (const s of [-1, 1]) for (const k of [-1, 1]) {
      gold.ball(x + s * w, -0.4, k * w, 0.42, BRASS[1] as Tone, 11, 8);
      box(wood, x + s * w * 0.5, -tall + 1, -1.3, k * w, w * 0.86, 0.3, OAK[2] as Tone, 0.18, s + k);
      box(wood, x + k * w, -tall + 1, -1.3, s * w * 0.5, 0.3, w * 0.86, OAK[2] as Tone, 0.18, s - k);
    }
    // The crank, and the arm with the needle.
    gold.tube([[x + w, -2.2, 2], [x + w + 1.6, -2.2, 2], [x + w + 1.6, -0.8, 2], [x + w + 2.4, -0.8, 2]], 0.17, 7, BRASS[0] as Tone);
    wood.ball(x + w + 2.7, -0.8, 2, 0.42, RED[1] as Tone, 10, 8);
    gold.lathe([x + w * 0.86, -0.4, -w * 0.86], [0, 1, 0], [[0, 0.8], [0.3, 0.7], [0.5, 0.4], [1.3, 0.34], [1.5, 0.5], [1.7, 0.001]], 16, BRASS[1] as Tone);
    gold.tube([[x + w * 0.86, 0.8, -w * 0.86], [x + w * 0.94, 0.9, -w * 0.2], [x + w * 0.62, 0.7, w * 0.22]], (t) => 0.26 - 0.06 * t, 9, BRASS[1] as Tone);
    gold.lathe([x + w * 0.6, 0.2, w * 0.26], [0, 1, 0], [[0, 0.1], [0.06, 0.5], [0.5, 0.52], [0.56, 0.001]], 16, BRASS[3] as Tone);
  });
  const disc = made((bench) => {
    const m = bench(`skin|${grooves()}`);
    const count = 48;
    const rim = each(count + 1).map((i) => {
      const a = (i / count) * TAU;
      return m.vertex(Math.cos(a) * r, 0, Math.sin(a) * r, 0, 1, 0, 0.5 + Math.cos(a) * 0.49, 0.5 + Math.sin(a) * 0.49, tone('#ffffff'));
    });
    const middle = m.vertex(0, 0, 0, 0, 1, 0, 0.5, 0.5, tone('#ffffff'));
    for (const i of each(count)) m.triangle(middle, rim[i + 1] as number, rim[i] as number);
    bench('skin').lathe([0, -0.36, 0], [0, 1, 0], [[0, r * 0.98], [0.02, r], [0.34, r], [0.36, r * 0.99]], count, EBONY[1]);
    bench('gold').lathe([0, 0, 0], [0, 1, 0], [[0, 0.3], [0.5, 0.26], [0.6, 0.001]], 12, BRASS[1] as Tone);
  });
  disc.position.x = x;
  const speed = ((solid.belt?.s ?? 0) / (r * 0.5)) * -1;
  return alive(group(chest, disc), [disc], (now) => void (disc.rotation.y = now * speed));
};
export const recordhalf: PieceMaker = () => new THREE.Group();

/** The horn lies on its back, with its mouth up: what comes out of it carries her. */
function horn(bench: Bench, x: number, z: number, from: number): void {
  const gold = bench('gold');
  const petals = 14;
  const wave = (t: number, a: number): number => 1 + 0.05 * Math.max(0, t - 0.4) * 1.6 * Math.cos(a * petals);
  gold.lathe([x, 0.5, z], [0, 1, 0], curved([[0, 1], [0.6, 1.3], [1.4, 2.2], [2.2, 3.7], [2.8, 5.2], [3, 6.2], [2.86, 6.4]]), 84, (t) => nth(BRASS, t > 0.9 ? 3 : t > 0.6 ? 1 : t > 0.3 ? 0 : 2), wave);
  // Its inside, a little darker.
  bench('metal').lathe([x, 0.56, z], [0, 1, 0], curved([[2.94, 6.2], [2.7, 5.1], [2.14, 3.6], [1.36, 2.1], [0.6, 1.2], [0.1, 0.9]]), 84, (t) => nth([BRASS[1], BRASS[0], BRASS[2], COPPER[2]] as Tone[], Math.floor(t * 3.9)), (t, a) => wave(1 - t, a));
  gold.tube([[x, 0.9, z + 0.6], [x, 0.7, z + 3], [x, 1, from - 2.6], [x, 2.4, from - 0.6], [x, 2.9, from + 0.6]], (t) => 1.1 - 0.55 * t, 18, (t) => nth(BRASS, t < 0.3 ? 2 : 0));
  for (const t of [0.3, 0.6]) gold.lathe([x, 0.8, mix(z + 1, from - 1, t)], [0, 0, 1], [[0, 1.02 - 0.4 * t], [0.05, 1.2 - 0.4 * t], [0.3, 1.2 - 0.4 * t], [0.35, 1.02 - 0.4 * t]], 18, BRASS[3] as Tone);
}

// ---------------------------------------------------------------------------- the instruments

/** A violin, or a double bass: only its size tells. It leans a little; its back is to the wall. */
function fiddle(bench: Bench, k: number, color: Tone): void {
  const m = bench(polished('wood', 0.4));
  // Wide hips, a waist, and narrower shoulders.
  const half = curved([[0, 0.3], [0.06, 0.8], [0.2, 1.12], [0.36, 0.98], [0.5, 0.66], [0.6, 0.68], [0.76, 0.9], [0.9, 0.72], [0.97, 0.34], [1, 0.14]], 3);
  const outline = (y: number): number => {
    const i = Math.max(1, half.findIndex(([at]) => at >= y));
    const [[y0, r0], [y1, r1]] = [half[i - 1], half[i]] as [[number, number], [number, number]];
    return k * mix(r0, r1, (y - y0) / Math.max(1e-6, y1 - y0));
  };
  const rows = 26;
  const [low, tall] = [0.4 * k, 3.6 * k];
  for (const i of each(rows)) {
    const [y0, y1] = [i / rows, (i + 1) / rows];
    const [a, b] = [Math.max(0.05, outline(y0)), Math.max(0.05, outline(y1))];
    const at = (x: number, y: number, z: number): Point => [x, low + y * tall, z];
    m.quad([at(-a, y0, 0.42 * k), at(a, y0, 0.42 * k), at(b, y1, 0.42 * k), at(-b, y1, 0.42 * k)], color, 1);
    for (const s of [-1, 1]) m.quad(s > 0 ? [at(a, y0, 0.42 * k), at(a, y0, 0), at(b, y1, 0), at(b, y1, 0.42 * k)] : [at(-a, y0, 0), at(-a, y0, 0.42 * k), at(-b, y1, 0.42 * k), at(-b, y1, 0)], color, 0.72);
  }
  const dark = bench('skin');
  box(m, 0, low + tall * 0.94, low + tall * 1.7, 0.5 * k, 0.32 * k, 0.24 * k, EBONY[1], 0.05);
  m.tube(each(10).map((i): Point => [0, low + tall * 1.72 + Math.sin((i / 9) * TAU * 0.8) * 0.2 * k, 0.5 * k + (0.2 - Math.cos((i / 9) * TAU * 0.8) * 0.2) * k]), 0.12 * k, 7, DARK[3] as Tone);
  for (const s of [-1, 1]) {
    for (const y of [1.62, 1.68]) m.tube([[0, low + tall * y, 0.44 * k], [s * 0.42 * k, low + tall * y, 0.44 * k]], 0.05 * k, 6, EBONY[1]);
    dark.tube(each(9).map((i): Point => [s * (0.42 + 0.1 * Math.sin((i / 8 - 0.5) * 5)) * k, low + tall * (0.36 + 0.028 * i), 0.44 * k]), 0.035 * k, 5, EBONY[2]);
    for (const q of [-0.05, 0.05]) bench('gold').tube([[s * 0.05 * k + q * k, low + tall * 0.2, 0.52 * k], [s * 0.05 * k + q * k, low + tall * 0.42, 0.66 * k], [s * 0.04 * k + q * 0.6 * k, low + tall * 1.62, 0.64 * k]], 0.012 * k, 3, BRASS[3] as Tone);
  }
  box(m, 0, low + tall * 0.4, low + tall * 0.45, 0.52 * k, 0.5 * k, 0.12 * k, OAK[3] as Tone, 0.02);
  bench('metal').tube([[0, 0, 0.2 * k], [0, low + 0.1, 0.2 * k]], 0.05 * k, 6, IRON[3] as Tone);
}

/** A golden harp. */
function harp(bench: Bench, k: number): void {
  const gold = bench('gold');
  const p = (x: number, y: number): Point => [x * k, y * k, 0];
  gold.tube([p(-1.5, 0.4), p(-1.5, 3), p(-1.5, 6)], 0.24 * k, 12, BRASS[1] as Tone, { bump: (_t, a) => 1 + 0.08 * Math.cos(a * 8) });
  gold.tube([p(-1.5, 6), p(-0.9, 6.5), p(0, 5.9), p(1, 5.1), p(2, 5.3)], (t) => (0.3 - 0.06 * t) * k, 10, BRASS[0] as Tone);
  gold.tube([p(2.1, 5.2), p(1, 2.8), p(-0.6, 0.5)], (t) => (0.34 + 0.24 * t) * k, 12, BRASS[2] as Tone);
  bench('wood').lathe([-0.9 * k, 0, 0], [0, 1, 0], [[0, 1.1 * k], [0.3 * k, 1 * k], [0.44 * k, 0.7 * k], [0.5 * k, 0.001]], 16, DARK[1] as Tone);
  for (const i of each(16)) {
    const t = i / 15;
    const [x, top] = [mix(-1.1, 1.8, t), mix(6.2, 5.2, t) - 0.4 * Math.sin(t * Math.PI)];
    const foot = mix(0.9, 4.9, t);
    bench('cloth').tube([p(x, foot), p(x, top)], 0.02 * k, 3, i % 7 === 0 ? (RED[3] as Tone) : IVORY[3]);
  }
  gold.lathe([-1.5 * k, 6 * k, 0], [0, 1, 0], [[0, 0.3 * k], [0.3 * k, 0.42 * k], [0.7 * k, 0.2 * k], [0.9 * k, 0.001]], 12, BRASS[3] as Tone);
}

/** A trumpet or a hunting horn on a stand. */
function bugle(bench: Bench, k: number): void {
  const gold = bench('gold');
  bench('metal').lathe([0, 0, 0], [0, 1, 0], [[0, 0.9 * k], [0.12 * k, 0.8 * k], [0.2 * k, 0.12 * k], [2.4 * k, 0.09 * k]], 14, IRON[1] as Tone);
  const loop = each(29).map((i): Point => {
    const a = (i / 28) * TAU * 1.12 - 0.6;
    return [Math.cos(a) * 1.2 * k, (3.6 + Math.sin(a) * 1.2) * k, (i / 28 - 0.5) * 0.4 * k];
  });
  gold.tube(loop, (t) => (0.11 + 0.1 * t) * k, 9, (t) => nth(BRASS, t > 0.5 ? 1 : 0));
  const [x, y, z] = loop.at(-1) as Point;
  gold.lathe([x, y, z], [-0.5, 0.9, 0.3], curved([[0, 0.2 * k], [0.5 * k, 0.3 * k], [1 * k, 0.6 * k], [1.2 * k, 1.1 * k], [1.16 * k, 1.16 * k]]), 22, BRASS[1] as Tone);
}

/** A stand with music on it. */
function musicStand(bench: Bench, k: number): void {
  const m = bench('metal');
  for (const i of each(3)) m.tube([[0, 1 * k, 0], [Math.cos((i / 3) * TAU) * 0.9 * k, 0, Math.sin((i / 3) * TAU) * 0.9 * k]], 0.06 * k, 5, BRASS[2] as Tone);
  m.tube([[0, 0.9 * k, 0], [0, 3.4 * k, 0]], 0.07 * k, 6, BRASS[0] as Tone);
  m.beam([0, 3 * k, 0.2 * k], [0, 4.6 * k, -0.3 * k], 2 * k, 0.08 * k, BRASS[1] as Tone, 0.02);
  bench('cloth').beam([0, 3.1 * k, 0.28 * k], [0, 4.5 * k, -0.16 * k], 1.7 * k, 0.04 * k, IVORY[1], 0.01);
}

/** The organ: pipes from wall to wall, the longest ones in the middle. */
function organ(bench: Bench, half: number, low: number, high: number): void {
  const wood = bench('wood');
  const gold = bench('gold');
  const metal = bench('metal');
  box(wood, 0, low, low + 3.4, 0.7, half * 2, 3, DARK[1] as Tone, 0.2);
  box(wood, 0, low + 3.2, low + 4, 1, half * 2 + 0.4, 3.6, DARK[3] as Tone, 0.2, 2);
  for (const s of [-1, 1]) for (const i of each(3)) box(wood, s * (2.8 + i * 4.2), low + 0.6, low + 2.8, 2.3, 3.2, 0.3, OAK[2] as Tone, 0.18, i + s);
  const count = 31;
  const pitch = ((half - 0.6) * 2) / count;
  for (const i of each(count)) {
    const t = Math.abs(i - (count - 1) / 2) / ((count - 1) / 2);
    const wave = 0.5 + 0.5 * Math.cos(t * TAU * 1.5);
    const long = (high - low - 5.4) * (0.5 + 0.5 * wave * (1 - 0.35 * t));
    const x = (i - (count - 1) / 2) * pitch;
    const r = pitch * (0.36 + 0.1 * wave);
    const shine = nth([BRASS[1], BRASS[3], BRASS[0]] as Tone[], i);
    gold.lathe([x, low + 4, 1.4], [0, 1, 0], [[0, 0.08], [1.1, r], [1.12, r], [long, r], [long + 0.02, r * 0.86], [long - 0.4, 0.001]], 12, shine);
    metal.lathe([x, low + 5.4, 1.4 + r * 0.82], [0, 0.2, 1], [[0, r * 0.62], [0.04, r * 0.5], [0.06, 0.001]], 9, IRON[2] as Tone);
  }
  for (const y of [low + 4.9, low + 4 + (high - low - 5.4) * 0.44]) box(wood, 0, y, y + 0.5, 1.6, half * 2, 1.6, DARK[0] as Tone, 0.12, y);
  for (const s of [-1, 1]) {
    box(wood, s * (half + 0.3), low, high - 0.4, 1, 1.6, 3.4, DARK[1] as Tone, 0.2, s);
    gold.lathe([s * (half + 0.3), high - 0.4, 1.2], [0, 1, 0], curved([[0, 0.9], [0.3, 1], [0.8, 0.5], [1.4, 0.7], [2.2, 0.001]]), 14, BRASS[1] as Tone);
  }
}

/** A metronome that beats time for nobody. */
function metronome(site: LodgeSite, room: Room, s: number, x: number, y: number, from: number, to: number): void {
  const root = made((bench) => {
    const wood = bench(polished('wood', 0.4));
    for (const i of each(4)) {
      const a = (i / 4) * TAU + Math.PI / 4;
      const b = a + TAU / 4;
      const [r, q] = [1.7, 0.7];
      wood.quad([[Math.cos(b) * r, 0, Math.sin(b) * r], [Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * q, 4.4, Math.sin(a) * q], [Math.cos(b) * q, 4.4, Math.sin(b) * q]], nth(DARK, i % 2 ? 1 : 3));
    }
    box(wood, 0, -0.2, 0.2, 0, 2.7, 2.7, DARK[0] as Tone, 0.1);
    box(bench('cloth'), 0, 0.7, 3.6, 0.86, 0.6, 0.06, IVORY[1], 0.01);
    wood.crystal([0, 4.4, 0], [0, 1, 0], 0.7, 0.72, 4, DARK[3] as Tone, DARK[3] as Tone, Math.PI / 4, 0.5);
  });
  const rod = made((bench) => {
    bench('metal').tube([[0, 0, 0], [0, 3.4, 0]], 0.05, 5, BRASS[3] as Tone);
    box(bench('gold'), 0, 2, 2.5, 0, 0.5, 0.2, BRASS[1] as Tone, 0.05);
  });
  rod.position.set(0, 0.5, 1.06);
  root.add(rod);
  site.loose(root, [s, x, room.floor + y], from, to);
  site.tick(from, to, (now) => void (rod.rotation.z = 0.5 * Math.sin(now * Math.PI)));
}

// -------------------------------------------------------------------------------------- the room

/** A row of lights along the edge of a balcony. */
function lights(m: Mesher, glow: Mesher, x0: number, x1: number, y: number, z: number): void {
  const count = Math.round(Math.abs(x1 - x0) / 3.2);
  m.tube([[x0, y, z], [x1, y, z]], 0.06, 5, BRASS[2] as Tone);
  for (const i of each(count)) {
    const x = mix(x0, x1, (i + 0.5) / count);
    glow.ball(x, y - 0.24, z + 0.05, 0.22, tone('#d89a40'), 9, 7);
  }
}

export function music(site: LodgeSite): void {
  const zone = site.span('music');
  const [half, top] = [20, 31];
  const room = site.room(zone.from, zone.to - 6, half, top, { seen: [zone.from - 34, zone.to + 22] });
  const at = (s: number): number => zone.from + 14 + s;
  const z = (s: number): number => -(14 + s);
  const look: WallLook = { wood: [IVORY[0], IVORY[1], IVORY[2], IVORY[3]] as Tone[], panel: 5, paper: `plaster|${damask('#2f7f7c')}`, bay: 16 };
  room.floorboards(polished('parquet', 0.5), tone('#c0905c'));
  room.carpet(`cloth|${runner('#1f6a6c', 8)}`, 8, 2, 20);
  room.carpet(`cloth|${runner('#1f6a6c', 9)}`, 9, 150, room.long - 2);
  const panes = [34, 78, 122, 172].map((s) => ({ at: at(s), wide: 9, low: 4.6, high: 23 }));
  room.wall('left', look, panes);
  room.wall('right', look, panes);
  room.wall('back', look, [{ at: 0, wide: 12.6, low: 0, high: 11.4 }]);
  room.doorway('back', 0, 12.6, 11.4, IVORY);
  room.wall('end', look, [{ at: 0, wide: 13, low: 0, high: 11.4 }]);
  room.doorway('end', 0, 13, 11.4, IVORY, { crown: false });
  room.ceiling([IVORY[2], IVORY[0], tone('#9a8c70')], 15);
  const right = nightPane(-18, site.point(at(150), 90, room.floor + 50), 6);
  const left = nightPane(-18, site.point(at(420), -160, room.floor + 90), 1);
  for (const pane of panes) {
    room.window('right', { ...pane, curtain: [TEAL[0], TEAL[2]], panes: [4, 7] }, IVORY, right);
    room.window('left', { ...pane, curtain: [TEAL[0], TEAL[2]], panes: [4, 7] }, IVORY, left);
  }

  // The body of the piano beside its keys, on turned legs, and its open lid.
  const piano = room.place(undefined, [0, 0, z(45)]);
  const black = piano.bench(polished('skin', 0.6, 'ebony'));
  const [a, b] = [21.2, -21.2];
  box(black, -1.8, 3.6, 4.5, 0, 12.4, a - b, EBONY[1], 0.16);
  for (const e of [a, b]) box(black, -1.8, 3.6, 6.4, e + Math.sign(e) * 0.7, 12.4, 1.6, EBONY[0], 0.2);
  box(black, -9.4, 3.6, 8.6, 0, 3.4, a - b + 3, EBONY[0], 0.24);
  box(black, -14.2, 3.6, 7.6, -1, 7, a - b - 2, EBONY[0], 0.4);
  black.beam([-10.8, 8.4, -1], [-18.6, 17, -1], 0.4, a - b - 3, EBONY[1], 0.12);
  piano.bench('gold').tube([[-12.6, 7.8, 6], [-14.6, 12.6, 6]], 0.13, 6, BRASS[1] as Tone);
  box(piano.bench('gold'), -7.66, 6.6, 7.4, 0, 0.1, 9, BRASS[1] as Tone, 0.04);
  for (const x of [-8.6, 3.2]) for (const e of [18, 0, -18]) black.lathe([x, 0, e], [0, 1, 0], curved([[0, 0.5], [0.2, 0.62], [0.5, 0.3], [1.6, 0.42], [2.8, 0.78], [3.6, 0.9]]), 14, EBONY[1]);
  // Strings and hammers below the lid.
  for (const i of each(16)) piano.bench('gold').tube([[-11, 7.7, 17 - i * 2.2], [-17.4, 7.7, 16 - i * 2.2]], 0.05, 4, BRASS[3] as Tone);
  // Legs below the desk with the music.
  const desk = room.place(undefined, [0, 0, z(73.6)]);
  for (const [s, x] of [[6, -3.6], [6, 3.6], [-6, -3.6], [-6, 3.6]] as const) desk.bench('wood').lathe([x, 0, s], [0, 1, 0], curved([[0, 0.5], [0.3, 0.6], [0.8, 0.3], [4, 0.44], [7.4 - s * 0.34, 0.34]]), 12, DARK[1] as Tone);

  // The horn of the gramophone, and the draft that comes out of it.
  const brass = room.place(undefined, [0, 0, z(125.5)]);
  horn(brass.bench, 0, 0, 8.6);

  // The orchestra along the walls.
  const put = (s: number, x: number, turn: number, build: (bench: Bench) => void): void => build(room.place(undefined, [x, 0, z(s)], turn).bench);
  const [L, R] = [Math.PI / 2, -Math.PI / 2];
  for (const [s, x, k, color] of [[14, 17.4, 2.4, tone('#a85a2a')], [56, 17, 1.9, tone('#b8702f')], [98, -17.4, 2.5, tone('#8a4420')], [104, -17.2, 1.7, tone('#b06428')], [148, 17.2, 2.2, tone('#a05224')], [196, -17.2, 2.4, tone('#a85a2a')], [203, -17.4, 1.6, tone('#c07a38')]] as const) put(s, x, x > 0 ? R : L, (bench) => fiddle(bench, k, color));
  for (const [s, x, k] of [[8, -15.6, 1.7], [100, 15.6, 1.8], [150, -15.4, 1.9], [212, 15.6, 1.7]] as const) put(s, x, x > 0 ? R + 0.4 : L - 0.4, (bench) => harp(bench, k));
  for (const [s, x, k] of [[64, 15.4, 1.6], [92, 16.4, 1.5], [140, -16, 1.7], [184, 16, 1.6], [190, 15.4, 1.3]] as const) put(s, x, x > 0 ? R : L, (bench) => bugle(bench, k));
  for (const [i, [s, x]] of ([[20, 13.4], [49, 13], [94, -12.8], [110, -13], [143, 12.6], [156, 13], [189, -13], [208, -13.2]] as const).entries()) put(s, x, x > 0 ? R + 0.3 * Math.sin(i * 3) : L + 0.3 * Math.sin(i * 3), (bench) => musicStand(bench, 1.3));
  for (const [s, side, turn] of [[2, 'right', 0.4], [160, 'left', 0.3], [166, 'right', -0.3], [220, 'left', -0.4]] as const) {
    const chair = room.place(side, [room.along(side, at(s)), 0, 2.8], turn);
    armchair(chair.bench, chair.add, 'cloth', TEAL[0], 0.95);
  }
  const board = room.place('left', [room.along('left', at(132)), 0, 0]);
  sideboard(board.bench, 0, 1.8, 9, 4.2, 3, IVORY);
  metronome(site, room, at(132), -half + 2.4, 4.4, zone.from - 30, zone.to);
  for (const [side, s, kind, wide] of [['left', 14, 0, 4], ['right', 100, 3, 4], ['left', 146, 5, 3.6], ['right', 198, 1, 4]] as const) portrait(room.place(side, [room.along(side, at(s)), 0, 0]).bench, 0, 14.4, wide, kind, 0.02);

  // A balcony for the audience runs around the room, with small lamps.
  for (const side of ['left', 'right'] as const) {
    const { bench } = room.place(side);
    for (const [s0, s1] of [[-12, 24], [44, 68], [88, 112], [132, 162], [182, 232]] as const) {
      const [p, q] = [room.along(side, at(s0)), room.along(side, at(s1))];
      const [x0, x1] = [Math.min(p, q), Math.max(p, q)];
      box(bench('wood'), (x0 + x1) / 2, 18.4, 19, 1.6, x1 - x0, 3.2, IVORY[0], 0.12, x0);
      box(bench('gold'), (x0 + x1) / 2, 18.2, 18.42, 3.1, x1 - x0, 0.3, BRASS[1] as Tone, 0.06);
      balustrade(bench, x0 + 0.3, x1 - 0.3, 19, 19, 2.9, { tones: IVORY });
      lights(bench('gold'), bench('glow'), x0 + 0.6, x1 - 0.6, 17.9, 3.1);
    }
  }
  const front = room.place('end');
  organ(front.bench, 15, 12.6, 30.4);
  for (const s of [-1, 1]) sconce(site, room, 'end', s * 10.6, 7.4, s > 0 ? 34 : 0, '#ffc080');
  for (const [s, side] of [[24, 'left'], [54, 'right'], [66, 'left'], [90, 'left'], [110, 'right'], [134, 'right'], [160, 'left'], [186, 'left'], [210, 'right'], [226, 'left']] as const) sconce(site, room, side, room.along(side, at(s)), 9, s % 4 === 2 ? 28 : 0, '#ffc07c');
  for (const [s, y, r, k] of [[8, 15, 50, 1], [46, 16, 52, 1.05], [84, 17, 50, 0.95], [112, 12, 46, 0.9], [140, 22, 50, 1], [165, 23, 50, 1], [200, 14, 52, 1.05], [226, 12, 40, 0.8]] as const) site.lamp(room.place(undefined, [0, y, z(s)]).at(0, 0, 0), '#ffc890', r, k, 0.05);
  for (const s of [22, 60, 200]) chandelier(room, z(s), top);
  corridor(site);
}

/** A small chandelier that nobody can reach. */
function chandelier(room: Room, z: number, top: number): void {
  const spot = room.place(undefined, [0, 24.4, z]);
  const gold = spot.bench('gold');
  gold.tube([[0, 1.4, 0], [0, top - 24.4, 0]], 0.1, 6, BRASS[2] as Tone);
  gold.lathe([0, -1, 0], [0, 1, 0], curved([[0, 0.001], [0.2, 0.5], [0.8, 0.7], [1.2, 0.3], [2, 0.4], [2.5, 0.12]]), 16, BRASS[1] as Tone);
  gold.tube(ring(0, 0, 0, 3, 30), 0.13, 7, BRASS[0] as Tone, { closed: true });
  const count = 12;
  for (const i of each(count)) {
    const [x, zz] = [Math.cos((i / count) * TAU) * 3, Math.sin((i / count) * TAU) * 3];
    if (i % 3 === 0) gold.tube([[x, 0, zz], [x * 0.5, 0.4, zz * 0.5], [0, 0.2, 0]], 0.08, 5, BRASS[0] as Tone);
    spot.bench('cap|matt').lathe([x, 0.1, zz], [0, 1, 0], [[0, 0.14], [0.8, 0.12], [0.8, 0.001]], 8, CREAM[1] as Tone);
    spot.burn([[x, 1, zz, 0.6]]);
    spot.bench('glass').lathe([x, -0.2, zz], [0, -1, 0], [[0, 0.03], [0.24, 0.1], [0.5, 0.001]], 6, CREAM[1] as Tone);
  }
}

/** Around the corner, where one hears paws. */
function corridor(site: LodgeSite): void {
  const { from, to } = site.span('landing');
  const room = site.room(from - 6, to, 8.4, 12.4, { seen: [from - 60, to + 14] });
  const look: WallLook = { wood: DARK, panel: 4.4, paper: `plaster|${damask('#7a4a34')}`, bay: 10 };
  room.floorboards(polished('parquet', 0.35), tone('#8f6242'));
  room.carpet(`cloth|${runner('#7a2a1c', 6)}`, 6, 1, room.long);
  room.wall('left', look);
  room.wall('right', look);
  room.ceiling(DARK, 8);
  for (const [i, s] of [10, 22].entries()) {
    sconce(site, room, i ? 'right' : 'left', room.along(i ? 'right' : 'left', from - 6 + s), 7.6, 28);
    portrait(room.place(i ? 'left' : 'right', [room.along(i ? 'left' : 'right', from - 6 + s), 0, 0]).bench, 0, 8, 3, i + 2, 0.03);
  }
  // Somebody has walked here with muddy paws.
  const prints = room.place(undefined, undefined, 0, false).bench('cloth');
  for (const i of each(22)) {
    const [x, zz] = [(i % 2 ? 0.5 : -0.5) + 1.3 * Math.sin(i * 0.4), -2 - i * 1.35];
    prints.ball(x, 0.09, zz, [0.2, 0.02, 0.18], GREEN[2] as Tone, 9, 4);
    for (const k of [-1, 0, 1]) prints.ball(x + k * 0.17, 0.09, zz - 0.28 + 0.05 * Math.abs(k), [0.07, 0.02, 0.09], GREEN[2] as Tone, 7, 4);
  }
}
