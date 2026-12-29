import * as THREE from 'three';

import { fbm, noise3, smooth } from '../core/noise';
import type { Frame } from '../core/path';
import { Random } from '../core/rng';
import type { Entity, Hole } from '../game/types';
import type { Assets } from './assets';
import { shared } from './globals';
import { Mesher, type Point, type Tone, tones } from './mesher';
import { type Area, areaOf, cracks, gapOfAll, loose, outline, type Reach, rims, setHoles, weakSpot } from './openings';

/** What all walls are made with: the kit that collects their parts, solid plates, wood, lamps and wheels. */

/** What a scenery may choose for the walls in its flight. */
export interface WallStyle {
  /** Inside a cave: the wall disappears into the rock instead of having an edge of its own. */
  cave: boolean;
  /** How far it goes on beyond the corridor. */
  reach: Reach;
  /** Colour of the light around the openings. */
  light?: string;
  /** Main and second colour. */
  tones?: readonly [string, string];
  /** It ends exactly at `reach`, as in a room, and not with a ragged edge. */
  fitted?: boolean;
}

export interface WallModel {
  readonly group: THREE.Group;
  /** Where it was hit (x, y), seconds since then, strength. */
  readonly burst: THREE.Vector4;
  /** Light and other things that vanish at once when it bursts. */
  readonly frail: THREE.Object3D[];
  update?(dt: number, t: number): void;
}

export type Look = (kit: WallKit) => void;

/** Half of the depth in which a wall is hit. */
export const DEEP = 0.9;

export class WallKit implements WallModel {
  readonly group = new THREE.Group();
  readonly burst = new THREE.Vector4(0, 0, -1, 1);
  readonly frail: THREE.Object3D[] = [];
  readonly area: Area;
  readonly holes: readonly Hole[];
  readonly rng: Random;
  readonly random: () => number;
  /** Colour of the light in the openings. */
  private readonly glow = new THREE.Color('#ffdc9a');
  update?: (dt: number, t: number) => void;

  constructor(
    readonly e: Entity,
    readonly f: Frame,
    readonly style: WallStyle,
    readonly assets: Assets,
  ) {
    this.area = areaOf(e, f, style.reach);
    this.holes = e.holes;
    this.rng = new Random(e.id * 7919 + 13);
    this.random = () => this.rng.next();
  }

  /** Adds what a mesher has collected, in one of the materials of the game. */
  add(mesher: Mesher, material: THREE.ShaderMaterial, options: { wave?: boolean; parent?: THREE.Object3D } = {}): THREE.Mesh | null {
    if (mesher.empty) return null;
    const stuff = loose(material, options.wave);
    const mesh = new THREE.Mesh(mesher.geometry(true), stuff);
    const { burst, holes, glow } = this;
    const u = stuff.uniforms as Record<string, THREE.IUniform>;
    mesh.onBeforeRender = () => {
      (u.uBurst as THREE.IUniform<THREE.Vector4>).value.copy(burst);
      (u.uGlow as THREE.IUniform<THREE.Color>).value.copy(glow);
      setHoles(u.uHoles as THREE.IUniform<THREE.Vector4[]>, holes);
      stuff.uniformsNeedUpdate = true;
    };
    (options.parent ?? this.group).add(mesh);
    return mesh;
  }

  light(object: THREE.Object3D): void {
    this.frail.push(object);
    this.group.add(object);
  }

  rims(fallback: string, front: number): void {
    this.glow.set(this.style.light ?? fallback);
    this.light(rims(this.holes, this.glow, front));
  }

  gap(x: number, y: number): number {
    return gapOfAll(this.holes, x, y);
  }

  /** Is there wall in this circle, and no opening? */
  solid(x: number, y: number, room: number): boolean {
    return this.gap(x, y) > room;
  }

  /** Glowing cracks at a place with much wall: here a dash gets through. */
  crack(front: number, size = 3): void {
    const weak = weakSpot(this.area, this.holes);
    this.light(cracks(weak.x, weak.y, size, front, this.random()));
  }

  /** A thick ring that follows the edge of an opening `out` units away from it. */
  hem(m: Mesher, hole: Hole, out: number, front: number, radius: number, tone: Tone): void {
    const line = outline(hole, out, 44);
    for (let i = 0; i < line.length; i += 11) {
      const part = Array.from({ length: 12 }, (_, k): Point => [...(line[(i + k) % line.length] as [number, number]), front]);
      m.part((part[5] as Point)[0], (part[5] as Point)[1], front, this.random());
      m.tube(part, radius, 9, tone, { caps: false });
    }
  }

