import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Random } from '../../core/rng';
import { Builder } from '../build';
import { Mesher, type Point, tones } from '../mesher';
import { STUFF } from '../openings';
import { transform } from '../scatter';
import { surface } from '../surface';

/** What a large wooden ship is made of: the rooms in its belly and its deck. Everything follows the way of the hero. */

export interface Cabin {
  /** Half of the width at the windows, height of the floor and of the ceiling, measured from the way. */
  wide: number;
  floor: number;
  roof: number;
  /** Colours of the boards: the lower part of the walls, the upper part, floor, ceiling; and of the ribs. */
  low: readonly string[];
  high: readonly string[];
  ground: readonly string[];
  above: readonly string[];
  rib: string;
}

/** Distance between two ribs. */
export const BAY = 7.2;
/** The boards with the windows lie between these heights. */
const PANE = [0.65, 2.75] as const;
const STRETCH = 58;

const UP = new THREE.Vector3(0, 1, 0);

/** Corners of the right wall from the floor to the ceiling. */
function profile(c: Cabin): (readonly [x: number, y: number])[] {
  const { wide: w, floor: f, roof: r } = c;
  return [
    [w - 2.6, f], [w - 1.3, f + 1.3], [w - 0.5, f + 2.7], [w - 0.1, f + 4.1], [w, (f + 4.1 + PANE[0]) / 2], [w, PANE[0]],
    [w, PANE[1]], [w - 0.15, 4], [w - 0.9, 5.4], [w - 2.1, 6.6], [w - 3.9, r - 0.5],
  ];
}

export class Hold {
  readonly group = new THREE.Group();
  /** Places of the windows: on the way, on the left or right. */
  readonly windows: { s: number; side: number; x: number }[] = [];

  constructor(
    private readonly path: FlightPath,
    readonly from: number,
    readonly to: number,
    private readonly cabin: (s: number) => Cabin,
    rng: Random,
    /** Where one room ends and the next begins. */
    doors: readonly number[],
    shadow?: { casters: Set<THREE.Mesh> },
  ) {
    for (let start = from; start < to - 0.5; start += STRETCH - (STRETCH % BAY)) {
      const wood = new Builder();
      const end = Math.min(to, start + STRETCH - (STRETCH % BAY));
      for (let s = start; s < end - 0.5; s += BAY) this.bay(wood, s, Math.min(to, s + BAY), rng);
      for (const door of doors) if (door >= start && door < end) this.bulkhead(wood, door, rng);
      const mesh = wood.mesh(surface('wood'));
      this.group.add(mesh);
      shadow?.casters.add(mesh);
    }
  }

  private spot(s: number, x: number, y: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return p;
  }

