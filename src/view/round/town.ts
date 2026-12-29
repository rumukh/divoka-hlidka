import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Land } from '../../round/land';
import type { Assets } from '../assets';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import type { Point } from '../mesher';
import { type Bench, build, forge, type House, HOUSES, WIDE } from '../scenes/town-kit';
import { Scatter, transform } from '../scatter';
import { dress, materialName } from '../surface';
import type { Country, CountryLook } from './country';

/**
 * The little town of world 2: rows of houses beside the way, painted for every time of the day, with their windows, street lamps and
 * cobbles. The market, the roofs, the station in the rain and Christmas Eve are built with it.
 *
 *   const town = new Town({ assets, land, country: this.country, random: this.random, put: (...o) => this.put(...o), lamp: (...o) => this.lamp(...o) }, DUSK);
 *   town.row({ from: 0, to: 300, side: 1, out: 2 });
 *   town.lamps({ from: 0, to: 300, every: 22 });
 */

const TAU = Math.PI * 2;

/** How the houses look at a certain time of the day. */
export interface TownLook {
  /** Colours of the walls; neighbours never have the same one. */
  walls: readonly string[];
  /** Colours of the tiles. */
  roofs: readonly string[];
  /** Share of the windows with light behind them, how strong it is (1 = at night), and the colour of the other panes. */
  lit: number;
  glow: number;
  pane: string;
  /** So many colours there are for each house (2); every one costs draw calls. */
  coats?: number;
  /** Colour of the light that the street lamps throw on the lowest parts of the walls. */
  street?: string;
  /** The houses of its rows, if a row does not say something else. Each kind costs about twenty drawing calls. */
  kinds?: readonly House[];
}

/** Market day in the afternoon sun: bright walls, panes that mirror the sky. */
export const MARKET_DAY: TownLook = { walls: ['#e9b75c', '#c0564a', '#9fc6ae', '#c0bad8', '#f0dcb2', '#a2bcd8', '#eba87c', '#dc9894'], roofs: ['#b9573a', '#aa4c34', '#c26444'], lit: 0.18, glow: 0.62, pane: '#2c4260' };
/** The blue hour: walls keep their colours, most windows are warm. */
export const DUSK: TownLook = { walls: ['#e2b06a', '#b87858', '#86b0a4', '#a9a2cc', '#e6cba0', '#7f9cc8', '#dc9c74'], roofs: ['#a85e42', '#96523e', '#b06c4a', '#74505a'], lit: 0.76, glow: 1, pane: '#101c3c', street: '#ff9440' };
/** A grey day with rain. */
export const RAINY: TownLook = { walls: ['#c8a670', '#a86458', '#87a398', '#9a98b0', '#cdbd9c', '#8098b0'], roofs: ['#8f4a3a', '#7e4236'], lit: 0.6, glow: 0.95, pane: '#1a2636' };
/** Christmas Eve: hardly a window without light. */
export const CHRISTMAS: TownLook = { walls: ['#e8b25c', '#cc5a4e', '#86b8a0', '#b0a8d6', '#eed6a8', '#80a8d8', '#e29a74'], roofs: ['#a84a38', '#964034'], lit: 0.9, glow: 1.05, pane: '#14224a' };

/** The same town with its houses and colours dealt out anew, for the next quarter: six of the eight houses, each with one coat. That saves half of the drawing calls. */
export function repaint(look: TownLook, n: number): TownLook {
  const deal = (colors: readonly string[], by: number): string[] => colors.map((_, i) => colors[(i + by) % colors.length] as string);
  return { ...look, coats: 1, walls: deal(look.walls, n * 3), roofs: deal(look.roofs, n), kinds: HOUSES.filter((_, i) => i % 4 !== n % 4) };
}

/** Lets things that were scattered close together be left out when they are not in the picture. */
export function inPicture(group: THREE.Object3D): void {
  group.traverse((node) => {
    if (!(node instanceof THREE.InstancedMesh)) return;
    node.computeBoundingSphere();
    node.frustumCulled = true;
  });
}

/** Cobbles on the way and beside it. */
export const COBBLES: CountryLook = {
  ground: ['cobble', 'cobble', 'stone'],
  tile: 0.62,
  way: '#a08c7c',
  beside: '#94857c',
  path: 1.2,
  wind: 0,
  patch: '#a39a92',
  water: { deep: '#15454e', shallow: '#5aa39a', foam: '#ffffff', scale: 0.06, waves: 0.4, flow: 0.1 },
};

