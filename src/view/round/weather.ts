import * as THREE from 'three';

import { GLSL_HAZE, GLSL_SHARED, shared } from '../globals';

/** What falls or drifts through the air around the camera. It lives entirely in the vertex shader. */

export type WeatherKind = 'leaves' | 'snow' | 'rain' | 'pollen' | 'embers';

interface Kind {
  /** Particles at full quality, size of the box around the camera in which they are, and their size. */
  count: number;
  span: number;
  size: number;
  /** Units per second: down, and how far they are blown about. */
  fall: number;
  sway: number;
  colors: readonly string[];
  /** Shines instead of covering. */
  light: boolean;
}

const KINDS: Readonly<Record<WeatherKind, Kind>> = {
  leaves: { count: 170, span: 46, size: 0.2, fall: 1.5, sway: 1.5, colors: ['#e8a33a', '#d9622b', '#b8402a', '#f2c14e', '#c98a2e'], light: false },
  snow: { count: 1500, span: 44, size: 0.075, fall: 1.7, sway: 0.8, colors: ['#ffffff', '#eef6ff'], light: false },
  rain: { count: 1300, span: 34, size: 0.5, fall: 26, sway: 0, colors: ['#cfe0ff'], light: true },
  pollen: { count: 260, span: 40, size: 0.055, fall: 0.12, sway: 0.7, colors: ['#ffe9b0', '#fff6da'], light: true },
  embers: { count: 220, span: 30, size: 0.06, fall: -1.3, sway: 1, colors: ['#ffb347', '#ff7a2f', '#ffe08a'], light: true },
};