  private bay(wood: Builder, a: number, b: number, rng: Random): void {
    const [one, two] = [this.cabin(a), this.cabin(b)];
    const [near, far] = [profile(one), profile(two)];
    const n = b - a;
    const index = Math.round((a - this.from) / BAY);
    const paint = (list: readonly string[]): THREE.Color => new THREE.Color(rng.pick(list)).multiplyScalar(rng.range(0.86, 1.1));
    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < near.length; i++) {
        const [p0, p1, q0, q1] = [near[i], near[i + 1], far[i], far[i + 1]] as [readonly [number, number], readonly [number, number], readonly [number, number], readonly [number, number]];
        const tall = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
        const color = paint(i < 5 ? one.low : one.high);
        const board = (s0: number, s1: number, low = 0, high = 1): void => {
          const at = (s: number, t: number): THREE.Vector3 => {
            const k = (s - a) / n;
            const x = THREE.MathUtils.lerp(p0[0] + (p1[0] - p0[0]) * t, q0[0] + (q1[0] - q0[0]) * t, k);
            const y = THREE.MathUtils.lerp(p0[1] + (p1[1] - p0[1]) * t, q0[1] + (q1[1] - q0[1]) * t, k);
            return this.spot(s, side * x, y);
          };
          const corners: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] = side > 0 ? [at(s0, low), at(s1, low), at(s1, high), at(s0, high)] : [at(s1, low), at(s0, low), at(s0, high), at(s1, high)];
          wood.quad(corners, color, [tall * (high - low), s1 - s0], [0.82, 0.82, 1, 1], [rng.range(0, 5), rng.range(0, 5)]);
        };
        // Every second bay has a window in one of its walls.
        if (i === 5 && n > 5 && (index + (side > 0 ? 1 : 0)) % 2 === 0) {
          const middle = (a + b) / 2;
          board(a, middle - 1.05);
          board(middle + 1.05, b);
          this.windows.push({ s: middle, side, x: one.wide });
        } else board(a, b);
      }
      // The ceiling is slightly bent.
      const [edge, last] = [(near[near.length - 1] as readonly [number, number])[0], (far[far.length - 1] as readonly [number, number])[0]];
      for (let i = 0; i < 4; i++) {
        const at = (s: number, t: number): THREE.Vector3 => this.spot(s, side * THREE.MathUtils.lerp(edge, last, (s - a) / n) * (1 - t), one.roof - 0.5 * (1 - t) ** 2);
        const [t0, t1] = [i / 4, (i + 1) / 4];
        wood.quad(side > 0 ? [at(a, t0), at(b, t0), at(b, t1), at(a, t1)] : [at(b, t0), at(a, t0), at(a, t1), at(b, t1)], paint(one.above), [edge / 4, n], [0.8, 0.8, 0.8, 0.8], [rng.range(0, 5), 0]);
      }
    }
    const reach = one.wide - 2.6;
    const boards = Math.round((reach * 2) / 2.1);
    for (let i = 0; i < boards; i++) {
      const [x0, x1] = [-reach + (i * reach * 2) / boards, -reach + ((i + 1) * reach * 2) / boards];
      wood.quad([this.spot(a, x0, one.floor), this.spot(a, x1, one.floor), this.spot(b, x1, two.floor), this.spot(b, x0, two.floor)], paint(one.ground), [x1 - x0, n], [1, 1, 1, 1], [rng.range(0, 5), rng.range(0, 5)]);
    }
    // Ribs, with a beam below the ceiling.
    const beam = (from: THREE.Vector3, to: THREE.Vector3, thick: number, bevel = 0): void => {
      const m = new THREE.Matrix4().compose(from.clone().add(to).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, to.clone().sub(from).normalize()), new THREE.Vector3(1, 1, 1));
      wood.box(thick, from.distanceTo(to) + thick * 0.4, thick, m, new THREE.Color(one.rib).multiplyScalar(rng.range(0.9, 1.08)), bevel);
    };
    const inside = near.map(([x, y]) => [x - 0.28, y] as const);
    const joints = [0, 2, 3, 5, 6, 8, 10];
    for (const side of [-1, 1]) {
      for (let i = 0; i + 1 < joints.length; i++) {
        const [p, q] = [inside[joints[i] as number], inside[joints[i + 1] as number]] as [readonly [number, number], readonly [number, number]];
        beam(this.spot(a, side * p[0], p[1]), this.spot(a, side * q[0], q[1]), 0.66);
      }
    }
    const [x, y] = inside[inside.length - 1] as readonly [number, number];
    beam(this.spot(a, -x, y), this.spot(a, x, y), 0.8, 0.1);
  }

  /** A wall of boards with a wide opening between two rooms. */
  private bulkhead(wood: Builder, s: number, rng: Random): void {
    const c = this.cabin(s);
    const f = this.path.frame(s);
    const corners = profile(c);
    const [gate, lintel] = [f.width + 1.5, f.height + 1.3];
    /** Lowest and highest place of the ship at a distance from the middle. */
    const span = (x: number): readonly [number, number] => {
      let [low, high] = [c.floor, c.roof];
      for (let i = 0; i + 1 < corners.length; i++) {
        const [[x0, y0], [x1, y1]] = [corners[i], corners[i + 1]] as [readonly [number, number], readonly [number, number]];
        if (Math.min(x0, x1) > x || Math.max(x0, x1) < x || x0 === x1) continue;
        const y = y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
        if (x1 > x0) low = Math.max(low, y);
        else high = Math.min(high, y);
      }
      return [low, high];
    };
    const wide = 1.35;
    for (let x = -Math.floor(c.wide / wide) * wide; x < c.wide - 0.3; x += wide) {
      const [low, high] = span(Math.min(c.wide, Math.max(Math.abs(x), Math.abs(x + wide))));
      const from = Math.min(Math.abs(x), Math.abs(x + wide)) < gate - 0.2 ? lintel : low;
      if (high - from < 0.2) continue;
      const color = new THREE.Color(rng.pick(c.high)).multiplyScalar(rng.range(0.75, 0.95));
      const shift: [number, number] = [rng.range(0, 5), rng.range(0, 5)];
      for (const back of [-0.12, 0.12]) {
        const [a, b] = back < 0 ? [x + 0.03, x + wide - 0.03] : [x + wide - 0.03, x + 0.03];
        wood.quad([this.spot(s + back, a, from), this.spot(s + back, b, from), this.spot(s + back, b, high), this.spot(s + back, a, high)], color, [wide, high - from], [0.8, 0.8, 1, 1], shift);
      }
    }
    const frame = new THREE.Color(c.rib).multiplyScalar(1.25);
    const heading = -this.path.heading(s);
    for (const side of [-1, 1]) {
      const p = this.spot(s, side * gate, (c.floor + lintel) / 2);
      wood.box(1, lintel - c.floor, 1.1, transform(p.x, p.y, p.z, heading, 1), frame, 0.12);
    }
    const p = this.spot(s, 0, lintel);
    wood.box(gate * 2 + 1.6, 1, 1.2, transform(p.x, p.y, p.z, heading, 1), frame, 0.12);
  }
}

