import * as THREE from 'three';

import { FINISHES, type Finish } from '../finishes';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';

/**
 * What the hunters and the beasts are made of: tweed, felt, wool, waxed cotton, leather, sackcloth, skin, feathers and eyes. The
 * colour comes from the vertex colours with their baked occlusion, the threads are woven here. By day the sun does the work,
 * by night a little light from the side of the camera helps.
 */

interface Cloth extends Finish {
  /** How far light goes around the edge into the shade, and how much of it hangs in the fibres. */
  soft: number;
  fuzz: number;
  /** Which threads, and their two extra colours. */
  weave?: string;
  tones?: readonly [string, string];
  /** Threads or cells for each unit. */
  fine?: number;
  twoSided?: boolean;
}

const plain: Cloth = { gloss: 10, shine: 0.04, mirror: 0, glow: 0, through: 0.05, rim: 0.12, metal: 0, soft: 0.25, fuzz: 0.35 };
const like = (name: string, more: Partial<Cloth> = {}): Cloth => ({ ...plain, fuzz: 0, soft: 0.12, ...(FINISHES[name] as Finish), ...more });

const CLOTHS: Record<string, Cloth> = {
  cloth: { ...plain, weave: 'WOOL', twoSided: true },
  felt: { ...plain, weave: 'FELT', fuzz: 0.6, twoSided: true },
  tweed: { ...plain, weave: 'TWEED', tones: ['#c06a34', '#7a3424'], fine: 3.1, fuzz: 0.45 },
  plaid: { ...plain, weave: 'TWEED', tones: ['#a8482c', '#a88a58'], fine: 5.2, fuzz: 0.5 },
  shirt: { ...plain, weave: 'TWEED', tones: ['#6d7f96', '#a8583a'], fine: 9, fuzz: 0.1 },
  check: { ...plain, weave: 'CHECK', tones: ['#39512c', '#39512c'], fine: 11, fuzz: 0.35 },
  knit: { ...plain, weave: 'KNIT', fine: 30, fuzz: 0.45, twoSided: true },
  paper: { ...plain, fuzz: 0.12, through: 0.45, soft: 0.35, twoSided: true },
  sack: { ...plain, weave: 'SACK', fine: 40, fuzz: 0.4 },
  wax: { ...plain, weave: 'WAX', gloss: 16, shine: 0.2, mirror: 0.03, fuzz: 0.1, twoSided: true },
  leather: { ...plain, weave: 'LEATHER', gloss: 24, shine: 0.26, mirror: 0.04, fuzz: 0 },
  rubber: { ...plain, gloss: 60, shine: 0.75, mirror: 0.2, fuzz: 0, soft: 0.1 },
  skin: { ...plain, weave: 'SKIN', gloss: 22, shine: 0.16, mirror: 0.02, through: 0.12, rim: 0.2, fuzz: 0.12, soft: 0.3 },
  nose: like('skin', { gloss: 42, shine: 0.75, mirror: 0.14 }),
  hair: { ...plain, weave: 'HAIR', gloss: 24, shine: 0.4, fuzz: 0.15 },
  wood: { ...plain, weave: 'GRAIN', gloss: 40, shine: 0.4, mirror: 0.07, fuzz: 0 },
  paint: { ...plain, weave: 'PAINT', gloss: 36, shine: 0.35, mirror: 0.07, fuzz: 0 },
  net: { ...plain, weave: 'NET', fine: 15, fuzz: 0.2, twoSided: true },
  feather: { ...plain, weave: 'FEATHER', through: 0.4, fuzz: 0.2, twoSided: true },
  streaked: { ...plain, weave: 'STREAKED', tones: ['#5f4634', '#5f4634'], through: 0.3, fuzz: 0.3, twoSided: true },
  barred: { ...plain, weave: 'BARRED', tones: ['#6a5040', '#6a5040'], fine: 5.6, through: 0.5, fuzz: 0.2, twoSided: true },
  metal: like('metal', { mirror: 0.6 }),
  gold: like('gold', { mirror: 0.62, shine: 1.5, glow: 0 }),
  claw: like('claw'),
  tooth: like('tooth'),
  mouth: like('mouth'),
  glow: like('glow'),
  window: like('glow', { glow: 1.5, shine: 0.6, gloss: 60 }),
  star: like('glow', { glow: 1.1, soft: 0.6 }),
  glass: like('glass', { glow: 0 }),
};

