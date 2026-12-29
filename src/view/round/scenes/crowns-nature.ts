import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import { lantern, roundWindow } from '../houses';
import { group, nest, type PieceMaker } from '../pieces';
import { board, bough, clamp, cushion, disc, join, lerp, mottled, part, skin, tone, trunk, turned, type Vec } from '../shapes';
import { cord } from './brook-kit';
import { barkAt, boughs, GREEN, type Needle, needlePart, tuft } from './crowns-pines';

/** What grows in the crowns and carries her: branches, springs, nests, shelves of fungus, trunks, nets of vines. */

const LICHEN = ['#8a9a5c', '#7d8a3a', '#a3a866', '#6f7c34'] as const;
const BRIGHT: Needle = { foot: '#3c5a1a', tip: '#e2d04a' };

/** So far from the middle of the way stand the trunks from which the branches come. */
export const TRUNKS = 17;
/** On which side the trunk of a branch stands. */
export const sideOf = (solid: Solid): -1 | 1 => (Math.abs(solid.x) > 1.2 ? (solid.x > 0 ? 1 : -1) : solid.id % 2 ? 1 : -1);

/** Tufts at places of a piece; each points where `way` says. */
export function tufts(random: Random, places: readonly { at: Vec; way: Vec; size: number }[], needle: Needle = GREEN): THREE.Mesh {
  const q = new THREE.Quaternion();
  const v = new THREE.Vector3();
  return needlePart(join(places.map(({ at, way, size }) => {
    q.setFromUnitVectors(AHEAD, v.set(...way).normalize());
    return tuft(random, { needle, twigs: 6, needles: 40, long: 1.3, thick: 0.05 }).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...at), q, new THREE.Vector3(size, size, size)));
  })));
}

/** A closed cone, hanging down from `at`. */
export function cone(at: Vec, size: number, random: Random): THREE.BufferGeometry {
  const brown = tone('#8a5a34');
  const g = turned([0, 0, 0], [[-1.5, 0.02], [-1.42, 0.2], [-1.2, 0.36], [-0.9, 0.48], [-0.6, 0.52], [-0.3, 0.44], [-0.06, 0.24], [0, 0.03]], (i, a, p, out) => mottled(out, brown, p, 0.2, 4).multiplyScalar(0.7 + 0.5 * Math.max(0, Math.sin(a * 6 + i * 1.57))), { sides: 12, wobble: 0.05 });
  return g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(random.range(-0.3, 0.3), 0, random.range(-0.3, 0.3))).scale(new THREE.Vector3(size, size, size)).setPosition(...at));
}

