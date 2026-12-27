import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { lightShaft } from '../air';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { Scatter } from '../scatter';
import { surface } from '../surface';
import { CELL, gallery, rowsOf, shelf, WALNUT } from './books-kit';
import type { Winged } from './books-life';
import { bookSurface, heaven, marble, names, world } from './books-print';
import { roundWindow } from './books-outside';
import type { Site } from './books-rooms';
import { finished, plain } from './books-things';
import { BRASS } from './clock-kit';
import { build, circle, forge, GOLD } from './town-kit';

/**
 * The dome in the middle of the library: a round hall 640 units wide. Its lower half is one great bookcase; over a
 * balustrade there is a ring of round windows, and above them somebody has painted all the constellations. The way
 * winds up around an armillary sphere and leaves through one of the round windows.
 */

const TAU = Math.PI * 2;
/** Radius of the wall; heights above the floor of the balustrade, of the round windows and of the foot of the vault. */
const R = 321;
const BAYS = 24;
/** Shelves here are twice as large as elsewhere. */
const DOUBLE = 2;

// ------------------------------------------------------------------- the constellations

type Figure = { name: string; outline: readonly (readonly [number, number])[]; mirrored?: boolean; eyes: readonly (readonly [x: number, y: number, r: number])[]; lines?: readonly (readonly (readonly [number, number])[])[] };

/** Animals in one stroke. For those that are the same on both sides only the right half is noted. */
const FIGURES: readonly Figure[] = [
  { name: 'Netopýr', mirrored: true, outline: [[0, 0.24], [0.09, 0.46], [0.16, 0.24], [0.4, 0.4], [0.72, 0.54], [1, 0.36], [0.9, 0.12], [0.92, -0.16], [0.68, -0.02], [0.52, -0.24], [0.32, -0.08], [0.14, -0.34], [0, -0.46]], eyes: [[0.07, 0.14, 0.045], [-0.07, 0.14, 0.045]] },
  { name: 'Ježek', outline: [[0.96, -0.2], [0.8, -0.02], [0.62, 0.08], [0.56, 0.36], [0.4, 0.24], [0.3, 0.5], [0.14, 0.34], [0, 0.6], [-0.16, 0.38], [-0.34, 0.56], [-0.42, 0.32], [-0.64, 0.42], [-0.64, 0.16], [-0.88, 0.18], [-0.82, -0.06], [-0.98, -0.18], [-0.78, -0.32], [-0.5, -0.36], [-0.46, -0.52], [-0.3, -0.52], [-0.26, -0.38], [0.3, -0.38], [0.36, -0.52], [0.52, -0.52], [0.54, -0.36], [0.82, -0.32]], eyes: [[0.7, -0.06, 0.05]], lines: [[[0.5, 0.1], [0.42, -0.14], [0.5, -0.34]]] },
  { name: 'Sova', mirrored: true, outline: [[0, 0.46], [0.18, 0.5], [0.34, 0.7], [0.38, 0.42], [0.36, 0.2], [0.5, 0], [0.54, -0.3], [0.36, -0.56], [0.14, -0.66], [0, -0.6]], eyes: [[0.16, 0.3, 0.12], [-0.16, 0.3, 0.12], [0.16, 0.3, 0.045], [-0.16, 0.3, 0.045]], lines: [[[-0.06, 0.2], [0, 0.06], [0.06, 0.2]], [[-0.24, -0.1], [-0.12, -0.2], [0, -0.1], [0.12, -0.2], [0.24, -0.1]], [[-0.18, -0.3], [-0.06, -0.4], [0.06, -0.3], [0.18, -0.4]]] },
  { name: 'Kapr', outline: [[0.94, 0], [0.66, 0.24], [0.26, 0.36], [0.12, 0.56], [-0.18, 0.36], [-0.52, 0.14], [-0.9, 0.44], [-0.76, 0], [-0.92, -0.4], [-0.52, -0.14], [-0.14, -0.3], [-0.02, -0.48], [0.2, -0.32], [0.66, -0.22]], eyes: [[0.66, 0.06, 0.05]], lines: [[[0.46, 0.26], [0.38, 0], [0.46, -0.24]], [[0.1, 0.16], [0.02, 0], [0.1, -0.16]], [[-0.18, 0.12], [-0.26, 0], [-0.18, -0.12]]] },
  { name: 'Liška', outline: [[0.98, 0], [0.74, 0.12], [0.7, 0.36], [0.58, 0.2], [0.48, 0.36], [0.42, 0.14], [0, 0.12], [-0.34, 0.14], [-0.58, 0.36], [-0.98, 0.44], [-0.94, 0.12], [-0.64, -0.02], [-0.48, -0.1], [-0.6, -0.46], [-0.46, -0.48], [-0.3, -0.12], [0.2, -0.12], [0.36, -0.48], [0.5, -0.46], [0.42, -0.04], [0.72, -0.08]], eyes: [[0.68, 0.06, 0.035]], lines: [[[-0.76, 0.36], [-0.78, 0.08]]] },
  { name: 'Můra', mirrored: true, outline: [[0, 0.26], [0.16, 0.46], [0.68, 0.62], [0.94, 0.34], [0.52, 0.02], [0.68, -0.34], [0.36, -0.56], [0.1, -0.2], [0, -0.42]], eyes: [[0.6, 0.36, 0.1], [-0.6, 0.36, 0.1], [0.44, -0.3, 0.07], [-0.44, -0.3, 0.07]], lines: [[[-0.24, 0.7], [-0.06, 0.32], [0.06, 0.32], [0.24, 0.7]]] },
  { name: 'Kočka', outline: [[-0.42, 0.66], [-0.28, 0.5], [-0.1, 0.5], [0.04, 0.66], [0.08, 0.36], [0.02, 0.16], [0.26, 0], [0.36, -0.32], [0.62, -0.42], [0.72, -0.16], [0.6, 0.06], [0.72, 0.18], [0.92, -0.1], [0.84, -0.46], [0.5, -0.62], [-0.38, -0.62], [-0.32, -0.3], [-0.36, 0.1], [-0.48, 0.36]], eyes: [[-0.28, 0.34, 0.045], [-0.08, 0.34, 0.045]], lines: [[[-0.24, 0.24], [-0.18, 0.18], [-0.12, 0.24]]] },
  { name: 'Zajíc', outline: [[0.62, 0.16], [0.42, 0.3], [0.44, 0.7], [0.3, 0.72], [0.24, 0.36], [0.12, 0.7], [-0.02, 0.66], [0.1, 0.26], [0.02, 0.06], [-0.4, 0.06], [-0.72, -0.12], [-0.92, -0.06], [-0.9, -0.26], [-0.76, -0.34], [-0.66, -0.56], [-0.2, -0.56], [-0.3, -0.42], [0.12, -0.36], [0.2, -0.56], [0.4, -0.56], [0.36, -0.2], [0.46, 0]], eyes: [[0.36, 0.18, 0.04]], lines: [[[-0.4, 0.06], [-0.28, -0.2], [-0.42, -0.42]]] },
];

