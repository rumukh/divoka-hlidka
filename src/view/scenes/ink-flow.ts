import * as THREE from 'three';

import type { Entity, Hole } from '../../game/types';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { GLSL_HOLES, holeUniform, setHoles } from '../openings';

/**
 * Ink that is on the move in the air: curtains that pour from ledges, columns that burst up and slap back, and
 * drops. All of it is thick and shines like lacquer. Nothing here is foam or mist.
 */

const TAU = Math.PI * 2;

/** The look of ink in the air. `thin`: how much light comes through it; `dye`: a colour that swims in it, and how much of it. */
export const GLSL_LACQUER = /* glsl */ `
vec3 lacquer(vec3 p, vec3 N, float thin, vec4 dye) {
  vec3 V = normalize(cameraPosition - p), R = reflect(-V, N);
  float facing = max(dot(N, V), 0.0), fresnel = 0.05 + 0.95 * pow(1.0 - facing, 4.0);
  vec3 lamps = lampLight(p, N), light = ambientLight(N) * 1.25 + uMoonColor * max(dot(N, uMoonDir), 0.0) * 1.1 + lamps * 0.9 + sparkLight(p, N) * 0.6;
  vec3 c = vec3(0.005, 0.006, 0.036) * (0.6 + light);
  float hue = texture2D(uNoise, p.xy * 0.017 + p.z * 0.013).r;
  c += mix(vec3(0.012, 0.05, 0.9), vec3(0.26, 0.018, 0.66), smoothstep(0.35, 0.7, hue)) * thin * (0.3 + 0.55 * length(uMoonColor) + lamps * 0.12);
  c = mix(c, dye.rgb * (light * 0.9 + 0.12), dye.a);
  c = mix(c, hazeColor(R) * 1.25, fresnel * 0.85);
  // Sharp lights, drawn out by the round of the stream.
  float gleam = max(dot(R, uMoonDir), 0.0);
  c += uMoonColor * (smoothstep(0.975, 0.996, gleam) * 1.2 + pow(gleam, 24.0) * 0.28);
  for (int i = 0; i < ${G.uLampPos.value.length}; i++) {
    vec3 l = uLampPos[i].xyz - p;
    float d = length(l), near = clamp(1.0 - d / (uLampPos[i].w * 1.6), 0.0, 1.0), k = max(dot(R, l / d), 0.0);
    c += uLampColor[i] * near * (smoothstep(0.97, 0.996, k) * 1.2 + pow(k, 24.0) * 0.16);
  }
  return c;
}
`;

const HEAD = /* glsl */ `
${GLSL_SHARED}
${GLSL_ATMOSPHERE}
${GLSL_LACQUER}
`;

// --------------------------------------------------------------------------------- curtains

interface CurtainOptions {
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** Openings that the ink leaves free. */
  holes?: readonly Hole[];
  /** A colour that runs down in it in threads, and how much of it. */
  dye?: THREE.ColorRepresentation;
  dyed?: number;
}

/**
 * A curtain of ink in its own space: X across, Y up, its front to +Z. `uShift` tells how far it has been pushed to the
 * side, so that its folds stay where they are while the openings wander. `uBreach`: where somebody has flown right
 * through it (x, y), and seconds since then.
 */
