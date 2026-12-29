import * as THREE from 'three';

import type { Land } from '../../../round/land';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import { NO_MIRROR } from '../../scatter';
import { textures } from '../../surface';
import type { Reach } from './brook-course';

/** Running water: the brook with its foam, collars of foam around everything that stands in it, and waterfalls. */

const DEEP = '#0b6f78';
const SHALLOW = '#58d6c4';
const FOAM = '#f4fffb';

/** Light on water and foam, the same for everything here. */
const GLSL_WET = /* glsl */ `
vec3 daylight(vec3 N, float shade) {
  return ambientLight(N) * 1.35 + uMoonColor * (0.25 + 0.75 * max(dot(N, uMoonDir), 0.0)) * (0.35 + 0.65 * shade);
}
/** Foam with bubbles and holes: \`p\` runs with the water, \`much\` 0 to 1. */
float froth(vec2 p, float much) {
  float a = texture2D(uNoise, p * vec2(0.085, 0.03)).g;
  float b = texture2D(uNoise, p * vec2(0.24, 0.09) + 0.4).g;
  float c = texture2D(uNoise, p * vec2(0.55, 0.26) + 0.7).b;
  float n = a * 0.48 + b * 0.4 + (1.0 - c) * 0.2;
  return smoothstep(0.86 - 0.62 * much, 1.04 - 0.62 * much, n);
}`;

const FLOW_VERTEX = /* glsl */ `
attribute vec4 aPlace; attribute vec3 aState;
varying vec3 vW; varying vec4 vPlace; varying vec3 vState; varying float vHigh;
uniform vec2 uFlood;
${GLSL_SHARED}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPlace = aPlace; vState = aState;
  float s = aPlace.x, x = aPlace.y, rough = aState.x;
  float run = s - aPlace.w * uTime;
  float wave = sin(run * 0.9 + x * 0.6) * 0.5 + sin(run * 0.55 - x * 0.9 + 1.7) * 0.5 + sin(x * 1.3 + s * 0.4 + uTime * 1.6) * 0.35;
  float edge = smoothstep(0.0, 0.9, aPlace.z);
  // The flood: how high the water rises here, and how far it has come.
  float up = aState.z * smoothstep(uFlood.x + 5.0, uFlood.x - 6.0, s) * uFlood.y;
  float crest = step(0.01, aState.z) * uFlood.y * exp(-pow((s - uFlood.x) * 0.16, 2.0));
  float wild = max(rough, crest);
  vHigh = wave * wild * 0.13 * edge + crest * (1.1 + 0.5 * sin(x * 0.8 + uTime * 6.0) + 0.3 * sin(x * 1.9 - uTime * 9.0));
  w.y += up + vHigh;
  vW = w.xyz;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

const FLOW_FRAGMENT = /* glsl */ `
varying vec3 vW; varying vec4 vPlace; varying vec3 vState; varying float vHigh;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
${GLSL_WET}
uniform sampler2D tNormal; uniform vec3 uDeep, uShallow, uFoam; uniform vec2 uFlood; uniform vec4 uRipples[6];