/** What a town needs from the scenery in which it stands. */
export interface TownSite {
  assets: Assets;
  land: Land;
  country: Country;
  random: Random;
  /** `put` and `lamp` of the scenery. */
  put(model: string, s: number, x: number, scale: number | [number, number, number], o: { y?: number; turn?: number; tilt?: number; far?: string; small?: boolean; color?: THREE.ColorRepresentation }): void;
  lamp(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power?: number, flicker?: number, halo?: number): void;
}

/** A house that stands beside the way. */
export interface PlacedHouse {
  house: House;
  model: string;
  /** Its middle on the way, and the height of its foot above the country there. */
  s: number;
  x: number;
  y: number;
  side: -1 | 1;
  scale: readonly [wide: number, tall: number, deep: number];
}

export interface RowOptions {
  from: number;
  to: number;
  side: -1 | 1;
  /** From the edge of the way to the front of the houses. */
  out: number;
  /** Which houses, otherwise all; and how often there is a gap between two. */
  kinds?: readonly House[];
  gaps?: number;
  /** They stand so much higher or lower than the country. */
  y?: number;
  /** How tall they are, compared with the models: from the lowest to the highest. */
  tall?: readonly [number, number];
}

/** Distance from the middle of a house to its front. */
const FRONT = 6.4;

const hsl = { h: 0, s: 0, l: 0 };
/** Frames and mouldings are cream; everything else on a wall is the colour of the house. */
function isTrim(c: THREE.Color): boolean {
  c.getHSL(hsl, THREE.SRGBColorSpace);
  return hsl.h > 0.045 && hsl.h < 0.17 && (Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b)) / Math.max(1e-4, Math.max(c.r, c.g, c.b)) < 0.46;
}
const light = (c: THREE.Color): number => 0.3 * c.r + 0.55 * c.g + 0.15 * c.b;
/** Brightens a wall at the height `y` above the street, as the lamps down there do. */
function byLamps(c: THREE.Color, y: number, street: THREE.Color): THREE.Color {
  const k = 1.5 * Math.exp(-Math.max(0, y) / 4.6);
  return c.setRGB(c.r * (1 + k * street.r), c.g * (1 + k * street.g), c.b * (1 + k * street.b));
}
const LEAVES = new THREE.Color('#8f9a58');

/** Parts of a geometry that hang together: for each vertex the number of its part. */
function pieces(g: THREE.BufferGeometry): number[] {
  const count = g.getAttribute('position').count;
  const root = Array.from({ length: count }, (_, i) => i);
  const find = (i: number): number => {
    let k = i;
    while (root[k] !== k) k = root[k] = root[root[k] as number] as number;
    return k;
  };
  const index = g.getIndex();
  const n = index ? index.count : count;
  const at = (i: number): number => (index ? index.getX(i) : i);
  for (let i = 0; i < n; i += 3) {
    root[find(at(i + 1))] = find(at(i));
    root[find(at(i + 2))] = find(at(i));
  }
  return root.map((_, i) => find(i));
}

