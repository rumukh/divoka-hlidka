import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { fbm } from '../../core/noise';
import type { Random } from '../../core/rng';
import { surface } from '../surface';

/** Crooked natural shapes for everything she stands on or climbs: trunks, logs, boulders, roots, boards. */

export type Vec = readonly [x: number, y: number, z: number];

const colors = new Map<string, THREE.Color>();
/** A colour, made once. Do not change it. */
export function tone(value: string): THREE.Color {
  let found = colors.get(value);
  if (!found) {
    found = new THREE.Color(value);
    colors.set(value, found);
  }
  return found;
}

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
export const ease = (t: number): number => t * t * (3 - 2 * t);

/** A mesh with one of the surfaces of the game. `variant` = an own copy of the material. */
export function part(geometry: THREE.BufferGeometry, name: string, variant = ''): THREE.Mesh {
  const mesh = new THREE.Mesh(geometry, surface(name, variant));
  mesh.userData.own = true;
  return mesh;
}

/** Several shapes of the same surface as one. */
export function join(shapes: readonly THREE.BufferGeometry[]): THREE.BufferGeometry {
  if (shapes.length === 1) return shapes[0] as THREE.BufferGeometry;
  const all = mergeGeometries(shapes as THREE.BufferGeometry[]);
  for (const shape of shapes) shape.dispose();
  return all;
}

const p = new THREE.Vector3();
const q = new THREE.Vector3();
const c = new THREE.Color();

/**
 * A skin over rings of points: `rows` rings with `sides` points each, closed around. For the outside to be outside the rings go from the
 * middle of the top outwards and down, and each ring from X to Z. The texture runs along the rings (U, in units) and from ring to ring (V).
 */
