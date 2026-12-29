import * as THREE from 'three';

import { Random } from '../../core/rng';
import { GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';

/** What has been written into the snow: footprints of animals and hunters, grooves of sledges and skis. Flat pictures close above the ground. */

export type Track = 'hare' | 'fox' | 'deer' | 'boot' | 'paw';
const KINDS: readonly Track[] = ['hare', 'fox', 'deer', 'boot', 'paw'];

let atlas: THREE.CanvasTexture | null = null;

/** One column for each kind. Red: how deep the snow is pressed, green: the light rim on one side. */
function prints(): THREE.CanvasTexture {
  if (atlas) return atlas;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size * KINDS.length;
  canvas.height = size;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.fillStyle = '#000';
  c.fillRect(0, 0, canvas.width, size);
  c.globalCompositeOperation = 'lighter';
  const oval = (x: number, y: number, rx: number, ry: number, turn = 0): void => {
    for (const [color, dx, dy, grow] of [['rgba(0,255,0,0.5)', 3, 4, 5], ['rgba(255,0,0,0.35)', 0, 0, 3], ['rgba(255,0,0,0.6)', 0, 0, 0]] as const) {
      c.fillStyle = color;
      c.beginPath();
      c.ellipse(x + dx, y + dy, rx + grow, ry + grow, turn, 0, 7);
      c.fill();
    }
  };
  const draw: Record<Track, (x: number) => void> = {
    // Two long hind feet beside each other in front, two small ones behind each other.
    hare(x) {
      oval(x + 40, 34, 9, 24, 0.12);
      oval(x + 88, 34, 9, 24, -0.12);
      oval(x + 60, 84, 8, 11);
      oval(x + 68, 110, 8, 11);
    },
    fox(x) {
      oval(x + 64, 78, 15, 13);
      for (const [dx, dy, a] of [[-22, 54, -0.3], [-8, 38, -0.1], [8, 38, 0.1], [22, 54, 0.3]] as const) oval(x + 64 + dx, dy, 7.5, 12, a);
    },
    deer(x) {
      oval(x + 52, 64, 10, 32, 0.14);
      oval(x + 76, 64, 10, 32, -0.14);
    },
    boot(x) {
      oval(x + 64, 44, 24, 34);
      oval(x + 64, 100, 18, 20);
    },
    paw(x) {
      oval(x + 64, 82, 24, 19);
      for (const [dx, dy, a] of [[-32, 54, -0.5], [-13, 32, -0.15], [13, 32, 0.15], [32, 54, 0.5]] as const) oval(x + 64 + dx, dy, 10, 14, a);
    },
  };
  KINDS.forEach((kind, i) => draw[kind](i * size));
  atlas = new THREE.CanvasTexture(canvas);
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.anisotropy = 8;
  return atlas;
}

const FRAGMENT = (pattern: string): string => /* glsl */ `
  varying vec2 vT; varying vec3 vW; varying float vA;
  ${GLSL_SHARED}
  ${GLSL_ATMOSPHERE}
  uniform sampler2D tMap;
  void main() {
    vec2 m = ${pattern};
    float a = max(m.x * 0.85, m.y * 0.75) * vA * (1.0 - smoothstep(70.0, 130.0, distance(vW, cameraPosition)));
    if (a < 0.02) discard;
    float shadow = moonShadow(vW, vec3(0.0, 1.0, 0.0));
    vec3 light = ambientLight(vec3(0.0, 1.0, 0.0)) * 1.5;
    vec3 deep = vec3(0.6, 0.74, 1.0) * light * 0.86, rim = vec3(0.95, 0.97, 1.0) * (light + uMoonColor * 1.1 * shadow);
    vec3 c = mix(rim, deep, smoothstep(0.0, 0.35, m.x));
    gl_FragColor = vec4(atmosphere(c, vW, vec3(0.0, 1.0, 0.0)), a);
  }`;

const VERTEX = /* glsl */ `
  attribute float aFade; varying vec2 vT; varying vec3 vW; varying float vA;
  void main() {
    vT = uv; vA = aFade;
    vec4 p = vec4(position, 1.0);
    #ifdef USE_INSTANCING
      p = instanceMatrix * p;
    #endif
    vec4 w = modelMatrix * p;
    vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w);
  }`;

const material = (fragment: string, map: THREE.Texture | null): THREE.ShaderMaterial =>
  new THREE.ShaderMaterial({
    uniforms: { ...shared(), tMap: { value: map } },
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
    vertexShader: VERTEX,
    fragmentShader: fragment,
  });

/** Gives the world position of a place on the ground. */
export type Ground = (s: number, x: number, out: THREE.Vector3) => THREE.Vector3;

export interface Trace {
  kind: Track;
  /** The way they went: way positions and distances to the right. */
  line: readonly (readonly [s: number, x: number])[];
  /** Distance between two prints, their size, and how far left and right are apart. */
  step?: number;
  size?: number;
  apart?: number;
}

const USUAL: Readonly<Record<Track, { step: number; size: number; apart: number }>> = {
  hare: { step: 2.6, size: 1.05, apart: 0 },
  fox: { step: 0.8, size: 0.34, apart: 0.05 },
  deer: { step: 1.15, size: 0.42, apart: 0.16 },
  boot: { step: 1.5, size: 0.95, apart: 0.42 },
  paw: { step: 0.85, size: 0.5, apart: 0.2 },
};

/** Many footprints as one mesh. */
export function footprints(traces: readonly Trace[], ground: Ground): THREE.Mesh {
  const random = new Random('prints');
  const position: number[] = [];
  const uv: number[] = [];
  const fade: number[] = [];
  const index: number[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const ahead = new THREE.Vector3();
  const corner = new THREE.Vector3();
  for (const { kind, line, ...own } of traces) {
    const { step, size, apart } = { ...USUAL[kind], ...own };
    const curve = new THREE.CatmullRomCurve3(line.map(([s, x]) => new THREE.Vector3(s, 0, x)));
    const count = Math.max(2, Math.round(curve.getLength() / step));
    const column = KINDS.indexOf(kind);
    for (let i = 0; i <= count; i++) {
      const t = i / count;
      const p = curve.getPointAt(t);
      const q = curve.getPointAt(Math.min(1, t + 0.01));
      const o = curve.getPointAt(Math.max(0, t - 0.01));
      const [ds, dx] = [q.x - o.x, q.z - o.z];
      const n = Math.hypot(ds, dx) || 1;
      const side = (i % 2 ? 1 : -1) * apart + random.range(-0.04, 0.04);
      const [s, x] = [p.x + (-dx / n) * side + random.range(-0.06, 0.06), p.z + (ds / n) * side];
      ground(s, x, a);
      ground(s + (ds / n) * 0.4, x + (dx / n) * 0.4, b);
      ahead.subVectors(b, a).normalize();
      const [rx, rz] = [-ahead.z, ahead.x];
      const first = position.length / 3;
      for (const [u, v] of [[-1, 1], [1, 1], [1, -1], [-1, -1]] as const) {
        corner.copy(a).addScaledVector(ahead, v * size).add(b.set(rx * u * size, 0, rz * u * size));
        position.push(corner.x, corner.y + 0.05, corner.z);
        uv.push((column + 0.5 + u * 0.49) / KINDS.length, 0.5 + v * 0.49);
        fade.push(Math.min(1, i / 3, (count - i) / 3 + 0.2));
      }
      index.push(first, first + 3, first + 1, first + 1, first + 3, first + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, material(FRAGMENT('texture2D(tMap, vT).rg'), prints()));
  mesh.renderOrder = 3;
  mesh.userData.own = true;
  return mesh;
}

/** The tracks she leaves herself. The oldest prints disappear when there are too many. */
export class OwnTracks {
  readonly mesh: THREE.InstancedMesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly fade: THREE.InstancedBufferAttribute;
  private readonly last = { s: Number.NaN, x: 0 };
  private next = 0;
  private readonly a = new THREE.Vector3();
  private readonly b = new THREE.Vector3();
  private readonly side = new THREE.Vector3();
  private readonly up = new THREE.Vector3();
  private readonly m = new THREE.Matrix4();

  constructor(
    private readonly ground: Ground,
    /** Hops of a squirrel: the long hind feet land in front of the small ones. */
    private readonly look: { kind: Track; step: number; size: number } = { kind: 'hare', step: 2, size: 0.56 },
    count = 90,
  ) {
    const g = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2);
    const uv = g.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setX(i, (KINDS.indexOf(look.kind) + 0.01 + uv.getX(i) * 0.98) / KINDS.length);
    this.fade = new THREE.InstancedBufferAttribute(new Float32Array(count), 1).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    g.setAttribute('aFade', this.fade);
    this.mesh = new THREE.InstancedMesh(g, material(FRAGMENT('texture2D(tMap, vT).rg'), prints()), count);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 3;
  }

  /** `touches`: she runs on snow now. */
  update(s: number, x: number, touches: boolean): void {
    const { last, a, b, side, up, m, mesh, fade, ground, look } = this;
    const [ds, dx] = [s - last.s, x - last.x];
    const far = Math.hypot(ds, dx);
    if (!touches || !(far < 8)) {
      last.s = touches ? s : Number.NaN;
      last.x = x;
      return;
    }
    if (far < look.step) return;
    last.s = s;
    last.x = x;
    ground(s, x, a);
    ground(s + ds / far, x + dx / far, b).sub(a).normalize();
    side.set(-b.z, 0, b.x).normalize();
    up.crossVectors(side, b);
    m.makeBasis(side.multiplyScalar(look.size), up, b.multiplyScalar(-look.size)).setPosition(a.x, a.y + 0.04, a.z);
    mesh.setMatrixAt(this.next, m);
    fade.setX(this.next, 0.85);
    this.next = (this.next + 1) % mesh.count;
    // The oldest ones slowly fill with snow.
    for (let i = 0; i < 12; i++) fade.setX((this.next + i) % mesh.count, fade.getX((this.next + i) % mesh.count) * 0.8);
    mesh.instanceMatrix.needsUpdate = fade.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
    this.mesh.dispose();
  }
}

/** Two grooves side by side: runners of a sledge, or skis. `line`: distances to the right at way positions; `wide`: how far they are apart. */
export function grooves(line: readonly (readonly [s: number, x: number])[], wide: number, ground: Ground): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(line.map(([s, x]) => new THREE.Vector3(s, 0, x)));
  const count = Math.round(curve.getLength() / 1.2);
  const position: number[] = [];
  const uv: number[] = [];
  const fade: number[] = [];
  const index: number[] = [];
  const v = new THREE.Vector3();
  for (let i = 0; i <= count; i++) {
    const p = curve.getPointAt(i / count);
    for (const side of [-1, 1]) {
      ground(p.x, p.z + side * wide, v);
      position.push(v.x, v.y + 0.05, v.z);
      uv.push(side, i * 1.2);
      fade.push(Math.min(1, i / 6, (count - i) / 6));
    }
    if (i < count) {
      const q = i * 2;
      index.push(q, q + 1, q + 2, q + 1, q + 3, q + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aFade', new THREE.Float32BufferAttribute(fade, 1));
  g.setIndex(index);
  g.computeBoundingSphere();
  // A groove at both sides of the middle, with a rim that has been pushed up.
  const mesh = new THREE.Mesh(g, material(FRAGMENT(`vec2(smoothstep(0.17, 0.06, abs(abs(vT.x) - 0.55) + 0.02 * sin(vT.y * 2.3)), 0.8 * smoothstep(0.1, 0.0, abs(abs(vT.x) - 0.55 - 0.2 * sign(vT.x)))) * (0.75 + 0.25 * texture2D(uNoise, vT * vec2(0.3, 0.05)).g)`), null));
  mesh.renderOrder = 2;
  mesh.userData.own = true;
  return mesh;
}
