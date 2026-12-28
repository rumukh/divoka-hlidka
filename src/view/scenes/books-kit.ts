import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import type { Mesher, Point, Tone } from '../mesher';
import { tones } from '../mesher';
import { surface } from '../surface';
import { bookSurface, PART } from './books-backs';
import { BRASS } from './clock-kit';
import { block, circle, forge, GOLD } from './town-kit';

/**
 * Parts of the bookcases: rows of books, the shelves they stand on, columns, cornices and galleries.
 * Everything is measured by one compartment of a shelf, so that it can be put together like bricks.
 * Books look to +Z.
 */

const TAU = Math.PI * 2;
export const WALNUT = tones('#80543a', '#946648', '#66412f', '#a87850');
/** One compartment of a shelf. Books stand at y = 0, the edge of the shelf lies at z = 0. */
export const CELL = { wide: 13, tall: 11, deep: 7.6 } as const;

// ------------------------------------------------------------------------------ the books

interface Volume {
  x: number;
  y: number;
  wide: number;
  tall: number;
  /** Where its back is, and how far it reaches behind it. */
  front: number;
  deep: number;
  lean: number;
  id: number;
}

/** Collects books into one geometry; see `bookSurface` for what stands in the colours. */
class Binder {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly index: number[] = [];

  /** Corners counter-clockwise. */
  face(p: readonly Point[], n: readonly Point[], uv: readonly (readonly [number, number])[], light: readonly number[], id: number, part: number): void {
    const first = this.position.length / 3;
    p.forEach((q, i) => {
      this.position.push(...q);
      this.normal.push(...(n[i % n.length] as Point));
      this.uv.push(...(uv[i] as readonly [number, number]));
      this.color.push(light[i % light.length] as number, id / 32, part);
    });
    for (let i = 1; i < p.length - 1; i++) this.index.push(first, first + i, first + i + 1);
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/** Light in a compartment: dark under the shelf above and in the corner below. */
const dim = (y: number): number => (0.6 + 0.4 * THREE.MathUtils.smoothstep(y, -0.2, 2.6)) * (1 - 0.42 * THREE.MathUtils.smoothstep(y, 6.6, 10.4));

function bind(binder: Binder, v: Volume, fine: boolean, shine: (y: number) => number = dim): void {
  const [c, s] = [Math.cos(v.lean), Math.sin(v.lean)];
  const at = (x: number, y: number, z: number): Point => [v.x + x * c - y * s, v.y + x * s + y * c, v.front + z];
  const turned = (x: number, y: number, z: number): Point => [x * c - y * s, x * s + y * c, z];
  const { wide: w, tall: h, deep: d } = v;
  const back = w > 2.35 ? PART.thick : PART.slim;
  const light = (x: number, y: number): number => shine(at(x, y, 0)[1]) * (1 + v.front * 0.12);
  // The rounded back.
  const cuts = fine ? [0, 0.16, 0.5, 0.84, 1] : [0, 1];
  const bulge = (u: number): number => (fine ? Math.min(0.5, w * 0.22) * Math.sqrt(Math.max(0, 1 - (u * 2 - 1) ** 2 * 0.98)) - 0.06 : 0.2);
  for (let i = 0; i < cuts.length - 1; i++) {
    const [u0, u1] = [cuts[i] as number, cuts[i + 1] as number];
    const n = (u: number): Point => turned((u * 2 - 1) * (fine ? 0.82 : 0), 0, fine ? Math.sqrt(1 - ((u * 2 - 1) * 0.82) ** 2) : 1);
    binder.face(
      [at(u0 * w, 0, bulge(u0)), at(u1 * w, 0, bulge(u1)), at(u1 * w, h, bulge(u1)), at(u0 * w, h, bulge(u0))],
      [n(u0), n(u1), n(u1), n(u0)],
      [[u0, 0], [u1, 0], [u1, 1], [u0, 1]],
      [light(u0 * w, 0), light(u1 * w, 0), light(u1 * w, h), light(u0 * w, h)],
      v.id,
      back,
    );
  }
  const shade = [light(0, h) * 0.95, light(0, h) * 0.95, light(0, h) * 0.6, light(0, h) * 0.6];
  binder.face([at(0, h, 0.1), at(w, h, 0.1), at(w, h, -d), at(0, h, -d)], [turned(0, 1, 0)], [[0, 0], [w, 0], [w, d], [0, d]], shade, v.id, fine ? PART.cover : PART.paper);
  if (!fine && v.lean === 0) return;
  // The paper lies a little deeper than the covers; from above that is a stripe.
  if (fine) {
    const e = Math.min(0.24, w * 0.14);
    binder.face([at(e, h + 0.02, -0.34), at(w - e, h + 0.02, -0.34), at(w - e, h + 0.02, -d), at(e, h + 0.02, -d)], [turned(0, 1, 0)], [[0, 0], [w, 0], [w, d], [0, d]], shade, v.id, PART.paper);
  }
  binder.face([at(0, 0, -d), at(0, 0, 0), at(0, h, 0), at(0, h, -d)], [turned(-1, 0, 0)], [[0, 0], [d, 0], [d, h], [0, h]], [0.3, light(0, 0) * 0.8, light(0, h) * 0.9, 0.36], v.id, PART.cover);
  binder.face([at(w, 0, 0), at(w, 0, -d), at(w, h, -d), at(w, h, 0)], [turned(1, 0, 0)], [[0, 0], [d, 0], [d, h], [0, h]], [light(w, 0) * 0.7, 0.28, 0.34, light(w, h) * 0.8], v.id, PART.cover);
}

interface Row {
  volumes: Volume[];
  /** Free places between the books, for small things. */
  gaps: { x: number; wide: number }[];
}

/** Fills a compartment: volumes of one work side by side, single books, some that lean, some in a pile. */
function shelfful(rng: Random, style: 'mixed' | 'works' | 'sparse'): Row {
  const row: Row = { volumes: [], gaps: [] };
  const end = CELL.wide / 2 - 0.7;
  let x = -end;
  let id = 0;
  const put = (wide: number, tall: number, more: Partial<Volume> = {}): void => {
    row.volumes.push({ x, y: 0, wide, tall, front: -rng.range(0.7, 1.5), deep: 5.4, lean: 0, id, ...more });
  };
  while (x < end - 1.1 && id < 31) {
    const room = end - x;
    const roll = rng.next() * (style === 'works' ? 0.4 : style === 'sparse' ? 1.9 : 1);
    if (roll < 0.42) {
      // The volumes of one work.
      const wide = rng.range(1.35, style === 'works' ? 3.9 : 2.9);
      const tall = rng.range(7.2, 9.7);
      const front = -rng.range(0.8, 1.2);
      for (let n = Math.min(rng.int(3, 6), Math.floor(room / wide)); n > 0; n--) {
        put(wide, tall, { front: front - rng.range(0, 0.14) });
        x += wide + 0.05;
      }
      if (room < wide) x = end;
    } else if (roll < 0.76) {
      for (let n = rng.int(1, 3); n > 0 && end - x > 1; n--) {
        const wide = Math.min(end - x, rng.range(1.1, 3.7));
        put(wide, rng.range(5.6, 9.6));
        x += wide + rng.range(0.03, 0.12);
        id++;
      }
    } else if (roll < 0.88 && room > 4.4) {
      // One leans against its neighbours.
      const lean = rng.range(0.16, 0.34);
      const tall = rng.range(6.6, 8.6);
      const wide = rng.range(1.2, 2.4);
      x += tall * Math.sin(lean);
      put(wide, tall, { lean });
      x += wide * Math.cos(lean) + rng.range(0.4, 1.4);
    } else if (roll < 1.05 && room > 9.2) {
      // A pile of books, their backs to the front.
      const from = x;
      let y = 0;
      for (let n = rng.int(2, 4); n > 0; n--) {
        const long = rng.range(6.4, 8.6);
        const thick = rng.range(1.1, 2.3);
        y += thick;
        row.volumes.push({ x: from + rng.range(0, 0.7), y, wide: thick, tall: long, front: -rng.range(0.7, 1.6), deep: 5, lean: -Math.PI / 2, id });
        id++;
      }
      x = from + 9.4;
    } else {
      const wide = Math.min(room, rng.range(2.8, 4.6));
      row.gaps.push({ x: x + wide / 2, wide });
      x += wide;
    }
    id++;
  }
  return row;
}

const ROWS: Readonly<Record<string, { count: number; style: Parameters<typeof shelfful>[1] }>> = { mixed: { count: 14, style: 'mixed' }, works: { count: 5, style: 'works' }, sparse: { count: 4, style: 'sparse' } };
export type RowStyle = 'mixed' | 'works' | 'sparse';
/** Free places in the rows, by the name of the model. */
const free = new Map<string, readonly { x: number; wide: number }[]>();

/** Rows of books in this style: full models and light ones for far away. */
export function rowsOf(assets: Assets, style: RowStyle): { near: string; far: string; gaps: readonly { x: number; wide: number }[] }[] {
  const { count, style: how } = ROWS[style] as { count: number; style: RowStyle };
  return Array.from({ length: count }, (_, k) => {
    const near = `row_${style}_${k}`;
    if (!assets.has(near)) {
      const row = shelfful(new Random(near), how);
      for (const fine of [true, false]) {
        const binder = new Binder();
        for (const volume of row.volumes) bind(binder, volume, fine);
        const plain = new THREE.MeshBasicMaterial();
        plain.name = 'cloth';
        const geometry = binder.geometry();
        geometry.userData.shared = true;
        assets.register(fine ? near : `${near}_far`, new THREE.Group().add(new THREE.Mesh(geometry, plain)));
      }
      free.set(near, row.gaps);
    }
    return { near, far: `${near}_far`, gaps: free.get(near) ?? [] };
  });
}

/** Books that do not stand on a shelf of the scenery: their own mesh, in full light. */
function loose(volumes: readonly Volume[]): THREE.Mesh {
  const binder = new Binder();
  for (const volume of volumes) bind(binder, volume, true, () => 1);
  const mesh = new THREE.Mesh(binder.geometry(), surface('cloth', bookSurface()));
  mesh.userData.own = true;
  return mesh;
}

/** A tower of books from `low` up to `high`, about 2 `r` wide, their backs to the player. */
export function pileOf(seed: number, r: number, low: number, high: number): THREE.Mesh {
  const rng = new Random(`pile${seed}`);
  const volumes: Volume[] = [];
  let y = high;
  let id = rng.int(0, 9);
  while (y > low) {
    const thick = rng.range(1.25, 2.5);
    const long = r * rng.range(1.78, 2.06);
    volumes.push({ x: -long / 2 + rng.range(-0.14, 0.14) * r, y, wide: thick, tall: long, front: r * rng.range(0.74, 0.96), deep: r * 1.8, lean: -Math.PI / 2 + rng.range(-0.02, 0.02), id: id++ % 32 });
    y -= thick;
  }
  return loose(volumes);
}

/** A row of small books on a board from x0 to x1, only where `free` allows it. */
export function smallShelf(rng: Random, x0: number, x1: number, y: number, tall: number, free: (x: number, y: number) => boolean): THREE.Mesh | null {
  const volumes: Volume[] = [];
  for (let x = x0 + 0.4, id = rng.int(0, 20); x < x1 - 1; id++) {
    const wide = rng.range(0.8, 1.9);
    const high = tall * rng.range(0.66, 0.96);
    if ([0, wide / 2, wide].every((dx) => [0, high / 2, high].every((dy) => free(x + dx, y + dy))) && rng.chance(0.93)) volumes.push({ x, y, wide, tall: high, front: 0.72 - rng.range(0, 0.4), deep: 1.3, lean: 0, id: id % 32 });
    x += wide + 0.04;
  }
  return volumes.length > 0 ? loose(volumes) : null;
}

// ------------------------------------------------------------------------------ the shelves

/** The shelf under a row, its sides and its back. */
export const shelf = (assets: Assets): { near: string; far: string } => ({
  near: forge(assets, 'shelf', (bench) => {
    const wood = bench('wood');
    const w = CELL.wide / 2;
    block(wood, 0, -0.95, -CELL.deep / 2, CELL.wide, 0.95, CELL.deep, WALNUT[0] as Tone, 0.12);
    // A rounded edge that catches the light.
    wood.tube([[-w, -0.5, 0.02], [w, -0.5, 0.02]], 0.34, 7, WALNUT[3] as Tone, { caps: false });
    wood.quad([[-w, 0, -7.3], [w, 0, -7.3], [w, 10.1, -7.3], [-w, 10.1, -7.3]], WALNUT[2] as Tone, [0.42, 0.42, 0.22, 0.22]);
    for (const side of [-1, 1]) {
      block(wood, side * (w - 0.28), 0, -CELL.deep / 2 - 0.1, 0.56, 10.05, CELL.deep - 0.2, WALNUT[1] as Tone, 0.08, side * 3);
    }
    const gold = bench('gold');
    block(gold, 0, -0.82, 0.32, 2.7, 0.62, 0.16, BRASS[1] as Tone, 0.05);
  }),
  far: forge(assets, 'shelf_far', (bench) => {
    const wood = bench('wood');
    const w = CELL.wide / 2;
    wood.quad([[-w, -0.95, 0.1], [w, -0.95, 0.1], [w, 0, 0.1], [-w, 0, 0.1]], WALNUT[3] as Tone, 0.95);
    wood.quad([[-w, 0, 0.1], [w, 0, 0.1], [w, 0, -7.3], [-w, 0, -7.3]], WALNUT[0] as Tone, [0.9, 0.9, 0.4, 0.4]);
    wood.quad([[-w, -0.95, -7.3], [w, -0.95, -7.3], [w, -0.95, 0.1], [-w, -0.95, 0.1]], WALNUT[0] as Tone, 0.5);
    wood.quad([[-w, 0, -7.3], [w, 0, -7.3], [w, 10.1, -7.3], [-w, 10.1, -7.3]], WALNUT[2] as Tone, [0.42, 0.42, 0.22, 0.22]);
    for (const side of [-1, 1]) wood.quad([[side * (w - 0.28) - 0.28, 0, 0], [side * (w - 0.28) + 0.28, 0, 0], [side * (w - 0.28) + 0.28, 10.1, 0], [side * (w - 0.28) - 0.28, 10.1, 0]], WALNUT[1] as Tone, 0.9);
  }),
});

/** The end of a bookcase, one compartment high: a raised panel in a frame. It looks to +Z. */
export const panel = (assets: Assets): string =>
  forge(assets, 'shelf_end', (bench) => {
    const wood = bench('wood');
    const [w, h] = [CELL.deep / 2, CELL.tall];
    wood.quad([[-w, 0, -0.5], [w, 0, -0.5], [w, h, -0.5], [-w, h, -0.5]], WALNUT[2] as Tone, 0.7);
    for (const side of [-1, 1]) block(wood, side * (w - 0.65), 0, -0.2, 1.3, h, 0.7, WALNUT[0] as Tone, 0.12, side);
    for (const y of [0, h - 1.2]) block(wood, 0, y, -0.2, CELL.deep - 2.5, 1.2, 0.7, WALNUT[1] as Tone, 0.12, y);
    const [a, b] = [w - 1.7, w - 2.7];
    const [y0, y1, y2, y3] = [1.6, 2.6, h - 2.6, h - 1.6];
    const inner: Point[] = [[-b, y1, 0.16], [b, y1, 0.16], [b, y2, 0.16], [-b, y2, 0.16]];
    const outer: Point[] = [[-a, y0, -0.44], [a, y0, -0.44], [a, y3, -0.44], [-a, y3, -0.44]];
    wood.quad(inner as [Point, Point, Point, Point], WALNUT[3] as Tone, [0.85, 0.85, 1.05, 1.05]);
    for (let i = 0; i < 4; i++) {
      const k = (i + 1) % 4;
      wood.quad([outer[i] as Point, outer[k] as Point, inner[k] as Point, inner[i] as Point], WALNUT[1] as Tone, [0.7, 0.85, 1.2, 0.95][i] as number);
    }
    const gold = bench('gold');
    gold.tube(outer.map(([x, y]): Point => [x * 1.03, y, -0.34]), 0.09, 4, GOLD[0] as Tone, { closed: true });
  });

/** A twisted column, as the masters of the baroque loved them, one compartment high. */
export const column = (assets: Assets): { near: string; far: string } => ({
  near: forge(assets, 'shelf_column', (bench) => {
    const line = Array.from({ length: 15 }, (_, i): Point => [0, (i / 14) * CELL.tall, 0]);
    bench('wood').tube(line, 0.78, 9, WALNUT[1] as Tone, { caps: false, bump: (t, a) => 1 + 0.24 * Math.cos(2 * a - t * TAU * 2) });
    const gold = bench('gold');
    // The gold lies in the groove.
    gold.tube(Array.from({ length: 17 }, (_, i): Point => { const a = (i / 16) * TAU + Math.PI / 2; return [Math.sin(a) * 0.66, (i / 16) * CELL.tall, Math.cos(a) * 0.66]; }), 0.12, 3, GOLD[1] as Tone, { caps: false });
    for (const y of [0.05, CELL.tall - 0.5]) gold.lathe([0, y, 0], [0, 1, 0], [[0, 0.7], [0.06, 1.1], [0.38, 1.1], [0.44, 0.7]], 9, BRASS[1] as Tone);
  }),
  far: forge(assets, 'shelf_column_far', (bench) => {
    bench('wood').tube([[0, 0, 0], [0, CELL.tall, 0]], 0.86, 4, WALNUT[1] as Tone, { caps: false });
    bench('gold').tube([[0, 0, 0], [0, 0.6, 0]], 1.1, 4, BRASS[1] as Tone, { caps: false });
  }),
});

/** A flat pilaster between two bookcases of a wall, one compartment high. */
export const pilaster = (assets: Assets): string =>
  forge(assets, 'shelf_pilaster', (bench) => {
    const wood = bench('wood');
    block(wood, 0, 0, 0, 2.3, CELL.tall, 1.1, WALNUT[1] as Tone, 0.12);
    for (const x of [-0.55, 0.05, 0.65]) wood.quad([[x - 0.17, 0.9, 0.57], [x + 0.17, 0.9, 0.57], [x + 0.17, CELL.tall - 1.3, 0.57], [x - 0.17, CELL.tall - 1.3, 0.57]], WALNUT[2] as Tone, 0.55);
    block(bench('gold'), 0, CELL.tall - 0.9, 0.06, 2.7, 0.7, 1.5, GOLD[0] as Tone, 0.14);
  });

/**
 * A moulding around three sides of a bookcase: `profile` holds [how far it stands out, height] from the bottom to
 * the top. `wide` is the width of the case, whose front lies at z = 0.
 */
function moulding(m: Mesher, wide: number, deep: number, profile: readonly (readonly [number, number])[], tone: Tone, top = true): void {
  const w = wide / 2;
  profile.slice(1).forEach(([o1, y1], i) => {
    const [o0, y0] = profile[i] as readonly [number, number];
    const light = o1 > o0 ? 0.74 : 1.08;
    m.quad([[-w - o0, y0, o0], [w + o0, y0, o0], [w + o1, y1, o1], [-w - o1, y1, o1]], tone, light);
    m.quad([[w + o0, y0, o0], [w + o0, y0, -deep], [w + o1, y1, -deep], [w + o1, y1, o1]], tone, light * 0.92);
    m.quad([[-w - o0, y0, -deep], [-w - o0, y0, o0], [-w - o1, y1, o1], [-w - o1, y1, -deep]], tone, light * 0.92);
  });
  if (!top) return;
  const [o, y] = profile.at(-1) as readonly [number, number];
  m.quad([[-w - o, y, o], [w + o, y, o], [w + o, y, -deep], [-w - o, y, -deep]], tone, 0.9);
}

/** The crown of a bookcase that is `cells` compartments wide, with teeth and a golden shell in the middle. */
export const cornice = (assets: Assets, cells: number): string =>
  forge(assets, `shelf_cornice_${cells}`, (bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    const wide = cells * CELL.wide + 2;
    moulding(wood, wide, CELL.deep, [[0.2, -0.4], [0.2, 0.9], [0.5, 1], [0.5, 1.7], [1.5, 2.5], [2.1, 3.2], [2.1, 3.8], [1.7, 4]], WALNUT[0] as Tone);
    const n = Math.round(wide / 1.3);
    for (let i = 0; i < n; i++) block(wood, -wide / 2 + (i + 0.5) * (wide / n), 1, 0.75, 0.66, 0.72, 0.7, WALNUT[3] as Tone, 0.06, i);
    gold.tube([[-wide / 2 - 0.3, 0.86, -CELL.deep], [-wide / 2 - 0.3, 0.86, 0.3], [wide / 2 + 0.3, 0.86, 0.3], [wide / 2 + 0.3, 0.86, -CELL.deep]], 0.16, 5, GOLD[1] as Tone, { caps: false });
    // The shell.
    for (let i = 0; i < 7; i++) {
      const a = ((i - 3) / 3) * 1.15;
      gold.tube([[Math.sin(a) * 0.5, 3.4 + Math.cos(a) * 0.3, 2.1], [Math.sin(a) * 2.1, 3.5 + Math.cos(a) * 2.3, 1.9]], (t) => 0.18 + 0.4 * t, 6, GOLD[i % 2 ? 0 : 1] as Tone);
    }
    for (const side of [-1, 1]) {
      const curl = Array.from({ length: 16 }, (_, i): Point => {
        const a = (i / 15) * TAU * 1.2;
        const r = 1.15 * (1 - i / 19);
        return [side * (3.1 + Math.cos(a) * r), 4.4 + Math.sin(a) * r, 1.7];
      });
      gold.tube(curl, 0.24, 5, GOLD[0] as Tone);
    }
  });

/** A narrow moulding between two storeys of shelves. */
export const ledge = (assets: Assets, cells: number): string =>
  forge(assets, `shelf_ledge_${cells}`, (bench) => {
    const wide = cells * CELL.wide + 2;
    moulding(bench('wood'), wide, CELL.deep, [[0.1, -1.5], [0.5, -1.3], [0.9, -0.7], [1.2, -0.5], [1.2, 0.02]], WALNUT[3] as Tone);
    bench('gold').tube([[-wide / 2 - 0.86, -0.95, -CELL.deep], [-wide / 2 - 0.86, -0.95, 0.86], [wide / 2 + 0.86, -0.95, 0.86], [wide / 2 + 0.86, -0.95, -CELL.deep]], 0.14, 4, GOLD[0] as Tone, { caps: false });
  });

/** The foot of a bookcase: a cupboard with two doors, `tall` high. */
export const plinth = (assets: Assets, cells: number, tall: number): string =>
  forge(assets, `shelf_plinth_${cells}_${tall}`, (bench) => {
    const wood = bench('wood');
    const wide = cells * CELL.wide + 2;
    block(wood, 0, -tall, -CELL.deep / 2 + 0.4, wide, tall - 1, CELL.deep + 0.8, WALNUT[0] as Tone, 0.2);
    moulding(wood, wide, CELL.deep, [[0.7, -tall], [1.1, -tall + 0.2], [1.1, -tall + 2], [0.6, -tall + 2.4]], WALNUT[2] as Tone);
    for (let i = 0; i < cells * 2; i++) {
      const x = -wide / 2 + (i + 0.5) * (wide / (cells * 2));
      block(wood, x, -tall + 3.4, 1, wide / (cells * 2) - 1.4, tall - 6, 0.5, WALNUT[3] as Tone, 0.4, i);
      bench('gold').ball(x + (i % 2 ? -1 : 1) * 2, -tall / 2, 1.3, 0.36, BRASS[1] as Tone, 8, 6);
    }
  });

/** A turned baluster from `y` upwards. */
function baluster(m: Mesher, x: number, y: number, z: number, tall: number, sides: number, tone: Tone): void {
  const shape = [[0, 0.62], [0.07, 0.62], [0.1, 0.36], [0.28, 0.74], [0.42, 0.64], [0.68, 0.27], [0.79, 0.46], [0.84, 0.3], [1, 0.54]] as const;
  m.lathe([x, y, z], [0, 1, 0], shape.map(([t, r]) => [t * tall, r * 1.1] as const), sides, tone);
}

/**
 * A gallery along the way, one compartment long: planks on carved brackets and a balustrade at the outer edge.
 * It looks to +Z, its wall is behind it at z = -deep.
 */
export const gallery = (assets: Assets, deep = 5): { near: string; far: string } => {
  const w = CELL.wide / 2;
  const tall = 7.4;
  return {
    near: forge(assets, `gallery_${deep}`, (bench) => {
      const wood = bench('wood');
      const gold = bench('gold');
      block(wood, 0, -1, -deep / 2, CELL.wide, 1, deep, WALNUT[0] as Tone, 0.14);
      wood.tube([[-w, -0.5, 0.1], [w, -0.5, 0.1]], 0.62, 8, WALNUT[3] as Tone, { caps: false });
      gold.tube([[-w, -1.2, 0.12], [w, -1.2, 0.12]], 0.15, 4, GOLD[1] as Tone, { caps: false });
      for (let i = 0; i < 6; i++) baluster(wood, -w + (i + 0.5) * (CELL.wide / 6), 0, -0.7, tall, 6, WALNUT[1] as Tone);
      wood.beam([-w, tall + 0.4, -0.7], [w, tall + 0.4, -0.7], 0.9, 1.5, WALNUT[3] as Tone, 0.24);
      wood.beam([-w, 0.2, -0.7], [w, 0.2, -0.7], 0.5, 1.2, WALNUT[0] as Tone, 0.1);
      // The scroll that carries it.
      for (const x of [-w + 0.2]) {
        const curve = Array.from({ length: 12 }, (_, i): Point => {
          const t = i / 11;
          return [x, -1.2 - Math.sin(t * 1.5) * 4.6, -0.6 - t * (deep - 0.9)];
        });
        wood.tube(curve, (t) => 0.7 + 0.4 * Math.sin(t * 3.1), 6, WALNUT[1] as Tone);
        gold.ball(x, -1.8, -0.4, 0.85, GOLD[1] as Tone, 9, 7);
        block(wood, x, 0, -0.7, 1.5, tall + 1.4, 1.7, WALNUT[0] as Tone, 0.16);
        gold.ball(x, tall + 2.2, -0.7, 0.86, BRASS[1] as Tone, 9, 7);
      }
    }),
    far: forge(assets, `gallery_${deep}_far`, (bench) => {
      const wood = bench('wood');
      const gold = bench('gold');
      wood.quad([[-w, -1, 0.5], [w, -1, 0.5], [w, 0, 0.5], [-w, 0, 0.5]], WALNUT[3] as Tone, 1);
      wood.quad([[-w, -1, -deep], [w, -1, -deep], [w, -1, 0.5], [-w, -1, 0.5]], WALNUT[0] as Tone, [0.4, 0.4, 0.7, 0.7]);
      wood.quad([[-w, 0, 0.5], [w, 0, 0.5], [w, 0, -deep], [-w, 0, -deep]], WALNUT[0] as Tone, 0.8);
      for (let i = 0; i < 6; i++) wood.tube([[-w + (i + 0.5) * (CELL.wide / 6), 0, -0.7], [-w + (i + 0.5) * (CELL.wide / 6), tall, -0.7]], 0.5, 3, WALNUT[1] as Tone, { caps: false });
      wood.tube([[-w, tall + 0.4, -0.7], [w, tall + 0.4, -0.7]], 0.62, 4, WALNUT[3] as Tone, { caps: false });
      block(wood, -w + 0.2, 0, -0.7, 1.5, tall + 1.4, 1.7, WALNUT[0] as Tone, 0.1);
      gold.ball(-w + 0.2, tall + 2.2, -0.7, 0.86, BRASS[1] as Tone, 5, 4);
      wood.tube([[-w + 0.2, -1.2, -0.6], [-w + 0.2, -5.8, -deep]], 0.9, 4, WALNUT[1] as Tone, { caps: false });
    }),
  };
};

/** A rail of brass along the shelves, on which ladders roll. One compartment long. */
export const rail = (assets: Assets): string =>
  forge(assets, 'shelf_rail', (bench) => {
    const metal = bench('metal');
    const w = CELL.wide / 2;
    metal.tube([[-w, 0, 1.3], [w, 0, 1.3]], 0.34, 7, BRASS[1] as Tone, { caps: false });
    metal.beam([0, 0, 1.2], [0, 0, 0], 0.4, 0.5, BRASS[0] as Tone, 0.08);
    metal.lathe([0, 0, 0], [0, 0, 1], [[0, 0.8], [0.2, 0.7], [0.21, 0.001]], 8, BRASS[2] as Tone);
    metal.tube(circle(0, 0, 0.52, 10, 1.3), 0.16, 4, BRASS[2] as Tone, { closed: true });
  });

