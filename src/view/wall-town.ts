import * as THREE from 'three';

import { noise3, smooth } from '../core/noise';
import type { Hole } from '../game/types';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { type Area, cracks, outline, stretches, strips, STUFF, weakSpot } from './openings';
import { blend, BRASS, cog, DEEP, FLAME, halo, lip, type Look, slab, type WallKit, WOOD } from './wall-kit';

/** Walls in the town: houses, laundry on the line, clockwork, the gate of the castle. */

// --------------------------------------------------------------------------------- houses

const SHUTTER = tones('#8f3f4a', '#3f7a6a', '#4a5fa0', '#a8693a');
/** Plaster of the houses, and the colour of their stones and boards. */
const FRONTS: readonly (readonly [string, string])[] = [['#e8c08a', '#b8805a'], ['#a8c4d0', '#7890a8'], ['#e0a090', '#a86a68'], ['#d8d0a0', '#a09468'], ['#b8a8d8', '#8070a8'], ['#a8c8a0', '#74906e']];
const ROOF = new THREE.Color('#b0503f');
const OAK = new THREE.Color('#6e4430');
const LEAVES = tones('#4f9a4a', '#6ab04f', '#3f8048');
const FLOWERS = tones('#ff5a7a', '#ffb03a', '#ff8ac0', '#fff0f4');

