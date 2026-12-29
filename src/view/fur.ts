import * as THREE from 'three';

import type { FurLook } from '../game/looks';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/**
 * Real fur: the skin is drawn many times, a little larger each time, and only the hairs are left of every layer. The
 * vertex colours of a model say where the belly is (red), where dark marks are (green) and how long the hair is (blue). Models
 * that are `painted` bring their own colour for every place, and the length of the hair in the fourth channel. A skin on
 * bones keeps its hair where it grows; an attribute `comb` says for every place which way the hair lies there.
 */

const FUR_VERTEX = /* glsl */ `
#ifdef PAINTED
attribute vec4 color;
varying vec3 vPaint;
#else
attribute vec3 color;
#endif
#ifdef COMBED
attribute vec3 comb;
#endif
uniform float uTime, uShells, uLength, uWorn, uHat;
uniform vec3 uComb, uBend;
#include <skinning_pars_vertex>
varying vec3 vBase, vN, vLocalN, vW, vMask;
varying float vH;
${GLSL_NOISE}
void main() {
  float h = uShells > 1.5 ? float(gl_InstanceID) / (uShells - 1.0) : 0.0;
  vec3 n = normalize(normal);
  // Tufts: neighbouring hairs lean the same way and differ in length.
  vec3 tuft = vec3(noise3(position * 8.0), noise3(position * 8.0 + 31.7), noise3(position * 8.0 + 67.3)) - 0.5;
  #ifdef PAINTED
    float hairy = color.a;
    vPaint = color.rgb;
  #else
    float hairy = color.b;
  #endif
  float len = uLength * hairy * (0.86 + 0.5 * noise3(position * 5.0 + 11.0));
  // Clothes press the hair flat: around the neck and on the chest it is short under them.
  float pressed = uWorn * smoothstep(-0.02, -0.16, position.y) * smoothstep(0.05, 0.22, position.z) * smoothstep(0.92, 0.7, position.z);
  len *= 1.0 - 0.72 * pressed;
  len *= 1.0 - uHat * smoothstep(0.34, 0.43, position.y);
  #ifdef COMBED
    vec3 lie = comb + tuft * 1.5;
  #else
    vec3 lie = uComb + tuft * 1.5;
  #endif
  lie -= n * dot(lie, n);
  vec3 dir = normalize(n + lie * (0.25 + 1.15 * h));
  vec3 p = position + dir * len * h;
  vec3 turned = n;
  #ifdef USE_SKINNING
    mat4 bones = bindMatrixInverse * (getBoneMatrix(skinIndex.x) * skinWeight.x + getBoneMatrix(skinIndex.y) * skinWeight.y + getBoneMatrix(skinIndex.z) * skinWeight.z + getBoneMatrix(skinIndex.w) * skinWeight.w) * bindMatrix;
    p = (bones * vec4(p, 1.0)).xyz;
    turned = mat3(bones) * n;
  #endif
  vec4 w = modelMatrix * vec4(p, 1.0);
  float gust = sin(uTime * 8.0 + position.x * 9.0 + position.y * 7.0 - position.z * 6.0) * 0.16 + sin(uTime * 13.0 + position.z * 15.0) * 0.08;
  w.xyz += (uBend + vec3(gust * 0.4, gust * 0.5, 0.0)) * h * h * len * 0.75;
  vBase = position;
  vLocalN = n;
  vN = normalize(mat3(modelMatrix) * turned);
  vW = w.xyz;
  vMask = vec3(0.0, 0.0, hairy);
  #ifndef PAINTED
    vMask = color;
  #endif
  vH = h;
  gl_Position = projectionMatrix * (viewMatrix * w);
}`;

/** For every fur: the hair nearest to a place of the skin. */
export const GLSL_HAIR = /* glsl */ `
// The hairs stand on two interleaved lattices, turned against the axes and jittered, so that
// no rows show. x = distance to the nearest hair, yzw = its random numbers.
const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
vec4 hair(vec3 q, vec3 n) {
  vec3 ia = floor(q), ib = floor(q + 0.5);
  vec3 ra = hash33(ia), rb = hash33(ib + 157.0);
  vec3 a = q - ia - 0.5 - (ra - 0.5) * 0.8;
  vec3 b = q - ib - (rb - 0.5) * 0.8;
  a -= n * dot(a, n);
  b -= n * dot(b, n);
  float da = dot(a, a), db = dot(b, b);
  return da < db ? vec4(sqrt(da), ra) : vec4(sqrt(db), rb);
}
`;