const VERTEX = /* glsl */ `
attribute vec3 color;
varying vec3 vW, vN, vC, vRest;
varying vec2 vT;
#include <skinning_pars_vertex>
void main() {
  vec4 p = vec4(position, 1.0);
  vec3 n = normal;
  vC = color;
  vRest = position;
  vT = vec2(uv.x, 1.0 - uv.y);
  #ifdef USE_SKINNING
    mat4 bones = bindMatrixInverse * (getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w) * bindMatrix;
    p = bones * p;
    n = mat3(bones) * n;
  #endif
  vec4 w = modelMatrix * p;
  vW = w.xyz;
  vN = mat3(modelMatrix) * n;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

const LIGHT = /* glsl */ `
/** One pixel that is not a number makes the whole picture black in the bloom, so nothing here divides by a length of zero. */
vec3 unit(vec3 v) { return v / max(length(v), 1e-9); }

struct Look { float gloss, shine, mirror, glow, through, rim, metal, soft, fuzz; };

/** What polished things show of their surroundings. */
vec3 mirrored(vec3 R) {
  vec3 around = mix(uAmbientBottom * 1.5, uAmbientTop * 1.5 + uHazeHigh * 0.5, smoothstep(-0.3, 0.3, R.y));
  float sun = max(dot(R, uMoonDir), 0.0);
  return around + hazeColor(R) * 0.35 + uMoonColor * (0.35 * pow(sun, 3.0) + 0.5 * smoothstep(0.75, 0.95, sun));
}

/** Whoever has to be seen gets some light from the side of the camera, the more the darker the place is. */
vec3 helpingLight(vec3 N, vec3 V) {
  float given = dot(uMoonColor * 0.55 + uAmbientTop * 1.25, vec3(0.3, 0.6, 0.1));
  float need = clamp(1.25 - given, 0.0, 1.0);
  return vec3(1.0, 0.95, 1.12) * need * (0.3 + 0.85 * max(dot(N, normalize(V + vec3(0.0, 0.6, 0.0))), 0.0));
}

/** Glaring light is taken back a little, so that faces keep their colours in the sun. */
float adapted(vec3 light) { return 1.0 / (0.7 + 0.3 * dot(light, vec3(0.35, 0.5, 0.15))); }

vec3 foeLight(vec3 color, vec3 p, vec3 N, Look f) {
  vec3 V = normalize(cameraPosition - p);
  vec3 L = uMoonDir;
  float facing = dot(N, L);
  float shadow = moonShadow(p, N);
  // In the crook of an arm the soft normals look away although the cloth does not: that is no edge.
  vec3 flat_ = unit(cross(dFdx(p), dFdy(p)) * 1e3);
  float away = 1.0 - clamp(max(dot(N, V), 0.75 * abs(dot(flat_, V))), 0.0, 1.0);
  #ifdef SKIN
    // Red light gets farther through skin than blue.
    vec3 around = vec3(0.5, 0.26, 0.2);
    vec3 direct = max((facing + around) / (1.0 + around), 0.0);
  #else
    vec3 direct = vec3(max((facing + f.soft) / (1.0 + f.soft), 0.0));
  #endif
  vec3 light = uMoonColor * direct * shadow * 1.45 + ambientLight(N) * 1.7 + helpingLight(N, V) + sparkLight(p, N) + lampLight(p, N) * 0.9;
  light *= adapted(light);
  vec3 lit = color * light * (1.0 - 0.8 * f.metal);
  vec3 tint = mix(vec3(1.0), color * 1.7, f.metal);
  vec3 H = unit(L + V);
  lit += tint * uMoonColor * shadow * pow(max(dot(N, H), 0.0), f.gloss) * f.shine * smoothstep(-0.1, 0.2, facing);
  float edge = away * away * away;
  lit += tint * mirrored(reflect(-V, N)) * f.mirror * (0.4 + 1.3 * edge);
  lit += (uMoonColor * shadow * 0.5 + uAmbientTop) * edge * f.rim;
  // Fine fibres catch the light along the outline.
  lit += (color * 0.8 + 0.04) * light * pow(away, 2.2) * f.fuzz;
  float through = pow(max(dot(-V, L), 0.0), 2.0) + max(-facing, 0.0) * 0.6;
  lit += color * (0.4 + color) * uMoonColor * shadow * through * f.through * 1.5;
  return lit + color * f.glow;
}
`;

/** The threads. Each of them may change \`color\`, the height \`h\` of the surface and its depth \`deep\`. */
const WEAVES = /* glsl */ `
/** How much of a detail of this size is left at this distance. */
float seen(float size, float pixel) { return smoothstep(0.7, 0.25, pixel / size); }

