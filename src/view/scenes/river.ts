import * as THREE from 'three';

import { emptyFrame, type FlightPath } from '../../core/path';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { NO_MIRROR } from '../scatter';
import { textures } from '../surface';
import { Water } from '../water';

/**
 * A river that follows the flight path downhill and around bends. Unlike a lake it is not level: it lies
 * always at the same distance below the way, its waves and its foam run with the current, and its mirror
 * is the plane that touches it in front of the hero.
 */

export interface RiverOptions {
  /** Where there is water. */
  stretches: readonly { from: number; to: number }[];
  /** Distance of the surface below the way. */
  below(s: number): number;
  /** Half width at a place, to the left and to the right. */
  bank(s: number, side: -1 | 1): number;
  /** Speed of the current in units per second, positive = the way of the hero. */
  current(s: number): number;
  /** How wild the water is, 0 (a pool) to 1. */
  rough(s: number): number;
  /** Foam at a place: behind rocks, under waterfalls. */
  foam(s: number, x: number): number;
  look: { deep: THREE.ColorRepresentation; shallow: THREE.ColorRepresentation; foam: THREE.ColorRepresentation; glow: THREE.ColorRepresentation };
  resolution: number;
}

const COLUMNS = 26;
const STEP = 3;
const CHUNK = 60;

export class River {
  readonly group = new THREE.Group();
  private readonly chunks: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  private readonly uniforms;
  private readonly material: THREE.ShaderMaterial;
  private readonly target: THREE.WebGLRenderTarget | null;
  private readonly camera = new THREE.PerspectiveCamera();
  private readonly matrix = new THREE.Matrix4();
  private readonly flip = new THREE.Matrix4();
  private readonly plane = new THREE.Plane();
  private readonly clip = new THREE.Vector4();
  private readonly q = new THREE.Vector4();
  private readonly n = new THREE.Vector3();
  private readonly p = new THREE.Vector3();
  private readonly frame = emptyFrame();
  private readonly ripples: { x: number; z: number; born: number; power: number }[] = [];

