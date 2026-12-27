import * as THREE from 'three';

import type { Assets } from '../assets';
import { Mesher, type Point, tones } from '../mesher';

/**
 * What miners leave behind: rails, timber frames, lamps, trestles, wheels. Built from beams and tubes once
 * and then used like all other models. Unless said otherwise the origin is on the floor in the middle, and
 * things look along Z.
 */

const WOOD = tones('#a4754c', '#8a6040', '#b98858', '#775238', '#96683f');
const IRON = tones('#8a90a8', '#5c6078', '#b8bccc', '#6a6f88');
const RUST = tones('#a86a4a', '#7c4e3c', '#c08a5c');
const FLAME = new THREE.Color('#ffc264');
const EMBER = new THREE.Color('#d98a3a');
const wood = (i: number): THREE.Color => WOOD[((i % WOOD.length) + WOOD.length) % WOOD.length] as THREE.Color;
const iron = (i: number): THREE.Color => IRON[((i % IRON.length) + IRON.length) % IRON.length] as THREE.Color;

/** A model of several parts, each with the material that its name stands for. */
export function assemble(parts: Readonly<Record<string, Mesher>>): THREE.Object3D {
  const root = new THREE.Group();
  for (const [name, mesher] of Object.entries(parts)) {
    if (mesher.empty) continue;
    const material = new THREE.MeshBasicMaterial();
    material.name = name;
    const geometry = mesher.geometry();
    geometry.userData.shared = true;
    root.add(new THREE.Mesh(geometry, material));
  }
  return root;
}

/** Length of one piece of the track, distance between the rails. */
export const TRACK = 4;
const GAUGE = 1.32;

/** Two rails on sleepers, along Z. The top of the rails is at 0. */
function track(variant: number): THREE.Object3D {
  const planks = new Mesher();
  const metal = new Mesher();
  for (const [i, z] of [-1.5, -0.5, 0.5, 1.5].entries()) {
    const lean = ((i * 7 + variant * 3) % 5) * 0.03 - 0.06;
    planks.beam([-2.15 + lean, -0.42, z], [2.15 + lean, -0.42, z + lean], 0.52, 0.34, wood(i + variant), 0.05, i + variant * 3);
  }
  for (const side of [-1, 1]) {
    const x = side * GAUGE;
    metal.beam([x, -0.07, -TRACK / 2 - 0.03], [x, -0.07, TRACK / 2 + 0.03], 0.2, 0.14, iron(2), 0.03);
    metal.beam([x, -0.17, -TRACK / 2 - 0.03], [x, -0.17, TRACK / 2 + 0.03], 0.09, 0.16, iron(1), 0.02);
  }
  return assemble({ wood: planks, metal });
}

/** Posts and a cross-beam that carry the roof. `w`: distance of the posts from the middle, `h`: height of the beam above the middle, `d`: of the floor below it. */
function frame(w: number, h: number, d: number): THREE.Object3D {
  const m = new Mesher();
  const metal = new Mesher();
  for (const side of [-1, 1]) {
    m.beam([side * (w + 0.35), -d, 0], [side * w, h + 0.5, 0], 1.0, 1.0, wood(side + 1), 0.12, side * 2.3);
    m.beam([side * (w - 0.1), h - 2.7, 0.05], [side * (w - 2.9), h - 0.1, 0.05], 0.55, 0.6, wood(3), 0.08, side);
    // Wedges under the beam.
    m.beam([side * (w + 0.9), h + 0.42, 0.1], [side * (w - 0.9), h + 0.56, 0.1], 0.3, 1.1, wood(2), 0.05);
    metal.beam([side * (w - 0.52), h - 0.15, 0.56], [side * (w + 0.52), h - 0.15, 0.56], 0.24, 0.07, RUST[0] as THREE.Color, 0.02);
  }
  m.beam([-w - 1.5, h + 0.95, 0], [w + 1.5, h + 1.02, 0], 1.0, 1.1, wood(4), 0.13, 5);
  return assemble({ wood: m, metal });
}

