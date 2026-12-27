import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Random } from '../../core/rng';
import type { Section } from '../../game/types';
import { lightShaft } from '../air';
import type { Assets } from '../assets';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import type { Point } from '../mesher';
import { type Face, faces, outside, Room } from './room';
import { block, circle, CLOTH, disc, forge, GOLD, IRON, plate, sag, STONE, WOOD } from './town-kit';

/** Two rooms the hero flies through: attics full of old things, and the gallery with the bells. */

/** What a room needs from its scenery. */
export interface Site {
  assets: Assets;
  path: FlightPath;
  rng: Random;
  group: THREE.Group;
  /** Puts a model at a place in path space, turned by `turn` around the vertical. */
  put(model: string, s: number, x: number, y: number, turn?: number, scale?: number | [number, number, number], color?: THREE.Color): void;
  lamp(position: THREE.Vector3, color: string, radius: number, power: number, flicker: number, halo: number): void;
  at(s: number, x: number, y: number): THREE.Vector3;
  casts(mesh: THREE.Mesh): void;
}

/** The space behind a wall with windows, up to the wall with the way out. */
export interface Loft {
  from: number;
  to: number;
  width: number;
  height: number;
}

/** Finds the attics of a level: from a front with windows to the next wall of boards. */
export function loftsOf(path: FlightPath, sections: readonly Section[]): Loft[] {
  const out: Loft[] = [];
  sections.forEach((section, i) => {
    const start = path.starts[i] as number;
    const walls = (section.spawn ?? []).filter((x) => x.kind === 'wall' && (x.look === 'facade' || x.look === 'planks')).sort((p, q) => p.at - q.at);
    walls.forEach((wall, k) => {
      const next = walls[k + 1];
      if (wall.kind !== 'wall' || wall.look !== 'facade' || next?.kind !== 'wall' || next.look !== 'planks') return;
      const f = path.frame(start + wall.at);
      out.push({ from: start + wall.at, to: start + next.at, width: f.width, height: f.height });
    });
  });
  return out;
}

/** How far the middle of these models lies above their lowest point. */
const LIFT: Readonly<Record<string, number>> = { sack: 0, crate: 0.9, barrel: 1 };
const PLANKS = ['#a8744e', '#94623f', '#b5835c', '#a06c49'].map((c) => new THREE.Color(c));

/** Half width of an attic, and the heights of its floor, its knee walls and its ridge. */
export const LOFT = { side: 4, floor: -6.3, knee: 3.4, ridge: 12.4, up: 5.6 };

