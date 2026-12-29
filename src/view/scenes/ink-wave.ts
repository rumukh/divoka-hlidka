import * as THREE from 'three';

import { emptyFrame, type FlightPath, type Frame } from '../../core/path';
import type { Flight } from '../../game/flight';
import type { FlightEvent } from '../../game/types';
import { GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { NO_MIRROR } from '../scatter';
import { GLSL_LACQUER } from './ink-flow';
import { GLSL_LETTERS, letterPicture } from './ink-print';

/**
 * The great wave. It comes from behind, where nobody looks, so it is seen at both sides: two walls of ink race along
 * the gorge and curl over. At the end one of them closes above the way, and for a moment the flight leads through the
 * barrel of the wave. At the edges of the picture the ink rises the more, the nearer it is.
 */

const { clamp, damp, smoothstep } = THREE.MathUtils;

/** As in chase.ts, whose water lies below: from this distance on the wave is seen, and here it is right behind him. */
const FAR = 26;
const CLOSE = 4;
/** Rows of the walls: from so far behind the hero, so far apart. */
const ROWS = 60;
const BACK = 14;
const APART = 2.7;
/** The round of the wave: half width and half height, its middle above the way, and the angles between which it lies. */
const ROUND = { wide: 14.8, tall: 10.8, up: 0.7, from: 4.02, long: 4.14 } as const;

const VERTEX = /* glsl */ `
uniform vec4 uPath[${ROWS}]; uniform vec3 uLook; uniform float uHero, uTime, uEnd; uniform sampler2D uNoise;
varying vec3 vW, vN, vAlong; varying vec4 vP;
/** How far the wave is closed (0 to 1) so many units ahead of the hero. */
float closed(float ahead) {
  float s = ahead + uHero, lively = 0.86 + 0.14 * sin(s * 0.17 - uTime * 4.1) + 0.12 * (texture2D(uNoise, vec2(s * 0.006, 0.4 + uLook.x * 0.2)).r - 0.5);
  float side = 0.44 * uLook.y * smoothstep(44.0, 6.0, ahead) * lively, over = uLook.z * smoothstep(100.0, 46.0, ahead) * (0.97 + 0.03 * lively);
  return max(side, over) * smoothstep(uEnd, uEnd - 16.0, s);
}
void main() {
  int row = int(position.y + 0.5);
  vec4 here = uPath[row];
  float ahead = position.y * ${APART.toFixed(1)} - ${BACK.toFixed(1)} - fract(uHero / ${APART.toFixed(1)}) * ${APART.toFixed(1)}, c = closed(ahead), u = position.x;
  float a = ${ROUND.from.toFixed(3)} - ${ROUND.long.toFixed(3)} * c * u, s = ahead + uHero;
  float rough = 1.0 + 0.05 * (texture2D(uNoise, vec2(s * 0.013, u * 0.5 - uTime * 0.35)).r - 0.5) + 0.012 * sin(s * 0.7 + u * 9.0 - uTime * 7.0);
  // The lip hangs down a little and swings.
  vec2 e = vec2(cos(a) * ${ROUND.wide.toFixed(1)}, sin(a) * ${ROUND.tall.toFixed(1)}) * rough + vec2(0.0, ${ROUND.up.toFixed(1)});
  vec3 right = vec3(cos(here.w), 0.0, sin(here.w));
  vW = here.xyz + right * e.x * uLook.x + vec3(0.0, e.y, 0.0);
  vec2 n = -normalize(vec2(cos(a) / ${ROUND.wide.toFixed(1)}, sin(a) / ${ROUND.tall.toFixed(1)}));
  vN = right * n.x * uLook.x + vec3(0.0, n.y, 0.0);
  vAlong = vec3(-right.z, 0.0, right.x) * uLook.x;
  vP = vec4(s, ${(ROUND.long * 12.6).toFixed(1)} * c * u, u, c);
  gl_Position = c < 0.015 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * (viewMatrix * vec4(vW, 1.0));
}`;

const FRAGMENT = /* glsl */ `
varying vec3 vW, vN, vAlong; varying vec4 vP;
uniform vec3 uLook;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
${GLSL_LACQUER}
${GLSL_LETTERS}
const vec3 DYES[5] = vec3[5](vec3(0.95, 0.02, 0.09), vec3(0.01, 0.62, 0.30), vec3(1.0, 0.44, 0.03), vec3(1.0, 0.80, 0.52), vec3(0.32, 0.08, 0.98));
float relief(vec2 p) { return texture2D(uNoise, vec2(p.x * 0.045, p.y * 0.011)).r * 1.5 + texture2D(uNoise, vec2(p.x * 0.14, p.y * 0.03)).g * 0.55; }
void main() {
  // It climbs up at the side and is thrown over.
  vec2 p = vec2(vP.x + vP.y * 0.35, vP.y - uTime * 17.0);
  float lip = 1.0 - vP.z, edge = lip * vP.w * ${(ROUND.long * 12.6).toFixed(1)}, fringe = texture2D(uNoise, vec2(vP.x * 0.21, uTime * 0.35)).g * 1.5 + texture2D(uNoise, vec2(vP.x * 0.05, 0.7 - uTime * 0.2)).r * 1.6;
  if (edge < fringe - 0.8) discard;
  float h = relief(p);
  vec2 slope = vec2(relief(p + vec2(0.35, 0.0)) - h, relief(p + vec2(0.0, 1.1)) - h) * vec2(2.2, 1.3);
  // The same direction all the way over the top, or there would be a seam where the wave hangs above the hero.
  vec3 N = normalize(vN), along = normalize(vAlong), up = cross(along, N);
  N = normalize(N + along * slope.x + up * slope.y);
  if (dot(N, cameraPosition - vW) < 0.0) N = -N;
  // The higher it stands, the thinner it is, and the more light falls through.
  float thin = 0.12 + 0.9 * smoothstep(0.35, 1.0, vP.z) + 0.35 * smoothstep(0.9, 0.55, h);
  float at = texture2D(uNoise, vec2(p.x * 0.0085, p.y * 0.0035)).r * 5.0 + texture2D(uNoise, vec2(p.x * 0.03, p.y * 0.008)).g * 0.9 + p.x * 0.012;
  float near = abs(fract(at) - 0.5), wide = 0.045 + min(fwidth(at), 0.2);
  vec4 dye = vec4(DYES[int(mod(floor(at), 5.0))], 0.88 * smoothstep(wide + 0.03, wide - 0.02, near));
  vec3 c = lacquer(vW, N, thin, dye);
  // Its crest: thick pearls of ink, bright against the sky.
  float foam = smoothstep(3.6, 0.2, edge - fringe * 0.8), pearl = 0.0;
  for (int i = 0; i < 2; i++) {
    float size = i == 0 ? 1.15 : 0.62;
    vec2 q = vec2(vP.x + (i == 0 ? 0.0 : 0.4), edge - uTime * 0.9 * float(i)) / size, id = floor(q), f = fract(q) - 0.5;
    float r = length(f - (vec2(hash12(id), hash12(id + 7.0)) - 0.5) * 0.35) * 2.6 / (0.7 + 0.6 * hash12(id + 3.0));
    float ball = smoothstep(1.0, 0.75, r) * step(hash12(id + 1.0), foam * 1.25);
    pearl = max(pearl, ball * (0.35 + 0.65 * smoothstep(0.9, 0.2, length(f + vec2(0.12, -0.14)) * 2.4)));
  }
  vec3 light = ambientLight(N) * 0.9 + uMoonColor * 0.5 + lampLight(vW, N) * 0.6 + 0.16;
  c = mix(c, vec3(0.78, 0.74, 1.0) * light, pearl * 0.92);
  // The letters that he had drunk ride on it.
  vec2 g = vec2(vP.x, vP.y - uTime * 6.5) / 3.7, cell = floor(g), q = fract(g) * 2.0 - 1.0;
  float k = hash12(cell), turn = 0.6 * sin(uTime * 2.0 + k * 40.0);
  if (k < 0.2 + 0.25 * smoothstep(0.5, 0.95, vP.z)) {
    q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(q.x * uLook.x, q.y) * 1.25;
    vec2 mark = letterAt(hash12(cell + 9.0), q, clamp(log2(max(length(fwidth(q)) * 40.0, 1.0)), 0.0, 4.0));
    c += vec3(1.0, 0.86, 0.55) * (smoothstep(0.3, 0.6, mark.r) * 0.95 + mark.g * 0.3) * (0.7 + 0.3 * sin(uTime * 3.0 + k * 60.0));
  }
  gl_FragColor = vec4(atmosphere(c, vW, N), 1.0);
}`;

/** The ink at the edges of the picture. It covers the water that chase.ts draws there, to the last drop. */
const COVER = /* glsl */ `
varying vec2 vP;
uniform float uTime, uNear, uCaught, uAspect; uniform sampler2D uNoise; uniform vec3 uAmbientTop, uMoonColor;
${GLSL_NOISE}
${GLSL_LETTERS}
float tex(vec2 p) { return texture2D(uNoise, p).r; }
float fine(vec2 p) { return texture2D(uNoise, p).g; }
void main() {
  vec2 p = vP, q = vec2(p.x * uAspect, p.y);
  float wash = sin(min(uCaught, 1.0) * 3.14159);
  float swell = 0.045 * sin(q.x * 3.1 + uTime * 3.7) + 0.025 * sin(q.x * 7.3 - uTime * 5.9) + (tex(vec2(q.x * 0.17, uTime * 0.23)) - 0.5) * 0.36;
  float level = -1.32 + uNear * (0.33 + 0.72 * pow(abs(p.x), 2.1)) + swell * uNear;
  level = mix(level, 1.35 + swell * 2.2, wash);
  float water = level - p.y, depth = water + 0.05 + 0.05 * uNear;
  float body = smoothstep(0.0, 0.012, depth), under = max(depth, 0.0);
  vec3 light = uAmbientTop * 1.2 + uMoonColor * 0.5 + 0.2;
  // Strands that run up to the crest; light falls through the upper part.
  float strand = tex(vec2(q.x * 0.5 + 0.06 * sin(depth * 9.0 + uTime), depth * 0.28 + uTime * 0.5)), thin = exp(-under * 4.6);
  vec3 c = vec3(0.006, 0.007, 0.045) + mix(vec3(0.02, 0.07, 0.95), vec3(0.32, 0.03, 0.8), smoothstep(0.3, 0.7, tex(q * 0.2 + uTime * 0.05))) * (thin * 0.85 + 0.1) * (0.4 + 0.9 * strand);
  float at = tex(vec2(q.x * 0.33 + depth * 0.2, depth * 0.16 + uTime * 0.16)) * 6.0, thread = smoothstep(0.09, 0.05, abs(fract(at) - 0.5));
  float n = mod(floor(at), 4.0);
  c = mix(c, (n < 0.5 ? vec3(0.95, 0.03, 0.1) : n < 1.5 ? vec3(0.02, 0.6, 0.3) : n < 2.5 ? vec3(1.0, 0.45, 0.04) : vec3(1.0, 0.8, 0.52)) * (light * 0.8 + 0.1), thread * 0.8);
  c += vec3(0.75, 0.8, 1.1) * light * smoothstep(0.6, 0.72, fine(vec2(q.x * 0.9, depth * 0.35 + uTime * 0.6))) * 0.3;
  // Pearls and letters on the crest.
  float pearl = smoothstep(0.075, 0.0, depth) * step(0.0, depth) * (0.55 + 0.45 * fine(vec2(q.x * 2.3 + uTime * 0.2, 0.3)));
  c = mix(c, vec3(0.8, 0.76, 1.0) * (light + 0.1), pearl);
  float a = body * mix(1.0, 0.82, wash);
  vec2 g = vec2(q.x / 0.17 + uTime * 0.5, (depth - 0.02) / 0.17), cell = vec2(floor(g.x), 0.0), m = vec2(fract(g.x) * 2.0 - 1.0, g.y * 2.0 - 1.0);
  float k = hash12(cell), turn = 0.5 * sin(uTime * 3.0 + k * 30.0);
  if (k > 0.45) {
    m = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * vec2(m.x, -m.y + 0.6 * sin(uTime * 2.3 + k * 50.0)) * 1.2;
    vec2 mark = letterAt(hash12(cell + 5.0), m, 1.0) * smoothstep(0.1, 0.4, uNear + wash);
    float ink = smoothstep(0.3, 0.6, mark.r);
    c = mix(c, vec3(1.0, 0.92, 0.7) * 1.1, ink) + vec3(1.0, 0.8, 0.4) * mark.g * 0.3 * body;
    a = max(a, ink);
  }
  // Every drop of the water becomes a drop of ink.
  for (int i = 0; i < 2; i++) {
    float cells = i == 0 ? 13.0 : 21.0, column = floor(q.x * cells);
    vec2 at = vec2(q.x * cells, q.y * cells - uTime * cells * (0.32 + 0.3 * hash11(column + 7.0 * float(i)))), f = fract(at) - 0.5;
    float r = length(f) / (0.18 + 0.27 * hash12(floor(at) + 5.0));
    float drop = step(0.72, hash12(floor(at) + 11.0 * float(i))) * smoothstep(1.0, 0.86, r) * smoothstep(-0.46 * uNear - 0.03, -0.01, water) * (1.0 - body) * smoothstep(0.0, 0.2, uNear);
    vec3 ball = mix(vec3(0.02, 0.03, 0.22), vec3(0.2, 0.2, 0.95), r * r) + vec3(0.9, 0.95, 1.2) * smoothstep(0.35, 0.1, length(f + vec2(0.07, -0.08)) / 0.3);
    c = mix(c, ball, drop); a = max(a, drop);
  }
  a *= smoothstep(0.0, 0.1, uNear + wash);
  gl_FragColor = vec4(c * a, a);
}`;

export class Wave {
  readonly group = new THREE.Group();
  /** 0 to 1: the walls at both sides, and the barrel above the way. */
  sides = 0;
  over = 0;
  private near = 0;
  private caught = 1;
  private readonly frames = Array.from({ length: ROWS }, () => new THREE.Vector4());
  private readonly walls: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly cover: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly frame: Frame = emptyFrame();

  /** `end`: there it breaks against a dam. */
  constructor(
    private readonly path: FlightPath,
    end: number,
  ) {
    const columns = 44;
    const grid: number[] = [];
    const index: number[] = [];
    for (let j = 0; j < ROWS; j++) {
      for (let i = 0; i <= columns; i++) {
        grid.push(i / columns, j, 0);
        if (i < columns && j < ROWS - 1) {
          const q = j * (columns + 1) + i;
          index.push(q, q + 1, q + columns + 1, q + 1, q + columns + 2, q + columns + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
    g.setIndex(index);
    for (const side of [1, -1]) {
      const mesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({ uniforms: { ...shared(), uPath: { value: this.frames }, uHero: { value: 0 }, uEnd: { value: end }, uLook: { value: new THREE.Vector3(side, 0, 0) }, tLetters: { value: letterPicture() } }, side: THREE.DoubleSide, vertexShader: VERTEX, fragmentShader: FRAGMENT }),
      );
      mesh.frustumCulled = false;
      mesh.visible = false;
      mesh.layers.set(NO_MIRROR);
      this.walls.push(mesh);
      this.group.add(mesh);
    }
    const screen = new THREE.BufferGeometry();
    screen.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.cover = new THREE.Mesh(
      screen,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uNear: { value: 0 }, uCaught: { value: 1 }, uAspect: { value: 1 }, tLetters: { value: letterPicture() } },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
        fragmentShader: COVER,
      }),
    );
    this.cover.frustumCulled = false;
    // Right above the water of chase.ts.
    this.cover.renderOrder = 92;
    this.cover.layers.set(NO_MIRROR);
    this.cover.visible = false;
    this.group.add(this.cover);
  }

  handle(event: FlightEvent): void {
    if (event.type === 'chase' && event.phase === 'caught') this.caught = 0;
  }

  update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    const { chaser, s } = flight;
    // The same numbers as in chase.ts, or something of its water would show.
    const want = chaser && !flight.challenge ? smoothstep(FAR - chaser.gap, 0, FAR - CLOSE) : 0;
    this.near = damp(this.near, want, want > this.near ? 5 : 2.4, dt);
    this.caught = Math.min(1, this.caught + dt / 1.05);
    const u = this.cover.material.uniforms as Record<'uNear' | 'uCaught' | 'uAspect', THREE.IUniform<number>>;
    u.uNear.value = this.near;
    u.uCaught.value = this.caught;
    u.uAspect.value = camera.aspect;
    this.cover.visible = this.near > 0.01 || this.caught < 1;

    this.sides = damp(this.sides, chaser ? 1 : 0, chaser ? 1.6 : 3, dt);
    const [left, right] = this.walls as [THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>];
    const power = this.sides * (0.72 + 0.4 * this.near);
    left.visible = power > 0.03 || this.over > 0.02;
    right.visible = power * (1 - this.over) > 0.03;
    if (!left.visible) return;
    const first = Math.floor(s / APART) * APART - BACK;
    this.frames.forEach((v, i) => {
      const f = this.path.frame(clamp(first + i * APART, 0, this.path.length), this.frame);
      v.set(f.px, f.py, f.pz, Math.atan2(f.rz, f.rx));
    });
    for (const [mesh, side, over] of [[left, 1, this.over], [right, -1, 0]] as const) {
      const w = mesh.material.uniforms as { uHero: THREE.IUniform<number>; uLook: THREE.IUniform<THREE.Vector3> };
      w.uHero.value = s;
      w.uLook.value.set(side, power * (side < 0 ? 1 - this.over : 1), over);
    }
  }

  dispose(): void {
    for (const { geometry, material } of [...this.walls, this.cover]) {
      geometry.dispose();
      material.dispose();
    }
  }
}

