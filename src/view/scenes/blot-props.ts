import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Assets } from '../assets';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { type Point, type Tone, tones } from '../mesher';
import { materialName, surface } from '../surface';
import { letterGlass, solidLetter, type Solid } from './blot-letters';
import { canvas, crooked, MARK_COLUMNS, MARK_ROWS, marks, post, printed, ROUND, scrawl, sign, splash, type Word } from './blot-print';
import { type Bench, block, build, circle, forge } from './town-kit';

/** The things of the den that are made in code: whatever is turned, printed, or full of letters. */

const TAU = Math.PI * 2;

export const BRASS = tones('#c0822f', '#eab552', '#7a4a20', '#ffe2a0');
export const STEEL = tones('#9aa4c0', '#d2d9ec', '#5a5f7a');
export const TIMBER = tones('#9a6440', '#c48c58', '#6a3f2a', '#e0b078');
export const PAPER = tones('#f4e6c4', '#e2cc9a', '#fff6e0', '#c8ac78');
export const INK_TONES = tones('#141c6c', '#2c3cc0', '#0a0e34');
export const RUBBER = tones('#5a2430', '#3a1a28', '#8a3a44');
const GOLDEN = new THREE.Color('#ffb83c');

/** Gives the parts of a model their materials; behind a stroke stands the variant: `cloth|quilt`. */
export function finished(root: THREE.Object3D): THREE.Object3D {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh) || node.material instanceof THREE.ShaderMaterial) return;
    const [name, variant] = materialName(node.material).split('|') as [string, string | undefined];
    node.material = surface(name, variant ?? '');
  });
  return root;
}
/** A model that exists once, or belongs to one obstacle. */
export const made = (make: (bench: Bench) => void): THREE.Object3D => finished(build(make));

/** A model as one mesh, so that many different ones can lie about. `tint` dyes its cloth. Returns the name of the copy. */
export function melted(assets: Assets, model: string, tint = ''): string {
  const name = `${model}~${tint}`;
  if (assets.has(name)) return name;
  let source = model;
  if (tint) {
    const tone = new THREE.Color(tint);
    const root = new THREE.Group();
    for (const { geometry, material, matrix } of assets.parts(model)) {
      const mesh = new THREE.Mesh(geometry.clone(), material);
      mesh.applyMatrix4(matrix);
      if (materialName(material) === 'cloth') {
        const color = mesh.geometry.getAttribute('color');
        for (let i = 0; i < color.count; i++) color.setXYZ(i, color.getX(i) * tone.r, color.getY(i) * tone.g, color.getZ(i) * tone.b);
      }
      root.add(mesh);
    }
    source = `${model}~${tint}~parts`;
    assets.register(source, root);
  }
  const { geometry, material } = assets.merged(source);
  const mesh = new THREE.Mesh(geometry, material);
  const root = new THREE.Group();
  root.add(mesh);
  assets.register(name, root);
  return name;
}

/** A mesh with a geometry of three.js, whose vertices get the plain colour that the shaders expect. */
export function plain(geometry: THREE.BufferGeometry, material: THREE.Material, tone: THREE.ColorRepresentation = '#ffffff'): THREE.Mesh {
  const { r, g, b } = new THREE.Color(tone);
  const n = geometry.getAttribute('position').count;
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: n * 3 }, (_, i) => [r, g, b][i % 3] as number), 3));
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------- what stamps leave

/** Colours of the prints. */
export const PAD = ['#2434b8', '#b81e38', '#1c7a58', '#6a2a9a'] as const;

let printMaterial: THREE.ShaderMaterial | null = null;
/**
 * A print on whatever lies there. The texture coordinates run over the picture with all marks; the colour of a vertex
 * is that of the ink, and `uv1.x` says how wet it still is.
 */
