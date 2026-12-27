import * as THREE from 'three';

import { G, GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import { NO_MIRROR } from '../scatter';

/**
 * Rockets that burst into flowers of light. Every spark is a streak from where it is to where it has
 * just been; the graphics card moves them all, here they are only sent off.
 */

export type Flower = 'peony' | 'double' | 'willow' | 'ring' | 'palm' | 'heart' | 'star' | 'moon' | 'crackle';
export const FLOWERS: readonly Flower[] = ['peony', 'double', 'willow', 'ring', 'palm', 'heart', 'peony', 'star', 'crackle', 'moon'];

/** Colours that go well together, the second one for the inside. */
export const DYES: readonly (readonly [string, string])[] = [
  ['#ff4a3a', '#ffd070'], ['#4fa8ff', '#ffffff'], ['#ff62b0', '#c9a0ff'], ['#ffb840', '#ff6a30'], ['#58e0a0', '#fff0a0'], ['#b478ff', '#7fe0ff'], ['#ffe08a', '#ff7ab0'],
];

const FIELDS = ['aFrom', 'aFly', 'aTone', 'aForm'] as const;
/** A streak, a soft light, or a spark that glitters. */
const KIND = { streak: 0, glow: 1, glitter: 2 } as const;

const color = new THREE.Color();
const up = new THREE.Vector3(0, 1, 0);

export class Fireworks {
  readonly mesh: THREE.Mesh;
  private readonly data: Record<(typeof FIELDS)[number], THREE.InstancedBufferAttribute>;
  private next = 0;
  private changed: [number, number] | null = null;

  /** `power`: how bright everything is. */
  constructor(
    private readonly capacity = 5200,
    private readonly power = 1,
  ) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const field = (): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    this.data = { aFrom: field(), aFly: field(), aTone: field(), aForm: field() };
    for (let i = 0; i < capacity; i++) {
      this.data.aFrom.setW(i, -1000);
      this.data.aFly.setW(i, 1);
    }
    for (const name of FIELDS) g.setAttribute(name, this.data[name]);
    g.instanceCount = capacity;
    const material = new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aFrom, aFly, aTone, aForm;
        varying vec2 vP; varying vec3 vC; varying float vKind, vT;
        ${GLSL_SHARED}
        ${GLSL_HAZE}
        vec3 place(float age) {
          float k = (1.0 - exp(-aForm.w * age)) / aForm.w;
          return aFrom.xyz + aFly.xyz * k - vec3(0.0, 0.5 * aForm.z * age * age / (1.0 + aForm.w * age * 0.5), 0.0);
        }
        void main() {
          float age = uTime - aFrom.w, t = age / aFly.w;
          vP = position.xy; vKind = aTone.w; vT = t;
          if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
          vec3 head = place(age);
          vec3 a = (viewMatrix * vec4(head, 1.0)).xyz;
          vec3 b = (viewMatrix * vec4(place(max(0.0, age - aForm.y)), 1.0)).xyz;
          b.z = min(b.z, -0.5);
          vec2 along = a.xy / max(0.5, -a.z) - b.xy / max(0.5, -b.z);
          float l = length(along);
          vec2 dir = l > 1e-4 ? along / l : vec2(0.0, 1.0);
          vec2 side = vec2(dir.y, -dir.x);
          float seed = fract(sin(dot(aFrom.xw + aFly.xy, vec2(12.9898, 78.233))) * 43758.5453);
          float w = aForm.x * (vKind > 0.5 && vKind < 1.5 ? 0.5 + 0.5 * sqrt(t) : 1.0);
          // Not thinner than a bit more than a pixel.
          float thick = max(w, -a.z * 0.0016);
          vec3 m = mix(b, a, position.y * 0.5 + 0.5);
          m.xy += (side * position.x + dir * position.y) * thick;
          float fade = vKind > 0.5 && vKind < 1.5 ? pow(1.0 - t, 1.8) : smoothstep(1.0, 0.55, t) * (1.0 + 1.6 * exp(-t * 14.0));
          if (vKind > 1.5) fade *= step(0.45, fract(seed * 17.0 + age * (7.0 + seed * 9.0))) * 1.7;
          float d = length(head - cameraPosition);
          vec3 ray = (head - cameraPosition) / max(d, 0.01);
          vC = aTone.rgb * fade * (1.0 - 0.75 * hazeAmount(cameraPosition, ray, d)) * smoothstep(3.0, 12.0, -a.z) * min(1.0, w / thick + 0.25);
          gl_Position = projectionMatrix * vec4(m, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC; varying float vKind, vT;
        void main() {
          if (vKind > 0.5 && vKind < 1.5) {
            float r = length(vP);
            gl_FragColor = vec4(vC * pow(max(1.0 - r, 0.0), 2.2), 1.0);
            return;
          }
          float across = exp(-vP.x * vP.x * 5.0) - 0.0067, along = vP.y * 0.5 + 0.5;
          float g = across * along * along;
          float white = across * across * smoothstep(0.7, 1.0, along) * (1.0 - vT);
          gl_FragColor = vec4(vC * g + vec3(0.9, 0.85, 0.75) * dot(vC, vec3(0.3)) * white, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 45;
    this.mesh.layers.set(NO_MIRROR);
    this.mesh.userData.own = true;
  }

  /** Sends off one spark. `trail`: seconds of its way that are seen. `fall`: how strongly it is pulled down. */
  spark(at: THREE.Vector3, vx: number, vy: number, vz: number, o: { born: number; life: number; tone: THREE.ColorRepresentation; light?: number; size?: number; trail?: number; fall?: number; drag?: number; kind?: keyof typeof KIND }): void {
    const k = this.next;
    this.next = (k + 1) % this.capacity;
    const { aFrom, aFly, aTone, aForm } = this.data;
    color.set(o.tone).multiplyScalar((o.light ?? 1) * this.power);
    aFrom.setXYZW(k, at.x, at.y, at.z, o.born);
    aFly.setXYZW(k, vx, vy, vz, o.life);
    aTone.setXYZW(k, color.r, color.g, color.b, KIND[o.kind ?? 'streak']);
    aForm.setXYZW(k, o.size ?? 0.16, o.trail ?? 0.16, o.fall ?? 3, Math.max(0.01, o.drag ?? 1.3));
    if (!this.changed) this.changed = [k, k + 1];
    else if (k + 1 > this.changed[1]) this.changed[1] = k + 1;
    else this.changed = [0, this.capacity];
  }

  /** A rocket on its way up; it arrives after `time`. */
  comet(from: THREE.Vector3, to: THREE.Vector3, born: number, time: number, tone: string): void {
    const drag = 0.8;
    const k = (1 - Math.exp(-drag * time)) / drag;
    const v = to.clone().sub(from).divideScalar(k);
    this.spark(from, v.x, v.y, v.z, { born, life: time, tone, light: 2.2, size: 0.26, trail: 0.24, fall: 0, drag });
    for (let i = 0; i < 16; i++) {
      const t = (i / 16) * time;
      const p = from.clone().addScaledVector(v, (1 - Math.exp(-drag * t)) / drag);
      this.spark(p, (Math.random() - 0.5) * 3, -2 - Math.random() * 3, (Math.random() - 0.5) * 3, { born: born + t, life: 0.7 + Math.random() * 0.5, tone: '#ffb85a', light: 1.1, size: 0.12, trail: 0.12, fall: 5 });
    }
  }

  /** `right`: direction of the picture for flowers with a shape. `size`: radius of the open flower. */
  bloom(kind: Flower, at: THREE.Vector3, right: THREE.Vector3, size: number, dyes: readonly [string, string], born: number): void {
    const [a, b] = dyes;
    const drag = 1.5;
    /** Speed that ends at a distance of `size`. */
    const push = size * drag * 1.06;
    this.spark(at, 0, 0, 0, { born, life: 0.5, tone: b, light: 1.6, size: size * 0.7, trail: 0, fall: 0, kind: 'glow' });
    this.spark(at, 0, 0, 0, { born, life: 1.9, tone: a, light: 0.62, size: size * 1.9, trail: 0, fall: 1.5, kind: 'glow' });
    const ball = (count: number, share: number, o: Partial<Parameters<Fireworks['spark']>[4]>): void => {
      for (let i = 0; i < count; i++) {
        // Evenly over the whole ball.
        const y = 1 - (2 * (i + 0.5)) / count;
        const r = Math.sqrt(1 - y * y);
        const t = i * 2.39996 + size;
        const v = push * share * (0.94 + Math.random() * 0.12);
        this.spark(at, Math.cos(t) * r * v, y * v, Math.sin(t) * r * v, { born, life: 1.5 + Math.random() * 0.6, tone: a, light: 3.6, size: size * 0.013 + 0.09, trail: 0.24, fall: 3.2, drag, ...o });
      }
    };
    const flat = (points: readonly (readonly [number, number])[], tone: string, tilt = 0): void => {
      const deep = new THREE.Vector3().crossVectors(right, up);
      for (const [x, y] of points) {
        const v = push * (0.98 + Math.random() * 0.04);
        this.spark(at, (right.x * x + deep.x * y * tilt) * v, y * Math.sqrt(1 - tilt * tilt) * v, (right.z * x + deep.z * y * tilt) * v, { born, life: 2 + Math.random() * 0.3, tone, light: 3.8, size: size * 0.015 + 0.12, trail: 0.16, fall: 2, drag });
      }
    };
    const round = (count: number, r = 1): [number, number][] => Array.from({ length: count }, (_, i) => [Math.cos((i / count) * Math.PI * 2) * r, Math.sin((i / count) * Math.PI * 2) * r]);
    switch (kind) {
      case 'peony':
        ball(210, 1, {});
        break;
      case 'double':
        ball(170, 1, {});
        ball(90, 0.5, { tone: b });
        break;
      case 'willow':
        ball(160, 0.86, { tone: '#ffb648', life: 3, trail: 0.7, fall: 6.4, light: 2.5 });
        break;
      case 'ring':
        flat(round(96), a, 0.35);
        flat(round(84, 0.94), b, 0.35);
        flat(round(40, 0.46), b, 0.35);
        break;
      case 'palm':
        for (let i = 0; i < 13; i++) {
          const t = (i / 13) * Math.PI * 2;
          const v = push * 0.95;
          const h = 0.34 + (i % 3) * 0.2;
          for (let k = 0; k < 5; k++) this.spark(at, Math.cos(t) * v * (1 - k * 0.035), h * v, Math.sin(t) * v * (1 - k * 0.035), { born: born + k * 0.03, life: 2.1, tone: k ? a : b, light: 3.2, size: size * 0.022 + 0.1, trail: 0.55, fall: 7, drag });
        }
        break;
      case 'heart':
        flat(Array.from({ length: 74 }, (_, i): [number, number] => { const t = (i / 74) * Math.PI * 2; return [0.066 * 16 * Math.sin(t) ** 3, 0.066 * (13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t))]; }), '#ff4a7a');
        break;
      case 'star':
        flat(Array.from({ length: 80 }, (_, i): [number, number] => { const k = (i / 80) * 10; const n = Math.floor(k); const at2 = (j: number): [number, number] => { const t = Math.PI / 2 + (j / 10) * Math.PI * 2; const r = j % 2 ? 0.42 : 1.05; return [Math.cos(t) * r, Math.sin(t) * r]; }; const [p, q] = [at2(n), at2(n + 1)]; return [p[0] + (q[0] - p[0]) * (k - n), p[1] + (q[1] - p[1]) * (k - n)]; }), '#ffd860');
        break;
      case 'moon':
        flat([...Array.from({ length: 48 }, (_, i): [number, number] => { const t = 0.7 + (i / 47) * (Math.PI * 2 - 1.4); return [Math.cos(t), Math.sin(t)]; }), ...Array.from({ length: 30 }, (_, i): [number, number] => { const t = 1.05 + (i / 29) * (Math.PI * 2 - 2.1); return [0.38 + Math.cos(t) * 0.74, Math.sin(t) * 0.74]; })], '#fff0b8');
        break;
      default:
        ball(90, 0.8, { life: 1.1 });
        ball(210, 1, { tone: '#ffe8b8', kind: 'glitter', life: 2.6, trail: 0.02, light: 4, fall: 2.4 });
    }
  }

  /** A few grains of light, as from a fuse. */
  glitter(at: THREE.Vector3, count: number, speed: number, tones: readonly string[], life = 0.6): void {
    const born = G.uTime.value;
    for (let i = 0; i < count; i++) {
      const y = Math.random() * 1.6 - 0.5;
      const t = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.6);
      this.spark(at, Math.cos(t) * v, y * v, Math.sin(t) * v, { born, life: life * (0.6 + Math.random() * 0.8), tone: tones[i % tones.length] as string, light: 1.9, size: 0.07, trail: 0.1, fall: 9, drag: 1.6 });
    }
  }

  /** Hands what is new to the card. */
  flush(): void {
    if (!this.changed) return;
    const [from, to] = this.changed;
    for (const name of FIELDS) {
      const field = this.data[name];
      // The renderer forgets the ranges when it has read them.
      field.addUpdateRange(from * 4, (to - from) * 4);
      field.needsUpdate = true;
    }
    this.changed = null;
  }
}