/** A branch with a level top. It comes from a trunk beside the way. */
const wideBough: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const seed = random.range(0, 60);
  const deep = Math.min(1.7, 0.5 + halfX * 0.38);
  const rows = Math.max(9, Math.round(halfS * 1.7));
  const taper = (t: number): number => 1 - 0.07 * Math.abs(t * 2 - 1) ** 6;
  const limb = skin(rows + 2, 18, (i, n, out) => {
    const t = clamp((i - 1) / (rows - 1), 0, 1);
    const cap = i === 0 || i === rows + 1 ? 0.001 : 1;
    const a = (n / 18) * Math.PI * 2;
    const w = (halfX + 0.06) * taper(t) * (1 + 0.05 * fbm(t * 5 + seed, a > 3 ? 2 : 1, 0, 2)) * cap;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const x = Math.sign(c) * Math.abs(c) ** 0.75 * w;
    // Its upper side is level, below it is round.
    const y = s >= 0 ? 0.05 * (1 - (x / halfX) ** 2) - 0.03 : -(Math.abs(s) ** 0.85) * deep * taper(t) * (1 + 0.12 * fbm(t * 6, seed, 1, 2));
    out.set(x, cap === 1 ? y : -deep * 0.35, -halfS + t * halfS * 2 + (i === 0 ? -0.35 : i === rows + 1 ? 0.35 : 0));
  }, (_i, n, p, out) => {
    const up = Math.sin((n / 18) * Math.PI * 2);
    barkAt(up > 0 ? 0.62 : 0.4, p, out, seed).multiplyScalar(up > 0 ? 0.98 : 0.8);
  });
  const barks: THREE.BufferGeometry[] = [limb];
  const side = sideOf(solid);
  const far = Math.max(4, TRUNKS - side * solid.x);
  const zc = random.range(-0.25, 0.3) * halfS;
  barks.push(bough([[side * halfX * 0.2, -deep * 0.5, zc - halfS * 0.3], [side * (halfX + 1.6), -deep * 0.55 - 0.2, zc + 0.4], [side * far * 0.72, -deep * 0.6 - 1, zc + random.range(-1, 1)], [side * far, -deep * 0.6 - 2.2, zc]], (t) => lerp(0.62, 1.35, t), (t, _a, p, out) => barkAt(0.55 - 0.3 * t, p, out, seed), { sides: 11, rows: 18, rough: 0.08, seed }));
  const places: { at: Vec; way: Vec; size: number }[] = [];
  const cones: THREE.BufferGeometry[] = [];
  const count = Math.round(5 + halfS * 0.8);
  for (let i = 0; i < count; i++) {
    const edge = i % 2 ? 1 : -1;
    const z = lerp(-halfS, halfS, (i + random.range(0.1, 0.9)) / count);
    const low = random.range(-0.9, -0.15);
    places.push({ at: [edge * (halfX - 0.1), low, z], way: [edge, random.range(-0.05, 0.45), random.range(-0.5, 0.5)], size: random.range(0.85, 1.35) });
    if (random.next() < 0.4) cones.push(cone([edge * (halfX - 0.3), -deep * 0.8, z + 0.5], random.range(0.42, 0.62), random));
  }
  // Twigs at its far end, below her feet.
  for (const x of [-0.6, 0.1, 0.7]) places.push({ at: [x * halfX, -0.75, -halfS + 0.1], way: [x * 0.6, 0.05, -1], size: random.range(0.9, 1.25) });
  for (let i = 0; i < 3; i++) places.push({ at: [side * lerp(halfX + 2, far * 0.8, random.next()), -deep * 0.6 - 0.2, zc + random.pick([-1, 1]) * 0.9], way: [side * 0.3, 0.7, random.range(-1, 1)], size: random.range(1, 1.4) });
  const g = group(part(join(barks), 'bark', 'still'), tufts(random, places));
  // Towards the one who comes it has been sawn off: one sees its rings.
  g.add(part(skin(9, 20, (i, n, out) => {
    const a = (n / 20) * Math.PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const w = i === 0 ? 0.001 : (i / 8) * 0.985;
    const x = Math.sign(c) * Math.abs(c) ** 0.75 * (halfX + 0.06) * taper(1);
    out.set(x * w, lerp(-deep * 0.42, s >= 0 ? -0.02 : -(Math.abs(s) ** 0.85) * deep * taper(1), w), halfS + 0.36);
  }, (i, _n, p, out) => mottled(out, tone(i > 6 ? '#8a5c3a' : i % 2 ? '#d8aa70' : '#ecc890'), p, 0.14, 2)), 'wood'));
  const pads: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(halfX * halfS * 0.32); i++) pads.push(cushion(random.range(0.35, 1), random.range(0.4, 1.3), random, tone(random.pick(LICHEN)), { x: random.range(-0.82, 0.82) * halfX, z: random.range(-0.92, 0.92) * halfS, y: 0.02, thick: 0.06 }));
  if (pads.length > 0) g.add(part(join(pads), 'moss'));
  if (cones.length > 0) g.add(part(join(cones), 'bark', 'still'));
  return g;
};

