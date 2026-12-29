import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import { board, bough, boulder, cushion, disc, join, lerp, mottled, part, tone, turned, type Vec } from '../shapes';
import { cask, compact, cord, crate, drift, GAY, grain, hanging, pole, SNOW, sock, TAU } from './camp-gear';
import { bare } from './placed';

/** What two hunters leave lying about who are not good at anything. Everything stands on the ground and looks along +Z. */

const WOOD = tone('#c48f58');
const DARK = tone('#94683f');
const PALE = tone('#dcb27c');
const IRON = tone('#5a5f74');
const COAL = tone('#1d1a26');
const plain = (color: THREE.Color) => (_i: number, _a: number, p: THREE.Vector3, out: THREE.Color): THREE.Color => mottled(out, color, p, 0.12, 2);

/** A snowman who is dressed like Nimrod. He is the better shot. */
export function snowman(random: Random): THREE.Group {
  const g = new THREE.Group();
  const ball = (y: number, r: number): THREE.BufferGeometry => turned([0, y, 0], Array.from({ length: 11 }, (_, i): [number, number] => [-Math.cos((i / 10) * Math.PI) * r * 0.94, Math.max(0.01, Math.sin((i / 10) * Math.PI) * r)]), (_i, _a, _p, out) => out.copy(SNOW), { sides: 18, wobble: 0.05, seed: y });
  g.add(part(join([ball(0.8, 0.95), ball(2.02, 0.68), ball(2.98, 0.48), cushion(1.5, 1.4, random, SNOW, { y: -0.05, thick: 0.2 })]), 'snow'));
  const green = tone('#6f8a4a');
  g.add(bare(() => part(join([
    turned([0, 3.3, 0], [[0, 0.72], [0.05, 0.74], [0.08, 0.42], [0.42, 0.36], [0.5, 0.24], [0.44, 0.02]], plain(green), { sides: 18, wobble: 0.1 }),
    bough([[0.3, 3.5, 0.05], [0.46, 3.95, 0], [0.66, 4.3, -0.1]], (t) => 0.07 * (1 - 0.7 * t), plain(tone('#d8452e')), { sides: 6, rows: 6 }),
    bough([[-0.46, 2.62, 0.2], [0, 2.52, 0.5], [0.46, 2.62, 0.2], [0.2, 2.56, -0.46], [-0.46, 2.62, 0.2]], () => 0.13, plain(tone('#d8452e')), { sides: 7, rows: 22 }),
    bough([[0.22, 2.5, 0.46], [0.3, 2.1, 0.66], [0.34, 1.7, 0.64]], () => 0.11, plain(tone('#d8452e')), { sides: 7, rows: 7 }),
  ]), 'cloth')));
  g.add(part(join([
    bough([[0, 2.98, 0.42], [0, 2.95, 0.86], [0.03, 2.9, 1.2]], (t) => 0.12 * (1 - 0.86 * t), plain(tone('#f0862c')), { sides: 8, rows: 6 }),
    ...[[-0.17, 3.1, 0.43], [0.17, 3.1, 0.43], [0, 2.2, 0.68], [0, 1.9, 0.7], [0, 1.2, 0.95], ...[-0.2, -0.07, 0.07, 0.2].map((x) => [x, 2.76 + 0.5 * x * x, 0.42])].map(([x, y, z], i) => turned([x as number, y as number, z as number], [[-0.07, 0.01], [0, i > 4 ? 0.045 : 0.075], [0.07, 0.01]], plain(COAL), { sides: 7 })),
  ]), 'skin'));
  // A broom instead of a gun, and arms of twigs.
  g.add(part(join([
    bough([[-1.1, 0.1, 0.5], [-1.02, 1.5, 0.45], [-0.9, 3.0, 0.3]], () => 0.07, grain(PALE), { sides: 7, rows: 6 }),
    ...Array.from({ length: 9 }, (_, i) => bough([[-0.91, 2.8, 0.32], [-0.9 + 0.05 * (i - 4), 3.2, 0.3], [-0.9 + 0.13 * (i - 4), 3.75, 0.28 + 0.1 * Math.sin(i * 2)]], () => 0.04, grain(tone('#c89a52')), { sides: 4, rows: 4 })),
    bough([[-0.6, 2.2, 0.1], [-0.86, 2.3, 0.3], [-1.04, 2.1, 0.5]], () => 0.06, grain(DARK), { sides: 5, rows: 6 }),
    bough([[0.6, 2.2, 0.1], [1.0, 2.7, 0.2], [1.3, 3.3, 0.2]], () => 0.06, grain(DARK), { sides: 5, rows: 6 }),
    bough([[1.12, 2.95, 0.2], [1.36, 3.0, 0.3]], () => 0.04, grain(DARK), { sides: 5, rows: 3 }),
  ]), 'wood'));
  return compact(g);
}

