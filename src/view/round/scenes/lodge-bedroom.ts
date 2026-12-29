import * as THREE from 'three';

import { type Mesher, type Point, type Tone, tones } from '../../mesher';
import { canvas, printed } from '../../scenes/books-print';
import { group, type PieceMaker } from '../pieces';
import { boulder, part, tone } from '../shapes';
import type { CoverMaker, SwitchMaker } from '../things';
import { type Add, type Bench, box, BRASS, CREAM, curved, DARK, each, fringe, GREEN, hanging, IRON, made, mix, nth, OAK, RED, ring, stagHead, tartan, TAU } from './lodge-kit';
import { portrait } from './lodge-rooms';

/** What she jumps, climbs and hides on in Nimrod's own rooms: velvet, silk, a bed as large as a meadow, and slippers like boats. */

export const PLUM = tones('#7a2a5a', '#9a3f74', '#521a3e', '#c06a9a');
export const ROSE = tones('#d08098', '#e8a4b4', '#a8566e', '#f8d0d8');
const WHITE = new THREE.Color(1, 1, 1);
const quilt = (): string => tartan('quilt', '#5a2450', '#2c3a6a', '#e8c060', 5.6);

/** A cushion filled to bursting, its upper side at y = 0. */
function cushion(add: Add, w: number, d: number, tall: number, color: Tone, at: Point = [0, 0, 0], tilt: Point = [0, 0, 0], variant = ''): void {
  const [wall, cap] = boulder(w, d, tall, (deep, _p, out) => out.copy(color).multiplyScalar(0.72 + 0.28 * (1 - deep / tall)), (_p, out) => out.copy(color), { square: 3.4, bulge: 0.34 * tall, rough: 0.03, edge: tall * 0.42, sides: 34 });
  for (const g of [wall, cap]) {
    const mesh = part(g, 'cloth', variant);
    mesh.position.set(...at);
    mesh.rotation.set(...tilt);
    add(mesh);
  }
}

/** Tassels at the four corners of something. */
function tassels(m: Mesher, w: number, d: number, y: number, long = 0.7): void {
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    m.ball(x * w, y, z * d, 0.17, BRASS[1] as Tone, 8, 6);
    m.lathe([x * w, y - 0.05, z * d], [x * 0.5, -1, z * 0.5], [[0, 0.12], [long * 0.3, 0.1], [long, 0.2], [long + 0.02, 0.001]], 8, BRASS[0] as Tone);
  }
}

// ------------------------------------------------------------------------------------- the salon

/** A basket full of white sheets, right below the shaft. */
export const laundry: PieceMaker = (solid, { random }) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    const cane = bench('bark|still');
    cane.lathe([0, -tall, 0], [0, 1, 0], [[0, r * 0.82], [0.1, r * 0.9], [tall * 0.5, r * 0.98], [tall + 0.1, r * 1.04], [tall + 0.24, r * 1.08], [tall + 0.2, r * 0.98], [tall - 0.3, r * 0.94]], 44, (_t, i) => (i % 2 ? tone('#d8a868') : tone('#b8864a')), (t, a) => 1 + 0.018 * Math.sin(a * 44) * (t < 0.8 ? 1 : 0));
    for (const y of [-tall * 0.7, -tall * 0.35]) cane.tube(ring(0, y, 0, r * 0.99, 40), 0.12, 6, tone('#e0b478'), { closed: true });
    for (const s of [-1, 1]) cane.tube(each(9).map((i): Point => [s * (r * 1.02 + 0.5 * Math.sin((i / 8) * Math.PI)), 0.1 + 0.7 * Math.sin((i / 8) * Math.PI), mix(-1.1, 1.1, i / 8)]), 0.16, 7, tone('#c0904e'));
    cushion(add, r * 0.95, r * 0.95, 0.7, CREAM[1] as Tone, [0, 0.02, 0]);
    // A sheet hangs out, and so does one of Nimrod's nightshirts.
    const cloth = bench('cloth');
    const bend = (x: number, z: number): Point[] => [[x * 0.7, 0.1, z * 0.7], [x * 1.02, 0.34, z * 1.02], [x * 1.13, -0.3, z * 1.13], [x * 1.13, -1.2, z * 1.13]];
    for (const [i, a] of [0.7, 1.05, 2.4].entries()) {
      const line = bend(Math.cos(a) * r, Math.sin(a) * r);
      for (let k = 0; k < line.length - 1; k++) cloth.beam(line[k] as Point, line[k + 1] as Point, 1.5, 0.08, (i === 2 ? ROSE[1] : CREAM[1]) as Tone, 0.02);
    }
    for (const i of each(5)) cloth.ball(random.range(-0.5, 0.5) * r, 0.0, random.range(-0.5, 0.5) * r, [1.1, 0.12, 0.8], nth(CREAM, i), 12, 6);
  });
};

