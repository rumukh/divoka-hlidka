import * as THREE from 'three';

/** Lamps that light the surroundings at the same time. */
export const LAMP_COUNT = 8;

/**
 * Values shared by every shader of the game. Materials hold references to these objects, so one
 * assignment here changes the whole picture.
 */
export const G = {
  uTime: { value: 0 },
  /** Direction TOWARDS the moon. */
  uMoonDir: { value: new THREE.Vector3(0.25, 0.42, -0.87).normalize() },
  uMoonColor: { value: new THREE.Color(0.62, 0.74, 1.15) },
  uAmbientTop: { value: new THREE.Color(0.16, 0.2, 0.5) },
  uAmbientBottom: { value: new THREE.Color(0.05, 0.04, 0.12) },
  /** Haze: base colour near the horizon, colour above it, glow around the moon. */
  uHazeLow: { value: new THREE.Color(0.05, 0.08, 0.24) },
  uHazeHigh: { value: new THREE.Color(0.02, 0.03, 0.12) },
  uHazeMoon: { value: new THREE.Color(0.24, 0.32, 0.62) },
  /** x: density of the even haze, y: density of the ground mist, z: mist height, w: falloff. */
  uHaze: { value: new THREE.Vector4(0.004, 0.02, 0, 0.12) },
  /** Sonar wave: centre and radius; strength in uEchoPower. */
  uEcho: { value: new THREE.Vector4(0, 0, 0, -1) },
  uEchoPower: { value: 0 },
  uEchoColor: { value: new THREE.Color(0.35, 0.95, 1.0) },
  /** xyz direction, w strength. */
  uWind: { value: new THREE.Vector4(0.8, 0, 0.35, 1) },
  /** The warm light of Jiskra, who flies next to the hero. */
  uSparkPos: { value: new THREE.Vector3() },
  uSparkColor: { value: new THREE.Color(1.0, 0.72, 0.32) },
  uSparkPower: { value: 1 },
  uHeroPos: { value: new THREE.Vector3() },
  /** 0 = ordinary world, 1 = "netopýří čas" (slow motion while thinking). */
  uFocus: { value: 0 },
  uNoise: { value: null as THREE.Texture | null },
  /** Nearest lamps: position and reach, colour. */
  uLampPos: { value: Array.from({ length: LAMP_COUNT }, () => new THREE.Vector4(0, -9999, 0, 1)) },
  uLampColor: { value: Array.from({ length: LAMP_COUNT }, () => new THREE.Color(0, 0, 0)) },
  /** Shadow of the moon. */
  uShadowMap: { value: null as THREE.Texture | null },
  uShadowMatrix: { value: new THREE.Matrix4() },
  uShadowOn: { value: 0 },
  uShadowTexel: { value: 1 / 2048 },
  /** How much snow lies on everything, and how wet it is; only for the scenes in which it can be. */
  uSnow: { value: 1 },
  uWet: { value: 1 },
};

export type Uniforms = Record<string, THREE.IUniform>;

/** All shared uniforms, to be spread into a ShaderMaterial. */
export function shared(): Uniforms {
  return G as unknown as Uniforms;
}

export const GLSL_SHARED = /* glsl */ `
uniform float uTime;
uniform vec3 uMoonDir;
uniform vec3 uMoonColor;
uniform vec3 uAmbientTop;
uniform vec3 uAmbientBottom;
uniform vec3 uHazeLow;
uniform vec3 uHazeHigh;
uniform vec3 uHazeMoon;
uniform vec4 uHaze;
uniform vec4 uEcho;
uniform float uEchoPower;
uniform vec3 uEchoColor;
uniform vec4 uWind;
uniform vec3 uSparkPos;
uniform vec3 uSparkColor;
uniform float uSparkPower;
uniform vec3 uHeroPos;
uniform float uFocus;
uniform sampler2D uNoise;
uniform vec4 uLampPos[${LAMP_COUNT}];
uniform vec3 uLampColor[${LAMP_COUNT}];
uniform sampler2D uShadowMap;
uniform mat4 uShadowMatrix;
uniform float uShadowOn;
uniform float uShadowTexel;
`;

