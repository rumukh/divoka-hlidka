import * as THREE from 'three';

import { Random } from '../../../core/rng';
import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import { Mesher, type Point, type Tone, tones } from '../../mesher';
import { canvas, diamond, type Pen, printed } from '../../scenes/books-print';
import { part } from '../shapes';

/** What all rooms of the hunting lodge are made of: colours, cloths and papers, candle flames, and small things that lie about. */

export const TAU = Math.PI * 2;

export const DARK = tones('#5c3521', '#6f4229', '#472717', '#834f31');
export const OAK = tones('#94613a', '#ab7446', '#7a4d2c', '#c08a58');
export const PINE = tones('#c89a62', '#dcb27c', '#a97c48', '#ecc994');
export const RED = tones('#a01d28', '#c02d33', '#6e121b', '#d8453f');
export const GREEN = tones('#1f4a38', '#2c6148', '#143228', '#3f7c5c');
export const BLUE = tones('#274a86', '#3a66ac', '#18305c', '#6a94d0');
export const BRASS = tones('#c98f38', '#e6b557', '#96662a', '#f2cf86');
export const COPPER = tones('#a95b36', '#c97b4e', '#7a3c22', '#e4a67e');
export const STEEL = tones('#7c899e', '#a9b6ca', '#4c566a', '#d4dce8');
export const SILVER = tones('#c4c8d2', '#e4e6ec', '#8e94a4', '#f8f8fa');
export const IRON = tones('#3c3f4e', '#565a6c', '#272933', '#767b90');
export const CREAM = tones('#f0e2c2', '#fff4da', '#d2be96', '#fffaf0');
export const STONES = tones('#a89a8c', '#bcae9e', '#8a7d72', '#cfc3b4');
export const GAY = tones('#d8423c', '#f0b030', '#3f86c8', '#5aa85a', '#e87a34', '#8a5ac0', '#f4e6c4', '#e86a94');

/** The element with this number; the list goes round. */
export const nth = <T>(list: readonly T[], i: number): T => list[((i % list.length) + list.length) % list.length] as T;
/** `count` numbers from 0. */
export const each = (count: number): number[] => Array.from({ length: count }, (_, i) => i);
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t;
export const soft = (a: number, b: number, v: number): number => THREE.MathUtils.smoothstep(v, a, b);

/** Collects the parts of a thing by the names of their surfaces: 'wood', or with a variant 'cloth|tartan'. */
export type Bench = (surface: string) => Mesher;
export type Add = (...things: readonly THREE.Object3D[]) => void;

/** Builds a thing from its parts; `add` is for what is a mesh already. */
export function made(make: (bench: Bench, add: Add) => void): THREE.Group {
  const parts = new Map<string, Mesher>();
  const root = new THREE.Group();
  make(
    (surface) => {
      let found = parts.get(surface);
      if (!found) parts.set(surface, (found = new Mesher()));
      return found;
    },
    (...things) => void root.add(...things),
  );
  for (const [surface, mesher] of parts) {
    if (mesher.empty) continue;
    const [name, variant = ''] = surface.split('|') as [string, string?];
    root.add(part(mesher.geometry(), name, variant));
  }
  return root;
}

/**
 * What moves by itself in a thing: `act` is called for every picture, with how far the thing is from its place and with its `kick`: 1 when
 * it has just thrown her into the air, falling to 0. `loose` are the parts it moves.
 */
export interface Alive {
  loose: readonly THREE.Object3D[];
  act(now: number, dt: number, away: { s: number; x: number; y: number }, kick: number): void;
}
export function alive<T extends THREE.Object3D>(root: T, loose: readonly THREE.Object3D[], act: Alive['act']): T {
  root.userData.alive = { loose, act } satisfies Alive;
  return root;
}

/** It hangs from the ceiling: its rope is `long` and fastened right above the place where it rests. */
export const hung = <T extends THREE.Object3D>(root: T, rope: THREE.Object3D, long: number): T => {
  root.add(rope);
  return alive(root, [rope], (_now, _dt, { s, x }) => void rope.rotation.set(s / long, 0, x / long));
};

/** A box around (x, z) from `low` to `high`. */
export function box(m: Mesher, x: number, low: number, high: number, z: number, wide: number, deep: number, tone: Tone, bevel = 0.08, shift = 0): void {
  m.board(x - wide / 2, x + wide / 2, [low, low], [high, high], z + deep / 2, deep, tone, bevel, shift);
}

