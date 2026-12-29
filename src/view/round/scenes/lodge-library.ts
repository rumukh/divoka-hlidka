import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Point, Tone } from '../../mesher';
import { canvas, printed } from '../../scenes/books-print';
import { group, type PieceMaker } from '../pieces';
import { boulder, part, tone } from '../shapes';
import { face } from './lodge-clocks';
import { armchair, fireplace, lampTable, onShelf, trophy } from './lodge-furniture';
import { alive, type Bench, book, box, BRASS, CREAM, curved, damask, DARK, each, fire, fringe, GREEN, hung, IRON, made, mix, nightPane, nth, OAK, RED, ring, runner, stagHead, TAU } from './lodge-kit';
import type { LodgeSite } from './lodge-site';
import { polished, portrait, type WallLook } from './lodge-rooms';

/** The library: shelves like cliffs, books like stairs, a globe that turns, and the writing desk of a man who never writes. */

const WHITE = new THREE.Color(1, 1, 1);
const COVERS = [tone('#8a2430'), tone('#2c5a4a'), tone('#2a4a80'), tone('#9a6a2c'), tone('#6a3a6e'), tone('#b0522c'), tone('#3a3440'), tone('#4a7a3a'), tone('#c89a4a'), tone('#7a1c2c')] as const;

/** Rows of books as they are seen from the front. One row is 4 units high. */
const shelved = (): string =>
  printed(
    'shelved',
    () => {
      const [w, rows, row] = [1024, 4, 192];
      const pen = canvas(w, rows * row, '#120a08');
      const random = new Random('shelved');
      const palette = ['#8a2430', '#2c5a4a', '#2a4a80', '#a87434', '#6a3a6e', '#b0522c', '#4a4250', '#4f7f40', '#c8a050', '#7a1c2c', '#3a6a78', '#d8c8a0'];
      for (const j of each(rows)) {
        let x = 2;
        while (x < w - 12) {
          const wide = Math.min(w - x, random.range(13, 40));
          const tall = row * random.range(0.66, 0.93);
          const slanted = random.next() < 0.06;
          pen.save();
          pen.translate(x + wide / 2, (j + 1) * row);
          if (slanted) pen.rotate(-0.13);
          const color = random.pick(palette);
          pen.fillStyle = color;
          pen.fillRect(-wide / 2, -tall, wide - 1.5, tall);
          const shine = pen.createLinearGradient(-wide / 2, 0, wide / 2, 0);
          shine.addColorStop(0, 'rgba(0,0,0,0.5)');
          shine.addColorStop(0.35, 'rgba(255,240,210,0.22)');
          shine.addColorStop(1, 'rgba(0,0,0,0.55)');
          pen.fillStyle = shine;
          pen.fillRect(-wide / 2, -tall, wide - 1.5, tall);
          // Bands of gold, and a label.
          pen.fillStyle = '#e8bc5c';
          const bands = random.int(1, 4);
          for (const k of each(bands)) pen.fillRect(-wide / 2, -tall * (0.12 + (0.76 * (k + 0.5)) / bands), wide - 1.5, 3);
          if (wide > 24 && random.next() < 0.6) {
            pen.fillStyle = random.pick(['#e8d8b0', '#1c1418', '#c0392b']);
            pen.fillRect(-wide / 2 + 4, -tall * 0.72, wide - 9, tall * 0.2);
          }
          pen.restore();
          x += wide + (random.next() < 0.04 ? random.range(10, 34) : 0);
        }
        // The upper shelf throws its shadow on them.
        const dark = pen.createLinearGradient(0, j * row, 0, j * row + row * 0.5);
        dark.addColorStop(0, 'rgba(6,2,4,0.78)');
        dark.addColorStop(1, 'rgba(6,2,4,0)');
        pen.fillStyle = dark;
        pen.fillRect(0, j * row, w, row * 0.5);
      }
      return pen.canvas;
    },
    { name: 'skin', tile: [21, 16], fromTop: true },
  );

/** A wall of shelves in the plane z = 0 from (x0, low) to (x1, top); its books stand a little behind its edge. */
export function shelves(bench: Bench, x0: number, x1: number, low: number, top: number, z: number, tones: readonly Tone[], o: { row?: number; bay?: number } = {}): void {
  const { row = 4, bay = 6 } = o;
  const wood = bench('wood');
  const rows = Math.max(1, Math.round((top - low) / row));
  const bays = Math.max(1, Math.round((x1 - x0) / bay));
  const books = bench(`skin|${shelved()}`);
  const h = (top - low) / rows;
  for (const j of each(rows)) {
    const y = low + j * h;
    for (const i of each(bays)) {
      const [a, b] = [mix(x0, x1, i / bays), mix(x0, x1, (i + 1) / bays)];
      const shift = i * 6.7 + j * 11.3 + Math.round(x0);
      const at = (x: number, k: number): number => books.vertex(x, y + 0.2 + k * (h - 0.2), z - 0.5, 0, 0, 1, x - a + shift, ((j * 5 + i * 3) % 4) * 4 + 4 - k * 4, WHITE, 1.25);
      const q = [at(a + 0.2, 0), at(b - 0.2, 0), at(b - 0.2, 1), at(a + 0.2, 1)] as const;
      books.triangle(q[0], q[1], q[2]);
      books.triangle(q[0], q[2], q[3]);
    }
    box(wood, (x0 + x1) / 2, y - 0.06, y + 0.26, z - 0.3, x1 - x0, 0.9, nth(tones, 3), 0.07, j * 3.3 + x0);
  }
  for (const i of each(bays + 1)) box(wood, mix(x0, x1, i / bays), low, top, z - 0.3, 0.46, 1, nth(tones, 1), 0.08, i * 1.9 + x0);
}

