import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Solid } from '../../../round/land';
import { surface } from '../../surface';
import { lantern, roundWindow } from '../houses';
import type { PieceMaker } from '../pieces';
import { board, bough, cushion, disc, join, mottled, part, skin, tone, trunk, turned, type Vec } from '../shapes';
import { cord, lashing, MOSS, Timber, TIMBER } from './brook-kit';
import { rill } from './brook-water';

/** What the beavers and the hunters have built: platforms, piles of boards, channels, belts, a lift, nets, a hut. */

const FRESH = ['#c08c4e', '#b47c42', '#cc9c5c', '#a8703a'] as const;
const DARK = '#6d4f35';

/** Boards beside each other over the whole piece, across the way. */
function floorOf(timber: Timber, halfX: number, halfZ: number, random: Random, o: { y?: number; each?: number; colors?: readonly string[]; along?: boolean } = {}): void {
  const { y = 0, each = 0.72, colors = [TIMBER, '#a87c50', '#c09762'], along = false } = o;
  const [wide, long] = along ? [halfZ, halfX] : [halfX, halfZ];
  const count = Math.max(2, Math.round((long * 2) / each));
  for (let i = 0; i < count; i++) {
    const at = -long + ((i + 0.5) * long * 2) / count;
    const size: Vec = [wide * 2 + random.range(-0.1, 0.12), 0.18, (long * 2) / count - 0.05];
    timber.plank(along ? [at, y - 0.09, 0] : [random.range(-0.04, 0.04), y - 0.09, at], along ? [size[2], size[1], size[0]] : size, random.pick(colors), { turn: random.range(-0.012, 0.012), shift: i * 1.7 });
  }
}

/** Posts with ropes between them along one side; `x`: where. */
function railing(timber: Timber, ropes: THREE.BufferGeometry[], from: Vec, to: Vec, count: number): void {
  const at = (t: number, y: number): Vec => [from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * t + y, from[2] + (to[2] - from[2]) * t];
  for (let i = 0; i < count; i++) {
    const t = i / (count - 1);
    timber.add(at(t, -0.5), at(t, 1.22), 0.13, { seed: i * 3.1, sides: 7 });
    ropes.push(lashing(at(t, 1.0), 0.17, 2));
    if (i > 0) for (const high of [0.62, 1.05]) ropes.push(cord(at((i - 1) / (count - 1), high), at(t, high), 0.16));
  }
}

/** Trestles below something high: posts to the ground, with braces. */
function trestle(timber: Timber, halfX: number, z: number, high: number, seed: number, spread = 0.7): void {
  for (const side of [-1, 1]) timber.add([side * (halfX + spread), -high - 0.4, z], [side * (halfX - 0.35), -0.3, z], 0.24, { seed: seed + side, color: '#80603f' });
  timber.add([-halfX - 0.3, -0.42, z], [halfX + 0.3, -0.42, z], 0.2, { seed, color: '#80603f' });
  for (let y = 1.6; y < high - 1; y += 3.4) {
    const w = halfX - 0.35 + ((spread + 0.35) * y) / high;
    const w2 = halfX - 0.35 + ((spread + 0.35) * Math.min(high, y + 3)) / high;
    timber.add([-w, -y, z], [w2, -Math.min(high, y + 3), z], 0.13, { seed: y, sides: 7, color: '#8d6b47' });
    timber.add([w, -y, z], [-w2, -Math.min(high, y + 3), z], 0.13, { seed: y + 1, sides: 7, color: '#8d6b47' });
  }
}

