import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import type { Point, Tone } from '../mesher';
import { surface } from '../surface';
import { type Print, PRINTS, prints, REPEAT } from './paper-print';
import type { Line, Place } from './paper-shapes';

/**
 * Paper: a workshop that cuts sheets out of outlines, folds them and puts them together, and the shader that
 * unfolds them. Whatever is built here stands as it looks when it is open. The shader folds it flat again,
 * as long as the hero is far away, and lets it rise when he comes near: first the whole picture, then the
 * leaves of a tree one by one, then what is folded in the middle.
 */

const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------- the light

/**
 * Lamps stand between the layers, hundreds of them, as in a paper lantern theatre. Their light is painted into
 * one map of the whole land: a sheet takes what lies in front of it from the map, and what lies behind it
 * shines through if the paper is thin.
 */
export class LampMap {
  private readonly wide: number;
  private readonly deep: number;
  /** The light while it is being added up. */
  private sum: Float32Array;
  readonly texture: THREE.DataTexture;

  constructor(
    private readonly minX: number,
    private readonly minZ: number,
    maxX: number,
    maxZ: number,
    private readonly cell = 2.6,
  ) {
    this.wide = Math.ceil((maxX - minX) / cell);
    this.deep = Math.ceil((maxZ - minZ) / cell);
    this.sum = new Float32Array(this.wide * this.deep * 3);
    this.texture = new THREE.DataTexture(new Uint16Array(this.wide * this.deep * 4), this.wide, this.deep, THREE.RGBAFormat, THREE.HalfFloatType);
    this.texture.minFilter = this.texture.magFilter = THREE.LinearFilter;
  }

  /** From now on all papers take their light from this map. `dx`, `dz`: how far its land has been moved. */
  use(dx = 0, dz = 0): void {
    const { cell, wide, deep } = this;
    PAPER.uLamps.value = this.texture;
    PAPER.uLampBox.value.set(this.minX + dx, this.minZ + dz, 1 / (wide * cell), 1 / (deep * cell));
  }

  add(x: number, z: number, radius: number, color: THREE.Color): void {
    const { cell, wide, deep, sum } = this;
    const [cx, cz, r] = [(x - this.minX) / cell - 0.5, (z - this.minZ) / cell - 0.5, radius / cell];
    for (let j = Math.max(0, Math.ceil(cz - r)); j <= Math.min(deep - 1, cz + r); j++) {
      for (let i = Math.max(0, Math.ceil(cx - r)); i <= Math.min(wide - 1, cx + r); i++) {
        const d = ((i - cx) ** 2 + (j - cz) ** 2) / (r * r);
        if (d >= 1) continue;
        const k = (1 - d) ** 2.4;
        const at = (j * wide + i) * 3;
        sum[at] = (sum[at] as number) + color.r * k;
        sum[at + 1] = (sum[at + 1] as number) + color.g * k;
        sum[at + 2] = (sum[at + 2] as number) + color.b * k;
      }
    }
  }

  build(): void {
    const data = this.texture.image.data as Uint16Array;
    const one = THREE.DataUtils.toHalfFloat(1);
    for (let i = 0; i < this.wide * this.deep; i++) {
      for (let k = 0; k < 3; k++) data[i * 4 + k] = THREE.DataUtils.toHalfFloat(this.sum[i * 3 + k] as number);
      data[i * 4 + 3] = one;
    }
    this.texture.needsUpdate = true;
    // For a whole flight this is a lot of memory.
    this.sum = new Float32Array(0);
  }

  dispose(): void {
    this.texture.dispose();
    if (PAPER.uLamps.value === this.texture) PAPER.uLamps.value = null;
  }
}

/** What all papers share. */
export const PAPER = {
  uPrints: { value: null as THREE.DataArrayTexture | null },
  uLamps: { value: null as THREE.Texture | null },
  /** Corner of the map, and one through its size. */
  uLampBox: { value: new THREE.Vector4(0, 0, 1, 1) },
  /** Direction of flight on the ground. */
  uAhead: { value: new THREE.Vector2(0, -1) },
  /** So far ahead of the hero the world ends, because the next page has not been turned yet; and so far ahead things have risen. */
  uEnd: { value: new THREE.Vector2(1e5, 1e5) },
  /** How far from a sheet its light is looked up, how quickly it fades upwards, how sharply front and back are told apart. */
  uReach: { value: new THREE.Vector3(3.4, 0.062, 2.1) },
  /** Wind that makes the papers tremble: strength, and towards which side. */
  uGust: { value: new THREE.Vector2(0.4, 0) },
};

// ------------------------------------------------------------------------------ the shader

/**
 * Where a place of the world is in the picture. The way is thousands of units long; so far from the origin the usual
 * product of matrices loses so many digits that sheets which lie close together run into one another.
 */
export const GLSL_SEEN = /* glsl */ `
vec4 seen(vec3 w) { return projectionMatrix * vec4(mat3(viewMatrix) * (w - cameraPosition), 1.0); }
`;

