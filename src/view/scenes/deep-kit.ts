import * as THREE from 'three';

import { lightShaft } from '../air';
import type { Assets } from '../assets';
import { filmMaterial } from '../film';
import { gearMaterial } from '../gear';
import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { materialName, surface } from '../surface';
import { bright, CREAM, DARK, enlist, halo, hull, lantern, type PondKit, ROPE, TAU, WOOD } from './pond-kit';

/** Things of the deep: carp, anchors, masts and planks of a wreck, a lighthouse, a rubber duck, and light in the water. */

const RUST = tones('#c88a68', '#e0b090', '#8f6a60');
const SAIL = tones('#d8c4a4', '#b0665a');
const WEED = tones('#5fb088', '#3f8f74', '#8fc890');
const GREY = tones('#a89a8c', '#8f8478', '#bcae9c');
const tint = new THREE.Color();

const circle = (count: number, r: number, place: (cos: number, sin: number, i: number) => Point): Point[] =>
  Array.from({ length: count }, (_, i) => place(Math.cos((i / count) * TAU) * r, Math.sin((i / count) * TAU) * r, i));

/** A fat carp that looks along +Z. Its fin `carp_tail` can be turned. */
export function carp(kit: PondKit, radius: number): THREE.Object3D {
  const group = new THREE.Group();
  const fish = kit.prop('carp', radius * 1.16);
  fish.rotation.y = -Math.PI / 2;
  group.add(fish);
  return group;
}
/** An anchor on its chain; an old net with glass floats hangs around the chain, as thick as what hits. `bottom`: its lower end. */
export function anchorOnChain(kit: PondKit, radius: number, bottom: number): THREE.Object3D {
  const group = kit.thing(`anchor ${radius} ${bottom}`, (rng) => {
    const iron = new Mesher();
    const net = new Mesher();
    const glass = new Mesher();
    const [red, pale] = RUST as [Tone, Tone];
    const r = radius;
    const low = bottom + 0.3;
    iron.tube([[0, low, 0], [0, low + 1.8 * r, 0], [0, low + 3 * r, 0]], 0.26 * r, 8, pale);
    const arc = Array.from({ length: 13 }, (_, i): Point => {
      const a = ((i / 12) * 2 - 1) * 1.15;
      return [Math.sin(a) * r * 1.02, low + r * 1.02 * (1 - Math.cos(a)), 0];
    });
    iron.tube(arc, (t) => r * (0.28 - 0.08 * Math.abs(t * 2 - 1)), 8, red);
    for (const s of [-1, 1]) iron.crystal([s * r * 0.78, low + r * 0.42, 0], [s * 0.35, 1, 0], r * 0.85, r * 0.3, 4, red, pale, 0.78);
    iron.beam([-r * 0.95, low + 2.5 * r, 0], [r * 0.95, low + 2.5 * r, 0], 0.3 * r, 0.3 * r, DARK[2] as Tone, 0.08);
    iron.tube(circle(12, 0.36 * r, (x, y): Point => [x, low + 3.3 * r + y, 0]), 0.11 * r, 6, pale, { closed: true });
    for (let i = 0; i < 15; i++) {
      const y = low + 3.9 * r + i * 0.82 * r;
      iron.tube(circle(9, 1, (cos, sin): Point => (i % 2 ? [cos * 0.26 * r, y + sin * 0.5 * r, 0] : [0, y + sin * 0.5 * r, cos * 0.26 * r])), 0.09 * r, 5, i % 2 ? pale : red, { closed: true });
    }
    const top = low + 15 * r;
    const wide = (y: number): number => r * (0.82 + 0.12 * Math.sin(y * 1.3)) * Math.min(1, (y - low - 2.7 * r) / (1.2 * r) + 0.55);
    for (let k = 0; k < 9; k++) {
      net.tube(Array.from({ length: 13 }, (_, i): Point => {
        const y = low + 2.8 * r + ((top - low - 2.8 * r) * i) / 12;
        const a = (k / 9) * TAU + (i % 2) * 0.35;
        return [Math.cos(a) * wide(y), y, Math.sin(a) * wide(y)];
      }), 0.06, 4, ROPE);
    }
    for (let y = low + 2.9 * r; y < top; y += 0.9) net.tube(circle(14, wide(y), (x, z, k): Point => [x, y + 0.12 * Math.sin(k * 2.2), z]), 0.055, 4, ROPE, { closed: true });
    for (let i = 0; i < 9; i++) {
      const y = low + 3.2 * r + i * 1.25;
      const [a, w] = [i * 2.4, wide(y)];
      glass.ball(Math.cos(a) * w * 1.02, y, Math.sin(a) * w * 1.02, 0.27, new THREE.Color(i % 2 ? '#8fffe0' : '#ffd890'), 9, 7);
      const [cx, cz] = [Math.cos(a + 1) * w, Math.sin(a + 1) * w];
      net.tube([[cx, y, cz], [cx * 1.05, y - 0.8, cz * 1.05], [cx, y - rng.range(1.2, 1.9), cz]], (t) => 0.13 - 0.1 * t, 4, WEED[i % 3] as Tone);
    }
    return [[iron, bright('metal')], [net, bright('cloth')], [glass, surface('glow', 'float')]];
  });
  (surface('glow', 'float').uniforms.uTint as THREE.IUniform<THREE.Color>).value.setScalar(0.5);
  const light = halo('#8fd8ff', radius * 2);
  light.position.y = bottom + radius;
  group.add(light);
  return group;
}

