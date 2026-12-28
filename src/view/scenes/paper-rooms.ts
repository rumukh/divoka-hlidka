import { appleTree, bed, boardHill, boardRow, cutline, cutterman, greenhouse, heap, hive, instrument, marks, pencil, pickets, standee, tape } from './paper-craft';
import { balloon, boat, bunch, burst, carousel, cloudBank, ferrisWheel, kite, lanterns, pennants, rainbow, stall, tent, waveRow } from './paper-fair';
import type { Model } from './paper-kit';
import type { Land } from './paper-land';
import { giant, mothLamp, nightGrass, nightHill, nightTree, rays } from './paper-night';
import { combTree, flower, grassRow, hillSide, hungCloud, hungStars, small, tree, type TreeShape } from './paper-props';
import { type Theme, type World, WORLDS } from './paper-worlds';

/** How the worlds of the book are furnished, from one place of the way to another. */

const pick = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;

interface Rows {
  /** What stands in rows across the way, 46 wide to each side, and the hills beside it, 150 wide. */
  front?: (k: number) => Model;
  hill?: (k: number, tall: number) => Model;
  /** Distance of two rows, and how bright the lamps between the hills are. */
  gap?: number;
  lamp?: number;
  halo?: number;
}

/** Rows one behind the other, with lamps between them. */
function rows(land: Land, world: World, from: number, to: number, o: Rows = {}): void {
  const { rng, assets } = land;
  const { grass, hills, lamp } = world;
  const { gap = 13, lamp: power = 1, halo = 1, front = (k) => grassRow(assets, k % 6), hill = (k, tall) => hillSide(assets, k, tall) } = o;
  let k = 0;
  for (let s = from + 5; s < to - 2; s += gap, k++) {
    const start = rng.range(-6, 0);
    land.put(front(k), s, start, { tint: pick(grass, k), row: true });
    land.put(front(k + 3), s + 1.6, start + 1, { tint: pick(grass, k + 1), scale: [-1, 1, 1], row: true });
  }
  k = 0;
  for (let s = from + 12; s < to - 4; s += 34, k++) {
    for (const side of [-1, 1] as const) {
      const tall = pick([17, 26, 12, 34, 21, 15], k + (side > 0 ? 0 : 3));
      const x = side * rng.range(20, 30);
      land.put(hill((k * 2 + (side > 0 ? 1 : 0)) % 6, tall), s + side * 6, x, { scale: [side, 1, 1], tint: pick(hills, k + (side > 0 ? 2 : 0)), wide: true });
      land.light(s + side * 6 + 9, x + side * rng.range(4, 30), rng.range(24, 36), lamp, 1.5 * power, halo);
      land.light(s + side * 6 + 10, x + side * rng.range(40, 100), rng.range(30, 44), lamp, 1.2 * power, halo);
    }
  }
}

function meadow(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.meadow;
  const { trees, flowers, lamp } = world;
  rows(land, world, from, to);
  let k = 0;
  for (let s = from + 8; s < to; s += 9, k++) {
    const side = k % 2 ? 1 : -1;
    const tint = pick(trees, k).crown as string;
    const kind = pick(['round', 'layers', 'poplar', 'comb', 'round', 'layers'] as const, k);
    const tall = pick([20, 24, 27, 19], k);
    const x = side * rng.range(26, 56);
    if (kind === 'comb') land.put(combTree(assets, k % 3), s, x, { scale: tall / 24, tint });
    else land.put(tree(assets, kind, k % 4), s, x, { turn: rng.range(-0.3, 0.3), scale: tall / 30, tint });
    for (let i = 0; i < 4; i++) land.put(flower(assets, (k * 3 + i) % 6), s + rng.range(0, 9), rng.range(-1, 1) * 24, { scale: rng.range(0.8, 1.15), turn: rng.range(-0.4, 0.4), tint: pick(flowers, k + i)[0] });
    if (k % 5 === 2) land.put(small(assets, pick(['hedgehog', 'mushroom', 'snail', 'stump'] as const, Math.floor(k / 5))), s + 4, side * rng.range(8, 15), { turn: 0.2, scale: 1.2 });
    if (k % 3 === 0) land.put(hungCloud(assets, k % 4, 16 + (k % 3) * 5, '#d4ece4', '#a8d8ce'), s, -side * rng.range(17, 46), { y: rng.range(28, 40), kind: 'hung' });
    if (k % 2 === 0) land.put(hungStars(assets, k % 6, '#ffe6a0'), s + 3, side * rng.range(13, 40), { y: rng.range(24, 36), kind: 'hung' });
    if (k % 4 === 1) land.light(s + 4, side * rng.range(4, 16), 20, lamp, 1.1);
  }
}

