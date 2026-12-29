import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { PieceMaker } from '../pieces';
import { board, border, bough, clamp, cushion, disc, join, lerp, mottled, part, skin, tone, turned, type Vec } from '../shapes';
import { compact, cord, doorway, drift, grain, hanging, patches, pole, SNOW, TAU } from './camp-gear';
import { bare } from './placed';

/** The tents of the camp. A lantern burns in each of them, and its light shines through the canvas. */

const KHAKI = ['#dcb878', '#c89a5c', '#e0c48c', '#c8a878', '#d8a066', '#b8b080'] as const;
const DARK = tone('#94683f');
const PALE = tone('#dcb27c');
const IRON = tone('#5a5f74');
const WARM = tone('#ffa63a');

/** Canvas with a light behind it; `glow` from 0 to 1. It is drawn as something that shines by itself. */
const lit = (out: THREE.Color, base: THREE.Color, p: THREE.Vector3, glow: number, seed = 0): THREE.Color => mottled(out, base, p, 0.13, 0.8, seed).lerp(WARM, 0.5 * glow).multiplyScalar(0.125 + 0.4 * glow);

// ---------------------------------------------------------------------- shadows on the canvas

/** What one sees of the two hunters when they are at home: only their shadows. */
function shade(kind: 'mug' | 'snore'): THREE.BufferGeometry {
  const s = new THREE.Shape();
  if (kind === 'mug') {
    // Somebody with a hat and a big nose warms his hands on a mug.
    s.moveTo(-1.2, 0);
    s.bezierCurveTo(-1.2, 0.9, -0.8, 1.05, -0.42, 1.15);
    s.lineTo(-0.45, 1.98);
    s.lineTo(-0.86, 2.0);
    s.lineTo(-0.82, 2.16);
    s.lineTo(-0.38, 2.2);
    s.bezierCurveTo(-0.34, 2.86, 0.28, 2.8, 0.36, 2.2);
    s.lineTo(0.78, 2.12);
    s.lineTo(0.76, 1.98);
    s.lineTo(0.36, 1.96);
    s.bezierCurveTo(1.02, 2.06, 1.06, 1.5, 0.42, 1.52);
    s.bezierCurveTo(0.5, 1.2, 0.3, 1.1, 0.24, 1.04);
    s.bezierCurveTo(0.6, 1.0, 0.8, 0.8, 0.86, 0.5);
    s.lineTo(1.16, 0.86);
    s.lineTo(1.16, 1.36);
    s.lineTo(1.66, 1.36);
    s.lineTo(1.66, 0.76);
    s.lineTo(1.36, 0.68);
    s.lineTo(0.96, 0);
  } else {
    // Somebody sleeps on his back, with a cap that has a bobble.
    s.moveTo(-1.8, 0);
    s.lineTo(-1.8, 0.4);
    s.bezierCurveTo(-1.8, 0.95, -1.45, 0.95, -1.36, 0.46);
    s.bezierCurveTo(-1.05, 0.4, -0.95, 1.55, -0.1, 1.55);
    s.bezierCurveTo(0.42, 1.55, 0.5, 0.72, 0.68, 0.64);
    s.bezierCurveTo(0.7, 0.86, 0.72, 0.94, 0.86, 0.98);
    s.bezierCurveTo(0.8, 1.52, 1.24, 1.5, 1.18, 1.0);
    s.lineTo(1.34, 0.96);
    s.bezierCurveTo(1.9, 1.0, 2.0, 0.5, 2.3, 0.3);
    s.lineTo(2.3, 0);
  }
  s.closePath();
  const flat = new THREE.ShapeGeometry(s, 5);
  const color = new Float32Array(flat.getAttribute('position').count * 3);
  const dark = tone('#2c1206');
  for (let i = 0; i < color.length; i += 3) dark.toArray(color, i);
  flat.setAttribute('color', new THREE.BufferAttribute(color, 3));
  if (kind === 'mug') return flat;
  const zed = (x: number, y: number, size: number): THREE.BufferGeometry[] => [board([x, y + size, 0], [size * 1.5, 0.12, 0.02], dark, { bevel: 0.002 }), board([x, y, 0], [size * 1.5, 0.12, 0.02], dark, { bevel: 0.002 }), board([x, y + size / 2, 0], [size * 1.7, 0.12, 0.02], dark, { roll: 0.72, bevel: 0.002 })];
  return join([flat, ...zed(1.5, 1.7, 0.42), ...zed(2.05, 2.3, 0.3)]);
}