/** A thin branch that ends in a thick bright cushion of needles: it throws her up. */
const spring: PieceMaker = (solid, k) => {
  const { random } = k;
  const r = Math.min(solid.halfX, solid.halfS);
  const side = sideOf(solid);
  const far = Math.max(5, TRUNKS - side * solid.x);
  const barks = [bough([[0, -0.7, 0], [side * 2.6, -1.1, 0.5], [side * far * 0.6, -1.7, 1.2], [side * far, -3.4, 0.4]], (t) => lerp(0.24, 0.8, t), (t, _a, p, out) => barkAt(0.8 - 0.4 * t, p, out), { sides: 8, rows: 18, rough: 0.05 })];
  // A curl like that of a spring below it.
  const coil: Vec[] = Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2 * 2.5;
    return [Math.cos(a) * r * 0.5, -0.35 - (i / 40) * 1.1, Math.sin(a) * r * 0.5];
  });
  barks.push(bough(coil, () => 0.13, (_t, _a, p, out) => barkAt(1, p, out).multiplyScalar(1.15), { sides: 6, rows: 70, rough: 0.03 }));
  const pad = turned([0, 0, 0], [[-0.42, r * 0.5], [-0.34, r * 0.86], [-0.2, r * 0.98], [-0.08, r * 0.92], [0, r * 0.62], [0.03, r * 0.3], [0.03, 0.001]], (i, a, p, out) => mottled(out, tone(i < 2 ? '#5c6a22' : '#b2b43a'), p, 0.2, 2).multiplyScalar(0.92 + 0.08 * Math.sin(a * 14 + i)), { sides: 26, wobble: 0.04 });
  const fringe: { at: Vec; way: Vec; size: number }[] = [];
  for (let i = 0; i < 11; i++) {
    const a = (i / 11) * Math.PI * 2;
    fringe.push({ at: [Math.cos(a) * r * 0.72, -0.3, Math.sin(a) * r * 0.72], way: [Math.cos(a), 0.12, Math.sin(a)], size: 0.95 });
  }
  return group(part(join(barks), 'bark', 'still'), part(pad, 'moss'), tufts(random, fringe, BRIGHT));
};

/** A nest as large as a square. */
const bignest: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const g = nest(solid, { ...k, grow: () => undefined }) as THREE.Group;
  const side = sideOf(solid);
  const far = TRUNKS - side * solid.x;
  g.add(part(join([-0.5, 0.45].map((z, i) => bough([[-side * halfX * 0.8, -1.1, z * halfS], [side * halfX * 0.6, -1.5, z * halfS], [side * far * 0.7, -2.1, z * halfS + i], [side * far, -3.4, 0]], (t) => lerp(0.45, 1.1, t), (t, _a, p, out) => barkAt(0.6 - 0.3 * t, p, out, i), { sides: 9, rows: 16, rough: 0.07, seed: i }))), 'bark', 'still'));
  const places: { at: Vec; way: Vec; size: number }[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.3;
    places.push({ at: [Math.cos(a) * halfX * 0.98, -0.9, Math.sin(a) * halfS * 0.98], way: [Math.cos(a), random.range(-0.1, 0.4), Math.sin(a)], size: random.range(0.9, 1.4) });
  }
  g.add(tufts(random, places));
  // Something has been left behind: a few feathers.
  const feathers = Array.from({ length: 5 }, () => {
    const a = random.range(0, 6.28);
    const [x, z] = [Math.cos(a) * halfX * 0.7, Math.sin(a) * halfS * 0.7];
    const turn = random.range(0, 6.28);
    return bough([[x, 0.06, z], [x + Math.cos(turn) * 0.5, 0.12, z + Math.sin(turn) * 0.5], [x + Math.cos(turn), 0.09, z + Math.sin(turn)]], (t) => 0.13 * Math.sin(Math.PI * clamp(t, 0.04, 0.96)), (t, _a, _p, out) => out.copy(tone(t > 0.75 ? '#3c3a44' : '#f4f0ea')), { sides: 6, rows: 8, rough: 0, flat: 0.8 });
  });
  g.add(part(join(feathers), 'cloth'));
  return g;
};

