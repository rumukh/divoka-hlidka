import * as THREE from 'three';

import type { Draft, Way } from '../../../round/round';
import { GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import { place } from '../../place';
import type { SkyLook } from '../../sky';

/**
 * Northern lights: ribbons that wander over the whole sky, and curtains of the same light close by, which carry a glider up. Both are sheets
 * that stand upright and wind; what one sees of them from below is only a matter of perspective, as it is with real ones.
 */

export const GREEN = '#3dffb0';
export const VIOLET = '#8a5cff';

/** A clear polar night. The ribbons are drawn on top of it. */
export const POLAR: SkyLook = {
  zenith: '#07072c',
  middle: '#171552',
  horizon: '#2c2f8c',
  milky: '#8f8cf0',
  auroraA: GREEN,
  auroraB: VIOLET,
  aurora: 0.35,
  stars: 1.25,
  clouds: 0,
  moonSize: 0.012,
};

/** What is mirrored in ice and snow of a sky full of northern lights, for a direction. Needs the noise texture and the time. */
export const GLSL_NORTHERN = /* glsl */ `
uniform float uFlare;
vec3 northern(vec3 d) {
  float up = max(d.y, 0.0), a = atan(d.x, -d.z);
  float flow = texture2D(uNoise, vec2(a * 0.32 + uTime * 0.012, uTime * 0.015)).r;
  float base = 0.2 + 0.5 * (texture2D(uNoise, vec2(a * 0.24 - uTime * 0.008, 0.41)).r - 0.5);
  float rays = 0.35 + 0.65 * texture2D(uNoise, vec2(a * 2.6 + flow * 0.5, uTime * 0.02)).g;
  float h = up - base;
  vec3 c = mix(vec3(0.2, 1.0, 0.66), vec3(0.5, 0.32, 1.0), smoothstep(0.15, 0.75, up));
  return c * smoothstep(0.0, 0.06, h) * exp(-max(h, 0.0) * 2.6) * rays * (0.35 + 0.9 * flow) * (1.0 + 1.4 * uFlare);
}
`;

/** 0 = quiet, 1 = the whole sky burns: for the moment in which she finds the letter from home. */
export const FLARE = { value: 0 };

// --------------------------------------------------------------------------------- the whole sky

interface RibbonLook {
  /** Where it passes: its middle, its direction (radians), how long and how high it is, in units of the height of its lower edge. */
  x: number;
  z: number;
  turn: number;
  long: number;
  tall: number;
  /** How far it winds, and how many times. */
  wind: number;
  folds: number;
  power: number;
  /** 0 = green below and violet above, 1 = violet all over. */
  violet: number;
  /** Speed. */
  pace: number;
}

const RIBBONS: readonly RibbonLook[] = [
  // Far in front, above the mountains.
  { x: -1, z: -8.5, turn: 0.15, long: 30, tall: 2.5, wind: 2.2, folds: 2.7, power: 1, violet: 0, pace: 1 },
  { x: 5, z: -6.4, turn: -0.5, long: 22, tall: 3, wind: 1.7, folds: 2.3, power: 0.8, violet: 0.75, pace: -0.8 },
  { x: -6.5, z: -5, turn: 0.8, long: 20, tall: 2.6, wind: 1.6, folds: 2.4, power: 0.75, violet: 0.3, pace: 0.7 },
  // Above her, and behind her.
  { x: -0.8, z: -2.8, turn: 0.25, long: 12, tall: 1.5, wind: 0.9, folds: 3.2, power: 0.75, violet: 0.15, pace: 0.9 },
  { x: 0.6, z: 5.5, turn: -0.15, long: 22, tall: 2, wind: 1.5, folds: 3, power: 0.8, violet: 0.2, pace: -0.6 },
  { x: 5.5, z: 0.6, turn: 1.5, long: 18, tall: 2, wind: 1.3, folds: 2.8, power: 0.75, violet: 0, pace: 0.9 },
];

/** Ribbons of light over the whole sky. They stand far behind everything else and are mirrored in water and ice. */
export class Ribbons {
  readonly group = new THREE.Group();

  constructor() {
    const along = 150;
    const up = 5;
    for (const [i, look] of RIBBONS.entries()) {
      const g = new THREE.BufferGeometry();
      const place_: number[] = [];
      const index: number[] = [];
      for (let k = 0; k <= along; k++) for (let j = 0; j <= up; j++) place_.push(k / along - 0.5, (j / up) ** 1.4, 0);
      for (let k = 0; k < along; k++) for (let j = 0; j < up; j++) {
        const q = k * (up + 1) + j;
        index.push(q, q + up + 1, q + 1, q + 1, q + up + 1, q + up + 2);
      }
      g.setAttribute('position', new THREE.Float32BufferAttribute(place_, 3));
      g.setIndex(index);
      const material = new THREE.ShaderMaterial({
        uniforms: {
          ...shared(),
          uFlare: FLARE,
          uPlace: { value: new THREE.Vector4(look.x, look.z, look.turn, look.long) },
          uShape: { value: new THREE.Vector4(look.tall, look.wind, look.folds, look.pace) },
          uLook: { value: new THREE.Vector3(look.power, look.violet, i * 3.7) },
        },
        side: THREE.DoubleSide,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          uniform vec4 uPlace, uShape; uniform vec3 uLook; uniform float uTime;
          varying vec2 vT; varying float vUp;
          void main() {
            float t = position.x, time = uTime * 0.035 * uShape.w + uLook.z;
            vT = vec2(t * uPlace.w, position.y);
            // The line over which it stands: large bends, and folds that run along it.
            float x = t * uPlace.w;
            float z = uShape.y * (sin(t * uShape.z * 3.14 + time) + 0.42 * sin(t * uShape.z * 7.7 - time * 1.7 + 1.0) + 0.16 * sin(t * uShape.z * 19.0 + time * 3.1));
            x += 0.5 * uShape.y * cos(t * uShape.z * 5.1 - time * 1.3);
            float c = cos(uPlace.z), s = sin(uPlace.z);
            vec3 p = vec3(uPlace.x + c * x - s * z, 1.0 + position.y * uShape.x, uPlace.y + s * x + c * z);
            vUp = normalize(p).y;
            vec4 q = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(p, 1.0);
            gl_Position = q.xyww;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vT; varying float vUp;
          uniform vec4 uPlace; uniform vec3 uLook; uniform float uTime, uFlare; uniform sampler2D uNoise;
          void main() {
            float v = vT.y, drift = uTime * 0.006;
            float broad = texture2D(uNoise, vec2(vT.x * 0.085 + drift + uLook.z, uTime * 0.008)).r;
            float rays = texture2D(uNoise, vec2(vT.x * 0.55 - drift * 2.0 + uLook.z, v * 0.03 + uTime * 0.012)).g;
            float fine = texture2D(uNoise, vec2(vT.x * 1.9 + drift * 3.0, v * 0.02 - uTime * 0.02)).g;
            float body = smoothstep(0.0, 0.03, v) * (0.35 + 0.65 * exp(-v * 7.0)) * exp(-v * (1.3 - 0.8 * broad)) * smoothstep(1.0, 0.45, v);
            float power = body * (0.12 + 1.15 * smoothstep(0.32, 0.72, broad)) * (0.2 + 1.2 * smoothstep(0.25, 0.8, rays)) * (0.7 + 0.6 * fine);
            // It ends softly at both sides and never reaches the horizon.
            power *= smoothstep(0.0, 0.06, vUp) * smoothstep(0.5, 0.3, abs(vT.x) / uPlace.w);
            vec3 green = vec3(0.05, 0.95, 0.48), violet = vec3(0.4, 0.14, 1.0), rose = vec3(0.8, 0.2, 0.8);
            vec3 c = mix(green, violet, clamp(uLook.y + smoothstep(0.18, 0.7, v), 0.0, 1.0));
            c = mix(c, rose, 0.35 * smoothstep(0.08, 0.0, v) * uLook.y);
            gl_FragColor = vec4(c * power * uLook.x * (1.05 + 1.3 * uFlare), 1.0);
          }`,
      });
      const mesh = new THREE.Mesh(g, material);
      mesh.frustumCulled = false;
      mesh.renderOrder = -999 + i;
      mesh.userData.own = true;
      this.group.add(mesh);
    }
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      (node.geometry as THREE.BufferGeometry).dispose();
      (node.material as THREE.Material).dispose();
    });
  }
}

// ------------------------------------------------------------------------------ the lights close by

/** Seconds that a curtain needs to come up. */
const RISES = 1.1;

interface Curtain {
  draft: Draft;
  root: THREE.Group;
  /** How much of it is there, and how far it has come up since it was woken. */
  power: number;
  high: number;
  uniforms: { uPower: THREE.IUniform<number>; uHigh: THREE.IUniform<number>; uNear: THREE.IUniform<number> };
}

/** The curtains of light in which she rises, one for every draft that looks like them. */
export class Curtains {
  readonly group = new THREE.Group();
  private readonly all: Curtain[] = [];

  constructor(way: Way) {
    for (const draft of way.drafts) {
      if (draft.look !== 'aurora') continue;
      const tall = draft.high - draft.low;
      const uniforms = { uPower: { value: 0 }, uHigh: { value: draft.woken < 0 ? 0 : 1 }, uNear: { value: 0 } };
      const root = new THREE.Group();
      const sheets = Math.min(4, 2 + Math.round((draft.halfS * draft.halfX) / 60));
      for (let i = 0; i < sheets; i++) root.add(this.sheet(draft, tall, i, sheets, uniforms));
      root.add(this.pool(draft, uniforms));
      place(root, way.land.path, draft.s, draft.x, draft.low);
      this.group.add(root);
      this.all.push({ draft, root, power: 0, high: uniforms.uHigh.value, uniforms });
    }
  }

  /** One sheet that winds across the light, from its left to its right side. */
  private sheet({ halfX, halfS }: Draft, tall: number, i: number, of: number, own: Curtain['uniforms']): THREE.Mesh {
    const along = 44;
    const up = 10;
    const g = new THREE.BufferGeometry();
    const position: number[] = [];
    const index: number[] = [];
    for (let k = 0; k <= along; k++) for (let j = 0; j <= up; j++) position.push(k / along, j / up, 0);
    for (let k = 0; k < along; k++) for (let j = 0; j < up; j++) {
      const q = k * (up + 1) + j;
      index.push(q, q + up + 1, q + 1, q + 1, q + up + 1, q + up + 2);
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setIndex(index);
    const shift = of > 1 ? (i / (of - 1)) * 2 - 1 : 0;
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared(), ...own, uFlare: FLARE, uBox: { value: new THREE.Vector4(halfX * 1.06, tall, halfS, shift * 0.52) }, uSeed: { value: i * 2.3 + halfS } },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `
        ${GLSL_SHARED}
        ${GLSL_HAZE}
        uniform vec4 uBox; uniform float uSeed, uHigh;
        varying vec4 vT; varying float vA;
        void main() {
          float t = position.x, v = position.y, time = uTime * 0.5 + uSeed;
          float x = (t * 2.0 - 1.0) * uBox.x;
          float bend = 0.5 * sin(t * 6.0 + time) + 0.24 * sin(t * 13.0 - time * 1.6 + 2.0) + 0.1 * sin(t * 29.0 + time * 2.6);
          // The higher the more it waves.
          float z = uBox.z * clamp(uBox.w + bend * (0.55 + 0.35 * v) + 0.16 * sin(v * 3.0 - time), -1.0, 1.0);
          float y = v * uBox.y * uHigh;
          vec4 w = modelMatrix * vec4(x, y, z, 1.0);
          vT = vec4(t * uBox.x * 2.0, v, y, t);
          float d = distance(w.xyz, cameraPosition);
          vA = mix(0.3, 1.0, smoothstep(4.0, 26.0, d)) * smoothstep(0.8, 4.0, d) * (1.0 - 0.6 * hazeAmount(cameraPosition, (w.xyz - cameraPosition) / d, d));
          gl_Position = projectionMatrix * (viewMatrix * w);
        }`,
      fragmentShader: /* glsl */ `
        varying vec4 vT; varying float vA;
        uniform float uPower, uNear, uFlare, uTime, uSeed; uniform sampler2D uNoise;
        void main() {
          float v = vT.y;
          float broad = texture2D(uNoise, vec2(vT.x * 0.021 + uSeed, uTime * 0.05 + uSeed)).r;
          float rays = texture2D(uNoise, vec2(vT.x * 0.085 - uTime * 0.012 + uSeed, vT.z * 0.0024 - uTime * 0.03)).g;
          float fine = texture2D(uNoise, vec2(vT.x * 0.32 + uSeed, vT.z * 0.006 - uTime * 0.14)).g;
          float edge = smoothstep(0.0, 0.16, vT.w) * smoothstep(1.0, 0.84, vT.w) * smoothstep(0.0, 0.035, v) * pow(max(1.0 - v, 0.0), 0.75);
          float a = edge * (0.18 + 0.95 * smoothstep(0.25, 0.8, broad)) * (0.35 + 0.95 * rays) * (0.7 + 0.6 * fine);
          vec3 c = mix(vec3(0.05, 1.0, 0.5), vec3(0.4, 0.16, 1.0), smoothstep(0.4, 0.95, v + 0.18 * (broad - 0.5)));
          c = mix(c, vec3(0.6, 1.0, 0.85), 0.3 * exp(-v * 16.0));
          gl_FragColor = vec4(c * a * vA * uPower * (0.5 + 0.22 * uNear + 0.5 * uFlare), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.frustumCulled = false;
    mesh.renderOrder = 40;
    mesh.userData.own = true;
    return mesh;
  }

  /** The place in the ice from which it rises: it shines before the light comes. */
  private pool({ halfX, halfS }: Draft, own: Curtain['uniforms']): THREE.Mesh {
    const g = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
    g.scale(halfX * 1.05, 1, halfS * 1.1);
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared(), ...own },
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
      vertexShader: /* glsl */ `varying vec2 vP; varying vec3 vW; void main() { vP = uv * 2.0 - 1.0; vec4 w = modelMatrix * vec4(position.x, 0.12, position.z, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; varying vec3 vW; uniform float uPower, uHigh, uTime; uniform sampler2D uNoise;
        void main() {
          float r = length(vP);
          float n = texture2D(uNoise, vW.xz * 0.03 + uTime * 0.02).r, m = texture2D(uNoise, vW.xz * 0.11 - uTime * 0.03).g;
          float veins = smoothstep(0.1, 0.0, abs(n - 0.5)) + 0.6 * smoothstep(0.08, 0.0, abs(m - 0.5));
          float a = smoothstep(1.0, 0.45, r) * (0.16 + 0.55 * veins);
          float ring = smoothstep(0.12, 0.0, abs(r - min(uHigh * 1.6, 1.4))) * (1.0 - uHigh);
          gl_FragColor = vec4(vec3(0.16, 1.0, 0.66) * (a * (0.22 + 0.78 * uPower) * step(0.001, uHigh + uPower) + ring), 1.0);
        }`,
    });
    const mesh = new THREE.Mesh(g, material);
    mesh.renderOrder = 6;
    mesh.userData.own = true;
    return mesh;
  }

  /** `clock`: time of the round. */
  update(dt: number, clock: number, s: number, x: number): void {
    for (const each of this.all) {
      const { draft, root, uniforms } = each;
      root.visible = draft.s > s - 60 && draft.s < s + 330;
      if (!root.visible) continue;
      const { cycle } = draft;
      const awake = draft.woken >= 0;
      const t = cycle ? ((((clock / cycle.period + (cycle.phase ?? 0)) % 1) + 1) % 1) * cycle.period : 0;
      const on = awake && (!cycle || t < cycle.on);
      // Before it comes back one sees it glow.
      const soon = awake && cycle && !on ? THREE.MathUtils.smoothstep(t, cycle.period - 1.1, cycle.period) * 0.45 : 0;
      each.power = THREE.MathUtils.damp(each.power, on ? 1 : 0.06 + soon, on ? 6 : 4, dt);
      each.high = awake ? Math.min(1, each.high + dt / RISES) : 0;
      uniforms.uPower.value = awake ? each.power : 0;
      uniforms.uHigh.value = each.high * each.high * (3 - 2 * each.high);
      const inside = Math.abs(s - draft.s) < draft.halfS + 2 && Math.abs(x - draft.x) < draft.halfX + 2;
      uniforms.uNear.value = THREE.MathUtils.damp(uniforms.uNear.value, inside ? 1 : 0, 4, dt);
    }
    FLARE.value = Math.max(0, FLARE.value - dt * 0.12);
  }

  dispose(): void {
    this.group.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      (node.geometry as THREE.BufferGeometry).dispose();
      (node.material as THREE.Material).dispose();
    });
  }
}