function woods(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.woods;
  const { trees, lamp } = world;
  rows(land, world, from, to);
  let k = 0;
  for (let s = from + 4; s < to; s += 6.5, k++) {
    for (const side of [-1, 1]) {
      const i = k + (side > 0 ? 1 : 0);
      const kind = pick(['spruce', 'layers', 'round', 'spruce', 'poplar'] as const, k + (side > 0 ? 2 : 0)) as TreeShape;
      land.put(tree(assets, kind, i % 4), s, side * rng.range(22, 64), { turn: rng.range(-0.3, 0.3), scale: pick([30, 36, 26, 40], i) / 30, tint: pick(trees, i).crown as string });
    }
    if (k % 4 === 0) land.light(s + 3, (k % 8 ? 1 : -1) * rng.range(8, 26), 30, lamp, 1.5);
    if (k % 6 === 3) land.put(small(assets, pick(['mushroom', 'stump', 'hedgehog'] as const, Math.floor(k / 6))), s, (k % 12 > 5 ? 1 : -1) * rng.range(8, 17), { scale: 1.3 });
  }
}

/** The cutting room of the captain: all of cardboard, and large tools stand around. */
function cutting(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.cut;
  const { lamp } = world;
  rows(land, world, from, to, { front: (k) => boardRow(assets, k % 3), hill: (k, tall) => boardHill(assets, k % 4, tall), gap: 17 });
  const bright = ['#ff7a5c', '#5ab4c0', '#ffc84a', '#7ac08c', '#f08ab0', '#8a9ae8'];
  for (let s = from + 10; s < to - 60; s += 64) for (const x of [-9.4, 9.4]) land.put(cutline(assets, Math.round((s - from) / 64) % 2 === 0), s, x, { shade: false });
  let k = 0;
  for (let s = from + 9; s < to - 4; s += 13, k++) {
    const side = k % 2 ? 1 : -1;
    const x = side * rng.range(24, 34);
    if (k % 3 === 0) {
      land.put(standee(assets, Math.floor(k / 3) % 5), s, x, { tint: pick(bright, k), turn: side * -0.25 });
      land.light(s + 7, x + side * 2, 24, lamp, 2.2);
    } else if (k % 3 === 1) land.put(tape(assets, Math.floor(k / 3) % 4), s, x + side * 2, { tint: pick(bright, k + 2), turn: side * (0.5 + rng.range(0, 0.4)) });
    else for (let i = 0; i < 3; i++) land.put(pencil(assets, (k + i) % 3), s + i * 3, x + side * (i * 5 - 3), { tint: pick(bright, k + i * 2) });
    land.put(cutterman(assets, k % 2), s + 5, -side * rng.range(9, 15), { turn: side * 0.3, scale: rng.range(0.85, 1.05) });
    land.put(cutterman(assets, (k + 1) % 2), s + 8, -side * rng.range(17, 22), { turn: side * 0.2, scale: rng.range(0.85, 1.05) });
    if (k % 2) land.put(heap(assets, k % 4), s + 2, side * rng.range(8, 17), { scale: rng.range(0.9, 1.4) });
    if (k % 4 === 1) land.light(s + 4, side * rng.range(4, 18), 22, lamp, 1.1);
  }
}