  constructor(
    private readonly path: FlightPath,
    private readonly options: RiverOptions,
  ) {
    const { look, resolution } = options;
    this.target = resolution > 0 ? new THREE.WebGLRenderTarget(resolution, resolution >> 1, { type: THREE.HalfFloatType, samples: 2 }) : null;
    this.uniforms = {
      ...shared(),
      tMirror: { value: this.target?.texture ?? null },
      uMirror: { value: this.target ? 1 : 0 },
      uMirrorMatrix: { value: this.matrix },
      tNormal: { value: textures().water },
      uDeep: { value: new THREE.Color(look.deep) },
      uShallow: { value: new THREE.Color(look.shallow) },
      uFoam: { value: new THREE.Color(look.foam) },
      uGlow: { value: new THREE.Color(look.glow) },
      /** The flood: how far it has come along the way, and its strength. */
      uFlood: { value: new THREE.Vector2(-1000, 0) },
      uRipples: { value: Array.from({ length: 8 }, () => new THREE.Vector4(0, 0, -100, 0)) },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
    this.build();
  }

  private build(): void {
    const { path, options } = this;
    for (const { start, end } of options.stretches.flatMap(({ from, to }) => Array.from({ length: Math.ceil((to - from) / CHUNK) }, (_, i) => ({ start: from + i * CHUNK, end: Math.min(to, from + (i + 1) * CHUNK) })))) {
      const rows = Math.max(1, Math.round((end - start) / STEP));
      const count = (rows + 1) * (COLUMNS + 1);
      const position = new Float32Array(count * 3);
      const place = new Float32Array(count * 4);
      const state = new Float32Array(count * 2);
      for (let j = 0; j <= rows; j++) {
        const s = start + ((end - start) * j) / rows;
        const f = path.frame(s, this.frame);
        const [px, py, pz, rx, rz, ux, uy, uz] = [f.px, f.py, f.pz, f.rx, f.rz, f.ux, f.uy, f.uz];
        const y = -options.below(s);
        const left = options.bank(s, -1);
        const right = options.bank(s, 1);
        const speed = options.current(s);
        const rough = options.rough(s);
        for (let i = 0; i <= COLUMNS; i++) {
          const t = (i / COLUMNS) * 2 - 1;
          const x = t < 0 ? t * left : t * right;
          const k = j * (COLUMNS + 1) + i;
          position.set([px + rx * x + ux * y, py + uy * y, pz + rz * x + uz * y], k * 3);
          // Place along and across, distance to the bank, speed.
          const bank = t < 0 ? left + x : right - x;
          place.set([s, x, bank, speed * (0.35 + 0.65 * Math.min(1, bank / 7))], k * 4);
          state.set([rough, options.foam(s, x)], k * 2);
        }
      }
      const index: number[] = [];
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < COLUMNS; i++) {
          const a = j * (COLUMNS + 1) + i;
          const b = a + COLUMNS + 1;
          index.push(a, a + 1, b, a + 1, b + 1, b);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(position, 3));
      g.setAttribute('aPlace', new THREE.BufferAttribute(place, 4));
      g.setAttribute('aState', new THREE.BufferAttribute(state, 2));
      g.setIndex(index);
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.material);
      mesh.layers.set(NO_MIRROR);
      mesh.userData.own = true;
      this.chunks.push({ mesh, from: start, to: end });
      this.group.add(mesh);
    }
  }

  /** The flood has come to `front`; `power` 0 = no flood. */
  flood(front: number, power: number): void {
    this.uniforms.uFlood.value.set(front, power);
  }

  update(s: number, sight: number): void {
    for (const { mesh, from, to } of this.chunks) mesh.visible = to > s - 30 && from < s + sight;
  }

  /** The stretch of water at a place or next after it. */
  private stretch(s: number): { from: number; to: number } | undefined {
    return this.options.stretches.find(({ to }) => to > s);
  }

  /** Height of the hero above the surface. */
  above(s: number, y: number): number {
    return y + this.options.below(s);
  }

  ripple(x: number, z: number, power: number, now: number): void {
    this.ripples.unshift({ x, z, born: now, power });
    this.ripples.length = Math.min(this.ripples.length, 8);
    this.ripples.forEach((r, i) => (this.uniforms.uRipples.value[i] as THREE.Vector4).set(r.x, r.z, r.born, r.power));
  }

  /** Draws the mirror image in the plane that touches the river a little ahead of `s`. */
  mirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, s: number): void {
    this.uniforms.uMirror.value = this.target && Water.mirrors ? 1 : 0;
    if (!this.target || !Water.mirrors) return;
    const water = this.stretch(s);
    if (!water || water.from > s + 190) return;
    const at = Math.min(Math.max(s + 26, water.from + 4), water.to);
    const f = this.path.frame(at, this.frame);
    const n = this.n.set(f.ux, f.uy, f.uz);
    const below = this.options.below(at);
    const d = (f.px - f.ux * below) * n.x + (f.py - f.uy * below) * n.y + (f.pz - f.uz * below) * n.z;
    if (n.dot(camera.position) - d < 0.1) {
      this.uniforms.uMirror.value = 0;
      return;
    }
    const { camera: virtual } = this;
    camera.updateMatrixWorld();
    const { x, y, z } = n;
    this.flip.set(1 - 2 * x * x, -2 * x * y, -2 * x * z, 2 * x * d, -2 * x * y, 1 - 2 * y * y, -2 * y * z, 2 * y * d, -2 * x * z, -2 * y * z, 1 - 2 * z * z, 2 * z * d, 0, 0, 0, 1);
    virtual.matrixAutoUpdate = false;
    virtual.matrixWorld.multiplyMatrices(this.flip, camera.matrixWorld).multiply(SIDE);
    virtual.matrixWorld.decompose(virtual.position, virtual.quaternion, virtual.scale);
    virtual.matrixWorldInverse.copy(virtual.matrixWorld).invert();
    virtual.projectionMatrix.copy(camera.projectionMatrix);
    virtual.layers.set(0);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);
    this.matrix.multiply(virtual.projectionMatrix).multiply(virtual.matrixWorldInverse);
    // Oblique near plane: nothing below the surface gets into the picture.
    this.plane.set(this.p.copy(n), -d + 0.1).applyMatrix4(virtual.matrixWorldInverse);
    this.clip.set(this.plane.normal.x, this.plane.normal.y, this.plane.normal.z, this.plane.constant);
    const p = virtual.projectionMatrix;
    const e = p.elements as unknown as number[];
    this.q.set((Math.sign(this.clip.x) + (e[8] as number)) / (e[0] as number), (Math.sign(this.clip.y) + (e[9] as number)) / (e[5] as number), -1, (1 + (e[10] as number)) / (e[14] as number));
    this.clip.multiplyScalar(2 / this.clip.dot(this.q));
    e[2] = this.clip.x;
    e[6] = this.clip.y;
    e[10] = this.clip.z + 1;
    e[14] = this.clip.w;
    virtual.projectionMatrixInverse.copy(p).invert();
    const before = renderer.getRenderTarget();
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(scene, virtual);
    renderer.setRenderTarget(before);
  }

  dispose(): void {
    this.target?.dispose();
    this.material.dispose();
    for (const { mesh } of this.chunks) mesh.geometry.dispose();
  }
}
const SIDE = new THREE.Matrix4().makeScale(-1, 1, 1);

