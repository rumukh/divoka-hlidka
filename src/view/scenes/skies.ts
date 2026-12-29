import * as THREE from 'three';

import { fbm } from '../../core/noise';
import type { FlightPath } from '../../core/path';
import type { Random } from '../../core/rng';
import { GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import type { Mood } from '../scenery';
import { NO_MIRROR } from '../scatter';
import type { SkyLook } from '../sky';

/** What all flights high above the valley have in common: clouds, the sea of clouds below, first light, lightning and rain. */

export interface Puff {
  p: THREE.Vector3;
  size: number;
  /** Place in its cloud: 0 = foot, 1 = top. */
  lift: number;
}

export interface CloudTones {
  light: THREE.ColorRepresentation;
  dark: THREE.ColorRepresentation;
  /** Light that comes from below or from the horizon. */
  glow: THREE.ColorRepresentation;
}

/** Light, sky and clouds at one time of the night. */
export interface Hour {
  mood: Mood;
  sky: SkyLook;
  clouds: CloudTones;
  /** Strength of the first light at the horizon. */
  light: number;
}

const mixA = new THREE.Color();
const mixB = new THREE.Color();

function mixed<T extends object>(a: T, b: T, t: number): T {
  const result: Record<string, unknown> = {};
  for (const [key, from] of Object.entries(a)) {
    const to = (b as Record<string, unknown>)[key];
    result[key] = typeof from === 'number' && typeof to === 'number' ? from + (to - from) * t : `#${mixA.set(from as string).lerp(mixB.set(to as string), t).getHexString()}`;
  }
  return result as T;
}

/** What lies between two times: 0 = the first, 1 = the second. */
export const between = (a: Hour, b: Hour, t: number): Hour => ({
  mood: mixed(a.mood, b.mood, t),
  sky: mixed(a.sky, b.sky, t),
  clouds: mixed(a.clouds, b.clouds, t),
  light: a.light + (b.light - a.light) * t,
});

/** For what is drawn right after the sky and before everything solid, but blends with it. */
export const BEHIND_ALL = {
  blending: THREE.CustomBlending,
  blendSrc: THREE.SrcAlphaFactor,
  blendDst: THREE.OneMinusSrcAlphaFactor,
  depthWrite: false,
  depthTest: false,
} as const;

/** Places inside clouds that can light up at the same time. */
const FLASHES = 3;
const MOST = 1100;

const tmp = new THREE.Vector3();
const side = new THREE.Vector3();
const tone = new THREE.Color();

export const GLSL_FLASH = /* glsl */ `
uniform vec4 uFlashAt[${FLASHES}]; uniform vec3 uFlashColor; uniform float uFlashNear;
/** Lightning inside the clouds; w = strength. The closer it is, the smaller the place that it lights up. */
vec3 flashes(vec3 p, float reach) {
  float sum = 0.0;
  for (int i = 0; i < ${FLASHES}; i++) sum += uFlashAt[i].w * exp(-distance(p, uFlashAt[i].xyz) * max(reach, uFlashNear / (1.0 + distance(cameraPosition, uFlashAt[i].xyz))));
  return uFlashColor * sum;
}`;

/** Needs the shared uniforms, GLSL_HAZE and GLSL_FLASH. SOFT: how soft the edges are; large puffs close to the camera need more of it. */
export const GLSL_PUFF = /* glsl */ `
#ifndef SOFT
#define SOFT 0.0
#endif
/** A puff of cloud, shaded like a soft ball. at: place in the card (-1 to 1); along: where the x axis of the card points on the screen; lift: place in its cloud, 0 = foot, 1 = top. */
vec4 puff(vec2 at, vec2 along, vec3 centre, float size, float lift, float seed, vec3 light, vec3 dark, vec3 glow, float hazed) {
  float r = length(at);
  vec2 q = at * 0.23 + seed * vec2(7.0, 3.1);
  float n = mix(texture2D(uNoise, q + uTime * 0.0035).r, texture2D(uNoise, q * 2.6 - uTime * 0.006).g, 0.4 - 0.18 * SOFT);
  float body = 1.0 - r + (n - 0.5) * 0.95;
  float a = smoothstep(0.1 - 0.06 * SOFT, 0.5 + 0.22 * SOFT, body) * smoothstep(1.0, 0.8, r);
  vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
  vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
  vec3 back = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
  vec2 e = at + (vec2(n, texture2D(uNoise, q.yx * 1.3).r) - 0.5) * 0.8;
  e = vec2(e.x * along.x - e.y * along.y, e.x * along.y + e.y * along.x);
  vec3 N = normalize(right * e.x + up * e.y + back * sqrt(max(1.0 - dot(e, e), 0.03)));
  vec3 p = centre + (right * at.x + up * at.y) * size;
  vec3 ray = p - cameraPosition;
  float d = length(ray);
  vec3 dir = ray / d;
  float facing = dot(N, uMoonDir) * 0.5 + 0.5;
  // Neighbouring puffs have to melt into one cloud: the shape comes from the place in the cloud, too.
  float shade = facing * 0.42 + N.y * 0.24 + n * 0.3 + (lift - 0.5) * 0.42 + 0.14;
  vec3 c = mix(dark, light, smoothstep(0.08, 0.98, shade)) * (0.62 + 0.62 * n);
  c += glow * (0.25 + 0.75 * smoothstep(0.3, -0.7, N.y)) * (1.0 - 0.55 * lift) * (0.5 + n * 0.6);
  // Silver lining towards the moon.
  float toMoon = max(dot(dir, uMoonDir), 0.0);
  c += uMoonColor * (pow(toMoon, 5.0) * 0.85 + 0.1) * mix(0.3, 1.0, smoothstep(0.75, 0.2, body)) * 0.55;
  c += flashes(p, 0.017) * (0.35 + 1.1 * n);
  vec3 l = uSparkPos - p;
  c += uSparkColor * uSparkPower * 0.4 / (1.0 + 0.1 * dot(l, l));
  return vec4(mix(c, hazeColor(dir), hazeAmount(cameraPosition, dir, d) * hazed), a);
}`;
/** Lightning for everything made of cloud: up to three places glow, each for itself. */
export class Flashes {
  readonly uniforms;
  private readonly power = new Float32Array(FLASHES);
  private readonly age = new Float32Array(FLASHES).fill(9);
  private readonly long = new Float32Array(FLASHES).fill(1);
  private next = 0;

  /**
   * `near`: the closer lightning strikes, the smaller the place that it lights up, or else it would fill the
   * picture. With 3, at most about a tenth of the picture gets clearly brighter at once; 0 = no limit.
   */
  constructor(near = 0) {
    this.uniforms = {
      uFlashAt: { value: Array.from({ length: FLASHES }, () => new THREE.Vector4(0, 0, 0, 0)) },
      uFlashColor: { value: new THREE.Color('#b9b0ff') },
      uFlashNear: { value: near },
    };
  }

  /** `long`: seconds until it is gone. Short ones flicker, long ones only swell. */
  fire(at: THREE.Vector3, power: number, long = 0.7): void {
    const i = this.next;
    this.next = (this.next + 1) % FLASHES;
    (this.uniforms.uFlashAt.value[i] as THREE.Vector4).set(at.x, at.y, at.z, 0);
    this.power[i] = power;
    this.age[i] = 0;
    this.long[i] = long;
  }

  update(dt: number): void {
    for (let i = 0; i < FLASHES; i++) {
      const age = (this.age[i] = (this.age[i] as number) + dt);
      const t = age / (this.long[i] as number);
      const v = this.uniforms.uFlashAt.value[i] as THREE.Vector4;
      if (t >= 1) {
        v.w = 0;
        continue;
      }
      const rise = Math.min(1, t * 9);
      const quick = (this.long[i] as number) < 1.2 ? 0.7 + 0.3 * Math.sin(age * 47) * Math.sin(age * 23) : 1;
      v.w = (this.power[i] as number) * rise * (1 - t) ** 1.6 * quick;
    }
  }
}

/** Puffs of cloud: flat cards shaded like soft balls, sorted from far to near. */
export class Clouds {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.InstancedBufferAttribute;
  private readonly kind: THREE.InstancedBufferAttribute;
  private readonly order: Uint32Array;
  private readonly distance: Float32Array;
  private readonly seeds: Float32Array;
  private readonly uniforms;
  private clock = 0;

  constructor(
    private readonly puffs: readonly Puff[],
    flashes: Flashes,
    tones: CloudTones,
    private readonly visible = 560,
    /** Puffs closer than this fade away, so that the hero never flies blind. */
    near: readonly [number, number] = [7, 34],
  ) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const count = Math.max(1, Math.min(puffs.length, MOST));
    this.place = new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4);
    this.kind = new THREE.InstancedBufferAttribute(new Float32Array(count * 2), 2);
    this.place.setUsage(THREE.DynamicDrawUsage);
    this.kind.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPlace', this.place);
    g.setAttribute('aKind', this.kind);
    g.instanceCount = 0;
    this.order = new Uint32Array(puffs.length);
    this.distance = new Float32Array(puffs.length);
    this.seeds = Float32Array.from(puffs, (_, i) => (i * 0.61803) % 1);
    this.uniforms = {
      ...shared(),
      ...flashes.uniforms,
      uLight: { value: new THREE.Color(tones.light) },
      uDark: { value: new THREE.Color(tones.dark) },
      uGlow: { value: new THREE.Color(tones.glow) },
      uThin: { value: 0 },
      uHazed: { value: 0.88 },
      uNear: { value: new THREE.Vector2(...near) },
    };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace; attribute vec2 aKind; uniform float uTime;
          varying vec2 vP; varying vec3 vC; varying float vR; varying vec2 vK;
          void main() {
            vP = position.xy; vR = aPlace.w; vK = aKind;
            float s = aKind.y * 6.2831;
            vC = aPlace.xyz + vec3(sin(uTime * 0.1 + s * 3.0), sin(uTime * 0.13 + s * 1.7) * 0.6, 0.0) * 1.5;
            vec4 m = viewMatrix * vec4(vC, 1.0);
            m.xy += position.xy * aPlace.w * vec2(1.16, 0.94);
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vC; varying float vR; varying vec2 vK;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          ${GLSL_FLASH}
          ${GLSL_PUFF}
          uniform vec3 uLight, uDark, uGlow; uniform float uThin, uHazed; uniform vec2 uNear;
          void main() {
            if (dot(vP, vP) > 1.0) discard;
            vec4 c = puff(vP, vec2(1.0, 0.0), vC, vR, vK.x, vK.y, uLight, uDark, uGlow, uHazed);
            float a = c.a * smoothstep(uNear.x, uNear.y, distance(vC, cameraPosition)) * (1.0 - uThin) * 0.94;
            if (a < 0.004) discard;
            gl_FragColor = vec4(c.rgb, a);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 15;
    this.mesh.layers.set(NO_MIRROR);
    this.mesh.userData.own = true;
  }

  /** 0 = as they are, 1 = gone. */
  set thin(value: number) {
    this.uniforms.uThin.value = value;
  }

  /** How much of the haze takes hold of them; a landmark far away needs less. */
  set haze(value: number) {
    this.uniforms.uHazed.value = value;
  }

  tint(tones: CloudTones, k: number): void {
    const u = this.uniforms;
    u.uLight.value.lerp(tone.set(tones.light), k);
    u.uDark.value.lerp(tone.set(tones.dark), k);
    u.uGlow.value.lerp(tone.set(tones.glow), k);
  }

  update(dt: number, camera: THREE.PerspectiveCamera): void {
    this.clock -= dt;
    if (this.clock > 0) return;
    this.clock = 0.11;
    const { x: cx, y: cy, z: cz } = camera.position;
    const { x: fx, y: fy, z: fz } = camera.getWorldDirection(tmp);
    side.setFromMatrixColumn(camera.matrixWorld, 0);
    const wide = Math.tan((camera.fov * Math.PI) / 360) * camera.aspect * 1.25;
    let n = 0;
    for (let i = 0; i < this.puffs.length; i++) {
      const { p, size } = this.puffs[i] as Puff;
      const dx = p.x - cx;
      const dy = p.y - cy;
      const dz = p.z - cz;
      const ahead = dx * fx + dy * fy + dz * fz;
      if (ahead < -size || ahead > this.visible) continue;
      if (Math.abs(dx * side.x + dy * side.y + dz * side.z) > Math.max(0, ahead) * wide + size * 1.3 + 14) continue;
      this.distance[i] = ahead;
      this.order[n++] = i;
    }
    const list = this.order.subarray(0, n).sort((a, b) => (this.distance[b] as number) - (this.distance[a] as number));
    // Too many: the farthest are left out.
    const count = Math.min(n, this.place.count);
    const start = n - count;
    const place = this.place.array as Float32Array;
    const kind = this.kind.array as Float32Array;
    for (let k = 0; k < count; k++) {
      const i = list[start + k] as number;
      const { p, size, lift } = this.puffs[i] as Puff;
      place[k * 4] = p.x;
      place[k * 4 + 1] = p.y;
      place[k * 4 + 2] = p.z;
      place[k * 4 + 3] = size;
      kind[k * 2] = lift;
      kind[k * 2 + 1] = this.seeds[i] as number;
    }
    for (const [attribute, size] of [[this.place, 4], [this.kind, 2]] as const) {
      attribute.clearUpdateRanges();
      attribute.addUpdateRange(0, count * size);
      attribute.needsUpdate = true;
    }
    this.mesh.geometry.instanceCount = count;
  }
}

/** Clouds above the sea: crests, towers that grow out of it, and long veils at the height of the flight. */
export function cloudscape(path: FlightPath, rng: Random, level: number, amount: number, beyond = 460): Puff[] {
  const puffs: Puff[] = [];
  const end = path.length + beyond;
  const at = (s: number, x: number, y: number): THREE.Vector3 => {
    const p = new THREE.Vector3();
    path.point(s, x, y, p);
    return p;
  };
  for (let i = 0; i < end * 0.3 * amount; i++) {
    const p = at(rng.range(-80, end), rng.range(-1, 1) * 260, 0);
    p.y = level + rng.range(-7, 5) + 6 * fbm(p.x * 0.008, p.z * 0.008, 1, 2);
    puffs.push({ p, size: rng.range(18, 38), lift: rng.range(0.15, 0.55) });
  }
  for (let i = 0; i < end * 0.017 * amount; i++) {
    const s = rng.range(-20, end);
    const x = rng.range(75, 300) * (rng.chance(0.5) ? 1 : -1);
    const foot = at(s, x, 0).setY(level - 6);
    const tall = rng.range(26, 100) * (0.6 + Math.abs(x) / 380);
    const n = Math.round(6 + tall / 5);
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const wide = (15 + tall * 0.3) * (1 - t * 0.6);
      puffs.push({ p: new THREE.Vector3(foot.x + rng.range(-wide, wide), foot.y + t * tall + rng.range(-4, 4), foot.z + rng.range(-wide, wide)), size: rng.range(15, 29) * (1 - t * 0.3), lift: 0.25 + 0.75 * t });
    }
  }
  for (let i = 0; i < path.length * 0.0075 * amount; i++) {
    const p = at(rng.range(200, path.length), rng.range(48, 150) * (rng.chance(0.5) ? 1 : -1), rng.range(-24, 30));
    const long = rng.range(14, 34);
    const n = Math.round(4 + long / 5);
    const a = rng.range(0, Math.PI);
    for (let k = 0; k < n; k++) {
      const t = (k + 0.5) / n;
      const size = rng.range(7, 13) * (0.55 + Math.sin(t * Math.PI));
      puffs.push({ p: new THREE.Vector3(p.x + Math.cos(a) * (t - 0.5) * long * 2, p.y + size * 0.35 + rng.range(-1, 1), p.z + Math.sin(a) * (t - 0.5) * long * 2), size, lift: rng.range(0.45, 0.95) });
    }
  }
  return puffs;
}
/** The endless sea of clouds below: a wide sheet that follows the camera, with slow swell. Drawn right after the sky. */
export class CloudSea {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  constructor(flashes: Flashes, tones: CloudTones, high = 15) {
    const n = 72;
    const reach = 2300;
    const position = new Float32Array((n + 1) * (n + 1) * 3);
    const index: number[] = [];
    for (let j = 0; j <= n; j++) {
      for (let i = 0; i <= n; i++) {
        const u = (i / n) * 2 - 1;
        const v = (j / n) * 2 - 1;
        position.set([Math.sign(u) * Math.abs(u) ** 2.3 * reach, 0, Math.sign(v) * Math.abs(v) ** 2.3 * reach], (j * (n + 1) + i) * 3);
        if (i < n && j < n) {
          const a = j * (n + 1) + i;
          index.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setIndex(index);
    this.uniforms = {
      ...shared(),
      ...flashes.uniforms,
      uLight: { value: new THREE.Color(tones.light) },
      uDark: { value: new THREE.Color(tones.dark) },
      uGlow: { value: new THREE.Color(tones.glow) },
      uHigh: { value: high },
      uOpen: { value: 0 },
    };
    const swell = /* glsl */ `
      uniform float uHigh;
      float swell(vec2 p) {
        float a = textureLod(uNoise, p * 0.0019 + uTime * 0.0005, 0.0).r;
        float b = textureLod(uNoise, p * 0.0061 - uTime * 0.0009, 0.0).g;
        return ((a - 0.5) * 1.3 + (b - 0.5) * 0.5) * uHigh;
      }`;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        // Far away it melts into the sky, so that there is no line at the horizon.
        ...BEHIND_ALL,
        vertexShader: /* glsl */ `
          varying vec3 vW;
          ${GLSL_SHARED}
          ${swell}
          void main() {
            vec4 w = modelMatrix * vec4(position, 1.0);
            w.y += swell(w.xz) * smoothstep(900.0, 250.0, length(position.xz));
            vW = w.xyz;
            gl_Position = projectionMatrix * (viewMatrix * w);
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          ${GLSL_FLASH}
          ${swell}
          uniform vec3 uLight, uDark, uGlow; uniform float uOpen;
          float fine(vec2 p) {
            return texture2D(uNoise, p * 0.017 + uTime * 0.0012).r * 3.6 + texture2D(uNoise, p * 0.047 - uTime * 0.002).g * 1.5;
          }
          void main() {
            vec3 ray = vW - cameraPosition;
            float d = length(ray);
            vec3 dir = ray / d;
            float e = 2.0 + d * 0.012, soft = exp(-d * 0.0016);
            vec2 p = vW.xz;
            float h = swell(p) + fine(p) * soft;
            float hx = swell(p + vec2(e, 0.0)) + fine(p + vec2(e, 0.0)) * soft;
            float hz = swell(p + vec2(0.0, e)) + fine(p + vec2(0.0, e)) * soft;
            vec3 N = normalize(vec3(h - hx, e * 0.8, h - hz));
            float crest = smoothstep(-0.35 * uHigh, 0.45 * uHigh, h - 2.4);
            float facing = dot(N, normalize(uMoonDir + vec3(0.0, 0.25, 0.0))) * 0.5 + 0.5;
            vec3 c = mix(uDark, uLight, smoothstep(0.12, 0.95, facing * 0.62 + crest * 0.5 - 0.08));
            c += uGlow * (0.3 + 0.7 * (1.0 - N.y)) * (0.55 + 0.45 * crest);
            float toMoon = max(dot(normalize(vec3(dir.x, 0.0, dir.z)), normalize(vec3(uMoonDir.x, 0.0, uMoonDir.z))), 0.0);
            c += uMoonColor * pow(toMoon, 7.0) * (0.12 + 0.5 * crest) * 0.55;
            c += flashes(vW, 0.012) * (0.4 + crest);
            float haze = hazeAmount(cameraPosition, dir, d);
            c = mix(c, hazeColor(dir), haze * 0.85);
            // It opens where it is lowest; the edges of the holes stay bright.
            float left = uOpen > 0.001 ? smoothstep(uOpen * 1.5 - 0.45, uOpen * 1.5 - 0.05, crest * 0.8 + 0.12) : 1.0;
            gl_FragColor = vec4(c, left * (1.0 - smoothstep(0.45, 0.97, 1.0 - exp(-d * 0.0019))));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -900;
    this.mesh.userData.own = true;
  }

  tint(tones: CloudTones, k: number): void {
    const u = this.uniforms;
    u.uLight.value.lerp(tone.set(tones.light), k);
    u.uDark.value.lerp(tone.set(tones.dark), k);
    u.uGlow.value.lerp(tone.set(tones.glow), k);
  }

  /** 0 = closed, 1 = only a few clouds are left. */
  set open(value: number) {
    this.uniforms.uOpen.value = value;
  }

  update(camera: THREE.Camera, level: number): void {
    // In whole steps, so that the swell does not crawl through the sheet.
    this.mesh.position.set(Math.round(camera.position.x / 6) * 6, level, Math.round(camera.position.z / 6) * 6);
  }
}

/** The first light of the day at one side of the sky, with thin bands of cloud in it. */
export class FirstLight {
  readonly mesh: THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>;
  private readonly uniforms = {
    ...shared(),
    uToward: { value: new THREE.Vector3(0, 0, -1) },
    uWarm: { value: new THREE.Color() },
    uRose: { value: new THREE.Color() },
    uPower: { value: 1 },
  };

  constructor(warm: THREE.ColorRepresentation, rose: THREE.ColorRepresentation, toward: THREE.Vector3, power = 1) {
    this.uniforms.uWarm.value.set(warm);
    this.uniforms.uRose.value.set(rose);
    this.uniforms.uToward.value.copy(toward).setY(0).normalize();
    this.uniforms.uPower.value = power;
    this.mesh = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 24),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.BackSide,
        ...BEHIND_ALL,
        vertexShader: /* glsl */ `
          varying vec3 vDir;
          void main() { vDir = position; vec4 p = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0); gl_Position = p.xyww; }`,
        fragmentShader: /* glsl */ `
          varying vec3 vDir; uniform sampler2D uNoise; uniform float uTime, uPower; uniform vec3 uToward, uWarm, uRose;
          void main() {
            vec3 d = normalize(vDir);
            float side = dot(normalize(vec3(d.x, 0.0, d.z) + 1e-5), uToward) * 0.5 + 0.5;
            float low = exp(-max(d.y, 0.0) * mix(7.5, 3.4, side));
            float near = pow(side, 5.0);
            float a = low * (0.22 + 0.78 * near);
            vec3 c = mix(uRose, uWarm, smoothstep(0.35, 1.0, low * (0.35 + 0.75 * near)));
            // Bands of thin cloud catch the light from below.
            float turn = atan(d.x, -d.z);
            float band = texture2D(uNoise, vec2(turn * 0.55 + uTime * 0.0008, d.y * 3.1)).r * 0.6 + texture2D(uNoise, vec2(turn * 1.7, d.y * 9.0 - uTime * 0.001)).g * 0.4;
            float streak = smoothstep(0.5, 0.78, band) * smoothstep(0.02, 0.1, d.y) * smoothstep(0.5, 0.16, d.y);
            c = mix(c, uWarm * 1.12, streak * 0.6);
            a = max(a, streak * (0.1 + 0.6 * pow(side, 2.5)));
            gl_FragColor = vec4(c, clamp(a * uPower, 0.0, 1.0) * smoothstep(-0.3, -0.02, d.y));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -990;
    this.mesh.userData.own = true;
  }

  set power(value: number) {
    this.uniforms.uPower.value = value;
    this.mesh.visible = value > 0.01;
  }
}

const JOINTS = 44;

/** A jagged bolt far away, drawn as a chain of glowing cards. */
export class Bolt {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private power = 0;
  private readonly position = new THREE.BufferAttribute(new Float32Array(JOINTS * 2 * 3), 3);
  private readonly side = new THREE.BufferAttribute(new Float32Array(JOINTS * 2 * 4), 4);

  constructor(color: THREE.ColorRepresentation = '#8c73ff') {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', this.position);
    g.setAttribute('aSide', this.side);
    const index: number[] = [];
    for (let i = 0; i < JOINTS - 1; i++) if (i !== 27) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { uPower: { value: 0 }, uColor: { value: new THREE.Color(color) } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aSide; varying float vX;
          void main() {
            vX = aSide.w;
            vec4 a = viewMatrix * vec4(position, 1.0), b = viewMatrix * vec4(position + aSide.xyz, 1.0);
            vec2 d = normalize(b.xy - a.xy + vec2(1e-5, 0.0));
            a.xy += vec2(-d.y, d.x) * aSide.w * 5.0;
            gl_Position = projectionMatrix * a;
          }`,
        fragmentShader: /* glsl */ `
          varying float vX; uniform float uPower; uniform vec3 uColor;
          void main() { float x = abs(vX); gl_FragColor = vec4((vec3(3.0) * smoothstep(0.13, 0.05, x) + uColor * 1.6 * pow(1.0 - x, 3.0)) * uPower, 1.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 14;
    this.mesh.visible = false;
    this.mesh.userData.own = true;
  }

  strike(top: THREE.Vector3, bottom: THREE.Vector3, power = 1): void {
    const points: THREE.Vector3[] = [];
    const jag = (a: THREE.Vector3, b: THREE.Vector3, n: number, wild: number): void => {
      const off = new THREE.Vector3((Math.random() - 0.5) * wild, 0, (Math.random() - 0.5) * wild);
      for (let i = 0; i < n; i++) {
        const t = i / (n - 1);
        off.x += (Math.random() - 0.5) * wild;
        off.z += (Math.random() - 0.5) * wild;
        points.push(a.clone().lerp(b, t).addScaledVector(off, Math.sin(t * Math.PI)));
      }
    };
    const long = top.distanceTo(bottom);
    jag(top, bottom, 28, long * 0.12);
    const fork = points[11] as THREE.Vector3;
    jag(fork, fork.clone().add(new THREE.Vector3((Math.random() - 0.5) * long * 0.55, -long * 0.33, (Math.random() - 0.5) * long * 0.55)), JOINTS - 28, long * 0.07);
    points.forEach((p, i) => {
      const next = points[Math.min(points.length - 1, i + 1)] as THREE.Vector3;
      const d = i === points.length - 1 ? p.clone().sub(points[i - 1] as THREE.Vector3) : next.clone().sub(p);
      const wide = i < 28 ? 1 : 0.55;
      for (const [k, w] of [[0, -1], [1, 1]] as const) {
        this.position.setXYZ(i * 2 + k, p.x, p.y, p.z);
        this.side.setXYZW(i * 2 + k, d.x, d.y, d.z, w * wide);
      }
    });
    this.position.needsUpdate = this.side.needsUpdate = true;
    this.power = power;
    this.mesh.visible = true;
  }

  update(dt: number): void {
    if (!this.mesh.visible) return;
    this.power = Math.max(0, this.power - dt * 2.3);
    const flicker = this.power * (0.55 + 0.45 * Math.sin(this.power * 60));
    (this.mesh.material.uniforms.uPower as THREE.IUniform).value = flicker * (this.power > 0.35 ? 1.4 : 0.3);
    this.mesh.visible = this.power > 0.02;
  }
}

/** Streaks of rain around the camera, or grains of hail. They lean against the flight, which makes it feel fast. */
export class Rain {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  /** `shape`: how wide and how long a streak is, compared with rain. */
  constructor(count: number, color: THREE.ColorRepresentation, span = 46, shape: readonly [wide: number, tall: number] = [1, 1]) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(count * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    this.uniforms = { ...shared(), uColor: { value: new THREE.Color(color) }, uSpan: { value: span }, uFall: { value: new THREE.Vector3(0, -38, 0) }, uShape: { value: new THREE.Vector2(...shape) }, uMoved: { value: new THREE.Vector3() }, uPower: { value: 1 } };
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uSpan; uniform vec2 uShape; uniform vec3 uFall, uMoved; varying vec2 vP; varying float vA;
          void main() {
            vP = position.xy;
            // Drops fill a box around the camera and come in again at the other side.
            vec3 p = (fract(aSeed.xyz + (uMoved - cameraPosition) / uSpan) - 0.5) * uSpan + cameraPosition;
            vec3 streak = uFall * 0.045 * (0.6 + 0.8 * aSeed.w) * uShape.y;
            float d = distance(p, cameraPosition);
            vA = smoothstep(uSpan * 0.5, uSpan * 0.24, d) * smoothstep(2.0, 7.0, d);
            vec4 a = viewMatrix * vec4(p, 1.0), b = viewMatrix * vec4(p - streak, 1.0);
            vec2 along = normalize(b.xy / max(0.1, -b.z) - a.xy / max(0.1, -a.z) + vec2(1e-5, 0.0));
            vec4 m = mix(a, b, position.y);
            m.xy += vec2(-along.y, along.x) * position.x * (0.012 + 0.0011 * d) * uShape.x;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying float vA; uniform vec3 uColor; uniform float uPower;
          void main() { gl_FragColor = vec4(uColor * uPower * vA * (1.0 - vP.x * vP.x) * sin(vP.y * 3.1416), 1.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 42;
    this.mesh.userData.own = true;
  }

  update(dt: number, power: number, camera: THREE.Camera): void {
    this.mesh.visible = power > 0.01;
    const u = this.uniforms;
    // Seen from the camera, the drops come towards it as fast as it flies.
    tmp.subVectors(camera.position, this.last).divideScalar(Math.max(dt, 1e-3));
    this.last.copy(camera.position);
    if (tmp.lengthSq() < 90 * 90) this.speed.lerp(tmp, 1 - Math.exp(-dt * 5));
    u.uPower.value = power;
    u.uFall.value.set(-this.speed.x * 0.7, -38 - this.speed.y * 0.7, -this.speed.z * 0.7);
    u.uMoved.value.y = (u.uMoved.value.y - 38 * dt) % u.uSpan.value;
  }
  private readonly last = new THREE.Vector3();
  private readonly speed = new THREE.Vector3();
}

/** A layer of billows that melt into each other: xy = slope, z = height (about 0 to 1). */
const GLSL_BILLOWS = /* glsl */ `
vec3 billows(vec2 p) {
  vec2 cell = floor(p), f = fract(p), slope = vec2(0.0);
  float sum = 0.0;
  for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
    vec2 g = vec2(float(i), float(j));
    float a = hash12(cell + g), b = hash12(cell + g + 71.7);
    vec2 d = f - g - 0.15 - 0.7 * vec2(a, b);
    float r = 0.62 + 0.4 * fract(a * 7.31);
    float w = exp((1.0 - dot(d, d) / (r * r)) * 5.0);
    slope += w * d / r;
    sum += w;
  }
  return vec3(slope / sum, clamp(log(sum) * 0.2, 0.0, 1.15));
}`;
/** A thundercloud as high as a mountain, seen from far away: heaps of round billows under a flat top, with lightning inside. */
export class Thunderhead {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;
  private readonly fire = [0, 0];
  private next = 1;
  private turn = 0;

  /** `at`: middle of its foot. */
  constructor(at: THREE.Vector3, wide: number, high: number, tones: CloudTones, warm: THREE.ColorRepresentation = '#ff9e78') {
    this.uniforms = {
      ...shared(),
      uLight: { value: new THREE.Color(tones.light) },
      uDark: { value: new THREE.Color(tones.dark) },
      uGlow: { value: new THREE.Color(tones.glow) },
      uWarm: { value: new THREE.Color(warm) },
      uSize: { value: new THREE.Vector2(wide / high, high) },
      /** Two places that light up: x, y in the picture, strength. */
      uFire: { value: [new THREE.Vector3(), new THREE.Vector3()] },
      uShow: { value: 1 },
    };
    const geometry = new THREE.PlaneGeometry(wide, high);
    geometry.translate(0, high / 2, 0);
    this.mesh = new THREE.Mesh(
      geometry,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        ...BEHIND_ALL,
        depthTest: true,
        vertexShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW; uniform vec2 uSize;
          void main() { vP = vec2((uv.x * 2.0 - 1.0) * uSize.x, uv.y * 2.0); vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * (viewMatrix * w); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vW;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          ${GLSL_HAZE}
          ${GLSL_BILLOWS}
          uniform vec3 uLight, uDark, uGlow, uWarm, uFire[2]; uniform vec2 uSize; uniform float uShow;
          void main() {
            // Height from 0 to 1; the billows rise slowly.
            float t = vP.y * 0.5, rise = uTime * 0.005;
            vec2 bend = vec2(texture2D(uNoise, vP * 0.11 + rise).r, texture2D(uNoise, vP * 0.1 + 0.4 - rise).r) - 0.5;
            vec2 torn = vec2(texture2D(uNoise, vP * 0.55 + 0.2).g, texture2D(uNoise, vP * 0.6 + 0.7).g) - 0.5;
            vec2 q = vP + bend * 0.5 + torn * 0.09;
            float flat_ = smoothstep(0.62, 0.9, t);
            // Under the flat top the billows are drawn out sideways.
            vec2 s = q * mix(vec2(1.0), vec2(0.42, 1.25), flat_) - vec2(0.0, rise * 4.0);
            vec3 a = billows(s * 1.7), b = billows(s * 3.7 + 3.7 + a.xy * 0.35), c = billows(s * 8.3 + 9.1 + b.xy * 0.3);
            float fine = texture2D(uNoise, s * 0.9 + rise).g;
            float wide = uSize.x * (0.57 - 0.31 * smoothstep(0.05, 0.6, t) + 0.55 * smoothstep(0.6, 0.94, t));
            float inside = min((wide - abs(vP.x + 0.12 * sin(t * 4.0) - 0.1)) * 1.5, (0.95 - t) * 7.0);
            float edge = inside + (a.z - 0.6) * 0.6 + (b.z - 0.6) * 0.32 + (c.z - 0.6) * 0.14 + (fine - 0.5) * 0.2;
            float alpha = smoothstep(0.0, 0.16 + 0.3 * flat_, edge) * smoothstep(0.02, 0.24, t + 0.05 * a.z) * uShow;
            if (alpha < 0.004) discard;
            vec3 n = normalize(vec3(a.xy * 0.95 + b.xy * 0.6 + c.xy * 0.34 + torn * 0.35, 0.75));
            float hollow = smoothstep(0.25, 1.1, a.z * 0.5 + b.z * 0.34 + c.z * 0.2 + (fine - 0.5) * 0.3);
            // The moon stands above it on one side, the first light comes from the other, far below.
            float moon = smoothstep(-0.35, 1.0, dot(n, normalize(vec3(-0.5, 0.75, 0.45)))), dawn = smoothstep(-0.1, 1.0, dot(n, normalize(vec3(0.93, -0.2, 0.3))));
            float thick = smoothstep(0.0, 1.0, inside);
            vec3 col = mix(uDark, uLight, moon * (0.25 + 0.75 * hollow) * (0.4 + 0.6 * smoothstep(0.05, 0.95, t))) * (0.62 + 0.5 * hollow);
            col += uWarm * dawn * (0.5 - 0.32 * t) * (0.4 + 0.6 * hollow) * (1.0 - 0.6 * thick);
            col += uGlow * (1.0 - t) * 0.35 * (0.4 + 0.6 * hollow);
            // Its edges shine where they are thin.
            col += uMoonColor * smoothstep(0.42, 0.04, edge) * (0.22 + 0.45 * smoothstep(0.4, -0.9, vP.x)) * 0.5;            for (int i = 0; i < 2; i++) {
              float d = length((vP - uFire[i].xy) * vec2(0.85, 1.0));
              col += vec3(0.72, 0.62, 1.35) * uFire[i].z * (exp(-d * 2.6) * (0.25 + 1.1 * hollow) + exp(-d * 9.0) * 0.8 * (1.0 - a.z * 0.5));
            }
            vec3 dir = normalize(vW - cameraPosition);
            col = mix(col, hazeColor(dir), 0.12 + 0.5 * smoothstep(0.34, 0.0, t));
            gl_FragColor = vec4(col, alpha);
          }`,
      }),
    );
    this.mesh.position.copy(at);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -880;
    this.mesh.userData.own = true;
  }

  /** How much of it can be seen, 0 to 1. */
  set show(value: number) {
    this.uniforms.uShow.value = value;
    this.mesh.visible = value > 0.01;
  }

  /** Returns the strength of a flash that starts right now, else 0. */
  update(dt: number, camera: THREE.Camera, gentle: boolean): number {
    if (!this.mesh.visible) return 0;
    const { mesh } = this;
    mesh.rotation.y = Math.atan2(camera.position.x - mesh.position.x, camera.position.z - mesh.position.z);
    const fire = this.uniforms.uFire.value;
    let struck = 0;
    this.next -= dt;
    if (this.next < 0) {
      this.next = (gentle ? 4 : 1.2) + Math.random() * 3.5;
      const i = this.turn++ % 2;
      const t = 0.2 + Math.random() * 0.65;
      (fire[i] as THREE.Vector3).set((Math.random() - 0.5) * this.uniforms.uSize.value.x * 0.6, t * 2, 0);
      this.fire[i] = 1;
      struck = 0.5 + Math.random() * 0.5;
    }
    fire.forEach((place, i) => {
      const left = (this.fire[i] = Math.max(0, (this.fire[i] as number) - dt / (gentle ? 2.4 : 0.85)));
      // Swells in calm mode, flickers otherwise.
      place.z = gentle ? 0.7 * Math.sin(Math.min(1, left) * Math.PI) : left ** 1.5 * 1.5 * (0.6 + 0.4 * Math.sin(left * 41) * Math.sin(left * 17));
    });
    return struck;
  }
}