// ------------------------------------------------------------------------------- what she runs on

/** A bookcase right across the room, as wide as a cliff. */
export const bookcase: PieceMaker = (solid, { random }) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    const wood = bench('wood');
    // Above: boards, with a rounded edge in front where her claws find a hold.
    for (const i of each(4)) box(wood, 0, -0.5, 0, mix(d - 1, -d + 1, i / 3), w * 2, (d * 2) / 4 - 0.03, nth(OAK, i * 3), 0.08, i * 5);
    for (const s of [1, -1]) {
      box(wood, 0, -0.62, -0.02, s * (d + 0.12), w * 2 + 0.3, 0.6, DARK[3] as Tone, 0.18, s);
      box(bench('gold'), 0, -0.86, -0.66, s * (d + 0.12), w * 2, 0.3, BRASS[1] as Tone, 0.06);
      const side = made((own) => {
        shelves(own, -w, w, -tall + 1, -0.8, 0, DARK, { bay: 6.2 });
        box(own('wood'), 0, -tall, -tall + 1, -0.1, w * 2, 0.7, DARK[0] as Tone, 0.12);
      });
      side.position.z = s * d;
      side.rotation.y = s > 0 ? 0 : Math.PI;
      add(side);
    }
    for (const s of [-1, 1]) box(wood, s * (w + 0.1), -tall, 0, 0, 0.5, d * 2 + 0.3, DARK[1] as Tone, 0.12, s);
    // What stands about up here: globes, busts and a stuffed owl nobody has dusted, all far from the middle.
    for (const s of [-1, 1]) {
      const x = s * (w - 2.4);
      const z = random.range(-1, 1);
      bench('plaster').lathe([x, 0, z], [0, 1, 0], curved([[0, 0.9], [0.3, 0.8], [0.7, 0.5], [1.1, 0.7], [1.5, 1.05], [1.9, 0.6], [2.2, 0.42], [2.6, 0.58], [3.1, 0.56], [3.5, 0.001]]), 16, CREAM[1] as Tone);
      for (const t of [-1, 1]) bench('plaster').tube([[x, 2.55, z + 0.5], [x + t * 0.5, 2.44, z + 0.52], [x + t * 0.75, 2.72, z + 0.45]], 0.1, 6, CREAM[1] as Tone);
    }
  });
};

/** The ladder on wheels. Somebody has oiled it too well. */
export const ladder: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    for (const s of [-1, 1]) {
      wood.beam([s * (w - 0.2), -tall, d], [s * (w - 0.2), 0.2, d - 0.1], 0.36, 0.5, OAK[1] as Tone, 0.1);
      bench('metal').lathe([s * (w - 0.2) - 0.16, -tall + 0.34, d], [1, 0, 0], [[0, 0.001], [0.01, 0.42], [0.31, 0.42], [0.32, 0.001]], 16, IRON[1] as Tone);
      bench('gold').tube([[s * (w - 0.2), 0, d - 0.1], [s * (w - 0.2), 0.7, d - 0.5], [s * (w - 0.2), 0.3, -d - 0.3]], 0.12, 6, BRASS[1] as Tone);
    }
    const rungs = Math.round(tall / 1.05);
    for (const i of each(rungs)) wood.tube([[-w + 0.2, -tall + 0.9 + i * 1.05, d - 0.02], [w - 0.2, -tall + 0.9 + i * 1.05, d - 0.02]], 0.15, 7, nth(OAK, i * 3));
  });
};

/** A pile of books: the uppermost one is as large as what she can stand on. */
function pile(bench: Bench, w: number, d: number, tall: number, random: Random): void {
  let y = 0;
  let first = true;
  while (y < tall - 0.3) {
    const thick = Math.min(tall - y, random.range(0.75, 1.3));
    const k = first ? 1 : random.range(0.86, 1.02);
    book(bench, first ? 0 : random.range(-0.2, 0.2), -y - thick, first ? 0 : random.range(-0.2, 0.2), w * 2 * k, thick - 0.02, d * 2 * k, random.pick(COVERS), first ? 0 : random.range(-0.16, 0.16));
    y += thick;
    first = false;
  }
}
/** The piles of the stairs go down to the floor. */
export const books: PieceMaker = (solid, { random, below }) => made((bench) => pile(bench, solid.halfX, solid.halfS, -below, random));