/** The inside of the green bottle behind the dam: shoulders, a long belly, and an edge where its bottom has broken off. */
export function bottleRoom(path: FlightPath, from: number, to: number): THREE.Mesh {
  const [rows, sides] = [34, 56];
  const position: number[] = [];
  const normal: number[] = [];
  const place: number[] = [];
  const index: number[] = [];
  const f = emptyFrame();
  const [wide, tall] = [13.8, 11.4];
  const v = new THREE.Vector3();
  for (let j = 0; j <= rows; j++) {
    const t = j / rows;
    const s = from + (to - from) * t;
    path.frame(s, f);
    // From the neck it widens quickly.
    const k = 0.26 + 0.74 * smoothstep(t, 0, 0.3) ** 0.8;
    for (let i = 0; i <= sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const [x, y] = [Math.cos(a) * wide * k, Math.sin(a) * tall * k + 0.6 * k];
      v.set(f.px + f.rx * x + f.ux * y, f.py + f.ry * x + f.uy * y, f.pz + f.rz * x + f.uz * y);
      position.push(v.x, v.y, v.z);
      normal.push(-Math.cos(a) * f.rx, -Math.sin(a), -Math.cos(a) * f.rz);
      place.push(a, (to - from) * t, to - s);
      if (i < sides && j < rows) {
        const q = j * (sides + 1) + i;
        index.push(q, q + 1, q + sides + 1, q + 1, q + sides + 2, q + sides + 1);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  g.setAttribute('aPlace', new THREE.Float32BufferAttribute(place, 3));
  g.setIndex(index);
  g.computeBoundingSphere();
  const mesh = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      uniforms: shared(),
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec3 aPlace; varying vec3 vW, vN, vP; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); vP = aPlace; gl_Position = projectionMatrix * (viewMatrix * w); }`,
      fragmentShader: /* glsl */ `
        varying vec3 vW, vN, vP;
        ${GLSL_SHARED}
        ${GLSL_NOISE}
        ${GLSL_ATMOSPHERE}
        void main() {
          // It has broken off in a jagged line.
          float edge = vP.z - 5.0 * abs(texture2D(uNoise, vec2(vP.x * 0.31, 0.2)).r - 0.5) * 2.0 - 2.4 * abs(fract(vP.x * 2.3) - 0.5);
          if (edge < 0.0) discard;
          vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
          float n = texture2D(uNoise, vec2(vP.x * 0.4, vP.y * 0.02)).r, m = texture2D(uNoise, vec2(vP.x * 0.9, vP.y * 0.05)).g;
          N = normalize(N + (n - 0.5) * 0.5 * vec3(0.3, 1.0, 0.2));
          float facing = abs(dot(N, V)), rim = pow(1.0 - facing, 2.2);
          vec3 light = uMoonColor * 0.5 + uAmbientTop * 1.2 + lampLight(vW, N) * 0.8 + sparkLight(vW, N) + 0.12;
          // Glass is thick at some places and thin at others, and lights run along it.
          float streak = smoothstep(0.62, 0.74, m) * 0.6 + smoothstep(0.03, 0.0, abs(fract(vP.x * 0.955 + 0.1 * n) - 0.5) - 0.03) * 0.5;
          vec3 c = vec3(0.03, 0.42, 0.2) * light * (0.6 + 0.9 * n) + vec3(0.35, 1.0, 0.6) * light * (rim * 0.8 + streak * 0.55);
          c += vec3(0.6, 1.0, 0.75) * smoothstep(0.7, 0.0, edge) * light * 1.4;
          vec3 R = reflect(-V, N);
          c += uMoonColor * pow(max(dot(R, uMoonDir), 0.0), 40.0) * 0.8;
          float a = clamp(0.42 + 0.4 * rim + streak * 0.3 + smoothstep(0.7, 0.0, edge) * 0.4, 0.0, 0.94);
          gl_FragColor = vec4(atmosphere(c, vW, N), a);
        }`,
    }),
  );
  mesh.renderOrder = 14;
  mesh.userData.own = true;
  return mesh;
}