export class Weather {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  /** `amount` = 1 is normal; `quality` as the density of the scenery. */
  constructor(kind: WeatherKind, amount = 1, quality = 1) {
    const { count, span, size, fall, sway, colors, light } = KINDS[kind];
    const n = Math.max(1, Math.round(count * amount * Math.min(1, quality)));
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(n * 4);
    const tone = new Float32Array(n * 3);
    const color = new THREE.Color();
    for (let i = 0; i < n; i++) {
      seed.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
      color.set(colors[i % colors.length] as string).toArray(tone, i * 3);
    }
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 3));
    g.instanceCount = n;
    this.uniforms = { ...shared(), uSpan: { value: span }, uSize: { value: size }, uFall: { value: fall }, uSway: { value: sway }, uPower: { value: 1 }, uShift: { value: new THREE.Vector3() }, uDrift: { value: new THREE.Vector3() } };
    const define = { leaves: 'LEAVES', snow: 'FLAKES', rain: 'RAIN', pollen: 'MOTES', embers: 'MOTES' }[kind];
    const material = new THREE.ShaderMaterial({
      defines: { [define]: 1 },
      uniforms: this.uniforms,
      transparent: true,
      depthWrite: kind === 'leaves',
      side: THREE.DoubleSide,
      blending: light ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aSeed; attribute vec3 aTone;
        ${GLSL_SHARED}
        ${GLSL_HAZE}
        uniform float uSpan, uSize, uFall, uSway;
        uniform vec3 uShift, uDrift;
        varying vec2 vP; varying vec3 vC; varying float vA; varying float vTurn;
        void main() {
          vP = position.xy;
          float t = uTime + aSeed.w * 60.0;
          vec3 way = vec3(uWind.x, 0.0, uWind.z) * uWind.w * (0.8 + aSeed.y) * uSway;
          vec3 move = uShift + way * uTime + vec3(sin(t * (0.6 + aSeed.x)) * uSway, -uFall * (0.7 + 0.6 * aSeed.w) * uTime, cos(t * (0.5 + aSeed.y)) * uSway);
          vec3 p = (fract(aSeed.xyz + (move - cameraPosition) / uSpan) - 0.5) * uSpan + cameraPosition;
          float d = distance(p, cameraPosition);
          #ifdef LEAVES
            vA = smoothstep(uSpan * 0.5, uSpan * 0.34, d) * smoothstep(2.6, 5.5, d);
          #else
            vA = smoothstep(uSpan * 0.5, uSpan * 0.34, d) * smoothstep(0.8, 2.6, d);
          #endif
          #ifdef LEAVES
            // They tumble; the light catches them now and then.
            float a = t * (1.6 + aSeed.x * 2.2), b = t * (1.1 + aSeed.z * 1.7);
            vec3 u = vec3(cos(a), sin(a) * 0.35, sin(a)), v = normalize(vec3(-sin(a) * sin(b), cos(b), cos(a) * sin(b)));
            float size = uSize * (0.7 + 0.7 * aSeed.y);
            p += (u * position.x * 0.62 + v * position.y) * size;
            vec3 n = normalize(cross(u, v));
            vTurn = abs(dot(n, uMoonDir));
            vC = aTone * (uAmbientTop * 1.4 + uMoonColor * (0.3 + 1.1 * vTurn));
            gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.0));
          #elif defined(RAIN)
            vC = aTone * (uAmbientTop * 0.6 + uMoonColor * 0.25 + 0.05);
            vTurn = 0.0;
            vec4 m = viewMatrix * vec4(p, 1.0);
            vec3 fast = vec3(way.x * 0.1, -1.0, way.z * 0.1) + uDrift / uFall;
            vec3 fallen = (viewMatrix * vec4(normalize(fast), 0.0)).xyz;
            m.xyz += fallen * position.y * uSize * (0.6 + aSeed.x) * min(length(fast), 2.2);
            m.x += position.x * 0.012;
            gl_Position = projectionMatrix * m;
          #else
            vC = aTone;
            #ifdef FLAKES
              vC *= uAmbientTop * 1.2 + uMoonColor * 0.75 + 0.1;
            #else
              vA *= 0.35 + 0.65 * sin(uTime * (0.7 + aSeed.w * 2.0) + aSeed.x * 40.0);
              vA = max(vA, 0.0);
            #endif
            vTurn = 0.0;
            vec4 m = viewMatrix * vec4(p, 1.0);
            m.xy += position.xy * uSize * (0.55 + 0.9 * aSeed.w);
            gl_Position = projectionMatrix * m;
          #endif
          vec3 dir = (p - cameraPosition) / max(d, 1e-3);
          vA *= 1.0 - hazeAmount(cameraPosition, dir, d) * 0.7;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC; varying float vA; varying float vTurn; uniform float uPower;
        void main() {
          #ifdef LEAVES
            // A pointed leaf with a rib.
            float wide = (1.0 - vP.y * vP.y) * (0.72 - 0.25 * vP.y);
            if (abs(vP.x) > wide || vA * uPower < 0.3) discard;
            float rib = smoothstep(0.1, 0.02, abs(vP.x)) * 0.35;
            gl_FragColor = vec4(vC * (0.85 - rib + 0.25 * vTurn), 1.0);
          #elif defined(RAIN)
            gl_FragColor = vec4(vC * (1.0 - vP.y * vP.y) * vA * uPower, 1.0);
          #elif defined(FLAKES)
            float r = length(vP);
            gl_FragColor = vec4(vC, smoothstep(1.0, 0.35, r) * vA * 0.9 * uPower);
          #else
            float r = length(vP);
            gl_FragColor = vec4(vC * vA * uPower * pow(max(1.0 - r, 0.0), 2.0) * 1.6, 1.0);
          #endif
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 41;
  }

  /** Wind of a ride: everything is blown away with this speed, in units per second. */
  blow(speed: THREE.Vector3, dt: number): void {
    const { uShift, uDrift, uSpan } = this.uniforms;
    uDrift.value.copy(speed);
    uShift.value.addScaledVector(speed, dt);
    for (const axis of ['x', 'y', 'z'] as const) uShift.value[axis] %= uSpan.value;
  }

  /** 0 = nothing falls. */
  set power(value: number) {
    this.uniforms.uPower.value = value;
    this.mesh.visible = value > 0.01;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