/** A garden with fences and beds. Whatever moves here moves on a pull tab. */
function garden(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.garden;
  const { lamp, trees, flowers } = world;
  rows(land, world, from, to, { front: (k) => (k % 3 === 0 ? pickets(assets, k % 2) : grassRow(assets, k % 6)), gap: 14 });
  let k = 0;
  for (let s = from + 7; s < to; s += 10, k++) {
    const side = k % 2 ? 1 : -1;
    const x = side * rng.range(24, 44);
    land.put(appleTree(assets, k % 3), s, x, { tint: pick(trees, k).crown as string, scale: rng.range(0.85, 1.2), turn: rng.range(-0.3, 0.3) });
    if (k % 6 === 2) {
      land.put(greenhouse(assets), s + 3, -side * 30, { turn: side * 0.5, scale: 1.15 });
      land.light(s - 3, -side * 30, 24, '#b8f0c8', 0.9);
    }
    if (k % 6 === 5) land.put(hive(assets), s, -side * rng.range(17, 23), { scale: 1.3 });
    land.put(bed(assets, k % 3), s + 2, side * rng.range(9, 13));
    if (k % 2) land.put(bed(assets, (k + 1) % 3), s + 6, -side * rng.range(15, 21));
    for (let i = 0; i < 2; i++) land.put(flower(assets, (k * 2 + i) % 6), s + rng.range(0, 9), rng.range(-1, 1) * 24, { scale: rng.range(0.9, 1.5), tint: pick(flowers, k + i)[0] });
    if (k % 3 === 0) land.put(hungCloud(assets, k % 4, 18, '#d4b8e4', '#b890d0'), s, -side * rng.range(20, 46), { y: rng.range(28, 38), kind: 'hung' });
    if (k % 3 === 1) land.put(hungStars(assets, k % 6, '#ffe6a0'), s, side * rng.range(13, 40), { y: rng.range(25, 36), kind: 'hung' });
    if (k % 3 === 2) land.light(s + 4, side * rng.range(4, 18), 22, lamp, 1.1);
  }
}

/** A sea of paper with banks of clouds, boats, balloons, and a rainbow over the way. */
function clouds(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.clouds;
  const { lamp } = world;
  rows(land, world, from, to, { front: (k) => waveRow(assets, k % 4), hill: (k) => cloudBank(assets, k % 3), gap: 12, lamp: 0.8 });
  const bright = ['#ff8a7a', '#ffd268', '#6cc8c0', '#f49ac8', '#8ab0f4', '#ffb070'];
  let k = 0;
  for (let s = from + 9; s < to; s += 15, k++) {
    const side = k % 2 ? 1 : -1;
    land.put(boat(assets, k % 3), s, side * rng.range(9, 21), { tint: pick(['#fff4e0', '#ffe0d0', '#e0f0ff'], k), turn: rng.range(-0.7, 0.7), y: 0.4, scale: rng.range(0.9, 1.3) });
    if (k % 2 === 0) land.put(balloon(assets, k % 3), s + 5, side * rng.range(26, 62), { tint: pick(bright, k / 2), y: rng.range(24, 46), kind: 'hung', scale: rng.range(0.9, 1.7) });
    else land.put(kite(assets, k % 3), s + 5, side * rng.range(16, 34), { tint: pick(bright, k), y: rng.range(29, 40), kind: 'hung', turn: rng.range(-0.4, 0.4) });
    land.put(hungCloud(assets, k % 4, 16 + (k % 3) * 6, '#c4ccf0', '#f0b8bc'), s + 2, -side * rng.range(19, 60), { y: rng.range(20, 40), kind: 'hung' });
    if (k % 3 === 0) land.light(s + 4, side * rng.range(4, 20), 22, lamp, 0.9);
  }
  if (to - from > 400) land.put(rainbow(assets), from + 330, 0, { wide: true, shade: false });
}

