import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { emptyFrame } from '../../core/path';
import type { Hole, Land } from '../../round/land';
import { surface, textures } from '../surface';
import { Water, type WaterLook } from '../water';

/**
 * The country along a round: exactly as high as what she walks on, with banks and river beds at the gaps, and with hills beside the way.
 * It is one skin that follows the way: rows along it, columns across.
 */

export interface CountryLook {
  /** What the way itself, the ground beside it and steep places are made of: names of surfaces in public/textures. */
  ground: readonly [way: string, beside: string, steep: string];
  /** Size of their pattern: 1 = as in the texture, less = smaller stones. */
  tile?: number;
  /** Their colours (the third one goes into the first two). */
  way: THREE.ColorRepresentation;
  beside: THREE.ColorRepresentation;
  /** Half width of the trodden path as a share of the way, and how far it winds; 1.2 = the whole way. */
  path: number;
  wind: number;
  water: WaterLook;
  /** Colour of patches beside the way, multiplied with the rest. */
  patch?: THREE.ColorRepresentation;
  /** Colour of steep places. Without it they have the colour of what is beside them. */
  cliff?: THREE.ColorRepresentation;
  /** In a gorge the water runs along the way: it cuts no valley into the hills. */
  gorge?: boolean;
  /** Water that the round draws itself: here is only its bed. */
  own?: (hole: Hole) => boolean;
  /** World height of the bottom of a deep gap. Without it the bottom lies where her fall ends. */
  bed?: (hole: Hole) => number;
}

export const FOREST: CountryLook = {
  ground: ['ground', 'litter', 'rock'],
  way: '#a98d68',
  beside: '#c07f3e',
  path: 0.42,
  wind: 0.3,
  water: { deep: '#0d3a44', shallow: '#3f8a78', foam: '#ffffff', scale: 0.05, waves: 0.5, flow: 0.2 },
  patch: '#7d8a4a',
};