const VERTEX = /* glsl */ `
attribute vec4 aPlace; attribute vec2 aState;
uniform mat4 uMirrorMatrix; uniform float uTime; uniform vec2 uFlood; uniform sampler2D uNoise;
varying vec3 vW; varying vec4 vM, vPlace; varying vec2 vState; varying float vHigh;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPlace = aPlace; vState = aState;
  float s = aPlace.x, x = aPlace.y;
  float wild = aState.x;
  float edge = smoothstep(0.0, 3.0, aPlace.z);
  // Waves that stand in the current, as over stones in a brook, and some that run with it.
  float wave = sin(s * 0.55 + x * 0.35 + uTime * 0.9) * 0.5 + sin(s * 0.31 - x * 0.62 - uTime * aPlace.w * 0.3) * 0.5;
  float high = wave * wild * 0.34 * edge;
  float flooded = uFlood.y * smoothstep(uFlood.x + 6.0, uFlood.x - 10.0, s);
  float crest = uFlood.y * exp(-pow((s - uFlood.x) * 0.13, 2.0));
  float swell = sin(s * 0.42 - uTime * 7.0 + x * 0.3) + 0.6 * sin(s * 0.27 - uTime * 5.1 - x * 0.5) + 0.5 * sin(x * 0.7 + s * 0.12 - uTime * 3.3);
  high += flooded * (0.35 + 0.5 * swell * (0.35 + 0.65 * smoothstep(3.0, 9.0, abs(x))) * edge) + crest * (1.5 + 0.6 * sin(x * 0.9 + uTime * 5.0));
  vHigh = high;
  w.y += high;
  vW = w.xyz;
  vM = uMirrorMatrix * w;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vW; varying vec4 vM, vPlace; varying vec2 vState; varying float vHigh;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
uniform sampler2D tMirror, tNormal; uniform float uMirror; uniform vec3 uDeep, uShallow, uFoam, uGlow; uniform vec2 uFlood; uniform vec4 uRipples[8];

vec2 slopeAt(vec2 p) {
  vec3 a = texture2D(tNormal, p * 0.055).xyz * 2.0 - 1.0;
  vec3 b = texture2D(tNormal, p * 0.15 + 0.37).xyz * 2.0 - 1.0;
  return a.xy * 0.6 + b.xy * 0.45;
}
/** Streaks of foam: long in the direction of the current. */
float streaks(vec2 p) {
  float a = texture2D(uNoise, p * vec2(0.075, 0.019)).g;
  float b = texture2D(uNoise, p * vec2(0.21, 0.052) + 0.4).g;
  float c = texture2D(uNoise, p * vec2(0.45, 0.13) + 0.7).b;
  return a * 0.5 + b * 0.4 + (1.0 - c) * 0.16;
}
void main() {
  vec3 ray = vW - cameraPosition;
  float dist = length(ray);
  vec3 V = -ray / dist;
  float flooded = uFlood.y * smoothstep(uFlood.x + 6.0, uFlood.x - 10.0, vPlace.x);
  float wild = clamp(vState.x + flooded, 0.0, 1.3);
  float speed = vPlace.w + flooded * 16.0;
  // The pattern is carried along for a moment and then taken anew; two of them take turns, so nobody sees it.
  vec2 p = vPlace.yx;
  float phase = uTime * 0.62 + texture2D(uNoise, p * 0.013).r * 0.6;
  float a = fract(phase), b = fract(phase + 0.5);
  float w = abs(a - 0.5) * 2.0;
  vec2 q1 = p - vec2(0.0, speed * (a - 0.5) / 0.62), q2 = p - vec2(0.0, speed * (b - 0.5) / 0.62) + 31.7;
  vec2 slope = mix(slopeAt(q1), slopeAt(q2), w) * (0.22 + 0.55 * wild);
  float streak = mix(streaks(q1), streaks(q2), w);
  float foam = 0.0;
  for (int i = 0; i < 8; i++) {
    float age = uTime - uRipples[i].z;
    if (age < 0.0 || age > 3.0) continue;
    vec2 d = vW.xz - uRipples[i].xy;
    float r = length(d), front = age * 5.5;
    float ring = sin((r - front) * 3.2) * exp(-abs(r - front) * 0.8) * uRipples[i].w * exp(-age * 1.1);
    slope += d / max(r, 0.05) * ring * 1.5;
    foam += smoothstep(0.35, 0.0, abs(r - front)) * exp(-age * 1.7) * uRipples[i].w * 0.7;
  }
  float calm = exp(-dist * 0.007);
  // High waves have a front and a back.
  vec3 wave = cross(dFdx(vW), dFdy(vW));
  wave = normalize(wave.y < 0.0 ? -wave : wave);
  vec3 N = normalize(wave * vec3(1.6, 1.0, 1.6) + vec3(slope.x * calm, 0.0, slope.y * calm));
  float facing = max(dot(N, V), 0.0);
  float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 4.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 mirror = hazeColor(R) * 1.2 + lampLight(vW + R * 9.0, -R) * 0.25;
  if (uMirror > 0.5) {
    vec2 m = vM.xy / vM.w + slope * vec2(0.1, 0.06) * calm * (0.35 + 0.65 * min(dist * 0.04, 1.0));
    mirror = texture2D(tMirror, clamp(m, 0.002, 0.998)).rgb;
  }
  float shore = smoothstep(6.0, 0.0, vPlace.z);
  vec3 lamps = lampLight(vW, vec3(0.0, 1.0, 0.0)), sparks = sparkLight(vW, vec3(0.0, 1.0, 0.0));
  float ambient = length(ambientLight(vec3(0.0, 1.0, 0.0)));
  vec3 body = mix(uDeep, uShallow, clamp(shore * 0.7 + 0.22 * wild + 0.25 * vHigh, 0.0, 1.0)) * (0.55 + 0.9 * ambient);
  body += uShallow * (lamps * 0.5 + sparks * 0.3);
  // Light from the ground of the river, broken by the waves.
  float place = smoothstep(0.42, 0.72, texture2D(uNoise, p * vec2(0.012, 0.0065)).r);
  float net = pow(1.0 - min(abs(slope.x - slope.y) * 1.7, 1.0), 5.0);
  body += uGlow * (0.1 + place * (0.35 + 0.9 * net)) * (0.35 + 0.65 * facing);
  vec3 c = mix(body, mirror, fresnel * (1.0 - 0.55 * wild));
  // Foam: along the banks, behind stones, on wild water and on the front of the flood.
  float amount = vState.y + 0.32 * min(wild, 1.0) + 0.5 * smoothstep(2.6, 0.0, vPlace.z) + flooded * (0.12 + 0.34 * vHigh) + 0.18 * vHigh;
  amount += uFlood.y * exp(-pow((vPlace.x - uFlood.x) * 0.12, 2.0)) * 1.2;
  foam += smoothstep(0.78 - 0.55 * amount, 1.02 - 0.5 * amount, streak);
  // Foam is not a white sheet: it has bubbles, holes and a shaded side.
  float froth = 0.62 + 0.55 * texture2D(uNoise, (mix(q1, q2, step(0.5, w))) * vec2(0.62, 0.3)).g;
  float side = 0.62 + 0.5 * clamp(dot(N, normalize(vec3(0.3, 0.7, 0.2) + 0.6 * V)), 0.0, 1.0);
  vec3 white = (uFoam * (0.14 + 0.62 * ambient) + uFoam * lampLight(vW, N) * 0.5 + sparks * 0.35) * froth * side + uGlow * 0.16;
  c = mix(c, white, clamp(foam, 0.0, 0.94));
  gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
}`;