/** Paints a house of the library (or its gatehouse, church, clock tower) in other colours and registers it. Returns the name of the new model. */
export function paintHouse(assets: Assets, house: string, look: TownLook, wall: string, roof: string): string {
  const name = `${house} ${wall} ${roof} ${look.lit} ${look.glow} ${look.street ?? ''}`;
  if (assets.has(name)) return name;
  const random = new Random(name);
  const root = assets.clone(house);
  root.position.set(0, 0, 0);
  const c = new THREE.Color();
  const to = new THREE.Color();
  const street = look.street ? new THREE.Color(look.street) : null;
  const place = new THREE.Vector3();
  root.updateMatrixWorld(true);
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    const kind = materialName(node.material);
    if (!['plaster', 'roof', 'window', 'leaf'].includes(kind)) return;
    const g = (node.geometry as THREE.BufferGeometry).clone();
    node.geometry = g;
    g.userData.shared = true;
    const from = g.getAttribute('color');
    const out = new Float32Array(from.count * 3);
    if (kind === 'leaf') {
      // Made for the night: by day the leaves of the library would shine.
      for (let i = 0; i < from.count; i++) c.setRGB(from.getX(i), from.getY(i), from.getZ(i)).multiply(LEAVES).toArray(out, i * 3);
    } else if (kind === 'window') {
      const part = pieces(g);
      const tones = new Map<number, THREE.Color | null>();
      for (let i = 0; i < from.count; i++) {
        c.setRGB(from.getX(i), from.getY(i), from.getZ(i));
        const id = part[i] as number;
        // Flowerpots and cats behind the panes stay as they are.
        if (!tones.has(id)) tones.set(id, light(c) < 0.03 && c.r >= c.b ? c.clone() : random.next() < look.lit ? null : to.set(look.pane).clone().multiplyScalar(random.range(0.75, 1.3)));
        const tone = tones.get(id);
        (tone ?? c.multiplyScalar(look.glow)).toArray(out, i * 3);
      }
    } else {
      to.set(kind === 'roof' ? roof : wall);
      let sum = 0;
      let n = 0;
      for (let i = 0; i < from.count; i++) {
        c.setRGB(from.getX(i), from.getY(i), from.getZ(i));
        if (kind === 'plaster' && isTrim(c)) continue;
        sum += light(c);
        n++;
      }
      const mean = sum / Math.max(1, n);
      for (let i = 0; i < from.count; i++) {
        c.setRGB(from.getX(i), from.getY(i), from.getZ(i));
        if (kind === 'roof' || !isTrim(c)) c.copy(to).multiplyScalar(THREE.MathUtils.clamp((light(c) / mean) ** 0.7, 0.45, 1.5));
        if (street && kind === 'plaster') byLamps(c, place.fromBufferAttribute(g.getAttribute('position') as THREE.BufferAttribute, i).applyMatrix4(node.matrixWorld).y, street);
        c.toArray(out, i * 3);
      }
    }
    g.setAttribute('color', new THREE.BufferAttribute(out, 3));
  });
  assets.register(name, root);
  return name;
}

/** Height of the walls and of the ridge, and how the roof lies. */
const SHAPE: Readonly<Record<House, readonly [eaves: number, ridge: number, across: boolean]>> = { house_a: [9.2, 17, false], house_b: [9.3, 16.8, false], house_c: [8.4, 17.2, false], house_d: [12.2, 19, false], house_e: [8.9, 16.6, true], house_f: [9.3, 16.6, true], house_g: [8.7, 15.6, true], house_h: [10.4, 17.2, true] };