export function curtain({ left, right, top, bottom, holes = [], dye = '#0fae66', dyed = 0.7 }: CurtainOptions): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const columns = Math.max(2, Math.round((right - left) / 0.8));
  const rows = Math.max(2, Math.round((top - bottom) / 1.1));
  const g = new THREE.PlaneGeometry(right - left, top - bottom, columns, rows).translate((left + right) / 2, (top + bottom) / 2, 0);
  const uHoles = holeUniform();
  setHoles(uHoles, holes);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHoles, uShift: { value: 0 }, uBreach: { value: new THREE.Vector3(0, 0, -1) }, uEnds: { value: new THREE.Vector4(left, right, top, bottom) }, uDye: { value: new THREE.Vector4(...new THREE.Color(dye).toArray(), dyed) } },
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      uniform float uTime, uShift; uniform vec4 uEnds; uniform sampler2D uNoise;
      varying vec3 vW, vRight, vUp, vFore; varying vec2 vP;
      void main() {
        vec3 p = position;
        vP = p.xy;
        float down = uEnds.z - p.y, up = p.y - uEnds.w;
        float fold = texture2D(uNoise, vec2((p.x + uShift) * 0.045, down * 0.006 - uTime * 0.1)).r;
        // It bends over the ledge, hangs in heavy folds, and runs out at its foot.
        p.z += (fold - 0.5) * 2.2 * smoothstep(0.0, 4.0, down) - 1.5 * exp(-down * 1.1) + 1.1 * exp(-up * 0.7);
        vec4 w = modelMatrix * vec4(p, 1.0);
        vW = w.xyz;
        vRight = normalize(modelMatrix[0].xyz); vUp = normalize(modelMatrix[1].xyz); vFore = normalize(modelMatrix[2].xyz);
        gl_Position = projectionMatrix * (viewMatrix * w);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vRight, vUp, vFore; varying vec2 vP;
      uniform float uShift; uniform vec3 uBreach; uniform vec4 uEnds, uDye;
      ${HEAD}
      ${GLSL_HOLES}
      /** Distance to the nearest edge. A hole that somebody has made is round, and the ink soon closes it. */
      float edgeAt(vec2 p) {
        float t = uBreach.z, open = t < 0.0 ? -99.0 : 4.4 * smoothstep(0.0, 0.1, t) * smoothstep(1.3, 0.4, t) - 0.3;
        return min(gapAt(p), length((p - uBreach.xy) * vec2(1.0, 0.86)) - open);
      }
      float folds(vec2 p) {
        return texture2D(uNoise, vec2(p.x * 0.045, p.y * 0.006 - uTime * 0.1)).r * 2.6 + texture2D(uNoise, vec2(p.x * 0.13 + 0.3, p.y * 0.011 - uTime * 0.21)).g * 0.8 + texture2D(uNoise, vec2(p.x * 0.41, p.y * 0.027 - uTime * 0.46)).g * 0.2;
      }
      void main() {
        float gap = edgeAt(vP);
        // The lower edge of an opening is the river; at its other edges the ink gathers in a thick round border.
        if (gap < 0.0) discard;
        vec2 p = vec2(vP.x + uShift, uEnds.z - vP.y);
        float h = folds(p);
        vec2 e = vec2(0.09, 0.5);
        vec2 slope = vec2(folds(p + vec2(e.x, 0.0)) - h, h - folds(p + vec2(0.0, e.y))) / e;
        float border = exp(-gap * 1.9);
        vec2 away = vec2(edgeAt(vP + vec2(0.05, 0.0)) - gap, edgeAt(vP + vec2(0.0, 0.05)) - gap) / 0.05;
        vec2 bend = slope * vec2(0.55, 0.5) * (1.0 - border) + away * border * border * 1.7;
        vec3 N = normalize(vFore - vRight * bend.x - vUp * bend.y);
        if (!gl_FrontFacing) N = -N;
        // Where the curtain is thin, light from behind makes it glow; most of all around the openings.
        float thin = 0.75 * smoothstep(1.9, 1.05, h) + 0.95 * exp(-gap * 0.55);
        float run = texture2D(uNoise, vec2(p.x * 0.085 + 0.6, p.y * 0.0042 - uTime * 0.075)).r;
        float thread = smoothstep(0.035, 0.0, abs(run - 0.47)) + smoothstep(0.02, 0.0, abs(run - 0.56)) * 0.8;
        vec3 c = lacquer(vW, N, thin, vec4(uDye.rgb, min(thread, 1.0) * uDye.a));
        c += vec3(1.0, 0.66, 0.3) * exp(-gap * 1.5) * 0.55 * step(gap, 20.0);
        gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
      }`,
  });
  const mesh = new THREE.Mesh(g, material);
  mesh.userData.own = true;
  return mesh;
}

// ---------------------------------------------------------------------------------- columns

/** So many columns can stand at the same time, and so long one takes to fall back. */
const MOST = 16;
const BACK = 0.55;
/** Seconds of warning, as the flight has them (see `JET_WARNING`): the surface swells. */
const SWELL = 0.75;

/** Ink that bursts up in thick columns, gulps, and slaps back. As wide as what hurts, from the first moment. */
export class Columns {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly base = attribute(MOST);
  private readonly axis = attribute(MOST);
  private readonly state = attribute(MOST);
  private count = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    const [sides, rows] = [22, 46];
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
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aBase, aAxis, aState;
          uniform float uTime; uniform sampler2D uNoise;
          varying vec3 vW, vN; varying vec4 vP;
          float warn, on, over, high;
          /** Height and radius at a share of the length. */
          vec2 shape(float t) {
            float r = aBase.w, k = aState.y, seed = aState.z, y = high * t;
            float head = min(r * 1.5 / max(high, 0.1), 0.6), q = clamp((t - 1.0 + head) / head, 0.0, 1.0);
            float wide = sqrt(max(1.0 - q * q, 0.0)) * (1.0 + 0.34 * (on + over) * sin(q * 2.4));
            wide *= 1.0 + 0.05 * sin(y * 0.95 - uTime * 11.0 * aAxis.y + seed * 9.0) + 0.09 * (texture2D(uNoise, vec2(seed, y * 0.05 - uTime * 0.7)).r - 0.5);
            // It pulls the surface up around its foot, and spreads when it falls back.
            wide *= 1.0 + 0.55 * over * k;
            wide += (on + over) * 0.8 * exp(-y * 0.8) + warn * 0.5 * exp(-y * 2.0);
            return vec2(y, r * wide);
          }
          void main() {
            float state = aState.x, k = aState.y, age = aState.w, tall = aAxis.w;
            warn = step(0.5, state) * step(state, 1.5); on = step(1.5, state) * step(state, 2.5); over = step(2.5, state);
            float rise = on * (1.0 - pow(1.0 - min(age * 5.0, 1.0), 2.0)) + over * (1.0 - k * k);
            high = warn * (0.3 + 1.5 * k * k + 0.16 * sin(uTime * 25.0) * k) + (on + over) * max(tall * rise, 0.4);
            float a = position.x * ${TAU.toFixed(6)}, t = position.y;
            vec2 s = shape(t), s1 = shape(min(t + 0.006, 1.0)), s0 = shape(max(t - 0.006, 0.0));
            vec3 up = normalize(aAxis.xyz), side = normalize(cross(up, vec3(0.31, 0.17, 0.93))), other = cross(up, side);
            vec3 out_ = side * cos(a) + other * sin(a);
            vec2 d = s1 - s0;
            vN = normalize(out_ * max(d.x, 1e-4) - up * d.y);
            vW = aBase.xyz + up * s.x + out_ * s.y;
            vP = vec4(position.x, s.x, aState.z, over - on);
            gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN; varying vec4 vP;
          ${HEAD}
          float strands(vec2 p) { return texture2D(uNoise, vec2(p.x * 2.0, p.y * 0.03 + uTime * 0.55 * vP.w)).r * 1.1 + texture2D(uNoise, vec2(p.x * 5.0, p.y * 0.06 + uTime * 0.9 * vP.w)).g * 0.45; }
          void main() {
            vec2 p = vec2(vP.x + vP.z + vP.y * 0.006, vP.y);
            float h = strands(p);
            vec3 up = normalize(cross(dFdx(vW), dFdy(vW)) + 1e-6), N = normalize(vN);
            // Strands run along it: a little relief across them is enough.
            vec3 across = normalize(cross(N, vec3(0.0, 1.0, 0.0)) + 1e-5);
            N = normalize(N - across * (strands(p + vec2(0.012, 0.0)) - h) * 9.0 + up * 0.001);
            if (!gl_FrontFacing) N = -N;
            float thread = smoothstep(0.03, 0.0, abs(fract(vP.x * 2.0 + vP.y * 0.045 + 0.1 * h + vP.z) - 0.5)) * step(0.35, fract(vP.z * 7.0));
            vec3 dye = vP.z < 0.5 ? vec3(0.01, 0.62, 0.3) : vec3(0.95, 0.42, 0.03);
            vec3 c = lacquer(vW, N, 0.35 + 0.65 * smoothstep(1.0, 0.55, h), vec4(dye, thread * 0.8));
            // A cold light around its edges: against the night it has to be seen.
            float edge = pow(1.0 - abs(dot(N, normalize(cameraPosition - vW))), 2.0);
            c += vec3(0.24, 0.32, 1.0) * edge * 0.55;
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
  }

  begin(): void {
    this.count = 0;
  }

  /**
   * A column that stands at `foot` and reaches `tall` units in the direction `up` (1 or -1). Returns how far it is in
   * what it does: `burst` or `slap` in the moment in which it comes out or has fallen back.
   */
  add(e: Entity, foot: THREE.Vector3, up: 1 | -1, tall: number, now: number, dt: number): 'burst' | 'slap' | null {
    const { cycle } = e;
    if (!cycle || this.count >= MOST) return null;
    const t = ((((now / cycle.period + cycle.phase) % 1) + 1) % 1) * cycle.period;
    const left = cycle.period - t;
    const [state, k, age] = t < cycle.on ? [2, 1, t] : t < cycle.on + BACK ? [3, (t - cycle.on) / BACK, t] : left < SWELL ? [1, 1 - left / SWELL, 0] : [0, 0, 0];
    if (state > 0) {
      const i = this.count++;
      this.base.setXYZW(i, foot.x, foot.y, foot.z, e.radius);
      this.axis.setXYZW(i, 0, up, 0, tall);
      this.state.setXYZW(i, state, k, (e.id * 0.618) % 1, age);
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

// ----------------------------------------------------------------------------------- crowns

/** What something large throws up when it falls into the ink or comes out of it: a crown that opens and sinks back. */
export class Crowns {
  readonly group = new THREE.Group();
  private readonly all: { mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; from: number; long: number }[] = [];
  private next = 0;

  constructor() {
    const [sides, rows] = [72, 14];
    const grid: number[] = [];
    const index: number[] = [];
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= sides; i++) {
        grid.push(i / sides, j / rows, 0);
        if (i < sides && j < rows) {
          const q = j * (sides + 1) + i;
          index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    g.setIndex(index);
    for (let i = 0; i < 3; i++) {
      const mesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: { ...shared(), uAt: { value: new THREE.Vector4() }, uAge: { value: 0 }, uSeed: { value: i * 0.37 } },
          side: THREE.DoubleSide,
          vertexShader: /* glsl */ `
            uniform vec4 uAt; uniform float uAge, uSeed; uniform sampler2D uNoise; varying vec3 vW, vN; varying float vT;
            vec3 place(float a, float t) {
              float k = uAge, tall = uAt.w * 1.7 * pow(max(4.0 * k * (1.0 - k), 0.0), 0.75), n = texture2D(uNoise, vec2(a * 0.5 + uSeed, 0.2 + uSeed)).r;
              float spikes = 0.5 + 0.5 * cos(a * 81.68 + n * 14.0), r = uAt.w * (0.5 + 0.75 * sqrt(k)) * (0.78 + (0.3 + 0.35 * k) * t * t);
              float h = tall * t * mix(1.0, 0.55 + 0.35 * n + 0.45 * spikes, t * t) - 0.8;
              return vec3(cos(a * ${TAU.toFixed(6)}) * r, h, sin(a * ${TAU.toFixed(6)}) * r);
            }
            void main() {
              vec3 p = place(position.x, position.y), q = place(position.x + 0.004, position.y) - p, u = place(position.x, position.y + 0.03) - p;
              vW = p + uAt.xyz; vN = normalize(cross(u, q) + 1e-6); vT = position.y;
              gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
            }`,
          fragmentShader: /* glsl */ `
            varying vec3 vW, vN; varying float vT;
            ${HEAD}
            void main() {
              vec3 N = normalize(vN); if (dot(N, cameraPosition - vW) < 0.0) N = -N;
              vec3 c = lacquer(vW, N, 0.25 + 0.75 * vT, vec4(0.0));
              c += vec3(0.24, 0.32, 1.0) * pow(1.0 - abs(dot(N, normalize(cameraPosition - vW))), 2.0) * 0.5 + vec3(0.7, 0.75, 1.0) * smoothstep(0.86, 1.0, vT) * 0.25;
              gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
            }`,
        }),
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      this.all.push({ mesh, from: -1, long: 1 });
      this.group.add(mesh);
    }
  }

  burst(position: THREE.Vector3, size: number, now: number, long = 1.3): void {
    const crown = this.all[this.next] as (typeof this.all)[number];
    this.next = (this.next + 1) % this.all.length;
    (crown.mesh.material.uniforms.uAt as THREE.IUniform<THREE.Vector4>).value.set(position.x, position.y, position.z, size);
    crown.from = now;
    crown.long = long;
  }

  update(now: number): void {
    for (const { mesh, from, long } of this.all) {
      const k = from < 0 ? 1 : (now - from) / long;
      mesh.visible = k < 1;
      (mesh.material.uniforms.uAge as THREE.IUniform<number>).value = Math.min(1, k);
    }
  }

  dispose(): void {
    this.all[0]?.mesh.geometry.dispose();
    for (const { mesh } of this.all) mesh.material.dispose();
  }
}

// ------------------------------------------------------------------------------------ drops

const DROPS = 420;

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
}

/** Heavy glossy drops. They are drawn out while they fly, and gone when they have fallen. */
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
          attribute vec4 aFrom, aFly, aKind; uniform float uTime; varying vec3 vW, vN; varying float vS;
          void main() {
            float age = uTime - aFrom.w, t = age / aKind.x;
            if (t < 0.0 || t > 1.0) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
            vec3 v = aFly.xyz - vec3(0.0, aKind.z * age, 0.0), c = aFrom.xyz + aFly.xyz * age - vec3(0.0, 0.5 * aKind.z * age * age, 0.0);
            float speed = length(v), size = aKind.y * smoothstep(0.0, 0.08, t) * smoothstep(1.0, 0.75, t);
            vec3 along = v / max(speed, 0.01), side = normalize(cross(along, vec3(0.21, 0.32, 0.92))), up = cross(side, along);
            float long_ = 1.0 + min(speed * 0.045, 1.3), slim = 1.0 / sqrt(long_);
            // Drawn out behind, round in front.
            vec3 q = position; float tail = smoothstep(0.3, -1.0, q.y);
            q.xz *= slim * (1.0 - 0.55 * tail * (long_ - 1.0)); q.y *= long_;
            vW = c + (side * q.x + along * q.y + up * q.z) * size;
            vN = normalize(side * position.x / slim + along * position.y / long_ + up * position.z / slim);
            vS = aFly.w;
            gl_Position = projectionMatrix * (viewMatrix * vec4(vW, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          varying vec3 vW, vN; varying float vS;
          ${HEAD}
          void main() {
            vec3 N = normalize(vN), dye = vS < 0.12 ? vec3(0.95, 0.02, 0.09) : vS < 0.24 ? vec3(0.01, 0.62, 0.3) : vec3(1.0, 0.44, 0.03);
            vec3 c = lacquer(vW, N, 0.5 + 0.5 * vS, vec4(dye, 0.75 * step(vS, 0.34)));
            c += vec3(0.2, 0.28, 1.0) * pow(1.0 - clamp(dot(N, normalize(cameraPosition - vW)), 0.0, 1.0), 2.0) * 0.6;
            gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.userData.own = true;
  }

  burst(o: Splash, now: number): void {
    const { position, count, velocity, spread = 8, radius = 0.6, size = 0.34, life = 1.6, gravity = 22 } = o;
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
      this.kind.setXYZW(k, life * (0.7 + 0.6 * Math.random()), size * (0.45 + 0.9 * Math.random() ** 2), gravity, 0);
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

function attribute(count: number): THREE.InstancedBufferAttribute {
  return new THREE.InstancedBufferAttribute(new Float32Array(count * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
}