/** A mast of the wreck with ropes and what is left of its sail. */
export function wreckMast(kit: PondKit, radius: number, top: number, water: number): THREE.Object3D {
  const group = kit.thing(`wreck mast ${radius} ${top} ${water.toFixed(1)}`, (rng) => {
    const wood = new Mesher();
    const cloth = new Mesher();
    const light = new Mesher();
    const r = radius;
    wood.tube([[0, water - 2, 0], [0.05, (water + top) / 2, 0], [0, top + 1.4, 0]], (t) => r * (0.74 - 0.2 * t), 12, (t) => tint.copy(GREY[1] as Tone).lerp(GREY[2] as Tone, t), { bump: (t, a) => 1 + 0.05 * Math.sin(a * 6 + t * 20) });
    // Two cross-trees, broken off.
    for (const [y, long, lean] of [[top - 1.6, 3.4, 0.5], [top + 0.4, 2.4, -0.4]] as const) wood.beam([-long, y - lean, 0.2], [long * 0.8, y + lean, -0.1], 0.42, 0.42, GREY[0] as Tone, 0.08, y);
    for (let y = water + 1.2; y < top; y += 3.6) {
      wood.lathe([0, y, 0], [0, 1, 0], [[0, r * 0.7], [0.05, r * 0.97], [0.24, r * 0.99], [0.28, r * 0.9], [0.32, r * 0.99], [0.52, r * 0.97], [0.56, r * 0.7]], 14, ROPE);
      wood.tube([[r * 0.9, y + 0.3, 0.2], [r * 1.05, y - 0.6, 0.35], [r * 0.95, y - 1.7, 0.3]], (t) => 0.1 - 0.06 * t, 5, ROPE);
    }
    // The torn sail is wound around it: faded stripes, many folds, and rags all along its lower edge.
    for (const [from, tall, turn] of [[-1.9, 3.1, 0], [2.6, 2.6, 2.1]] as const) {
      const fold = (t: number, a: number): number => 1 + 0.055 * Math.sin(a * 8 + t * 7 + turn) + 0.04 * Math.sin(a * 3 - t * 9);
      const rows = 12;
      cloth.lathe([0, from, 0], [0, 1, 0], Array.from({ length: rows + 1 }, (_, i) => [(i / rows) * tall, r * (0.94 - 0.13 * Math.abs(Math.sin((i / rows) * Math.PI * 2.5 + turn)) - 0.3 * Math.max(0, i / rows - 0.9) * 3)] as const), 24, (t, i) => tint.copy(SAIL[Math.floor(i / 3) % 2] as Tone).multiplyScalar(0.72 + 0.3 * t), fold);
      const count = 15;
      for (let i = 0; i < count; i++) {
        const [a0, a1] = [(i / count) * TAU, ((i + 0.92) / count) * TAU];
        const w = r * 0.93;
        const y = from + 0.25;
        const long = rng.range(0.5, 1.7);
        const mid = (a0 + a1) / 2 + rng.range(-0.08, 0.08);
        const p: [Point, Point, Point, Point] = [[Math.cos(mid - 0.05) * w * 1.04, y - long, Math.sin(mid - 0.05) * w * 1.04], [Math.cos(mid + 0.05) * w * 1.04, y - long, Math.sin(mid + 0.05) * w * 1.04], [Math.cos(a1) * w, y, Math.sin(a1) * w], [Math.cos(a0) * w, y, Math.sin(a0) * w]];
        cloth.quad(p, SAIL[i % 4 === 0 ? 1 : 0] as Tone, [0.5, 0.5, 0.72, 0.72]);
      }
    }
    lantern(wood, light, 0, 2.3, r, 1.8);
    return [[wood, surface('wood')], [cloth, bright('cloth')], [light, surface('window')]];
  });
  const glow = halo('#7fe8d0', 3.2);
  glow.position.set(0, 1.5, radius + 0.3);
  group.add(glow);
  return group;
}
/** A thick rope across the way with little flags and lights. */
export function hawser(kit: PondKit, radius: number, wide: number): THREE.Object3D {
  return kit.thing(`hawser ${radius} ${wide}`, () => {
    const rope = new Mesher();
    const flags = new Mesher();
    const glow = new Mesher();
    const count = 34;
    for (const phase of [0, TAU / 3, (TAU * 2) / 3]) {
      rope.tube(Array.from({ length: count * 2 + 1 }, (_, i): Point => {
        const x = -wide + (i / count) * wide;
        return [x, Math.sin(x * 1.5 + phase) * radius * 0.4, Math.cos(x * 1.5 + phase) * radius * 0.4];
      }), radius * 0.44, 7, phase === 0 ? CREAM : ROPE);
    }
    const colors = tones('#ff6a5a', '#ffd05a', '#5fd0ff', '#8fe88a');
    const [y0, y1, z] = [-radius * 0.3, -radius * 1.25, radius * 0.78];
    for (let i = 0; i < count; i++) {
      const x = -wide + ((i + 0.5) / count) * wide * 2;
      const p: [Point, Point, Point, Point] = [[x - 0.42, y0, z], [x - 0.02, y1, z], [x + 0.02, y1, z], [x + 0.42, y0, z]];
      flags.quad(p, colors[i % 4] as Tone, 1);
      flags.quad([p[3], p[2], p[1], p[0]], colors[i % 4] as Tone, 0.7);
      if (i % 3 === 0) glow.ball(x + 0.45, 0, radius * 0.8, 0.16, new THREE.Color('#ffd890'), 7, 5);
    }
    return [[rope, bright('cloth')], [flags, bright('cloth')], [glow, surface('glow')]];
  });
}