/** A shelf of fungus on a trunk: she stands on it. `glow`: it shines in the dark. */
const shelf = (glow: boolean): PieceMaker => (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = solid.top - solid.bottom;
  const seed = random.range(0, 30);
  const rings: readonly (readonly [number, number, string])[] = glow
    ? [[-tall, 0.35, '#2c5a5a'], [-tall * 0.6, 0.72, '#4ad0b0'], [-0.4, 0.98, '#a8ffd8'], [-0.16, 1.02, '#d8fff0'], [-0.02, 0.9, '#4a8a84'], [0.01, 0.55, '#3c7470'], [0.02, 0.001, '#3c7470']]
    : [[-tall, 0.4, '#e8d8b4'], [-tall * 0.6, 0.76, '#f6e8c8'], [-0.4, 0.99, '#fff2d4'], [-0.16, 1.03, '#f4c878'], [-0.02, 0.94, '#c87a3c'], [0.01, 0.6, '#9a5a30'], [0.02, 0.001, '#8a4e2c']];
  const g = turned([0, 0, 0], rings.map(([y, r]) => [y, r] as const), (i, a, p, out) => mottled(out, tone((rings[i] as (typeof rings)[number])[2]), p, 0.14, 1.4, seed).multiplyScalar(0.94 + 0.06 * Math.sin(a * 12 + i)), { sides: 34, wobble: 0.05, wideX: halfX, wideZ: halfS, seed });
  if (!glow) {
    // It has grown out of the trunk, which stands in the middle of the way: before it or, for the one far aside, behind it.
    const to = new THREE.Vector2(-solid.x * 0.6, Math.abs(solid.x) > 5 ? 3.4 : -4.4).normalize();
    const at = g.getAttribute('position');
    for (let i = 0; i < at.count; i++) {
      const [x, z] = [at.getX(i), at.getZ(i)];
      const t = Math.max(0, (x * to.x + z * to.y) / Math.max(halfX, halfS)) * 2.4;
      at.setXYZ(i, x + to.x * t, at.getY(i) - 0.12 * t, z + to.y * t);
    }
    g.computeVertexNormals();
  }
  return group(part(g, glow ? 'petal' : 'cap', glow ? '' : 'matt'));
};

/** Somebody lives in the giant pines: round windows with a light, a door, and a balcony. `side`: on which side one flies past, `low`: how far down that begins. */
function tenants(r: number, side: number, low: number): THREE.Object3D[] {
  const all: THREE.Object3D[] = [];
  const at = (what: THREE.Object3D, a: number, y: number, out = 0.02): void => {
    what.position.set(Math.sin(a) * r * (1.03 + out), y + low, Math.cos(a) * r * (1.03 + out));
    what.rotation.y = a;
    all.push(what);
  };
  for (const [a, y, size] of [[0.5, -21, 0.95], [1.05, -26.4, 0.8], [-0.3, -27.6, 0.9], [0.95, -14.6, 1.05], [0.1, -13, 0.8], [1.5, -19.4, 0.8], [-0.7, -18.6, 0.7]] as const) at(roundWindow(size, { frame: '#6a4632', box: size > 0.9 }), a * side, y);
  // The door, its balcony, and a lantern beside it.
  const home = new THREE.Group();
  const boards = Array.from({ length: 5 }, (_, i) => board([-0.84 + i * 0.42, 1.25 + Math.sqrt(Math.max(0, 1.1 - (-0.84 + i * 0.42) ** 2)) * 0.5, 0.05], [0.4, 2.1 + Math.sqrt(Math.max(0, 1.1 - (-0.84 + i * 0.42) ** 2)), 0.14], tone('#3f7a74'), { shift: i, bevel: 0.03 }));
  const floor = Array.from({ length: 6 }, (_, i) => board([0, -0.1, 0.1 + i * 0.36], [4.2 - i * 0.12, 0.16, 0.33], tone(i % 2 ? '#c49a6c' : '#b48a5e'), { shift: i }));
  const posts = [-2, -0.7, 0.7, 2].map((x) => board([x, 0.5, 2.05], [0.14, 1.2, 0.14], tone('#8a5a3c')));
  home.add(part(join([...boards, ...floor, ...posts, board([0, 1.12, 2.05], [4.3, 0.14, 0.18], tone('#8a5a3c')), ...[-1.6, 1.6].map((x) => board([x, -0.75, 0.9], [0.2, 0.2, 2.1], tone('#7a4e34'), { tilt: 0.75 }))]), 'wood'), part(disc([0.62, 1.2, 0.15], [0, 0, 1], 0.09, tone('#ffd27a'), tone('#c8963c'), 10), 'gold'));
  const light = lantern({ size: 1.9 });
  light.position.set(-1.5, 2.6, 0.45);
  home.add(light);
  at(home, 0.72 * side, -10.4, -0.01);
  return all;
}