/** A tower of books that somebody has built too high. */
export const tower: PieceMaker = (solid, { random }) => made((bench) => pile(bench, solid.halfX, solid.halfS, solid.top - solid.bottom, random));

/** A book that is a box: its lid is open. */
export const boxbook: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  return made((bench) => {
    const m = bench('skin');
    const red = tone('#7a1c2c');
    box(m, 0, -0.8, -0.5, 0, w * 2, d * 2, red, 0.08);
    for (const s of [-1, 1]) {
      box(bench('cloth'), s * (w - 0.2), -0.5, 0.06, 0, 0.4, d * 2, CREAM[0] as Tone, 0.05);
      box(bench('cloth'), 0, -0.5, 0.06, s * (d - 0.2), w * 2, 0.4, CREAM[0] as Tone, 0.05);
    }
    box(bench('cloth'), 0, -0.52, -0.02, 0, w * 2 - 0.7, d * 2 - 0.7, tone('#2c3a78'), 0.02);
    // The lid leans against the shelf.
    m.beam([0, 0, -d - 0.05], [0, d * 2, -d - 0.5], w * 2, 0.3, red, 0.06);
    bench('gold').beam([0, 0.6, -d + 0.12], [0, d * 2 - 0.6, -d - 0.28], w * 1.3, 0.06, BRASS[1] as Tone, 0.02);
    for (const s of [-1, 1]) bench('gold').tube([[s * w * 0.5, -0.5, d + 0.02], [s * w * 0.5, -0.24, d + 0.12]], 0.14, 6, BRASS[1] as Tone);
  });
};

/** A lamp with a shade of green glass. Its upper side is a dish of brass. */
export const greenlamp: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.06;
  const g = made((bench) => {
    const gold = bench('gold');
    gold.lathe([0, 0, 0], [0, -1, 0], [[0, 0.001], [0, r * 0.3], [0, r * 0.62], [0.04, r * 0.64], [0, r * 0.68], [0, r * 0.94], [0.12, r]], 34, (_t, i) => nth(BRASS, [1, 0, 1, 2, 1, 0, 1][i] as number));
    bench('glass').lathe([0, -0.1, 0], [0, -1, 0], curved([[0, r], [0.2, r * 1.03], [0.9, r * 1.1], [1.6, r * 1.02], [1.8, r * 0.98]]), 34, (t) => (t < 0.5 ? tone('#1f7a50') : tone('#2fa06a')));
    gold.tube(ring(0, -1.9, 0, r * 0.98, 34), 0.1, 6, BRASS[1] as Tone, { closed: true });
    bench('glow').lathe([0, -1.5, 0], [0, -1, 0], [[0, 0.001], [0.01, r * 0.9], [0.05, r * 0.88], [0.06, 0.001]], 26, tone('#a8803c'));
    for (const i of each(3)) {
      const a = (i / 3) * TAU + 0.5;
      gold.tube([[Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9], [Math.cos(a) * r * 0.5, 2.8, Math.sin(a) * r * 0.5], [0, 5.2, 0]], 0.07, 5, BRASS[2] as Tone);
    }
    gold.lathe([0, 5, 0], [0, 1, 0], [[0, 0.1], [0.12, 0.42], [0.5, 0.38], [0.7, 0.1]], 12, BRASS[1] as Tone);
    for (const i of each(12)) bench('glass').lathe([Math.cos((i / 12) * TAU) * r * 0.98, -1.95, Math.sin((i / 12) * TAU) * r * 0.98], [0, -1, 0], [[0, 0.03], [0.16, 0.09], [0.32, 0.001]], 6, CREAM[1] as Tone);
  });
  const rope = made((bench) => bench('metal').tube([[0, 0, 0], [0, 5, 0], [0, 20, 0]], 0.07, 5, BRASS[2] as Tone, { caps: false }));
  rope.position.y = 5.6;
  return hung(g, rope, 9);
};