/** A row of old houses, side by side. The openings are passages and large windows. */
export const facade: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const wall = new Mesher();
  const wood = new Mesher();
  const glass = new Mesher();
  const stone = new Mesher();
  const roof = new Mesher();
  const green = new Mesher();
  const front = 0.35;
  const left = style.cave ? area.left : -area.w - 5;
  const right = -left;
  // No border between two houses runs through an opening.
  const cuts = [left];
  while ((cuts[cuts.length - 1] as number) < right - 1) {
    let x = Math.min(right, (cuts[cuts.length - 1] as number) + rng.range(8, 11));
    if (right - x < 5.5) x = right;
    for (let k = 1; k < 40 && x < right && holes.some((hole) => Math.abs(hole.x - x) < hole.w + 1.1); k++) x += k % 2 ? 0.35 * k : -0.35 * k;
    cuts.push(Math.min(right, x));
  }
  const start = rng.int(0, FRONTS.length - 1);
  for (let n = 0; n + 1 < cuts.length; n++) {
    const [x0, x1] = [cuts[n] as number, cuts[n + 1] as number];
    if (x1 - x0 < 1) continue;
    const [plaster, second] = kit.tones ?? (tones(...(FRONTS[(start + n) % FRONTS.length] as readonly [string, string])) as [Tone, Tone]);
    const eave = style.cave ? area.top : area.h + rng.range(1.6, 3.4);
    const house: Area = { ...area, left: x0, right: x1, top: eave };
    const deep = front - (n % 2) * 0.22;
    for (const s of strips(house, holes, 2.6, random, 0)) {
      const rows = Math.max(1, Math.round((s.high[0] - s.low[0]) / 2.4));
      const y = (k: number, side: 0 | 1): number => s.low[side] + ((s.high[side] - s.low[side]) * k) / rows;
      const shade = (at: number): number => 0.66 + 0.3 * smooth(-area.h - 8, area.h, at);
      for (let j = 0; j < rows; j++) {
        wall.part((s.x0 + s.x1) / 2, (y(j, 0) + y(j + 1, 0)) / 2, 0, random());
        wall.quad([[s.x0, y(j, 0), deep], [s.x1, y(j, 1), deep], [s.x1, y(j + 1, 1), deep], [s.x0, y(j + 1, 0), deep]], plaster, [shade(y(j, 0)), shade(y(j, 0)), shade(y(j + 1, 0)), shade(y(j + 1, 0))], [s.x0, -y(j, 0)]);
      }
    }
    // Corner posts, and beams between the storeys.
    for (const x of [x0 + 0.24, x1 - 0.24]) {
      wood.part(x, 0, front, random());
      wood.beam([x, Math.max(area.bottom, -area.h - 18), deep + 0.13], [x, eave, deep + 0.13], 0.42, 0.34, OAK, 0.05, random() * 9);
    }
    const floors: number[] = [];
    for (let y = eave - 5.1; y > -area.h - 17; y -= 4.9) floors.push(y);
    for (const y of [...floors, eave - 0.2]) {
      for (const [from, to] of stretches(house, holes, y, 0.85)) {
        wood.part((from + to) / 2, y, front, random());
        wood.beam([from, y, deep + 0.15], [to, y, deep + 0.15], 0.46, 0.36, OAK, 0.05, random() * 9);
      }
    }
    // Windows, some of them with light, and slanted beams between them.
    const count = Math.max(1, Math.floor((x1 - x0 - 1.4) / 2.9));
    const gap = (x1 - x0) / count;
    for (const y of floors) {
      for (let i = 0; i < count; i++) {
        const x = x0 + (i + 0.5) * gap;
        const wy = y + 2.5;
        if ([[-1.7, -1.5], [1.7, -1.5], [-1.7, 1.6], [1.7, 1.6], [0, 0], [0, 1.6], [0, -1.5]].some(([dx, dy]) => kit.gap(x + (dx as number), wy + (dy as number)) < 0.7)) continue;
        const lit = random() < 0.55;
        window_(glass, wood, x, wy, 0.78, 1.16, deep, lit, SHUTTER[(start + n) % SHUTTER.length] as Tone, kit);
        if (lit) kit.light(halo(x, wy, deep + 0.5, 2.3, '#8a5422'));
        if (random() < 0.6) flowers(green, wood, x, wy - 1.36, deep, kit);
      }
      for (let i = 1; i < count; i++) {
        const x = x0 + i * gap;
        const side = i % 2 ? 1 : -1;
        if (!kit.solid(x, y + 2.4, 2.4)) continue;
        wood.part(x, y + 2.4, front, random());
        wood.beam([x - side * 0.4, y + 0.2, deep + 0.1], [x + side * 0.4, y + 4.6, deep + 0.1], 0.26, 0.26, OAK, 0.04, random() * 9);
      }
    }
    if (style.cave) continue;
    // The gable with a little window, and the roof behind it.
    const middle = (x0 + x1) / 2;
    const ridge = eave + (x1 - x0) * 0.62;
    wall.part(middle, eave + 1.5, 0, random());
    const first = wall.size;
    for (const [x, y] of [[x0, eave], [x1, eave], [middle, ridge]] as const) wall.vertex(x, y, deep, 0, 0, 1, x, -y, plaster, 0.95);
    wall.triangle(first, first + 1, first + 2);
    for (const side of [-1, 1]) {
      const [ex, far] = [side < 0 ? x0 - 0.5 : x1 + 0.5, deep - 7];
      roof.part((ex + middle) / 2, (eave + ridge) / 2, 0, random());
      const [low, high]: [Point, Point] = [[ex, eave - 0.5, deep + 0.75], [middle, ridge + 0.3, deep + 0.75]];
      const [lowFar, highFar]: [Point, Point] = [[ex, eave - 0.5, far], [middle, ridge + 0.3, far]];
      roof.quad(side < 0 ? [lowFar, low, high, highFar] : [low, lowFar, highFar, high], ROOF, 0.95);
      wood.part((ex + middle) / 2, (eave + ridge) / 2, front, random());
      wood.beam([ex, eave - 0.62, deep + 0.62], [middle, ridge + 0.12, deep + 0.62], 0.34, 0.36, blend(OAK, second, 0.35).clone(), 0.05, side);
    }
    window_(glass, wood, middle, eave + (ridge - eave) * 0.34, 0.5, 0.62, deep, random() < 0.7, SHUTTER[(start + n + 1) % SHUTTER.length] as Tone, kit);
  }
  // Frames of stone, thick as the wall.
  for (const hole of holes) stoneFrame(stone, hole, front + 0.28, 0.62, STONE, kit);
  kit.add(wall, STUFF.plaster());
  kit.add(stone, STUFF.stone());
  kit.add(wood, STUFF.wood());
  kit.add(glass, STUFF.window());
  kit.add(roof, STUFF.roof());
  kit.add(green, STUFF.leaf());
  if (kit.e.brittle) kit.crack(front + 0.4);
  kit.rims('#ffd9a0', front + 0.6);
};

