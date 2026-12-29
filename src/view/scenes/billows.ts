import * as THREE from 'three';

import { emptyFrame, type FlightPath } from '../../core/path';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { NO_MIRROR } from '../scatter';
import type { Mood } from '../scenery';
import { type CloudTones, type Flashes, GLSL_FLASH, GLSL_PUFF } from './skies';

/**
 * Tunnels and rooms inside a cloud. The cloud is one mesh that travels with the hero: the shape of every place
 * along the way lies in a small texture, one line for every two units, and the billows are made by the shader.
 * So they can also turn around the way, as in a hurricane.
 */

export interface CloudRoom {
  /** Free space between the corridor and the cloud: at the sides, above and below. */
  margin: number;
  roof: number;
  floor: number;
  /** How far the billows bulge into this space. */
  deep: number;
  /** 0 = closed, 1 = the roof is open to the sky, 2 = only the ground is left, 3 = nothing. */
  open?: number;
  /** 0 = billows that stand still, 1 = bands that race around the way. */
  whirl?: number;
  /** Size of the puffs in front of the cloud, 0 = none. */
  wisps?: number;
  tones: CloudTones;
  mood: Mood;
}

/** Units between two lines, and how many units before the start the cloud begins. */
const GRID = 2;
const BEFORE = 40;
const TEXELS = 7;
const AROUND = 72;
/** The cloud right behind the camera is not drawn. */
const BEHIND = 34;
/** Puffs in front of the cloud: distance between two along the way, and how many are drawn. */
const GAP = 0.6;
const PUFFS = 440;

const GLSL_ROWS = /* glsl */ `
uniform highp sampler2D uRows; uniform float uLast, uSpin;
vec4 row(int j, int k) { return texelFetch(uRows, ivec2(k, clamp(j, 0, int(uLast))), 0); }
/** Distance of the cloud from the middle of the way in a direction. */
float reach(float c, float s, float wide, float up, float down) {
  float b = s > 0.0 ? up : down;
  return pow(pow(abs(c / wide), 2.4) + pow(abs(s / b), 2.4), -0.41667);
}
/** How much of the sky is seen there. \`up\`: sine of the direction. */
float sky(float open, float up) {
  float from = open < 1.0 ? mix(1.4, 0.5, open) : open < 2.0 ? mix(0.5, -0.6, open - 1.0) : mix(-0.6, -1.5, open - 2.0);
  return smoothstep(from - 0.25, from + 0.25, up);
}`;

/** How far a billow bulges, 0 to about 1. `turn`: direction in turns; `s`: place on the way. */
const GLSL_BULGE = /* glsl */ `
float lumps(vec2 p) {
  float a = textureLod(uNoise, p, 0.0).b, b = textureLod(uNoise, p * 3.0 + vec2(0.37, 0.11), 0.0).b, m = textureLod(uNoise, p + 0.5, 0.0).r;
  return (1.0 - a * a) * 0.56 + (1.0 - b * b) * 0.26 + m * 0.42 - 0.14;
}
float bands(float turn, float s) {
  float t = turn - uTime * uSpin;
  vec2 q = vec2(t + s * 0.0035, t + s * 0.021);
  float a = textureLod(uNoise, q, 0.0).r, b = textureLod(uNoise, q * vec2(2.0, 3.0) + 0.3, 0.0).g;
  return a * 0.85 + b * 0.3 - 0.08;
}
float bulge(float turn, float s, float whirl) {
  float h = whirl < 0.99 ? lumps(vec2(turn, s * 0.008 + uTime * 0.0007)) : 0.0;
  return whirl > 0.01 ? mix(h, bands(turn, s), whirl) : h;
}`;

export class CloudTunnel {
  readonly group = new THREE.Group();
  private readonly walls: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly wisps: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly rows: THREE.DataTexture;
  private readonly data: Float32Array;
  private readonly count: number;
  private readonly uniforms;