const COPPER = tones('#b8623a', '#e09050', '#ffd08a');

/** Pipes along the walls with rings of brass. `line`: place and thickness. */
export function pipes(path: FlightPath, from: number, to: number, lines: readonly (readonly [x: number, y: number, r: number])[]): THREE.Group {
  const group = new THREE.Group();
  for (let start = from; start < to - 1; start += 60) {
    const m = new Mesher();
    const end = Math.min(to, start + 60);
    const at = (s: number, x: number, y: number): Point => {
      const p = { x: 0, y: 0, z: 0 };
      path.point(s, x, y, p);
      return [p.x, p.y, p.z];
    };
    for (const [x, y, r] of lines) {
      const n = Math.max(1, Math.ceil((end - start) / 10));
      m.tube(Array.from({ length: n + 1 }, (_, i) => at(start + ((end - start) * i) / n, x, y)), r, 8, COPPER[1] as THREE.Color, { caps: false });
      for (let s = start + 3; s < end; s += 14.4) m.tube([at(s, x, y), at(s + 0.5, x, y)], r * 1.35, 8, COPPER[2] as THREE.Color);
    }
    const mesh = new THREE.Mesh(m.geometry(), STUFF.gold());
    mesh.userData.own = true;
    group.add(mesh);
  }
  return group;
}

const STRIPES = tones('#d02a48', '#ffd9a4', '#8a2444');
const HEMP = new THREE.Color('#e8cb9c');

/** The deck of a ship that is so long that one flies over it for a quarter of a minute, between its two rows of balloons. */
export class Deck {
  readonly group = new THREE.Group();

