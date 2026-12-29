import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import { Random } from '../../../core/rng';
import { horn, lantern, roundWindow } from '../houses';
import { ice, iceMaterial } from '../ice';
import { board, bough, boulder, cushion, disc, join, lerp, mottled, part, tone, turned, type Vec } from '../shapes';
import { roof } from '../winter-houses';
import { icicles, snowCover } from '../winter-pieces';
import { bar, METALS, ROPE } from './cable-pieces';

/** What people have built along the cable car: stations, wheels, a chapel, an observatory, bells. Everything looks towards +Z, to the one who comes. */

const { IRON, DARK, YELLOW, CREAM } = METALS;
const SNOW = tone('#ffffff');
const TIMBER = tone('#9a6c46');
const flat = (color: THREE.Color) => (_t: unknown, _a: unknown, _p: unknown, out: THREE.Color): THREE.Color => out.copy(color);
const post = (from: Vec, to: Vec, r: number, color = TIMBER): THREE.BufferGeometry => bough([from, [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2], to], () => r, (_t, _a, p, out) => mottled(out, color, p, 0.2, 1), { sides: 8, rows: 6, rough: 0.05 });

export interface Built {
  root: THREE.Group;
  /** Places of its lights, in its own space. */
  lamps: THREE.Vector3[];
}

/** An open station hall of timber: she runs through it along -Z. `half`: how wide it is to each side, `long`, and `high` = height of the eaves. */
export function station(half: number, long: number, high: number, seed = 1): Built {
  const random = new Random(`station${seed}`);
  const root = new THREE.Group();
  const lamps: THREE.Vector3[] = [];
  const timber: THREE.BufferGeometry[] = [];
  const stones: THREE.BufferGeometry[] = [];
  const count = Math.round(long / 6.5);
  for (let i = 0; i <= count; i++) {
    const z = -(long * i) / count;
    for (const side of [-1, 1]) {
      const x = side * half;
      timber.push(post([x, -0.4, z], [x, high, z], 0.3));
      timber.push(post([x, high - 2.4, z], [x - side * 2.4, high + 0.1, z], 0.17));
      const [wall, cap] = boulder(0.6, 0.6, 1.1, (_deep, p, out) => mottled(out, tone('#9a8c84'), p, 0.24, 1, i), (p, out) => mottled(out, tone('#9a8c84'), p, 0.2), { square: 3, seed: i * 3 + side, bulge: 0.08, rough: 0.12, sides: 14 });
      stones.push(join([wall, cap]).translate(x, 0.75, z));
      // Low walls of boards between the posts, with a bench of snow on them.
      if (i < count) for (let k = 0; k < 3; k++) timber.push(board([x + side * 0.1, 0.5 + k * 0.5, z - long / count / 2], [0.14, 0.46, long / count - 0.5], mottled(new THREE.Color(), tone('#b5814f'), new THREE.Vector3(i, k, side), 0.2), { shift: i + k }));
    }
    timber.push(post([-half - 0.6, high + 0.2, z], [half + 0.6, high + 0.2, z], 0.26));
    timber.push(post([0, high + 0.2, z], [0, high + 3.4, z], 0.2));
    if (i % 2 === 0) for (const side of [-1, 1]) lamps.push(new THREE.Vector3(side * (half - 1), high - 0.9, z));
  }
  for (const side of [-1, 1]) timber.push(post([side * half, high, 0.6], [side * half, high, -long - 0.6], 0.24));
  root.add(part(join(timber), 'bark', 'still'), part(join(stones), 'rock'));
  const top = roof(random, long / 2 + 1.2, half + 1.7, 3.8, high + 0.15, 0.7);
  top.rotation.y = Math.PI / 2;
  top.position.z = -long / 2;
  root.add(top);
  for (const at of lamps) {
    const lamp = lantern({ size: 1.3 });
    lamp.position.copy(at);
    root.add(lamp);
  }
  // The post is at home here, too.
  const sign = horn(1.1);
  sign.position.set(0, high + 1.7, 0.5);
  root.add(sign);
  return { root, lamps };
}

