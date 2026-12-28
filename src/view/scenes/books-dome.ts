import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { lightShaft } from '../air';
import { type Glow, glowField } from '../effects';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import { Scatter, transform } from '../scatter';
import { surface } from '../surface';
import { bookSurface } from './books-backs';
import { table } from './books-halls';
import { CELL, gallery, rowsOf, shelf, WALNUT } from './books-kit';
import type { Course } from './books-life';
import { roundWindow } from './books-outside';
import { constellations, constellationStars, heaven, marble, world } from './books-print';
import type { Site } from './books-rooms';
import { finished, plain } from './books-things';
import { BRASS } from './clock-kit';
import { block, build, circle, forge, GOLD } from './town-kit';

/**
 * The dome in the middle of the library: a round hall more than 600 units wide. Its lower half is one great bookcase;
 * over a balustrade there is a ring of round windows, and above them somebody has painted all the constellations. The
 * way comes in towards the great sphere in the middle, climbs around it and leaves through one of the round windows.
 */

const TAU = Math.PI * 2;
/** Radius of the wall, the distance from the door to the middle, and how far beside the way the middle lies there. */
const R = 314;
const DEEP = 310;
const ASIDE = (14 * Math.PI) / 180;
/** The vault is flatter than half a ball. */
const RISE = 200;
const BAYS = 24;
/** Shelves here are twice as large as elsewhere. */
const DOUBLE = 2;
/** Radius of the round windows, and of the one that is open. */
const PANE = 13;
const OPEN = 16;

const CREAM = new THREE.Color('#d6c4bc');

/** Where the dome stands. */
export interface DomePlan {
  /** Middle, on the floor. */
  x: number;
  z: number;
  floor: number;
  /** Place on the path at which the way goes out through the wall. */
  out: number;
  /** Middle of the round window. */
  window: THREE.Vector3;
  /** Where the way comes in: place on the path and height. */
  door: { s: number; y: number };
}

export function planDome(path: FlightPath, from: number, to: number, depth: number): DomePlan {
  const s = from + 6;
  const a = path.frame(s);
  const y = a.py;
  // On the side towards which the way turns: in a mirrored flight that is the other one.
  const heading = path.heading(s) + ASIDE * (Math.sign(path.heading(to) - path.heading(from)) || -1);
  const [x, z] = [a.px + Math.sin(heading) * DEEP, a.pz - Math.cos(heading) * DEEP];
  let out = to - 30;
  while (out < path.length + 200) {
    const f = path.frame(out);
    if (Math.hypot(f.px - x, f.pz - z) >= R) break;
    out += 1;
  }
  const f = path.frame(out);
  return { x, z, floor: y - depth, out, window: new THREE.Vector3(f.px, f.py, f.pz), door: { s, y } };
}

/** Seconds since the paintings were woken; below 0: they still sleep. */
const WAKE = { uWake: { value: -1 } };

/** One painting after another begins to shine. */
function wakeful(material: THREE.ShaderMaterial): THREE.ShaderMaterial {
  if (material.uniforms.uWake) return material;
  Object.assign(material.uniforms, WAKE);
  material.fragmentShader = material.fragmentShader.replace('void main() {', 'uniform float uWake;\nvoid main() {').replace(
    '#ifdef INSECT_EYE',
    `float turnOf = floor(vT.x * 2.0) + 2.0 * floor((1.0 - vT.y) * 4.0);
  float since = uWake - turnOf * 0.42;
  f.glow += 0.5 * smoothstep(0.0, 0.7, since) + 1.1 * smoothstep(0.0, 0.25, since) * exp(-max(since, 0.0) * 1.5);
  #ifdef INSECT_EYE`,
  );
  material.needsUpdate = true;
  return material;
}

export class Dome {
  readonly group = new THREE.Group();
  /** The part of the wall through which the way comes in: it is there only when she is well inside. */
  private readonly shut = new THREE.Group();
  private readonly scatter: Scatter;
  private readonly closing: Scatter;
  private readonly rings: { node: THREE.Object3D; axis: THREE.Vector3; speed: number }[] = [];
  private readonly sphere = new THREE.Group();
  /** The stars of each painting. */
  private readonly glints: THREE.Object3D[] = [];
  /** Heights in the world: the balustrade and the foot of the vault. */
  private readonly rail: number;
  private readonly spring: number;
  /** Angle of the open window; all others are counted from it. */
  private readonly turn: number;
  private readonly p = new THREE.Vector3();

