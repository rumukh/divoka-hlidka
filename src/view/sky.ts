import * as THREE from 'three';

import { GLSL_NOISE, GLSL_SHARED, shared } from './globals';

/** The night sky: gradient, stars, Milky Way, aurora, thin clouds and the great moon. */

export interface SkyLook {
  zenith: THREE.ColorRepresentation;
  middle: THREE.ColorRepresentation;
  horizon: THREE.ColorRepresentation;
  /** Colour of the Milky Way and of the aurora. */
  milky: THREE.ColorRepresentation;
  auroraA: THREE.ColorRepresentation;
  auroraB: THREE.ColorRepresentation;
  aurora: number;
  stars: number;
  clouds: number;
  /** Angular radius of the moon in radians. */
  moonSize: number;
}

export const NIGHT_SKY: SkyLook = {
  zenith: '#070a26',
  middle: '#141d5c',
  horizon: '#33479c',
  milky: '#8f7bff',
  auroraA: '#2bffb0',
  auroraB: '#a04dff',
  aurora: 0.5,
  stars: 1,
  clouds: 0.55,
  moonSize: 0.105,
};

export class Sky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  constructor(moonTexture: THREE.Texture | null = null) {
    this.uniforms = {
      ...shared(),
      uZenith: { value: new THREE.Color() },
      uMiddle: { value: new THREE.Color() },
      uHorizon: { value: new THREE.Color() },
      uMilky: { value: new THREE.Color() },
      uAuroraA: { value: new THREE.Color() },
      uAuroraB: { value: new THREE.Color() },
      uAurora: { value: 0 },
      uStars: { value: 1 },
      uClouds: { value: 0.5 },
      uMoonSize: { value: 0.1 },
      uMoonPhase: { value: 1 },
      uMoonGlow: { value: 1 },
      uMoonMap: { value: moonTexture },
      uHasMoonMap: { value: moonTexture ? 1 : 0 },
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
        uniform vec3 uZenith, uMiddle, uHorizon, uMilky, uAuroraA, uAuroraB;
        uniform float uAurora, uStars, uClouds, uMoonSize, uMoonPhase, uMoonGlow, uHasMoonMap;
        uniform sampler2D uMoonMap;

        // Stars on the faces of a cube: one candidate for each cell.
        vec3 starLayer(vec3 d, float scale, float amount, float size) {
          vec3 a = abs(d);
          float m = max(a.x, max(a.y, a.z));
          vec2 uv; float face;
          if (m == a.x) { uv = d.zy / a.x; face = d.x > 0.0 ? 1.0 : 2.0; }
          else if (m == a.y) { uv = d.xz / a.y; face = d.y > 0.0 ? 3.0 : 4.0; }
          else { uv = d.xy / a.z; face = d.z > 0.0 ? 5.0 : 6.0; }
          vec2 g = uv * scale + face * 71.0;
          vec2 id = floor(g);
          vec2 f = fract(g) - 0.5;
          vec3 r = hash33(vec3(id, face));
          if (r.x > amount) return vec3(0.0);
          vec2 o = (r.yz - 0.5) * 0.7;
          float dist = length(f - o);
          float bright = pow(hash12(id + 3.7), 4.0) * 1.7 + 0.18;
          float twinkle = 0.72 + 0.28 * sin(uTime * (1.4 + r.y * 3.0) + r.z * 40.0);
          float s = smoothstep(size, 0.0, dist);
          float cross = bright > 1.1 ? smoothstep(0.42, 0.0, abs(f.x - o.x)) * smoothstep(0.035, 0.0, abs(f.y - o.y)) + smoothstep(0.42, 0.0, abs(f.y - o.y)) * smoothstep(0.035, 0.0, abs(f.x - o.x)) : 0.0;
          vec3 tint = mix(vec3(0.72, 0.82, 1.25), vec3(1.25, 0.95, 0.75), r.z * r.z);
          return tint * (s * s * 1.8 + cross * 0.16) * bright * twinkle;
        }

        void main() {
          vec3 d = normalize(vDir);
          float up = d.y;
          vec3 col = mix(uHorizon, uMiddle, smoothstep(-0.02, 0.28, up));
          col = mix(col, uZenith, smoothstep(0.2, 0.85, up));
          col = mix(col, uHazeLow * 1.1, smoothstep(0.05, -0.12, up));

          float toMoon = max(dot(d, uMoonDir), 0.0);

          // Milky Way: a band across the sky with dust lanes.
          vec3 axis = normalize(vec3(0.62, 0.38, 0.55));
          float band = dot(d, axis);
          float n1 = fbm3(d * 3.2 + 4.0);
          float n2 = fbm3(d * 8.5 + 11.0);
          float milky = exp(-pow((band + (n1 - 0.5) * 0.26) * 4.4, 2.0));
          float dust = smoothstep(0.36, 0.66, n2) * milky;
          vec3 milkyColor = mix(uMilky, vec3(0.75, 0.85, 1.15), smoothstep(0.4, 0.95, milky));
          float clearSky = smoothstep(-0.02, 0.22, up) * (1.0 - 0.8 * pow(toMoon, 8.0));
          col += milkyColor * milky * (0.05 + 0.2 * (1.0 - dust)) * clearSky * uStars * 0.62;

          // Stars.
          float amount = 0.22 + 0.5 * milky;
          vec3 stars = starLayer(d, 34.0, amount * 0.7, 0.085) * 1.5;
          stars += starLayer(d.yzx, 70.0, amount, 0.13) * 0.62;
          stars += starLayer(d.zxy, 130.0, amount * 1.2, 0.2) * 0.3;
          col += stars * clearSky * uStars;

          // Aurora: curtains far behind the hills.
          if (uAurora > 0.01) {
            float a = atan(d.x, -d.z);
            float flow = texture2D(uNoise, vec2(a * 0.32 + uTime * 0.004, uTime * 0.011)).r;
            float curtain = 0.0;
            for (int i = 0; i < 2; i++) {
              float k = float(i);
              float base = 0.12 + 0.1 * k + 0.17 * (texture2D(uNoise, vec2(a * (0.21 + 0.07 * k) - uTime * 0.0035, 0.13 + k * 0.37)).r - 0.5) * 2.0;
              float h = up - base;
              float rays = 0.45 + 0.55 * texture2D(uNoise, vec2(a * 2.7 + k * 0.4 + flow * 0.4, uTime * 0.017 + k)).g;
              curtain += smoothstep(0.0, 0.025, h) * exp(-h * (6.5 - k)) * rays * (0.35 + 0.65 * flow);
            }
            vec3 aurora = mix(uAuroraA, uAuroraB, smoothstep(0.1, 0.5, up));
            col += aurora * curtain * uAurora * 0.5 * (1.0 - 0.7 * pow(toMoon, 4.0));
          }

          // The moon: a textured disc with a phase, inside a wide halo.
          vec3 right = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0)));
          vec3 top = cross(right, uMoonDir);
          vec2 m = vec2(dot(d, right), dot(d, top)) / sin(uMoonSize);
          float r = length(m);
          float disc = (1.0 - smoothstep(0.982, 1.0, r)) * step(0.0, dot(d, uMoonDir));
          vec3 halo = uHazeMoon * uMoonGlow * (0.75 * exp(-max(r - 1.0, 0.0) * 1.15) + 0.5 * exp(-max(r - 1.0, 0.0) * 0.28)) * smoothstep(0.0, 0.4, dot(d, uMoonDir));
          col += halo * mix(0.35, 1.0, uMoonPhase);
          if (disc > 0.0) {
            col = mix(col, uMiddle * 0.8, disc);
            vec3 nrm = vec3(m, sqrt(max(1.0 - r * r, 0.0)));
            float tone;
            if (uHasMoonMap > 0.5) {
              vec4 map = texture2D(uMoonMap, m * 0.497 + 0.5);
              tone = dot(map.rgb, vec3(0.333));
            } else {
              float maria = smoothstep(0.42, 0.62, fbm3(nrm * 2.1 + 3.0));
              float pits = smoothstep(0.25, 0.05, texture2D(uNoise, m * 0.32).b) * 0.35;
              tone = 0.86 - 0.34 * maria - pits * 0.4 + 0.1 * noise3(nrm * 14.0);
            }
            // Light comes from the right and swings to the front as the moon grows.
            float angle = mix(2.75, 0.0, uMoonPhase);
            vec3 sun = vec3(sin(angle), 0.12, cos(angle));
            float lit = smoothstep(-0.06, 0.22, dot(nrm, normalize(sun)));
            float limb = 0.72 + 0.28 * nrm.z;
            vec3 light = mix(vec3(0.7, 0.78, 1.05), vec3(1.28, 1.16, 0.9), smoothstep(0.35, 0.9, tone));
            vec3 surface = light * (0.25 + tone * 1.05) * limb * 2.0 * lit;
            vec3 dark = vec3(0.07, 0.09, 0.2) * (0.5 + tone);
            col = mix(col, surface + dark, disc);
          }

          // Thin clouds lit by the moon.
          if (uClouds > 0.01 && up > 0.0) {
            vec2 cp = d.xz / (up + 0.18) * 0.34;
            float wind = uTime * 0.0035;
            float c1 = texture2D(uNoise, cp * 0.55 + vec2(wind, wind * 0.4)).r;
            float c2 = texture2D(uNoise, cp * 1.7 - vec2(wind * 1.6, 0.0)).g;
            float density = smoothstep(0.47, 0.86, c1 * 0.72 + c2 * 0.36) * uClouds;
            density *= smoothstep(0.0, 0.16, up) * smoothstep(0.95, 0.35, up);
            float silver = pow(toMoon, 7.0);
            vec3 cloud = mix(uMiddle * 1.05, uHorizon * 1.2, 0.5) + uHazeMoon * (0.15 + 2.6 * silver);
            col = mix(col, cloud, density * (0.72 - 0.4 * disc));
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.look(NIGHT_SKY);
  }

  look(look: SkyLook): void {
    const u = this.uniforms;
    u.uZenith.value.set(look.zenith);
    u.uMiddle.value.set(look.middle);
    u.uHorizon.value.set(look.horizon);
    u.uMilky.value.set(look.milky);
    u.uAuroraA.value.set(look.auroraA);
    u.uAuroraB.value.set(look.auroraB);
    u.uAurora.value = look.aurora;
    u.uStars.value = look.stars;
    u.uClouds.value = look.clouds;
    u.uMoonSize.value = look.moonSize;
  }

  /** 0 = thin crescent, 1 = full moon. */
  set phase(value: number) {
    this.uniforms.uMoonPhase.value = value;
  }

  get phase(): number {
    return this.uniforms.uMoonPhase.value;
  }

  setMoonMap(texture: THREE.Texture): void {
    this.uniforms.uMoonMap.value = texture;
    this.uniforms.uHasMoonMap.value = 1;
  }
}
