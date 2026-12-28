import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { emptyFrame, type FlightPath } from '../../core/path';
import { LAMP_COUNT } from '../globals';
import { surface } from '../surface';
import { letters, spills, strata } from './blot-print';

/**
 * The burrow of Captain Kaňka: round rooms on a string, dug by a mole that eats paper. The walls show the layers of
 * old post, where they lie flat one sees the letters themselves, and everywhere somebody has spilled ink.
 *
 * Everything is measured from the way: `x` to the right, `y` straight up.
 */

/** A cave that opens to the side, or a dome over the way: its middle and its three radii. */
export interface Bay {
  s: number;
  x: number;
  y: number;
  long: number;
  wide: number;
  tall: number;
}

export interface Hollow {
  half: number;
  top: number;
  /** Height of the floor, below the way. */
  floor: number;
  bays?: readonly Bay[];
  /** How crumpled the walls are. */
  rough?: number;
  /** So far the drifts of paper climb up the walls. */
  heap?: number;
  /** So long it takes from the narrow place at its ends to the full width. */
  ramp?: number;
}

/** A candle or a lamp, whose light is kept in the walls: so they glow however far away they are. */
export interface Light {
  at: THREE.Vector3;
  color: THREE.Color;
  reach: number;
}

/** A part of the burrow. Between two parts it gets narrow. */
export interface Reach {
  from: number;
  to: number;
  hollow: Hollow;
  /** The narrow place at its end; without one the next part follows directly. */
  neck?: Neck | null;
  /** The one at its beginning, where no other part of the burrow comes before it. */
  entry?: Neck | null;
}
export interface Neck {
  half: number;
  top: number;
  floor: number;
}
export const NECK: Neck = { half: 16.4, top: 12.6, floor: -10.4 };
/** Where the barrel of the pen begins or ends: as round as that. */
export const MOUTH: Neck = { half: 17, top: 17, floor: -17.4 };

const smooth = (t: number): number => {
  const k = Math.min(1, Math.max(0, t));
  return k * k * (3 - 2 * k);
};
const mix = (a: number, b: number, t: number): number => a + (b - a) * t;

/** Directions of the creases. */
const FOLDS = [[0.061, 0.043, -0.052, 0.13], [-0.047, 0.078, 0.036, 0.71], [0.082, -0.031, 0.066, 0.37], [-0.071, -0.064, -0.058, 0.92], [0.024, 0.113, -0.091, 0.55]] as const;
/** Crumpled paper: folded again and again, 0 to 1. */
function crumple(x: number, y: number, z: number): number {
  let h = 0;
  for (const [a, b, c, d] of FOLDS) {
    const t = h * 0.6 + x * a + y * b + z * c + d;
    h = Math.abs((t - Math.floor(t)) * 2 - 1);
  }
  return h;
}

interface Profile {
  half: number;
  top: number;
  floor: number;
  rough: number;
  heap: number;
  bays: readonly Bay[];
  /** Half the width of the floor, on the left and on the right. */
  sides: readonly [number, number];
}

export interface Wall {
  p: THREE.Vector3;
  /** Out of the wall, into the room. */
  n: THREE.Vector3;
  x: number;
  y: number;
}

export class Burrow {
  private readonly f = emptyFrame();

  constructor(
    private readonly path: FlightPath,
    private readonly reaches: readonly Reach[],
  ) {}

  /** A place beside the way, straight up from it. */
  spot(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    const f = this.path.frame(s, this.f);
    return out.set(f.px + f.rx * x, f.py + y, f.pz + f.rz * x);
  }

