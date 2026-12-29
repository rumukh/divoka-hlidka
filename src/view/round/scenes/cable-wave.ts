import * as THREE from 'three';

import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../../globals';

/** A wall of snow that rolls down a slope: as wide as one likes, always breaking, lit like everything else. */

const ROWS = 18;

/** Where the front is on the ground (`at` from -1 at its left end to 1 at its right end), and how high the wall is there, 0 to 1. */
export type Front = (at: number, out: THREE.Vector3) => number;

export class SnowWave {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly base: THREE.BufferAttribute;
  private readonly ahead: THREE.BufferAttribute;
  private readonly places: THREE.Vector4[];
  private readonly uniforms;
  private readonly v = new THREE.Vector3();

  /** `count`: in how many columns the front is divided. */
  constructor(count: number, tall: number) {
    this.places = Array.from({ length: count }, () => new THREE.Vector4());
    const position = new Float32Array(count * ROWS * 3);
    const index: number[] = [];
    for (let i = 0; i < count; i++) for (let j = 0; j < ROWS; j++) {
      position[(i * ROWS + j) * 3 + 1] = j / (ROWS - 1);
      if (i < count - 1 && j < ROWS - 1) {
        const a = i * ROWS + j;
        index.push(a, a + ROWS, a + 1, a + 1, a + ROWS, a + ROWS + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    this.base = new THREE.BufferAttribute(new Float32Array(count * ROWS * 4), 4);
    this.ahead = new THREE.BufferAttribute(new Float32Array(count * ROWS * 3), 3);
    for (const one of [this.base, this.ahead]) one.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aBase', this.base);
    g.setAttribute('aAhead', this.ahead);
    g.setIndex(index);
    this.uniforms = { ...shared(), uTall: { value: tall }, uRun: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'wave',
      uniforms: this.uniforms,
      transparent: true,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aBase; attribute vec3 aAhead; varying vec3 vW, vN; varying vec2 vT; varying float vDeep;
        uniform float uTall, uRun;
        ${GLSL_SHARED}
        // Lumps come over the top and roll down to its foot.
        float lumps(float x, float t) {
          return (textureLod(uNoise, vec2(x * 0.021, t * 0.24 + uRun * 0.2), 0.0).r - 0.5) * 3.6 + (textureLod(uNoise, vec2(x * 0.062 + 0.3, t * 0.7 + uRun * 0.42), 0.0).g - 0.5) * 1.5;
        }
        vec3 form(float x, float t, float high) {
          float tall = uTall * high * (0.6 + 0.8 * textureLod(uNoise, vec2(x * 0.0083, uRun * 0.03), 0.0).g), n = lumps(x, t) * min(1.0, high * 2.0);
          return vec3(x, tall * (1.0 - pow(max(1.0 - t, 0.0), 1.7)) + n * t * 0.7, 2.4 * sin(t * 2.7) * high - 6.0 * t * t * t + n * (1.0 - 0.35 * t));
        }
        void main() {
          float x = aAhead.z, t = position.y, high = aBase.w;
          vec3 p = form(x, t, high);
          vec3 a = form(x + 0.7, t, high) - form(x - 0.7, t, high), b = form(x, t + 0.05, high) - form(x, t - 0.05, high), n = normalize(cross(a, b));
          vec3 ahead = vec3(aAhead.x, 0.0, aAhead.y), right = vec3(-aAhead.y, 0.0, aAhead.x);
          vN = right * n.x + vec3(0.0, n.y, 0.0) + ahead * n.z;
          vW = aBase.xyz + vec3(0.0, p.y, 0.0) + ahead * p.z;
          vT = vec2(x, t);
          vDeep = lumps(x, t);
          gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; varying vec2 vT; varying float vDeep;
        uniform float uRun;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        void main() {
          vec2 at = vec2(vT.x * 0.11, vT.y * 1.1 + uRun * 0.62);
          float here = texture2D(uNoise, at).r, a = smoothstep(1.0, 0.72, vT.y + (here - 0.5) * 0.5);
          if (a < 0.02) discard;
          vec2 slope = vec2(texture2D(uNoise, at + vec2(0.012, 0.0)).r, texture2D(uNoise, at + vec2(0.0, 0.012)).r) - here;
          vec2 close = at * 6.0;
          float grain = texture2D(uNoise, close).g;
          vec2 rough = vec2(texture2D(uNoise, close + vec2(0.02, 0.0)).g, texture2D(uNoise, close + vec2(0.0, 0.02)).g) - grain;
          vec3 N = normalize(normalize(vN) - vec3(slope.x, slope.y, slope.x) * 4.5 - vec3(rough.x, rough.y, -rough.x) * 1.1);
          float sun = clamp(dot(N, uMoonDir) * 0.8 + 0.2, 0.0, 1.0) * moonShadow(vW, N);
          float ao = (0.45 + 0.55 * smoothstep(-1.5, 1.2, vDeep)) * (0.55 + 0.45 * smoothstep(0.0, 0.4, vT.y));
          vec3 c = vec3(0.9, 0.95, 1.05) * (uMoonColor * sun * 1.1 + ambientLight(N) * vec3(1.0, 1.1, 1.3)) * ao * (0.86 + 0.28 * grain);
          gl_FragColor = vec4(atmosphere(c, vW, N), a);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
    this.mesh.renderOrder = 36;
  }

  /** `run`: how far it has rolled. */
  update(run: number, front: Front): void {
    const { base, ahead, places, v } = this;
    const last = places.length - 1;
    this.uniforms.uRun.value = run * 0.1;
    places.forEach((place, i) => {
      const high = front((i / last) * 2 - 1, v);
      place.set(v.x, v.y, v.z, high);
    });
    let long = 0;
    places.forEach(({ x, y, z, w }, i) => {
      const [a, b] = [places[Math.max(0, i - 2)] as THREE.Vector4, places[Math.min(last, i + 2)] as THREE.Vector4];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const d = Math.max(1e-4, Math.hypot(dx, dz));
      const before = places[Math.max(0, i - 1)] as THREE.Vector4;
      long += Math.hypot(x - before.x, z - before.z);
      for (let j = 0; j < ROWS; j++) {
        base.setXYZW(i * ROWS + j, x, y, z, w);
        // It looks away from its own line, to the left of it as seen from its right end.
        ahead.setXYZ(i * ROWS + j, dz / d, -dx / d, long);
      }
    });
    base.needsUpdate = ahead.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
