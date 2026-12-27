import * as THREE from 'three';

import type { Assets } from '../assets';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { surface } from '../surface';
import { cog } from '../wall-kit';
import { blade, bright, CREAM, DARK, enlist, gable, halo, lantern, logs, pane, type PondKit, pour, ROPE, TAU, WOOD } from './pond-kit';

/**
 * The parts of the old mill: water wheels, cogs, hoists, sacks, the front of the house, windmills and
 * haystacks. X right, Y up, Z towards the player.
 */

/** Cross-section of the house, measured from the way: half width, floor, eaves, ridge. */
export const HOUSE = { half: 14.4, floor: -6.9, eaves: 7.6, ridge: 17 } as const;
/** The gate at both ends. */
const GATE = { half: 11.9, top: 7 } as const;

const PALE = tones('#f0c890', '#e2b47c', '#fad8a4', '#d8a468');
const MOSS = tones('#7fae5a', '#5f9a58');
const IRON = tones('#7c7880', '#b0a8a4', '#5c5862');
const PLASTER = tones('#f2e2c4', '#e8d4b2', '#d8c09c');
const STONE = tones('#a8a4b4', '#8f8ca0', '#bcb6c4');
const TIMBER = tones('#8a5c3e', '#7a4f36', '#9c6c4a');
const FLOUR = new THREE.Color('#fff6e2');
const HAY = tones('#f2cf6a', '#e0b44e', '#ffe08a', '#c89a40');

const rim = (r: number, k: number, n: number, z: number): Point => [Math.cos((k / n) * TAU) * r, Math.sin((k / n) * TAU) * r, z];

/** A water wheel. Its arms are what hits. `rim`: a ring with paddles runs around the way; without it one can fly past the ends of the arms. */
export function waterwheel(kit: PondKit, arms: number, long: number, half: number, rimmed: boolean): THREE.Object3D {
  return kit.thing(`wheel ${arms} ${long} ${half} ${rimmed}`, (rng) => {
    const wood = new Mesher();
    const iron = new Mesher();
    for (let i = 0; i < arms; i++) {
      const a = (i / arms) * TAU;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      const at = (r: number, aside: number, z: number): Point => [cx * r - cy * aside, cy * r + cx * aside, z];
      const w = half - 0.2;
      for (const s of [-1, 1]) wood.beam(at(half * 1.2, s * w, 0), at(rimmed ? long + 0.5 : long, s * w, 0), 0.42, 0.7, PALE[(i + (s > 0 ? 1 : 0)) % 4] as Tone, 0.08, i * 2.1);
      // Boards between the two bars, close together at the end.
      for (let r = half * 2 + 0.7; r < long; r += r < long * 0.6 ? 1.5 : 0.62) wood.beam(at(r, -w, 0), at(r, w, 0), 0.46, 0.34, WOOD[rng.int(0, 3)] as Tone, 0.05, r);
    }
    const n = 18;
    const r = long + 0.4;
    for (let k = 0; rimmed && k < n; k++) {
      for (const z of [-0.95, 0.95]) wood.beam(rim(r, k, n, z), rim(r, k + 1.02, n, z), 0.62, 0.34, WOOD[k % 4] as Tone, 0.06, k);
      const wet = MOSS[k % 2] as Tone;
      const [a, b] = [rim(r - 0.2, k + 0.5, n, 0), rim(r + 1.9, k + 0.62, n, 0)];
      wood.beam(a, b, 0.2, 2.5, k % 3 ? (WOOD[(k + 1) % 4] as Tone) : wet, 0.05, k);
      iron.ball(...rim(r, k, n, 1.16), 0.13, IRON[1] as Tone, 6, 4);
    }
    // The hub: a barrel with iron tyres and a star of brass.
    const h = half * 1.6;
    wood.lathe([0, 0, -1.3], [0, 0, 1], [[0, 0.02], [0, h * 0.86], [0.2, h], [2.4, h], [2.6, h * 0.86], [2.6, 0.02]], 16, (_t, i) => (i < 2 || i > 3 ? (WOOD[3] as Tone) : (WOOD[1] as Tone)));
    for (const z of [-0.95, 0.75]) iron.lathe([0, 0, z], [0, 0, 1], [[0, h * 0.96], [0, h * 1.07], [0.3, h * 1.07], [0.3, h * 0.96]], 16, IRON[0] as Tone);
    iron.lathe([0, 0, 1.28], [0, 0, 1], [[0, h * 0.5], [0.18, h * 0.42], [0.3, 0.02]], 8, IRON[1] as Tone);
    return [[wood, surface('wood')], [iron, bright('metal')]];
  });
}

