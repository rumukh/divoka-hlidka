import * as THREE from 'three';

import { type Finish, FINISHES } from './finishes';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';

const matte = FINISHES.cloth as Finish;

/**
 * The shader of small painted things: clothes, noses, claws, lanterns, mosquitoes, props without
 * tiling textures. The colour comes from the vertex colours (occlusion included); the material name
 * decides how the surface answers to light.
 */

const cache = new Map<string, THREE.ShaderMaterial>();

const GEAR_LIGHT = /* glsl */ `
struct Finish { float gloss, shine, mirror, glow, through, rim, metal; };
vec3 gearLight(vec3 color, vec3 p, vec3 N, Finish f) {
  vec3 V = normalize(cameraPosition - p);
  vec3 L = uMoonDir;
  float wrap = max(dot(N, L) * 0.7 + 0.3, 0.0);
  vec3 light = uMoonColor * wrap * wrap * 1.2 + ambientLight(N) * 1.8 + sparkLight(p, N) + lampLight(p, N) * 0.8;
  light += vec3(0.3, 0.29, 0.44) * (0.35 + 0.65 * max(dot(N, V), 0.0)) * uFill;
  float under = 0.5 - 0.5 * N.y;
  light += vec3(1.25, 0.72, 0.3) * under * under * uUnder;
  vec3 lit = color * light * (1.0 - 0.55 * f.metal);
  vec3 H = normalize(L + V);
  vec3 tint = mix(vec3(1.0), color * 1.6, f.metal);
  lit += tint * uMoonColor * pow(max(dot(N, H), 0.0), f.gloss) * f.shine;
  vec3 H2 = normalize(normalize(uSparkPos - p) + V);
  float near = 1.0 / (1.0 + 0.32 * dot(uSparkPos - p, uSparkPos - p));
  lit += tint * uSparkColor * uSparkPower * pow(max(dot(N, H2), 0.0), f.gloss) * f.shine * near;
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 R = reflect(-V, N);
  lit += tint * hazeColor(R) * f.mirror * (0.35 + 1.6 * fresnel);
  // Helmets and armour of the bosses mirror a bright sky and a warm horizon, so that brass looks like brass.
  lit += tint * color * f.mirror * f.metal * uPolish * (vec3(1.0, 0.96, 0.9) * smoothstep(0.15, 0.85, R.y) + vec3(1.0, 0.72, 0.42) * 0.55 * smoothstep(0.42, 0.0, abs(R.y + 0.12)));
  lit += (uMoonColor * 0.5 + uAmbientTop) * fresnel * f.rim;
  float through = pow(max(dot(-V, L), 0.0), 2.0) + max(dot(-N, L), 0.0) * 0.6;
  lit += color * color * uMoonColor * through * f.through * 1.6;
  lit += color * f.glow;
  return lit;
}`;

/** Shared material for a finish; `variant` creates an independent copy (own `uFlash` and so on). */
export function gearMaterial(name: string, variant = ''): THREE.ShaderMaterial {
  const key = `${name}|${variant}`;
  const found = cache.get(key);
  if (found) return found;
  const f = FINISHES[name] ?? matte;
  const material = new THREE.ShaderMaterial({
    name,
    defines: name === 'eye' ? { INSECT_EYE: 1 } : {},
    side: ['cloth', 'petal', 'glass'].includes(name) ? THREE.DoubleSide : THREE.FrontSide,
    uniforms: {
      ...shared(),
      uFinishA: { value: new THREE.Vector4(f.gloss, f.shine, f.mirror, f.glow) },
      uFinishB: { value: new THREE.Vector3(f.through, f.rim, f.metal) },
      uFill: { value: variant === 'actor' ? 3.7 : variant === 'boss' ? 3.2 : 1.7 },
      uUnder: { value: variant === 'actor' ? 1.15 : variant === 'boss' ? 0.5 : 0 },
      uPolish: { value: variant === 'boss' ? 0.6 : 0 },
      // Dark clothes of the actors get lighter: they have to be read against the night.
      // The gold of the bosses keeps its deep colour, or it turns into cream.
      uLift: { value: variant === 'boss' && name === 'gold' ? 1.25 : variant === 'actor' || variant === 'boss' ? (name === 'metal' && variant === 'boss' ? 0.92 : 0.76) : 1 },
      // Haze takes less of the actors than of the landscape.
      uClear: { value: variant === 'boss' ? 0.8 : variant === 'actor' ? 0.55 : 0 },
      uFlash: { value: 0 },
      uTint: { value: new THREE.Color(1, 1, 1) },
    },
    vertexShader: /* glsl */ `
      attribute vec3 color;
      varying vec3 vW, vN, vC;
      varying vec2 vT;
      void main() {
        vec4 p = vec4(position, 1.0);
        vec3 n = normal;
        vC = color;
        vT = uv;
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
          n = mat3(instanceMatrix) * n;
        #endif
        #ifdef USE_INSTANCING_COLOR
          vC *= instanceColor.rgb;
        #endif
        vec4 w = modelMatrix * p;
        vW = w.xyz;
        vN = mat3(modelMatrix) * n;
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vC;
      varying vec2 vT;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      uniform vec4 uFinishA; uniform vec3 uFinishB; uniform float uFill, uUnder, uPolish, uFlash, uLift, uClear; uniform vec3 uTint;
      ${GEAR_LIGHT}
      void main() {
        vec3 N = normalize(vN);
        if (!gl_FrontFacing) N = -N;
        Finish f = Finish(uFinishA.x, uFinishA.y, uFinishA.z, uFinishA.w, uFinishB.x, uFinishB.y, uFinishB.z);
        vec3 color = pow(max(vC, vec3(1e-4)), vec3(uLift)) * uTint;
        #ifdef INSECT_EYE
          // u = angle from the gaze, v = size of the pupil (see tools/blender/bugs.py).
          // glTF stores V from the top, hence 1 - v.
          float a = vT.x * 3.14159, pupil = (1.0 - vT.y) * 3.14159, soft = fwidth(a) + 0.01;
          float iris = 1.0 - smoothstep(pupil + 0.42 - soft, pupil + 0.42 + soft, a);
          float k = clamp((a - pupil) / 0.42, 0.0, 1.0);
          color = mix(vec3(1.0, 0.92, 0.8), mix(vC * 1.25, vC * 0.35, k * k), iris);
          color = mix(color, vec3(0.012, 0.004, 0.012), 1.0 - smoothstep(pupil - soft, pupil + soft, a));
        #endif
        vec3 lit = gearLight(color, vW, N, f);
        lit = mix(lit, vec3(1.6), uFlash);
        gl_FragColor = vec4(mix(atmosphere(lit, vW, N), lit, uClear), 1.0);
      }`,
  });
  cache.set(key, material);
  return material;
}
