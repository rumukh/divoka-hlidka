import * as THREE from 'three';

import { fbm, smooth } from '../core/noise';
import { emptyFrame, type FlightPath } from '../core/path';
import type { Flight } from '../game/flight';
import type { Entity, FlightEvent, LevelDef } from '../game/types';
import type { Assets } from './assets';
import { type Glow, glowField } from './effects';
import { G } from './globals';
import type { Post } from './post';
import { Scatter } from './scatter';
import type { Sky } from './sky';
import { dress, type Lamps, type MoonShadow, surface } from './surface';

/** What a level looks like. The stage calls these; everything else is private to the level. */
export interface Scenery {
  readonly group: THREE.Group;
  /** Model for an obstacle of the flight, in path space around the entity. */
  obstacle(e: Entity): THREE.Object3D | null;
  /** Each frame, before drawing. */
  update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void;
  /** Extra pictures drawn before the main one (mirrors). */
  before?(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void;
  /** Named moments of the level script. */
  cue(name: string, flight: Flight): void;
  /** Everything that happens in the flight (the boss reacts to answers). */
  event?(event: FlightEvent, flight: Flight): void;
  dispose(): void;
}

export interface SceneryContext {
  assets: Assets;
  level: LevelDef;
  path: FlightPath;
  sky: Sky;
  lamps: Lamps;
  shadow: MoonShadow;
  post: Post;
  /** Calm mode: no lightning, no flashes. */
  gentle: boolean;
  sound(id: string, options?: { gain?: number; delay?: number; pan?: number; rate?: number }): void;
  /** Colour behind everything where there is no sky. */
  clear: THREE.Color;
  quality: { mirror: number; density: number; shadows: boolean };
}

/** Base with the pieces most levels need. */
export abstract class LevelScenery implements Scenery {
  readonly group = new THREE.Group();
  protected readonly scatter: Scatter;
  protected readonly glows: Glow[] = [];
  protected readonly frame = emptyFrame();
  protected readonly v = new THREE.Vector3();

  constructor(
    protected readonly c: SceneryContext,
    chunk = 60,
    view = 420,
    detail = 95,
  ) {
    this.scatter = new Scatter(c.assets, chunk, view, detail);
    this.group.add(this.scatter.group);
  }

  protected zoneStart(zone: string): number {
    const i = this.c.level.sections.findIndex((s) => s.zone === zone);
    return i < 0 ? this.c.path.length : (this.c.path.starts[i] as number);
  }

  /** Puts the moon ahead of the hero at path position `s`; angles in degrees. */
  protected moonAt(s: number, right: number, up: number): void {
    const heading = this.c.path.heading(Math.min(s, this.c.path.length)) + (right * Math.PI) / 180;
    const e = (up * Math.PI) / 180;
    G.uMoonDir.value.set(Math.sin(heading) * Math.cos(e), Math.sin(e), -Math.cos(heading) * Math.cos(e)).normalize();
  }

  protected zone(s: number): string {
    return (this.c.level.sections[this.c.path.section(s)] as { zone: string }).zone;
  }

  /** World position of a point in path space. */
  protected at(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    this.c.path.point(s, x, y, out);
    return out;
  }

  /**
   * How far a decoration at `s` reaches into the space that has to stay free: the way of the hero and,
   * where there are tasks, also the view from above it to the answers. 0 = not at all.
   */
  protected inTheWay(model: string, s: number, place: THREE.Matrix4): number {
    const { path, level } = this.c;
    const f = path.frame(s, this.frame);
    const asked = level.sections.some((section, i) => {
      const start = path.starts[i] as number;
      return section.challenges?.length && s > start - 12 && s < start + section.length + 30;
    });
    const top = f.height + (asked ? 2 : 0);
    let deepest = 0;
    for (const point of this.outline(model)) {
      const p = this.v.copy(point).applyMatrix4(place);
      const dx = p.x - f.px;
      const dy = p.y - f.py;
      const dz = p.z - f.pz;
      const x = dx * f.rx + dy * f.ry + dz * f.rz;
      const y = dx * f.ux + dy * f.uy + dz * f.uz;
      deepest = Math.max(deepest, Math.min(f.width - Math.abs(x), top - y, f.height + y));
    }
    return deepest;
  }