export interface Cascade {
  /** Where the water comes out of the rock, the direction it flies, and how wide it is. */
  from: THREE.Vector3;
  out: THREE.Vector3;
  wide: number;
  /** Height it falls. */
  fall: number;
}

/** Waterfalls at the sides, many in one mesh: they shoot out of the rock and bend down. */
export function cascades(list: readonly Cascade[], light: THREE.ColorRepresentation, power = 1): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const position: number[] = [];
  const uv: number[] = [];
  const seed: number[] = [];
  const index: number[] = [];
  const side = new THREE.Vector3();
  const p = new THREE.Vector3();
  const rows = 14;
  const columns = 6;
  list.forEach((c, n) => {
    side.crossVectors(UP, c.out).normalize();
    const first = position.length / 3;
    const reach = 1.4 + c.fall * 0.13;
    for (let j = 0; j <= rows; j++) {
      const t = j / rows;
      // It falls faster and faster, and spreads a little.
      const y = -c.fall * t * t - 0.3 * t;
      const forward = reach * (1 - (1 - t) ** 1.8);
      for (let i = 0; i <= columns; i++) {
        const u = (i / columns) * 2 - 1;
        const wide = c.wide * 0.5 * (0.82 + 0.3 * t);
        p.copy(c.from).addScaledVector(c.out, forward * (1 - 0.22 * u * u)).addScaledVector(side, u * wide);
        position.push(p.x, p.y + y, p.z);
        uv.push((u * c.wide) / 2, Math.sqrt(t) * c.fall);
        seed.push(n * 3.17, t, 1 - Math.abs(u), c.fall);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const a = first + j * (columns + 1) + i;
        index.push(a, a + 1, a + columns + 1, a + 1, a + columns + 2, a + columns + 1);
      }
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aSeed', new THREE.Float32BufferAttribute(seed, 4));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uLight: { value: new THREE.Color(light) }, uPower: { value: power } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; varying vec3 vW; varying vec2 vT; varying vec4 vS; uniform float uTime;
        void main() {
          vT = uv; vS = aSeed;
          vec3 p = position;
          p += vec3(sin(uTime * 2.3 + aSeed.x + p.y * 0.3), 0.0, cos(uTime * 1.9 + aSeed.x + p.y * 0.4)) * 0.16 * aSeed.y;
          vec4 w = modelMatrix * vec4(p, 1.0); vW = w.xyz;
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW; varying vec2 vT; varying vec4 vS;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        uniform vec3 uLight; uniform float uPower;
        void main() {
          float a = texture2D(uNoise, vec2(vT.x * 0.06 + vS.x, vT.y * 0.02 - uTime * 0.55)).g;
          float b = texture2D(uNoise, vec2(vT.x * 0.17 + vS.x * 1.7, vT.y * 0.045 - uTime * 0.85)).g;
          float c = texture2D(uNoise, vec2(vT.x * 0.42 + vS.x, vT.y * 0.09 - uTime * 1.35)).g;
          float strands = smoothstep(0.3, 0.8, a * 0.48 + b * 0.36 + c * 0.3);
          vec3 V = normalize(cameraPosition - vW);
          float lamps = dot(lampLight(vW, V), vec3(0.33));
          vec3 light = uLight * (0.3 + 0.9 * length(uAmbientTop)) + lampLight(vW, V) * 0.45 + sparkLight(vW, V) * 0.3;
          vec3 col = light * (0.3 + 1.5 * strands * strands) * uPower + uLight * lamps * 0.1;
          // White where it leaves the rock and where it hits the water.
          float ends = smoothstep(0.75, 1.0, vS.y) + smoothstep(0.16, 0.0, vS.y) * 0.5;
          col += light * ends * 0.5;
          float edge = smoothstep(0.0, 0.3, vS.z + (b - 0.5) * 0.5);
          float d = distance(vW, cameraPosition);
          float alpha = (0.3 + 0.66 * strands + 0.3 * ends) * edge * smoothstep(1.02, 0.9, vS.y) * smoothstep(2.0, 9.0, d);
          vec3 lit = atmosphere(col, vW, V);
          gl_FragColor = vec4(lit, clamp(alpha, 0.0, 0.96));
        }`,
    }),
  );
  mesh.renderOrder = 27;
  mesh.userData.own = true;
  return mesh;
}
const UP = new THREE.Vector3(0, 1, 0);