/** What the wheel rests on: piers on both sides with rollers and a lantern. `low`: height of the water. */
export function wheelFrame(kit: PondKit, long: number, low: number): THREE.Object3D {
  const x = long + 2.9;
  const group = kit.thing(`wheel frame ${long.toFixed(1)} ${low.toFixed(1)}`, () => {
    const wood = new Mesher();
    const stone = new Mesher();
    const light = new Mesher();
    for (const s of [-1, 1]) {
      for (let y = low - 3; y < -1.4; y += 1.15) {
        const w = 1.5 - 0.05 * (y - low);
        stone.beam([s * (x + 0.2) - w, y + 0.56, 0], [s * (x + 0.2) + w, y + 0.56, 0], 1.12, 3.4, STONE[Math.abs(Math.round(y * 3 + s)) % 3] as Tone, 0.16, y);
      }
      wood.beam([s * (x + 0.3), -1.6, -1.1], [s * (x + 0.3), 4.4, -1.1], 0.6, 0.6, TIMBER[0] as Tone, 0.1, s);
      wood.beam([s * (x + 0.3), -1.6, 1.1], [s * (x + 0.3), 4.4, 1.1], 0.6, 0.6, TIMBER[2] as Tone, 0.1, s + 3);
      wood.beam([s * (x + 2.6), -1.6, 0], [s * (x + 0.3), 3.4, 0], 0.46, 0.46, TIMBER[1] as Tone, 0.08, s);
      wood.beam([s * (x + 0.3), 4.3, -1.7], [s * (x + 0.3), 4.3, 1.7], 0.5, 0.5, TIMBER[2] as Tone, 0.08, s);
      // Rollers carry the rim.
      wood.lathe([s * (x - 0.1), 1.4, -1.3], [0, 0, 1], [[0, 0.02], [0, 0.62], [2.6, 0.62], [2.6, 0.02]], 12, WOOD[3] as Tone);
      lantern(wood, light, s * (x + 0.3), 4.0, 1.75, 1.9);
    }
    return [[wood, surface('wood')], [stone, surface('stone')], [light, surface('window')]];
  });
  group.add(halo('#ffb25a', 3, [[-x - 0.3, 3, 2], [x + 0.3, 3, 2]]));
  return group;
}

/** A post that carries the axle of a smaller wheel. */
export function axle(kit: PondKit, low: number): THREE.Object3D {
  return kit.thing(`axle ${low.toFixed(1)}`, () => {
    const wood = new Mesher();
    for (const s of [-1, 1]) wood.beam([s * 1.1, low - 2, -1.7], [s * 0.12, 0.3, -1.5], 0.42, 0.42, TIMBER[0] as Tone, 0.08, s);
    wood.beam([-0.8, low + 1, -1.6], [0.8, low + 1, -1.6], 0.3, 0.3, TIMBER[2] as Tone, 0.06);
    wood.lathe([0, 0, -2], [0, 0, 1], [[0, 0.02], [0, 0.4], [1.6, 0.4], [1.6, 0.02]], 10, DARK[1] as Tone);
    return [[wood, surface('wood')]];
  });
}

/** A wooden cogwheel that faces the player. */
export function woodenCog(kit: PondKit, radius: number, teeth = 14, spokes = 5): THREE.Object3D {
  return kit.thing(`cog ${radius} ${teeth} ${spokes}`, () => {
    const wood = new Mesher();
    const iron = new Mesher();
    cog(wood, radius, teeth, 0.62, PALE[1] as Tone, spokes, 0.16);
    // The hub: a wooden boss with an iron tyre, and the square end of the axle.
    wood.lathe([0, 0, -0.46], [0, 0, 1], [[0, 0.02], [0, radius * 0.25], [0.92, radius * 0.25], [0.98, radius * 0.22], [0.98, 0.02]], 16, WOOD[3] as Tone);
    for (const z of [0.36, -0.46]) iron.lathe([0, 0, z], [0, 0, 1], [[0, radius * 0.24], [0, radius * 0.275], [0.12, radius * 0.275], [0.12, radius * 0.24]], 18, IRON[0] as Tone);
    wood.beam([0, 0, -0.7], [0, 0, 0.7], radius * 0.16, radius * 0.16, TIMBER[1] as Tone, 0.05);
    for (let k = 0; k < teeth; k++) iron.ball(...rim(radius * 0.76, k + 0.5, teeth, 0.33), radius * 0.028 + 0.03, IRON[0] as Tone, 6, 4);
    return [[wood, surface('wood')], [iron, bright('metal')]];
  });
}

// ---------------------------------------------------------------------------------- sacks

/** A sack of flour with its lower end at `p`. */
export function sack(m: Mesher, assets: Assets, p: Point, radius: number, tall: number, turn = 0, light = 1): void {
  if (!assets.has('sack')) return;
  pour(m, assets, 'sack', place.compose(where.set(...p), round.setFromAxisAngle(UP, turn), large.set(radius, tall / 2.4, radius)), light);
}
const UP = new THREE.Vector3(0, 1, 0);
const where = new THREE.Vector3();
const large = new THREE.Vector3();
const round = new THREE.Quaternion();
const place = new THREE.Matrix4();
const shade = new THREE.Color();

