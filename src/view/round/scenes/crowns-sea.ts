import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import { NO_MIRROR } from '../../scatter';
import { lerp } from '../shapes';

/** A sea of clouds over the forest. The tips of the trees look out of it. */

export interface SeaLook {
  /** Lit side, shaded side, and the light that shines through its edges. */
  lit: THREE.ColorRepresentation;
  shade: THREE.ColorRepresentation;
  edge: THREE.ColorRepresentation;
}

const LONG = 90;
const STEP = 7.5;
const WIDE = 300;
const COLUMNS = 44;

const VERTEX = /* glsl */ `
varying vec3 vW; varying float vHigh;
${GLSL_SHARED}
float puffs(vec2 p) {
  vec2 drift = uTime * vec2(0.0011, 0.0006);
  float a = texture2D(uNoise, p * 0.0042 + drift).r;
  float b = texture2D(uNoise, p * 0.013 - drift * 1.6 + 0.3).r;
  return a * 0.62 + b * 0.38;
}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  float h = puffs(w.xz);
  vHigh = h;
  w.y += (smoothstep(0.28, 0.72, h) - 0.5) * 5.0;
  vW = w.xyz;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

/** The heaps that tower over the sea. `aFold`: 0 deep in a fold between two balls, 1 far from all folds. */
const HEAP_VERTEX = /* glsl */ `
attribute float aFold;
varying vec3 vW, vN; varying float vHigh, vFold;
${GLSL_SHARED}
void main() {
  vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0);
  vN = normalize(mat3(instanceMatrix) * normal);
  // They swell and shrink very slowly.
  w.xyz += vN * (texture2D(uNoise, w.xz * 0.011 + uTime * 0.0025).r - 0.5) * 2.2;
  vHigh = position.y;
  vFold = aFold;
  vW = w.xyz;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

const HEAP_FRAGMENT = /* glsl */ `
varying vec3 vW, vN; varying float vHigh, vFold;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
uniform vec3 uLit, uShade, uEdge;
void main() {
  vec3 V = normalize(cameraPosition - vW);
  vec3 rough = vec3(texture2D(uNoise, vW.xz * 0.034 + vW.y * 0.02).r, texture2D(uNoise, vW.zx * 0.029 + vW.y * 0.034).g, texture2D(uNoise, vW.xy * 0.031 + vW.z * 0.015).r) - 0.5;
  vec3 bumps = rough * 0.9;
#ifndef LIGHT
  bumps += (vec3(texture2D(uNoise, vW.xz * 0.11 + vW.y * 0.07).r, texture2D(uNoise, vW.zx * 0.1 + vW.y * 0.12).g, texture2D(uNoise, vW.xy * 0.12 + vW.z * 0.06).r) - 0.5) * 0.5;
#endif
  vec3 N = normalize(vN + bumps);
  float lit = smoothstep(-0.55, 1.0, dot(N, uMoonDir) * 0.7 + N.y * 0.42);
  lit *= 0.62 + 0.38 * vFold;
  vec3 c = mix(uShade * 0.86, uLit, lit);
  float toSun = pow(max(dot(-V, uMoonDir), 0.0), 3.0);
  float rim = pow(1.0 - max(dot(N, V), 0.0), 2.0);
  c += uEdge * (rim * (0.08 + 0.7 * toSun) * (0.4 + 0.6 * vFold) + lit * lit * lit * 0.16);
  c = mix(uShade * 0.84, c, smoothstep(-1.4, 4.2, vHigh));
  gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
}`;

/** A trunk that stands in the clouds: where it is, and how thick. */
export interface Foot {
  s: number;
  x: number;
  r: number;
}

interface Ball {
  x: number;
  y: number;
  z: number;
  r: number;
}

type Range = readonly [number, number];

/** Balls all around: how far out, how high and how large. */
function ring(random: Random, count: number, far: Range, y: Range, r: Range, long = 1): Ball[] {
  const first = random.range(0, 6.28);
  return Array.from({ length: count }, (_, i) => {
    const a = first + (i / count) * Math.PI * 2 + random.range(-0.25, 0.25);
    const out = random.range(...far);
    return { x: Math.cos(a) * out * long, y: random.range(...y), z: Math.sin(a) * out, r: random.range(...r) };
  });
}

/** One heap: many balls that have grown together, wide below and round above. */
const heap = (random: Random): Ball[] => [
  { x: 0, y: 0.8, z: 0, r: 5 },
  ...ring(random, 5, [4, 5.8], [0.2, 1.6], [2.8, 3.9], 1.3),
  ...ring(random, 5, [7, 9.4], [-0.7, 0.2], [1.8, 2.9], 1.3),
  ...ring(random, 3, [1.5, 2.9], [3.4, 4.8], [2, 2.9], 1.3),
];

