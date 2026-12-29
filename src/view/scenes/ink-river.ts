import * as THREE from 'three';

import { emptyFrame, type FlightPath, type Frame } from '../../core/path';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { NO_MIRROR } from '../scatter';
import { textures } from '../surface';
import { Water } from '../water';

/**
 * The river of ink and the sea it runs into. Ink is no water: it is opaque and shines like lacquer, its waves
 * are slow and round, and there is no foam. Where light falls through a wave it glows ultramarine and violet.
 * Colours that have run into it swim on it in thin threads. The current draws them out the way a comb does it on
 * the endpapers of old books, and because every stroke of a comb can be undone by calculation, the pattern
 * is worked out for each pixel anew and may flow for ever.
 */

/** How fast the pattern flows where the current is 1. */
const FLOW = 5;
const COLUMNS = 34;
const STEP = 3;
const CHUNK = 120;
/** Slow rings on the surface, and circles of light that somebody draws on it. */
const RINGS = 6;
const CIRCLES = 6;

interface InkOptions {
  /** The river; from `sea` on there is ink as far as one can see. */
  from: number;
  sea: number;
  to: number;
  /** World height of the surface. */
  level(s: number): number;
  /** Half width at a place, to the left and to the right. */
  bank(s: number, side: -1 | 1): number;
  /** Speed of the current: where it runs fast, the pattern is drawn out. */
  current(s: number): number;
  /** Height of the waves in units. */
  swell(s: number): number;
  /** How much crimson, emerald and gold swims here (0 to 1), and how far it is combed: 0 = lazy swirls, 1 = feathers. */
  dye(s: number): readonly [crimson: number, emerald: number, gold: number, comb: number];
  resolution: number;
}

export class Ink {
  readonly group = new THREE.Group();
  private readonly chunks: { mesh: THREE.Mesh; from: number; to: number }[] = [];
  readonly uniforms;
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
  private readonly frame: Frame = emptyFrame();
  private ring = 0;
  /** Length of the flow from the source to a place, every `STEP` units. */
  private readonly flow: number[] = [];

