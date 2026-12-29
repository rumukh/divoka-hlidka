import * as THREE from 'three';

import { emptyFrame, type FlightPath } from '../../core/path';
import type { Entity, Hole } from '../../game/types';
import { GLSL_ATMOSPHERE, GLSL_SHARED, LAMP_COUNT, shared } from '../globals';
import { GLSL_HOLES, holeUniform, setHoles } from '../openings';

/**
 * Whatever flows in the den: ink, thick and shiny, and sealing wax, red-hot and sluggish. Columns that burst out of the
 * floor, curtains with openings, drops, and the lakes that all of it runs into.
 */

const TAU = Math.PI * 2;

/**
 * `inky`: how ink answers to light. `thin`: how much light comes through it, `dye`: the colour of that light.
 * `molten`: wax; `heat` from 0 (set, a dark red) to 1 (as it comes out of the kettle).
 */
export const GLSL_FLUIDS = /* glsl */ `
/** Every candle nearby as a small sharp light on something wet. */
vec3 candles(vec3 p, vec3 R, float sharp) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < ${LAMP_COUNT}; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d = length(l), near = clamp(1.0 - d / (uLampPos[i].w * 1.7), 0.0, 1.0), k = max(dot(R, l / (d + 0.01)), 0.0);
    sum += uLampColor[i] * near * (smoothstep(1.0 - 0.03 / sharp, 1.0 - 0.006 / sharp, k) * 1.5 + pow(k, 20.0 * sharp) * 0.22);
  }
  return sum;
}
vec3 inky(vec3 p, vec3 N, float thin, vec3 dye) {
  vec3 V = normalize(cameraPosition - p), R = reflect(-V, N);
  float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 4.0);
  vec3 lamps = lampLight(p, N);
  vec3 c = vec3(0.006, 0.008, 0.045) * (0.6 + ambientLight(N) * 1.6 + lamps + sparkLight(p, N));
  c += dye * thin * (0.34 + 0.22 * dot(lamps, vec3(0.4)));
  vec3 room = mix(uAmbientBottom, uAmbientTop, R.y * 0.5 + 0.5) * 0.9 + uHazeLow * 0.35;
  c = mix(c, room, fresnel * 0.8);
  c += candles(p, R, 1.0) + uMoonColor * smoothstep(0.96, 0.995, max(dot(R, uMoonDir), 0.0)) * 0.9;
  return c;
}
vec3 molten(vec3 p, vec3 N, float heat) {
  vec3 V = normalize(cameraPosition - p), R = reflect(-V, N);
  float fresnel = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 3.0);
  vec3 cold = vec3(0.3, 0.012, 0.022), light = ambientLight(N) * 1.2 + uMoonColor * max(dot(N, uMoonDir), 0.0) * 0.8 + lampLight(p, N) + sparkLight(p, N);
  vec3 c = cold * light + candles(p, R, 0.5) * 0.35 * (1.0 - heat);
  vec3 glow = mix(vec3(0.62, 0.012, 0.012), vec3(1.25, 0.16, 0.02), smoothstep(0.15, 0.55, heat));
  glow = mix(glow, vec3(1.75, 0.72, 0.14), smoothstep(0.5, 0.85, heat));
  glow = mix(glow, vec3(2.1, 1.5, 0.62), smoothstep(0.85, 1.0, heat));
  c += glow * smoothstep(0.02, 0.4, heat) * (0.72 + 0.28 * max(dot(N, V), 0.0));
  return c + mix(vec3(0.5, 0.05, 0.04), vec3(1.0, 0.4, 0.1), heat) * fresnel * 0.35;
}
`;

const HEAD = /* glsl */ `
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
${GLSL_FLUIDS}
`;

const attribute = (count: number): THREE.InstancedBufferAttribute => new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;

// ----------------------------------------------------------------------------------- columns

/** What bursts out: ink, wax, or ink that falls from a tap. */
export type Stream = 'ink' | 'wax' | 'tap';
const STREAMS: Readonly<Record<Stream, number>> = { ink: 0, wax: 1, tap: 2 };
const MOST = 16;
/** Seconds that a column needs to fall back, and of warning before it comes (see `JET_WARNING` in the flight). */
const BACK = 0.5;
const SWELL = 0.75;

