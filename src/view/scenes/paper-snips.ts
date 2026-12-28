import * as THREE from 'three';

import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { GLSL_SEEN } from './paper-kit';

/**
 * Snippets of paper in the air: what the scissors cut off sinks slowly, turning over and over, and what the wind
 * has torn loose flies past. A ring of pieces; the oldest one is used again.
 */

const COUNT = 1100;

interface Snip {
  from: THREE.Vector3;
  velocity: THREE.Vector3;
  color: THREE.Color;
  size: number;
  /** Seconds until it is gone. */
  life: number;
}

export class Snips {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly way: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private next = 0;
  /** Pieces that have changed since the last picture. */
  private low = COUNT;
  private high = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    // A strip with a fold in its middle.
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -0.6, 0, 0, -0.6, 0.35, 0, 0.6, 0.35, -1, 0.6, 0, 1, -0.6, 0, 1, 0.6, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 5, 1, 5, 2]);
    const attribute = (name: string): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(COUNT * 4), 4);
      a.setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(name, a);
      return a;
    };
    // Where and when it began; where it goes and for how long; colour and size.
    this.from = attribute('aFrom');
    this.way = attribute('aWay');
    this.tone = attribute('aTone');
    this.from.array.fill(-1e4);
    g.instanceCount = COUNT;
    const material = new THREE.ShaderMaterial({
      uniforms: shared(),
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aFrom, aWay, aTone;
        ${GLSL_SHARED}
        varying vec3 vW, vN, vC;
        ${GLSL_SEEN}
        vec3 spin(vec3 p, vec3 axis, float a) { return p * cos(a) + cross(axis, p) * sin(a) + axis * dot(axis, p) * (1.0 - cos(a)); }
        void main() {
          float age = uTime - aFrom.w, share = age / aWay.w;
          float seed = fract(aFrom.x * 0.37 + aFrom.z * 0.73 + aTone.w * 9.0);
          vec3 axis = normalize(vec3(sin(seed * 40.0), 0.6 + cos(seed * 23.0), cos(seed * 40.0)));
          float turn = age * (2.0 + 3.0 * seed) + seed * 9.0;
          // The air stops it soon; then it only sinks, and drifts to and fro like a leaf.
          vec3 p = aFrom.xyz + aWay.xyz * (1.0 - exp(-age * 1.6)) / 1.6;
          p.y -= 1.9 * age;
          p.xz += vec2(sin(age * 1.7 + seed * 30.0), cos(age * 1.3 + seed * 17.0)) * min(age, 1.2) * 0.7;
          p += uWind.xyz * 0.6 * age;
          float size = aTone.w * step(0.0, age) * step(share, 1.0) * smoothstep(0.0, 0.05, share) * smoothstep(1.0, 0.85, share);
          vW = p + spin(position * size, axis, turn);
          vN = spin(vec3(sign(position.x + 1e-3) * -0.33, 0.0, 0.94), axis, turn);
          vC = aTone.rgb;
          gl_Position = seen(vW);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN, vC;
        ${GLSL_SHARED}
        ${GLSL_ATMOSPHERE}
        void main() {
          vec3 N = normalize(vN);
          if (dot(N, cameraPosition - vW) < 0.0) N = -N;
          float through = 0.5 + 0.5 * abs(dot(N, uMoonDir));
          vec3 lit = vC * (uMoonColor * through * 0.9 + ambientLight(N) * 1.5 + sparkLight(vW, N) + 0.1);
          gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
  }

  add({ from, velocity, color, size, life }: Snip): void {
    const i = this.next;
    this.next = (i + 1) % COUNT;
    this.from.setXYZW(i, from.x, from.y, from.z, G.uTime.value);
    this.way.setXYZW(i, velocity.x, velocity.y, velocity.z, life);
    this.tone.setXYZW(i, color.r, color.g, color.b, size);
    this.low = Math.min(this.low, i);
    this.high = Math.max(this.high, i + 1);
  }

  /** Hands over what is new. Call it once for each picture. */
  update(): void {
    if (this.high <= this.low) return;
    for (const a of [this.from, this.way, this.tone]) {
      a.clearUpdateRanges();
      a.addUpdateRange(this.low * 4, (this.high - this.low) * 4);
      a.needsUpdate = true;
    }
    [this.low, this.high] = [COUNT, 0];
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
