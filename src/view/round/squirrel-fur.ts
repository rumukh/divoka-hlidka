import * as THREE from 'three';

import type { FurLook } from '../../game/looks';
import { GLSL_HAIR } from '../fur';
import { gearMaterial } from '../gear';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { GLSL_BEND, type Rig } from './squirrel-rig';

/**
 * The fur of the postwoman: layers of hair as in fur.ts, on a skin that is bent by joints, combed everywhere the way hair
 * really lies, and lit by the sun as well as by the moon. Vertex colours: light belly, dark marking, length of the hair,
 * shade. The attribute `comb` holds the way the hair lies and how much of its length the clothes leave.
 */

/** Strength of the sun or moon, of the sky, of the soft light from the camera, and of the light at the edges. */
const NIGHT = new THREE.Vector4(1.15, 1.9, 0.85, 0.9);
const DAY = new THREE.Vector4(1.42, 1.55, 0.34, 0.48);
export const LEVELS = { value: NIGHT.clone() };

/** 0 = moonlight, 1 = sunlight. Moonlight is blue and the sky behind it dark. */
export function daylight(): number {
  const key = G.uMoonColor.value;
  const sky = G.uAmbientTop.value;
  const warm = THREE.MathUtils.smoothstep(key.r / Math.max(0.01, key.b), 0.62, 0.95);
  const bright = THREE.MathUtils.smoothstep(sky.r + sky.g + sky.b, 0.7, 1.2);
  return Math.max(warm * THREE.MathUtils.smoothstep(key.r + key.g, 0.7, 1.4), bright);
}

const FINISHES = ['skin', 'cloth', 'gold', 'mouth', 'tooth', 'claw', 'metal', 'glass', 'crystal', 'petal', 'wood'] as const;

/** Once for every picture: fur, paws and clothes answer to the light that is on now. */
export function tuneLight(): void {
  const day = daylight();
  LEVELS.value.lerpVectors(NIGHT, DAY, day);
  const key = G.uMoonColor.value;
  const sky = G.uAmbientTop.value;
  const full = Math.max(key.r, key.g, key.b) * 1.2 + Math.max(sky.r, sky.g, sky.b) * 0.9;
  for (const name of FINISHES) {
    const { uFill, uTint } = gearMaterial(name, GEAR).uniforms as { uFill: THREE.IUniform<number>; uTint: THREE.IUniform<THREE.Color> };
    uFill.value = THREE.MathUtils.lerp(1.7, 0.45, day);
    uTint.value.setScalar(THREE.MathUtils.lerp(1, 1 / (1 + 0.6 * Math.max(0, full - 0.9)), day));
  }
}

/** The clothes of the postwoman have materials of their own. */
export const GEAR = 'post';

/** Like normalize, but a direction without a length stays a number. */
export const GLSL_UNIT = /* glsl */ `
vec3 unit(vec3 v) { return v * inversesqrt(max(dot(v, v), 1e-12)); }
`;

/** Sunlight that trees and houses let through, asked a little way towards the sun: nobody stands in her own shadow. */
export const GLSL_SUN = /* glsl */ `
float sunAt(vec3 w) {
  if (uShadowOn < 0.5) return 1.0;
  vec3 c = (uShadowMatrix * vec4(w + uMoonDir * 1.3, 1.0)).xyz * 0.5 + 0.5;
  if (max(abs(c.x - 0.5), abs(c.y - 0.5)) > 0.46 || c.z > 1.0) return 1.0;
  float lit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec2 o = vec2(i < 2 ? -1.0 : 1.0, i == 0 || i == 2 ? -1.0 : 1.0) * 1.6 * uShadowTexel;
    lit += step(c.z - 0.0009, textureLod(uShadowMap, c.xy + o, 0.0).r);
  }
  return lit * 0.25;
}
`;

