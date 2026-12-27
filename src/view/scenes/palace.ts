import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Random } from '../../core/rng';
import { Builder } from '../build';
import { STUFF } from '../openings';
import { transform } from '../scatter';
import { surface } from '../surface';

/** What the palace of the Countess is made of: halls with high windows, gardens and terraces, and roofs. All of it follows the way. */

const UP = new THREE.Vector3(0, 1, 0);

type Casters = { casters: Set<THREE.Mesh> } | undefined;

/** Polished stone. */
function marble(): THREE.ShaderMaterial {
  const material = surface('skin', 'marble');
  (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.set(80, 0.8, 0.34, 0);
  return material;
}

/** Collects walls of several materials along a part of the way. */
class Masonry {
  readonly plaster = new Builder();
  readonly wood = new Builder();
  readonly floor = new Builder();
  readonly gold = new Builder();
  readonly cloth = new Builder();
  readonly tiles = new Builder();
  readonly grass = new Builder();
  readonly rock = new Builder();
  readonly pane = new Builder();

  constructor(readonly path: FlightPath) {}

  spot(s: number, x: number, y: number): THREE.Vector3 {
    const p = new THREE.Vector3();
    this.path.point(s, x, y, p);
    return p;
  }

  /** A box across the way. */
  block(to: Builder, s: number, x: number, y: number, size: readonly [across: number, high: number, along: number], color: THREE.ColorRepresentation, bevel = 0): void {
    const p = this.spot(s, x, y);
    to.box(size[0], size[1], size[2], transform(p.x, p.y, p.z, -this.path.heading(s), 1), color, bevel);
  }

  /** A bar from one place to another. */
  bar(to: Builder, a: THREE.Vector3, b: THREE.Vector3, thick: number, color: THREE.ColorRepresentation, bevel = 0): void {
    const m = new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), new THREE.Quaternion().setFromUnitVectors(UP, b.clone().sub(a).normalize()), new THREE.Vector3(1, 1, 1));
    to.box(thick, a.distanceTo(b), thick, m, color, bevel);
  }

  finish(group: THREE.Group, shadow: Casters): void {
    for (const [builder, material, casts] of [
      [this.plaster, 'plaster', true], [this.wood, 'wood', true], [this.gold, 'gold', false], [this.cloth, 'cloth', false], [this.tiles, 'roof', true], [this.pane, 'window', false], [this.floor, '', false], [this.grass, 'ground', false], [this.rock, 'rock', false],
    ] as const) {
      if (builder.empty) continue;
      const mesh = builder.mesh(material === '' ? marble() : material === 'rock' ? STUFF.rock(false) : surface(material));
      group.add(mesh);
      if (casts) shadow?.casters.add(mesh);
    }
  }
}

// ------------------------------------------------------------------------------------- halls

export interface HallStyle {
  /** Free space beside and above the corridor, and how far the floor is below it. */
  beside: number;
  above: number;
  below: number;
  /** Stripes of the wallpaper, the panels below, the pillars, and the curtains. */
  paper: readonly [string, string];
  panel: string;
  white: string;
  curtain: string;
  /** Two colours of the floor; wood or polished stone. */
  floor: readonly [string, string];
  parquet: boolean;
  ceiling: readonly [string, string];
}

export const HALL_BAY = 9;
const STRETCH = 6;

export class Hall {
  readonly group = new THREE.Group();
  /** Half of the width, heights of the floor and of the cornice. */
  readonly wide: number;
  readonly floor: number;
  readonly cornice: number;
  /** Middles of the walls between two windows, where something can stand or hang. */
  readonly niches: { s: number; side: number }[] = [];
  readonly windows: { s: number; side: number }[] = [];