const lookout: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  floorOf(timber, halfX, halfS, random);
  for (const side of [-1, 1]) {
    railing(timber, ropes, [side * halfX, 0, halfS - 0.3], [side * halfX, 0, -halfS + 0.3], 5);
    timber.add([side * halfX * 0.8, -0.4, halfS], [side * halfX * 0.8, -0.4, -halfS - 0.3], 0.22, { seed: side * 4 });
    // Struts to the rock below its front.
    timber.add([side * halfX * 0.8, -0.5, -halfS + 0.6], [side * halfX * 0.7, -6.5, 1], 0.22, { seed: side * 7 });
    timber.add([side * halfX * 0.8, -0.5, -halfS + 3], [side * halfX * 0.7, -4, 1.6], 0.18, { seed: side * 9 });
  }
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  // An arrow shows the way: down.
  const sign = new Timber();
  sign.add([halfX + 0.7, -1, 1.4], [halfX + 0.75, 3.1, 1.4], 0.15, { seed: 5 });
  sign.plank([halfX + 0.7, 2.6, 1.58], [1.9, 0.62, 0.12], '#d8a860', { roll: -0.52 });
  sign.plank([halfX + 1.42, 2.02, 1.58], [0.62, 0.62, 0.12], '#d8a860', { roll: 0.27 });
  g.add(sign.build());
  const light = lantern({ size: 1.3 });
  light.position.set(-halfX, 1.75, halfS - 0.3);
  g.add(light);
  k.grow('fern_a', [halfX + 0.9, -0.7, halfS - 0.5], 0.5);
  k.grow('fern_a', [-halfX - 0.9, -0.7, halfS - 1.4], 0.45);
  return g;
};

const pier: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  floorOf(timber, halfX, halfS, k.random, { each: 0.62 });
  const deep = Math.min(7, -k.below + 0.4);
  for (const x of [-1, 1]) {
    for (const z of [-1, 1]) {
      timber.add([x * (halfX - 0.2) + x * 0.2, -deep, z * (halfS - 0.25)], [x * (halfX - 0.2), 0.62, z * (halfS - 0.25)], 0.2, { seed: x * 3 + z, color: '#75563b' });
      ropes.push(lashing([x * (halfX - 0.2), 0.22, z * (halfS - 0.25)], 0.23));
    }
    timber.add([x * halfX * 0.7, -0.35, halfS + 0.2], [x * halfX * 0.7, -0.35, -halfS - 0.2], 0.17, { seed: x });
  }
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'), part(cushion(0.8, 0.5, k.random, tone(MOSS), { x: halfX * 0.5, z: 0.4, thick: 0.05 }), 'moss'));
  return g;
};

/** A channel of boards on high trestles, with water in it. */
const flume: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const timber = new Timber();
  const high = -k.below;
  for (let z = -halfS; z < halfS - 0.1; z += 4) {
    const long = Math.min(4, halfS - z);
    for (let i = 0; i < 4; i++) timber.plank([-halfX + ((i + 0.5) * halfX) / 2, -0.12, z + long / 2], [halfX / 2 - 0.03, 0.2, long - 0.05], random.pick(['#8f6a45', '#9c764e', '#86623e']));
    for (const side of [-1, 1]) {
      for (const y of [0.16, 0.5]) timber.plank([side * (halfX + 0.08), y, z + long / 2], [0.14, 0.32, long - 0.04 + random.range(-0.06, 0.06)], random.pick(['#9c764e', '#a9825a', '#8d6a46']));
      timber.plank([side * (halfX + 0.24), 0.2, z + 0.4], [0.2, 1.25, 0.24], DARK);
    }
    timber.plank([0, -0.36, z + 0.4], [halfX * 2 + 0.9, 0.24, 0.26], DARK);
  }
  for (let z = halfS - 3; z > -halfS; z -= 8.6) trestle(timber, halfX, z, high, z, 1.5);
  const g = timber.build();
  const water = rill(halfX * 1.55, halfS * 2, 7);
  water.position.y = 0.05;
  g.add(water);
  const pads: THREE.BufferGeometry[] = [];
  for (let z = -halfS + 1; z < halfS; z += random.range(2, 5)) pads.push(cushion(0.16, random.range(0.4, 1.1), random, tone(MOSS), { x: random.pick([-1, 1]) * (halfX + 0.1), y: 0.66, z, thick: 0.1 }));
  g.add(part(join(pads), 'moss'));
  return g;
};