const GLSL_FOLD = /* glsl */ `
uniform vec4 uRise;
uniform vec2 uAhead, uGust, uEnd;
/** From 0 to 1 with a little too much in between, as paper does it. */
float pop(float t) {
  if (t <= 0.0) return 0.0;
  if (t >= 1.0) return 1.0;
  float u = clamp((t - 0.46) / 0.54, 0.0, 1.0);
  return smoothstep(0.0, 0.62, t) + 0.13 * sin(u * 9.42478) * (1.0 - u);
}
float seedOf(vec3 p) { return fract(sin(dot(floor(p.xz * 2.0 + 0.5), vec2(12.9898, 78.233))) * 43758.5453); }
/** How far a thing with this root has opened: below 0 = flat, from 1 on = it stands. */
float openness(vec3 root, float seed) {
  #ifdef STILL
    return 1.0;
  #else
    vec2 off = root.xz - uHeroPos.xz;
    float ahead = dot(off, uAhead), aside = abs(dot(off, vec2(-uAhead.y, uAhead.x)));
    // Behind the edge up to which the book is open, things have only just begun to rise.
    return min((uRise.x + aside * uRise.z - seed * uRise.w - ahead) / uRise.y, (uEnd.y - ahead) / 34.0);
  #endif
}
void turnX(inout vec3 p, inout vec3 n, float a) {
  float c = cos(a), s = sin(a);
  p.yz = vec2(p.y * c - p.z * s, p.y * s + p.z * c);
  n.yz = vec2(n.y * c - n.z * s, n.y * s + n.z * c);
}
void turnY(inout vec3 p, inout vec3 n, float a) {
  float c = cos(a), s = sin(a);
  p.xz = vec2(p.x * c + p.z * s, p.z * c - p.x * s);
  n.xz = vec2(n.x * c + n.z * s, n.z * c - n.x * s);
}
/** aFold: direction of its leaf, height at which it is folded, how late it is, 1 = lies on the page. */
void unfold(inout vec3 p, inout vec3 n, float t, float seed) {
  if (aFold.w > 0.5) return;
  float tremble = (0.012 + 0.05 * uGust.x) * sin(uTime * (1.3 + seed) + seed * 40.0) + uGust.x * 0.02 * sin(uTime * 7.0 + p.y * 0.3 + seed * 9.0);
  #ifndef STILL
    if (t < 1.0) {
      float late = aFold.z * 0.22;
      float leaves = pop((t - 0.36 - late) / 0.42), knee = pop((t - 0.3 - late) / 0.48);
      if (aFold.x != 0.0) turnY(p, n, -(1.0 - leaves) * aFold.x);
      if (aFold.y > 0.0 && p.y > aFold.y) {
        p.y -= aFold.y;
        turnX(p, n, (1.0 - knee) * 2.98);
        p.y += aFold.y;
      }
      #ifdef HANG
        float down = pop(t / 0.8);
        p.y += (1.0 - down) * 34.0;
      #else
        turnX(p, n, -(1.0 - pop(t / 0.72)) * 1.555);
      #endif
    }
  #endif
  #ifdef FLAP
    // Wings: what is far from the middle goes up and down.
    float w = max(abs(p.x) - 0.5, 0.0), beat = sin(uTime * 6.5 + seed * 6.0);
    p.y += w * (0.25 + 0.72 * beat) - w * w * 0.05 * cos(uTime * 6.5 + seed * 6.0);
  #endif
  p.x += uGust.y * p.y * p.y * 0.004;
  p.z += tremble * p.y * 0.14;
}
`;

const VERTEX = /* glsl */ `
attribute vec3 color;
attribute vec4 aSheet, aFold;
${GLSL_SHARED}
varying vec3 vW, vN, vC;
varying vec2 vT;
varying vec4 vS;
varying float vH;
${GLSL_FOLD}
${GLSL_SEEN}
void main() {
  #ifdef USE_INSTANCING
    mat4 place = modelMatrix * instanceMatrix;
  #else
    mat4 place = modelMatrix;
  #endif
  vec3 root = place[3].xyz;
  // Single things may move, copies never do.
  #ifdef USE_INSTANCING
    float seed = seedOf(root);
  #else
    float seed = 0.5;
  #endif
  float t = openness(root, seed);
  vec3 p = position, n = normal;
  vC = color;
  vT = uv;
  vS = aSheet;
  #ifdef USE_INSTANCING_COLOR
    // The cut edges stay white, and stems and trunks keep their own colour.
    if (aSheet.z < 0.1 || aSheet.z > 1.5) vC *= instanceColor.rgb;
  #endif
  unfold(p, n, t, seed);
  vec4 w = place * vec4(p, 1.0);
  vH = aFold.w > 0.5 ? 0.0 : max(w.y - root.y, 0.0);
  #ifdef SHADE
    // The shadow: everything slides down along the light until it lies on the page. One leaf of a tree is enough.
    vec2 flat_ = normalize(uMoonDir.xz + vec2(1e-4, 0.0));
    w.xz -= flat_ * vH * 0.82;
    w.y = root.y + 0.09;
    if (abs(sin(aFold.x)) > 0.09 || aSheet.z > 0.5) w = vec4(root, 1.0);
  #endif
  vW = w.xyz;
  vN = normalize(mat3(place) * n);
  gl_Position = seen(w.xyz);
  // What lies under a page that has not been turned yet is not there.
  #ifndef FREE
  if (aSheet.z < 2.5 && dot(root.xz - uHeroPos.xz, uAhead) > uEnd.x) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
  #endif
}`;

