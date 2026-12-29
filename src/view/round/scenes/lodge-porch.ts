import * as THREE from 'three';

import type { Tone } from '../../mesher';
import { canvas, fitted, printed, star } from '../../scenes/books-print';
import { group, type PieceMaker } from '../pieces';
import { boulder, part, tone } from '../shapes';
import { type Bench, BLUE, box, BRASS, CREAM, DARK, each, GREEN, IRON, made, mix, nth, OAK, picture, RED, sheet, stagHead, tartan, TAU } from './lodge-kit';

/** What lies about in the entrance, and the stairs of the mice behind the panelling. */

const WHITE = new THREE.Color(1, 1, 1);
const LEATHER = [tone('#a4643a'), tone('#bd7a4a'), tone('#5e3018')] as const;

/** A riding boot that has fallen over and lies across the way. */
export const boot: PieceMaker = (solid) => {
  const tall = solid.top - solid.bottom;
  const r = 1.3;
  const plaid = tartan('green', '#1f5a40', '#a02030', '#f0c840', 4);
  const g = made((bench) => {
    const m = bench('skin');
    m.tube([[-4.4, 0, 0.1], [-2.8, 0, 0], [-0.6, 0, -0.06], [1.6, 0, 0], [2.7, 0, 0.1]], (t) => r * (1.02 - 0.15 * Math.sin(t * 3.1)), 24, (t) => (t > 0.4 && t < 0.6 ? LEATHER[1] : LEATHER[0]), { caps: false });
    m.ball(2.75, 0, 0.35, [1.3, 1.24, 1.3], LEATHER[0], 20, 12);
    m.tube([[2.8, 0, 0.4], [3, 0, -0.8], [3.15, 0, -2], [3.2, 0, -2.8]], (t) => 1.24 - 0.16 * t, 20, LEATHER[0]);
    m.ball(3.2, 0, -2.75, [1.06, 1.06, 0.95], LEATHER[1], 18, 11);
    // Sole and heel look to the right.
    m.beam([4.2, 0, 1.6], [4.35, 0, -3.5], 0.34, 2.3, LEATHER[2], 0.1);
    m.beam([4.5, 0, 1.6], [4.5, 0, 0.1], 0.6, 2.1, IRON[2] as Tone, 0.1);
    // A collar of tartan, and the dark inside.
    bench(`cloth|${plaid}`).lathe([-4.8, 0, 0.1], [1, 0, 0], [[0.02, r * 0.95], [0, r * 1.06], [1.3, r * 1.1], [1.36, r * 1]], 24, WHITE);
    m.lathe([-4.4, 0, 0.1], [-1, 0, 0], [[0, r * 1], [0.01, 0.001]], 20, tone('#160b08'));
    for (const x of [-2.4, 0.9]) {
      m.tube(each(17).map((i) => [x, Math.cos((i / 16) * TAU) * r * 0.98, Math.sin((i / 16) * TAU) * r * 0.98] as const), 0.13, 6, LEATHER[2], { closed: true });
      box(bench('gold'), x, r * 0.86, r * 1.02, 0, 0.7, 0.7, BRASS[1] as Tone, 0.05);
    }
  });
  g.scale.y = tall / 2 / r;
  g.position.y = -tall / 2;
  return group(g);
};

/** A bench to put on one's boots, with felt shoes for all guests below it. There have never been any guests. */
export const bench: PieceMaker = (solid, { below }) => {
  const { halfX: w, halfS: l } = solid;
  return made((bench1) => {
    const wood = bench1('wood');
    for (const i of each(3)) box(wood, mix(-w + 0.68, w - 0.68, i / 2), -0.36, 0, 0, (w * 2) / 3 - 0.05, l * 2, nth(OAK, i + 1), 0.1, i * 3);
    for (const s of [-1, 1]) {
      box(wood, 0, below, -0.3, s * (l - 1), w * 2 - 0.7, 0.5, OAK[2] as Tone, 0.12, s);
      box(wood, 0, -0.8, -0.34, s * (l - 1), w * 2 - 0.2, 0.7, DARK[3] as Tone, 0.1, s + 3);
    }
    box(wood, 0, below * 0.62, below * 0.62 + 0.2, 0, w * 2 - 1.2, l * 2 - 2.4, OAK[0] as Tone, 0.05);
    for (const i of each(5)) for (const k of [-1, 1]) {
      const z = mix(l - 2.2, -l + 2.2, i / 4) + k * 0.36;
      const felt = nth([RED[1], GREEN[3], BLUE[3], BRASS[0], RED[3]] as Tone[], i);
      const m = bench1('cloth');
      m.tube([[0.9, below + 0.24, z], [1.6, below + 0.24, z], [2.2, below + 0.22, z]], (t) => 0.3 - 0.06 * t, 9, felt);
      m.lathe([0.85, below, z], [0, 1, 0], [[0, 0.3], [0.7, 0.28], [0.72, 0.2], [0.4, 0.001]], 10, felt);
    }
  });
};

