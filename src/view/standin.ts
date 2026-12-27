import * as THREE from 'three';

import { noise3 } from '../core/noise';
import type { Frame } from '../core/path';
import { girth } from '../game/obstacles';
import type { Entity } from '../game/types';
import type { Assets } from './assets';
import type { Part } from './hoops';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { STUFF } from './openings';
import { dress, surface } from './surface';
import { cog } from './wall-kit';

/**
 * Shapes for obstacles that have no model in the scenery: a model of the props if there is one, or else
 * something plain but decent. Always in the right place, exactly as large as what hurts, and easy to see.
 * Everything looks towards the player (+Z); hazards.ts turns what drives, rolls and leaps.
 */

interface Prop {
  name: string;
  /** Turn around Y that makes its front look at the player. */
  turn?: number;
  /** The radius it is made for, with its middle at the origin; models without it are measured. */
  radius?: number;
  /** Its length along X for a radius of 1, where that does not grow like the rest. */
  long?: number;
}

const made = (name: string, turn = 0, radius = 1, long = 1 / radius): Prop => ({ name, turn, radius, long });
const PROPS: Readonly<Record<string, Prop>> = {
  barrel: made('barrel'), trunk: made('trunk'), millstone: made('millstone'), crate: made('crate'), cannonball: made('cannonball'), balloon: made('balloon'), kite: made('kite'), chandelier: made('chandelier', 0, 1.6),
  cart: made('cart', -Math.PI / 2), carp: made('carp', -Math.PI / 2), rocket: made('rocket', -Math.PI / 2, 0.5, 1.2),
  log: made('trunk'), stone: { name: 'rock_c' }, lampion: { name: 'lampion' }, sack: { name: 'sack' }, spider: { name: 'spider' },
  tooth_rock: { name: 'tooth_rock' }, tooth_wood: { name: 'tooth_wood' }, tooth_iron: { name: 'tooth_iron' }, anchor: { name: 'anchor' },
};

type Stuff = 'rock' | 'wood' | 'bark' | 'iron' | 'cap' | 'ice' | 'cloth' | 'leaf';
const MADE_OF: Readonly<Record<string, Stuff>> = {
  timber: 'wood', bridge: 'wood', mast: 'wood', tooth_wood: 'wood', hoist: 'wood', prop: 'wood', sign: 'wood', stack: 'wood', windmill: 'wood', crate: 'wood', barrel: 'wood', cart: 'wood',
  trunk: 'bark', log: 'bark', branch: 'bark',
  chain: 'iron', pipe: 'iron', tooth_iron: 'iron', anchor: 'iron', pendulum: 'iron', weight: 'iron', gear: 'iron', bell: 'iron', cannonball: 'iron', minecart: 'iron', buoy: 'iron', lamp: 'iron', bucket: 'iron',
  mushroom: 'cap', stalk: 'cap', lotus: 'cap', puffball: 'cap',
  islet: 'rock', crystal: 'ice', icicle: 'ice', hail: 'ice', waterfall: 'ice',
  rope: 'cloth', laundry: 'cloth', bunting: 'cloth', garland: 'cloth', swing: 'cloth', sack: 'cloth', kite: 'cloth', balloon: 'cloth', lampion: 'cloth', carp: 'cloth', rocket: 'cloth',
  reeds: 'leaf', haystack: 'leaf',
};

const MATERIAL: Readonly<Record<Stuff, () => THREE.Material>> = {
  rock: STUFF.boulder, wood: STUFF.timber, bark: STUFF.bough, iron: STUFF.metal, cap: STUFF.skin, ice: STUFF.crystal, cloth: STUFF.cloth, leaf: STUFF.leaf,
};
const TONES: Readonly<Record<Stuff, readonly Tone[]>> = {
  rock: tones('#9c92c0', '#ded2e8'), wood: tones('#b98858', '#e8bc88'), bark: tones('#8f7264', '#d8b490'), iron: tones('#8d86a8', '#d8d3ec'),
  cap: tones('#c86a9c', '#ffd8ea'), ice: tones('#7a5ae0', '#d8c8ff'), cloth: tones('#e8604a', '#fff0d8'), leaf: tones('#7f9a58', '#d8cc88'),
};
const GILT = tones('#e0b45c', '#8a5e2c');
const TAU = Math.PI * 2;