vec2 slopeAt(vec2 p) {
  vec3 a = texture2D(tNormal, p * vec2(0.075, 0.05)).xyz * 2.0 - 1.0;
  vec3 b = texture2D(tNormal, p * vec2(0.2, 0.14) + 0.37).xyz * 2.0 - 1.0;
  return a.xy * 0.6 + b.xy * 0.5;
}
void main() {
  float flooded = step(0.01, vState.z) * uFlood.y * smoothstep(uFlood.x + 4.0, uFlood.x - 5.0, vPlace.x);
  float depth = vPlace.z + vState.z * flooded + vHigh;
  if (depth < -0.12) discard;
  vec3 ray = vW - cameraPosition;
  float dist = length(ray);
  vec3 V = -ray / dist;
  float rough = max(vState.x, flooded * 0.9);
  float speed = vPlace.w;
  // The pattern is carried along for a moment and then taken anew; two of them take turns, so nobody sees it.
  vec2 p = vPlace.yx;
  float phase = uTime * 0.7 + texture2D(uNoise, p * 0.013).r * 0.6;
  float a = fract(phase), b = fract(phase + 0.5), w = abs(a - 0.5) * 2.0;
  vec2 q1 = p - vec2(0.0, speed * (a - 0.5) / 0.7), q2 = p - vec2(0.0, speed * (b - 0.5) / 0.7) + 31.7;
  vec2 slope = mix(slopeAt(q1), slopeAt(q2), w) * (0.3 + 0.55 * rough);
  float rings = 0.0;
  for (int i = 0; i < 6; i++) {
    float age = uTime - uRipples[i].z;
    if (age < 0.0 || age > 2.4) continue;
    vec2 d = vW.xz - uRipples[i].xy;
    float r = length(d), front = age * 5.5;
    slope += d / max(r, 0.05) * sin((r - front) * 3.2) * exp(-abs(r - front) * 0.8) * uRipples[i].w * exp(-age * 1.3) * 1.5;
    rings += smoothstep(0.5, 0.0, abs(r - front)) * exp(-age * 1.7) * uRipples[i].w;
  }
  float calm = exp(-dist * 0.008);
  vec3 N = normalize(vec3(slope.x * calm, 1.0, slope.y * calm));
  float shade = moonShadow(vW, vec3(0.0, 1.0, 0.0));
  float facing = max(dot(N, V), 0.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 4.4);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 light = daylight(vec3(0.0, 1.0, 0.0), shade);
  float shallow = exp(-max(depth, 0.0) * 0.75);
  float cloudy = texture2D(uNoise, p * vec2(0.03, 0.012)).r;
  vec3 body = mix(uDeep, uShallow, clamp(shallow * 0.75 + rough * 0.28 + (cloudy - 0.5) * 0.7 + vHigh * 0.8, 0.0, 1.0)) * light;
  // Light on the ground of the brook, broken by the waves.
  float net = pow(1.0 - min(abs(slope.x - slope.y) * 1.9, 1.0), 5.0);
  body += uShallow * uMoonColor * net * 0.3 * shade * (0.3 + 0.7 * shallow);
  vec3 mirror = hazeColor(R) * 1.05 + uAmbientTop * 0.25;
  vec3 c = mix(body, mirror, fresnel * (0.85 - 0.45 * rough));
  vec3 H = normalize(uMoonDir + V);
  float glint = pow(max(dot(normalize(vec3(slope.x * 1.7, 1.0, slope.y * 1.7)), H), 0.0), 180.0);
  c += uMoonColor * glint * 3.2 * shade;
  // Foam along the banks, on wild water and on the front of the flood.
  float shore = smoothstep(0.75, 0.0, depth);
  float crest = step(0.01, vState.z) * uFlood.y * exp(-pow((vPlace.x - uFlood.x) * 0.14, 2.0));
  float much = clamp(0.62 * rough + vState.y + 0.55 * shore + 1.1 * crest + vHigh * 0.9 - 0.12, 0.0, 1.25);
  float foam = mix(froth(q1, much), froth(q2, much), w);
  foam = max(foam, clamp(rings, 0.0, 1.0) * 0.8);
  float bubbles = 0.7 + 0.45 * texture2D(uNoise, mix(q1, q2, step(0.5, w)) * vec2(0.7, 0.35)).g;
  c = mix(c, uFoam * light * bubbles * 0.92, clamp(foam, 0.0, 0.95));
  gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
}`;

export interface WaterPart extends Reach {
  /** How much higher it stands after the flood has passed. */
  rise?: (s: number) => number;
  /** More foam at a place. */
  foam?: (s: number, x: number) => number;
  /** Distance between two points of the mesh. */
  step?: number;
}

/** All running water of the round. */
export class Flow {
  readonly group = new THREE.Group();
  readonly material: THREE.ShaderMaterial;
  private readonly chunks: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private readonly ripples: { x: number; z: number; born: number; power: number }[] = [];
  private readonly uniforms;

  constructor(
    private readonly land: Land,
    /** Height of the bed at a place. */
    private readonly bed: (s: number, x: number) => number,
    parts: readonly WaterPart[],
  ) {
    this.uniforms = {
      ...shared(),
      tNormal: { value: textures().water },
      uDeep: { value: new THREE.Color(DEEP) },
      uShallow: { value: new THREE.Color(SHALLOW) },
      uFoam: { value: new THREE.Color(FOAM) },
      /** The flood: how far it has come along the way, and 1 as soon as it is there. */
      uFlood: { value: new THREE.Vector2(-1000, 0) },
      uRipples: { value: Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: FLOW_VERTEX, fragmentShader: FLOW_FRAGMENT });
    for (const part of parts) for (let from = part.from; from < part.to; from += 60) this.sheet(part, from, Math.min(part.to, from + 60));
  }

  private sheet(part: WaterPart, from: number, to: number): void {
    const { path } = this.land;
    const step = part.step ?? 1.5;
    const rows = Math.max(1, Math.round((to - from) / step));
    const columns = Math.max(2, Math.round((part.right - part.left + 2) / step));
    const n = (rows + 1) * (columns + 1);
    const position = new Float32Array(n * 3);
    const place = new Float32Array(n * 4);
    const state = new Float32Array(n * 3);
    const v = new THREE.Vector3();
    for (let j = 0; j <= rows; j++) {
      const s = from + ((to - from) * j) / rows;
      const level = part.level(s);
      for (let i = 0; i <= columns; i++) {
        const x = part.left - 1 + ((part.right - part.left + 2) * i) / columns;
        const k = j * (columns + 1) + i;
        path.point(s, x, 0, v);
        position.set([v.x, level, v.z], k * 3);
        const depth = level - this.bed(s, x);
        place.set([s, x, depth, part.speed], k * 4);
        state.set([part.rough, part.foam?.(s, x) ?? 0, part.rise?.(s) ?? 0], k * 3);
      }
    }
    const index: number[] = [];
    const deep = (k: number): number => (place[k * 4 + 2] as number) + (state[k * 3 + 2] as number);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const a = j * (columns + 1) + i;
        const b = a + columns + 1;
        // Nothing where the ground is well above the water.
        if (Math.max(deep(a), deep(a + 1), deep(b), deep(b + 1)) < -0.2) continue;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    if (index.length === 0) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('aPlace', new THREE.BufferAttribute(place, 4));
    g.setAttribute('aState', new THREE.BufferAttribute(state, 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    if (g.boundingSphere) g.boundingSphere.radius += 9;
    const mesh = new THREE.Mesh(g, this.material);
    mesh.name = 'brook';
    mesh.matrixAutoUpdate = false;
    mesh.layers.set(NO_MIRROR);
    this.group.add(mesh);
    this.chunks.push({ mesh, from, to });
  }

  flood(front: number, power: number): void {
    this.uniforms.uFlood.value.set(front, power);
  }

  update(s: number, sight: number): void {
    for (const { mesh, from, to } of this.chunks) mesh.visible = to > s - 50 && from < s + sight;
  }

  ripple(x: number, z: number, power: number, now: number): void {
    this.ripples.unshift({ x, z, born: now, power });
    this.ripples.length = Math.min(this.ripples.length, 6);
    this.ripples.forEach((r, i) => (this.uniforms.uRipples.value[i] as THREE.Vector4).set(r.x, r.z, r.born, r.power));
  }

  dispose(): void {
    for (const { mesh } of this.chunks) mesh.geometry.dispose();
    this.material.dispose();
  }
}

// ------------------------------------------------------------------------------------ foam around things

/** Something that stands in the water. */
export interface Stander {
  /** Its middle on the surface, and the direction in which the water runs. */
  at: THREE.Vector3;
  turn: number;
  halfX: number;
  halfZ: number;
  /** 2 = round, 6 = nearly a rectangle. */
  square: number;
  /** How strong the water is. */
  power: number;
}

/** Collars of foam with a tail downstream, all in one draw call. Before it is turned, +Z is downstream. */
export function collars(list: readonly Stander[]): THREE.Mesh {
  const SIDES = 28;
  const RINGS = 4;
  const g = new THREE.InstancedBufferGeometry();
  const grid: number[] = [];
  const index: number[] = [];
  for (let j = 0; j <= RINGS; j++) {
    for (let i = 0; i <= SIDES; i++) {
      grid.push(i / SIDES, j / RINGS, 0);
      if (j < RINGS && i < SIDES) {
        const a = j * (SIDES + 1) + i;
        index.push(a, a + SIDES + 1, a + 1, a + 1, a + SIDES + 1, a + SIDES + 2);
      }
    }
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  g.setIndex(index);
  const place = new Float32Array(list.length * 4);
  const shape = new Float32Array(list.length * 4);
  const box = new THREE.Box3();
  list.forEach((each, i) => {
    place.set([each.at.x, each.at.y, each.at.z, each.turn], i * 4);
    shape.set([each.halfX, each.halfZ, each.square, each.power], i * 4);
    box.expandByPoint(each.at);
  });
  g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
  g.setAttribute('aShape', new THREE.InstancedBufferAttribute(shape, 4));
  g.instanceCount = list.length;
  g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
  g.boundingSphere.radius += 12;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uFoam: { value: new THREE.Color(FOAM) } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: /* glsl */ `
      attribute vec4 aPlace, aShape; uniform float uTime;
      varying vec3 vW; varying vec4 vP; varying float vPower;
      void main() {
        float a = position.x * 6.2831853, t = position.y;
        vec2 way = vec2(cos(a), sin(a));
        float r = pow(pow(abs(way.x / aShape.x), aShape.z) + pow(abs(way.y / aShape.y), aShape.z), -1.0 / aShape.z);
        float down = max(way.y, 0.0);
        float wide = (0.75 + 0.35 * sin(a * 3.0 + aPlace.x)) + 3.6 * down * down * aShape.w;
        vec2 p = way * (r - 0.25 + (wide + 0.25) * t);
        float c = cos(aPlace.w), s = sin(aPlace.w);
        vec3 w = (modelMatrix * vec4(aPlace.xyz + vec3(p.x * c + p.y * s, 0.07 + 0.05 * sin(uTime * 3.0 + a * 2.0 + aPlace.x), -p.x * s + p.y * c), 1.0)).xyz;
        vW = w; vP = vec4(p, t, down); vPower = aShape.w;
        gl_Position = projectionMatrix * (viewMatrix * vec4(w, 1.0));
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW; varying vec4 vP; varying float vPower;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      ${GLSL_WET}
      uniform vec3 uFoam;
      void main() {
        vec2 q = vP.xy + vW.xz * 0.01 - vec2(0.0, uTime * (1.2 + 3.0 * vPower));
        float much = (1.0 - vP.z) * (0.75 + 0.5 * vPower);
        float foam = froth(q * 1.9, clamp(much, 0.0, 1.25)) * smoothstep(1.0, 0.7, vP.z);
        foam = max(foam, smoothstep(0.34, 0.1, vP.z) * 0.85);
        if (foam < 0.02) discard;
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 c = uFoam * daylight(up, moonShadow(vW, up)) * (0.72 + 0.4 * texture2D(uNoise, q * 0.6).g) * 0.92;
        gl_FragColor = vec4(atmosphere(c, vW, up), foam * 0.95);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.renderOrder = 3;
  mesh.layers.set(NO_MIRROR);
  mesh.userData.own = true;
  return mesh;
}

/** Shallow water in a channel: a strip in which it runs along +Z. `speed` in units per second. `bend` puts a place of the strip into the world. */
export function rill(width: number, long: number, speed: number, bend?: (x: number, z: number, out: THREE.Vector3) => void): THREE.Mesh {
  const g = new THREE.PlaneGeometry(width, long, 4, Math.max(1, Math.round(long / 2)));
  g.rotateX(-Math.PI / 2);
  const at = g.getAttribute('position');
  const place = new Float32Array(at.count * 2);
  const v = new THREE.Vector3();
  for (let i = 0; i < at.count; i++) {
    place.set([at.getX(i), at.getZ(i)], i * 2);
    if (!bend) continue;
    bend(at.getX(i), at.getZ(i), v);
    at.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('aPlace', new THREE.BufferAttribute(place, 2));
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uDeep: { value: new THREE.Color(DEEP) }, uShallow: { value: new THREE.Color(SHALLOW) }, uFoam: { value: new THREE.Color(FOAM) }, uSpeed: { value: speed }, uWide: { value: width / 2 } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec2 aPlace; varying vec3 vW; varying vec2 vP;
        void main() { vP = aPlace; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec2 vP;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        ${GLSL_WET}
        uniform vec3 uDeep, uShallow, uFoam; uniform float uSpeed, uWide;
        void main() {
          vec2 q = vP - vec2(0.0, uTime * uSpeed);
          vec3 up = vec3(0.0, 1.0, 0.0);
          float side = abs(vP.x) / uWide;
          float foam = froth(q * vec2(1.6, 0.55), 0.42 + 0.5 * smoothstep(0.6, 1.0, side));
          float net = texture2D(uNoise, q * vec2(0.3, 0.1)).g;
          vec3 V = normalize(cameraPosition - vW);
          vec3 c = mix(mix(uDeep, uShallow, 0.35 + net), uFoam, clamp(foam, 0.0, 0.9)) * daylight(up, moonShadow(vW, up));
          c += hazeColor(reflect(-V, up)) * 0.35 * pow(1.0 - max(V.y, 0.0), 3.0);
          gl_FragColor = vec4(atmosphere(c, vW, up), smoothstep(1.0, 0.88, side) * (0.72 + 0.28 * foam));
        }`,
    }),
  );
  mesh.renderOrder = 4;
  mesh.userData.own = true;
  return mesh;
}

/** Water that shoots out along +Z, thinner and more ragged towards its end. The uniform `uPower` says how far it reaches, 0 to 1. */
export function jet(long: number, radius: number): THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial> {
  const g = new THREE.CylinderGeometry(radius, radius * 0.55, long, 16, 14, true);
  g.rotateX(Math.PI / 2);
  g.translate(0, 0, long / 2);
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uShallow: { value: new THREE.Color(SHALLOW) }, uFoam: { value: new THREE.Color(FOAM) }, uPower: { value: 0 }, uLong: { value: long } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        uniform float uTime, uPower, uLong; varying vec3 vW, vN; varying vec2 vP;
        void main() {
          float t = position.z / uLong;
          vP = vec2(atan(position.y, position.x), t);
          vec3 p = position;
          p.xy *= (0.35 + 0.65 * uPower) * (1.0 + 0.16 * sin(uTime * 31.0 - t * 14.0 + vP.x * 2.0));
          // It bends down at its end; a weak one only dribbles.
          p.y -= t * t * uLong * mix(1.6, 0.16, uPower);
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz; vN = mat3(modelMatrix) * vec3(position.xy, 0.0);
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; varying vec2 vP;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        ${GLSL_WET}
        uniform vec3 uShallow, uFoam; uniform float uPower, uLong;
        void main() {
          float a = texture2D(uNoise, vec2(vP.x * 0.24, vP.y * uLong * 0.05 - uTime * 1.5)).g;
          float b = texture2D(uNoise, vec2(vP.x * 0.6 + 0.3, vP.y * uLong * 0.11 - uTime * 2.3)).g;
          float white = smoothstep(0.3, 0.72, a * 0.6 + b * 0.5);
          float reach = smoothstep(uPower * 1.12, uPower * 1.12 - 0.22, vP.y + (b - 0.5) * 0.3);
          float alpha = reach * (0.55 + 0.45 * white);
          if (alpha < 0.02) discard;
          vec3 N = normalize(vN);
          vec3 c = mix(uShallow, uFoam, clamp(white + vP.y * 0.4, 0.0, 1.0)) * daylight(N, 1.0) * 1.08;
          gl_FragColor = vec4(atmosphere(c, vW, N), alpha * 0.95);
        }`,
    }),
  );
  mesh.renderOrder = 14;
  mesh.userData.own = true;
  return mesh;
}