/** Arrows are everywhere, only not in the middle of the target. */
export function target(random: Random): THREE.Group {
  const g = new THREE.Group();
  const face = [[1.15, '#f6ecd4'], [0.94, '#d8452e'], [0.7, '#f6ecd4'], [0.46, '#4a86c8'], [0.22, '#f4c23c']] as const;
  g.add(bare(() => part(join(face.map(([r, color], i) => disc([0, 2, 0.16 + i * 0.022], [0, 0, 1], r, tone(color), tone(color), 26))), 'wood')));
  const wood = [pole([-0.72, 0, 0.02], 3.3, 0.12, 0.3), pole([0.72, 0, 0.02], 3.3, 0.12, -0.3), pole([0, 0, -1.2], 2.6, 0.1), turned([0, 2, 0], [[-0.13, 1.17], [0.13, 1.17]], plain(tone('#d8b068')), { sides: 26 }).applyMatrix4(new THREE.Matrix4().makeTranslation(0, 2, 0).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2)).multiply(new THREE.Matrix4().makeTranslation(0, -2, 0)))];
  const feathers: THREE.BufferGeometry[] = [];
  const arrow = (at: Vec, way: Vec): void => {
    const n = new THREE.Vector3(...way).normalize();
    const end: Vec = [at[0] + n.x * 1.25, at[1] + n.y * 1.25, at[2] + n.z * 1.25];
    wood.push(bough([at, [(at[0] + end[0]) / 2, (at[1] + end[1]) / 2, (at[2] + end[2]) / 2], end], () => 0.035, grain(PALE), { sides: 5, rows: 3 }));
    const color = tone(random.pick(GAY));
    for (const roll of [0, Math.PI / 2]) feathers.push(board([0, 0, 0], [0.03, 0.2, 0.32], color, { bevel: 0.004 }).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(...end).addScaledVector(n, -0.14), new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll)), new THREE.Vector3(1, 1, 1))));
  };
  arrow([-0.86, 2.95, 0.1], [0.1, 0.2, 1]);
  arrow([0.95, 1.1, 0.12], [-0.2, 0.1, 1]);
  arrow([0.7, 0.62, 0.1], [0.3, 0.3, 1]);
  for (let i = 0; i < 6; i++) arrow([random.pick([-1, 1]) * random.range(1.4, 2.7), 0.05, random.range(-0.8, 1.6)], [random.range(-0.4, 0.4), 0.9, random.range(0.3, 1)]);
  g.add(part(join(wood), 'wood'), part(join(feathers), 'cloth'), part(cushion(1.6, 1.3, random, SNOW, { y: -0.05, thick: 0.18 }), 'snow'));
  return compact(g);
}