/** Haze only; also usable in vertex shaders. */
export const GLSL_HAZE = /* glsl */ `
vec3 hazeColor(vec3 dir) {
  float up = smoothstep(-0.1, 0.55, dir.y);
  float toMoon = max(dot(dir, uMoonDir), 0.0);
  return mix(uHazeLow, uHazeHigh, up) + uHazeMoon * (0.55 * pow(toMoon, 5.0) + 0.45 * pow(toMoon, 24.0));
}

float hazeAmount(vec3 from, vec3 dir, float dist) {
  float k = uHaze.w;
  float y = dir.y * k;
  float slab = abs(y * dist) > 1e-3 ? (1.0 - exp(min(-dist * y, 30.0))) / y : dist;
  float mist = uHaze.y * exp(-max(from.y - uHaze.z, -20.0) * k) * slab;
  return 1.0 - exp(-uHaze.x * dist - max(mist, 0.0));
}
`;

export const GLSL_ATMOSPHERE = /* glsl */ `
${GLSL_HAZE}
vec3 echoLight(vec3 p, vec3 n) {
  if (uEchoPower <= 0.001) return vec3(0.0);
  float d = distance(p, uEcho.xyz);
  if (d > uEcho.w) return vec3(0.0);
  float behind = uEcho.w - d;
  float front = smoothstep(0.0, 0.25, behind) * exp(-behind * 0.9);
  float trail = exp(-behind * 0.055);
  float rings = smoothstep(0.86, 0.98, abs(fract(d * 0.42) * 2.0 - 1.0));
  vec3 g = abs(fract(p * 0.5) - 0.5);
  vec3 w = 1.0 - abs(n);
  float grid = max(max(smoothstep(0.465, 0.5, g.x) * w.x, smoothstep(0.465, 0.5, g.y) * w.y), smoothstep(0.465, 0.5, g.z) * w.z);
  return uEchoColor * uEchoPower * (front * 2.6 + trail * (0.5 * rings + 0.3 * grid + 0.05));
}

/** Haze, echo and focus for a lit colour at a world position. */
vec3 atmosphere(vec3 color, vec3 p, vec3 n) {
  vec3 ray = p - cameraPosition;
  float dist = length(ray);
  vec3 dir = ray / max(dist, 1e-4);
  color = mix(color, hazeColor(dir), hazeAmount(cameraPosition, dir, dist));
  return color + echoLight(p, n) * (0.35 + 0.65 * exp(-dist * 0.012));
}

/** Soft light of the little firefly. */
vec3 sparkLight(vec3 p, vec3 n) {
  vec3 l = uSparkPos - p;
  float d2 = dot(l, l);
  float wrap = max(dot(n, l) / sqrt(d2 + 1e-3) * 0.7 + 0.3, 0.0);
  return uSparkColor * uSparkPower * wrap / (1.0 + 0.32 * d2);
}

vec3 ambientLight(vec3 n) {
  return mix(uAmbientBottom, uAmbientTop, n.y * 0.5 + 0.5);
}

/** Lanterns, windows and crystals nearby. */
vec3 lampLight(vec3 p, vec3 n) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMP_COUNT}; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d = length(l);
    float k = clamp(1.0 - d / uLampPos[i].w, 0.0, 1.0);
    float wrap = max(dot(n, l) / (d + 0.01) * 0.75 + 0.25, 0.0);
    sum += uLampColor[i] * (k * k * wrap * (1.9 + 3.2 / (1.0 + d * d * 0.1)));
  }
  return sum;
}

/** 1 = lit by the moon, 0 = in shadow. */
float moonShadow(vec3 p, vec3 n) {
  if (uShadowOn < 0.5) return 1.0;
  vec3 c = (uShadowMatrix * vec4(p + n * 0.35, 1.0)).xyz * 0.5 + 0.5;
  vec2 e = abs(c.xy - 0.5);
  float inside = 1.0 - smoothstep(0.42, 0.5, max(e.x, e.y));
  if (inside <= 0.0 || c.z > 1.0) return 1.0;
  float spin = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2831853;
  float lit = 0.0;
  for (int i = 0; i < 9; i++) {
    float r = sqrt((float(i) + 0.5) / 9.0) * 2.6;
    float a = float(i) * 2.39996323 + spin;
    lit += step(c.z - 0.0009, textureLod(uShadowMap, c.xy + vec2(cos(a), sin(a)) * r * uShadowTexel, 0.0).r);
  }
  return mix(1.0, lit / 9.0, inside);
}
`;