// ---------------------------------------------------------------------------------------- waterfalls

export interface Fall {
  /** Middle of the edge over which it falls, and the level direction away from the rock. */
  at: THREE.Vector3;
  out: THREE.Vector3;
  wide: number;
  high: number;
  /** How far it shoots out, as a share of the usual. */
  leap?: number;
}

/** Waterfalls, many in one mesh: two sheets behind each other, white threads in turquoise. */
export function waterfalls(list: readonly Fall[]): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const position: number[] = [];
  const uv: number[] = [];
  const state: number[] = [];
  const normal: number[] = [];
  const index: number[] = [];
  const side = new THREE.Vector3();
  const p = new THREE.Vector3();
  const COLUMNS = 8;
  list.forEach((fall, n) => {
    side.crossVectors(UP, fall.out).normalize();
    const rows = Math.max(8, Math.min(22, Math.round(fall.high * 0.9)));
    for (const layer of [0, 1]) {
      const first = position.length / 3;
      const reach = (0.8 + Math.sqrt(fall.high) * 0.34) * (fall.leap ?? 1) * (layer ? 1 : 0.72);
      const wide = (fall.wide / 2) * (layer ? 0.86 : 1.04);
      for (let j = 0; j <= rows; j++) {
        const t = j / rows;
        // Over the round edge at first, then faster and faster.
        const y = -fall.high * (0.22 * t + 0.78 * t * t);
        const forward = reach * Math.sqrt(Math.max(0, t)) - 0.7 * (1 - t) ** 8;
        for (let i = 0; i <= COLUMNS; i++) {
          const u = (i / COLUMNS) * 2 - 1;
          const w = wide * (0.94 + 0.12 * t + 0.05 * Math.sin(t * 7 + n * 2 + layer));
          p.copy(fall.at).addScaledVector(fall.out, forward * (1 - 0.18 * u * u)).addScaledVector(side, u * w);
          position.push(p.x, p.y + y + 0.1, p.z);
          uv.push(u * w, Math.sqrt(0.2 * t + 0.8 * t * t) * fall.high * 1.1);
          state.push(n * 3.17 + layer * 1.7, t, 1 - Math.abs(u), layer);
          normal.push(fall.out.x + side.x * u * 0.5, 0.25, fall.out.z + side.z * u * 0.5);
        }
      }
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < COLUMNS; i++) {
          const a = first + j * (COLUMNS + 1) + i;
          index.push(a, a + 1, a + COLUMNS + 1, a + 1, a + COLUMNS + 2, a + COLUMNS + 1);
        }
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aState', new THREE.Float32BufferAttribute(state, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uDeep: { value: new THREE.Color(DEEP) }, uShallow: { value: new THREE.Color(SHALLOW) }, uFoam: { value: new THREE.Color(FOAM) }, uPower: { value: 1 } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aState; varying vec3 vW, vN; varying vec2 vT; varying vec4 vS; uniform float uTime;
        void main() {
          vT = uv; vS = aState;
          vec3 p = position;
          p += normal * (sin(uTime * 5.0 - p.y * 1.1 + aState.x + uv.x) * 0.07 + sin(uTime * 3.1 + uv.x * 1.7 + aState.x) * 0.06) * aState.y;
          vec4 w = modelMatrix * vec4(p, 1.0);
          vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; varying vec2 vT; varying vec4 vS;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        ${GLSL_WET}
        uniform vec3 uDeep, uShallow, uFoam; uniform float uPower;
        void main() {
          float a = texture2D(uNoise, vec2(vT.x * 0.07 + vS.x, vT.y * 0.016 - uTime * 0.42)).g;
          float b = texture2D(uNoise, vec2(vT.x * 0.19 + vS.x * 1.7, vT.y * 0.035 - uTime * 0.7)).g;
          float c = texture2D(uNoise, vec2(vT.x * 0.47 + vS.x, vT.y * 0.08 - uTime * 1.15)).g;
          float threads = smoothstep(0.32, 0.76, a * 0.42 + b * 0.38 + c * 0.34);
          float ends = smoothstep(0.72, 1.0, vS.y) + smoothstep(0.14, 0.0, vS.y) * 0.6;
          vec3 V = normalize(cameraPosition - vW);
          vec3 light = daylight(normalize(vN + vec3(0.0, 0.5, 0.0)), 1.0) + pow(max(dot(-V, uMoonDir), 0.0), 3.0) * uMoonColor * 0.7;
          float white = clamp(threads * 1.05 + ends * 0.7, 0.0, 1.0);
          vec3 col = mix(mix(uDeep, uShallow, 0.55 + 0.45 * b), uFoam, white) * light * (0.72 + 0.3 * white);
          float d = distance(vW, cameraPosition);
          float edge = smoothstep(0.0, 0.26, vS.z + (b - 0.5) * 0.42);
          float alpha = (0.55 + 0.45 * white) * edge * smoothstep(1.02, 0.93, vS.y + (c - 0.5) * 0.14) * smoothstep(0.8, 3.5, d) * uPower;
          if (vS.w > 0.5) alpha *= smoothstep(0.3, 0.75, threads + ends * 0.5);
          if (alpha < 0.01) discard;
          gl_FragColor = vec4(atmosphere(col, vW, V), clamp(alpha, 0.0, 0.97));
        }`,
    }),
  );
  mesh.name = 'waterfall';
  mesh.renderOrder = 12;
  mesh.userData.own = true;
  return mesh;
}
const UP = new THREE.Vector3(0, 1, 0);