  constructor(
    private readonly site: Site,
    private readonly plan: DomePlan,
  ) {
    const { assets } = site;
    this.scatter = new Scatter(assets, 1e6, 1e6, 1e6);
    this.closing = new Scatter(assets, 1e6, 1e6, 1e6);
    this.shut.add(this.closing.group);
    this.shut.visible = false;
    this.group.add(this.scatter.group, this.shut);
    this.turn = Math.atan2(plan.window.z - plan.z, plan.window.x - plan.x);
    this.rail = plan.window.y - 25;
    this.spring = plan.window.y + 23;
    WAKE.uWake.value = -1;
    this.masonry();
    this.shelves();
    this.windows();
    this.floor();
    this.vault();
    this.paintings();
    this.armillary();
    this.light();
    for (const scatter of [this.scatter, this.closing]) {
      scatter.build();
      scatter.update(0);
    }
  }

  // --------------------------------------------------------------------------- places

  /** A place on the wall: X runs along the wall to the right, Z into the room. */
  private wall(a: number, y: number, inwards = 0, scale = 1, along = 0): THREE.Matrix4 {
    const b = a + this.turn;
    const r = R - inwards;
    const [c, s] = [Math.cos(b), Math.sin(b)];
    return transform(this.plan.x + c * r - s * along, y, this.plan.z + s * r + c * along, Math.atan2(-c, -s), scale);
  }

  /** A place on the vault, from the angle around the middle and the angle over its foot. */
  private high(a: number, up: number, inwards = 0): Point {
    const c = Math.cos(up);
    return [this.plan.x + Math.cos(a + this.turn) * (R - inwards) * c, this.spring + Math.sin(up) * (RISE - inwards), this.plan.z + Math.sin(a + this.turn) * (R - inwards) * c];
  }

  /** Whether a place lies where the room before the dome ends. */
  private atDoor(x: number, z: number, margin: number): boolean {
    const f = this.site.path.frame(this.plan.door.s);
    const [dx, dz] = [x - f.px, z - f.pz];
    return dx * f.tx + dz * f.tz < 8 + margin && Math.abs(dx * f.rx + dz * f.rz) < 56 + margin;
  }

  private inDoor(place: THREE.Matrix4, margin: number): boolean {
    this.p.setFromMatrixPosition(place);
    return this.atDoor(this.p.x, this.p.z, margin);
  }

  /** How near the way comes to a place. */
  private nearest(x: number, z: number): number {
    return this.site.path.nearest(x, z, 20, this.plan.door.s, this.plan.out + 40).distance;
  }

  private put(model: string, place: THREE.Matrix4, margin: number, options: { variant?: string; color?: THREE.Color } = {}): void {
    (this.inDoor(place, margin) ? this.closing : this.scatter).add(model, 0, place, options);
  }

  private mesh(m: Mesher, material: THREE.Material, to: THREE.Object3D = this.group): void {
    if (m.empty) return;
    const mesh = new THREE.Mesh(m.geometry(), material);
    mesh.userData.own = true;
    to.add(mesh);
  }

  // -------------------------------------------------------------------------- the wall

