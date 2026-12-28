import * as THREE from 'three';

import type { Assets } from '../assets';
import type { Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { materialName, surface } from '../surface';
import { CELL, gallery, WALNUT } from './books-kit';
import { carpet, chart, marble, nightPage, windRose, world } from './books-print';
import { inward, rack, sconce, type Site, type Span, tallWindow } from './books-rooms';
import { finished, plain, tome } from './books-things';
import { BRASS } from './clock-kit';
import { type Face, faces } from './room';
import { type Bench, block, build, circle, forge, GOLD, plate } from './town-kit';

/** The great rooms of the library: the first hall, the desk with the page, the map room and the reading room. */

const TAU = Math.PI * 2;
const MARBLE = tones('#c4685a', '#e2d2ba', '#8a4a44', '#f0e2cc');
const DOWN = Math.PI / 2;

// ------------------------------------------------------------------------ what they share

/** Puts a column of marble with a golden capital, its foot at the given place. The shaft is a model by itself, because its surface is a picture. */
function pillar(site: Site, s: number, place: THREE.Matrix4, tall: number, r: number, tone: Tone = MARBLE[0] as Tone): void {
  const { assets } = site;
  const [from, to] = [r * 1.6, tall - r * 2.7];
  const shaft = forge(assets, `library_shaft_${tall}_${r}_${tone.getHexString()}`, (bench) => {
    bench('skin').lathe([0, from, 0], [0, 1, 0], Array.from({ length: 9 }, (_, i) => [(i / 8) * (to - from), r * (1 - 0.13 * (i / 8) ** 1.6)] as const), 24, (t) => tone.clone().multiplyScalar(0.72 + 0.34 * t));
  });
  const ends = forge(assets, `library_pillar_${tall}_${r}`, (bench) => {
    const stone = bench('plaster');
    const gold = bench('gold');
    block(stone, 0, 0, 0, r * 3.1, r * 0.7, r * 3.1, MARBLE[3] as Tone, 0.2);
    stone.lathe([0, r * 0.7, 0], [0, 1, 0], [[0, r * 1.46], [r * 0.3, r * 1.5], [r * 0.5, r * 1.26], [r * 0.66, r * 1.36], [r * 0.9, r * 1.06]], 18, MARBLE[3] as Tone);

    gold.lathe([0, to - r * 0.1, 0], [0, 1, 0], [[0, r * 0.9], [r * 0.1, r * 1.06], [r * 0.24, r * 0.9], [r * 0.6, r * 0.96], [r * 1.5, r * 1.2], [r * 2.1, r * 1.62], [r * 2.2, r * 1.3]], 18, GOLD[0] as Tone);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      // A leaf that rolls outwards.
      gold.tube([[c * r * 0.94, to + r * 0.2, s * r * 0.94], [c * r * 1.08, to + r * 1.1, s * r * 1.08], [c * r * 1.5, to + r * 1.6, s * r * 1.5], [c * r * 1.66, to + r * 1.24, s * r * 1.66]], (t) => r * (0.24 - 0.12 * t), 5, GOLD[1] as Tone);
    }
    block(stone, 0, tall - r * 0.62, 0, r * 3.4, r * 0.62, r * 3.4, MARBLE[3] as Tone, 0.2);
  });
  site.put(shaft, s, place, { variant: marble(), cast: true });
  site.put(ends, s, place, { cast: true });
}

/** A golden rib under a vault: along `line`, from its left foot to its right foot. */
const rib = (assets: Assets, name: string, line: readonly (readonly [number, number])[], thick: number): string =>
  forge(assets, name, (bench) => {
    const points = line.map(([x, y]): Point => [x, y, 0]);
    bench('plaster').tube(points, thick, 6, MARBLE[3] as Tone, { caps: false });
    for (const z of [-0.7, 0.7]) bench('gold').tube(points.map(([x, y]): Point => [x, y - thick * 0.5, z * thick]), thick * 0.24, 4, GOLD[1] as Tone, { caps: false });
  });

/** Points of an arch from the left to the right: flat like the vaults of the old masters. */
const vaultLine = (half: number, spring: number, top: number, count = 10): [number, number][] => Array.from({ length: count + 1 }, (_, i) => {
  const a = Math.PI - (i / count) * Math.PI;
  return [Math.cos(a) * half, spring + Math.sin(a) ** 0.86 * (top - spring)];
});

/** A chandelier that nobody has pushed, with its light. */
function lustre(site: Site, s: number, x: number, y: number, size: number, top: number, tone = '#ffcf8a', power = 1.5): void {
  site.put('lustre', s, site.place(s, x, y, s, size));
  const chain = forge(site.assets, `library_chain_${Math.round(top - y)}`, (bench) => bench('gold').tube([[0, 0, 0], [0, top - y, 0]], 0.24, 5, BRASS[1] as Tone, { caps: false }));
  site.put(chain, s, site.place(s, x, y + size, 0));
  site.lamp(site.point(s, x, y - 1), tone, 74, power, 0.06, 0);
  site.halo(site.point(s, x, y + size * 0.3), size * 2.1, tone, 0.62);
}

