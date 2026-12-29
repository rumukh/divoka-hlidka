import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

import { emptyFrame } from '../../../core/path';
import type { Land } from '../../../round/land';
import { Mesher, type Point, type Tone } from '../../mesher';
import { canvas, type Pen, printed } from '../../scenes/books-print';
import { surface } from '../../surface';
import { type Add, type Bench, box, BRASS, CREAM, DARK, each, flames, hanging, mix, nth, RED, TAU } from './lodge-kit';

/**
 * The rooms of the lodge as empty boxes with everything that is firmly fixed to them: floor, panelling, wallpaper, beams, windows, doors. A
 * room is drawn in a straight space of its own (X to the right, Y up, -Z along the way) and then bent to the way.
 */

export type Side = 'left' | 'right' | 'end' | 'back';

/** An opening in a wall. `at`: way position on the side walls, place across the way on the others. */
export interface Hole {
  at: number;
  wide: number;
  low: number;
  high: number;
}
export interface Window extends Hole {
  curtain?: readonly Tone[];
  /** Panes beside each other and above each other. */
  panes?: readonly [number, number];
}

export interface WallLook {
  wood: readonly Tone[];
  /** Height of the panelling. */
  panel: number;
  /** Surface above it, and its colour. */
  paper: string;
  tint?: Tone;
  /** Distance between the pilasters. */
  bay?: number;
  pilasters?: boolean;
}

const WHITE = new THREE.Color(1, 1, 1);
const v = new THREE.Vector3();
const n = new THREE.Vector3();
const UPRIGHT = new THREE.Vector3(0, 1, 0);

type Flame = readonly [x: number, y: number, z: number, size?: number];

/** A place in a room where something is built. */
export interface Corner {
  bench: Bench;
  /** For what is a mesh already; it is joined with the rest. */
  add: Add;
  /** World position of a point of this place. */
  at(x: number, y: number, z: number): THREE.Vector3;
  /** Candles that burn here. */
  burn(places: readonly Flame[]): void;
}

export class Room {
  readonly root = new THREE.Group();
  /** What throws shadows, in a group of its own. */
  readonly solid = new THREE.Group();
  private readonly open: { parts: Map<string, Mesher>; meshes: THREE.Object3D[]; map: (p: THREE.Vector3, d?: THREE.Vector3) => void; casts: boolean }[] = [];
  private readonly candles: [number, number, number, number][] = [];
  readonly long: number;
  /** The way bends here: nothing on the walls may be long and straight. */
  private readonly bends: boolean;

  /** From one way position to another; `floor` is a real height, `half` the distance of the walls from the middle, `top` the height of the ceiling above the floor. */
  constructor(
    private readonly land: Land,
    readonly from: number,
    readonly to: number,
    readonly floor: number,
    readonly half: number,
    readonly top: number,
    /** Walls and ceiling throw shadows. */
    private readonly moonlit = false,
  ) {
    this.long = to - from;
    this.bends = Math.abs(land.path.heading(from) - land.path.heading(to)) > 0.02;
    this.root.add(this.solid);
  }

  /** From the space of a wall into that of the room: X to the right as one looks at it, Y up, +Z into the room. */
  private inward(side: Side | undefined, p: THREE.Vector3, d?: THREE.Vector3): void {
    const { half, long } = this;
    if (side === 'left') {
      p.set(-half + p.z, p.y, -p.x);
      d?.set(d.z, d.y, -d.x);
    } else if (side === 'right') {
      p.set(half - p.z, p.y, p.x);
      d?.set(-d.z, d.y, d.x);
    } else if (side === 'end') p.z -= long;
    else if (side === 'back') {
      p.set(-p.x, p.y, -p.z);
      d?.set(-d.x, d.y, -d.z);
    }
  }

  /** From the straight space of the room to the world. */
  private bent(p: THREE.Vector3, d?: THREE.Vector3): void {
    const f = this.land.path.frame(this.from - p.z, bend);
    p.set(f.px + f.rx * p.x, this.floor + p.y, f.pz + f.rz * p.x);
    d?.set(f.rx * d.x - f.tx * d.z, d.y, f.rz * d.x - f.tz * d.z);
  }

