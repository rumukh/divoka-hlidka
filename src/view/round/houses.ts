import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { dress } from '../surface';
import { board, bough, clamp, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from './shapes';

/**
 * Houses in trees: round windows and doors, lanterns, steps, the golden horn, and the giant oak itself. The rounds in the forest use them, and
 * so does the home of the postwoman. Everything looks towards +Z.
 */

const GOLD = '#ffc21a';

/** A ring lying upright, for frames. */
function hoop(radius: number, thick: number, color: string, o: { wideY?: number; from?: number; to?: number; seed?: number; rough?: number } = {}): THREE.BufferGeometry {
  const { wideY = 1, from = 0, to = Math.PI * 2, seed = 0, rough = 0.12 } = o;
  const points: Vec[] = Array.from({ length: 17 }, (_, i) => {
    const a = lerp(from, to, i / 16);
    return [Math.cos(a) * radius, Math.sin(a) * radius * wideY, 0];
  });
  return bough(points, () => thick, (_t, _a, p, out) => mottled(out, tone(color), p, 0.2, 1.4, seed), { sides: 8, rows: 34, rough, seed });
}

/** A round window with a cross and warm light behind it. */
export function roundWindow(radius: number, o: { frame?: string; light?: string; box?: boolean } = {}): THREE.Group {
  const { frame = '#7c5836', light = '#ffc765', box = false } = o;
  const g = new THREE.Group();
  g.add(part(join([hoop(radius, radius * 0.17, frame), board([0, 0, 0.02], [radius * 0.13, radius * 1.9, 0.08], tone(frame), { bevel: 0.02 }), board([0, 0, 0.02], [radius * 1.9, radius * 0.13, 0.08], tone(frame), { bevel: 0.02 })]), 'wood'));
  const pane = skin(3, 20, (i, k, out) => {
    const a = (k / 20) * Math.PI * 2;
    const r = radius * ([0.001, 0.6, 1][i] as number);
    out.set(Math.cos(a) * r, Math.sin(a) * r, -0.03);
  }, (i, _k, p, out) => out.copy(tone(light)).multiplyScalar(1.05 - i * 0.2 + 0.12 * p.y));
  // Rings that run from X to Y look towards +Z.
  g.add(part(flip(pane), 'window'));
  if (box) {
    g.add(part(board([0, -radius * 1.2, 0.2], [radius * 2.1, 0.26, 0.4], tone(frame), { bevel: 0.05 }), 'wood'));
  }
  return g;
}

/** Turns a skin inside out. */
export function flip(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const index = g.getIndex() as THREE.BufferAttribute;
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i + 1);
    index.setX(i + 1, index.getX(i + 2));
    index.setX(i + 2, a);
  }
  g.computeVertexNormals();
  return g;
}

/** A small lantern that hangs from a hook. */
export function lantern(o: { size?: number; light?: string } = {}): THREE.Group {
  const { size = 1, light = '#ffb84a' } = o;
  const iron = tone('#3a3230');
  const g = new THREE.Group();
  const cage = [turned([0, 0, 0], [[0.1, 0.02], [0.02, 0.2], [-0.02, 0.17]], (_i, _a, _p, out) => out.copy(iron), { sides: 8 }), turned([0, -0.52, 0], [[-0.02, 0.05], [0, 0.17], [0.05, 0.17]], (_i, _a, _p, out) => out.copy(iron), { sides: 8 })];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    cage.push(bough([[Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], [Math.cos(a) * 0.17, -0.25, Math.sin(a) * 0.17], [Math.cos(a) * 0.15, -0.48, Math.sin(a) * 0.15]], () => 0.018, (_t, _a, _p, out) => out.copy(iron), { sides: 5, rows: 5, rough: 0 }));
  }
  cage.push(hoop(0.09, 0.016, '#3a3230', { rough: 0 }).translate(0, 0.18, 0));
  g.add(part(join(cage), 'metal'));
  g.add(part(turned([0, -0.44, 0], [[0, 0.03], [0.08, 0.1], [0.2, 0.09], [0.36, 0.02]], (_i, _a, _p, out) => out.copy(tone(light)), { sides: 10 }), 'glow'));
  g.scale.setScalar(size);
  return g;
}