/** A tower of sacks, tied together, from `low` to `high`. */
export function sackPile(kit: PondKit, radius: number, low: number, high: number): THREE.Object3D {
  return kit.thing(`sacks ${radius} ${low.toFixed(1)} ${high.toFixed(1)}`, (rng) => {
    const m = new Mesher();
    // Each stands on the neck of the one below.
    const count = Math.max(1, Math.round((high - low) / 2.7));
    const tall = (high - low) / (count - 0.12 * (count - 1));
    for (let i = 0; i < count; i++) sack(m, kit.assets, [rng.range(-0.1, 0.1), low + i * tall * 0.88, rng.range(-0.1, 0.1)], radius * rng.range(0.95, 1), tall, rng.range(-0.5, 0.5), 0.92 + 0.08 * i);
    return [[m, bright('cloth')]];
  });
}

/** A platform with sacks on it, from `left` to `right`, one end of it at a wall; the middle of its height is the origin. */
export function hoist(kit: PondKit, left: number, right: number, half: number): THREE.Object3D {
  return kit.thing(`hoist ${left} ${right} ${half}`, (rng) => {
    const wood = new Mesher();
    const cloth = new Mesher();
    const rope = new Mesher();
    const iron = new Mesher();
    for (const z of [-0.8, 0.8]) wood.beam([left, -half + 0.16, z], [right, -half + 0.16, z], 0.32, 0.3, PALE[0] as Tone, 0.06, z);
    for (let x = left + 0.3; x < right; x += 0.62) wood.beam([x, -half + 0.42, -1.25], [x, -half + 0.42, 1.25 + rng.range(0, 0.12)], 0.58, 0.18, WOOD[rng.int(0, 3)] as Tone, 0.04, x);
    // It hangs in a frame beside the way: a rope in the way would look as if it hurt.
    const side = Math.sign(left + right);
    for (const z of [-1.05, 1.05]) {
      for (const x of [10.9, 12.9]) {
        wood.beam([side * x, -half + 0.3, z], [side * x, half + 2.4, z], 0.34, 0.34, TIMBER[x > 12 ? 0 : 2] as Tone, 0.06, x);
        rope.tube([[side * x, half + 2.3, z], [side * x, 8, z * 0.8], [side * x, 14, z * 0.5]], 0.09, 5, ROPE);
        iron.ball(side * x, half + 2.5, z, 0.2, IRON[1] as Tone, 7, 5);
      }
      wood.beam([side * 10.5, half + 2.3, z], [side * 13.3, half + 2.3, z], 0.34, 0.4, TIMBER[1] as Tone, 0.06, z);
      wood.beam([side * 10.9, half + 2, z], [side * 12.9, -half + 0.6, z], 0.2, 0.2, TIMBER[1] as Tone, 0.04, z);
    }
    const n = Math.max(2, Math.floor((right - left) / 1.75));
    for (let i = 0; i < n; i++) sack(cloth, kit.assets, [left + ((i + 0.5) * (right - left)) / n, -half + 0.5, rng.range(-0.2, 0.2)], 0.8, half * 2 - 0.5, rng.range(-0.6, 0.6));
    return [[wood, surface('wood')], [cloth, bright('cloth')], [rope, bright('cloth')], [iron, bright('metal')]];
  });
}

/** A thick beam across the way. */
export function timber(kit: PondKit, half: number, wide: number): THREE.Object3D {
  return kit.thing(`timber ${half} ${wide}`, () => {
    const wood = new Mesher();
    const iron = new Mesher();
    const light = new Mesher();
    wood.beam([-wide, 0, 0], [wide, 0, 0], half * 1.86, half * 1.7, PALE[3] as Tone, 0.2);
    for (let x = -wide + 2.6; x < wide; x += 4.4) {
      iron.beam([x, -half * 0.97, 0], [x, half * 0.97, 0], 0.42, half * 1.8, IRON[0] as Tone, 0.05);
      for (const y of [-0.55, 0.55]) iron.ball(x, y * half, half * 0.94, 0.12, IRON[1] as Tone, 6, 4);
    }
    // Ropes and a few things that somebody hung there.
    for (const x of [-6.6, 6.6]) lantern(wood, light, x, -half * 0.9, half * 0.9, 1.3);
    return [[wood, surface('wood')], [iron, bright('metal')], [light, surface('window')]];
  });
}