/** How light falls on paper and through it. */
export const GLSL_PAPER = /* glsl */ `
uniform sampler2D uLamps;
uniform vec4 uLampBox;
uniform vec3 uReach;
/** Where many lamps stand together it gets warmer, but never glaring. */
vec3 mild(vec3 c, float k) { return c / (1.0 + k * max(c.r, max(c.g, c.b))); }
vec3 lampsAt(vec2 p) { return mild(texture2D(uLamps, (p - uLampBox.xy) * uLampBox.zw).rgb, 0.7) * 1.35; }
/** h: height above the page. thin: 1 = tissue paper. */
vec3 paperLight(vec3 color, vec3 p, vec3 N, float h, float thin, float glow) {
  float m = dot(N, uMoonDir);
  vec3 front = uMoonColor * max(m, 0.0) * 1.25 + ambientLight(N) * 1.5 + sparkLight(p, N);
  vec3 back = uMoonColor * max(-m, 0.0) * 1.1 + ambientLight(-N) * 0.6;
  vec2 o = N.xz * uReach.x;
  vec3 a = lampsAt(p.xz + o), b = lampsAt(p.xz - o);
  float la = dot(a, vec3(0.4, 0.4, 0.2)), lb = dot(b, vec3(0.4, 0.4, 0.2));
  float side = clamp(0.5 + uReach.z * (la - lb) / (la + lb + 0.04), 0.0, 1.0);
  float fall = exp(-h * uReach.y);
  front += a * fall * (0.2 + 1.6 * side);
  back += b * fall * (1.7 - 1.2 * side);
  // Light that has come through has the colour of the paper twice.
  return color * front + mild(color * (0.25 + 1.3 * color) * back * thin, 0.75) + color * glow;
}
`;

const FRAGMENT = /* glsl */ `
varying vec3 vW, vN, vC;
varying vec2 vT;
varying vec4 vS;
varying float vH;
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
${GLSL_PAPER}
uniform sampler2DArray uPrints;
uniform vec2 uAhead, uEnd;
#ifdef PICTURE
/** A large drawing instead of a print that repeats, and its size in units. */
uniform sampler2D uPicture;
uniform vec2 uWide;
#endif
void main() {
  #ifdef SHADE
    vec3 ray = vW - cameraPosition;
    float d = length(ray), thin = 1.0 - 0.45 * vS.y;
    float a = 0.62 * thin * (1.0 - smoothstep(0.0, 34.0, vH)) * (1.0 - hazeAmount(cameraPosition, ray / d, d));
    gl_FragColor = vec4(uAmbientBottom * 0.12, a);
    return;
  #endif
  vec3 N = normalize(vN);
  // Mirrored copies are wound the other way round, so the front of a sheet is the side that is seen.
  if (dot(N, cameraPosition - vW) < 0.0) N = -N;
  vec3 color = vC;
  float kind = vS.z;
  vec2 grain = vT;
  #ifdef PICTURE
    if (kind < 0.5) {
      vec4 drawn = texture2D(uPicture, vT);
      if (drawn.a < 0.5) discard;
      color *= drawn.rgb;
      grain *= uWide;
    }
  #endif
  if (kind > 2.5 && dot(vW.xz - uHeroPos.xz, uAhead) > uEnd.x) discard;
  #ifndef PICTURE
  if (kind < 0.5 || kind > 2.5) {
    // Printed: the number of the print, and behind the point how strong it is.
    float much = fract(vS.x) * 2.04;
    vec4 ink = texture(uPrints, vec3(vT / ${REPEAT.toFixed(1)}, floor(vS.x)));
    color *= mix(vec3(1.0), ink.rgb * 1.99, much);
    color = mix(color, vec3(0.86, 0.82, 0.74), ink.a * much);
  } else
  #endif
  if (kind > 1.5 && kind < 2.5) {
    // The edge of corrugated board: two smooth papers and a wavy one between them.
    float wave = abs(vT.y - 0.66 * sin(vT.x * 7.0));
    float ply = max(smoothstep(0.32, 0.2, wave), smoothstep(0.76, 0.86, abs(vT.y)));
    color *= mix(0.22, 1.12, ply);
  }
  vec4 rough = texture2D(uNoise, grain * 0.31), fine = texture2D(uNoise, grain * 1.73 + 0.37);
  // Fibres: short light and dark hairs in the paper.
  float hair = smoothstep(0.6, 0.72, texture2D(uNoise, vec2(grain.x * 0.9 + grain.y * 0.4, grain.y * 0.11 - grain.x * 0.07)).g);
  color *= 0.87 + 0.17 * rough.g + 0.1 * fine.g + 0.05 * hair;
  if (kind > 2.5) {
    // The page has been folded across the way, again and again.
    float k = fract(vT.y / 96.0), d = min(abs(k - 0.5), min(k, 1.0 - k)) * 96.0;
    color *= 0.95 + 0.08 * step(0.5, k);
    color *= 1.0 - 0.3 * exp(-d * d * 5.0) + 0.22 * exp(-(d - 0.7) * (d - 0.7) * 9.0) * step(k, 0.5);
  }
  vec3 lit = paperLight(color, vW, N, vH, vS.y, vS.w);
  gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
}`;