/** The horn of the post, coiled once. */
export function horn(size = 1): THREE.Mesh {
  const color = tone(GOLD);
  const points: Vec[] = [[-1.5, 0.35, 0], [-0.95, 0.25, 0]];
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI * 0.75 - (i / 14) * Math.PI * 2.35;
    points.push([Math.cos(a) * 0.62, Math.sin(a) * 0.62, lerp(-0.08, 0.12, i / 14)]);
  }
  points.push([0.95, 0.28, 0.12], [1.35, 0.5, 0.1]);
  const tube = bough(points, (t) => 0.075 + 0.05 * t, (_t, _a, _p, out) => out.copy(color), { sides: 9, rows: 60, rough: 0 });
  const bell = turned([0, 0, 0], [[0, 0.12], [0.22, 0.17], [0.42, 0.3], [0.52, 0.5], [0.54, 0.47], [0.4, 0.24]], (_i, _a, _p, out) => out.copy(color), { sides: 18 });
  bell.applyMatrix4(new THREE.Matrix4().makeRotationZ(-1.02).setPosition(1.28, 0.44, 0.1));
  const mouth = turned([0, 0, 0], [[-0.12, 0.05], [-0.02, 0.12], [0.02, 0.1]], (_i, _a, _p, out) => out.copy(color), { sides: 12 });
  mouth.applyMatrix4(new THREE.Matrix4().makeRotationZ(1.4).setPosition(-1.55, 0.36, 0));
  const mesh = part(join([tube, bell, mouth]), 'gold');
  mesh.scale.setScalar(size);
  return mesh;
}

export interface OakOptions {
  radius: number;
  tall: number;
  /** She climbs up in front: no roots and no knots there. */
  climbed: boolean;
  bark: string;
  moss: string;
  seed?: number;
}

/** The trunk of a giant oak with its roots; the origin is on the ground. Its lower part is wider on the sides that nobody climbs. */
export function giantTrunk(o: OakOptions): THREE.Group {
  const { radius, tall, climbed, bark, moss, seed = 3 } = o;
  const random = new Random(`oak${seed}`);
  const base = tone(bark);
  const rows = Math.round(tall / 0.75);
  const sides = 72;
  const reach = (a: number, y: number): number => {
    // 1 in front, where she climbs, 0 behind.
    const front = climbed ? clamp((Math.sin(a) - 0.1) / 0.5, 0, 1) : 0;
    const low = Math.max(0, 1 - y / (radius * 1.1));
    const lobes = 0.55 + 0.6 * Math.max(0, Math.sin(a * 4 + seed)) + 0.35 * Math.sin(a * 7 + seed * 2);
    const furrow = (Math.sin(a * 17 + fbm(y * 0.11, seed, Math.cos(a), 2) * 6) * 0.022 + fbm(Math.cos(a) * 3 + seed, y * 0.16, Math.sin(a) * 3, 3) * 0.075) * (1 - 0.7 * front);
    return radius * (1 + furrow + low * low * lobes * 0.75 * (1 - 0.93 * front));
  };
  const trunk = skin(rows, sides, (i, k, out) => {
    const a = (k / sides) * Math.PI * 2;
    const y = tall * (1 - i / (rows - 1));
    const r = reach(a, y);
    out.set(Math.cos(a) * r, y, Math.sin(a) * r);
  }, (_i, k, p, out) => {
    const a = (k / sides) * Math.PI * 2;
    mottled(out, base, p, 0.2, 0.35, seed);
    // Dark in the furrows, green at its feet and on the side of the weather.
    out.multiplyScalar(0.86 + 0.2 * Math.sin(a * 17 + fbm(p.y * 0.11, seed, Math.cos(a), 2) * 6));
    const green = clamp(1.1 - p.y / 7, 0, 1) * clamp(0.6 + fbm(p.x * 0.3, p.y * 0.3, p.z * 0.3, 3) * 1.6, 0, 1);
    out.lerp(tone(moss), green * 0.75);
  });
  const g = new THREE.Group();
  g.add(part(trunk, 'bark', 'still'));
  g.add(part(disc([0, tall - 0.02, 0], [0, 1, 0], radius * 1.02, tone('#caa06a'), tone('#8a6238'), 40), 'wood'));
  // Roots that creep far over the ground.
  const roots: THREE.BufferGeometry[] = [];
  const pads: THREE.BufferGeometry[] = [];
  const count = 9;
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + random.range(-0.2, 0.2);
    if (climbed && Math.sin(a) > 0.45) continue;
    const long = radius * random.range(0.9, 1.7);
    const bend = random.range(-0.35, 0.35);
    const at = (far: number, y: number, turn: number): Vec => [Math.cos(a + turn) * far, y, Math.sin(a + turn) * far];
    const line = [at(radius * 1.05, radius * 0.36, 0), at(radius * 1.45, radius * 0.17, bend * 0.4), at(radius + long * 0.75, 0.32, bend * 0.8), at(radius + long, -0.5, bend)];
    const thick = radius * random.range(0.13, 0.2);
    roots.push(bough(line, (t) => thick * (1.25 - 0.95 * t), (_t, b, p, out) => mottled(out, base, p, 0.22, 0.6, i).lerp(tone(moss), clamp(Math.sin(b) - 0.35, 0, 0.7)), { sides: 12, rows: 22, seed: i }));
    const [x, y, z] = line[2] as Vec;
    pads.push(cushion(0.9, 0.7, random, tone(moss), { x, z, y: y + thick * 0.45, thick: 0.1 }));
  }
  g.add(part(join(roots), 'bark', 'still'), part(join(pads), 'moss'));
  return g;
}