  private profile(s: number): Profile {
    const i = Math.max(0, this.reaches.findIndex((r) => s < r.to));
    const reach = (s >= (this.reaches.at(-1) as Reach).to ? this.reaches.at(-1) : this.reaches[i]) as Reach;
    const { hollow, from, to } = reach;
    const before = this.reaches[this.reaches.indexOf(reach) - 1];
    let { half, top, floor } = hollow;
    const { rough = 1, heap = 2.4, ramp = 34, bays = [] } = hollow;
    const pinch = (neck: Neck | null | undefined, far: number, other: Hollow | undefined): void => {
      const k = smooth(far / ramp);
      if (neck) {
        half = mix(neck.half, half, k);
        top = mix(neck.top, top, k);
        floor = mix(neck.floor, floor, k);
      } else if (other) {
        // Two parts of the same room.
        const w = 0.5 + 0.5 * k;
        half = mix(other.half, half, w);
        top = mix(other.top, top, w);
        floor = mix(other.floor, floor, w);
      }
    };
    if (reach.entry) pinch(reach.entry, s - from, undefined);
    else if (before) pinch(before.neck, s - from, before.hollow);
    const next = this.reaches[this.reaches.indexOf(reach) + 1];
    if (next || reach.neck) pinch(reach.neck, to - s, next?.hollow);
    const sides: [number, number] = [half, half];
    for (const b of bays) {
      const d = (s - b.s) / b.long;
      const h = (floor - b.y) / b.tall;
      const left = 1 - d * d - h * h;
      if (left <= 0) continue;
      const w = b.wide * Math.sqrt(left);
      sides[0] = Math.max(sides[0], w - b.x);
      sides[1] = Math.max(sides[1], w + b.x);
    }
    return { half, top, floor, rough, heap, bays, sides };
  }

  /** How far it is from the way to the wall, in the direction of the angle `a` (0 = right, a quarter turn = up). */
  private reach(s: number, a: number, q: Profile): number {
    const [c, n] = [Math.cos(a), Math.sin(a)];
    const tall = n > 0 ? q.top : -q.floor * 1.5;
    let r = (Math.abs(c / q.half) ** 2.5 + Math.abs(n / tall) ** 2.5) ** (-1 / 2.5);
    for (const b of q.bays) {
      const d = (s - b.s) / b.long;
      if (Math.abs(d) >= 1) continue;
      const k = Math.sqrt(1 - d * d);
      const [w, h] = [b.wide * k, b.tall * k];
      const A = (c / w) ** 2 + (n / h) ** 2;
      const B = (c * b.x) / (w * w) + (n * b.y) / (h * h);
      const C = (b.x / w) ** 2 + (b.y / h) ** 2 - 1;
      const disc = B * B - A * C;
      if (disc <= 0) continue;
      const root = Math.sqrt(disc);
      // The cave has to begin inside of what is dug already.
      if ((B - root) / A > r) continue;
      const far = (B + root) / A;
      if (far > r) r = far + 1.2 * Math.exp(-(far - r) / 5);
    }
    return r;
  }

  /** The wall (or the floor) at an angle around the way. */
  wall(s: number, a: number, out: THREE.Vector3, given?: Profile): { x: number; y: number; deep: number } {
    const q = given ?? this.profile(s);
    const [c, n] = [Math.cos(a), Math.sin(a)];
    let r = this.reach(s, a, q);
    this.spot(s, c * r, n * r, out);
    const steep = 1 - Math.abs(n) ** 3;
    const big = fbm(out.x * 0.021, out.y * 0.03, out.z * 0.021, 3);
    const folds = crumple(out.x, out.y, out.z);
    // Layers of the paper that stick out more or less.
    const ledge = Math.sin(out.y * 0.52 + 2.2 * Math.sin(out.y * 0.17)) * 0.5 + Math.sin(out.y * 1.31 + s * 0.013) * 0.28;
    const size = Math.min(1, r / 34) * 0.55 + 0.45;
    const deep = q.rough * size * (big * 4.6 + (folds - 0.5) * 3.4 + ledge * steep * 1.5);
    r += Math.max(deep, -r * 0.16);
    let x = c * r;
    let y = n * r;
    // The floor, and the drifts of paper on it.
    const wide = q.sides[x < 0 ? 0 : 1] as number;
    const edge = Math.min(1.1, Math.max(0, Math.abs(x) - wide * 0.52) / (wide * 0.48));
    const drift = q.floor + q.heap * edge * edge * (0.75 + 0.5 * fbm(out.x * 0.05, 3, out.z * 0.05, 2)) + q.rough * 0.32 * (crumple(out.x * 2.1, 0, out.z * 2.1) - 0.5) * smooth(Math.abs(x) / 9);
    if (y < drift) {
      if (n < 0) x = (c / n) * drift;
      y = drift;
    }
    this.spot(s, x, y, out);
    return { x, y, deep };
  }