  constructor(
    private readonly path: FlightPath,
    room: (s: number) => CloudRoom,
    flashes: Flashes,
    options: {
      /** Behind this place the cloud ends in a wide mouth. */
      end?: number;
      /** Up to this place it is a face with a mouth, seen from outside. */
      mouth?: number;
      /** Turns per second of a whirl. */
      spin?: number;
      beyond?: number;
      density?: number;
    } = {},
  ) {
    const { end = Infinity, mouth = -Infinity, beyond = 160 } = options;
    this.count = Math.min(4096, Math.ceil((path.length + BEFORE + beyond) / GRID));
    this.data = new Float32Array(this.count * TEXELS * 4);
    this.fill(room, mouth, end);
    this.rows = new THREE.DataTexture(this.data, TEXELS, this.count, THREE.RGBAFormat, THREE.FloatType);
    this.rows.needsUpdate = true;
    this.uniforms = {
      ...shared(),
      ...flashes.uniforms,
      uRows: { value: this.rows },
      uLast: { value: this.count - 1 },
      uSpin: { value: options.spin ?? 0.1 },
      uFirst: { value: 0 },
      uFront: { value: 0 },
      /** Where most of the light comes from. */
      uKey: { value: new THREE.Vector3(0, 1, 0) },
    };
    this.walls = this.makeWalls();
    this.wisps = this.makeWisps(Math.round(PUFFS * Math.min(1, options.density ?? 1)));
    this.group.add(this.walls, this.wisps);
  }

  // ----------------------------------------------------------------------------- the shape

  private fill(room: (s: number) => CloudRoom, mouth: number, end: number): void {
    const { path, count, data } = this;
    const f = emptyFrame();
    /** margin, roof, floor, deep, open, whirl, wisps, light, dark, glow */
    const FIELDS = 16;
    let values = new Float32Array(count * FIELDS);
    const color = new THREE.Color();
    for (let j = 0; j < count; j++) {
      const s = j * GRID - BEFORE;
      const r = room(Math.min(Math.max(s, 0), path.length - 1));
      const o = j * FIELDS;
      values.set([r.margin, r.roof, r.floor, r.deep, r.open ?? 0, r.whirl ?? 0, r.wisps ?? 1], o);
      color.set(r.tones.light).toArray(values, o + 7);
      color.set(r.tones.dark).toArray(values, o + 10);
      color.set(r.tones.glow).toArray(values, o + 13);
    }
    // One room passes gradually into the next.
    const span = 6;
    for (let pass = 0; pass < 3; pass++) {
      const next = new Float32Array(values.length);
      for (let k = 0; k < FIELDS; k++) {
        let sum = 0;
        const get = (j: number): number => values[Math.min(count - 1, Math.max(0, j)) * FIELDS + k] as number;
        for (let j = -span; j <= span; j++) sum += get(j);
        for (let j = 0; j < count; j++) {
          next[j * FIELDS + k] = sum / (2 * span + 1);
          sum += get(j + span + 1) - get(j - span);
        }
      }
      values = next;
    }
    for (let j = 0; j < count; j++) {
      const s = j * GRID - BEFORE;
      path.frame(s, f);
      const v = values.subarray(j * FIELDS, (j + 1) * FIELDS) as unknown as [number, number, number, number, number, number, number, number, number, number, number, number, number, number, number, number];
      // The mouths are as wide as a mountain.
      const flare = 190 * (THREE.MathUtils.smoothstep(mouth + 46 - s, 0, 60) ** 2 + THREE.MathUtils.smoothstep(s - end, 0, 90) ** 2);
      const deep = v[3] * (1 + flare * 0.02);
      const o = j * TEXELS * 4;
      data.set([f.px, f.py, f.pz, s], o);
      data.set([f.rx, f.ry, f.rz, f.width + v[0] + flare], o + 4);
      data.set([f.ux, f.uy, f.uz, f.height + v[1] + flare * 0.8], o + 8);
      data.set([f.tx, f.ty, f.tz, f.height + v[2] + flare * 0.8], o + 12);
      data.set([v[7], v[8], v[9], deep], o + 16);
      data.set([v[10], v[11], v[12], Math.max(v[4], 3 * THREE.MathUtils.smoothstep(s - end, 0, 90), 1.7 * THREE.MathUtils.smoothstep(mouth + 26 - s, 0, 40))], o + 20);
      data.set([v[5], v[6] * (flare > 4 ? 0 : 1), 0, 0], o + 24);
    }
    // How fast it gets wider or narrower.
    for (let j = 0; j < count; j++) {
      const wide = (k: number): number => data[Math.min(count - 1, Math.max(0, k)) * TEXELS * 4 + 7] as number;
      data[j * TEXELS * 4 + 26] = (wide(j + 1) - wide(j - 1)) / (2 * GRID);
    }
  }