const measured = new Map<string, THREE.Box3>();

/** Things that lie in a heap when they have fallen: half their width, where their foot is, and how far apart they lie. */
const HEAPS: Readonly<Record<string, readonly [half: number, foot: number, high: number, apart: number]>> = { crate: [0.9, -0.9, 1.8, 1.8], sack: [1, 0, 2.44, 2.05] };

/** What has fallen closes the way from the ground up, so there has to be something all the way down. */
function heap(e: Entity, assets: Assets, name: string, floor: number): THREE.Object3D {
  const [half, foot, high, apart] = HEAPS[name] as (typeof HEAPS)[string];
  const holder = new THREE.Group();
  const k = (e.radius * 0.97) / half;
  let i = 0;
  for (let top = e.high; top > -floor - 0.4; top -= apart * k, i++) {
    const model = dress(assets.clone(name));
    model.scale.setScalar(k);
    model.position.set(i === 0 ? 0 : 0.05 * e.radius * Math.sin(e.id + i * 2.1), top - (foot + high) * k, 0);
    model.rotation.set(0, 0.1 * Math.sin(e.id * 1.7 + i * 2.6), 0);
    holder.add(model);
  }
  return holder;
}

/**
 * A model of the props or of another chapter, in the right place and size, or `null`. Sceneries may use it for
 * their own obstacles. `f`: the corridor at this place, so that a heap reaches the ground.
 */
export function propFor(e: Entity, assets: Assets, f?: Frame): THREE.Object3D | null {
  const prop = PROPS[e.look] ?? { name: e.look };
  if (e.kind === 'beam' || !assets.has(prop.name)) return null;
  if (e.kind === 'fall' && prop.name in HEAPS) return heap(e, assets, prop.name, f?.height ?? 9);
  const post = e.kind !== 'ball';
  // Only things made for it can be posts.
  if (post && !/^(tooth_|anchor)/.test(prop.name)) return null;
  const model = dress(assets.clone(prop.name));
  model.position.set(0, 0, 0);
  let box = measured.get(prop.name);
  if (!box) measured.set(prop.name, (box = new THREE.Box3().setFromObject(model)));
  const holder = new THREE.Group();
  if (post) {
    // The free end stands where it stops hurting; the rest goes on out of the picture.
    const roof = e.low > -50;
    const scale = e.radius;
    model.scale.setScalar(scale);
    if (roof && prop.name.startsWith('tooth_')) {
      model.rotation.z = Math.PI;
      model.position.y = e.low + box.max.y * scale;
    } else model.position.y = roof ? e.low - box.min.y * scale : e.high - box.max.y * scale;
  } else if (prop.radius) model.scale.set(e.radius * (prop.long ?? 1), e.radius / prop.radius, e.radius / prop.radius);
  else {
    const size = box.getSize(new THREE.Vector3());
    const k = (e.radius * 2.1) / Math.max(Math.min(size.x, Math.max(size.y, size.z)), size.y, 0.01);
    model.scale.setScalar(k);
    model.position.copy(box.getCenter(new THREE.Vector3())).multiplyScalar(-k);
  }
  const turned = new THREE.Group();
  turned.add(model);
  turned.rotation.y = prop.turn ?? 0;
  holder.add(turned);
  return holder;
}

/** Everything the shape of a stand-in depends on. */
export const standInKey = (e: Entity, f: Frame): string => `${e.kind}|${e.look}|${e.radius}|${Math.max(-60, e.low)}|${Math.min(60, e.high)}|${Math.round(f.width)}|${Math.round(f.height)}`;