export const GLSL_NOISE = /* glsl */ `
float hash11(float p) { p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
float hash12(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float hash13(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
vec3 hash33(vec3 p) { p = fract(p * vec3(0.1031, 0.1030, 0.0973)); p += dot(p, p.yxz + 33.33); return fract((p.xxy + p.yxx) * p.zyx); }
float noise3(vec3 p) {
  vec3 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float v = 0.0, a = 0.5;
  for (int i = 0; i < 4; i++) { v += a * noise3(p); p = p * 2.03 + 17.1; a *= 0.5; }
  return v;
}
`;

/** Tileable noise: R soft fbm, G fine fbm, B cells (Worley), A white noise. */
export function makeNoiseTexture(size = 256): THREE.DataTexture {
  const data = new Uint8Array(size * size * 4);
  let seed = 1234567;
  const rand = (): number => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const lattice = (cells: number): Float32Array => {
    const out = new Float32Array(cells * cells);
    for (let i = 0; i < out.length; i++) out[i] = rand();
    return out;
  };
  const layers = [4, 8, 16, 32, 64, 128].map((cells) => ({ cells, values: lattice(cells) }));
  const value = (index: number, x: number, y: number): number => {
    const { cells, values } = layers[index] as { cells: number; values: Float32Array };
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    const sx = (fx - ix) ** 2 * (3 - 2 * (fx - ix));
    const sy = (fy - iy) ** 2 * (3 - 2 * (fy - iy));
    const at = (a: number, b: number): number => values[(b % cells) * cells + (a % cells)] as number;
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * sx;
    const bottom = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * sx;
    return top + (bottom - top) * sy;
  };
  const cells = 12;
  const points: [number, number][] = [];
  for (let i = 0; i < cells * cells; i++) points.push([rand(), rand()]);
  const worley = (x: number, y: number): number => {
    const fx = (x / size) * cells;
    const fy = (y / size) * cells;
    const ix = Math.floor(fx);
    const iy = Math.floor(fy);
    let best = 9;
    for (let b = -1; b <= 1; b++) {
      for (let a = -1; a <= 1; a++) {
        const cx = ix + a;
        const cy = iy + b;
        const p = points[((cy + cells) % cells) * cells + ((cx + cells) % cells)] as [number, number];
        best = Math.min(best, Math.hypot(cx + p[0] - fx, cy + p[1] - fy));
      }
    }
    return Math.min(1, best);
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const i = (y * size + x) * 4;
      const low = value(0, x, y) * 0.5 + value(1, x, y) * 0.26 + value(2, x, y) * 0.14 + value(3, x, y) * 0.1;
      const high = value(2, x, y) * 0.44 + value(3, x, y) * 0.3 + value(4, x, y) * 0.17 + value(5, x, y) * 0.09;
      data[i] = Math.min(255, Math.max(0, ((low - 0.5) * 1.7 + 0.5) * 255));
      data[i + 1] = Math.min(255, Math.max(0, ((high - 0.5) * 1.8 + 0.5) * 255));
      data[i + 2] = worley(x, y) * 255;
      data[i + 3] = rand() * 255;
    }
  }
  const texture = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}