// ------------------------------------------------------------------------------- where they live

export interface TentLook {
  wide: number;
  long: number;
  tall: number;
  canvas?: string;
  /** With the pipe of a stove. */
  pipe?: boolean;
  /** Somebody is at home, and one sees his shadow on the canvas. Otherwise the tent is open. */
  home?: 'mug' | 'snore';
  /** Nobody is at home, and no light burns. */
  dark?: boolean;
}

/** A tent with a ridge and low walls, deep under snow. It looks along +Z; its foot is in the middle. */
export function ridgeTent(random: Random, o: TentLook): THREE.Group {
  const { wide, long, tall, pipe = false, home, dark = false } = o;
  const base = tone(o.canvas ?? random.pick(KHAKI));
  const seed = random.range(0, 40);
  const [w, l, wall] = [wide / 2, long / 2, tall * 0.33];
  const bays = Math.max(2, Math.round(long / 2.4));
  /** It hangs through between its poles. */
  const hang = (z: number): number => Math.sin(((z + l) / long) * bays * Math.PI) ** 2;
  const EAVE = 0.7;
  const dye = (out: THREE.Color, p: THREE.Vector3, light: number, where = seed): THREE.Color => (dark ? mottled(out, base, p, 0.16, 0.8, where) : lit(out, base, p, light, where));
  /** Across the tent: -1 = its left foot, 0 = the ridge, 1 = its right foot. */
  const cut = (t: number, z: number, out: THREE.Vector3): THREE.Vector3 => {
    const a = Math.abs(t);
    const side = t < 0 ? -1 : 1;
    const sag = hang(z);
    if (a > EAVE) {
      const k = (a - EAVE) / (1 - EAVE);
      return out.set(side * (w + 0.2 * k - 0.06 * sag * Math.sin(k * Math.PI)), wall * (1 - k), z);
    }
    const k = a / EAVE;
    return out.set(side * w * k, lerp(tall, wall, k) - tall * (0.045 + 0.05 * sag) * Math.sin(k * Math.PI) - tall * 0.035 * sag * (1 - k), z);
  };
  const glow = (p: THREE.Vector3): number => Math.exp(-(((p.y - tall * 0.36) / (tall * 0.34)) ** 2)) * (0.4 + 0.6 * Math.exp(-(((p.z - l * 0.3) / (l * 0.8)) ** 2)));
  const cloth: THREE.BufferGeometry[] = [];
  const columns = bays * 4;
  cloth.push(skin(13, columns, (i, k, out) => cut(lerp(-1, 1, i / 12), lerp(-l, l, k / columns), out), (_i, k, p, out) => dye(out, p, glow(p)).multiplyScalar(k % 4 === 0 ? 0.55 : 1), true));
  // A scalloped edge hangs over the walls.
  for (const side of [-1, 1]) cloth.push(skin(3, columns * 2, (i, k, out) => {
    const z = lerp(-l, l, k / (columns * 2));
    out.set(side * (w + 0.02 + 0.09 * i), wall + 0.03 - i * 0.17 - (i === 2 ? 0.09 * Math.abs(Math.sin((k * Math.PI) / 4)) : 0), side * z);
  }, (i, _k, p, out) => dye(out, p, 0.1).multiplyScalar(i === 2 ? 0.6 : 1), true));
  for (const dir of [1, -1]) cloth.push(skin(8, 8, (i, k, out) => {
    const y = tall * (1 - i / 7);
    const half = y > wall ? (w * (tall - y)) / (tall - wall) : w + 0.2 * (1 - y / wall);
    const u = lerp(1, -1, k / 8);
    out.set(dir * u * half, y, dir * (l + 0.05 * Math.sin(u * 7 + seed)));
  }, (_i, k, p, out) => dye(out, p, (dir > 0 ? 1.15 : 0.7) * Math.exp(-(((p.y - tall * 0.34) / (tall * 0.36)) ** 2)) * (0.5 + 0.5 * Math.cos((k / 4 - 1) * 1.3)), seed + 7), true));
  const g = new THREE.Group();
  g.add(bare(() => part(join(cloth), dark ? 'cloth' : 'window')));
  // Thick snow on the roof; its edge is crooked, and here and there it has slid down.
  const snow = skin(15, 14, (i, k, out) => {
    const t = lerp(-0.72, 0.72, i / 14);
    const z = lerp(-l - 0.24, l + 0.24, k / 14);
    cut(t, clamp(z, -l, l), out).setZ(z);
    const slid = 0.62 - 0.26 * Math.max(0, fbm(z * 0.42 + seed, Math.sign(t) * 7, 0, 3) + 0.1);
    const thick = 0.36 * smooth(slid + 0.06, slid - 0.1, Math.abs(t)) * smooth(l + 0.24, l - 0.1, Math.abs(z)) * (0.85 + 0.3 * fbm(z * 0.9, t * 3 + seed, 0, 2));
    const lean = Math.atan2(tall - wall, w);
    out.x += Math.sign(t) * Math.min(1, Math.abs(t) * 7) * Math.sin(lean) * thick;
    out.y += Math.cos(lean) * thick + thick * 0.4 * (1 - Math.min(1, Math.abs(t) * 5)) - 0.09 * (1 - Math.min(1, thick * 9));
  }, (_i, _k, _p, out) => out.copy(SNOW), true);
  g.add(part(snow, 'snow'), part(drift(random, w + 0.5, l + 0.3, -0.08), 'snow'));
  const poles: THREE.BufferGeometry[] = [bough([[0, tall - 0.05, -l - 0.3], [0, tall - 0.1, 0], [0, tall - 0.03, l + 0.5]], () => 0.1, grain(DARK), { sides: 7, rows: 8, rough: 0.06 }), pole([0, 0, l + 0.16], tall + 0.45, 0.1, 0.05)];
  const ropes: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) for (const z of [-l * 0.9, l * 0.9]) {
    const peg: Vec = [side * (w + 1.5), 0.1, z * 1.16];
    ropes.push(cord([[side * w, wall, z], [side * (w + 0.8), wall * 0.52, z * 1.08], peg], 0.035));
    poles.push(board(peg, [0.12, 0.5, 0.12], PALE, { roll: side * -0.35, bevel: 0.03 }));
  }
  g.add(part(join(poles), 'wood'), part(join(ropes), 'cloth'));
  if (dark) {
    g.add(part(join([0.35, 0.85, 1.35, 1.85].map((y) => cord([[-0.12, y, l + 0.12], [0.12, y + 0.16, l + 0.12]], 0.03))), 'cloth'));
  } else if (home) {
    const shape = shade(home);
    const size = Math.min(1.25, tall / 4.2);
    shape.scale(size, size, 1).translate(home === 'snore' ? -0.5 : 0, tall * 0.13, l + 0.1);
    g.add(bare(() => part(shape, 'window')));
    // The way in is laced up.
    g.add(part(join([0.35, 0.8, 1.25].map((y) => cord([[w * 0.7 - 0.12, y, l + 0.12], [w * 0.7 + 0.12, y + 0.16, l + 0.12]], 0.03))), 'cloth'));
  } else {
    const door = bare(() => doorway(random, wide * 0.42, tall * 0.62, base.clone().lerp(WARM, 0.15).multiplyScalar(0.8)));
    door.position.z = l + 0.07;
    g.add(door);
  }
  g.add(bare(() => part(join(patches(random, 2, wide * 0.8, tall, () => ({ p: [random.pick([-1, 1]) * w * random.range(0.56, 0.74), tall * random.range(0.12, 0.3), l + 0.1], turn: 0, tilt: 0 }))), 'cloth')));
  if (!dark) g.add(hanging([0, tall + 0.05, l + 0.5], 0.3, 1.15));
  if (pipe) {
    const [x, z] = [w * 0.52, -l * 0.35];
    g.add(part(join([bough([[x, tall * 0.5, z], [x, tall + 0.3, z], [x + 0.06, tall + 1.3, z]], () => 0.2, grain(IRON, 0.1), { sides: 10, rows: 6, rough: 0.04 }), turned([x + 0.06, tall + 1.5, z], [[-0.1, 0.4], [0.02, 0.38], [0.22, 0.02]], (_i, _a, _p, out) => out.copy(IRON), { sides: 12 })]), 'metal'), part(cushion(0.34, 0.34, random, SNOW, { x: x + 0.06, y: tall + 1.6, z, thick: 0.16 }), 'snow'));
  }
  return compact(g);
}