  constructor(
    private readonly path: FlightPath,
    readonly from: number,
    readonly to: number,
    readonly floor: number,
    rng: Random,
    shadow?: { casters: Set<THREE.Mesh> },
  ) {
    const planks = ['#c89a6a', '#b88a5e', '#d8aa78', '#c09468'];
    for (let start = from; start < to - 1; start += 60) {
      const wood = new Builder();
      const end = Math.min(to, start + 60);
      for (let a = start; a < end - 0.5; a += 10) {
        const b = Math.min(end, a + 10);
        for (let i = -9; i < 9; i++) {
          const [w0, w1] = [this.half(a) / 9, this.half(b) / 9];
          const color = new THREE.Color(rng.pick(planks)).multiplyScalar(rng.range(0.84, 1.06));
          wood.quad([this.spot(a, i * w0, this.low(a)), this.spot(a, (i + 0.97) * w0, this.low(a)), this.spot(b, (i + 0.97) * w1, this.low(b)), this.spot(b, i * w1, this.low(b))], color, [w0, b - a], [1, 1, 1, 1], [rng.range(0, 5), rng.range(0, 5)]);
        }
        // Striped sides, down to the keel.
        const hull = [[1, 0.9], [1.06, -1.2], [1.02, -3.6], [0.86, -6.4], [0.52, -9], [0, -10.6]] as const;
        for (const side of [-1, 1]) {
          for (let i = 0; i + 1 < hull.length; i++) {
            const [[x0, y0], [x1, y1]] = [hull[i], hull[i + 1]] as [readonly [number, number], readonly [number, number]];
            const at = (s: number, x: number, y: number): THREE.Vector3 => this.spot(s, side * x * this.half(s), this.low(s) + y);
            const corners: [THREE.Vector3, THREE.Vector3, THREE.Vector3, THREE.Vector3] = side > 0 ? [at(b, x1, y1), at(a, x1, y1), at(a, x0, y0), at(b, x0, y0)] : [at(a, x1, y1), at(b, x1, y1), at(b, x0, y0), at(a, x0, y0)];
            wood.quad(corners, STRIPES[i % 2 ? 1 : 0] as THREE.Color, [b - a, y0 - y1], [0.7, 0.7, 1, 1], [rng.range(0, 5), 0]);
          }
          this.rail(wood, a, b, side);
        }
      }
      const mesh = wood.mesh(surface('wood'));
      this.group.add(mesh);
      shadow?.casters.add(mesh);
    }
    this.bags();
  }

  private spot(s: number, x: number, y: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return p;
  }

  /** Height of the deck: at the bow it lies deeper, so that its rail is below the way. */
  low(s: number): number {
    return this.floor - 5 * Math.max(0, 1 - (s - this.from) / 70) ** 2;
  }

  /** Half of the width: pointed in front, blunt at the stern. */
  half(s: number): number {
    const bow = Math.min(1, (s - this.from) / 110);
    const stern = Math.min(1, (this.to - s) / 60);
    return Math.max(0.4, 20 * Math.sqrt(1 - (1 - bow) ** 2.4) * (0.72 + 0.28 * Math.sqrt(1 - (1 - stern) ** 2)));
  }