  /** A place to build something: at (x, y, z) in the space of the room or of a wall, turned by `turn`. */
  place(side?: Side, [x, y, z]: Point = [0, 0, 0], turn = 0, casts = true): Corner {
    const parts = new Map<string, Mesher>();
    const meshes: THREE.Object3D[] = [];
    const moved = x !== 0 || y !== 0 || z !== 0 || turn !== 0;
    const map = (p: THREE.Vector3, d?: THREE.Vector3): void => {
      if (moved) {
        p.applyAxisAngle(UPRIGHT, turn);
        p.set(p.x + x, p.y + y, p.z + z);
        d?.applyAxisAngle(UPRIGHT, turn);
      }
      this.inward(side, p, d);
    };
    this.open.push({ parts, meshes, casts, map });
    return {
      bench: (name) => {
        let found = parts.get(name);
        if (!found) parts.set(name, (found = new Mesher()));
        return found;
      },
      add: (...things) => void meshes.push(...things),
      at: (a, b, c) => {
        const p = new THREE.Vector3(a, b, c);
        map(p);
        this.bent(p);
        return p;
      },
      burn: (places) => {
        for (const [a, b, c, size = 1] of places) {
          map(v.set(a, b, c));
          this.candles.push([v.x, v.y, v.z, size]);
        }
      },
    };
  }

  bench(side?: Side, casts = true): Bench {
    return this.place(side, undefined, 0, casts).bench;
  }

  /** Way position as X of a side wall. */
  along(side: 'left' | 'right', s: number): number {
    return side === 'left' ? s - this.from : this.from - s;
  }

  /** Bends everything to the way and joins it. */
  finish(): THREE.Group {
    const all = [new Map<THREE.Material, THREE.BufferGeometry[]>(), new Map<THREE.Material, THREE.BufferGeometry[]>()] as const;
    const file = (g: THREE.BufferGeometry, material: THREE.Material, map: (p: THREE.Vector3, d?: THREE.Vector3) => void, casts: boolean): void => {
      this.warp(g, map);
      const list = all[casts ? 1 : 0];
      list.set(material, [...(list.get(material) ?? []), g]);
    };
    for (const { parts, meshes, map, casts } of this.open) {
      for (const [name, mesher] of parts) {
        const [surfaceName, variant = ''] = name.split('|') as [string, string?];
        if (!mesher.empty) file(mesher.geometry(), surface(surfaceName, variant), map, casts);
      }
      for (const root of meshes) {
        root.updateMatrixWorld(true);
        root.traverse((node) => {
          if (node instanceof THREE.Mesh) file((node.geometry as THREE.BufferGeometry).applyMatrix4(node.matrixWorld), node.material as THREE.Material, map, casts);
        });
      }
    }
    this.open.length = 0;
    all.forEach((list, casts) => {
      for (const [material, shapes] of list) {
        // Things drawn with light alone cannot be joined with others.
        const g = shapes.length === 1 ? (shapes[0] as THREE.BufferGeometry) : mergeGeometries(shapes);
        g.computeBoundingSphere();
        const mesh = new THREE.Mesh(g, material);
        mesh.userData.own = true;
        (casts ? this.solid : this.root).add(mesh);
      }
    });
    if (this.candles.length > 0) {
      const lit = flames(this.candles.map(([x, y, z, size]) => {
        this.bent(v.set(x, y, z));
        return [v.x, v.y, v.z, size] as const;
      }));
      this.root.add(lit);
    }
    return this.root;
  }

  private warp(g: THREE.BufferGeometry, map: (p: THREE.Vector3, d?: THREE.Vector3) => void): void {
    const position = g.getAttribute('position');
    const normal = g.getAttribute('normal');
    for (let i = 0; i < position.count; i++) {
      v.fromBufferAttribute(position, i);
      n.fromBufferAttribute(normal, i);
      map(v, n);
      this.bent(v, n);
      position.setXYZ(i, v.x, v.y, v.z);
      normal.setXYZ(i, n.x, n.y, n.z);
    }
  }

  // ----------------------------------------------------------------------------- floor and ceiling

  floorboards(name: string, tone: Tone, o: { wide?: number; high?: number; from?: number; to?: number } = {}): void {
    const { wide = this.half, high = 0, from = 0, to = this.long } = o;
    const m = this.bench(undefined, false)(name);
    // In pieces, so that it can follow a bend.
    const count = Math.max(1, Math.round((to - from) / 6));
    for (const i of each(count)) {
      const [z0, z1] = [-mix(from, to, i / count), -mix(from, to, (i + 1) / count)];
      const corner = (x: number, z: number): number => m.vertex(x, high, z, 0, 1, 0, x, z, tone);
      const [a, b, c, d] = [corner(-wide, z0), corner(wide, z0), corner(wide, z1), corner(-wide, z1)];
      m.triangle(a, b, c);
      m.triangle(a, c, d);
    }
  }

