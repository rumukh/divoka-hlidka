import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import { FRAGMENT, quads } from './powder';

/** A sea of clouds by day, far below a way in the mountains: rocks rise out of it, and nobody sees how deep it is. */

export interface CloudLook {
  light: THREE.ColorRepresentation;
  dark: THREE.ColorRepresentation;
  /** How high its waves are. */
  swell?: number;
}

const REACH = 2600;
const CELLS = 96;

/** A wide sheet that follows the camera. Whatever stands in it is hidden below it. */
class Sheet {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

  constructor({ light, dark, swell = 5 }: CloudLook) {
    const n = CELLS + 1;
    const position = new Float32Array(n * n * 3);
    const index: number[] = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const [u, v] = [(i / CELLS) * 2 - 1, (j / CELLS) * 2 - 1];
      position.set([Math.sign(u) * Math.abs(u) ** 2.2 * REACH, 0, Math.sign(v) * Math.abs(v) ** 2.2 * REACH], (j * n + i) * 3);
      if (i < CELLS && j < CELLS) {
        const a = j * n + i;
        index.push(a, a + n, a + 1, a + 1, a + n, a + n + 1);
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setIndex(index);
    const waves = /* glsl */ `
      uniform float uSwell;
      float waves(vec2 p) {
        float a = textureLod(uNoise, p * 0.0013 + uTime * 0.0003, 0.0).r, b = textureLod(uNoise, p * 0.0034 - uTime * 0.0005, 0.0).g;
        return ((a - 0.5) * 1.6 + (b - 0.5) * 0.6) * uSwell;
      }
      // Round heads like those of a cauliflower.
      float heads(vec2 p) {
        float c = texture2D(uNoise, p * 0.0052 + uTime * 0.0006).r, d = texture2D(uNoise, p * 0.0137 - uTime * 0.001).g;
        return c * 15.0 + d * 4.5;
      }`;
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      name: 'clouds',
      uniforms: { ...shared(), uLight: { value: new THREE.Color(light) }, uDark: { value: new THREE.Color(dark) }, uSwell: { value: swell } },
      vertexShader: /* glsl */ `
        varying vec3 vW;
        ${GLSL_SHARED}
        ${waves}
        void main() {
          vec4 w = modelMatrix * vec4(position, 1.0);
          w.y += waves(w.xz) * smoothstep(1100.0, 300.0, length(position.xz));
          vW = w.xyz;
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW;
        ${GLSL_SHARED}
        ${GLSL_HAZE}
        ${waves}
        uniform vec3 uLight, uDark;
        void main() {
          vec3 ray = vW - cameraPosition;
          float d = length(ray);
          vec3 dir = ray / d;
          float e = 5.0 + d * 0.016, near = exp(-d * 0.001);
          vec2 p = vW.xz;
          float h = waves(p) + heads(p) * near;
          vec3 N = normalize(vec3(h - waves(p + vec2(e, 0.0)) - heads(p + vec2(e, 0.0)) * near, e * 0.7, h - waves(p + vec2(0.0, e)) - heads(p + vec2(0.0, e)) * near));
          float crest = smoothstep(-6.0, 9.0, h - 9.5);
          float lit = clamp(dot(N, uMoonDir) * 0.55 + 0.45, 0.0, 1.0);
          vec3 c = mix(uDark * (uAmbientTop * 1.25 + uMoonColor * 0.2), uLight * (uAmbientTop * 1.15 + uMoonColor * 0.6), smoothstep(0.1, 1.05, lit * 0.6 + crest * 0.45));
          // Against the light their edges glow.
          float toSun = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z))), 0.0);
          c += uMoonColor * pow(toSun, 9.0) * (0.04 + 0.16 * crest);
          float far = 1.0 - exp(-uHaze.x * d);
          c = mix(c, hazeColor(dir), max(far * 0.8, smoothstep(500.0, 2000.0, d)));
          gl_FragColor = vec4(c, 1.0);
        }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
  }

  update(camera: THREE.Camera, level: number): void {
    // In whole steps, so that the waves do not crawl through the sheet.
    this.mesh.position.set(Math.round(camera.position.x / 8) * 8, level, Math.round(camera.position.z / 8) * 8);
  }
}

export interface Bank {
  /** Way position, distance to the right, world height, and size. */
  s: number;
  x: number;
  y: number;
  size: number;
}

/** Single soft clouds in the light, in pieces of the way. */
class Banks {
  readonly group = new THREE.Group();
  private readonly pieces: { mesh: THREE.Mesh; from: number; to: number }[] = [];

  constructor(path: FlightPath, all: readonly Bank[], color: THREE.ColorRepresentation, private readonly long = 150) {
    const random = new Random('banks');
    const v = new THREE.Vector3();
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared(), uColor: { value: new THREE.Color(color) } },
      transparent: true,
      depthWrite: false,
      vertexShader: /* glsl */ `
        attribute vec4 aPlace; attribute float aSeed; varying vec2 vP; varying vec3 vW; varying vec4 vC; varying float vSeed;
        uniform vec3 uColor; uniform float uTime;
        void main() {
          vP = position.xy; vSeed = aSeed;
          vec3 p = aPlace.xyz + vec3(sin(uTime * 0.05 + aSeed * 40.0) * 3.0, sin(uTime * 0.11 + aSeed * 60.0) * 0.8, cos(uTime * 0.04 + aSeed * 30.0) * 3.0);
          vW = p;
          vec4 m = viewMatrix * vec4(p, 1.0);
          float a = (aSeed - 0.5) * 0.9;
          m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * vec2(1.4, 0.82) * aPlace.w;
          // One never flies through them.
          vC = vec4(uColor, 0.95 * smoothstep(aPlace.w * 0.7, aPlace.w * 2.0, -m.z) * (1.0 - smoothstep(520.0, 760.0, -m.z)));
          gl_Position = projectionMatrix * m;
        }`,
      // They stand in the mist, not behind it.
      fragmentShader: FRAGMENT.replace('atmosphere(c, vW, vec3(0.0, 1.0, 0.0))', 'mix(c * 0.86, hazeColor(normalize(vW - cameraPosition)), 1.0 - exp(-uHaze.x * distance(vW, cameraPosition)))'),
    });
    const parts = new Map<number, Bank[]>();
    for (const bank of all) {
      const k = Math.floor(bank.s / long);
      parts.set(k, [...(parts.get(k) ?? []), bank]);
    }
    for (const [k, some] of parts) {
      const g = quads(some.length);
      const place = new Float32Array(some.length * 4);
      const seed = new Float32Array(some.length);
      some.sort((a, b) => b.s - a.s).forEach(({ s, x, y, size }, i) => {
        path.point(s, x, 0, v);
        place.set([v.x, y, v.z, size], i * 4);
        seed[i] = random.next();
      });
      g.setAttribute('aPlace', new THREE.InstancedBufferAttribute(place, 4));
      g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 1));
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      // What is farther away is drawn first.
      mesh.renderOrder = 20 - k * 0.01;
      this.group.add(mesh);
      this.pieces.push({ mesh, from: k * long, to: (k + 1) * long });
    }
  }

  update(s: number): void {
    for (const { mesh, from, to } of this.pieces) mesh.visible = to > s - this.long && from < s + 560;
  }

  dispose(): void {
    for (const { mesh } of this.pieces) mesh.geometry.dispose();
    (this.pieces[0]?.mesh.material as THREE.Material | undefined)?.dispose();
  }
}

export class SeaOfClouds {
  readonly group = new THREE.Group();
  private readonly sheet: Sheet;
  private readonly banks: Banks;

  /** `level`: its world height. `banks`: clouds that stand out of it. */
  constructor(path: FlightPath, private readonly level: number, look: CloudLook, banks: readonly Bank[]) {
    this.sheet = new Sheet(look);
    this.banks = new Banks(path, banks, look.light);
    this.group.add(this.sheet.mesh, this.banks.group);
  }

  update(s: number, camera: THREE.Camera): void {
    this.sheet.update(camera, this.level);
    this.banks.update(s);
  }

  dispose(): void {
    this.sheet.mesh.geometry.dispose();
    this.sheet.mesh.material.dispose();
    this.banks.dispose();
  }
}
