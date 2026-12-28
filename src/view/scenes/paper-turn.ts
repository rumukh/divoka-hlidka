import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { distanceField } from './paper-field';
import { GLSL_PAPER, GLSL_SEEN, type PageLook, PAPER } from './paper-kit';
import { type Print, PRINTS, prints, REPEAT, trace } from './paper-print';
import { bat, both, circle, crescent, cut, leaf, type Line, moved, type Place, petal, star, turned } from './paper-shapes';
import { DEEP } from './paper-things';

/**
 * Pages as large as the world that are turned over the hero. Such a sheet lies ahead of its hinge, stands up as he
 * comes near, leans over him when he goes through the figure that is cut out of it, and falls behind him. What is
 * behind it is another world.
 */

const TAU = Math.PI * 2;

// ------------------------------------------------------------------------------ the figures

export type Figure = 'moon' | 'star' | 'leaf' | 'bat';

/** The moon as the script opens it: thick on the left, its horns to the right. */
function moonOpening(): Place[] {
  const [cx, R, dx, r] = [0.6, 6.3, 3.6, 4.4];
  const x = (R * R - r * r + dx * dx - cx * cx) / (2 * (dx - cx));
  const y = Math.sqrt(R * R - (x - cx) ** 2);
  const [a, b] = [Math.atan2(y, x - cx), Math.atan2(y, x - dx)];
  const outer = Array.from({ length: 40 }, (_, i): Place => { const t = a + (i / 39) * (TAU - 2 * a); return [cx + Math.cos(t) * R, Math.sin(t) * R]; });
  const inner = Array.from({ length: 30 }, (_, i): Place => { const t = -b - ((i + 1) / 31) * (TAU - 2 * b); return [dx + Math.cos(t) * r, Math.sin(t) * r]; });
  return [...outer, ...inner];
}

/** Every figure is a little larger than what one can fly through; see `FIGURES` in the script. */
const OPENING: Readonly<Record<Figure, () => Place[]>> = {
  moon: moonOpening,
  star: () => star(6.8, 5, 0.5),
  leaf: () => cut([...both([[0, -5.4, 1], [1.7, -4.1], [3, -1.7], [3.15, 0.9], [2.3, 3.7], [0, 6.6, 1]])]),
  bat: () => cut(both([[0, -3.4, 1], [1.1, -2.35], [2.6, -2.7, 1], [3.5, -1.55], [4.9, -2.1, 1], [5.5, -1], [7.1, -1.3, 1], [6.9, 0.6], [7.7, 2.8, 1], [5.4, 2.7], [3.4, 2.3], [2.1, 2.3, 1], [1.9, 4.3, 1], [0.9, 2.8], [0, 2.65]])),
};

/** What has been cut out around it, too small to fly through: a frame of light. */
function lace(figure: Figure): Place[][] {
  const rng = new Random(`lace ${figure}`);
  const out: Place[][] = [];
  const ring = (r: number, n: number, make: (i: number, a: number) => Line, squash = 0.86): void => {
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * TAU;
      out.push(moved(make(i, a), Math.cos(a) * r, Math.sin(a) * r * squash));
    }
  };
  ring(12.4, 26, () => circle(0, 0, 0.26, 10));
  ring(14.6, 13, (i, a) => (figure === 'leaf' ? turned(leaf(2.8, 1.2), a - 0.6) : figure === 'bat' ? (i % 2 ? bat(3) : crescent(0.95)) : figure === 'moon' ? star(i % 2 ? 1.3 : 0.75) : turned(petal(2.4, 0.9), a - Math.PI / 2)));
  ring(18.6, 34, (i) => (i % 2 ? circle(0, 0, 0.3, 10) : star(0.62, 4, 0.4)));
  for (let i = 0; i < 12; i++) {
    const a = rng.range(0, TAU);
    out.push(star(rng.range(0.4, 0.9), 5, 0.45, Math.cos(a) * rng.range(20.6, 25), Math.sin(a) * rng.range(19, 23)));
  }
  return out;
}

/** Side of the map in units and in pixels, and the largest distance it knows. */
const MAP = 54;
const PIXELS = 384;
const REACH = 4;

