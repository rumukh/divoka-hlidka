import * as THREE from 'three';

import { GLSL_NOISE, GLSL_SHARED, shared } from '../globals';

/** The sky by day, at dusk and in bad weather: colours, sun, clouds and the hills behind everything. */

export interface DayLook {
  zenith: THREE.ColorRepresentation;
  middle: THREE.ColorRepresentation;
  horizon: THREE.ColorRepresentation;
  /** Light around the sun, and how large the sun is (0 = hidden). */
  sun: THREE.ColorRepresentation;
  sunSize: number;
  /** Clouds: lit side, shaded side, and how much of the sky they cover, 0 to 1. */
  cloud: THREE.ColorRepresentation;
  shade: THREE.ColorRepresentation;
  clouds: number;
  /** Thin high clouds, 0 to 1. */
  veil: number;
  /** Rows of hills behind each other: the nearest and the farthest colour, how high they reach (0.1 = 6 degrees), 0 to 1 = hills with trees to rocky peaks. */
  near: THREE.ColorRepresentation;
  far: THREE.ColorRepresentation;
  hills: number;
  rocky: number;
  /** Stars come out, 0 to 1. */
  stars: number;
}

/** A clear autumn morning. */
export const MORNING: DayLook = {
  zenith: '#3f8fe0',
  middle: '#86c4f5',
  horizon: '#ffe6bd',
  sun: '#fff0c4',
  sunSize: 0.045,
  cloud: '#fffaf0',
  shade: '#a9bfe2',
  clouds: 0.42,
  veil: 0.35,
  near: '#8a9a78',
  far: '#a9c0d8',
  hills: 0.1,
  rocky: 0,
  stars: 0,
};

const COLORS = ['zenith', 'middle', 'horizon', 'sun', 'cloud', 'shade', 'near', 'far'] as const;
const NUMBERS = ['sunSize', 'clouds', 'veil', 'hills', 'rocky', 'stars'] as const;
const name = (key: string): string => `u${key[0]?.toUpperCase()}${key.slice(1)}`;