export function skin(rows: number, sides: number, at: (i: number, k: number, out: THREE.Vector3) => void, shade: (i: number, k: number, place: THREE.Vector3, out: THREE.Color) => void, open = false): THREE.BufferGeometry {
  const wide = sides + 1;
  const position = new Float32Array(rows * wide * 3);
  const color = new Float32Array(rows * wide * 3);
  const uv = new Float32Array(rows * wide * 2);
  let round = 0;
  for (let i = 0; i < rows; i++) {
    let around = 0;
    for (let k = 0; k <= sides; k++) {
      const o = (i * wide + k) * 3;
      at(i, open ? k : k % sides, p);
      p.toArray(position, o);
      c.setRGB(1, 1, 1);
      shade(i, open ? k : k % sides, p, c);
      c.toArray(color, o);
      if (k > 0) around += Math.hypot(p.x - (position[o - 3] as number), p.y - (position[o - 2] as number), p.z - (position[o - 1] as number));
    }
    round = Math.max(round, around);
  }
  for (let k = 0; k <= sides; k++) {
    let run = 0;
    for (let i = 0; i < rows; i++) {
      const o = i * wide + k;
      if (i > 0) {
        const o1 = o * 3;
        const o0 = (o - wide) * 3;
        run += Math.hypot((position[o1] as number) - (position[o0] as number), (position[o1 + 1] as number) - (position[o0 + 1] as number), (position[o1 + 2] as number) - (position[o0 + 2] as number));
      }
      uv[o * 2] = (k / sides) * round;
      uv[o * 2 + 1] = -run;
    }
  }
  const index: number[] = [];
  for (let i = 0; i < rows - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const a = i * wide + k;
      index.push(a, a + 1, a + wide, a + 1, a + wide + 1, a + wide);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  if (!open) {
    // The first and the last point of a ring are the same place.
    const normal = g.getAttribute('normal');
    for (let i = 0; i < rows; i++) {
      const a = i * wide;
      p.fromBufferAttribute(normal, a);
      q.fromBufferAttribute(normal, a + sides).add(p).normalize();
      normal.setXYZ(a, q.x, q.y, q.z);
      normal.setXYZ(a + sides, q.x, q.y, q.z);
    }
  }
  return g;
}

/** Distance from the middle to the border of a rectangle with rounded corners, in direction (cos, sin). `square`: 2 = ellipse, 8 = nearly a rectangle. */
export function border(halfX: number, halfZ: number, cos: number, sin: number, square: number): number {
  return (Math.abs(cos / halfX) ** square + Math.abs(sin / halfZ) ** square) ** (-1 / square);
}

export interface BoulderOptions {
  square?: number;
  /** How far it bulges below its upper side, and how rough it is, in units. */
  bulge?: number;
  rough?: number;
  /** Rounding of the upper edge. */
  edge?: number;
  sides?: number;
  seed?: number;
  /** Rise of the upper side for each unit to the right and along the way. */
  riseX?: number;
  riseS?: number;
}

/**
 * A block with a level top and crooked sides: [sides, top]. Its top reaches as far as what one can stand on; the origin is in the middle of
 * the top. `colorOf` gets the height below the top.
 */
export function boulder(halfX: number, halfZ: number, tall: number, side: (deep: number, place: THREE.Vector3, out: THREE.Color) => void, top: (place: THREE.Vector3, out: THREE.Color) => void, o: BoulderOptions = {}): [THREE.BufferGeometry, THREE.BufferGeometry] {
  const { square = 4, bulge = 0.3, rough = 0.22, edge = 0.22, sides = 30, seed = 0, riseX = 0, riseS = 0 } = o;
  const rows = Math.max(4, Math.min(12, Math.round(tall / 0.9) + 3));
  const rim = Math.min(edge, tall * 0.4);
  const lift = (x: number, z: number): number => riseX * x - riseS * z;
  const ring = (k: number): [number, number, number] => {
    const a = (k / sides) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    return [cos, sin, border(halfX, halfZ, cos, sin, square)];
  };
  const wall = skin(
    rows,
    sides,
    (i, k, out) => {
      const [cos, sin, r] = ring(k);
      const t = i / (rows - 1);
      const y = -rim - (tall - rim) * t;
      const n = fbm(cos * r * 0.45 + seed * 3.1, y * 0.45 + seed, sin * r * 0.45, 3);
      const wide = r + bulge * Math.sin(Math.min(1, t * 1.3) * Math.PI * 0.5) + (i > 0 ? n * rough * 1.6 + rough * 0.4 : 0);
      out.set(cos * wide, y + lift(cos * r, sin * r), sin * wide);
    },
    (i, _k, place, out) => side((i / (rows - 1)) * tall, place, out),
  );
  const cap = skin(
    5,
    sides,
    (i, k, out) => {
      const [cos, sin, r] = ring(k);
      // From the middle over the rounding to the edge of the wall.
      const share = [0.001, 0.5, Math.max(0.55, 1 - rim / Math.min(halfX, halfZ)), 0.985, 1][i] as number;
      const y = [0, 0, 0, -rim * 0.45, -rim][i] as number;
      out.set(cos * r * share, y + lift(cos * r * share, sin * r * share), sin * r * share);
    },
    (_i, _k, place, out) => top(place, out),
  );
  level(cap);
  // Where it bends down the texture goes on with its length, or it would be smeared over the edge.
  const position = cap.getAttribute('position');
  const uv = cap.getAttribute('uv') as THREE.BufferAttribute;
  for (let k = 0; k <= sides; k++) {
    let more = 0;
    for (let i = 3; i < 5; i++) {
      const at = i * (sides + 1) + k;
      const before = at - sides - 1;
      const x = position.getX(at);
      const z = position.getZ(at);
      const r = Math.hypot(x, z);
      const out = r - Math.hypot(position.getX(before), position.getZ(before));
      more += Math.hypot(out, position.getY(at) - lift(x, z) - (position.getY(before) - lift(position.getX(before), position.getZ(before)))) - out;
      uv.setXY(at, x * (1 + more / r), z * (1 + more / r));
    }
  }
  return [wall, cap];
}

/** Texture coordinates from above, for level shapes. */
export function level(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = g.getAttribute('position');
  const uv = g.getAttribute('uv') as THREE.BufferAttribute;
  for (let i = 0; i < position.count; i++) uv.setXY(i, position.getX(i), position.getZ(i));
  return g;
}

export interface TrunkOptions {
  sides?: number;
  /** How much wider it is at its foot, and how high that reaches. */
  foot?: number;
  footTall?: number;
  /** Depth of the furrows as a share of the radius, and their number. */
  furrow?: number;
  furrows?: number;
  /** How far it leaves its line, in units. */
  bent?: number;
  seed?: number;
  /** Radius at the top as a share. */
  taper?: number;
}

/** An upright trunk from y = `bottom` to y = 0, with the radius it has for whoever climbs it. */
export function trunk(radius: number, tall: number, shade: (deep: number, a: number, place: THREE.Vector3, out: THREE.Color) => void, o: TrunkOptions = {}): THREE.BufferGeometry {
  const { sides = Math.max(12, Math.min(48, Math.round(radius * 12))), foot = 0.7, footTall = Math.min(4, tall * 0.4), furrow = 0.05, furrows = 7, bent = 0, seed = 0, taper = 1 } = o;
  const rows = Math.max(6, Math.min(70, Math.round(tall / Math.max(0.28, radius * 0.32))));
  return skin(
    rows,
    sides,
    (i, k, out) => {
      const t = i / (rows - 1);
      const deep = t * tall;
      const a = (k / sides) * Math.PI * 2;
      const low = Math.max(0, 1 - (tall - deep) / footTall);
      const roots = low * low * foot * (0.75 + 0.45 * Math.sin(a * 5 + seed * 2.3) + 0.3 * Math.sin(a * 3 + seed));
      const groove = furrow * (Math.sin(a * furrows + fbm(deep * 0.16, seed, a, 2) * 5) * 0.6 + fbm(Math.cos(a) * 2 + seed, deep * 0.35, Math.sin(a) * 2, 3) * 0.9);
      const r = radius * (lerp(taper, 1, Math.min(1, t * 2)) + groove) + radius * roots;
      out.set(Math.cos(a) * r + Math.sin(deep * 0.3 + seed) * bent, -deep, Math.sin(a) * r + Math.cos(deep * 0.23 + seed) * bent);
    },
    (i, k, place, out) => shade((i / (rows - 1)) * tall, (k / sides) * Math.PI * 2, place, out),
  );
}

/** A lying or slanting log through several points, with the radius at each share of its length. */
export function bough(points: readonly Vec[], radius: (t: number) => number, shade: (t: number, a: number, place: THREE.Vector3, out: THREE.Color) => void, o: { sides?: number; rows?: number; rough?: number; seed?: number; flat?: number } = {}): THREE.BufferGeometry {
  const { sides = 12, rows = Math.max(4, points.length * 5), rough = 0.06, seed = 0, flat = 0 } = o;
  const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  const at = new THREE.Vector3();
  const along = new THREE.Vector3();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  let last = -1;
  return skin(
    rows,
    sides,
    (i, k, out) => {
      const t = i / (rows - 1);
      if (i !== last) {
        last = i;
        curve.getPoint(t, at);
        curve.getTangent(t, along);
        right.crossVectors(along, Math.abs(along.y) > 0.92 ? AHEAD : UP).normalize();
        up.crossVectors(right, along).normalize();
      }
      // The ring runs so that its outside is outside.
      const a = -(k / sides) * Math.PI * 2;
      const r = radius(t) * (1 + rough * fbm(Math.cos(a) * 1.7 + seed, t * points.length * 1.4, Math.sin(a) * 1.7, 2) * 2);
      const high = Math.sin(a) * r;
      out.copy(at).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, flat > 0 ? Math.min(high, r * (1 - flat)) : high);
    },
    (i, k, place, out) => shade(i / (rows - 1), -(k / sides) * Math.PI * 2, place, out),
  );
}
const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, -1);