const maps = new Map<Figure, THREE.DataTexture>();

/** How far each place is from the edge of a figure: over a half inside of the openings, less in the paper. */
function mapOf(figure: Figure): THREE.DataTexture {
  const known = maps.get(figure);
  if (known) return known;
  const n = PIXELS;
  const k = n / MAP;
  const field = distanceField(n, (pen) => {
    for (const line of [OPENING[figure](), ...lace(figure)]) {
      // The first row of a texture is the lowest one.
      trace(pen, line.map(([x, y]): Place => [x, -y]), n / 2, n / 2, k);
      pen.fill();
    }
  });
  const texels = Uint8Array.from(field, (d) => Math.round(255 * THREE.MathUtils.clamp(0.5 + d / k / (2 * REACH), 0, 1)));
  const map = new THREE.DataTexture(texels, n, n, THREE.RedFormat);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  maps.set(figure, map);
  return map;
}

// ---------------------------------------------------------------------------------- the sheet

/** The colours of a sheet, of the light that shines through it from the other side, and whether it is pricked with pins. */
interface LeafLook extends PageLook {
  light: string;
  /** How strongly it shines through. */
  warm?: number;
  pins?: number;
}

const VERTEX = /* glsl */ `
attribute vec3 color;
${GLSL_SHARED}
/** Angle at the hinge (0 = it lies ahead), how much it changes for each unit, trembling. */
uniform vec3 uBend;
varying vec3 vW, vN, vT, vR, vC;
varying vec2 vP;
varying float vH;
${GLSL_SEEN}
void main() {
  float l = position.y, k = abs(uBend.y) < 1e-5 ? 1e-5 : uBend.y, a = uBend.x - k * l;
  vec3 p = vec3(position.x, (cos(a) - cos(uBend.x)) / k, (sin(a) - sin(uBend.x)) / k);
  vec3 n = vec3(0.0, cos(a), sin(a));
  p += n * uBend.z * l * 0.012 * sin(uTime * 3.1 - l * 0.06 + position.x * 0.02);
  vP = vec2(position.x, l);
  vC = color;
  vH = max(p.y, 0.0);
  vec4 w = modelMatrix * vec4(p, 1.0);
  vW = w.xyz;
  mat3 turn = mat3(modelMatrix);
  vN = turn * n;
  vT = turn * vec3(0.0, sin(a), -cos(a));
  vR = turn * vec3(1.0, 0.0, 0.0);
  gl_Position = seen(w.xyz);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vW, vN, vT, vR, vC;
varying vec2 vP;
varying float vH;
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
${GLSL_PAPER}
uniform sampler2DArray uPrints;
uniform sampler2D uFigure;
/** Middle of the figure on the sheet, how much it is stretched along it, 1 = there is one. */
uniform vec4 uCut;
/** How much light comes through the paper. */
uniform float uWarm;
/** Where somebody has gone through the paper: place, radius. */
uniform vec3 uTear;
/** Half its width, its length, the place of the hinge along the way. */
uniform vec3 uSize;
uniform vec3 uLight;
/** Print, its strength, its size, pin holes. */
uniform vec4 uPrint;
/** How far a place is inside of an opening, in units; below 0 = paper. */
float opening(vec2 p) {
  float d = -${REACH.toFixed(1)};
  vec2 q = (p - uCut.xy) * vec2(1.0, uCut.z) / ${MAP.toFixed(1)} + 0.5;
  if (uCut.w > 0.5 && all(greaterThan(q, vec2(0.0))) && all(lessThan(q, vec2(1.0)))) d = (texture2D(uFigure, q).r - 0.5) * ${(2 * REACH).toFixed(1)};
  if (uTear.z > 0.0) {
    vec2 o = p - uTear.xy;
    float r = length(o);
    d = max(d, uTear.z * (0.72 + 0.6 * texture2D(uNoise, o / max(r, 0.01) * 0.21 + 0.4).g) - r);
  }
  return d;
}
void main() {
  vec3 N = normalize(vN), ray = vW - cameraPosition;
  float dist = length(ray);
  vec3 V = ray / dist;
  float facing = dot(N, V);
  if (facing > 0.0) N = -N;
  float d = opening(vP), soft = clamp(fwidth(d), 0.004, 0.6);
  // The paper has a thickness: behind an opening one sees the cut edge first.
  vec2 through = vec2(dot(V, normalize(vR)), dot(V, normalize(vT))) * 0.55 / max(abs(facing), 0.2);
  float behind = opening(vP + through);
  float open = smoothstep(-soft, soft, d), gone = open * smoothstep(-soft, soft, behind);
  if (gone > 0.97) discard;
  vec4 ink = texture(uPrints, vec3(vP.x / uPrint.z, vP.y + uSize.z, 0.0) / vec3(${REPEAT.toFixed(1)}, ${REPEAT.toFixed(1)}, 1.0) + vec3(0.0, 0.0, uPrint.x));
  vec3 color = vC * mix(vec3(1.0), ink.rgb * 1.99, uPrint.y);
  color = mix(color, vec3(0.86, 0.82, 0.74), ink.a * uPrint.y);
  // It has been folded before, across the way, like every page here.
  float at = vP.y + uSize.z, crease = fract(at / 96.0), off = min(abs(crease - 0.5), min(crease, 1.0 - crease)) * 96.0;
  color *= 1.0 - 0.3 * exp(-off * off * 5.0);
  vec4 rough = texture2D(uNoise, vP * 0.31), fine = texture2D(uNoise, vP * 1.73 + 0.37), cloudy = texture2D(uNoise, vP * 0.021);
  color *= 0.87 + 0.17 * rough.g + 0.1 * fine.g;
  // White along everything that has been cut, and along the edge of the page.
  float rim = max(smoothstep(-0.27, -0.22, d), max(smoothstep(uSize.x - 1.0, uSize.x - 0.9, abs(vP.x)), smoothstep(uSize.y - 1.0, uSize.y - 0.9, vP.y)));
  color = mix(color, vec3(0.93, 0.88, 0.77) * (0.9 + 0.2 * fine.g), rim);
  vec3 lit = paperLight(color, vW, N, vH, 0.35, 0.0);
  // The lamps of the next world stand behind it.
  vec2 o = vP - uCut.xy;
  float warm = uWarm * (0.62 * exp(-length(o) / 17.0) + 0.3 * exp(-length(o * vec2(0.6, 1.0)) / 64.0)) * smoothstep(0.0, 30.0, vH);
  lit += (0.16 + 1.15 * color) * uLight * warm * (0.5 + 0.9 * cloudy.r) * (0.7 + 0.5 * fine.g) * (1.0 - 0.5 * rim);
  // Pricked with pins: light comes through every hole.
  if (uPrint.w > 0.0) {
    vec2 g = vP / 2.6, id = floor(g), f = fract(g) - 0.5;
    vec4 r = texture2D(uNoise, (id + 0.5) / 256.0 * 7.0);
    float star = length(f - (r.xy - 0.5) * 0.5), size = 0.05 + 0.07 * r.b;
    lit += uLight * uPrint.w * step(0.62, r.a) * (smoothstep(size, size * 0.6, star) * 3.0 + 0.3 * exp(-star * star * 60.0)) * (0.7 + 0.3 * sin(uTime * 2.0 + r.a * 60.0));
  }
  if (open > 0.0) {
    // The cut edge: bright where it looks up, dark where it looks down, and the light of the other side runs over it.
    vec2 e = vec2(0.24, 0.0);
    vec2 up = vec2(opening(vP + e.xy) - opening(vP - e.xy), opening(vP + e.yx) - opening(vP - e.yx));
    up /= max(length(up), 1e-3);
    float depth = clamp(d / max(d - behind, 0.01), 0.0, 1.0);
    vec3 edge = vec3(0.95, 0.89, 0.78) * (ambientLight(vec3(0.0, up.y, 0.0)) * 1.3 + 0.1 + 0.2 * max(up.y, 0.0)) * (0.7 + 0.3 * fine.g) + uLight * (0.1 + 0.42 * depth * depth);
    lit = mix(lit, edge, open);
  }
  gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0 - gone);
}`;