const FUR_FRAGMENT = /* glsl */ `
varying vec3 vBase, vN, vLocalN, vW, vMask;
#ifdef PAINTED
varying vec3 vPaint;
#endif
varying float vH;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
uniform vec3 uFur, uBelly, uDark, uTint, uSheen;
uniform float uDensity, uShells, uGhost, uShine, uSleek, uMarks, uCrescent;
#ifdef PAINTED
uniform float uLength;
#endif

${GLSL_HAIR}
void main() {
  if (vMask.b < 0.03 && vH > 0.001) discard;
  // Size of a pixel on the skin, measured across the view so that slanted fur stays crisp.
  vec3 dx = dFdx(vBase), dy = dFdy(vBase);
  float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy);
  float wide = 0.5 * (xx + yy + sqrt((xx - yy) * (xx - yy) + 4.0 * xy * xy));
  float pixel = sqrt(max(xx * yy - xy * xy, 0.0) / max(wide, 1e-12)) * uDensity;
  float far = smoothstep(0.45, 1.6, pixel) * 0.85;
  // Smooth hair lies close: the dark undercoat must not show as dots between its shining tips.
  float calm = max(far, uSleek);
  #ifdef PAINTED
    // Stubble has no gaps either: hair on a nose or an eyelid is hardly longer than it is thick.
    calm = max(calm, smoothstep(2.4, 0.6, vMask.b * uLength * uDensity));
  #endif

  vec4 near = hair(TURN * vBase * uDensity * 0.8, normalize(TURN * normalize(vLocalN)));
  float reach = 0.55 + 0.45 * near.y;
  float body = 1.0 - vH / reach;
  float radius = 0.62 * pow(max(body, 0.0), 0.75);
  float alpha = vH < 0.001 ? 1.0 : mix(clamp((radius - near.x) / max(pixel * 0.55, 0.12) + 0.5, 0.0, 1.0) * step(0.0, body), smoothstep(1.0, 0.1, vH) * 0.8, far);
  if (alpha < 0.12) discard;

  float patches = noise3(vBase * 7.0);
  vec3 color = mix(uFur, uBelly, smoothstep(0.12, 0.7, vMask.r + (patches - 0.5) * 0.22));
  color = mix(color, uDark, clamp(vMask.g * 1.1, 0.0, 1.0));
  #ifdef PAINTED
    color = vPaint * (0.92 + 0.16 * patches);
  #endif
  if (uMarks > 1.5) {
    // Spots: small rings and dots.
    vec3 b = abs(vLocalN);
    vec2 q = b.x > max(b.y, b.z) ? vBase.yz : b.y > b.z ? vBase.xz : vBase.xy;
    float cell = texture2D(uNoise, q * 0.72).b;
    color = mix(color, uDark, 0.9 * smoothstep(0.5, 0.38, cell) * (1.0 - 0.6 * smoothstep(0.22, 0.1, cell)));
  } else if (uMarks > 0.5) {
    // Stripes across the body; they get thinner towards the belly.
    float wave = sin(vBase.z * 25.0 + abs(vBase.x) * 7.0 + noise3(vBase * vec3(7.0, 5.0, 7.0)) * 5.0);
    color = mix(color, uDark, 0.92 * smoothstep(0.2, 0.55, wave - 0.95 * vMask.r));
  }
  float moon = 0.0;
  if (uCrescent > 0.5 && vBase.z > 0.42) {
    vec2 q = vBase.xy - vec2(-0.008, 0.352);
    moon = smoothstep(0.01, -0.01, max(length(q) - 0.1, 0.086 - length(q - vec2(0.05, 0.022))));
    color = mix(color, uDark * 0.32, moon);
  }
  // Every hair has its own shade; light tips over a darker undercoat.
  color *= mix(0.8 + 0.4 * near.z, 0.9 + 0.2 * noise3(vBase * vec3(16.0, 16.0, 5.0)), calm);
  color = mix(color * color * 0.7, color * 1.12, mix(smoothstep(0.0, 0.7, vH + 0.16), 0.86, calm));

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = uMoonDir;
  float occlusion = mix(mix(0.5, 1.0, pow(vH, 0.6)), 0.9, calm);
  float wrap = max(dot(N, L) * 0.6 + 0.4, 0.0);
  float shadow = 1.0;
  #ifdef SHADED
    shadow = moonShadow(vW, N);
  #endif
  vec3 light = uMoonColor * wrap * wrap * 1.15 * shadow + ambientLight(N) * 2.0;
  // A soft light from behind the camera keeps the hero readable against the moon.
  light += vec3(1.02, 0.92, 1.06) * (0.34 + 0.95 * pow(max(dot(N, normalize(V * 0.55 + vec3(0.0, 0.95, 0.0))), 0.0), 1.4)) * uTint;
  light += sparkLight(vW, N) * 1.25 + lampLight(vW, N) * 0.8;
  vec3 lit = color * light * occlusion;
  // Moonlight caught in the tips of the hair.
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  float back = smoothstep(-0.35, 0.9, dot(-V, L));
  lit += (uMoonColor * 0.42 * shadow + color * 0.75 + uAmbientTop * 0.5) * rim * (0.35 + 1.1 * back * shadow) * mix(smoothstep(0.1, 1.0, vH), 0.7, far);
  vec3 T = normalize(N + vec3(0.0, -0.25, 0.0) + (near.yzw - 0.5) * 0.3);
  float sine = sqrt(max(1.0 - pow(dot(T, normalize(L + V)), 2.0), 0.0));
  lit += uMoonColor * shadow * color * pow(sine, 26.0) * 0.28 * mix(vH, 0.5, uSleek) * uShine;
  lit += uSheen * (0.3 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 1.6) * (0.4 + 0.6 * vH) + 0.02 + moon * 0.3);
  gl_FragColor = vec4(atmosphere(lit, vW, N) * uGhost, alpha);
}`;