function flowers(green: Mesher, wood: Mesher, x: number, y: number, front: number, kit: WallKit): void {
  const { rng, random } = kit;
  wood.part(x, y, front, random());
  wood.beam([x - 0.8, y, front + 0.42], [x + 0.8, y, front + 0.42], 0.34, 0.42, WOOD[1] as Tone, 0.05, 2);
  green.part(x, y, front, random());
  for (let i = 0; i < 9; i++) {
    const bloom = i % 2 === 1;
    const at = -0.75 + (i / 8) * 1.5;
    green.ball(x + at, y + 0.24 + random() * 0.16, front + 0.45 + random() * 0.14, (bloom ? 0.12 : 0.19) + random() * 0.04, (bloom ? rng.pick(FLOWERS) : rng.pick(LEAVES)) as Tone, 6, 4);
  }
}

function window_(glass: Mesher, wood: Mesher, x: number, y: number, w: number, h: number, front: number, lit: boolean, shutter: Tone, kit: WallKit): void {
  const { random } = kit;
  glass.part(x, y, front, random());
  const pane = lit ? new THREE.Color().setHSL(0.09 + random() * 0.03, 0.95, 0.5 + random() * 0.1) : NIGHT;
  glass.quad([[x - w, y - h, front + 0.06], [x + w, y - h, front + 0.06], [x + w, y + h, front + 0.06], [x - w, y + h, front + 0.06]], pane, [0.75, 0.75, 1.1, 1.1]);
  const frame = new THREE.Color('#e8dcc4');
  wood.part(x, y, front, random());
  for (const [p, q, t] of [
    [[x - w, y - h], [x - w, y + h], 0.16], [[x + w, y - h], [x + w, y + h], 0.16], [[x - w - 0.1, y + h], [x + w + 0.1, y + h], 0.2], [[x - w - 0.2, y - h], [x + w + 0.2, y - h], 0.24],
    [[x, y - h], [x, y + h], 0.09], [[x - w, y + h * 0.25], [x + w, y + h * 0.25], 0.09],
  ] as const) {
    wood.beam([p[0], p[1], front + 0.12], [q[0], q[1], front + 0.12], t, t > 0.2 ? 0.44 : 0.2, frame, 0.03, 1);
  }
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [x - w - 0.16 - w, x - w - 0.14] : [x + w + 0.14, x + w + 0.16 + w];
    wood.board(a, b, [y - h - 0.05, y - h - 0.05], [y + h + 0.05, y + h + 0.05], front + 0.17, 0.12, shutter, 0.05, random() * 5);
  }
}
const NIGHT = new THREE.Color('#1c2a55');

/** Blocks of stone around an opening. */
function stoneFrame(m: Mesher, hole: Hole, front: number, wide: number, tone: Tone, kit: WallKit): void {
  const count = Math.max(12, Math.round((hole.w + hole.h) * 2.6));
  const inner = outline(hole, 0, count * 4);
  const outer = outline(hole, wide, count * 4);
  const back = -DEEP;
  const step = 4;
  for (let i = 0; i < inner.length; i += step) {
    const at = (list: readonly [number, number][], k: number): [number, number] => list[(i + k) % list.length] as [number, number];
    const big = (i / step) % 2 ? 1 : 1.12;
    const shade = blend(tone, STONE, 0.3 + kit.random() * 0.4).clone().multiplyScalar(0.85 + kit.random() * 0.3);
    const [mx, my] = at(inner, step / 2);
    m.part(mx, my, front, kit.random());
    for (let k = 0; k < step; k++) {
      const [a, b] = [at(inner, k), at(inner, k + 1)];
      const grow = (p: [number, number], q: [number, number]): [number, number] => [p[0] + (q[0] - p[0]) * big, p[1] + (q[1] - p[1]) * big];
      const c = grow(b, at(outer, k + 1));
      const d = grow(a, at(outer, k));
      const s0 = k === 0 ? 0.72 : 1;
      const s1 = k === step - 1 ? 0.72 : 1;
      m.quad([[a[0], a[1], front], [d[0], d[1], front], [c[0], c[1], front], [b[0], b[1], front]], shade, [s0, s0, s1, s1], [a[0] + a[1], 0]);
      m.quad([[b[0], b[1], back], [a[0], a[1], back], [a[0], a[1], front], [b[0], b[1], front]], shade, [0.4, 0.4, 0.9, 0.9], [a[0] + a[1], 0]);
      m.quad([[d[0], d[1], front - 0.35], [c[0], c[1], front - 0.35], [c[0], c[1], front], [d[0], d[1], front]], shade, 0.8, [0, 0]);
    }
  }
}
const STONE = new THREE.Color('#b0a8b8');