  constructor(
    path: FlightPath,
    readonly from: number,
    readonly to: number,
    private readonly style: HallStyle,
    rng: Random,
    shadow?: Casters,
  ) {
    let [w, h] = [0, 0];
    for (let s = from; s <= to; s += 10) {
      const f = path.frame(s);
      w = Math.max(w, f.width);
      h = Math.max(h, f.height);
    }
    this.wide = w + style.beside;
    this.floor = -h - style.below;
    this.cornice = h + style.above;
    const bays = Math.max(1, Math.round((to - from) / HALL_BAY));
    const long = (to - from) / bays;
    for (let k = 0; k < bays; k += STRETCH) {
      const m = new Masonry(path);
      for (let i = k; i < Math.min(bays, k + STRETCH); i++) this.bay(m, from + i * long, from + (i + 1) * long, i, rng);
      if (k === 0) this.front(m, w, h);
      if (k + STRETCH >= bays) this.end(m, w, h);
      m.finish(this.group, shadow);
    }
  }

  private bay(m: Masonry, a: number, b: number, index: number, rng: Random): void {
    const { style, wide: W, floor: F, cornice: C } = this;
    const middle = (a + b) / 2;
    const dado = F + 2.3;
    const [low, high] = [F + 3.2, C - 1.6];
    const half = 1.75;
    for (const side of [-1, 1]) {
      const window = (index + (side > 0 ? 1 : 0)) % 2 === 0;
      if (window) this.windows.push({ s: middle, side });
      else this.niches.push({ s: middle, side });
      /** A piece of wall; `out`: seen from outside. */
      const piece = (to: Builder, s0: number, s1: number, y0: number, y1: number, color: THREE.ColorRepresentation, x = W, out = false, shade: [number, number, number, number] = [0.86, 0.86, 1, 1]): void => {
        const [p, q] = side > 0 !== out ? [s1, s0] : [s0, s1];
        to.quad([m.spot(p, side * x, y0), m.spot(q, side * x, y0), m.spot(q, side * x, y1), m.spot(p, side * x, y1)], color, [s1 - s0, y1 - y0], shade, [s0, y0]);
      };
      piece(m.wood, a, b, F, dado, style.panel);
      for (const x of [a + (b - a) * 0.27, a + (b - a) * 0.73]) m.bar(m.gold, m.spot(x - 1.5, side * (W - 0.05), F + 1.95), m.spot(x + 1.5, side * (W - 0.05), F + 1.95), 0.12, '#c89440');
      // Wallpaper in stripes, and the same wall from outside.
      const stripes = 8;
      for (const [x, out] of [[W, false], [W + 1.1, true]] as const) {
        for (let i = 0; i < stripes; i++) {
          const [s0, s1] = [a + ((b - a) * i) / stripes, a + ((b - a) * (i + 1)) / stripes];
          const color = out ? '#c89a98' : (style.paper[i % 2] as string);
          const inside = window && s1 > middle - half + 0.01 && s0 < middle + half - 0.01;
          if (!inside) piece(m.plaster, s0, s1, out ? F - 12 : dado, C, color, x, out);
          else {
            piece(m.plaster, s0, s1, out ? F - 12 : dado, low, color, x, out);
            piece(m.plaster, s0, s1, high, C, color, x, out);
          }
        }
      }
      m.bar(m.gold, m.spot(a, side * (W - 0.1), dado), m.spot(b, side * (W - 0.1), dado), 0.26, '#e0a848');
      if (window) this.window(m, middle, side, half, low, high);
      // Pillars with golden heads.
      m.block(m.plaster, a, side * (W - 0.25), (F + C) / 2, [0.9, C - F, 1.3], style.white, 0.1);
      m.block(m.gold, a, side * (W - 0.35), C - 1.1, [1.2, 0.5, 1.7], '#ffd078', 0.08);
      m.block(m.gold, a, side * (W - 0.35), C - 0.3, [1.4, 0.34, 1.9], '#e0a848', 0.06);
      m.block(m.gold, a, side * (W - 0.3), F + 0.35, [1.2, 0.7, 1.6], '#b87c34', 0.06);
      // Cornice and the rounded edge of the ceiling.
      m.bar(m.plaster, m.spot(a, side * (W - 0.3), C + 0.1), m.spot(b, side * (W - 0.3), C + 0.1), 0.8, style.white, 0.12);
      const curve = [[W, C], [W - 0.5, C + 1.5], [W - 1.7, C + 2.7], [W - 3.6, C + 3.3]] as const;
      for (let i = 0; i + 1 < curve.length; i++) {
        const [[x0, y0], [x1, y1]] = [curve[i], curve[i + 1]] as [readonly [number, number], readonly [number, number]];
        const [p, q] = side > 0 ? [b, a] : [a, b];
        m.plaster.quad([m.spot(p, side * x0, y0), m.spot(q, side * x0, y0), m.spot(q, side * x1, y1), m.spot(p, side * x1, y1)], style.white, [b - a, 1.6], [0.8, 0.8, 0.95, 0.95], [a, i * 1.6]);
      }
      // Outside: the slope of the roof.
      const top = [m.spot(a, 0, C + 12), m.spot(b, 0, C + 12)] as const;
      const foot = [m.spot(a, side * (W + 2.6), C + 1.4), m.spot(b, side * (W + 2.6), C + 1.4)] as const;
      m.tiles.quad(side > 0 ? [foot[0], foot[1], top[1], top[0]] : [foot[1], foot[0], top[0], top[1]], '#b83a5c', [b - a, W * 1.2], [0.8, 0.8, 1, 1], [a, 0]);
    }
    // Ceiling: painted fields between golden beams.
    const edge = W - 3.6;
    const fields = 4;
    for (let i = 0; i < fields; i++) {
      const [x0, x1] = [-edge + (2 * edge * i) / fields, -edge + (2 * edge * (i + 1)) / fields];
      m.plaster.quad([m.spot(a, x1, C + 3.3), m.spot(a, x0, C + 3.3), m.spot(b, x0, C + 3.3), m.spot(b, x1, C + 3.3)], style.ceiling[(i + index) % 2] as string, [x1 - x0, b - a], [0.9, 0.9, 0.9, 0.9], [x0, a]);
      m.bar(m.gold, m.spot(a, x0, C + 3.2), m.spot(b, x0, C + 3.2), 0.2, '#d8a044');
    }
    m.bar(m.gold, m.spot(a, -edge, C + 3.15), m.spot(a, edge, C + 3.15), 0.3, '#e0a848');
    // Floor.
    if (style.parquet) {
      const boards = 14;
      for (let i = 0; i < boards; i++) {
        const [x0, x1] = [-W + (2 * W * i) / boards, -W + (2 * W * (i + 1)) / boards];
        const color = new THREE.Color(style.floor[(i + index) % 2]).multiplyScalar(rng.range(0.92, 1.08));
        // Herringbone: the boards lean one way, then the other.
        const lean = (i + index) % 2 ? 1.6 : -1.6;
        m.wood.quad([m.spot(a, x0, F), m.spot(a, x1, F), m.spot(b, x1, F), m.spot(b, x0, F)], color, [x1 - x0, b - a], [1, 0.94, 1, 0.94], [rng.range(0, 5) + lean, rng.range(0, 5)]);
      }
    } else {
      const size = (b - a) / 3;
      const count = Math.round((2 * W) / size);
      const across = (2 * W) / count;
      for (let j = 0; j < 3; j++) {
        for (let i = 0; i < count; i++) {
          const [x0, x1, s0, s1] = [-W + i * across, -W + (i + 1) * across, a + j * size, a + (j + 1) * size];
          m.floor.quad([m.spot(s0, x0, F), m.spot(s0, x1, F), m.spot(s1, x1, F), m.spot(s1, x0, F)], new THREE.Color(style.floor[(i + j + index * 3) % 2]).multiplyScalar(rng.range(0.93, 1.05)), [across, size]);
        }
      }
    }
  }