/** A curtain of heavy velvet, gathered: its folds are as good as a ladder. */
export const curtain: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    const cloth = bench('cloth');
    for (const s of [1, -1]) hanging(cloth, s * -w, s * w, -tall + 0.1, -0.5, s * d, PLUM[1] as Tone, { folds: 7, deep: 0.2 });
    const flank = made((own) => hanging(own('cloth'), -d, d, -tall + 0.1, -0.5, w, PLUM[1] as Tone, { folds: 4, deep: 0.2 }));
    for (const s of [-1, 1]) {
      const side = flank.clone();
      side.rotation.y = (s * Math.PI) / 2;
      add(side);
    }
    // Bands of gold hold it together, and one can get a grip on them.
    for (const y of [-tall * 0.3, -tall * 0.62]) {
      cloth.tube([[-w - 0.1, y, d + 0.1], [w + 0.1, y, d + 0.1], [w + 0.1, y, -d - 0.1], [-w - 0.1, y, -d - 0.1]], 0.2, 6, BRASS[1] as Tone, { closed: true });
      cloth.lathe([w * 0.4, y, d + 0.3], [0, -1, 0], [[0, 0.24], [0.2, 0.16], [1, 0.3], [1.02, 0.001]], 9, BRASS[0] as Tone);
    }
    fringe(cloth, [-w, -tall + 0.4, d + 0.2], [w, -tall + 0.4, d + 0.2], 0.34);
    cornice(bench, w + 0.3, d + 0.3);
  });
};

/** A board with a golden edge and a short valance. */
function cornice(bench: Bench, w: number, d: number): void {
  const wood = bench('wood');
  box(wood, 0, -0.45, 0, 0, w * 2, d * 2, OAK[1] as Tone, 0.1);
  box(bench('gold'), 0, -0.6, -0.42, 0, w * 2 + 0.2, d * 2 + 0.2, BRASS[1] as Tone, 0.06);
}
export const pelmet: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  return made((bench, add) => {
    cornice(bench, w, d);
    const cloth = bench('cloth');
    for (const s of [1, -1]) {
      hanging(cloth, s * (-w + 0.1), s * (w - 0.1), -2.3, -0.5, s * (d - 0.15), PLUM[0] as Tone, { folds: 6, deep: 0.12 });
      fringe(cloth, [-w + 0.1, -2.3, s * (d - 0.1)], [w - 0.1, -2.3, s * (d - 0.1)], 0.36, 0.26);
      const flank = made((own) => hanging(own('cloth'), -d + 0.1, d - 0.1, -2.3, -0.5, w - 0.15, PLUM[0] as Tone, { folds: 7, deep: 0.12 }));
      flank.rotation.y = (s * Math.PI) / 2;
      add(flank);
    }
    // It hangs from the ceiling on two chains.
    for (const z of [-d + 0.6, d - 0.6]) bench('metal').tube([[0, 0, z], [0, 7, z]], 0.07, 5, BRASS[2] as Tone, { caps: false });
  });
};

/** A curtain rail to run along, with rings and gathered silk. */
export const rail: PieceMaker = (solid) => {
  const { halfS, aside, sag, riseS } = solid;
  const at = (t: number): Point => [(aside / 2) * t, riseS * halfS * t - sag * (1 - t * t), -halfS * t];
  const count = Math.round(halfS * 1.2);
  return made((bench) => {
    const gold = bench('gold');
    gold.tube(each(17).map((i) => {
      const [x, y, z] = at(i / 8 - 1);
      return [x, y - 0.16, z] as const;
    }), 0.16, 9, BRASS[1] as Tone);
    for (const i of each(count)) {
      const [x, y, z] = at(((i + 0.5) / count) * 2 - 1);
      gold.tube(each(9).map((k): Point => [x + Math.cos((k / 9) * TAU) * 0.26, y - 0.26 + Math.sin((k / 9) * TAU) * 0.26, z]), 0.05, 5, BRASS[3] as Tone, { closed: true });
    }
    // Silk, pushed together here and there, down to the floor.
    for (const [i, t] of [-0.72, -0.1, 0.55].entries()) {
      const [x, y, z] = at(t);
      const m = bench('cloth');
      const long = 10.6;
      m.lathe([x, y - 0.5 - long, z], [0, 1, 0], [[0, 0.9], [long * 0.3, 0.72], [long * 0.55, 0.34], [long * 0.6, 0.3], [long * 0.8, 0.62], [long, 0.78]], 22, nth([ROSE[0], PLUM[3], ROSE[2]] as Tone[], i), (t2, a) => 1 + 0.2 * Math.sin(a * 6 + t2));
      m.tube(ring(x, y - 0.5 - long * 0.42, z, 0.4, 12), 0.1, 5, BRASS[1] as Tone, { closed: true });
    }
  });
};