  /** A carpet along the way. */
  carpet(name: string, wide: number, from: number, to: number, x = 0, fringed = true): void {
    const bench = this.bench(undefined, false);
    const m = bench(name);
    const count = Math.max(1, Math.round((to - from) / 5));
    const w = wide / 2;
    for (const i of each(count)) {
      const [a0, a1] = [mix(from, to, i / count), mix(from, to, (i + 1) / count)];
      const corner = (dx: number, a: number, y: number, up: number, side: number): number => m.vertex(x + dx, y, -a, side, up, 0, dx + w, a, WHITE);
      const [p, q, r, s] = [corner(-w, a0, 0.07, 1, 0), corner(w, a0, 0.07, 1, 0), corner(w, a1, 0.07, 1, 0), corner(-w, a1, 0.07, 1, 0)];
      m.triangle(p, q, r);
      m.triangle(p, r, s);
    }
    if (!fringed) return;
    const gold = bench('cloth');
    for (const [a, k] of [[from, 1], [to, -1]] as const) for (const i of each(Math.round(wide / 0.24))) box(gold, x - w + (i + 0.5) * 0.24, 0.01, 0.06, -a + k * 0.25, 0.1, 0.5, CREAM[2] as Tone, 0);
  }

  /** Dark boards between heavy beams, beginning so far from the start of the room. */
  ceiling(tones: readonly Tone[] = DARK, bay = 12, beams = true, from = 0): void {
    const bench = this.bench(undefined, this.moonlit);
    const m = bench('wood');
    const { half, long: end, top } = this;
    const long = end - from;
    const count = Math.max(1, Math.round(long / bay));
    for (const i of each(count)) {
      const [z0, z1] = [-from - (i * long) / count, -from - ((i + 1) * long) / count];
      m.quad([[-half, top, z1], [half, top, z1], [half, top, z0], [-half, top, z0]], nth(tones, 2), 0.8, [i * 3.1, 0]);
      if (!beams) continue;
      const z = z1;
      box(m, 0, top - 1.3, top - 0.02, z, half * 2, 1.1, nth(tones, 0), 0.14, i);
      for (const side of [-1, 1]) m.beam([side * half, top - 6, z], [side * (half - 5), top - 1.2, z], 0.8, 0.8, nth(tones, 1), 0.1, i);
    }
    if (beams) for (const x of [-half * 0.5, 0, half * 0.5]) for (const i of each(count)) box(m, x, top - 0.8, top - 0.02, -from - ((i + 0.5) * long) / count, 0.7, long / count, nth(tones, 1), 0.1, i + x);
  }

  // ----------------------------------------------------------------------------------------- walls

  /** A whole wall with panelling below and paper above, and with holes for windows and doors. */
  wall(side: Side, look: WallLook, holes: readonly Hole[] = [], o: { from?: number; to?: number; top?: number; low?: number; casts?: boolean } = {}): void {
    const { half, long } = this;
    const flank = side === 'left' || side === 'right';
    const { top = this.top, low = 0, casts = this.moonlit } = o;
    const [a, b] = flank ? [o.from ?? 0, o.to ?? long] : [o.from ?? -half, o.to ?? half];
    const bench = this.bench(side, casts);
    // From left to right as one looks at the wall.
    const x = (at: number): number => (side === 'left' ? at : side === 'right' || side === 'back' ? -at : at);
    const [x0, x1] = [Math.min(x(a), x(b)), Math.max(x(a), x(b))];
    const cuts = holes.map((hole) => {
      const middle = x(flank ? hole.at - this.from : hole.at);
      return { x0: middle - hole.wide / 2, x1: middle + hole.wide / 2, low: hole.low, high: hole.high };
    }).sort((p, q) => p.x0 - q.x0);
    let at = x0;
    for (const cut of cuts) {
      if (cut.x0 > at + 0.05) this.panel(bench, at, cut.x0, low, top, look);
      if (cut.low > low + 0.05) this.panel(bench, cut.x0, cut.x1, low, cut.low, look, false);
      if (cut.high < top - 0.05) this.panel(bench, cut.x0, cut.x1, cut.high, top, { ...look, panel: 0 }, true, false);
      at = cut.x1;
    }
    if (x1 > at + 0.05) this.panel(bench, at, x1, low, top, look);
  }

  /** Something long on a wall: in one piece, or in short ones where the way bends. */
  private strip(m: Mesher, x0: number, x1: number, low: number, high: number, z: number, deep: number, tone: Tone, bevel: number, shift = 0): void {
    const pieces = this.bends ? Math.max(1, Math.round((x1 - x0) / 4)) : 1;
    for (const i of each(pieces)) {
      const [a, b] = [mix(x0, x1, i / pieces), mix(x0, x1, (i + 1) / pieces)];
      box(m, (a + b) / 2, low, high, z, b - a, deep, tone, pieces > 1 ? 0.02 : bevel, shift + i * 1.3);
    }
  }