  private readonly outlines = new Map<string, readonly THREE.Vector3[]>();

  /** Some hundred points on the surface of a model. */
  private outline(model: string): readonly THREE.Vector3[] {
    const known = this.outlines.get(model);
    if (known) return known;
    const parts = this.c.assets.parts(model);
    const step = Math.ceil(parts.reduce((n, part) => n + part.geometry.getAttribute('position').count, 0) / 400);
    const points: THREE.Vector3[] = [];
    for (const { geometry, matrix } of parts) {
      const position = geometry.getAttribute('position');
      for (let i = 0; i < position.count; i += step) points.push(new THREE.Vector3().fromBufferAttribute(position, i).applyMatrix4(matrix));
    }
    this.outlines.set(model, points);
    return points;
  }

  protected lamp(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power = 1, flicker = 0, halo = 0): void {
    const tone = new THREE.Color(color);
    this.c.lamps.add({ position: position.clone(), color: tone.clone().multiplyScalar(power), radius, flicker });
    if (halo > 0) this.glows.push({ position: position.clone(), size: halo, color: tone.clone().multiplyScalar(0.8) });
  }

  protected finish(): void {
    this.scatter.build(this.c.quality.shadows ? this.c.shadow : undefined);
    // Halos in stretches, so that they are culled with the rest.
    const byPlace = new Map<string, Glow[]>();
    for (const glow of this.glows) {
      const key = `${Math.round(glow.position.x / 120)}|${Math.round(glow.position.z / 120)}`;
      const list = byPlace.get(key) ?? [];
      list.push(glow);
      byPlace.set(key, list);
    }
    for (const list of byPlace.values()) this.group.add(glowField(list));
  }

  /** Draws a mirror image with the light models. */
  protected reflect(draw: () => void): void {
    this.scatter.mirror(true);
    draw();
    this.scatter.mirror(false);
  }

  protected model(name: string, variant = ''): THREE.Object3D {
    const object = dress(this.c.assets.clone(name), variant);
    object.position.set(0, 0, 0);
    return object;
  }

  obstacle(_e: Entity): THREE.Object3D | null {
    return null;
  }

  update(_dt: number, flight: Flight, _camera: THREE.PerspectiveCamera): void {
    this.scatter.update(flight.s);
  }

  cue(_name: string, _flight: Flight): void {}

  event(_event: FlightEvent, _flight: Flight): void {}