/** A round tent with a pointed roof. */
export function bellTent(random: Random, o: { r: number; tall: number; canvas?: string }): THREE.Group {
  const { r, tall } = o;
  const base = tone(o.canvas ?? random.pick(KHAKI));
  const trim = tone(random.pick(['#b8402e', '#4a78b8', '#6a9a4a']));
  const seed = random.range(0, 40);
  const wall = tall * 0.32;
  const sides = 36;
  const rows = [[0.001, tall], [0.3, tall * 0.78], [0.62, tall * 0.55], [1.02, wall + 0.05], [1.08, wall - 0.2], [1.0, wall - 0.08], [1.02, wall * 0.5], [1.06, 0]] as const;
  const shell = skin(rows.length, sides, (i, k, out) => {
    const a = (k / sides) * TAU;
    const [share, y] = rows[i] as readonly [number, number];
    const fold = 1 - (i > 0 && i < 4 ? 0.05 : 0.02) * Math.abs(Math.sin((k * Math.PI) / 4));
    out.set(Math.cos(a) * r * share * fold, y - (i === 4 ? 0.1 * Math.abs(Math.sin((k * Math.PI) / 2)) : 0), Math.sin(a) * r * share * fold);
  }, (i, k, p, out) => {
    lit(out, Math.floor((k + 2) / 4) % 2 ? base : tone('#ecdcb0'), p, i > 4 ? 1 : 0.6 * Math.exp(-(((p.y - wall) / (tall * 0.4)) ** 2)), seed);
    if (i === 4) out.copy(trim).multiplyScalar(0.3);
  });
  const g = new THREE.Group();
  g.add(bare(() => part(shell, 'window')));
  const cap = skin(5, sides, (i, k, out) => {
    const a = (k / sides) * TAU;
    const slid = 0.62 + 0.22 * fbm(Math.cos(a) * 1.4 + seed, Math.sin(a) * 1.4, 0, 3);
    const share = [0.001, 0.3, 0.7, 0.94, 1][i] as number;
    const at = share * slid;
    const thick = [0.24, 0.3, 0.3, 0.16, -0.06][i] as number;
    out.set(Math.cos(a) * r * (at + thick * 0.24), lerp(tall, wall, at / 1.02) + thick * 0.75, Math.sin(a) * r * (at + thick * 0.24));
  }, (_i, _k, _p, out) => out.copy(SNOW));
  g.add(part(join([cap, drift(random, r + 0.4, r + 0.4, -0.08)]), 'snow'));
  const door = bare(() => doorway(random, r * 0.78, wall * 1.5, base.clone().multiplyScalar(0.8)));
  door.position.z = r * 1.05;
  door.rotation.x = -0.06;
  g.add(door, hanging([r * 0.62, wall + 0.2, r * 0.98], 0.25, 1.1));
  const ropes: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + 0.5;
    ropes.push(cord([[Math.cos(a) * r, wall, Math.sin(a) * r], [Math.cos(a) * (r + 1.4), 0.05, Math.sin(a) * (r + 1.4)]], 0.035));
  }
  g.add(part(join(ropes), 'cloth'), part(join([pole([0, tall - 0.6, 0], 1.3, 0.09), disc([0, tall + 0.72, 0], [0, 1, 0], 0.16, trim, trim, 8)]), 'wood'));
  return compact(g);
}