/** The countries of the world, as they were drawn when one half of them was still missing. */
const earth = (): string =>
  printed(
    'earth',
    () => {
      const [w, h] = [1024, 512];
      const pen = canvas(w, h, '#3f7fa8');
      const random = new Random('earth');
      pen.strokeStyle = 'rgba(240, 220, 170, 0.35)';
      pen.lineWidth = 2;
      for (const i of each(12)) {
        pen.beginPath();
        pen.moveTo((i * w) / 12, 0);
        pen.lineTo((i * w) / 12, h);
        pen.moveTo(0, (i * h) / 12);
        pen.lineTo(w, (i * h) / 12);
        pen.stroke();
      }
      for (const i of each(9)) {
        const [cx, cy, r] = [random.range(0, w), random.range(h * 0.16, h * 0.84), random.range(50, 105)];
        const points = each(26).map((k): [number, number] => {
          const a = (k / 26) * TAU;
          const q = r * (0.7 + 0.24 * Math.sin(a * 3 + i) + 0.16 * Math.sin(a * 5 + i * 2.2) + random.range(-0.05, 0.05));
          return [cx + Math.cos(a) * q * 1.25, cy + Math.sin(a) * q * 0.8];
        });
        for (const dx of [-w, 0, w]) {
          pen.fillStyle = nth(['#d8b45a', '#7fa84e', '#c8763c', '#b0a060', '#8fb060'], i);
          pen.strokeStyle = '#6a4a24';
          pen.lineWidth = 5;
          pen.beginPath();
          for (const [x, y] of points) pen.lineTo(x + dx, y);
          pen.closePath();
          pen.fill();
          pen.stroke();
        }
      }
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

/** The globe: so large that only its upper half looks out of its frame. It turns below her feet. */
export const globe: PieceMaker = (solid) => {
  const r = 8;
  const shape = new THREE.SphereGeometry(r, 48, 32);
  shape.setAttribute('color', new THREE.BufferAttribute(new Float32Array(shape.getAttribute('position').count * 3).fill(1), 3));
  const ball = part(shape, 'skin', earth());
  // Its axis lies along the way, so that the ground under her feet runs to the side.
  ball.rotation.x = Math.PI / 2;
  const hold = new THREE.Group();
  hold.add(ball);
  hold.position.y = -r + 0.04;
  const speed = (solid.belt?.x ?? 0) / r;
  const frame = made((bench) => {
    const wood = bench('wood');
    wood.tube(ring(0, -7.4, 0, r + 0.7, 40), 0.7, 9, DARK[1] as Tone, { closed: true });
    bench('gold').tube(ring(0, -6.7, 0, r + 0.7, 40), 0.16, 6, BRASS[1] as Tone, { closed: true });
    for (const i of each(6)) {
      const a = ((i + 0.5) / 6) * TAU;
      wood.lathe([Math.cos(a) * (r + 0.8), -10.6, Math.sin(a) * (r + 0.8)], [0, 1, 0], curved([[0, 0.7], [0.4, 0.8], [0.8, 0.4], [2, 0.5], [2.8, 0.34], [3.4, 0.6]]), 12, DARK[0] as Tone);
    }
  });
  return alive(group(hold, frame), [hold], (_now, dt) => void (hold.rotation.z -= speed * dt));
};

/** A pouffe of leather that has never lost its springs. */
export const pouffe: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.05;
  const tall = solid.top - solid.bottom - 0.3;
  return made((bench) => {
    const m = bench('skin');
    m.lathe([0, -tall, 0], [0, 1, 0], curved([[0, r * 0.8], [0.14, r * 0.96], [tall * 0.5, r * 1.06], [tall * 0.86, r * 0.98], [tall * 0.97, r * 0.7], [tall, r * 0.3], [tall, 0.001]]), 36, (t) => (t < 0.55 ? tone('#7a3a22') : tone('#a8583a')), (t, a) => 1 - 0.03 * Math.abs(Math.cos(a * 6)) * (t > 0.1 && t < 0.8 ? 1 : 0.4));
    bench('gold').ball(0, 0.02, 0, [0.2, 0.08, 0.2], BRASS[1] as Tone, 10, 6);
    bench('cloth').tube(ring(0, -tall * 0.14, 0, r * 0.98, 30), 0.08, 5, BRASS[0] as Tone, { closed: true });
  });
};

/** The desk of the master of the house, with a top of green leather. */
export const desk: PieceMaker = (solid, { random }) => {
  const { halfX: w, halfS: l } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const wood = bench('wood');
    box(wood, 0, -0.6, -0.02, 0, w * 2 + 0.2, l * 2 + 0.2, DARK[1] as Tone, 0.18);
    box(bench('skin'), 0, -0.05, 0, 0, w * 2 - 1.6, l * 2 - 1.6, tone('#2f5a42'), 0.02);
    for (const s of [-1, 1]) {
      box(bench('gold'), s * (w - 1), -0.03, 0.012, 0, 0.14, l * 2 - 2, BRASS[1] as Tone, 0.01);
      box(bench('gold'), 0, -0.03, 0.012, s * (l - 1), w * 2 - 2, 0.14, BRASS[1] as Tone, 0.01);
      // Drawers along the sides.
      const n = 9;
      for (const i of each(n)) {
        const z = mix(l - 2, -l + 2, i / (n - 1));
        for (const [y0, y1] of [[-2.2, -0.8], [-3.7, -2.35]] as const) {
          box(wood, s * (w - 0.1), y0, y1, z, 0.24, (l * 2) / n - 0.4, nth(DARK, i + 3), 0.1, i * 2 + y0);
          bench('gold').ball(s * (w + 0.1), (y0 + y1) / 2, z, 0.14, BRASS[1] as Tone, 8, 6);
        }
      }
      box(wood, 0, -tall, -tall + 0.8, s * (l - 0.2), w * 2 + 0.1, 0.5, DARK[3] as Tone, 0.14, s);
    }
    box(wood, 0, -tall, -0.5, 0, w * 2 - 0.4, l * 2 - 0.4, DARK[0] as Tone, 0.12);
    // Paper, pencils, a magnifying glass and stamps at the edges.
    for (const i of each(16)) {
      const s = i % 2 ? 1 : -1;
      const z = mix(l - 2, -l + 2, (i + 0.5) / 16);
      if (i % 4 < 2) box(bench('cloth'), s * (w - 1.7 - random.range(0, 0.7)), 0.005, 0.03 + 0.02 * (i % 3), z, 1.5, 1.9, CREAM[i % 3] as Tone, 0.005);
      else bench('wood').tube([[s * (w - 2.2), 0.13, z - 1], [s * (w - 0.8), 0.13, z + 0.9]], 0.12, 6, nth([tone('#d8a030'), tone('#b0302c'), tone('#2f5a8a')], i));
    }
    // Two reading lamps.
    for (const [x, z] of [[-w + 0.9, l * 0.5], [w - 0.9, -l * 0.45]] as const) {
      bench('gold').lathe([x, 0, z], [0, 1, 0], curved([[0, 0.7], [0.14, 0.66], [0.3, 0.16], [1.6, 0.1], [2.6, 0.12]]), 14, BRASS[1] as Tone);
      const shade = bench('glass');
      shade.tube([[x, 2.7, z - 1.2], [x, 2.7, z + 1.2]], 0.55, 14, tone('#2a9058'));
      bench('glow').tube([[x, 2.36, z - 1], [x, 2.36, z + 1]], 0.3, 8, tone('#a8823c'));
    }
  });
};