  get tones(): readonly [Tone, Tone] | null {
    const { tones: own } = this.style;
    return own ? (tones(...own) as [Tone, Tone]) : null;
  }
}

const mix = new THREE.Color();
/** A mixture of two colours. Always the same object: `clone` it to keep it. */
export const blend = (p: Tone, q: Tone, k: number): Tone => mix.copy(p).lerp(q, Math.min(1, Math.max(0, k)));

// --------------------------------------------------------------------------- solid plates

export interface Slab {
  /** Distance to the nearest edge, positive on the plate. */
  gap(x: number, y: number): number;
  step: number;
  relief(x: number, y: number, gap: number): number;
  tone(x: number, y: number, z: number, gap: number, band: number): Tone;
  /** Stripes with crisp borders: the number of the one at a place (0 to 15). The rows of `grid` have to follow them. */
  band?(x: number, y: number): number;
  /** Corners in rows and columns of their own instead of straight ones. */
  grid?: { columns: number; rows: number; at(column: number, row: number): [x: number, y: number] };
  /** How far back the sides of the openings go. */
  back: number;
  /** Size of the pieces it breaks into. */
  chunk?: number;
  /** The relief has details finer than `step`: the light then follows them, which takes much longer to build. */
  crisp?: boolean;
}

function gridLines(from: number, to: number, inner: number, step: number): number[] {
  const side = (end: number): number[] => {
    const out: number[] = [];
    let x = 0;
    while (x < end) {
      x += step * (1 + 2.8 * smooth(inner + 0.5, inner + 11, x));
      out.push(x > end - step * 0.6 ? end : x);
      if (x > end - step * 0.6) break;
    }
    return out;
  };
  return [...side(-from).map((x) => -x).reverse(), 0, ...side(to)];
}

