import * as THREE from 'three';

import { Random } from '../../../core/rng';
import { surface } from '../../surface';
import { group } from '../pieces';
import { bough, join, lerp, mottled, part, tone, type Vec } from '../shapes';

/** Giant pines: orange bark, crooked boughs, and tufts of long needles that glow when the sun is behind them. */

/** A place in the picture of all leaves that is covered and even: a leaf that looks up its colour there has only its own. */
const PLAIN = [344.5 / 2048, 704.5 / 2048] as const;
/** What the shader makes of white there. */
const SHADE = new THREE.Color(0.55, 0.7, 0.273);

const OLD_BARK = tone('#6e5a50');
const YOUNG_BARK = tone('#c08450');

/** Colours of a needle, from its foot to its tip. */
export interface Needle {
  foot: string;
  tip: string;
}
export const GREEN: Needle = { foot: '#26361a', tip: '#a8983a' };

/** Colour that comes out as `color` once the shader has multiplied it. */
function through(color: string): THREE.Color {
  const c = tone(color).clone();
  return c.setRGB(c.r / SHADE.r, c.g / SHADE.g, c.b / SHADE.b);
}

/** Needles around a few twigs that spread from the origin along +Z. One triangle each. */
export function tuft(random: Random, o: { twigs?: number; needles?: number; long?: number; thick?: number; spread?: number; needle?: Needle } = {}): THREE.BufferGeometry {
  const { twigs = 5, needles = 34, long = 1.5, thick = 0.085, spread = 0.85, needle = GREEN } = o;
  const foot = through(needle.foot);
  const tip = through(needle.tip);
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const uv: number[] = [];
  const d = new THREE.Vector3();
  const side = new THREE.Vector3();
  const up = new THREE.Vector3();
  const n = new THREE.Vector3();
  const p = new THREE.Vector3();
  const w = new THREE.Vector3();
  for (let i = 0; i < twigs; i++) {
    const a = i === 0 ? 0 : ((i - 1) / Math.max(1, twigs - 1)) * Math.PI * 2 + random.range(-0.4, 0.4);
    const open = i === 0 ? 0 : spread * random.range(0.7, 1.1);
    d.set(Math.sin(open) * Math.cos(a), Math.sin(open) * Math.sin(a) * 0.62 + 0.2, Math.cos(open)).normalize();
    side.set(d.z, 0, -d.x).normalize();
    up.crossVectors(d, side).normalize();
    const reach = random.range(0.8, 1.25) * long;
    for (let k = 0; k < needles; k++) {
      const t = (k + random.next()) / needles;
      const turn = k * 2.4;
      const lean = lerp(1.05, 0.28, t * t) * random.range(0.85, 1.15);
      const [cx, cy] = [Math.cos(turn), Math.sin(turn)];
      n.copy(d).multiplyScalar(Math.cos(lean)).addScaledVector(side, Math.sin(lean) * cx).addScaledVector(up, Math.sin(lean) * cy).normalize();
      p.copy(d).multiplyScalar(reach * lerp(0.12, 1, t));
      const size = long * lerp(0.9, 0.66, t) * random.range(0.8, 1.15);
      w.set(random.range(-1, 1), random.range(-1, 1), random.range(-1, 1)).cross(n).normalize().multiplyScalar((thick * random.range(0.8, 1.2)) / 2);
      position.push(p.x - w.x, p.y - w.y, p.z - w.z, p.x + w.x, p.y + w.y, p.z + w.z, p.x + n.x * size, p.y + n.y * size - 0.06 * size * size, p.z + n.z * size);
      // Light falls on the whole tuft as on a ball.
      up.crossVectors(d, side);
      const [nx, ny, nz] = [side.x * cx + up.x * cy, side.y * cx + up.y * cy + 0.35, side.z * cx + up.z * cy];
      const light = random.range(0.8, 1.2);
      for (let v = 0; v < 3; v++) {
        normal.push(nx, ny, nz);
        uv.push(...PLAIN);
        const c = v < 2 ? foot : tip;
        color.push(c.r * light, c.g * light, c.b * light);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(Array.from({ length: position.length / 3 }, (_, i) => i));
  return g;
}

/** The same from far away: a flat star of green with points like needles, light above and dark below. */
function puff(random: Random): THREE.BufferGeometry {
  const sides = 14;
  const top = through('#8f8636');
  const low = through('#2a2c2a');
  const position: number[] = [];
  const color: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const point = (x: number, y: number, z: number, light: number): number => {
    const c = low.clone().lerp(top, light);
    position.push(x, y, z);
    color.push(c.r, c.g, c.b);
    uv.push(...PLAIN);
    return position.length / 3 - 1;
  };
  // Two stars on top of each other: the upper one is smaller.
  for (const [y, r, light] of [[0, 2.15, 0.35], [0.55, 1.4, 0.85]] as const) {
    const peak = point(0, y + 0.62, 0.9, light + 0.15);
    const foot = point(0, y - 0.5, 0.9, 0);
    const first = position.length / 3;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2 + random.range(-0.12, 0.12);
      const w = r * (k % 2 ? random.range(0.42, 0.6) : random.range(0.85, 1.15));
      point(Math.cos(a) * w, y + (k % 2 ? 0.12 : random.range(-0.05, 0.4)), Math.sin(a) * w + 0.9, k % 2 ? light * 0.6 : light);
    }
    for (let k = 0; k < sides; k++) {
      const [p, q] = [first + k, first + ((k + 1) % sides)];
      index.push(peak, q, p, foot, p, q);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Leaves of the shared material, with their own colours. */
export const needlePart = (geometry: THREE.BufferGeometry): THREE.Mesh => {
  const mesh = new THREE.Mesh(geometry, surface('leaf'));
  mesh.userData.own = true;
  return mesh;
};

export interface Anchor {
  at: THREE.Vector3;
  /** Where the twig points. */
  way: THREE.Vector3;
  size: number;
}

/** A pine without its needles, and the places where they grow. */
export interface Pine {
  name: string;
  far: string;
  tall: number;
  anchors: Anchor[];
}

/** Colour of the bark: grey and brown below, orange above. */
export const barkAt = (share: number, p: THREE.Vector3, out: THREE.Color, seed = 0): THREE.Color => mottled(out, out.copy(OLD_BARK).lerp(YOUNG_BARK, Math.min(1, Math.max(0, share))).clone(), p, 0.26, 0.6, seed);

export interface BoughOptions {
  from: number;
  to: number;
  count: number;
  /** Of the trunk, and where its middle is. */
  radius(y: number): number;
  middle?(y: number): THREE.Vector3;
  /** Length of a bough; `share` = 0 for the lowest one, 1 for the highest. */
  long(share: number): number;
  thick?: number;
  /** For far away: without twigs. */
  light?: boolean;
  /** Direction of each. */
  around?(i: number): number;
  /** 0 = old grey bark, 1 = orange. */
  young?(y: number): number;
}

/** Boughs that come out of a trunk. Their bark goes into `bark`; where needles grow is returned. */
export function boughs(seed: string, bark: THREE.BufferGeometry[], o: BoughOptions): Anchor[] {
  const { from, to, count, radius, middle, long, thick = 0.62, light = false, around = (i: number) => i * 2.4, young = () => 1 } = o;
  const anchors: Anchor[] = [];
  for (let i = 0; i < count; i++) {
    // Each has numbers of its own: so the light model has the same boughs.
    const random = new Random(`${seed}${i}`);
    const share = count > 1 ? i / (count - 1) : 0;
    const y = lerp(from, to, share) + random.range(-0.8, 0.8);
    const a = around(i) + random.range(-0.3, 0.3);
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    const reach = long(share) * random.range(0.8, 1.15);
    const r = radius(y);
    const bend = random.range(-0.5, 0.5);
    const c = middle?.(y) ?? new THREE.Vector3();
    const line: Vec[] = [
      [c.x + cos * r * 0.5, y - 0.4, c.z + sin * r * 0.5],
      [c.x + cos * (r + reach * 0.32) - sin * bend, y + reach * 0.02, c.z + sin * (r + reach * 0.32) + cos * bend],
      [c.x + cos * (r + reach * 0.7) - sin * bend * 2.4, y - reach * 0.03 + random.range(-0.4, 0.5), c.z + sin * (r + reach * 0.7) + cos * bend * 2.4],
      [c.x + cos * (r + reach) - sin * bend * 1.5, y + reach * 0.12, c.z + sin * (r + reach) + cos * bend * 1.5],
    ];
    const w = thick * (0.55 + reach / 22);
    const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
    bark.push(bough(line, (t) => w * (1 - 0.8 * t) + 0.05, (_t, _a, p, out) => barkAt(young(y), p, out, i), { sides: light ? 4 : 7, rows: light ? 4 : 11, rough: 0.06, seed: i }));
    const twigs = light ? 0 : Math.max(2, Math.round(reach / 3));
    for (let k = 0; k < twigs; k++) {
      const t = lerp(0.42, 0.92, twigs > 1 ? k / (twigs - 1) : 0.5);
      const p = curve.getPoint(t);
      const turn = a + (k % 2 ? 1 : -1) * random.range(0.6, 1.1);
      const far = reach * random.range(0.16, 0.3);
      const end = new THREE.Vector3(p.x + Math.cos(turn) * far, p.y + random.range(0.3, 1.1), p.z + Math.sin(turn) * far);
      bark.push(bough([[p.x, p.y, p.z], [(p.x + end.x) / 2, (p.y + end.y) / 2 - 0.1, (p.z + end.z) / 2], [end.x, end.y, end.z]], (u) => 0.16 * (1 - 0.6 * u), (_t, _a, q, out) => barkAt(young(y), q, out, k), { sides: 4, rows: 4, seed: k }));
      anchors.push({ at: end, way: new THREE.Vector3(Math.cos(turn), 0.42, Math.sin(turn)).normalize(), size: random.range(0.85, 1.25) });
      anchors.push({ at: p.clone().setY(p.y + 0.25), way: new THREE.Vector3(cos * 0.5, 0.9, sin * 0.5).normalize(), size: random.range(0.75, 1.1) });
    }
    const end = curve.getPoint(1);
    anchors.push({ at: end, way: new THREE.Vector3(cos, 0.4, sin).normalize(), size: random.range(1, 1.35) });
  }
  return anchors;
}

export const TUFTS = ['pine tuft 0', 'pine tuft 1'] as const;
export const FAR_TUFT = 'pine tuft far';

/** All models of the forest. `register` = that of the assets. */
export function pineModels(register: (name: string, object: THREE.Object3D) => void, random: Random): Pine[] {
  TUFTS.forEach((name, i) => register(name, group(needlePart(tuft(random, i ? { twigs: 5, needles: 23, long: 1.7, thick: 0.1, spread: 1 } : { needles: 25, thick: 0.1 })))));
  register(FAR_TUFT, group(needlePart(puff(random))));
  return [0, 1, 2].map((i) => {
    const tall = [78, 70, 84][i] as number;
    const foot = [3.1, 2.7, 3.5][i] as number;
    const seed = i * 7 + 3;
    const lean = [1.6, -2.2, 0.8][i] as number;
    const line: Vec[] = [[0, -1, 0], [lean * 0.5, tall * 0.34, -lean * 0.4], [-lean * 0.3, tall * 0.68, lean * 0.6], [lean, tall, -lean * 0.4]];
    const radius = (y: number): number => foot * (1 - 0.82 * Math.min(1, y / tall) ** 1.15);
    const young = (y: number): number => (y / tall - 0.35) * 2.4;
    const make = (light: boolean): { root: THREE.Group; anchors: Anchor[] } => {
      const bark: THREE.BufferGeometry[] = [bough(line, (t) => foot * (1 - 0.82 * t ** 1.15), (t, _a, p, out) => barkAt(young(t * tall), p, out, seed), { sides: light ? 6 : 13, rows: light ? 8 : 34, rough: 0.05, seed })];
      const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
      // Every bough begins in the middle of the crooked trunk.
      const own: THREE.BufferGeometry[] = [];
      const anchors = boughs(`pine${i}`, own, { from: tall * 0.36, to: tall * 0.97, count: 17, radius, middle: (y) => curve.getPoint(Math.min(1, y / tall)), long: (share) => lerp(14, 4.5, share ** 0.8), light, young });
      return { root: group(part(join([...bark, ...own]), 'bark')), anchors };
    };
    const name = `giant pine ${i}`;
    const far = `giant pine far ${i}`;
    const near = make(false);
    register(name, near.root);
    register(far, make(true).root);
    return { name, far, tall, anchors: near.anchors };
  });
}

/** A trunk right beside the way, on which its branches hang. The origin is where they do; the way is on the side of -X. */
export interface Stem {
  name: string;
  far: string;
  anchors: Anchor[];
  /** Ends of the boughs that reach over the way: something can hang there. */
  arms: THREE.Vector3[];
}

export function stemModels(register: (name: string, object: THREE.Object3D) => void): Stem[] {
  return [0, 1, 2].map((i) => {
    const [low, high] = [-52, 46];
    const seed = i * 11 + 5;
    const lean = [1.4, -1.2, 0.6][i] as number;
    const line: Vec[] = [[lean, low, lean], [lean * 0.4, -24, -lean * 0.5], [0, 0, 0], [-lean * 0.7, 22, lean], [lean * 0.4, high, -lean * 0.6]];
    const curve = new THREE.CatmullRomCurve3(line.map((p) => new THREE.Vector3(...p)));
    const middle = (y: number): THREE.Vector3 => curve.getPoint(Math.min(1, Math.max(0, (y - low) / (high - low))));
    const radius = (y: number): number => 2.6 * (1 - 0.0098 * y);
    const young = (y: number): number => 0.62 + y / 50;
    const make = (light: boolean): { root: THREE.Group; anchors: Anchor[]; arms: THREE.Vector3[] } => {
      const bark: THREE.BufferGeometry[] = [bough(line, (t) => radius(lerp(low, high, t)), (t, a, p, out) => barkAt(young(lerp(low, high, t)), p, out, seed).multiplyScalar(0.93 + 0.09 * Math.sin(a * 9 + t * 7)), { sides: light ? 7 : 20, rows: light ? 8 : 44, rough: 0.07, seed })];
      const common = { radius, middle, light, young };
      // Where she passes no bough may be in her way; high above it they form a roof.
      const anchors = [
        ...boughs(`stem${i}low`, bark, { ...common, from: -17, to: 9, count: 5, long: () => 8, around: (n) => (((n * 0.618) % 1) - 0.5) * 2.2 }),
        ...boughs(`stem${i}high`, bark, { ...common, from: 19, to: high - 3, count: 7, long: (share) => lerp(12, 5, share) }),
      ];
      const own: Anchor[] = boughs(`stem${i}arm`, bark, { ...common, from: 14.6, to: 16.4, count: 2, long: () => 9.4, thick: 0.72, around: (n) => Math.PI + (n ? 0.55 : -0.5) });
      // Of every bough the last anchor is its end.
      const arms = [own[own.length / 2 - 1], own[own.length - 1]].map((each) => (each as Anchor | undefined)?.at ?? new THREE.Vector3(-11, 16, 0));
      return { root: group(part(join(bark), 'bark')), anchors: [...anchors, ...own], arms };
    };
    const name = `stem ${i}`;
    const far = `stem far ${i}`;
    const near = make(false);
    register(name, near.root);
    register(far, make(true).root);
    return { name, far, anchors: near.anchors, arms: near.arms };
  });
}