/** A great globe in its brass ring, on the floor. */
const greatGlobe = (assets: Assets, r: number, k: number): { ball: string; frame: string } => ({
  ball: (() => {
    const name = `library_globe_${k}_${r}`;
    if (!assets.has(name)) {
      const material = new THREE.MeshBasicMaterial();
      material.name = 'skin';
      const ball = plain(new THREE.SphereGeometry(r, 34, 22), material);
      ball.geometry.userData.shared = true;
      ball.userData.own = false;
      assets.register(name, new THREE.Group().add(ball));
    }
    return name;
  })(),
  frame: forge(assets, `library_globe_frame_${r}`, (bench) => {
    const gold = bench('gold');
    const wood = bench('wood');
    gold.tube(circle(0, 0, r * 1.07, 40), r * 0.05, 6, BRASS[1] as Tone, { closed: true });
    wood.tube(circle(0, 0, r * 1.24, 36).map(([x, y]): Point => [x, -0.1 * r, y]), r * 0.13, 6, WALNUT[3] as Tone, { closed: true });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + TAU / 8;
      const [c, s] = [Math.cos(a) * r * 1.24, Math.sin(a) * r * 1.24];
      wood.lathe([c, -r * 1.75, s], [0, 1, 0], ([[0, 0.06], [0.03, 0.13], [0.1, 0.07], [0.3, 0.13], [0.55, 0.08], [0.8, 0.12], [1, 0.08]] as const).map(([t, w]) => [t * r * 1.65, w * r] as const), 9, WALNUT[1] as Tone);
    }
    gold.lathe([0, -r * 1.7, 0], [0, 1, 0], [[0, r * 0.3], [r * 0.1, r * 0.34], [r * 0.2, r * 0.1], [r * 0.66, r * 0.1]], 10, BRASS[1] as Tone);
    wood.beam([-r * 0.88, -r * 1.62, -r * 0.88], [r * 0.88, -r * 1.62, r * 0.88], r * 0.12, r * 0.12, WALNUT[1] as Tone, 0.05);
    wood.beam([r * 0.88, -r * 1.62, -r * 0.88], [-r * 0.88, -r * 1.62, r * 0.88], r * 0.12, r * 0.12, WALNUT[1] as Tone, 0.05);
  }),
});

function putGlobe(site: Site, s: number, x: number, floor: number, r: number, k: number): void {
  const { ball, frame } = greatGlobe(site.assets, r, k);
  site.put(ball, s, site.place(s, x, floor + r * 1.75, s, 1, 0, -0.4), { variant: world(k), far: ball });
  site.put(frame, s, site.place(s, x, floor + r * 1.75, 0.5), { cast: true });
}

// ------------------------------------------------------------------------------ the hall

const HALL = { half: 47, floor: -38, spring: 40, top: 66, line: 31 };

/** Gold and cream, with columns, a painted vault and two rows of stone owls: what she sees first of the library. */
export function hall(site: Site, { from, to }: Span): void {
  const { assets, rng } = site;
  const { half, floor, spring, top, line } = HALL;
  const cream = '#e8cfa0';
  const light = new THREE.Color('#e6d6ba');
  const dark = new THREE.Color('#7a4a3e');
  const tiles = 10;
  site.room(
    [
      { a: [half, spring + 2], b: [half, floor], stuff: 'plaster', tone: cream, shade: [0.95, 0.5] },
      ...Array.from({ length: tiles }, (_, i): Face => ({ a: [half - (2 * half * i) / tiles, floor], b: [half - (2 * half * (i + 1)) / tiles, floor], stuff: 'stone', tone: '#ffffff', piece: (n) => ((n + i) % 2 ? dark : light) })),

      { a: [-half, floor], b: [-half, spring + 2], stuff: 'plaster', tone: cream, shade: [0.5, 0.95] },
      // The beams on the columns.
      ...[1, -1].flatMap((side): Face[] => {
        const inner = side * (line - 3.4);
        const face: Face = { a: [inner, spring + 3], b: [inner, spring - 3], stuff: 'plaster', tone: '#f4e2be', shade: [1.05, 0.85] };
        const under: Face = { a: [side * (line + 3.4), spring - 3], b: [inner, spring - 3], stuff: 'plaster', tone: '#caa874' };
        return side > 0 ? [face, { ...under, a: under.b, b: under.a }] : [{ ...face, a: face.b, b: face.a }, under];
      }),
    ],
    from,
    to,
    9.4,
  );
  site.room([{ a: [11, floor + 0.2], b: [-11, floor + 0.2], stuff: 'cloth', tone: '#ffffff' }], from, to, 9.4, carpet('#a82a3a', 22));
  site.room(faces([...vaultLine(half, spring, top)], { stuff: 'cloth', tone: '#ffffff' }), from, to, 11, 'heaven');

  const arch = rib(assets, 'hall_rib', vaultLine(half - 1, spring, top - 1, 16), 1.5);
  const walk = gallery(assets, 6);
  const wood = new THREE.Color('#ffe2c4');
  const gap = 43;
  let n = 0;
  for (let s = from + 14; s < to - 8; s += gap, n++) {
    site.put(arch, s, site.place(s, 0, 0), { cast: true });
    for (const side of [-1, 1] as const) {
      pillar(site, s, site.place(s, side * line, floor), spring - 3 - floor, 2.7);
      const middle = s + gap / 2;
      if (middle < to - 16) {
        rack(site, { s: middle, x: side * (half - 9), low: floor + 12, turn: inward(side), cells: 3, shelves: 2, wood, foot: 12, crown: false });
        rack(site, { s: middle, x: side * (half - 7.6), low: -2, turn: inward(side), cells: 3, shelves: 3, wood, foot: 0 });
      }
      if (n % 2 === 0) {
        const at = site.place(s - 3.6, side * (line - 3.4), 3);
        site.put(sconce(assets), s, at);
        site.lamp(new THREE.Vector3().setFromMatrixPosition(at), '#ffbe6a', 42, 1.5, 0.08, 7);
      }
    }
    if (n % 2 === 1) lustre(site, s, 0, 27, 13, top - 2);
  }
  for (let s = from + CELL.wide / 2; s < to - 4; s += CELL.wide) for (const side of [-1, 1]) site.put(walk.near, s, site.place(s, side * (half - 17), -3, inward(side)), { far: walk.far, color: wood });
  // An avenue of owls, each on its column.
  for (const [i, s] of [from + 36, from + 122, from + 208].entries()) {
    if (s > to - 30) break;
    for (const side of [-1, 1]) {
      pillar(site, s, site.place(s, side * 22, floor), 24, 3.4, MARBLE[1] as Tone);
      site.put('owl', s, site.place(s, side * 22, floor + 24, -side * 0.5, 1.55), { cast: true });
      if (i > 0) putGlobe(site, s - 43, side * 20, floor, 7.5, i + (side > 0 ? 1 : 0));
    }
  }
  for (let s = from + 60; s < to - 40; s += 86) site.shaft(s + 20, site.point(s, half - 5, spring + 9), site.point(s + 50, -half * 0.5, floor + 4), '#bcd0ff', 0.5, 8);
  const dust = Array.from({ length: Math.round((to - from) / 12) }, () => ({ position: site.point(rng.range(from, to), rng.range(-30, 30), rng.range(floor + 4, floor + 18)), size: rng.range(14, 24) }));
  site.mist(dust, '#d8b484', 0.2);
}