  /** A place on the cloud and the way back to the middle; `turn`: 0 = right, 0.25 = up. `share`: 1 = on its deepest places. */
  at(s: number, turn: number, share = 1, out = new THREE.Vector3()): THREE.Vector3 {
    const j = Math.min(this.count - 1, Math.max(0, Math.round((s + BEFORE) / GRID))) * TEXELS * 4;
    const d = this.data;
    const get = (k: number): number => d[j + k] as number;
    const cos = Math.cos(turn * Math.PI * 2);
    const sin = Math.sin(turn * Math.PI * 2);
    const b = sin > 0 ? get(11) : get(15);
    const r = (Math.abs(cos / get(7)) ** 2.4 + Math.abs(sin / b) ** 2.4) ** (-1 / 2.4) * share;
    return out.set(get(0) + (get(4) * cos + get(8) * sin) * r, get(1) + (get(5) * cos + get(9) * sin) * r, get(2) + (get(6) * cos + get(10) * sin) * r);
  }

  /** 0 = closed, 1 = open to the sky. */
  open(s: number): number {
    const j = Math.min(this.count - 1, Math.max(0, Math.round((s + BEFORE) / GRID)));
    return this.data[j * TEXELS * 4 + 23] as number;
  }

  // ----------------------------------------------------------------------------- the meshes

