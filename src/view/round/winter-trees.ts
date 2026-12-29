import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { materialName } from '../surface';
import { bough, cushion, join, lerp, mottled, tone, turned, type Vec } from './shapes';

/**
 * Trees in the snow: the spruces of the library with a load on every branch, small firs that are nearly buried, bushes with red berries, and
 * single boughs. Each is made once and then registered like the models of the library, so that `put`, `wood`, `border` and `grow` know it.
 */

/** The names under which they are registered. */
export const SNOWY = {
  /** Tall spruces, with a light twin for the distance. */
  spruceA: 'winter_spruce_a',
  spruceB: 'winter_spruce_b',
  spruceFar: 'winter_spruce_lod',
  /** Small firs, about 5, 3.4 and 2.2 tall. */
  firA: 'winter_fir_a',
  firB: 'winter_fir_b',
  firC: 'winter_fir_c',
  /** Bushes with red berries, about 2.4 tall, and bare ones. */
  berries: 'winter_berries',
  twigs: 'winter_twigs',
  /** One bough of a spruce, about 5.5 long, along +Z from the trunk. */
  bough: 'winter_bough',
  /** Dry grass that looks out of the snow. */
  straw: 'winter_straw',
} as const;

/** The spruces for `wood`. */
export const SNOWY_WOOD = [
  { model: SNOWY.spruceA, far: SNOWY.spruceFar, size: [0.7, 1.15], share: 3 },
  { model: SNOWY.spruceB, far: SNOWY.spruceFar, size: [0.75, 1.2], share: 3 },
] as const;
/** Low things for `border`. */
export const SNOWY_BORDER = [
  { model: SNOWY.firB, size: [0.7, 1.3], share: 2 },
  { model: SNOWY.firC, size: [0.7, 1.4], share: 4 },
  { model: SNOWY.berries, size: [0.6, 1.05], share: 3 },
  { model: SNOWY.twigs, size: [0.6, 1.1], share: 3 },
  { model: SNOWY.straw, size: [0.7, 1.2], share: 5 },
] as const;

const named = (name: string): THREE.Material => {
  const material = new THREE.MeshBasicMaterial();
  material.name = name;
  return material;
};

const mesh = (geometry: THREE.BufferGeometry, material: string): THREE.Mesh => {
  // It is kept for the next round, too.
  geometry.userData.shared = true;
  return new THREE.Mesh(geometry, named(material));
};

// ---------------------------------------------------------------------------------- loads of snow

const WHITE = tone('#ffffff');
const SHADE = tone('#cfdcf8');
const UNDER = tone('#93abd8');

type Detail = 'light' | 'usual' | 'fine';
const RINGS: Readonly<Record<Detail, { sides: number; rings: readonly (readonly [wide: number, high: number])[] }>> = {
  light: { sides: 6, rings: [[0.01, 1], [0.78, 0.55], [1, -0.25]] },
  usual: { sides: 7, rings: [[0.01, 1], [0.6, 0.8], [0.97, 0.2], [0.86, -0.4]] },
  fine: { sides: 16, rings: [[0.01, 1], [0.34, 0.95], [0.64, 0.78], [0.86, 0.5], [0.98, 0.14], [0.98, -0.2], [0.82, -0.42]] },
};