export function standInParts(e: Entity, f: Frame): Part[] {
  const stuff = MADE_OF[e.look] ?? 'rock';
  const [base, light] = TONES[stuff] as readonly [Tone, Tone];
  const main = new Mesher();
  const gold = new Mesher();
  const glow = new Mesher();
  const turf = new Mesher();
  if (e.kind === 'beam') beam(main, gold, e, f, stuff, base, light);
  else if (e.kind === 'ball') ball(main, gold, turf, e, stuff, base, light);
  else post(main, gold, glow, e, f, stuff, base, light);
  const out: Part[] = [{ geometry: main.geometry(), material: MATERIAL[stuff]() }];
  if (!gold.empty) out.push({ geometry: gold.geometry(), material: STUFF.gold() });
  if (!glow.empty) out.push({ geometry: glow.geometry(), material: surface('glow') });
  if (!turf.empty) out.push({ geometry: turf.geometry(), material: STUFF.leaf() });
  return out;
}

const mixed = new THREE.Color();
const between = (p: Tone, q: Tone, k: number): Tone => mixed.copy(p).lerp(q, Math.min(1, Math.max(0, k)));

/** Uneven like stone or bark: the same for the same place. */
const rough = (seed: number, strong: number, fine: number) => (t: number, a: number): number => 1 + strong * (noise3(Math.cos(a) * fine + seed, Math.sin(a) * fine, t * 9) - 0.5);

// -------------------------------------------------------------------------------------- posts