/** A trunk with a cut top; she climbs its near side. `high`: how far it goes on above, if at all. */
const pineTrunk = (kind: 'pine' | 'giant' | 'tower'): PieceMaker => (solid, k) => {
  const { random } = k;
  const r = solid.halfS;
  const tall = Math.min(solid.top - solid.bottom, -k.below + 12);
  const seed = random.range(0, 40);
  const dead = kind === 'tower';
  const grey = tone('#b09a88');
  const main = trunk(r, tall, (deep, a, p, out) => {
    if (dead) mottled(out, grey, p, 0.2, 0.5, seed).multiplyScalar(0.94 + 0.08 * Math.sin(a * 22));
    else barkAt(1 - deep / 34, p, out, seed);
  }, { foot: 0, furrow: dead ? 0.03 : 0.055, furrows: dead ? 13 : 9, seed, bent: 0 });
  const g = group(part(main, 'bark', 'still'), part(disc([0, -0.02, 0], [0, 1, 0], r * 1.03, tone('#d8a870'), tone('#8a5a38'), 30), 'wood'));
  // Boughs only at its sides and behind: in front she climbs.
  const barks: THREE.BufferGeometry[] = [];
  const around = (i: number): number => -Math.PI / 2 + (i % 2 ? 1 : -1) * (0.75 + 0.35 * ((i * 0.618) % 1));
  if (kind !== 'tower') {
    const anchors = boughs(`${solid.id}trunk`, barks, { from: -20, to: -3, count: kind === 'giant' ? 9 : 5, radius: () => r, long: (share) => lerp(9, 6, share), thick: 0.55, around, young: (y) => 1 + y / 34 });
    g.add(tufts(random, anchors.map(({ at, way, size }) => ({ at: [at.x, at.y, at.z] as const, way: [way.x, way.y, way.z] as const, size }))));
    if (barks.length > 0) g.add(part(join(barks), 'bark', 'still'));
    // Shelves of fungus and flakes of bark beside her way up.
    const flakes: THREE.BufferGeometry[] = [];
    for (let i = 0; i < Math.round(r * 5); i++) {
      const a = Math.PI / 2 + random.pick([-1, 1]) * random.range(0.5, 1.5);
      const y = -random.range(1, 26);
      flakes.push(cushion(random.range(0.3, 0.7), random.range(0.5, 1.2), random, tone(random.pick(LICHEN)), { thick: 0.08 }).applyMatrix4(new THREE.Matrix4().makeRotationX(Math.PI / 2).premultiply(new THREE.Matrix4().makeRotationY(Math.PI / 2 - a)).setPosition(Math.cos(a) * r * 1.03, y, Math.sin(a) * r * 1.03)));
    }
    g.add(part(join(flakes), 'moss'));
    if (kind === 'giant') g.add(...tenants(r, solid.x < 1 ? 1 : -1, solid.x < 1 ? -13 : -3));
    return g;
  }
  // The woodpeckers have been here: holes all over it, some with a light, and stumps of branches.
  const holes: THREE.BufferGeometry[] = [];
  const rims: THREE.BufferGeometry[] = [];
  const lights: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 26; i++) {
    const a = Math.PI / 2 + random.range(-1.7, 1.7);
    const y = -random.range(1.4, 27);
    if (Math.abs(a - Math.PI / 2) < 0.62 && i % 3) continue;
    const size = random.range(0.26, 0.62);
    const n: Vec = [Math.cos(a), 0, Math.sin(a)];
    const at: Vec = [n[0] * r * 1.035, y, n[2] * r * 1.035];
    const lit = random.next() < 0.45;
    (lit ? lights : holes).push(disc(at, n, size, tone(lit ? '#ffd27a' : '#2a1a14'), tone(lit ? '#ff9a3c' : '#120a08'), 14));
    const ring: Vec[] = Array.from({ length: 13 }, (_, j) => {
      const b = (j / 12) * Math.PI * 2;
      return [at[0] - n[2] * Math.cos(b) * size * 1.05, at[1] + Math.sin(b) * size * 1.05, at[2] + n[0] * Math.cos(b) * size * 1.05];
    });
    rims.push(bough(ring, () => 0.09, (_t, _a, p, out) => mottled(out, tone('#d8b48a'), p, 0.2, 3), { sides: 5, rows: 20, rough: 0.05 }));
  }
  for (let i = 0; i < 9; i++) {
    const a = around(i) + random.range(-0.3, 0.3);
    const y = -2 - i * 2.8;
    const long = random.range(1.6, 4.4);
    rims.push(bough([[Math.cos(a) * r * 0.8, y, Math.sin(a) * r * 0.8], [Math.cos(a) * (r + long * 0.5), y + 0.3, Math.sin(a) * (r + long * 0.5)], [Math.cos(a) * (r + long), y + 1.1, Math.sin(a) * (r + long)]], (t) => 0.42 * (1 - 0.65 * t), (_t, _b, p, out) => mottled(out, grey, p, 0.2, 1), { sides: 8, rows: 8, seed: i }));
  }
  g.add(part(join(holes), 'skin'), part(join(rims), 'bark', 'still'), part(join(lights), 'window'));
  return g;
};