/** A little lighthouse, 24 high, with the children `beam` and `flare`. */
function lighthouse(kit: PondKit): THREE.Object3D {
  const group = kit.thing('lighthouse', () => {
    const wall = new Mesher();
    const metal = new Mesher();
    const light = new Mesher();
    const [red, white] = tones('#d8483c', '#fff2e0') as [Tone, Tone];
    const rows = 7;
    const tall = 18;
    // Every ring twice, for crisp stripes.
    wall.lathe([0, -3, 0], [0, 1, 0], Array.from({ length: rows * 2 }, (_, k) => {
      const t = Math.ceil(k / 2) / rows;
      return [t * (tall + 3), 3.4 - 1.5 * t ** 0.8] as const;
    }), 22, (t, k) => tint.copy(Math.floor(k / 2) % 2 ? red : white).multiplyScalar(0.82 + 0.2 * t));
    metal.lathe([0, tall, 0], [0, 1, 0], [[-0.5, 1.8], [0, 3], [0.35, 3], [0.36, 0.1]], 22, DARK[1] as Tone);
    for (let i = 0; i < 14; i++) {
      const [a, b] = [(i / 14) * TAU, ((i + 1) / 14) * TAU];
      metal.beam([Math.cos(a) * 2.8, tall + 0.3, Math.sin(a) * 2.8], [Math.cos(a) * 2.8, tall + 1.5, Math.sin(a) * 2.8], 0.12, 0.12, white, 0.03);
      metal.beam([Math.cos(a) * 2.8, tall + 1.5, Math.sin(a) * 2.8], [Math.cos(b) * 2.8, tall + 1.5, Math.sin(b) * 2.8], 0.14, 0.14, white, 0.03);
    }
    light.lathe([0, tall + 0.35, 0], [0, 1, 0], [[0, 1.3], [2.6, 1.3]], 12, new THREE.Color('#ffe2a0'));
    for (let i = 0; i < 6; i++) metal.beam([Math.cos((i / 6) * TAU) * 1.38, tall + 0.3, Math.sin((i / 6) * TAU) * 1.38], [Math.cos((i / 6) * TAU) * 1.38, tall + 3, Math.sin((i / 6) * TAU) * 1.38], 0.16, 0.16, DARK[1] as Tone, 0.03);
    wall.lathe([0, tall + 2.9, 0], [0, 1, 0], [[0, 0.1], [0, 1.9], [0.5, 1.75], [1.4, 1.1], [2.1, 0.3], [2.3, 0.22], [2.6, 0.02]], 18, red);
    for (const [y, a] of [[3.6, 0.3], [9, -0.5], [13.6, 0.4]] as const) {
      const r = 3.42 - 1.5 * ((y + 3) / (tall + 3)) ** 0.8;
      const [c, s] = [Math.sin(a), Math.cos(a)];
      light.quad([[c * r - s * 0.45, y - 0.7, s * r + c * 0.45], [c * r + s * 0.45, y - 0.7, s * r - c * 0.45], [c * r + s * 0.42, y + 0.7, s * r - c * 0.42], [c * r - s * 0.42, y + 0.7, s * r + c * 0.42]], new THREE.Color('#ffc874'), 0.8);
    }
    return [[wall, bright('skin')], [metal, bright('metal')], [light, surface('window')]];
  });
  const beam = new THREE.Group();
  beam.name = 'beam';
  beam.position.y = 19.6;
  for (const side of [-1, 1]) {
    const shaft = lightShaft('#ffe6b0', 0.7, 9, 120, 1.5);
    shaft.rotation.z = (side * Math.PI) / 2;
    shaft.frustumCulled = false;
    beam.add(shaft);
  }
  const flare = halo('#ffdf9a', 9);
  flare.name = 'flare';
  flare.position.y = 19.6;
  group.add(beam, flare);
  return group;
}
/** A lighthouse that turns its two beams; it flashes when one of them points at the eye. */
export class Beacon {
  readonly node: THREE.Object3D;
  private readonly beam: THREE.Object3D;
  private readonly flare: THREE.Object3D;