/** What a mirror shows that has gone blind. */
export const blind = (): string =>
  printed(
    'blind mirror',
    () => {
      const [w, h] = [256, 512];
      const pen = canvas(w, h, '#46587a');
      const light = pen.createLinearGradient(0, 0, w, h);
      for (const [at, color] of [[0, '#2a3654'], [0.22, '#8ea4c4'], [0.3, '#5a6e92'], [0.52, '#c4a48c'], [0.6, '#6a6480'], [0.82, '#8a9cba'], [1, '#222c48']] as const) light.addColorStop(at, color);
      pen.fillStyle = light;
      pen.fillRect(0, 0, w, h);
      for (const [x, y, r] of [[0, 0, 90], [w, h, 110], [w, 0, 60], [0, h, 70]] as const) {
        const spot = pen.createRadialGradient(x, y, 4, x, y, r);
        spot.addColorStop(0, 'rgba(30, 26, 34, 0.8)');
        spot.addColorStop(1, 'rgba(30, 26, 34, 0)');
        pen.fillStyle = spot;
        pen.fillRect(0, 0, w, h);
      }
      for (const i of each(60)) {
        pen.fillStyle = `rgba(28, 26, 38, ${0.1 + 0.2 * ((i * 0.37) % 1)})`;
        pen.beginPath();
        pen.arc(((i * 0.618) % 1) * w, ((i * 0.381) % 1) * h, 1 + ((i * 7) % 5), 0, TAU);
        pen.fill();
      }
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

/** The wardrobe with all his hunting suits. Its front looks to the way. */
export const wardrobe: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const g = made((bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    // Its own X runs along the way.
    box(wood, 0, -tall + 0.8, -0.8, -0.1, d * 2 - 0.3, w * 2 - 0.3, DARK[1] as Tone, 0.12);
    box(wood, 0, -tall, -tall + 0.9, 0, d * 2 + 0.2, w * 2, DARK[3] as Tone, 0.16, 2);
    box(wood, 0, -0.85, 0, 0, d * 2 + 0.3, w * 2 + 0.1, DARK[3] as Tone, 0.2, 4);
    box(gold, 0, -1.05, -0.85, 0.05, d * 2, w * 2, BRASS[1] as Tone, 0.06);
    for (const s of [-1, 1]) {
      const x = s * (d * 0.5);
      box(wood, x, -tall + 1.2, -1.3, w - 0.1, d - 0.35, 0.24, OAK[2] as Tone, 0.1, s);
      const m = bench(`skin|${blind()}`);
      const [a, b, low, high] = [x - d * 0.3, x + d * 0.3, -tall + 2.2, -2.2];
      const at = (px: number, py: number, u: number, v: number): number => m.vertex(px, py, w + 0.05, 0, 0, 1, u, v, WHITE, 1);
      const q = [at(a, low, 0, 1), at(b, low, 1, 1), at(b, high, 1, 0), at(a, high, 0, 0)] as const;
      m.triangle(q[0], q[1], q[2]);
      m.triangle(q[0], q[2], q[3]);
      gold.tube([[a, low, w + 0.08], [b, low, w + 0.08], [b, high, w + 0.08], [a, high, w + 0.08]], 0.12, 6, BRASS[1] as Tone, { closed: true });
      gold.ball(s * 0.34, -tall / 2, w + 0.22, 0.2, BRASS[3] as Tone, 9, 7);
    }
    // Hat boxes and a suitcase far from the edge she comes to.
    box(bench('skin'), -d + 1.2, 0, 1.1, -w + 1.1, 1.8, 1.5, tone('#8a4a3a'), 0.12);
  });
  g.rotation.y = solid.x > 0 ? -Math.PI / 2 : Math.PI / 2;
  return group(g);
};

// --------------------------------------------------------------------------------------- the bed

/** A bench with a cushion before the bed. */
export const bedbench: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    cushion(add, w, d, 0.8, ROSE[0] as Tone);
    const wood = bench('wood');
    box(wood, 0, -1.1, -0.6, 0, w * 2 - 0.2, d * 2 - 0.2, DARK[1] as Tone, 0.12);
    box(bench('gold'), 0, -0.74, -0.6, d - 0.06, w * 2 - 0.4, 0.14, BRASS[1] as Tone, 0.04);
    for (const x of [-1, 1]) for (const z of [-1, 1]) wood.lathe([x * (w - 0.5), -tall, z * (d - 0.5)], [0, 1, 0], curved([[0, 0.2], [0.2, 0.3], [0.5, 0.16], [tall - 1.1, 0.34]]), 10, DARK[3] as Tone);
    // Buttons, deep in the cushion.
    for (const i of each(7)) for (const z of [-0.45, 0.45]) bench('gold').ball(mix(-w + 0.9, w - 0.9, i / 6), 0, z * d, [0.12, 0.05, 0.12], BRASS[1] as Tone, 8, 5);
  });
};