  constructor(
    private readonly path: FlightPath,
    private readonly options: InkOptions,
  ) {
    const { resolution } = options;
    this.target = resolution > 0 ? new THREE.WebGLRenderTarget(resolution, resolution >> 1, { type: THREE.HalfFloatType, samples: 2 }) : null;
    this.uniforms = {
      ...shared(),
      tMirror: { value: this.target?.texture ?? null },
      uMirror: { value: this.target ? 1 : 0 },
      uMirrorMatrix: { value: this.matrix },
      tNormal: { value: textures().water },
      /** The first ink comes running down the dry bed: how far it is. */
      uFront: { value: 1e6 },
      /** The wave: where its front is, how high, and how much of the river it has taken. */
      uSurge: { value: new THREE.Vector3(-1000, 0, 0) },
      uRings: { value: Array.from({ length: RINGS }, () => new THREE.Vector4(0, 0, -100, 0)) },
      /** Middle (x, z), radius, and the part that has been drawn; `uTurn`: where the pencil began. */
      uCircles: { value: Array.from({ length: CIRCLES }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uTurn: { value: new Array<number>(CIRCLES).fill(0) },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT });
    let sum = 0;
    for (let s = options.from; s <= options.to + STEP; s += STEP) {
      this.flow.push(sum);
      sum += STEP / Math.max(0.2, options.current(s));
    }
    this.river();
    this.sea();
  }

  private flowAt(s: number): number {
    const at = THREE.MathUtils.clamp((s - this.options.from) / STEP, 0, this.flow.length - 1.001);
    const i = Math.floor(at);
    return THREE.MathUtils.lerp(this.flow[i] as number, this.flow[i + 1] as number, at - i);
  }

  private add(rows: number, columns: number, from: number, to: number, corner: (j: number, i: number) => { p: readonly [number, number, number]; place: readonly [number, number, number, number]; state: readonly [number, number, number, number]; dye: readonly [number, number, number, number] }): void {
    const count = (rows + 1) * (columns + 1);
    const position = new Float32Array(count * 3);
    const place = new Float32Array(count * 4);
    const state = new Float32Array(count * 4);
    const dye = new Float32Array(count * 4);
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= columns; i++) {
        const k = j * (columns + 1) + i;
        const c = corner(j, i);
        position.set(c.p, k * 3);
        place.set(c.place, k * 4);
        state.set(c.state, k * 4);
        dye.set(c.dye, k * 4);
      }
    }
    const index: number[] = [];
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < columns; i++) {
        const a = j * (columns + 1) + i;
        const b = a + columns + 1;
        index.push(a, a + 1, b, a + 1, b + 1, b);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setAttribute('aPlace', new THREE.BufferAttribute(place, 4));
    g.setAttribute('aState', new THREE.BufferAttribute(state, 4));
    g.setAttribute('aDye', new THREE.BufferAttribute(dye, 4));
    g.setIndex(index);
    g.computeBoundingSphere();
    (g.boundingSphere as THREE.Sphere).radius += 8;
    const mesh = new THREE.Mesh(g, this.material);
    mesh.layers.set(NO_MIRROR);
    mesh.userData.own = true;
    this.chunks.push({ mesh, from, to });
    this.group.add(mesh);
  }

  private river(): void {
    const { path, options } = this;
    for (let start = options.from; start < options.sea; start += CHUNK) {
      const end = Math.min(options.sea, start + CHUNK);
      const rows = Math.max(1, Math.round((end - start) / STEP));
      this.add(rows, COLUMNS, start, end, (j, i) => {
        const s = start + ((end - start) * j) / rows;
        const { px, pz, rx, rz } = path.frame(s, this.frame);
        const [left, right] = [options.bank(s, -1), options.bank(s, 1)];
        const t = (i / COLUMNS) * 2 - 1;
        const x = t < 0 ? t * left : t * right;
        return {
          p: [px + rx * x, options.level(s), pz + rz * x],
          place: [x, this.flowAt(s), t < 0 ? left + x : right - x, s],
          state: [options.swell(s), this.fall(s), rx, rz],
          dye: options.dye(s),
        };
      });
    }
  }

  /** Ink that comes from elsewhere: along the points of `line`, half as wide as `half` says, as if it lay at `s` of the way. */
  branch(line: readonly { p: THREE.Vector3; half: number; s: number }[], swell: number, dye: readonly [number, number, number, number]): void {
    const rows = line.length - 1;
    const first = line[0] as { s: number };
    const last = line[rows] as { s: number };
    this.add(rows, 12, first.s, last.s, (j, i) => {
      const { p, half, s } = line[j] as { p: THREE.Vector3; half: number; s: number };
      const [a, b] = [(line[Math.max(0, j - 1)] as { p: THREE.Vector3 }).p, (line[Math.min(rows, j + 1)] as { p: THREE.Vector3 }).p];
      const l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
      const [rx, rz] = [-(b.z - a.z) / l, (b.x - a.x) / l];
      const x = ((i / 12) * 2 - 1) * half;
      return { p: [p.x + rx * x, p.y - 0.5 * (x / half) ** 4, p.z + rz * x], place: [x, s, half - Math.abs(x), s], state: [swell, (b.y - a.y) / l, rx, rz], dye };
    });
  }

  /** A level surface in front of the mouth of the river, finer where the hero flies. */
  private sea(): void {
    const { path, options } = this;
    if (options.sea >= options.to) return;
    const f = { ...path.frame(options.sea, this.frame) };
    const y = options.level(options.sea);
    const l = Math.hypot(f.tx, f.tz) || 1;
    const [fx, fz] = [f.tx / l, f.tz / l];
    const flow = this.flowAt(options.sea);
    // Closer together in the middle.
    const spread = (t: number): number => Math.sign(t) * (Math.abs(t) * 220 + Math.abs(t) ** 4 * 1500);
    const rows = 90;
    const columns = 80;
    this.add(rows, columns, options.sea - 200, options.to + 900, (j, i) => {
      const x = spread((i / columns) * 2 - 1);
      const along = (j / rows) * 900 + (j / rows) ** 5 * 1700;
      const px = f.px + fx * along + f.rx * x;
      const pz = f.pz + fz * along + f.rz * x;
      const s = Math.min(options.to, options.sea + along);
      return { p: [px, y, pz], place: [x, flow + along * 0.8, 99, options.sea + along], state: [options.swell(s), 0, f.rx, f.rz], dye: options.dye(s) };
    });
  }

  update(s: number, sight: number): void {
    for (const { mesh, from, to } of this.chunks) mesh.visible = to > s - 40 && from < s + sight;
  }

  /** How much the surface rises per unit of the way. */
  private fall(s: number): number {
    return (this.options.level(s + 2) - this.options.level(s - 2)) / 4;
  }

  /** A slow thick ring that runs outwards from a world position. */
  drop(x: number, z: number, power: number, now: number): void {
    (this.uniforms.uRings.value[this.ring] as THREE.Vector4).set(x, z, now, power);
    this.ring = (this.ring + 1) % RINGS;
  }

  /** Light that a pencil draws on the surface; `part`: how much of the circle is there. */
  circle(i: number, x: number, z: number, radius: number, part: number, turn: number): void {
    (this.uniforms.uCircles.value[i % CIRCLES] as THREE.Vector4).set(x, z, radius, part);
    this.uniforms.uTurn.value[i % CIRCLES] = turn;
  }

  /** Draws the mirror image in the plane that touches the river a little ahead of `s`. */
  mirror(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, s: number): void {
    const { options, target, uniforms } = this;
    uniforms.uMirror.value = target && Water.mirrors ? 1 : 0;
    if (!target || !Water.mirrors || s < options.from - 190) return;
    const at = Math.max(s + 26, options.from + 4);
    const f = this.path.frame(at, this.frame);
    const [slope, l] = [this.fall(at), Math.hypot(f.tx, f.tz) || 1];
    const n = this.n.set((-slope * f.tx) / l, 1, (-slope * f.tz) / l).normalize();
    const d = f.px * n.x + options.level(at) * n.y + f.pz * n.z;
    if (n.dot(camera.position) - d < 0.1) {
      uniforms.uMirror.value = 0;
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
    renderer.setRenderTarget(target);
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

/** Slow round waves: height, and slope across and along. `p` swims with the current. */
const GLSL_SWELL = /* glsl */ `
vec3 swell(vec2 p) {
  float n = texture2D(uNoise, p * 0.007).r * 7.0;
  vec3 o = vec3(0.0);
  vec4 q = vec4(dot(p, vec2(0.10, 0.23)), dot(p, vec2(-0.21, 0.15)), dot(p, vec2(0.34, 0.08)), dot(p, vec2(-0.12, 0.45))) + vec4(0.0, 1.7, 4.1, 2.3) + n - uTime * vec4(0.8, 0.65, 0.95, 1.3);
  vec4 a = vec4(0.42, 0.30, 0.16, 0.12), s = sin(q), c = cos(q) * a;
  return vec3(dot(a, s), dot(c, vec4(0.10, -0.21, 0.34, -0.12)), dot(c, vec4(0.23, 0.15, 0.08, 0.45)));
}
`;

const VERTEX = /* glsl */ `
attribute vec4 aPlace, aState, aDye;
uniform mat4 uMirrorMatrix; uniform float uTime, uFront; uniform vec3 uSurge; uniform sampler2D uNoise;
varying vec3 vW; varying vec4 vM, vPlace, vState, vDye; varying float vHigh;
${GLSL_SWELL}
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPlace = aPlace; vState = aState; vDye = aDye;
  float edge = smoothstep(0.0, 4.0, aPlace.z);
  float high = swell(vec2(aPlace.x, aPlace.y - uTime * ${FLOW.toFixed(1)})).x * aState.x * edge;
  // The first ink pushes a round lip along in front of it.
  float lead = uFront - aPlace.w + 5.0 * sin(aPlace.x * 0.23) * cos(aPlace.x * 0.11 + 1.0);
  high += 0.9 * exp(-pow((lead - 5.0) * 0.16, 2.0)) - 1.6 * smoothstep(3.0, 0.0, lead);
  // The great wave lifts everything behind it, most of all at the sides.
  float crest = exp(-pow((aPlace.w - uSurge.x) * 0.055, 2.0)), taken = smoothstep(uSurge.x + 10.0, uSurge.x - 30.0, aPlace.w);
  high += uSurge.y * crest * (0.35 + 0.65 * smoothstep(5.0, 13.0, abs(aPlace.x)));
  high += uSurge.z * taken * (0.5 * sin(aPlace.w * 0.31 - uTime * 6.5 + aPlace.x * 0.2) + 0.35 * sin(aPlace.w * 0.19 - uTime * 4.7 - aPlace.x * 0.33)) * edge;
  vHigh = high;
  w.y += high;
  vW = w.xyz;
  vM = uMirrorMatrix * w;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vW; varying vec4 vM, vPlace, vState, vDye; varying float vHigh;
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
uniform sampler2D tMirror, tNormal; uniform float uMirror, uFront; uniform vec3 uSurge; uniform vec4 uRings[${RINGS}], uCircles[${CIRCLES}]; uniform float uTurn[${CIRCLES}];
${GLSL_SWELL}

const vec3 ULTRAMARINE = vec3(0.012, 0.045, 0.86), VIOLET = vec3(0.24, 0.016, 0.62);
/** Threads in one run of the pattern: where, how wide, and of which colour. */
const vec3 THREADS[10] = vec3[10](
  vec3(0.03, 0.62, 0.0), vec3(0.11, 0.24, 5.0), vec3(0.17, 0.50, 2.0), vec3(0.27, 0.90, 1.0), vec3(0.39, 0.42, 4.0),
  vec3(0.45, 0.18, 5.0), vec3(0.54, 0.70, 0.0), vec3(0.64, 0.55, 3.0), vec3(0.76, 0.36, 2.0), vec3(0.88, 0.62, 1.0));
const vec3 DYES[6] = vec3[6](vec3(0.02, 0.10, 1.0), vec3(0.32, 0.05, 0.95), vec3(0.95, 0.02, 0.09), vec3(0.01, 0.62, 0.30), vec3(1.0, 0.44, 0.03), vec3(1.0, 0.80, 0.52));
const float RUN = 34.0;

/** How far a tine of a comb has pulled the colour along: most right under it, with a round tip. */
float tine(float x, float gap, float tight) { float d = (fract(x / gap) - 0.5) * gap; return exp(-(sqrt(d * d + 0.22) - 0.47) * tight); }

/** Colour and cover of what swims on the ink. The strokes of the comb are taken back one after the other, the last one first. */
vec4 marble(vec2 p, vec4 dye) {
  float comb = dye.w;
  // Eddies, each in its own field: they turn what is in them, and slowly to and fro.
  vec2 field = vec2(23.0, 31.0), id = floor(p / field);
  vec4 r = texture2D(uNoise, (id + 0.5) * 0.137);
  vec2 off = p - (id + 0.5 + (r.xy - 0.5) * 0.24) * field;
  float reach = length(off / field) * 2.0;
  float turn = step(0.38, r.a) * (r.a > 0.69 ? 1.0 : -1.0) * (5.2 - 1.8 * comb) * pow(max(1.0 - reach * 1.2, 0.0), 2.0) * (1.0 + 0.14 * sin(uTime * 0.23 + r.x * 20.0));
  p += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * off - off;
  // The hand is not quite steady.
  vec2 wild = vec2(texture2D(uNoise, p * 0.0052 + uTime * 0.0011).r, texture2D(uNoise, p.yx * 0.0047 + 0.4).r) - 0.5;
  p += wild * vec2(9.0, 26.0) * (1.0 - 0.45 * comb);
  p.x += 1.2 * comb * sin(p.y * 0.37 + wild.x * 4.0);
  // Where nobody has combed yet, drops of colour have spread in rings, one around the other.
  float still = texture2D(uNoise, p * vec2(0.0062, 0.0041) + 0.13).r * 4.6 + texture2D(uNoise, p * vec2(0.019, 0.013)).r * 1.1;
  // A wide comb towards the sea, a narrower one back, a fine one towards the sea again.
  p.y += 11.0 * tine(p.x, 7.4, 0.55) - 7.5 * tine(p.x + 3.7, 7.4, 0.8) + 2.6 * tine(p.x + 1.1, 1.85, 2.4);
  float at = mix(still, p.y / RUN, smoothstep(0.22, 0.5, comb)), wide = min(fwidth(at), 0.3) * RUN + 0.02;
  vec4 power = vec4(dye.rgb, max(dye.r, max(dye.g, dye.b)));
  // A thread is never equally thick.
  float thick = 0.55 + 0.9 * texture2D(uNoise, p * 0.013 + 0.6).g;
  vec3 c = vec3(0.0); float cover = 0.0;
  for (int i = 0; i < 10; i++) {
    vec3 t = THREADS[i];
    float k = t.z < 0.5 ? 0.85 : t.z < 1.5 ? 0.7 : t.z < 2.5 ? power.x : t.z < 3.5 ? power.y : t.z < 4.5 ? power.z : power.w * 0.8;
    float half_ = t.y * (0.35 + 0.65 * k) * thick;
    float d = abs(fract(at - t.x + 0.5) - 0.5) * RUN;
    float a = smoothstep(-wide, wide, half_ - d) * min(1.0, half_ * 1.6 / wide) * min(1.0, k * 1.6);
    c = mix(c, DYES[int(t.z)], a);
    cover = max(cover, a);
  }
  return vec4(c, cover);
}
void main() {
  vec3 ray = vW - cameraPosition;
  float dist = length(ray);
  vec3 V = -ray / dist;
  vec2 p = vec2(vPlace.x, vPlace.y - uTime * ${FLOW.toFixed(1)});
  float lead = uFront - vPlace.w + 5.0 * sin(vPlace.x * 0.23) * cos(vPlace.x * 0.11 + 1.0);
  if (lead < 0.0) discard;
  float taken = uSurge.z * smoothstep(uSurge.x + 10.0, uSurge.x - 30.0, vPlace.w), crest = uSurge.y * exp(-pow((vPlace.w - uSurge.x) * 0.055, 2.0));
  vec3 wave = swell(p) * vState.x;
  vec3 a = texture2D(tNormal, p * 0.017 + vec2(uTime * 0.004, 0.0)).xyz * 2.0 - 1.0;
  vec2 slope = wave.yz * 1.35 + a.xy * (0.03 + 0.11 * min(vState.x, 1.2) + 0.2 * taken);
  slope.y += taken * (0.16 * cos(vPlace.w * 0.31 - uTime * 6.5 + vPlace.x * 0.2) + 0.07 * cos(vPlace.w * 0.19 - uTime * 4.7 - vPlace.x * 0.33));
  slope.y -= 0.9 * exp(-lead * 0.5);
  vec3 right = vec3(vState.z, 0.0, vState.w), fore = vec3(vState.w, 0.0, -vState.z);
  for (int i = 0; i < ${RINGS}; i++) {
    // Thick rings: few, round and slow.
    float age = uTime - uRings[i].z;
    if (age < 0.0 || age > 5.0) continue;
    vec2 d = vW.xz - uRings[i].xy;
    float r = length(d), at = r - age * 7.0;
    vec2 out_ = d / max(r, 0.05) * cos(at * 1.1) * exp(-abs(at) * 0.33) * uRings[i].w * exp(-age * 0.75) * 0.8;
    slope += vec2(dot(out_, right.xz), dot(out_, fore.xz));
  }
  float calm = exp(-dist * 0.0042);
  vec3 N = normalize(vec3(0.0, 1.0, 0.0) - right * slope.x * calm - fore * (slope.y * calm + vState.y));
  float facing = max(dot(N, V), 0.0);
  float fresnel = 0.04 + 0.96 * pow(1.0 - facing, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y);
  vec3 mirror = hazeColor(R) * 1.1;
  if (uMirror > 0.5) {
    vec2 m = vM.xy / vM.w + slope * vec2(0.13, 0.085) * calm * (0.3 + 0.7 * min(dist * 0.03, 1.0));
    mirror = texture2D(tMirror, clamp(m, 0.002, 0.998)).rgb;
  }
  // Lacquer: what is dark in the mirror stays black, what is bright shines. Only the sea is a perfect mirror.
  float bright = max(mirror.r, max(mirror.g, mirror.b)), glass = smoothstep(0.3, 0.08, vState.x);
  mirror *= mix(mix(0.42, 1.0, glass), mix(1.15, 1.0, glass), smoothstep(0.02, 0.55, bright));

  vec3 lamps = lampLight(vW, N), sparks = sparkLight(vW, N);
  vec3 light = ambientLight(N) * 1.25 + uMoonColor * max(dot(N, uMoonDir), 0.0) * 1.1 + lamps * 0.9 + sparks * 0.5;
  vec3 body = vec3(0.004, 0.005, 0.03) * (0.6 + light);
  // Light that comes through a wave towards the eye.
  vec2 moon = normalize(uMoonDir.xz + 1e-4);
  float high = wave.x + vHigh * 0.4 + crest;
  float behind = 0.35 + 0.65 * pow(max(dot(-V.xz, moon), 0.0), 2.0);
  float through = smoothstep(0.05, 1.25, high) * smoothstep(0.02, 0.5, facing) * behind;
  float hue = texture2D(uNoise, p * 0.011 + 0.3).r;
  body += mix(ULTRAMARINE, VIOLET, smoothstep(0.35, 0.72, hue)) * (through * (0.5 + 1.1 * length(uMoonColor)) + 0.035 * light + lamps * 0.05);

  vec4 ink = marble(p, vDye);
  // Combs draw the colours out, a wave stretches them, and far away they melt into one another.
  // Nothing swims on the calm sea: there the mirror has to be perfect.
  float shown = ink.a * (1.0 - glass) * smoothstep(0.0, 2.5, vPlace.z) * smoothstep(2.0, 12.0, lead) * (1.0 - 0.75 * taken) * mix(1.0, 0.45, smoothstep(60.0, 260.0, dist));
  vec3 paint = ink.rgb * (light * 0.85 + 0.1);
  vec3 c = mix(body, paint, shown);
  c = mix(c, mirror, mix(fresnel * 0.92, 0.3 + 0.7 * pow(1.0 - facing, 2.0), glass));

  // Sharp long lights, as on a lacquered box.
  float gleam = max(dot(R, uMoonDir), 0.0);
  c += uMoonColor * (smoothstep(0.9972, 0.9994, gleam) * 1.5 + pow(gleam, 90.0) * 0.2) * smoothstep(0.0, 0.08, uMoonDir.y) * (1.0 - glass);
  for (int i = 0; i < 8; i++) {
    vec3 l = uLampPos[i].xyz - vW;
    float d = length(l), near = clamp(1.0 - d / (uLampPos[i].w * 1.7), 0.0, 1.0);
    float k = max(dot(R, l / d), 0.0);
    c += uLampColor[i] * near * (smoothstep(0.985, 0.9985, k) * 1.5 + pow(k, 40.0) * 0.12);
  }
  for (int i = 0; i < ${CIRCLES}; i++) {
    vec4 ring = uCircles[i];
    if (ring.w <= 0.0) continue;
    vec2 d = vW.xz - ring.xy;
    float off = abs(length(d) - ring.z), at = fract((atan(d.y, d.x) - uTurn[i]) / 6.2831853);
    float drawn = step(at, ring.w), fresh = exp(-(ring.w - at) * 5.0);
    c += drawn * (vec3(1.0, 0.78, 0.42) * smoothstep(0.42 + dist * 0.004, 0.1, off) * (0.7 + 1.6 * fresh) + vec3(0.5, 0.3, 0.12) * exp(-off * 0.9) * (0.25 + 0.5 * fresh));
  }
  // It ends in a thin bright line where it touches the bank.
  c += (light * 0.12 + 0.01) * smoothstep(0.7, 0.1, vPlace.z) * vec3(0.5, 0.6, 1.0);
  gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
}`;