  /** A piece of wall from (x0, low) to (x1, top). */
  private panel(bench: Bench, x0: number, x1: number, low: number, top: number, look: WallLook, cornice = true, pilasters = look.pilasters ?? true): void {
    const wood = bench('wood');
    const { bay = 13 } = look;
    const [dark, main, deep, light] = [0, 1, 2, 3].map((i) => nth(look.wood, i)) as [Tone, Tone, Tone, Tone];
    const wide = x1 - x0;
    const panel = low === 0 || look.panel > low ? Math.min(look.panel, top) : low;
    if (panel > low + 0.4) {
      const count = Math.max(1, Math.round(wide / 4.4));
      const w = wide / count;
      const [foot, head] = [low + 0.95, panel - 0.75];
      const plain = this.bends ? count : 1;
      for (const i of each(plain)) {
        const [a, b] = [mix(x0, x1, i / plain), mix(x0, x1, (i + 1) / plain)];
        wood.quad([[a, low, 0], [b, low, 0], [b, panel, 0], [a, panel, 0]], deep, 0.8);
      }
      this.strip(wood, x0, x1, low, foot, 0.16, 0.34, dark, 0.09, x0);
      this.strip(wood, x0, x1, head, panel, 0.12, 0.26, main, 0.07, x0 + 3);
      this.strip(wood, x0, x1, panel - 0.02, panel + 0.2, 0.24, 0.5, light, 0.08, x0 + 5);
      if (head - foot > 0.8) {
        for (const i of each(count)) {
          const middle = x0 + (i + 0.5) * w;
          box(wood, x0 + i * w, foot, head, 0.1, 0.62, 0.22, main, 0.06, i * 1.7 + x0);
          box(wood, middle, foot + 0.42, head - 0.42, 0.05, w - 1.5, 0.16, nth([main, dark, light], i * 2 + Math.round(x0)), 0.13, i * 2.3 + x0);
        }
        box(wood, x1, foot, head, 0.1, 0.62, 0.22, main, 0.06, x1);
      }
    }
    if (top > panel + 0.1) {
      const paper = bench(look.paper);
      const tint = look.tint ?? WHITE;
      const rows = Math.max(1, Math.round((top - panel) / 7));
      const columns = Math.max(1, Math.round(wide / 7));
      for (const j of each(rows)) {
        for (const i of each(columns)) {
          const [u0, u1] = [mix(x0, x1, i / columns), mix(x0, x1, (i + 1) / columns)];
          const [y0, y1] = [mix(panel, top, j / rows), mix(panel, top, (j + 1) / rows)];
          const dim = (y: number): number => 1 - 0.34 * Math.max(0, (y - panel - 4) / Math.max(6, this.top - panel));
          paper.quad([[u0, y0, 0], [u1, y0, 0], [u1, y1, 0], [u0, y1, 0]], tint, [dim(y0), dim(y0), dim(y1), dim(y1)], [u0, -y0]);
        }
      }
    }
    if (cornice && top > this.top - 0.1) {
      this.strip(wood, x0, x1, top - 1.5, top - 0.6, 0.2, 0.4, main, 0.12, x0);
      this.strip(wood, x0, x1, top - 0.7, top, 0.4, 0.8, dark, 0.18, x0 + 2);
      this.strip(bench('gold'), x0, x1, top - 1.72, top - 1.52, 0.16, 0.24, BRASS[1] as Tone, 0.05);
    }
    if (!pilasters || top - low < 8 || wide < 3) return;
    const count = Math.max(1, Math.round(wide / bay));
    for (const i of each(count + 1)) this.pilaster(bench, Math.min(x1 - 0.7, Math.max(x0 + 0.7, mix(x0, x1, i / count))), panel, top, look.wood);
  }

  private pilaster(bench: Bench, x: number, low: number, top: number, tones: readonly Tone[]): void {
    const wood = bench('wood');
    box(wood, x, 0, low + 0.2, 0.24, 1.7, 0.5, nth(tones, 0), 0.1, x);
    box(wood, x, low, top - 1.4, 0.18, 1.15, 0.4, nth(tones, 1), 0.12, x + 1);
    for (const dx of [-0.28, 0.28]) box(wood, x + dx, low + 0.9, top - 3.2, 0.36, 0.16, 0.1, nth(tones, 3), 0.04, x + dx);
    box(wood, x, low + 0.15, low + 0.7, 0.26, 1.5, 0.56, nth(tones, 3), 0.1, x);
    box(wood, x, top - 2.9, top - 2.3, 0.26, 1.5, 0.56, nth(tones, 3), 0.1, x);
    box(bench('gold'), x, top - 2.3, top - 2.12, 0.28, 1.66, 0.62, BRASS[1] as Tone, 0.05);
  }