/** The monogram on his blanket: a stag's head with a crown. */
const crest = (): string =>
  printed(
    'crest',
    () => {
      const pen = canvas(256, 256, '#5a2450');
      pen.strokeStyle = pen.fillStyle = '#e8c060';
      pen.lineWidth = 7;
      pen.beginPath();
      pen.arc(128, 128, 112, 0, TAU);
      pen.stroke();
      stagHead(pen, 128, 152, 62);
      pen.font = "bold 58px Georgia, 'Times New Roman', serif";
      pen.textAlign = 'center';
      pen.fillText('N', 128, 76);
      return pen.canvas;
    },
    { fromTop: true },
  );

/** His bed. One could land a balloon on it. */
export const bed: PieceMaker = (solid) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    const [wall, cap] = boulder(w, l, 1.7, (_d, _p, out) => out.copy(WHITE), (_p, out) => out.copy(WHITE), { square: 12, bulge: 0.12, rough: 0.03, edge: 0.5, sides: 72 });
    add(part(wall, 'cloth', quilt()), part(cap, 'cloth', quilt()));
    // The sheet is folded back near the pillows.
    const fold = -l + 9.4;
    box(cloth, 0, -0.55, 0.05, fold, w * 2 + 0.2, 2.4, CREAM[1] as Tone, 0.16);
    box(cloth, 0, -0.55, 0.02, -l + 4.2, w * 2 + 0.12, 8.2, CREAM[0] as Tone, 0.14);
    const badge = bench(`cloth|${crest()}`);
    const at = (x: number, z: number, u: number, v: number): number => badge.vertex(x, 0.03, z, 0, 1, 0, u, v, WHITE);
    const q = [at(-2, 8, 0, 1), at(2, 8, 1, 1), at(2, 4, 1, 0), at(-2, 4, 0, 0)] as const;
    badge.triangle(q[0], q[1], q[2]);
    badge.triangle(q[0], q[2], q[3]);
    // Frame, feet, and a skirt of silk.
    for (const s of [-1, 1]) {
      box(wood, s * (w + 0.1), -2.6, -1.5, 0, 0.6, l * 2 + 0.4, DARK[1] as Tone, 0.16, s);
      box(bench('gold'), s * (w + 0.36), -2.12, -1.94, 0, 0.12, l * 2 - 0.6, BRASS[1] as Tone, 0.03);
      const skirt = made((own) => {
        hanging(own('cloth'), -l + 0.4, l - 0.4, -tall + 0.12, -2.3, w - 0.1, ROSE[2] as Tone, { folds: 46, deep: 0.16 });
        fringe(own('cloth'), [-l + 0.4, -tall + 0.3, w], [l - 0.4, -tall + 0.3, w], 0.24, 0.5);
      });
      skirt.rotation.y = (s * Math.PI) / 2;
      add(skirt);
      for (const z of [-1, 1]) wood.lathe([s * w, -tall, z * l], [0, 1, 0], curved([[0, 0.7], [0.3, 0.8], [0.7, 0.44], [1.2, 0.6]]), 12, DARK[3] as Tone);
    }
    // The foot is low. The head has a gap in its middle, so that he can look at himself in the mirror behind it.
    box(wood, 0, -tall + 0.8, 0.12, l + 0.3, w * 2 + 0.8, 0.6, DARK[1] as Tone, 0.2, 3);
    box(wood, 0, -tall + 1.6, -0.6, l + 0.62, w * 2 - 2, 0.3, OAK[2] as Tone, 0.2, 5);
    for (const s of [-1, 1]) {
      const x = s * (w * 0.76);
      box(wood, x, -tall + 0.8, 2.6, -l - 0.3, w * 0.52, 0.6, DARK[1] as Tone, 0.2, s);
      wood.lathe([x, 2.6, -l - 0.55], [0, 0, 1], [[0, w * 0.26], [0.5, w * 0.26], [0.52, w * 0.2], [0.4, 0.001]], 22, DARK[3] as Tone);
      bench('gold').ball(x, 2.7, -l + 0.02, 0.34, BRASS[1] as Tone, 10, 7);
    }
    box(wood, 0, -tall + 0.8, 0.1, -l - 0.3, w, 0.6, DARK[0] as Tone, 0.16, 7);
  });
};