/** The large lying wheel around which the chairs go. It hangs at the height of the cable. */
export function bullwheel(radius: number, deep: number): { root: THREE.Group; wheel: THREE.Group } {
  const root = new THREE.Group();
  const wheel = new THREE.Group();
  const paint = tone('#e2a81a');
  const ring = (r: number, thick: number, y: number, color: THREE.Color): THREE.BufferGeometry => bough(Array.from({ length: 25 }, (_, i): Vec => [Math.cos((i / 24) * Math.PI * 2) * r, y, Math.sin((i / 24) * Math.PI * 2) * r]), () => thick, flat(color), { sides: 8, rows: 72, rough: 0 });
  const iron = [ring(radius, 0.26, 0, paint), ring(radius * 0.55, 0.14, 0, paint), ring(radius + 0.12, 0.09, 0.18, IRON)];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    iron.push(bar([Math.cos(a) * 0.5, 0.1, Math.sin(a) * 0.5], [Math.cos(a) * radius, 0, Math.sin(a) * radius], 0.13, i % 2 ? paint : tone('#d3352a')));
  }
  iron.push(turned([0, 0, 0], [[-0.6, 0.7], [0.4, 0.7], [0.7, 0.4], [0.8, 0.02]], (_i, _a, p, out) => mottled(out, DARK, p, 0.1), { sides: 18 }));
  wheel.add(part(join(iron), 'claw'));
  wheel.position.y = ROPE.chair;
  root.add(wheel);
  // The mast in the middle.
  root.add(part(join([post([0, -deep, 0], [0, ROPE.chair - 0.4, 0], 0.55, tone('#5f7a74')), ...[0, 1, 2].map((i) => bar([Math.cos(i * 2.1) * 2.6, ROPE.chair - 0.5, Math.sin(i * 2.1) * 2.6], [0, ROPE.chair - 3.4, 0], 0.12, tone('#5f7a74')))]), 'metal'));
  return { root, wheel };
}

/** A line of little flags between two places: red, yellow, green, blue, white. They have no wind of their own: the round lets them swing. */
export function flags(from: THREE.Vector3, to: THREE.Vector3, sag = 1.2, seed = 1): THREE.Group {
  const random = new Random(`flags${seed}`);
  const g = new THREE.Group();
  const long = from.distanceTo(to);
  const at = (t: number): Vec => [lerp(0, to.x - from.x, t), lerp(0, to.y - from.y, t) - sag * 4 * t * (1 - t), lerp(0, to.z - from.z, t)];
  const cloth: THREE.BufferGeometry[] = [bough([0, 0.25, 0.5, 0.75, 1].map(at), () => 0.03, flat(CREAM), { sides: 4, rows: 18, rough: 0 })];
  const count = Math.round(long / 0.72);
  const colors = ['#2f7fc4', '#fff6e6', '#d3352a', '#3f9a5a', '#ffc21a'].map(tone);
  const turn = -Math.atan2(to.z - from.z, to.x - from.x);
  for (let i = 0; i < count; i++) {
    const [x, y, z] = at((i + 0.5) / count);
    const high = random.range(0.44, 0.56);
    cloth.push(board([x, y - high / 2 - 0.02, z], [0.5, high, 0.03], colors[i % 5] as THREE.Color, { turn, tilt: random.range(-0.35, 0.35), bevel: 0.006 }));
  }
  g.add(part(join(cloth), 'cloth'));
  g.position.copy(from);
  return g;
}