/** Piles of fresh boards as high as the piece. */
const planks: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const tall = solid.top - solid.bottom;
  const timber = new Timber();
  const layers = Math.max(2, Math.round(tall / 0.62));
  const thick = tall / layers;
  const across = Math.max(3, Math.round((halfX * 2) / 1.3));
  const wide = (halfX * 2) / across;
  let z = halfS;
  while (z > -halfS + 0.5) {
    const long = Math.min(random.range(5, 8), z + halfS);
    const middle = z - long / 2;
    const color = random.pick(FRESH);
    for (let j = 0; j < layers; j++) {
      const y = -thick * (j + 0.31);
      for (let i = 0; i < across; i++) {
        // What nobody can see is not there.
        const seen = j === 0 || i === 0 || i === across - 1 || (z === halfS && j < layers);
        if (!seen) continue;
        const x = -halfX + (i + 0.5) * wide;
        const slip = j === 0 ? 0.04 : 0.14;
        timber.plank([x + (i === 0 || i === across - 1 ? random.range(-0.06, 0.03) * Math.sign(-x) : 0), y, middle + random.range(-slip, slip)], [wide - 0.08, thick * 0.62, long - 0.12 + (j === 0 ? 0 : random.range(-0.3, 0.2))], random.next() < 0.6 ? color : random.pick(FRESH), { shift: i * 1.3 + j });
      }
      // Laths keep the layers apart, so that the wood dries.
      if (j > 0) for (const e of [-0.44, 0, 0.44]) timber.plank([0, y + thick / 2, middle + e * long], [halfX * 2 + 0.06, thick * 0.38, 0.26], DARK);
    }
    z -= long;
  }
  return timber.build();
};

/** A high platform of boards on posts. */
const scaffold: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  floorOf(timber, halfX, halfS, random, { each: 0.8 });
  const high = -k.below;
  for (let z = halfS - 0.8; z > -halfS; z -= 6.2) trestle(timber, halfX, z, high, z + 40, 0.4);
  for (const x of [-0.6, 0.6]) timber.add([x * halfX, -0.36, halfS + 0.2], [x * halfX, -0.36, -halfS - 0.2], 0.2, { seed: x * 9 });
  const side = solid.x <= 0 ? -1 : 1;
  railing(timber, ropes, [side * (halfX - 0.1), 0, halfS - 0.4], [side * (halfX - 0.1), 0, -halfS + 0.4], Math.max(3, Math.round(halfS / 2)));
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  return g;
};

/** A terrace with a wall of logs in front, across the whole building site. */
const terrace: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const tall = Math.max(solid.top - solid.bottom - 1, Math.min(12, -k.below + 0.5));
  const timber = new Timber();
  floorOf(timber, halfX, halfS, random, { each: 0.85 });
  const r = 0.52;
  for (let y = 0.2 + r; y < tall + 0.4; y += r * 1.86) {
    let x = -halfX - 0.4;
    while (x < halfX) {
      const long = Math.min(random.range(6, 11), halfX + 0.4 - x);
      timber.add([x, -y, halfS - r * 0.75], [x + long, -y + random.range(-0.05, 0.05), halfS - r * 0.75], r * random.range(0.9, 1.06), { seed: x + y * 3, sides: 9, color: random.pick(['#8a6744', '#7d5c3e', '#93704c']) });
      x += long;
    }
  }
  for (let x = -halfX + 1.4; x <= halfX - 1; x += 5.2) timber.add([x, -tall - 0.4, halfS + 0.36], [x + random.range(-0.15, 0.15), 0.5, halfS + 0.3], 0.34, { seed: x, color: '#6f5038' });
  return timber.build();
};

/** Slats that travel along on rollers. The child called `slats` is moved by the scenery. */
const conveyor: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const timber = new Timber();
  for (const side of [-1, 1]) {
    timber.plank([side * (halfX + 0.16), -0.05, 0], [0.26, 0.5, halfS * 2 + 0.5], DARK);
    for (let z = -halfS + 0.6; z < halfS; z += 3.4) timber.plank([side * (halfX + 0.16), -0.6, z], [0.3, 0.9, 0.34], '#5e442e');
  }
  for (const end of [-1, 1]) timber.add([-halfX, -0.32, end * halfS], [halfX, -0.32, end * halfS], 0.32, { seed: end, color: '#8a6744' });
  const g = timber.build();
  const each = 0.86;
  const count = Math.round((halfS * 2) / each);
  const slat = board([0, 0, 0], [halfX * 2 - 0.06, 0.16, each - 0.12], tone('#c9a068'), { bevel: 0.04 });
  const slats = new THREE.InstancedMesh(slat, surface('wood'), count);
  slats.name = 'slats';
  slats.userData.own = true;
  slats.userData.speed = solid.belt?.s ?? 0;
  slats.userData.long = halfS * 2;
  slats.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tone(i % 4 === 0 ? '#ffffff' : k.random.pick(['#e8dcc8', '#d8c8b0', '#f0e4d0'])).toArray(colors, i * 3);
  slats.instanceColor = new THREE.InstancedBufferAttribute(colors, 3);
  slats.frustumCulled = false;
  g.add(slats);
  return g;
};