/** A book that lies open. The two halves of its pages are as soft as a hill. */
export const openbook: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench, add) => {
    box(bench('skin'), 0, -tall, -tall + 0.14, 0, w * 2 + 0.2, d * 2 + 0.2, tone('#2a4a80'), 0.05);
    const paper = bench('cloth');
    const ink = bench('skin');
    for (const s of [-1, 1]) {
      const [wall, cap] = boulder(w / 2 - 0.05, d - 0.12, tall - 0.16, (deep, _p, out) => out.copy(CREAM[0] as Tone).multiplyScalar(0.84 + 0.12 * Math.sin(deep * 40)), (_p, out) => out.copy(CREAM[1] as Tone), { square: 9, bulge: 0.03, rough: 0.02, edge: 0.2, sides: 40 });
      for (const g of [wall, cap]) {
        const mesh = part(g, 'cloth');
        mesh.position.x = (s * w) / 2;
        add(mesh);
      }
      for (const i of each(10)) box(ink, (s * w) / 2 + (i % 4 === 3 ? -0.3 : 0), 0.004, 0.014, d - 1 - i * ((d * 2 - 2) / 9), w - 0.8 - (i % 4 === 3 ? 0.6 : 0), 0.13, IRON[1] as Tone, 0);
    }
    paper.beam([0, 0.02, d - 0.1], [0, 0.02, -d - 1.3], 0.34, 0.04, RED[1] as Tone, 0.01);
  });
};

/** An inkpot of glass. */
export const inkpot: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS);
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    bench('glass').lathe([0, -tall, 0], [0, 1, 0], curved([[0, r * 0.92], [0.12, r * 1.04], [tall * 0.62, r * 1.02], [tall * 0.8, r * 0.8]]), 8, tone('#27408f'));
    bench('gold').lathe([0, -0.5, 0], [0, 1, 0], [[0, r * 0.84], [0.04, r * 0.96], [0.34, r * 0.98], [0.5, r * 0.96], [0.5, 0.001]], 26, BRASS[1] as Tone);
    for (const i of each(5)) bench('skin').ball(Math.cos(i * 1.7) * r * 1.4, -tall + 0.03, Math.sin(i * 1.7) * r * 1.5, [0.2 + 0.08 * (i % 3), 0.03, 0.17], tone('#1f2f74'), 9, 5);
  });
};