// ------------------------------------------------------------------------------ the desk

const DESK = { floor: -9.4, edge: 62, half: 130, deep: -70, top: 120 };

/** A desk like a village green, with everything that a reader forgets on it. At its end lies the page, under the lamp. */
export function desk(site: Site, { from, to }: Span, last: number): void {
  const { assets, rng } = site;
  const { floor, edge, half, deep, top } = DESK;
  site.room(
    [
      { a: [half, top], b: [half, deep], stuff: 'wood', tone: '#3c3048', shade: [0.5, 0.3] },
      { a: [half, deep], b: [-half, deep], stuff: 'wood', tone: '#2a2438' },
      { a: [-half, deep], b: [-half, top], stuff: 'wood', tone: '#3c3048', shade: [0.3, 0.5] },
      { a: [edge, floor], b: [edge, floor - 7], stuff: 'wood', tone: '#7a4a34' },
      { a: [-edge, floor - 7], b: [-edge, floor], stuff: 'wood', tone: '#7a4a34' },
      // Wood around green leather, with a line of gold between them.
      ...[1, -1].map((side): Face => ({ a: [side > 0 ? edge : -46, floor], b: [side > 0 ? 46 : -edge, floor], stuff: 'wood', tone: '#8a5538', piece: (n) => 0.9 + 0.05 * ((n * 7) % 4) })),
      ...[1, -1].map((side): Face => ({ a: [side > 0 ? 46 : -43.6, floor + 0.06], b: [side > 0 ? 43.6 : -46, floor + 0.06], stuff: 'gold', tone: '#d8a448' })),
      { a: [44, floor + 0.03], b: [-44, floor + 0.03], stuff: 'skin', tone: '#24604a' },
    ],
    from,
    to,
    12,
  );
  site.room(faces(vaultLine(half, top, top + 40, 6), { stuff: 'cloth', tone: '#9a9ac0' }), from, to, 14, 'heaven');
  // Shelves in the dark all around, twice as large as elsewhere: nobody knows how far away they are.
  const giant = { low: deep + 12, cells: 2, shelves: 6, scale: 2, foot: 0, books: new THREE.Color('#8a90c8'), wood: new THREE.Color('#8a86a8') };
  for (const side of [-1, 1]) {
    for (let s = from + 30; s < to; s += 58) rack(site, { ...giant, s, x: side * (half - 12), turn: inward(side) });
    // Beside the gate at the end.
    rack(site, { ...giant, s: to + 1, x: side * 94, turn: 0 });
  }

  const put = (model: string, s: number, x: number, turn: number, scale: number, lift = 0): void => site.put(model, s, site.place(s, x, floor + lift, turn, scale), { cast: true });
  const at = (k: number): number => from + k;
  const book = (s: number, x: number, turn: number, wide: number, tall: number, thick: number, tone: string, lift: number): void => {
    const holder = new THREE.Group();
    holder.applyMatrix4(site.place(s, x, floor + lift + thick / 2, turn));
    const volume = finished(build((bench) => tome(bench, wide, tall, thick, new THREE.Color(tone), 5)));
    volume.rotation.x = -DOWN;
    site.stand(holder.add(volume), s, 20, 280, true);
  };
  put('pencil', at(34), -26, 0.5, 1.15);
  put('cup', at(52), 27, 2.4, 1.75);
  put('spectacles', at(88), -25, 0.35, 1.5);
  book(at(104), 28, 0.24, 25, 32, 5, '#8c2a36', 0);
  book(at(103), 27, -0.12, 21, 27, 4, '#2f5a86', 5);
  book(at(104), 28, 0.4, 17, 22, 3.4, '#a87234', 9);
  put('candle', at(140), -23, 0.6, 1.9);
  site.lamp(site.point(at(138), -21, floor + 23), '#ffb861', 52, 2.2, 0.3, 11);
  put('pencil', at(158), 26, -0.9, 1.1);
  put('hourglass', at(184), 25, 0.4, 1.9);
  put('inkwell', at(206), -26, 0.4, 1.7);
  book(at(246), -27, 0.5, 24, 30, 5.4, '#3a6a4c', 0);
  book(at(246), -27, 0.2, 20, 26, 4, '#5a3a72', 5.4);
  site.put('owl', at(246), site.place(at(246), -26, floor + 9.4, 0.4, 1.1), { cast: true });
  put('spectacles', at(262), 28, -0.5, 1.2);
  book(at(300), 34, -0.4, 22, 28, 5, '#a87234', 0);
  put('candle', at(318), 25, -0.4, 1.6);
  site.lamp(site.point(at(316), 23, floor + 19), '#ffb861', 40, 1.6, 0.3, 9);
  // Loose leaves, and tea that is still warm.
  const sheet = forge(assets, 'desk_sheet', (bench) => {
    const paper = bench('cloth');
    paper.quad([[-8, 0.02, 11], [8, 0.02, 11], [8, 0.3, -11], [-8, 0.02, -11]], new THREE.Color('#f4e4c0'), [0.95, 1, 1.05, 1]);
    for (let i = 0; i < 9; i++) paper.quad([[-6.4, 0.1, 8.4 - i * 2], [5.4 - ((i * 3) % 4), 0.1, 8.4 - i * 2], [5.4 - ((i * 3) % 4), 0.14, 7.7 - i * 2], [-6.4, 0.12, 7.7 - i * 2]], new THREE.Color('#7a6248'), 0.9);
  });
  for (const [k, x, turn] of [[20, 14, 0.3], [66, -15, -0.5], [76, 8, 0.2], [128, 17, 0.9], [170, -12, -0.2], [178, 6, 0.5], [226, 20, -0.4], [236, -8, 0.1], [282, 12, 0.7], [290, -18, -0.3]] as const) site.put(sheet, at(k), site.place(at(k), x, floor + 0.08, turn, rng.range(0.8, 1.1)));

  // The page of the Book of Nights: it lies on a small stand and shines by itself.
  const s = last + 15;
  const rest = forge(assets, 'desk_rest', (bench) => {
    const wood = bench('wood');
    block(wood, 0, 0, 0, 44, 1.6, 30, WALNUT[1] as Tone, 0.3);
    wood.quad([[-20, 2, 13], [20, 2, 13], [20, 13, -11], [-20, 13, -11]], WALNUT[3] as Tone, 1);
    for (const x of [-20, 20]) plate(wood, [[x - 0.6, 1.6], [x + 0.6, 1.6], [x + 0.6, 2.4], [x - 0.6, 2.4]], 13, 24, WALNUT[2] as Tone);
    block(bench('gold'), 0, 1.6, 13.6, 42, 1.8, 1.4, BRASS[1] as Tone, 0.3);
  });
  site.put(rest, s, site.place(s, 0, floor), { cast: true });
  const open = new THREE.Group();
  open.applyMatrix4(site.place(s, 0, floor + 8.6, 0, 1.12, 0.43));
  const night = assets.clone('night_book');
  night.position.set(0, 0, 0);
  night.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const kind = materialName(node.material);
    node.material = surface(kind, kind === 'cap' ? nightPage() : '');
  });
  site.stand(open.add(night), s, 20);
  site.halo(site.point(s - 2, 0, floor + 12), 40, '#ffd890', 0.5);
  site.lamp(site.point(s - 6, 0, floor + 22), '#ffe2a8', 62, 2.1, 0, 0);
  site.put('reading_lamp', s + 6, site.place(s + 6, 25, floor, 0.9, 3.5), { cast: true });
  site.lamp(site.point(s + 2, 20, floor + 33), '#ffd68c', 70, 2, 0, 16);
  site.shaft(s, site.point(s + 4, 20, floor + 32), site.point(s - 2, 4, floor), '#ffd890', 0.9, 9);
}