/** The same house for the distance: walls, a roof and windows with a few triangles. */
export function lightHouse(assets: Assets, house: House, look: TownLook, wall: string, roof: string): string {
  return forge(assets, `${house} far ${wall} ${roof} ${look.lit} ${look.glow}`, (bench) => {
    const random = new Random(`${house}${wall}`);
    const [eaves, ridge, across] = SHAPE[house];
    const w = WIDE[house] / 2;
    const d = 6.3;
    const [plaster, tile] = [new THREE.Color(wall), new THREE.Color(roof)];
    const cream = new THREE.Color('#f0e0c8');
    const body = bench('plaster');
    const top = body;
    const glass = bench('window');
    const low = look.street ? 4.4 : 0;
    const lit = look.street ? byLamps(plaster.clone(), 1, new THREE.Color(look.street)) : plaster;
    const side = (p: Point, q: Point, k: number): void => {
      body.quad([[p[0], low, p[2]], [q[0], low, q[2]], [q[0], eaves, q[2]], [p[0], eaves, p[2]]], plaster, [k * 0.7, k * 0.7, k, k]);
      if (low > 0) body.quad([[p[0], 0, p[2]], [q[0], 0, q[2]], [q[0], low, q[2]], [p[0], low, p[2]]], lit, k * 0.8);
    };
    side([-w, 0, d], [w, 0, d], 1);
    side([w, 0, -d], [-w, 0, -d], 0.95);
    side([w, 0, d], [w, 0, -d], 0.95);
    side([-w, 0, -d], [-w, 0, d], 0.95);
    const [ew, ed, edge] = [w + 0.7, d + 0.8, eaves - 0.6];
    const face = (points: readonly Point[], n: Point): void => {
      const first = body.size;
      for (const [x, y, z] of points) body.vertex(x, y, z, n[0], n[1], n[2], x + z, -y, plaster, 1);
      for (let i = 1; i < points.length - 1; i++) body.triangle(first, first + i, first + i + 1);
    };
    if (across) {
      top.quad([[-ew, edge, ed], [ew, edge, ed], [ew * 0.72, ridge, 0], [-ew * 0.72, ridge, 0]], tile, [0.8, 0.8, 1.05, 1.05]);
      top.quad([[ew, edge, -ed], [-ew, edge, -ed], [-ew * 0.72, ridge, 0], [ew * 0.72, ridge, 0]], tile, [0.8, 0.8, 1.05, 1.05]);
      for (const s of [-1, 1]) top.quad([[s * ew, edge, s * ed], [s * ew, edge, -s * ed], [s * ew * 0.72, ridge, -s * 0.01], [s * ew * 0.72, ridge, s * 0.01]], tile, [0.75, 0.75, 1, 1]);
    } else {
      top.quad([[ew, edge, d], [ew, edge, -ed], [0, ridge, -ed], [0, ridge, d]], tile, [0.8, 0.8, 1.05, 1.05]);
      top.quad([[-ew, edge, -ed], [-ew, edge, d], [0, ridge, d], [0, ridge, -ed]], tile, [0.8, 0.8, 1.05, 1.05]);
      // The gable is a little higher than the roof and has shoulders, as in the real one.
      face([[-w, eaves, d], [w, eaves, d], [w * 0.92, eaves + 2.4, d], [w * 0.55, eaves + 3, d], [w * 0.42, ridge - 0.6, d], [0, ridge + 1.4, d], [-w * 0.42, ridge - 0.6, d], [-w * 0.55, eaves + 3, d], [-w * 0.92, eaves + 2.4, d]], [0, 0, 1]);
      face([[w, eaves, -d], [-w, eaves, -d], [0, ridge - 0.4, -d]], [0, 0, -1]);
    }
    for (const y of [eaves - 0.2, 4.4]) body.beam([-w - 0.2, y, d + 0.1], [w + 0.2, y, d + 0.1], 0.4, 0.3, cream, 0.04);
    body.beam([w * 0.42, ridge - 5, -2.5], [w * 0.42, ridge + 1.7, -2.5], 1.3, 1.3, plaster, 0.05);
    const warm = new THREE.Color('#ffb850').multiplyScalar(look.glow);
    const cold = new THREE.Color(look.pane);
    // In the evening one sees lit windows in the roofs from above.
    if (look.street) for (const s of [-1, 1]) {
      const k = 0.36;
      const y = edge + (ridge - edge) * k;
      const v = random.range(-0.3, 0.3) * (across ? w : d);
      // `o`: from the ridge outwards, `u`: along it.
      const at = (o: number, h: number, u: number): Point => (across ? [u + v, h, s * o] : [s * o, h, -u + v]);
      const reach = (across ? ed : ew) * (1 - k) + 0.5;
      const face: [Point, Point, Point, Point] = [at(reach, y - 0.2, -s * 0.9), at(reach, y - 0.2, s * 0.9), at(reach, y + 1.5, s * 0.9), at(reach, y + 1.5, -s * 0.9)];
      glass.quad(face, warm, 1);
      top.quad([at(reach + 0.35, y + 1.6, -s * 1.15), at(reach + 0.35, y + 1.6, s * 1.15), at(reach - 3, y + 2.3, s * 1.15), at(reach - 3, y + 2.3, -s * 1.15)], tile, 0.95);
      for (const u of [-0.9, 0.9]) for (const back of [false, true]) {
        const [p, q, r]: [Point, Point, Point] = [at(reach, y - 0.2, u), at(reach, y + 1.5, u), at(reach - 2.6, y + 1.9, u)];
        top.quad(back ? [q, p, r, r] : [p, q, r, r], plaster, 0.85);
      }
    }
    for (const z of [d + 0.08, -d - 0.08]) {
      const turn = Math.sign(z);
      for (const y of [1.6, 5.6, ...(eaves > 11 ? [9.2] : []), ...(across ? [] : [eaves + 1.4])]) {
        for (const x of y > eaves ? [-1.4, 1.4] : [-w * 0.62, 0, w * 0.62]) {
          const [a, b] = [(x - 0.62) * turn, (x + 0.62) * turn];
          body.quad([[a - 0.22 * turn, y - 0.2, z - 0.02 * turn], [b + 0.22 * turn, y - 0.2, z - 0.02 * turn], [b + 0.22 * turn, y + 1.95, z - 0.02 * turn], [a - 0.22 * turn, y + 1.95, z - 0.02 * turn]], cream, 1);
          const lit = random.next() < look.lit;
          (lit ? glass : body).quad([[a, y, z], [b, y, z], [b, y + 1.75, z], [a, y + 1.75, z]], lit ? warm : cold, 1);
        }
      }
    }
  });
}