/** A millstone on its edge, its grooved face towards the player. */
export function millstone(kit: PondKit, radius: number): THREE.Object3D {
  return kit.thing(`millstone ${radius}`, () => {
    const stone = new Mesher();
    const iron = new Mesher();
    const [light, dark, edge] = tones('#e6dcd0', '#9c93a4', '#fff6e6');
    const r = radius;
    stone.lathe([0, 0, -0.62], [0, 0, 1], [[0, r * 0.2], [0, r * 0.93], [0.1, r], [1.14, r], [1.24, r * 0.94], [1.24, r * 0.2]], 30, (_t, i) => (i === 3 || i === 4 ? (edge as Tone) : (light as Tone)));
    // Furrows run from the eye to the edge, bent like a whirl.
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU;
      for (const [turn, from] of [[0, 0.3], [0.22, 0.52], [0.44, 0.7]] as const) {
        stone.beam([Math.cos(a + turn) * r * from, Math.sin(a + turn) * r * from, 0.63], [Math.cos(a + 0.5 + turn * 0.4) * r * 0.9, Math.sin(a + 0.5 + turn * 0.4) * r * 0.9, 0.63], 0.12, 0.05, dark as Tone, 0.01);
      }
    }
    iron.lathe([0, 0, -0.5], [0, 0, 1], [[0, r * 0.97], [0, r * 1.015], [0.36, r * 1.015], [0.36, r * 0.97]], 30, IRON[2] as Tone);
    iron.lathe([0, 0, -0.66], [0, 0, 1], [[0, r * 0.12], [0, r * 0.25], [1.38, r * 0.25], [1.38, r * 0.12]], 16, IRON[0] as Tone);
    return [[stone, surface('stone')], [iron, bright('metal')]];
  });
}

/** The wooden track on which millstones roll across the way. `y`: height of its upper side. */
export function track(kit: PondKit, y: number, radius: number): THREE.Object3D {
  return kit.thing(`track ${y.toFixed(1)}`, (rng) => {
    const wood = new Mesher();
    const { half, floor } = HOUSE;
    for (const z of [-0.95, 0.95]) wood.beam([-half, y - 0.2, z], [half, y - 0.2, z], 0.4, 0.34, WOOD[0] as Tone, 0.06, z);
    for (let x = -half + 0.5; x < half; x += 1.1) wood.beam([x, y - 0.5, -1.3], [x, y - 0.5, 1.3], 0.5, 0.2, WOOD[rng.int(0, 3)] as Tone, 0.04, x);
    for (let x = -half + 2; x < half; x += 4) wood.beam([x, floor, 0], [x, y - 0.5, 0], 0.5, 1.6, TIMBER[1] as Tone, 0.06, x);
    // Black openings in the walls: there they come from.
    const hole = new Mesher();
    for (const s of [-1, 1]) {
      const x = s * (half - 0.32);
      const r = radius + 0.5;
      const p = (z: number, h: number): Point => [x, y - 0.6 + h, z];
      const q: [Point, Point, Point, Point] = [p(-r, 0), p(r, 0), p(r, r * 2.1), p(-r, r * 2.1)];
      hole.quad(s > 0 ? [q[1], q[0], q[3], q[2]] : q, NIGHT);
      for (const z of [-r, r]) wood.beam([x - s * 0.1, y - 0.6, z], [x - s * 0.1, y - 0.6 + r * 2.1, z], 0.5, 0.5, PALE[3] as Tone, 0.08);
      wood.beam([x - s * 0.1, y - 0.5 + r * 2.1, -r - 0.4], [x - s * 0.1, y - 0.5 + r * 2.1, r + 0.4], 0.5, 0.5, PALE[3] as Tone, 0.08);
    }
    return [[wood, surface('wood')], [hole, surface('mouth')]];
  });
}
const NIGHT = new THREE.Color('#0c0810');

// ---------------------------------------------------------------------------------- the house