function post(m: Mesher, gold: Mesher, glow: Mesher, e: Entity, f: Frame, stuff: Stuff, base: Tone, light: Tone): void {
  const free = e.high < 50 ? 'high' : e.low > -50 ? 'low' : '';
  const pendulum = e.look === 'pendulum';
  // The bob of a pendulum has to be in the picture.
  const low = e.low < -50 ? -f.height - (pendulum ? 0.4 : 12) : e.low;
  const high = e.high > 50 ? f.height + 12 : e.high;
  const long = high - low;
  const seed = e.id * 0.37;
  /** Distance from the free end. */
  const from = (y: number): number => (free === 'high' ? high - y : free === 'low' ? y - low : 9);
  if (stuff === 'ice') {
    const up = free === 'low' ? -1 : 1;
    const foot = up > 0 ? low : high;
    // A sharp point where the engine lets one pass closer, a blunt one where it does not.
    const sharp = girth(e, free === 'low' ? low : high) < e.radius * 0.99;
    m.crystal([0, foot, 0], [0, up, 0], long, e.radius, 7, base, light, 0.3, sharp ? 0.9 : -0.36, sharp ? 0.7 : 0.94);
    for (let i = 0; i < 5; i++) m.crystal([Math.cos(i * 1.3) * e.radius * 1.1, foot, Math.sin(i * 1.3) * e.radius], [Math.cos(i * 1.3) * 0.3, up, 0.25], Math.min(long * 0.6, 7 + (i % 3) * 2), e.radius * 0.45, 6, base, light);
    return;
  }
  if (pendulum) {
    // As wide as what hits: two bars with braces, and a heavy bob.
    for (const side of [-1, 1]) m.beam([side * e.radius * 0.86, low + 1.6, 0], [side * e.radius * 0.86, high, 0], 0.3, 0.34, light);
    for (let y = low + 3; y < high; y += 2.4) for (const way of [-1, 1]) m.beam([-way * e.radius * 0.8, y, way * 0.06], [way * e.radius * 0.8, y + 1.9, way * 0.06], 0.2, 0.16, base);
    gold.lathe([0, low + e.radius * 1.3, -0.4], [0, 0, 1], [[-0.15, 0.001], [0, e.radius * 1.15], [0.3, e.radius * 1.34], [0.6, e.radius * 1.15], [0.8, e.radius * 0.5], [0.95, 0.001]], 28, GILT[0] as Tone);
    return;
  }
  const steps = 26;
  const outline: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    // Closer together near the free end, which everybody looks at.
    const t = i / steps;
    const y = free === 'low' ? low + long * t * t : low + long * (1 - (1 - t) ** (free ? 2 : 1));
    const d = from(y);
    const round = stuff === 'wood' || stuff === 'iron' ? Math.min(1, 0.72 + d * 0.9) : Math.sqrt(Math.min(1, 0.12 + d / 1.1));
    outline.push([y - low, (free && (i === 0 ? free === 'low' : i === steps && free === 'high')) ? 0.001 : girth(e, y) * (free ? round : 1)]);
  }
  const bump = stuff === 'rock' ? rough(seed, 0.34, 1.7) : stuff === 'bark' ? rough(seed, 0.2, 3.2) : undefined;
  m.lathe([0, low, 0], [0, 1, 0], outline, stuff === 'wood' ? 10 : 18, (t) => between(base, light, 1 - from(low + long * t) / 5), bump);
  if (stuff === 'wood' || stuff === 'iron') {
    // Bands with rivets, closer to the end that moves.
    for (const d of free ? [0.7, 3.2, 6.4] : [2, 6, 10, 14]) {
      const y = free === 'high' ? high - d : free === 'low' ? low + d : low + d + 8;
      if (y < low + 0.3 || y > high - 0.3) continue;
      const r = girth(e, y);
      gold.lathe([0, y - 0.26, 0], [0, 1, 0], [[0, r * 0.98], [0, r * 1.07], [0.52, r * 1.07], [0.52, r * 0.98]], 20, GILT[0] as Tone);
      for (let k = 0; k < 9; k++) gold.ball(Math.cos((k / 9) * TAU) * r * 1.08, y, Math.sin((k / 9) * TAU) * r * 1.08, 0.12, GILT[1] as Tone, 6, 4);
    }
  } else if (stuff === 'cap' && free === 'high') {
    m.lathe([0, high - e.radius * 1.1, 0], [0, 1, 0], [[-0.1, e.radius * 0.5], [-0.16, e.radius * 1.22], [0.15, e.radius * 1.3], [e.radius * 0.7, e.radius * 0.95], [e.radius * 1.08, 0.001]], 22, (t) => between(light, base, t * 1.6));
    for (let k = 0; k < 9; k++) glow.ball(Math.cos((k / 9) * TAU) * e.radius * 1.12, high - e.radius * (0.7 - (k % 3) * 0.14), Math.sin((k / 9) * TAU) * e.radius * 1.12, 0.16, DOT, 7, 5);
  } else if (stuff === 'rock') {
    // Smaller stones at its foot, outside the corridor.
    const foot = free === 'low' ? high - 4 : low + 4;
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * TAU + seed;
      m.crystal([Math.cos(a) * e.radius * 1.3, foot, Math.sin(a) * e.radius * 1.3], [Math.cos(a) * 0.35, free === 'low' ? -1 : 1, Math.sin(a) * 0.35], 3.6 + (k % 3) * 1.3, e.radius * 0.5, 6, base, light);
    }
  }
}
const DOT = new THREE.Color('#ffe9a0');

// -------------------------------------------------------------------------------------- beams