/** A window in the front of a house: its middle on the sill, seen from the house, and its width. */
export interface Sill {
  x: number;
  y: number;
  z: number;
  wide: number;
}

const sills = new Map<string, Sill[]>();

/** The windows in the front of a house: for flower boxes, candles, or somebody who looks out. */
export function sillsOf(assets: Assets, house: House): readonly Sill[] {
  let found = sills.get(house);
  if (found) return found;
  const boxes: THREE.Box3[] = [];
  const v = new THREE.Vector3();
  for (const { geometry, material, matrix } of assets.parts(house)) {
    if (materialName(material) !== 'window') continue;
    const part = pieces(geometry);
    const list = new Map<number, THREE.Box3>();
    const p = geometry.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const id = part[i] as number;
      let box = list.get(id);
      if (!box) list.set(id, (box = new THREE.Box3()));
      box.expandByPoint(v.fromBufferAttribute(p, i).applyMatrix4(matrix));
    }
    // Panes of the same window become one; plants and cats behind them are too small to count.
    for (const box of list.values()) {
      if (box.min.z < 5.4 || box.max.x - box.min.x < 0.5 || box.max.y - box.min.y < 0.8) continue;
      const near = boxes.find((other) => other.clone().expandByScalar(0.25).intersectsBox(box));
      if (near) near.union(box);
      else boxes.push(box);
    }
  }
  found = boxes.map((box) => ({ x: (box.min.x + box.max.x) / 2, y: box.min.y, z: box.max.z, wide: box.max.x - box.min.x }));
  sills.set(house, found);
  return found;
}

/** Coats of paint for each house, if a look says nothing else. */
const COATS = 2;
/** A touch of another colour, so that two houses with the same coat do not look the same. */
const TOUCH = ['#ffffff', '#fff1e2', '#eaf0ff', '#ffe8e6', '#ecfbee', '#ece4da'] as const;

interface Coat {
  house: House;
  wall: string;
  roof: string;
}

/** Puts up the town of a round. */
export class Town {
  readonly houses: PlacedHouse[] = [];
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();

  constructor(
    private readonly site: TownSite,
    public look: TownLook,
  ) {}

  /** All houses in all their colours. */
  private coats(kinds: readonly House[]): Coat[] {
    const { walls, roofs, coats = COATS } = this.look;
    return kinds.flatMap((house) => {
      const i = HOUSES.indexOf(house);
      return Array.from({ length: coats }, (_, k): Coat => ({ house, wall: walls[(i + k * 3) % walls.length] as string, roof: roofs[(i + k) % roofs.length] as string }));
    });
  }

  /** World point on the country beside the way. */
  private spot(s: number, x: number, out: THREE.Vector3): THREE.Vector3 {
    this.site.land.path.point(s, x, 0, out);
    return out;
  }

  /** Angle for a model on the side `side` that shall look at the way. */
  facing(s: number, side: -1 | 1): number {
    return -this.site.land.path.heading(s) - (side * Math.PI) / 2;
  }