/** A line of the width \`w\` in the middle of each cell, never thinner than a pixel but paler then. */
float line(float x, float w) {
  float d = abs(fract(x) - 0.5), px = max(fwidth(x), 1e-4);
  return clamp((w * 0.5 - d) / px + 0.5, 0.0, 1.0) * min(1.0, w / px + 0.15);
}

vec3 dented(vec3 N, vec3 p, float h, float deep) {
  vec3 dx = dFdx(p), dy = dFdy(p);
  vec3 a = cross(dy, N), b = cross(N, dx);
  float det = dot(dx, a);
  vec3 slope = sign(det) * (dFdx(h) * a + dFdy(h) * b);
  // Seen exactly from the side there is no slope to measure.
  return abs(det) > 1e-12 ? normalize(abs(det) * N - deep * slope) : N;
}
`;

const WOVEN: Record<string, string> = {
  WOOL: /* glsl */ `
    float near = seen(0.012, pixel);
    float n = noise3(vRest * 9.0), t = noise3(vRest * vec3(190.0, 130.0, 190.0));
    color *= 0.9 + 0.2 * n;
    color *= mix(1.0, 0.8 + 0.4 * t, near * 0.8);
    h = t; deep = 0.0022 * near;`,
  FELT: /* glsl */ `
    float near = seen(0.012, pixel);
    float n = fbm3(vRest * 7.0), t = noise3(vRest * 130.0);
    color *= 0.78 + 0.44 * n;
    color *= mix(1.0, 0.85 + 0.3 * t, near);
    h = t; deep = 0.002 * near;`,
  TWEED: /* glsl */ `
    // Herringbone with flecks of all colours, and a windowpane check over it.
    float near = seen(0.013, pixel);
    vec2 q = vT * 105.0;
    float stripe = floor(q.x * 0.25), lean = mod(stripe, 2.0) * 2.0 - 1.0;
    float twill = 0.5 + 0.5 * sin((q.y + lean * q.x) * 3.1416);
    vec2 thread = floor(vT * 95.0);
    float fleck = hash12(thread);
    color *= mix(1.0, 0.66 + 0.52 * twill, near);
    color *= mix(1.0, 0.72 + 0.56 * fleck, near);
    color = mix(color, uToneA * 0.7, near * step(0.94, fleck) * 0.7);
    color *= 0.88 + 0.24 * noise3(vRest * 5.0);
    vec2 pane = vT * uFine;
    float dash = mix(1.0, 0.55 + 0.45 * twill, near);
    float first = max(line(pane.x, 0.04), line(pane.y, 0.04)) * dash;
    float second = max(line(pane.x + 0.5, 0.03), line(pane.y + 0.5, 0.03)) * dash;
    color = mix(color, uToneB * (0.6 + color), second * 0.5);
    color = mix(color, uToneA * (0.75 + 0.6 * color), first * 0.62);
    h = twill; deep = 0.0018 * near;`,
  CHECK: /* glsl */ `
    // Knitted squares: dark where both ways are dark, mixed where only one is.
    float near = seen(0.02, pixel);
    vec2 q = vT * uFine, px = fwidth(q);
    vec2 s = smoothstep(0.25 - px, 0.25 + px, abs(fract(q) - 0.5));
    float mixed = 0.5 + 0.5 * sin((q.x + q.y) * 25.13);
    float dark = s.x * s.y + (s.x + s.y - 2.0 * s.x * s.y) * mix(0.42, 0.2 + 0.45 * mixed, near);
    color = mix(color, uToneA, dark * 0.92);
    float side = abs(fract(q.x * 3.0) - 0.5) * 2.0;
    h = sqrt(max(1.0 - side * side, 0.0)) * (0.7 + 0.3 * sin((q.y * 5.0 + side) * 6.283));
    color *= mix(1.0, 0.7 + 0.42 * h, near);
    deep = 0.008 * near;`,
  KNIT: /* glsl */ `
    float near = seen(1.0 / uFine, pixel);
    vec2 q = vT * uFine;
    float side = abs(fract(q.x) - 0.5) * 2.0;
    float loops = 0.5 + 0.5 * sin((q.y * 1.15 + side * 0.55) * 6.283);
    h = sqrt(max(1.0 - side * side, 0.0)) * (0.55 + 0.45 * loops);
    color *= mix(0.92, 0.5 + 0.72 * h, near) * (0.86 + 0.28 * noise3(vRest * 8.0));
    deep = 0.014 * near;`,
  SACK: /* glsl */ `
    vec2 q = vT * uFine;
    float near = smoothstep(0.55, 0.25, max(fwidth(q.x), fwidth(q.y)));
    float over = mod(floor(q.x) + floor(q.y), 2.0);
    vec2 r = abs(fract(q) - 0.5) * 2.0;
    float warp = 1.0 - r.x * r.x, weft = 1.0 - r.y * r.y;
    h = mix(max(warp * 0.55, weft), max(warp, weft * 0.55), over);
    float yarn = mix(hash11(floor(q.y) + 7.0), hash11(floor(q.x) + 91.0), over);
    color *= mix(0.9, (0.6 + 0.48 * h) * (0.88 + 0.24 * yarn), near) * (0.8 + 0.4 * fbm3(vRest * 3.0));
    deep = 0.009 * near;`,
  WAX: /* glsl */ `
    // Waxed cotton: cloudy, and lighter where it has been rubbed for years.
    float near = seen(0.012, pixel);
    float n = fbm3(vRest * 2.6), m = noise3(vRest * 13.0), t = noise3(vRest * 140.0);
    color *= 0.74 + 0.5 * n;
    color = mix(color, color * 1.35 + vec3(0.012, 0.009, 0.003), smoothstep(0.62, 0.78, m) * smoothstep(0.42, 0.62, n) * 0.6);
    color *= mix(1.0, 0.88 + 0.24 * t, near);
    f.shine *= 0.5 + n;
    h = n * 0.9 + m * 0.1; deep = 0.03;`,
  LEATHER: /* glsl */ `
    float near = seen(0.02, pixel);
    float n = fbm3(vRest * 6.0), t = noise3(vRest * 150.0) * 0.6 + noise3(vRest * 62.0) * 0.4;
    color *= 0.72 + 0.56 * n;
    f.shine *= 0.6 + 0.8 * n;
    color *= mix(1.0, 0.86 + 0.28 * t, near);
    h = t; deep = 0.0022 * near;`,
  SKIN: /* glsl */ `
    float near = seen(0.012, pixel);
    float t = noise3(vRest * 110.0);
    color *= 0.95 + 0.1 * noise3(vRest * 11.0);
    h = t; deep = 0.0009 * near;`,
  HAIR: /* glsl */ `
    float near = seen(0.014, pixel) * smoothstep(0.9, 0.35, fwidth(vT.x) * 85.0);
    float t = noise3(vec3(vT.x * 85.0, vT.y * 3.0, 1.0)) * 0.6 + noise3(vec3(vT.x * 36.0, vT.y * 2.0, 5.0)) * 0.4;
    color *= mix(1.0, 0.45 + 1.1 * t, 0.35 + 0.65 * near);
    h = t; deep = 0.007 * near;`,
  GRAIN: /* glsl */ `
    float near = seen(0.012, pixel);
    float t = noise3(vec3(vT.x * 60.0, vT.y * 2.4, 2.0)) * 0.65 + noise3(vec3(vT.x * 19.0, vT.y * 0.9, 4.0)) * 0.35;
    color *= mix(1.0, 0.6 + 0.8 * t, 0.5 + 0.5 * near);
    h = t; deep = 0.002 * near;`,
  PAINT: /* glsl */ `
    // Old paint: chips where the noise says so, and the metal under them.
    float n = fbm3(vRest * 4.2), m = fbm3(vRest * 17.0 + 9.0);
    color *= 0.84 + 0.3 * n;
    float chip = smoothstep(0.655, 0.67, n * 0.62 + m * 0.42);
    color = mix(color, vec3(0.075, 0.05, 0.036), chip * 0.85);
    f.shine *= 1.0 - 0.7 * chip;
    h = -chip; deep = 0.004;`,
  STREAKED: /* glsl */ `
    // Small feathers with a dark line along the shaft.
    float near = seen(0.02, pixel);
    float ragged = abs(vT.x) + 0.12 * (noise3(vRest * 38.0) - 0.5);
    float barb = sin((vT.y * 120.0 - abs(vT.x) * 7.0) * 2.0);
    color = mix(color, uToneA, smoothstep(0.38, 0.14, ragged) * smoothstep(0.03, 0.09, vT.y) * 0.8);
    color *= mix(1.0, 0.95 + 0.07 * barb, near);
    h = barb; deep = 0.0012 * near;`,
  BARRED: /* glsl */ `
    // Long feathers with bars across them, wider and darker towards the tip.
    float near = seen(0.02, pixel);
    float shaft = smoothstep(0.07, 0.025, abs(vT.x));
    float wave = sin((vT.y * uFine - abs(vT.x) * 0.16 + 0.03 * noise3(vRest * 9.0)) * 6.283);
    float barb = sin((vT.y * 95.0 - abs(vT.x) * 9.0) * 2.0);
    color = mix(color, uToneA * (0.7 + 0.6 * color), smoothstep(-0.1, 0.35, wave) * 0.8);
    color *= mix(1.0, 0.93 + 0.09 * barb, near);
    color = mix(color, color * 1.2 + 0.06, shaft * 0.7);
    h = barb * 0.4 + shaft * 2.0; deep = 0.003 * near;`,
  FEATHER: /* glsl */ `
    // vT.x runs across the vane from -1 to 1, vT.y from the root to the tip; tones and bars are in the colours.
    float near = seen(0.02, pixel);
    float shaft = smoothstep(0.075, 0.03, abs(vT.x));
    float barb = sin((vT.y * 95.0 - abs(vT.x) * 9.0) * 2.0);
    color *= mix(1.0, 0.93 + 0.09 * barb, near);
    color = mix(color, color * 1.25 + 0.05, shaft * 0.6);
    h = barb * 0.4 + shaft * 2.0; deep = 0.0012 * near;`,
};

const FRAGMENT = /* glsl */ `
varying vec3 vW, vN, vC, vRest;
varying vec2 vT;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
${LIGHT}
${WEAVES}
uniform vec4 uFinishA, uFinishB;
uniform vec3 uToneA, uToneB;
uniform float uFuzz, uFine;
void main() {
  vec3 N = unit(vN);
  if (!gl_FrontFacing) N = -N;
  Look f = Look(uFinishA.x, uFinishA.y, uFinishA.z, uFinishA.w, uFinishB.x, uFinishB.y, uFinishB.z, uFinishB.w, uFuzz);
  vec3 color = vC;
  float pixel = length(fwidth(vRest));
  float h = 0.0, deep = 0.0;
  {
    //WEAVE
  }
  if (deep > 0.0) N = dented(N, vW, h, deep);
  vec3 lit = foeLight(color, vW, N, f);
  gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
}`;

/** The net is mostly holes. Seen from afar its cords melt into a veil. */
const NET_FRAGMENT = /* glsl */ `
varying vec3 vW, vN, vC, vRest;
varying vec2 vT;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
${LIGHT}
uniform vec4 uFinishA, uFinishB;
uniform float uFuzz, uFine;
float cord(float x) {
  float d = abs(fract(x) - 0.5), px = max(fwidth(x), 1e-4);
  return clamp((0.085 - d) / px + 0.5, 0.0, 1.0) * min(1.0, 0.17 / px + 0.1);
}
void main() {
  vec3 N = unit(vN);
  if (!gl_FrontFacing) N = -N;
  vec2 q = vT * uFine;
  float a = cord(q.x + q.y), b = cord(q.x - q.y);
  float cords = max(a, b);
  if (cords < 0.03) discard;
  Look f = Look(uFinishA.x, uFinishA.y, uFinishA.z, uFinishA.w, uFinishB.x, uFinishB.y, uFinishB.z, uFinishB.w, uFuzz);
  vec3 lit = foeLight(vC * (0.8 + 0.3 * a * b), vW, N, f);
  gl_FragColor = vec4(atmosphere(lit, vW, N), cords);
}`;

const cache = new Map<string, THREE.ShaderMaterial>();

/** The material of that name, shared by everybody. */
export function foeMaterial(name: string): THREE.ShaderMaterial {
  const found = cache.get(name);
  if (found) return found;
  const f = CLOTHS[name] ?? plain;
  const { weave = '' } = f;
  const net = weave === 'NET';
  const material = new THREE.ShaderMaterial({
    name,
    defines: weave ? { [weave]: 1 } : {},
    uniforms: {
      ...shared(),
      uFinishA: { value: new THREE.Vector4(f.gloss, f.shine, f.mirror, f.glow) },
      uFinishB: { value: new THREE.Vector4(f.through, f.rim, f.metal, f.soft) },
      uFuzz: { value: f.fuzz },
      uFine: { value: f.fine ?? 1 },
      uToneA: { value: new THREE.Color(f.tones?.[0] ?? 0) },
      uToneB: { value: new THREE.Color(f.tones?.[1] ?? 0) },
    },
    vertexShader: VERTEX,
    fragmentShader: net ? NET_FRAGMENT : FRAGMENT.replace('//WEAVE', WOVEN[weave] ?? ''),
    side: f.twoSided ? THREE.DoubleSide : THREE.FrontSide,
    transparent: net,
    depthWrite: !net,
  });
  cache.set(name, material);
  return material;
}

export interface EyeLook {
  iris: string;
  /** Angles from the middle of the gaze to the edge of the iris and of the pupil. */
  wide: number;
  pupil: number;
  /** Width of the pupil compared with its height: cats have slits. */
  slit?: number;
  white?: string;
}

/** Both eyes of one figure. They look at a place by themselves; nothing has to be turned. */
export function eyeMaterial(look: EyeLook) {
  const uniforms = {
    ...shared(),
    uIris: { value: new THREE.Color(look.iris) },
    uWhite: { value: new THREE.Color(look.white ?? '#fff6ea') },
    uWide: { value: look.wide },
    uPupil: { value: look.pupil },
    uSlit: { value: look.slit ?? 1 },
    /** Middle of the left and of the right eye in the model, and where they look. */
    uEyes: { value: [new THREE.Vector3(), new THREE.Vector3()] },
    uGaze: { value: [new THREE.Vector3(0, 0, 1), new THREE.Vector3(0, 0, 1)] },
  };
  const material = new THREE.ShaderMaterial({
    name: 'eye',
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vC, vRest;
      varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${LIGHT}
      uniform vec3 uIris, uWhite, uEyes[2], uGaze[2];
      uniform float uWide, uPupil, uSlit;
      void main() {
        vec3 middle = vRest.x > 0.0 ? uEyes[0] : uEyes[1];
        vec3 g = normalize(vRest.x > 0.0 ? uGaze[0] : uGaze[1]);
        vec3 n = unit(vRest - middle);
        vec3 N = unit(vN), V = normalize(cameraPosition - vW);
        float a = acos(clamp(dot(n, g), -1.0, 1.0));
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), g));
        vec2 q = vec2(dot(n, side), dot(n, cross(g, side)));
        vec2 dir = q / max(length(q), 1e-4);
        float px = fwidth(a) + 0.012;
        float hole = uPupil / sqrt(dir.x * dir.x / (uSlit * uSlit) + dir.y * dir.y + 1e-6);
        float iris = smoothstep(uWide + px, uWide - px, a);
        float pupil = smoothstep(hole + px, hole - px, a);
        float k = clamp((a - hole) / max(uWide - hole, 1e-3), 0.0, 1.0);
        float turn = atan(q.y, q.x + 1e-7);
        vec3 ring = mix(uIris * 1.5, uIris * 0.55, k) * (0.82 + 0.18 * sin(turn * 40.0 + sin(turn * 13.0) * 2.0));
        // Light gathers at the lower edge.
        ring *= 0.65 + 0.9 * smoothstep(0.3, -0.8, dir.y) * k;
        vec3 color = mix(uWhite, uIris * 0.12, iris);
        color = mix(color, ring, iris * smoothstep(1.0, 0.86, a / uWide));
        color = mix(color, vec3(0.008, 0.006, 0.01), pupil);
        color *= mix(0.62, 1.0, smoothstep(0.95, 0.25, n.y)) * (0.75 + 0.25 * smoothstep(0.0, 0.5, dot(n, vec3(0.0, 0.0, 1.0))));
        vec3 light = uMoonColor * max(dot(N, uMoonDir) * 0.5 + 0.5, 0.0) * mix(0.45, 1.0, moonShadow(vW, N)) * 1.1 + ambientLight(N) * 1.7 + helpingLight(N, V) + sparkLight(vW, N) + lampLight(vW, N) * 0.7;
        color *= max(light * adapted(light), vec3(0.32));
        vec3 R = reflect(-V, N);
        color += mirrored(R) * (0.02 + 0.35 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0));
        // Two catch lights that stay where the player sees them.
        vec3 right = unit(cross(V, vec3(0.0, 1.0, 0.0)));
        vec2 s = vec2(dot(N, right), dot(N, cross(right, V)));
        float big = smoothstep(0.2, 0.13, length(s - vec2(-0.2, 0.32)));
        float small = smoothstep(0.1, 0.06, length(s - vec2(0.2, -0.24)));
        color += vec3(1.0, 1.0, 1.05) * (big * 1.25 + small * 0.4) * (0.35 + 0.65 * iris);
        gl_FragColor = vec4(atmosphere(color, vW, N), 1.0);
      }`,
  });
  return { material, uniforms };
}