  dispose(): void {
    this.scatter.dispose();
    this.group.traverse((node) => {
      if (node instanceof THREE.Mesh && node.userData.own) (node.geometry as THREE.BufferGeometry).dispose();
    });
  }
}

/**
 * Ground that follows the flight path: rows along the path, columns across it. `height` gives the
 * height relative to `base` for a place in path space (s, x).
 */
export interface RibbonOptions {
  from: number;
  to: number;
  step: number;
  /** Distances from the path at which the columns lie, from left to right. */
  columns: readonly number[];
  /** World height. */
  height(s: number, x: number): number;
  tint?(x: number, y: number, z: number, slope: number, s: number, across: number): THREE.Color;
  material?: THREE.Material;
  /** Rows in one mesh. */
  chunk?: number;
  /** Texture coordinates in units, for materials with tiling textures. */
  uv?: boolean;
  /** Extra attribute with one number for each vertex. */
  extra?: { name: string; value(s: number, x: number, y: number): number };
}

export interface RibbonPart {
  mesh: THREE.Mesh;
  start: number;
  end: number;
}

export function ribbon(path: FlightPath, options: RibbonOptions): RibbonPart[] {
  const { from, to, step, columns, height, chunk = 20 } = options;
  const parts: RibbonPart[] = [];
  const f = emptyFrame();
  const n = columns.length;
  const rowsAll = Math.ceil((to - from) / step);
  const tint = options.tint ?? defaultTint;
  // Positions with a border of one row, for the normals.
  const points: Float32Array[] = [];
  for (let j = -1; j <= rowsAll + 1; j++) {
    const s = from + j * step;
    path.frame(s, f);
    const l = Math.hypot(f.rx, f.rz) || 1;
    const row = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const x = columns[i] as number;
      row[i * 3] = f.px + (f.rx / l) * x;
      row[i * 3 + 1] = height(s, x);
      row[i * 3 + 2] = f.pz + (f.rz / l) * x;
    }
    points.push(row);
  }
  const p = (j: number, i: number, out: THREE.Vector3): THREE.Vector3 => {
    const row = points[j + 1] as Float32Array;
    const k = Math.min(n - 1, Math.max(0, i)) * 3;
    return out.set(row[k] as number, row[k + 1] as number, row[k + 2] as number);
  };
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const d = new THREE.Vector3();
  for (let start = 0; start < rowsAll; start += chunk) {
    const rows = Math.min(chunk, rowsAll - start);
    const position = new Float32Array((rows + 1) * n * 3);
    const normal = new Float32Array((rows + 1) * n * 3);
    const color = new Float32Array((rows + 1) * n * 3);
    const extra = options.extra ? new Float32Array((rows + 1) * n) : null;
    for (let j = 0; j <= rows; j++) {
      const s = from + (start + j) * step;
      for (let i = 0; i < n; i++) {
        const k = (j * n + i) * 3;
        const x = columns[i] as number;
        p(start + j, i, a);
        position.set([a.x, a.y, a.z], k);
        p(start + j + 1, i, b).sub(p(start + j - 1, i, c));
        p(start + j, i + 1, c).sub(p(start + j, i - 1, d));
        c.cross(b).normalize();
        if (c.y < 0) c.negate();
        normal.set([c.x, c.y, c.z], k);
        const tone = tint(a.x, a.y, a.z, 1 - c.y, s, x);
        color.set([tone.r, tone.g, tone.b], k);
        if (extra) extra[j * n + i] = (options.extra as { value(s: number, x: number, y: number): number }).value(s, x, a.y);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < n - 1; i++) {
        const q = j * n + i;
        index.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
    geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
    if (extra) geometry.setAttribute((options.extra as { name: string }).name, new THREE.BufferAttribute(extra, 1));
    if (options.uv) {
      const uv = new Float32Array((rows + 1) * n * 2);
      for (let i = 0; i < (rows + 1) * n; i++) {
        uv[i * 2] = position[i * 3] as number;
        uv[i * 2 + 1] = position[i * 3 + 2] as number;
      }
      geometry.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    }
    geometry.setIndex(index);
    geometry.computeBoundingSphere();
    const mesh = new THREE.Mesh(geometry, options.material ?? groundMaterial());
    mesh.userData.own = true;
    parts.push({ mesh, start: from + start * step, end: from + (start + rows) * step });
  }
  return parts;
}

/** Colours and haze of a zone; the stage blends from one to the next. */
export interface Mood {
  ambientTop: THREE.ColorRepresentation;
  ambientBottom: THREE.ColorRepresentation;
  moon: THREE.ColorRepresentation;
  moonPower: number;
  hazeLow: THREE.ColorRepresentation;
  hazeHigh: THREE.ColorRepresentation;
  hazeMoon: THREE.ColorRepresentation;
  haze: number;
  mist: number;
  mistHeight: number;
  mistFall: number;
  exposure?: number;
}

const colorA = new THREE.Color();

/** Moves the shared light towards a mood; `k` = 1 sets it at once. */
export function blendMood(mood: Mood, k: number, post: Post): void {
  const to = (target: THREE.Color, value: THREE.ColorRepresentation, power = 1): void => {
    target.lerp(colorA.set(value).multiplyScalar(power), k);
  };
  to(G.uAmbientTop.value, mood.ambientTop);
  to(G.uAmbientBottom.value, mood.ambientBottom);
  to(G.uMoonColor.value, mood.moon, mood.moonPower);
  to(G.uHazeLow.value, mood.hazeLow);
  to(G.uHazeHigh.value, mood.hazeHigh);
  to(G.uHazeMoon.value, mood.hazeMoon);
  const h = G.uHaze.value;
  h.x += (mood.haze - h.x) * k;
  h.y += (mood.mist - h.y) * k;
  h.z += (mood.mistHeight - h.z) * k;
  h.w += (mood.mistFall - h.w) * k;
  post.settings.exposure += ((mood.exposure ?? 1) - post.settings.exposure) * k;
}

/** Rolling ground: a height function sampled into chunks of a grid, with grass, earth and rock. */
export interface GroundOptions {
  height(x: number, z: number): number;
  /** Area in world units. */
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  step: number;
  /** Side of a chunk in cells. */
  cells?: number;
  tint?(x: number, y: number, z: number, slope: number): THREE.Color;
}

export function ground(options: GroundOptions, shadow?: MoonShadow): THREE.Group {
  const { height, minX, maxX, minZ, maxZ, step, cells = 32 } = options;
  const group = new THREE.Group();
  const nx = Math.ceil((maxX - minX) / step / cells);
  const nz = Math.ceil((maxZ - minZ) / step / cells);
  const material = groundMaterial();
  const tint = options.tint ?? defaultTint;
  for (let cz = 0; cz < nz; cz++) {
    for (let cx = 0; cx < nx; cx++) {
      const n = cells + 1;
      const position = new Float32Array(n * n * 3);
      const normal = new Float32Array(n * n * 3);
      const color = new Float32Array(n * n * 3);
      const x0 = minX + cx * cells * step;
      const z0 = minZ + cz * cells * step;
      const h = new Float32Array((n + 2) * (n + 2));
      for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) h[(j + 1) * (n + 2) + i + 1] = height(x0 + i * step, z0 + j * step);
      const H = (i: number, j: number): number => h[(j + 1) * (n + 2) + i + 1] as number;
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const k = (j * n + i) * 3;
          const x = x0 + i * step;
          const z = z0 + j * step;
          const y = H(i, j);
          position.set([x, y, z], k);
          const gx = (H(i - 1, j) - H(i + 1, j)) / (2 * step);
          const gz = (H(i, j - 1) - H(i, j + 1)) / (2 * step);
          const l = Math.hypot(gx, 1, gz);
          normal.set([gx / l, 1 / l, gz / l], k);
          // Hollows are darker.
          const hollow = (H(i - 1, j) + H(i + 1, j) + H(i, j - 1) + H(i, j + 1)) / 4 - y;
          const c = tint(x, y, z, 1 - 1 / l);
          const ao = Math.min(1.12, Math.max(0.55, 1 - hollow * 0.35));
          color.set([c.r * ao, c.g * ao, c.b * ao], k);
        }
      }
      const index: number[] = [];
      for (let j = 0; j < cells; j++) {
        for (let i = 0; i < cells; i++) {
          const a = j * n + i;
          index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.BufferAttribute(normal, 3));
      geometry.setAttribute('color', new THREE.BufferAttribute(color, 3));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.own = true;
      group.add(mesh);
      void shadow;
    }
  }
  return group;
}

const grassA = new THREE.Color('#3f7a4a');
const grassB = new THREE.Color('#6d9a4e');
const earth = new THREE.Color('#6b5a48');
const cliff = new THREE.Color('#7a7690');
const shade = new THREE.Color();

function defaultTint(x: number, y: number, z: number, slope: number): THREE.Color {
  const n = fbm(x * 0.02, 0, z * 0.02, 3) * 0.5 + 0.5;
  shade.copy(grassA).lerp(grassB, n);
  shade.lerp(earth, smooth(0.55, 0.8, fbm(x * 0.045 + 9, 0, z * 0.045, 2) * 0.5 + 0.5) * 0.6);
  shade.lerp(cliff, smooth(0.16, 0.34, slope));
  void y;
  return shade;
}

/** Ground shader = the rock surface with world-space UVs and a mix of moss and rock textures. */
let groundShared: THREE.ShaderMaterial | null = null;
function groundMaterial(): THREE.ShaderMaterial {
  groundShared ??= (() => {
    const base = surface('ground', 'terrain');
    return base;
  })();
  return groundShared;
}

/** Forgets shared materials when textures are reloaded (tests). */
export function resetScenery(): void {
  groundShared = null;
}
