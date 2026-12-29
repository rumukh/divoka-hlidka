import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import { dress } from '../../surface';
import { group, type PieceKit, type PieceMaker } from '../pieces';
import { bough, boulder, clamp, cushion, disc, join, lerp, mottled, part, skin, tone, trunk, turned, type Vec } from '../shapes';
import { cobble, ends, MOSS, rubble, STONE, type Stone } from './brook-kit';

/** Everything in the gorge that nature has made and that one can stand on: stones, logs, leaves, cliffs. */

const deep = (solid: Solid, k: PieceKit, most: number): number => Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.6, most));

/** Stones as two meshes. */
const pile = (...stones: readonly Stone[]): THREE.Object3D[] => (stones.length === 0 ? [] : [part(join(stones.flatMap((stone) => stone.rock)), 'rock'), part(join(stones.map((stone) => stone.moss)), 'moss')]);

/** A round boulder in the brook with a thick cap of moss. */
const mossstone: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  // A smaller stone leans on it, and something green grows in between.
  const side = random.pick([-1, 1]);
  const tall = deep(solid, k, 7);
  const g = group(...pile(cobble(halfX + 0.04, halfS + 0.04, tall, random, { bulge: 0.6, edge: 0.5, drop: 1.1 }), rubble([side * (halfX + 0.7), -tall * 0.55 - 0.4, random.range(-0.4, 0.5) * halfS], random.range(0.6, 1), random.range(0.6, 0.9), 1.5, random)));
  k.grow('fern_a', [-side * halfX * 0.72, -0.12, -halfS * 0.72], random.range(0.2, 0.3));
  k.grow('grass_a', [side * halfX * 0.7, -0.1, -halfS * 0.76], random.range(0.35, 0.5));
  return g;
};

/** A wet log that turns in the water. What turns is the child called `barrel`. */
const roller: PieceMaker = (solid, k) => {
  const { random } = k;
  const across = solid.halfX > solid.halfS;
  const [half, wide] = across ? [solid.halfX, solid.halfS] : [solid.halfS, solid.halfX];
  const r = Math.max(wide * 1.06, 1.1);
  const seed = random.range(0, 40);
  const bark = tone('#7d5636');
  const at = (t: number, y = 0, z = 0): Vec => (across ? [t * half, y, z] : [z, y, -t * half]);
  const inner = new THREE.Group();
  inner.name = 'barrel';
  inner.position.y = -r;
  inner.userData.radius = r;
  inner.userData.across = across;
  const shapes = [bough([at(-1), at(-0.3), at(0.4), at(1)], (t) => r * (1 + 0.035 * Math.sin(t * 9 + seed)) * (0.98 + 0.03 * t), (_t, a, p, out) => {
    mottled(out, bark, p, 0.28, 0.8, seed);
    // Long cracks, and bare wood where the bark has come off.
    const crack = fbm(Math.cos(a) * 2.6 + seed, (across ? p.x : p.z) * 0.35, Math.sin(a) * 2.6, 3);
    if (crack > 0.12) out.lerp(tone('#c08a56'), Math.min(0.8, (crack - 0.12) * 4));
    out.multiplyScalar(0.86);
  }, { sides: 22, rows: Math.round(half * 4) + 4, rough: 0.05, seed })];
  for (let i = 0; i < 4; i++) {
    const a = i * 1.7 + seed;
    const t = random.range(-0.75, 0.75);
    const [cy, cz] = [Math.cos(a), Math.sin(a)];
    shapes.push(bough([at(t, cy * r * 0.8, cz * r * 0.8), at(t + 0.02, cy * (r + 0.18), cz * (r + 0.18)), at(t + 0.05, cy * (r + 0.42), cz * (r + 0.42))], (s) => 0.24 - 0.09 * s, (_t, _a, p, out) => mottled(out, bark, p), { sides: 7, rows: 4 }));
  }
  inner.add(part(join(shapes), 'bark', 'still'), part(join(ends(at(-1), at(1), r)), 'wood'));
  // Moss goes round and round with it: so one sees that it turns.
  const pads: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(half * 1.6); i++) {
    const a = random.range(0, 6.28);
    const t = random.range(-0.86, 0.86);
    const pad = cushion(random.range(0.45, 0.95), random.range(0.4, 0.75), random, tone(MOSS), { y: r - 0.05, thick: 0.1, lift: (x, z) => -((across ? z : x) ** 2) / (r * 1.8) });
    pad.applyMatrix4(across ? new THREE.Matrix4().makeRotationX(a).setPosition(t * half, 0, 0) : new THREE.Matrix4().makeRotationZ(a).setPosition(0, 0, -t * half));
    pads.push(pad);
  }
  inner.add(part(join(pads), 'moss'));
  return group(inner);
};