function beam(m: Mesher, gold: Mesher, e: Entity, f: Frame, stuff: Stuff, base: Tone, light: Tone): void {
  const [from, to] = [Math.max(e.low, -f.width - 10), Math.min(e.high, f.width + 10)];
  const long = to - from;
  const r = e.radius;
  if (stuff === 'cloth') {
    // A line with pennants, as high as what gets in the way.
    const sag = (x: number): number => r * 0.86 - 0.14 * r * Math.sin(((x - from) / long) * Math.PI);
    m.tube(Array.from({ length: 13 }, (_, i): Point => [from + (long * i) / 12, sag(from + (long * i) / 12), 0]), 0.09, 6, light);
    const n = Math.max(2, Math.round(long / 1.5));
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [from + (long * (i + 0.08)) / n, from + (long * (i + 0.92)) / n];
      const [xm, y] = [(x0 + x1) / 2, sag((x0 + x1) / 2)];
      for (const back of [1, -1]) {
        const corners: [Point, Point, Point, Point] = back > 0 ? [[xm - 0.05, y - r * 1.8, 0.04], [xm + 0.05, y - r * 1.8, 0.04], [x1, y, 0.02], [x0, y, 0.02]] : [[xm + 0.05, y - r * 1.8, 0], [xm - 0.05, y - r * 1.8, 0], [x0, y, -0.02], [x1, y, -0.02]];
        m.quad(corners, i % 2 ? base : light);
      }
    }
    return;
  }
  if (stuff === 'wood') {
    m.beam([from, 0, 0], [to, 0, 0], r * 1.78, r * 1.7, light, 0.14);
    for (let x = from + 2.2; x < to; x += 5.2) {
      gold.beam([x - 0.3, 0, 0], [x + 0.3, 0, 0], r * 1.98, r * 1.9, GILT[0] as Tone, 0.05);
      for (const y of [-0.55, 0.55]) gold.ball(x, y * r, r * 0.97, 0.13, GILT[1] as Tone, 6, 4);
    }
    return;
  }
  const n = 24;
  m.lathe([from, 0, 0], [1, 0, 0], Array.from({ length: n + 1 }, (_, i): [number, number] => [(long * i) / n, r * (stuff === 'iron' ? 0.9 : 0.93 + 0.07 * Math.sin(i * 1.7))]), 16, (t) => between(base, light, 0.35 + 0.4 * Math.sin(t * 31) ** 2), stuff === 'iron' ? undefined : rough(e.id * 0.37, 0.16, 2.2));
  if (stuff === 'iron') for (let x = from + 3; x < to; x += 6) gold.lathe([x - 0.35, 0, 0], [1, 0, 0], [[0, r * 0.88], [0, r * 1.02], [0.7, r * 1.02], [0.7, r * 0.88]], 20, GILT[0] as Tone);
}

// -------------------------------------------------------------------------------------- balls