/** Balls that have climbed up a trunk: it stands in the middle. */
const collar = (random: Random): Ball[] => [
  ...ring(random, 7, [2.8, 3.8], [2.8, 4.9], [2.3, 3.2]),
  ...ring(random, 8, [5.6, 7], [0.7, 2.4], [2.5, 3.5]),
  ...ring(random, 7, [8.8, 11], [-0.9, 0.3], [2, 3.1]),
];

/** The surface of a heap; `light` for far away. */
function shape(balls: readonly Ball[], light: boolean): THREE.BufferGeometry {
  const position: number[] = [];
  const normal: number[] = [];
  const fold: number[] = [];
  const index: number[] = [];
  const [rows, sides] = light ? [3, 8] : [5, 11];
  for (const ball of balls) {
    const { x, y, z, r } = ball;
    const first = position.length / 3;
    const hidden: boolean[] = [];
    for (let j = 0; j <= rows; j++) {
      const up = lerp(-0.45, Math.PI / 2, j / rows);
      for (let k = 0; k < sides; k++) {
        const b = ((k + (j % 2) * 0.5) / sides) * Math.PI * 2;
        const [nx, ny, nz] = [Math.cos(b) * Math.cos(up), Math.sin(up), Math.sin(b) * Math.cos(up)];
        const [px, py, pz] = [x + nx * r, y + ny * r * 0.88, z + nz * r];
        // How far it is from the surface of the other balls: inside of one it is never seen.
        let free = 9;
        for (const other of balls) if (other !== ball) free = Math.min(free, Math.hypot(px - other.x, (py - other.y) / 0.88, pz - other.z) - other.r);
        hidden.push(free < -0.5 || py < -2.4);
        fold.push(Math.min(1, Math.max(0, free / 1.5)));
        position.push(px, py, pz);
        // Light falls on the ball, and a little on the whole heap as on one.
        const [mx, my, mz] = [nx + (x / 9) * 0.6, ny + (y / 9) * 0.5, nz + (z / 9) * 0.6];
        const n = Math.hypot(mx, my, mz) || 1;
        normal.push(mx / n, my / n, mz / n);
      }
    }
    for (let j = 0; j < rows; j++) for (let k = 0; k < sides; k++) {
      const next = (k + 1) % sides;
      const [a, b, c, d] = [j * sides + k, j * sides + next, (j + 1) * sides + k, (j + 1) * sides + next];
      for (const [p, q, t] of (j % 2 ? [[a, c, d], [a, d, b]] : [[a, c, b], [b, c, d]]) as [number, number, number][]) if (!(hidden[p] && hidden[q] && hidden[t])) index.push(first + p, first + q, first + t);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aFold', new THREE.Float32BufferAttribute(fold, 1));
  g.setIndex(index);
  return g;
}

const FRAGMENT = /* glsl */ `
varying vec3 vW; varying float vHigh;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
uniform vec3 uLit, uShade, uEdge; uniform float uThin;
float puffs(vec2 p) {
  vec2 drift = uTime * vec2(0.0011, 0.0006);
  float a = texture2D(uNoise, p * 0.0042 + drift).r;
  float b = texture2D(uNoise, p * 0.013 - drift * 1.6 + 0.3).r;
  return a * 0.62 + b * 0.38;
}
void main() {
  vec2 p = vW.xz;
  float h = puffs(p);
  vec2 sun = normalize(uMoonDir.xz + 1e-4);
  // The side of a wave towards the sun is lit, softly.
  float slope = (h - puffs(p + sun * 14.0)) * 2.4;
  float lit = clamp(0.3 + slope + (h - 0.5) * 1.2, 0.0, 1.0);
  vec3 V = normalize(vW - cameraPosition);
  float toSun = pow(max(dot(normalize(vec3(V.x, 0.0, V.z)), normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z))), 0.0), 4.0);
  vec3 c = mix(uShade * 0.84, uLit, lit * lit * (3.0 - 2.0 * lit) * 0.8);
  c += uEdge * toSun * 0.22 * lit;
  // The lower layer is closed, the upper one a veil in shreds.
  float alpha = mix(1.0, 0.6 * smoothstep(0.46, 0.7, h), uThin);
  if (alpha < 0.02) discard;
  gl_FragColor = vec4(atmosphere(c, vW, vec3(0.0, 1.0, 0.0)), alpha);
}`;

export class CloudSea {
  readonly group = new THREE.Group();
  /** `near`: only shown when that near (true) or that far away (false). */
  private readonly pieces: { mesh: THREE.Mesh; from: number; to: number; near?: boolean }[] = [];
  private readonly uniforms: Record<'uLit' | 'uShade' | 'uEdge', THREE.IUniform<THREE.Color>>;
  private readonly color = new THREE.Color();

  /** `high`: how far the clouds stand above the country. `feet`: around each of them the clouds are heaped up. `light`: fewer and simpler heaps, and no veil over them. */
  constructor(land: Land, private readonly high: number, look: SeaLook, feet: readonly Foot[], light = false) {
    this.uniforms = { uLit: { value: new THREE.Color(look.lit) }, uShade: { value: new THREE.Color(look.shade) }, uEdge: { value: new THREE.Color(look.edge) } };
    const material = (thin: number): THREE.ShaderMaterial => new THREE.ShaderMaterial({ uniforms: { ...shared(), ...this.uniforms, uThin: { value: thin } }, transparent: true, depthWrite: thin === 0, side: THREE.DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT });
    const [thick, thin] = [material(0), material(1)];
    const { path } = land;
    const clamp = (s: number): number => Math.min(path.length, Math.max(0, s));
    const v = new THREE.Vector3();
    // The bends of the way are gentle enough: the rows never cross within this width.
    for (let from = -120; from < path.length + 420; from += LONG) {
      const rows = Math.round(LONG / STEP);
      const position: number[] = [];
      const index: number[] = [];
      for (let j = 0; j <= rows; j++) {
        const s = from + (j / rows) * LONG;
        for (let i = 0; i <= COLUMNS; i++) {
          const u = (i / COLUMNS) * 2 - 1;
          path.point(s, Math.sign(u) * Math.abs(u) ** 1.35 * WIDE, 0, v);
          position.push(v.x, land.country(clamp(s)) + high, v.z);
          if (j === rows || i === COLUMNS) continue;
          const a = j * (COLUMNS + 1) + i;
          index.push(a, a + 1, a + COLUMNS + 1, a + 1, a + COLUMNS + 2, a + COLUMNS + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setIndex(index);
      g.computeBoundingSphere();
      for (const [m, up, order] of light ? ([[thick, 0, 8]] as const) : ([[thick, 0, 8], [thin, 5, 9]] as const)) {
        const mesh = new THREE.Mesh(g, m);
        mesh.position.y = up;
        mesh.renderOrder = order;
        mesh.layers.set(NO_MIRROR);
        this.group.add(mesh);
        this.pieces.push({ mesh, from, to: from + LONG });
      }
    }
    this.heaps(land, feet, light);
  }

  /** Low heaps near the way, high ones farther out, and one around the foot of every trunk: the flat clouds would cut it off like a saw. */
  private heaps(land: Land, feet: readonly Foot[], light: boolean): void {
    const random = new Random('heaps');
    const { path } = land;
    const material = new THREE.ShaderMaterial({ ...(light ? { defines: { LIGHT: '' } } : {}), uniforms: { ...shared(), ...this.uniforms }, vertexShader: HEAP_VERTEX, fragmentShader: HEAP_FRAGMENT });
    const kinds = [heap, heap, heap, collar, collar].map((make) => make(random)).map((balls) => [shape(balls, light), shape(balls, true)] as const);
    const v = new THREE.Vector3();
    const [q, size, m] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4()];
    for (let from = -120; from < path.length + 420; from += LONG) {
      const places = kinds.map((): THREE.Matrix4[] => []);
      const put = (kind: number, s: number, x: number, w: number, h: number): void => {
        path.point(s, x, 0, v);
        v.y = land.country(Math.min(path.length, Math.max(0, s))) + this.high - 1.4;
        q.setFromAxisAngle(UP, random.range(0, 6.28));
        (places[kind] as THREE.Matrix4[]).push(m.clone().compose(v, q, size.set(w, w * h, w)));
      };
      for (let i = 0; i < (light ? 57 : 84); i++) {
        const s = from + random.range(0, LONG);
        const x = random.pick([-1, 1]) * WIDE * 0.96 * random.next() ** 1.25;
        const far = Math.min(1, Math.abs(x) / 130);
        put(i % 3, s, x, random.range(0.6, 1.2) * (0.9 + far * 1.7), random.range(0.6, 1) * (0.7 + far * 0.55));
      }
      feet.forEach(({ s, x, r }, i) => {
        if (s >= from && s < from + LONG) put(3 + (i % 2), s, x, 0.35 + r * 0.21, random.range(0.95, 1.2));
      });
      places.forEach((list, i) => {
        if (list.length === 0) return;
        for (const near of [true, false]) {
          const mesh = new THREE.InstancedMesh((kinds[i] as (typeof kinds)[number])[near ? 0 : 1], material, list.length);
          list.forEach((each, k) => mesh.setMatrixAt(k, each));
          mesh.computeBoundingSphere();
          mesh.layers.set(NO_MIRROR);
          this.group.add(mesh);
          this.pieces.push({ mesh, from, to: from + LONG, near });
        }
      });
    }
  }

  /** Its colours move towards others. */
  look(look: SeaLook, k: number): void {
    this.uniforms.uLit.value.lerp(this.color.set(look.lit), k);
    this.uniforms.uShade.value.lerp(this.color.set(look.shade), k);
    this.uniforms.uEdge.value.lerp(this.color.set(look.edge), k);
  }

  update(s: number, sight: number): void {
    for (const { mesh, from, to, near } of this.pieces) mesh.visible = to > s - 40 && from < s + sight && (near === undefined || near === from < s + 45);
  }

  dispose(): void {
    for (const { mesh } of this.pieces) mesh.geometry.dispose();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