/** A round box for hats, striped, with a ribbon around it. */
export const hatbox: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = made((bench1) => {
    const m = bench1('skin');
    const stripes = 26;
    for (const i of each(stripes)) {
      const [a, b] = [(i / stripes) * TAU, ((i + 1) / stripes) * TAU];
      const at = (k: number, y: number, r: number): readonly [number, number, number] => [Math.cos(k) * r, y, Math.sin(k) * r];
      const color = i % 2 ? (CREAM[0] as Tone) : tone('#b0445c');
      m.quad([at(b, -tall, 1), at(a, -tall, 1), at(a, -0.4, 1), at(b, -0.4, 1)], color);
      m.quad([at(b, -0.5, 1.05), at(a, -0.5, 1.05), at(a, -0.06, 1.05), at(b, -0.06, 1.05)], i % 2 ? tone('#b0445c') : (CREAM[1] as Tone), 1.05);
    }
    m.lathe([0, -0.06, 0], [0, 1, 0], [[0, 1.05], [0.06, 1], [0.06, 0.001]], 40, tone('#c85a70'));
    const gold = bench1('cloth');
    for (const turn of [0, Math.PI / 2]) gold.beam([Math.cos(turn) * -1.05, 0.02, Math.sin(turn) * 1.05], [Math.cos(turn) * 1.05, 0.02, Math.sin(turn) * -1.05], 0.05, 0.05, BRASS[1] as Tone, 0.01);
  });
  g.scale.set(w, 1, d);
  // The bow is not stretched with the box.
  const bow = made((bench1) => {
    const m = bench1('cloth');
    for (const s of [-1, 1]) {
      m.tube([[0, 0.05, 0], [s * 0.6, 0.42, 0.1], [s * 1.05, 0.22, 0], [s * 0.6, 0.1, -0.12], [0, 0.05, 0]], 0.12, 7, BRASS[1] as Tone);
      m.beam([0, 0.04, 0], [s * 0.7, 0.03, 0.8], 0.24, 0.05, BRASS[0] as Tone, 0.01);
    }
  });
  bow.position.set(-w * 0.45, 0, -d * 0.4);
  return group(g, bow);
};

/** The label of the matches of the house. */
const matches = (): string =>
  printed(
    'matches',
    () => {
      const [w, h] = [512, 384];
      const pen = canvas(w, h, '#b8202c');
      pen.strokeStyle = '#f6dfa4';
      pen.lineWidth = 9;
      pen.strokeRect(20, 20, w - 40, h - 40);
      pen.fillStyle = '#f0b840';
      pen.beginPath();
      pen.ellipse(w / 2, 176, 118, 104, 0, 0, TAU);
      pen.fill();
      pen.fillStyle = pen.strokeStyle = '#5a1018';
      stagHead(pen, w / 2, 196, 74);
      pen.fillStyle = '#fff2d0';
      pen.textAlign = 'center';
      fitted(pen, 'ZÁPALKY', 330, 70);
      pen.fillText('ZÁPALKY', w / 2, 346);
      for (const x of [74, w - 74]) for (const y of [84, 190, 292]) star(pen, x, y, 20);
      return pen.canvas;
    },
    { name: 'cloth', fromTop: true },
  );

function matchboxes(bench1: Bench, w: number, d: number, tall: number, seed: number): void {
  const label = `cloth|${matches()}`;
  const wood = bench1('wood');
  const count = Math.max(1, Math.round(tall / 1.2));
  const h = tall / count;
  for (const i of each(count)) {
    const [high, low] = [-i * h, -(i + 1) * h + 0.03];
    const k = i === 0 ? 0 : 0.18 * Math.sin(i * 2.7 + seed);
    const cloth = bench1('cloth');
    box(cloth, k, low, high, 0, w * 2, d * 2, tone('#3a5a8a'), 0.03);
    // The side one strikes them on.
    for (const s of [-1, 1]) box(bench1('skin'), k + s * (w + 0.01), low + 0.12, high - 0.12, 0, 0.04, d * 2 - 0.1, tone('#5a3028'), 0.01);
    picture(bench1, label, k - w + 0.06, k + w - 0.06, low + 0.06, high - 0.06, d + 0.02);
    // The drawer looks out a little.
    if (i % 2 === 0) box(wood, k, low + 0.1, high - 0.1, d + 0.12, w * 2 - 0.3, 0.3, OAK[3] as Tone, 0.03, i);
  }
  sheet(bench1, label, -w + 0.05, w - 0.05, -d + 0.05, d - 0.05, 0.012);
}

/** Matchboxes, piled up to a staircase. */
export const matchbox: PieceMaker = (solid, { below }) =>
  made((bench1, add) => {
    matchboxes(bench1, solid.halfX, solid.halfS, -below, solid.s);
    if (solid.id % 2 === 0) return;
    // Some matches have fallen out of the box.
    for (const i of each(3)) {
      const x = solid.halfX + 0.5 + i * 0.35;
      bench1('wood').beam([x, below + 0.12, 1.4 - i * 0.3], [x + 0.5, below + 0.12, -1.1 - i * 0.2], 0.16, 0.16, OAK[3] as Tone, 0.02);
      bench1('skin').ball(x + 0.5, below + 0.13, -1.2 - i * 0.2, [0.15, 0.13, 0.2], RED[1] as Tone, 8, 6);
    }
    const [wall, cap] = boulder(0.5, 0.5, 0.3, (_d, _p, out) => out.copy(CREAM[0] as Tone), (_p, out) => out.copy(CREAM[1] as Tone), { bulge: 0.1, rough: 0.1, sides: 14 });
    // A crumb of cheese on the way up.
    for (const g of [wall, cap]) {
      const mesh = part(g, 'cap', 'matt');
      mesh.position.set(-solid.halfX - 0.8, below + 0.3, 0.6);
      add(mesh);
    }
  });