  /** A row of houses wall to wall, with their fronts to the way. In bends they stand like the pieces of a cake. */
  row({ from, to, side, out, kinds = this.look.kinds ?? HOUSES, gaps = 0.06, y = 0, tall = [0.94, 1.1] }: RowOptions): PlacedHouse[] {
    const { land, random, country, assets, put } = this.site;
    const { look } = this;
    const placed: PlacedHouse[] = [];
    const coats = this.coats(kinds);
    let last = '';
    let color = '';
    let s = from;
    const inside = (at: number): number => THREE.MathUtils.clamp(at, 0, land.path.length);
    while (s < to) {
      const free = coats.filter((each) => each.house !== last && each.wall !== color);
      const { house, wall, roof } = random.pick(free.length > 0 ? free : coats);
      const scale = [1, random.range(...tall), 1] as const;
      const wide = WIDE[house] + 0.05;
      // As far along the way as the house is wide at its own distance.
      const x = side * (land.width(inside(s)) + out + FRONT);
      this.spot(s, x, this.a);
      let end = s;
      while (this.spot(end, x, this.b).distanceTo(this.a) < wide && end < s + 60) end += 0.25;
      if (end > to + 1) break;
      const middle = (s + end) / 2;
      const at = side * (land.width(inside(middle)) + out + FRONT);
      const low = Math.min(...[-0.5, 0, 0.5].flatMap((k) => [-FRONT, FRONT].map((d) => country.height(middle + k * (end - s), at + d))));
      const each: PlacedHouse = { house, model: paintHouse(assets, house, look, wall, roof), s: middle, x: at, y: low - country.height(middle, at) - 0.12 + y, side, scale };
      put(each.model, middle, at, [...scale], { y: each.y, turn: this.facing(middle, side), color: random.pick(TOUCH) });
      placed.push(each);
      last = house;
      color = wall;
      s = end + (random.next() < gaps ? random.range(3, 6) : 0);
    }
    this.houses.push(...placed);
    return placed;
  }

  /** A single house at a free place, in its first colours. `turn` 0: it looks back along the way. */
  house(house: House, s: number, x: number, turn = 0, tall = 1): void {
    const { land, country, assets, put } = this.site;
    const { wall, roof } = this.coats([house])[0] as Coat;
    const low = Math.min(...[-FRONT, FRONT].flatMap((ds) => [-FRONT, FRONT].map((dx) => country.height(s + ds, x + dx))));
    put(paintHouse(assets, house, this.look, wall, roof), s, x, [1, tall, 1], { y: low - country.height(s, x) - 0.12, turn: turn - land.path.heading(THREE.MathUtils.clamp(s, 0, land.path.length)), color: TOUCH[Math.abs(Math.round(s + x)) % TOUCH.length] as string });
  }

  /** More houses behind the first row: only light models, turned as they like. `depth`: from the way to the last of them. */
  behind(o: { from: number; to: number; side: -1 | 1; out: number; depth: number; dense?: number; y?: number }): void {
    const { land, random, country, assets, put } = this.site;
    const { look } = this;
    const coats = this.coats(HOUSES);
    for (let x = o.out; x < o.depth; x += 19) {
      for (let s = o.from + random.range(0, 10); s < o.to; s += random.range(12.5, 17)) {
        if (random.next() > (o.dense ?? 0.85)) continue;
        const { house, wall, roof } = random.pick(coats);
        const at = o.side * (land.width(THREE.MathUtils.clamp(s, 0, land.path.length)) + x + random.range(-2.5, 2.5));
        put(lightHouse(assets, house, look, wall, roof), s, at, [1, random.range(0.92, 1.14), 1], { color: random.pick(TOUCH), y: -0.4 + (o.y ?? 0) - Math.max(0, country.height(s, at) - Math.min(country.height(s - 6, at), country.height(s + 6, at))), turn: this.facing(s, o.side) + random.pick([0, 0, Math.PI / 2, Math.PI, -Math.PI / 2]) + random.range(-0.1, 0.1) });
      }
    }
  }

  /** A place on the front of a house in way space: `x`, `y`, `z` as in the model. For whatever hangs on a wall or stands on a sill. */
  onHouse(h: PlacedHouse, x: number, y: number, z: number): { s: number; x: number; y: number; turn: number } {
    const at = { s: h.s - h.side * x, x: h.x - h.side * z };
    const { country } = this.site;
    return { ...at, y: country.height(h.s, h.x) + h.y + y * h.scale[1] - country.height(at.s, at.x), turn: this.facing(h.s, h.side) };
  }