/** Planks behind the posts, from one frame to the next, along Z. `step`: distance of the frames. */
function lagging(step: number, tall: number, variant: number): THREE.Object3D {
  const m = new Mesher();
  const rows = Math.round(tall / 1.15);
  for (let i = 0; i < rows; i++) {
    if ((i * 5 + variant * 7) % 6 === 4) continue;
    const y = 0.5 + i * 1.15;
    const slip = (((i * 13 + variant * 5) % 7) - 3) * 0.06;
    m.beam([0.1 * ((i + variant) % 3), y + slip, -step / 2 - 0.4], [0.1 * ((i * 2 + variant) % 3), y - slip * 0.6, step / 2 + 0.4], 0.92, 0.2, wood(i * 3 + variant), 0.04, i * 1.9 + variant);
  }
  return assemble({ wood: m });
}

/** A lamp on a chain; the origin is the hook. */
function lamp(long: number): THREE.Object3D {
  const metal = new Mesher();
  const glow = new Mesher();
  metal.tube([[0, 0, 0], [0.02, -long / 2, 0.01], [0, -long, 0]], 0.045, 5, iron(1));
  metal.lathe([0, -long + 0.02, 0], [0, -1, 0], [[0, 0.05], [0.05, 0.16], [0.16, 0.26], [0.26, 0.66], [0.3, 0.7], [0.31, 0.3]], 12, iron(3));
  metal.lathe([0, -long - 1.02, 0], [0, -1, 0], [[0, 0.3], [0.04, 0.33], [0.12, 0.24], [0.15, 0.04]], 10, iron(1));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    metal.tube([[Math.cos(a) * 0.3, -long - 0.28, Math.sin(a) * 0.3], [Math.cos(a) * 0.38, -long - 0.65, Math.sin(a) * 0.38], [Math.cos(a) * 0.3, -long - 1.04, Math.sin(a) * 0.3]], 0.028, 4, iron(1));
  }
  glow.ball(0, -long - 0.66, 0, [0.26, 0.35, 0.26], FLAME, 9, 7);
  return assemble({ metal, glow });
}

/** Wooden tower that carries a bridge: from the rails (0) down into the dark. */
export const DEEP = 40;
function trestle(): THREE.Object3D {
  const m = new Mesher();
  const metal = new Mesher();
  const wide = (y: number): number => 2 + (-y / DEEP) * 4.6;
  const floors = [-0.95, -8, -16, -25, -DEEP];
  for (const side of [-1, 1]) {
    m.beam([side * wide(-DEEP), -DEEP, 0], [side * wide(0), -0.8, 0], 0.8, 0.8, wood(side + 1), 0.1, side);
  }
  floors.forEach((y, i) => {
    const w = wide(y);
    m.beam([-w - 0.7, y, 0.1], [w + 0.7, y, 0.1], i === 0 ? 0.75 : 0.5, i === 0 ? 1 : 0.55, wood(i), 0.08, i);
    const next = floors[i + 1];
    if (next === undefined) return;
    m.beam([-w, y, 0.28], [wide(next), next, 0.28], 0.32, 0.24, wood(i + 2), 0.04, i);
    m.beam([w, y, -0.2], [-wide(next), next, -0.2], 0.32, 0.24, wood(i + 3), 0.04, i + 1);
    metal.ball(0, (y + next) / 2, 0.42, 0.2, iron(0), 7, 5);
  });
  return assemble({ wood: m, metal });
}
/** Beams that lie under the rails from tower to tower, along Z. */
function girder(step: number): THREE.Object3D {
  const m = new Mesher();
  for (const side of [-1, 1]) {
    m.beam([side * GAUGE, -0.86, -step / 2 - 0.3], [side * GAUGE, -0.86, step / 2 + 0.3], 0.46, 0.5, wood(side + 2), 0.07, side);
    m.beam([side * GAUGE, -1.1, step / 2], [side * GAUGE, -4.6, step / 2 - 3.4], 0.3, 0.3, wood(1), 0.04);
    m.beam([side * GAUGE, -1.1, -step / 2], [side * GAUGE, -4.6, -step / 2 + 3.4], 0.3, 0.3, wood(3), 0.04);
  }
  return assemble({ wood: m });
}