/** Skis, crossed in the snow; one of them has met a tree. Beside them a boot looks out, upside down. */
export function skis(random: Random): THREE.Group {
  const g = new THREE.Group();
  const paint = tone(random.pick(['#d8452e', '#4a86c8', '#e8b02c']));
  const ski = (x: number, lean: number, broken: boolean): THREE.BufferGeometry[] => {
    const top = broken ? 2.1 : 3.5;
    return [0, 1, 2, 3, 4, 5].flatMap((i) => {
      const [a, b] = [(top * i) / 6, (top * (i + 1)) / 6];
      const curl = broken ? 0 : 0.5 * Math.max(0, i / 5 - 0.72) ** 2 * 8;
      return board([x + lean * ((a + b) / 2 - 1.4), (a + b) / 2, curl * 0.3], [0.26, (b - a) * 1.04, 0.05], paint, { roll: -lean * 0.95, tilt: curl * 0.5, bevel: 0.01 });
    });
  };
  const wood = [...ski(-0.2, 0.32, false), ...ski(0.2, -0.32, true)];
  wood.push(board([1.35, 0.1, 0.7], [0.26, 0.05, 1.3], paint, { turn: 0.7, bevel: 0.01 }));
  wood.push(bough([[-1, -0.1, 0.1], [-0.96, 1.4, 0.06], [-0.9, 2.7, 0]], () => 0.045, grain(PALE), { sides: 6, rows: 5 }));
  g.add(bare(() => part(join(wood), 'wood')));
  const boot = bough([[1.1, -0.1, -0.5], [1.12, 0.5, -0.5], [1.12, 0.86, -0.46], [1.16, 0.98, -0.2], [1.2, 1.0, 0.12]], (t) => 0.24 - 0.05 * t, grain(tone('#6e5240')), { sides: 10, rows: 12, rough: 0.05 });
  g.add(part(boot, 'skin'), part(cushion(1.9, 1.1, random, SNOW, { y: -0.05, thick: 0.26 }), 'snow'));
  return compact(g);
}

/** A block for chopping wood; the axe has got stuck in it for good. */
export function chopping(random: Random): THREE.Group {
  const g = new THREE.Group();
  const [bark, top] = [bough([[0, -0.3, 0], [0, 0.5, 0], [0, 1.0, 0]], () => 0.74, grain(tone('#8a6446'), 0.24), { sides: 14, rows: 8, rough: 0.08 }), disc([0, 1.01, 0], [0, 1, 0], 0.73, tone('#e6c08a'), tone('#8a5a34'), 16)];
  const wood = [top, bough([[0.1, 1.2, 0.1], [0.62, 1.86, 0.3], [1.1, 2.5, 0.52]], () => 0.07, grain(PALE), { sides: 7, rows: 6 })];
  for (let i = 0; i < 9; i++) {
    const a = random.range(0, TAU);
    const r = random.range(1.1, 2.3);
    const log = bough([[-0.6, 0, 0], [0, 0.02, 0], [0.6, 0, 0]], () => 0.2, grain(tone(random.pick(['#e0b478', '#a87a50']))), { sides: 6, rows: 5, rough: 0.08, seed: i });
    wood.push(log.rotateY(random.range(0, 6)).translate(Math.cos(a) * r, 0.16, Math.sin(a) * r));
  }
  g.add(part(bark, 'wood'), part(join(wood), 'wood'), part(board([-0.02, 1.12, 0.04], [0.5, 0.34, 0.1], IRON, { roll: 0.7, turn: -0.4, bevel: 0.03 }), 'metal'), part(drift(random, 0.8, 0.8, -0.08), 'snow'));
  return compact(g);
}