const LINEN = tones('#f2f0ff', '#e8dcf4', '#ffe2ec', '#d8ecff', '#fff0d0', '#d8f4e4');
const PATTERN = tones('#d86a86', '#6a8ad8', '#58b49a', '#e0a04a', '#a878d0');

export const laundry: Look = (kit) => {
  const { area, holes, rng, random } = kit;
  const cloth = new Mesher();
  const wood = new Mesher();
  const rope = new Mesher();
  const far = area.w + 4;
  const wall: Area = { ...area, left: -far, right: far, top: area.h + 1.6, bottom: -area.h - 1.8 };
  const line = (x0: number, x1: number, y: number): void => {
    rope.part((x0 + x1) / 2, y, 0, random());
    rope.tube(Array.from({ length: 7 }, (_, i): Point => [x0 + ((x1 - x0) * i) / 6, y + 0.08 - 0.05 * Math.sin((i / 6) * Math.PI), 0.02]), 0.05, 4, ROPE, { caps: false });
  };
  // Sheets hang from a line above and from the lower edges of the openings.
  for (const s of strips(wall, holes, 3.1, random, 0.22)) {
    const pieces: [number, number][] = [];
    const high = Math.min(s.high[0], s.high[1]);
    let low = Math.max(s.low[0], s.low[1]);
    if (!s.cutLow) low += random() * 1.1;
    const tall = high - low;
    if (tall < 0.25) continue;
    // A very long sheet would look wrong: two lines, one below the other.
    if (tall > 7.5) {
      const y = low + tall * rng.range(0.42, 0.58);
      pieces.push([low, y], [y + 0.05, high]);
    } else pieces.push([low, high]);
    for (const [bottom, top] of pieces) {
      sheet(cloth, s.x0 + 0.04, s.x1 - 0.04, bottom, top, kit, s.cutLow && bottom === low);
      line(s.x0 - 0.1, s.x1 + 0.1, top);
      for (const x of [s.x0 + 0.3, s.x1 - 0.3]) {
        wood.part(x, top, 0.1, random());
        wood.board(x - 0.07, x + 0.07, [top - 0.3, top - 0.3], [top + 0.18, top + 0.18], 0.16, 0.26, PEG, 0.02);
      }
    }
  }
  for (const side of [-1, 1]) {
    const x = side * (far + 0.5);
    wood.part(x, 0, 0, random());
    wood.beam([x, area.bottom, 0], [x + side * 0.1, area.h + 3.2, 0], 0.62, 0.62, WOOD[1] as Tone, 0.1, 2);
    wood.beam([x - side * 2.6, area.h + 1.75, 0], [x + side * 0.8, area.h + 1.85, 0], 0.34, 0.34, WOOD[0] as Tone, 0.06, 4);
    wood.beam([x - side * 1.9, area.h + 1.8, 0], [x, area.h - 0.4, 0], 0.24, 0.24, WOOD[0] as Tone, 0.05, 5);
  }
  kit.add(cloth, STUFF.cloth(), { wave: true });
  kit.add(wood, STUFF.wood());
  kit.add(rope, STUFF.cloth());
  if (kit.e.brittle) {
    const weak = weakSpot(area, holes);
    kit.light(cracks(weak.x, weak.y, 2.8, 0.7, random()));
  }
  kit.rims('#c89858', 0.5);
};
const ROPE = new THREE.Color('#d8c49a');
const PEG = new THREE.Color('#e0b070');