/** The front of the house with its open gate. `open`: with doors, a hoist and lanterns, as one sees it from outside. */
export function front(kit: PondKit, open: boolean): THREE.Object3D {
  const { half, eaves, ridge } = HOUSE;
  const wide = half + 0.8;
  const roofAt = (x: number): number => eaves + 0.5 + (1 - Math.abs(x) / wide) * (ridge - eaves + 0.6);
  const group = kit.thing(`front ${open}`, (rng) => {
    const wall = new Mesher();
    const wood = new Mesher();
    const stone = new Mesher();
    const light = new Mesher();
    const roof = new Mesher();
    const leaf = new Mesher();
    const gateAt = GATE.half;
    const step = 1.02;
    for (let x = -wide; x < wide - 0.01; x += step) {
      const x1 = Math.min(wide, x + step);
      const mid = Math.abs((x + x1) / 2);
      const low = mid > gateAt ? -1.5 : GATE.top;
      const tone = PLASTER[Math.abs(Math.round(x * 1.3)) % 3] as Tone;
      wall.quad([[x, low, 0], [x1, low, 0], [x1, roofAt(x1), 0], [x, roofAt(x), 0]], tone, [0.86, 0.86, 1, 1], [x, 0]);
      if (mid > gateAt) for (let y = -11; y < -1.5; y += 1.2) stone.beam([x, y + 0.6, -0.2], [x1, y + 0.6, -0.2], 1.16, 1.3 + rng.range(0, 0.2), STONE[rng.int(0, 2)] as Tone, 0.12, x + y);
    }
    // The threshold: the brook runs under the house.
    for (let x = -gateAt; x < gateAt; x += 2) stone.beam([x, HOUSE.floor - 0.35, 0.3], [Math.min(gateAt, x + 1.96), HOUSE.floor - 0.35, 0.3], 0.8, 1.6, STONE[Math.abs(Math.round(x)) % 3] as Tone, 0.12, x);
    const post = (a: Point, b: Point, thick: number, k = 0): void => wood.beam(a, b, thick, 0.5, TIMBER[k % 3] as Tone, 0.08, a[0] + k);
    for (const s of [-1, 1]) {
      post([s * (gateAt + 0.1), HOUSE.floor, 0.2], [s * (gateAt + 0.1), GATE.top + 0.4, 0.2], 0.9, 2);
      post([s * (wide - 0.3), -1.5, 0.1], [s * (wide - 0.3), eaves + 0.4, 0.1], 0.6);
      post([s * (gateAt + 0.3), GATE.top - 3.6, 0.35], [s * (gateAt - 3.4), GATE.top + 0.1, 0.35], 0.5, 1);
      // The edges of the roof.
      wood.beam([s * (wide + 0.9), roofAt(wide) - 0.5, 0.5], [0, roofAt(0) + 0.15, 0.5], 0.7, 0.36, PALE[3] as Tone, 0.08, s);
      for (const [x, y] of [[3.6, 9.2], [8.6, 8.4]] as const) post([s * x, GATE.top + 0.5, 0.12], [s * (x + 1.8), Math.min(roofAt(x + 1.8) - 0.3, y + 3.8), 0.12], 0.4, 1);
      for (const x of [2.2, 6.2, 10]) post([s * x, GATE.top + 0.5, 0.12], [s * x, roofAt(x) - 0.2, 0.12], 0.45, 2);
      pane(wood, light, [s * 4.2, 10.4, 0.06], 1.9, 1.9);
      if (open) {
        // The gate stands open.
        const hinge = s * (gateAt + 0.7);
        for (let i = 0; i < 6; i++) {
          const z = 0.7 + i * 0.94;
          wood.beam([hinge + s * i * 0.2, HOUSE.floor + 0.3, z], [hinge + s * i * 0.2, GATE.top - 0.6, z], 0.3, 0.9, WOOD[i % 4] as Tone, 0.05, i);
        }
        for (const y of [HOUSE.floor + 2, 0, GATE.top - 2.2]) wood.beam([hinge - s * 0.2, y, 0.6], [hinge + s * 0.8, y, 5.6], 0.5, 0.2, TIMBER[1] as Tone, 0.05, y);
        lantern(wood, light, s * (gateAt - 0.9), GATE.top - 0.2, 1.1, 2.4);
        // Ivy climbs up beside it.
        for (let i = 0; i < 90; i++) {
          const y = -7 + rng.next() ** 1.2 * 13;
          const x = s * (gateAt + 1.2 + rng.range(-0.3, 2.6) * (1 - (y + 7) / 22));
          blade(leaf, [x, y, 0.4 + rng.range(0, 0.3)], [rng.range(-0.6, 0.6), 0.7], rng.range(0.4, 0.75), MOSS[i % 2] as Tone);
        }
      }
    }
    wood.beam([-gateAt - 0.8, GATE.top + 0.35, 0.3], [gateAt + 0.8, GATE.top + 0.35, 0.3], 1.0, 0.8, PALE[3] as Tone, 0.12);
    post([-9.6, 11.9, 0.1], [9.6, 11.9, 0.1], 0.5, 1);
    pane(wood, light, [0, 14.4, 0.06], 1.6, 1.6);
    if (open) {
      wood.beam([0, ridge - 0.5, -0.5], [0, ridge - 0.5, 4.6], 0.6, 0.6, PALE[3] as Tone, 0.1);
      wood.lathe([-0.2, ridge - 1.3, 4], [1, 0, 0], [[0, 0.02], [0, 0.6], [0.4, 0.6], [0.4, 0.02]], 12, WOOD[2] as Tone);
    }
    return [[wall, surface('plaster')], [wood, surface('wood')], [stone, surface('stone')], [light, surface('window')], [roof, surface('roof')], [leaf, bright('leaf')]];
  });
  if (open) {
    group.add(halo('#ffb25a', 5, [[0.9 - GATE.half, GATE.top - 1.4, 1.6], [GATE.half - 0.9, GATE.top - 1.4, 1.6]]));
    // A sack on the hook swings in the wind.
    const hook = kit.thing('hook', () => {
      const rope = new Mesher();
      const cloth = new Mesher();
      rope.tube([[0, 0, 0], [0, -3.6, 0]], 0.08, 5, ROPE);
      sack(cloth, kit.assets, [0, -5.9, 0], 1.05, 2.5, 0.4);
      return [[rope, bright('cloth')], [cloth, bright('cloth')]];
    });
    hook.position.set(0, ridge - 1.4, 4);
    hook.name = 'hook';
    group.add(hook);
  }
  return group;
}

