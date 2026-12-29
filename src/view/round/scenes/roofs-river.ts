import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { block, GOLD, sag } from '../../scenes/town-kit';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import { Water } from '../../water';
import { tone } from '../shapes';
import { made } from './square-stalls';

/** The river: a sheet of water across the way at the height `level`. `at` gives a place of the way in the world. */
export function river(at: (s: number, x: number) => THREE.Vector3, from: number, to: number, level: number): Water {
  const [rows, cols, half] = [5, 24, 230];
  const points: number[] = [];
  const index: number[] = [];
  for (let i = 0; i <= rows; i++) for (let k = 0; k <= cols; k++) {
    const p = at(from + ((to - from) * i) / rows, ((k / cols) * 2 - 1) * half);
    points.push(p.x, level, p.z);
  }
  for (let i = 0; i < rows; i++) for (let k = 0; k < cols; k++) {
    const q = i * (cols + 1) + k;
    index.push(q, q + 1, q + cols + 1, q + 1, q + cols + 2, q + cols + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setIndex(index);
  return new Water(g, level, { deep: '#101c56', shallow: '#2c4a94', foam: '#ffe2c0', scale: 0.045, waves: 0.5, flow: 0.12 }, 0);
}

/** What the water shows of the lights on its banks: long golden streaks towards whoever looks. Cheaper than a mirror. */
export function streaks(lights: readonly { position: THREE.Vector3; color: THREE.Color }[], level: number): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute('aLight', new THREE.InstancedBufferAttribute(new Float32Array(lights.flatMap(({ position: p }) => [p.x, p.y, p.z])), 3));
  g.setAttribute('aTone', new THREE.InstancedBufferAttribute(new Float32Array(lights.flatMap(({ color: c }) => [c.r, c.g, c.b])), 3));
  g.instanceCount = lights.length;
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uLevel: { value: level } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 aLight, aTone; uniform float uLevel;
      varying vec2 vP; varying vec3 vC, vW;
      ${GLSL_SHARED}
      ${GLSL_HAZE}
      void main() {
        // Where the mirror image of the light lies on the water.
        float up = max(cameraPosition.y - uLevel, 0.5), high = max(aLight.y - uLevel, 0.2);
        vec2 away = aLight.xz - cameraPosition.xz;
        vec2 p = cameraPosition.xz + away * up / (up + high);
        float d = distance(vec3(p.x, uLevel, p.y), cameraPosition);
        vec2 along = normalize(away), side = vec2(-along.y, along.x);
        vec2 w = p + side * position.x * (0.7 + d * 0.007) + along * position.y * (3.0 + d * 0.13);
        vP = position.xy;
        vW = vec3(w.x, uLevel + 0.06, w.y);
        vec3 ray = vW - cameraPosition;
        float far = length(ray);
        vC = aTone * (1.0 - hazeAmount(cameraPosition, ray / far, far));
        gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vC, vW;
      ${GLSL_SHARED}
      void main() {
        // Waves break the streak into short bright pieces.
        float a = texture2D(uNoise, vW.xz * 0.06 + vec2(uTime * 0.02, uTime * 0.013)).r;
        float b = texture2D(uNoise, vW.xz * vec2(0.19, 0.16) - vec2(uTime * 0.03, 0.0)).g;
        float wave = smoothstep(0.34, 0.72, a * 0.55 + b * 0.5);
        float soft = pow(max(1.0 - abs(vP.x + (b - 0.5) * 0.9), 0.0), 1.6) * pow(max(1.0 - abs(vP.y), 0.0), 1.1);
        gl_FragColor = vec4(vC * soft * (0.2 + 1.5 * wave), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.userData.own = true;
  return mesh;
}

/** The little steamboat on the river: it lies across the way, and its funnel stands in the middle. Its front looks to +X. */

const WHITE = tones('#f6eedc', '#e6dcc8');
const RED = tone('#c23a34');
const NAVY = tone('#2f4a7c');
const TEAK = tones('#b07a4a', '#c08a58', '#9a683e');

/** `funnel`: height of its mouth above the water. */
export function steamer(funnel: number): THREE.Group {
  return made((bench) => {
    const m = bench('plaster');
    const wood = bench('wood');
    const glass = bench('window');
    // The hull in slices from stern to bow.
    const long = 30;
    const wide = (t: number): number => 4 * Math.sin(Math.PI * Math.min(1, 0.22 + t * 0.62)) ** 0.7 * (t > 0.74 ? 1 - ((t - 0.74) / 0.26) ** 2 * 0.98 : 1);
    const slices = 18;
    for (let i = 0; i < slices; i++) {
      const [a, b] = [i / slices, (i + 1) / slices];
      const at = (t: number, s: number, y: number, k: number): Point => [(t - 0.5) * long, y + (t > 0.8 ? (t - 0.8) * 5 * (y > 0 ? 1 : 0) : 0), s * wide(t) * k];
      for (const s of [-1, 1]) for (const [y0, y1, k0, k1, c] of [[-0.8, 0.5, 0.82, 0.95, RED], [0.5, 1.9, 0.95, 1.04, NAVY], [1.9, 2.3, 1.04, 1.06, WHITE[0]]] as const) {
        const q: [Point, Point, Point, Point] = s > 0 ? [at(a, s, y0, k0), at(b, s, y0, k0), at(b, s, y1, k1), at(a, s, y1, k1)] : [at(b, s, y0, k0), at(a, s, y0, k0), at(a, s, y1, k1), at(b, s, y1, k1)];
        m.quad(q, c as Tone, 1);
      }
      wood.quad([at(a, 1, 2.05, 1), at(b, 1, 2.05, 1), at(b, -1, 2.05, 1), at(a, -1, 2.05, 1)], TEAK[i % 3] as Tone, 1);
    }
    m.quad([[-long / 2, -0.8, -wide(0) * 0.8], [-long / 2, -0.8, wide(0) * 0.8], [-long / 2, 2.3, wide(0) * 1.05], [-long / 2, 2.3, -wide(0) * 1.05]], NAVY, 0.9);
    // The saloon with its lit windows, and the deck above it.
    block(m, -1, 2, 0, 17, 2.7, 5, WHITE[0] as Tone, 0.12);
    block(wood, -1, 4.7, 0, 18.4, 0.24, 6.6, TEAK[1] as Tone, 0.06);
    for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
      const x = -8.4 + i * 1.86;
      const z = s * 2.52;
      glass.quad(s > 0 ? [[x - 0.6, 2.7, z], [x + 0.6, 2.7, z], [x + 0.6, 4.1, z], [x - 0.6, 4.1, z]] : [[x + 0.6, 2.7, z], [x - 0.6, 2.7, z], [x - 0.6, 4.1, z], [x + 0.6, 4.1, z]], tone('#ffb850'), 1.05);
    }
    // The bridge of the captain, in front of the funnel.
    block(m, 4.4, 4.9, 0, 3, 2.2, 3.4, WHITE[1] as Tone, 0.1);
    block(wood, 4.4, 7.1, 0, 3.8, 0.22, 4.2, RED, 0.06);
    glass.quad([[5.92, 5.6, 1.4], [5.92, 5.6, -1.4], [5.92, 6.7, -1.4], [5.92, 6.7, 1.4]], tone('#ffc46a'), 1);
    for (const s of [-1, 1]) glass.quad(s > 0 ? [[3.2, 5.6, 1.72], [5.6, 5.6, 1.72], [5.6, 6.7, 1.72], [3.2, 6.7, 1.72]] : [[5.6, 5.6, -1.72], [3.2, 5.6, -1.72], [3.2, 6.7, -1.72], [5.6, 6.7, -1.72]], tone('#ffc46a'), 1);
    // The funnel, red with a black mouth and a golden band.
    m.lathe([0, 4.8, 0], [0, 1, 0], [[0, 1.5], [0.3, 1.5], [0.4, 1.25], [funnel - 6.4, 1.2]], 20, RED);
    m.lathe([0, funnel - 1.6, 0], [0, 1, 0], [[0, 1.2], [0.1, 1.42], [1.4, 1.46], [1.6, 1.5], [1.6, 1.2], [1.1, 1.1], [1, 0.001]], 20, tone('#2a2832'));
    bench('gold').lathe([0, funnel - 2.3, 0], [0, 1, 0], [[0, 1.2], [0.02, 1.27], [0.4, 1.27], [0.42, 1.2]], 20, GOLD[1] as Tone);
    // The wheels at both sides, under their boxes.
    for (const s of [-1, 1]) {
      m.lathe([-3.6, 1.6, s * 4.1], [0, 0, s], [[0, 2.7], [1.5, 2.7], [1.52, 0.001]], 22, WHITE[1] as Tone);
      bench('gold').lathe([-3.6, 1.6, s * 5.64], [0, 0, s], [[0, 2.2], [0.05, 2.2], [0.06, 1.9], [0.05, 0.6], [0.1, 0.5], [0.12, 0.001]], 22, GOLD[0] as Tone);
      for (let i = 0; i < 12; i++) bench('metal').tube([[-13 + i * 2.2, 2.2, s * wide(0.07 + i * 0.066) * 1.02], [-13 + i * 2.2, 3.2, s * wide(0.07 + i * 0.066) * 1.02]], 0.04, 4, tone('#5a5866'));
    }
    // Lamps on a line from mast to mast, and a flag.
    for (const [x, high] of [[12, 10], [-12.4, 9]] as const) wood.tube([[x, 2, 0], [x, high, 0]], 0.13, 7, TEAK[2] as Tone);
    for (const [p, q] of [[[12, 9.8, 0], [0.4, funnel + 0.4, 0]], [[-0.4, funnel + 0.4, 0], [-12.4, 8.8, 0]]] as const) {
      const line = sag(p, q, 0.7, 9);
      bench('cloth').tube(line, 0.04, 4, WHITE[1] as Tone);
      line.forEach(([x, y, z], i) => bench('glow').ball(x, y - 0.24, z, 0.2, [tone('#ffb04a'), tone('#ff7a5a'), tone('#ffd87a')][i % 3] as Tone, 8, 6));
    }
    // The Czech flag: white over red, with a blue wedge at the mast.
    const cloth = bench('cloth');
    cloth.quad([[-12.5, 8.44, 0], [-14.5, 8.3, 0.2], [-14.5, 8.96, 0.2], [-12.5, 9.1, 0]], WHITE[0] as Tone, 1);
    cloth.quad([[-12.5, 7.78, 0], [-14.5, 7.64, 0.2], [-14.5, 8.3, 0.2], [-12.5, 8.44, 0]], RED, 1);
    for (const z of [0.03, -0.03]) cloth.quad([[-12.5, 7.78, z], [-13.5, 8.37, z + 0.1], [-13.5, 8.37, z + 0.1], [-12.5, 9.1, z]], tone('#24489c'), 1);
  });
}