/** One sheet, with a hem and stripes or dots woven in. */
function sheet(m: Mesher, x0: number, x1: number, y0: number, y1: number, kit: WallKit, tight: boolean): void {
  const { rng, random } = kit;
  const nx = Math.max(3, Math.round((x1 - x0) / 0.4));
  const ny = Math.max(3, Math.round((y1 - y0) / 0.42));
  const base = rng.pick(LINEN) as Tone;
  const mark = rng.pick(PATTERN) as Tone;
  const kind = rng.int(0, 3);
  const shift = random() * 6;
  const first = m.size;
  m.part((x0 + x1) / 2, (y0 + y1) / 2, 0, random());
  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      const [s, t] = [i / nx, j / ny];
      const x = x0 + (x1 - x0) * s;
      const hang = (1 - t) * (y1 - y0);
      // Pegs at both ends: the edge hangs through between them.
      const y = y0 + (y1 - y0) * t - Math.sin(s * Math.PI) * 0.12 * t;
      const hem = Math.min(s, 1 - s) * (x1 - x0) < 0.2 || hang > y1 - y0 - 0.25;
      const stripe = kind === 0 ? Math.floor(hang / 0.85) % 2 === 0 : kind === 1 ? hang > y1 - y0 - 1.3 && hang < y1 - y0 - 0.7 : kind === 2 ? (i + j) % 4 === 0 && j % 2 === 0 : false;
      const fold = 0.86 + 0.14 * Math.sin(s * 9 + shift) + 0.06 * Math.sin(s * 23);
      const tone = stripe ? blend(base, mark, 0.75) : hem ? blend(base, mark, 0.35) : base;
      // Next to an opening it hangs still, so that it does not get in the way.
      m.vertex(x, y, 0.1 * Math.sin(s * 9 + shift) * (1 - t * 0.6), Math.cos(s * 9 + shift) * -0.35, 0, 0.93, shift, -hang * (tight ? 0.7 : 1), tone, fold * (0.86 + 0.14 * t));
    }
  }
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const q = first + j * (nx + 1) + i;
      m.triangle(q, q + 1, q + nx + 2);
      m.triangle(q, q + nx + 2, q + nx + 1);
    }
  }
}

// ----------------------------------------------------------------------------- clockwork

const COPPER = new THREE.Color('#d0704a');