/** A soft lump of snow: half sizes along `ahead`, `aside` and `up`. */
function lump(at: THREE.Vector3, ahead: THREE.Vector3, aside: THREE.Vector3, up: THREE.Vector3, size: Vec, seed: number, detail: Detail = 'usual'): THREE.BufferGeometry {
  const { sides, rings } = RINGS[detail];
  const [a, b, c] = size;
  const position: number[] = [];
  const color: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const p = new THREE.Vector3();
  rings.forEach(([r, h], i) => {
    for (let k = 0; k <= sides; k++) {
      const turn = ((k % sides) / sides) * Math.PI * 2;
      const wide = r * (1 + 0.32 * fbm(Math.cos(turn) * 1.3 + seed, h, Math.sin(turn) * 1.3 + seed * 2, 2));
      const [u, v] = [Math.cos(turn) * wide, Math.sin(turn) * wide];
      p.copy(at).addScaledVector(ahead, u * a).addScaledVector(aside, v * b).addScaledVector(up, h * c);
      position.push(p.x, p.y, p.z);
      const shade = i < rings.length - (detail === 'light' ? 2 : 1) ? WHITE : detail === 'light' ? SHADE : UNDER;
      color.push(shade.r, shade.g, shade.b);
      uv.push(u * a, v * b);
      if (i > 0 && k > 0) {
        const q = i * (sides + 1) + k;
        index.push(q - sides - 2, q - sides - 1, q - 1, q - sides - 1, q, q - 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  // Whichever way round the axes are: outside is outside.
  const n = new THREE.Vector3().fromBufferAttribute(g.getAttribute('normal'), 0);
  if (n.dot(up) < 0) {
    for (let i = 0; i < index.length; i += 3) [index[i + 1], index[i + 2]] = [index[i + 2] as number, index[i + 1] as number];
    g.setIndex(index);
    g.computeVertexNormals();
  }
  return g;
}

interface Card {
  /** Where it begins at the trunk, and its tip. */
  inner: THREE.Vector3;
  outer: THREE.Vector3;
  wide: number;
  up: THREE.Vector3;
  index: number[];
}

/** The single twigs of a tree: pieces of its leaves that hang together. */
function cards(position: THREE.BufferAttribute | THREE.InterleavedBufferAttribute, index: ArrayLike<number>): Card[] {
  const parent = Array.from({ length: position.count }, (_, i) => i);
  const root = (i: number): number => {
    let r = i;
    while (parent[r] !== r) r = parent[r] as number;
    while (parent[i] !== r) [parent[i], i] = [r, parent[i] as number];
    return r;
  };
  for (let i = 0; i < index.length; i += 3) for (const k of [1, 2]) parent[root(index[i + k] as number)] = root(index[i] as number);
  const groups = new Map<number, number[]>();
  for (let i = 0; i < index.length; i += 3) {
    const r = root(index[i] as number);
    groups.set(r, [...(groups.get(r) ?? []), index[i] as number, index[i + 1] as number, index[i + 2] as number]);
  }
  const all: Card[] = [];
  for (const list of groups.values()) {
    const points = [...new Set(list)].map((i) => new THREE.Vector3().fromBufferAttribute(position, i)).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z));
    if (points.length < 4) continue;
    const mean = (some: readonly THREE.Vector3[]): THREE.Vector3 => some.reduce((sum, p) => sum.add(p), new THREE.Vector3()).divideScalar(some.length);
    const inner = mean(points.slice(0, 2));
    const outer = mean(points.slice(-2));
    const ahead = outer.clone().sub(inner).normalize();
    let wide = 0;
    const aside = new THREE.Vector3();
    for (const p of points) {
      const off = p.clone().sub(inner);
      off.addScaledVector(ahead, -off.dot(ahead));
      if (off.length() > wide) {
        wide = off.length();
        aside.copy(off).normalize();
      }
    }
    const up = ahead.clone().cross(aside).normalize();
    if (up.y < 0) up.negate();
    all.push({ inner, outer, wide, up, index: list });
  }
  return all;
}

const RISE = new THREE.Vector3(0, 1, 0);

/** Snow on the twigs of a tree. `share`: how near to each other the lumps lie, `fat`: how large they are. */
function loads(all: readonly Card[], random: Random, o: { apart: number; fat: number; detail?: Detail; most?: number }): THREE.BufferGeometry[] {
  const { apart, fat, detail, most = 400 } = o;
  const taken: THREE.Vector3[] = [];
  const shapes: THREE.BufferGeometry[] = [];
  for (const { inner, outer, wide, up } of random.shuffle(all)) {
    const long = inner.distanceTo(outer);
    if (long < 0.7 || up.y < 0.3 || shapes.length >= most) continue;
    const size = Math.min(2.1, 0.5 * long) * fat;
    const middle = inner.clone().lerp(outer, random.range(0.55, 0.72));
    if (taken.some((p) => p.distanceTo(middle) < apart * size)) continue;
    taken.push(middle);
    const ahead = outer.clone().sub(inner).normalize();
    // Snow lies level, even on a twig that hangs.
    const lift = up.clone().lerp(RISE, 0.55).normalize();
    const aside = lift.clone().cross(ahead).normalize();
    const along = aside.clone().cross(lift).normalize();
    const thick = size * random.range(0.34, 0.5);
    shapes.push(lump(middle.addScaledVector(lift, thick * 0.35), along, aside, lift, [size, Math.min(size * 0.85, Math.max(0.35, wide * 0.55) * fat), thick], random.range(0, 40), detail));
  }
  return shapes;
}

/** The leaves of a model in one geometry of its own, darker and bluer than in summer. */
function needles(assets: Assets, model: string): THREE.BufferGeometry {
  const parts = assets.parts(model).filter(({ material }) => materialName(material) === 'leaf');
  const { geometry, matrix } = parts[0] as (typeof parts)[number];
  const g = new THREE.BufferGeometry();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const from = geometry.getAttribute(name);
    const values = new Float32Array(from.count * from.itemSize);
    for (let i = 0; i < from.count; i++) for (let k = 0; k < from.itemSize; k++) values[i * from.itemSize + k] = from.getComponent(i, k);
    g.setAttribute(name, new THREE.BufferAttribute(values, from.itemSize));
  }
  const old = geometry.getAttribute('color');
  const color = new Float32Array(old.count * 3);
  for (let i = 0; i < old.count; i++) {
    const [r, green, b] = [old.getX(i), old.getY(i), old.getZ(i)];
    const grey = (r + green + b) / 3;
    color.set([lerp(r, grey, 0.35) * 0.62, lerp(green, grey, 0.3) * 0.72, lerp(b, grey, 0.2) * 0.86], i * 3);
  }
  g.setAttribute('color', new THREE.BufferAttribute(color, 3));
  g.setIndex(geometry.index ? [...(geometry.index.array as ArrayLike<number> as number[])] : Array.from({ length: old.count }, (_, i) => i));
  g.applyMatrix4(matrix);
  return g;
}

function snowySpruce(assets: Assets, model: string, seed: number, o: Parameters<typeof loads>[2]): THREE.Object3D {
  const random = new Random(`spruce${seed}`);
  const root = new THREE.Group();
  const leaves = needles(assets, model);
  root.add(mesh(leaves, 'leaf'));
  for (const { geometry, material, matrix } of assets.parts(model)) {
    if (materialName(material) === 'leaf') continue;
    const wood = new THREE.Mesh(geometry, material);
    wood.applyMatrix4(matrix);
    root.add(wood);
  }
  const twigs = cards(leaves.getAttribute('position'), (leaves.index as THREE.BufferAttribute).array);
  const snow = loads(twigs, random, o);
  // A cap on its top.
  leaves.computeBoundingBox();
  const { max } = leaves.boundingBox as THREE.Box3;
  const top = new THREE.Vector3(0, max.y - 0.5, 0);
  for (const { outer } of twigs) if (outer.y > max.y - 1.4) top.set(outer.x, max.y - 0.55, outer.z);
  snow.push(lump(top, new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), RISE, [0.42, 0.42, 0.62], seed, o.detail));
  root.add(mesh(join(snow), 'snowcap'));
  return root;
}

/** One bough: the twigs of a spruce that grow in one direction. It lies along +Z. */
function singleBough(assets: Assets): THREE.Object3D {
  const random = new Random('bough');
  const leaves = needles(assets, 'spruce_a');
  const all = cards(leaves.getAttribute('position'), (leaves.index as THREE.BufferAttribute).array);
  // The direction and height with the most long twigs.
  let best: Card[] = [];
  for (let a = 0; a < Math.PI * 2; a += 0.12) for (let y = 3; y < 11; y += 0.4) {
    const some = all.filter(({ outer }) => Math.abs(Math.atan2(Math.sin(Math.atan2(outer.x, outer.z) - a), Math.cos(Math.atan2(outer.x, outer.z) - a))) < 0.32 && Math.abs(outer.y + Math.hypot(outer.x, outer.z) * 0.3 - y - 1.8) < 0.9);
    if (some.length > best.length) best = some;
  }
  const middle = best.reduce((sum, { outer }) => sum.add(outer), new THREE.Vector3()).divideScalar(Math.max(1, best.length));
  const turn = new THREE.Matrix4().makeRotationY(-Math.atan2(middle.x, middle.z));
  const start = best.reduce((sum, { inner }) => Math.max(sum, inner.y), -Infinity);
  const place = turn.clone().premultiply(new THREE.Matrix4().makeTranslation(0, -start + 0.1, 0));
  const g = new THREE.BufferGeometry();
  const index = best.flatMap((card) => card.index);
  const used = [...new Set(index)];
  const order = new Map(used.map((old, i) => [old, i]));
  for (const name of ['position', 'normal', 'uv', 'color'] as const) {
    const from = leaves.getAttribute(name);
    g.setAttribute(name, new THREE.Float32BufferAttribute(used.flatMap((i) => Array.from({ length: from.itemSize }, (_, k) => from.getComponent(i, k))), from.itemSize));
  }
  g.setIndex(index.map((i) => order.get(i) as number));
  g.applyMatrix4(place);
  // One sees it from below and against the light: it is darker than the rest of the tree.
  const shade = g.getAttribute('color');
  for (let i = 0; i < shade.count; i++) shade.setXYZ(i, shade.getX(i) * 0.42, shade.getY(i) * 0.5, shade.getZ(i) * 0.6);
  const twigs = cards(g.getAttribute('position'), (g.index as THREE.BufferAttribute).array);
  const reach = twigs.reduce((most, { outer }) => Math.max(most, outer.z), 0);
  const low = twigs.reduce((sum, { outer }) => sum + outer.y / twigs.length, 0);
  const root = new THREE.Group();
  root.add(mesh(g, 'leaf'));
  root.add(mesh(bough([[0, 0, -0.4], [0, -0.05, reach * 0.3], [0, low * 0.45, reach * 0.62], [0, low * 0.95, reach * 0.9]], (t) => 0.16 * (1 - 0.8 * t), (_t, _a, p, out) => mottled(out, tone('#5d4636'), p, 0.2, 1), { sides: 6, rows: 9 }), 'bark'));
  root.add(mesh(join(loads(twigs, random, { apart: 0.8, fat: 1.1, detail: 'fine' })), 'snowcap'));
  return root;
}

// -------------------------------------------------------------------------------------- small plants

/** A small fir under a thick cover: in every tier one sees the needles only below the snow. */
function buriedFir(tall: number, wide: number, tiers: number, seed: number): THREE.Object3D {
  const random = new Random(`fir${seed}`);
  const snow: THREE.BufferGeometry[] = [];
  const green: THREE.BufferGeometry[] = [];
  const dark = tone('#23433a');
  const lean = random.range(-0.08, 0.08);
  for (let i = 0; i < tiers; i++) {
    const t = i / tiers;
    const y = tall * (0.06 + 0.86 * t ** 0.92);
    const high = (tall / tiers) * 1.5;
    const r = wide * (1 - t) ** 0.82 + 0.16;
    const x = lean * y;
    const s = seed + i * 3.1;
    snow.push(turned([x, y, 0], [[-0.16 * high, r * 0.8], [-0.02 * high, r * 1.04], [0.2 * high, r * 0.98], [0.48 * high, r * 0.68], [0.8 * high, r * 0.3], [0.98 * high, 0.02]], (k, _a, p, out) => mottled(out, k === 0 ? UNDER : k === 1 ? SHADE : WHITE, p, 0.03, 2), { sides: 13, wobble: 0.42, seed: s }));
    // Needles hang out below like a fringe.
    const points = 26;
    const g = new THREE.BufferGeometry();
    const position: number[] = [];
    const color: number[] = [];
    for (let k = 0; k < points; k++) {
      const a = (k / points) * Math.PI * 2;
      const b = ((k + 1) / points) * Math.PI * 2;
      const m = (a + b) / 2 + random.range(-0.05, 0.05);
      const n = r * (1 + 0.42 * fbm(Math.cos(m) * 1.3 + s, 0, Math.sin(m) * 1.3, 2));
      const out = n * random.range(1, 1.16);
      const drop = high * random.range(0.2, 0.36);
      position.push(x + Math.cos(a) * n * 0.7, y + 0.05 * high, Math.sin(a) * n * 0.7, x + Math.cos(b) * n * 0.7, y + 0.05 * high, Math.sin(b) * n * 0.7, x + Math.cos(m) * out, y - drop, Math.sin(m) * out);
      const shade = random.range(0.75, 1.35);
      for (const f of [0.7, 0.7, 1.25]) color.push(dark.r * shade * f, dark.g * shade * f, dark.b * shade * f);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
    g.setIndex(Array.from({ length: position.length / 3 }, (_, k) => k));
    g.computeVertexNormals();
    green.push(g);
  }
  const root = new THREE.Group();
  const fringe = mesh(join(green), 'cloth');
  root.add(mesh(join(snow), 'snowcap'), fringe);
  root.add(mesh(bough([[0, -0.3, 0], [0, tall * 0.2, 0]], () => 0.1 * wide + 0.05, (_t, _a, p, out) => mottled(out, tone('#5d4636'), p), { sides: 7, rows: 3 }), 'rock'));
  return root;
}

/** Bare twigs that spread like a fan, with snow in their forks. `red`: with berries. */
function bareBush(seed: number, red: boolean): THREE.Object3D {
  const random = new Random(`bush${seed}`);
  const wood: THREE.BufferGeometry[] = [];
  const berries: THREE.BufferGeometry[] = [];
  const snow: THREE.BufferGeometry[] = [];
  const brown = tone(red ? '#5a3c33' : '#5f4a40');
  const berry = tone('#d4232a');
  const stems = red ? 9 : 11;
  for (let i = 0; i < stems; i++) {
    const a = (i / stems) * Math.PI * 2 + random.range(-0.3, 0.3);
    const out = random.range(0.5, 1.35);
    const tall = random.range(1.5, 2.5) - out * 0.25;
    const at = (t: number, more = 0): Vec => [Math.cos(a) * out * t ** 1.3 + more, tall * t, Math.sin(a) * out * t ** 1.3 + more * 0.6];
    wood.push(bough([at(0), at(0.4), at(0.75, 0.08), at(1)], (t) => 0.055 * (1 - 0.75 * t) + 0.008, (_t, _b, _p, c) => c.copy(brown), { sides: 4, rows: 6, rough: 0 }));
    for (let k = 0; k < 3; k++) {
      const t = random.range(0.4, 0.85);
      const [x, y, z] = at(t);
      const turn = a + random.range(-1.3, 1.3);
      const far = random.range(0.3, 0.65);
      const tip: Vec = [x + Math.cos(turn) * far, y + far * 0.8, z + Math.sin(turn) * far];
      wood.push(bough([[x, y, z], [(x + tip[0]) / 2, y + far * 0.5, (z + tip[2]) / 2], tip], (s) => 0.025 * (1 - 0.7 * s), (_t, _b, _p, c) => c.copy(brown), { sides: 3, rows: 4, rough: 0 }));
      if (red && random.next() < 0.75) {
        // A bunch hangs from the tip.
        for (let n = 0; n < 4; n++) {
          const r = random.range(0.08, 0.12);
          berries.push(turned([tip[0] + random.range(-0.13, 0.13), tip[1] - random.range(0, 0.26), tip[2] + random.range(-0.13, 0.13)], [[-r, 0.004], [0, r], [r, 0.004]], (j, _b, _p, c) => c.copy(berry).multiplyScalar(j === 0 ? 0.6 : 1), { sides: 5 }));
        }
      }
      if (random.next() < 0.4) snow.push(lump(new THREE.Vector3(...tip), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), RISE, [random.range(0.16, 0.3), random.range(0.16, 0.3), random.range(0.1, 0.18)], i + k, 'light'));
    }
  }
  for (let i = 0; i < 4; i++) snow.push(lump(new THREE.Vector3(random.range(-0.5, 0.5), random.range(0.05, 0.2), random.range(-0.5, 0.5)), new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 0, 1), RISE, [random.range(0.5, 0.95), random.range(0.5, 0.9), random.range(0.2, 0.42)], i));
  const root = new THREE.Group();
  root.add(mesh(join(wood), 'skin'), mesh(join(snow), 'snowcap'));
  if (berries.length > 0) root.add(mesh(join(berries), 'cap'));
  return root;
}