function ball(m: Mesher, gold: Mesher, turf: Mesher, e: Entity, stuff: Stuff, base: Tone, light: Tone): void {
  const r = e.radius;
  switch (e.look) {
    case 'barrel': {
      const outline = Array.from({ length: 9 }, (_, i): [number, number] => [r * (i / 4 - 1), r * (0.98 - 0.24 * (i / 4 - 1) ** 2)]);
      m.lathe([0, 0, 0], [1, 0, 0], [[-r, 0.001], ...outline, [r, 0.001]], 16, (_t, i) => (i % 2 ? base : light));
      for (const x of [-0.72, -0.26, 0.26, 0.72]) gold.lathe([x * r - 0.09, 0, 0], [1, 0, 0], [[0, r * 0.7], [0, r * (1.01 - 0.24 * x * x)], [0.18, r * (1.01 - 0.24 * x * x)], [0.18, r * 0.7]], 20, GILT[0] as Tone);
      return;
    }
    case 'crate':
      m.beam([-r * 0.86, 0, 0], [r * 0.86, 0, 0], r * 1.72, r * 1.72, base, 0.08);
      for (const [y, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) {
        m.beam([-r * 0.92, y * r * 0.78, z * r * 0.78], [r * 0.92, y * r * 0.78, z * r * 0.78], r * 0.3, r * 0.3, light);
        m.beam([y * r * 0.78, -r * 0.92, z * r * 0.78], [y * r * 0.78, r * 0.92, z * r * 0.78], r * 0.3, r * 0.3, light);
      }
      return;
    case 'gear':
      cog(gold, r, 12, r * 0.4, GILT[0] as Tone);
      return;
    case 'millstone':
      m.lathe([0, 0, -r * 0.28], [0, 0, 1], [[0, r * 0.2], [0, r * 0.94], [r * 0.08, r], [r * 0.48, r], [r * 0.56, r * 0.94], [r * 0.56, r * 0.2], [0, r * 0.2]], 26, light, rough(3, 0.05, 2));
      for (let k = 0; k < 8; k++) m.beam([Math.cos((k / 8) * TAU) * r * 0.3, Math.sin((k / 8) * TAU) * r * 0.3, r * 0.28], [Math.cos((k / 8) * TAU + 0.3) * r * 0.86, Math.sin((k / 8) * TAU + 0.3) * r * 0.86, r * 0.28], 0.12, 0.1, base);
      return;
    case 'islet': {
      // Pointed below, as the engine has it, and with grass on top.
      const outline = Array.from({ length: 13 }, (_, i): [number, number] => {
        const y = -r + (i / 12) * r * 1.72;
        return [y + r, i === 0 ? 0.001 : Math.sqrt(Math.max(0, girth(e, e.y + y) ** 2 - y * y))];
      });
      m.lathe([0, -r, 0], [0, 1, 0], [...outline, [r * 1.76, 0.001]], 18, (t) => between(base, light, t), rough(e.id * 0.37, 0.16, 1.7));
      turf.lathe([0, r * 0.62, 0], [0, 1, 0], [[-0.12 * r, r * 0.8], [0.02 * r, r * 0.86], [0.16 * r, r * 0.66], [0.24 * r, 0.001]], 18, TONES.leaf[0] as Tone, rough(e.id * 0.37 + 4, 0.2, 2.4));
      return;
    }
    case 'minecart':
    case 'cart':
      // A tub on four wheels; its front looks at the player.
      m.beam([0, -r * 0.05, -r * 1.1], [0, -r * 0.05, r * 1.1], r * 1.7, r * 1.2, base, 0.1);
      m.beam([0, r * 0.62, -r * 1.18], [0, r * 0.62, r * 1.18], r * 1.9, r * 0.16, light, 0.05);
      // Full to the brim, so that nobody thinks there is room above it.
      for (let k = 0; k < 7; k++) m.ball(Math.sin(k * 2.4) * r * 0.5, r * (0.66 + 0.08 * Math.cos(k * 1.7)), Math.cos(k * 2.4) * r * 0.6, r * (0.24 + 0.06 * (k % 3)), k % 2 ? light : base, 7, 5);
      for (const [x, z] of [[-1, -1], [1, -1], [-1, 1], [1, 1]] as const) gold.lathe([x * r * 0.86 - 0.12, -r * 0.62, z * r * 0.66], [1, 0, 0], [[0, 0.001], [0, r * 0.36], [0.24, r * 0.36], [0.24, 0.001]], 14, GILT[x > 0 ? 0 : 1] as Tone);
      return;
    default:
      break;
  }
  if (stuff === 'ice') {
    for (let i = 0; i < 16; i++) {
      const a = i * 2.4;
      const h = 1 - (2 * (i + 0.5)) / 16;
      const w = Math.sqrt(1 - h * h);
      m.crystal([0, 0, 0], [Math.cos(a) * w, h, Math.sin(a) * w], r * 1.04, r * 0.34, 6, base, light, 0.4, 0, 0.95);
    }
    return;
  }
  const outline = Array.from({ length: 13 }, (_, i): [number, number] => [r * (1 - Math.cos((i / 12) * Math.PI)), Math.max(0.001, r * Math.sin((i / 12) * Math.PI))]);
  m.lathe([0, -r, 0], [0, 1, 0], outline, 20, (t, i) => (stuff === 'cloth' ? (i % 4 < 2 ? base : light) : between(base, light, t * 1.1 - 0.1)), stuff === 'rock' ? rough(e.id * 0.37, 0.3, 1.6) : undefined);
  if (stuff === 'iron') {
    for (const turn of [0, 1]) gold.lathe(turn ? [-0.14, 0, 0] : [0, -0.14, 0], turn ? [1, 0, 0] : [0, 1, 0], [[0, r * 0.9], [0, r * 1.04], [0.28, r * 1.04], [0.28, r * 0.9]], 24, GILT[0] as Tone);
  }
}