function printing(): THREE.ShaderMaterial {
  printMaterial ??= new THREE.ShaderMaterial({
    uniforms: { ...shared(), tMarks: { value: marks() } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      attribute vec3 color; attribute vec3 aPrint;
      varying vec2 vT; varying vec3 vC, vW, vN; varying float vWet;
      void main() {
        vC = color; vT = uv; vWet = 0.4;
        mat4 m = modelMatrix;
        #ifdef USE_INSTANCING
          m = modelMatrix * instanceMatrix;
          vC = aPrint.y > -0.5 ? mix(vec3(0.018, 0.034, 0.48), vec3(0.48, 0.013, 0.04), step(0.5, aPrint.y)) : color;
          vC = aPrint.y > 1.5 ? (aPrint.y > 2.5 ? vec3(0.145, 0.023, 0.32) : vec3(0.012, 0.195, 0.098)) : vC;
          vT = (vec2(mod(aPrint.x, ${MARK_COLUMNS.toFixed(1)}), ${(MARK_ROWS - 1).toFixed(1)} - floor(aPrint.x / ${MARK_COLUMNS.toFixed(1)})) + uv) / vec2(${MARK_COLUMNS.toFixed(1)}, ${MARK_ROWS.toFixed(1)});
          vWet = aPrint.z;
        #endif
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz; vN = normalize(mat3(m) * normal);
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vT; varying vec3 vC, vW, vN; varying float vWet;
      uniform sampler2D tMarks;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      void main() {
        float a = texture2D(tMarks, vT).r;
        a *= 0.82 + 0.3 * texture2D(uNoise, vW.xz * 0.21 + vW.y * 0.13).g;
        if (a < 0.02) discard;
        vec3 N = normalize(vN), V = normalize(cameraPosition - vW), R = reflect(-V, N);
        if (dot(N, V) < 0.0) N = -N;
        vec3 light = ambientLight(N) * 1.5 + uMoonColor * max(dot(N, uMoonDir), 0.0) * 1.2 + lampLight(vW, N) + sparkLight(vW, N);
        vec3 c = vC * light + vC * vWet * 0.55;
        c += (uMoonColor * 0.35 + uAmbientTop * 0.5) * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0) * vWet;
        gl_FragColor = vec4(atmosphere(c, vW, N), min(a, 1.0) * 0.94);
      }`,
  });
  return printMaterial;
}

/** One mark as a mesh of its own, 2 wide, in the plane X, Y. `bow`: so far it bends around something round. */
export function badge(mark: number, tone: string, bow = 0): THREE.Mesh {
  const g = new THREE.PlaneGeometry(2, 2, bow ? 8 : 1, 1);
  const [u, v] = [mark % MARK_COLUMNS, MARK_ROWS - 1 - Math.floor(mark / MARK_COLUMNS)];
  const uv = g.getAttribute('uv');
  const position = g.getAttribute('position');
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (u + uv.getX(i)) / MARK_COLUMNS, (v + uv.getY(i)) / MARK_ROWS);
    if (bow) position.setZ(i, -bow * position.getX(i) ** 2);
  }
  const mesh = plain(g, printing(), tone);
  mesh.renderOrder = 3;
  return mesh;
}

/** Many prints that lie about; each is a square of 2 units, drawn by its matrix in the plane X, Z. */
export class Prints {
  readonly mesh: THREE.InstancedMesh;
  private readonly marks: THREE.InstancedBufferAttribute;
  private count = 0;

  constructor(private readonly most: number) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(12).fill(1), 3));
    this.marks = new THREE.InstancedBufferAttribute(new Float32Array(most * 3), 3);
    g.setAttribute('aPrint', this.marks);
    this.mesh = new THREE.InstancedMesh(g, printing(), most);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 2;
    this.mesh.userData.own = true;
  }

  /** `tone`: number of the colour in `PAD`. */
  add(place: THREE.Matrix4, mark: number, tone: number, wet = 0.4): number {
    const i = this.count % this.most;
    this.mesh.setMatrixAt(i, place);
    this.marks.setXYZ(i, mark, tone, wet);
    this.count++;
    this.mesh.count = Math.min(this.count, this.most);
    this.mesh.instanceMatrix.needsUpdate = this.marks.needsUpdate = true;
    return i;
  }

  wet(i: number, wet: number): void {
    this.marks.setZ(i, wet);
    this.marks.needsUpdate = true;
  }
}

// ---------------------------------------------------------------------------------- the stamps

/** Height of a stamp from its rubber to the knob. */
export const STAMP = { tall: 27.5, radius: 2.9 } as const;
const LACQUER = tones('#a82a34', '#2c4a9c', '#2c7050', '#c88a2c');
export const STAMPS = LACQUER.length;

/** A rubber stamp as large as a house; it stands on y = 0. */
export const stampModel = (assets: Assets, kind: number): string =>
  forge(assets, `den_stamp_${kind % STAMPS}`, (bench) => {
    const tone = LACQUER[kind % STAMPS] as Tone;
    const at: Point = [0, 0, 0];
    const up: Point = [0, 1, 0];
    bench('skin').lathe(at, up, [[0, 0.001], [0.001, 2.5], [0.12, 3.02], [0.95, 3.05], [1, 2.9]], 24, RUBBER[0] as Tone);
    bench('wood').lathe(at, up, [[0.96, 2.9], [1, 3.2], [1.2, 3.32], [2.7, 3.32], [3.05, 3.1], [3.2, 2.6]], 24, TIMBER[1] as Tone);
    const gold = bench('gold');
    gold.lathe(at, up, [[3.1, 2.62], [3.2, 2.76], [3.6, 2.76], [3.7, 2.4], [4.1, 2.34], [4.2, 2.52], [4.5, 2.52], [4.6, 2.2]], 24, BRASS[1] as Tone);
    // The handle swells like a barrel: painted, and worn at its thickest.
    const profile: [number, number][] = Array.from({ length: 13 }, (_, i) => { const t = i / 12; return [4.5 + t * 13.4, 2.2 + 0.72 * Math.sin(t * Math.PI) ** 0.8]; });
    bench('skin').lathe(at, up, profile, 24, (t) => shade.copy(tone).multiplyScalar(0.82 + 0.3 * Math.sin(t * Math.PI)));
    for (const [y, r] of [[7.2, 2.72], [15, 2.74]] as const) gold.lathe(at, up, [[y - 0.3, r - 0.05], [y - 0.18, r + 0.14], [y + 0.18, r + 0.14], [y + 0.3, r - 0.05]], 24, BRASS[0] as Tone);
    gold.lathe(at, up, [[17.8, 2.2], [17.9, 2.5], [18.4, 2.5], [18.5, 1.9], [19.2, 1.75], [20.2, 1.8]], 20, BRASS[1] as Tone);
    bench('wood').lathe(at, up, [[20.1, 1.8], [20.6, 2.3], [21.6, 2.75], [22.9, 2.85], [24.3, 2.6], [25.5, 1.9], [26.2, 1.1]], 22, TIMBER[0] as Tone);
    gold.lathe(at, up, [[26, 1.1], [26.3, 1.15], [27, 0.9], [27.5, 0.001]], 14, BRASS[1] as Tone);
    // It has been in the ink up to its ankles.
    bench('skin').lathe(at, up, [[1.18, 3.36], [1.9, 3.36], [2.2, 3.2]], 24, INK_TONES[0] as Tone, (_t, a) => 1 + 0.02 * Math.sin(a * 7) + 0.012 * Math.sin(a * 17));
  });
const shade = new THREE.Color();

// --------------------------------------------------------------------------------- jars, bottles

/** Every jar has the glass of this name, so that all of them can be scattered together. */
export const JAR = 'den-jar';
export const jarGlass = (): string => letterGlass(JAR, { size: 0.92, layers: 3, many: true, power: 1.25 });

interface Shape {
  /** Outside of the glass: height and radius. */
  glass: readonly (readonly [number, number])[];
  inside: number;
  full: number;
  /** What closes it. */
  lid: 'cloth' | 'cork' | 'brass';
  tone: string;
}
const SHAPES: readonly Shape[] = [
  { glass: [[0, 0.001], [0, 1.5], [0.25, 1.7], [3.2, 1.72], [3.8, 1.5], [4.05, 1.22], [4.4, 1.2]], inside: 1.62, full: 3.4, lid: 'cloth', tone: '#dff0ff' },
  { glass: [[0, 0.001], [0, 1.9], [0.3, 2.15], [2, 2.2], [2.7, 1.95], [3, 1.6], [3.3, 1.55]], inside: 2.08, full: 2.45, lid: 'brass', tone: '#fff0dc' },
  { glass: [[0, 0.001], [0, 1.05], [0.2, 1.25], [3.6, 1.25], [4.5, 0.86], [5.1, 0.52], [6.2, 0.5], [6.3, 0.62], [6.5, 0.62]], inside: 1.18, full: 4.2, lid: 'cork', tone: '#c8ffe4' },
  { glass: [[0, 0.001], [0, 1.3], [0.4, 1.95], [1.8, 2.45], [3.2, 2.2], [4.3, 1.4], [4.9, 0.8], [5.6, 0.72], [5.7, 0.86], [5.95, 0.86]], inside: 2.1, full: 3.7, lid: 'cork', tone: '#ffe8f4' },
];
export const JARS = SHAPES.length;
const CAPS = ['#c8283c', '#2f5a9c', '#e0a030', '#3c8a5c'] as const;

/** A jar on y = 0, 3 to 4 wide and 4 to 6.5 high. Letters swim in it. */
export function jarModel(assets: Assets, kind: number): string {
  jarGlass();
  gingham();
  return forge(assets, `den_jar_${kind % JARS}`, (bench) => {
    const shape = SHAPES[kind % JARS] as Shape;
    const at: Point = [0, 0, 0];
    const up: Point = [0, 1, 0];
    const top = shape.glass.at(-1) as readonly [number, number];
    glassOf(bench, shape.glass, shape.inside, shape.full, shape.tone, 18);
    if (shape.lid === 'cork') {
      bench('wood').lathe(at, up, [[top[0] - 0.4, top[1] * 0.8], [top[0] + 0.7, top[1] * 0.95], [top[0] + 0.8, top[1] * 0.8], [top[0] + 0.82, 0.001]], 12, TIMBER[3] as Tone);
      bench('skin').lathe(at, up, [[top[0] - 0.9, top[1] * 0.92], [top[0] - 0.4, top[1] * 1.16], [top[0] + 0.2, top[1] * 1.2], [top[0] + 0.5, top[1]]], 12, new THREE.Color(CAPS[0]), (t, a) => 1 + 0.1 * (1 - t) * Math.sin(a * 5));
    } else if (shape.lid === 'cloth') {
      const cloth = bench('cloth');
      const n = 20;
      const rows = [[top[0] + 0.35, 0.001], [top[0] + 0.32, 0.8], [top[0] + 0.1, 1.36], [top[0] - 0.45, 1.3], [top[0] - 1, 1.95]] as const;
      cloth.lathe(at, up, [...rows].reverse().map(([y, r]) => [y, r] as const), n, new THREE.Color('#ffffff'), (t, a) => 1 + 0.13 * (1 - t) ** 2 * Math.cos(a * 7));
      bench('skin').tube(circle(0, 0, 1.33, 16).map(([x, z]): Point => [x, top[0] - 0.42, z]), 0.1, 5, new THREE.Color('#d8b070'), { closed: true });
    } else {
      bench('gold').lathe(at, up, [[top[0] - 0.5, 1.62], [top[0] - 0.42, 1.78], [top[0] + 0.3, 1.78], [top[0] + 0.45, 1.6], [top[0] + 0.55, 0.5], [top[0] + 0.9, 0.42], [top[0] + 1, 0.001]], 18, BRASS[1] as Tone);
    }
    // A label, on which he has painted what he took for the right letter.
    const r = shape.inside + 0.16;
    label(bench('skin'), r, shape.full * 0.42, 0.62);
  });
}

/** Turned glass with the measures of its inside in the texture coordinates. */
export function glassOf(bench: Bench, outline: readonly (readonly [number, number])[], inside: number, full: number, tone: string, sides: number): void {
  const glass = bench('glass');
  const color = new THREE.Color(tone);
  const rows = outline.length;
  const base = glass.size;
  outline.forEach(([y, r], i) => {
    const [a, b] = [outline[Math.max(0, i - 1)] as readonly [number, number], outline[Math.min(rows - 1, i + 1)] as readonly [number, number]];
    const [dh, dr] = [b[0] - a[0], b[1] - a[1]];
    const l = Math.hypot(dh, dr) || 1;
    for (let k = 0; k <= sides; k++) {
      const q = (k / sides) * TAU;
      glass.vertex(Math.cos(q) * r, y, Math.sin(q) * r, (Math.cos(q) * dh) / l, -dr / l, (Math.sin(q) * dh) / l, inside, full, color);
    }
  });
  for (let i = 0; i < rows - 1; i++) {
    for (let k = 0; k < sides; k++) {
      const q = base + i * (sides + 1) + k;
      glass.triangle(q, q + sides + 1, q + 1);
      glass.triangle(q + 1, q + sides + 1, q + sides + 2);
    }
  }
}

function label(m: ReturnType<Bench>, r: number, y: number, half: number): void {
  const cream = PAPER[2] as Tone;
  const n = 6;
  const wide = 0.62;
  const point = (k: number, h: number, out = 0): Point => { const a = -wide + (k / n) * wide * 2; return [Math.sin(a) * (r + out), y + h, Math.cos(a) * (r + out)]; };
  for (let k = 0; k < n; k++) m.quad([point(k, -half), point(k + 1, -half), point(k + 1, half), point(k, half)], cream, 0.95);
  // One letter, turned upside down.
  const ink = INK_TONES[0] as Tone;
  const stroke = (p: Point, q: Point): void => m.tube([p, q], 0.07, 4, ink, { caps: false });
  const foot = point(n / 2, -half * 0.7, 0.03);
  stroke(point(n / 2 - 1.2, half * 0.65, 0.03), foot);
  stroke(point(n / 2 + 1.2, half * 0.65, 0.03), foot);
  stroke(point(n / 2 - 0.8, half * 0.2, 0.03), point(n / 2 + 0.8, half * 0.2, 0.03));
}

const gingham = (): string =>
  printed('den-jar', () => {
    const pen = canvas(128, 128, '#fff4e0');
    pen.fillStyle = 'rgba(200, 40, 60, 0.55)';
    for (let i = 0; i < 4; i++) {
      pen.fillRect(i * 32, 0, 16, 128);
      pen.fillRect(0, i * 32, 128, 16);
    }
    return pen.canvas;
  }, { tile: [2.2, 2.2] });

// ------------------------------------------------------------------------------ paper that lies about

/** Sheets with writing on them, four different ones. */
const pages = (): string =>
  printed('den-pages', () => {
    const [w, h] = [256, 340];
    const pen = canvas(w * 4, h, '#fff');
    for (let i = 0; i < 4; i++) {
      const rng = new Random(`page${i}`);
      pen.save();
      pen.translate(i * w, 0);
      pen.fillStyle = ['#f6eacc', '#f2dcc8', '#e4ecf0', '#efdca8'][i] as string;
      pen.fillRect(0, 0, w, h);
      pen.strokeStyle = ['#1a2478', '#5a1c34', '#232048', '#1a2478'][i] as string;
      pen.fillStyle = pen.strokeStyle;
      pen.lineWidth = 2.6;
      for (let y = 54; y < h - 26; y += 24) scrawl(pen, 28, y, w * (rng.chance(0.25) ? 0.4 : 0.78), 10, rng);
      if (i === 1) splash(pen, 170, 230, 46, rng);
      if (i === 3) crooked(pen, 'Ř', 70, 60, 80, 0.2, 2);
      pen.restore();
    }
    return pen.canvas;
  }, { wet: true });
export const PAGES = 4;
/** A sheet, 5 wide and 6.6 high, that curls. Its lower edge is the origin, it looks to +Z. */
export const pageModel = (assets: Assets, kind: number): string => {
  pages();
  return forge(assets, `den_page_${kind % PAGES}`, (bench) => {
    const cloth = bench('cloth');
    const [n, tall, wide] = [6, 6.6, 5];
    const white = new THREE.Color('#ffffff');
    const rows = Array.from({ length: n + 1 }, (_, i) => { const t = i / n; return [tall * (t - 0.1 * t ** 3), 1.9 * t ** 2.4, t] as const; });
    const first = cloth.size;
    for (const [y, z, t] of rows) for (const [x, u] of [[-wide / 2, 0], [0, 0.5], [wide / 2, 1]] as const) cloth.vertex(x, y, z + 0.25 * (x / wide) ** 2 * 4, 0, -0.5 * t, 0.9, ((kind % PAGES) + 0.02 + u * 0.96) / PAGES, t, white, 0.82 + 0.2 * t);
    for (let i = 0; i < n; i++) for (let k = 0; k < 2; k++) {
      const q = first + i * 3 + k;
      cloth.triangle(q, q + 1, q + 4);
      cloth.triangle(q, q + 4, q + 3);
    }
  });
};
export const PAGE = 'den-pages';

/** Crumpled into a ball, radius 1; letters look out of it. Drawn with the variant `post()`. */
export const ballModel = (assets: Assets, kind = 0): string => {
  post();
  return forge(assets, `den_crumple_${kind}`, (bench) => {
    const cloth = bench('cloth');
    const g = new THREE.IcosahedronGeometry(1, 4);
    const p = g.getAttribute('position');
    const v = new THREE.Vector3();
    const seed = kind * 7.3;
    const fold = (x: number, y: number, z: number): number => {
      let h = 0;
      for (const [a, b, c, d] of [[1.1, 0.7, -0.9, 0.1], [-0.8, 1.3, 0.6, 0.6], [1.4, -0.5, 1.1, 0.3], [-1.2, -1.1, -1, 0.8], [0.5, 1.9, -1.5, 0.45]] as const) {
        const t = h * 0.62 + x * a + y * b + z * c + d + seed;
        h = Math.abs((t - Math.floor(t)) * 2 - 1);
      }
      return h;
    };
    const white = new THREE.Color('#ffffff');
    for (let i = 0; i < p.count; i += 3) {
      const corner = [0, 1, 2].map((k) => {
        v.fromBufferAttribute(p, i + k);
        const h = fold(v.x, v.y, v.z);
        return { p: v.clone().multiplyScalar(0.8 + 0.22 * h), h };
      });
      const [a, b, c] = corner as [{ p: THREE.Vector3; h: number }, { p: THREE.Vector3; h: number }, { p: THREE.Vector3; h: number }];
      const n = b.p.clone().sub(a.p).cross(c.p.clone().sub(a.p)).normalize();
      const q = corner.map(({ p: s, h }) => {
        // Half as sharp as the folds are: the triangles must not show.
        const m = n.clone().lerp(s.clone().normalize(), 0.45).normalize();
        const flat = Math.abs(n.y) > 0.6 ? [s.x, s.z] : Math.abs(n.x) > Math.abs(n.z) ? [s.z, s.y] : [s.x, s.y];
        return cloth.vertex(s.x, s.y, s.z, m.x, m.y, m.z, (flat[0] as number) * 9 + kind * 5, (flat[1] as number) * 9, white, 0.5 + 0.62 * h);
      });
      cloth.triangle(q[0] as number, q[1] as number, q[2] as number);
    }
  });
};

// ---------------------------------------------------------------------------- letters on strings

const HUNG: readonly Solid[] = ['A', 'K', 'E', 'M', 'R', 'S', 'H', 'O'];
/** A letter that hangs in twine like a ham, 9 high with its knot; its upper end is the origin. */
export const hamModel = (assets: Assets, kind: number): string => {
  const letter = HUNG[kind % HUNG.length] as Solid;
  return forge(assets, `den_ham_${letter}`, (bench) => {
    const cap = bench('cap');
    solidLetter(cap, letter, 0, -5.9, 0, 1.45, 2.4, 0.62, GOLDEN, 10);
    const twine = bench('cloth');
    const tone = new THREE.Color('#f0dcb0');
    // Tied like something that is going to be smoked.
    for (const y of [-4.6, -5.8, -7.1]) twine.tube(Array.from({ length: 16 }, (_, i): Point => { const a = (i / 16) * TAU; return [Math.cos(a) * 2.02, y + 0.12 * Math.sin(a * 3), Math.sin(a) * 0.8]; }), 0.09, 4, tone, { closed: true });
    for (const x of [-0.9, 0.9]) twine.tube([[0, -2.4, 0], [x, -3.5, 0.55], [x * 1.2, -6, 0.78], [x, -8.3, 0.6], [0, -8.7, 0]], 0.09, 4, tone, { caps: false });
    twine.tube([[0, 0, 0], [0.05, -1.4, 0], [0, -2.6, 0]], 0.24, 6, tone, { caps: false });
    twine.ball(0, -2.6, 0, [0.52, 0.5, 0.5], tone, 8, 6);
    // Its price, or whatever he has scribbled there.
    const paper = bench('skin');
    paper.quad([[1.3, -4.9, 0.95], [2.5, -5.2, 1.05], [2.75, -4.2, 1], [1.55, -3.9, 0.9]], PAPER[2] as Tone, 1);
    paper.tube([[1.6, -4.5, 1.03], [1.9, -4.75, 1.06], [2.1, -4.4, 1.06], [2.4, -4.7, 1.08]], 0.06, 4, INK_TONES[0] as Tone, { caps: false });
  });
};
export const HAMS = HUNG.length;

/** A letter that somebody has laid down like a biscuit: flat, on its back, 3 long. */
export const biscuitModel = (assets: Assets, kind: number): string => {
  const letter = HUNG[kind % HUNG.length] as Solid;
  return forge(assets, `den_biscuit_${letter}`, (bench) => {
    solidLetter(bench('cap'), letter, 0, 0, 0.35, 0.95, 1.35, 0.36, GOLDEN, 7);
  });
};

// ---------------------------------------------------------------------------- pencils, rulers, signs

const PENCILS = tones('#d8a82c', '#b83040', '#2f6a9c', '#3c8050');
/** A pencil as a pit prop: 40 long, standing on its eraser. */
export const pencilModel = (assets: Assets, kind: number): string =>
  forge(assets, `den_prop_${kind % PENCILS.length}`, (bench) => {
    const tone = PENCILS[kind % PENCILS.length] as Tone;
    const skin = bench('skin');
    const r = 1.15;
    const hex = (y: number, w: number): Point[] => Array.from({ length: 6 }, (_, i): Point => { const a = (i / 6) * TAU + 0.52; return [Math.cos(a) * w, y, Math.sin(a) * w]; });
    const sides = (low: number, high: number, w0: number, w1: number, color: Tone, light = 1): void => {
      const [a, b] = [hex(low, w0), hex(high, w1)];
      for (let i = 0; i < 6; i++) skin.quad([a[(i + 1) % 6] as Point, a[i] as Point, b[i] as Point, b[(i + 1) % 6] as Point], color, light * (0.86 + 0.2 * Math.sin(i * 1.05 + 0.6)));
    };
    skin.lathe([0, 0, 0], [0, 1, 0], [[0, 0.7], [0.3, 1.02], [2.2, 1.05]], 12, new THREE.Color('#e08a90'));
    bench('metal').lathe([0, 0, 0], [0, 1, 0], [[2.1, 1.1], [2.3, 1.2], [2.8, 1.1], [3.1, 1.2], [3.6, 1.1], [3.9, 1.2], [4.2, 1.14]], 12, STEEL[1] as Tone);
    sides(4.1, 36, r, r, tone);
    for (const y of [30, 31.2]) sides(y, y + 0.7, r + 0.03, r + 0.03, BRASS[1] as Tone);
    sides(36, 39.4, r, 0.34, PAPER[1] as Tone);
    skin.lathe([0, 0, 0], [0, 1, 0], [[39.3, 0.35], [40.4, 0.06]], 8, INK_TONES[0] as Tone);
  });

const scale = (): string =>
  printed('den-ruler', () => {
    const pen = canvas(1024, 96, '#e8b868');
    pen.strokeStyle = 'rgba(140, 80, 30, 0.35)';
    for (let i = 0; i < 9; i++) {
      pen.beginPath();
      pen.moveTo(0, i * 11 + 3);
      pen.bezierCurveTo(300, i * 11 + 9, 700, i * 11 - 6, 1024, i * 11 + 3);
      pen.stroke();
    }
    pen.fillStyle = '#2a1c30';
    pen.font = `800 34px ${ROUND}`;
    pen.textAlign = 'center';
    for (let i = 0; i <= 80; i++) pen.fillRect(8 + i * 12.6, 0, 2.6, i % 10 === 0 ? 34 : i % 5 === 0 ? 24 : 15);
    for (let i = 0; i <= 8; i++) pen.fillText(String(i), 10 + i * 126 + (i === 0 ? 8 : 0), 72);
    return pen.canvas;
  }, { fromTop: false });
export const RULER = 'den-ruler';
/** A ruler as a beam, 40 long along X, 4 high. */
export const rulerModel = (assets: Assets): string => {
  scale();
  return forge(assets, 'den_ruler', (bench) => {
    const cloth = bench('cloth');
    const [w, h, d] = [20, 2, 0.45];
    const white = new THREE.Color('#ffffff');
    const face = (z: number, turn: number): void => {
      const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => cloth.vertex(x * w * turn, y * h, z, 0, 0, turn, (x + 1) / 2, (y + 1) / 2, white)) as [number, number, number, number];
      cloth.triangle(c[0], c[1], c[2]);
      cloth.triangle(c[0], c[2], c[3]);
    };
    face(d, 1);
    face(-d, -1);
    const wood = bench('wood');
    for (const s of [1, -1]) wood.quad([[-w, s * h, d * s], [w, s * h, d * s], [w, s * h, -d * s], [-w, s * h, -d * s]], TIMBER[1] as Tone, s > 0 ? 1 : 0.6);
    for (const s of [1, -1]) wood.quad([[s * w, -h, d * s], [s * w, -h, -d * s], [s * w, h, -d * s], [s * w, h, d * s]], TIMBER[1] as Tone, 0.8);
  });
};

/** A board with a word, its middle the origin, looking to +Z; it hangs on two strings. */
export function signBoard(word: Word, high: number, tone: 'wood' | 'blue' | 'red', strings = 0): THREE.Object3D {
  const n = [...word].length;
  const wide = (high * (112 * n + 60)) / 200;
  return made((bench) => {
    const face = bench(`cloth|${sign(word, tone)}`);
    const white = new THREE.Color('#ffffff');
    const c = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([x, y]) => face.vertex((x * wide) / 2, (y * high) / 2, 0.24, 0, 0, 1, (x + 1) / 2, (y + 1) / 2, white)) as [number, number, number, number];
    face.triangle(c[0], c[1], c[2]);
    face.triangle(c[0], c[2], c[3]);
    block(bench('wood'), 0, -high / 2 - 0.2, 0, wide + 0.5, high + 0.4, 0.44, TIMBER[0] as Tone, 0.1);
    if (strings > 0) for (const s of [-1, 1]) bench('cloth').tube([[s * wide * 0.4, high / 2, 0], [s * wide * 0.36, high / 2 + strings, 0]], 0.12, 5, new THREE.Color('#e8d0a0'), { caps: false });
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) bench('gold').ball((x * wide) / 2 - x * 0.5, (y * high) / 2 - y * 0.45, 0.3, [0.22, 0.22, 0.12], BRASS[1] as Tone, 7, 5);
  });
}

/** A chain, `long` units from the origin upwards. */
export function chain(m: ReturnType<Bench>, x: number, y: number, z: number, long: number, size: number, tone: Tone = STEEL[0] as Tone): void {
  const step = size * 2.3;
  for (let h = 0, i = 0; h < long; h += step, i++) {
    m.tube(Array.from({ length: 10 }, (_, k): Point => {
      const a = (k / 10) * TAU;
      const [u, v] = [Math.cos(a) * size * 0.72, Math.sin(a) * size * 1.4];
      return i % 2 ? [x + u, y + h + v + size, z] : [x, y + h + v + size, z + u];
    }), size * 0.24, 5, tone, { closed: true });
  }
}

/** A cork, a good 2.6 long; its middle is the origin. */
export const corkModel = (assets: Assets): string =>
  forge(assets, 'den_cork', (bench) => {
    bench('wood').lathe([0, 0, 0], [0, 1, 0], [[-1.35, 0.001], [-1.34, 0.9], [-1.2, 1.02], [1.15, 1.26], [1.34, 1.12], [1.35, 0.001]], 16, (t) => shade.set('#d8a468').multiplyScalar(0.85 + 0.25 * t), (_t, a) => 1 + 0.025 * Math.sin(a * 9));
    const ink = bench('skin');
    ink.lathe([0, 0, 0], [0, 1, 0], [[-1.38, 0.001], [-1.37, 0.94], [-1.1, 1.05], [-0.5, 1.09]], 16, INK_TONES[0] as Tone, (t, a) => 1 + 0.03 * t * Math.sin(a * 6));
    const pits = new Random('pits');
    for (let i = 0; i < 16; i++) {
      const [a, y] = [pits.range(0, TAU), pits.range(-0.6, 1)];
      const r = 1.13 + y * 0.1;
      ink.ball(Math.cos(a) * r, y, Math.sin(a) * r, [0.1, 0.13, 0.1], TIMBER[2] as Tone, 5, 4);
    }
  });