/** Puts something on the bark of a trunk: `a` = angle from the front to the right. */
export function onTrunk(what: THREE.Object3D, radius: number, a: number, y: number): THREE.Object3D {
  what.position.set(Math.sin(a) * radius, y, Math.cos(a) * radius);
  what.rotation.y = a;
  return what;
}

/** Shelves of a tree fungus, one above the other. */
export function brackets(count: number, size: number, seed = 1): THREE.Mesh {
  const random = new Random(`bracket${seed}`);
  const shelves = Array.from({ length: count }, (_, i) => turned([random.range(-0.4, 0.4) * size, i * size * 0.75, 0], [[-0.2, 0.05], [-0.1, 0.62], [0.02, 0.8], [0.12, 0.6], [0.16, 0.02]].map(([y, r]) => [(y as number) * size, (r as number) * size] as const), (j, _a, _p, out) => out.copy(tone(['#fff0cc', '#f4cf86', '#dd8f3a', '#a5602c', '#9a5626'][j] as string)), { sides: 16, wobble: 0.12, seed: i }));
  return part(join(shelves), 'cap', 'matt');
}

/** The front of the post office: a wall of boards in an arch of roots, with a round door, windows, lamps, steps and the horn. */
export function postFront(assets: Assets): { root: THREE.Group; lamps: THREE.Vector3[]; door: THREE.Object3D } {
  const root = new THREE.Group();
  const wood = '#a5713f';
  const dark = '#6b4a2e';
  const parts: THREE.BufferGeometry[] = [];
  // The wall, as high as the arch above it.
  const arch = (x: number): number => 6.4 * Math.sqrt(Math.max(0, 1 - (x / 5.6) ** 2)) + 0.7;
  for (let i = 0; i < 17; i++) {
    const x = -5.1 + i * 0.64;
    const high = arch(x);
    parts.push(board([x, high / 2, 0], [0.6, high, 0.24], mottled(new THREE.Color(), tone(wood), new THREE.Vector3(i * 2.3, 0, 0), 0.2, 1), { shift: i * 1.7, bevel: 0.05 }));
  }
  parts.push(board([0, 4.55, 0.26], [9.4, 0.42, 0.36], tone(dark)), board([-2.05, 2.3, 0.22], [0.34, 4.6, 0.34], tone(dark)), board([2.05, 2.3, 0.22], [0.34, 4.6, 0.34], tone(dark)));
  root.add(part(join(parts), 'wood'));
  root.add(part(join([hoop(5.75, 0.62, '#7a5a42', { wideY: 1.24, from: -0.05, to: Math.PI + 0.05, rough: 0.22, seed: 5 }).translate(0, 0.2, 0.2), hoop(6.3, 0.4, '#6d4f39', { wideY: 1.2, from: 0.1, to: Math.PI - 0.1, rough: 0.3, seed: 9 }).translate(0, 0.4, 0.05)]), 'bark', 'still'));

  // The door is a little open.
  const door = new THREE.Group();
  const leaf = join(Array.from({ length: 7 }, (_, i) => {
    const x = -1.32 + i * 0.44;
    const high = 1.5 + Math.sqrt(Math.max(0, 1.62 ** 2 - x * x));
    return board([x, high / 2, 0], [0.42, high, 0.16], mottled(new THREE.Color(), tone('#e2701e'), new THREE.Vector3(i, 3, 0), 0.1, 1.3), { shift: i * 2.1, bevel: 0.035 });
  }));
  door.add(part(leaf, 'wood'));
  const small = roundWindow(0.62, { frame: '#8a4a1c' });
  small.position.set(0, 1.95, 0.1);
  door.add(small);
  door.add(part(turned([1.0, 1.2, 0.2], [[-0.1, 0.02], [-0.06, 0.1], [0.06, 0.1], [0.1, 0.02]], (_i, _a, _p, out) => out.copy(tone(GOLD)), { sides: 10 }), 'gold'));
  door.position.set(0, 0.55, 0.32);
  root.add(door);
  root.add(part(hoop(1.72, 0.2, dark, { from: 0, to: Math.PI }).translate(0, 2.05, 0.3), 'bark', 'still'));

  for (const side of [-1, 1]) {
    const window = roundWindow(0.95, { frame: dark, box: true });
    window.position.set(side * 3.45, 2.6, 0.24);
    root.add(window);
  }
  const sign = horn(1.15);
  sign.position.set(0, 5.75, 0.5);
  root.add(sign);

  // Steps, a landing with railings, and two lamps.
  const steps: THREE.BufferGeometry[] = [board([0, 0.42, 1.5], [6.4, 0.26, 2.6], tone('#b98a55')), board([0, 0.1, 1.5], [6, 0.5, 2.4], tone(dark))];
  for (let i = 0; i < 3; i++) steps.push(board([0, 0.3 - i * 0.16, 3.05 + i * 0.55], [3.2 + i * 0.3, 0.2, 0.62], tone(i % 2 ? '#b98a55' : '#c39a68')));
  for (const side of [-1, 1]) {
    for (const [x, z] of [[1.8, 2.75], [3.1, 2.75], [3.1, 0.6]] as const) steps.push(board([side * x, 1, z], [0.18, 1.15, 0.18], tone(dark)));
    steps.push(board([side * 2.45, 1.5, 2.75], [1.5, 0.13, 0.16], tone(dark)), board([side * 3.1, 1.5, 1.7], [0.16, 0.13, 2.3], tone(dark)));
  }
  root.add(part(join(steps), 'wood'));
  const lamps: THREE.Vector3[] = [];
  for (const side of [-1, 1]) {
    const lamp = lantern({ size: 1.5 });
    lamp.position.set(side * 2.05, 4.25, 0.75);
    root.add(lamp);
    lamps.push(new THREE.Vector3(side * 2.05, 3.8, 1.1));
  }
  if (assets.has('mail_box_street')) {
    const box = dress(assets.clone('mail_box_street'));
    box.position.set(-5, 0.2, 2.2);
    box.rotation.y = 0.35;
    root.add(box);
  }
  return { root, lamps, door };
}