const whole = ({ outline, mirrored }: Figure): [number, number][] => {
  const right = outline.map(([x, y]): [number, number] => [x, y]);
  return mirrored ? [...right, ...right.slice(1, -1).reverse().map(([x, y]): [number, number] => [-x, y])] : right;
};

// ---------------------------------------------------------------------------- the place

/** Where the dome stands: the way enters and leaves near its wall and keeps away from its middle. */
export interface DomePlan {
  /** Middle, on the floor. */
  x: number;
  z: number;
  floor: number;
  /** Place on the path at which the way goes through the wall, and the angle at which it does so. */
  out: number;
  /** Middle of the round window. */
  window: THREE.Vector3;
}

export function planDome(path: FlightPath, from: number, to: number, depth: number): DomePlan {
  const a = path.frame(from + 6);
  const [ax, ay, az] = [a.px, a.py, a.pz];
  const b = path.frame(to + 20);
  const [dx, dz] = [b.px - ax, b.pz - az];
  const l = Math.hypot(dx, dz) || 1;
  // On the side towards which the way turns; in a mirrored flight that is the other one.
  const side = Math.sign(path.heading(to) - path.heading(from)) || -1;
  const x = (ax + b.px) / 2 + (side * dz * 200) / l;
  const z = (az + b.pz) / 2 - (side * dx * 200) / l;
  let out = to;
  while (out < path.length + 200) {
    const f = path.frame(out);
    if (Math.hypot(f.px - x, f.pz - z) >= R) break;
    out += 1;
  }
  const f = path.frame(out);
  return { x, z, floor: ay - depth, out, window: new THREE.Vector3(f.px, f.py, f.pz) };
}