/** Outline of a maple leaf: distance from its middle in a direction, 0 = the tip, 1 = the longest. */
function maple(a: number): number {
  const turn = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  let r = 0.62;
  for (const [at, wide, long] of [[0, 0.3, 1], [0.95, 0.3, 0.98], [1.85, 0.34, 0.86]] as const) r = Math.max(r, long * (1 - 0.42 * Math.min(1, Math.abs(turn - at) / wide) ** 1.3));
  // Small teeth, and the stalk in its bay.
  r *= 1 + 0.045 * Math.sin(a * 30);
  return turn > 2.7 ? lerp(r, 0.3, (turn - 2.7) / 0.44) : r;
}

/** A maple leaf as large as a raft. */
const leaf: PieceMaker = (solid, k) => {
  const { random } = k;
  const size = solid.halfX * 1.16;
  const turn = random.range(-0.6, 0.6);
  const [bright, dark] = random.pick([['#f08a1e', '#c8401c'], ['#e8541e', '#a8281c'], ['#f4b12c', '#d8691c']]).map((color) => tone(color)) as [THREE.Color, THREE.Color];
  const sides = 90;
  const blade = (y: number, light: number): THREE.BufferGeometry => skin(5, sides, (i, n, out) => {
    const a = (n / sides) * Math.PI * 2;
    const share = [0.001, 0.3, 0.6, 0.86, 1][i] as number;
    const r = maple(a - Math.PI / 2) * size * share;
    // Its edge is turned up like that of a boat.
    out.set(Math.cos(a + turn) * r, y + 0.3 * share ** 4 - 0.03 + 0.04 * Math.sin(a * 5) * share, Math.sin(a + turn) * r);
  }, (i, n, p, out) => {
    const a = (n / sides) * Math.PI * 2 - Math.PI / 2;
    const vein = Math.max(...[0, 0.95, -0.95, 1.85, -1.85].map((at) => Math.cos(a - at) ** 60));
    mottled(out, bright, p, 0.2, 1.2).lerp(dark, clamp(i * 0.17 + 0.2 * fbm(p.x, 2, p.z, 2), 0, 0.85));
    out.lerp(tone('#ffe08a'), 0.55 * vein * (1 - i * 0.12)).multiplyScalar(light);
  });
  const stalk = bough([[Math.sin(turn) * -0.2, 0.06, 0.2], [-Math.sin(turn) * size * 0.6, 0.12, size * 0.75], [-Math.sin(turn) * size * 0.9, 0.5, size * 1.15]], (t) => 0.09 - 0.03 * t, (_t, _a, _p, out) => out.copy(dark), { sides: 6, rows: 9, rough: 0 });
  return group(part(join([blade(0, 1), stalk]), 'petal'));
};

/** A lily pad, sometimes with a flower. */
const lily: PieceMaker = (solid, k) => {
  const g = new THREE.Group();
  const pad = dress(k.assets.clone('lilypad_a'));
  pad.scale.setScalar((solid.halfX * 2) / 3.3);
  pad.position.y = -0.1;
  pad.rotation.y = k.random.range(0, 6.28);
  g.add(pad);
  if (k.random.next() < 0.4) {
    const bud = dress(k.assets.clone('lotus_b'));
    bud.scale.setScalar(0.7);
    bud.position.set(solid.halfX * 0.8, -0.1, -solid.halfS * 0.7);
    g.add(bud);
  }
  return g;
};