/** Riveted plates, pipes and turning wheels. */
export const brass: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const plate = new Mesher();
  const metal = new Mesher();
  const copper = new Mesher();
  const own = kit.tones;
  const seed = kit.e.id;
  const wall: Area = style.cave ? area : { ...area, left: Math.max(area.left, -area.w - 6), right: Math.min(area.right, area.w + 6), top: area.h + 5, bottom: -area.h - 5 };
  const dull = own?.[1] ?? (BRASS[3] as Tone);
  const bright = own?.[0] ?? (BRASS[0] as Tone);
  slab(plate, wall, seed, {
    gap: (x, y) => Math.min(kit.gap(x, y), wall.right - Math.abs(x), wall.top - y, y - wall.bottom),
    step: 1.1,
    back: -DEEP,
    chunk: 3.4,
    relief: (_x, _y, gap) => -lip(gap, 0.35, 0.3),
    tone: (x, y) => blend(dull, bright, 0.25 * noise3(x * 0.5, y * 0.5, seed)).multiplyScalar(0.62),
  });
  // Raised plates with bolts, as many as there is room for.
  const [px, py] = [3.3, 2.7];
  const columns = Math.ceil((wall.right - 0.4) / px);
  const lines = Math.ceil((wall.top - 0.4) / py);
  for (let i = -columns; i < columns; i++) {
    for (let j = -lines; j < lines; j++) {
      const [x, y] = [(i + 0.5) * px, (j + 0.5) * py];
      if (Math.abs(x) > wall.right - px / 2 || Math.abs(y) > wall.top - py / 2) continue;
      let [x0, x1, y0, y1] = [x - px / 2 + 0.1, x + px / 2 - 0.1, y - py / 2 + 0.1, y + py / 2 - 0.1];
      // Next to an opening a plate is shorter, or it is left out.
      const free = (): boolean =>
        [[x0, y0], [x1, y0], [x0, y1], [x1, y1], [(x0 + x1) / 2, y0], [(x0 + x1) / 2, y1], [x0, (y0 + y1) / 2], [x1, (y0 + y1) / 2]].every(([a, b]) => kit.gap(a as number, b as number) > 1.0);
      for (let k = 0; k < 6 && !free(); k++) {
        const [cx, cy] = [(x0 + x1) / 2, (y0 + y1) / 2];
        const gx = kit.gap(cx + 0.1, cy) - kit.gap(cx - 0.1, cy);
        const gy = kit.gap(cx, cy + 0.1) - kit.gap(cx, cy - 0.1);
        if (Math.abs(gx) > Math.abs(gy)) [x0, x1] = gx > 0 ? [x0 + 0.42, x1] : [x0, x1 - 0.42];
        else [y0, y1] = gy > 0 ? [y0 + 0.4, y1] : [y0, y1 - 0.4];
      }
      if (x1 - x0 < 0.9 || y1 - y0 < 0.9 || !free()) continue;
      metal.part((x0 + x1) / 2, (y0 + y1) / 2, 0.2, random());
      metal.board(x0, x1, [y0, y0], [y1, y1], 0.2 + random() * 0.08, 0.22, blend(dull, bright, 0.45 + random() * 0.6).clone().multiplyScalar(0.85 + random() * 0.3), 0.13);
      for (const [a, b] of [[x0 + 0.32, y0 + 0.32], [x1 - 0.32, y0 + 0.32], [x0 + 0.32, y1 - 0.32], [x1 - 0.32, y1 - 0.32]] as const) metal.lathe([a, b, 0.24], [0, 0, 1], [[0, 0.15], [0.08, 0.13], [0.13, 0.001]], 7, BRASS[2] as Tone);
    }
  }
  // Copper pipes run across, wherever they can.
  for (let k = 0; k < 4; k++) {
    const y = rng.range(-area.h - 2, area.h + 2);
    for (const [from, to] of stretches(wall, holes, y, 1.3)) {
      const parts = Math.max(1, Math.round((to - from) / 5));
      for (let i = 0; i < parts; i++) {
        const [a, b] = [from + ((to - from) * i) / parts, from + ((to - from) * (i + 1)) / parts];
        copper.part((a + b) / 2, y, 0.5, random());
        copper.tube([[a, y, 0.52], [b, y, 0.52]], 0.17, 9, COPPER, { caps: i === 0 || i === parts - 1 });
        copper.tube([[b - 0.35, y, 0.52], [b - 0.05, y, 0.52]], 0.25, 9, BRASS[2] as Tone);
      }
    }
  }
  // A thick ring around every opening, with bolts.
  for (const hole of holes) {
    kit.hem(metal, hole, 0.3, 0.42, 0.32, BRASS[2] as Tone);
    outline(hole, 0.98, 20).forEach(([x, y]) => {
      metal.part(x, y, 0.3, random());
      metal.lathe([x, y, 0.1], [0, 0, 1], [[0, 0.22], [0.2, 0.18], [0.28, 0.001]], 7, BRASS[4] as Tone);
    });
  }
  // Wheels that turn, where there is room for them.
  const wheels: { node: THREE.Object3D; speed: number }[] = [];
  const spots: { x: number; y: number; r: number }[] = [];
  for (let tries = 0; tries < 120 && spots.length < 10; tries++) {
    const x = rng.range(-area.w - 3, area.w + 3);
    const y = rng.range(-area.h - 2, area.h + 2);
    const room = Math.min(3.8, kit.gap(x, y) - 1.3, ...spots.map((s) => Math.hypot(s.x - x, s.y - y) - s.r * 0.92));
    if (room < 1 || (spots.length < 3 && room < 2.2 && tries < 60)) continue;
    spots.push({ x, y, r: room });
  }
  spots.forEach(({ x, y, r }, i) => {
    const m = new Mesher();
    const holder = new THREE.Group();
    holder.position.set(x, y, 0.78 + (i % 2) * 0.34);
    m.part(0, 0, 0, random());
    cog(m, r, Math.max(9, Math.round(r * 8)), 0.32, BRASS[[2, 0, 4][i % 3] as number] as Tone, r > 1.6 ? 5 : 3, 0.2);
    m.lathe([0, 0, 0], [0, 0, 1], [[0, r * 0.16], [0.24, r * 0.13], [0.32, 0.001]], 10, BRASS[2] as Tone);
    kit.add(m, STUFF.gold(), { parent: holder });
    kit.group.add(holder);
    wheels.push({ node: holder, speed: ((i % 2 ? 1 : -1) * 1.4) / r });
  });
  kit.update = (dt) => {
    for (const wheel of wheels) wheel.node.rotation.z += dt * wheel.speed;
  };
  kit.add(plate, STUFF.metal());
  kit.add(metal, STUFF.gold());
  kit.add(copper, STUFF.gold());
  if (kit.e.brittle) kit.crack(1.2);
  kit.rims('#ffe2a0', 0.95);
};