/** A platform on four ropes. The long rope above it is the child called `rope`: the scenery makes it shorter. */
const lift: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const timber = new Timber();
  floorOf(timber, halfX, halfS, k.random, { each: 0.66, colors: FRESH });
  for (const x of [-1, 1]) timber.plank([x * halfX * 0.72, -0.32, 0], [0.3, 0.3, halfS * 2 + 0.2], DARK);
  const ropes: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    ropes.push(cord([x * (halfX - 0.15), -0.1, z * (halfS - 0.15)], [0, 3.6, 0], 0, 0.055));
    ropes.push(lashing([x * (halfX - 0.15), 0.06, z * (halfS - 0.15)], 0.12, 2));
  }
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  const rope = part(bough([[0, 0, 0], [0, 0.5, 0], [0, 1, 0]], () => 0.08, (t, _a, _p, out) => out.copy(tone('#c8aa72')).multiplyScalar(0.8 + 0.2 * Math.sin(t * 90)), { sides: 6, rows: 24, rough: 0 }), 'cloth');
  rope.name = 'rope';
  rope.position.y = 3.6;
  g.add(rope);
  return g;
};

/** A mast with pegs to climb. */
const mast: PieceMaker = (solid) => {
  const r = solid.halfS;
  const tall = solid.top - solid.bottom;
  const pegs = new Timber();
  for (let y = 0.7; y < tall - 0.6; y += 0.95) {
    const a = (Math.round(y / 0.95) % 2 ? 1 : -1) * 0.62 + Math.PI / 2;
    pegs.add([Math.cos(a) * r * 0.6, -y, Math.sin(a) * r * 0.6], [Math.cos(a) * (r + 0.42), -y + 0.06, Math.sin(a) * (r + 0.42)], 0.1, { seed: y, sides: 6, color: '#8f6c46' });
  }
  const g = pegs.build();
  g.add(part(trunk(r, tall, (_d, _a, p, out) => mottled(out, tone('#a47a50'), p, 0.2, 0.8), { foot: 0.2, furrow: 0.03, bent: 0.02 }), 'bark', 'still'), part(disc([0, -0.03, 0], [0, 1, 0], r, tone('#e8c48e'), tone('#8d623a'), 16), 'wood'));
  g.add(part(join([lashing([0, -0.6, 0], r * 1.04, 4), lashing([0, -tall * 0.55, 0], r * 1.04, 4)]), 'cloth'));
  return g;
};