// ------------------------------------------------------------------------ things in the house and around

/** Heaps of sacks, barrels and shelves for the walls, a mouse with friends, and a field of corn. */
export function stores(assets: Assets): void {
  enlist(assets, 'mill_sacks_a', (rng) => {
    const cloth = new Mesher();
    for (const [x, y, z] of [[-1.3, 0, 0], [0.1, 0, 0.3], [1.5, 0, -0.1], [-0.6, 1.75, -0.1], [0.9, 1.75, 0.1], [0.1, 3.4, 0]] as const) sack(cloth, assets, [x + rng.range(-0.1, 0.1), y, z], 0.84, 2, rng.range(-0.9, 0.9), rng.range(0.85, 1));
    return [[cloth, 'cloth']];
  });
  enlist(assets, 'mill_sacks_b', (rng) => {
    const cloth = new Mesher();
    const wood = new Mesher();
    for (const [x, z] of [[-0.9, 0], [0.8, 0.2]] as const) sack(cloth, assets, [x, 0, z], 0.9, 2.2, rng.range(-0.9, 0.9), rng.range(0.85, 1));
    // One has burst.
    cloth.lathe([2.1, 0, 0.7], [0, 1, 0], [[0, 1.5], [0.25, 1.1], [0.6, 0.5], [0.78, 0.02]], 14, FLOUR);
    for (const s of [-1, 1]) wood.beam([s * 1.9, 0, -0.9], [s * 0.6, 5.6, -0.9], 0.2, 0.2, WOOD[2] as Tone, 0.04);
    for (let i = 0; i < 6; i++) wood.beam([-1.6 + i * 0.2, 0.8 + i * 0.85, -0.9], [1.6 - i * 0.2, 0.8 + i * 0.85, -0.9], 0.16, 0.14, WOOD[1] as Tone, 0.03);
    return [[cloth, 'cloth'], [wood, 'wood']];
  });
  enlist(assets, 'mill_barrels', () => {
    const wood = new Mesher();
    const metal = new Mesher();
    for (const [x, y, z] of [[-1.05, 0, 0], [1.05, 0, 0.1], [0, 2.3, 0]] as const) {
      wood.lathe([x, y, z], [0, 1, 0], [[0, 0.02], [0, 0.78], [0.5, 0.95], [1.12, 1.02], [1.75, 0.95], [2.25, 0.78], [2.15, 0.72], [2.15, 0.02]], 16, (_t, i) => WOOD[i % 2 ? 1 : 3] as Tone);
      for (const [h, r] of [[0.3, 0.9], [0.8, 1.02], [1.45, 1.02], [1.95, 0.9]] as const) metal.lathe([x, y + h - 0.08, z], [0, 1, 0], [[0, r - 0.05], [0, r + 0.03], [0.16, r + 0.03], [0.16, r - 0.05]], 16, IRON[0] as Tone);
    }
    return [[wood, 'wood'], [metal, 'metal']];
  });
  enlist(assets, 'mill_mice', (rng) => {
    // Three mice in a row who watch everything.
    const skin = new Mesher();
    const [grey, pink, dark] = tones('#a898a8', '#f0a8a8', '#16101a');
    for (const x of [-0.75, 0, 0.72]) {
      const k = rng.range(0.85, 1.15);
      const tone = (grey as Tone).clone().multiplyScalar(rng.range(0.9, 1.2));
      skin.ball(x, 0.34 * k, -0.08, [0.27 * k, 0.34 * k, 0.3 * k], tone, 10, 7);
      skin.ball(x, 0.72 * k, 0.1, [0.2 * k, 0.19 * k, 0.22 * k], tone, 10, 7);
      skin.ball(x, 0.68 * k, 0.32 * k, 0.05 * k, pink as Tone, 6, 4);
      for (const s of [-1, 1]) {
        skin.ball(x + s * 0.16 * k, 0.92 * k, 0.04, [0.13 * k, 0.14 * k, 0.04], pink as Tone, 8, 5);
        skin.ball(x + s * 0.09 * k, 0.76 * k, 0.27 * k, 0.04 * k, dark as Tone, 6, 4);
      }
      skin.tube([[x, 0.12, -0.3], [x + 0.2, 0.08, -0.5], [x + 0.3, -0.5, -0.42], [x + 0.2, -0.8, -0.4]], (t) => 0.035 - 0.02 * t, 4, pink as Tone);
    }
    return [[skin, 'skin']];
  });
  enlist(assets, 'mill_hay', (rng) => {
    const hay = new Mesher();
    stack(hay, rng, 1.9, 0, 3.6, 70);
    return [[hay, 'petal']];
  });
  enlist(assets, 'mill_corn', (rng) => {
    const leaf = new Mesher();
    for (let i = 0; i < 26; i++) {
      const [x, z] = [rng.range(-1.7, 1.7), rng.range(-1.7, 1.7)];
      const high = rng.range(1.3, 1.9);
      const lean = rng.range(-0.3, 0.3);
      leaf.tube([[x, -0.2, z], [x + lean * 0.4, high * 0.6, z], [x + lean, high, z]], 0.03, 3, HAY[1] as Tone, { caps: false });
      leaf.ball(x + lean * 1.1, high + 0.2, z, [0.08, 0.26, 0.08], HAY[2] as Tone, 5, 4);
    }
    // Light shines through the ears.
    return [[leaf, 'petal']];
  });
}