// --------------------------------------------------------------------------------- castle

const GRID = tones('#767c94', '#5a607c', '#8c92a8');
const SPIKE = new THREE.Color('#d8dcf0');
const TOWER = tones('#c0b8cc', '#8f8aa8');
const BANNER = new THREE.Color('#8f2f5a');

/** A portcullis between two towers. */
export const gate: Look = (kit) => {
  const { area, holes, rng, random, style } = kit;
  const iron = new Mesher();
  const stone = new Mesher();
  const gold = new Mesher();
  const slit = new Mesher();
  const flag = new Mesher();
  const inner = area.w + 1.6;
  const top = area.h + 1.8;
  const grid: Area = { ...area, left: -inner, right: inner, top, bottom: -area.h - 2.4 };
  const bar = 0.34;
  for (const s of strips(grid, holes, 1.32, random, 0.03)) {
    // One bar at the right side of every strip; the first one also gets one at the left.
    for (const k of s.x0 === grid.left ? ([0, 1] as const) : ([1] as const)) {
      const [low, high] = [s.low[k], s.high[k]];
      if (high - low < 0.2) continue;
      const line = k ? s.x1 : s.x0;
      const y = (low + high) / 2;
      // At the side of an opening the bar stands on the wall, not in the way.
      const side = kit.gap(line + 0.05, y) > kit.gap(line - 0.05, y) ? 1 : -1;
      const x = kit.gap(line, y) < bar ? line + (side * bar) / 2 : line;
      iron.part(x, Math.max(-area.h, Math.min(area.h, y)), 0, random());
      iron.beam([x, low + (s.cutLow ? 0.7 : 0), 0.05], [x, high, 0.05], bar, bar, GRID[rng.int(0, 2)] as Tone, 0.07, random() * 4);
      // Points at the lower ends.
      if (s.cutLow || low <= grid.bottom + 0.1) iron.crystal([x, low + (s.cutLow ? 0.72 : 0), 0.05], [0, -1, 0], 0.72, bar * 0.95, 4, GRID[2] as Tone, SPIKE, Math.PI / 4, 0.4, 1.15);
    }
  }
  for (let y = grid.bottom + 0.9; y < top - 0.2; y += 1.55) {
    for (const [from, to] of stretches(grid, holes, y, 0.12)) {
      iron.part((from + to) / 2, y, 0.2, random());
      iron.beam([from, y, 0.26], [to, y, 0.26], bar * 0.9, bar * 0.7, GRID[1] as Tone, 0.05);
      for (let x = from + 0.66; x < to - 0.2; x += 1.32) {
        gold.part(x, y, 0.4, random());
        gold.lathe([x, y, 0.36], [0, 0, 1], [[0, 0.17], [0.1, 0.14], [0.15, 0.001]], 6, BRASS[4] as Tone);
      }
    }
  }
  // A strong frame around the openings.
  for (const hole of holes) kit.hem(iron, hole, 0.17, 0.3, 0.2, GRID[2] as Tone);
  // Towers left and right, and battlements above. The courses of the stones run on from piece to piece.
  const block = (x0: number, x1: number, y0: number, y1: number, z: number, deep: number, tone: Tone, light = 1): void => {
    stone.part((x0 + x1) / 2, Math.max(-area.h - 2, Math.min(area.h + 2, (y0 + y1) / 2)), 0, random());
    const at = [x0, -y0] as const;
    const shade = (y: number): number => light * (0.74 + 0.3 * smooth(-area.h - 10, area.h + 2, y));
    const back = z - deep;
    stone.quad([[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]], tone, [shade(y0), shade(y0), shade(y1), shade(y1)], at);
    stone.quad([[x0, y0, back], [x0, y0, z], [x0, y1, z], [x0, y1, back]], tone, 0.72 * light, at);
    stone.quad([[x1, y0, z], [x1, y0, back], [x1, y1, back], [x1, y1, z]], tone, 0.66 * light, at);
    stone.quad([[x0, y1, z], [x1, y1, z], [x1, y1, back], [x0, y1, back]], tone, 1.12 * light, at);
    stone.quad([[x0, y0, back], [x1, y0, back], [x1, y0, z], [x0, y0, z]], tone, 0.5 * light, at);
  };
  const [pale, dim] = TOWER as [Tone, Tone];
  const wide = style.cave ? area.right - inner : Math.min(7.5, area.right - inner);
  for (const side of [-1, 1]) {
    const [a, b] = side < 0 ? [-inner - wide, -inner] : [inner, inner + wide];
    for (let y = -area.h - 18; y < top + 3; y += 4.2) block(a, b, y, Math.min(top + 3, y + 4.2), 0.8, 1.9, dim);
    // Large corner stones towards the gate.
    for (let y = -area.h - 16, k = 0; y < top + 2.6; y += 1.5, k++) {
      const w = k % 2 ? 1.0 : 1.6;
      const [c, d] = side < 0 ? [-inner - w, -inner + 0.16] : [inner - 0.16, inner + w];
      stone.part((c + d) / 2, Math.max(-area.h, Math.min(area.h, y + 0.75)), 0, random());
      stone.board(c, d, [y + 0.05, y + 0.05], [y + 1.45, y + 1.45], 1.06, 2.2, blend(pale, dim, random() * 0.5).clone(), 0.12, k);
    }
    if (style.cave) continue;
    // Arrow slits with light behind them, and a banner.
    const x = (a + b) / 2;
    for (const y of [-area.h + 1.5, area.h - 1]) {
      kit.light(halo(x, y, 1.0, 1.7, '#a8622a'));
      slit.part(x, y, 0.8, random());
      slit.quad([[x - 0.2, y - 0.9, 0.83], [x + 0.2, y - 0.9, 0.83], [x + 0.2, y + 0.9, 0.83], [x - 0.2, y + 0.9, 0.83]], FLAME);
      slit.quad([[x - 0.55, y - 0.15, 0.835], [x + 0.55, y - 0.15, 0.835], [x + 0.55, y + 0.15, 0.835], [x - 0.55, y + 0.15, 0.835]], FLAME);
    }
    for (let k = 0; k < 6; k++) {
      const [y0, y1] = [1.8 - k * 0.8, 1.8 - (k + 1) * 0.8];
      const z = (y: number): number => 1.15 + 0.1 * Math.sin(y * 1.7);
      const tail = k === 5 ? 0.6 : 0;
      flag.part(x, y0, 1.1, random());
      flag.quad([[x - 1.2, y1 - tail, z(y1)], [x + 1.2, y1 - tail, z(y1)], [x + 1.2, y0, z(y0)], [x - 1.2, y0, z(y0)]], (k === 0 ? BRASS[0] : BANNER) as Tone, [0.8, 0.8, 1, 1]);
    }
  }
  block(-inner, inner, top, top + 2.6, 0.85, 1.9, pale, 0.9);
  if (!style.cave) for (let x = -inner - wide; x < inner + wide - 1; x += 3.3) block(x + 0.2, x + 2.1, top + 2.9, top + 5.0, 0.9, 1.7, blend(pale, dim, random()).clone());
  kit.add(iron, STUFF.metal());
  kit.add(gold, STUFF.gold());
  kit.add(stone, STUFF.stone());
  kit.add(slit, STUFF.window());
  kit.add(flag, STUFF.cloth());
  if (kit.e.brittle) kit.crack(0.7);
  kit.rims('#ffd9a0', 0.6);
};