export function attic(site: Site, loft: Loft, number: number): Room[] {
  const { assets, rng, group } = site;
  const { from, to, width } = loft;
  const w = width + LOFT.side;
  const { floor, knee, ridge } = LOFT;
  const seed = rng.int(0, 99);
  const plaster = ['#d9b08c', '#c9a48e', '#d6b79a'][number % 3] as string;
  const across = 14;
  const inside: Face[] = [
    ...faces([[0, ridge], [w * 0.5, (ridge + knee) / 2], [w, knee]], { stuff: 'wood', tone: '#8d5f44', shade: [0.62, 0.95], piece: (n) => PLANKS[(n * 3 + seed) % 4] }),
    { a: [w, knee], b: [w, floor], stuff: 'plaster', tone: plaster, shade: [1, 0.66] },
    ...Array.from({ length: across }, (_, i): Face => ({ a: [w - (2 * w * i) / across, floor], b: [w - (2 * w * (i + 1)) / across, floor], stuff: 'wood', tone: '#a8744e', shade: [0.92, 1], piece: (n) => PLANKS[(((n + i * 2) >> 2) * 7 + i * 3 + seed) % 4] })),
    { a: [-w, floor], b: [-w, knee], stuff: 'plaster', tone: plaster, shade: [0.66, 1] },
    ...faces([[-w, knee], [-w * 0.5, (ridge + knee) / 2], [0, ridge]], { stuff: 'wood', tone: '#8d5f44', shade: [0.95, 0.62], piece: (n) => PLANKS[(n * 3 + seed + 1) % 4] }),
  ];
  // From outside: walls down to the street and a roof with a break, behind the front that is drawn with the windows.
  const eaves = loft.height + 2.9;
  const out = w + 0.5;
  const shell: Face[] = [
    outside({ a: [out, eaves], b: [out, -26], stuff: 'plaster', tone: plaster, shade: [0.95, 0.6] }),
    outside({ a: [-out, -26], b: [-out, eaves], stuff: 'plaster', tone: plaster, shade: [0.6, 0.95] }),
    ...faces([[out + 1.4, eaves - 0.3], [(out + 1.4) * 0.72, eaves + 6.2], [0, eaves + 8.2], [-(out + 1.4) * 0.72, eaves + 6.2], [-out - 1.4, eaves - 0.3]], { stuff: 'roof', tone: '#b0604c', shade: [0.92, 1] }),
  ];
  const rooms = [new Room(site.path, inside, { from: from - 0.2, to: to + 0.2, step: 4, chunk: 40 }), new Room(site.path, shell, { from: from - 3.6, to: to + 0.4, step: 6, chunk: 40 })];
  for (const room of rooms) {
    group.add(room.group);
    for (const { mesh } of room.parts) site.casts(mesh);
  }

  const truss = forge(assets, `attic_truss_${Math.round(w * 10)}`, (bench) => {
    const wood = bench('wood');
    const beam = (p: Point, q: Point, thick: number, tone: number): void => wood.beam(p, q, thick, thick, WOOD[tone] as THREE.Color, 0.07, tone);
    for (const side of [-1, 1]) {
      beam([side * (w - 0.45), floor, 0], [side * (w - 0.45), knee + 0.3, 0], 0.8, 2);
      beam([side * (w + 0.1), knee - 0.1, 0], [0, ridge + 0.1, 0], 0.72, 0);
      beam([side * (w - 0.7), knee - 3.4, 0], [side * (w - 3.7), knee + 2.4, 0], 0.5, 1);
    }
    beam([-w * 0.56, 7.7, 0], [w * 0.56, 7.7, 0], 0.72, 0);
    beam([0, 7.7, 0], [0, ridge, 0], 0.55, 1);
    for (const side of [-1, 1]) beam([side * 2.4, 7.7, 0], [0, 10.4, 0], 0.36, 1);
  });
  for (let s = from + 4; s < to - 1; s += 8.4) site.put(truss, s, 0, 0);

  // The gable above the way out.
  const gable = forge(assets, `attic_gable_${Math.round(w * 10)}`, (bench) => {
    const wood = bench('wood');
    const y = loft.height + LOFT.up - 0.2;
    const half = (w * (ridge - y)) / (ridge - knee);
    plate(wood, [[-half, y], [half, y], [0, ridge]], 0, 0.3, WOOD[0] as THREE.Color, 0.8);
  });
  site.put(gable, to, 0, 0);

  treasures(site, from, to, w, floor);
  // Moonlight through a window in the roof.
  const right = site.path.frame(from);
  const side = Math.sign(G.uMoonDir.value.x * right.rx + G.uMoonDir.value.z * right.rz) || 1;
  const middle = (from + to) / 2;
  for (const s of to - from > 90 ? [middle - 24, middle + 24] : [middle]) {
    const shaft = lightShaft('#b4c8ff', 1.5, 3.4, 19, 0.85);
    shaft.position.copy(site.at(s, side * 6.6, 8.6));
    shaft.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), site.at(s + 1, -side * 4.5, floor).sub(shaft.position).normalize());
    group.add(shaft);
  }
  return rooms;
}

