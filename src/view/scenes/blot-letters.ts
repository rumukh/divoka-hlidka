import * as THREE from 'three';

import { Random } from '../../core/rng';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import type { Mesher, Point, Tone } from '../mesher';
import { surface } from '../surface';
import { GLSL_GLYPH, GLYPHS, glyphs } from './blot-print';

/** All the stolen letters: in glass, on strings, and in the air. */

const TAU = Math.PI * 2;
const COUNT = [...GLYPHS].length;

// --------------------------------------------------------------------------- letters under glass

export interface Glass {
  /** Size of a letter, in units of the model. */
  size?: number;
  /** Layers of letters behind one another. */
  layers?: number;
  /** How fast they go round. */
  speed?: number;
  /** Colour of what they swim in, and of the letters. */
  liquid?: string;
  tone?: string;
  /** How bright they are. */
  power?: number;
  /** They gather where the hero is. */
  follow?: boolean;
  /** Every jar has a colour of its own. */
  many?: boolean;
}

/**
 * A jar in which letters swim. Only its glass is a surface; what is in it is worked out behind every pixel, on several
 * cylinders around the axis of the model (Y, from its origin upwards). The texture coordinates of the glass hold the
 * radius of the inside and the height up to which it is full. Returns the name of the copy.
 */
export function letterGlass(variant: string, { size = 0.8, layers = 4, speed = 0.12, liquid = '#0a1c34', tone = '#ffb63c', power = 1, follow = false, many = false }: Glass = {}): string {
  const material = surface('glass', variant);
  if (material.uniforms.tGlyphs) return variant;
  Object.assign(material.uniforms, {
    tGlyphs: { value: glyphs() },
    uGlass: { value: new THREE.Vector4(size, speed, power, 0) },
    uLiquid: { value: new THREE.Color(liquid) },
    uLetter: { value: new THREE.Color(tone) },
  });
  Object.assign(material.defines, { LAYERS: layers, ...(follow ? { FOLLOW: 1 } : {}), ...(many ? { MANY: 1 } : {}) });
  (material.uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.set(150, 2.2, 0.75, 0);
  material.vertexShader = material.vertexShader
    .replace('void main() {', 'varying vec3 vEye, vNear; varying float vSeed;\nvoid main() {')
    .replace(
      'vW = w.xyz;',
      /* glsl */ `vW = w.xyz;
  {
    #ifdef USE_INSTANCING
      mat4 full = modelMatrix * instanceMatrix;
    #else
      mat4 full = modelMatrix;
    #endif
    vec3 k = vec3(dot(full[0].xyz, full[0].xyz), dot(full[1].xyz, full[1].xyz), dot(full[2].xyz, full[2].xyz));
    vec3 off = cameraPosition - full[3].xyz, near = uHeroPos - full[3].xyz;
    vEye = vec3(dot(off, full[0].xyz), dot(off, full[1].xyz), dot(off, full[2].xyz)) / k;
    vNear = vec3(dot(near, full[0].xyz), dot(near, full[1].xyz), dot(near, full[2].xyz)) / k;
    vSeed = fract(dot(full[3].xyz, vec3(0.137, 0.271, 0.193)));
  }`,
    );
  material.fragmentShader = material.fragmentShader
    .replace(
      'void main() {',
      /* glsl */ `varying vec3 vEye, vNear; varying float vSeed;
uniform vec4 uGlass; uniform vec3 uLiquid, uLetter;
${GLSL_GLYPH}
void main() {`,
    )
    .replace(
      '#ifdef INSECT_EYE',
      /* glsl */ `{
    vec3 o = vLocal, d = normalize(vLocal - vEye);
    float R = vT.x, H = vT.y, size = uGlass.x, now = uTime * uGlass.y;
    float A = max(dot(d.xz, d.xz), 1e-4), B = dot(o.xz, d.xz), C0 = dot(o.xz, o.xz);
    vec3 letters = vec3(0.0), tone = uLetter, wine = uLiquid;
    #ifdef MANY
      float pick = fract(vSeed * 13.7) * 6.0;
      tone = pick < 2.2 ? uLetter : pick < 3.2 ? vec3(1.0, 0.16, 0.3) : pick < 4.1 ? vec3(0.12, 0.72, 1.0) : pick < 5.0 ? vec3(0.42, 0.24, 1.0) : vec3(0.18, 0.95, 0.42);
      wine = tone * tone * 0.14 + 0.012;
    #endif
    for (int i = 0; i < LAYERS; i++) {
      float k = float(i), r = R * (0.93 - k * 0.66 / float(LAYERS)), disc = B * B - A * (C0 - r * r);
      if (disc <= 0.0) continue;
      vec3 q = o + d * ((-B - sqrt(disc)) / A);
      if (q.y < size * 0.2 || q.y > H - size * 0.2) continue;
      float around = max(floor(6.2831853 * r / (size * 1.5)), 3.0), dir = mod(k, 2.0) < 0.5 ? 1.0 : -1.0;
      vec2 cell = vec2(atan(q.z, q.x) / 6.2831853 * around + now * dir * (1.0 + 0.35 * k) + k * 0.37 + vSeed * 7.0, q.y / (size * 1.5) + now * 0.35 * (vSeed - 0.4) + k * 0.41);
      vec2 id = floor(cell);
      id.x = mod(id.x, around);
      vec3 h = hash33(vec3(id, k * 19.0 + floor(vSeed * 91.0)));
      if (h.x < 0.22) continue;
      vec2 f = (fract(cell) - 0.5) * 2.0 - (h.yz - 0.5) * 0.5;
      float turn = (h.y - 0.5) * 2.4 + 0.5 * sin(uTime * (0.7 + h.z) + h.x * 30.0);
      f = mat2(cos(turn), -sin(turn), sin(turn), cos(turn)) * f * (1.35 + 0.5 * h.z) * vec2(-1.0, 1.0);
      if (max(abs(f.x), abs(f.y)) > 1.0) continue;
      vec2 g = glyph(floor(h.x * 137.0 - 38.0 * floor(h.x * 137.0 / 38.0)), f);
      float shine = (g.r * 1.25 + g.g * 0.42) * (1.0 - k * 0.72 / float(LAYERS)) * (0.62 + 0.38 * sin(uTime * 1.7 + h.z * 40.0));
      #ifdef FOLLOW
        // Those near the bat press against the glass.
        vec3 near = vec3(normalize(vNear.xz + 1e-4) * R, vNear.y).xzy;
        shine *= 0.7 + 3.4 * exp(-dot(q - near, q - near) / (R * R * 0.16));
      #endif
      letters += mix(tone, vec3(1.0, 0.93, 0.74), g.r * 0.45) * shine;
    }
    float full_ = smoothstep(H + 0.06 * size, H - 0.06 * size, vLocal.y);
    // The surface of the liquid shows as a bright line.
    float line = smoothstep(0.16 * size, 0.0, abs(vLocal.y - H));
    color = mix(color * 0.16, wine * (0.7 + 0.5 * smoothstep(H, 0.0, vLocal.y)), full_);
    glowing += (letters * uGlass.z + tone * (0.09 + 0.16 * smoothstep(H, 0.0, vLocal.y)) * uGlass.z) * full_ + tone * line * 0.35;
  }
  #ifdef INSECT_EYE`,
    );
  material.needsUpdate = true;
  return variant;
}

// ------------------------------------------------------------------------------- solid letters

type Stroke = readonly (readonly [number, number])[];
const arc = (x: number, y: number, rx: number, ry: number, from: number, to: number, n = 9): Stroke => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [x + Math.cos(a) * rx, y + Math.sin(a) * ry] as const;
});
/** Letters out of a few thick strokes, from -1 to 1 in both directions. */
const STROKES: Readonly<Record<string, readonly Stroke[]>> = {
  A: [[[-0.92, -1], [0, 1], [0.92, -1]], [[-0.56, -0.28], [0.56, -0.28]]],
  E: [[[0.75, 1], [-0.7, 1], [-0.7, -1], [0.75, -1]], [[-0.7, 0.02], [0.5, 0.02]]],
  H: [[[-0.75, 1], [-0.75, -1]], [[0.75, 1], [0.75, -1]], [[-0.75, 0], [0.75, 0]]],
  K: [[[-0.7, 1], [-0.7, -1]], [[0.8, 1], [-0.6, -0.05], [0.85, -1]]],
  L: [[[-0.6, 1], [-0.6, -1], [0.75, -1]]],
  M: [[[-0.95, -1], [-0.8, 1], [0, -0.35], [0.8, 1], [0.95, -1]]],
  N: [[[-0.75, -1], [-0.75, 1], [0.75, -1], [0.75, 1]]],
  O: [arc(0, 0, 0.82, 0.96, 0, 360, 18)],
  R: [[[-0.65, -1], [-0.65, 1]], arc(-0.65, 0.45, 1.3, 0.55, 90, -90), [[-0.1, -0.1], [0.75, -1]]],
  S: [[...arc(0.05, 0.5, 0.7, 0.5, 40, 270, 8), ...arc(-0.05, -0.5, 0.7, 0.5, 90, -140, 8)]],
  T: [[[-0.9, 1], [0.9, 1]], [[0, 1], [0, -1]]],
  V: [[[-0.88, 1], [0, -1], [0.88, 1]]],
  Z: [[[-0.75, 1], [0.75, 1], [-0.75, -1], [0.78, -1]]],
};
export type Solid = keyof typeof STROKES;
export const SOLID: readonly Solid[] = Object.keys(STROKES);