/** The great wheel of a hoist, its axis along Z, radius 6. */
function wheel(): THREE.Object3D {
  const metal = new Mesher();
  const m = new Mesher();
  const ring = (r: number, thick: number, z: number, tone: THREE.Color): void => {
    metal.tube(Array.from({ length: 36 }, (_, i): Point => [Math.cos((i / 36) * Math.PI * 2) * r, Math.sin((i / 36) * Math.PI * 2) * r, z]), thick, 7, tone, { closed: true });
  };
  ring(5.7, 0.3, -0.32, RUST[1] as THREE.Color);
  ring(5.7, 0.3, 0.32, RUST[0] as THREE.Color);
  ring(5.35, 0.26, 0, iron(1));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    m.beam([Math.cos(a) * 0.6, Math.sin(a) * 0.6, 0], [Math.cos(a) * 5.4, Math.sin(a) * 5.4, 0], 0.42, 0.36, wood(i), 0.05, i);
  }
  metal.lathe([0, 0, 0.9], [0, 0, -1], [[0, 0.05], [0.02, 0.5], [0.3, 0.62], [0.5, 1.05], [1.3, 1.05], [1.5, 0.62], [1.8, 0.5], [1.82, 0.05]], 14, RUST[2] as THREE.Color);
  return assemble({ metal, wood: m });
}

/** Where a side tunnel ends at the way: a dark opening in a timber frame, looking along Z. 6.4 wide, 5.4 high. */
function portal(): THREE.Object3D {
  const m = new Mesher();
  const dark = new Mesher();
  const metal = new Mesher();
  const glow = new Mesher();
  for (const side of [-1, 1]) {
    m.beam([side * 3.1, -0.6, 0], [side * 2.95, 5.2, 0], 0.8, 0.8, wood(side + 1), 0.1, side);
    m.beam([side * 2.9, 3.6, 0.1], [side * 1.6, 5, 0.1], 0.42, 0.42, wood(3), 0.06, side);
  }
  m.beam([-3.9, 5.5, 0], [3.9, 5.5, 0], 0.85, 0.9, wood(4), 0.12, 3);
  const black = new THREE.Color('#03040a');
  dark.quad([[-3, -0.8, -0.5], [3, -0.8, -0.5], [3, 5.4, -0.5], [-3, 5.4, -0.5]], black);
  metal.lathe([0, 6.25, 0.1], [0, 1, 0], [[-0.4, 0.34], [-0.32, 0.4], [-0.3, 0.3]], 10, iron(1));
  metal.lathe([0, 6.72, 0.1], [0, 1, 0], [[-0.05, 0.42], [0.05, 0.36], [0.22, 0.06]], 10, iron(3));
  glow.ball(0, 6.3, 0.1, [0.29, 0.38, 0.29], new THREE.Color('#ff7a3a'), 9, 7);
  return assemble({ wood: m, mouth: dark, metal, glow });
}

/** Boards with the sign of the miners: two crossed hammers. */
function sign(): THREE.Object3D {
  const m = new Mesher();
  const metal = new Mesher();
  m.beam([0, 0, 0], [0.05, 3.6, 0], 0.34, 0.34, wood(1), 0.05);
  m.beam([-1.5, 3.3, 0.24], [1.5, 3.36, 0.24], 0.95, 0.16, wood(2), 0.04, 2);
  m.beam([-1.42, 4.28, 0.24], [1.55, 4.22, 0.24], 0.95, 0.16, wood(0), 0.04, 4);
  for (const side of [-1, 1]) {
    m.beam([side * 0.85, 3.02, 0.38], [-side * 0.6, 4.45, 0.38], 0.13, 0.08, wood(3), 0.02);
    metal.beam([-side * 0.92, 4.14, 0.42], [-side * 0.32, 4.74, 0.42], 0.3, 0.16, iron(2), 0.04);
  }
  return assemble({ wood: m, metal });
}