export class DaySky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly uniforms: Record<string, THREE.IUniform>;
  private readonly color = new THREE.Color();

  constructor(look: DayLook = MORNING) {
    this.uniforms = {
      ...shared(),
      ...Object.fromEntries(COLORS.map((key) => [name(key), { value: new THREE.Color(look[key]) }])),
      ...Object.fromEntries(NUMBERS.map((key) => [name(key), { value: look[key] }])),
    };
    const material = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      side: THREE.BackSide,
      depthWrite: false,
      depthTest: false,
      vertexShader: /* glsl */ `
        varying vec3 vDir;
        void main() {
          vDir = position;
          vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
          gl_Position = p.xyww;
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vDir;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        uniform vec3 uZenith, uMiddle, uHorizon, uSun, uCloud, uShade, uNear, uFar;
        uniform float uSunSize, uClouds, uVeil, uHills, uRocky, uStars;

        float puffs(vec2 p) {
          vec2 drift = vec2(uTime * 0.0016, uTime * 0.0007);
          float a = texture2D(uNoise, p * 0.09 + drift).r;
          float b = texture2D(uNoise, p * 0.27 + drift * 1.7 + 0.3).r;
          float c = texture2D(uNoise, p * 0.8 - drift).g;
          return a * 0.6 + b * 0.27 + c * 0.13;
        }

        /** Outline of a row of hills at the angle a (0 to 1 around the horizon). */
        float ridge(float a, float k) {
          float soft = texture2D(uNoise, vec2(a * (2.0 + k), 0.17 + k * 0.31)).r;
          float fine = texture2D(uNoise, vec2(a * (9.0 + 3.0 * k), 0.61 + k * 0.13)).r;
          float peaks = abs(fract(a * (7.0 + k * 2.0) + soft * 0.8) - 0.5) * 2.0;
          float sharp = pow(peaks, 1.3) * 0.75 + (fine - 0.5) * 0.35;
          float trees = (texture2D(uNoise, vec2(a * (34.0 + 9.0 * k), k * 0.29)).g - 0.5) * 0.09;
          return mix(soft * 0.8 + fine * 0.2 + trees, sharp * 0.8 + soft * 0.35, uRocky);
        }

        void main() {
          vec3 d = normalize(vDir);
          float up = d.y;
          float toSun = max(dot(d, uMoonDir), 0.0);
          vec3 col = mix(uHorizon, uMiddle, smoothstep(0.0, 0.24, up));
          col = mix(col, uZenith, smoothstep(0.16, 0.8, up));
          // The horizon is warmer on the side of the sun.
          col = mix(col, uSun, (1.0 - smoothstep(0.0, 0.5, up)) * pow(toSun, 3.0) * 0.45);

          if (uStars > 0.01) {
            vec2 g = d.xz / (0.35 + abs(up)) * 46.0;
            vec2 id = floor(g);
            vec3 r = hash33(vec3(id, 5.0));
            float star = step(r.x, 0.16) * smoothstep(0.16, 0.0, length(fract(g) - 0.5 - (r.yz - 0.5) * 0.6)) * (0.4 + 1.6 * pow(r.y, 4.0));
            col += vec3(0.85, 0.9, 1.1) * star * (0.75 + 0.25 * sin(uTime * (1.5 + r.z * 3.0) + r.y * 40.0)) * uStars * smoothstep(0.04, 0.3, up);
          }

          float r = acos(min(dot(d, uMoonDir), 1.0));
          float disc = uSunSize > 0.0 ? 1.0 - smoothstep(uSunSize * 0.92, uSunSize, r) : 0.0;
          vec3 glow = uSun * (0.5 * pow(toSun, 24.0) + 0.2 * pow(toSun, 5.0) + 0.8 * exp(-max(r - uSunSize, 0.0) * 22.0)) * min(1.0, uSunSize * 40.0);

          // High thin clouds, combed by the wind.
          if (uVeil > 0.01 && up > 0.0) {
            vec2 p = d.xz / (up + 0.22);
            float thin = texture2D(uNoise, vec2(p.x * 0.35 + p.y * 0.12, p.y * 0.08) + uTime * 0.0009).r * 0.65 + texture2D(uNoise, vec2(p.x * 1.4, p.y * 0.3)).g * 0.35;
            col = mix(col, uCloud, smoothstep(0.48, 0.86, thin) * uVeil * smoothstep(0.02, 0.3, up) * 0.75);
          }
          // Heaps of cloud, lit from the side of the sun.
          vec3 sky = col + glow;
          if (uClouds > 0.01 && up > 0.0) {
            vec2 p = d.xz / (up + 0.16) * 1.15;
            float edge = 0.76 - 0.44 * uClouds;
            float dense = puffs(p);
            float there = smoothstep(edge, edge + 0.1, dense) * smoothstep(0.015, 0.12, up);
            vec2 side = normalize(uMoonDir.xz + 1e-4) * 0.32;
            float lit = clamp(0.62 + (dense - puffs(p + side)) * 3.4 - max(dense - edge - 0.12, 0.0) * 1.1, 0.0, 1.0);
            vec3 cloud = mix(uShade, uCloud, lit) + uSun * pow(toSun, 9.0) * 0.55 * (1.0 - 0.5 * there);
            cloud = mix(cloud, uHorizon, (1.0 - smoothstep(0.02, 0.2, up)) * 0.5);
            sky = mix(sky, cloud, there * 0.96);
            disc *= 1.0 - there;
          }
          col = sky + uSun * disc * 7.0;

          // Hills, the farther the paler.
          if (uHills > 0.001 && up < uHills * 1.6) {
            float a = atan(d.x, -d.z) / 6.2831853;
            for (int i = 2; i >= 0; i--) {
              float k = float(i);
              float high = uHills * (0.12 + 0.36 * k + (0.55 + 0.2 * k) * ridge(a, k));
              float in_ = smoothstep(0.0025, -0.0025, up - high);
              vec3 tone = mix(uNear, uFar, k * 0.5);
              // Snow on the peaks, haze at their feet.
              float cap = uRocky * smoothstep(0.35, 0.9, up / max(high, 1e-3) + (texture2D(uNoise, vec2(a * 40.0, up * 9.0)).g - 0.5) * 0.6);
              float side = texture2D(uNoise, vec2(a * (24.0 + 8.0 * k), up * 3.0 + k)).r;
              tone = mix(tone, uCloud * mix(0.72, 1.0, smoothstep(0.4, 0.6, side)), cap * 0.85);
              tone = mix(tone, mix(uHazeLow, uHorizon, 0.4), (1.0 - smoothstep(0.0, max(high, 1e-3), up)) * 0.55 + 0.1 * k);
              tone += uSun * pow(toSun, 6.0) * 0.18;
              col = mix(col, tone, in_);
            }
          }
          col = mix(col, uHazeLow, smoothstep(0.012, -0.06, up));
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
  }

  /** Moves towards another look; `k` = 1 sets it at once. */
  look(look: DayLook, k = 1): void {
    for (const key of COLORS) (this.uniforms[name(key)] as { value: THREE.Color }).value.lerp(this.color.set(look[key]), k);
    for (const key of NUMBERS) {
      const uniform = this.uniforms[name(key)] as { value: number };
      uniform.value += (look[key] - uniform.value) * k;
    }
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