export class Dome {
  readonly group = new THREE.Group();
  private readonly scatter: Scatter;
  private readonly rings: { node: THREE.Object3D; axis: THREE.Vector3; speed: number }[] = [];
  private readonly sphere = new THREE.Group();
  /** Heights in the world. */
  private readonly rail: number;
  private readonly spring: number;
  private readonly turn: number;

  constructor(
    private readonly site: Site,
    private readonly plan: DomePlan,
  ) {
    const { assets } = site;
    this.scatter = new Scatter(assets, 1e6, 1e6, 1e6);
    this.group.add(this.scatter.group);
    // A window has to be where the way leaves; everything else is counted from there.
    this.turn = Math.atan2(plan.window.z - plan.z, plan.window.x - plan.x);
    this.rail = plan.window.y - 26;
    this.spring = plan.window.y + 27;
    this.drum();
    this.floor();
    this.vault();
    this.stars();
    this.armillary();
    this.light();
    this.scatter.build();
    this.scatter.update(0);
  }

  /** A place on the wall: `a` = angle, counted from the window of the way; X runs along the wall, Z into the room. */
  private wall(a: number, y: number, inwards = 0, scale = 1, along = 0): THREE.Matrix4 {
    const b = a + this.turn;
    const r = R - inwards;
    const [c, s] = [Math.cos(b), Math.sin(b)];
    const m = new THREE.Matrix4().makeRotationY(Math.atan2(-c, -s));
    m.scale(new THREE.Vector3(scale, scale, scale));
    m.setPosition(this.plan.x + c * r - s * along, y, this.plan.z + s * r + c * along);
    return m;
  }