const WHITE = new THREE.Color(1, 1, 1);
/** A picture that fills a rectangle looking to +Z. */
export function picture(bench: Bench, surface: string, x0: number, x1: number, y0: number, y1: number, z: number, light = 1): void {
  const m = bench(surface);
  const at = (x: number, y: number, u: number, v: number): number => m.vertex(x, y, z, 0, 0, 1, u, v, WHITE, light);
  const [a, b, c, d] = [at(x0, y0, 0, 1), at(x1, y0, 1, 1), at(x1, y1, 1, 0), at(x0, y1, 0, 0)];
  m.triangle(a, b, c);
  m.triangle(a, c, d);
}
/** The same, lying on its back: its lower edge is at `z1`. */
export function sheet(bench: Bench, surface: string, x0: number, x1: number, z0: number, z1: number, y: number, light = 1): void {
  const m = bench(surface);
  const at = (x: number, z: number, u: number, v: number): number => m.vertex(x, y, z, 0, 1, 0, u, v, WHITE, light);
  const [a, b, c, d] = [at(x0, z1, 0, 1), at(x1, z1, 1, 1), at(x1, z0, 1, 0), at(x0, z0, 0, 0)];
  m.triangle(a, b, c);
  m.triangle(a, c, d);
}

/** A soft line through the points of an outline, for things turned on a lathe. */
export function curved(points: readonly (readonly [number, number])[], fine = 4): [number, number][] {
  const at = (i: number): readonly [number, number] => points[Math.min(points.length - 1, Math.max(0, i))] as readonly [number, number];
  const out: [number, number][] = [];
  for (let i = 0; i < points.length - 1; i++) {
    const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    // An edge stays an edge.
    const sharp = Math.abs(a[0] - b[0]) < 1e-3 || Math.abs(a[1] - b[1]) < 1e-3;
    for (let k = 0; k < (sharp ? 1 : fine); k++) {
      const t = sharp ? 0 : k / fine;
      const mid = (j: 0 | 1): number => 0.5 * (2 * a[j] + (b[j] - p[j]) * t + (2 * p[j] - 5 * a[j] + 4 * b[j] - q[j]) * t * t + (3 * a[j] - p[j] - 3 * b[j] + q[j]) * t * t * t);
      out.push([mid(0), Math.max(0.001, mid(1))]);
    }
  }
  const last = at(points.length - 1);
  out.push([last[0], last[1]]);
  return out;
}

/** Points around a level circle. */
export const ring = (x: number, y: number, z: number, r: number, count = 20): Point[] => each(count).map((i): Point => [x + Math.cos((i / count) * TAU) * r, y, z + Math.sin((i / count) * TAU) * r]);

/** A leg turned on a lathe, from `top` down to `low`. */
export function leg(m: Mesher, x: number, z: number, low: number, top: number, r: number, tone: Tone): void {
  const tall = top - low;
  m.lathe([x, low, z], [0, 1, 0], [[0, r * 0.5], [0.05 * tall, r * 0.9], [0.12 * tall, r * 0.55], [0.2 * tall, r * 0.5], [0.45 * tall, r * 0.72], [0.62 * tall, r * 1.05], [0.72 * tall, r * 0.6], [0.76 * tall, r * 0.95], [0.8 * tall, r * 0.62], [tall, r]], 12, tone);
}

/** A candle with its drips; returns where its flame is. */
export function candle(m: Mesher, x: number, y: number, z: number, tall: number, r = 0.13): Point {
  m.lathe([x, y, z], [0, 1, 0], [[0, r * 1.15], [tall * 0.2, r * 1.02], [tall * 0.96, r], [tall, r * 0.82], [tall - 0.02, 0.001]], 10, CREAM[1] as Tone, (t, a) => 1 + 0.12 * Math.max(0, Math.sin(a * 3 + t * 4)) * t);
  return [x, y + tall, z];
}

// ------------------------------------------------------------------------------------- candle light