// ----------------------------------------------------------------------------- where one can jump

/** A tent with a roof as tight as a drum. No snow stays on it: stripes tell from afar where one can jump. */
export const drum: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.05, 40));
  const base = tone(random.pick(KHAKI));
  const red = tone('#d8452e');
  const cream = tone('#fbecc4');
  const sides = 48;
  const rows = [[0.001, 0.02], [0.3, 0.02], [0.62, 0.01], [0.9, -0.01], [1.0, -0.1], [1.06, -0.46], [1.0, -0.5], [1.02, -tall * 0.4 - 0.2], [1.06, -tall * 0.75], [1.12, -tall - 0.05]] as const;
  const at = (i: number, n: number, out: THREE.Vector3): void => {
    const a = (n / sides) * TAU;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const [share, y] = rows[i] as readonly [number, number];
    const r = border(halfX, halfS, cos, sin, i > 6 ? 5 : 7) * share * (i > 5 ? 1 + 0.02 * Math.sin(n * 2.2 + i) : 1);
    out.set(cos * r, y - (i === 5 ? 0.12 * Math.abs(Math.sin((n * Math.PI) / 4)) : 0), sin * r);
  };
  const roof = skin(6, sides, at, (i, n, p, out) => mottled(out, i === 5 ? (n % 8 < 4 ? red : cream) : Math.floor((n + 3) / 6) % 2 ? red : cream, p, 0.08, 0.9));
  const walls = skin(5, sides, (i, n, out) => at(i + 5, n, out), (i, n, p, out) => lit(out, base, p, i < 2 ? 0.16 : 0.85 * Math.exp(-(((p.y + tall * 0.66) / (tall * 0.42)) ** 2)), solid.id).multiplyScalar(n % 12 === 0 ? 0.6 : 1));
  const g = new THREE.Group();
  g.add(bare(() => part(roof, 'cloth')), bare(() => part(walls, 'window')));
  const poles: THREE.BufferGeometry[] = [];
  const ropes: THREE.BufferGeometry[] = [];
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    const [x, z] = [sx * (halfX - 0.1), sz * (halfS - 0.1)];
    poles.push(bough([[x * 1.06, -tall - 0.3, z * 1.06], [x * 1.03, -tall * 0.4, z * 1.03], [x * 1.02, 0.42, z * 1.02]], () => 0.11, grain(DARK), { sides: 7, rows: 6, rough: 0.08, seed: x }));
    poles.push(turned([x * 1.02, 0.46, z * 1.02], [[-0.12, 0.02], [0, 0.16], [0.16, 0.02]], (_i, _a, p, out) => mottled(out, red, p, 0.1), { sides: 8 }));
    const peg: Vec = [x * 1.36 + sx * 0.4, -tall - 0.02, z * 1.3 + sz * 0.4];
    ropes.push(cord([[x, 0.1, z], [(x + peg[0]) / 2, -tall * 0.5 - 0.1, (z + peg[2]) / 2], peg], 0.035));
    poles.push(board([peg[0], -tall + 0.06, peg[2]], [0.12, 0.42, 0.12], PALE, { tilt: sz * 0.3, roll: -sx * 0.3, bevel: 0.03 }));
  }
  g.add(part(join(poles), 'wood'), part(join(ropes), 'cloth'));
  g.add(bare(() => part(join([0, 1, 2, 3].flatMap((side) => {
    const [reach, away] = side % 2 ? [halfS, halfX] : [halfX, halfS];
    const turn = (side * Math.PI) / 2;
    return patches(random, 2, reach * 1.9, tall, (x, y) => ({ p: [Math.sin(turn) * (away * 1.06 + 0.05) + Math.cos(turn) * x, y, Math.cos(turn) * (away * 1.06 + 0.05) - Math.sin(turn) * x], turn, tilt: 0 }));
  })), 'cloth')));
  if (tall > 1.8) for (const turn of [0, Math.PI]) {
    const door = bare(() => doorway(random, 1.7, Math.min(2, tall - 0.5), base.clone().multiplyScalar(0.8)));
    door.position.set(0, -tall, (turn ? -1 : 1) * (halfS * 1.13));
    door.rotation.y = turn;
    g.add(door);
  }
  g.add(part(drift(random, halfX * 1.2, halfS * 1.2, -tall - 0.1), 'snow'));
  return compact(g);
};