/** A pillow of silk. It has been waiting for somebody who jumps. */
export const pillow: PieceMaker = (solid) => {
  const w = Math.min(solid.halfX, solid.halfS);
  const color = nth([ROSE[1], CREAM[1], PLUM[3], BRASS[3]] as Tone[], solid.id);
  return made((bench, add) => {
    cushion(add, w, w, 1.1, color);
    tassels(bench('cloth'), w * 0.86, w * 0.86, -0.5);
    bench('gold').ball(0, 0, 0, [0.2, 0.06, 0.2], BRASS[1] as Tone, 10, 6);
  });
};

/** The heaven of the bed: silk on four posts. */
export const canopy: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const low = -12;
  return made((bench, add) => {
    const wood = bench('wood');
    const gold = bench('gold');
    const cloth = bench('cloth');
    const [wall, cap] = boulder(w - 0.5, d - 0.5, 0.5, (_d, _p, out) => out.copy(PLUM[1] as Tone), (_p, out) => out.copy(PLUM[1] as Tone), { square: 10, bulge: 0.02, rough: 0.02, edge: 0.2, sides: 48 });
    add(part(wall, 'cloth'), part(cap, 'cloth'));
    for (const i of each(5)) for (const k of each(4)) gold.ball(mix(-w + 1.6, w - 1.6, i / 4), 0, mix(-d + 1.4, d - 1.4, k / 3), [0.13, 0.05, 0.13], BRASS[1] as Tone, 8, 5);
    for (const s of [-1, 1]) {
      box(wood, 0, -0.75, 0, s * (d - 0.2), w * 2 + 0.2, 0.6, DARK[1] as Tone, 0.14, s);
      box(wood, s * (w - 0.2), -0.75, 0, 0, 0.6, d * 2, DARK[1] as Tone, 0.14, s + 2);
      box(gold, 0, -0.66, -0.5, s * (d + 0.12), w * 2, 0.1, BRASS[1] as Tone, 0.03);
      hanging(cloth, s * (-w + 0.2), s * (w - 0.2), -2.1, -0.7, s * (d - 0.3), PLUM[0] as Tone, { folds: 12, deep: 0.12 });
      fringe(cloth, [-w + 0.2, -2.1, s * (d - 0.24)], [w - 0.2, -2.1, s * (d - 0.24)], 0.36, 0.3);
      for (const z of [-1, 1]) {
        const [x, at] = [s * (w - 0.45), z * (d - 0.45)];
        wood.lathe([x, low, at], [0, 1, 0], curved([[0, 0.5], [3.6, 0.44], [4, 0.6], [4.6, 0.3], [6.5, 0.42], [8, 0.26], [10, 0.34], [11.4, 0.26]]), 12, DARK[3] as Tone);
        gold.crystal([x, 0, at], [0, 1, 0], 1.1, 0.3, 8, BRASS[1] as Tone, BRASS[3] as Tone);
        // Silk, tied to the posts.
        cloth.lathe([x, low + 3.6, at], [0, 1, 0], [[0, 0.8], [2.4, 0.42], [2.8, 0.36], [4.6, 0.7], [7.6, 1]], 18, ROSE[0] as Tone, (t, a) => 1 + 0.18 * Math.sin(a * 6 + t * 2));
        cloth.tube(ring(x, low + 6.3, at, 0.46, 12), 0.11, 5, BRASS[1] as Tone, { closed: true });
      }
    }
  });
};