/** A thick plate with relief whose edges follow its openings exactly. */
export function slab(mesher: Mesher, area: Area, seed: number, o: Slab): void {
  const xs = o.grid ? [] : gridLines(area.left, area.right, area.w, o.step);
  const ys = o.grid ? [] : gridLines(area.bottom, area.top, area.h, o.step);
  const nx = o.grid?.columns ?? xs.length;
  const ny = o.grid?.rows ?? ys.length;
  const X = new Float32Array(nx * ny);
  const Y = new Float32Array(nx * ny);
  // Where the corners would be without openings.
  const X0 = new Float32Array(nx * ny);
  const Y0 = new Float32Array(nx * ny);
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) [X0[j * nx + i], Y0[j * nx + i]] = o.grid?.at(i, j) ?? [xs[i] as number, ys[j] as number];
  const away = (p: number, q: number): number => Math.hypot((X0[p] as number) - (X0[q] as number), (Y0[p] as number) - (Y0[q] as number));
  const Z = new Float32Array(nx * ny);
  const G = new Float32Array(nx * ny);
  /** 0 = plate, 1 = on the edge, 2 = in an opening. */
  const kind = new Uint8Array(nx * ny);
  const slope = (x: number, y: number): [number, number] => {
    const gx = o.gap(x + 0.02, y) - o.gap(x - 0.02, y);
    const gy = o.gap(x, y + 0.02) - o.gap(x, y - 0.02);
    const l = Math.hypot(gx, gy) || 1;
    return [gx / l, gy / l];
  };
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      let x = X0[k] as number;
      let y = Y0[k] as number;
      let g = o.gap(x, y);
      const step = Math.max(i > 0 ? away(k, k - 1) : 0, i < nx - 1 ? away(k, k + 1) : 0, j > 0 ? away(k, k - nx) : 0, j < ny - 1 ? away(k, k + nx) : 0);
      if (Math.abs(g) < step * 0.56) {
        for (let turn = 0; turn < 3; turn++) {
          const [gx, gy] = slope(x, y);
          x -= gx * g;
          y -= gy * g;
          g = o.gap(x, y);
        }
        kind[k] = 1;
        g = 0;
      } else if (g < 0) kind[k] = 2;
      X[k] = x;
      Y[k] = y;
      G[k] = g;
      if (kind[k] !== 2) Z[k] = o.relief(x, y, g);
    }
  }
  // Slope and colour belong to a place, not to the pieces that meet there: they are worked out once.
  const known = new Uint8Array(nx * ny);
  const slopes = new Float32Array(nx * ny * 2);
  const colors = new Float32Array(nx * ny * 3);
  const paint = (k: number): void => {
    known[k] = 1;
    const [x, y] = [X[k] as number, Y[k] as number];
    const i = k % nx;
    const inside = i > 0 && i < nx - 1 && k >= nx && k < nx * (ny - 1);
    let [zx, zy] = [0, 0];
    if (!o.crisp && !o.grid && inside && kind[k] === 0 && kind[k - 1] !== 2 && kind[k + 1] !== 2 && kind[k - nx] !== 2 && kind[k + nx] !== 2) {
      // From the neighbours, whose heights are there already.
      zx = ((Z[k + 1] as number) - (Z[k - 1] as number)) / ((X[k + 1] as number) - (X[k - 1] as number));
      zy = ((Z[k + nx] as number) - (Z[k - nx] as number)) / ((Y[k + nx] as number) - (Y[k - nx] as number));
    } else {
      const d = 0.12;
      zx = (o.relief(x + d, y, Math.max(0, o.gap(x + d, y))) - o.relief(x - d, y, Math.max(0, o.gap(x - d, y)))) / (2 * d);
      zy = (o.relief(x, y + d, Math.max(0, o.gap(x, y + d))) - o.relief(x, y - d, Math.max(0, o.gap(x, y - d)))) / (2 * d);
    }
    slopes[k * 2] = zx;
    slopes[k * 2 + 1] = zy;
    if (o.band) return;
    const c = o.tone(x, y, Z[k] as number, G[k] as number, 0);
    colors[k * 3] = c.r;
    colors[k * 3 + 1] = c.g;
    colors[k * 3 + 2] = c.b;
  };
  const color = new THREE.Color();
  const made = new Map<number, number>();
  const chunk = o.chunk ?? 2.3;
  /** Vertex `k` as a part of the piece around (px, py). */
  const vertex = (k: number, px: number, py: number, band: number): number => {
    const key = (k * 16 + band) * 4096 + ((px + 32) * 64 + py + 32);
    const same = made.get(key);
    if (same !== undefined) return same;
    if (!known[k]) paint(k);
    const [x, y] = [X[k] as number, Y[k] as number];
    const [zx, zy] = [slopes[k * 2] as number, slopes[k * 2 + 1] as number];
    const l = Math.hypot(zx, zy, 1);
    if (o.band) color.copy(o.tone(x, y, Z[k] as number, G[k] as number, band));
    else color.setRGB(colors[k * 3] as number, colors[k * 3 + 1] as number, colors[k * 3 + 2] as number);
    mesher.part((px + 0.5) * chunk, (py + 0.5) * chunk, 0, noise3(px * 7.3 + seed, py * 5.1, 2.7));
    const at = mesher.vertex(x, y, Z[k] as number, -zx / l, -zy / l, 1 / l, x, -y, color);
    made.set(key, at);
    return at;
  };
  const edges = new Map<number, [number, number]>();
  const triangle = (p: number, q: number, r: number): void => {
    if (kind[p] === 2 || kind[q] === 2 || kind[r] === 2) return;
    if (kind[p] === 1 && kind[q] === 1 && kind[r] === 1) {
      // All corners on the edge: is there plate between them?
      if (o.gap(((X[p] as number) + (X[q] as number) + (X[r] as number)) / 3, ((Y[p] as number) + (Y[q] as number) + (Y[r] as number)) / 3) < 0) return;
    }
    const mx = ((X[p] as number) + (X[q] as number) + (X[r] as number)) / 3;
    const my = ((Y[p] as number) + (Y[q] as number) + (Y[r] as number)) / 3;
    const px = Math.floor(mx / chunk + (noise3(mx * 0.9, my * 0.9, seed) - 0.5) * 0.9);
    const py = Math.floor(my / chunk + (noise3(mx * 0.9 + 9, my * 0.9, seed) - 0.5) * 0.9);
    const band = o.band?.(mx, my) ?? 0;
    mesher.triangle(vertex(p, px, py, band), vertex(q, px, py, band), vertex(r, px, py, band));
    for (const [s, t] of [[p, q], [q, r], [r, p]] as const) {
      if (kind[s] !== 1 || kind[t] !== 1) continue;
      const key = Math.min(s, t) * nx * ny + Math.max(s, t);
      if (edges.has(key)) edges.delete(key);
      else edges.set(key, [s, t]);
    }
  };
  for (let j = 0; j + 1 < ny; j++) {
    for (let i = 0; i + 1 < nx; i++) {
      const p = j * nx + i;
      const q = p + 1;
      const r = p + nx;
      const s = r + 1;
      // The diagonal that leaves as much plate as possible.
      if (kind[p] === 2 || kind[s] === 2) {
        triangle(p, q, r);
        triangle(q, s, r);
      } else {
        triangle(p, q, s);
        triangle(p, s, r);
      }
    }
  }
  // The sides of the openings.
  for (const [s, t] of edges.values()) {
    const corner = (k: number, z: number, light: number): number => {
      const [gx, gy] = slope(X[k] as number, Y[k] as number);
      return mesher.vertex(X[k] as number, Y[k] as number, z, -gx, -gy, 0, (X[k] as number) + (Y[k] as number), z, o.tone(X[k] as number, Y[k] as number, z, 0, o.band?.(X[k] as number, Y[k] as number) ?? 0), light);
    };
    mesher.part(X[s] as number, Y[s] as number, 0, noise3((X[s] as number) * 3, (Y[s] as number) * 3, 1));
    const a = corner(s, Z[s] as number, 0.95);
    const b = corner(t, Z[t] as number, 0.95);
    const c = corner(t, o.back, 0.4);
    const d = corner(s, o.back, 0.4);
    mesher.triangle(b, a, d);
    mesher.triangle(b, d, c);
  }
}