// ---------------------------------------------------------------------------- the materials

/**
 * Kinds of paper. `rise`: how far ahead a thing starts to stand up, on which way it does so, how much earlier
 * things far beside the way are, and how much later some of them.
 */
const KINDS = {
  /** What decorates the way. */
  near: { rise: [124, 58, 0.5, 26] },
  /** Large layers in the distance. */
  wide: { rise: [262, 96, 0.12, 40] },
  /** What is in the way stands long before anybody gets there. */
  hit: { rise: [168, 52, 0, 6] },
  /** Worlds that come and go in a few seconds. */
  quick: { rise: [92, 38, 0.25, 14] },
  /** Hangs from above and comes down; the second kind is in the way. */
  hung: { rise: [140, 60, 0.3, 26], defines: { HANG: 1 } },
  drop: { rise: [168, 52, 0, 6], defines: { HANG: 1 } },
  still: { rise: [0, 1, 0, 0], defines: { STILL: 1 } },
  /** Belongs to the book itself: it is there although no page has been turned yet. */
  book: { rise: [0, 1, 0, 0], defines: { STILL: 1, FREE: 1 } },
  wing: { rise: [0, 1, 0, 0], defines: { STILL: 1, FLAP: 1 } },
} as const satisfies Record<string, { rise: readonly [number, number, number, number]; defines?: Record<string, number> }>;
export type Kind = keyof typeof KINDS;

/** The material of a kind of paper, or of the shadows it throws on the page. For `Scatter` it is a variant of the cloth. */
export const variantOf = (kind: Kind, shade = false): string => `paper-${kind}${shade ? '-shade' : ''}`;

export function paper(kind: Kind, shade = false): THREE.ShaderMaterial {
  const material = surface('cloth', variantOf(kind, shade));
  if (material.uniforms.uPrints) return material;
  const look: { rise: readonly [number, number, number, number]; defines?: Record<string, number> } = KINDS[kind];
  PAPER.uPrints.value ??= prints();
  material.uniforms = { ...shared(), ...PAPER, uRise: { value: new THREE.Vector4(...look.rise) } };
  material.defines = { ...look.defines, ...(shade ? { SHADE: 1 } : {}) };
  material.vertexShader = VERTEX;
  material.fragmentShader = FRAGMENT;
  material.side = THREE.DoubleSide;
  if (shade) {
    material.transparent = true;
    material.depthWrite = false;
    material.polygonOffset = true;
    material.polygonOffsetFactor = -2;
    material.polygonOffsetUnits = -2;
  }
  material.needsUpdate = true;
  return material;
}

/** Paper with a large drawing of its own, `wide` x `tall` units. Its texture coordinates go from 0 to 1. */
export function pictured(kind: Kind, drawing: THREE.Texture, wide: number, tall: number): THREE.ShaderMaterial {
  const like = paper(kind);
  return new THREE.ShaderMaterial({
    name: 'picture', vertexShader: like.vertexShader, fragmentShader: like.fragmentShader, side: THREE.DoubleSide,
    defines: { ...(like.defines as Record<string, number>), PICTURE: 1 },
    uniforms: { ...like.uniforms, uPicture: { value: drawing }, uWide: { value: new THREE.Vector2(wide, tall) } },
  });
}

/** All kinds at once, so that they are compiled before the flight begins. */
export function readyPaper(): void {
  for (const kind of Object.keys(KINDS) as Kind[]) for (const shade of [false, true]) paper(kind, shade);
}

// ----------------------------------------------------------------------------- the workshop

export interface Sheet {
  tone: THREE.ColorRepresentation;
  print?: Print;
  /** Strength of the print, 0 to 1, and its size (1 = one repeat in 8 units). */
  ink?: number;
  size?: number;
  holes?: readonly Line[];
  /** Unprinted white edge along the scissors. */
  margin?: number;
  thick?: number;
  /** Where the origin of its line lies. */
  at?: Point;
  /** Direction it looks in: 0 = to the player, turned around the upright axis. Trees open like a fan. */
  leaf?: number;
  /** Lets light through: 0 = card, 1 = tissue paper. */
  thin?: number;
  /** Shines by itself. */
  glow?: number;
  /** Folded at this height as long as it is closed. */
  knee?: number;
  /** Opens later than the others, 0 to 1. */
  late?: number;
  /** Keeps its colour when a copy of the model gets a tint. */
  own?: boolean;
  /** Colour of the cut edge. */
  edge?: THREE.ColorRepresentation;
  /** Corrugated board: the waves are seen in the edge. */
  board?: boolean;
  /** Light at the foot and at the top. */
  shade?: readonly [number, number];
}

/** What folded pieces without a cut edge know of all that. */
type Plain = Pick<Sheet, 'tone' | 'print' | 'ink' | 'size' | 'thin' | 'glow' | 'leaf' | 'knee' | 'late' | 'own'>;

