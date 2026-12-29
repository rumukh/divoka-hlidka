import * as THREE from 'three';

import type { Land } from '../../../round/land';
import { RIDE_SPEED } from '../../../round/rounds/station';
import type { Assets } from '../../assets';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import { transform } from '../../scatter';
import { type Lamp, type Lamps, materialName, type MoonShadow, surface } from '../../surface';

/** The world that runs past the mail train: its ground, and everything that stands beside the rails. The train itself lies still on the way. */

/** A thing beside the rails: where it stands. No colour = its own. */
export interface Stand {
  x: number;
  y?: number;
  turn?: number;
  scale?: number | [number, number, number];
  color?: string | THREE.Color;
}

export interface RowOptions {
  model: string;
  /** Distance between two of them, and where the first one is counted from. */
  every: number;
  shift?: number;
  /** Where number `n` stands, `at` = its place on the line; null = here is none. `luck(k)` gives always the same numbers for it, 0 to 1. */
  where: (at: number, n: number, luck: (k: number) => number) => Stand | null;
  /** How far ahead it can be seen. */
  view?: number;
  /** Leaves that take the colour of the stand. */
  dry?: boolean;
  /** A lamp on it: height above its foot, colour. */
  light?: { y: number; x?: number; color: string; radius: number; power: number };
}

interface Row extends Required<Pick<RowOptions, 'every' | 'where' | 'view'>> {
  shift: number;
  seed: number;
  light: RowOptions['light'] | null;
  parts: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[];
}

const BEHIND = 46;
const hash = (n: number, k: number, seed: number): number => {
  const v = Math.sin(n * 127.1 + k * 311.7 + seed * 74.7) * 43758.5453;
  return v - Math.floor(v);
};

export class Passing {
  readonly group = new THREE.Group();
  private readonly rows: Row[] = [];
  private readonly lights: Lamp[] = [];
  private readonly m = new THREE.Matrix4();
  private readonly at = new THREE.Vector3();
  private readonly color = new THREE.Color();

  constructor(
    private readonly assets: Assets,
    private readonly land: Land,
    lamps: Lamps,
    private readonly shadow: MoonShadow | null,
    /** Height of the rails. */
    private readonly base: number,
  ) {
    for (let i = 0; i < 6; i++) this.lights.push(lamps.add({ position: new THREE.Vector3(0, -9999, 0), color: new THREE.Color(0, 0, 0), radius: 20, flicker: 0 }));
  }

  add({ model, every, shift = 0, where, view = 230, dry = false, light }: RowOptions): void {
    const most = Math.ceil((view + BEHIND) / every) + 2;
    const parts = this.assets.parts(model).map(({ geometry, material, matrix }) => {
      const name = materialName(material);
      const mesh = new THREE.InstancedMesh(geometry, surface(name, dry ? 'dry' : ''), most);
      if (dry) mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(most * 3).fill(1), 3);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.userData.tinted = dry && (name === 'leaf' || name === 'skin');
      this.group.add(mesh);
      if (this.shadow && ['stone', 'wood', 'roof', 'leaf'].includes(name)) this.shadow.casters.add(mesh);
      return { mesh, matrix };
    });
    this.rows.push({ every, shift, where, view, seed: this.rows.length + 1, light: light ?? null, parts });
  }

  /** `s`: where she is; `gone`: how far the train has come. */
  update(s: number, gone: number): void {
    const { land, m, at, color, lights, base } = this;
    const near: { d: number; row: Row; at: THREE.Vector3 }[] = [];
    for (const row of this.rows) {
      const { every, shift, where, view, seed, parts, light } = row;
      const first = Math.ceil((s - BEHIND + gone - shift) / every);
      const last = Math.floor((s + view + gone - shift) / every);
      let i = 0;
      for (let n = first; n <= last; n++) {
        const place = n * every + shift;
        const stand = where(place, n, (k) => hash(n, k, seed));
        if (!stand) continue;
        const way = place - gone;
        const { x, y = 0, turn = 0, scale = 1 } = stand;
        land.path.point(way, x, 0, at);
        const matrix = transform(at.x, base + y, at.z, turn - land.path.heading(way), scale);
        for (const part of parts) {
          part.mesh.setMatrixAt(i, m.multiplyMatrices(matrix, part.matrix));
          if (part.mesh.userData.tinted) part.mesh.setColorAt(i, color.set(stand.color ?? '#ffffff'));
        }
        if (light && Math.abs(way - s) < 70) near.push({ d: Math.abs(way - s - 8), row, at: new THREE.Vector3(at.x, base + y + light.y, at.z) });
        i++;
      }
      for (const { mesh } of parts) {
        mesh.count = i;
        mesh.visible = i > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      }
    }
    near.sort((a, b) => a.d - b.d);
    lights.forEach((lamp, i) => {
      const found = near[i];
      if (!found) {
        lamp.position.set(0, -9999, 0);
        return;
      }
      const { light } = found.row;
      if (!light) return;
      lamp.position.copy(found.at);
      lamp.radius = light.radius;
      lamp.color.set(light.color).multiplyScalar(light.power);
    });
  }

  dispose(): void {
    for (const { parts } of this.rows) for (const { mesh } of parts) mesh.dispose();
  }
}