/** The uneven outer edge of a plate that stands in the open. */
export function ragged(area: Area, seed: number, wild: number): (x: number, y: number) => number {
  const rx = area.right - wild;
  const cy = (area.top + area.bottom) / 2;
  const tall = (area.top - area.bottom) / 2 - wild;
  return (x, y) => {
    const k = Math.pow(Math.pow(Math.abs(x) / rx, 3) + Math.pow(Math.abs(y - cy) / tall, 3), 1 / 3);
    return (1 - k) * Math.min(rx, tall) + fbm(x * 0.16 + seed, y * 0.16, 3.3, 3) * wild * 0.9;
  };
}

/** How far a plate bends back at its edge. */
export const lip = (gap: number, round: number, deep: number): number => {
  const k = Math.max(0, 1 - gap / round);
  return deep * (1 - Math.sqrt(Math.max(0, 1 - k * k)));
};

// ----------------------------------------------------------------------------------- wood

/** Shades of old wood. */
export const WOOD = tones('#a8764c', '#966541', '#b98858', '#8a5c40', '#a67a5c');
export const IRON = tones('#8a90a8', '#6c7290');

export const nail = (m: Mesher, x: number, y: number, z: number, r = 0.1): void => m.lathe([x, y, z], [0, 0, 1], [[0, r * 1.2], [r * 0.5, r], [r * 0.8, 0.001]], 6, IRON[0] as Tone);