const WHITE = '#f4ecd8';
const area = (line: Line): number => line.reduce((sum, [x, y], i) => { const [p, q] = line[(i + 1) % line.length] as Place; return sum + x * q - p * y; }, 0) / 2;
/** The same line with the paper on its left side. */
const wound = (line: Line, left: boolean): Line => (area(line) > 0 === left ? line : [...line].reverse());

/** Leaves out places that hardly change the shape. */
function plainer(line: Line, off: number): Place[] {
  if (line.length < 8) return [...line];
  const keep = new Uint8Array(line.length);
  const walk = (from: number, to: number): void => {
    const [ax, ay] = line[from] as Place;
    const [bx, by] = line[to % line.length] as Place;
    const l = Math.hypot(bx - ax, by - ay) || 1e-6;
    let most = 0;
    let best = -1;
    for (let i = from + 1; i < to; i++) {
      const [x, y] = line[i] as Place;
      const d = l < 1e-4 ? Math.hypot(x - ax, y - ay) : Math.abs((bx - ax) * (y - ay) - (by - ay) * (x - ax)) / l;
      if (d > most) [most, best] = [d, i];
    }
    if (best < 0 || most < off) return;
    keep[best] = 1;
    walk(from, best);
    walk(best, to);
  };
  const middle = Math.floor(line.length / 2);
  keep[0] = keep[middle] = 1;
  walk(0, middle);
  walk(middle, line.length);
  return line.filter((_, i) => keep[i]);
}

/** The line moved into the paper by `d`, and less where the paper is narrow. The paper lies on its left. */
function inset(line: Line, all: readonly Line[], d: number): Place[] {
  const n = line.length;
  return line.map(([x, y], i): Place => {
    const [px, py] = line[(i + n - 1) % n] as Place;
    const [qx, qy] = line[(i + 1) % n] as Place;
    const [l1, l2] = [Math.hypot(x - px, y - py) || 1, Math.hypot(qx - x, qy - y) || 1];
    const [ax, ay] = [-(y - py) / l1, (x - px) / l1];
    const [bx, by] = [-(qy - y) / l2, (qx - x) / l2];
    let [mx, my] = [ax + bx, ay + by];
    const l = Math.hypot(mx, my);
    if (l < 1e-3) return [x, y];
    mx /= l;
    my /= l;
    let far = Math.min(d / Math.max(0.24, mx * ax + my * ay), d * 3.4);
    // Up to the other side of a narrow place there has to be room for both edges.
    for (const other of all) {
      const count = other.length;
      for (let k = 0; k < count; k++) {
        if (other === line && (k === i || (k + 1) % count === i)) continue;
        const [ux, uy] = other[k] as Place;
        const [vx, vy] = other[(k + 1) % count] as Place;
        const [ex, ey] = [vx - ux, vy - uy];
        const det = mx * -ey + my * ex;
        if (Math.abs(det) < 1e-9) continue;
        const t = ((ux - x) * -ey + (uy - y) * ex) / det;
        const u = (mx * (uy - y) - my * (ux - x)) / det;
        if (t > 1e-3 && u >= 0 && u <= 1) far = Math.min(far, t * 0.4);
      }
    }
    return [x + mx * far, y + my * far];
  });
}

const colorOf = (tone: THREE.ColorRepresentation): THREE.Color => new THREE.Color(tone);
const v = new THREE.Vector3();
const e1 = new THREE.Vector3();
const e2 = new THREE.Vector3();

/** The kind of a printed sheet that no copy tints. */
const OWN = 0.25;
/** What a sheet is told in one number: its print, and how strong it is. */
const inked = (print: Print, ink: number): number => PRINTS.indexOf(print) + 0.02 + 0.46 * Math.min(1, ink);

export class Cutter {
  private readonly position: number[] = [];
  private readonly normal: number[] = [];
  private readonly uv: number[] = [];
  private readonly color: number[] = [];
  private readonly sheets: number[] = [];
  private readonly folds: number[] = [];
  private readonly index: number[] = [];
  private count = 0;

  /** `fine`: with all places of a line and the thickness of the paper; far away nobody sees them. */
  constructor(readonly fine: boolean) {}

  private vertex(p: Point, n: Point, u: number, w: number, tone: Tone, light: number, sheet: readonly [number, number, number, number], fold: readonly [number, number, number, number]): number {
    this.position.push(...p);
    this.normal.push(...n);
    this.uv.push(u, w);
    this.color.push(tone.r * light, tone.g * light, tone.b * light);
    this.sheets.push(...sheet);
    this.folds.push(...fold);
    return this.position.length / 3 - 1;
  }