const MARKS = { stripes: 1, spots: 2 } as const;

export interface FurOptions {
  look: FurLook;
  /** Layers. */
  shells: number;
  /** Length of the hair in units, before the model shortens it. */
  length?: number;
  /** Hairs for each unit: coarse for small figures, fine for portraits. */
  density?: number;
  /** Strength of the highlight, and how smooth the hair lies (0 to 1). */
  shine?: number;
  sleek?: number;
  /** A shining mark on the forehead, 0 or 1. */
  crescent?: number;
  /** Clothes around the neck, and how flat a hat presses the hair on top of the head. */
  worn?: number;
  hat?: number;
  painted?: boolean;
  /** Which way the hair lies: everywhere the same, or as the attribute `comb` says. */
  comb?: THREE.Vector3 | 'each';
  /** Trees and houses throw their shadow on it. */
  shaded?: boolean;
}

export function furMaterial(options: FurOptions) {
  const { look } = options;
  const uniforms = {
    ...shared(),
    uFur: { value: new THREE.Color(look.base) },
    uBelly: { value: new THREE.Color(look.belly) },
    uDark: { value: new THREE.Color(look.dark) },
    uTint: { value: new THREE.Vector3(1, 1, 1) },
    uSheen: { value: new THREE.Color(look.sheen ?? 0) },
    uShine: { value: options.shine ?? 1 },
    uSleek: { value: options.sleek ?? 0 },
    uMarks: { value: look.marks ? MARKS[look.marks] : 0 },
    uCrescent: { value: options.crescent ?? 0 },
    uShells: { value: options.shells },
    uLength: { value: options.length ?? 0.125 },
    uDensity: { value: options.density ?? 64 },
    uComb: { value: options.comb instanceof THREE.Vector3 ? options.comb : new THREE.Vector3(0, -0.32, -0.85) },
    uBend: { value: new THREE.Vector3() },
    uGhost: { value: 1 },
    uWorn: { value: options.worn ?? 0 },
    uHat: { value: options.hat ?? 0 },
  };
  const material = new THREE.ShaderMaterial({
    defines: { ...(options.painted ? { PAINTED: 1 } : {}), ...(options.comb === 'each' ? { COMBED: 1 } : {}), ...(options.shaded ? { SHADED: 1 } : {}) },
    uniforms,
    vertexShader: FUR_VERTEX,
    fragmentShader: FUR_FRAGMENT,
    alphaToCoverage: true,
  });
  return { material, uniforms };
}

/** The layers of one part of a body. `instanceCount` can change while it is drawn. */
export function shellGeometry(geometry: THREE.BufferGeometry, shells: number): THREE.InstancedBufferGeometry {
  const shell = new THREE.InstancedBufferGeometry();
  shell.index = geometry.index;
  for (const name of ['position', 'normal', 'color']) shell.setAttribute(name, geometry.getAttribute(name));
  for (const name of ['skinIndex', 'skinWeight', 'comb']) if (geometry.hasAttribute(name)) shell.setAttribute(name, geometry.getAttribute(name));
  shell.instanceCount = shells;
  return shell;
}