/** A crate of 1.6 units. */
function crate(): THREE.Object3D {
  const m = new Mesher();
  for (let i = 0; i < 4; i++) m.beam([-0.8, 0.22 + i * 0.4, 0], [0.8, 0.22 + i * 0.4, 0], 0.36, 1.46, wood(i + 1), 0.03, i);
  for (const x of [-1, 1]) for (const z of [-1, 1]) m.beam([x * 0.74, 0, z * 0.74], [x * 0.74, 1.64, z * 0.74], 0.24, 0.24, wood(3), 0.03);
  m.beam([-0.7, 0.2, 0.78], [0.7, 1.44, 0.78], 0.22, 0.12, wood(2), 0.02);
  return assemble({ wood: m });
}

/** Names of the models of the mine. */
export const MINE = {
  tracks: ['mine_track_a', 'mine_track_b'],
  lagging: ['mine_lagging_a', 'mine_lagging_b', 'mine_lagging_c'],
  lamps: ['mine_lamp_a', 'mine_lamp_b'],
  trestle: 'mine_trestle',
  girder: 'mine_girder',
  wheel: 'mine_wheel',
  portal: 'mine_portal',
  sign: 'mine_sign',
  crate: 'mine_crate',
} as const;
/** Distance between two timber frames, and between two towers of a bridge. */
export const BAY = 12;
/** Length of the lamp chains from the hook. */
export const CHAINS = [1.1, 2.1] as const;

/** Makes the models known to the game, once. */
export function openMine(assets: Assets): void {
  if (assets.has(MINE.trestle)) return;
  MINE.tracks.forEach((name, i) => assets.register(name, track(i)));
  MINE.lagging.forEach((name, i) => assets.register(name, lagging(BAY, 9, i)));
  MINE.lamps.forEach((name, i) => assets.register(name, lamp(CHAINS[i] as number)));
  assets.register(MINE.girder, girder(BAY));
  assets.register(MINE.wheel, wheel());
  assets.register(MINE.portal, portal());
  assets.register(MINE.sign, sign());
  assets.register(MINE.crate, crate());
  assets.register(MINE.trestle, trestle());
}

/** A timber frame for a tunnel of this size; the model is made when the first one is asked for. */
export function frameFor(assets: Assets, w: number, h: number, d: number): string {
  const name = `mine_frame_${Math.round(w * 2)}_${Math.round(h * 2)}_${Math.round(d)}`;
  if (!assets.has(name)) assets.register(name, frame(Math.round(w * 2) / 2, Math.round(h * 2) / 2, Math.round(d)));
  return name;
}

// ------------------------------------------------------------------------------ obstacles

/** A squared timber across the way, `long` to each side. */
export function timber(long: number, radius: number): THREE.Object3D {
  const m = new Mesher();
  const metal = new Mesher();
  const glow = new Mesher();
  const r = radius * 0.94;
  m.beam([-long, 0, 0], [long, 0, 0], r * 2, r * 1.9, wood(2), 0.2, 3);
  // Iron bands, and ropes around the beam.
  for (let x = -long + 2.5; x < long; x += 4.6) {
    metal.beam([x, -r * 1.03, r * 0.98], [x, r * 1.03, r * 0.98], 0.34, 0.09, RUST[0] as THREE.Color, 0.02);
    metal.ball(x, r * 0.55, r * 1.05, 0.11, iron(2), 6, 5);
    metal.ball(x, -r * 0.55, r * 1.05, 0.11, iron(2), 6, 5);
  }
  for (const x of [-long * 0.46, long * 0.46]) {
    // A string of little lamps: where they shine there is wood.
    glow.ball(x, 0, r * 1.02, [0.2, 0.26, 0.16], FLAME, 8, 6);
    metal.lathe([x, 0, r * 0.94], [0, 0, 1], [[0, 0.36], [0.06, 0.34], [0.1, 0.26]], 10, iron(1));
  }
  return assemble({ wood: m, metal, glow });
}