  /** Cuts a flat sheet along a line. It stands upright. */
  cut(outline: Line, o: Sheet): this {
    const { print = 'plain', ink = 0.8, size = 1, margin = 0, thick = 0.3, at = [0, 0, 0], leaf = 0, thin = 0, glow = 0, knee = 0, late = 0, own = false, board = false, shade = [0.86, 1.06] } = o;
    const { fine } = this;
    const simple = (line: Line): Line => (fine ? line : plainer(line, 0.16));
    const outer = wound(simple(outline), true);
    const holes = (o.holes ?? []).map((line) => wound(simple(line), false)).filter((line) => line.length > 2);
    const tone = colorOf(o.tone);
    const edge = colorOf(o.edge ?? WHITE);
    const [c, s] = [Math.cos(leaf), Math.sin(leaf)];
    const place = (x: number, y: number, z: number): Point => [x * c + z * s + at[0], y + at[1], z * c - x * s + at[2]];
    const fold = [leaf, knee, late, 0] as const;
    // Every sheet takes another part of the print.
    const shift = this.count++ * 2.37;
    let [low, high] = [Infinity, -Infinity];
    for (const [, y] of outer) [low, high] = [Math.min(low, y), Math.max(high, y)];
    const light = (y: number): number => shade[0] + (shade[1] - shade[0]) * Math.min(1, Math.max(0, (y - low) / Math.max(0.01, high - low)));
    const depth = (board ? 1.1 : thick) / 2;
    const front: Point = [s, 0, c];
    const printed = [inked(print, print === 'plain' ? 0 : ink), thin, own ? OWN : 0, glow] as const;
    const bare = [0.02, thin, 1, glow] as const;
    const rim = margin > 0;
    const all = [outer, ...holes];
    const inner = rim ? all.map((line) => inset(line, all, margin)) : all;
    // The printed face.
    const flat = inner.flat();
    const first = this.position.length / 3;
    for (const [x, y] of flat) this.vertex(place(x, y, depth), front, x / size + shift, y / size + shift * 0.7, tone, light(y), printed, fold);
    const vectors = inner.map((line) => line.map(([x, y]) => new THREE.Vector2(x, y)));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(vectors[0] as THREE.Vector2[], vectors.slice(1)) as [number, number, number][]) {
      const [p, q, r] = [flat[i], flat[j], flat[k]] as [Place, Place, Place];
      if ((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]) > 0) this.index.push(first + i, first + j, first + k);
      else this.index.push(first + i, first + k, first + j);
    }
    all.forEach((line, n) => {
      const within = inner[n] as Line;
      const m = line.length;
      let run = 0;
      if (rim) {
        const base = this.position.length / 3;
        line.forEach(([x, y], i) => {
          const [a, b] = within[i] as Place;
          this.vertex(place(x, y, depth), front, x, y, edge, 1, bare, fold);
          this.vertex(place(a, b, depth), front, a, b, edge, 1, bare, fold);
          const [p, q] = [base + i * 2, base + ((i + 1) % m) * 2];
          this.index.push(p, q, q + 1, p, q + 1, p + 1);
        });
      }
      if (!fine) return;
      // The cut edge.
      line.forEach(([x, y], i) => {
        const [a, b] = line[(i + 1) % m] as Place;
        const l = Math.hypot(a - x, b - y) || 1;
        const [nx, ny] = [(b - y) / l, -(a - x) / l];
        const side: Point = [nx * c, ny, -nx * s];
        const cutEdge = [0.02, thin, board ? 2 : 1, glow] as const;
        const base = this.position.length / 3;
        this.vertex(place(x, y, depth), side, run, 1, board ? tone : edge, 1, cutEdge, fold);
        this.vertex(place(x, y, -depth), side, run, -1, board ? tone : edge, 0.8, cutEdge, fold);
        this.vertex(place(a, b, -depth), side, run + l, -1, board ? tone : edge, 0.8, cutEdge, fold);
        this.vertex(place(a, b, depth), side, run + l, 1, board ? tone : edge, 1, cutEdge, fold);
        this.index.push(base, base + 1, base + 2, base, base + 2, base + 3);
        run += l;
      });
    });
    return this;
  }

  /** A flat piece of folded paper between corners, seen from both sides. */
  facet(corners: readonly Point[], o: Plain & { light?: number | readonly number[] }): this {
    const { print = 'plain', ink = 0.8, size = 1, thin = 0, glow = 0, leaf = 0, knee = 0, late = 0, own = false, light = 1 } = o;
    const tone = colorOf(o.tone);
    const [p, q] = corners as [Point, Point];
    const r = corners.at(-1) as Point;
    e1.set(q[0] - p[0], q[1] - p[1], q[2] - p[2]).normalize();
    e2.set(r[0] - p[0], r[1] - p[1], r[2] - p[2]);
    const n = v.crossVectors(e1, e2).normalize().clone();
    e2.crossVectors(n, e1);
    const first = this.position.length / 3;
    const shift = this.count++ * 1.7;
    corners.forEach((k, i) => {
      const [dx, dy, dz] = [k[0] - p[0], k[1] - p[1], k[2] - p[2]];
      this.vertex(k, [n.x, n.y, n.z], (dx * e1.x + dy * e1.y + dz * e1.z) / size + shift, (dx * e2.x + dy * e2.y + dz * e2.z) / size, tone, typeof light === 'number' ? light : (light[i] ?? 1), [inked(print, print === 'plain' ? 0 : ink), thin, own ? OWN : 0, glow], [leaf, knee, late, 0]);
    });
    for (let i = 1; i < corners.length - 1; i++) this.index.push(first, first + i, first + i + 1);
    return this;
  }

  /** A soft surface: rows of places, each `wide` long. */
  sheet(points: readonly Point[], wide: number, o: Plain & { uv?: (i: number, j: number) => Place; light?: (i: number, j: number) => number }): this {
    const { print = 'plain', ink = 0.8, size = 1, thin = 0, glow = 0, leaf = 0, knee = 0, late = 0, own = false } = o;
    const tone = colorOf(o.tone);
    const rows = points.length / wide;
    const first = this.position.length / 3;
    const at = (i: number, j: number): Point => points[Math.min(rows - 1, Math.max(0, j)) * wide + Math.min(wide - 1, Math.max(0, i))] as Point;
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < wide; i++) {
        const [a, b, c, d] = [at(i + 1, j), at(i - 1, j), at(i, j + 1), at(i, j - 1)];
        e1.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
        e2.set(c[0] - d[0], c[1] - d[1], c[2] - d[2]);
        v.crossVectors(e1, e2).normalize();
        const [u, w] = o.uv?.(i, j) ?? [i, j];
        this.vertex(at(i, j), [v.x, v.y, v.z], u / size, w / size, tone, o.light?.(i, j) ?? 1, [inked(print, print === 'plain' ? 0 : ink), thin, own ? OWN : 0, glow], [leaf, knee, late, 0]);
        if (i < wide - 1 && j < rows - 1) {
          const q = first + j * wide + i;
          this.index.push(q, q + 1, q + wide + 1, q, q + wide + 1, q + wide);
        }
      }
    }
    return this;
  }

  /**
   * Honeycomb of tissue paper around the upright axis: `leaves` half shapes, glued to one another in turn, that
   * open like a fan. `outline`: [radius, height] from the bottom to the top.
   */
  comb(outline: Line, leaves: number, o: Pick<Sheet, 'tone' | 'print' | 'ink' | 'thin' | 'glow' | 'late' | 'at'>): this {
    const { print = 'plain', ink = 0.8, thin = 1, glow = 0, late = 0, at = [0, 0, 0] } = o;
    const tone = colorOf(o.tone);
    const rows = outline.length;
    for (let k = 0; k < leaves; k++) {
      const first = this.position.length / 3;
      const middle = (k / leaves) * TAU;
      outline.forEach(([r, y], j) => {
        // Neighbours touch at every other row: that makes the cells.
        const a = middle + (this.fine ? ((j + k) % 2 ? 0.46 : -0.46) * (TAU / leaves) : 0);
        const [x, z] = [Math.cos(a), -Math.sin(a)];
        const n: Point = [Math.sin(middle) * 0.8 + x * 0.6, 0, Math.cos(middle) * 0.8 + z * 0.6];
        const light = 0.72 + 0.28 * ((k % 2) * 0.6 + 0.4 * (j / rows));
        for (const share of [0.12, 1]) this.vertex([at[0] + x * r * share, at[1] + y, at[2] + z * r * share], n, r * share + k, y, tone, light * (share < 0.5 ? 1.25 : 1), [inked(print, print === 'plain' ? 0 : ink), thin, 0, glow * (share < 0.5 ? 1.5 : 1)], [middle || 1e-4, 0, late, 0]);
        if (j < rows - 1) {
          const q = first + j * 2;
          this.index.push(q, q + 1, q + 3, q, q + 3, q + 2);
        }
      });
    }
    return this;
  }

  /** Cuts something that lies flat on the page: [to the right, ahead]. Slits, arrows, roads, snippets. */
  lay(outline: Line, o: Pick<Sheet, 'tone' | 'print' | 'ink' | 'size' | 'holes' | 'thin' | 'glow' | 'own'> & { y?: number; at?: Place }): this {
    const { print = 'plain', ink = 0.8, size = 1, thin = 0, glow = 0, own = false, y = 0.1, at = [0, 0] } = o;
    const tone = colorOf(o.tone);
    const all = [wound(outline, true), ...(o.holes ?? []).map((line) => wound(line, false))];
    const flat = all.flat();
    const first = this.position.length / 3;
    for (const [x, z] of flat) this.vertex([x + at[0], y, -z - at[1]], [0, 1, 0], x / size, z / size, tone, 1, [inked(print, print === 'plain' ? 0 : ink), thin, own ? OWN : 0, glow], [0, 0, 0, 1]);
    const vectors = all.map((line) => line.map(([a, b]) => new THREE.Vector2(a, b)));
    for (const [i, j, k] of THREE.ShapeUtils.triangulateShape(vectors[0] as THREE.Vector2[], vectors.slice(1)) as [number, number, number][]) this.index.push(first + i, first + j, first + k);
    return this;
  }

  /** A thread, seen from everywhere. */
  thread(p: Point, q: Point, r = 0.05, tone: THREE.ColorRepresentation = '#d8d0e8'): this {
    const color = colorOf(tone);
    for (const [dx, dz] of [[r, 0], [0, r]] as const) {
      const first = this.position.length / 3;
      for (const [[x, y, z], k] of [[p, -1], [p, 1], [q, 1], [q, -1]] as const) this.vertex([x + dx * k, y, z + dz * k], [0, 0.3, 1], 0, y, color, 1, [0.02, 0.4, 1, 0], [0, 0, 0, 0]);
      this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    }
    return this;
  }

  /** The glued tab in front of a sheet that stands on the page, and the slit it comes out of. */
  tab(x: number, wide: number, tone: THREE.ColorRepresentation = WHITE, deep = 1.3): this {
    if (!this.fine) return this;
    const color = colorOf(tone);
    const dark = colorOf('#0c0a18');
    const lying = (corners: readonly Point[], c: Tone): void => {
      const first = this.position.length / 3;
      for (const k of corners) this.vertex(k, [0, 1, 0], k[0], k[2], c, 1, [0.02, 0, 1, 0], [0, 0, 0, 1]);
      this.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
    };
    lying([[x - wide / 2 + 0.4, 0.07, deep], [x + wide / 2 - 0.4, 0.07, deep], [x + wide / 2, 0.07, 0.1], [x - wide / 2, 0.07, 0.1]], color);
    lying([[x - wide / 2 - 0.2, 0.05, 0.22], [x + wide / 2 + 0.2, 0.05, 0.22], [x + wide / 2 + 0.2, 0.05, -0.22], [x - wide / 2 - 0.2, 0.05, -0.22]], dark);
    return this;
  }

  get empty(): boolean {
    return this.index.length === 0;
  }

  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normal, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.color, 3));
    g.setAttribute('aSheet', new THREE.Float32BufferAttribute(this.sheets, 4));
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(this.folds, 4));
    g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
}

