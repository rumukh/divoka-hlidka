import * as THREE from 'three';

import { GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import type { Point, Tone } from '../../mesher';
import { tone } from '../shapes';
import { type Bench, each, nth } from './lodge-kit';

/** All small lights of Christmas Eve: strings of coloured bulbs, candles in the windows, the lights of the big tree. */

/** The colours of a string of lights, in their order. */
export const GAY = ['#ff4636', '#ffb02e', '#3fd06a', '#3f9cff', '#ff7ad0'] as const;
export const WARM = '#ffb347';

export interface Bulb {
  at: THREE.Vector3;
  color: THREE.ColorRepresentation;
  /** Radius of the light around it; the bulb itself is an eighth of that. */
  size?: number;
  /** It is dark until so much of the tree is lit; 0 = it always shines. */
  stage?: number;
}

/** Many small lights that are drawn at once. Far away they stay as large as a point on the screen, so that a town full of them glitters. */
export class Bulbs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly lit: THREE.IUniform<number> = { value: 0 };

  constructor(list: readonly Bulb[], o: { twinkle?: number; far?: number } = {}) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const place = new Float32Array(list.length * 4);
    const color = new Float32Array(list.length * 4);
    const box = new THREE.Box3();
    const c = new THREE.Color();
    list.forEach(({ at, color: value, size = 0.9, stage = 0 }, i) => {
      place.set([at.x, at.y, at.z, size], i * 4);
      c.set(value);
      color.set([c.r, c.g, c.b, stage], i * 4);
      box.expandByPoint(at);
    });
    g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
    g.setAttribute('aColor', new THREE.InstancedBufferAttribute(color, 4));
    g.instanceCount = list.length;
    g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    g.boundingSphere.radius += 8;
    const material = new THREE.ShaderMaterial({
      name: 'film',
      uniforms: { ...shared(), uLit: this.lit, uTwinkle: { value: o.twinkle ?? 0.25 }, uFar: { value: o.far ?? 0.5 } },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace, aColor;
        uniform float uLit, uTwinkle, uFar;
        ${GLSL_SHARED}
        ${GLSL_HAZE}
        varying vec2 vP; varying vec3 vC;
        void main() {
          vP = position.xy;
          float seed = fract(dot(aPlace.xyz, vec3(0.731, 1.317, 0.533)));
          vec4 w = modelMatrix * vec4(aPlace.xyz, 1.0);
          vec3 ray = w.xyz - cameraPosition;
          float d = length(ray);
          // Mist swallows a light later than what it shines on.
          float seen = pow(max(1.0 - hazeAmount(cameraPosition, ray / d, d), 0.0), uFar);
          float on = aColor.w > 0.0 ? smoothstep(aColor.w - 1.0 + seed * 0.7, aColor.w - 0.7 + seed * 0.7, uLit) : 1.0;
          float t = uTime * (1.1 + seed * 1.7) + seed * 40.0;
          float beat = 1.0 - uTwinkle * (0.5 + 0.5 * sin(t) * sin(t * 1.7 + 2.0));
          float least = 0.0032 * d / projectionMatrix[1][1] * 1.7;
          float size = max(aPlace.w, least);
          float k = aPlace.w / size;
          vC = aColor.rgb * seen * on * beat * mix(1.0, k * k * 1.7, step(k, 0.999)) * smoothstep(0.5, 2.4, d);
          vec4 m = viewMatrix * w;
          m.xy += position.xy * size;
          m.z += min(0.25, d * 0.1);
          gl_Position = projectionMatrix * m;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vC;
        void main() {
          float r = length(vP);
          float halo = pow(max(1.0 - r, 0.0), 3.0) * 0.55;
          float heart = smoothstep(0.17, 0.09, r);
          gl_FragColor = vec4(vC * (halo + heart * 1.1) + vec3(0.55) * dot(vC, vec3(0.34)) * heart, 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.renderOrder = 41;
    this.mesh.userData.own = true;
  }

  /** How many stages are lit; between two whole numbers they come on one after the other. */
  set stage(value: number) {
    this.lit.value = value;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** Places along a cord that hangs down by `sag` in the middle. */
export const hanging = (a: Point, b: Point, sag: number, count: number): Point[] =>
  each(count + 1).map((i): Point => {
    const t = i / count;
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  });

const CORD = tone('#1d3a2c');

/** A string of lights in the space of a thing: the cord, a bulb of glass every `step`, and where the bulbs are. */
export function garland(bench: Bench, a: Point, b: Point, sag: number, step = 1.5, colors: readonly string[] = GAY, size = 1): { at: Point; color: string }[] {
  const long = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const count = Math.max(3, Math.round(long / step));
  bench('cloth').tube(hanging(a, b, sag, Math.max(6, count)), 0.05 * size, 5, CORD);
  return hanging(a, b, sag, count)
    .slice(0, -1)
    .map(([x, y, z], i) => {
      const color = nth(colors, i);
      bulb(bench, [x, y - 0.06, z], color, size);
      return { at: [x, y - 0.24 * size, z] as Point, color };
    });
}

/** One bulb with its socket; it hangs from `at`. */
export function bulb(bench: Bench, [x, y, z]: Point, color: string, size = 1): void {
  bench('cloth').lathe([x, y, z], [0, -1, 0], [[0, 0.05 * size], [0.02 * size, 0.08 * size], [0.1 * size, 0.08 * size]], 6, CORD);
  bench('glow').lathe([x, y - 0.1 * size, z], [0, -1, 0], [[0, 0.07 * size], [0.1 * size, 0.13 * size], [0.22 * size, 0.1 * size], [0.3 * size, 0.001]], 7, dimmed(color));
}

const cache = new Map<string, Tone>();
/** The glass of a bulb: the light itself is drawn by `Bulbs`. */
function dimmed(color: string): Tone {
  let found = cache.get(color);
  if (!found) cache.set(color, (found = new THREE.Color(color).multiplyScalar(0.55)));
  return found;
}