  /** The wall with the direction in which it looks. */
  face(s: number, a: number): Wall {
    const [p, u, v] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const { x, y } = this.wall(s, a, p);
    const at = new THREE.Vector3();
    this.wall(s + 2, a, u);
    u.sub(this.wall(s - 2, a, at) && at);
    this.wall(s, a + 0.05, v);
    v.sub(this.wall(s, a - 0.05, at) && at);
    return { p, n: u.cross(v).normalize().negate(), x, y };
  }

  /** The angle at which the wall stands at a height, on the right (1) or on the left (-1). */
  angle(s: number, y: number, side: number): number {
    const q = this.profile(s);
    let [low, high] = [-1.45, 1.55];
    const at = new THREE.Vector3();
    for (let i = 0; i < 14; i++) {
      const mid = (low + high) / 2;
      if (this.wall(s, side > 0 ? mid : Math.PI - mid, at, q).y < y) low = mid;
      else high = mid;
    }
    return side > 0 ? (low + high) / 2 : Math.PI - (low + high) / 2;
  }

  /** The floor under a place beside the way. */
  floor(s: number, x: number): number {
    const q = this.profile(s);
    const at = new THREE.Vector3();
    return this.wall(s, Math.atan2(q.floor, x), at, q).y;
  }

  /** The largest free space at `s`. */
  size(s: number): { half: number; top: number; floor: number } {
    return this.profile(s);
  }

  /** The light of all lamps at a place of the wall. */
  private lit(lights: readonly Light[], p: THREE.Vector3, n: THREE.Vector3, out: THREE.Color): THREE.Color {
    out.setRGB(0, 0, 0);
    for (const { at, color, reach: near } of lights) {
      // Kept light reaches farther than what a lamp gives to the things around it.
      const reach = near * 1.35;
      const [x, y, z] = [at.x - p.x, at.y - p.y, at.z - p.z];
      const d = Math.hypot(x, y, z);
      if (d >= reach) continue;
      const k = 1 - d / reach;
      const wrap = Math.max(0, ((n.x * x + n.y * y + n.z * z) / (d + 0.01)) * 0.72 + 0.28);
      const power = k * k * wrap * (1.9 + 6 / (1 + d * d * 0.02));
      out.r += color.r * power;
      out.g += color.g * power;
      out.b += color.b * power;
    }
    return out;
  }

  build(from: number, to: number, material: THREE.Material, lights: readonly Light[], { step = 2.6, around = 84, chunk = 22 } = {}): { mesh: THREE.Mesh; start: number; end: number }[] {
    const rows = Math.max(1, Math.round((to - from) / step));
    const by = (to - from) / rows;
    const columns = around + 1;
    const points = new Float32Array((rows + 3) * columns * 3);
    const deeps = new Float32Array((rows + 3) * columns);
    const at = new THREE.Vector3();
    for (let j = -1; j <= rows + 1; j++) {
      const s = from + j * by;
      const q = this.profile(s);
      for (let i = 0; i < columns; i++) {
        // The seam lies on the ceiling.
        const { deep } = this.wall(s, Math.PI / 2 + (i / around) * Math.PI * 2, at, q);
        const k = (j + 1) * columns + i;
        points.set([at.x, at.y, at.z], k * 3);
        deeps[k] = deep;
      }
    }
    const get = (j: number, i: number, out: THREE.Vector3): THREE.Vector3 => out.fromArray(points, ((j + 1) * columns + ((i + around) % around)) * 3);
    const [a, b, c, d] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
    const parts: { mesh: THREE.Mesh; start: number; end: number }[] = [];
    const glow = new THREE.Color();
    const f = emptyFrame();
    for (let first = 0; first < rows; first += chunk) {
      const [begin, end] = [this.path.frame(from + first * by, emptyFrame()), this.path.frame(from + (first + chunk) * by, f)];
      const near = lights.filter(({ at: { x, z }, reach }) => {
        // Only what can reach this piece.
        const long = Math.hypot(end.px - begin.px, end.pz - begin.pz);
        return Math.hypot(x - (begin.px + end.px) / 2, z - (begin.pz + end.pz) / 2) < reach + long / 2 + 95;
      });
      const count = Math.min(chunk, rows - first);
      const position: number[] = [];
      const normal: number[] = [];
      const color: number[] = [];
      const uv: number[] = [];
      const index: number[] = [];
      for (let j = first; j <= first + count; j++) {
        for (let i = 0; i < columns; i++) {
          get(j, i, a);
          position.push(a.x, a.y, a.z);
          get(j + 1, i, b).sub(get(j - 1, i, c));
          get(j, i + 1, c).sub(get(j, i - 1, d));
          c.cross(b).normalize();
          normal.push(c.x, c.y, c.z);
          this.lit(near, a, c, glow);
          color.push(glow.r, glow.g, glow.b);
          // Dark where it is deep, and high above and far below the way.
          const y = a.y - this.path.frame(from + j * by, f).py;
          const depth = Math.min(1.12, Math.max(0.4, 0.94 - (deeps[(j + 1) * columns + i] as number) * 0.085));
          uv.push(from + j * by, depth * (1 - 0.62 * smooth((y - 9) / 30)) * (1 - 0.35 * smooth((-y - 7) / 14)));
        }
      }
      for (let j = 0; j < count; j++) {
        for (let i = 0; i < around; i++) {
          const q = j * columns + i;
          index.push(q, q + 1, q + columns, q + 1, q + columns + 1, q + columns);
        }
      }
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
      geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
      geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      geometry.setIndex(index);
      geometry.computeBoundingSphere();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.userData.own = true;
      parts.push({ mesh, start: from + first * by, end: from + (first + count) * by });
    }
    return parts;
  }
}