/** A quill as high as a tree, in its stand. */
export const quill: PieceMaker = (solid) => {
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const m = bench('cloth');
    m.tube(each(12).map((i): Point => [0.12 * Math.sin((i / 11) * 2.6), -tall + (i / 11) * tall, 0]), (t) => 0.3 - 0.12 * t, 9, CREAM[1] as Tone);
    // Barbs to both sides and backwards.
    for (const i of each(34)) {
      const k = 0.16 + (i / 33) * 0.8;
      const y = -tall + k * tall;
      const long = 1.7 * Math.sin(Math.min(1, (k - 0.1) * 1.5) * Math.PI * 0.72) + 0.2;
      for (const s of [-1, 1]) m.beam([0.12, y, -0.05], [s * long, y + 0.75, -0.3 - 0.2 * long], 0.3, 0.05, nth([tone('#c83c30'), tone('#e8a83c'), tone('#d8583c')], Math.floor(i / 6)), 0.01);
    }
    bench('gold').lathe([0, -tall, 0], [0, 1, 0], curved([[0, 1.1], [0.2, 1.05], [0.5, 0.6], [0.8, 0.46], [1, 0.5]]), 18, BRASS[1] as Tone);
  });
};

/** The great deeds of the house, woven in wool. If one looks closely the hare runs after the hunter. */
const deeds = (): string =>
  printed(
    'deeds',
    () => {
      const [w, h] = [640, 1160];
      const pen = canvas(w, h, '#b8935a');
      const sky = pen.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, '#6f8a98');
      sky.addColorStop(0.5, '#c8b078');
      sky.addColorStop(1, '#6a7a3e');
      pen.fillStyle = sky;
      pen.fillRect(60, 60, w - 120, h - 120);
      const hill = (y: number, color: string, a: number): void => {
        pen.fillStyle = color;
        pen.beginPath();
        pen.moveTo(60, h - 60);
        for (let x = 60; x <= w - 60; x += 10) pen.lineTo(x, y + Math.sin(x * 0.012 + a) * 40);
        pen.lineTo(w - 60, h - 60);
        pen.fill();
      };
      hill(420, '#7f9468', 0.4);
      hill(640, '#5f7a44', 2);
      hill(880, '#4a6236', 4.2);
      const tree = (x: number, y: number, r: number): void => {
        pen.fillStyle = '#5a3a24';
        pen.fillRect(x - r * 0.12, y, r * 0.24, r * 1.3);
        for (const [i, color] of ['#2f5a34', '#3f7040', '#58864a'].entries()) {
          pen.fillStyle = color;
          for (const k of each(5)) {
            pen.beginPath();
            pen.arc(x + Math.cos(k * 1.3 + i) * r * 0.42, y - r * 0.3 + Math.sin(k * 1.3 + i) * r * 0.36 - i * 5, r * (0.46 - i * 0.09), 0, TAU);
            pen.fill();
          }
        }
      };
      tree(150, 380, 100);
      tree(500, 560, 120);
      tree(130, 800, 90);
      // Nimrod runs, with his moustache in the wind.
      pen.strokeStyle = '#2a1a14';
      pen.lineCap = 'round';
      const [nx, ny] = [390, 760];
      pen.fillStyle = '#8a2430';
      pen.beginPath();
      pen.ellipse(nx, ny, 34, 62, 0.25, 0, TAU);
      pen.fill();
      pen.fillStyle = '#e8b890';
      pen.beginPath();
      pen.ellipse(nx + 22, ny - 84, 20, 28, 0.2, 0, TAU);
      pen.fill();
      pen.fillStyle = '#2f5a3c';
      pen.beginPath();
      pen.ellipse(nx + 26, ny - 108, 40, 9, 0.2, 0, TAU);
      pen.ellipse(nx + 24, ny - 122, 20, 16, 0.2, 0, TAU);
      pen.fill();
      pen.lineWidth = 7;
      pen.beginPath();
      pen.moveTo(nx + 30, ny - 76);
      pen.quadraticCurveTo(nx, ny - 70, nx - 30, ny - 92);
      pen.stroke();
      pen.lineWidth = 15;
      pen.strokeStyle = '#4a3420';
      for (const [a, b, c, d] of [[-8, 50, -62, 110], [12, 50, 62, 112], [-10, -30, -66, -52], [20, -30, 78, -44]] as const) {
        pen.beginPath();
        pen.moveTo(nx + a, ny + b);
        pen.lineTo(nx + c, ny + d);
        pen.stroke();
      }
      // And the hare behind him.
      const [hx, hy] = [190, 900];
      pen.fillStyle = '#e8dcc0';
      for (const [dx, dy, rx, ry, a] of [[0, 0, 62, 36, -0.25], [62, -34, 26, 22, 0], [58, -78, 9, 34, 0.15], [78, -76, 9, 34, 0.35], [-58, 10, 15, 15, 0], [40, 36, 34, 9, 0.5], [-46, 36, 40, 10, -0.5]] as const) {
        pen.beginPath();
        pen.ellipse(hx + dx, hy + dy, rx, ry, a, 0, TAU);
        pen.fill();
      }
      pen.fillStyle = '#2a1a14';
      pen.beginPath();
      pen.arc(hx + 72, hy - 38, 5, 0, TAU);
      pen.fill();
      // A border of leaves and stags' heads.
      pen.fillStyle = '#6a1c26';
      for (const [x, y, a, b] of [[0, 0, w, 60], [0, h - 60, w, 60], [0, 0, 60, h], [w - 60, 0, 60, h]] as const) pen.fillRect(x, y, a, b);
      pen.fillStyle = pen.strokeStyle = '#e0b050';
      for (const i of each(13)) for (const x of [30, w - 30]) {
        pen.beginPath();
        pen.ellipse(x, 90 + i * 82, 11, 25, i % 2 ? 0.5 : -0.5, 0, TAU);
        pen.fill();
      }
      for (const [x, y] of [[30, 30], [w - 30, 30], [30, h - 30], [w - 30, h - 30]] as const) stagHead(pen, x, y, 22);
      for (const i of each(6)) for (const y of [30, h - 30]) {
        pen.beginPath();
        pen.ellipse(110 + i * 84, y, 25, 11, 0.4, 0, TAU);
        pen.fill();
      }
      pen.strokeRect(60, 60, w - 120, h - 120);
      // Threads.
      pen.globalAlpha = 0.12;
      pen.fillStyle = '#000';
      for (let y = 0; y < h; y += 5) pen.fillRect(0, y, w, 2);
      pen.fillStyle = '#fff2d0';
      for (let x = 0; x < w; x += 6) pen.fillRect(x, 0, 1.5, h);
      pen.globalAlpha = 1;
      return pen.canvas;
    },
    { fromTop: true },
  );