  /** The bare wall, the walk behind the balustrade and the cornice under the vault. */
  private masonry(): void {
    const { rail, spring } = this;
    const { floor } = this.plan;
    const blue = new THREE.Color('#5a66ac');
    const n = BAYS * 4;
    const at = (i: number, y: number, r = R): Point => {
      const a = this.turn + (i / n) * TAU;
      return [this.plan.x + Math.cos(a) * r, y, this.plan.z + Math.sin(a) * r];
    };
    const walls = [this.group, this.shut].map((group) => ({ group, plaster: new Mesher(), wood: new Mesher(), gold: new Mesher() }));
    for (let i = 0; i < n; i++) {
      const place = at(i, 0);
      const { plaster, wood, gold } = walls[this.atDoor(place[0], place[2], 12) ? 1 : 0] as (typeof walls)[number];
      wood.quad([at(i, floor), at(i + 1, floor), at(i + 1, rail), at(i, rail)], new THREE.Color('#4c3630'), [0.4, 0.4, 0.8, 0.8]);
      plaster.quad([at(i, rail, R - 9), at(i + 1, rail, R - 9), at(i + 1, rail), at(i, rail)], CREAM, 0.7);
      plaster.quad([at(i, rail - 5, R - 9), at(i + 1, rail - 5, R - 9), at(i + 1, rail, R - 9), at(i, rail, R - 9)], CREAM, [0.6, 0.6, 0.9, 0.9]);
      plaster.quad([at(i, spring - 5, R - 3), at(i + 1, spring - 5, R - 3), at(i + 1, spring - 1, R - 7), at(i, spring - 1, R - 7)], CREAM, [0.6, 0.6, 0.85, 0.85]);
      plaster.quad([at(i, spring - 1, R - 7), at(i + 1, spring - 1, R - 7), at(i + 1, spring + 2, R - 7), at(i, spring + 2, R - 7)], CREAM, 1);
      for (const [y, r] of [[rail - 0.4, R - 9.2], [spring - 1, R - 7.2], [spring + 2, R - 7]] as const) gold.beam(at(i, y, r), at(i + 1, y, r), 0.9, 0.9, GOLD[1] as Tone, 0.12);
      // Behind the open window there is only the night.
      if (Math.min(i, n - 1 - i) < 2) continue;
      plaster.quad([at(i, rail), at(i + 1, rail), at(i + 1, spring - 4), at(i, spring - 4)], blue, [0.8, 0.8, 1, 1]);
    }
    for (const { group, plaster, wood, gold } of walls) {
      this.mesh(plaster, surface('plaster'), group);
      this.mesh(wood, surface('wood'), group);
      this.mesh(gold, surface('gold'), group);
    }
    // The bay of the open window, cut to its round.
    const half = (TAU * R) / BAYS / 2 + 0.5;
    const y = this.plan.window.y;
    const shape = new THREE.Shape([[-half, rail - y], [half, rail - y], [half, spring - y], [-half, spring - y]].map(([a, b]) => new THREE.Vector2(a, b)));
    const round = new THREE.Path();
    round.absarc(0, 0, OPEN + 0.2, 0, TAU, true);
    shape.holes.push(round);
    const bay = plain(new THREE.ShapeGeometry(shape, 28), surface('plaster'), '#5a66ac');
    const position = bay.geometry.getAttribute('position') as THREE.BufferAttribute;
    // Bent like the wall.
    for (let i = 0; i < position.count; i++) position.setZ(i, R - Math.sqrt(R * R - position.getX(i) ** 2));
    bay.applyMatrix4(this.wall(0, y));
    this.group.add(bay);
    // Pilasters between the windows.
    const tall = spring - rail - 5;
    const pier = forge(this.site.assets, `dome_pier_${Math.round(tall)}`, (bench) => {
      const stone = bench('plaster');
      const gold = bench('gold');
      block(stone, 0, 0, 1.2, 9, 5, 5, CREAM, 0.4);
      block(stone, 0, 5, 0.8, 6.4, tall - 12, 3.4, CREAM, 0.5);
      for (const x of [-1.8, 0, 1.8]) stone.quad([[x - 0.5, 7, 2.56], [x + 0.5, 7, 2.56], [x + 0.5, tall - 10, 2.56], [x - 0.5, tall - 10, 2.56]], new THREE.Color('#8a7c98'), 0.8);
      block(gold, 0, tall - 7.4, 1.2, 8, 5, 4.6, GOLD[0] as Tone, 0.7);
      for (const x of [-1, 1]) {
        gold.tube(
          Array.from({ length: 12 }, (_, i): Point => {
            const a = (i / 11) * 6;
            const r = 2 * (1 - i / 14);
            return [x * (3.6 + Math.cos(a) * r), tall - 4 + Math.sin(a) * r, 3.9];
          }),
          0.55, 5, GOLD[1] as Tone,
        );
      }
      block(stone, 0, tall - 2.6, 1.6, 10, 2.6, 6, CREAM, 0.4);
    });
    for (let i = 0; i < BAYS; i++) this.put(pier, this.wall(((i + 0.5) / BAYS) * TAU, rail, 0.6), 10);
  }