  private makeWalls(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
    const offsets: number[] = [];
    let k = 0;
    // Dense near the hero, wide apart in the distance.
    for (const [step, times] of [[1, 72], [2, 56], [4, 44]] as const) for (let i = 0; i < times; i++, k += step) offsets.push(k);
    const n = AROUND + 1;
    const position = new Float32Array(offsets.length * n * 3);
    const index: number[] = [];
    offsets.forEach((offset, j) => {
      for (let i = 0; i <= AROUND; i++) {
        position.set([offset, i / AROUND, 0], (j * n + i) * 3);
        if (j + 1 < offsets.length && i < AROUND) {
          const a = j * n + i;
          index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
        }
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(position, 3));
    g.setIndex(index);
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        side: THREE.DoubleSide,
        // Blends with the sky at its torn edges; everything else is drawn later.
        blending: THREE.CustomBlending,
        blendSrc: THREE.SrcAlphaFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `
          uniform float uFirst;
          varying vec3 vW, vN, vAlong, vLight, vDark; varying vec4 vT; varying float vO;
          ${GLSL_SHARED}
          ${GLSL_ROWS}
          ${GLSL_BULGE}
          void main() {
            int j = int(uFirst + position.x + 0.5);
            vec4 r0 = row(j, 0), r1 = row(j, 1), r2 = row(j, 2), r3 = row(j, 3), r4 = row(j, 4), r5 = row(j, 5), r6 = row(j, 6);
            float turn = position.y, a = turn * 6.2831853, c = cos(a), s = sin(a);
            float r = reach(c, s, r1.w, r2.w, r3.w), b = s > 0.0 ? r2.w : r3.w;
            vec3 out_ = r1.xyz * c + r2.xyz * s;
            vec2 g = normalize(vec2(sign(c) * pow(abs(c * r / r1.w), 1.4) / r1.w, sign(s) * pow(abs(s * r / b), 1.4) / b));
            vec3 inward = -(r1.xyz * g.x + r2.xyz * g.y), across = r2.xyz * g.x - r1.xyz * g.y;
            float whirl = r6.x, deep = r4.w;
            float h = bulge(turn, r0.w, whirl), hx = bulge(turn + 0.012, r0.w, whirl), hs = bulge(turn, r0.w + 1.5, whirl);
            vec3 p = r0.xyz + out_ * (r - deep * h);
            float dx = deep * (hx - h) / (0.0754 * r), ds = deep * (hs - h) / 1.5 - r6.z;
            vN = normalize(inward - across * dx - r3.xyz * ds);
            vW = p; vAlong = r3.xyz; vLight = r4.rgb; vDark = r5.rgb;
            vT = vec4(turn, r0.w, whirl, h);
            vO = sky(r5.w, s);
            gl_Position = projectionMatrix * (viewMatrix * vec4(p, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vAlong, vLight, vDark; varying vec4 vT; varying float vO;
          uniform vec3 uKey; uniform float uSpin;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          ${GLSL_FLASH}
          void main() {
            vec3 ray = vW - cameraPosition;
            float d = length(ray);
            vec3 dir = ray / d;
            vec2 p = vec2(vT.x - (vT.z > 0.5 ? uTime * uSpin : 0.0), vT.y * 0.008 + uTime * 0.0007);
            // Soft shadows on it; in a whirl they are long streaks.
            float f = vT.z > 0.5 ? texture2D(uNoise, p * vec2(2.0, 5.0) + p.x * vec2(0.0, 1.0)).r * 0.6 + texture2D(uNoise, p * vec2(5.0, 13.0) + p.x * vec2(0.0, 3.0)).g * 0.4 : texture2D(uNoise, p * 3.0).r * 0.6 + texture2D(uNoise, p * 7.0).g * 0.4;
            float gone = vO + (f - 0.5) * 0.5;
            float alpha = 1.0 - smoothstep(0.42, 0.62, gone);
            if (alpha < 0.01) discard;
            vec3 N = normalize(vN);
            float high = vT.w, facing = max(-dot(N, dir), 0.0), lit = dot(N, uKey) * 0.5 + 0.5;
            float shade = lit * 0.42 + high * 0.44 + (f - 0.5) * 0.5 - 0.06;
            vec3 c = mix(vDark, vLight, smoothstep(0.1, 0.98, shade) * 0.82) * (0.7 + 0.5 * f);
            float toMoon = max(dot(dir, uMoonDir), 0.0);
            c += uMoonColor * vO * (0.12 + pow(toMoon, 4.0)) * 0.7;
            // Light from inside shows most where the cloud is thin.
            c += flashes(vW, 0.034) * (1.5 - high) * (0.35 + 0.9 * f);
            c += (lampLight(vW, N) * 0.75 + sparkLight(vW, N) * 0.6) * (0.4 * vLight + 0.35);
            // The edges of a billow are thin: what is behind it shines through.
            vec3 far_ = hazeColor(dir);
            c = mix(c, far_, 0.45 * pow(1.0 - facing, 3.0) * smoothstep(8.0, 60.0, d));
            gl_FragColor = vec4(atmosphere(c, vW, N), alpha);
          }`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = -800;
    mesh.userData.own = true;
    return mesh;
  }

  /** Puffs give the cloud its soft shape; the mesh only closes it behind them. They are always in order, the farthest first. */
  private makeWisps(count: number): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    g.setAttribute('aIndex', new THREE.InstancedBufferAttribute(Float32Array.from({ length: count }, (_, i) => i), 1));
    g.instanceCount = count;
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        defines: { GAP: (GAP * PUFFS) / count, SOFT: '1.0' },
        transparent: true,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute float aIndex; uniform float uFront;
          varying vec2 vP, vAlong; varying vec3 vC, vLight, vDark, vK; varying float vR;
          ${GLSL_SHARED}
          ${GLSL_NOISE}
          ${GLSL_ROWS}
          void main() {
            float n = uFront - aIndex, s = n * float(GAP);
            int j = int((s + ${BEFORE.toFixed(1)}) / ${GRID.toFixed(1)});
            vec4 r0 = row(j, 0), r1 = row(j, 1), r2 = row(j, 2), r3 = row(j, 3), r4 = row(j, 4), r5 = row(j, 5), r6 = row(j, 6);
            float h1 = hash11(n * 1.37 + 3.1), h2 = hash11(n * 2.91 + 7.7), h3 = hash11(n * 4.13 + 1.9);
            float a = (h1 + uTime * uSpin * r6.x * (0.9 + 0.5 * h2)) * 6.2831853, c = cos(a), q = sin(a);
            float r = reach(c, q, r1.w, r2.w, r3.w) - r4.w * 0.5 * h2;
            float size = (0.62 + 0.75 * h3 * h3) * r4.w * 1.35 * r6.y * step(sky(r5.w, q), 0.3);
            vP = position.xy; vR = size; vLight = r4.rgb; vDark = r5.rgb;
            vC = r0.xyz + (r1.xyz * c + r2.xyz * q) * r;
            float d = distance(vC, cameraPosition);
            // Deep ones are dark, those in front are light.
            vK = vec3(0.12 + 0.76 * h2, h3, size > 0.05 ? smoothstep(6.0, 30.0, d) : 0.0);
            vec4 m = viewMatrix * vec4(vC, 1.0);
            // In a whirl they are drawn out in the direction in which it turns.
            vec2 t = (viewMatrix * vec4(r2.xyz * c - r1.xyz * q, 0.0)).xy;
            float long_ = length(t) * r6.x;
            vAlong = normalize(mix(vec2(1.0, 0.0), t * sign(t.x + 0.001), step(0.05, long_)) + vec2(1e-4, 0.0));
            vec2 wide = mix(vec2(1.16, 0.94), vec2(1.0 + 0.75 * long_, 0.62), r6.x) * size * step(0.001, vK.z) * position.xy;
            m.xy += vAlong * wide.x + vec2(-vAlong.y, vAlong.x) * wide.y;
            gl_Position = projectionMatrix * m;
            // Not cut off by the wall right behind them.
            vec4 front = projectionMatrix * (m + vec4(0.0, 0.0, min(size * 2.4, -m.z * 0.6), 0.0));
            gl_Position.z = front.z / front.w * gl_Position.w;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP, vAlong; varying vec3 vC, vLight, vDark, vK; varying float vR;
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          ${GLSL_FLASH}
          ${GLSL_PUFF}
          void main() {
            if (dot(vP, vP) > 1.0 || vK.z < 0.01) discard;
            vec4 c = puff(vP, vAlong, vC, vR, vK.x, vK.y, vLight, vDark, vec3(0.0), 0.95);
            float a = c.a * vK.z * 0.88;
            if (a < 0.004) discard;
            gl_FragColor = vec4(c.rgb + lampLight(vC, normalize(cameraPosition - vC)) * 0.3, a);
          }`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 15;
    mesh.layers.set(NO_MIRROR);
    mesh.userData.own = true;
    return mesh;
  }

  // ----------------------------------------------------------------------------------------

  /** `key`: direction from which most of the light comes. */
  update(s: number, dt: number, key: THREE.Vector3): void {
    const u = this.uniforms;
    // Whole steps, so that distant places keep their shape.
    u.uFirst.value = Math.floor((s - BEHIND + BEFORE) / GRID / 4) * 4;
    u.uFront.value = Math.floor((s - 20) / ((GAP * PUFFS) / this.wisps.geometry.instanceCount)) + this.wisps.geometry.instanceCount;
    u.uKey.value.lerp(key, 1 - Math.exp(-dt * 1.5)).normalize();
  }

  dispose(): void {
    this.rows.dispose();
  }
}