// -------------------------------------------------------------------------- the map room

const MAPS = { half: 33, floor: -14, top: 31 };

/** Pigeonholes full of rolled maps, one compartment large. */
const scrolls = (assets: Assets, k: number): string =>
  forge(assets, `library_scrolls_${k}`, (bench) => {
    const wood = bench('wood');
    const paper = bench('cloth');
    const [w, h] = [CELL.wide / 2, CELL.tall];
    wood.quad([[-w, 0, -5], [w, 0, -5], [w, h, -5], [-w, h, -5]], WALNUT[2] as Tone, 0.4);
    for (let i = 0; i <= 4; i++) block(wood, -w + (i / 4) * (w * 2 - 0.5) + 0.25, 0, -2.5, 0.5, h, 5, WALNUT[1] as Tone, 0.06, i);
    for (let j = 0; j <= 3; j++) block(wood, 0, (j / 3) * (h - 0.5), -2.5, w * 2, 0.5, 5, WALNUT[j % 2 ? 1 : 3] as Tone, 0.06, j);
    const shades = tones('#efdcae', '#d8bc84', '#fff0cc', '#c8a468');
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 3; j++) {
        const n = (i * 7 + j * 5 + k * 3) % 4;
        for (let q = 0; q < n; q++) {
          const [x, y] = [-w + 1.7 + i * 3.18 + ([0, -0.75, 0.75][q % 3] as number) * 0.86, 1.3 + j * 3.5 + (q === 0 ? 1.1 : 0)];
          const r = 0.62 + 0.12 * ((i + q) % 3);
          const out = 0.4 + 0.9 * (((i * 3 + j * 7 + q * 5 + k) % 5) / 5);
          const tone = shades[(i + j * 2 + q) % 4] as Tone;
          paper.lathe([x, y, -4.6], [0, 0, 1], [[0, r], [4.4 + out, r], [4.4 + out, r * 0.55], [4 + out, r * 0.5]], 9, tone);
          if (q === 1) paper.tube(circle(x, y, r + 0.03, 9, -0.4 + out * 0.6), 0.1, 3, new THREE.Color('#b83a3a'), { closed: true });
        }
      }
    }
  });