/** A model for close by and its plain twin for far away. */
export interface Model {
  near: string;
  far: string;
}

/** Makes a model of paper once and puts it among the loaded ones, so that it can be scattered like them. */
export function fold(assets: Assets, name: string, make: (cutter: Cutter) => void): Model {
  const model = { near: `paper_${name}`, far: `paper_${name}_far` };
  if (assets.has(model.near)) return model;
  for (const fine of [true, false]) {
    const cutter = new Cutter(fine);
    make(cutter);
    const geometry = cutter.geometry();
    geometry.userData.shared = true;
    const plain = new THREE.MeshBasicMaterial();
    plain.name = 'cloth';
    assets.register(fine ? model.near : model.far, new THREE.Group().add(new THREE.Mesh(geometry, plain)));
  }
  return model;
}

/** A single piece of paper that is not scattered: its geometry is made once for each name. */
export function piece(assets: Assets, name: string, kind: Kind, make: (cutter: Cutter) => void): THREE.Mesh {
  const { near } = fold(assets, name, make);
  const { geometry } = assets.parts(near)[0] as { geometry: THREE.BufferGeometry };
  return new THREE.Mesh(geometry, paper(kind));
}

// ------------------------------------------------------------------------------- the page

export interface PageLook {
  /** Colours of the page: in the middle, and far to the sides. */
  tone: THREE.ColorRepresentation;
  side: THREE.ColorRepresentation;
  print?: Print;
  ink?: number;
  size?: number;
  /** Half its width. */
  half?: number;
}