// ------------------------------------------------------------------------------ the chest of drawers

/** The front of a drawer with two handles, between two heights. */
function front(bench: Bench, w: number, low: number, high: number, z: number, color: Tone): void {
  const wood = bench('wood');
  box(wood, 0, low + 0.06, high - 0.04, z, w * 2, 0.4, color, 0.12, low);
  box(wood, 0, low + 0.36, high - 0.34, z + 0.14, w * 2 - 0.9, 0.24, OAK[1] as Tone, 0.16, low + 3);
  for (const s of [-1, 1]) {
    const y = (low + high) / 2;
    bench('gold').lathe([s * w * 0.5, y, z + 0.26], [0, 0, 1], [[0, 0.32], [0.05, 0.28], [0.12, 0.1]], 12, BRASS[1] as Tone);
    bench('gold').tube(each(9).map((i): Point => [s * w * 0.5 + Math.cos((i / 8) * Math.PI) * 0.36, y - Math.sin((i / 8) * Math.PI) * 0.44, z + 0.44]), 0.06, 5, BRASS[1] as Tone);
  }
}

/** Drawers that have been left open: the lowest one the farthest. What is in them lies so tight that one can walk on it. */
export const drawer: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    const levels = Math.max(1, Math.round(tall / 2.2));
    for (const i of each(levels)) front(bench, w, Math.max(-tall, -2.2 * (i + 1)), -2.2 * i, d - 0.2, nth(DARK, i * 2 + 1));
    const wood = bench('wood');
    for (const s of [-1, 1]) box(wood, s * (w - 0.12), -Math.min(tall, 2), 0.02, 0, 0.24, d * 2, OAK[2] as Tone, 0.05, s);
    // Stockings and shirts, folded.
    const n = 5;
    for (const i of each(n)) cushion(add, (w - 0.4) / n, d - 0.35, 0.4, nth([ROSE[1], CREAM[1], GREEN[3], PLUM[3], BRASS[3], CREAM[0]] as Tone[], i * 2 + solid.id), [mix(-w + 0.4, w - 0.4, (i + 0.5) / n), 0, -0.1]);
  });
};

export const chest: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    box(wood, 0, -tall + 0.7, -0.5, 0, w * 2 - 0.4, d * 2 - 0.3, DARK[1] as Tone, 0.14);
    box(wood, 0, -tall, -tall + 0.8, 0, w * 2, d * 2, DARK[3] as Tone, 0.16, 2);
    // Marble on top, with a golden edge.
    box(bench('plaster'), 0, -0.5, 0, 0, w * 2, d * 2, CREAM[1] as Tone, 0.14);
    box(gold, 0, -0.66, -0.5, 0, w * 2 - 0.1, d * 2 - 0.1, BRASS[1] as Tone, 0.05);
    front(bench, w - 0.8, -2.8, -0.7, d - 0.1, DARK[0] as Tone);
    // Everything a moustache needs, along both sides.
    const glass = bench('glass');
    for (const [i, [x, z, h]] of ([[-w + 1, -d + 1.4, 1.7], [-w + 1.7, -d + 2.6, 1.1], [-w + 0.9, -0.2, 1.4], [w - 1, d - 1.6, 1.2]] as const).entries()) {
      glass.lathe([x, 0, z], [0, 1, 0], curved([[0, 0.36], [0.1, 0.48], [h * 0.5, 0.5], [h * 0.7, 0.2], [h * 0.86, 0.16]]), 12, nth([ROSE[0], tone('#6a9ac0'), tone('#c89a3a'), GREEN[3]] as Tone[], i));
      gold.ball(x, h, z, 0.22, BRASS[1] as Tone, 9, 7);
    }
    // A brush for the moustache, and a comb.
    box(wood, w - 1.2, 0, 0.3, -d + 2, 0.8, 2.4, OAK[1] as Tone, 0.12);
    box(bench('bark|still'), w - 1.2, 0.3, 0.7, -d + 1.6, 0.7, 1.4, IRON[1] as Tone, 0.05);
    box(gold, w - 1.1, 0, 0.12, 0.6, 0.5, 2, BRASS[1] as Tone, 0.03);
    // And a candle in a stick.
    gold.lathe([-w + 1.2, 0, d - 1.4], [0, 1, 0], curved([[0, 0.6], [0.12, 0.56], [0.3, 0.14], [0.9, 0.2], [1.2, 0.34]]), 14, BRASS[1] as Tone);
    bench('cap|matt').lathe([-w + 1.2, 1.15, d - 1.4], [0, 1, 0], [[0, 0.2], [0.9, 0.17], [0.9, 0.001]], 10, CREAM[1] as Tone);
  });
};