/** A map in a golden frame, with a lamp over it. */
const framedMap = (assets: Assets): string =>
  forge(assets, 'library_framed_map', (bench) => {
    const gold = bench('gold');
    const [w, h] = [11, 7.6];
    const corners: Point[] = [[-w, -h, 0.3], [w, -h, 0.3], [w, h, 0.3], [-w, h, 0.3]];
    corners.forEach((p, i) => gold.beam(p, corners[(i + 1) % 4] as Point, 1.3, 1, BRASS[1] as Tone, 0.24));
    for (const [x, y] of corners) gold.ball(x, y, 0.6, 1, GOLD[1] as Tone, 9, 7);
    gold.tube([[-4, h + 2.6, 2.2], [4, h + 2.6, 2.2]], 0.62, 8, BRASS[1] as Tone);
    gold.tube([[0, h, 0.2], [0, h + 2, 0.6], [0, h + 2.6, 2.2]], 0.2, 5, BRASS[0] as Tone);
    bench('glow').tube([[-3.4, h + 2.2, 2.2], [3.4, h + 2.2, 2.2]], 0.36, 6, new THREE.Color('#ffce7a'));
  });

const canvasOf = (assets: Assets): string =>
  forge(assets, 'library_map_sheet', (bench) => {
    const m = bench('cloth');
    const white = new THREE.Color('#ffffff');
    const [w, h] = [11, 7.6];
    const ids = [[-w, -h, 0, 0], [w, -h, 1, 0], [w, h, 1, 1], [-w, h, 0, 1]].map(([x, y, u, v]) => m.vertex(x as number, y as number, 0.35, 0, 0, 1, u as number, v as number, white, 0.9 + 0.25 * (v as number))) as [number, number, number, number];
    m.triangle(ids[0], ids[1], ids[2]);
    m.triangle(ids[0], ids[2], ids[3]);
  });

/** A little boat folded from a map, on a thread. */
const boat = (assets: Assets): string =>
  forge(assets, 'library_boat', (bench) => {
    const m = bench('cloth');
    const [a, b] = tones('#f4e6c4', '#cfb688') as [Tone, Tone];
    const p: Point[] = [[-6, 2.6, 0], [6, 2.6, 0], [3.4, -1.6, 0], [-3.4, -1.6, 0]];
    for (const s of [1, -1]) {
      const [q0, q1, q2, q3] = p as [Point, Point, Point, Point];
      m.quad([[q3[0], q3[1], s * 0.4], [q2[0], q2[1], s * 0.4], [q1[0] * 0.94, q1[1], s * 1.8], [q0[0] * 0.94, q0[1], s * 1.8]], s > 0 ? a : b, [0.75, 0.75, 1, 1]);
      const first = m.size;
      for (const [x, y, z] of [[-3, 1.4, s * 0.5], [3, 1.4, s * 0.5], [0, 6.2, 0]] as const) m.vertex(x, y, z, 0, 0.2, s, x, -y, s > 0 ? a : b, 0.9 + y * 0.03);
      m.triangle(first, first + 1, first + 2);
    }
    bench('gold').tube([[0, 6, 0], [0, 26, 0]], 0.05, 3, GOLD[1] as Tone, { caps: false });
  });

/** A pair of compasses, as high as a tower: it has just drawn a circle on the floor. */
const dividers = (assets: Assets): string =>
  forge(assets, 'library_dividers', (bench) => {
    const gold = bench('gold');
    const metal = bench('metal');
    for (const s of [-1, 1]) {
      gold.beam([s * 0.5, 23, 0], [s * 4, 9, 0], 1.3, 1.1, BRASS[1] as Tone, 0.2);
      metal.lathe([s * 4, 9.4, 0], [s * 0.24, -1, 0], [[0, 0.62], [6, 0.34], [9.6, 0.02]], 7, new THREE.Color('#aab2c8'));
      gold.ball(s * 3.9, 9.4, 0, 0.9, GOLD[1] as Tone, 9, 7);
    }
    gold.lathe([0, 23.4, -0.9], [0, 0, 1], [[0, 0.001], [0.001, 1.7], [1.8, 1.7], [1.801, 0.001]], 16, BRASS[2] as Tone);
    gold.lathe([0, 24.6, 0], [0, 1, 0], [[0, 0.6], [0.4, 0.9], [2.6, 0.7], [3, 0.4], [3.01, 0.001]], 10, GOLD[1] as Tone);
    gold.tube(Array.from({ length: 9 }, (_, i): Point => { const a = -0.6 + (i / 8) * 1.2; return [Math.sin(a) * 6.4, 23 - Math.cos(a) * 9, 0]; }), 0.26, 5, BRASS[0] as Tone);
  });

