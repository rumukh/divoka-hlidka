import * as THREE from 'three';

import { Random } from '../../../core/rng';
import { Powder } from '../powder';
import { board, bough, boulder, cushion, disc, join, lerp, mottled, part, tone, turned, type Vec } from '../shapes';
import type { CoverMaker, DangerMaker, SwitchMaker } from '../things';
import { WINTER_DANGERS } from '../winter-dangers';
import { snowCover } from '../winter-pieces';
import { bar, bare, METALS } from './cable-pieces';

/** What swings, stamps, turns and steams in round 8, what gives a signal there, and where one can hide from an eagle. */

const { IRON, DARK, YELLOW, CREAM } = METALS;
const SNOW = tone('#ffffff');
const RED = tone('#d3352a');
const TAU = Math.PI * 2;

const flat = (color: THREE.Color) => (_t: unknown, _a: unknown, _p: unknown, out: THREE.Color): THREE.Color => out.copy(color);
/** Yellow and black stripes across something `long` wide. */
const stripes = (long: number, at: (x: number) => Vec, size: Vec): THREE.BufferGeometry[] => {
  const count = Math.max(4, Math.round(long / 0.5));
  return Array.from({ length: count }, (_, i) => board(at(lerp(-long / 2, long / 2, (i + 0.5) / count)), [long / count, size[1], size[2]], i % 2 ? DARK : YELLOW, { bevel: 0.02 }));
};

/** A beam of a pylon that reaches across the cable car, just above its roof. */
const catwalk: DangerMaker = (d) => {
  const [deep, wide, high] = d.size;
  const root = new THREE.Group();
  root.add(part(join(stripes(wide * 2, (x) => [x, 0, 0], [0, high * 2, deep * 1.5])), 'claw'));
  // A lamp on it, and a board that swings below.
  root.add(part(turned([0, high + 0.16, 0], [[-0.2, 0.16], [0, 0.22], [0.16, 0.16], [0.24, 0.01]], flat(tone('#ff6a3a')), { sides: 12 }), 'window'));
  root.add(part(cushion(wide * 0.9, deep * 0.8, new Random(`catwalk${d.id}`), SNOW, { y: high - 0.02, thick: 0.12, square: 6 }), 'snow'));
  return { root };
};

/** A tin bucket on a long rope. The other end of the rope hangs still. */
const bucket: DangerMaker = (d) => {
  const r = d.size[0];
  const long = 15;
  const root = new THREE.Group();
  const swing = new THREE.Group();
  const tin = tone('#9fb0c0');
  swing.add(part(join([
    turned([0, 0, 0], [[-r * 0.86, 0.02], [-r * 0.86, r * 0.62], [-r * 0.6, r * 0.7], [r * 0.52, r * 0.94], [r * 0.6, r * 1.02], [r * 0.68, r * 0.94], [r * 0.5, r * 0.84]], (_i, _a, p, out) => mottled(out, tin, p, 0.16, 1.4), { sides: 20 }),
    ...[-0.34, 0.22].map((y) => turned([0, y * r, 0], [[-0.05, r * 0.76], [0, r * 0.88], [0.05, r * 0.78]], flat(DARK), { sides: 20 })),
    bough([[-r * 0.94, r * 0.5, 0], [-r * 0.6, r * 1.5, 0], [0, r * 1.86, 0], [r * 0.6, r * 1.5, 0], [r * 0.94, r * 0.5, 0]], () => 0.05, flat(DARK), { sides: 6, rows: 16, rough: 0 }),
  ]), 'metal'));
  swing.add(part(turned([0, r * 0.42, 0], [[-0.1, r * 0.84], [0.2, r * 0.7], [0.5, r * 0.3], [0.56, 0.01]], flat(SNOW), { sides: 14, wobble: 0.2, seed: d.id }), 'snow'));
  swing.add(part(bough([[0, r * 1.8, 0], [0, long * 0.5, 0], [0, long, 0]], () => 0.05, (t, _a, _p, out) => out.copy(tone('#d9c08a')).multiplyScalar(0.8 + 0.2 * Math.sin(t * 260)), { sides: 5, rows: 12, rough: 0 }), 'cloth'));
  root.add(swing);
  const { x = 0, period = 4, phase = 0 } = d.move ?? {};
  return { root, update: (_power, _turn, now) => void (swing.rotation.z = Math.asin(Math.max(-0.9, Math.min(0.9, (x * Math.sin((now / period + phase) * TAU)) / long)))) };
};