/** The round end of a log: a disc with rings, looking along `axis`. */
export function disc(at: Vec, axis: Vec, radius: number, light: THREE.Color, dark: THREE.Color, sides = 14): THREE.BufferGeometry {
  const n = new THREE.Vector3(...axis).normalize();
  const right = new THREE.Vector3().crossVectors(Math.abs(n.y) > 0.9 ? AHEAD : UP, n).normalize();
  const up = new THREE.Vector3().crossVectors(n, right);
  const g = skin(
    5,
    sides,
    (i, k, out) => {
      const a = -(k / sides) * Math.PI * 2;
      const r = radius * ([0.001, 0.3, 0.62, 0.92, 1][i] as number);
      out.set(at[0], at[1], at[2]).addScaledVector(right, Math.cos(a) * r).addScaledVector(up, Math.sin(a) * r).addScaledVector(n, [0.02, 0.03, 0.02, 0.03, 0][i] as number);
    },
    (i, _k, _p, out) => out.copy(light).lerp(dark, [0.6, 0.1, 0.5, 0.15, 1][i] as number),
  );
  return g;
}

/** A board with bevelled edges: its middle, its size along X, Y and Z, and a turn around Y. */
export function board(at: Vec, size: Vec, color: THREE.Color, o: { turn?: number; tilt?: number; roll?: number; bevel?: number; shift?: number } = {}): THREE.BufferGeometry {
  const { turn = 0, tilt = 0, roll = 0, bevel = 0.05, shift = 0 } = o;
  const [w, h, l] = [size[0] / 2, size[1] / 2, size[2] / 2];
  const b = Math.min(bevel, w * 0.45, h * 0.45, l * 0.45);
  const position: number[] = [];
  const normal: number[] = [];
  const uv: number[] = [];
  const shades: number[] = [];
  const index: number[] = [];
  const face = (corners: readonly Vec[], light: number, grain: 'z' | 'x' | 'y'): void => {
    const first = position.length / 3;
    p.set(...(corners[1] as Vec)).sub(q.set(...(corners[0] as Vec)));
    const v = new THREE.Vector3(...(corners[corners.length - 1] as Vec)).sub(q);
    p.cross(v).normalize();
    for (const [x, y, z] of corners) {
      position.push(x, y, z);
      normal.push(p.x, p.y, p.z);
      shades.push(color.r * light, color.g * light, color.b * light);
      // The grain runs along the longest side.
      if (grain === 'z') uv.push(Math.abs(p.y) > 0.6 ? x + shift : y + shift, z + shift * 0.7);
      else if (grain === 'x') uv.push(Math.abs(p.y) > 0.6 ? z + shift : y + shift, x + shift * 0.7);
      else uv.push(Math.abs(p.x) > 0.6 ? z + shift : x + shift, y + shift * 0.7);
    }
    for (let i = 1; i < corners.length - 1; i++) index.push(first, first + i, first + i + 1);
  };
  const grain = l >= w && l >= h ? 'z' : w >= h ? 'x' : 'y';
  for (const s of [1, -1]) {
    const flip = (list: Vec[]): Vec[] => (s > 0 ? list : list.reverse());
    face(flip([[-w + b, s * h, l - b], [w - b, s * h, l - b], [w - b, s * h, -l + b], [-w + b, s * h, -l + b]]), s > 0 ? 1.06 : 0.62, grain);
    face(flip([[s * w, -h + b, l - b], [s * w, -h + b, -l + b], [s * w, h - b, -l + b], [s * w, h - b, l - b]]), 0.86, grain);
    face(flip([[-w + b, -h + b, s * l], [w - b, -h + b, s * l], [w - b, h - b, s * l], [-w + b, h - b, s * l]]), 0.86, grain);
    for (const t of [1, -1]) {
      const turned = (list: Vec[]): Vec[] => (s * t > 0 ? list : list.reverse());
      face(turned([[s * (w - b), t * h, l - b], [s * w, t * (h - b), l - b], [s * w, t * (h - b), -l + b], [s * (w - b), t * h, -l + b]]), t > 0 ? 1.18 : 0.7, grain);
      face(turned([[w - b, t * h, s * (l - b)], [-w + b, t * h, s * (l - b)], [-w + b, t * (h - b), s * l], [w - b, t * (h - b), s * l]]), t > 0 ? 1.18 : 0.7, grain);
      face(turned([[s * w, h - b, t * (l - b)], [s * w, -h + b, t * (l - b)], [s * (w - b), -h + b, t * l], [s * (w - b), h - b, t * l]]).reverse(), 1, grain);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  g.setIndex(index);
  matrix.makeRotationFromEuler(euler.set(tilt, turn, roll, 'YXZ')).setPosition(at[0], at[1], at[2]);
  g.applyMatrix4(matrix);
  return g;
}
const matrix = new THREE.Matrix4();
const euler = new THREE.Euler();

/** A solid of revolution around an upright line: [height, radius] from bottom to top. */
export function turned(at: Vec, outline: readonly (readonly [y: number, r: number])[], shade: (i: number, a: number, place: THREE.Vector3, out: THREE.Color) => void, o: { sides?: number; wobble?: number; seed?: number; wideX?: number; wideZ?: number } = {}): THREE.BufferGeometry {
  const { sides = 18, wobble = 0, seed = 0, wideX = 1, wideZ = 1 } = o;
  // Rings from the top down, so that the outside is outside.
  const line = [...outline].reverse();
  return skin(
    line.length,
    sides,
    (i, k, out) => {
      const [y, r] = line[i] as readonly [number, number];
      const a = (k / sides) * Math.PI * 2;
      const wide = r * (1 + wobble * fbm(Math.cos(a) * 1.3 + seed, y, Math.sin(a) * 1.3, 2));
      out.set(at[0] + Math.cos(a) * wide * wideX, at[1] + y, at[2] + Math.sin(a) * wide * wideZ);
    },
    (i, k, place, out) => shade(line.length - 1 - i, (k / sides) * Math.PI * 2, place, out),
  );
}

/** Small light spots, darker folds: a colour that is not quite the same everywhere. */
export function mottled(out: THREE.Color, base: THREE.Color, place: THREE.Vector3, amount = 0.16, scale = 0.9, seed = 0): THREE.Color {
  const n = fbm(place.x * scale + seed, place.y * scale, place.z * scale - seed, 3);
  return out.copy(base).multiplyScalar(1 + n * amount * 2);
}

/** A cushion of moss (or snow) on an upper side: a thin patch with a ragged edge. */
export function cushion(halfX: number, halfZ: number, random: Random, color: THREE.Color, o: { y?: number; thick?: number; x?: number; z?: number; square?: number; lift?: (x: number, z: number) => number } = {}): THREE.BufferGeometry {
  const { y = 0, thick = 0.09, x: cx = 0, z: cz = 0, square = 3, lift = () => 0 } = o;
  const seed = random.range(0, 50);
  const g = skin(
    5,
    22,
    (i, k, out) => {
      const a = (k / 22) * Math.PI * 2;
      const [cos, sin] = [Math.cos(a), Math.sin(a)];
      const ragged = 0.86 + 0.24 * fbm(cos * 1.8 + seed, 0, sin * 1.8, 3);
      const r = border(halfX, halfZ, cos, sin, square) * ragged * ([0.001, 0.45, 0.8, 0.96, 1][i] as number);
      const [x, z] = [cx + cos * r, cz + sin * r];
      out.set(x, y + lift(x, z) + thick * ([1, 1, 0.9, 0.35, -0.6][i] as number), z);
    },
    (i, _k, place, out) => mottled(out, color, place, 0.22, 1.4, seed).multiplyScalar(i === 4 ? 0.6 : 1),
  );
  return level(g);
}

/** Half the outline of an ivy leaf that hangs down: to the side, and down from its stalk. */
const LEAF: readonly (readonly [side: number, down: number])[] = [[0, 0], [0.3, -0.06], [0.52, 0.24], [0.34, 0.42], [0.3, 0.72], [0, 1]];

export interface Sprout {
  at: Vec;
  /** The way the wall looks there. */
  out: Vec;
  size: number;
  color: THREE.Color;
}

/** Many single leaves on a wall or a trunk: they hang from their stalks and stand off a little, each in its own way. */
export function ivy(sprouts: readonly Sprout[], random: Random): THREE.BufferGeometry {
  const around = [...LEAF, ...LEAF.slice(1, -1).reverse().map(([side, down]) => [-side, down] as const)];
  const each = around.length + 1;
  const position = new Float32Array(sprouts.length * each * 3);
  const normal = new Float32Array(position.length);
  const color = new Float32Array(position.length);
  const index: number[] = [];
  const n = new THREE.Vector3();
  const right = new THREE.Vector3();
  const down = new THREE.Vector3();
  sprouts.forEach(({ at, out, size, color: tint }, i) => {
    n.set(...out).normalize();
    right.crossVectors(UP, n).normalize();
    if (right.lengthSq() < 0.5) right.set(1, 0, 0);
    // Turned a little around the wall's normal, and lifted off the wall.
    const spin = random.range(-0.7, 0.7);
    const lift = random.range(0.15, 0.75);
    down.crossVectors(right, n).applyAxisAngle(n, spin);
    right.applyAxisAngle(n, spin);
    down.multiplyScalar(Math.cos(lift)).addScaledVector(n, Math.sin(lift)).normalize();
    p.crossVectors(down, right).normalize();
    if (p.dot(n) < 0) p.negate();
    const shade = random.range(0.72, 1.18);
    const first = i * each;
    const put = (k: number, side: number, low: number, high: number, light: number): void => {
      q.set(...at).addScaledVector(right, side * size).addScaledVector(down, low * size).addScaledVector(p, high * size);
      q.toArray(position, (first + k) * 3);
      q.copy(p).addScaledVector(right, side * 0.7).normalize().toArray(normal, (first + k) * 3);
      color.set([tint.r * shade * light, tint.g * shade * light, tint.b * shade * light], (first + k) * 3);
    };
    put(0, 0, 0.36, 0.1, 1.15);
    around.forEach(([side, low], k) => put(k + 1, side, low, -0.12 * Math.abs(side) - 0.14 * low * low, 0.88));
    for (let k = 0; k < around.length; k++) {
      const next = ((k + 1) % around.length) + 1;
      index.push(first, first + next, first + k + 1);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(sprouts.length * each * 2), 2));
  g.setIndex(index);
  return g;
}