/** A rose of the winds laid into the floor. */
const inlay = (assets: Assets): string =>
  forge(assets, 'library_inlay', (bench) => {
    const m = bench('skin');
    const white = new THREE.Color('#ffffff');
    const ids = [[-13, 13, 0, 0], [13, 13, 1, 0], [13, -13, 1, 1], [-13, -13, 0, 1]].map(([x, z, u, v]) => m.vertex(x as number, 0, z as number, 0, 1, 0, u as number, v as number, white, 1)) as [number, number, number, number];
    m.triangle(ids[0], ids[1], ids[2]);
    m.triangle(ids[0], ids[2], ids[3]);
  });

/** Sea green and parchment: worlds on stands, maps on the walls and boats under the ceiling. */
export function maps(site: Site, { from, to }: Span): void {
  const { assets, rng } = site;
  const { half, floor, top } = MAPS;
  const planks = (n: number): number => 0.8 + ((n * 7) % 5) * 0.06;
  const green = '#4f9084';
  const boards = 11;
  site.room(
    [
      ...faces([[-half, top - 5], [-half * 0.7, top], [half * 0.7, top], [half, top - 5]], { stuff: 'wood', tone: '#5c4230', shade: [0.75, 0.75], piece: planks }),
      { a: [half, top - 5], b: [half, -4], stuff: 'plaster', tone: green, shade: [0.8, 1] },
      { a: [half, -4], b: [half, floor], stuff: 'wood', tone: '#7a5238', shade: [1, 0.7], piece: planks },
      ...Array.from({ length: boards }, (_, i): Face => ({ a: [half - (2 * half * i) / boards, floor], b: [half - (2 * half * (i + 1)) / boards, floor], stuff: 'wood', tone: '#a4764c', piece: (n) => 0.78 + (((n >> 1) * 5 + i * 3) % 4) * 0.09 })),
      { a: [-half, floor], b: [-half, -4], stuff: 'wood', tone: '#7a5238', shade: [0.7, 1], piece: planks },
      { a: [-half, -4], b: [-half, top - 5], stuff: 'plaster', tone: green, shade: [1, 0.8] },
      ...[1, -1].map((side): Face => (side > 0 ? { a: [half - 0.5, -2.8], b: [half - 0.5, -4.4], stuff: 'gold', tone: '#c8963c' } : { a: [-half + 0.5, -4.4], b: [-half + 0.5, -2.8], stuff: 'gold', tone: '#c8963c' })),
    ],
    from,
    to,
    7,
  );
  const beam = forge(assets, 'maps_beam', (bench) => {
    const wood = bench('wood');
    wood.beam([-half * 0.72, top - 0.8, 0], [half * 0.72, top - 0.8, 0], 1.8, 2.2, WALNUT[1] as Tone, 0.24);
    for (const side of [-1, 1]) {
      wood.beam([side * half * 0.7, top - 0.6, 0], [side * (half - 0.4), top - 6, 0], 1.6, 2, WALNUT[1] as Tone, 0.24);
      block(wood, side * (half - 0.8), floor, 0, 2, top - floor - 5, 2.4, WALNUT[0] as Tone, 0.24);
      block(bench('gold'), side * (half - 0.9), top - 8, 0, 2.6, 1.2, 3, GOLD[0] as Tone, 0.2);
      wood.tube(Array.from({ length: 8 }, (_, i): Point => { const a = (i / 7) * DOWN; return [side * (half - 1.6 - Math.sin(a) * 7), top - 14 + (1 - Math.cos(a)) * 0 + Math.sin(a) * 9 * 0.9, 0]; }), 0.6, 6, WALNUT[3] as Tone);
    }
  });
  for (let s = from + 4; s < to - 2; s += 26) site.put(beam, s, site.place(s, 0, 0), { cast: true });
  let n = 0;
  for (let s = from + 17; s < to - 12; s += 26, n++) {
    for (const side of [-1, 1] as const) {
      const kind = (n * 2 + (side > 0 ? 0 : 3)) % 5;
      if (kind === 0 || kind === 3) {
        site.put(framedMap(assets), s, site.place(s, side * (half - 0.6), 8.6, inward(side)), { cast: true });
        site.put(canvasOf(assets), s, site.place(s, side * (half - 0.6), 8.6, inward(side)), { variant: chart(n + (side > 0 ? 1 : 0)) });
        site.lamp(site.point(s, side * (half - 7), 14), '#ffd08a', 30, 1.35, 0, 0);
        site.halo(site.point(s, side * (half - 3), 18.4), 8, '#ffc676', 0.7);
        for (const dx of [-CELL.wide / 2, CELL.wide / 2]) site.put(scrolls(assets, n % 3), s, site.place(s + dx, side * (half - 0.7), floor + 0.2, inward(side)));
      } else if (kind === 1) {
        site.put(tallWindow(assets, 13, 26), s, site.place(s, side * (half - 0.3), -3, inward(side)));
        site.halo(site.point(s, side * (half - 4), 10), 18, '#9ac0ff', 0.2);
        if (side > 0) site.shaft(s + 10, site.point(s, half - 1.5, 17), site.point(s + 18, -10, floor + 1), '#a9c8ff', 0.62, 4.6);
      } else {
        rack(site, { s, x: side * (half - 7.8), low: floor + 5, turn: inward(side), cells: 2, shelves: kind === 2 ? 2 : 3, foot: 5, crown: kind === 2, end: 0 });
        if (kind === 2) site.put('owl', s, site.place(s, side * (half - 4.4), floor + 30.4, inward(side), 0.86), { cast: true });
      }
    }
    // On the floor between the walls and the way.
    const side = n % 2 ? 1 : -1;
    const x = side * rng.range(20, 23);
    if (n % 4 === 1) putGlobe(site, s, x, floor, 5.4, n >> 2);
    else if (n % 4 === 3) site.put('telescope', s, site.place(s, x, floor, side * 0.8 + 0.2, 1.05), { cast: true });
    else if (n % 4 === 2) site.put(dividers(assets), s, site.place(s, x * 1.05, floor, 0.4, 0.86), { cast: true });
    if (n % 3 === 0) site.put(inlay(assets), s, site.place(s + 8, 0, floor + 0.12, 0.3), { variant: windRose() });
    const y = rng.range(15, 18.5);
    if (n % 2 === 0) site.put(boat(assets), s, site.place(s + 6, -side * rng.range(9, 15), y, rng.range(-0.8, 0.8), rng.range(0.8, 1.15)));
  }
}