/** A thick prop from the floor to the roof, with iron rings. */
export function prop(radius: number, low: number, high: number): THREE.Object3D {
  const m = new Mesher();
  const metal = new Mesher();
  const glow = new Mesher();
  const r = radius * 0.97;
  const tall = high - low;
  m.lathe([0, low, 0], [0, 1, 0], [[0, r * 1.12], [tall * 0.2, r], [tall * 0.5, r * 0.97], [tall * 0.8, r], [tall, r * 1.12]], 14, (t) => (t > 0.3 && t < 0.7 ? wood(2) : wood(0)), (t, a) => 1 + 0.025 * Math.sin(a * 6 + t * 5) + 0.018 * Math.sin(a * 11));
  for (const y of [-2.6, 0, 2.6]) metal.tube(Array.from({ length: 18 }, (_, i): Point => [Math.cos((i / 18) * Math.PI * 2) * r * 1.02, y, Math.sin((i / 18) * Math.PI * 2) * r * 1.02]), 0.13, 6, RUST[y === 0 ? 2 : 0] as THREE.Color, { closed: true });
  glow.ball(0, 1.3, r + 0.16, [0.24, 0.32, 0.2], FLAME, 9, 7);
  metal.lathe([0, 1.72, r + 0.16], [0, -1, 0], [[0, 0.06], [0.08, 0.3], [0.12, 0.34], [0.14, 0.2]], 9, iron(1));
  return assemble({ wood: m, metal, glow });
}

/** A bridge with rails that crosses the way, as thick as its beam. */
export function crossing(long: number, radius: number): THREE.Object3D {
  const m = new Mesher();
  const metal = new Mesher();
  const glow = new Mesher();
  const r = radius;
  for (const z of [-r * 0.72, r * 0.72]) {
    m.beam([-long, r * 0.42, z], [long, r * 0.42, z], 0.42, 0.4, wood(1), 0.07, z);
    m.beam([-long, -r * 0.82, z], [long, -r * 0.82, z], 0.36, 0.36, wood(4), 0.06, z + 2);
    for (let i = 0, x = -long; x < long - 0.1; x += 2.5, i++) m.beam([x, i % 2 ? r * 0.42 : -r * 0.82, z * 1.04], [x + 2.5, i % 2 ? -r * 0.82 : r * 0.42, z * 1.04], 0.24, 0.2, wood(i), 0.04, i);
    metal.beam([-long, r * 0.9, z], [long, r * 0.9, z], 0.16, 0.16, iron(2), 0.03);
  }
  for (let i = 0, x = -long + 0.5; x < long; x += 1.15, i++) m.beam([x, r * 0.68, -r * 1.02], [x, r * 0.68, r * 1.02], 0.62, 0.18, wood(i * 2), 0.03, i);
  for (let x = -long + 4; x < long; x += 7) {
    glow.ball(x, -r * 0.2, r * 0.98, [0.2, 0.26, 0.18], FLAME, 8, 6);
    metal.lathe([x, r * 0.12, r * 0.98], [0, -1, 0], [[0, 0.05], [0.07, 0.24], [0.11, 0.28], [0.12, 0.16]], 8, iron(1));
  }
  return assemble({ wood: m, metal, glow });
}

/** A large iron bucket full of crystals on a chain. Its middle is the origin; the chain goes up `chain` units. */
export function bucket(radius: number, chain: number): THREE.Object3D {
  const metal = new Mesher();
  const ore = new Mesher();
  const r = radius;
  metal.lathe([0, -r * 0.92, 0], [0, 1, 0], [[0, 0.05], [0, r * 0.62], [r * 0.12, r * 0.72], [r * 0.55, r * 0.92], [r * 1.05, r * 0.98], [r * 1.36, r * 0.9], [r * 1.42, r * 0.98], [r * 1.5, r * 0.98], [r * 1.5, r * 0.82], [r * 1.2, r * 0.78]], 18, (t) => (t < 0.3 ? iron(1) : (RUST[t > 0.6 && t < 0.8 ? 2 : 0] as THREE.Color)));
  for (const y of [-r * 0.45, r * 0.12]) metal.tube(Array.from({ length: 20 }, (_, i): Point => [Math.cos((i / 20) * Math.PI * 2) * r * (y < 0 ? 0.9 : 0.99), y, Math.sin((i / 20) * Math.PI * 2) * r * (y < 0 ? 0.9 : 0.99)]), 0.09, 5, iron(2), { closed: true });
  // Handle and chain.
  metal.tube(Array.from({ length: 11 }, (_, i): Point => [Math.cos((i / 10) * Math.PI) * r * 0.92, r * 0.5 + Math.sin((i / 10) * Math.PI) * r * 0.62, 0]), 0.1, 6, iron(1));
  for (let i = 0, y = r * 1.2; y < chain; y += 0.62, i++) {
    const flat = i % 2 === 0;
    metal.tube(Array.from({ length: 8 }, (_, k): Point => {
      const a = (k / 8) * Math.PI * 2;
      return [flat ? Math.cos(a) * 0.2 : 0, y + Math.sin(a) * 0.38, flat ? 0 : Math.cos(a) * 0.2];
    }), 0.065, 4, iron(i), { closed: true });
  }
  const [root, tip] = tones('#ff9a3a', '#fff0c0') as [THREE.Color, THREE.Color];
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    const d = r * 0.12 * (i % 5);
    ore.crystal([Math.cos(a) * d, r * 0.3, Math.sin(a) * d], [Math.cos(a) * 0.5, 1.2, Math.sin(a) * 0.5], r * (0.5 + 0.05 * (i % 4)), r * 0.17, 6, root, tip, i);
  }
  return assemble({ metal, crystal: ore });
}