  /** The great bookcase between columns of blue marble, and the balustrade on top of it. */
  private shelves(): void {
    const { assets, rng } = this.site;
    const { floor } = this.plan;
    const { rail } = this;
    const tall = rail - 6 - floor;
    const pillar = finished(
      build((bench) => {
        const stone = bench('plaster');
        const gold = bench('gold');
        const r = 4.4;
        stone.lathe([0, 0, 0], [0, 1, 0], [[0, r * 1.7], [3, r * 1.7], [3.4, r * 1.3], [5, r * 1.44], [6, r * 1.05]], 14, CREAM);
        bench(`skin|${marble()}`).lathe([0, 6, 0], [0, 1, 0], [[0, r], [(tall - 20) * 0.5, r * 0.96], [tall - 20, r * 0.86]], 16, (t) => new THREE.Color('#5f74c4').multiplyScalar(0.7 + 0.4 * t));
        gold.lathe([0, tall - 14.4, 0], [0, 1, 0], [[0, r * 0.9], [0.8, r * 1.1], [2, r * 0.92], [6, r * 1.2], [10, r * 1.7], [11, r * 1.4]], 14, GOLD[0] as Tone);
        for (let i = 0; i < 8; i++) {
          const [c, s] = [Math.cos((i / 8) * TAU), Math.sin((i / 8) * TAU)];
          gold.tube([[c * r, tall - 12, s * r], [c * r * 1.2, tall - 7.6, s * r * 1.2], [c * r * 1.66, tall - 5.4, s * r * 1.66], [c * r * 1.8, tall - 7, s * r * 1.8]], (t) => 1.1 - 0.5 * t, 5, GOLD[1] as Tone);
        }
      }),
    );
    // The marble has a surface of its own, which `Scatter` does not know.
    const places = Array.from({ length: BAYS }, (_, i) => this.wall(((i + 0.5) / BAYS) * TAU, floor, 5));
    pillar.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      for (const [group, list] of [[this.group, places.filter((m) => !this.inDoor(m, 10))], [this.shut, places.filter((m) => this.inDoor(m, 10))]] as const) {
        const copies = new THREE.InstancedMesh(node.geometry as THREE.BufferGeometry, node.material as THREE.Material, Math.max(1, list.length));
        list.forEach((m, i) => copies.setMatrixAt(i, m));
        copies.count = list.length;
        copies.frustumCulled = false;
        copies.userData.own = true;
        group.add(copies);
      }
    });
    const rows = rowsOf(assets, 'mixed');
    const frame = shelf(assets);
    const pitch = CELL.tall * DOUBLE;
    const count = Math.floor((tall - 6) / pitch);
    for (let bay = 0; bay < BAYS; bay++) {
      const a = (bay / BAYS) * TAU;
      for (let i = -1; i <= 1; i++) {
        for (let j = 0; j < count; j++) {
          const place = this.wall(a, floor + 8 + j * pitch, 6 + CELL.deep * DOUBLE * 0.4, DOUBLE, i * CELL.wide * DOUBLE * 0.99);
          this.p.setFromMatrixPosition(place);
          const near = this.nearest(this.p.x, this.p.z) < 90;
          const row = rows[rng.int(0, rows.length - 1)] as (typeof rows)[number];
          const light = 0.6 + 0.5 * (j / count);
          this.put(near ? row.near : row.far, place, 26, { variant: bookSurface(), color: new THREE.Color(light * rng.range(0.9, 1.1), light, light * rng.range(0.94, 1.12)) });
          this.put(frame.far, place, 26, { color: new THREE.Color('#c0b0c0') });
        }
      }
    }
    const walk = gallery(assets, 6);
    const pieces = Math.round((TAU * (R - 9)) / CELL.wide);
    for (let i = 0; i < pieces; i++) {
      const place = this.wall((i / pieces) * TAU, rail + 0.6, 10);
      this.p.setFromMatrixPosition(place);
      this.put(this.nearest(this.p.x, this.p.z) < 70 ? walk.near : walk.far, place, 8, { color: new THREE.Color('#d8c8d0') });
    }
    for (let i = 0; i < BAYS; i++) {
      const lamp = new THREE.Vector3().setFromMatrixPosition(this.wall(((i + 0.5) / BAYS) * TAU, rail + 15, 10));
      this.site.halo(lamp, 13, '#ffc478', 0.8);
      if (i % 3 === 0) this.site.lamp(lamp, '#ffc478', 90, 1.4, 0.06, 0);
    }
  }

  /** A ring of round windows with the moon behind them; one of them is open. */
  private windows(): void {
    const pane = forge(this.site.assets, 'dome_oculus', (bench) => {
      const glass = bench('window');
      const gold = bench('gold');
      const wood = bench('wood');
      const shades = tones('#6f98ff', '#8fb2ff', '#5a80ee', '#a4c2ff');
      const at = (r: number, a: number, z = 0): Point => [Math.cos(a) * r, Math.sin(a) * r, z];
      const middle = glass.vertex(0, 0, 0, 0, 0, 1, 0, 0, shades[3] as Tone, 0.5);
      const rim = Array.from({ length: 16 }, (_, i) => glass.vertex(...at(5, (i / 16) * TAU), 0, 0, 1, 0, 0, shades[3] as Tone, 0.42));
      rim.forEach((q, i) => glass.triangle(middle, q, rim[(i + 1) % 16] as number));
      for (let i = 0; i < 16; i++) {
        const [a, b] = [(i / 16) * TAU, ((i + 1) / 16) * TAU];
        glass.quad([at(5, a), at(PANE, a), at(PANE, b), at(5, b)], shades[(i * 3) % 4] as Tone, 0.4);
        if (i % 2 === 0) wood.beam(at(5, a, 0.3), at(PANE, a, 0.3), 0.6, 0.5, WALNUT[0] as Tone, 0.06);
      }
      wood.tube(circle(0, 0, 5, 24, 0.3), 0.5, 5, WALNUT[0] as Tone, { closed: true });
      wood.tube(circle(0, 0, PANE + 1.4, 36), 2, 7, WALNUT[2] as Tone, { closed: true });
      gold.tube(circle(0, 0, PANE + 0.1, 36, 1.3), 0.4, 5, GOLD[1] as Tone, { closed: true });
      gold.tube(circle(0, 0, PANE + 3.4, 36, 0.6), 0.5, 5, GOLD[0] as Tone, { closed: true });
    });
    const { y } = this.plan.window;
    for (let bay = 1; bay < BAYS; bay++) {
      const a = (bay / BAYS) * TAU;
      this.put(pane, this.wall(a, y, 0.6), 10);
      if (bay % 2) this.site.halo(new THREE.Vector3().setFromMatrixPosition(this.wall(a, y, 6)), 24, '#9ab8ff', 0.2);
    }
    const way = roundWindow(OPEN);
    way.applyMatrix4(this.wall(0, y, 1));
    this.group.add(way);
  }

  // ------------------------------------------------------------------------- the floor

  /** A sun of marble with stars around it, far below, and the tables of those who read here by day. */
  private floor(): void {
    const { floor, x, z } = this.plan;
    const m = new Mesher();
    const [cream, night, red, ochre, pale] = tones('#b8a8a4', '#2a3364', '#74384a', '#c08a48', '#7f88b4') as [Tone, Tone, Tone, Tone, Tone];
    const p = (r: number, a: number, y = 0): Point => [x + Math.cos(a) * r, floor + y, z + Math.sin(a) * r];
    const ring = (r0: number, r1: number, n: number, tone: (i: number) => Tone, y = 0): void => {
      for (let i = 0; i < n; i++) {
        const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
        m.quad([p(r0, b, y), p(r1, b, y), p(r1, a, y), p(r0, a, y)], tone(i), 0.95);
      }
    };
    const leaf = (corners: readonly [Point, Point, Point], tone: Tone): void => {
      const ids = corners.map((q) => m.vertex(...q, 0, 1, 0, q[0], q[2], tone, 1)) as [number, number, number];
      m.triangle(...ids);
    };
    /** A ray with a light and a dark side. */
    const ray = (root: Point, left: Point, right: Point, tip: Point): void => {
      leaf([root, right, tip], cream);
      leaf([left, root, tip], ochre);
    };
    ring(1, 104, 48, () => night);
    ring(1, 17, 24, () => ochre, 0.3);
    for (let i = 0; i < 32; i++) {
      const a = (i / 32) * TAU;
      ray(p(18, a, 0.2), p(18, a - 0.09, 0.2), p(18, a + 0.09, 0.2), p(i % 4 === 0 ? 94 : i % 2 === 0 ? 70 : 46, a, 0.2));
    }
    ring(104, 110, 64, () => ochre, 0.1);
    for (let j = 0; j < 3; j++) ring(110 + j * 18, 128 + j * 18, 40, (i) => ((i + j) % 2 ? night : pale));
    ring(164, 172, 64, () => red, 0.1);
    ring(172, 246, 64, () => night);
    for (let i = 0; i < 16; i++) {
      const a = ((i + 0.5) / 16) * TAU;
      const c = p(209, a, 0.2);
      const around = (r: number, b: number): Point => [c[0] + Math.cos(b) * r, c[1], c[2] + Math.sin(b) * r];
      for (let k = 0; k < 8; k++) {
        const b = (k / 8) * TAU + a;
        ray(c, around(5, b - 0.39), around(5, b + 0.39), around((k % 2 ? 11 : 24) * (i % 2 ? 0.7 : 1), b));
      }
    }
    ring(246, 252, 64, () => ochre, 0.1);
    for (let j = 0; j < 3; j++) ring(252 + j * 21, 273 + j * 21, 72, (i) => ((i + j) % 2 ? red : cream));
    this.mesh(m, surface('stone'));
    const { near, far } = table(this.site.assets);
    for (const [count, r] of [[14, 138], [20, 258]] as const) {
      for (let i = 0; i < count; i++) {
        const a = ((i + 0.5) / count) * TAU;
        const [tx, tz] = [x + Math.cos(a) * r, z + Math.sin(a) * r];
        const place = transform(tx, floor, tz, -a + Math.PI / 2, 1);
        this.put(this.nearest(tx, tz) < 60 ? near : far, place, 30);
        this.site.halo(new THREE.Vector3(0, 17, 0).applyMatrix4(place), 26, i % 2 ? '#ffd48a' : '#a8f0b8', 0.3);
      }
    }
    const { rng } = this.site;
    const mist = Array.from({ length: 40 }, () => {
      const [a, r] = [rng.range(0, TAU), R * Math.sqrt(rng.next()) * 0.92];
      return { position: new THREE.Vector3(x + Math.cos(a) * r, floor + rng.range(6, 24), z + Math.sin(a) * r), size: rng.range(26, 54) };
    });
    this.site.mist(mist, '#6f88e0', 0.24);
  }

  // ------------------------------------------------------------------------- the vault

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
        ids.push(m.vertex(p[0], p[1], p[2], v.x, v.y, v.z, (a / TAU) * 84 * 14, (up / (Math.PI / 2)) * 84 * 4, white, 0.8 + 0.4 * (j / rows)));
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < n; i++) {
        const q = j * (n + 1) + i;
        m.triangle(ids[q] as number, ids[q + 1] as number, ids[q + n + 2] as number);
        m.triangle(ids[q] as number, ids[q + n + 2] as number, ids[q + n + 1] as number);
      }
    }
    this.mesh(m, surface('cloth', heaven()));
    // Ribs of gold, and the eye of the dome with a sun around it.
    const gold = new Mesher();
    for (let i = 0; i < 8; i++) {
      const a = ((i + 0.5) / 8) * TAU;
      for (const d of [-0.012, 0.012]) gold.tube(Array.from({ length: 13 }, (_, k): Point => this.high(a + d * (1 + k * 0.12), 0.02 + (k / 12) * 1.36, 2)), 0.9, 5, GOLD[1] as Tone, { caps: false });
    }
    for (const [up, r] of [[0.95, 1.3], [1.36, 1.8]] as const) gold.tube(Array.from({ length: 72 }, (_, k): Point => this.high((k / 72) * TAU, up, 2)), r, 6, GOLD[0] as Tone, { closed: true });
    const eye: Point = [this.plan.x, this.spring + RISE - 5, this.plan.z];
    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * TAU;
      gold.crystal([eye[0] + Math.cos(a) * 26, eye[1] - 1.5, eye[2] + Math.sin(a) * 26], [Math.cos(a), -0.12, Math.sin(a)], i % 2 ? 26 : 44, 4, 4, GOLD[0] as Tone, GOLD[1] as Tone, 0, 1.4, 0.8);
    }
    this.mesh(gold, surface('gold'));
    const lantern = plain(new THREE.SphereGeometry(24, 24, 12), surface('glow'), '#ffd890');
    lantern.scale.y = 0.4;
    lantern.position.set(eye[0], eye[1] + 1, eye[2]);
    this.group.add(lantern);
    this.site.halo(new THREE.Vector3(eye[0], eye[1] - 12, eye[2]), 110, '#ffd890', 0.6);
  }

  /** The eight constellations. The bat is over the open window. */
  private paintings(): void {
    const m = new Mesher();
    const white = new THREE.Color('#ffffff');
    const stars = constellationStars();
    const [wide, low, high] = [0.7, 0.05, 0.84];
    stars.forEach((spots, k) => {
      const middle = (k / stars.length) * TAU;
      const at = (u: number, v: number, inwards: number): Point => this.high(middle + (u - 0.5) * wide, low + v * (high - low), inwards);
      const [nx, ny] = [14, 9];
      const ids: number[] = [];
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          const [u, v] = [i / nx, j / ny];
          const p = at(u, v, 3);
          this.p.set(this.plan.x - p[0], 70, this.plan.z - p[2]).normalize();
          ids.push(m.vertex(p[0], p[1], p[2], this.p.x, this.p.y, this.p.z, ((k % 2) + u) / 2, 1 - (Math.floor(k / 2) + 1 - v) / 4, white, 1.1));
        }
      }
      for (let j = 0; j < ny; j++) {
        for (let i = 0; i < nx; i++) {
          const q = j * (nx + 1) + i;
          m.triangle(ids[q] as number, ids[q + 1] as number, ids[q + nx + 2] as number);
          m.triangle(ids[q] as number, ids[q + nx + 2] as number, ids[q + nx + 1] as number);
        }
      }
      const glows = spots.map(([u, v], i): Glow => ({ position: new THREE.Vector3(...at(u, v, 7)), size: i % 2 ? 11 : 16, color: new THREE.Color('#ffdf9a').multiplyScalar(1.1), blink: 0.35 }));
      const field = glowField(glows, 0.6);
      field.visible = false;
      field.userData.own = true;
      this.glints.push(field);
      this.group.add(field);
    });
    this.mesh(m, wakeful(surface('cloth', constellations())));
  }

  // -------------------------------------------------------------------------- the middle

  /** The sphere of brass rings that hangs from the eye of the dome. */
  private armillary(): void {
    const { sphere } = this;
    // As high as she is when she comes past it.
    const y = this.plan.door.y + (this.plan.window.y - this.plan.door.y) * 0.42;
    const top = this.spring + RISE - 6;
    sphere.position.set(this.plan.x, top, this.plan.z);
    const drop = new THREE.Group();
    drop.position.y = y - top;
    sphere.add(drop);
    const ring = (r: number, wide: number, tone: Tone, marks: number): THREE.Object3D =>
      finished(
        build((bench) => {
          const gold = bench('gold');
          const n = 72;
          const p = (q: number, t: number, z: number): Point => [Math.cos(t) * q, Math.sin(t) * q, z];
          // A flat band with edges, and marks on it.
          for (let i = 0; i < n; i++) {
            const [a, b] = [(i / n) * TAU, ((i + 1) / n) * TAU];
            gold.quad([p(r, a, wide), p(r, a, -wide), p(r, b, -wide), p(r, b, wide)], tone, 0.9);
            gold.quad([p(r - 1, b, wide), p(r - 1, b, -wide), p(r - 1, a, -wide), p(r - 1, a, wide)], tone, 0.7);
            gold.quad([p(r - 1, a, wide), p(r, a, wide), p(r, b, wide), p(r - 1, b, wide)], tone, 1);
            gold.quad([p(r - 1, b, -wide), p(r, b, -wide), p(r, a, -wide), p(r - 1, a, -wide)], tone, 1);
          }
          for (const z of [-wide, wide]) gold.tube(circle(0, 0, r, n, z), 1, 6, GOLD[1] as Tone, { closed: true });
          for (let i = 0; i < marks; i++) {
            const a = (i / marks) * TAU;
            gold.crystal(p(r + 0.4, a, 0), [Math.cos(a), Math.sin(a), 0], i % 3 ? 2 : 4.6, wide * 0.4, 4, GOLD[1] as Tone, GOLD[1] as Tone, 0, 1.2, 0.8);
          }
        }),
      );
    for (const [r, wide, axis, speed, tone, marks] of [[66, 3, [0, 1, 0], 0.1, BRASS[0], 24], [59, 2.2, [1, 0.3, 0], -0.16, BRASS[1], 12], [52, 4, [0.4, 1, 0.5], 0.21, BRASS[2], 36], [43, 1.6, [0.2, 0.4, 1], -0.3, GOLD[1], 8]] as const) {
      const node = new THREE.Group();
      node.add(ring(r, wide, tone as Tone, marks));
      drop.add(node);
      this.rings.push({ node, axis: new THREE.Vector3(...axis).normalize(), speed });
    }
    // A moon goes around the world on the innermost ring.
    const moon = finished(build((bench) => bench('glow').ball(30, 0, 0, 3.4, new THREE.Color('#ffeeb8'), 14, 10)));
    (this.rings[3] as { node: THREE.Object3D }).node.add(moon);
    const globe = plain(new THREE.SphereGeometry(19, 40, 28), surface('skin', world(2)));
    globe.rotation.z = 0.4;
    drop.add(globe);
    drop.add(
      finished(
        build((bench) => {
          const gold = bench('gold');
          gold.tube([[0, 67, 0], [0, top - y, 0]], 1.4, 7, BRASS[1] as Tone, { caps: false });
          for (let q = 82; q < top - y; q += 30) gold.ball(0, q, 0, 3.4, GOLD[1] as Tone, 12, 9);
          gold.tube([[0, -67, 0], [0, 67, 0]], 0.9, 6, BRASS[2] as Tone);
          gold.lathe([0, -67, 0], [0, -1, 0], [[0, 1.4], [3, 4.6], [8, 6.8], [15, 3.2], [23, 0.001]], 16, GOLD[0] as Tone);
        }),
      ),
    );
    this.site.lamp(new THREE.Vector3(this.plan.x, y, this.plan.z), '#ffd49a', 190, 1.7, 0, 0);
    this.site.halo(new THREE.Vector3(this.plan.x, y, this.plan.z), 96, '#ffcf8a', 0.3);
    this.group.add(sphere);
  }

  /** The moon looks in through some windows of its side. */
  private light(): void {
    for (const [k, a] of [0.62, 0.9, 1.2, 1.5, -0.7].entries()) {
      const from = new THREE.Vector3().setFromMatrixPosition(this.wall(a * Math.PI, this.plan.window.y + 2, 6));
      const to = new THREE.Vector3(this.plan.x + 70 * Math.cos(k * 2), this.plan.floor + 4, this.plan.z + 70 * Math.sin(k * 2));
      const way = to.sub(from);
      const beam = lightShaft('#b8ccff', 12, 24, way.length(), 0.4);
      beam.position.copy(from);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, -1, 0), way.normalize());
      this.group.add(beam);
    }
  }

  // --------------------------------------------------------------------------- in flight

  /** The painted stars begin to shine. */
  wake(): void {
    if (WAKE.uWake.value < 0) WAKE.uWake.value = 0;
  }

  /** Shows the dome from the room before it until she is out again. */
  update(t: number, dt: number, s: number): void {
    const { door, out } = this.plan;
    this.group.visible = s > door.s - 330 && s < out + 60;
    if (!this.group.visible) return;
    this.shut.visible = s > door.s + 56;
    if (WAKE.uWake.value >= 0) WAKE.uWake.value += dt;
    this.glints.forEach((field, k) => (field.visible = WAKE.uWake.value > k * 0.42 + 0.2));
    this.sphere.rotation.set(Math.sin(t * 0.42) * 0.02, 0, Math.cos(t * 0.42) * 0.024);
    for (const { node, axis, speed } of this.rings) node.setRotationFromAxisAngle(axis, t * speed);
  }

  /** Books that circle around the sphere, some of them the other way round. */
  readonly circling: Course = (i, t, _s, at, along) => {
    const way = i % 3 ? 1 : -1;
    const a = t * 0.2 * way * (1 + (i % 4) * 0.12) + i * 2.4;
    const r = 88 + (i % 5) * 15;
    at.set(this.plan.x + Math.cos(a) * r, this.plan.floor + 66 + ((i * 37) % 120) + 7 * Math.sin(t * 0.5 + i), this.plan.z + Math.sin(a) * r);
    along.set(-Math.sin(a) * way, 0.12 * Math.cos(t * 0.5 + i), Math.cos(a) * way);
    // Not where the hero flies: there they fade away for a moment.
    const near = this.site.path.nearest(at.x, at.z, 30, this.plan.door.s, this.plan.out);
    return (2.6 + (i % 3) * 0.6) * THREE.MathUtils.smoothstep(Math.max(near.distance, Math.abs(near.y - at.y)), 20, 30);
  };

  dispose(): void {
    this.scatter.dispose();
    this.closing.dispose();
  }
}