interface LeafSpec {
  /** Path position of the hinge, length and half the width. */
  hinge: number;
  long: number;
  half: number;
  look: LeafLook;
  /** What is cut out of it, and how far it is moved to the right and upwards. */
  figure?: { kind: Figure; x: number; y: number };
  /** Lies a little higher than the ones below it. */
  lift: number;
}

/** At this angle the sheet leans over the hero when he goes through it, `BEFORE` the hinge. */
export const LEAN = 1.909;
export const BEFORE = 6;
const MIDDLE = DEEP / Math.sin(LEAN);

export class Leaf {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly bend = new THREE.Vector3(0, 0, 0);
  private readonly tear = new THREE.Vector3(0, 0, 0);
  private torn = -1;

  constructor(
    path: FlightPath,
    readonly spec: LeafSpec,
  ) {
    const { hinge, long, half, look, figure, lift } = spec;
    const [tone, side] = [new THREE.Color(look.tone), new THREE.Color(look.side)];
    const g = new THREE.BufferGeometry();
    const [position, color, index]: [number[], number[], number[]] = [[], [], []];
    const columns = [-1, -0.62, -0.38, -0.2, -0.08, 0, 0.08, 0.2, 0.38, 0.62, 1];
    const rows = 40;
    const mixed = new THREE.Color();
    for (let j = 0; j <= rows; j++) {
      columns.forEach((c, i) => {
        position.push(c * half, (j / rows) * long, 0);
        mixed.copy(tone).lerp(side, THREE.MathUtils.smoothstep(Math.abs(c * half), 14, 190));
        color.push(mixed.r, mixed.g, mixed.b);
        if (i < columns.length - 1 && j < rows) {
          const q = j * columns.length + i;
          index.push(q, q + 1, q + columns.length + 1, q, q + columns.length + 1, q + columns.length);
        }
      });
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    g.setIndex(index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0, 0), long + half);
    const print: Print = look.print ?? 'plain';
    PAPER.uPrints.value ??= prints();
    const material = new THREE.ShaderMaterial({
      name: 'leaf',
      uniforms: {
        ...shared(), ...PAPER,
        uBend: { value: this.bend }, uTear: { value: this.tear },
        uFigure: { value: mapOf(figure?.kind ?? 'moon') },
        uCut: { value: new THREE.Vector4(figure?.x ?? 0, MIDDLE + (figure?.y ?? 0), Math.sin(LEAN), figure ? 1 : 0) },
        uSize: { value: new THREE.Vector3(half, long, hinge) },
        uLight: { value: new THREE.Color(look.light) },
        uWarm: { value: look.warm ?? 1 },
        uPrint: { value: new THREE.Vector4(PRINTS.indexOf(print), print === 'plain' ? 0 : (look.ink ?? 0.5), look.size ?? 1, look.pins ?? 0) },
      },
      side: THREE.DoubleSide,
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
    });
    material.alphaToCoverage = true;
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.userData.own = true;
    const f = path.frame(hinge);
    this.mesh.position.set(f.px, f.py - DEEP + lift, f.pz);
    this.mesh.rotation.y = -path.heading(hinge);
    this.mesh.visible = false;
  }

  /** `angle` at the hinge: 0 = it lies ahead, PI = behind. `curl`: how much farther its free end has turned. */
  pose(angle: number, curl: number, tremble: number): void {
    this.bend.set(angle, -curl / this.spec.long, tremble);
  }

  /** Somebody has gone through the paper, `x` to the right and `y` above the way. */
  rip(x: number, y: number): void {
    this.tear.set(x, MIDDLE + y / Math.sin(LEAN), 0.01);
    this.torn = 0;
  }

  update(dt: number): void {
    if (this.torn < 0) return;
    this.torn = Math.min(1, this.torn + dt * 4);
    this.tear.z = 0.6 + 4.6 * (1 - (1 - this.torn) ** 3);
  }

  dispose(): void {
    this.mesh.material.dispose();
  }
}