/** Steam out of leaks at both sides of a belt. */
const steam: DangerMaker = (d) => {
  const [deep, wide, high] = d.size;
  const root = new THREE.Group();
  const iron: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    iron.push(bough([[side * (wide + 0.4), -high - 0.2, 0], [side * (wide + 0.4), -0.1, 0], [side * (wide + 0.3), 0.24, 0], [side * (wide - 0.1), 0.26, 0]], () => 0.17, (_t, _a, p, out) => mottled(out, tone('#c47a4a'), p, 0.14), { sides: 9, rows: 12, rough: 0 }));
    iron.push(turned([0, 0, 0], [[-0.12, 0.19], [0, 0.27], [0.16, 0.24], [0.18, 0.12]], flat(DARK), { sides: 10 }).applyMatrix4(new THREE.Matrix4().makeRotationZ((side * Math.PI) / 2)).translate(side * (wide - 0.2), 0.26, 0));
  }
  root.add(part(join(iron), 'metal'));
  const jets = [-1, 1].map((side) => {
    const jet = new Powder({ count: 46, box: [0.5, wide * 1.7, 0.5], size: 0.8, mode: 'fall', speed: 15, color: '#ffffff' });
    jet.mesh.rotation.z = (-side * Math.PI) / 2;
    jet.mesh.position.set(-side * wide * 0.7, 0.24, 0);
    root.add(jet.mesh);
    return jet;
  });
  const mist = new Powder({ count: 18, box: [wide, high * 1.7, deep], size: 0.8, mode: 'cloud', speed: 12, color: '#eef4ff' });
  mist.mesh.position.y = -high;
  root.add(mist.mesh);
  return {
    root,
    update(power, _turn, _now, dt) {
      const on = power === 2;
      for (const jet of jets) jet.power = THREE.MathUtils.damp(jet.power, on ? 1 : power * 0.22, on ? 20 : 7, dt);
      mist.power = THREE.MathUtils.damp(mist.power, on ? 0.9 : 0, on ? 12 : 4, dt);
    },
  };
};

/** A stamp of iron that goes up and down. */
const piston: DangerMaker = (d) => {
  const [deep, wide, high] = d.size;
  const root = new THREE.Group();
  root.add(part(join([board([0, 0, 0], [wide * 2, high * 2 - 0.3, deep * 2], tone('#5a6675'), { bevel: 0.14 }), ...[-0.5, 0.5].flatMap((t) => [bar([t * wide * 1.3, high - 0.2, 0], [t * wide * 1.3, 12, 0], 0.3, tone('#aeb9c6')), turned([t * wide * 1.3, high + 0.1, 0], [[-0.3, 0.5], [0.1, 0.5], [0.2, 0.34]], flat(DARK), { sides: 12 })])]), 'metal'));
  root.add(part(join([...stripes(wide * 2, (x) => [x, -high + 0.14, 0], [0, 0.3, deep * 2 + 0.06])]), 'claw'));
  return { root };
};

/** A connecting rod that goes round and round. */
const crank: DangerMaker = (d) => {
  const [half, , high] = d.size;
  const root = new THREE.Group();
  const iron = [
    bough([[0, 0, half - 0.3], [0, 0.03, half * 0.4], [0, 0.03, -half * 0.4], [0, 0, -half + 0.3]], (t) => 0.2 + 0.1 * Math.abs(t - 0.5), (_t, _a, p, out) => mottled(out, tone('#aeb9c6'), p, 0.1, 1), { sides: 10, rows: 20, rough: 0 }),
    turned([0, 0, 0], [[-1.2, 0.6], [-0.9, 0.62], [-0.4, 0.46], [0.3, 0.44], [0.42, 0.3], [0.5, 0.02]], (_i, _a, p, out) => mottled(out, tone('#7f8b98'), p, 0.12), { sides: 18 }),
  ];
  root.add(part(join(iron), 'metal'));
  const ends = [-1, 1].map((side) => turned([0, 0, side * (half - 0.35)], [[-high - 0.16, 0.3], [-high, 0.56], [high, 0.56], [high + 0.16, 0.3], [high + 0.18, 0.01]], flat(side > 0 ? RED : YELLOW), { sides: 18 }));
  root.add(part(join(ends), 'claw'));
  return { root };
};