/** A trap has caught something at last: a wellington. */
export function caught(random: Random): THREE.Group {
  const g = new THREE.Group();
  const iron: THREE.BufferGeometry[] = [turned([0, 0.05, 0], [[-0.05, 0.9], [0.02, 1.0], [0.06, 0.9]], plain(IRON), { sides: 20 })];
  for (const side of [-1, 1]) {
    iron.push(bough(Array.from({ length: 11 }, (_, i): Vec => [Math.cos((i / 10) * Math.PI) * 0.9, 0.1 + Math.sin((i / 10) * Math.PI) * 0.72, side * (0.62 - 0.42 * Math.sin((i / 10) * Math.PI))]), () => 0.055, plain(IRON), { sides: 6, rows: 20 }));
    for (let i = 1; i < 9; i++) iron.push(board([Math.cos((i / 9) * Math.PI) * 0.84, 0.14 + Math.sin((i / 9) * Math.PI) * 0.72, side * (0.6 - 0.44 * Math.sin((i / 9) * Math.PI))], [0.1, 0.2, 0.05], tone('#9aa2b8'), { roll: 0.78, bevel: 0.01 }));
  }
  iron.push(bough([[1, 0.05, 0], [1.6, 0.04, 0.3], [2.3, 0.05, 0.1]], () => 0.05, plain(IRON), { sides: 5, rows: 10, rough: 0.4 }));
  const boot = bough([[0, 1.62, -0.1], [0.02, 1.0, -0.1], [0.02, 0.34, -0.08], [0.02, 0.26, 0.25], [0.02, 0.24, 0.62]], (t) => 0.3 - 0.06 * Math.sin(t * Math.PI), plain(tone('#3f8a5a')), { sides: 12, rows: 18 });
  g.add(part(join(iron), 'metal'), bare(() => part(join([boot, disc([0, 1.63, -0.1], [0, 1, 0], 0.27, COAL, COAL, 12), turned([0, 1.58, -0.1], [[-0.05, 0.3], [0, 0.34], [0.05, 0.3]], plain(tone('#e8c23c')), { sides: 12 })]), 'skin')), part(cushion(1.5, 1.4, random, SNOW, { y: -0.06, thick: 0.16 }), 'snow'));
  return compact(g);
}

/** A bath in half a barrel, under the open sky. The duck is Pytlik's. */
export function bathtub(random: Random): THREE.Group {
  const g = new THREE.Group();
  const [wood, iron] = cask([0, 0, 0], 1.5, 1.5, 3);
  const duck = tone('#f6cc2c');
  g.add(part(wood, 'wood'), part(iron, 'metal'));
  g.add(bare(() => part(turned([0, 1.41, 0], [[0, 1.2], [0.02, 0.6], [0.03, 0.01]], (_i, _a, p, out) => mottled(out, tone('#7fd0e8'), p, 0.2, 2), { sides: 24 }), 'skin')));
  g.add(bare(() => part(join([
    ...Array.from({ length: 16 }, () => cushion(random.range(0.2, 0.42), random.range(0.2, 0.4), random, tone('#fdfbff'), { x: random.range(-0.85, 0.85), z: random.range(-0.85, 0.85), y: 1.42, thick: random.range(0.16, 0.32), square: 2 })),
    turned([0.35, 1.66, 0.3], [[-0.2, 0.04], [-0.1, 0.24], [0.08, 0.26], [0.18, 0.04]], plain(duck), { sides: 12, wideZ: 1.3 }),
    turned([0.35, 1.98, 0.44], [[-0.16, 0.04], [-0.06, 0.16], [0.08, 0.15], [0.16, 0.03]], plain(duck), { sides: 10 }),
    turned([0.35, 1.96, 0.62], [[-0.04, 0.02], [0, 0.09], [0.04, 0.02]], plain(tone('#f0862c')), { sides: 8 }),
  ]), 'skin')));
  g.add(part(join([board([1.2, 0.35, 1.5], [1.3, 0.12, 0.7], WOOD, { bevel: 0.03 }), board([1.2, 0.15, 1.5], [1.1, 0.3, 0.5], DARK), pole([-1.7, 0, -0.6], 3, 0.1), pole([1.7, 0, -0.6], 3, 0.1)]), 'wood'));
  g.add(part(join([cord([[-1.7, 2.9, -0.6], [0, 2.66, -0.6], [1.7, 2.9, -0.6]], 0.04), ...[-1, -0.55, 0.5, 1].map((x) => sock(random).translate(x, 2.72, -0.6))]), 'cloth'));
  g.add(hanging([1.7, 3.0, -0.6], 0.2, 1), part(drift(random, 1.7, 1.7, -0.08), 'snow'));
  return compact(g);
}