  constructor(
    kit: PondKit,
    readonly s: number,
  ) {
    this.node = lighthouse(kit);
    this.beam = this.node.getObjectByName('beam') as THREE.Object3D;
    this.flare = this.node.getObjectByName('flare') as THREE.Object3D;
  }

  update(s: number, t: number, camera: THREE.Camera): void {
    const { node, beam, flare } = this;
    node.visible = this.s > s - 70 && this.s < s + 430;
    if (!node.visible) return;
    beam.rotation.y = t * 0.55;
    const angle = Math.atan2(camera.position.z - node.position.z, camera.position.x - node.position.x) + node.rotation.y + beam.rotation.y;
    flare.scale.setScalar(0.7 + 1.5 * Math.abs(Math.cos(angle)) ** 40);
  }
}

/** Large pieces of the wreck for both sides of the way. */
export function wreckage(assets: Assets): void {
  const planks = tones('#8f7a68', '#7a6658', '#a08c78');
  const sea = new THREE.Color('#7fffd8');
  enlist(assets, 'deep_hull', (rng) => {
    const wood = new Mesher();
    const light = new Mesher();
    hull(wood, 46, 17, 12, planks, { columns: 26, lift: 7, sheer: 0.5, missing: (u, v, side) => (side > 0 && u > 0.52 && u < 0.66 && v > 0.25 && v < 0.85) || (side < 0 && u > 0.3 && u < 0.42 && v > 0.4) || rng.chance(0.06) });
    // Ribs show through the holes; on deck a cabin with a light that nobody lit.
    for (let z = -18; z < 19; z += 3.4) for (const s of [-1, 1]) wood.tube([[0, -4.6, z], [s * 6, -2.4, z], [s * 7.7, 3, z], [s * 7.9, 8.4, z]], 0.42, 6, DARK[1] as Tone);
    for (let i = 0; i < 28; i++) wood.beam([-7.4, 5.8, i * 1.1 - 17], [7.4, 5.8, i * 1.1 - 17], 1, 0.3, planks[i % 3] as Tone, 0.06, i);
    for (const [x, z] of [[-4.6, 10], [4.6, 10], [-4.6, 17], [4.6, 17]] as const) wood.beam([x, 5.8, z], [x, 11.6, z], 0.6, 0.6, DARK[0] as Tone);
    for (let i = 0; i < 7; i++) {
      const y = 6.2 + i * 0.78;
      for (const z of [10, 17]) wood.beam([-4.7, y, z], [4.7, y, z], 0.72, 0.24, planks[i % 3] as Tone, 0.05, y);
      for (const x of [-4.7, 4.7]) wood.beam([x, y, 10], [x, y, 17], 0.72, 0.24, planks[(i + 1) % 3] as Tone, 0.05, y);
    }
    wood.beam([-5.2, 11.9, 13.5], [5.2, 11.9, 13.5], 0.5, 8.4, DARK[2] as Tone, 0.1);
    for (const x of [-2.4, 2.4]) light.quad([[x + 0.8, 8.2, 9.8], [x - 0.8, 8.2, 9.8], [x - 0.8, 9.8, 9.8], [x + 0.8, 9.8, 9.8]], sea, 0.7);
    for (const s of [-1, 1]) {
      const [a, b] = s > 0 ? [14.6, 12.8] : [12.8, 14.6];
      light.quad([[s * 5, 8.2, a], [s * 5, 8.2, b], [s * 5, 9.8, b], [s * 5, 9.8, a]], sea, 0.7);
    }
    // The bowsprit and a broken mast.
    wood.tube([[0, 7.5, -20], [0, 9.2, -25.5], [0, 11, -31]], (t) => 0.55 - 0.25 * t, 8, GREY[0] as Tone);
    wood.tube([[0, 5, -4], [0.6, 14, -4.2], [1.4, 21, -4.8]], (t) => 0.8 - 0.2 * t, 9, GREY[2] as Tone);
    wood.tube([[1.4, 20.6, -4.8], [6, 17, -3], [11, 9, -2]], (t) => 0.55 - 0.2 * t, 8, GREY[0] as Tone);
    return [[wood, 'wood'], [light, 'window']];
  });
  enlist(assets, 'deep_rib', () => {
    // A pair of ribs of the ship: the way leads through between them.
    const wood = new Mesher();
    for (const s of [-1, 1]) {
      wood.tube([[s * 7, -11, 0], [s * 14.5, -5.5, 0], [s * 15.6, 1, 0], [s * 13.6, 7.6, 0], [s * 10.4, 10.8, 0]], (t) => 0.95 - 0.42 * t, 9, (t) => tint.copy(GREY[1] as Tone).lerp(GREY[2] as Tone, t), { bump: (t, a) => 1 + 0.06 * Math.sin(a * 5 + t * 12) });
      wood.tube([[s * 14.9, -2, 0.7], [s * 15, -3.6, 0.9], [s * 14.6, -5.4, 0.8]], (t) => 0.22 - 0.16 * t, 5, WEED[0] as Tone);
      wood.beam([s * 15.3, -4.2, -4.6], [s * 15.3, -4.2, 4.6], 1.1, 0.3, planks[0] as Tone, 0.08);
      wood.beam([s * 15.9, -2.2, -4.6], [s * 15.9, -2.2, 2.6], 1.1, 0.3, planks[2] as Tone, 0.08);
    }
    return [[wood, 'wood']];
  });
  enlist(assets, 'deep_chest', () => {
    const wood = new Mesher();
    const gold = new Mesher();
    wood.beam([-1.3, 0.2, 0], [1.3, 0.2, 0], 1.3, 1.6, WOOD[1] as Tone, 0.1);
    wood.lathe([-1.3, 0.85, 0], [1, 0, 0], [[0, 0.02], [0, 0.8], [2.6, 0.8], [2.6, 0.02]], 14, WOOD[3] as Tone);
    for (const x of [-1.1, 0, 1.1]) gold.beam([x, -0.5, 0], [x, 0.92, 0], 0.22, 1.7, new THREE.Color('#ffd890'), 0.04);
    return [[wood, 'wood'], [gold, 'gold']];
  });
}