  /** Street lamps on both sides, or on one. They stand `out` beyond the edge of the way. */
  lamps({ from, to, every, out = 0.9, side, power = 1, halo = 2.6 }: { from: number; to: number; every: number; out?: number; side?: -1 | 1; power?: number; halo?: number }): void {
    const { land, put, lamp, country } = this.site;
    let k = 0;
    for (let s = from + every / 2; s < to; s += every) {
      const where = side ?? (k++ % 2 ? 1 : -1);
      const x = where * (land.width(s) + out);
      put('lamp_post', s, x, 1.12, { y: -0.1, turn: this.facing(s, where) });
      const p = this.spot(s, x, new THREE.Vector3());
      p.y = country.height(s, x) + 5.9;
      if (power > 0) lamp(p, '#ffb45a', 17, power, 0.05, halo);
    }
  }
}

/** Warm light on the ground below lamps: soft round spots, all drawn at once. Lamps far away have no light of their own. */
export function lightPools(places: readonly { position: THREE.Vector3; size: number }[], color: THREE.ColorRepresentation = '#ff9a44', power = 0.5): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 1, 1, 0, 1, 1, 0, -1, -1, 0, -1], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const data = new Float32Array(places.length * 4);
  const box = new THREE.Box3();
  places.forEach(({ position, size }, i) => {
    box.expandByPoint(position);
    data.set([position.x, position.y, position.z, size], i * 4);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(data, 4));
  g.instanceCount = places.length;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  g.boundingSphere.radius += 20;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uGlow: { value: new THREE.Color(color).multiplyScalar(power) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace; varying vec2 vP; varying float vA; varying vec3 vW;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      void main() {
        vP = position.xz;
        vec3 w = aPlace.xyz + position * aPlace.w;
        vec3 ray = w - cameraPosition;
        float d = length(ray);
        vA = 1.0 - hazeAmount(cameraPosition, ray / d, d);
        vW = w;
        gl_Position = projectionMatrix * (viewMatrix * vec4(w, 1.0));
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vA; varying vec3 vW; uniform vec3 uGlow; uniform sampler2D uNoise;
      void main() {
        float r = length(vP), k = pow(max(1.0 - r, 0.0), 1.7);
        gl_FragColor = vec4(uGlow * k * vA * (0.75 + 0.5 * texture2D(uNoise, vW.xz * 0.11).r), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 5;
  mesh.userData.own = true;
  return mesh;
}

/** Colours of the land around the town: fields, woods, and their single trees (leafy ones and spruces). `lights`: how many windows shine there at night. */
export interface FarColors {
  fields: readonly string[];
  woods: readonly string[];
  trees: readonly string[];
  spruces: string;
  lights?: number;
  /** Share of the spruces among the trees. */
  conifers?: number;
  /** How high the hills are, 1 = usual. From roofs one sees over low ones. */
  high?: number;
}
/** Late autumn: ploughed and green fields, woods in gold and brown. */
export const FAR_AUTUMN: FarColors = { fields: ['#6f7c38', '#8a6f3e', '#93904a', '#58703a', '#7d6238', '#a09250'], woods: ['#6e5a2a', '#5f6030', '#7a5c28'], trees: ['#c8902e', '#b0622a', '#a8882e', '#8a8a3a', '#d0a038'], spruces: '#5a7450' };

const SECTORS = 18;
/** Where the hills begin, and the rows of the land. */
const HILLS = 250;
const RADII = [200, 225, HILLS, 272, 294, 316, 340, 366, 400] as const;

/**
 * The land around the town, all the way to the horizon: fields with hedges, and wooded hills behind them. It goes along with her, always as far
 * away; from high places one looks over the roofs into it. Where the way itself leads to the horizon the hills go down.
 */
export class FarLand {
  readonly group = new THREE.Group();
  private readonly sectors: { root: THREE.Group; angle: number; up: number; free: boolean }[] = [];
  private readonly v = new THREE.Vector3();
  private looked = -99;

  constructor(assets: Assets, colors: FarColors, seed = 5) {
    const random = new Random(`far${seed}`);
    const height = (r: number, a: number): number => {
      const [x, z] = [Math.cos(a) * 2.2, Math.sin(a) * 2.2];
      const rise = THREE.MathUtils.smoothstep(r, HILLS - 25, 350);
      return -3 + (colors.high ?? 1) * rise * (14 + 34 * (fbm(x + seed, 2, z, 3) + 0.35)) + rise * 7 * fbm(x * 9, r * 0.05, z * 9, 2);
    };
    const cells = 8;
    for (let n = 0; n < SECTORS; n++) {
      const from = (n / SECTORS) * TAU;
      const root = dress(build((bench: Bench) => {
        const m = bench('moss');
        const color = new THREE.Color();
        RADII.slice(0, -1).forEach((r0, i) => {
          const r1 = RADII[i + 1] as number;
          for (let k = 0; k < cells; k++) {
            const [a0, a1] = [from + (k / cells / SECTORS) * TAU, from + ((k + 1) / cells / SECTORS) * TAU];
            const list = r0 >= 272 || (i + n + (k >> 2)) % 3 === 0 ? colors.woods : colors.fields;
            color.set(list[(n * 7 + (k >> 2) * 3 + i * 5 + seed) % list.length] as string);
            const at = (r: number, a: number): Point => [Math.cos(a) * r, height(r, a), Math.sin(a) * r];
            const light = (r: number, a: number): number => 0.92 + 0.2 * fbm(Math.cos(a) * 9, r * 0.05, Math.sin(a) * 9, 2);
            m.quad([at(r1, a0), at(r1, a1), at(r0, a1), at(r0, a0)], color, [light(r1, a0), light(r1, a1), light(r0, a1), light(r0, a0)]);
          }
        });
        const glow = bench('window');
        for (let i = 0; i < (colors.lights ?? 0) / SECTORS; i++) {
          // Villages on the slopes, turned to the town.
          const a = from + ((Math.floor(random.next() * 2) + 0.2 + random.next() * 0.5) / 2 / SECTORS) * TAU;
          const r = random.range(266, 330);
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const [x, y, z] = [c * r, height(r, a) + random.range(1.4, 3.4), s * r];
          const w = random.range(0.35, 0.6);
          glow.quad([[x + s * w, y, z - c * w], [x - s * w, y, z + c * w], [x - s * w, y + w * 2.4, z + c * w], [x + s * w, y + w * 2.4, z - c * w]], new THREE.Color(random.pick(['#ffb850', '#ffd080', '#ff9a3c'])), 1);
        }
      })) as THREE.Group;
      const trees = new Scatter(assets, 1e6, 1e6, 1e6);
      for (let i = 0; i < 64; i++) {
        const [r, a] = [random.range(HILLS + 16, 372), from + (random.next() / SECTORS) * TAU];
        const spruce = random.next() < (colors.conifers ?? 0.3);
        trees.add(spruce ? 'spruce_far' : 'round_far', 0, transform(Math.cos(a) * r, height(r, a) - 1, Math.sin(a) * r, random.range(0, TAU), random.range(0.75, 1.25)), { color: new THREE.Color(spruce ? colors.spruces : random.pick(colors.trees)), ...(spruce ? {} : { variant: 'dry' }) });
      }
      trees.build(undefined, false);
      trees.update(0);
      inPicture(trees.group);
      root.add(trees.group);
      this.group.add(root);
      this.sectors.push({ root, angle: from + TAU / SECTORS / 2, up: 1, free: true });
    }
  }

  /** `s`: where she is; `taken`: a direction in the world (angle from +X to +Z) in which something else stands, for example a castle. */
  update(dt: number, camera: THREE.Vector3, land: Land, s: number, taken?: number): void {
    const { group, sectors, v } = this;
    group.position.copy(camera).setY(land.country(THREE.MathUtils.clamp(s, 0, land.path.length)) - 3);
    if (Math.abs(s - this.looked) > 12) {
      this.looked = s;
      const busy = taken === undefined ? [] : [taken - 0.42, taken - 0.2, taken, taken + 0.2, taken + 0.42];
      for (let ahead = 150; ahead <= 430; ahead += 28) for (const side of [-70, 0, 70]) {
        land.path.point(s + ahead, side, 0, v);
        v.sub(group.position);
        if (Math.hypot(v.x, v.z) > 150) busy.push(Math.atan2(v.z, v.x));
      }
      for (const each of sectors) each.free = !busy.some((a) => Math.abs(Math.atan2(Math.sin(a - each.angle), Math.cos(a - each.angle))) < TAU / SECTORS / 2 + 0.03);
    }
    for (const each of sectors) {
      each.up = THREE.MathUtils.damp(each.up, each.free ? 1 : 0, dt > 0.5 ? 99 : 0.9, dt);
      each.root.visible = each.up > 0.02;
      each.root.position.y = -46 * (1 - each.up);
    }
  }
}