/** A tapestry right up to the attic. */
export const tapestry: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const tall = solid.top - solid.bottom;
  return made((bench) => {
    const m = bench(`cloth|${deeds()}`);
    const [columns, rows] = [14, 10];
    const at = (i: number, j: number): number => {
      const [u, t] = [i / columns, j / rows];
      return m.vertex(mix(-w, w, u), -t * (tall - 1.2), d + 0.02 + 0.16 * Math.sin(u * 13 + t * 2) * t, 0.12 * Math.cos(u * 13 + t * 2) * -t, 0, 1, u, t, WHITE, 0.88 + 0.14 * Math.sin(u * 13 + t * 2 + 0.8) * t);
    };
    const grid = each(rows + 1).map((j) => each(columns + 1).map((i) => at(i, j)));
    for (const j of each(rows)) for (const i of each(columns)) {
      const [a, b, c, e] = [grid[j + 1]?.[i], grid[j + 1]?.[i + 1], grid[j]?.[i + 1], grid[j]?.[i]] as [number, number, number, number];
      m.triangle(a, b, c);
      m.triangle(a, c, e);
    }
    fringe(bench('cloth'), [-w, -tall + 1.2, d + 0.06], [w, -tall + 1.2, d + 0.06], 0.6, 0.34);
    bench('gold').tube([[-w - 0.8, 0.05, d - 0.1], [w + 0.8, 0.05, d - 0.1]], 0.28, 9, BRASS[0] as Tone);
    for (const s of [-1, 1]) bench('gold').ball(s * (w + 1), 0.05, d - 0.1, 0.55, BRASS[1] as Tone, 11, 8);
    box(bench('wood'), 0, -0.5, -0.05, -0.2, w * 2 + 1, d * 2 - 0.5, DARK[1] as Tone, 0.1);
  });
};

// ------------------------------------------------------------------------------------- the room