/** The captain in his swimming ring: a rubber duck with a very satisfied face. */
export function duck(kit: PondKit): THREE.Object3D {
  const group = kit.thing('duck', () => {
    const skin = new Mesher();
    const [yellow, orange, white, ink] = tones('#ffd23a', '#ff8a2a', '#ffffff', '#140c18') as [Tone, Tone, Tone, Tone];
    skin.tube(circle(26, 1.7, (x, z): Point => [x, 0.15, z]), 0.72, 12, yellow, { closed: true });
    skin.tube([[0, 0.3, 1.9], [0, 1.3, 2.3], [0, 1.9, 2.3]], (t) => 0.55 - 0.1 * t, 10, yellow);
    skin.ball(0, 2.3, 2.45, [0.78, 0.74, 0.8], yellow, 14, 10);
    skin.ball(0, 2.14, 3.25, [0.42, 0.13, 0.4], orange, 10, 6);
    skin.ball(0, 2, 3.16, [0.36, 0.1, 0.32], orange, 10, 6);
    for (const s of [-1, 1]) {
      skin.ball(s * 0.36, 2.52, 3, 0.19, white, 9, 7);
      skin.ball(s * 0.37, 2.52, 3.13, 0.1, ink, 8, 5);
    }
    skin.crystal([0, 0.5, -2.1], [0, 0.8, -1], 1.1, 0.4, 5, yellow, yellow);
    return [[skin, gearMaterial('skin', 'actor')]];
  });
  if (kit.assets.has('splouch')) {
    const captain = kit.assets.clone('splouch');
    captain.traverse((node) => {
      // His own ring is the duck now.
      if (node.name === 'splouch_ring') node.visible = false;
      if (!(node instanceof THREE.Mesh)) return;
      const name = materialName(node.material as THREE.Material);
      node.material = name === 'film' ? filmMaterial() : gearMaterial(name, 'actor');
      node.frustumCulled = false;
    });
    captain.position.set(0, 1.7, 0);
    captain.scale.setScalar(1.5);
    group.add(captain);
  }
  return group;
}