  /** Frame, bars and curtains of a window; the pane itself is a mesh of its own, because each of them shows the night. */
  window(side: Side, hole: Window, tones: readonly Tone[], pane: THREE.Material): void {
    const bench = this.bench(side, this.moonlit);
    const wood = bench('wood');
    const middle = side === 'left' ? hole.at - this.from : side === 'right' ? this.from - hole.at : side === 'back' ? -hole.at : hole.at;
    const { wide, low, high, curtain } = hole;
    const [columns, rows] = hole.panes ?? [Math.max(2, Math.round(wide / 1.9)), Math.max(2, Math.round((high - low) / 2.3))];
    const w = wide / 2;
    const deep = -1.1;
    // The wall is thick.
    for (const s of [-1, 1]) {
      const x = middle + s * w;
      const corners: Point[] = [[x, low, s < 0 ? deep : 0], [x, low, s < 0 ? 0 : deep], [x, high, s < 0 ? 0 : deep], [x, high, s < 0 ? deep : 0]];
      wood.quad((s < 0 ? [corners[1], corners[0], corners[3], corners[2]] : [corners[1], corners[0], corners[3], corners[2]]) as [Point, Point, Point, Point], nth(tones, 0), 0.8);
      box(wood, x + s * 0.42, low - 0.5, high + 0.5, 0.2, 0.85, 0.46, nth(tones, 1), 0.1, s);
    }
    wood.quad([[middle - w, high, 0], [middle + w, high, 0], [middle + w, high, deep], [middle - w, high, deep]].reverse() as unknown as [Point, Point, Point, Point], nth(tones, 0), 0.6);
    box(wood, middle, low - 0.42, low + 0.02, 0.2, wide + 2.4, 1.6 + 0.9, nth(tones, 3), 0.1, 1);
    box(wood, middle, high - 0.02, high + 0.8, 0.22, wide + 2.2, 0.6, nth(tones, 1), 0.12, 2);
    for (const i of each(columns + 1)) box(wood, middle - w + (i / columns) * wide, low, high, deep + 0.3, i === 0 || i === columns ? 0.34 : 0.19, 0.24, nth(tones, 2), 0.04, i);
    for (const j of each(rows + 1)) box(wood, middle, low + (j / rows) * (high - low) - 0.09, low + (j / rows) * (high - low) + 0.09, deep + 0.3, wide, 0.2, nth(tones, 2), 0.03, j);
    // The pane in the space of the wall, brought to its place by hand.
    const glass = new Mesher();
    const at = [[-w, low, 0, rows], [w, low, columns, rows], [w, high, columns, 0], [-w, high, 0, 0]] as const;
    const index = at.map(([x, y, u, t]) => glass.vertex(middle + x, y, deep + 0.12, 0, 0, 1, u, t, WHITE));
    glass.triangle(index[0] as number, index[1] as number, index[2] as number);
    glass.triangle(index[0] as number, index[2] as number, index[3] as number);
    this.extra(side, glass.geometry(), pane);
    if (!curtain) return;
    const cloth = bench('cloth');
    const [rod, foot] = [high + 1.5, Math.max(0.25, low - 4.5 > 0 ? 0.25 : low - 1)];
    for (const s of [-1, 1] as const) {
      const [inner, outer] = [middle + s * (w - 0.9), middle + s * (w + 2.7)];
      hanging(cloth, Math.min(inner, outer), Math.max(inner, outer), foot, rod, 0.75, curtain[0] as Tone, { folds: 5, gather: 0.62, tied: 0.62, towards: s < 0 ? 'left' : 'right' });
      const tie = rod - (rod - foot) * 0.62;
      bench('gold').tube(each(7).map((i): Point => [middle + s * (w + 2.7 - i * 0.42), tie - 0.35 * Math.sin((i / 6) * Math.PI), 1.2 - 0.06 * i]), 0.09, 5, BRASS[1] as Tone);
    }
    hanging(cloth, middle - w - 2.9, middle + w + 2.9, rod - 1.5, rod + 0.3, 1.1, curtain[1] as Tone, { folds: Math.round(wide), deep: 0.16 });
    bench('gold').tube([[middle - w - 3.4, rod + 0.35, 0.95], [middle + w + 3.4, rod + 0.35, 0.95]], 0.13, 7, BRASS[0] as Tone);
    for (const s of [-1, 1]) bench('gold').ball(middle + s * (w + 3.5), rod + 0.35, 0.95, 0.3, BRASS[1] as Tone, 9, 7);
  }