const COLUMNS = [-1, -0.77, -0.57, -0.4, -0.28, -0.187, -0.12, -0.067, -0.027, 0.027, 0.067, 0.12, 0.187, 0.28, 0.4, 0.57, 0.77, 1];

/**
 * The page everything stands on: a strip along the way, `below` it. `drop`: how far it bends down at its sides.
 */
export function page(path: FlightPath, from: number, to: number, height: (s: number, x: number) => number, look: PageLook, step = 12): { mesh: THREE.Mesh; start: number; end: number }[] {
  const parts: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  const [tone, side] = [colorOf(look.tone), colorOf(look.side)];
  const mixed = new THREE.Color();
  const n = COLUMNS.length;
  const chunk = 14;
  const rows = Math.max(1, Math.ceil((to - from) / step));
  for (let first = 0; first < rows; first += chunk) {
    const last = Math.min(rows, first + chunk);
    const position: number[] = [];
    const uv: number[] = [];
    const color: number[] = [];
    const index: number[] = [];
    for (let j = first; j <= last; j++) {
      const s = Math.min(to, from + j * step);
      const f = path.frame(s);
      const l = Math.hypot(f.rx, f.rz) || 1;
      COLUMNS.forEach((share, i) => {
        const x = share * (look.half ?? 300);
        position.push(f.px + (f.rx / l) * x, height(s, x), f.pz + (f.rz / l) * x);
        uv.push(x / (look.size ?? 1), s);
        mixed.copy(tone).lerp(side, THREE.MathUtils.smoothstep(Math.abs(x), 14, 190));
        color.push(mixed.r, mixed.g, mixed.b);
        if (i < n - 1 && j < last) {
          const q = (j - first) * n + i;
          index.push(q, q + 1, q + n + 1, q, q + n + 1, q + n);
        }
      });
    }
    const count = position.length / 3;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 1, 0]).flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    const print = look.print ?? 'plain';
    g.setAttribute('aSheet', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [inked(print, print === 'plain' ? 0 : (look.ink ?? 0.5)), 0, 3, 0]).flat(), 4));
    g.setAttribute('aFold', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [0, 0, 0, 1]).flat(), 4));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, paper('still'));
    mesh.userData.own = true;
    mesh.matrixAutoUpdate = false;
    parts.push({ mesh, start: from + first * step, end: Math.min(to, from + last * step) });
  }
  return parts;
}