  private window(m: Masonry, s: number, side: number, half: number, low: number, high: number): void {
    const { wide: W, style } = this;
    const x = side * (W + 0.5);
    const gold = '#e8b050';
    for (const ds of [-half, half]) m.block(m.plaster, s + ds, x, (low + high) / 2, [1.3, high - low, 0.34], style.white);
    for (const y of [low, high]) m.block(m.plaster, s, x, y, [1.5, 0.4, half * 2 + 0.5], style.white);
    for (const ds of [-half + 0.1, 0, half - 0.1]) m.bar(m.gold, m.spot(s + ds, x, low), m.spot(s + ds, x, high), ds === 0 ? 0.14 : 0.2, gold);
    for (let i = 1; i < 4; i++) m.bar(m.gold, m.spot(s - half, x, low + ((high - low) * i) / 4), m.spot(s + half, x, low + ((high - low) * i) / 4), 0.12, gold);
    m.bar(m.gold, m.spot(s - half - 1.2, side * (W - 0.5), high + 0.7), m.spot(s + half + 1.2, side * (W - 0.5), high + 0.7), 0.22, gold);
    // Curtains, held back by a cord.
    const red = new THREE.Color(style.curtain);
    const rows = [[1, 1.5], [0.72, 1.35], [0.42, 0.62], [0.2, 1.0], [0, 1.15]] as const;
    const folds = 6;
    for (const end of [-1, 1]) {
      const at = (row: number, i: number): THREE.Vector3 => {
        const [t, spread] = rows[row] as readonly [number, number];
        return m.spot(s + end * (half + 0.95 - (spread * i) / folds), side * (W - 0.42 - (i % 2 ? 0.34 : 0)), low - 0.7 + (high + 1.3 - low) * t);
      };
      for (let r = 0; r + 1 < rows.length; r++) {
        for (let i = 0; i < folds; i++) m.cloth.quad([at(r + 1, i), at(r + 1, i + 1), at(r, i + 1), at(r, i)], red, [0.3, 2], i % 2 ? [0.62, 1, 1, 0.62] : [1, 0.62, 0.62, 1]);
      }
      m.block(m.gold, s + end * (half + 0.68), side * (W - 0.6), low - 0.7 + (high + 1.3 - low) * 0.42, [0.5, 0.34, 0.8], '#ffd078', 0.05);
    }
  }