  /** A mesh with a material of its own, drawn in the space of a wall. */
  extra(side: Side | undefined, g: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh {
    this.warp(g, (p, d) => this.inward(side, p, d));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.userData.own = true;
    this.root.add(mesh);
    return mesh;
  }

  /** The carved frame of a doorway in an end or back wall, `deep` thick. */
  doorway(side: 'end' | 'back', x: number, wide: number, high: number, tones: readonly Tone[], o: { deep?: number; crown?: boolean } = {}): void {
    const { deep = 1.4, crown = true } = o;
    const bench = this.bench(side);
    const wood = bench('wood');
    const gold = bench('gold');
    const at = side === 'back' ? -x : x;
    const w = wide / 2;
    for (const s of [-1, 1]) {
      box(wood, at + s * (w + 0.7), 0, high + 0.4, 0.3 - deep / 2, 1.5, deep + 0.9, nth(tones, 1), 0.16, s);
      box(wood, at + s * (w + 0.7), 0, 1.7, 0.4 - deep / 2, 1.8, deep + 1.1, nth(tones, 0), 0.12, s + 2);
      box(wood, at + s * (w + 0.7), high - 0.4, high + 0.7, 0.4 - deep / 2, 1.9, deep + 1.2, nth(tones, 3), 0.14, s + 4);
      box(gold, at + s * (w + 0.7), 2.4, high - 1.2, 0.8, 0.22, 0.1, BRASS[1] as Tone, 0.04);
    }
    box(wood, at, high, high + 1.5, 0.3 - deep / 2, wide + 3, deep + 0.9, nth(tones, 1), 0.18, 7);
    box(wood, at, high + 1.4, high + 2, 0.45 - deep / 2, wide + 4, deep + 1.3, nth(tones, 3), 0.18, 9);
    box(gold, at, high + 0.55, high + 0.85, 0.82, wide - 1, 0.12, BRASS[1] as Tone, 0.05);
    if (!crown) return;
    // A small pediment with a pine cone of gold.
    for (const s of [-1, 1]) wood.beam([at + s * (w * 0.8), high + 2, 0.4], [at + s * 0.8, high + 3.3, 0.4], 0.5, 0.7, nth(tones, 0), 0.1, s);
    gold.lathe([at, high + 2.1, 0.4], [0, 1, 0], [[0, 0.5], [0.3, 0.62], [0.9, 0.7], [1.5, 0.42], [1.9, 0.001]], 10, BRASS[1] as Tone, (t, a) => 1 + 0.12 * Math.sin(a * 5 + t * 14));
  }
}

// --------------------------------------------------------------------------------------- pictures

const bend = emptyFrame();

/** A face with the family moustache. */
function ancestor(pen: Pen, x: number, y: number, r: number, kind: number): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(r, r);
  const skin = nth(['#e8b48c', '#dca47c', '#f0c4a0'], kind);
  // Coat and collar.
  pen.fillStyle = nth(['#5a1f2c', '#2c4a38', '#27355f', '#6a4a22', '#4a2a52', '#7a2a22'], kind);
  pen.beginPath();
  pen.moveTo(-1.5, 2.4);
  pen.quadraticCurveTo(-1.3, 0.9, -0.42, 0.72);
  pen.lineTo(0.42, 0.72);
  pen.quadraticCurveTo(1.3, 0.9, 1.5, 2.4);
  pen.fill();
  pen.fillStyle = '#f4ead4';
  pen.beginPath();
  pen.moveTo(-0.34, 0.66);
  pen.lineTo(0, 1.3);
  pen.lineTo(0.34, 0.66);
  pen.fill();
  for (const dy of [1.5, 1.85]) {
    pen.fillStyle = '#e0ae48';
    pen.beginPath();
    pen.arc(0, dy, 0.09, 0, TAU);
    pen.fill();
  }
  pen.fillStyle = skin;
  pen.beginPath();
  pen.ellipse(0, 0, 0.56, 0.86, 0, 0, TAU);
  pen.fill();
  pen.beginPath();
  pen.ellipse(0, 0.14, 0.17, 0.36, 0, 0, TAU);
  pen.fillStyle = '#e09a78';
  pen.fill();
  for (const s of [-1, 1]) {
    pen.fillStyle = '#fff8ec';
    pen.beginPath();
    pen.ellipse(s * 0.25, -0.2, 0.12, 0.15, 0, 0, TAU);
    pen.fill();
    pen.fillStyle = '#2a1a18';
    pen.beginPath();
    pen.arc(s * 0.25 + 0.04, -0.18, 0.065, 0, TAU);
    pen.fill();
    // Brows and the moustache that everybody in this family has.
    pen.strokeStyle = '#3a221a';
    pen.lineCap = 'round';
    pen.lineWidth = 0.1;
    pen.beginPath();
    pen.moveTo(s * 0.1, -0.42);
    pen.quadraticCurveTo(s * 0.3, -0.58, s * 0.44, -0.4);
    pen.stroke();
    pen.lineWidth = 0.17;
    pen.beginPath();
    pen.moveTo(s * 0.04, 0.42);
    pen.quadraticCurveTo(s * 0.5, 0.36, s * 0.72, 0.52);
    pen.quadraticCurveTo(s * 0.98, 0.6, s * 0.94, 0.26);
    pen.stroke();
  }
  const hat = kind % 6;
  pen.fillStyle = nth(['#7a2030', '#2a2a34', '#e6dcc8', '#24345c', '#d8d2c4', '#8a8f9c'], hat);
  pen.beginPath();
  if (hat === 0) {
    // A hunter's hat with a feather.
    pen.ellipse(0, -0.62, 0.98, 0.17, -0.08, 0, TAU);
    pen.fill();
    pen.beginPath();
    pen.moveTo(-0.52, -0.66);
    pen.quadraticCurveTo(-0.4, -1.42, 0.06, -1.3);
    pen.quadraticCurveTo(0.5, -1.36, 0.52, -0.68);
    pen.fill();
    pen.strokeStyle = '#f0b040';
    pen.lineWidth = 0.14;
    pen.beginPath();
    pen.moveTo(0.42, -0.76);
    pen.quadraticCurveTo(0.9, -1.3, 0.72, -1.72);
    pen.stroke();
  } else if (hat === 1) {
    pen.ellipse(0, -0.64, 0.86, 0.13, 0, 0, TAU);
    pen.fill();
    pen.fillRect(-0.5, -1.7, 1, 1.08);
  } else if (hat === 2) {
    // A nightcap.
    pen.moveTo(-0.58, -0.5);
    pen.quadraticCurveTo(-0.4, -1.5, 0.5, -1.2);
    pen.quadraticCurveTo(1.1, -0.9, 1, -0.2);
    pen.quadraticCurveTo(0.8, -0.8, 0.58, -0.5);
    pen.fill();
    pen.beginPath();
    pen.arc(1, -0.12, 0.15, 0, TAU);
    pen.fill();
  } else if (hat === 3) {
    pen.moveTo(-1.15, -0.5);
    pen.quadraticCurveTo(0, -0.86, 1.15, -0.5);
    pen.quadraticCurveTo(0.7, -1.55, 0, -1.5);
    pen.quadraticCurveTo(-0.7, -1.55, -1.15, -0.5);
    pen.fill();
  } else if (hat === 4) {
    // A wig.
    for (const i of each(9)) {
      const a = Math.PI + (i / 8) * Math.PI;
      pen.beginPath();
      pen.arc(Math.cos(a) * 0.62, -0.26 + Math.sin(a) * 0.72 + (i === 0 || i === 8 ? 0.3 : 0), 0.29, 0, TAU);
      pen.fill();
    }
  } else {
    pen.ellipse(0, -0.5, 0.68, 0.72, 0, Math.PI, TAU);
    pen.fill();
    pen.fillRect(-0.72, -0.56, 1.44, 0.16);
    pen.fillStyle = '#c03038';
    pen.beginPath();
    pen.ellipse(0.12, -1.34, 0.2, 0.38, 0.4, 0, TAU);
    pen.fill();
  }
  pen.restore();
}