// -------------------------------------------------------------------------------- to hide in

/** Nimrod's slipper. She slips in at the heel: from in front one sees only the slipper. */
export const slipper: CoverMaker = (room) => {
  const { halfX: w, halfS: l } = room;
  const plaid = tartan('slipper', '#8a1a26', '#1c3a5a', '#f0c040', 2.8);
  return made((bench) => {
    const felt = bench(`cloth|${plaid}`);
    const wool = bench('cloth');
    const out = (z: number): number => w * (0.86 + 0.14 * Math.cos((z / l) * 1.6 + 0.4));
    // The sole.
    const sole: Point[] = each(28).map((i) => {
      const a = (i / 28) * TAU;
      const z = Math.sin(a) * (l + 0.2);
      return [Math.cos(a) * out(z), 0.16, z];
    });
    wool.tube(sole, 0.26, 7, tone('#6a4a34'), { closed: true });
    for (const i of each(14)) {
      const [z0, z1] = [mix(l, -l, i / 14), mix(l, -l, (i + 1) / 14)];
      const wide = (z: number): number => out(z) * Math.sqrt(Math.max(0, 1 - (z / (l + 0.2)) ** 2));
      wool.quad([[-wide(z0), 0.2, z0], [wide(z0), 0.2, z0], [wide(z1), 0.2, z1], [-wide(z1), 0.2, z1]], CREAM[0] as Tone);
    }
    // The upper: a vault over the front half. It is open towards the heel.
    const [rows, sides] = [9, 18];
    const dome = (i: number, k: number, deep: number): Point => {
      const t = i / rows;
      const z = mix(0.9, -l - 0.1, t);
      const a = Math.PI * (k / sides);
      const r = Math.sqrt(Math.max(0.02, 1 - t ** 3.2));
      return [Math.cos(a) * (out(z) * r - deep), 0.2 + Math.sin(a) ** 0.8 * (2.9 * r * (1 - 0.18 * t) - deep), z];
    };
    for (const i of each(rows)) for (const k of each(sides)) {
      felt.quad([dome(i, k, 0), dome(i, k + 1, 0), dome(i + 1, k + 1, 0), dome(i + 1, k, 0)], WHITE, 0.9 + 0.1 * Math.sin(k), [k * 0.5, i * 0.6]);
      wool.quad([dome(i, k + 1, 0.16), dome(i, k, 0.16), dome(i + 1, k, 0.16), dome(i + 1, k + 1, 0.16)], CREAM[2] as Tone, 0.6);
    }
    // A low rim around the heel, and white fluff along every edge.
    const rim = each(15).map((i): Point => {
      const a = Math.PI * (i / 14);
      return [Math.cos(a) * out(l * 0.4) * 0.98, 0.95, 0.9 + Math.sin(a) * (l - 0.8)];
    });
    for (let i = 0; i < rim.length - 1; i++) {
      const [p, q] = [rim[i] as Point, rim[i + 1] as Point];
      felt.quad([[p[0], 0.2, p[2]], [q[0], 0.2, q[2]], q, p].reverse() as unknown as [Point, Point, Point, Point], WHITE, 1);
    }
    for (const p of [...rim, ...each(13).map((i) => dome(0, 1 + i * 1.34, 0))]) wool.ball(p[0], p[1], p[2], 0.36, CREAM[1] as Tone, 8, 6);
    // The bobble.
    const [bx, by, bz] = dome(3, sides / 2, 0);
    for (const i of each(26)) {
      const [y, a] = [1 - (i / 25) * 2, i * 2.4];
      const r = Math.sqrt(1 - y * y);
      wool.tube([[bx, by + 0.6, bz], [bx + Math.cos(a) * r * 0.85, by + 0.6 + y * 0.85, bz + Math.sin(a) * r * 0.85]], (t) => 0.12 + 0.13 * t, 5, nth([RED[1], CREAM[1], BRASS[1]] as Tone[], i));
    }
  });
};

