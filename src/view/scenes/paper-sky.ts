import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';

/**
 * The sky of the paper forest: sheets one behind the other, each with a hole that is smaller than the one before,
 * and in the last hole a lamp behind tissue paper, which is the moon. Stars are pricked with a pin. Along the
 * horizon lie rows of paper clouds.
 */
export interface PaperSkyLook {
  /** Colours of the sheets, from the one around the moon to the nearest. */
  tones: readonly [string, string, string, string, string, string];
  moon: string;
  /** Clouds along the horizon, from the farthest to the nearest. */
  clouds: readonly [string, string, string];
  /** Radius of the moon, distance between two sheets, how wavy their edges are. */
  moonSize?: number;
  step?: number;
  wave?: number;
  /** Rays like on the posters of a circus. */
  rays?: number;
  stars?: number;
  /** Height of the clouds; 0 = none. */
  high?: number;
}

const SHEETS = 6;

export class PaperSky {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = {
    ...shared(),
    uTones: { value: Array.from({ length: SHEETS }, () => new THREE.Color()) },
    uClouds: { value: Array.from({ length: 3 }, () => new THREE.Color()) },
    uDisc: { value: new THREE.Color() },
    /** Radius of the moon, step, waviness, rays. */
    uCut: { value: new THREE.Vector4(0.13, 0.1, 1, 0) },
    /** Stars, height of the clouds. */
    uMore: { value: new THREE.Vector2(1, 1) },
  };
  private readonly color = new THREE.Color();