/** Hay on a pole: straw hangs down all around. */
function stack(m: Mesher, rng: { range(a: number, b: number): number; next(): number }, radius: number, low: number, high: number, straws: number): void {
  const tall = high - low;
  m.lathe(
    [0, low, 0], [0, 1, 0],
    [[0, 0.02], [0, 0.84], [0.12, 0.95], [0.4, 1], [0.7, 0.97], [0.84, 0.86], [0.93, 0.62], [0.985, 0.3], [1, 0.02]].map(([h, r]) => [(h as number) * tall, (r as number) * radius] as const),
    18, (t, i) => shade.copy(HAY[i % 2] as Tone).multiplyScalar(0.72 + 0.38 * t), (t, a) => 1 + 0.03 * Math.sin(a * 5 + t * 8) + 0.02 * Math.sin(a * 11 - t * 14),
  );
  for (let i = 0; i < straws; i++) {
    const a = rng.range(0, TAU);
    const t = rng.range(0.08, 0.93);
    const r = radius * (t > 0.8 ? 0.94 - (t - 0.8) * 2.2 : 0.99);
    const [cx, cz] = [Math.cos(a), Math.sin(a)];
    const y = low + tall * t;
    const long = rng.range(0.5, 1.1);
    m.tube([[cx * r, y, cz * r], [cx * (r + 0.1), y - long * 0.6, cz * (r + 0.1)], [cx * (r + 0.07), y - long, cz * (r + 0.07)]], 0.045, 3, HAY[i % 4] as Tone, { caps: false });
  }
  m.beam([0, high - 0.3, 0], [0.06, high + 0.7, 0], 0.16, 0.16, WOOD[0] as Tone, 0.03);
}

export function haystack(kit: PondKit, radius: number, low: number, high: number): THREE.Object3D {
  return kit.thing(`hay ${radius} ${low.toFixed(1)} ${high.toFixed(1)}`, (rng) => {
    const m = new Mesher();
    stack(m, rng, radius, low, high - 0.2, 120);
    return [[m, bright('cloth')]];
  });
}

/** The tower of a windmill. The sails turn in front of it at height `hub`. */
export function windmillTower(kit: PondKit, radius: number, low: number, hub: number): THREE.Object3D {
  const group = kit.thing(`windmill ${radius} ${low.toFixed(1)} ${hub}`, () => tower(radius, low, hub));
  const glow = halo('#ffb25a', 3.4);
  glow.position.set(0, low + 4.2, radius * 1.3);
  group.add(glow);
  return group;
}

/** The same as a model for the hills far away, with its foot at the origin; its sails are drawn apart. */
export function farMill(assets: Assets): string {
  enlist(assets, 'mill_tower', () => tower(3, 0, 12).map(([m], i) => [m, ['plaster', 'wood', 'roof', 'window'][i] as string] as const));
  return 'mill_tower';
}