/** Distances from the edge of the way at which the columns lie. */
const BESIDE = [0.8, 1.9, 3.4, 5.4, 8, 11.4, 16, 22, 30, 41, 56, 76, 102, 136, 180] as const;
/** Places across the way, as shares of its half width. */
const ACROSS = [-1, -0.72, -0.45, -0.18, 0.12, 0.4, 0.7, 1] as const;
const COLUMNS = BESIDE.length * 2 + ACROSS.length;
const STEP = 2.4;
/** The country goes on so far before the start and behind the end. */
const BEFORE = 60;
const BEHIND = 170;
/** Rows in one piece. */
const ROWS = 22;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const ease = (t: number): number => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export class Country {
  readonly group = new THREE.Group();
  readonly material: THREE.ShaderMaterial;
  readonly waters: { water: Water; hole: Hole }[] = [];
  private readonly pieces: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private readonly frame = emptyFrame();

  /** `hills`: height above the way at a distance `out` > 0 beyond its edge, on the left (-1) or right (1) side. */
  constructor(
    private readonly land: Land,
    private readonly look: CountryLook,
    private readonly hills: (s: number, out: number, side: -1 | 1) => number,
    mirror: number,
  ) {
    this.material = surface('ground', `ways:${[...look.ground, ...(look.tile ? [look.tile] : [])].join('+')}`);
    if (look.tile) (this.material.uniforms.uTile as THREE.IUniform<THREE.Vector2>).value.x = 1 / ((textures().tiles[look.ground[0]] as { size: number }).size * look.tile);
    const { uWayTint, uSideTint } = this.material.uniforms as Record<string, THREE.IUniform<THREE.Color>>;
    uWayTint?.value.set(look.way);
    uSideTint?.value.set(look.beside);
    this.skin(look);
    for (const hole of land.holes) if (hole.look === 'water' && !look.own?.(hole)) this.flood(hole, look.water, mirror);
  }

  /** World height of the country at a place beside or on the way. */
  height(s: number, x: number): number {
    const { land } = this;
    const out = Math.abs(x) - land.width(s);
    let y = land.country(s);
    // Rivers have cut a valley into the hills.
    let river = 1;
    for (const hole of land.holes) {
      if (hole.from - 30 > s) break;
      if (hole.to + 30 > s) river = Math.min(river, smooth(0, 30, Math.max(hole.from - s, s - hole.to)));
    }
    if (out > 0) y += this.hills(s, out, x < 0 ? -1 : 1) * (this.look.gorge ? 1 : 0.12 + 0.88 * river);
    for (const hole of land.holes) {
      if (hole.from - 8 > s) break;
      if (hole.to + 8 < s) continue;
      const bend = fbm(x * 0.035, hole.from * 0.1, 3, 2) * Math.min(7, Math.max(0, out - 1.5) * 0.4);
      const deep = Math.min(s - hole.from - bend, hole.to + bend * 0.6 - s, (x - hole.left) * 2, (hole.right - x) * 2);
      if (deep <= 0) continue;
      const soft = 0.4 + clamp(out, 0, 16) * 0.2;
      const bed = hole.look === 'water' ? hole.y - 1.5 - fbm(s * 0.13, 0, x * 0.13, 2) * 0.7 : (this.look.bed?.(hole) ?? hole.y);
      y += (bed - y) * ease(Math.min(1, deep / soft));
    }
    return y;
  }

  /** World position of a place in way space, on the ground of the country. */
  point(s: number, x: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.land.path.point(s, x, 0, out);
    out.y = this.height(s, x);
    return out;
  }

  private rows(): number[] {
    const { land } = this;
    const all: number[] = [];
    for (let s = -BEFORE; s <= land.path.length + BEHIND; s += STEP) all.push(s);
    // Banks are as steep as they are for her.
    for (const { from, to } of land.holes) all.push(from - 0.02, from + 0.25, from + 0.8, to - 0.8, to - 0.25, to + 0.02);
    all.sort((a, b) => a - b);
    return all.filter((s, i) => i === 0 || s - (all[i - 1] as number) > 0.015);
  }

  /** Where the columns lie in the row at `s`. On the inner side of a bend they move together. */
  private columns(s: number, out: Float32Array): void {
    const { path } = this.land;
    const wide = this.land.width(s);
    const bend = (path.heading(s + 8) - path.heading(s - 8)) / 16;
    const room = 0.9 / Math.max(1e-6, Math.abs(bend));
    const n = BESIDE.length;
    BESIDE.forEach((beyond, i) => {
      const x = wide + beyond;
      const inner = room * (1 - Math.exp(-x / room));
      out[n - 1 - i] = -(bend < 0 && x > room * 0.4 ? Math.min(x, inner) : x);
      out[n + ACROSS.length + i] = bend > 0 && x > room * 0.4 ? Math.min(x, inner) : x;
    });
    ACROSS.forEach((share, i) => (out[n + i] = share * wide));
  }

  private skin(look: CountryLook): void {
    const { land, frame } = this;
    const rows = this.rows();
    const points = new Float32Array(rows.length * COLUMNS * 3);
    const across = new Float32Array(rows.length * COLUMNS);
    const line = new Float32Array(COLUMNS);
    rows.forEach((s, j) => {
      land.path.frame(s, frame);
      this.columns(s, line);
      for (let i = 0; i < COLUMNS; i++) {
        const x = line[i] as number;
        const k = (j * COLUMNS + i) * 3;
        points[k] = frame.px + frame.rx * x;
        points[k + 1] = this.height(s, x);
        points[k + 2] = frame.pz + frame.rz * x;
        across[j * COLUMNS + i] = x;
      }
    });
    const at = (j: number, i: number, k: number): number => points[(clamp(j, 0, rows.length - 1) * COLUMNS + clamp(i, 0, COLUMNS - 1)) * 3 + k] as number;
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const patch = new THREE.Color(look.patch ?? '#ffffff');
    const cliff = new THREE.Color(look.cliff ?? '#ffffff');
    const path = new THREE.Color(look.way);
    const side = new THREE.Color(look.beside);
    const steep = new THREE.Color();
    for (let start = 0; start < rows.length - 1; start += ROWS) {
      const count = Math.min(ROWS, rows.length - 1 - start) + 1;
      const position = points.slice(start * COLUMNS * 3, (start + count) * COLUMNS * 3);
      const normal = new Float32Array(position.length);
      const color = new Float32Array(position.length);
      const way = new Float32Array(count * COLUMNS);
      for (let j = 0; j < count; j++) {
        const row = start + j;
        const s = rows[row] as number;
        const wide = land.width(s);
        const middle = fbm(s * 0.021, 7, 0, 2) * 2 * look.wind * wide;
        for (let i = 0; i < COLUMNS; i++) {
          const v = j * COLUMNS + i;
          a.set(at(row, i + 1, 0) - at(row, i - 1, 0), at(row, i + 1, 1) - at(row, i - 1, 1), at(row, i + 1, 2) - at(row, i - 1, 2));
          b.set(at(row + 1, i, 0) - at(row - 1, i, 0), at(row + 1, i, 1) - at(row - 1, i, 1), at(row + 1, i, 2) - at(row - 1, i, 2));
          a.cross(b).normalize();
          normal.set([a.x, a.y, a.z], v * 3);
          const x = across[row * COLUMNS + i] as number;
          const y = at(row, i, 1);
          // Hollows are darker, and no patch is quite like the next one.
          const hollow = (at(row, i + 1, 1) + at(row, i - 1, 1)) / 2 - y;
          const tone = clamp(1 - hollow * 0.18, 0.62, 1.12) * (1 + fbm(s * 0.05, 3, x * 0.05, 3) * 0.16);
          const mossy = look.patch ? smooth(0.02, 0.3, fbm(s * 0.028, 11, x * 0.028, 3)) * smooth(wide * 0.6, wide + 3, Math.abs(x)) : 0;
          way[v] = 1 - smooth(look.path * wide * 0.55, look.path * wide * 1.45, Math.abs(x - (look.path >= 1 ? 0 : middle)));
          // The shader multiplies everything with the colours of the way and of what is beside it: for the cliffs that is taken back.
          const wall = look.cliff ? smooth(0.88, 0.66, a.y) : 0;
          if (wall > 0) {
            steep.copy(side).lerp(path, way[v] as number);
            steep.setRGB(cliff.r / Math.max(0.01, steep.r), cliff.g / Math.max(0.01, steep.g), cliff.b / Math.max(0.01, steep.b));
          }
          color.set([tone * lerp(lerp(1, patch.r * 1.6, mossy), steep.r, wall), tone * lerp(lerp(1, patch.g * 1.6, mossy), steep.g, wall), tone * lerp(lerp(1, patch.b * 1.6, mossy), steep.b, wall)], v * 3);
        }
      }
      const index: number[] = [];
      for (let j = 0; j < count - 1; j++) {
        for (let i = 0; i < COLUMNS - 1; i++) {
          const q = j * COLUMNS + i;
          index.push(q, q + 1, q + COLUMNS, q + 1, q + COLUMNS + 1, q + COLUMNS);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
      geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * COLUMNS * 2), 2));
      geometry.setAttribute('aWay', new THREE.BufferAttribute(way, 1));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, this.material);
      mesh.name = 'country';
      mesh.matrixAutoUpdate = false;
      this.group.add(mesh);
      this.pieces.push({ mesh, from: rows[start] as number, to: rows[start + count - 1] as number });
    }
  }

  private flood(hole: Hole, look: WaterLook, mirror: number): void {
    const { path } = this.land;
    const from = hole.from - 9;
    const rows = Math.ceil((hole.to + 9 - from) / 1.6);
    const line = new Float32Array(COLUMNS);
    const position: number[] = [];
    const depth: number[] = [];
    const index: number[] = [];
    const v = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const s = from + j * 1.6;
      this.columns(s, line);
      for (let i = 0; i < COLUMNS; i++) {
        const x = line[i] as number;
        path.point(s, x, hole.y, v);
        position.push(v.x, hole.y, v.z);
        depth.push(hole.y - this.height(s, x));
        if (j < rows && i < COLUMNS - 1) {
          const q = j * COLUMNS + i;
          index.push(q, q + 1, q + COLUMNS, q + 1, q + COLUMNS + 1, q + COLUMNS);
        }
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    geometry.setAttribute('aDepth', new THREE.Float32BufferAttribute(depth, 1));
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    // Only wide water mirrors the trees; for a brook the sky is enough.
    const water = new Water(geometry, hole.y, look, hole.to - hole.from > 16 ? mirror : 0);
    this.group.add(water.mesh);
    this.waters.push({ water, hole });
  }

  /** Shows what is near. `ahead`: how far one can see. */
  update(s: number, ahead: number): void {
    for (const { mesh, from, to } of this.pieces) mesh.visible = to > s - 70 && from < s + ahead;
    for (const { water, hole } of this.waters) water.mesh.visible = hole.to > s - 60 && hole.from < s + ahead;
  }

  /** Mirror image of the nearest wide water in the picture. */
  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, s: number): void {
    const near = this.waters.filter(({ water, hole }) => water.mesh.visible && hole.to - hole.from > 16 && hole.to > s - 14 && hole.from < s + 110);
    near[0]?.water.mirror(renderer, scene, camera);
  }

  /** Rings where something falls into the water. */
  splash(s: number, x: number, power: number, now: number): void {
    const found = this.waters.find(({ hole }) => s > hole.from - 2 && s < hole.to + 2);
    if (!found) return;
    const p = this.point(s, x);
    found.water.ripple(p.x, p.z, power, now);
  }

  dispose(): void {
    for (const { mesh } of this.pieces) mesh.geometry.dispose();
    for (const { water } of this.waters) water.dispose();
  }
}