  private rail(wood: Builder, a: number, b: number, side: number): void {
    const bar = (p: THREE.Vector3, q: THREE.Vector3, thick: number, color: THREE.Color, bevel: number): void => {
      const m = new THREE.Matrix4().compose(p.clone().add(q).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, q.clone().sub(p).normalize()), new THREE.Vector3(1, 1, 1));
      wood.box(thick, p.distanceTo(q), thick, m, color, bevel);
    };
    const at = (s: number, y: number): THREE.Vector3 => this.spot(s, side * this.half(s), this.low(s) + y);
    bar(at(a, 3), at(b, 3), 0.5, STRIPES[0] as THREE.Color, 0.1);
    bar(at(a, 1.9), at(b, 1.9), 0.2, HEMP, 0);
    for (const s of [a, (a + b) / 2]) bar(at(s, 0), at(s, 3.3), 0.42, STRIPES[1] as THREE.Color, 0);
  }

  /** The balloons that carry it, three on each side, and the ropes to the rail. */
  private bags(): void {
    const long = (this.to - this.from - 90) / 3;
    for (const side of [-1, 1]) {
      for (let k = 0; k < 3; k++) {
        const cloth = new Mesher();
        const gold = new Mesher();
        const [s0, s1] = [this.from + 50 + k * long, this.from + 44 + (k + 1) * long];
        const [p, q] = [this.spot(s0, side * 39, 13), this.spot(s1, side * 39, 13)];
        const axis = q.clone().sub(p);
        const tall = axis.length();
        axis.normalize();
        const radius = (t: number): number => 11 * Math.max(0.03, 1 - Math.abs(t * 2 - 1) ** 3.2) ** 0.62;
        const n = 22;
        cloth.lathe([p.x, p.y, p.z], [axis.x, axis.y, axis.z], Array.from({ length: n + 1 }, (_, i): [number, number] => [(tall * i) / n, radius(i / n)]), 24, (_t, i) => STRIPES[i % 2 ? 1 : 0] as THREE.Color);
        const right = new THREE.Vector3().crossVectors(axis, UP).normalize();
        const up = new THREE.Vector3().crossVectors(right, axis);
        for (let i = 1; i < 8; i++) {
          const t = i / 8;
          const r = radius(t) + 0.12;
          const middle = p.clone().addScaledVector(axis, tall * t);
          const ring = Array.from({ length: 24 }, (_, j): Point => {
            const a = (j / 24) * Math.PI * 2;
            return [middle.x + (right.x * Math.cos(a) + up.x * Math.sin(a)) * r, middle.y + (right.y * Math.cos(a) + up.y * Math.sin(a)) * r, middle.z + (right.z * Math.cos(a) + up.z * Math.sin(a)) * r];
          });
          gold.tube(ring, 0.2, 5, HEMP, { closed: true });
          const s = s0 + (s1 - s0) * t;
          const [a, b] = [this.spot(s, side * this.half(s), this.floor + 3), middle.clone().addScaledVector(up, -r * 0.8).addScaledVector(right, -side * r * 0.55)];
          gold.tube([[a.x, a.y, a.z], [b.x, b.y, b.z]], 0.13, 4, HEMP, { caps: false });
        }
        for (const [m, material] of [[cloth, STUFF.canvas()], [gold, STUFF.gold()]] as const) {
          const mesh = new THREE.Mesh(m.geometry(), material);
          mesh.userData.own = true;
          this.group.add(mesh);
        }
      }
    }
  }
}

/** Striped tail fins around the back of a ship: `at` is its middle, they stand on an ellipse. */
export function fins(at: THREE.Matrix4, wide: number, high: number): THREE.Mesh {
  const m = new Mesher();
  for (const [dx, dy, r] of [[1, 0, wide], [-1, 0, wide], [0, 1, high], [0, -1, high]] as const) {
    const n = 5;
    const point = (along: number, across: number, z: number): Point => {
      const reach = r * 0.86 + along * 15;
      const a = across * (7.5 - along * 2.6);
      return [dx * reach + dy * a * 0, dy * reach, z + a + along * 7];
    };
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [i / n, (i + 1) / n];
      const tone = STRIPES[i % 2 ? 1 : 0] as THREE.Color;
      for (const side of [-1, 1]) {
        const o = (p: Point): Point => [p[0] + (dx ? 0 : side * 0.35), p[1] + (dy ? 0 : side * 0.35), p[2]];
        const quad: [Point, Point, Point, Point] = [o(point(t0, -1, 0)), o(point(t0, 1, 0)), o(point(t1, 1, 0)), o(point(t1, -1, 0))];
        m.quad((side > 0) === (dx + dy > 0) === (dx !== 0) ? quad : [quad[3], quad[2], quad[1], quad[0]], tone);
      }
    }
  }
  const mesh = new THREE.Mesh(m.geometry(), STUFF.canvas());
  mesh.applyMatrix4(at);
  mesh.userData.own = true;
  return mesh;
}
