import * as THREE from 'three';

import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';

/**
 * Snow in the air that really covers what is behind it: powder that trickles from a branch, bursts where something lands, and rolling clouds.
 * Each grain is a soft ball that is lit from the side of the sun.
 */

const QUAD = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0];

export function quads(count: number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(QUAD, 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.instanceCount = count;
  return g;
}

/** A soft ball with an uneven edge, `vP` from -1 to 1. `vC`: colour and how dense it is, `vSeed`: no ball looks like another. */
export const FRAGMENT = /* glsl */ `
  varying vec2 vP; varying vec3 vW; varying vec4 vC; varying float vSeed;
  ${GLSL_SHARED}
  ${GLSL_ATMOSPHERE}
  void main() {
    float r = length(vP);
    if (r > 1.0 || vC.a < 0.01) discard;
    float n = texture2D(uNoise, vP * 0.17 + vSeed * 5.0).r, fine = texture2D(uNoise, vP * 0.6 + vSeed * 3.0).g;
    float a = smoothstep(0.0, 0.7, 1.0 - r + (n - 0.5) * 1.1 + (fine - 0.5) * 0.35) * smoothstep(1.0, 0.72, r);
    vec3 sun = (viewMatrix * vec4(uMoonDir, 0.0)).xyz;
    vec3 bulge = normalize(vec3(vP * 1.15, sqrt(max(1.0 - r * r, 0.05)) * 0.8) + (vec3(n, fine, 0.5) - 0.5) * 0.9);
    float lit = clamp(dot(bulge, sun) * 0.6 + 0.5, 0.0, 1.0);
    vec3 light = uMoonColor * (0.16 + 1.15 * lit) + mix(uAmbientBottom, uAmbientTop, bulge.y * 0.5 + 0.5) * 1.5;
    vec3 c = vC.rgb * light;
    gl_FragColor = vec4(atmosphere(c, vW, vec3(0.0, 1.0, 0.0)), a * vC.a);
  }`;

export interface PowderOptions {
  count: number;
  /** Half width, height and half depth of the space it fills. Its origin is in the middle of the lower side. */
  box: readonly [number, number, number];
  size: number;
  /** `fall`: trickles down with `speed` and spreads at the bottom. `cloud`: rolls on the spot. */
  mode: 'fall' | 'cloud';
  speed?: number;
  color?: THREE.ColorRepresentation;
}

/** Powder that is there all the time, as much of it as `power` says. */
export class Powder {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  constructor({ count, box, size, mode, speed = 7, color = '#f4f8ff' }: PowderOptions) {
    const g = quads(count);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    this.uniforms = { ...shared(), uBox: { value: new THREE.Vector3(...box) }, uSize: { value: size }, uSpeed: { value: speed }, uPower: { value: 1 }, uColor: { value: new THREE.Color(color) }, uShift: { value: 0 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        defines: mode === 'fall' ? { FALL: 1 } : {},
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; varying vec2 vP; varying vec3 vW; varying vec4 vC; varying float vSeed;
          uniform vec3 uBox, uColor; uniform float uSize, uSpeed, uPower, uTime, uShift;
          void main() {
            vP = position.xy; vSeed = aSeed.w;
            vec3 p; float size, a;
            #ifdef FALL
              // Most of it falls, some of it bounces off the ground and spreads.
              float low = step(0.7, aSeed.z);
              float t = fract(aSeed.x * 7.0 + uTime * uSpeed * (0.7 + 0.6 * aSeed.w) / uBox.y);
              p = vec3((aSeed.y - 0.5) * 2.0 * uBox.x, uBox.y * (1.0 - pow(t, 1.5)), (aSeed.w - 0.5) * 2.0 * uBox.z);
              p.xz += vec2(sin(t * 5.0 + aSeed.x * 40.0), cos(t * 4.0 + aSeed.w * 40.0)) * 0.25 * uBox.z;
              size = uSize * (0.35 + 0.8 * aSeed.x) * (0.7 + 0.6 * t);
              a = smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.86, t);
              vec3 q = vec3(p.x * (1.0 + 0.25 * t), 0.1 + 0.7 * t * aSeed.y, p.z * (1.0 + 1.3 * t) + (aSeed.w - 0.5) * 2.0 * t);
              p = mix(p, q, low);
              size = mix(size, uSize * (0.8 + 1.7 * t), low);
              a = mix(a, smoothstep(0.0, 0.15, t) * (1.0 - t) * 0.8, low);
              a *= step(fract(aSeed.z * 13.0), uPower) * smoothstep(0.0, 0.25, uPower);
            #else
              float t = uTime * uSpeed * (0.05 + 0.08 * aSeed.w) + aSeed.x * 6.28;
              float k = fract(aSeed.y * 5.0 + uTime * uSpeed * 0.06 * (0.6 + aSeed.z));
              p = vec3((aSeed.x - 0.5) * 2.0 * uBox.x + sin(t * 1.7) * uSize * 0.5, uBox.y * pow(aSeed.z, 1.6) * (0.55 + 0.6 * k), (aSeed.w - 0.5) * 2.0 * uBox.z + cos(t) * uSize * 0.5);
              size = uSize * (0.55 + 0.8 * aSeed.y) * (0.6 + 0.8 * k);
              a = smoothstep(0.0, 0.2, k) * smoothstep(1.0, 0.65, k) * uPower;
            #endif
            vec4 w = modelMatrix * vec4(p, 1.0);
            size *= length(modelMatrix[0].xyz);
            vW = w.xyz;
            vec4 m = viewMatrix * w;
            float turn = aSeed.x * 6.28 + uTime * (aSeed.y - 0.5) * 0.7;
            m.xy += mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
            // Nothing fills the picture right in front of the camera.
            vC = vec4(uColor, a * smoothstep(1.2 + 0.4 * max(uSize - 2.5, 0.0), 5.0 + 1.6 * max(uSize - 2.5, 0.0), -m.z));
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 37;
  }

  set power(value: number) {
    this.uniforms.uPower.value = value;
    this.mesh.visible = value > 0.02;
  }
  get power(): number {
    return this.uniforms.uPower.value;
  }

  /** Another size of the space, for clouds that grow. */
  resize(halfX: number, tall: number, halfZ: number, size: number): void {
    this.uniforms.uBox.value.set(halfX, tall, halfZ);
    this.uniforms.uSize.value = size;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

export interface Puff {
  position: THREE.Vector3;
  count: number;
  size: number;
  radius?: number;
  /** Speed outwards and upwards. */
  spread?: number;
  up?: number;
  life?: number;
  /** How fast they come down again. */
  gravity?: number;
  velocity?: THREE.Vector3;
  color?: THREE.ColorRepresentation;
}

/** Bursts of snow: a ring buffer of soft balls that live in the vertex shader. */
export class Puffs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from: THREE.InstancedBufferAttribute;
  private readonly fly: THREE.InstancedBufferAttribute;
  private readonly look: THREE.InstancedBufferAttribute;
  private readonly tone: THREE.InstancedBufferAttribute;
  private readonly color = new THREE.Color();
  private next = 0;
  private until = 0;

  constructor(private readonly capacity = 420) {
    const g = quads(capacity);
    const attribute = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.from = attribute();
    this.fly = attribute();
    this.look = attribute();
    this.tone = attribute();
    for (let i = 0; i < capacity; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.setAttribute('aLook', this.look);
    g.setAttribute('aTone', this.tone);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly, aLook, aTone; varying vec2 vP; varying vec3 vW; varying vec4 vC; varying float vSeed;
          uniform float uTime;
          void main() {
            float age = uTime - aFrom.w, t = age / aFly.w;
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vP = position.xy; vSeed = aLook.y;
            vec3 p = aFrom.xyz + aFly.xyz * (1.0 - exp(-1.9 * age)) / 1.9;
            p.y -= aLook.z * age * age * 0.5;
            p.y = max(p.y, aLook.w + 0.05);
            vW = p;
            vec4 m = viewMatrix * vec4(p, 1.0);
            float a = vSeed * 6.28 + age * (vSeed - 0.5);
            m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * aLook.x * (0.4 + 0.9 * sqrt(t));
            vC = vec4(aTone.rgb, smoothstep(0.0, 0.06, t) * (1.0 - smoothstep(0.35, 1.0, t)) * smoothstep(1.4, 4.5, -m.z));
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: FRAGMENT,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 38;
    this.mesh.visible = false;
  }

  burst({ position, count, size, radius = 0.6, spread = 4, up = 3, life = 1.2, gravity = 3, velocity, color = '#f4f8ff' }: Puff): void {
    const now = G.uTime.value;
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % this.capacity;
      const a = Math.random() * Math.PI * 2;
      const far = Math.sqrt(Math.random());
      const quick = spread * (0.3 + 0.7 * Math.random());
      this.from.setXYZW(k, position.x + Math.cos(a) * radius * far, position.y + Math.random() * radius * 0.5, position.z + Math.sin(a) * radius * far, now - Math.random() * 0.02);
      this.fly.setXYZW(k, (velocity?.x ?? 0) + Math.cos(a) * quick, (velocity?.y ?? 0) + up * (0.2 + Math.random()), (velocity?.z ?? 0) + Math.sin(a) * quick, life * (0.65 + 0.6 * Math.random()));
      this.look.setXYZW(k, size * (0.55 + 0.8 * Math.random()), Math.random(), gravity * (0.6 + 0.7 * Math.random()), position.y - radius);
      this.color.set(color);
      this.tone.setXYZW(k, this.color.r, this.color.g, this.color.b, 1);
    }
    for (const each of [this.from, this.fly, this.look, this.tone]) each.needsUpdate = true;
    this.until = Math.max(this.until, now + life * 1.3);
    this.mesh.visible = true;
  }

  update(): void {
    if (this.mesh.visible && G.uTime.value > this.until) this.mesh.visible = false;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