/** A letter out of thick round strokes, its middle at (x, y, z), so wide and high from its middle. */
export function solidLetter(m: Mesher, letter: Solid, x: number, y: number, z: number, wide: number, high: number, thick: number, tone: Tone, sides = 8): void {
  for (const stroke of STROKES[letter] as readonly Stroke[]) {
    const points = stroke.map(([a, b]): Point => [x + a * wide, y + b * high, z]);
    // Corners are round: every straight part is a sausage of its own.
    if (stroke.length > 6) m.tube(points, thick, sides, tone);
    else for (let i = 0; i + 1 < points.length; i++) m.tube([points[i] as Point, points[i + 1] as Point], thick, sides, tone);
    if (stroke.length <= 6) for (const [px, py, pz] of points) m.ball(px, py, pz, thick * 1.02, tone, sides, 6);
  }
}

// ----------------------------------------------------------------------------- letters in the air

const HEAD = /* glsl */ `
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
${GLSL_GLYPH}
`;

const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];

/** Draws golden letters that always show their face. The vertex shader has to set `vP`, `vGlyph` and `vLight`. */
export const goldenLetters = (vertexShader: string, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { ...shared(), tGlyphs: { value: glyphs() }, ...uniforms },
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying float vGlyph; varying vec4 vLight; varying vec3 vW;
      ${HEAD}
      void main() {
        if (vLight.a <= 0.003) discard;
        vec2 g = glyph(vGlyph, vP);
        float solid = g.r * vLight.a;
        vec3 c = mix(vLight.rgb, vec3(1.0, 0.95, 0.8), g.r * 0.4) * (g.r * 1.35 + g.g * 0.5) * vLight.a;
        if (max(solid, g.g * vLight.a) < 0.01) discard;
        gl_FragColor = vec4(c, solid * 0.85);
      }`,
  });

/**
 * A handful of letters that press against the inside of a large bottle, always where the bat is. `at`: middle of the
 * bottle, `radius` of its glass.
 */
export class Followers {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly angle = { value: 0 };
  private readonly high = { value: 0 };
  private readonly near = { value: 0 };
  private started = false;

  constructor(
    private readonly at: THREE.Vector3,
    private readonly radius: number,
    count = 260,
  ) {
    const rng = new Random('followers');
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const kind = new Float32Array(count * 4);
    const place = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      kind.set([rng.int(0, COUNT - 1), rng.range(0.55, 1.35), rng.range(0, TAU), rng.range(0.3, 1.2)], i * 4);
      // Closely packed in front, looser behind.
      const r = Math.sqrt(rng.next()) * 1.25 + 0.05;
      const a = rng.range(0, TAU);
      place.set([Math.cos(a) * r, Math.sin(a) * r, rng.range(0.1, 1), rng.next()], i * 4);
    }
    g.setAttribute('aKind', new THREE.InstancedBufferAttribute(kind, 4));
    g.setAttribute('aSpot', new THREE.InstancedBufferAttribute(place, 4));
    g.instanceCount = count;
    g.boundingSphere = new THREE.Sphere(at.clone(), radius * 2.4);
    this.mesh = new THREE.Mesh(
      g,
      goldenLetters(
        /* glsl */ `
        attribute vec4 aKind, aSpot; uniform vec4 uMiddle; uniform float uAngle, uHigh, uNear;
        varying vec2 vP; varying float vGlyph; varying vec4 vLight; varying vec3 vW;
        ${GLSL_SHARED}
        void main() {
          float t = uTime * aKind.w + aKind.z;
          // Each of them is a little late, and jostles for a better place.
          float late = aSpot.w * 0.5;
          vec2 off = aSpot.xy * (11.0 + 9.0 * (1.0 - uNear)) + vec2(sin(t * 1.7), cos(t * 1.3)) * 1.3;
          float a = uAngle - late * 0.10 + off.x / uMiddle.w, r = uMiddle.w * 1.012;
          vec3 out_ = vec3(cos(a), 0.0, sin(a));
          vec3 c = uMiddle.xyz + out_ * r; c.y = uHigh + off.y;
          vec3 right = vec3(-out_.z, 0.0, out_.x) * -1.0;
          float turn = sin(t) * 0.5 + (aSpot.w - 0.5) * 1.2, s = aKind.y * (0.75 + 0.5 * uNear);
          vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy;
          vW = c + (right * q.x + vec3(0.0, 1.0, 0.0) * q.y) * s;
          vP = position.xy; vGlyph = aKind.x;
          float facing = smoothstep(0.02, 0.25, dot(normalize(cameraPosition - c), out_));
          vLight = vec4(vec3(1.0, 0.66, 0.2) * (0.75 + 0.5 * uNear), uNear * facing * (0.65 + 0.35 * sin(t * 2.3)));
          gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
        }`,
        { uMiddle: { value: new THREE.Vector4(at.x, at.y, at.z, radius) }, uAngle: this.angle, uHigh: this.high, uNear: this.near },
      ),
    );
    this.mesh.renderOrder = 30;
    this.mesh.userData.own = true;
  }

  update(dt: number, low: number, top: number): void {
    const hero = G.uHeroPos.value;
    const [dx, dz] = [hero.x - this.at.x, hero.z - this.at.z];
    const goal = Math.atan2(dz, dx);
    const far = Math.hypot(dx, dz) - this.radius;
    if (!this.started) this.angle.value = goal;
    this.started = true;
    const turn = ((goal - this.angle.value + Math.PI * 3) % TAU) - Math.PI;
    this.angle.value += turn * (1 - Math.exp(-dt * 4.5));
    this.high.value += (Math.min(top, Math.max(low, hero.y + 2.5)) - this.high.value) * (1 - Math.exp(-dt * 3));
    this.near.value += (THREE.MathUtils.smoothstep(150 - far, 0, 90) - this.near.value) * (1 - Math.exp(-dt * 2.5));
    this.mesh.visible = this.near.value > 0.01;
  }
}

export const GLYPH_COUNT = COUNT;