/** A fallen trunk that leads up like a ramp, with fungi for steps. */
const fallen: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS, riseS } = solid;
  const r = halfX * 1.08;
  const seed = random.range(0, 40);
  const bark = tone('#77593f');
  const at = (t: number, y = 0, x = 0): Vec => [x, riseS * halfS * t - r + y, -halfS * t];
  const g = group(
    part(join([
      bough([at(-1.16, -0.5), at(-0.4), at(0.3, 0.06), at(1.08)], (t) => r * (1.08 - 0.12 * t), (_t, a, p, out) => mottled(out, bark, p, 0.26, 0.7, seed).multiplyScalar(0.72 + 0.35 * Math.max(0, Math.sin(a))), { sides: 20, rows: 40, rough: 0.07, seed, flat: 0.12 }),
      // What is left of its branches.
      ...[-0.62, -0.1, 0.35, 0.74].map((t, i) => {
        const side = i % 2 ? 1 : -1;
        return bough([at(t, 0.1, 0), at(t + 0.05, 0.6, side * (r + 0.7)), at(t + 0.14, 1.5, side * (r + 1.9))], (s) => 0.3 * (1 - 0.7 * s), (_t, _a, p, out) => mottled(out, bark, p), { sides: 8, rows: 9, seed: i });
      }),
    ]), 'bark', 'still'),
    part(join(ends(at(-1.16, -0.5), at(1.08), r * 1.06, r * 0.95)), 'wood'),
  );
  const pads: THREE.BufferGeometry[] = [];
  for (let t = -0.9; t < 0.95; t += random.range(0.16, 0.3)) pads.push(cushion(halfX * random.range(0.6, 0.95), random.range(0.8, 1.7), random, tone(MOSS), { y: -0.02, thick: 0.1, x: random.range(-0.2, 0.2), z: -halfS * t, lift: (x, z) => -riseS * z - (x * x) / (r * 3) }));
  g.add(part(join(pads), 'moss'));
  for (let i = 0; i < 6; i++) k.grow(random.pick(['fern_a', 'grass_a']), at(random.range(-0.9, 0.9), r - 0.2, random.pick([-1, 1]) * halfX * 0.8), random.range(0.22, 0.4));
  return g;
};

/** Rows of stones and hanging ferns on the face of a cliff that looks back at whoever comes. `out`: how far the stones reach beyond it. */
function dressFace(g: THREE.Group, solid: Solid, k: PieceKit, tall: number, out: number, clear: (x: number) => boolean): void {
  const { random } = k;
  const { halfX, halfS } = solid;
  const stones: Stone[] = [];
  for (let i = 0; i < Math.round(halfX * tall * 0.17); i++) {
    const x = random.range(-halfX, halfX);
    const y = -random.range(0.14, 1) * tall;
    if (!clear(x)) continue;
    const r = random.range(0.8, 2.1);
    stones.push(rubble([x, y - r * 0.5, halfS - r * 0.5 + out], r * random.range(1, 1.5), r, r * 1.3, random, random.range(-0.3, 0.3)));
    if (random.next() < 0.45) k.grow('fern_a', [x + random.range(-0.5, 0.5), y + r * 0.42, halfS + out + r * 0.2], random.range(0.3, 0.5));
  }
  if (stones.length > 0) g.add(...pile(...stones));
  for (let x = -halfX + 0.8; x < halfX - 0.6; x += random.range(1.6, 3)) if (clear(x)) k.grow(random.pick(['fern_a', 'fern_a', 'bush_a', 'grass_b']), [x, -0.3, halfS + 0.1], random.range(0.3, 0.55), { tilt: 0.5 });
}