export function library(site: LodgeSite): void {
  const zone = site.span('library');
  const study = site.span('study');
  const attic = site.span('attic');
  const from = zone.from;
  const end = attic.from + 13.4;
  const at = (s: number): number => from + 14 + s;
  const room = site.room(from, end, 17, 34, { seen: [from - 34, end + 26] });
  const look: WallLook = { wood: DARK, panel: 2, paper: `plaster|${damask('#2f5a4a')}`, bay: 15 };
  room.floorboards(polished('parquet', 0.4), tone('#8a5c3e'));
  room.carpet(`cloth|${runner('#1f5a44', 9)}`, 9, 8, 60);
  room.carpet(`cloth|${runner('#1f5a44', 9)}`, 9, 88, 168);
  room.carpet(`cloth|${runner('#1f5a44', 9)}`, 9, 226, end - from - 1);
  const panes = [150, 176].map((s) => ({ at: at(s), wide: 8, low: 4, high: 22 }));
  room.wall('left', { ...look, pilasters: false });
  room.wall('right', { ...look, pilasters: false }, panes);
  room.wall('back', look, [{ at: 0, wide: 12.6, low: 0, high: 11.4 }]);
  room.doorway('back', 0, 12.6, 11.4, DARK);
  room.ceiling(DARK, 15);
  const night = nightPane(-18, site.point(at(164), 70, room.floor + 46), 6);
  for (const pane of panes) room.window('right', { ...pane, curtain: [GREEN[1], GREEN[0]] as Tone[], panes: [4, 8] }, DARK, night);
  // Shelves on both walls, up to where nobody can reach.
  for (const side of ['left', 'right'] as const) {
    const { bench } = room.place(side, [0, 0, 1.6]);
    const x = (s: number): number => (side === 'left' ? s : -s);
    for (const [a, b] of side === 'left' ? [[4, 178], [206, end - from - 2]] as const : [[4, 156], [198, 214], [232, end - from - 2]] as const) {
      shelves(bench, Math.min(x(a), x(b)), Math.max(x(a), x(b)), 1, 25, 0, DARK, { bay: 7.5 });
      box(bench('wood'), (x(a) + x(b)) / 2, 0, 1.1, 0, b - a, 1.4, DARK[0] as Tone, 0.12);
      box(bench('wood'), (x(a) + x(b)) / 2, 24.9, 25.8, 0, b - a + 0.6, 1.8, DARK[3] as Tone, 0.18);
      box(bench('gold'), (x(a) + x(b)) / 2, 24.6, 24.85, 0.3, b - a, 1, BRASS[1] as Tone, 0.05);
    }
  }
  // The study: fire, chairs, and the portrait of the master.
  const s0 = study.from;
  const hearth = room.place('left', [room.along('left', s0 + 5), 0, 0]);
  const burning = fireplace(hearth.bench, hearth.add, 0, 8, 7.6, 34);
  const [fx, fy, fz] = burning.at;
  site.shine(room, fire(burning.wide, burning.tall), 'left', room.along('left', s0 + 5) + fx, fy, fz);
  site.lamp(hearth.at(0, 4, 5.4), '#ff8a38', 46, 1.7, 0.34, 8);
  hearth.burn(onShelf(hearth.bench, -5.6, 5.6, 10.4, 2.6, ['candle', 'pine', 'mug', 'pine', 'candle']));
  portrait(room.place('left', [room.along('left', s0 + 5), 0, 3.6]).bench, 0, 17.4, 5.4, 0, 0.02);
  for (const [s, side, turn] of [[s0 - 10, 'left', 0.6], [s0 + 20, 'left', -0.6], [s0 + 26, 'right', 0.4]] as const) {
    const chair = room.place(side, [room.along(side, s), 0, 3], turn);
    armchair(chair.bench, chair.add, 'skin', tone('#6a3022'), 0.95);
  }
  for (const [s, side] of [[s0 - 3.4, 'left'], [s0 + 31, 'right'], [at(112), 'left'], [at(66), 'right']] as const) {
    const table = room.place(side, [room.along(side, s), 0, 3]);
    const [x, y, z] = lampTable(table.bench, 0, 0, 3.2, new THREE.Color('#ffc070'), 1.3);
    site.lamp(table.at(x, y, z + 1), '#ffb860', 26, 0.9, 0.04, 4);
  }
  const clock = room.place('right', [room.along('right', at(204)), 0, 0]);
  face(clock.bench, 0, 15, 0.4, 2.4);
  trophy(clock.bench, clock.add, 0, 9, 1.6, 0);
  // The wall below the attic, with the tapestry (a look of its own) in its middle.
  const wall = room.place('end');
  wall.bench(`plaster|${damask('#2f5a4a')}`).quad([[-17, 0, 0], [17, 0, 0], [17, 20, 0], [-17, 20, 0]], WHITE, 0.9);
  box(wall.bench('wood'), 0, 19, 20, 0.3, 34, 1, DARK[3] as Tone, 0.16);
  box(wall.bench('wood'), 0, 0, 2, 0.1, 34, 0.5, DARK[1] as Tone, 0.12);
  for (const x of [-11, 11]) portrait(wall.bench, x, 11, 4.6, x < 0 ? 4 : 1, 0.02);
  // Light: green lamps, and a chandelier in the study.
  for (const [s, y, r, k] of [[12, 14, 46, 1], [56, 11.6, 40, 1.05], [96, 20, 50, 1], [134, 15, 48, 0.9], [172, 14, 46, 0.9], [212, 14, 46, 0.9]] as const) site.lamp(room.place(undefined, [0, y, -(at(s) - from)]).at(0, 0, 0), '#ffc47c', r, k, 0.03);
  for (const s of [90, 134, 172]) {
    const spot = room.place(undefined, [s === 134 ? -7 : 7, 21, -(at(s) - from)]);
    spot.bench('metal').tube([[0, 1.4, 0], [0, 13, 0]], 0.07, 5, BRASS[2] as Tone);
    spot.bench('glass').lathe([0, 0, 0], [0, 1, 0], curved([[0, 1.9], [0.5, 1.7], [1.2, 0.8], [1.5, 0.3]]), 20, tone('#2a9058'));
    spot.bench('glow').ball(0, 0.1, 0, [0.7, 0.4, 0.7], tone('#a8803c'), 10, 7);
  }
}