/** A small white chapel with a bell, about 6 wide and 10 tall. */
export function chapel(): Built {
  const random = new Random('chapel');
  const root = new THREE.Group();
  const [w, d, tall] = [2.6, 3.4, 3.8];
  const chalk = tone('#fbf4e6');
  root.add(part(join([board([0, tall / 2 - 0.2, 0], [w * 2, tall + 0.4, d * 2], chalk, { bevel: 0.12 }), ...Array.from({ length: 6 }, (_, i) => {
    const wide = w * 2 * (1 - i / 6);
    return board([0, tall + 0.3 + i * 0.52, d - 0.1], [wide, 0.56, 0.3], chalk, { bevel: 0.04 });
  }), board([0, tall + 4.2, d - 0.9], [1.7, 2.4, 1.7], chalk, { bevel: 0.08 })]), 'plaster'));
  const base: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 12; i++) {
    const [wall, cap] = boulder(0.6, 0.5, 0.7, (_deep, p, out) => mottled(out, tone('#9a8c84'), p, 0.26, 1, i), (p, out) => mottled(out, tone('#9a8c84'), p, 0.2), { seed: i, sides: 12, bulge: 0.06, rough: 0.12 });
    base.push(join([wall, cap]).translate(lerp(-w, w, (i % 6) / 5), 0.4, i < 6 ? d + 0.12 : -d - 0.12));
  }
  root.add(part(join(base), 'rock'));
  const top = roof(random, d + 0.5, w + 0.6, 3.2, tall, 0.55);
  top.rotation.y = Math.PI / 2;
  root.add(top);
  // The little tower: a bell, a pointed roof, a cross.
  const spire = turned([0, tall + 5.4, d - 0.9], [[0, 1.42], [0.2, 1.3], [1.1, 0.62], [2.5, 0.05]], (_i, _a, p, out) => mottled(out, tone('#4f7f86'), p, 0.14), { sides: 4 });
  root.add(part(spire, 'roof'));
  const gold = [board([0, tall + 8.5, d - 0.9], [0.13, 1.4, 0.13], YELLOW, { bevel: 0.02 }), board([0, tall + 8.7, d - 0.9], [0.8, 0.13, 0.13], YELLOW, { bevel: 0.02 }), turned([0, tall + 4.3, d + 0.02], [[-0.5, 0.42], [-0.42, 0.4], [-0.1, 0.26], [0.2, 0.2], [0.34, 0.02]], (_i, _a, p, out) => mottled(out, tone('#e8b23a'), p, 0.1), { sides: 14 })];
  root.add(part(join(gold), 'gold'));
  const door = [0, 1, 2].map((i) => board([-0.42 + i * 0.42, 1.1, d + 0.06], [0.4, 2.2, 0.12], mottled(new THREE.Color(), tone('#8c4a2a'), new THREE.Vector3(i, 3, 0), 0.16), { shift: i }));
  door.push(board([0, 0.1, d + 0.7], [2.2, 0.24, 1.2], tone('#a59a90')));
  root.add(part(join(door), 'wood'));
  for (const side of [-1, 1]) for (const z of [-1.4, 1.2]) {
    const window = roundWindow(0.52, { frame: '#8c4a2a', light: '#ffc070' });
    window.position.set(side * (w + 0.06), 2.3, z);
    window.rotation.y = side * (Math.PI / 2);
    root.add(window);
  }
  const rose = roundWindow(0.56, { frame: '#8c4a2a', light: '#ffc070' });
  rose.position.set(0, 3.7, d + 0.1);
  root.add(rose);
  return { root, lamps: [new THREE.Vector3(0, 2.4, d + 1)] };
}

/** An observatory: a white tower with a dome that is open, and a telescope that looks out. About 11 tall. */
export function observatory(): Built {
  const root = new THREE.Group();
  const r = 4;
  const chalk = tone('#f4f1ec');
  root.add(part(turned([0, 0, 0], [[-0.6, r + 0.2], [0.3, r + 0.16], [0.4, r], [4.6, r * 0.97], [4.7, r + 0.24], [5.1, r + 0.24], [5.15, r - 0.2]], (i, _a, p, out) => mottled(out, i < 2 ? tone('#9a8c84') : chalk, p, 0.07, 1), { sides: 30 }), 'plaster'));
  const silver = tone('#c9d6e4');
  // The dome has a gap in front.
  const gap = 0.3;
  const rows = 9;
  const dome = new THREE.SphereGeometry(r * 0.98, 40, rows, Math.PI / 2 + gap, Math.PI * 2 - gap * 2, 0, Math.PI / 2);
  const color = new Float32Array(dome.getAttribute('position').count * 3);
  for (let i = 0; i < color.length; i += 3) color.set(silver.clone().multiplyScalar(Math.floor(i / 3) % 5 === 0 ? 0.86 : 1).toArray(), i);
  dome.setAttribute('color', new THREE.BufferAttribute(color, 3));
  const shell = part(dome, 'roof');
  shell.position.y = 5.1;
  root.add(shell);
  const edge = [-1, 1].map((side) => bough(Array.from({ length: 9 }, (_, i): Vec => {
    const a = (i / 8) * (Math.PI / 2);
    return [side * Math.sin(gap) * r * Math.cos(a), 5.1 + Math.sin(a) * r, Math.cos(gap) * r * Math.cos(a)];
  }), () => 0.16, flat(tone('#e2a81a')), { sides: 6, rows: 24, rough: 0 }));
  root.add(part(join(edge), 'claw'));
  root.add(part(new THREE.SphereGeometry(r * 0.9, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 5.05, 0).setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 21 * 11 }, () => [0.03, 0.05, 0.12]).flat(), 3)), 'cloth'));
  root.add(part(join([bough([[0, 5.6, 1.2], [0, 7, 3.2], [0, 8.7, 5.6]], (t) => 0.42 + 0.1 * t, (t, _a, _p, out) => out.copy(t > 0.86 ? YELLOW : tone('#3f5f9a')), { sides: 16, rows: 16, rough: 0 }), bough([[0.62, 5.9, 1.9], [0.62, 6.8, 3.2]], () => 0.12, flat(DARK), { sides: 8, rows: 4, rough: 0 })]), 'claw'));
  root.add(part(cushion(r * 0.62, r * 0.5, new Random('dome'), SNOW, { y: 8.72, z: -1.1, thick: 0.4, lift: (x, z) => -((x * x + (z + 1.1) ** 2) / (r * 2)) }), 'snow'));
  const door = [0, 1, 2].map((i) => board([-0.5 + i * 0.5, 1.4, r + 0.06], [0.48, 2.5, 0.14], tone('#3f5f9a'), { shift: i }));
  root.add(part(join([...door, board([0, 0.12, r + 0.8], [2.4, 0.26, 1.4], tone('#a59a90'))]), 'wood'));
  for (const a of [-0.8, 0.8]) {
    const window = roundWindow(0.6, { frame: '#3f5f9a', light: '#ffc070' });
    window.position.set(Math.sin(a) * (r + 0.05), 2.6, Math.cos(a) * (r + 0.05));
    window.rotation.y = a;
    root.add(window);
  }
  return { root, lamps: [new THREE.Vector3(1.2, 2.7, r + 0.8)] };
}