/** A long tent in which many could sleep. Boards lie along its ridge, because somebody always has to shovel the snow down. */
export const longTent: PieceMaker = (solid, k) => {
  const { random } = k;
  const { halfX, halfS } = solid;
  const tall = Math.max(solid.top - solid.bottom, Math.min(-k.below + 0.05, 40));
  const base = tone(random.pick(KHAKI));
  const spread = tall * 0.44;
  const bays = Math.max(3, Math.round((halfS * 2) / 4.4));
  const columns = bays * 4;
  const hang = (n: number): number => Math.sin((n / 4) * Math.PI) ** 2;
  const at = (side: number, t: number, n: number, out: THREE.Vector3): THREE.Vector3 => out.set(side * (halfX + 0.05 + spread * t - 0.24 * Math.sin(Math.PI * t) - 0.16 * hang(n) * Math.sin(Math.PI * Math.min(1, t * 1.2))), -0.08 - tall * t - 0.1 * hang(n) * (1 - t), side * lerp(-halfS, halfS, n / columns));
  const glow = (p: THREE.Vector3): number => Math.exp(-(((p.y + tall * 0.68) / (tall * 0.3)) ** 2)) * (0.55 + 0.45 * Math.cos((p.z / halfS) * 2.2) ** 2);
  const cloth = [1, -1].map((side) => skin(9, columns, (i, n, out) => at(side, i / 8, n, out), (_i, n, p, out) => lit(out, base, p, glow(p), solid.id).multiplyScalar(n % 4 === 0 ? 0.55 : 1), true));
  for (const dir of [1, -1]) cloth.push(skin(8, 10, (i, n, out) => {
    const t = i / 7;
    const wide = halfX + spread * t;
    out.set(dir * lerp(wide, -wide, n / 10), -0.08 - tall * t, dir * (halfS - 0.04 + 0.07 * Math.sin(n * 1.9)));
  }, (_i, n, p, out) => lit(out, base, p, 0.95 * Math.exp(-(((p.y + tall * 0.66) / (tall * 0.36)) ** 2)) * (0.5 + 0.5 * Math.cos((n / 5 - 1) * 1.3)), solid.id + 3), true));
  const g = new THREE.Group();
  g.add(bare(() => part(join(cloth), 'window')));
  const snow = [1, -1].map((side) => skin(9, columns, (i, n, out) => {
    const t = (i / 8) * 0.76;
    at(side, t, n, out);
    const slid = 0.6 - 0.3 * Math.max(0, fbm(out.z * 0.36 + solid.id, side * 7, 0, 3) + 0.14);
    const thick = 0.34 * smooth(slid + 0.1, slid - 0.06, t) * smooth(0, 0.06, t) * smooth(halfS + 0.05, halfS - 0.5, Math.abs(out.z));
    out.x += side * thick * 0.92;
    out.y += thick * 0.4 - 0.05 * (1 - Math.min(1, thick * 9));
  }, (_i, _n, _p, out) => out.copy(SNOW), true));
  g.add(part(join([...snow, drift(random, halfX + spread + 0.5, halfS * 0.95, -tall - 0.12)]), 'snow'));
  const boards = Array.from({ length: Math.round((halfS * 2) / 0.62) }, (_, i, all = Math.round((halfS * 2) / 0.62)) => board([0, -0.07 + random.range(-0.012, 0.012), lerp(-halfS, halfS, (i + 0.5) / all)], [halfX * 2 + random.range(-0.02, 0.24), 0.14, ((halfS * 2) / all) * 0.95], tone('#c48f58').clone().multiplyScalar(random.range(0.82, 1.12)), { bevel: 0.035, shift: i * 1.9 }));
  g.add(part(join(boards), 'wood'));
  const poles: THREE.BufferGeometry[] = [];
  const ropes: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= bays; i++) {
    const z = lerp(-halfS, halfS, i / bays);
    for (const side of [-1, 1]) {
      const [x0, x1] = [side * (halfX + 0.08), side * (halfX + spread + 0.05)];
      if (i === 0 || i === bays) poles.push(bough([[x1, -tall - 0.3, z], [(x0 + x1) / 2, -tall / 2 - 0.08, z], [x0, -0.02, z]], () => 0.12, grain(DARK), { sides: 7, rows: 7, rough: 0.07, seed: i + side }));
      if (i % 2 === 0) ropes.push(cord([[side * (halfX + spread * 0.3), -tall * 0.3, z], [side * (halfX + spread + 1.6), -tall, z + 0.4]], 0.035));
    }
  }
  g.add(part(join(poles), 'wood'), part(join(ropes), 'cloth'));
  g.add(bare(() => part(join(patches(random, 5, halfS * 1.7, tall, (x, y) => ({ p: [-(halfX + spread * (-y / tall)) - 0.02, y, x], turn: -Math.PI / 2, tilt: -Math.atan2(spread, tall) }))), 'cloth')));
  for (const turn of [0, Math.PI]) {
    const dir = turn ? -1 : 1;
    const door = bare(() => doorway(random, 2.6, Math.min(3.4, tall * 0.56), base.clone().multiplyScalar(0.8)));
    door.position.set(0, -tall, dir * (halfS + 0.09));
    door.rotation.y = turn;
    g.add(door, hanging([dir * 1.1, -tall * 0.24, dir * (halfS + 0.35)], 0.3));
  }
  const x = halfX + spread * 0.42;
  g.add(part(join([bough([[x, -tall * 0.44, -halfS * 0.4], [x, 0.8, -halfS * 0.4], [x + 0.05, 2.1, -halfS * 0.4]], () => 0.24, grain(IRON, 0.1), { sides: 10, rows: 8, rough: 0.04 }), turned([x + 0.05, 2.35, -halfS * 0.4], [[-0.1, 0.46], [0.02, 0.44], [0.24, 0.02]], (_i, _a, _p, out) => out.copy(IRON), { sides: 12 })]), 'metal'));
  return compact(g);
};