/** What the walls of a room are made of. */
export interface Paper {
  /** Colour of the crumpled paper, and of what lies on the floor. */
  wall?: string;
  floor?: string;
  /** How much ink has been spilled, 0 to 1. */
  ink?: number;
  /** How many letters stick to the walls. They are most where there is light. */
  written?: number;
  /** Colour of the light at the edge of the ink. */
  rim?: string;
}

export function paper(name: string, { wall = '#6a5260', floor = '#4a3a50', ink = 0.4, written = 0.3, rim = '#3a34ff' }: Paper): THREE.ShaderMaterial {
  const material = surface('cloth', `den-${name}`);
  if (material.uniforms.uStrata) return material;
  Object.assign(material.uniforms, {
    uStrata: { value: strata() },
    uPost: { value: letters() },
    uSpill: { value: spills() },
    uWallTone: { value: new THREE.Color(wall) },
    uFloorTone: { value: new THREE.Color(floor) },
    uRim: { value: new THREE.Color(rim) },
    uDen: { value: new THREE.Vector2(ink, written) },
  });
  material.side = THREE.FrontSide;
  material.fragmentShader = material.fragmentShader
    // The lamps are in the walls already.
    .replace('vec3 lightSurface(', 'vec3 candleLight = vec3(0.0);\nvec3 lightSurface(')
    .replace('lampLight(p, N) * (0.55 + 0.45 * ao)', 'candleLight')
    .replace(
      'void main() {',
      /* glsl */ `uniform sampler2D uStrata, uPost, uSpill;
uniform vec3 uWallTone, uFloorTone, uRim;
uniform vec2 uDen;
/** A picture with its height in the fourth channel: colour, and the slope of what lies there. */
vec3 relief(sampler2D map, vec2 at, vec2 dx, vec2 dy, inout vec2 slope) {
  const vec2 e = vec2(1.8 / 1024.0, 0.0);
  vec4 c = textureGrad(map, at, dx, dy);
  slope = c.a - vec2(textureGrad(map, at + e.xy, dx, dy).a, textureGrad(map, at + e.yx, dx, dy).a);
  return c.rgb;
}
void main() {`,
    )
    .replace(
      '#ifdef INSECT_EYE',
      /* glsl */ `vec3 plainN = N;
  float bright = dot(vC, vec3(0.36, 0.42, 0.22));
  float rag = texture2D(uNoise, vec2(vT.x, vW.y) * 0.031).g - 0.5;
  bool lying = abs(plainN.y) + rag * 0.24 > 0.64;
  vec2 at = lying ? vW.xz : vec2(vT.x, vW.y), dx = dFdx(at), dy = dFdy(at), slope;
  // Three kinds of paper: crumpled and plain nearly everywhere, letters where somebody has a light, layers in between.
  float where = texture2D(uNoise, at * 0.0067 + 0.13).r + rag * 0.1;
  float want = uDen.y * (0.35 + 0.65 * smoothstep(0.1, 1.1, bright));
  bool post = where < 0.3 + want * 0.36;
  bool layers = !lying && !post && where > 0.52;
  vec3 picture;
  if (layers) { const vec2 k = vec2(1.0 / 32.0, 1.0 / 26.0); picture = relief(uStrata, at * k, dx * k, dy * k, slope) * 2.5; }
  else { const float k = 1.0 / 40.0; picture = relief(uPost, at * k, dx * k, dy * k, slope) * 1.7; }
  // The plain paper keeps the folds, but not the picture.
  if (!post && !layers) picture = vec3(1.0, 0.92, 0.8) * (0.62 + 0.6 * texture2D(uNoise, at * 0.05).r);
  float border = post ? 1.0 : clamp(min(abs(where - 0.3 - want * 0.36) * 34.0, lying ? 1.0 : abs(where - 0.52) * 40.0), 0.0, 1.0);
  color = picture * (0.62 + 0.38 * border) * mix(uWallTone, uFloorTone, lying && plainN.y > 0.0 ? 1.0 : 0.0);
  ao = vT.y;
  // Around the candles the light trembles.
  candleLight = vC * (0.9 + 0.2 * texture2D(uNoise, vec2(vT.x * 0.004, uTime * 0.11)).g);
  {
    vec3 U = lying ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-plainN.z, 0.0, plainN.x) + 1e-4);
    vec3 V = lying ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    N = normalize(plainN + (U * slope.x + V * slope.y) * 5.0);
    candleLight *= clamp(1.0 + (slope.x + slope.y) * 2.6, 0.55, 1.6);
  }
  // Ink: round, thick and wet, with a light at its edge as if it were alive.
  {
    const vec2 e = vec2(1.0 / 512.0, 0.0);
    vec2 k = at / (lying ? 74.0 : 62.0);
    vec4 s0 = texture2D(uSpill, k), s1 = texture2D(uSpill, k + e.xy), s2 = texture2D(uSpill, k + e.yx);
    float h = lying ? s0.r : max(s0.r, s0.g), hx = lying ? s1.r : max(s1.r, s1.g), hy = lying ? s2.r : max(s2.r, s2.g);
    float there = smoothstep(1.0 - uDen.x, 1.12 - uDen.x, texture2D(uNoise, at * 0.0053 + 0.61).r + 0.3);
    float wet = smoothstep(0.44, 0.52, h * there);
    vec3 U = lying ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-plainN.z, 0.0, plainN.x) + 1e-4), V = lying ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    vec3 round = normalize(plainN - (U * (hx - h) + V * (hy - h)) * 9.0 * smoothstep(0.95, 0.5, h));
    N = normalize(mix(N, round, wet));
    color = mix(color, vec3(0.016, 0.02, 0.1), wet);
    f.gloss = mix(f.gloss, 90.0, wet); f.shine = mix(f.shine, 1.5, wet); f.mirror = mix(f.mirror, 0.9, wet); f.rim = mix(f.rim, 1.0, wet);
    float alive = smoothstep(0.52, 0.68, texture2D(uNoise, at * 0.011 + vec2(0.3, uTime * 0.004)).r);
    float edge = exp(-abs(h * there - 0.5) * 17.0) * step(0.2, h * there);
    glowing += uRim * (edge * (0.24 + 0.5 * alive) + wet * alive * 0.1 * (1.0 + sin(uTime * 0.9 + at.x * 0.2)));
    // Candles in the wet surface.
    vec3 R = reflect(normalize(vW - cameraPosition), N);
    float gleam = 0.0;
    for (int i = 0; i < ${LAMP_COUNT}; i++) {
      vec3 l = uLampPos[i].xyz - vW; float d = length(l);
      gleam = max(gleam, smoothstep(0.965, 0.995, dot(R, l / (d + 0.01))) * clamp(1.4 - d / uLampPos[i].w, 0.0, 1.0));
    }
    glowing += vec3(1.0, 0.74, 0.42) * gleam * wet * 0.9;
  }
  #ifdef INSECT_EYE`,
    );
  material.needsUpdate = true;
  return material;
}