/** Cushions, piled up to a house by somebody who needed one. It is open towards those who come from behind. */
export const pillows: CoverMaker = (room) => {
  const { halfX: w, halfS: l } = room;
  return made((bench, add) => {
    const side = Math.PI / 2;
    for (const s of [-1, 1]) {
      cushion(add, 1.5, l * 0.94, 1.15, (s < 0 ? PLUM[1] : ROSE[0]) as Tone, [s * (w - 0.2), 1.5, 0], [0, 0, s * (side - 0.14)]);
      cushion(add, 1.2, 1.2, 1, nth([BRASS[3], CREAM[1]] as Tone[], s > 0 ? 1 : 0), [s * (w + 0.4), 0.95, l * 0.5], [0, 0.5, s * 0.12]);
    }
    cushion(add, w * 0.9, 1.5, 1.1, CREAM[1] as Tone, [0, 1.4, -l + 0.3], [-side + 0.1, 0, 0]);
    cushion(add, w * 1.06, l * 0.82, 1.1, PLUM[3] as Tone, [0, 3.7, -0.7], [0.04, 0.06, 0.03]);
    cushion(add, w * 0.6, l * 0.5, 0.95, ROSE[1] as Tone, [0.4, 4.6, -0.9], [0.02, 0.5, -0.05]);
    cushion(add, w * 0.7, l * 0.7, 0.35, BRASS[3] as Tone, [0, 0.32, 0]);
    // A note is pinned to it: this is a castle, please knock.
    box(bench('cloth'), w - 0.9, 3.1, 4, l * 0.44, 1, 0.05, CREAM[1] as Tone, 0.01);
    bench('gold').ball(w - 0.9, 3.9, l * 0.44 + 0.06, 0.09, BRASS[1] as Tone, 7, 5);
  });
};

// ------------------------------------------------------------------------------ the secret passage

/** Beside the hidden door. */
export const jamb: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    box(wood, 0, -tall, 0, 0, w * 2, d * 2, DARK[1] as Tone, 0.16);
    for (const s of [-1, 1]) {
      box(wood, 0, -tall, -tall + 1.6, s * d, w * 2 + 0.4, 0.5, DARK[3] as Tone, 0.12, s);
      box(wood, 0, -tall + 2.2, -1, s * (d + 0.05), w * 2 - 1, 0.3, OAK[2] as Tone, 0.16, s + 3);
      box(bench('gold'), 0, -0.5, -0.2, s * (d + 0.1), w * 2 + 0.2, 0.3, BRASS[1] as Tone, 0.06);
    }
  });
};

/** A piece of wall that sinks into the floor, with his largest portrait on it. */
export const secretdoor: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  const wall = made((bench) => {
    const wood = bench('wood');
    box(wood, 0, -tall, 0, 0, w * 2, d * 2, DARK[2] as Tone, 0.08);
    box(wood, 0, -tall, -tall + 1.1, d + 0.1, w * 2, 0.3, DARK[0] as Tone, 0.08, 3);
    for (const x of [-w + 0.9, w - 0.9]) box(wood, x, -tall + 1.1, -0.5, d + 0.06, 1.1, 0.24, DARK[3] as Tone, 0.1, x);
    box(wood, 0, -0.7, 0, d + 0.1, w * 2, 0.34, DARK[3] as Tone, 0.12, 5);
  });
  const picture = made((bench) => portrait(bench, 0, 0, 5.6, 0));
  picture.position.set(0, -tall / 2 + 0.3, d + 0.06);
  return group(wall, picture);
};

/** A cord with a tassel. Whoever touches it opens the door. */
export const bellpull: SwitchMaker = () => {
  const root = new THREE.Group();
  const cord = made((bench) => {
    const cloth = bench('cloth');
    cloth.tube([[0, 0.5, 0], [0, 5, 0], [0, 13, 0]], 0.12, 7, PLUM[3] as Tone, { caps: false });
    cloth.ball(0, 0.3, 0, 0.34, BRASS[1] as Tone, 12, 9);
    cloth.lathe([0, 0.1, 0], [0, -1, 0], [[0, 0.26], [0.2, 0.2], [0.9, 0.42], [0.92, 0.001]], 14, BRASS[3] as Tone, (_t, a) => 1 + 0.07 * Math.sin(a * 9));
  });
  const hold = group(cord);
  root.add(hold);
  return {
    root,
    update: (since, now) => {
      const pulled = since < 0 ? 0 : Math.exp(-since * 1.6) * Math.sin(since * 9);
      hold.position.y = -0.5 * Math.max(0, pulled);
      cord.rotation.z = since < 0 ? 0.03 * Math.sin(now * 2) : 0.06 * pulled;
    },
  };
};