/** The weather vane of the summit: an arrow as long as a tree, with a cock that has frozen. */
const vane: DangerMaker = (d) => {
  const [half] = d.size;
  const root = new THREE.Group();
  const gold = tone('#e8b23a');
  root.add(part(join([
    bough([[0, 0, half - 0.6], [0, 0, 0], [0, 0, -half + 0.8]], () => 0.13, flat(gold), { sides: 8, rows: 8, rough: 0 }),
    turned([0, 0, 0], [[-2.4, 0.3], [-1.6, 0.2], [0.4, 0.16], [2.1, 0.12], [2.3, 0.02]], flat(IRON), { sides: 10 }),
  ]), 'metal'));
  // Point and feathers.
  const shape = (points: readonly (readonly [number, number])[], thick: number): THREE.BufferGeometry => {
    const s = new THREE.Shape(points.map(([a, b]) => new THREE.Vector2(a, b)));
    const g = new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: false, curveSegments: 8 }).translate(0, 0, -thick / 2).rotateY(Math.PI / 2);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: g.getAttribute('position').count }, () => gold.toArray()).flat(), 3));
    return g;
  };
  const sheet = [
    shape([[half, 0], [half - 1.5, 0.62], [half - 1.2, 0], [half - 1.5, -0.62]], 0.12),
    shape([[-half, 0.6], [-half + 1.5, 0.12], [-half + 1.5, -0.12], [-half, -0.6], [-half + 0.5, 0]], 0.1),
    // The cock.
    shape([[0.9, 2.5], [1.5, 2.75], [1, 3], [0.95, 3.4], [0.5, 3.3], [0.35, 2.7], [-0.4, 2.4], [-1.1, 3.3], [-1.5, 2.9], [-1.3, 2], [-0.5, 1.55], [0.4, 1.6], [0.9, 2]], 0.1),
  ];
  root.add(part(join(sheet), 'gold'));
  root.add(part(join([cushion(0.18, half * 0.5, new Random('vane'), SNOW, { z: half * 0.3, y: 0.1, thick: 0.1 }), cushion(0.16, 0.8, new Random('cock'), SNOW, { z: 0.4, y: 2.42, thick: 0.12 })]), 'snow'));
  return { root };
};

/** A fence that shall keep the snow from the slope. */
const fence: DangerMaker = (d) => {
  const [, wide, high] = d.size;
  const root = new THREE.Group();
  const wood: THREE.BufferGeometry[] = [];
  const count = Math.round(wide * 2.6);
  for (let i = 0; i < count; i++) {
    const x = lerp(-wide, wide, (i + 0.5) / count);
    wood.push(board([x, 0.1 + 0.1 * Math.sin(i * 4.7), 0], [0.26, high * 2 + 0.5, 0.09], mottled(new THREE.Color(), tone('#b5784a'), new THREE.Vector3(i, d.id, 0), 0.24), { roll: 0.05 * Math.sin(i * 7), shift: i }));
  }
  for (const y of [-high * 0.4, high * 0.55]) wood.push(board([0, y, 0.08], [wide * 2, 0.16, 0.1], tone('#8a5a3a')));
  root.add(part(join(wood), 'wood'), part(cushion(wide * 0.98, 0.5, new Random(`fence${d.id}`), SNOW, { y: -high, z: -0.4, thick: 0.6, square: 5 }), 'snow'));
  return { root };
};

const inside = (make: DangerMaker): DangerMaker => (d, k) => bare(() => make(d, k));
export const CABLE_DANGERS: Readonly<Record<string, DangerMaker>> = { ...WINTER_DANGERS, catwalk, bucket, steam: inside(steam), piston: inside(piston), crank: inside(crank), vane, fence, treetop: WINTER_DANGERS.stub as DangerMaker };

// --------------------------------------------------------------------------------------- signals

/** The cord of a bell: whoever takes the cable car pulls at it. */
const cord: SwitchMaker = () => {
  const root = new THREE.Group();
  const swing = new THREE.Group();
  swing.position.y = 4.6;
  swing.add(part(bough([[0, 0, 0], [0.03, -2.2, 0], [0, -4.4, 0]], () => 0.055, (t, _a, _p, out) => out.copy(tone(Math.floor(t * 18) % 2 ? '#d3352a' : '#fff0d2')), { sides: 6, rows: 30, rough: 0 }), 'cloth'));
  swing.add(part(turned([0, -4.6, 0], [[-0.34, 0.03], [-0.26, 0.24], [0, 0.17], [0.14, 0.2], [0.24, 0.03]], flat(YELLOW), { sides: 12 }), 'claw'));
  const bell = part(turned([0, 0.3, 0], [[-0.5, 0.52], [-0.46, 0.5], [-0.2, 0.36], [0.12, 0.3], [0.3, 0.16], [0.36, 0.02]], (_i, _a, p, out) => mottled(out, tone('#e8b23a'), p, 0.1), { sides: 18 }), 'gold');
  bell.position.y = 4.6;
  root.add(swing, bell);
  return {
    root,
    update(since, now) {
      const wild = since >= 0 ? Math.exp(-since * 1.2) : 0;
      swing.rotation.z = 0.05 * Math.sin(now * 1.3) + 0.3 * wild * Math.sin(since * 9);
      bell.rotation.z = 0.7 * wild * Math.sin(since * 13);
    },
  };
};