/** A net of the hunters between four posts: it throws back whatever falls into it. */
const drynet: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const high = -k.below;
  const timber = new Timber();
  const ropes: THREE.BufferGeometry[] = [];
  const corner = (x: number, z: number): Vec => [x * (halfX + 0.25), 0.12, z * (halfS + 0.25)];
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    timber.add([x * (halfX + 0.7), -high - 0.3, z * (halfS + 0.6)], [x * (halfX + 0.25), 0.9, z * (halfS + 0.25)], 0.17, { seed: x + z * 3, sides: 7, color: '#7d6a4a' });
    ropes.push(lashing(corner(x, z), 0.22, 3));
  }
  const cells = 8;
  const dip = (u: number, v: number): number => -0.34 * (1 - u * u) * (1 - v * v);
  for (let i = 0; i <= cells; i++) {
    const u = (i / cells) * 2 - 1;
    const edge = i === 0 || i === cells;
    const line = (flip: boolean): Vec[] => [-1, -0.5, 0, 0.5, 1].map((v) => (flip ? [v * halfX, dip(v, u) + 0.05, u * halfS] : [u * halfX, dip(u, v) + 0.05, v * halfS]));
    for (const flip of [false, true]) ropes.push(bough(line(flip), () => (edge ? 0.085 : 0.042), (t, _a, _p, out) => out.copy(tone(edge ? '#d8bd86' : '#c4ab78')).multiplyScalar(0.8 + 0.2 * Math.sin(t * 120)), { sides: 5, rows: 14, rough: 0 }));
  }
  const g = timber.build();
  g.add(part(join(ropes), 'cloth'));
  // Corks, an old boot and the only fish that they have ever caught: its bones.
  const corks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const t = (i / 12) * 4;
    const u = (t % 1) * 1.7 - 0.85;
    const [x, z] = [[u, -1], [1, u], [-u, 1], [-1, -u]][Math.floor(t)] as [number, number];
    corks.push(turned([x * (halfX + 0.02), -0.05, z * (halfS + 0.02)], [[-0.14, 0.04], [-0.1, 0.15], [0.1, 0.15], [0.14, 0.04]], (_i, _a, _p, out) => out.copy(tone(i % 2 ? '#e0503a' : '#f2e6cf')), { sides: 8 }));
  }
  g.add(part(join(corks), 'skin'), trinket(random.next() < 0.5, [halfX * 0.4, -0.35, halfS + 0.12]));
  return g;
};

/** Something that hangs from a net: a boot, or the bones of a fish. */
function trinket(boot: boolean, at: Vec): THREE.Object3D {
  const g = new THREE.Group();
  g.position.set(...at);
  g.add(part(cord([0, 0.35, 0], [0, 0, 0], 0, 0.03), 'cloth'));
  if (boot) {
    const leg = turned([0, -0.85, 0], [[-0.16, 0.01], [-0.12, 0.22], [0.2, 0.2], [0.75, 0.24], [0.84, 0.25], [0.8, 0.2]], (i, _a, p, out) => mottled(out, tone(i > 3 ? '#4f5a34' : '#6b7440'), p, 0.2, 2), { sides: 12 });
    const toe = turned([0.22, -0.87, 0], [[-0.14, 0.01], [-0.1, 0.24], [0.06, 0.22], [0.16, 0.08], [0.17, 0.01]], (_i, _a, p, out) => mottled(out, tone('#6b7440'), p, 0.2, 2), { sides: 12, wideX: 1.4 });
    g.add(part(join([leg, toe]), 'skin'));
    return g;
  }
  const bones: THREE.BufferGeometry[] = [bough([[0, 0, 0], [0.04, -0.7, 0], [0, -1.35, 0]], () => 0.045, (_t, _a, _p, out) => out.copy(tone('#f6f0dc')), { sides: 6, rows: 8, rough: 0 })];
  for (let i = 0; i < 5; i++) {
    const w = 0.34 - i * 0.045;
    bones.push(bough([[-w, -0.42 - i * 0.16 - 0.1, 0], [0.03, -0.42 - i * 0.16, 0], [w, -0.42 - i * 0.16 - 0.1, 0]], () => 0.03, (_t, _a, _p, out) => out.copy(tone('#f6f0dc')), { sides: 5, rows: 7, rough: 0 }));
  }
  bones.push(turned([0, -0.2, 0], [[-0.24, 0.02], [-0.1, 0.24], [0.06, 0.2], [0.2, 0.03]], (_i, _a, _p, out) => out.copy(tone('#f6f0dc')), { sides: 10, wideZ: 0.4 }), board([0, -1.42, 0], [0.5, 0.18, 0.05], tone('#f6f0dc'), { bevel: 0.02 }));
  g.add(part(join(bones), 'skin'));
  return g;
}