/** A tuft of dry grass. */
function dryGrass(): THREE.Object3D {
  const random = new Random('straw');
  const position: number[] = [];
  const color: number[] = [];
  for (let i = 0; i < 34; i++) {
    const a = random.range(0, 6.28);
    const lean = random.range(0.2, 0.95);
    const tall = random.range(0.6, 1.3);
    const [x, z] = [random.range(-0.25, 0.25), random.range(-0.25, 0.25)];
    const [sx, sz] = [-Math.sin(a) * 0.018, Math.cos(a) * 0.018];
    const mid: Vec = [x + Math.cos(a) * lean * tall * 0.35, tall * 0.6, z + Math.sin(a) * lean * tall * 0.35];
    const tip: Vec = [x + Math.cos(a) * lean * tall, tall * random.range(0.75, 1), z + Math.sin(a) * lean * tall];
    position.push(x - sx, -0.1, z - sz, x + sx, -0.1, z + sz, mid[0] + sx, mid[1], mid[2] + sz, x - sx, -0.1, z - sz, mid[0] + sx, mid[1], mid[2] + sz, mid[0] - sx, mid[1], mid[2] - sz, mid[0] - sx, mid[1], mid[2] - sz, mid[0] + sx, mid[1], mid[2] + sz, ...tip);
    const c = tone(random.pick(['#c9a860', '#b8934c', '#d8bf7c', '#a88548']));
    for (let k = 0; k < 9; k++) color.push(c.r * (k < 2 || k === 3 ? 0.6 : 1), c.g * (k < 2 || k === 3 ? 0.6 : 1), c.b * (k < 2 || k === 3 ? 0.65 : 1));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((position.length / 3) * 2), 2));
  g.setIndex(Array.from({ length: position.length / 3 }, (_, k) => k));
  g.computeVertexNormals();
  const root = new THREE.Group();
  const heap = mesh(cushion(0.55, 0.5, random, WHITE, { thick: 0.16 }), 'snowcap');
  root.add(mesh(g, 'cloth'), heap);
  return root;
}

/** Makes everything of `SNOWY`, if it is not there yet. The group `trees` has to be loaded. */
export function winterTrees(assets: Assets): void {
  if (assets.has(SNOWY.spruceA)) return;
  assets.register(SNOWY.spruceA, snowySpruce(assets, 'spruce_a', 1, { apart: 1.2, fat: 1.12 }));
  assets.register(SNOWY.spruceB, snowySpruce(assets, 'spruce_b', 2, { apart: 1.2, fat: 1.14 }));
  assets.register(SNOWY.spruceFar, snowySpruce(assets, 'spruce_lod', 3, { apart: 0.95, fat: 1.25, detail: 'light', most: 26 }));
  assets.register(SNOWY.bough, singleBough(assets));
  assets.register(SNOWY.firA, buriedFir(5, 1.7, 6, 1));
  assets.register(SNOWY.firB, buriedFir(3.4, 1.35, 5, 2));
  assets.register(SNOWY.firC, buriedFir(2.2, 1.05, 4, 3));
  assets.register(SNOWY.berries, bareBush(1, true));
  assets.register(SNOWY.twigs, bareBush(2, false));
  assets.register(SNOWY.straw, dryGrass());
}