/** Heights of the ground beside the rails: [from the middle of the train, below the rails]. */
const PROFILE = [[-96, 7], [-76, 3.6], [-58, 1], [-42, -0.9], [-30, -1.5], [-22, -1.6], [-16, -1.4], [-12, -1.1], [-9, -1.3], [-6.6, -1.35], [-4.6, -0.95], [-3.4, -0.5], [0, -0.45], [3.4, -0.5], [4.6, -0.95], [7, -1.3], [9.8, -1.05], [11.2, -0.5], [14.6, -0.45], [18, -0.5], [19.4, -0.95], [22, -1.4], [30, -1.5], [42, -0.7], [58, 1.4], [76, 4.4], [96, 8.6]] as const;
/** Middle of the second track. */
export const SECOND = 14.6;

/** Fields, gravel and sleepers that flow away below the train. */
export class Ground {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly gone = { value: 0 };
  private readonly fast = { value: 0 };
  private readonly white = { value: 0 };

  constructor(land: Land, from: number, to: number, base: number) {
    const position: number[] = [];
    const line: number[] = [];
    const normal: number[] = [];
    const index: number[] = [];
    const n = PROFILE.length;
    const v = new THREE.Vector3();
    const rows = Math.ceil((to - from) / 6);
    for (let j = 0; j <= rows; j++) {
      const s = from + j * 6;
      PROFILE.forEach(([x, y], i) => {
        land.path.point(s, x, 0, v);
        position.push(v.x, base + y, v.z);
        line.push(s, x);
        const [a, b] = [PROFILE[Math.max(0, i - 1)] as readonly [number, number], PROFILE[Math.min(n - 1, i + 1)] as readonly [number, number]];
        const slope = (b[1] - a[1]) / (b[0] - a[0]);
        const l = Math.hypot(slope, 1);
        const heading = land.path.heading(s);
        normal.push((-slope / l) * Math.cos(heading), 1 / l, (-slope / l) * Math.sin(heading));
        if (j < rows && i < n - 1) {
          const q = j * n + i;
          index.push(q, q + 1, q + n, q + 1, q + n + 1, q + n);
        }
      });
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    g.setAttribute('aLine', new THREE.Float32BufferAttribute(line, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uGone: this.gone, uFast: this.fast, uWhite: this.white },
        vertexShader: /* glsl */ `
          attribute vec2 aLine; varying vec3 vW, vN; varying vec2 vL;
          void main() { vW = position; vN = normal; vL = aLine; gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.0)); }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN; varying vec2 vL; uniform float uGone, uFast, uWhite;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          ${GLSL_ATMOSPHERE}
          /** Noise that is drawn out along the way, the more the faster it goes. */
          float streak(vec2 q, float fine) {
            float slow = texture2D(uNoise, q * fine).r;
            float quick = texture2D(uNoise, vec2(q.x * fine * 0.12, q.y * fine * 1.6)).g;
            return mix(slow, quick, uFast * 0.85);
          }
          float track(float x) { return smoothstep(4.6, 3.6, abs(x)) + smoothstep(4.6, 3.6, abs(x - ${SECOND.toFixed(1)})); }
          void main() {
            vec3 v = vW - cameraPosition;
            float d = length(v);
            float s = vL.x + uGone, x = vL.y;
            vec2 q = vec2(s, x);
            float bed = clamp(track(x), 0.0, 1.0);
            float broad = streak(q, 0.021), rough = streak(q, 0.13), fine = streak(q, 0.61);
            // Fields: dark grass, stubble, and wet earth in strips.
            float field = texture2D(uNoise, vec2(s * 0.0021, floor(x * 0.045) * 0.37)).r;
            vec3 land = mix(vec3(0.052, 0.085, 0.07), vec3(0.16, 0.12, 0.055), smoothstep(0.42, 0.62, field));
            land *= 0.65 + 0.9 * rough + 0.35 * (fine - 0.5);
            float row = 0.5 + 0.5 * sin(x * 2.6 + rough * 2.0);
            land *= mix(1.0, 0.75 + 0.5 * row, smoothstep(20.0, 34.0, abs(x)));
            vec3 stones = vec3(0.21, 0.2, 0.24) * (0.45 + 1.1 * fine) * (0.8 + 0.4 * rough);
            // Sleepers: each of them for itself as long as the train is slow, a flicker when it is fast.
            float k = fract(s / 1.62), tie = smoothstep(0.08, 0.16, k) * smoothstep(0.5, 0.42, k);
            float near = min(abs(x), abs(x - ${SECOND.toFixed(1)}));
            float wide = smoothstep(3.1, 2.95, near);
            stones = mix(stones, vec3(0.12, 0.085, 0.066) * (0.7 + 0.7 * fine), wide * mix(tie, 0.32 + 0.22 * tie, uFast));
            vec3 color = mix(land, stones, bed);
            float puddle = smoothstep(0.6, 0.68, broad) * (1.0 - bed) * (1.0 - uWhite);
            color *= 1.0 - 0.45 * puddle;
            float snow = uWhite * smoothstep(0.75 - uWhite * 0.75, 0.95 - uWhite * 0.6, rough * 0.6 + broad * 0.4 + 0.2) * (1.0 - wide * 0.5);
            color = mix(color, vec3(0.72, 0.8, 0.98) * (0.72 + 0.4 * rough), snow);
            vec3 N = normalize(vN + vec3((rough - 0.5) * 0.5, 0.0, (fine - 0.5) * 0.5) * (1.0 - puddle));
            vec3 light = ambientLight(N) * 1.55 + uMoonColor * max(dot(N, uMoonDir), 0.0) * 1.5 + lampLight(vW, N);
            vec3 lit = color * light;
            // Wet as everything tonight: it mirrors the sky and the lamps in long streaks.
            vec3 V = -v / d;
            float shine = (0.12 + 0.55 * puddle + 0.18 * bed) * (1.0 - snow);
            lit += hazeColor(reflect(-V, normalize(mix(N, vec3(0.0, 1.0, 0.0), 0.6)))) * shine * (0.3 + pow(1.0 - max(V.y, 0.0), 3.0));
            for (int i = 0; i < 8; i++) {
              vec3 l = uLampPos[i].xyz - vW;
              float far = length(l), a = clamp(1.0 - far / (uLampPos[i].w * 1.7), 0.0, 1.0);
              if (a <= 0.0) continue;
              vec3 h = normalize(l / far + V);
              lit += uLampColor[i] * a * exp(-dot(h.xz, h.xz) * 9.0) * (0.25 + 0.9 * fine) * (shine + 0.12);
            }
            gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.matrixAutoUpdate = false;
  }

  set(gone: number, speed: number, white: number): void {
    // Everything on it repeats after this distance, so that the numbers stay small.
    this.gone.value = gone % 60000;
    this.fast.value = THREE.MathUtils.smoothstep(speed / RIDE_SPEED, 0.1, 0.8);
    this.white.value = white;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