/** Old things along both walls of an attic. Nothing of it stands in the way. */
function treasures(site: Site, from: number, to: number, w: number, floor: number): void {
  const { assets, rng } = site;
  const chest = forge(assets, 'attic_chest', (bench) => {
    const wood = bench('wood');
    const metal = bench('metal');
    block(wood, 0, 0, 0, 2.6, 1.3, 1.6, WOOD[1] as THREE.Color, 0.1);
    wood.lathe([-1.28, 1.3, 0], [1, 0, 0], [[0, 0.001], [0.001, 0.8], [2.56, 0.8], [2.561, 0.001]], 16, WOOD[0] as THREE.Color);
    for (const x of [-0.95, 0.95]) {
      block(metal, x, 0, 0, 0.26, 1.32, 1.68, IRON[1] as THREE.Color, 0.03);
      metal.tube(Array.from({ length: 9 }, (_, i): Point => [x, 1.3 + Math.sin((i / 8) * Math.PI) * 0.84, Math.cos((i / 8) * Math.PI) * 0.84]), 0.1, 5, IRON[1] as THREE.Color);
    }
    block(metal, 0, 1.05, 0.86, 0.5, 0.55, 0.12, GOLD[1] as THREE.Color, 0.04);
  });
  const shelf = forge(assets, 'attic_shelf', (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    for (const x of [-1.9, 1.9]) block(wood, x, 0, 0, 0.24, 6, 1.4, WOOD[2] as THREE.Color, 0.05);
    for (let k = 0; k < 5; k++) block(wood, 0, 0.3 + k * 1.35, 0, 3.7, 0.18, 1.4, WOOD[0] as THREE.Color, 0.04);
    let n = 0;
    for (let k = 0; k < 4; k++) {
      let x = -1.65;
      while (x < 1.5) {
        n++;
        const thick = 0.16 + ((n * 7) % 5) * 0.045;
        const tall = 0.72 + ((n * 5) % 7) * 0.055;
        if ((n * 11) % 13 === 0) {
          cloth.ball(x + 0.3, 0.48 + k * 1.35 + 0.32, 0.2, 0.32, CLOTH[3] as THREE.Color, 10, 7);
          x += 0.75;
          continue;
        }
        if ((n * 3) % 17 !== 0) block(cloth, x + thick / 2, 0.48 + k * 1.35, 0.14, thick * 0.94, tall, 0.8, CLOTH[(n * 3) % 8] as THREE.Color, 0.02);
        x += thick + 0.015;
      }
    }
  });
  const clothes = forge(assets, 'attic_wardrobe', (bench) => {
    const wood = bench('wood');
    block(wood, 0, 0.3, 0, 3.6, 5.6, 1.9, WOOD[0] as THREE.Color, 0.12);
    block(wood, 0, 5.9, 0, 4.1, 0.4, 2.3, WOOD[3] as THREE.Color, 0.1);
    block(wood, 0, 0, 0, 4, 0.4, 2.2, WOOD[3] as THREE.Color, 0.1);
    for (const x of [-0.87, 0.87]) {
      block(wood, x, 0.7, 0.96, 1.5, 4.9, 0.12, WOOD[1] as THREE.Color, 0.08);
      block(wood, x, 1.1, 1.02, 0.95, 1.7, 0.1, WOOD[3] as THREE.Color, 0.08);
      block(wood, x, 3.2, 1.02, 0.95, 2, 0.1, WOOD[3] as THREE.Color, 0.08);
      wood.ball(x * 0.2, 3.2, 1.12, 0.1, GOLD[1] as THREE.Color, 8, 6);
    }
  });
  const horse = forge(assets, 'attic_horse', (bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    const white = new THREE.Color('#f2e6d4');
    for (const z of [-0.5, 0.5]) wood.tube(Array.from({ length: 11 }, (_, i): Point => { const a = (i / 10 - 0.5) * 1.5; return [Math.sin(a) * 2.1, 2.1 - Math.cos(a) * 2.1 + 0.1, z]; }), 0.12, 6, CLOTH[0] as THREE.Color);
    cloth.ball(0, 1.75, 0, [1.05, 0.55, 0.48], white, 14, 9);
    cloth.tube([[0.75, 1.9, 0], [1.05, 2.5, 0], [1.2, 2.95, 0]], (t) => 0.4 - 0.14 * t, 9, white);
    cloth.ball(1.48, 3.02, 0, [0.5, 0.26, 0.23], white, 10, 7);
    for (const z of [-0.12, 0.12]) cloth.crystal([1.2, 3.2, z], [-0.1, 1, 0], 0.32, 0.09, 4, white, white);
    for (let i = 0; i < 5; i++) cloth.ball(0.72 + i * 0.12, 2.35 + i * 0.22, 0, [0.16, 0.2, 0.1], CLOTH[0] as THREE.Color, 7, 5);
    cloth.tube([[-1, 1.9, 0], [-1.35, 1.75, 0], [-1.45, 1.2, 0]], (t) => 0.16 * (1 - 0.6 * t), 6, CLOTH[0] as THREE.Color);
    for (const [x, z] of [[-0.6, -0.36], [-0.6, 0.36], [0.6, -0.36], [0.6, 0.36]] as const) cloth.tube([[x, 1.5, z * 0.8], [x * 1.25, 0.3, z * 1.3]], 0.13, 6, white);
    cloth.ball(0, 2.12, 0, [0.42, 0.2, 0.52], CLOTH[2] as THREE.Color, 10, 6);
  });
  const frame = forge(assets, 'attic_picture', (bench) => {
    const gold = bench('gold');
    const cloth = bench('cloth');
    plate(cloth, [[-1.1, 0], [1.1, 0], [1.1, 1.5], [-1.1, 1.5]], 0.02, 0.05, new THREE.Color('#34508c'));
    plate(cloth, [[-1.1, 0], [1.1, 0], [0.5, 0.75], [0.1, 0.4], [-0.5, 0.95]], 0.05, 0.02, new THREE.Color('#4a7a68'));
    cloth.ball(0.55, 1.12, 0.05, [0.2, 0.2, 0.03], new THREE.Color('#ffe8b0'), 12, 6);
    for (const [p, q] of [[[-1.25, -0.12], [1.25, -0.12]], [[-1.25, 1.62], [1.25, 1.62]], [[-1.22, -0.2], [-1.22, 1.7]], [[1.22, -0.2], [1.22, 1.7]]] as const) gold.beam([...p, 0.06] as Point, [...q, 0.06] as Point, 0.26, 0.2, GOLD[0] as THREE.Color, 0.05);
  });
  const herbs = forge(assets, 'attic_herbs', (bench) => {
    const leaf = bench('petal');
    leaf.tube(sag([0, 0, -3.4], [0, 0, 3.4], 0.5, 10), 0.05, 4, new THREE.Color('#d8c49a'));
    for (let i = 0; i < 6; i++) {
      const z = -2.7 + i * 1.08;
      const y = -0.44 + Math.abs(z) * 0.1;
      const tone = new THREE.Color(['#8fae6a', '#b58ad0', '#d8b85a', '#7fa07a', '#d88a9a', '#a8b86a'][i]);
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2;
        leaf.tube([[0, y, z], [Math.cos(a) * 0.12, y - 0.5, z + Math.sin(a) * 0.12], [Math.cos(a) * 0.36, y - 1.2, z + Math.sin(a) * 0.36]], (t) => 0.03 + 0.1 * t, 5, tone);
      }
    }
  });
  const loaded = ['barrel', 'crate', 'sack'].filter((name) => assets.has(name));
  const size: Readonly<Record<string, number>> = { barrel: 0.85, crate: 0.9, sack: 0.85 };
  const eyes: Glow[] = [];
  for (const side of [-1, 1]) {
    const face = (-side * Math.PI) / 2;
    let s = from + 5 + rng.range(0, 3);
    let last = '';
    while (s < to - 6) {
      const thing = rng.pick(['chest', 'shelf', 'wardrobe', 'horse', 'things', 'things', 'cat', 'empty', 'picture'].filter((k) => k !== last));
      last = thing;
      const x = side * (w - 1.7);
      if (thing === 'chest') {
        site.put(chest, s, x, floor, face + rng.range(-0.2, 0.2), 1.15);
        if (rng.chance(0.4)) site.put('cat', s, x, floor + 2.35, face + rng.range(-0.8, 0.8), 0.8);
      } else if (thing === 'shelf') site.put(shelf, s, side * (w - 1.1), floor, face, 1.05);
      else if (thing === 'wardrobe') site.put(clothes, s, side * (w - 1.3), floor, face, 1.05);
      else if (thing === 'horse') site.put(horse, s, x - side * 0.4, floor, rng.range(-0.6, 0.6) + (side > 0 ? Math.PI : 0), 1.2);
      else if (thing === 'things' && loaded.length > 0) {
        for (const [dx, dz] of [[0, 0], [-side * 0.4, 2.2], [side * 0.2, -2.1]] as const) {
          const name = rng.pick(loaded);
          const k = (size[name] as number) * rng.range(0.9, 1.15);
          site.put(name, s + dz, x + dx, floor + k * (LIFT[name] ?? 1), rng.range(0, 6), k);
        }
      } else if (thing === 'cat') site.put('cat', s, x, floor, face + rng.range(-0.8, 0.8), 1.05);
      else if (thing === 'picture') site.put(frame, s, side * (w - 0.35), 0.4, face, 1.4);
      else {
        // Who lives here? Two eyes in the dark.
        const p = site.at(s, side * (w - 1.2), floor + 0.9);
        const q = site.at(s + 0.5, side * (w - 1.2), floor + 0.9);
        for (const position of [p, q]) eyes.push({ position, size: 0.5, color: new THREE.Color('#d8ff9a').multiplyScalar(0.8), blink: 0.9 });
      }
      s += rng.range(6.5, 9);
    }
    for (let q = from + 10; q < to - 8; q += 17) site.put(herbs, q + rng.range(-3, 3), side * 5.4, 7.3, 0, 1);
  }
  if (eyes.length > 0) site.group.add(glowField(eyes, 1));
  let k = 0;
  for (let s = from + 9; s < to - 3; s += 17) {
    const side = k++ % 2 ? 1 : -1;
    if (assets.has('lantern_a')) site.put('lantern_a', s, side * 4.6, 7.5, 0, 1.35);
    site.lamp(site.at(s, side * 4.6, 5.6), '#ffb060', 26, 1.6, 0.16, 5);
  }
}