// ---------------------------------------------------------------------- the reading room

const READING = { half: 76, floor: -54, spring: 42, top: 78 };

/** A long table far below, with chairs and four green lamps. */
export const table = (assets: Assets): { near: string; far: string } => ({
  near: forge(assets, 'reading_table', (bench) => {
    const wood = bench('wood');
    block(wood, 0, 12, 0, 40, 1.2, 11, WALNUT[3] as Tone, 0.2);
    block(wood, 0, 10, 0, 37, 2, 9, WALNUT[0] as Tone, 0.1);
    for (const x of [-17, 0, 17]) for (const z of [-3.6, 3.6]) wood.lathe([x, 0, z], [0, 1, 0], [[0, 0.6], [1, 0.9], [2.4, 0.5], [6, 0.9], [9, 0.5], [10.4, 0.8]], 7, WALNUT[1] as Tone);
    for (let i = 0; i < 4; i++) {
      const x = -15 + i * 10;
      lampOf(bench, x, 13.2, 0);
      for (const z of [-1, 1]) {
        // A book that somebody has left open, and the chair he sat on.
        if ((i + (z > 0 ? 1 : 0)) % 2) for (const side of [-1, 1]) bench('cloth').quad([[x + 3, 13.3, z * 3 + 1.4], [x + 3 + side * 1.9, 13.5, z * 3 + 1.4], [x + 3 + side * 1.9, 13.5, z * 3 - 1.4], [x + 3, 13.3, z * 3 - 1.4]], new THREE.Color('#f0e0b8'), 1);
        block(wood, x + 1, 6, z * 9, 4.6, 0.8, 4.4, WALNUT[1] as Tone, 0.1);
        for (const dx of [-1.9, 1.9]) wood.beam([x + 1 + dx, 0, z * 10.8], [x + 1 + dx, 14, z * 11.4], 0.5, 0.5, WALNUT[1] as Tone, 0.05);
        for (const y of [9, 11.4, 13.4]) wood.beam([x - 1, y, z * 11.2], [x + 3, y, z * 11.2], 0.7, 0.4, WALNUT[3] as Tone, 0.05);
      }
    }
  }),
  far: forge(assets, 'reading_table_far', (bench) => {
    const wood = bench('wood');
    block(wood, 0, 11, 0, 40, 2, 11, WALNUT[3] as Tone, 0);
    for (let i = 0; i < 4; i++) {
      const x = -15 + i * 10;
      bench('glass').lathe([x, 16.6, 0], [0, 1, 0], [[0, 1.9], [1.2, 1.4], [1.6, 0.2]], 6, new THREE.Color('#2ea06a'));
      bench('glow').ball(x, 16.5, 0, [1.2, 0.5, 1.2], new THREE.Color('#ffd488'), 5, 3);
    }
  }),
});

/** A small lamp with a round green shade. */
function lampOf(bench: Bench, x: number, y: number, z: number): void {
  const gold = bench('gold');
  gold.lathe([x, y, z], [0, 1, 0], [[0, 1.2], [0.3, 1.1], [0.5, 0.3], [3.4, 0.24], [3.6, 0.5]], 8, BRASS[1] as Tone);
  bench('glass').lathe([x, y + 3.2, z], [0, 1, 0], [[0, 2], [0.5, 1.94], [1.2, 1.4], [1.7, 0.5], [1.8, 0.2]], 12, new THREE.Color('#2ea06a'));
  bench('glow').ball(x, y + 3.3, z, [1.1, 0.7, 1.1], new THREE.Color('#ffd488'), 8, 5);
}