  /** The wall up to the vault: columns, the great bookcase, the balustrade and the ring of windows. */
  private drum(): void {
    const { assets, rng } = this.site;
    const { floor } = this.plan;
    const { rail, spring } = this;
    const mesher = { plaster: new Mesher(), wood: new Mesher() };
    const cream = new THREE.Color('#c8b8c0');
    const blue = new THREE.Color('#7a88b8');
    const n = BAYS * 4;
    const at = (i: number, y: number, r = R): Point => { const a = this.turn + ((i + 2) / n) * TAU; return [this.plan.x + Math.cos(a) * r, y, this.plan.z + Math.sin(a) * r]; };
    for (let i = 0; i < n; i++) {
      // Seen from inside the angle runs to the right.
      mesher.wood.quad([at(i, floor), at(i + 1, floor), at(i + 1, rail), at(i, rail)], new THREE.Color('#4c3630'), [0.4, 0.4, 0.8, 0.8]);
      mesher.plaster.quad([at(i, rail, R - 9), at(i + 1, rail, R - 9), at(i + 1, rail), at(i, rail)], cream, 0.8);
      mesher.plaster.quad([at(i, rail - 5, R - 9), at(i + 1, rail - 5, R - 9), at(i + 1, rail, R - 9), at(i, rail, R - 9)], cream, [0.7, 0.7, 1, 1]);
      mesher.plaster.quad([at(i, spring - 3, R - 5), at(i + 1, spring - 3, R - 5), at(i + 1, spring + 3, R - 5), at(i, spring + 3, R - 5)], cream, [0.8, 0.8, 1.05, 1.05]);
      // The wall with the windows; behind the open one there is only the night.
      const bay = Math.floor((i + 2) / 4) % BAYS;
      if (bay === 0) continue;
      mesher.plaster.quad([at(i, rail), at(i + 1, rail), at(i + 1, spring), at(i, spring)], blue, [0.85, 0.85, 1, 1]);
    }
    for (const [name, m] of Object.entries(mesher)) {
      const mesh = new THREE.Mesh(m.geometry(), surface(name));
      mesh.userData.own = true;
      this.group.add(mesh);
    }
    // Around the way out the wall is cut to the round of the window.
    const hole = this.pierced(rail, spring, blue);
    this.group.add(hole);

    const tall = rail - 6 - floor;
    const shaft = forge(assets, `dome_column_${Math.round(tall)}`, (bench) => {
      const stone = bench('plaster');
      const gold = bench('gold');
      const r = 4.4;
      stone.lathe([0, 0, 0], [0, 1, 0], [[0, r * 1.7], [3, r * 1.7], [3.4, r * 1.3], [5, r * 1.44], [6, r * 1.05]], 14, cream);
      bench(`skin|${marble()}`).lathe([0, 6, 0], [0, 1, 0], [[0, r], [(tall - 20) * 0.5, r * 0.96], [tall - 20, r * 0.86]], 16, (t) => new THREE.Color('#5a6cb0').multiplyScalar(0.7 + 0.4 * t));
      gold.lathe([0, tall - 14.4, 0], [0, 1, 0], [[0, r * 0.9], [0.8, r * 1.1], [2, r * 0.92], [6, r * 1.2], [10, r * 1.7], [11, r * 1.4]], 14, GOLD[0] as Tone);
      for (let i = 0; i < 8; i++) {
        const [c, s] = [Math.cos((i / 8) * TAU), Math.sin((i / 8) * TAU)];
        gold.tube([[c * r, tall - 12, s * r], [c * r * 1.2, tall - 7.6, s * r * 1.2], [c * r * 1.66, tall - 5.4, s * r * 1.66], [c * r * 1.8, tall - 7, s * r * 1.8]], (t) => 1.1 - 0.5 * t, 5, GOLD[1] as Tone);
      }
    });
    const columns = finished(assets.clone(shaft));
    columns.position.set(0, 0, 0);
    // The marble has a surface of its own, which only a mesh by itself can have.
    columns.updateMatrixWorld(true);
    columns.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const copies = new THREE.InstancedMesh(node.geometry as THREE.BufferGeometry, node.material as THREE.Material, BAYS);
      for (let i = 0; i < BAYS; i++) copies.setMatrixAt(i, this.wall(((i + 0.5) / BAYS) * TAU, floor, 5));
      copies.frustumCulled = false;
      this.group.add(copies);
    });

    const rows = rowsOf(assets, 'mixed');
    const frame = shelf(assets);
    const pitch = CELL.tall * DOUBLE;
    const shelves = Math.floor((tall - 6) / pitch);
    const wide = CELL.wide * DOUBLE;
    for (let bay = 0; bay < BAYS; bay++) {
      const a = (bay / BAYS) * TAU;
      const near = this.nearest(a) < 120;
      for (let i = -1; i <= 1; i++) {
        for (let j = 0; j < shelves; j++) {
          const place = this.wall(a, floor + 8 + j * pitch, 6 + CELL.deep * DOUBLE * 0.4, DOUBLE, i * wide * 0.99);
          const row = rows[rng.int(0, rows.length - 1)] as (typeof rows)[number];
          const light = 0.62 + 0.5 * (j / shelves);
          this.scatter.add(near ? row.near : row.far, 0, place, { variant: bookSurface(), color: new THREE.Color(light * rng.range(0.9, 1.1), light, light * rng.range(0.94, 1.12)) });
          this.scatter.add(frame.far, 0, place, { color: new THREE.Color('#c0b0c0') });
        }
      }
    }
    // The balustrade, with a lamp over every column.
    const walk = gallery(assets, 6);
    const pieces = Math.round((TAU * (R - 9)) / CELL.wide);
    for (let i = 0; i < pieces; i++) {
      const a = (i / pieces) * TAU;
      // In front of the open window one can fly.
      this.scatter.add(this.nearest(a) < 90 && Math.abs(Math.sin(a / 2)) * R * 2 > 24 ? walk.near : walk.far, 0, this.wall(a, rail + 0.6, 10), { color: new THREE.Color('#d8c8d0') });
    }
    for (let i = 0; i < BAYS; i++) {
      const p = new THREE.Vector3().setFromMatrixPosition(this.wall(((i + 0.5) / BAYS) * TAU, rail + 15, 10));
      this.site.halo(p, 13, '#ffc478', 0.75);
      if (i % 3 === 0) this.site.lamp(p, '#ffc478', 80, 1.3, 0.06, 0);
    }
    // Round windows with the moon behind them.
    const pane = forge(assets, 'dome_oculus', (bench) => {
      const glass = bench('window');
      const gold = bench('gold');
      const wood = bench('wood');
      const shades = tones('#6f98ff', '#8fb2ff', '#5a80ee', '#a4c2ff');
      const r = 13;
      for (let i = 0; i < 16; i++) {
        const [a, b] = [(i / 16) * TAU, ((i + 1) / 16) * TAU];
        for (const [k, [r0, r1]] of ([[0, 5], [5, r]] as const).entries()) glass.quad([[Math.cos(a) * r0, Math.sin(a) * r0, 0], [Math.cos(a) * r1, Math.sin(a) * r1, 0], [Math.cos(b) * r1, Math.sin(b) * r1, 0], [Math.cos(b) * r0, Math.sin(b) * r0, 0]], shades[(i * 3 + k) % 4] as Tone, 0.42);
        if (i % 2 === 0) wood.beam([Math.cos(a) * 5, Math.sin(a) * 5, 0.3], [Math.cos(a) * r, Math.sin(a) * r, 0.3], 0.6, 0.5, WALNUT[0] as Tone, 0.06);
      }
      wood.tube(circle(0, 0, 5, 24, 0.3), 0.5, 5, WALNUT[0] as Tone, { closed: true });
      wood.tube(circle(0, 0, r + 1.4, 36), 2, 7, WALNUT[2] as Tone, { closed: true });
      gold.tube(circle(0, 0, r + 0.1, 36, 1.3), 0.4, 5, GOLD[1] as Tone, { closed: true });
      gold.tube(circle(0, 0, r + 3.4, 36, 0.6), 0.5, 5, GOLD[0] as Tone, { closed: true });
    });
    for (let bay = 1; bay < BAYS; bay++) {
      const a = (bay / BAYS) * TAU;
      const place = this.wall(a, this.plan.window.y, 0.6);
      this.scatter.add(pane, 0, place);
      if (bay % 2) this.site.halo(new THREE.Vector3().setFromMatrixPosition(this.wall(a, this.plan.window.y, 6)), 26, '#9ab8ff', 0.26);
    }
    const way = roundWindow(14.5);
    way.applyMatrix4(this.wall(0, this.plan.window.y, 1));
    this.group.add(way);
  }

  /** The bay around the open window. */
  private pierced(low: number, high: number, tone: THREE.Color): THREE.Mesh {
    const half = (TAU * R) / BAYS / 2 + 1;
    const y = this.plan.window.y;
    const shape = new THREE.Shape([[-half, low - y], [half, low - y], [half, high - y], [-half, high - y]].map(([a, b]) => new THREE.Vector2(a, b)));
    const round = new THREE.Path();
    round.absarc(0, 0, 14.6, 0, TAU, true);
    shape.holes.push(round);
    const mesh = plain(new THREE.ShapeGeometry(shape, 24), surface('plaster'), `#${tone.getHexString()}`);
    // Bent like the wall.
    const p = mesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) p.setZ(i, R - Math.sqrt(R * R - p.getX(i) ** 2));
    mesh.applyMatrix4(this.wall(0, y));
    return mesh;
  }

  /** How near the way comes to a place at the wall. */
  private nearest(a: number): number {
    const [x, z] = [this.plan.x + Math.cos(a + this.turn) * R, this.plan.z + Math.sin(a + this.turn) * R];
    return this.site.path.nearest(x, z, 20, this.plan.out - 1000, this.plan.out + 40).distance;
  }

  /** A sun of marble, far below. */
  private floor(): void {
    const { floor, x, z } = this.plan;
    const m = new Mesher();
    const [light, dark, red] = tones('#c8bcc8', '#3c4468', '#8a4a58') as [Tone, Tone, Tone];
    const radii = [0, 26, 60, 104, 160, 214, 262, R];
    const n = 48;
    for (let j = 0; j + 1 < radii.length; j++) {
      const [r0, r1] = [radii[j] as number, radii[j + 1] as number];
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
        const p = (r: number, t: number): Point => [x + Math.cos(t) * r, floor, z + Math.sin(t) * r];
        const tone = j === 1 || j === 4 ? ((i >> 1) % 2 ? red : light) : (i + j) % 2 ? dark : light;
        m.quad([p(r0, b), p(r1, b), p(r1, a), p(r0, a)], tone, 0.9);
      }
    }
    const mesh = new THREE.Mesh(m.geometry(), surface('stone'));
    mesh.userData.own = true;
    this.group.add(mesh);
  }

  /** A place on the painted vault, from the angle around the middle and the height angle over its foot. */
  private high(a: number, up: number, inwards = 0): Point {
    const c = Math.cos(up);
    return [this.plan.x + Math.cos(a + this.turn) * (R - inwards) * c, this.spring + Math.sin(up) * (205 - inwards), this.plan.z + Math.sin(a + this.turn) * (R - inwards) * c];
  }

  private vault(): void {
    const m = new Mesher();
    const white = new THREE.Color('#ffffff');
    const [n, rows] = [72, 14];
    const v = new THREE.Vector3();
    const ids: number[] = [];
    for (let j = 0; j <= rows; j++) {
      const up = (j / rows) * (Math.PI / 2);
      for (let i = 0; i <= n; i++) {
        const a = (i / n) * TAU;
        const p = this.high(a, up);
        v.set(this.plan.x - p[0], (this.spring - p[1]) * 1.6, this.plan.z - p[2]).normalize();
        ids.push(m.vertex(p[0], p[1], p[2], v.x, v.y, v.z, (a / TAU) * 84 * 14, (up / (Math.PI / 2)) * 84 * 4, white, 0.9 + 0.35 * (j / rows)));
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < n; i++) {
      const q = j * (n + 1) + i;
      m.triangle(ids[q] as number, ids[q + 1] as number, ids[q + n + 2] as number);
      m.triangle(ids[q] as number, ids[q + n + 2] as number, ids[q + n + 1] as number);
    }
    const mesh = new THREE.Mesh(m.geometry(), surface('cloth', heaven()));
    mesh.userData.own = true;
    this.group.add(mesh);
    // Ribs of gold, and the eye of the dome with a sun around it.
    const gold = new Mesher();
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      for (const d of [-0.012, 0.012]) gold.tube(Array.from({ length: 13 }, (_, k): Point => this.high(a + d * (1 + k * 0.12), 0.02 + (k / 12) * 1.36, 2)), 0.9, 5, GOLD[1] as Tone, { caps: false });
    }
    for (const [up, r] of [[0.015, 1.8], [0.98, 1.4], [1.36, 1.8]] as const) gold.tube(Array.from({ length: 72 }, (_, k): Point => this.high((k / 72) * TAU, up, 2)), r, 6, GOLD[0] as Tone, { closed: true });
    const eye: Point = [this.plan.x, this.spring + 200, this.plan.z];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      gold.crystal([eye[0] + Math.cos(a) * 26, eye[1] - 1.5, eye[2] + Math.sin(a) * 26], [Math.cos(a), -0.12, Math.sin(a)], i % 2 ? 26 : 44, 4, 4, GOLD[0] as Tone, GOLD[1] as Tone, 0, 1.4, 0.8);
    }
    const mesh2 = new THREE.Mesh(gold.geometry(), surface('gold'));
    mesh2.userData.own = true;
    this.group.add(mesh2);
    const lantern = plain(new THREE.SphereGeometry(24, 24, 12), surface('glow'), '#ffd890');
    lantern.scale.y = 0.4;
    lantern.position.set(eye[0], eye[1] + 1, eye[2]);
    this.group.add(lantern);
    this.site.halo(new THREE.Vector3(eye[0], eye[1] - 12, eye[2]), 110, '#ffd890', 0.6);
  }

  /** Eight animals of gold and light blue, each with its name on a ribbon. */
  private stars(): void {
    const paint = new Mesher();
    const gold = new Mesher();
    const glow = new Mesher();
    const ribbon = new Mesher();
    const pale = new THREE.Color('#5f84d0');
    const star = new THREE.Color('#ffe0a0');
    FIGURES.forEach((figure, k) => {
      const middle = ((k + 0.05) / FIGURES.length) * TAU;
      /** From the sheet of the figure to the vault. Seen from inside, the angle runs to the right. */
      const at = (x: number, y: number, inwards: number): Point => {
        const up = 0.5 + y * 0.36;
        return this.high(middle + (x * 0.31) / Math.cos(up), up, inwards);
      };
      const line = whole(figure);
      const flat = line.map(([x, y]) => new THREE.Vector2(x, y));
      if (THREE.ShapeUtils.isClockWise(flat)) flat.reverse();
      const corner = flat.map(({ x, y }) => { const p = at(x, y, 7); return paint.vertex(p[0], p[1], p[2], 0, -1, 0, x * 60, y * 60, pale, 0.85 + 0.4 * (y + 0.6)); });
      for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(flat, [])) paint.triangle(corner[a as number] as number, corner[b as number] as number, corner[c as number] as number);
      const draw = (points: readonly (readonly [number, number])[], closed: boolean, r: number): void => gold.tube(points.map(([x, y]) => at(x, y, 9)), r, 5, GOLD[1] as Tone, { closed, caps: !closed });
      draw(line, true, 0.85);
      for (const more of figure.lines ?? []) draw(more, false, 0.6);
      for (const [x, y, r] of figure.eyes) draw(Array.from({ length: 14 }, (_, i): [number, number] => [x + Math.cos((i / 14) * TAU) * r, y + Math.sin((i / 14) * TAU) * r * 0.9]), true, 0.6);
      // A star wherever the line bends.
      line.forEach(([x, y], i) => {
        const p = at(x, y, 10.5);
        const size = i % 3 === 0 ? 3.4 : 2.1;
        glow.ball(p[0], p[1], p[2], size * 0.5, star, 7, 5);
        const inner = new THREE.Vector3(this.plan.x - p[0], (this.spring - p[1]) * 1.4, this.plan.z - p[2]).normalize();
        const right = new THREE.Vector3(-inner.z, 0, inner.x).normalize();
        const up = new THREE.Vector3().crossVectors(inner, right).normalize();
        for (let q = 0; q < 4; q++) {
          const a = (q / 4) * TAU + 0.2 * i;
          const d = right.clone().multiplyScalar(Math.cos(a)).addScaledVector(up, Math.sin(a));
          gold.crystal([p[0], p[1], p[2]], [d.x, d.y, d.z], size * 1.7, size * 0.26, 4, star, GOLD[1] as Tone, 0, 1.6, 0.7);
        }
        if (i % 3 === 0) this.site.halo(new THREE.Vector3(...p), size * 3.4, '#ffd890', 0.5);
      });
      const quad = [at(-0.5, -0.94, 8), at(0.5, -0.94, 8), at(0.5, -0.72, 8), at(-0.5, -0.72, 8)] as const;
      const [v0, v1] = [1 - (k + 1) / 8, 1 - k / 8];
      const id = quad.map((p, i) => ribbon.vertex(p[0], p[1], p[2], 0, -0.7, 0, i === 0 || i === 3 ? 0 : 1, i < 2 ? v0 : v1, new THREE.Color('#ffffff'), 1.1)) as [number, number, number, number];
      ribbon.triangle(id[0], id[1], id[2]);
      ribbon.triangle(id[0], id[2], id[3]);
    });
    for (const [m, material] of [[paint, surface('cloth')], [gold, surface('gold')], [glow, surface('glow')], [ribbon, surface('cloth', names(FIGURES.map(({ name }) => name)))]] as const) {
      const mesh = new THREE.Mesh(m.geometry(), material);
      mesh.userData.own = true;
      this.group.add(mesh);
    }
  }

  /** The sphere of brass rings that hangs from the eye of the dome. */
  private armillary(): void {
    const { sphere } = this;
    const y = (this.plan.floor + this.plan.window.y) / 2 + 22;
    const top = this.spring + 196;
    sphere.position.set(this.plan.x, top, this.plan.z);
    const drop = new THREE.Group();
    drop.position.y = y - top;
    sphere.add(drop);
    const ring = (r: number, wide: number, tone: Tone, marks: number): THREE.Object3D =>
      finished(
        build((bench) => {
          const gold = bench('gold');
          const n = 64;
          // A flat band with edges, and marks on it.
          for (let i = 0; i < n; i++) {
            const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
            const p = (q: number, t: number, z: number): Point => [Math.cos(t) * q, Math.sin(t) * q, z];
            gold.quad([p(r, a, wide), p(r, a, -wide), p(r, b, -wide), p(r, b, wide)], tone, 0.9);
            gold.quad([p(r - 0.8, b, wide), p(r - 0.8, b, -wide), p(r - 0.8, a, -wide), p(r - 0.8, a, wide)], tone, 0.7);
          }
          for (const z of [-wide, wide]) gold.tube(circle(0, 0, r, n, z), 0.75, 6, GOLD[1] as Tone, { closed: true });
          for (let i = 0; i < marks; i++) {
            const a = (i / marks) * TAU;
            const c: Point = [Math.cos(a) * (r + 0.4), Math.sin(a) * (r + 0.4), 0];
            gold.crystal(c, [Math.cos(a), Math.sin(a), 0], i % 3 ? 1.6 : 3.6, wide * 0.4, 4, GOLD[1] as Tone, GOLD[1] as Tone, 0, 1.2, 0.8);
          }
        }),
      );
    for (const [r, wide, axis, speed, tone, marks] of [[47, 2.2, [0, 1, 0], 0.1, BRASS[0], 24], [42, 1.6, [1, 0.3, 0], -0.16, BRASS[1], 12], [37, 2.8, [0.4, 1, 0.5], 0.21, BRASS[2], 36], [31, 1.2, [0.2, 0.4, 1], -0.3, GOLD[1], 8]] as const) {
      const node = new THREE.Group();
      node.add(ring(r, wide, tone as Tone, marks));
      drop.add(node);
      this.rings.push({ node, axis: new THREE.Vector3(...axis).normalize(), speed });
    }
    const globe = plain(new THREE.SphereGeometry(13, 36, 24), surface('skin', world(2)));
    globe.rotation.z = 0.4;
    drop.add(globe);
    drop.add(
      finished(
        build((bench) => {
          const gold = bench('gold');
          gold.tube([[0, 48, 0], [0, top - y, 0]], 1.1, 7, BRASS[1] as Tone, { caps: false });
          for (let q = 60; q < top - y; q += 26) gold.ball(0, q, 0, 2.6, GOLD[1] as Tone, 12, 9);
          gold.tube([[0, -48, 0], [0, 48, 0]], 0.7, 6, BRASS[2] as Tone);
          gold.lathe([0, -48, 0], [0, -1, 0], [[0, 1], [2, 3.4], [6, 5], [11, 2.4], [17, 0.001]], 14, GOLD[0] as Tone);
          // A small moon goes around the world.
          bench('glow').ball(20.5, 4, 0, 2.3, new THREE.Color('#fff0c8'), 12, 9);
        }),
      ),
    );
    this.site.lamp(new THREE.Vector3(this.plan.x, y, this.plan.z), '#ffd49a', 150, 1.5, 0, 0);
    this.site.halo(new THREE.Vector3(this.plan.x, y, this.plan.z), 74, '#ffcf8a', 0.3);
    this.group.add(sphere);
  }

  /** The moon looks in through every other window on its side. */
  private light(): void {
    for (const [k, a] of [0.62, 0.9, 1.2, 1.5, -0.7].entries()) {
      const from = new THREE.Vector3().setFromMatrixPosition(this.wall(a * Math.PI, this.plan.window.y + 2, 6));
      const to = new THREE.Vector3(this.plan.x + 60 * Math.cos(k * 2), this.plan.floor + 4, this.plan.z + 60 * Math.sin(k * 2));
      const way = to.sub(from);
      const beam = lightShaft('#b8ccff', 12, 24, way.length(), 0.42);
      beam.position.copy(from);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.normalize());
      this.group.add(beam);
    }
  }

  /** `birds`: books that circle around the sphere. */
  update(t: number, birds: Winged): void {
    this.sphere.rotation.set(Math.sin(t * 0.42) * 0.02, 0, Math.cos(t * 0.42) * 0.024);
    for (const { node, axis, speed } of this.rings) node.setRotationFromAxisAngle(axis, t * speed);
    const p = new THREE.Vector3();
    const d = new THREE.Vector3();
    for (let i = 0; i < 18; i++) {
      const way = i % 3 ? 1 : -1;
      const a = t * 0.2 * way * (1 + (i % 4) * 0.12) + i * 2.4;
      const r = 78 + (i % 5) * 13;
      const y = this.plan.floor + 60 + ((i * 37) % 130) + 7 * Math.sin(t * 0.5 + i);
      p.set(this.plan.x + Math.cos(a) * r, y, this.plan.z + Math.sin(a) * r);
      // Not where the hero flies.
      if (this.site.path.nearest(p.x, p.z, 30, this.plan.out - 1000, this.plan.out).distance < 26) continue;
      d.set(-Math.sin(a) * way, 0.12 * Math.cos(t * 0.5 + i), Math.cos(a) * way);
      birds.add(p, d, 2.6 + (i % 3) * 0.6, 0.2 + 0.62 * Math.sin(t * 6 + i), way * 0.3);
    }
  }

  dispose(): void {
    this.scatter.dispose();
  }
}