// ------------------------------------------------------------------------------ the bells

/** Half width of the gallery, heights of its floor, of the arches and of the ridge, distance of the pillars. */
export interface GalleryShape {
  half: number;
  floor: number;
  arch: number;
  eaves: number;
  ridge: number;
  bay: number;
  /** Gables at both ends. */
  fronts: boolean;
}
const GALLERY: GalleryShape = { half: 13.6, floor: -8.2, arch: 7.4, eaves: 9.6, ridge: 18.5, bay: 13, fronts: true };

/** A gallery of stone high above the roofs, open to both sides. Bells hang in it. */
export function gallery(site: Site, from: number, to: number, foot: number, shape: GalleryShape = GALLERY): Room[] {
  const { assets, group } = site;
  const { half, floor, arch, eaves, ridge, bay } = shape;
  const size = Math.round(half);
  const tile = (n: number, i: number): number => ((n + i) % 2 ? 0.78 : 1);
  const across = 8;
  const inside: Face[] = [
    ...faces([[0, ridge - 0.6], [half + 0.6, eaves]], { stuff: 'wood', tone: '#8a5d44', shade: [0.6, 0.9], piece: (n) => PLANKS[(n * 3) % 4] }),
    { a: [half - 0.1, eaves], b: [half - 0.1, arch], stuff: 'stone', tone: '#cbbdc8', shade: [0.8, 1] },
    { a: [half + 0.3, floor + 2.2], b: [half - 0.6, floor + 2.2], stuff: 'stone', tone: '#d8ccd4' },
    { a: [half - 0.6, floor + 2.2], b: [half - 0.6, floor], stuff: 'stone', tone: '#b8aab8', shade: [1, 0.7] },
    ...Array.from({ length: across }, (_, i): Face => ({ a: [half - (2 * half * i) / across, floor], b: [half - (2 * half * (i + 1)) / across, floor], stuff: 'stone', tone: '#c0b0bc', shade: [1, 1], piece: (n) => tile(n, i) })),
    { a: [-half + 0.6, floor], b: [-half + 0.6, floor + 2.2], stuff: 'stone', tone: '#b8aab8', shade: [0.7, 1] },
    { a: [-half + 0.6, floor + 2.2], b: [-half - 0.3, floor + 2.2], stuff: 'stone', tone: '#d8ccd4' },
    { a: [-half + 0.1, arch], b: [-half + 0.1, eaves], stuff: 'stone', tone: '#cbbdc8', shade: [1, 0.8] },
    ...faces([[-half - 0.6, eaves], [0, ridge - 0.6]], { stuff: 'wood', tone: '#8a5d44', shade: [0.9, 0.6], piece: (n) => PLANKS[(n * 3 + 1) % 4] }),
  ];
  const wall = half + 0.5;
  const shell: Face[] = [
    ...[1, -1].flatMap((side): Face[] => {
      const face = (y0: number, y1: number, k0: number, k1: number): Face => (side > 0 ? { a: [wall, y0], b: [wall, y1], stuff: 'stone', tone: '#c4b4bc', shade: [k0, k1] } : { a: [-wall, y1], b: [-wall, y0], stuff: 'stone', tone: '#c4b4bc', shade: [k1, k0] });
      return [face(arch, eaves, 0.9, 1), face(foot, floor + 2.2, 0.5, 1)];
    }),
    ...faces([[wall + 1.6, eaves - 0.4], [0, ridge], [-wall - 1.6, eaves - 0.4]], { stuff: 'roof', tone: '#b0604c', shade: [0.9, 1] }),
  ];
  const rooms = [new Room(site.path, inside, { from, to, step: 6.5, chunk: 12 }), new Room(site.path, shell, { from, to, step: 6.5, chunk: 12 })];
  for (const room of rooms) {
    group.add(room.group);
    for (const { mesh } of room.parts) site.casts(mesh);
  }

  const pillar = forge(assets, `belfry_pillar_${size}`, (bench) => {
    const stone = bench('stone');
    /** Height of the pillar itself: the arches end just below the wall over them. */
    const rise = arch - floor - 3.2 - (bay / 2 - 0.6) * 0.66;
    for (const side of [-1, 1]) {
      const x = side * half;
      block(stone, x, floor + 2.2, 0, 1.7, 0.7, 2, STONE[2] as THREE.Color, 0.14);
      stone.lathe([x, floor + 2.9, 0], [0, 1, 0], [[0, 0.78], [0.3, 0.66], [rise - 1, 0.6], [rise - 0.7, 0.74], [rise - 0.3, 0.95], [rise, 0.95]], 14, STONE[0] as THREE.Color);
      block(stone, x, floor + 2.8 + rise, 0, 1.9, 0.5, 2.2, STONE[2] as THREE.Color, 0.12);
      // Halves of the arches to both neighbours, along the way.
      for (const way of [-1, 1]) {
        const n = 7;
        for (let i = 0; i < n; i++) {
          const [a, b] = [(i / n) * (Math.PI / 2), ((i + 1) / n) * (Math.PI / 2)];
          const reach = bay / 2 - 0.6;
          const at = (t: number, r: number): Point => [x, floor + 3.2 + rise + Math.sin(t) * r * 0.66, way * (bay / 2 - Math.cos(t) * r)];
          stone.beam(at(a, reach + 0.45), at(b, reach + 0.45), 1.5, 1.0, STONE[i % 2 ? 0 : 2] as THREE.Color, 0.07, i);
        }
      }
    }
    // A strong beam for the bells, and struts to the roof.
    const wood = bench('wood');
    const high = eaves - 0.9;
    wood.beam([-half, high, 0], [half, high, 0], 1.1, 1.1, WOOD[0] as THREE.Color, 0.12);
    for (const side of [-1, 1]) {
      wood.beam([side * half, high - 3.5, 0], [side * (half - 4.2), high - 0.3, 0], 0.6, 0.6, WOOD[1] as THREE.Color, 0.08);
      wood.beam([side * (half + 0.3), eaves - 0.2, 0], [0, ridge - 0.9, 0], 0.75, 0.75, WOOD[2] as THREE.Color, 0.08);
    }
    wood.beam([0, high, 0], [0, ridge - 1, 0], 0.7, 0.7, WOOD[1] as THREE.Color, 0.08);
  });
  let k = 0;
  for (let s = from + bay / 2; s < to - 2; s += bay) {
    site.put(pillar, s, 0, 0);
    if (k % 2 === 0) {
      const side = k % 4 ? 1 : -1;
      if (assets.has('lamp_wall')) site.put('lamp_wall', s + 1.1, side * (half - 0.95), 1.6, (-side * Math.PI) / 2, 1.5);
      site.lamp(site.at(s, side * (half - 2.6), 1.4), '#ffae58', 30, 1.4, 0.12, 6);
    }
    k++;
  }
  // Buttresses against the high wall.
  const buttress = forge(assets, `belfry_buttress_${size}`, (bench) => {
    const stone = bench('stone');
    for (const side of [-1, 1]) {
      block(stone, side * (wall + 0.9), -44, 0, 2.2, 36, 2.6, STONE[1] as THREE.Color, 0.2);
      block(stone, side * (wall + 0.7), -8.2, 0, 1.8, 2.6, 2, STONE[0] as THREE.Color, 0.2);
      for (const dy of [-16, -26]) plate(bench('window'), disc(side * wall, dy, 1.4, 14), 5, 0.1, new THREE.Color('#141c3c'));
    }
  });
  for (let s = from + bay; s < to - 4; s += bay * 2) site.put(buttress, s, 0, 0);

  if (!shape.fronts) return rooms;
  // The front of both ends: a gable over the open arch.
  const front = forge(assets, 'belfry_front', (bench) => {
    const stone = bench('stone');
    const glass = bench('window');
    for (const side of [-1, 1]) {
      block(stone, side * (half + 1.1), -44, 0, 4.4, 53, 3.4, STONE[0] as THREE.Color, 0.25);
      for (let y = -30; y < 8; y += 7.6) block(stone, side * (half + 1.1), y, 0, 5, 0.7, 4, STONE[2] as THREE.Color, 0.16);
      stone.crystal([side * (half + 1.1), 9, 0], [0, 1, 0], 9, 1.9, 4, STONE[0] as THREE.Color, STONE[2] as THREE.Color, Math.PI / 4, 1.6, 0.9);
    }
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [a, b] = [Math.PI * (i / n), Math.PI * ((i + 1) / n)];
      const p = (t: number, r: number): Point => [Math.cos(t) * r, 1.4 + Math.sin(t) * r * 0.6, 0];
      stone.beam(p(a, half + 0.2), p(b, half + 0.2), 1.8, 2.4, STONE[i % 2 ? 0 : 2] as THREE.Color, 0.1, i);
    }
    // The wall between the arch and the gable, with a round window.
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-half + (2 * half * i) / n, -half + (2 * half * (i + 1)) / n];
      const low = (x: number): number => 1.4 + Math.sqrt(Math.max(0, 1 - (x / (half + 0.9)) ** 2)) * (half + 0.9) * 0.6;
      const high = (x: number): number => eaves + 1.4 + (ridge - eaves + 0.6) * (1 - Math.abs(x) / (half + 1));
      stone.board(x0, x1, [low(x0), low(x1)], [high(x0), high(x1)], 0.6, 1.2, STONE[0] as THREE.Color, 0.01, i);
    }
    plate(glass, disc(0, 13.6, 1.9, 20), 0.72, 0.1, new THREE.Color('#ffb85a'));
    stone.tube(circle(0, 13.6, 2.15, 24, 0.7), 0.34, 7, STONE[2] as THREE.Color, { closed: true });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI;
      stone.beam([Math.cos(a) * 2, 13.6 + Math.sin(a) * 2, 0.8], [-Math.cos(a) * 2, 13.6 - Math.sin(a) * 2, 0.8], 0.16, 0.16, STONE[2] as THREE.Color, 0.02);
    }
  });
  site.put(front, from - 0.8, 0, 0);
  site.put(front, to + 0.8, 0, 0);
  return rooms;
}