/** Flames that always face the camera, in the space of the thing they belong to. The last number is their size. */
export function flames(places: readonly (readonly [x: number, y: number, z: number, size?: number])[], color: THREE.ColorRepresentation = '#ffa63c'): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = new Float32Array(places.length * 4);
  const bounds = new THREE.Box3();
  places.forEach(([x, y, z, size = 1], i) => {
    at.set([x, y, z, size], i * 4);
    bounds.expandByPoint(new THREE.Vector3(x, y, z));
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(at, 4));
  g.instanceCount = places.length;
  g.boundingSphere = new THREE.Sphere();
  bounds.getBoundingSphere(g.boundingSphere);
  g.boundingSphere.radius += 3;
  const material = new THREE.ShaderMaterial({
    name: 'film',
    uniforms: { ...shared(), uColor: { value: new THREE.Color(color) } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      varying vec2 vP; varying float vSeed, vSeen;
      void main() {
        vP = position.xy * 4.2;
        vec4 w = modelMatrix * vec4(aPlace.xyz, 1.0);
        vSeed = dot(w.xyz, vec3(1.7, 3.1, 2.3)) * 0.05 + aPlace.w * 7.0;
        float d = distance(w.xyz, cameraPosition);
        vSeen = (1.0 - hazeAmount(cameraPosition, (w.xyz - cameraPosition) / d, d)) * smoothstep(1.0, 3.0, d);
        vec4 m = viewMatrix * w;
        m.xy += vP * aPlace.w * 0.34 + vec2(0.0, 0.2 * aPlace.w);
        // A little nearer, so that the glow is not cut off by the candle.
        m.z += 0.25;
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vSeed, vSeen; uniform vec3 uColor; uniform float uTime;
      void main() {
        float t = uTime * 7.0 + vSeed * 40.0;
        float shake = sin(t) * 0.5 + sin(t * 1.7 + 2.0) * 0.5;
        vec2 p = vP;
        p.x += (p.y + 0.3) * 0.1 * shake * step(-0.3, p.y);
        float high = 1.0 + 0.1 * sin(t * 0.8 + 1.0);
        // Round below, pointed above.
        float y = (p.y + 0.42) / (1.55 * high);
        float wide = 0.44 * sqrt(max(y, 0.0)) * (1.0 - y) * 2.1;
        float body = smoothstep(0.0, 0.1, wide - abs(p.x)) * step(0.0, y) * step(y, 1.0);
        float heart = smoothstep(0.0, 0.16, wide * 0.6 - abs(p.x)) * smoothstep(0.75, 0.2, y) * step(0.0, y);
        float r = length(vP * vec2(1.0, 0.92)) / 4.2;
        float halo = pow(max(1.0 - r, 0.0), 3.4) * (0.5 + 0.05 * shake);
        vec3 c = uColor * body * 1.9 + vec3(1.6, 1.25, 0.7) * heart + uColor * vec3(1.0, 0.72, 0.5) * halo * 0.62;
        gl_FragColor = vec4(c * vSeen, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 39;
  mesh.userData.own = true;
  return mesh;
}

/** Fire that burns on logs: `wide` and `tall`, seen from +Z, its foot at the origin. */
export function fire(wide: number, tall: number): THREE.Mesh {
  const shapes: number[] = [];
  const layers: number[] = [];
  const index: number[] = [];
  [[0, 0, 1], [0.9, 0.35, 0.8], [-0.7, 0.7, 0.92]].forEach(([z, seed, size], i) => {
    const w = (wide / 2) * (size as number);
    const h = tall * (size as number);
    for (const [x, y] of [[-1, 0], [1, 0], [1, 1], [-1, 1]] as const) {
      shapes.push(x * w, y * h, z as number);
      layers.push(x, y, seed as number);
    }
    index.push(...[0, 1, 2, 0, 2, 3].map((k) => k + i * 4));
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(shapes, 3));
  g.setAttribute('aLayer', new THREE.Float32BufferAttribute(layers, 3));
  g.setIndex(index);
  const material = new THREE.ShaderMaterial({
    name: 'film',
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `attribute vec3 aLayer; varying vec3 vL; void main() { vL = aLayer; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vL; uniform float uTime; uniform sampler2D uNoise;
      void main() {
        float t = uTime * 0.55 + vL.z * 7.0;
        vec2 p = vL.xy;
        float lick = texture2D(uNoise, vec2(p.x * 0.17 + vL.z, p.y * 0.16 - t * 0.55)).r;
        float fine = texture2D(uNoise, vec2(p.x * 0.42 - vL.z, p.y * 0.34 - t * 1.05)).g;
        float tongues = 0.62 + 0.38 * sin(p.x * 7.0 + vL.z * 9.0 + sin(t * 2.3) * 0.7);
        float edge = 1.0 - pow(abs(p.x), 2.4);
        float k = edge * (0.42 + 0.72 * tongues) * (0.55 + lick * 0.75) - p.y * (0.72 + 0.5 * fine) - 0.1;
        k = smoothstep(0.0, 0.42, k) * smoothstep(0.0, 0.05, p.y + 0.04);
        vec3 c = mix(vec3(0.75, 0.1, 0.01), vec3(1.0, 0.42, 0.06), smoothstep(0.05, 0.5, k));
        c = mix(c, vec3(1.0, 0.86, 0.42), smoothstep(0.5, 1.0, k) * (1.0 - p.y * 0.6));
        gl_FragColor = vec4(c * k * 1.35, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 34;
  mesh.userData.own = true;
  return mesh;
}

// ----------------------------------------------------------------------------------- the night outside

/**
 * What one sees through a window pane: the night sky with stars and the moon, hills and spruces in the snow, and flakes that fall. The things
 * outside have a depth of their own, so that they move behind the frame. `floor` = height of the ground outside, `moon` = where the moon
 * hangs, in the world, and its radius: near behind the glass it can be seen from everywhere in the room.
 */
export function nightPane(floor: number, moon: THREE.Vector3, size: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'film',
    uniforms: { ...shared(), uFloor: { value: floor }, uMoon: { value: new THREE.Vector4(moon.x, moon.y, moon.z, size) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; vT = uv; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN; varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_HAZE}
      uniform float uFloor; uniform vec4 uMoon;
      /** A row of spruces: how much of one is at this place along the row and at this height. */
      float spruces(float along, float high, float seed) {
        float cell = floor(along), at = fract(along) - 0.5;
        float r = hash12(vec2(cell, seed));
        float tall = 0.62 + 0.38 * r;
        float y = high / tall;
        float steps = fract(y * 7.0);
        float wide = (1.0 - y) * 0.42 * (0.72 + 0.5 * (1.0 - steps));
        return step(abs(at + (r - 0.5) * 0.25), wide) * step(0.0, 1.0 - y);
      }
      void main() {
        vec3 dir = normalize(vW - cameraPosition);
        vec3 n = normalize(vN);
        float up = dir.y;
        vec3 c = mix(vec3(0.045, 0.105, 0.3), vec3(0.012, 0.03, 0.12), smoothstep(-0.05, 0.6, up));
        // Stars.
        vec3 q = dir * 46.0, cell = floor(q);
        vec3 star = hash33(cell);
        float far = length(fract(q) - 0.5 - (star - 0.5) * 0.6);
        c += vec3(0.75, 0.85, 1.0) * step(0.86, star.x) * smoothstep(0.12, 0.0, far) * (0.5 + 0.5 * sin(uTime * (1.0 + star.y * 3.0) + star.z * 20.0)) * 0.9;
        // The moon with its halo.
        vec3 to = uMoon.xyz - cameraPosition;
        float m = acos(clamp(dot(dir, normalize(to)), -1.0, 1.0)) * length(to) / uMoon.w;
        float spots = texture2D(uNoise, dir.xy * 2.7 * length(to) / uMoon.w * 0.08 + dir.z).r;
        c += vec3(0.95, 0.97, 1.0) * smoothstep(1.03, 0.97, m) * (0.82 + 0.4 * spots) + vec3(0.16, 0.26, 0.55) * exp(-m * 0.45) + vec3(0.25, 0.34, 0.6) * exp(-m * 1.3);
        // Along the wall, for whatever stands parallel to it outside.
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), n));
        float away = max(abs(dot(dir, n)), 0.06);
        for (int i = 0; i < 3; i++) {
          float k = float(i), deep = 150.0 - 52.0 * k;
          vec3 hit = vW + dir * (deep / away);
          float along = dot(hit, side), high = hit.y - uFloor;
          float roll = texture2D(uNoise, vec2(along * 0.0013 + k * 0.37, k * 0.21)).r * (54.0 - 16.0 * k) - 14.0 * k - 4.0;
          float tree = spruces(along * (0.07 + 0.012 * k), (high - roll) / (16.0 + 3.0 * k), k);
          vec3 snowy = mix(vec3(0.1, 0.18, 0.42), vec3(0.3, 0.42, 0.72), 0.34 * k);
          vec3 wood = mix(vec3(0.05, 0.1, 0.26), vec3(0.03, 0.055, 0.14), k * 0.5);
          c = mix(c, wood, tree * 0.94);
          c = mix(c, snowy * (0.85 + 0.3 * texture2D(uNoise, vec2(along * 0.02, high * 0.03)).r), smoothstep(0.6, -0.6, high - roll));
        }
        // Flakes in three depths.
        for (int i = 0; i < 3; i++) {
          float deep = 5.0 + 9.0 * float(i);
          vec3 hit = vW + dir * (deep / away);
          vec2 p = vec2(dot(hit, side) + sin(uTime * 0.5 + float(i) + hit.y * 0.3) * 0.5, hit.y + uTime * (1.5 - 0.2 * float(i))) * 0.62;
          vec2 id = floor(p);
          vec2 off = hash33(vec3(id, float(i))).xy - 0.5;
          c += vec3(0.75, 0.84, 1.0) * smoothstep(0.085, 0.02, length(fract(p) - 0.5 - off * 0.7)) * 0.62;
        }
        // Frost grows from the edges of each pane, and the glass mirrors the room a little.
        vec2 edge = min(fract(vT), 1.0 - fract(vT));
        float frost = smoothstep(0.24, 0.0, min(edge.x, edge.y) + 0.24 * (texture2D(uNoise, vW.xy * 0.13 + vW.z * 0.11).g - 0.55));
        c = mix(c, vec3(0.42, 0.55, 0.85), frost * 0.62);
        c += hazeColor(reflect(dir, n)) * pow(1.0 - away, 3.0) * 0.35;
        float d = distance(vW, cameraPosition);
        gl_FragColor = vec4(mix(c * 1.25, hazeColor(dir), hazeAmount(cameraPosition, dir, d) * 0.6), 1.0);
      }`,
  });
}

/** Air in which the light of the moon can be seen, behind a window: from the wall down to the floor. Local: the window lies in the plane z = 0. */
export function moonbeam(wide: number, low: number, high: number, slant: THREE.Vector3, power = 1): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  const position: number[] = [];
  const uv: number[] = [];
  const index: number[] = [];
  const sheets = 5;
  for (let i = 0; i < sheets; i++) {
    const x = mix(-wide / 2, wide / 2, (i + 0.5) / sheets);
    const reach = (y: number): number => (y + 0.2) / Math.max(0.12, -slant.y);
    const first = position.length / 3;
    for (const [y, at] of [[low, 0], [high, 0], [high, 1], [low, 1]] as const) {
      const t = at * reach(y);
      position.push(x + slant.x * t, y + slant.y * t, slant.z * t);
      uv.push((y - low) / (high - low), at);
    }
    index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(index);
  const material = new THREE.ShaderMaterial({
    name: 'film',
    uniforms: { ...shared(), uPower: { value: power } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec3 vW; varying vec2 vT; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vT = uv; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec2 vT; uniform float uPower;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      void main() {
        float d = distance(vW, cameraPosition);
        float dust = 0.45 + 0.75 * noise3(vW * 0.42 + vec3(uTime * 0.12, uTime * 0.2, 0.0));
        float edge = smoothstep(0.0, 0.18, vT.x) * smoothstep(1.0, 0.82, vT.x) * smoothstep(1.02, 0.35, vT.y);
        gl_FragColor = vec4(uMoonColor * uPower * edge * dust * smoothstep(2.0, 9.0, d) * 0.052, 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 36;
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------- papers and cloths

const shade = (tone: string, k: number): string => `#${new THREE.Color(tone).multiplyScalar(k).getHexString()}`;
/** A colour as a part of a name: a "#" in the name of a surface would tint all of it. */
const named = (tone: string): string => tone.replace('#', '');

/** A stag's head with antlers, as it is woven into cloths and carved into chairs. */
export function stagHead(pen: Pen, x: number, y: number, r: number): void {
  pen.save();
  pen.translate(x, y);
  pen.scale(r, r);
  pen.beginPath();
  pen.moveTo(0, 0.92);
  pen.quadraticCurveTo(-0.24, 0.86, -0.2, 0.5);
  pen.quadraticCurveTo(-0.34, 0.2, -0.28, -0.04);
  pen.quadraticCurveTo(-0.62, -0.14, -0.56, -0.26);
  pen.quadraticCurveTo(-0.34, -0.24, -0.2, -0.16);
  pen.lineTo(0.2, -0.16);
  pen.quadraticCurveTo(0.34, -0.24, 0.56, -0.26);
  pen.quadraticCurveTo(0.62, -0.14, 0.28, -0.04);
  pen.quadraticCurveTo(0.34, 0.2, 0.2, 0.5);
  pen.quadraticCurveTo(0.24, 0.86, 0, 0.92);
  pen.fill();
  pen.lineCap = 'round';
  pen.lineWidth = 0.11;
  for (const s of [-1, 1]) {
    pen.beginPath();
    pen.moveTo(s * 0.14, -0.18);
    pen.quadraticCurveTo(s * 0.7, -0.4, s * 0.6, -1);
    for (const [a, b, c, d] of [[0.36, -0.34, 0.3, -0.74], [0.55, -0.55, 0.9, -0.76], [0.62, -0.78, 0.36, -1.06]] as const) {
      pen.moveTo(s * a, b);
      pen.lineTo(s * c, d);
    }
    pen.stroke();
  }
  pen.restore();
}

/** Wallpaper with large flowers in two shades of one colour, a little worn. */
export const damask = (tone: string): string =>
  printed(
    `damask${named(tone)}`,
    () => {
      const size = 512;
      const pen = canvas(size, size, tone);
      const random = new Random(tone);
      const flower = (x: number, y: number): void => {
        pen.save();
        pen.translate(x, y);
        for (const [color, k] of [[shade(tone, 1.4), 1], [shade(tone, 0.78), 0.55]] as const) {
          pen.fillStyle = color;
          for (const s of [-1, 1]) {
            for (const [dx, dy, a, w, h] of [[42, 34, 0.5, 62, 22], [54, -22, -0.35, 58, 20], [30, -72, -0.9, 52, 17], [26, 86, 1.1, 44, 14]] as const) {
              pen.beginPath();
              pen.ellipse(s * dx, dy, w * k, h * k, s * a, 0, TAU);
              pen.fill();
            }
          }
          pen.beginPath();
          pen.moveTo(0, -128 * k);
          pen.quadraticCurveTo(46 * k, -52 * k, 0, 14 * k);
          pen.quadraticCurveTo(-46 * k, -52 * k, 0, -128 * k);
          pen.fill();
        }
        pen.fillStyle = shade(tone, 1.6);
        diamond(pen, 0, 122, 17);
        pen.restore();
      };
      for (const [x, y] of [[128, 128], [384, 384], [128 + size, 128], [384 - size, 384], [128, 128 + size], [384, 384 - size]] as const) flower(x, y);
      for (let i = 0; i < 900; i++) {
        pen.fillStyle = `rgba(${random.next() < 0.5 ? '0,0,0' : '255,230,190'}, 0.05)`;
        pen.fillRect(random.range(0, size), random.range(0, size), random.range(1, 3), random.range(6, 40));
      }
      return pen.canvas;
    },
    { name: 'plaster', tile: [9, 9], fromTop: true },
  );

/** Tartan: bands of colours that cross. */
export const tartan = (name: string, field: string, band: string, line: string, size = 3.4): string =>
  printed(
    `tartan${name}`,
    () => {
      const n = 256;
      const pen = canvas(n, n, field);
      for (const turned of [false, true]) {
        for (const [at, wide, color, alpha] of [[20, 74, band, 0.62], [128, 30, band, 0.62], [186, 44, shade(field, 0.35), 0.5], [54, 5, line, 0.85], [141, 4, line, 0.85], [230, 7, '#fff2cc', 0.7]] as const) {
          pen.globalAlpha = alpha;
          pen.fillStyle = color;
          if (turned) pen.fillRect(at, 0, wide, n);
          else pen.fillRect(0, at, n, wide);
        }
      }
      // Twill: the thread runs slantwise.
      pen.globalAlpha = 0.14;
      pen.strokeStyle = '#000';
      for (let i = -n; i < n; i += 4) {
        pen.beginPath();
        pen.moveTo(i, 0);
        pen.lineTo(i + n, n);
        pen.stroke();
      }
      pen.globalAlpha = 1;
      return pen.canvas;
    },
    { tile: [size, size], fromTop: true },
  );

/** The red runner with its golden border, for the table and for the corridors. It repeats along V. */
export const runner = (tone: string, wide: number): string =>
  printed(
    `runner${named(tone)}_${wide}`,
    () => {
      const [w, h] = [512, 1024];
      const pen = canvas(w, h, tone);
      const gold = '#e2a83e';
      const border = (from: number, to: number, color: string): void => {
        pen.fillStyle = color;
        pen.fillRect(from, 0, to - from, h);
        pen.fillRect(w - to, 0, to - from, h);
      };
      border(0, 12, shade(tone, 0.5));
      border(20, 28, gold);
      border(30, 74, shade(tone, 0.62));
      border(76, 84, gold);
      for (let i = 0; i < 16; i++) {
        for (const x of [52, w - 52]) {
          pen.fillStyle = i % 2 ? gold : '#f6dfa4';
          diamond(pen, x, i * 64 + 32, i % 2 ? 19 : 12);
        }
      }
      // A twig with leaves winds along the middle.
      pen.lineCap = 'round';
      for (const [color, thick] of [[shade(tone, 0.55), 15], [gold, 7]] as const) {
        pen.strokeStyle = pen.fillStyle = color;
        pen.lineWidth = thick;
        pen.beginPath();
        for (let y = -20; y <= h + 20; y += 8) pen.lineTo(w / 2 + Math.sin((y / h) * TAU * 2) * 62, y);
        pen.stroke();
        for (let i = 0; i < 24; i++) {
          const y = (i + 0.5) * (h / 24);
          const x = w / 2 + Math.sin((y / h) * TAU * 2) * 62;
          const s = i % 2 ? 1 : -1;
          pen.beginPath();
          pen.ellipse(x + s * 32, y - 8, 28 + thick * 0.4, 9 + thick * 0.4, s * -0.6, 0, TAU);
          pen.fill();
        }
      }
      pen.fillStyle = gold;
      pen.strokeStyle = gold;
      for (const y of [256, 768]) stagHead(pen, w / 2, y, 0.001);
      pen.fillStyle = 'rgba(10, 2, 6, 0.13)';
      for (let y = 0; y < h; y += 4) pen.fillRect(0, y, w, 1.6);
      return pen.canvas;
    },
    { tile: [wide, wide * 2], fromTop: true },
  );

/** Papier mâché: patches of painted paper, and where the paint is thin one can read the newspaper. */
export const patchwork = (kind: number): string =>
  printed(
    `patchwork${kind}`,
    () => {
      const size = 512;
      const random = new Random(`patchwork${kind}`);
      const palettes = [
        ['#d8423c', '#e87a34', '#f0b030', '#2f8f8a', '#3f6fb8', '#8a3a7a'],
        ['#7a4ab0', '#3f86c8', '#e8a030', '#d8523c', '#4a9a5a', '#c84a84'],
        ['#3fa8a0', '#6ab8d0', '#e88aa8', '#f0c060', '#5a86c8', '#8ac070'],
        ['#a8622e', '#c8843a', '#d8a850', '#8a4a2a', '#b85a34', '#5a7a4a'],
      ] as const;
      const palette = nth(palettes, kind);
      const pen = canvas(size, size, palette[0]);
      const cell = 86;
      const at = (i: number, j: number): [number, number] => {
        const n = Math.ceil(size / cell);
        const r = new Random(`${kind}|${((i % n) + n) % n}|${((j % n) + n) % n}`);
        return [i * (size / n) + r.range(-24, 24), j * (size / n) + r.range(-24, 24)];
      };
      const n = Math.ceil(size / cell);
      for (let i = -1; i <= n; i++) {
        for (let j = -1; j <= n; j++) {
          const corners = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)] as const;
          const pick = new Random(`${kind}c${((i % n) + n) % n}|${((j % n) + n) % n}`);
          pen.beginPath();
          for (const [x, y] of corners) pen.lineTo(x, y);
          pen.closePath();
          pen.save();
          pen.clip();
          const [x0, y0] = corners[0];
          const paper = pick.next() < 0.2;
          pen.fillStyle = paper ? '#e6dcc4' : pick.pick(palette);
          pen.fillRect(x0 - 60, y0 - 60, 260, 260);
          // Brush strokes, or columns of small print.
          pen.translate(x0 + 40, y0 + 40);
          pen.rotate(pick.range(-0.7, 0.7));
          pen.fillStyle = paper ? 'rgba(40, 36, 40, 0.55)' : 'rgba(255, 255, 255, 0.09)';
          for (let k = -14; k < 14; k++) for (let m = 0; m < (paper ? 7 : 2); m++) pen.fillRect(-90 + m * 26 + pick.range(-4, 4), k * 8, paper ? pick.range(8, 22) : pick.range(50, 120), paper ? 2.6 : 4);
          pen.restore();
          pen.strokeStyle = 'rgba(30, 14, 20, 0.35)';
          pen.lineWidth = 3;
          pen.stroke();
        }
      }
      for (let i = 0; i < 500; i++) {
        pen.fillStyle = `rgba(${random.next() < 0.5 ? '0,0,0' : '255,255,255'}, 0.06)`;
        pen.fillRect(random.range(0, size), random.range(0, size), random.range(2, 9), random.range(2, 9));
      }
      return pen.canvas;
    },
    { name: 'skin', tile: [5.4, 5.4], fromTop: true },
  );

// ------------------------------------------------------------------------------------------ cloth

/** A cloth that hangs in folds: from (x0, top) to (x1, low), its front to +Z, `z` in front of the wall. `gather`: how narrow it is at the share `tied` of its height. */
export function hanging(m: Mesher, x0: number, x1: number, low: number, top: number, z: number, tone: Tone, o: { folds?: number; deep?: number; gather?: number; tied?: number; towards?: 'left' | 'right' | 'middle' } = {}): void {
  const wide = Math.abs(x1 - x0);
  const { folds = Math.max(3, Math.round(wide * 1.1)), deep = 0.28, gather = 1, tied = 0.6, towards = 'middle' } = o;
  const [columns, rows] = [folds * 4, gather < 1 ? 10 : 4];
  const tall = top - low;
  const anchor = towards === 'left' ? x0 : towards === 'right' ? x1 : (x0 + x1) / 2;
  const at = (i: number, j: number): Point => {
    const [u, t] = [i / columns, j / rows];
    const narrow = 1 - (1 - gather) * Math.exp(-(((t - tied) / 0.2) ** 2));
    const x = anchor + (mix(x0, x1, u) - anchor) * narrow;
    return [x, top - t * tall, z + deep * Math.sin(u * folds * TAU + t * 1.2) * (0.55 + 0.45 * t)];
  };
  const light = (i: number, j: number): number => 0.72 + 0.4 * Math.sin((i / columns) * folds * TAU + 0.9 + (j / rows) * 1.2);
  for (let j = 0; j < rows; j++) {
    for (let i = 0; i < columns; i++) m.quad([at(i, j + 1), at(i + 1, j + 1), at(i + 1, j), at(i, j)], tone, [light(i, j + 1), light(i + 1, j + 1), light(i + 1, j), light(i, j)], [(i / columns) * wide, (j / rows) * tall]);
  }
}

/** A row of golden tassels along the lower edge of a cloth. */
export function fringe(m: Mesher, from: Point, to: Point, long = 0.34, every = 0.3): void {
  const count = Math.max(2, Math.round(Math.hypot(to[0] - from[0], to[2] - from[2]) / every));
  m.tube([from, to], 0.055, 5, BRASS[1] as Tone);
  for (let i = 0; i <= count; i++) {
    const t = i / count;
    const [x, y, z] = [mix(from[0], to[0], t), mix(from[1], to[1], t), mix(from[2], to[2], t)];
    m.lathe([x, y - long, z], [0, 1, 0], [[0, 0.075], [long * 0.62, 0.05], [long, 0.02]], 5, nth(BRASS, i % 2));
  }
}

/** A book that lies flat: its middle, its size (along X, thick, along Z), and a turn. */
export function book(bench: Bench, x: number, y: number, z: number, wide: number, thick: number, deep: number, tone: Tone, turn = 0): void {
  const cover = bench('skin');
  const paper = bench('cloth');
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  const at = (a: number, b: number, c: number): Point => [x + a * cos + c * sin, y + b, z - a * sin + c * cos];
  const [w, d, t] = [wide / 2, deep / 2, thick];
  const slab = (m: Mesher, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, color: Tone): void => {
    m.quad([at(x0, y1, z1), at(x1, y1, z1), at(x1, y1, z0), at(x0, y1, z0)], color, 1.12);
    m.quad([at(x0, y0, z1), at(x1, y0, z1), at(x1, y1, z1), at(x0, y1, z1)], color, 0.94);
    m.quad([at(x1, y0, z0), at(x0, y0, z0), at(x0, y1, z0), at(x1, y1, z0)], color, 0.7);
    m.quad([at(x1, y0, z1), at(x1, y0, z0), at(x1, y1, z0), at(x1, y1, z1)], color, 0.82);
    m.quad([at(x0, y0, z0), at(x0, y0, z1), at(x0, y1, z1), at(x0, y1, z0)], color, 0.82);
  };
  const lid = Math.min(0.12, t * 0.2);
  slab(cover, -w, w, t - lid, t, -d, d, tone);
  slab(cover, -w, w, 0, lid, -d, d, tone);
  slab(paper, -w + 0.1, w - 0.14, lid, t - lid, -d + 0.12, d - 0.14, CREAM[0] as Tone);
  // The back looks to the side or to the front, whichever is longer, with golden bands.
  slab(cover, -w - 0.03, -w + 0.12, 0, t, -d, d, tone);
  const gold = bench('gold');
  for (const k of [-0.62, 0.62]) slab(gold, -w - 0.05, -w - 0.02, 0.02, t - 0.02, d * k - 0.09, d * k + 0.09, BRASS[1] as Tone);
}