/** A fair: tents with lamps inside, strings of lanterns over the way, and wheels that turn. */
function fair(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.fair;
  const { lamp } = world;
  rows(land, world, from, to, { front: (k) => pennants(assets, k % 3), gap: 17 });
  let k = 0;
  for (let s = from + 8; s < to; s += 17, k++) {
    const side = k % 2 ? 1 : -1;
    const x = side * rng.range(28, 40);
    land.put(tent(assets, k % 3), s + 4, x, { turn: side * -0.3 });
    land.light(s - 2, x, 26, lamp, 1.8);
    land.put(stall(assets, k % 3), s, -side * rng.range(17, 23), { turn: side * 0.5 });
    land.light(s - 1, -side * 19, 14, lamp, 1.4, 0.7);
    if (k % 2) land.put(bunch(assets, k % 3), s + 6, side * rng.range(9, 15));
    if (k % 3 === 0) land.put(burst(assets, k % 2), s + 9, side * rng.range(18, 60), { y: rng.range(36, 58), kind: 'hung', tint: pick(['#ff8a5c', '#ffe08a', '#6ae0d0', '#ff8ac8'], k), scale: rng.range(1, 1.8) });
    if (k % 3 === 1 && to - s > 20) land.put(lanterns(assets, k % 3), s + 3, 0, { kind: land.quick ? 'quick' : 'near' });
  }
  if (to - from < 400) return;
  const wheel = ferrisWheel(assets);
  wheel.object.position.copy(land.spot(from + 210, -58));
  wheel.object.rotation.y = -land.path.heading(from + 210) + 0.3;
  land.keep(wheel.object, from + 210, from + 210, (t) => wheel.turn(t * 0.22));
  land.light(from + 214, -56, 40, lamp, 1.6);
  const round = carousel(assets);
  round.object.position.copy(land.spot(from + 372, 40));
  land.keep(round.object, from + 372, from + 372, (t) => round.turn(t * 0.5));
  land.light(from + 372, 40, 34, lamp, 1.8);
}

/** Everything is of black card, and the light comes through holes. */
function night(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.night;
  rows(land, world, from, to, { front: (k) => nightGrass(assets, k % 4), hill: (k, tall) => nightHill(assets, k % 5, tall * 1.1), gap: 14, lamp: 0.55, halo: 1.5 });
  let k = 0;
  for (let s = from + 6; s < to; s += 9, k++) {
    const side = k % 2 ? 1 : -1;
    land.put(nightTree(assets, k % 3), s, side * rng.range(21, 52), { scale: rng.range(0.7, 1.25), tint: pick(world.trees, k).crown as string, turn: rng.range(-0.3, 0.3) });
    if (k % 5 === 2) {
      const x = -side * rng.range(9, 16);
      land.put(mothLamp(assets), s, x);
      land.light(s, x, 20, '#ffc068', 0.9, 0.9);
    }
    if (k % 2 === 0) land.put(hungStars(assets, k % 6, '#e8f0ff'), s + 3, side * rng.range(13, 46), { y: rng.range(24, 44), kind: 'hung' });
  }
  land.keep(rays(land, from, to, '#8ab0ff'), from, to);
  if (to - from < 400) return;
  giant(land, 'wolf', from + 352, -66, { high: 34, size: 2.1, rises: from + 146 });
  giant(land, 'dragon', from + 376, 62, { high: 36, size: 4.4, rises: from + 176 });
  giant(land, 'rabbit', from + 420, -32, { high: 27, size: 3.6, rises: from + 204 });
}

/** A plan on blue paper, with notes for whoever is going to fold it. */
function plan(land: Land, from: number, to: number): void {
  const { rng, assets } = land;
  const world = WORLDS.still;
  const { trees } = world;
  rows(land, world, from, to, { lamp: 0.7 });
  let k = 0;
  for (let s = from + 8; s < to; s += 11, k++) {
    const side = k % 2 ? 1 : -1;
    land.put(tree(assets, pick(['layers', 'spruce', 'round', 'poplar'] as const, k), k % 4), s, side * rng.range(24, 52), { tint: pick(trees, k).crown as string, scale: rng.range(0.7, 1.1) });
    land.put(marks(assets, k % 2), s, -side * rng.range(4, 26), { shade: false, turn: rng.range(-0.2, 0.2) });
    if (k % 4 === 1) land.put(instrument(assets, Math.floor(k / 4)), s + 4, side * rng.range(26, 34), { turn: side * -0.3 });
    if (k % 3 === 0) land.put(hungStars(assets, k % 6, '#ffffff'), s, side * rng.range(14, 40), { y: rng.range(26, 38), kind: 'hung' });
  }
}

const FURNISH: Partial<Record<Theme, (land: Land, from: number, to: number) => void>> = { cover: meadow, meadow, woods, cut: cutting, garden, clouds, fair, night, still: plan };

/** Puts everything into a room of the book. */
export const furnish = (land: Land, theme: Theme, from: number, to: number): void => FURNISH[theme]?.(land, from, to);