/** Bells in a frame of timber: on the crest they ring in fog and storm. Each `bell` swings around its axle. */
export function belfry(): { root: THREE.Group; bells: THREE.Object3D[] } {
  const root = new THREE.Group();
  const timber = [post([-3, -0.4, 0], [-2.4, 5.4, 0], 0.26), post([3, -0.4, 0], [2.4, 5.4, 0], 0.26), post([-3.2, 5, 0], [3.2, 5, 0], 0.24), post([-3, -0.4, -1.6], [-2.5, 4.6, 0], 0.18), post([3, -0.4, -1.6], [2.5, 4.6, 0], 0.18)];
  root.add(part(join(timber), 'bark', 'still'));
  const top = roof(new Random('bells'), 3.4, 1.5, 1.2, 5.3, 0.45);
  root.add(top);
  const bells = [[-1.5, 0.74], [0, 1], [1.4, 0.62]].map(([x, size]) => {
    const bell = part(turned([0, 0, 0], [[-1.35, 0.86], [-1.26, 0.8], [-0.7, 0.54], [-0.16, 0.44], [0.02, 0.24], [0.1, 0.02]], (i, _a, p, out) => mottled(out, tone(i === 1 ? '#f0c860' : '#d99a34'), p, 0.1), { sides: 22 }), 'gold');
    bell.scale.setScalar(size as number);
    bell.position.set(x as number, 4.76, 0);
    root.add(bell);
    return bell;
  });
  return { root, bells };
}

/** A cross on the summit, with ice on the side of the storm. */
export function summitCross(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(join([board([0, 3, 0], [0.42, 7, 0.36], tone('#8a5f3e'), { bevel: 0.05 }), board([0, 4.7, 0], [3.2, 0.4, 0.34], tone('#8a5f3e'), { bevel: 0.05 })]), 'wood'));
  g.add(part(join([cushion(1.5, 0.16, new Random('cross'), SNOW, { y: 4.9, thick: 0.2 }), cushion(0.2, 0.18, new Random('head'), SNOW, { y: 6.5, thick: 0.24 }), cushion(1.7, 1.4, new Random('foot'), SNOW, { y: -0.1, thick: 0.7 })]), 'snow'));
  const hang = icicles(new Random('crossice'), 14, 1, (t) => [lerp(-1.5, 1.5, t), 4.5, 0.1]);
  if (hang) g.add(ice(hang));
  return g;
}