// ------------------------------------------------------------------------- light in the water

/** Glowing swirls on the water. The attribute `aGlow` says how much; it lights up where the hero flies low. */
export function planktonMaterial(gentle: boolean): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uSurge: { value: 0 }, uGentle: { value: gentle ? 0.6 : 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute float aGlow; varying vec3 vW; varying float vG;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vG = aGlow; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying float vG;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_HAZE}
      uniform float uSurge, uGentle;
      void main() {
        vec2 p = vW.xz;
        vec2 bend = vec2(texture2D(uNoise, p * 0.006 + uTime * 0.004).r, texture2D(uNoise, p * 0.006 - uTime * 0.003 + 0.4).r) - 0.5;
        float a = texture2D(uNoise, p * 0.012 + bend * 0.5 + uTime * 0.006).r;
        float b = texture2D(uNoise, p * 0.045 + bend * 0.8 - uTime * 0.012).g;
        float veil = smoothstep(0.42, 0.78, a);
        float line = smoothstep(0.055, 0.0, abs(a - 0.52 + (b - 0.5) * 0.18)) + 0.6 * smoothstep(0.05, 0.0, abs(a - 0.64 + (b - 0.5) * 0.2));
        float seed = hash12(floor(p * 1.5));
        float speck = step(0.86, seed) * smoothstep(0.32, 0.0, length(fract(p * 1.5) - 0.5)) * max(0.4 + 0.6 * sin(uTime * (1.0 + 3.0 * fract(seed * 17.0)) + seed * 60.0), 0.0);
        float hero = distance(p, uHeroPos.xz);
        float low = smoothstep(9.0, 1.5, uHeroPos.y - vW.y);
        float beat = fract(uTime * 0.55);
        float wake = exp(-hero * 0.16) * low;
        float ring = smoothstep(2.2, 0.0, abs(hero - beat * 26.0)) * (1.0 - beat) * low * 0.5;
        float light = veil * (0.1 + 0.22 * b) + line * (0.34 + 0.4 * veil) + speck * (0.5 + 1.2 * veil);
        light *= 1.0 + 3.0 * (wake + ring) * uGentle + uSurge;
        light += (wake * 0.35 + ring * 0.14) * uGentle;
        vec3 c = mix(vec3(0.02, 0.9, 0.7), vec3(0.03, 0.36, 1.0), smoothstep(0.38, 0.7, texture2D(uNoise, p * 0.004 + 0.7).r));
        vec3 ray = vW - cameraPosition;
        float d = length(ray);
        gl_FragColor = vec4(c * light * vG * (1.0 - hazeAmount(cameraPosition, ray / d, d)) * exp(-d * 0.004), 1.0);
      }`,
  });
}