function tower(radius: number, low: number, hub: number): readonly (readonly [Mesher, THREE.Material])[] {
  const wall = new Mesher();
  const wood = new Mesher();
  const roof = new Mesher();
  const light = new Mesher();
  const top = hub - 1.9;
  const wide = radius * 1.32;
  const at = (y: number): number => wide + (radius * 0.86 - wide) * Math.min(1, (y - low) / (top - low));
  const rows = 7;
  wall.lathe([0, low - 2, 0], [0, 1, 0], [[0, wide * 1.05], [2, wide], ...Array.from({ length: rows }, (_, i) => [2 + ((i + 1) * (top - low)) / rows, at(low + ((i + 1) * (top - low)) / rows)] as const)], 16, (t, i) => (i < 2 ? (STONE[1] as Tone) : shade.copy(PLASTER[i % 2] as Tone).multiplyScalar(0.84 + 0.2 * t)));
  // A gallery, and the cap that turns with the wind.
  const g = low + (top - low) * 0.42;
  wood.lathe([0, g, 0], [0, 1, 0], [[0, at(g)], [0, at(g) + 0.95], [0.22, at(g) + 0.95], [0.22, at(g)]], 16, WOOD[2] as Tone);
  for (let k = 0; k < 16; k++) {
    const r = at(g) + 0.85;
    const [a, b] = [(k / 16) * TAU, ((k + 1) / 16) * TAU];
    wood.beam([Math.cos(a) * r, g, Math.sin(a) * r], [Math.cos(a) * r, g + 1, Math.sin(a) * r], 0.14, 0.14, WOOD[0] as Tone, 0.03);
    wood.beam([Math.cos(a) * r, g + 1, Math.sin(a) * r], [Math.cos(b) * r, g + 1, Math.sin(b) * r], 0.14, 0.14, WOOD[2] as Tone, 0.03);
  }
  roof.lathe([0, top - 0.1, 0], [0, 1, 0], [[0, radius * 0.98], [0.3, radius * 1.04], [2.2, radius * 0.98], [3.5, radius * 0.84], [4.5, radius * 0.55], [5, radius * 0.24], [5.2, 0.02]], 16, (t) => shade.set('#b8604a').multiplyScalar(0.8 + 0.4 * t));
  wood.lathe([0, hub, radius * 0.4], [0, 0, 1], [[0, 0.02], [0, 0.5], [radius * 0.9 + 1.2, 0.42], [radius * 0.9 + 1.2, 0.02]], 10, WOOD[3] as Tone);
  for (const [y, z] of [[low + 1.6, 1], [low + (top - low) * 0.66, 1]] as const) pane(wood, light, [0, y + 0.2, at(y) * 0.985 * z], 1.0, 1.3);
  wood.board(-0.7, 0.7, [low - 0.2, low - 0.2], [low + 2.2, low + 2.2], at(low + 1) + 0.12, 0.2, TIMBER[1] as Tone);
  return [[wall, surface('plaster')], [wood, surface('wood')], [roof, surface('roof')], [light, surface('window')]];
}

/** Four sails for the windmills far away: one mesh, 10 units long. */
export function farSails(kit: PondKit): THREE.Object3D {
  return kit.thing('far sails', () => {
    const cloth = new Mesher();
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      const [cx, cy] = [Math.cos(a), Math.sin(a)];
      const at = (r: number, s: number, z: number): Point => [cx * r - cy * s, cy * r + cx * s, z];
      cloth.beam(at(0, 0, 0), at(10, 0, 0), 0.4, 0.3, WOOD[0] as Tone, 0.05);
      const p: [Point, Point, Point, Point] = [at(2, 0.1, 0.1), at(9.8, 0.1, 0.1), at(9.8, 1.9, -0.2), at(2, 1.9, -0.2)];
      cloth.quad(p, CREAM, 1);
      cloth.quad([p[1], p[0], p[3], p[2]], CREAM, 0.7);
    }
    return [[cloth, bright('cloth')]];
  });
}

/** The house of the miller and a barn, for the banks and the yard. Fronts along +Z. */
export function farm(assets: Assets): readonly string[] {
  enlist(assets, 'mill_barn', (rng) => {
    const wood = new Mesher();
    const roof = new Mesher();
    const light = new Mesher();
    const stone = new Mesher();
    const [w, l, eaves, ridge] = [5.4, 7.2, 5.4, 11];
    for (const [a, b] of [[[-w, l], [w, l]], [[-w, -l], [w, -l]], [[-w, -l], [-w, l]], [[w, -l], [w, l]]] as const) {
      logs(wood, a, b, 0.9, eaves, TIMBER, 0.62);
      stone.beam([a[0], 0.2, a[1]], [b[0], 0.2, b[1]], 1.8, 1.0, STONE[0] as Tone, 0.16);
    }
    for (const z of [-l, l]) for (let y = eaves + 0.3; y < ridge - 0.4; y += 0.6) {
      const half = w * (1 - (y - eaves) / (ridge - eaves));
      wood.beam([-half, y, z], [half, y, z], 0.6, 0.3, TIMBER[rng.int(0, 2)] as Tone, 0.08, y);
    }
    gable(roof, w * 2, l * 2, eaves, ridge, new THREE.Color('#a8624c'), 1);
    wood.board(-1.9, 1.9, [0.9, 0.9], [4.9, 4.9], l + 0.5, 0.2, WOOD[1] as Tone);
    pane(wood, light, [0, 7.6, l + 0.24], 1.3, 1.3);
    for (const x of [-3.7, 3.7]) pane(wood, light, [x, 3.2, l + 0.34], 1.2, 1.2);
    for (const z of [-3.4, 0.4, 4]) for (const s of [-1, 1]) pane(wood, light, [s * (w + 0.34), 3.2, z], 1.3, 1.2, s as 1 | -1, true);
    lantern(wood, light, 2.6, 5.2, l + 0.9, 1.9);
    return [[wood, 'wood'], [roof, 'roof'], [light, 'window'], [stone, 'stone']];
  });
  return ['mill_barn'];
}

export { MOSS, PALE, PLASTER, STONE, TIMBER };