  /** A wall across the way with a wide gate, seen by the one who comes. */
  private gate(m: Masonry, s: number, w: number, h: number, wide: number, top: number, low: number, colors: readonly string[]): void {
    const { floor: F } = this;
    const [g, lintel] = [w + 1.9, h + 2];
    const step = 2.2;
    const n = Math.round((2 * wide) / step);
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-wide + (2 * wide * i) / n, -wide + (2 * wide * (i + 1)) / n];
      const near = Math.min(Math.abs(x0), Math.abs(x1));
      const y0 = near < g ? lintel : low;
      m.plaster.quad([m.spot(s, x0, y0), m.spot(s, x1, y0), m.spot(s, x1, top), m.spot(s, x0, top)], colors[i % colors.length] as string, [x1 - x0, top - y0], [0.82, 0.82, 1, 1], [x0, y0]);
    }
    for (const side of [-1, 1]) {
      m.block(m.plaster, s, side * (g + 0.5), (F + lintel) / 2, [1.5, lintel - F, 1.6], '#fff2e4', 0.14);
      m.block(m.gold, s - 0.3, side * (g + 0.5), lintel - 1.6, [1.9, 0.6, 2], '#ffd078', 0.1);
      m.block(m.gold, s - 0.3, side * (g + 0.5), F + 0.5, [1.9, 1, 2], '#c88a3a', 0.1);
      // The wings of the door stand open.
      m.block(m.wood, s + 1.6, side * (g - 0.1), (F + lintel) / 2, [0.3, lintel - F - 0.6, 3], '#8a2444', 0.08);
      for (let k = 0; k < 3; k++) m.block(m.gold, s + 1.6, side * (g - 0.3), F + 2.4 + k * ((lintel - F - 2) / 3), [0.12, (lintel - F) / 4.4, 2.1], '#c89440');
    }
    m.block(m.plaster, s, 0, lintel + 0.5, [2 * g + 3.4, 1.3, 1.8], '#fff2e4', 0.16);
    m.block(m.gold, s - 0.2, 0, lintel + 1.4, [2 * g + 4.4, 0.45, 2.2], '#e8b050', 0.08);
  }

  private front(m: Masonry, w: number, h: number): void {
    const { wide: W, floor: F, cornice: C } = this;
    const s = this.from;
    const X = W + 9;
    const top = C + 6;
    this.gate(m, s, w, h, X, top, F - 14, ['#dcb4ac', '#e6c4ba']);
    // Corner pillars, a cornice with teeth, and a gable with a round window.
    for (const x of [-X, -W + 1, W - 1, X]) {
      m.block(m.plaster, s - 0.5, x, (F - 14 + top) / 2, [2, top - F + 14, 1.6], '#fff2e4', 0.2);
      m.block(m.gold, s - 0.8, x, top - 1.2, [2.6, 0.8, 2.4], '#ffd078', 0.12);
    }
    m.block(m.plaster, s - 0.6, 0, top + 0.4, [2 * X + 3, 1.2, 2.6], '#fff2e4', 0.2);
    m.block(m.gold, s - 0.8, 0, top + 1.2, [2 * X + 4, 0.4, 3], '#e8b050', 0.08);
    for (let x = -X + 1.5; x < X; x += 3.3) m.block(m.plaster, s - 0.4, x, top + 2.2, [1.7, 1.7, 1.6], '#e6c4ba', 0.14);
    const steps = 9;
    for (let i = 0; i < steps; i++) {
      const [y0, y1] = [top + 1.4 + i * 1.3, top + 1.4 + (i + 1) * 1.3];
      const [x0, x1] = [W * 0.82 * (1 - i / steps), W * 0.82 * (1 - (i + 1) / steps)];
      m.plaster.quad([m.spot(s - 0.9, -x0, y0), m.spot(s - 0.9, x0, y0), m.spot(s - 0.9, x1, y1), m.spot(s - 0.9, -x1, y1)], i % 2 ? '#e6c4ba' : '#dcb4ac', [2 * x0, 1.3], [1, 1, 1, 1], [0, y0]);
    }
    for (const side of [-1, 1]) m.bar(m.gold, m.spot(s - 1.1, side * W * 0.86, top + 1.2), m.spot(s - 1.1, 0, top + 13.6), 0.7, '#e8b050', 0.1);
    this.rose(m, s - 1.1, 0, top + 5.4, 2.7);
    for (const x of [-X + 4.4, X - 4.4]) {
      for (const y of [F + 5, F + 14]) this.lit(m, s - 0.15, x, y, 1.5, 3);
    }
  }

  private lit(m: Masonry, s: number, x: number, y: number, half: number, tall: number): void {
    m.pane.quad([m.spot(s, x - half, y - tall), m.spot(s, x + half, y - tall), m.spot(s, x + half, y + tall), m.spot(s, x - half, y + tall)], '#ffb860', [half * 2, tall * 2], [0.75, 0.75, 1.15, 1.15]);
    for (const dx of [-half, 0, half]) m.bar(m.gold, m.spot(s - 0.1, x + dx, y - tall), m.spot(s - 0.1, x + dx, y + tall), dx ? 0.3 : 0.16, '#e8b050');
    for (const dy of [-tall, 0, tall]) m.bar(m.gold, m.spot(s - 0.1, x - half, y + dy), m.spot(s - 0.1, x + half, y + dy), dy ? 0.34 : 0.16, '#e8b050');
  }

  /** A round window with golden petals. */
  private rose(m: Masonry, s: number, x: number, y: number, r: number): void {
    const n = 12;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const rim = (t: number, k: number): THREE.Vector3 => m.spot(s, x + Math.cos(t) * r * k, y + Math.sin(t) * r * k);
      m.pane.quad([rim(a, 0.12), rim(a, 1), rim(b, 1), rim(b, 0.12)], ['#ffb050', '#ff7a90', '#ffd890'][i % 3] as string, [1, 1]);
      m.bar(m.gold, rim(a, 0.1).add(m.spot(s - 0.12, 0, 0).sub(m.spot(s, 0, 0))), rim(a, 1).add(m.spot(s - 0.12, 0, 0).sub(m.spot(s, 0, 0))), 0.16, '#ffd078');
      m.bar(m.gold, rim(a, 1.05), rim(b, 1.05), 0.42, '#e8b050');
    }
  }

  /** The wall at the far end, as it looks from inside. */
  private end(m: Masonry, w: number, h: number): void {
    this.gate(m, this.to, w, h, this.wide, this.cornice + 3.4, this.floor, this.style.paper);
    this.rose(m, this.to - 0.2, 0, h + 5.4, 1.7);
  }
}