/** Timbers around rectangular openings; round ones get a ring of short pieces. */
export function woodFrame(m: Mesher, iron: Mesher, hole: Hole, front: number, wide: number, tone: Tone, kit: WallKit): void {
  if (hole.round) {
    const line = outline(hole, wide / 2, 14);
    line.forEach(([x, y], i) => {
      const [p, q] = line[(i + 1) % line.length] as [number, number];
      m.part((x + p) / 2, (y + q) / 2, front, kit.random());
      m.beam([x, y, front], [p, q, front], wide, 0.42, tone, 0.06, i);
    });
    return;
  }
  const { x, y, w, h } = hole;
  const o = wide / 2;
  const more = 0.32;
  const beams: [Point, Point][] = [
    [[x - w - o, y - h - more, front], [x - w - o, y + h + more, front]],
    [[x + w + o, y - h - more, front], [x + w + o, y + h + more, front]],
    [[x - w - wide - more, y + h + o, front + 0.12], [x + w + wide + more, y + h + o, front + 0.12]],
    [[x - w - wide - more, y - h - o, front + 0.12], [x + w + wide + more, y - h - o, front + 0.12]],
  ];
  beams.forEach(([p, q], i) => {
    m.part((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, front, kit.random());
    m.beam(p, q, wide, 0.46, tone, 0.07, kit.random() * 9);
    if (i < 2) return;
    for (const sx of [-1, 1]) {
      iron.part(x + sx * (w + o), p[1], front, kit.random());
      nail(iron, x + sx * (w + o), p[1], front + 0.35, 0.12);
    }
  });
}

/** Little lanterns that hang beside an opening. */
export function lantern(gold: Mesher, glow: Mesher, x: number, y: number, z: number, size: number): void {
  const metal = GOLD[1] as Tone;
  gold.part(x, y, z, 0.3);
  gold.lathe([x, y, z], [0, 1, 0], [[-0.52, 0.001], [-0.5, 0.2], [-0.42, 0.22], [-0.4, 0.16]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 6, metal);
  gold.lathe([x, y, z], [0, 1, 0], [[0.0, 0.24], [0.06, 0.24], [0.22, 0.06], [0.34, 0.04], [0.36, 0.001]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 6, metal);
  glow.part(x, y, z, 0.3);
  glow.lathe([x, y, z], [0, 1, 0], [[-0.42, 0.13], [-0.2, 0.18], [0.0, 0.14]].map(([h, r]) => [(h as number) * size, (r as number) * size]), 6, FLAME);
}
export const GOLD = tones('#d9a441', '#c08a34', '#f0c668', '#a06f2c');
export const FLAME = new THREE.Color('#ffb65a');

let halos: THREE.ShaderMaterial | null = null;
/** A soft round light that looks at the player, as walls always do. */
export function halo(x: number, y: number, z: number, size: number, color: THREE.ColorRepresentation): THREE.Mesh {
  halos ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 color; varying vec2 vP; varying vec3 vC; varying float vNear; void main() { vP = uv; vC = color; vec4 w = modelMatrix * vec4(position, 1.0); vNear = smoothstep(2.0, 9.0, distance(w.xyz, cameraPosition)); gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `varying vec2 vP; varying vec3 vC; varying float vNear; uniform float uTime; void main() { float r = length(vP); gl_FragColor = vec4(vC * pow(max(1.0 - r, 0.0), 2.3) * vNear * (0.92 + 0.08 * sin(uTime * 8.0 + vC.r * 9.0)), 1.0); }`,
  });
  const g = new THREE.BufferGeometry();
  const tone = new THREE.Color(color);
  g.setAttribute('position', new THREE.Float32BufferAttribute([x - size, y - size, z, x + size, y - size, z, x + size, y + size, z, x - size, y + size, z], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([-1, -1, 1, -1, 1, 1, -1, 1], 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute([...tone.toArray(), ...tone.toArray(), ...tone.toArray(), ...tone.toArray()], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const mesh = new THREE.Mesh(g, halos);
  mesh.renderOrder = 22;
  return mesh;
}

// ----------------------------------------------------------------------------------- brass

export const BRASS = tones('#c9963c', '#a87430', '#e0b45c', '#8a5e2c', '#b8895a');

/** A toothed wheel around (0, 0), its front at z = 0. */
export function cog(m: Mesher, radius: number, teeth: number, deep: number, tone: Tone, spokes = 5, bore = 0.2): void {
  const inner = radius * 0.86;
  const rim = radius * 0.66;
  const hub = radius * bore * 1.7;
  const ring = (r0: number, r1: number, z: number, light: number): void => {
    const n = 40;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      m.quad([[Math.cos(a) * r0, Math.sin(a) * r0, z], [Math.cos(a) * r1, Math.sin(a) * r1, z], [Math.cos(b) * r1, Math.sin(b) * r1, z], [Math.cos(b) * r0, Math.sin(b) * r0, z]], tone, light);
    }
  };
  const pipe = (r: number, z0: number, z1: number, out: 1 | -1, light: number): void => {
    const n = 40;
    for (let i = 0; i < n; i++) {
      const [a, b] = out > 0 ? [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2] : [((i + 1) / n) * Math.PI * 2, (i / n) * Math.PI * 2];
      m.quad([[Math.cos(a) * r, Math.sin(a) * r, z0], [Math.cos(b) * r, Math.sin(b) * r, z0], [Math.cos(b) * r, Math.sin(b) * r, z1], [Math.cos(a) * r, Math.sin(a) * r, z1]], tone, light);
    }
  };
  ring(rim, inner, 0, 1);
  pipe(inner, -deep, 0, 1, 0.75);
  pipe(rim, -deep, 0, -1, 0.6);
  ring(hub * 0.45, hub, deep * 0.25, 1.1);
  pipe(hub, -deep, deep * 0.25, 1, 0.8);
  pipe(hub * 0.45, -deep, deep * 0.25, -1, 0.4);
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    m.beam([cos * inner * 0.97, sin * inner * 0.97, -deep / 2], [cos * radius, sin * radius, -deep / 2], ((Math.PI * 2 * radius) / teeth) * 0.52, deep * 0.98, tone, 0.05);
  }
  for (let i = 0; i < spokes; i++) {
    const a = ((i + 0.5) / spokes) * Math.PI * 2;
    const [cos, sin] = [Math.cos(a), Math.sin(a)];
    m.beam([cos * hub * 0.9, sin * hub * 0.9, -deep / 2], [cos * rim * 1.03, sin * rim * 1.03, -deep / 2], radius * 0.16, deep * 0.6, tone, 0.05);
  }
}