  constructor() {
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
        ${GLSL_ATMOSPHERE}
        uniform vec3 uTones[${SHEETS}], uClouds[3], uDisc;
        uniform vec4 uCut;
        uniform vec2 uMore;

        /** Pin holes: one candidate for each cell on the faces of a cube. */
        float pins(vec3 d, float scale, float amount, float size) {
          vec3 a = abs(d);
          float m = max(a.x, max(a.y, a.z)), face;
          vec2 uv;
          if (m == a.x) { uv = d.zy / a.x; face = d.x > 0.0 ? 1.0 : 2.0; }
          else if (m == a.y) { uv = d.xz / a.y; face = d.y > 0.0 ? 3.0 : 4.0; }
          else { uv = d.xy / a.z; face = d.z > 0.0 ? 5.0 : 6.0; }
          vec2 g = uv * scale + face * 71.0, id = floor(g), f = fract(g) - 0.5;
          vec3 r = hash33(vec3(id, face));
          if (r.x > amount) return 0.0;
          float dist = length(f - (r.yz - 0.5) * 0.6), large = size * (0.5 + r.z);
          float twinkle = 0.75 + 0.25 * sin(uTime * (1.0 + r.y * 2.5) + r.z * 40.0);
          return (smoothstep(large, large * 0.7, dist) * 1.6 + 0.35 * exp(-dist * dist / (large * large * 5.0))) * twinkle;
        }

        void main() {
          vec3 d = normalize(vDir);
          vec3 right = normalize(cross(uMoonDir, vec3(0.0, 1.0, 0.0))), top = cross(right, uMoonDir);
          vec2 q = vec2(dot(d, right), dot(d, top));
          float away = acos(clamp(dot(d, uMoonDir), -1.0, 1.0));
          vec2 round_ = q / max(length(q), 1e-4);
          float turn = atan(round_.y, round_.x);
          float grain = texture2D(uNoise, d.xz / (abs(d.y) + 1.1) * 5.0).g, hair = texture2D(uNoise, vec2(q.x * 9.0 + q.y * 3.0, q.y * 2.0)).g;

          // The holes, from the smallest one to the largest.
          float hole[${SHEETS}];
          for (int i = 0; i < ${SHEETS}; i++) {
            float k = float(i);
            float slow = texture2D(uNoise, round_ * 0.19 + k * 0.31).r - 0.5, quick = texture2D(uNoise, round_ * 0.6 + k * 0.17).r - 0.5;
            float bumps = abs(sin(turn * (5.0 + k * 2.0) * 0.5 + k * 1.3));
            hole[i] = uCut.x * 1.5 + uCut.y * k * (1.0 + 0.16 * k) + uCut.z * (slow * 0.13 + quick * 0.05 + 0.045 * bumps) * (0.25 + 0.3 * k);
          }
          vec3 col = uDisc * (1.75 - away / uCut.x * 0.45);
          float lit = 1.0;
          // Around the moon the light falls through the last hole.
          col = mix(uDisc * uDisc * (0.5 + 0.5 * exp(-(away - uCut.x) * 22.0)), col, smoothstep(uCut.x, uCut.x - 0.004, away));
          if (away < uCut.x) {
            // A few craters of thinner and thicker paper.
            vec2 m = q / sin(uCut.x);
            float dent = smoothstep(0.24, 0.22, length(m - vec2(-0.32, 0.26))) + smoothstep(0.15, 0.13, length(m - vec2(0.36, -0.1))) + smoothstep(0.19, 0.17, length(m - vec2(-0.12, -0.5))) + smoothstep(0.1, 0.08, length(m - vec2(0.3, 0.46)));
            col *= 1.0 - 0.2 * dent;
          }
          for (int i = 0; i < ${SHEETS}; i++) {
            float off = away - hole[i];
            if (off < 0.0) {
              // Not covered by this sheet, but in its shadow.
              col *= 1.0 - 0.5 * exp(off * 17.0) * smoothstep(uCut.x * 0.9, uCut.x * 1.25, away);
              break;
            }
            float ray = step(0.5, fract(turn / 6.2831853 * 14.0 + float(i) * 0.5));
            col = uTones[i] * (1.0 + uCut.w * (ray - 0.5) * 0.5);
            // Light from the hole runs over its edge, and the edge itself is white.
            col *= 1.0 + 0.85 * exp(-off * 9.0);
            col += (uDisc * 0.3 + 0.12) * smoothstep(0.0062, 0.0, off) * (1.0 - 0.1 * float(i));
          }
          col *= 0.86 + 0.2 * grain + 0.1 * hair;
          float up = d.y;
          col += vec3(1.0, 0.94, 0.78) * uMore.x * smoothstep(0.02, 0.2, up) * smoothstep(hole[0], hole[1] + 0.05, away) * (pins(d, 17.0, 0.4, 0.07) + pins(d.yzx, 34.0, 0.42, 0.1) * 0.6);

          // The clouds.
          vec2 way = normalize(d.xz + 1e-5);
          float round2 = atan(d.x, -d.z);
          for (int i = 0; i < 3; i++) {
            float k = float(i);
            float n = float(23 + i * 8);
            float swell = texture2D(uNoise, way * (0.31 + 0.13 * k) + k * 0.37 + uTime * 0.0006 * (k + 1.0)).r - 0.5;
            float high = uMore.y * (0.17 - 0.052 * k + swell * (0.17 - 0.03 * k) + (0.026 - 0.005 * k) * abs(sin(round2 * n * 0.5 + swell * 6.0))) - 0.02;
            float under = high - up;
            if (under < 0.0) {
              col *= 1.0 - 0.42 * exp(under * 34.0) * step(0.001, uMore.y);
              continue;
            }
            col = uClouds[i] * (0.86 + 0.2 * grain) * (1.0 + 0.5 * exp(-under * 30.0));
            col += 0.17 * smoothstep(0.0042, 0.0, under);
          }
          // Down at the horizon everything melts into the light between the layers.
          col = mix(col, hazeColor(d), smoothstep(0.075, -0.015, up));
          // In a flight without the moon the lamp behind the sky is out.
          col *= mix(0.1, 1.0, smoothstep(0.02, 0.3, dot(uMoonColor, vec3(0.333))));
          gl_FragColor = vec4(col + echoLight(cameraPosition + d * 60.0, -d) * 0.12, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 20), material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1000;
    this.mesh.userData.own = true;
  }

  /** Changes towards a look; `k` = 1 sets it at once. */
  blend(look: PaperSkyLook, k: number): void {
    const u = this.uniforms;
    const to = (target: THREE.Color, value: string): void => void target.lerp(this.color.set(value), k);
    look.tones.forEach((tone, i) => to(u.uTones.value[i] as THREE.Color, tone));
    look.clouds.forEach((tone, i) => to(u.uClouds.value[i] as THREE.Color, tone));
    to(u.uDisc.value, look.moon);
    const { moonSize = 0.13, step = 0.1, wave = 1, rays = 0, stars = 1, high = 1 } = look;
    u.uCut.value.lerp(wanted.set(moonSize, step, wave, rays), k);
    u.uMore.value.lerp(more.set(stars, high), k);
  }
}
const wanted = new THREE.Vector4();
const more = new THREE.Vector2();