const VERTEX = /* glsl */ `
attribute vec4 color;
#ifdef PAINTED
const vec4 comb = vec4(0.0, -0.25, 0.0, 1.0);
varying vec3 vPaint;
#else
attribute vec4 comb;
#endif
#ifdef RESTED
attribute vec3 rest;
#else
#define rest position
#endif
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_UNIT}
${GLSL_SUN}
#ifdef BENT
${GLSL_BEND}
#endif
uniform float uShells, uLength;
uniform vec3 uBend;
#ifdef BENT
uniform vec4 uLips;
/** The hair makes room for the open mouth: 0 inside of it, 1 a little way off. */
float room(vec3 at) {
  float k = min(1.0, abs(at.x) / max(uLips.y, 1e-4));
  float down = uLips.x - at.y;
  float off = max(max(0.007 - down, down - uLips.z * pow(1.0 - pow(k, 2.3), 0.7)), abs(at.x) - uLips.y);
  return at.z < uLips.w ? 1.0 : smoothstep(0.0, 0.024, off);
}
#endif
varying vec3 vBase, vLocalN, vN, vW, vMask, vHair, vLie;
varying float vH, vShade, vSun;
void main() {
  float h = uShells > 1.5 ? float(gl_InstanceID) / (uShells - 1.0) : 0.0;
  vec3 n = unit(normal);
  // Tufts: neighbouring hairs lean the same way and differ in length.
  vec3 tuft = vec3(noise3(rest * 11.0), noise3(rest * 11.0 + 31.7), noise3(rest * 11.0 + 67.3)) - 0.5;
  #ifdef PAINTED
    float hairy = color.a;
  #else
    float hairy = color.b;
  #endif
  #ifdef BENT
    hairy *= room(position);
  #endif
  float len = uLength * hairy * comb.w * (0.8 + 0.55 * noise3(rest * 7.0 + 11.0));
  vec3 lie = comb.xyz + tuft * 0.95;
  lie -= n * dot(lie, n);
  vec3 dir = unit(n + lie * (0.35 + 1.2 * h));
  vec3 p = position + dir * len * h;
  vec3 along = dir;
  #ifdef BENT
    vec3 q = position;
    bend(q, along);
    bend(p, n);
  #endif
  vec4 w = modelMatrix * vec4(p, 1.0);
  float gust = sin(uTime * 8.0 + rest.x * 9.0 + rest.y * 7.0 - rest.z * 6.0) * 0.16 + sin(uTime * 13.0 + rest.z * 15.0) * 0.08;
  w.xyz += (uBend + vec3(gust * 0.4, gust * 0.5, 0.0)) * h * h * len * 0.8;
  vBase = rest;
  vLie = comb.xyz;
  #ifdef RESTED
    vLocalN = vec3(0.0, 0.0, 1.0);
  #else
    vLocalN = unit(normal);
  #endif
  vN = mat3(modelMatrix) * n;
  vHair = mat3(modelMatrix) * along;
  vW = w.xyz;
  #ifdef PAINTED
    vMask = vec3(0.0, 0.0, hairy);
    vPaint = color.rgb;
    vShade = 1.0;
  #else
    vMask = vec3(color.rg, hairy);
    vShade = color.a;
  #endif
  vSun = sunAt(w.xyz);
  vH = h;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vBase, vLocalN, vN, vW, vMask, vHair, vLie;
varying float vH, vShade, vSun;
#ifdef PAINTED
varying vec3 vPaint;
#endif
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
${GLSL_HAIR}
${GLSL_UNIT}
uniform vec3 uFur, uBelly, uDark, uSheen;
uniform vec4 uLevels;
uniform float uDensity, uSleek, uMarks, uThrough, uFeather;

/** Noise drawn out along the hair: locks and single strands. */
float strands(vec3 p, vec3 lie, float size) {
  vec3 q = p / size, d = lie * 1.5;
  float n = noise3(q) + noise3(q + d) + noise3(q - d);
  return clamp((n / 3.0 - 0.5) * 1.9 + 0.5, 0.0, 1.0);
}

void main() {
  if (vMask.b < 0.03 && vH > 0.001) discard;
  // Size of a pixel on the skin, measured across the view so that slanted fur stays crisp.
  vec3 dx = dFdx(vBase), dy = dFdy(vBase);
  float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy);
  float wide = 0.5 * (xx + yy + sqrt((xx - yy) * (xx - yy) + 4.0 * xy * xy));
  float pixel = sqrt(max(xx * yy - xy * xy, 0.0) / max(wide, 1e-12)) * uDensity;
  float far = smoothstep(0.45, 1.7, pixel) * 0.85;
  // Smooth hair lies close: the undercoat must not show as dots between the tips.
  float calm = max(far, uSleek);

  // Skin without hair looks like the outside of the fur, not like its roots.
  #ifdef BALD
    float high = 0.75;
  #else
    float high = max(vH, 0.75 - 0.75 * smoothstep(0.03, 0.14, vMask.b));
  #endif
  vec4 near = hair(TURN * vBase * uDensity * 0.8, unit(TURN * vLocalN));
  // The barbs of a feather run outwards and back from the rib of the tail.
  float side = abs(vBase.x), barbed = uFeather * smoothstep(-0.27, -0.36, vBase.z);
  float barb = 0.5 + 0.5 * cos(6.2832 * ((-vBase.z - side * 1.15) * 27.0 + 0.9 * noise3(vBase * 11.0)));
  float reach = (0.52 + 0.48 * near.y) * (1.0 - 0.26 * barbed * (1.0 - barb) * smoothstep(0.06, 0.2, side));
  float body = 1.0 - vH / reach;
  float radius = 0.56 * pow(max(body, 0.0), 0.8);
  float alpha = vH < 0.001 ? 1.0 : mix(clamp((radius - near.x) / max(pixel * 0.55, 0.12) + 0.5, 0.0, 1.0) * step(0.0, body), smoothstep(1.0, 0.1, vH) * 0.8, far);
  if (alpha < 0.12) discard;

  // Where two colours meet, their hairs mingle.
  float patches = noise3(vBase * 9.0);
  float mingle = (near.w - 0.5) * 0.3 * (1.0 - far);
  #ifdef RESTED
    // The stretched skin has one even colour.
    vec3 color = mix(uFur, uBelly, vMask.r);
  #else
    vec3 color = mix(uFur, uBelly, smoothstep(0.1, 0.8, vMask.r + (patches - 0.5) * 0.2 + mingle * step(0.02, vMask.r)));
  #endif
  color = mix(color, uDark, clamp(vMask.g * (1.0 + mingle), 0.0, 1.0));
  #ifdef PAINTED
    // Between two colours the values can slip below zero at the edge of a triangle.
    color = max(vPaint, vec3(0.0)) * (0.94 + 0.12 * patches);
  #endif
  if (uMarks > 1.5) {
    // Spots: small rings and dots.
    vec3 b = abs(vLocalN);
    vec2 q = b.x > max(b.y, b.z) ? vBase.yz : b.y > b.z ? vBase.xz : vBase.xy;
    float cell = texture2D(uNoise, q * 0.95).b;
    color = mix(color, uDark, 0.85 * smoothstep(0.5, 0.38, cell) * (1.0 - 0.6 * smoothstep(0.22, 0.1, cell)) * (1.0 - 0.8 * vMask.r));
  } else if (uMarks > 0.5) {
    // Stripes across the back; they get thinner towards the belly.
    float wave = sin(vBase.y * 34.0 - vBase.z * 22.0 + abs(vBase.x) * 9.0 + noise3(vBase * vec3(8.0, 6.0, 8.0)) * 5.0);
    color = mix(color, uDark, 0.88 * smoothstep(0.2, 0.6, wave - 1.1 * vMask.r));
  }
  // Every hair has its own shade; light tips over a darker undercoat.
  #ifdef RESTED
    float lock = 0.5;
  #else
    float lock = strands(vBase, vLie, 0.03);
  #endif
  float fine = strands(vBase, vLie, 0.0085);
  color *= mix(0.9 + 0.2 * near.z, 1.0, far) * (0.84 + 0.32 * lock) * mix(0.8 + 0.4 * fine, 1.0, smoothstep(0.3, 0.9, far));
  color *= mix(1.0, 0.84 + 0.24 * barb, barbed * smoothstep(0.015, 0.05, side));
  vec3 root = pow(max(color, vec3(0.0)), vec3(1.3)) * 0.66;
  color = mix(root, color * 1.1, mix(smoothstep(0.0, 0.75, high + 0.14), 0.88, calm));

  vec3 N = unit(vN);
  vec3 V = unit(cameraPosition - vW);
  vec3 L = uMoonDir;
  float facing = dot(N, L);
  float deep = mix(mix(0.55, 1.0, pow(max(high, 0.0), 0.6)), 0.93, calm);
  float wrap = max(facing * 0.6 + 0.4, 0.0);
  float sun = vSun * mix(0.35, 1.0, vShade);
  vec3 light = uMoonColor * wrap * wrap * uLevels.x * sun + ambientLight(N) * uLevels.y * vShade;
  // A soft light from behind the camera keeps her readable against the light.
  light += vec3(1.02, 0.92, 1.06) * (0.34 + 0.95 * pow(max(dot(N, unit(V * 0.55 + vec3(0.0, 0.95, 0.0))), 0.0), 1.4)) * uLevels.z * mix(0.5, 1.0, vShade);
  light += (sparkLight(vW, N) * 1.1 + lampLight(vW, N) * 0.8) * mix(0.6, 1.0, vShade);
  // However bright the sun is, light fur keeps its drawing.
  light /= 1.0 + 0.55 * max(max(light.r, max(light.g, light.b)) - 0.75, 0.0);
  vec3 lit = color * light * deep;

  // Against the light every tip glows.
  float edge = clamp(1.0 - dot(N, V), 0.0, 1.0);
  float rim = edge * edge * edge;
  float back = smoothstep(-0.35, 0.9, dot(-V, L));
  vec3 glow = uMoonColor * (0.3 + 0.7 * color) * sun * (0.12 + 1.15 * back) + color * 0.6 * light + uAmbientTop * 0.4;
  lit += glow * rim * uLevels.w * mix(smoothstep(0.1, 1.0, high), 0.7, far);
  // Shine along the hair.
  vec3 T = unit(unit(vHair) + (near.yzw - 0.5) * 0.35);
  vec3 H = unit(L + V);
  float sine = sqrt(max(1.0 - pow(dot(T, H), 2.0), 0.0));
  lit += uMoonColor * sun * (0.12 + color) * pow(sine, 22.0) * 0.2 * max(facing + 0.35, 0.0) * mix(vH, 0.6, calm);
  // Thin fur with light behind it.
  float through = max(-facing, 0.0) * 0.55 + pow(max(dot(-V, L), 0.0), 3.0) * 0.8;
  lit += mix(color, vec3(1.0, 0.6, 0.42), 0.3) * color * uMoonColor * through * uThrough * vSun;
  lit += uSheen * (0.3 * pow(edge, 1.6) * (0.4 + 0.6 * vH) + 0.02);
  gl_FragColor = vec4(atmosphere(lit, vW, N), alpha);
}`;