// ----------------------------------------------------------------------- gardens and terraces

export type Ground = 'lawn' | 'court';

/** Flat ground on a rock that floats: grass with a paved way, or polished stone; with a balustrade around it. */
export class Grounds {
  readonly group = new THREE.Group();

  constructor(
    path: FlightPath,
    readonly from: number,
    readonly to: number,
    private readonly kind: (s: number) => Ground,
    /** Half of the width, and the height of the ground, measured from the way. */
    readonly half: (s: number) => number,
    readonly low: (s: number) => number,
    rng: Random,
    shadow?: Casters,
  ) {
    const step = 5;
    for (let start = from; start < to - 0.5; start += 60) {
      const m = new Masonry(path);
      const stop = Math.min(to, start + 60);
      for (let a = start; a < stop - 0.1; a += step) this.strip(m, a, Math.min(to, a + step), rng);
      if (start === from) this.edge(m, from, true);
      if (stop === to) this.edge(m, to, false);
      m.finish(this.group, shadow);
    }
  }

  private strip(m: Masonry, a: number, b: number, rng: Random): void {
    const kind = this.kind((a + b) / 2);
    const [w0, w1, y0, y1] = [this.half(a), this.half(b), this.low(a), this.low(b)];
    const tile = (to: Builder, i: number, n: number, color: THREE.ColorRepresentation, lift = 0): void => {
      const [t0, t1] = [(i / n) * 2 - 1, ((i + 1) / n) * 2 - 1];
      to.quad([m.spot(a, t0 * w0, y0 + lift), m.spot(a, t1 * w0, y0 + lift), m.spot(b, t1 * w1, y1 + lift), m.spot(b, t0 * w1, y1 + lift)], color, [((t1 - t0) * (w0 + w1)) / 2, b - a], [1, 1, 1, 1], [t0 * w0, a]);
    };
    if (kind === 'lawn') {
      for (let i = 0; i < 10; i++) tile(m.grass, i, 10, new THREE.Color('#7a9c78').multiplyScalar(rng.range(0.9, 1.1)));
      // The way of the gardener: stones in two colours.
      const n = 5;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [-5 + (10 * i) / n, -5 + (10 * (i + 1)) / n - 0.12];
        m.floor.quad([m.spot(a, x0, y0 + 0.08), m.spot(a, x1, y0 + 0.08), m.spot(b - 0.12, x1, y1 + 0.08), m.spot(b - 0.12, x0, y1 + 0.08)], new THREE.Color((i + Math.round(a / 5)) % 2 ? '#c8a0a8' : '#e8d4d0').multiplyScalar(rng.range(0.85, 1.02)), [2, b - a]);
      }
    } else {
      const n = Math.max(2, Math.round((w0 + w1) / 5));
      for (let i = 0; i < n; i++) tile(m.floor, i, n, new THREE.Color((i + Math.round(a / 5)) % 2 ? '#a06884' : '#ecd8d2').multiplyScalar(rng.range(0.92, 1.04)));
    }
    for (const side of [-1, 1]) {
      // The rock below.
      const shape = [[1, 0], [1.02, -1.6], [0.84, -6], [0.5, -13], [0, -19]] as const;
      for (let i = 0; i + 1 < shape.length; i++) {
        const [[x0, h0], [x1, h1]] = [shape[i], shape[i + 1]] as [readonly [number, number], readonly [number, number]];
        const at = (s: number, w: number, y: number, x: number, h: number): THREE.Vector3 => m.spot(s, side * (x * w + (i > 0 ? Math.sin(s * 0.21 + h) * 1.4 : 0)), y + h);
        const [p, q] = [[a, w0, y0], [b, w1, y1]] as const;
        const [s0, s1] = side > 0 ? [p, q] : [q, p];
        const color = i === 0 ? '#e8d0c8' : '#8a78a0';
        (i === 0 ? m.plaster : m.rock).quad([at(...s0, x1, h1), at(...s1, x1, h1), at(...s1, x0, h0), at(...s0, x0, h0)], color, [b - a, h0 - h1], [0.7, 0.7, 1, 1], [a, h0]);
      }
      // Balustrade.
      const [e0, e1] = [m.spot(a, side * (w0 - 0.6), y0), m.spot(b, side * (w1 - 0.6), y1)];
      const up = (p: THREE.Vector3, h: number): THREE.Vector3 => p.clone().setY(p.y + h);
      m.bar(m.plaster, up(e0, 0.3), up(e1, 0.3), 0.7, '#e8d4cc');
      m.bar(m.plaster, up(e0, 2.6), up(e1, 2.6), 0.62, '#fff2e8', 0.1);
      for (let i = 0; i < 4; i++) {
        const p = e0.clone().lerp(e1, (i + 0.5) / 4);
        m.bar(m.plaster, up(p, 0.5), up(p, 2.4), 0.42, i % 2 ? '#f4e2da' : '#e8d0c8');
      }
      if (Math.round(a / 5) % 4 === 0) {
        m.bar(m.plaster, up(e0, 0), up(e0, 3.1), 1.1, '#fff2e8', 0.12);
        m.bar(m.gold, up(e0, 3.1), up(e0, 3.9), 0.7, '#ffd078', 0.2);
      }
    }
  }

  private edge(m: Masonry, s: number, first: boolean): void {
    const [w, y] = [this.half(s), this.low(s)];
    const n = 10;
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [-w + (2 * w * i) / n, -w + (2 * w * (i + 1)) / n];
      const [p, q] = first ? [x0, x1] : [x1, x0];
      m.plaster.quad([m.spot(s, p, y - 2), m.spot(s, q, y - 2), m.spot(s, q, y), m.spot(s, p, y)], '#e8d0c8', [x1 - x0, 2], [0.8, 0.8, 1, 1]);
      const deep = (x: number): number => y - 2 - 17 * (1 - (x / w) ** 2);
      m.rock.quad([m.spot(s, p, deep(p)), m.spot(s, q, deep(q)), m.spot(s, q, y - 2), m.spot(s, p, y - 2)], '#7a6a94', [x1 - x0, 10], [0.6, 0.6, 1, 1]);
    }
  }
}