/** A step in the rock across the whole gorge. `climbed`: its face is a carpet of moss that one can climb. */
const crag = (climbed: boolean): PieceMaker => (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = deep(solid, k, 26);
  const g = group(...pile(cobble(halfX, halfS, tall, random, { square: 9, edge: 0.5, bulge: climbed ? 0.05 : 0.35, rough: climbed ? 0.14 : 0.5, wet: 0.3, sides: 110, drop: climbed ? 1 : 1.9, thick: 0.06 })));
  if (climbed) {
    // Moss hangs down in strips; it is thick enough for her claws.
    const strips: THREE.BufferGeometry[] = [];
    for (let x = -halfX + 0.8; x < halfX - 0.6; x += random.range(1.1, 1.9)) {
      const long = random.range(0.45, 1) * tall;
      const wide = random.range(0.6, 1.15);
      const shift = random.range(0, 50);
      strips.push(skin(12, 6, (i, n, out) => {
        const t = i / 11;
        const u = (n / 6) * 2 - 1;
        const w = wide * (0.75 + 0.4 * fbm(t * 3 + shift, 0, 0, 2)) * (1 - 0.7 * t ** 3);
        out.set(x + u * w + 0.3 * Math.sin(t * 4 + shift), -0.15 - t * long, halfS + 0.06 + 0.24 * (1 - u * u) * (0.6 + 0.5 * fbm(t * 7 + shift, u * 2, 0, 2)));
      }, (i, _n, p, out) => mottled(out, tone(MOSS), p, 0.3, 0.8, shift).multiplyScalar(1.05 - i * 0.045), true));
    }
    g.add(part(join(strips), 'moss'));
    for (let i = 0; i < Math.round(halfX * tall * 0.12); i++) k.grow('bush_a', [random.range(-halfX, halfX) * 0.96, random.range(-tall + 0.8, -0.7), halfS + 0.2], random.range(0.2, 0.36), { tilt: 1.3 });
  }
  dressFace(g, solid, k, tall, climbed ? -0.35 : 0.25, () => true);
  // On its top the way goes on: trodden earth in the middle, cushions and ferns on both sides.
  if (halfS > 4) {
    g.add(part(cushion(3.7, halfS - 0.1, random, tone('#8a7350'), { y: 0.02, thick: 0.05, square: 7 }), 'rock'));
    const pads: THREE.BufferGeometry[] = [];
    for (let i = 0; i < halfX * halfS * 0.34; i++) {
      const x = random.pick([-1, 1]) * (4 + (Math.min(halfX, 13) - 4.4) * random.next());
      const z = random.range(-halfS + 0.6, halfS - 0.8);
      const r = random.range(0.4, 1.2);
      pads.push(cushion(r, r * random.range(0.7, 1.2), random, tone(random.pick([MOSS, '#8fa832', '#6b8626', '#98a03a'])), { x, y: 0.02, z, thick: random.range(0.1, 0.26) }));
      if (random.next() < 0.6) k.grow(random.pick(['fern_a', 'grass_a', 'grass_b']), [x + random.range(-0.6, 0.6), 0, z + random.range(-0.6, 0.6)], random.range(0.24, 0.5));
    }
    g.add(part(join(pads), 'moss'));
  }
  return g;
};

/** A shelf of rock that grows out of the cliff behind it. */
const ledge: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const g = group(...pile(
    cobble(halfX, halfS, 1.7, random, { square: 3.6, bulge: 0.12, edge: 0.4, wet: 0.2, drop: 1.3 }),
    rubble([0, -3, -halfS * 0.45], halfX * 0.8, halfS * 0.75, 2.6, random, 0),
    rubble([random.range(-0.6, 0.6), -4.4, -halfS * 0.8], halfX * 0.55, halfS * 0.5, 2, random, 0),
  ));
  for (const x of [-0.8, 0.75]) k.grow('fern_a', [x * halfX, -0.25, halfS * 0.75], random.range(0.24, 0.36), { tilt: 0.4 });
  return g;
};

/** A tower of rock down to the ground. */
const tower: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = deep(solid, k, 20);
  const g = group(...pile(cobble(halfX, halfS, tall, random, { square: 3.4, bulge: 1.1, rough: 0.6, edge: 0.5, wet: 0.2, sides: 60, drop: 2 })));
  dressFace(g, solid, k, tall, 0.5, () => true);
  return g;
};