/** Six portraits on one sheet: the ancestors, all with the same moustache. */
const portraits = (): string =>
  printed(
    'portraits',
    () => {
      const [w, h] = [768, 768];
      const pen = canvas(w, h, '#2a1a14');
      for (const i of each(6)) {
        const [x, y] = [(i % 3) * 256, Math.floor(i / 3) * 384];
        const glow = pen.createRadialGradient(x + 120, y + 130, 20, x + 128, y + 190, 260);
        glow.addColorStop(0, nth(['#8a6a42', '#5e6a4a', '#6a5a6a'], i));
        glow.addColorStop(1, '#1c110e');
        pen.fillStyle = glow;
        pen.fillRect(x, y, 256, 384);
        pen.save();
        pen.beginPath();
        pen.rect(x, y, 256, 384);
        pen.clip();
        ancestor(pen, x + 128, y + 176, 76, i);
        pen.restore();
      }
      // Old varnish.
      pen.fillStyle = 'rgba(120, 70, 20, 0.16)';
      pen.fillRect(0, 0, w, h);
      return pen.canvas;
    },
    { fromTop: true, name: 'skin' },
  );

/** A portrait in a golden frame, on a wall. */
export function portrait(bench: Bench, x: number, y: number, wide: number, kind: number, tilt = 0): void {
  const tall = wide * 1.5;
  const m = bench(`skin|${portraits()}`);
  const [cos, sin] = [Math.cos(tilt), Math.sin(tilt)];
  const at = (a: number, b: number): [number, number] => [x + a * cos - b * sin, y + a * sin + b * cos];
  const [u, t] = [(kind % 3) / 3, Math.floor((kind % 6) / 3) / 2];
  const corners = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
    const [px, py] = at((a * wide) / 2, (b * tall) / 2);
    return m.vertex(px, py, 0.16, 0, 0, 1, u + ((a + 1) / 2) * (1 / 3), t + ((1 - b) / 2) * 0.5, WHITE);
  }) as [number, number, number, number];
  m.triangle(corners[0], corners[1], corners[2]);
  m.triangle(corners[0], corners[2], corners[3]);
  const gold = bench('gold');
  const [w, h] = [wide / 2 + 0.2, tall / 2 + 0.2];
  for (const [a, b, c, d] of [[-w, -h, w, -h], [w, -h, w, h], [w, h, -w, h], [-w, h, -w, -h]] as const) gold.beam([...at(a, b), 0.16] as unknown as Point, [...at(c, d), 0.16] as unknown as Point, 0.46, 0.4, BRASS[0] as Tone, 0.12);
  for (const [a, b] of [[-w, -h], [w, -h], [w, h], [-w, h]] as const) gold.ball(...at(a, b), 0.26, 0.34, BRASS[1] as Tone, 8, 6);
}