/** The fishing hut of the hunters; she lands on its flat roof. */
const hutroof: PieceMaker = (solid, k) => {
  const { halfX, halfS } = solid;
  const { random } = k;
  const high = -k.below;
  const timber = new Timber();
  floorOf(timber, halfX + 0.35, halfS + 0.35, random, { each: 0.7, colors: ['#8c7a50', '#7d6c46', '#9a875a'] });
  const wall = (count: number, make: (t: number) => { at: Vec; size: Vec }): void => {
    for (let i = 0; i < count; i++) {
      const { at, size } = make((i + 0.5) / count);
      timber.plank(at, size, random.pick(['#97804f', '#87723f', '#a38c5c', '#7c6a40']), { shift: i * 2.1 });
    }
  };
  const [w, d] = [halfX - 0.5, halfS - 0.6];
  wall(15, (t) => ({ at: [-w + t * w * 2, -high / 2 - 0.2, d], size: [(w * 2) / 15 - 0.04, high - 0.2 + random.range(-0.15, 0.1), 0.2] }));
  for (const side of [-1, 1]) wall(14, (t) => ({ at: [side * w, -high / 2 - 0.2, -d + t * d * 2], size: [0.2, high - 0.2, (d * 2) / 14 - 0.04] }));
  for (const x of [-1, 1]) for (const z of [-1, 1]) timber.add([x * w, -high - 0.4, z * d], [x * (w + 0.05), 0.5, z * (d + 0.05)], 0.26, { seed: x * 2 + z, color: '#5f5134' });
  for (const y of [-0.5, -high * 0.45]) timber.plank([0, y, d + 0.16], [w * 2, 0.26, 0.16], '#5f5134');
  // A door that is too small for Nimrod.
  timber.plank([-1.7, -high + 1.75, d + 0.18], [1.9, 3.5, 0.14], '#6d5a34');
  for (const y of [0.7, 2.7]) timber.plank([-1.7, -high + y, d + 0.28], [1.7, 0.22, 0.1], '#4c4028');
  const g = timber.build();
  const window = roundWindow(0.95, { frame: '#5f5134', box: true });
  window.position.set(1.9, -high * 0.52, d + 0.24);
  g.add(window);
  // A fish of tin above the door, and a stove pipe.
  const fish = skin(3, 18, (i, n, out) => {
    const a = (n / 18) * Math.PI * 2;
    const r = [0.001, 0.6, 1][i] as number;
    const tail = Math.cos(a) < -0.75 ? 1.55 : 1;
    out.set(Math.cos(a) * 1.25 * r * tail, Math.sin(a) * 0.5 * r * (tail > 1 ? 1.4 : 1), 0.06 - i * 0.02);
  }, (i, n, _p, out) => out.copy(tone(i > 1 ? '#8a9a9c' : '#c4d0cc')).multiplyScalar(n % 2 ? 1 : 0.92));
  const tin = part(fish, 'metal');
  tin.position.set(0.2, -high * 0.3, d + 0.4);
  tin.rotation.z = 0.12;
  g.add(tin, part(turned([halfX - 1.1, 0, -halfS + 1.1], [[-0.4, 0.28], [1.5, 0.27], [1.56, 0.4], [1.7, 0.42], [2, 0.04]], (i, _a, p, out) => mottled(out, tone(i > 1 ? '#5c5a58' : '#74706c'), p, 0.2, 2), { sides: 12 }), 'metal'));
  k.grow('grass_b', [w + 0.6, -high, d + 0.4], 0.9);
  k.grow('fern_a', [-w - 0.5, -high, d + 0.7], 0.6);
  return g;
};

export const BUILT: Readonly<Record<string, PieceMaker>> = { lookout, pier, flume, planks, scaffold, terrace, conveyor, lift, mast, drynet, hutroof };

const matrix = new THREE.Matrix4();

/** Moves what moves on the building site by itself. `gantry`: real height from which the lift hangs. */
export function runWorks(solid: Solid, root: THREE.Object3D, now: number, gantry: number): void {
  if (solid.look === 'conveyor') {
    const slats = root.getObjectByName('slats') as THREE.InstancedMesh | undefined;
    if (!slats) return;
    const { speed, long } = slats.userData as { speed: number; long: number };
    for (let i = 0; i < slats.count; i++) {
      const z = (((i / slats.count) * long - speed * now) % long + long) % long;
      slats.setMatrixAt(i, matrix.makeTranslation(0, -0.08, z - long / 2));
    }
    slats.instanceMatrix.needsUpdate = true;
  } else if (solid.look === 'lift') {
    const rope = root.getObjectByName('rope');
    if (!rope) return;
    rope.scale.y = Math.max(0.1, gantry - root.position.y - 3.6);
    rope.updateMatrix();
  }
}