/** A dead tree without a top, overgrown with moss. */
const snag: PieceMaker = (solid, k) => {
  const { random } = k;
  const r = solid.halfS;
  const tall = solid.top - solid.bottom + 0.5;
  const seed = random.range(0, 50);
  const bark = tone('#80664c');
  const g = group(
    part(trunk(r, tall, (d, a, p, out) => {
      mottled(out, bark, p, 0.26, 0.7, seed).multiplyScalar(1 - 0.2 * (d / tall));
      const green = fbm(Math.cos(a) * 1.4 + seed, d * 0.22, Math.sin(a) * 1.4, 3) + 0.2 - (d / tall) * 0.1;
      if (green > 0) out.lerp(tone('#7c9430'), Math.min(0.85, green * 2.4));
    }, { foot: 0.5, footTall: Math.min(2, tall * 0.3), furrow: 0.07, furrows: 8, seed, bent: 0.06 }), 'bark', 'still'),
    part(disc([0, -0.03, 0], [0, 1, 0], r * 1.02, tone('#d8b482'), tone('#7e5a38'), 18), 'wood'),
    part(cushion(r * 0.7, r * 0.6, random, tone(MOSS), { y: 0, thick: 0.08, x: 0.2 * r }), 'moss'),
  );
  const extra: THREE.BufferGeometry[] = [];
  for (let i = 0; i < Math.round(tall / 2); i++) {
    // Broken branches at the sides and behind.
    const a = -Math.PI / 2 + (i % 2 ? 1 : -1) * random.range(0.5, 1.5);
    const y = -1.2 - i * 1.9;
    const long = random.range(0.7, 1.7);
    extra.push(bough([[Math.cos(a) * r * 0.7, y, Math.sin(a) * r * 0.7], [Math.cos(a) * (r + long * 0.6), y + 0.25, Math.sin(a) * (r + long * 0.6)], [Math.cos(a) * (r + long), y + 0.7, Math.sin(a) * (r + long)]], (t) => 0.22 * (1 - 0.6 * t), (_t, _b, p, out) => mottled(out, bark, p), { sides: 7, rows: 6, seed: i }));
  }
  if (extra.length > 0) g.add(part(join(extra), 'bark', 'still'));
  const shelves: THREE.BufferGeometry[] = [];
  const side = random.pick([-1, 1]);
  for (let i = 0; i < 4; i++) shelves.push(turned([side * r * 0.95, -1.4 - i * 0.62, r * 0.45], [[-0.14, 0.03], [-0.05, 0.36], [0.03, 0.44], [0.09, 0.3], [0.1, 0.01]], (j, _a, _p, c) => c.copy(tone(['#fff0cc', '#f2c878', '#d98a38', '#a5602c', '#9a5626'][j] as string)), { sides: 12 }));
  g.add(part(join(shelves), 'cap', 'matt'));
  k.grow('fern_a', [r * 1.4, -tall + 0.6, r], 0.45);
  k.grow('fern_a', [-r * 1.5, -tall + 0.6, r * 0.6], 0.38);
  return g;
};

/** What boulders look like from far away. */
export const FAR_BOULDER = 'brook boulder far';
/** A small cushion of moss. */
export const MOUND = 'brook mound';

/** Places something mossy beside the way: a boulder of any size as a model of its own. Returns the names. */
export function boulderModels(register: (name: string, object: THREE.Object3D) => void, random: Random): string[] {
  const rough = (deep: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, tone(deep < 0.5 ? MOSS : STONE), p, 0.24, 0.8);
  const far = group(part(join(boulder(1.15, 1.05, 1.4, rough, (p, out) => rough(0, p, out), { square: 2.4, bulge: 0.34, rough: 0.24, edge: 0.42, sides: 9 })), 'rock'));
  for (const child of far.children) child.position.y = 1.2;
  register(FAR_BOULDER, far);
  register(MOUND, group(part(turned([0, 0, 0], [[-0.05, 0.6], [0.05, 0.56], [0.14, 0.4], [0.19, 0.2], [0.2, 0.001]], (_i, _a, p, out) => mottled(out, tone(MOSS), p, 0.2, 3), { sides: 11, wobble: 0.22 }), 'moss')));
  return [0, 1, 2, 3].map((i) => {
    const name = `brook boulder ${i}`;
    const [halfX, halfZ, tall] = [[1.25, 1, 1.5], [1, 1.2, 1.15], [1.5, 1.05, 1.1], [0.95, 0.9, 1.9]][i] as [number, number, number];
    const g = group(...pile(cobble(halfX, halfZ, tall, random, { square: 2.4, bulge: 0.34, rough: 0.24, edge: 0.42, wet: 0.35, sides: 17, drop: 0.7 })));
    for (const child of g.children) child.position.y = tall * 0.86;
    register(name, g);
    return name;
  });
}

export const WILD: Readonly<Record<string, PieceMaker>> = { mossstone, roller, leaf, lily, fallen, ledge, tower, snag, cliffstep: crag(false), mosswall: crag(true) };