/** Silver and green, wide and quiet. `cat`: where she sleeps. */
export function reading(site: Site, { from, to }: Span, cat: number | null): void {
  const { assets, rng } = site;
  const { half, floor, spring, top } = READING;
  const tiles = 14;
  const wood = new THREE.Color('#b8b0c8');
  const books = new THREE.Color('#a8b0d8');
  site.room(
    [
      { a: [half, spring + 2], b: [half, floor], stuff: 'plaster', tone: '#76809c', shade: [0.85, 0.35] },
      ...Array.from({ length: tiles }, (_, i): Face => ({ a: [half - (2 * half * i) / tiles, floor], b: [half - (2 * half * (i + 1)) / tiles, floor], stuff: 'stone', tone: '#9aa0b8', piece: (n) => ((n + i) % 2 ? 0.42 : 1) })),
      { a: [-half, floor], b: [-half, spring + 2], stuff: 'plaster', tone: '#76809c', shade: [0.35, 0.85] },
    ],
    from,
    to,
    11,
  );
  site.room(faces(vaultLine(half, spring, top, 10), { stuff: 'cloth', tone: '#c8d0f0' }), from, to, 13, 'heaven');
  const blue = new THREE.Color('#8f9ac0');
  const arch = rib(assets, 'reading_rib', vaultLine(half - 1, spring, top - 1, 16), 2);
  const gap = 52;
  let n = 0;
  for (let s = from + 12; s < to - 8; s += gap, n++) {
    site.put(arch, s, site.place(s, 0, 0), { cast: true });
    const middle = s + gap / 2;
    for (const side of [-1, 1] as const) {
      pillar(site, s, site.place(s, side * (half - 12), floor), spring - floor, 3.6, blue);
      if (middle > to - 14) continue;
      if (side > 0) {
        // Windows as high as a house. The moon looks in.
        site.put(tallWindow(assets, 30, 80), middle, site.place(middle, half - 0.8, floor + 20, inward(side)));
        site.halo(site.point(middle, half - 5, floor + 62), 54, '#a9c4ff', 0.2);
        site.shaft(middle + 24, site.point(middle, half - 4, floor + 78), site.point(middle + 40, -26, floor + 4), '#b4ccff', 0.7, 13);
        rack(site, { s: middle, x: half - 7.8, low: floor + 8, turn: inward(side), cells: 3, shelves: 1, wood, books, foot: 8, crown: false });
      } else {
        rack(site, { s: middle, x: -half + 7.8, low: floor + 14, turn: inward(side), cells: 3, shelves: 7, wood, books });
        site.lamp(site.point(middle, -half + 17, 2), '#ffc27a', 46, 1.1, 0.08, 6);
      }
    }
    if (n % 2 === 0) lustre(site, middle, 0, 40, 17, top - 3, '#ffd9a0', 1);
  }
  const { near, far } = table(assets);
  for (let s = from + 18; s < to - 12; s += 30) {
    for (const x of [-42, 0, 42]) {
      site.put(near, s, site.place(s, x + rng.range(-1, 1), floor), { far });
      for (let i = 0; i < 4; i++) site.halo(site.point(s, x - 15 + i * 10, floor + 16.4), 7.5, i % 2 ? '#ffd48a' : '#b8f0b0', 0.55);
    }
    if (Math.round((s - from) / 30) % 2) site.lamp(site.point(s, 0, floor + 20), '#ffe0a0', 44, 1.3, 0, 0);
  }
  if (cat !== null) sleeper(site, cat, floor);
  const mist = Array.from({ length: Math.round((to - from) / 10) }, () => ({ position: site.point(rng.range(from, to), rng.range(-half * 0.8, half * 0.8), rng.range(floor + 16, floor + 34)), size: rng.range(18, 34) }));
  site.mist(mist, '#8aa4e0', 0.22);
}

/** The cat of the library on the highest bookcase of the room. Nobody wakes her. */
function sleeper(site: Site, s: number, floor: number): void {
  const { assets } = site;
  const x = -23;
  const low = floor + 12;
  const shelves = 3;
  rack(site, { s, x: x - 0.5, low, turn: 0, cells: 1, shelves, end: 1, foot: 12 });
  const top = low + shelves * CELL.tall + 4;
  const cat = finished(assets.clone('cat'));
  cat.position.set(0, 0, 0);
  const holder = new THREE.Group();
  holder.applyMatrix4(site.place(s, x, top, 0.35, 1));
  holder.add(cat);
  site.stand(holder, s, 14);
  site.lamp(site.point(s - 9, x + 6, top + 13), '#ffc88a', 34, 1.4, 0, 0);
  const [tail, ear] = [cat.getObjectByName('cat_tail'), cat.getObjectByName('cat_ear')];
  site.each(s - 240, s + 20, (t) => {
    // She breathes, the end of her tail dreams, and one ear hears everything.
    cat.scale.set(1, 1 + 0.028 * Math.sin(t * 1.5), 1);
    if (tail) tail.rotation.z = Math.sin(t * 0.9) * 0.2;
    if (ear) ear.rotation.z = -0.1 - 0.3 * Math.max(0, Math.sin(t * 0.7) - 0.86) * Math.sin(t * 24) * 6;
  });
}