/** A stone or iron tooth: a column with its blunt end at `end`; `up`: it stands on the floor. */
export function tooth(kind: 'rock' | 'iron', radius: number, end: number, long: number, up: boolean, seed: number): THREE.Object3D {
  const body = new Mesher();
  const edge = new Mesher();
  const gold = new Mesher();
  const dir = up ? 1 : -1;
  const r = radius;
  const foot = end - dir * long;
  if (kind === 'rock') {
    const [pale, mid, dark] = tones('#d8c8b8', '#8f88a4', '#565878') as [THREE.Color, THREE.Color, THREE.Color];
    const outline = [[0, r * 1.1], [long * 0.45, r * 1.02], [long - 2.2, r], [long - 0.9, r * 0.98], [long - 0.34, r * 0.9], [long - 0.06, r * 0.7], [long, r * 0.42], [long - 0.22, 0.02]] as const;
    body.lathe([0, foot, 0], [0, dir, 0], outline, 20, (_t, i) => (i > 3 ? pale : i > 1 ? mid : dark), (t, a) => 1 + (t > 0.5 ? 0.045 * Math.sin(a * 4 + seed) + 0.02 * Math.sin(a * 7 + seed * 3) : 0.07 * Math.sin(a * 3 + seed)));
    // Veins of gold near the end show where it bites.
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + seed;
      gold.tube(Array.from({ length: 5 }, (_, k): Point => [Math.cos(a + 0.3 * Math.sin(k * 1.7 + i)) * r * 1.0, end - dir * (0.5 + k * 0.75), Math.sin(a + 0.3 * Math.sin(k * 1.7 + i)) * r * 1.0]), (t) => 0.1 - 0.06 * t, 4, FLAME);
    }
    edge.tube(Array.from({ length: 22 }, (_, i): Point => {
      const a = (i / 22) * Math.PI * 2;
      const wide = r * 0.93 * (1 + 0.045 * Math.sin(a * 4 + seed));
      return [Math.cos(a) * wide, end - dir * 0.3, Math.sin(a) * wide];
    }), 0.045, 5, EMBER, { closed: true });
    return assemble({ rock: body, glow: edge, gold });
  }
  body.lathe([0, foot, 0], [0, dir, 0], [[0, r * 0.98], [long - 2.6, r * 0.98], [long - 2.5, r * 0.86], [long - 0.7, r * 0.86], [long - 0.6, r], [long - 0.08, r], [long, r * 0.9], [long, 0.02]], 16, (_t, i) => (i > 3 ? iron(2) : i > 1 ? iron(1) : (RUST[1] as THREE.Color)));
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    body.ball(Math.cos(a) * r * 0.99, end - dir * 0.34, Math.sin(a) * r * 0.99, 0.14, iron(0), 6, 5);
  }
  edge.tube(Array.from({ length: 22 }, (_, i): Point => [Math.cos((i / 22) * Math.PI * 2) * r * 0.9, end - dir * 0.78, Math.sin((i / 22) * Math.PI * 2) * r * 0.9]), 0.05, 5, EMBER, { closed: true });
  return assemble({ metal: body, glow: edge });
}