/** Vines that have grown into a net. It is soft and throws her back. */
const vinenet: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const strands: THREE.BufferGeometry[] = [];
  const dip = (u: number, v: number): number => -0.7 * (1 - u * u) * (1 - v * v) - 0.05;
  const green = tone('#6a6a2c');
  const line = (points: Vec[], r: number, seed: number): void => void strands.push(bough(points, () => r, (_t, _a, p, out) => mottled(out, green, p, 0.3, 1.4, seed), { sides: 5, rows: Math.max(12, points.length * 3), rough: 0.12, seed }));
  const [nx, ns] = [Math.max(4, Math.round(halfX / 1.1)), Math.max(5, Math.round(halfS / 1.2))];
  for (let i = 0; i <= nx; i++) {
    const u = (i / nx) * 2 - 1;
    line(Array.from({ length: 7 }, (_, j): Vec => { const v = (j / 6) * 2 - 1; return [u * halfX + 0.35 * Math.sin(j * 2 + i), dip(u, v), v * halfS]; }), i === 0 || i === nx ? 0.17 : 0.09, i);
  }
  for (let i = 0; i <= ns; i++) {
    const v = (i / ns) * 2 - 1;
    line(Array.from({ length: 5 }, (_, j): Vec => { const u = (j / 4) * 2 - 1; return [u * halfX, dip(u, v) + 0.03, v * halfS + 0.35 * Math.sin(j * 1.7 + i)]; }), i === 0 || i === ns ? 0.17 : 0.09, i + 40);
  }
  // Leaves of ivy in clumps, and ropes at the corners up to the branches.
  const leaves: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(halfX * halfS * 0.5); i++) {
    const [u, v] = [random.range(-1, 1), random.range(-1, 1)];
    leaves.push(cushion(random.range(0.14, 0.34), random.range(0.14, 0.34), random, tone(random.pick(['#8a9a3a', '#a8a24a', '#6f7c30', '#c08a3c'])), { x: u * halfX, z: v * halfS, y: dip(u, v) + 0.1, thick: 0.05 }));
  }
  for (const x of [-1, 1]) for (const z of [-1, 1]) strands.push(cord([x * halfX, 0, z * halfS], [x * (halfX + 1.5), 1.7, z * (halfS + 0.5)], 0.15, 0.1, '#8f8848'));
  return group(part(join(strands), 'bark', 'still'), part(join(leaves), 'moss'));
};

/** A ridge of old wood across the hollow trunk. */
const splinter: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const wood = tone('#9a6a48');
  const shapes = [bough([[-halfX, -0.9, 0], [-halfX * 0.4, -0.45, 0], [halfX * 0.3, -0.5, 0], [halfX, -0.85, 0]], () => halfS * 0.8, (_t, _a, p, out) => mottled(out, wood, p, 0.24, 1), { sides: 9, rows: 26, rough: 0.12 })];
  for (let i = 0; i < 13; i++) {
    const x = lerp(-0.9, 0.9, i / 12) * halfX;
    shapes.push(bough([[x, -1, 0], [x + 0.1, -0.4, 0.1], [x + random.range(-0.2, 0.2), random.range(-0.1, 0.12), 0.2]], (t) => 0.28 * (1 - 0.8 * t), (_t, _a, p, out) => mottled(out, tone('#c08a5c'), p, 0.2, 2), { sides: 5, rows: 5, seed: i }));
  }
  return group(part(join(shapes), 'bark', 'still'));
};

export const NATURE: Readonly<Record<string, PieceMaker>> = { bough: wideBough, spring, bignest, bracket: shelf(false), glowshelf: shelf(true), pine: pineTrunk('pine'), giantpine: pineTrunk('giant'), deadpine: pineTrunk('tower'), vinenet, splinter };

const AHEAD = new THREE.Vector3(0, 0, 1);