/** Two boxes, a sack and a bucket: what is needed nowhere. */
export function stuff(random: Random): THREE.Group {
  const g = new THREE.Group();
  const [h, w] = [random.range(1, 1.7), random.range(1.3, 1.9)];
  const boxes = [crate(random, [0, h / 2, 0], [w, h, w * 0.9], random.range(-0.4, 0.4)), crate(random, [w * 0.95, 0.45, 0.5], [0.95, 0.9, 0.95], random.range(0, 1.5))];
  const sack = turned([-w * 0.85, 0, 0.5], [[0, 0.4], [0.3, 0.6], [0.8, 0.56], [1.15, 0.22], [1.24, 0.12], [1.42, 0.24]], plain(tone(random.pick(['#cba468', '#b89a70', '#c8b48a']))), { sides: 14, wobble: 0.16, seed: w * 9 });
  g.add(part(join(boxes), 'wood'), part(sack, 'cloth'));
  g.add(part(turned([w * 0.8, 0, -0.7], [[0, 0.02], [0.02, 0.3], [0.62, 0.42], [0.66, 0.42], [0.6, 0.38], [0.1, 0.27]], plain(tone('#9aa2b8')), { sides: 14 }), 'metal'));
  g.add(part(join([cushion(w * 0.42, w * 0.38, random, SNOW, { y: h - 0.02, thick: 0.2 }), drift(random, w * 0.9, w * 0.7, -0.08)]), 'snow'));
  if (random.next() < 0.5) g.add(bare(() => { const lamp = hanging([0, h + 0.85, 0], 0.1, 1.2); return lamp; }));
  return compact(g);
}

/** A stump with a lantern on it, and stones deep in snow. */
export function stumps(random: Random): THREE.Group {
  const g = new THREE.Group();
  const tall = random.range(0.7, 1.1);
  g.add(part(bough([[0, -0.3, 0], [0, tall / 2, 0], [0, tall, 0]], () => 0.6, grain(tone('#8a6446'), 0.24), { sides: 13, rows: 7, rough: 0.1, seed: tall * 9 }), 'wood'), part(disc([0, tall + 0.01, 0], [0, 1, 0], 0.59, tone('#e6c08a'), tone('#8a5a34'), 14), 'wood'));
  g.add(hanging([0.05, tall + 0.72, 0], 0.02, 1.25));
  const caps: THREE.BufferGeometry[] = [drift(random, 0.7, 0.7, -0.08)];
  const stones: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 3; i++) {
    const [r, x, z] = [random.range(0.5, 0.95), random.pick([-1, 1]) * random.range(1.3, 2.4), random.range(-1.2, 1.2)];
    const [side, top] = boulder(r, r * 0.8, r * 0.9, (_deep, p, out) => mottled(out, tone('#8f8898'), p, 0.24, 2, i), (p, out) => mottled(out, tone('#8f8898'), p, 0.2, 2, i), { square: 2.6, seed: i + tall * 50, bulge: 0.05, rough: 0.1, edge: 0.14, sides: 13 });
    stones.push(join([side, top]).translate(x, r * 0.72, z));
    caps.push(cushion(r * 0.86, r * 0.72, random, SNOW, { x, z, y: r * 0.66, thick: 0.34 }));
  }
  g.add(part(join(stones), 'rock'), part(join(caps), 'snow'));
  return compact(g);
}

/** Boots that dry on sticks, with smoke-coloured socks beside them. */
export function boots(random: Random): THREE.Group {
  const g = new THREE.Group();
  const wood: THREE.BufferGeometry[] = [];
  const leather: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 4; i++) {
    const x = lerp(-1.5, 1.5, i / 3);
    const y = random.range(1.2, 1.8);
    wood.push(pole([x, 0, 0], y + 0.2, 0.06, random.range(-0.1, 0.1), PALE));
    leather.push(bough([[x, y - 0.5, 0], [x, y + 0.15, 0], [x, y + 0.42, 0.04], [x + 0.02, y + 0.5, 0.3], [x + 0.02, y + 0.5, 0.6]], (t) => 0.22 - 0.04 * t, grain(tone(i < 2 ? '#7a5a42' : '#4f6e8a')), { sides: 9, rows: 12, rough: 0.05, seed: i }));
  }
  g.add(part(join(wood), 'wood'), bare(() => part(join(leather), 'skin')), part(cushion(2, 0.7, random, SNOW, { y: -0.05, thick: 0.2 }), 'snow'));
  return compact(g);
}