// -------------------------------------------------------------------------------------- roofs

/** The long roof of the palace, seen from right above: the ridge lies below the way. */
export class Roofs {
  readonly group = new THREE.Group();

  constructor(
    path: FlightPath,
    readonly from: number,
    readonly to: number,
    readonly ridge: number,
    rng: Random,
    shadow?: Casters,
  ) {
    for (let start = from; start < to - 0.5; start += 60) {
      const m = new Masonry(path);
      const stop = Math.min(to, start + 60);
      for (let a = start; a < stop - 0.1; a += 6) {
        const b = Math.min(to, a + 6);
        for (const side of [-1, 1]) {
          for (let i = 0; i < 5; i++) {
            const [x0, x1] = [i * 6, (i + 1) * 6];
            const at = (s: number, x: number): THREE.Vector3 => m.spot(s, side * x, this.height(x) + 0.12 * Math.sin(s * 0.4 + x));
            const color = new THREE.Color('#b8385c').multiplyScalar(rng.range(0.82, 1.12));
            m.tiles.quad(side > 0 ? [at(a, x1), at(b, x1), at(b, x0), at(a, x0)] : [at(b, x1), at(a, x1), at(a, x0), at(b, x0)], color, [b - a, 6.6], [0.86, 0.86, 1, 1], [a, x0 * 1.1]);
          }
          // Below the eaves the wall with its windows.
          const [p, q] = side > 0 ? [a, b] : [b, a];
          m.plaster.quad([m.spot(p, side * 29, this.height(30) - 26), m.spot(q, side * 29, this.height(30) - 26), m.spot(q, side * 29, this.height(30)), m.spot(p, side * 29, this.height(30))], '#c89a98', [6, 26], [0.6, 0.6, 1, 1], [a, 0]);
        }
        m.bar(m.gold, m.spot(a, 0, ridge + 0.25), m.spot(b, 0, ridge + 0.25), 0.7, '#e8b050', 0.1);
        m.bar(m.gold, m.spot(a, 0, ridge + 0.3), m.spot(a, 0, ridge + 1.7), 0.3, '#ffd078');
        m.block(m.gold, a, 0, ridge + 1.8, [0.5, 0.5, 0.5], '#ffe0a0', 0.12);
      }
      m.finish(this.group, shadow);
    }
  }