/** A tongue of old ice between two mountains, full of clefts. It lies along +Z and goes down by `drop`. */
export function glacier(wide: number, long: number, drop: number, seed: number): THREE.Mesh {
  const [cols, rows] = [18, 56];
  const g = new THREE.PlaneGeometry(1, 1, cols, rows);
  const p = g.getAttribute('position');
  const color = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) {
    const [u, t] = [p.getX(i) * 2, p.getY(i) + 0.5];
    const bend = Math.sin(t * 3 + seed) * wide * 0.4;
    const steps = Math.sin(t * 40 + Math.cos(u * 2.4 + seed) * 2.2 + u * 1.6);
    const cleft = Math.max(0, steps) ** 3;
    const fall = t + 0.05 * Math.sin(t * 9 + seed);
    p.setXYZ(i, u * wide * (0.6 + 0.5 * t) + bend, -drop * Math.max(0, fall) ** 1.3 - u * u * wide * 0.1 - cleft * 7 + fbm(u * 3 + seed, t * 14, 0, 3) * 7, t * long);
    color.set([0.5 * (1 - cleft) * (0.4 + 0.6 * fbm(u * 2, t * 8, seed, 2) + 0.4), 1 - 0.3 * cleft, 0.25 + 0.7 * cleft], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setIndex([...(g.index as THREE.BufferAttribute).array].reverse());
  g.computeVertexNormals();
  return ice(g, glacial());
}
let old: THREE.ShaderMaterial | null = null;
/** Ice that is hundreds of years old is blue all through. */
const glacial = (): THREE.ShaderMaterial => (old ??= iceMaterial({ deep: '#2f86cf', shallow: '#aee6fb', dust: 0.46, skates: 0 }));

/** A rock that looks out of the snow, for the crest. */
export function crag(size: number, seed: number, color: string): THREE.Group {
  const random = new Random(`crag${seed}`);
  const g = new THREE.Group();
  const base = tone(color);
  const stone: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const r = size * (i ? random.range(0.3, 0.55) : 0.7);
    const a = random.range(0, 6.28);
    const [x, z] = i ? [Math.cos(a) * size * 0.7, Math.sin(a) * size * 0.7] : [0, 0];
    const tall = r * random.range(1.1, 2.1);
    const [wall, cap] = boulder(r, r * 0.8, tall + 1.4, (_deep, p, out) => mottled(out, base, p, 0.3, 0.6, i), (p, out) => mottled(out, base, p, 0.2), { square: 2.6, seed: seed + i * 3, bulge: r * 0.2, rough: r * 0.24, edge: r * 0.3, sides: 16 });
    stone.push(join([wall, cap]).rotateZ(random.range(-0.16, 0.16)).translate(x, tall, z));
    snow.push(snowCover(r * 0.92, r * 0.74, seed + i, { thick: 0.34, square: 2.6, sides: 16 }).translate(x, tall + 0.05, z));
  }
  g.add(part(join(stone), 'rock'), part(join(snow), 'snow'));
  return g;
}

/** The way into the old ice: an arch of blue blocks with light behind it. */
export function iceDoor(): THREE.Group {
  const random = new Random('icedoor');
  const root = new THREE.Group();
  const blocks: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 13; i++) {
    const a = lerp(-0.18, Math.PI + 0.18, i / 12);
    const r = random.range(0.55, 0.85);
    blocks.push(turned([Math.cos(a) * 1.95, Math.max(-0.1, Math.sin(a) * 2.35), random.range(-0.2, 0.25)], [[-r, 0.05], [-r * 0.5, r * 0.95], [r * 0.4, r], [r, 0.1]], (k, _a, _p, out) => out.setRGB(k > 2 ? 0.7 : 0.12, 1, 0.7), { sides: 7, wobble: 0.35, seed: i }));
  }
  for (const [x, z, r] of [[-3.2, 0.2, 0.9], [3.1, 0.4, 1.1], [-2.7, 0.9, 0.5]] as const) blocks.push(turned([x, 0, z], [[-0.4, r * 0.8], [r * 0.5, r * 0.8], [r * 1.5, r * 0.4], [r * 2.3, 0.03]], (_k, _a, _p, out) => out.setRGB(0.15, 1, 0.7), { sides: 6, wobble: 0.2, seed: x * 3 }));
  root.add(ice(join(blocks), glacial()));
  const hang = icicles(random, 9, 0.9, (t) => [lerp(-1.3, 1.3, t), 1.75 - 1.1 * (t * 2 - 1) ** 2 + 0.3, 0.2]);
  if (hang) root.add(ice(hang));
  root.add(part(cushion(2.7, 0.9, random, SNOW, { y: 2.75, thick: 0.5, lift: (x) => -0.2 * x * x }), 'snow'));
  root.add(part(disc([0, 0.9, -0.35], [0, 0, 1], 2, tone('#5fd0ff'), tone('#0f5fae'), 24), 'window'));
  return root;
}