export class Spouts {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly base = attribute(MOST);
  private readonly axis = attribute(MOST);
  private readonly state = attribute(MOST);
  private count = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const [sides, rows] = [20, 48];
    const grid: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= sides; i++) {
        // Closer together at the round end.
        grid.push(i / sides, 1 - (1 - j / rows) ** 1.5, 0);
        if (i < sides && j < rows) {
          const q = j * (sides + 1) + i;
          index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
        }
      }
    }
    g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    g.setIndex(index);
    g.setAttribute('aBase', this.base);
    g.setAttribute('aAxis', this.axis);
    g.setAttribute('aState', this.state);
    const material = new THREE.ShaderMaterial({
      uniforms: shared(),
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        attribute vec4 aBase, aAxis, aState;
        uniform float uTime; uniform sampler2D uNoise;
        varying vec3 vW, vN; varying vec4 vP; varying vec2 vK;
        float kind, seed, k, warn, on, over, high;
        /** Height and radius at a share of the length. */
        vec2 shape(float t) {
          float r = aBase.w, y = high * t;
          float head = min(r * 1.6 / max(high, 0.1), 0.62), q = clamp((t - 1.0 + head) / head, 0.0, 1.0);
          float wide = sqrt(max(1.0 - q * q, 0.0));
          // What shoots up has a heavy head; what falls from a tap gets slim.
          float falls = step(1.5, kind);
          wide *= 1.0 + (1.0 - falls) * 0.36 * (on + over) * sin(q * 2.5);
          // Gulps run along it.
          float speed = kind > 0.5 && kind < 1.5 ? 6.0 : 11.0;
          wide *= 1.0 + 0.07 * sin(y * 0.9 - uTime * speed + seed * 9.0) + 0.12 * (texture2D(uNoise, vec2(seed, y * 0.045 - uTime * 0.08 * speed)).r - 0.5);
          wide *= 1.0 + 0.5 * over * k * (1.0 - falls);
          wide += (on + over) * (0.75 + 0.35 * step(0.5, kind) * step(kind, 1.5)) * exp(-y * 0.7) * (1.0 - falls) + warn * 0.55 * exp(-y * 1.8);
          return vec2(y, r * wide);
        }
        void main() {
          float mode = aState.x, tall = aAxis.w, age = aState.w - floor(aState.w / 100.0) * 100.0;
          kind = floor(aState.w / 100.0); seed = aState.z; k = aState.y;
          warn = step(0.5, mode) * step(mode, 1.5); on = step(1.5, mode) * step(mode, 2.5); over = step(2.5, mode);
          float falls = step(1.5, kind);
          float rise = on * (1.0 - pow(1.0 - min(age * 5.0, 1.0), 2.0)) + over * mix(1.0 - k * k, 1.0, falls);
          high = warn * (0.3 + 1.5 * k * k + 0.18 * sin(uTime * 25.0) * k) + (on + over) * max(tall * rise, 0.4);
          float a = position.x * ${TAU.toFixed(6)}, t = position.y;
          // A tap that is closed lets go of what is in the air: the column leaves its beginning behind.
          float cut = over * falls * k;
          vec2 s = shape(t), s1 = shape(min(t + 0.006, 1.0)), s0 = shape(max(t - 0.006, 0.0));
          s.x = mix(tall * cut, s.x, 1.0 - cut); s.y *= 1.0 - cut * cut;
          vec3 up = normalize(aAxis.xyz), side = normalize(cross(up, vec3(0.31, 0.17, 0.93))), other = cross(up, side);
          vec3 out_ = side * cos(a) + other * sin(a);
          vec2 d = s1 - s0;
          vN = normalize(out_ * max(d.x, 1e-4) - up * d.y);
          vW = aBase.xyz + up * s.x + out_ * s.y;
          vP = vec4(position.x, s.x, seed, over - on);
          vK = vec2(kind, t);
          gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN; varying vec4 vP; varying vec2 vK;
        ${HEAD}
        float strands(vec2 p, float speed) { return texture2D(uNoise, vec2(p.x * 2.0, p.y * 0.03 + uTime * 0.55 * speed * vP.w)).r * 1.1 + texture2D(uNoise, vec2(p.x * 5.0, p.y * 0.06 + uTime * 0.9 * speed * vP.w)).g * 0.45; }
        void main() {
          bool wax = vK.x > 0.5 && vK.x < 1.5;
          float speed = wax ? 0.55 : 1.0;
          vec2 p = vec2(vP.x + vP.z + vP.y * 0.006, vP.y);
          float h = strands(p, speed);
          vec3 N = normalize(vN);
          vec3 across = normalize(cross(N, vec3(0.0, 1.0, 0.0)) + 1e-5);
          N = normalize(N - across * (strands(p + vec2(0.012, 0.0), speed) - h) * (wax ? 6.0 : 9.0));
          if (!gl_FrontFacing) N = -N;
          float edge = pow(1.0 - abs(dot(N, normalize(cameraPosition - vW))), 2.0);
          vec3 c;
          if (wax) {
            // Hottest where it comes out, and in the furrows between the strands.
            float heat = clamp(0.8 - vK.y * 0.42 + (0.75 - h) * 0.5, 0.12, 0.92);
            c = molten(vW, N, heat);
          } else {
            c = inky(vW, N, 0.3 + 0.8 * smoothstep(1.05, 0.5, h), vec3(0.05, 0.13, 1.0));
            // A light around its edges: it has to be seen in time.
            c += vec3(0.22, 0.34, 1.0) * edge * 0.75;
          }
          gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
        }`,
    });
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
  }

  begin(): void {
    this.count = 0;
  }

  /** A column that starts at `foot` and reaches `tall` units along `way`. Returns what happens in this moment. */
  add(e: Entity, stream: Stream, foot: THREE.Vector3, way: THREE.Vector3, tall: number, now: number, dt: number): 'burst' | 'slap' | null {
    const { cycle } = e;
    if (!cycle || this.count >= MOST) return null;
    const t = ((((now / cycle.period + cycle.phase) % 1) + 1) % 1) * cycle.period;
    const left = cycle.period - t;
    const [state, k, age] = t < cycle.on ? [2, 1, t] : t < cycle.on + BACK ? [3, (t - cycle.on) / BACK, t] : left < SWELL ? [1, 1 - left / SWELL, 0] : [0, 0, 0];
    if (state > 0) {
      const i = this.count++;
      this.base.setXYZW(i, foot.x, foot.y, foot.z, e.radius * 1.02);
      this.axis.setXYZW(i, way.x, way.y, way.z, tall);
      this.state.setXYZW(i, state, k, (e.id * 0.618) % 1, STREAMS[stream] * 100 + age);
    }
    return t < dt ? 'burst' : t >= cycle.on + BACK && t < cycle.on + BACK + dt ? 'slap' : null;
  }

  end(): void {
    for (const a of [this.base, this.axis, this.state]) a.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
  }

  dispose(): void {
    this.mesh.material.dispose();
  }
}

// ------------------------------------------------------------------------------------- drops

const DROPS = 480;

export interface Splash {
  position: THREE.Vector3;
  count: number;
  velocity?: THREE.Vector3;
  /** Random speed, and how far around the place they start. */
  spread?: number;
  radius?: number;
  size?: number;
  life?: number;
  gravity?: number;
  /** 0 = ink, up to 1 = hot wax. */
  heat?: number;
}

/** Heavy drops of ink or wax. They are drawn out while they fly. */
export class Drops {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = attribute(DROPS);
  private readonly fly = attribute(DROPS);
  private readonly kind = attribute(DROPS);
  private next = 0;
  private until = 0;

  constructor() {
    const ball = new THREE.IcosahedronGeometry(1, 1);
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', ball.getAttribute('position'));
    for (let i = 0; i < DROPS; i++) this.from.setW(i, -100);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aFly', this.fly);
    g.setAttribute('aKind', this.kind);
    g.instanceCount = DROPS;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        vertexShader: /* glsl */ `
          attribute vec4 aFrom, aFly, aKind; uniform float uTime; varying vec3 vW, vN; varying vec3 vS;
          void main() {
            float age = uTime - aFrom.w, t = age / aKind.x;
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec3 v = aFly.xyz - vec3(0.0, aKind.z * age, 0.0), c = aFrom.xyz + aFly.xyz * age - vec3(0.0, 0.5 * aKind.z * age * age, 0.0);
            float speed = length(v), size = aKind.y * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.75, t);
            vec3 along = v / max(speed, 0.01), side = normalize(cross(along, vec3(0.21, 0.32, 0.92))), up = cross(side, along);
            float long_ = 1.0 + min(speed * 0.045, 1.3), slim = 1.0 / sqrt(long_);
            vec3 q = position; float tail = smoothstep(0.3, -1.0, q.y);
            q.xz *= slim * (1.0 - 0.55 * tail * (long_ - 1.0)); q.y *= long_;
            vW = c + (side * q.x + along * q.y + up * q.z) * size;
            vN = normalize(side * position.x / slim + along * position.y / long_ + up * position.z / slim);
            vS = vec3(aKind.w, t, aFly.w);
            gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN, vS;
          ${HEAD}
          void main() {
            vec3 N = normalize(vN), c;
            if (vS.x > 0.01) c = molten(vW, N, clamp(vS.x * (1.05 - vS.y * 0.7), 0.0, 1.0));
            else {
              c = inky(vW, N, 0.35 + 0.5 * vS.z, vec3(0.05, 0.13, 1.0));
              c += vec3(0.2, 0.3, 1.0) * pow(1.0 - clamp(dot(N, normalize(cameraPosition - vW)), 0.0, 1.0), 2.0) * 0.6;
            }
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
  }

  burst({ position, count, velocity, spread = 8, radius = 0.6, size = 0.34, life = 1.5, gravity = 22, heat = 0 }: Splash, now: number): void {
    for (let i = 0; i < count; i++) {
      const k = this.next;
      this.next = (this.next + 1) % DROPS;
      const u = Math.random() * 1.7 - 0.7;
      const a = Math.random() * TAU;
      const r = Math.sqrt(Math.max(0, 1 - u * u));
      const m = spread * (0.35 + 0.65 * Math.random());
      const [dx, dy, dz] = [Math.cos(a) * r, u, Math.sin(a) * r];
      this.from.setXYZW(k, position.x + dx * radius, position.y + dy * radius * 0.4, position.z + dz * radius, now);
      this.fly.setXYZW(k, (velocity?.x ?? 0) + dx * m, (velocity?.y ?? 0) + dy * m, (velocity?.z ?? 0) + dz * m, Math.random());
      this.kind.setXYZW(k, life * (0.7 + 0.6 * Math.random()), size * (0.45 + 0.9 * Math.random() ** 2), gravity, heat);
    }
    for (const a of [this.from, this.fly, this.kind]) a.needsUpdate = true;
    this.until = Math.max(this.until, now + life * 1.35);
  }

  update(now: number): void {
    this.mesh.visible = now < this.until;
  }

  dispose(): void {
    this.mesh.material.dispose();
  }
}

// ---------------------------------------------------------------------------------- curtains

export interface Area {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A curtain in its own space: X across, Y up, its front to +Z. `uShift`: so far it has been pushed to the side. */
export function curtain({ left, right, top, bottom }: Area, holes: readonly Hole[], wax: boolean): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const columns = Math.max(2, Math.round((right - left) / 0.7));
  const rows = Math.max(2, Math.round((top - bottom) / 1));
  const g = new THREE.PlaneGeometry(right - left, top - bottom, columns, rows).translate((left + right) / 2, (top + bottom) / 2, 0);
  const uHoles = holeUniform();
  setHoles(uHoles, holes);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHoles, uShift: { value: 0 }, uEnds: { value: new THREE.Vector4(left, right, top, bottom) } },
    defines: wax ? { WAX: 1 } : {},
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      ${GLSL_SHARED}
      ${GLSL_HOLES}
      uniform float uShift; uniform vec4 uEnds;
      varying vec3 vW, vRight, vUp, vFore; varying vec2 vP;
      void main() {
        vec3 p = position;
        vP = p.xy;
        float down = uEnds.z - p.y, up = p.y - uEnds.w;
        #ifdef WAX
          // Ropes of wax, one over the other; they get thicker towards the floor and stay where they are.
          float rope = texture2D(uNoise, vec2((p.x + uShift) * 0.05, 0.31 + down * 0.0016)).r, fine = texture2D(uNoise, vec2((p.x + uShift) * 0.13, down * 0.003)).g;
          p.z += (rope - 0.4) * 3.4 + (fine - 0.5) * 1.1 + 1.6 * exp(-up * 0.4);
        #else
          float fold = texture2D(uNoise, vec2((p.x + uShift) * 0.045, down * 0.006 - uTime * 0.11)).r;
          p.z += (fold - 0.5) * 2.4 * smoothstep(0.0, 4.0, down) + 1.3 * exp(-up * 0.6);
        #endif
        // Around an opening it is drawn together.
        p.z *= smoothstep(-0.2, 2.6, gapAt(p.xy)) * 0.8 + 0.2;
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        vRight = normalize(modelMatrix[0].xyz); vUp = normalize(modelMatrix[1].xyz); vFore = normalize(modelMatrix[2].xyz);
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vRight, vUp, vFore; varying vec2 vP;
      uniform float uShift; uniform vec4 uEnds;
      ${HEAD}
      ${GLSL_HOLES}
      #ifdef WAX
      float folds(vec2 p) { return texture2D(uNoise, vec2(p.x * 0.05, 0.31 + p.y * 0.0016)).r * 3.4 + texture2D(uNoise, vec2(p.x * 0.13, p.y * 0.003)).g * 1.5 + texture2D(uNoise, vec2(p.x * 0.35 + 0.2, p.y * 0.012)).g * 0.42; }
      #else
      float folds(vec2 p) { return texture2D(uNoise, vec2(p.x * 0.045, p.y * 0.006 - uTime * 0.11)).r * 2.6 + texture2D(uNoise, vec2(p.x * 0.13 + 0.3, p.y * 0.011 - uTime * 0.22)).g * 0.8 + texture2D(uNoise, vec2(p.x * 0.41, p.y * 0.027 - uTime * 0.46)).g * 0.2; }
      #endif
      void main() {
        float gap = gapAt(vP);
        if (gap < 0.0) discard;
        vec2 p = vec2(vP.x + uShift, uEnds.z - vP.y);
        float h = folds(p);
        vec2 e = vec2(0.09, 0.5);
        vec2 slope = vec2(folds(p + vec2(e.x, 0.0)) - h, h - folds(p + vec2(0.0, e.y))) / e;
        // At the edge of an opening it gathers in a thick round border.
        float border = exp(-gap * 1.8);
        vec2 away = vec2(gapAt(vP + vec2(0.05, 0.0)) - gap, gapAt(vP + vec2(0.0, 0.05)) - gap) / 0.05;
        vec2 bend = slope * vec2(0.6, 0.5) * (1.0 - border) + away * border * border * 1.8;
        vec3 N = normalize(vFore - vRight * bend.x - vUp * bend.y);
        if (!gl_FrontFacing) N = -N;
        #ifdef WAX
          // Old wax in its own colour, and hot streams that run down on it.
          float run = texture2D(uNoise, vec2(p.x * 0.09 + 0.6, p.y * 0.004 - uTime * 0.035)).r;
          float hot = smoothstep(0.03, 0.0, abs(run - 0.52)) * smoothstep(0.4, 0.75, texture2D(uNoise, vec2(p.x * 0.21, p.y * 0.05 - uTime * 0.16)).r + 0.12);
          float heat = max(hot * 0.6, exp(-gap * 1.4) * 0.72) + 0.1 * exp(-(vP.y - uEnds.w) * 0.12);
          vec3 c = molten(vW, N, clamp(heat, 0.0, 1.0));
          float tone = texture2D(uNoise, vec2(p.x * 0.032 + 0.1, 0.7 + p.y * 0.002)).r;
          vec3 light = ambientLight(N) * 1.4 + lampLight(vW, N) + uMoonColor * max(dot(N, uMoonDir), 0.0);
          c += mix(mix(vec3(0.3, 0.09, 0.02), vec3(0.26, 0.012, 0.03), smoothstep(0.34, 0.46, tone)), vec3(0.16, 0.025, 0.17), smoothstep(0.52, 0.64, tone)) * light * (1.0 - clamp(heat, 0.0, 1.0)) * 0.7;
        #else
          float thin = 0.8 * smoothstep(1.9, 1.05, h) + 0.95 * exp(-gap * 0.55);
          vec3 c = inky(vW, N, thin, vec3(0.05, 0.16, 1.05));
          c += vec3(0.35, 0.6, 1.3) * exp(-gap * 1.6) * 0.7;
        #endif
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------------- lakes

export interface LakeOptions {
  from: number;
  to: number;
  /** Half its width, and its height below the way. */
  half: number;
  y: number;
  wax: boolean;
  /** Middle, to the side of the way. */
  x?: number;
}

let lakes: { ink: THREE.ShaderMaterial; wax: THREE.ShaderMaterial } | null = null;

function lakeMaterial(wax: boolean): THREE.ShaderMaterial {
  lakes ??= (() => {
    const make = (hot: boolean): THREE.ShaderMaterial =>
      new THREE.ShaderMaterial({
        uniforms: shared(),
        defines: hot ? { WAX: 1 } : {},
        vertexShader: 'varying vec3 vW; void main() { vec4 p = modelMatrix * vec4(position, 1.0); vW = p.xyz; gl_Position = projectionMatrix * (viewMatrix * p); }',
        fragmentShader: /* glsl */ `
          varying vec3 vW;
          ${HEAD}
          #ifdef WAX
          /** Skin that sets, tears, and swims on: 0 in the cracks. */
          float skin(vec2 q) {
            vec2 w = (texture2D(uNoise, q * 0.011 + uTime * 0.004).rg - 0.5) * 7.0;
            float a = texture2D(uNoise, (q + w) * 0.021 + vec2(uTime * 0.0035, 0.0)).b, b = texture2D(uNoise, (q - w) * 0.047 - vec2(0.0, uTime * 0.005)).b;
            return 1.0 - (smoothstep(0.42, 0.86, a) * 0.85 + smoothstep(0.62, 0.95, b) * 0.22);
          }
          #else
          float skin(vec2 q) {
            return texture2D(uNoise, q * 0.013 + vec2(uTime * 0.012, uTime * 0.004)).r + texture2D(uNoise, q * 0.043 - vec2(uTime * 0.02, uTime * 0.013)).g * 0.32;
          }
          #endif
          void main() {
            vec2 q = vW.xz;
            float h = skin(q), dx = skin(q + vec2(0.35, 0.0)) - h, dy = skin(q + vec2(0.0, 0.35)) - h;
            #ifdef WAX
              vec3 N = normalize(vec3(dx * 3.0, 1.0, dy * 3.0));
              // Deep below the cracks it is white-hot, and where a bubble rises.
              float beat = texture2D(uNoise, q * 0.0052 + uTime * 0.006).r;
              float heat = smoothstep(0.75, 0.1, h) * smoothstep(0.36, 0.7, beat) * 0.78 + 0.07;
              vec2 cell = floor(q / 11.0), in_ = fract(q / 11.0) - 0.5;
              float seed = fract(sin(dot(cell, vec2(12.9, 78.2))) * 43758.5), t = fract(uTime * 0.21 + seed);
              vec2 spot = in_ - (vec2(fract(seed * 7.1), fract(seed * 13.7)) - 0.5) * 0.5;
              float r = length(spot) * 11.0, ring = 0.4 + t * 4.4;
              float bubble = step(seed, 0.5) * (smoothstep(0.8, 0.0, abs(r - ring)) * (1.0 - t) + smoothstep(1.5, 0.2, r) * smoothstep(0.12, 0.0, t) * 1.5);
              vec3 c = molten(vW, N, clamp(heat + bubble * 0.42, 0.0, 0.9));
            #else
              vec3 N = normalize(vec3(-dx * 0.8, 1.0, -dy * 0.8));
              vec3 c = inky(vW, N, 0.1 + 0.5 * smoothstep(0.75, 1.1, h), vec3(0.04, 0.12, 0.9));
            #endif
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      });
    return { ink: make(false), wax: make(true) };
  })();
  return wax ? lakes.wax : lakes.ink;
}

/** A surface along the way, cut into pieces. */
export function lake(path: FlightPath, { from, to, half, y, wax, x = 0 }: LakeOptions): { mesh: THREE.Mesh; start: number; end: number }[] {
  const f = emptyFrame();
  const parts: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  const material = lakeMaterial(wax);
  for (let s0 = from; s0 < to - 1; s0 += 60) {
    const s1 = Math.min(to, s0 + 60);
    const n = Math.max(1, Math.round((s1 - s0) / 10));
    const position: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= n; j++) {
      path.frame(s0 + ((s1 - s0) * j) / n, f);
      for (const side of [-1, 1]) position.push(f.px + f.rx * (x + side * half), f.py + y, f.pz + f.rz * (x + side * half));
      if (j < n) index.push(j * 2, j * 2 + 1, j * 2 + 3, j * 2, j * 2 + 3, j * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(position.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(index);
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.userData.own = true;
    parts.push({ mesh, start: s0, end: s1 });
  }
  return parts;
}

/** A round pool of ink or wax that lies flat. Its place and size are those of the mesh. */
export function pool(wax: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2), lakeMaterial(wax));
  mesh.userData.own = true;
  return mesh;
}