  height(x: number): number {
    return this.ridge - Math.abs(x) * 0.62;
  }
}

/** A covered bridge between two towers, right above the way. */
export function skyway(path: FlightPath, s: number, y: number, half: number): THREE.Group {
  const m = new Masonry(path);
  const group = new THREE.Group();
  m.block(m.plaster, s, 0, y, [half * 2, 3.4, 4.4], '#e6c4ba', 0.2);
  m.block(m.plaster, s, 0, y - 1.9, [half * 2, 0.6, 5], '#fff2e8', 0.12);
  m.block(m.gold, s, 0, y + 1.75, [half * 2, 0.3, 5], '#e8b050', 0.06);
  for (const side of [-1, 1]) {
    const at = (x: number, ds: number, dy: number): THREE.Vector3 => m.spot(s + ds, x, y + dy);
    m.tiles.quad(side < 0 ? [at(-half, -2.9, 1.8), at(half, -2.9, 1.8), at(half, 0, 4.8), at(-half, 0, 4.8)] : [at(half, 2.9, 1.8), at(-half, 2.9, 1.8), at(-half, 0, 4.8), at(half, 0, 4.8)], '#b8385c', [half * 2, 4.2], [0.85, 0.85, 1, 1]);
  }
  for (let x = -half + 3; x < half - 1; x += 4.4) {
    m.pane.quad([m.spot(s - 2.25, x - 0.8, y - 1), m.spot(s - 2.25, x + 0.8, y - 1), m.spot(s - 2.25, x + 0.8, y + 1.1), m.spot(s - 2.25, x - 0.8, y + 1.1)], '#ffb860', [1.6, 2.1], [0.8, 0.8, 1.1, 1.1]);
    m.bar(m.gold, m.spot(s - 2.35, x, y - 1), m.spot(s - 2.35, x, y + 1.1), 0.14, '#e8b050');
    m.block(m.plaster, s, x + 2.2, y - 2.6, [0.8, 1.2, 4.4], '#e6c4ba', 0.1);
  }
  m.finish(group, undefined);
  return group;
}