/** A banner with the sign of the house: a golden stag's head on red. */
export function banner(bench: Bench, x: number, top: number, wide: number, tall: number, tone: Tone = RED[1] as Tone, z = 0.5): void {
  const cloth = bench('cloth');
  const gold = bench('gold');
  const rows = 8;
  const bend = (y: number): number => z + 0.16 * Math.sin(y * 0.7 + x) * Math.min(1, -y / 3);
  for (const i of each(rows)) {
    const [y1, y0] = [(-i / rows) * tall, (-(i + 1) / rows) * tall];
    const tip = i === rows - 1;
    const low = (dx: number): number => y0 + (tip ? (1 - Math.abs(dx) / (wide / 2)) * wide * 0.36 : 0);
    const edge = wide * 0.07;
    for (const [a, b, color] of [[-wide / 2, -wide / 2 + edge, BRASS[1]], [-wide / 2 + edge, 0, tone], [0, wide / 2 - edge, tone], [wide / 2 - edge, wide / 2, BRASS[1]]] as const) cloth.quad([[x + a, top + low(a), bend(y0)], [x + b, top + low(b), bend(y0)], [x + b, top + y1, bend(y1)], [x + a, top + y1, bend(y1)]], color as Tone, [0.94, 0.94, 1.05, 1.05]);
  }
  // Head and antlers of gold.
  const [cx, cy, r, front] = [x, top - tall * 0.42, wide * 0.27, bend(-tall * 0.42) + 0.12];
  gold.lathe([cx, cy - r * 0.95, front], [0, 1, 0], [[0, 0.001], [0.1 * r, r * 0.22], [0.5 * r, r * 0.2], [1.1 * r, r * 0.34], [1.4 * r, r * 0.22], [1.5 * r, 0.001]], 8, BRASS[1] as Tone, () => 1);
  for (const s of [-1, 1]) {
    gold.tube([[cx + s * r * 0.15, cy + r * 0.35, front], [cx + s * r * 0.75, cy + r * 0.62, front], [cx + s * r * 0.62, cy + r * 1.4, front]], r * 0.08, 5, BRASS[1] as Tone);
    for (const [k, h] of [[0.42, 1.05], [0.95, 1.12]] as const) gold.tube([[cx + s * r * (k > 0.6 ? 0.74 : 0.5), cy + r * (k > 0.6 ? 0.76 : 0.5), front], [cx + s * r * k, cy + r * h, front]], r * 0.06, 5, BRASS[1] as Tone);
    gold.beam([cx + s * r * 0.24, cy + r * 0.3, front], [cx + s * r * 0.62, cy + r * 0.2, front], r * 0.16, 0.05, BRASS[1] as Tone, 0.01);
  }
  bench('wood').tube([[x - wide / 2 - 0.5, top + 0.08, z], [x + wide / 2 + 0.5, top + 0.08, z]], 0.13, 7, DARK[1] as Tone);
  for (const s of [-1, 1]) gold.ball(x + s * (wide / 2 + 0.55), top + 0.08, z, 0.26, BRASS[1] as Tone, 8, 6);
}

/** A floor that mirrors the light a little: polished every Saturday. `variant`: a surface that has a picture already. */
export function polished(name: string, mirror = 0.3, variant = `polished${Math.round(mirror * 100)}`): string {
  const finish = surface(name, variant).uniforms.uFinishA as THREE.IUniform<THREE.Vector4>;
  finish.value.z = mirror;
  return `${name}|${variant}`;
}