const MARKS = { stripes: 1, spots: 2 } as const;

export interface CoatOptions {
  look: FurLook;
  shells: number;
  /** Longest hair in units, and hairs for each unit. */
  length: number;
  density: number;
  /** How close the hair lies, 0 to 1. */
  sleek: number;
  /** Bends the skin; without it the part stays as it is. */
  rig?: Rig;
  /** The places change all the time; an attribute `rest` says where the hair grows. */
  rested?: boolean;
  /** Light that comes through from behind. */
  through?: number;
  /** 1 = the tail is a feather. */
  feather?: number;
  /** Colours of its own, and the length of the hair in the fourth channel: felt and wool. */
  painted?: boolean;
}

export function coatMaterial(options: CoatOptions) {
  const { look, rig } = options;
  const uniforms = {
    ...shared(),
    uFur: { value: new THREE.Color(look.base) },
    uBelly: { value: new THREE.Color(look.belly) },
    uDark: { value: new THREE.Color(look.dark) },
    uSheen: { value: new THREE.Color(look.sheen ?? 0) },
    uMarks: { value: look.marks ? MARKS[look.marks] : 0 },
    uLevels: LEVELS,
    uShells: { value: options.shells },
    uLength: { value: options.length },
    uDensity: { value: options.density },
    uSleek: { value: options.sleek },
    uThrough: { value: options.through ?? 0 },
    uFeather: { value: options.feather ?? 0 },
    uBend: { value: new THREE.Vector3() },
    ...(rig ? { uTurns: { value: rig.turns }, uHomes: { value: rig.homes } } : {}),
    /** Height of her upper lip, half width and depth of the open mouth, and how far in front it is. */
    uLips: { value: new THREE.Vector4() },
  };
  const material = new THREE.ShaderMaterial({
    defines: { ...(rig ? { BENT: 1 } : {}), ...(options.rested ? { RESTED: 1 } : {}), ...(options.length === 0 ? { BALD: 1 } : {}), ...(options.painted ? { PAINTED: 1 } : {}) },
    uniforms,
    vertexShader: VERTEX,
    fragmentShader: FRAGMENT,
    alphaToCoverage: true,
  });
  return { material, uniforms };
}
export type Coat = ReturnType<typeof coatMaterial>;