/** A wheel on a pipe: it turns when she touches it, and the pressure falls. */
const valve: SwitchMaker = () => {
  const root = new THREE.Group();
  const wheel = new THREE.Group();
  const rim: Vec[] = Array.from({ length: 21 }, (_, i) => [Math.cos((i / 20) * TAU) * 0.62, Math.sin((i / 20) * TAU) * 0.62, 0]);
  wheel.add(part(join([bough(rim, () => 0.09, flat(RED), { sides: 8, rows: 40, rough: 0 }), ...[0, 1, 2].map((i) => bar([Math.cos((i / 3) * Math.PI) * 0.6, Math.sin((i / 3) * Math.PI) * 0.6, 0], [-Math.cos((i / 3) * Math.PI) * 0.6, -Math.sin((i / 3) * Math.PI) * 0.6, 0], 0.06, RED)), turned([0, 0, 0], [[-0.1, 0.16], [0.1, 0.16], [0.14, 0.02]], flat(CREAM), { sides: 12 }).rotateX(Math.PI / 2)]), 'claw'));
  wheel.position.z = 0.4;
  root.add(wheel);
  root.add(part(join([bough([[0, -0.9, 0], [0, 0, 0], [0, 0, 0.34]], () => 0.18, (_t, _a, p, out) => mottled(out, tone('#c47a4a'), p, 0.14), { sides: 9, rows: 12, rough: 0 }), turned([0, -0.6, 0], [[-0.3, 0.42], [-0.12, 0.4], [-0.06, 0.2]], flat(DARK), { sides: 14 })]), 'metal'));
  root.add(part(join([turned([0.78, 0.5, 0], [[-0.07, 0.36], [0.07, 0.36]], flat(DARK), { sides: 18 }).rotateX(0), disc([0.78, 0.5, 0.05], [0, 0, 1], 0.33, CREAM, CREAM, 18)]), 'skin'));
  return { root, update: (since, now) => void (wheel.rotation.z = since >= 0 ? -7 * (1 - Math.exp(-since * 1.6)) : 0.05 * Math.sin(now * 17)) };
};

export const CABLE_SWITCHES: Readonly<Record<string, SwitchMaker>> = { cord, valve: (each, k) => bare(() => valve(each, k)) };

// ------------------------------------------------------------------------------------ a hiding place

/** A slab of rock that lies on two others: nobody can look below it from above. */
export const overhang: CoverMaker = (room, { random, season }) => {
  const root = new THREE.Group();
  const base = tone(season.rock);
  const stone: THREE.BufferGeometry[] = [];
  const add = (x: number, y: number, z: number, hx: number, hz: number, tall: number, seed: number): void => {
    const [wall, cap] = boulder(hx, hz, tall, (_deep, p, out) => mottled(out, base, p, 0.26, 0.6, seed), (p, out) => mottled(out, base, p, 0.2), { square: 3, seed, bulge: 0.16, rough: 0.24, edge: 0.3, sides: 22 });
    stone.push(join([wall, cap]).translate(x, y, z));
  };
  const seed = random.range(0, 50);
  add(-room.halfX - 0.2, 3.4, -0.3, 0.9, room.halfS * 0.8, 3.9, seed);
  add(room.halfX + 0.2, 3.2, 0.4, 0.8, room.halfS * 0.66, 3.7, seed + 5);
  add(0, 4.5, 0, room.halfX + 1.2, room.halfS + 0.5, 1.2, seed + 9);
  root.add(part(join(stone), 'rock'), part(snowCover(room.halfX + 1.15, room.halfS + 0.45, seed, { thick: 0.6, square: 3 }).translate(0, 4.55, 0), 'snow'));
  return root;
};