/** The layers over a skin. The attributes are shared, the number of layers is not. */
export function layered(geometry: THREE.BufferGeometry, shells: number): THREE.InstancedBufferGeometry {
  const layers = new THREE.InstancedBufferGeometry();
  layers.index = geometry.index;
  for (const [name, attribute] of Object.entries(geometry.attributes)) layers.setAttribute(name, attribute);
  layers.instanceCount = shells;
  return layers;
}

const WOOL_LAYERS = 10;
const NOBODY: FurLook = { base: '#ffffff', belly: '#ffffff', dark: '#000000', ear: '#ffffff', iris: '#ffffff' };
let wool: Coat | null = null;
const woolly = new WeakMap<THREE.BufferGeometry, THREE.InstancedBufferGeometry>();

/** Felt, wool and fleece: painted things with short hair. Shared by everybody. */
export function woolMesh(geometry: THREE.BufferGeometry): THREE.Mesh {
  wool ??= coatMaterial({ look: NOBODY, shells: WOOL_LAYERS, length: 0.06, density: 210, sleek: 0.45, painted: true });
  let layers = woolly.get(geometry);
  if (!layers) woolly.set(geometry, (layers = layered(geometry, WOOL_LAYERS)));
  return new THREE.Mesh(layers, wool.material);
}