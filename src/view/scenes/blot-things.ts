import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent, Hole } from '../../game/types';
import { type Point, type Tone, tones } from '../mesher';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { GLSL_HOLES, holeUniform, outline, rims, setHoles } from '../openings';
import { dress, surface } from '../surface';
import { transform } from '../scatter';
import { halo } from '../wall-kit';
import type { Side, Site, Spring } from './blot-kit';
import { curtain, Drops, GLSL_FLUIDS, Spouts, type Stream } from './blot-ink';
import { letterGlass } from './blot-letters';
import { letters, post, strata } from './blot-print';
import { badge, ballModel, BRASS, chain, corkModel, glassOf, hamModel, INK_TONES, JAR, jarModel, made, PAPER, Prints, RUBBER, STAMP, stampModel, STEEL, TIMBER } from './blot-props';
import { type Bench, block, build, circle, forge } from './town-kit';

/** Whatever is in the way in the den, and what it does there. */

const TAU = Math.PI * 2;

/** The room around an obstacle, measured from the way. */
export interface Setting {
  floor: number;
  top: number;
  half: number;
}

interface Alive {
  e: Entity;
  node: THREE.Object3D;
  act(t: number, dt: number, ahead: number): void;
  end?(): void;
}

/** Rubber that runs: its ribs move along the U coordinate of the belt. */
export const beltRubber = (): string => {
  const material = surface('skin', 'den-belt');
  if (!material.userData.runs) {
    material.userData.runs = true;
    material.fragmentShader = material.fragmentShader.replace(
      '#ifdef INSECT_EYE',
      /* glsl */ `float rib = abs(fract(vT.x * 0.62 - uTime * 2.1) - 0.5) * 2.0;
  color *= 0.62 + 0.5 * smoothstep(0.55, 0.75, rib);
  #ifdef INSECT_EYE`,
    );
    material.needsUpdate = true;
  }
  return 'den-belt';
};
/** How fast parcels travel on the belts, in units per second: as fast as the ribs. */
export const BELT = 2.1 / 0.62;

// ------------------------------------------------------------------------------------ materials

let moltenKept: THREE.ShaderMaterial | null = null;
/** Wax that sets while one looks at it: `uHeat` is set for every thing that is drawn with it. */
function moltenWax(): THREE.ShaderMaterial {
  moltenKept ??= new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHeat: { value: 1 } },
    vertexShader: 'varying vec3 vW, vN, vP; void main() { vP = position; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vP; uniform float uHeat;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_FLUIDS}
      void main() {
        vec3 N = normalize(vN);
        float a = atan(vP.z, vP.x), run = texture2D(uNoise, vec2(a * 0.32, vP.y * 0.05 + uTime * 0.05 * uHeat)).r;
        N = normalize(N + vec3(run - 0.5, 0.0, 0.5 - run) * 0.5);
        // Below it is still hot when the top has set.
        float heat = uHeat * (0.72 + 0.5 * run) + 0.2 * smoothstep(-2.0, -11.0, vP.y);
        gl_FragColor = vec4(atmosphere(molten(vW, N, clamp(heat, 0.0, 1.0)), vW, N), 1.0);
      }`,
  });
  return moltenKept;
}

/** A soft dark spot on the floor under something that is about to come down. */
function shadow(): THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2),
    new THREE.ShaderMaterial({
      uniforms: { uDark: { value: 0 } },
      transparent: true,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -8,
      vertexShader: 'varying vec2 vP; void main() { vP = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'varying vec2 vP; uniform float uDark; void main() { float r = length(vP); gl_FragColor = vec4(0.02, 0.012, 0.05, smoothstep(1.0, 0.72, r) * uDark); }',
    }),
  );
  mesh.renderOrder = 4;
  mesh.userData.own = true;
  return mesh;
}

// ------------------------------------------------------------------------------------- builders

/** The head of the great press with its rod: from `low` upwards. */
function pressHead(bench: Bench, r: number, low: number, top: number): void {
  const at: Point = [0, 0, 0];
  const up: Point = [0, 1, 0];
  bench('skin').lathe(at, up, [[low, 0.001], [low, r * 0.9], [low + 0.1, r * 1.02], [low + 0.8, r * 1.02], [low + 0.9, r * 0.96]], 24, RUBBER[2] as Tone);
  bench('wood').lathe(at, up, [[low + 0.85, r * 0.98], [low + 0.95, r * 1.06], [low + 4.2, r * 1.06], [low + 4.5, r * 0.92], [low + 4.6, r * 0.7]], 24, TIMBER[1] as Tone);
  const gold = bench('gold');
  for (const y of [1.4, 3.6]) gold.lathe(at, up, [[low + y - 0.22, r * 1.05], [low + y - 0.18, r * 1.12], [low + y + 0.18, r * 1.12], [low + y + 0.22, r * 1.05]], 24, BRASS[1] as Tone);
  gold.lathe(at, up, [[low + 4.5, r * 0.95], [low + 5.2, r * 0.9], [low + 6.2, r * 0.66], [low + 6.8, 1.7], [low + 7.4, 1.6]], 20, BRASS[0] as Tone);
  const steel = bench('metal');
  steel.lathe(at, up, [[low + 7.2, 1.38], [top, 1.38]], 14, STEEL[1] as Tone);
  for (let y = low + 9.4; y < top; y += 4.4) gold.lathe(at, up, [[y - 0.5, 1.36], [y - 0.4, 1.72], [y + 0.4, 1.72], [y + 0.5, 1.36]], 14, BRASS[1] as Tone);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; gold.ball(Math.cos(a) * r * 1.09, low + 2.5, Math.sin(a) * r * 1.09, 0.2, BRASS[3] as Tone, 6, 4); }
}

/** A plunger of steel: its head at `edge`, the rest goes on for `long` upwards (1) or downwards (-1). */
function plunger(bench: Bench, r: number, edge: number, way: 1 | -1, long: number): void {
  const at: Point = [0, edge, 0];
  const up: Point = [0, way, 0];
  bench('skin').lathe(at, up, [[0, 0.001], [0.02, r * 0.55], [0.3, r * 0.86], [0.8, r]], 18, RUBBER[0] as Tone);
  const steel = bench('metal');
  steel.lathe(at, up, [[0.75, r], [1.1, r], [1.15, r * 0.9], [1.5, r * 0.9], [1.55, r], [1.9, r], [1.95, r * 0.9], [2.3, r * 0.9], [2.35, r], [4.6, r], [5, r * 0.78], [long, r * 0.78]], 20, STEEL[1] as Tone);
  for (const y of [1.32, 2.12]) bench('skin').lathe(at, up, [[y - 0.18, r * 0.92], [y - 0.1, r * 1.03], [y + 0.1, r * 1.03], [y + 0.18, r * 0.92]], 18, INK_TONES[2] as Tone);
  const gold = bench('gold');
  for (let y = 5.6; y < long; y += 3.6) gold.lathe(at, up, [[y - 0.4, r * 0.78], [y - 0.3, r * 0.96], [y + 0.3, r * 0.96], [y + 0.4, r * 0.78]], 16, BRASS[1] as Tone);
}

/** One turn of the great spring. */
function turn(bench: Bench, r: number, thick: number, long: number): void {
  const n = 60;
  const wire = Array.from({ length: n + 1 }, (_, i): Point => { const a = (i / n) * TAU; return [Math.cos(a) * r, Math.sin(a) * r, long * (0.5 - i / n)]; });
  bench('metal').tube(wire, thick * 0.66, 9, STEEL[1] as Tone, { caps: false });
  // Where one turn goes over into the next it is held by a clamp, and ink sticks to it.
  bench('gold').tube([wire[1] as Point, wire[0] as Point, [r, -0.7, long * 0.5 + 0.18]], thick * 0.86, 9, BRASS[1] as Tone);
  bench('skin').tube([[0.4, -r, -long * 0.25 + 0.2], [0, -r, -long * 0.25], [-0.5, -r, -long * 0.25 - 0.2]], thick * 0.74, 9, INK_TONES[0] as Tone);
  bench('skin').tube([[0, -r - thick * 0.6, -long * 0.25], [0, -r - thick * 1.2, -long * 0.25], [0, -r - thick * 1.7, -long * 0.25]], (t) => 0.1 + 0.16 * t, 6, INK_TONES[0] as Tone);
}

const WAXES = [tones('#b81e30', '#f05a58', '#6a0c1c'), tones('#c8862a', '#ffd070', '#7a4a14'), tones('#6a3a9a', '#b890e8', '#38195c'), tones('#2c7a58', '#80d8a8', '#124030')] as const;
/** A seal as large as a shield on its chain. The middle of the seal is the origin. */
function shield(bench: Bench, r: number, kind: number, long: number): void {
  const wax = bench('cap');
  const [mid, light, deep] = WAXES[kind % WAXES.length] as unknown as [Tone, Tone, Tone];
  const wave = (_t: number, a: number): number => 1 + 0.045 * Math.sin(a * 3 + kind) + 0.03 * Math.sin(a * 7 + 1);
  wax.lathe([0, 0, 0], [0, 0, 1], [[-0.6, 0.001], [-0.6, r * 0.7], [-0.35, r * 0.98], [0.1, r * 1.02], [0.5, r * 0.94], [0.62, r * 0.82], [0.56, r * 0.76]], 30, mid, wave);
  wax.lathe([0, 0, 0], [0, 0, 1], [[0.56, r * 0.76], [0.2, r * 0.72], [0.16, 0.001]], 30, deep);
  wax.tube(circle(0, 0, r * 0.62, 26, 0.24), 0.11, 5, light, { closed: true });
  const steel = bench('metal');
  steel.tube(circle(0, r * 0.98, 0.7, 12).map(([x, y]): Point => [0, y, x]), 0.2, 5, STEEL[1] as Tone, { closed: true });
  chain(steel, 0, r * 0.98 + 0.5, 0, long, 0.62);
}

/** A ladle, its bowl around the origin; the handle ends `long` units above in a hook. */
function ladle(bench: Bench, r: number, long: number): void {
  const copper = tones('#c86a38', '#ffb888', '#7a3218');
  const gold = bench('gold');
  const profile: [number, number][] = Array.from({ length: 9 }, (_, i) => { const a = (i / 8) * (Math.PI / 2); return [-Math.cos(a) * r, Math.max(0.001, Math.sin(a) * r)]; });
  gold.lathe([0, 0.4, 0], [0, 1, 0], [...profile, [0.12, r * 1.06], [0.26, r * 1.04], [0.2, r * 0.94], [-0.3, r * 0.9]], 26, copper[0] as Tone);
  bench('glow').lathe([0, 0.4, 0], [0, 1, 0], [[-0.3, r * 0.92], [-0.22, r * 0.5], [-0.18, 0.001]], 20, new THREE.Color('#a85a18'));
  gold.tube([[0, 0.5, -r * 0.98], [0, 2.2, -r * 1.02], [0, long * 0.5, -r * 0.6], [0, long - 1.4, 0]], (t) => 0.42 - 0.12 * t, 8, copper[0] as Tone);
  gold.tube([[0, long - 1.5, 0], [0, long - 0.6, 0.5], [0, long, 0.3], [0, long + 0.1, -0.5], [0, long - 0.5, -0.8]], 0.3, 6, copper[1] as Tone);
  // Letters look out of the soup.
  const cap = bench('cap');
  const tone = new THREE.Color('#ffc048');
  for (const [x, z, a] of [[-0.8, 0.5, 0.4], [0.7, 0.2, -0.5], [0, -0.7, 0.1]] as const) {
    cap.tube([[x - 0.35, 0.1, z], [x + a * 0.3, 0.95, z], [x + 0.4, 0.1, z]], 0.14, 6, tone);
    cap.tube([[x - 0.18, 0.45, z], [x + 0.24, 0.45, z]], 0.11, 5, tone);
  }
}

/** An umbrella that keeps the ink off an opening. Its rim is `r` wide, the middle of the rim the origin. */
function umbrella(bench: Bench, x: number, y: number, r: number, kind: number): void {
  const cloth = bench('cloth');
  const [red, cream] = [new THREE.Color(['#c8283c', '#e0a030', '#2f7a9c'][kind % 3] as string), PAPER[2] as Tone];
  const n = 10;
  const rows = 5;
  const at = (i: number, k: number): Point => {
    const t = k / rows;
    const a = (i / n) * TAU;
    // Between the ribs the cloth sags.
    const w = r * Math.sin(t * 1.35) / Math.sin(1.35);
    return [x + Math.cos(a) * w, y + r * 0.62 * Math.cos(t * 1.5) , Math.sin(a) * w * 0.8 + 0.2];
  };
  for (let i = 0; i < n; i++) for (let k = 0; k < rows; k++) cloth.quad([at(i + 1, k), at(i, k), at(i, k + 1), at(i + 1, k + 1)], i % 2 ? red : cream, 0.8 + 0.25 * (1 - k / rows));
  const gold = bench('gold');
  for (let i = 0; i < n; i++) gold.ball(...at(i, rows), 0.16, BRASS[1] as Tone, 6, 4);
  gold.tube([[x, y + r * 0.6, 0.2], [x, y + r * 0.62 + 1, 0.2]], 0.14, 6, BRASS[1] as Tone);
}

/** A candle from the floor up; the wax ends at `top`, its flame above it. */
function candle(bench: Bench, r: number, floor: number, top: number, kind: number): void {
  const tone = new THREE.Color(['#f0d8a8', '#d8485a', '#e8b04c'][kind % 3] as string);
  const cap = bench('cap');
  const edge = top - 1;
  cap.lathe([0, 0, 0], [0, 1, 0], [[floor - 1, r * 1.9], [floor + 0.6, r * 1.5], [floor + 1.6, r * 1.08], [edge - 6, r], [edge - 0.4, r * 0.98], [edge, r * 0.86], [edge - 0.1, r * 0.6], [edge - 0.45, r * 0.3], [edge - 0.5, 0.001]], 18, (t) => shade.copy(tone).multiplyScalar(0.62 + 0.42 * t), (t, a) => 1 + 0.05 * t * Math.sin(a * 3 + kind) + 0.03 * Math.sin(a * 7));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + kind;
    const long = 2.4 + 5 * Math.abs(Math.sin(i * 2.3 + kind));
    const [c, s] = [Math.cos(a) * r, Math.sin(a) * r];
    cap.tube([[c * 0.9, edge, s * 0.9], [c * 1.02, edge - long * 0.5, s * 1.02], [c * 1.04, edge - long, s * 1.04]], (t) => 0.2 + 0.17 * t * t, 6, tone);
  }
  bench('skin').tube([[0, edge - 0.6, 0], [0.06, edge + 0.7, 0]], 0.09, 5, new THREE.Color('#3a2a24'));
}
const shade = new THREE.Color();

/** A flame, 2.4 high, its foot at the origin. */
export const flameModel = (assets: Site['assets']): string =>
  forge(assets, 'den_flame', (bench) => {
    bench('glow').lathe([0, 0, 0], [0, 1, 0], [[0, 0.05], [0.4, 0.34], [0.9, 0.36], [1.5, 0.2], [2, 0.07], [2.4, 0.001]], 10, (t) => shade.set('#ff8424').lerp(WHITE_HOT, Math.min(1, t * 1.4)));
  });
const WHITE_HOT = new THREE.Color('#fff2c0');

// --------------------------------------------------------------------------------- pigeonholes

const CELL = [2.9, 2.2] as const;

let plainCubbies: THREE.ShaderMaterial | null = null;
/** Pigeonholes with letters in them, on a flat front that looks to +Z; what is in a cell is worked out behind it. */
export function cubbies(holes: readonly Hole[]): THREE.ShaderMaterial {
  if (holes.length === 0 && plainCubbies) return plainCubbies;
  const uHoles = holeUniform();
  setHoles(uHoles, holes);
  const material = new THREE.ShaderMaterial({
    uniforms: { ...shared(), uHoles, uPost: { value: letters() }, uStrata: { value: strata() } },
    vertexShader: 'varying vec2 vP; varying vec3 vW, vEye, vX, vY, vZ; void main() { vP = position.xy; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vX = normalize(modelMatrix[0].xyz); vY = normalize(modelMatrix[1].xyz); vZ = normalize(modelMatrix[2].xyz); vEye = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vW, vEye, vX, vY, vZ;
      uniform sampler2D uPost, uStrata;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_HOLES}
      float rnd(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
      vec3 lit(vec3 c, vec3 n, float ao) {
        vec3 N = normalize(vX * n.x + vY * n.y + vZ * n.z);
        return c * (ambientLight(N) * 1.5 * ao + uMoonColor * max(dot(N, uMoonDir), 0.0) * 1.2 * ao + lampLight(vW, N) * (0.35 + 0.65 * ao) + sparkLight(vW, N) * ao);
      }
      void main() {
        float gap = gapAt(vP);
        if (gap < 0.0) discard;
        const vec2 S = vec2(${CELL[0].toFixed(2)}, ${CELL[1].toFixed(2)});
        vec2 q = vP / S, id = floor(q), f = (fract(q) - 0.5) * S, h = S * 0.5 - 0.16;
        vec3 c;
        // Around the openings there is a frame of thick boards.
        if (any(greaterThan(abs(f), h)) || gap < 0.42) {
          float grain = texture2D(uNoise, abs(f.x) > h.x ? vec2(vP.x * 0.9, vP.y * 0.05) : vec2(vP.y * 0.9, vP.x * 0.05)).g;
          c = lit(mix(vec3(0.2, 0.085, 0.035), vec3(0.47, 0.24, 0.1), grain), vec3(0.0, 0.0, 1.0), 1.0);
        } else {
          // What is in the cell is worked out behind its opening.
          const float deep = 2.6;
          vec3 d = normalize(vec3(vP, 0.0) - vEye);
          vec3 t = vec3(((d.x > 0.0 ? h.x : -h.x) - f.x) / d.x, ((d.y > 0.0 ? h.y : -h.y) - f.y) / d.y, -deep / d.z);
          float r = rnd(id), full = r < 0.12 ? 0.0 : 0.35 + 0.6 * rnd(id + 7.0);
          // A pile of letters, seen from the side.
          float pile = -h.y + full * h.y * 2.0, start = 0.25 + 0.6 * rnd(id + 3.0);
          vec3 best = vec3(0.35, 0.16, 0.07) * 0.6, n = vec3(0.0, 0.0, 1.0);
          float far = min(min(t.x, t.y), t.z), ao = 0.35;
          vec3 hit = vec3(f, 0.0) + d * far;
          ao = mix(0.62, 0.16, clamp(-hit.z / deep, 0.0, 1.0));
          n = far == t.x ? vec3(-sign(d.x), 0.0, 0.0) : far == t.y ? vec3(0.0, -sign(d.y), 0.0) : n;
          float tp = -start / d.z;
          vec3 at = vec3(f, 0.0) + d * tp;
          vec2 tilt = vec2(rnd(id + 11.0), rnd(id + 13.0)) - 0.5;
          if (r >= 0.12 && tp < far && at.y < pile + at.x * tilt.x * 0.22 && abs(at.x) < h.x - 0.12 * rnd(id + 17.0)) {
            vec2 uv = r < 0.45 ? vec2(at.x + r * 60.0, at.y + rnd(id + 5.0) * 40.0) / vec2(24.0, 18.0) : (vec2(at.x, at.y) * 1.6 + id * 7.7) / 25.0;
            best = r < 0.45 ? texture2D(uStrata, uv).rgb : texture2D(uPost, uv).rgb;
            n = vec3(0.0, 0.0, 1.0); ao = 0.85 * smoothstep(-0.2, 0.7, h.x - abs(at.x) + 0.15);
          } else if (r >= 0.12) {
            // The top of the pile.
            float ty = (pile - f.y) / d.y;
            vec3 on = vec3(f, 0.0) + d * ty;
            if (d.y < 0.0 && ty < far && on.z < -start) { best = texture2D(uPost, (on.xz * 1.6 + id * 3.1) / 25.0).rgb; n = vec3(0.0, 1.0, 0.0); ao = 0.6; }
          }
          c = lit(best, n, ao);
          // In some of them somebody has a light.
          float lamp = step(0.93, rnd(id + 23.0));
          c += vec3(1.0, 0.5, 0.14) * lamp * (0.55 + 0.1 * sin(uTime * 3.0 + r * 40.0)) * best * 2.2;
        }
        c += vec3(1.0, 0.62, 0.24) * exp(-gap * 1.1) * 0.35;
        gl_FragColor = vec4(atmosphere(c, vW, vZ), 1.0);
      }`,
  });
  if (holes.length === 0) plainCubbies = material;
  return material;
}

/** A wall of pigeonholes, full of letters; openings where somebody has taken the boards out. */
function pigeonholes(e: Entity, { floor, top, half }: Setting): THREE.Group {
  const group = new THREE.Group();
  const [left, right, high, low] = [-half - 4, half + 4, Math.min(top + 2, 22), floor - 1];
  const material = cubbies(e.holes);
  const front = new THREE.Mesh(new THREE.PlaneGeometry(right - left, high - low).translate((left + right) / 2, (high + low) / 2, 0.6), material);
  front.userData.own = true;
  group.add(front);
  group.add(made((bench) => {
    const wood = bench('wood');
    for (const hole of e.holes) {
      const line = outline(hole, 0, 40);
      line.forEach(([x, y], i) => {
        const [p, q] = line[(i + 1) % line.length] as [number, number];
        wood.quad([[p, q, 0.7], [x, y, 0.7], [x, y, -2.6], [p, q, -2.6]], TIMBER[0] as Tone, [0.95, 0.95, 0.35, 0.35]);
      });
      wood.tube(line.map(([x, y]): Point => [x + Math.sign(x - hole.x) * 0.16, y + Math.sign(y - hole.y) * 0.16, 0.66]), 0.26, 6, TIMBER[1] as Tone, { closed: true });
    }
  }));
  const light = rims(e.holes, '#ffc878', 0.95);
  light.userData.own = true;
  group.add(light);
  return group;
}

// ------------------------------------------------------------------------------------- the lot

const SHAKE = 78;
/** So high above its place a stamp waits: only its rubber looks out of the dark. */
const WAITING = 36;

export class Things {
  readonly group = new THREE.Group();
  /** Looks of jets that are drawn here. */
  static readonly JETS: ReadonlySet<string> = new Set(['inkjet', 'wax', 'tap']);
  readonly drops = new Drops();
  private readonly spouts = new Spouts();
  /** Prints that are made while one flies. */
  private readonly prints = new Prints(48);
  private readonly fresh: { i: number; at: number }[] = [];
  private readonly alive: Alive[] = [];
  private readonly springs: Entity[] = [];
  private readonly v = new THREE.Vector3();
  private readonly way = new THREE.Vector3();

  constructor(
    private readonly site: Site,
    private readonly setting: (s: number) => Setting,
  ) {
    this.group.add(this.drops.mesh, this.spouts.mesh, this.prints.mesh);
    for (const kind of [0, 1, 2, 3]) {
      stampModel(site.assets, kind);
      jarModel(site.assets, kind);
      hamModel(site.assets, kind);
    }
    flameModel(site.assets);
  }

  spring({ s, x, radius, period, on, phase }: Spring): void {
    this.springs.push({ id: this.springs.length * 3 + 1, s, x, y: 0, radius, look: 'inkjet', cycle: { period, on, phase } } as Entity);
  }

  private keep(e: Entity, node: THREE.Object3D, act: Alive['act'], end?: () => void): THREE.Object3D {
    this.alive.push({ e, node, act, ...(end ? { end } : {}) });
    return node;
  }

  private model(name: string, variant = ''): THREE.Object3D {
    const object = dress(this.site.assets.clone(name), variant);
    object.position.set(0, 0, 0);
    return object;
  }

  // --------------------------------------------------------------------------------- posts and so on

  obstacle(e: Entity): THREE.Object3D | null {
    const { floor, top } = this.setting(e.s);
    const { assets } = this.site;
    switch (e.look) {
      case 'stamp':
        return this.stamp(e, floor);
      case 'press':
        return this.press(e, top);
      case 'piston':
        return made((bench) => (e.low > -50 ? plunger(bench, e.radius, e.low, 1, 26) : plunger(bench, e.radius, e.high, -1, 26)));
      case 'belt':
        return this.belt(e);
      case 'parcel': {
        const object = this.model('den_parcel');
        object.scale.setScalar(e.radius / 1.6);
        return gait(object, 'tumble');
      }
      case 'waxdrop':
        return this.waxdrop(e, floor);
      case 'seal':
        return gait(made((bench) => shield(bench, e.radius, e.id, (14 / 1.6) * e.radius)), 'hang');
      case 'waxstick': {
        const object = this.model('den_bar');
        if (e.id % 2) object.rotation.y = Math.PI;
        return object;
      }
      case 'candle':
        return this.candle(e, floor);
      case 'ham': {
        const group = new THREE.Group();
        const ham = this.model(hamModel(assets, e.id));
        ham.position.y = e.low + 8.9;
        ham.rotation.y = 0.12 * Math.sin(e.id);
        group.add(ham, made((bench) => bench('cloth').tube([[0, e.low + 8.6, 0], [0, top + 6, 0]], 0.24, 6, new THREE.Color('#f0dcb0'), { caps: false })));
        return group;
      }
      case 'sausages':
        return this.sausages(e);
      case 'jar': {
        const group = new THREE.Group();
        const jar = this.model(jarModel(assets, [0, 1, 3][e.id % 3] as number), JAR);
        jar.scale.setScalar(e.radius / 2.1);
        jar.position.y = -2.3 * (e.radius / 2.1);
        group.add(jar);
        return gait(group, 'tumble');
      }
      case 'cork': {
        const object = this.model(corkModel(assets));
        object.scale.setScalar(e.radius / 1.3);
        return gait(object, 'tumble');
      }
      case 'ladle':
        return gait(made((bench) => ladle(bench, e.radius, (14 / 1.6) * e.radius)), 'hang');
      case 'quill': {
        const group = new THREE.Group();
        const quill = this.model('den_quill');
        quill.position.y = floor - 0.6;
        quill.scale.set(1, (Math.min(top, 15) - floor) / 27, 1);
        quill.rotation.set(0.02 * Math.sin(e.id * 3), 0.3 * Math.sin(e.id), 0.05 * Math.sin(e.id * 7));
        group.add(quill);
        this.target(e, floor, 1.7, 6);
        return group;
      }
      case 'pile': {
        const object = this.model('den_pile');
        object.scale.set(1, (e.high - floor) / 18, 1);
        object.position.y = floor;
        object.rotation.y = e.id * 1.3;
        return object;
      }
      case 'blotlet':
        return this.blotlet(e);
      case 'paperball': {
        const object = this.model(ballModel(assets, e.id % 2), post());
        object.scale.setScalar(e.radius / 0.97);
        return gait(object, 'roll');
      }
      default:
        return null;
    }
  }

  /** The old print on the floor and the shadow that grows on it, below whatever is about to fall. */
  private target(e: Entity, floor: number, size: number, mark: number): THREE.Group {
    const group = new THREE.Group();
    const spot = shadow();
    const print = badge(mark, ['#2434b8', '#b81e38', '#1c7a58', '#6a2a9a'][e.id % 4] as string);
    print.rotation.x = -Math.PI / 2;
    print.position.y = 0.06;
    spot.position.y = 0.1;
    group.add(spot, print);
    this.site.spot(e.s, e.x, floor + 0.15, group.position);
    group.rotation.y = -this.site.path.heading(e.s);
    this.group.add(group);
    this.keep(e, group, (t, _dt, ahead) => {
      const near = THREE.MathUtils.smoothstep(SHAKE + 34 - ahead, 0, 46);
      spot.scale.setScalar(size * (0.5 + 0.75 * near + 0.05 * Math.sin(t * 9) * near));
      print.scale.setScalar(size * 1.12);
      (spot.material.uniforms.uDark as THREE.IUniform<number>).value = near * (e.fallen >= 1 ? 0.35 : 0.62);
      group.visible = ahead < 200;
    }, () => this.group.remove(group));
    return group;
  }

  private stamp(e: Entity, floor: number): THREE.Object3D {
    const { assets } = this.site;
    const make = (): THREE.Object3D => {
      const stamp = this.model(stampModel(assets, e.id));
      stamp.scale.set(e.radius / STAMP.radius, (e.high - floor) / STAMP.tall, e.radius / STAMP.radius);
      stamp.rotation.y = 0.4 * Math.sin(e.id * 2.1);
      const sign = badge(e.id % 8, '#f4e6c4', 0.17);
      sign.scale.set(1.75, 1.75, 1);
      sign.position.set(0, 11.2, 2.98);
      stamp.add(sign);
      return stamp;
    };
    const group = new THREE.Group();
    const falling = make();
    falling.position.y = floor;
    group.add(falling);
    this.target(e, floor, e.radius * 1.15, e.id % 8);
    // Until it falls it hangs in the machine and trembles.
    const waiting = new THREE.Group();
    const twin = make();
    twin.position.y = floor + WAITING;
    waiting.add(twin, made((bench) => bench('metal').tube([[0, floor + WAITING + STAMP.tall, 0], [0, floor + WAITING + STAMP.tall + 16, 0]], 0.7, 8, STEEL[0] as Tone, { caps: false })));
    this.site.spot(e.s, e.x, 0, waiting.position);
    waiting.rotation.y = -this.site.path.heading(e.s);
    this.group.add(waiting);
    this.keep(e, waiting, (t, _dt, ahead) => {
      waiting.visible = e.fallen < 0.38 && ahead > -10;
      const k = THREE.MathUtils.smoothstep(SHAKE + 20 - ahead, 0, 20);
      twin.position.x = 0.09 * k * Math.sin(t * 41 + e.id);
      twin.position.y = floor + WAITING - 1.4 * k;
    }, () => this.group.remove(waiting));
    return group;
  }

  private press(e: Entity, top: number): THREE.Object3D {
    const kind = Math.round(e.baseX) + Math.round(e.s);
    const group = new THREE.Group();
    group.add(made((bench) => pressHead(bench, e.radius * 0.94, e.low, top + 14)));
    const sign = badge(Math.abs(kind) % 8, '#f4e6c4', 0.16);
    sign.scale.set(1.35, 1.35, 1);
    sign.position.set(0, e.low + 2.5, e.radius * 1.01);
    group.add(sign);
    let before = 0;
    let falling = false;
    this.keep(e, group, (t, _dt, ahead) => {
      const down = e.y < before;
      // The moment in which it turns: now it hits the table.
      if (falling && !down && ahead < 90 && ahead > -6) {
        this.site.spot(e.s, e.x, e.low + e.y - 0.2, this.v);
        this.drops.burst({ position: this.v, count: 9, spread: 7, radius: 2.6, size: 0.24, life: 0.8 }, t);
        this.site.sound('stamp', { gain: 0.42 * THREE.MathUtils.smoothstep(90 - ahead, 0, 60), rate: 1.15 + 0.1 * Math.sin(e.id), pan: Math.max(-1, Math.min(1, e.x / 12)) });
      }
      falling = down;
      before = e.y;
    });
    return group;
  }

  private belt(e: Entity): THREE.Object3D {
    const group = new THREE.Group();
    const { half } = this.setting(e.s);
    const w = half + 5;
    const r = e.radius;
    group.add(made((bench) => {
      const belt = bench(`skin|${beltRubber()}`);
      const tone = RUBBER[1] as Tone;
      const deep = r * 0.86;
      // Above it runs to the right, below back to the left.
      belt.quad([[-w, r * 0.72, deep], [w, r * 0.72, deep], [w, r * 0.72, -deep], [-w, r * 0.72, -deep]], tone, 1.5);
      belt.quad([[w, -r * 0.72, deep], [-w, -r * 0.72, deep], [-w, -r * 0.72, -deep], [w, -r * 0.72, -deep]], tone, 0.9);
      const steel = bench('metal');
      for (const z of [-1, 1]) {
        block(steel, 0, -r * 0.34, z * r * 0.96, w * 2, r * 0.68, 0.34, STEEL[0] as Tone, 0.06);
        block(bench('gold'), 0, -0.1, z * r * 1.02, w * 2, 0.2, 0.36, BRASS[1] as Tone, 0.04);
      }
      for (let x = -w + 1; x < w; x += 2.6) {
        steel.lathe([x, 0, -deep], [0, 0, 1], [[0, r * 0.62], [deep * 2, r * 0.62]], 10, STEEL[1] as Tone);
        bench('gold').lathe([x, 0, r * 1.0], [0, 0, 1], [[0, 0.4], [0.16, 0.36], [0.22, 0.001]], 8, BRASS[0] as Tone);
      }
    }));
    // Whatever travels on it.
    const cargo = this.site.assets.merged('den_letter');
    const count = 9;
    const mesh = new THREE.InstancedMesh(cargo.geometry, surface('merged'), count);
    mesh.frustumCulled = false;
    group.add(mesh);
    const m = new THREE.Matrix4();
    this.keep(e, group, (t) => {
      for (let i = 0; i < count; i++) {
        const x = ((((i + 0.5) / count) * w * 2 + t * BELT + e.id * 5) % (w * 2)) - w;
        m.multiplyMatrices(transform(x, r * 0.72 + 0.16, 0.25 * Math.sin(i * 5), Math.sin(i * 7.7 + e.id) * 0.5, 0.52, -Math.PI / 2), cargo.matrix);
        mesh.setMatrixAt(i, m);
      }
      mesh.instanceMatrix.needsUpdate = true;
    }, () => mesh.dispose());
    return group;
  }

  private waxdrop(e: Entity, floor: number): THREE.Object3D {
    const group = new THREE.Group();
    const shape = build((bench) => bench('glow').lathe([0, 0, 0], [0, 1, 0], [[floor - 1, e.radius * 2.6], [floor + 0.6, e.radius * 1.9], [floor + 2, e.radius * 1.25], [floor + 5, e.radius * 1.04], [e.high - 3, e.radius], [e.high - 1.2, e.radius * 0.86], [e.high - 0.2, e.radius * 0.5], [e.high + 0.6, e.radius * 0.2], [e.high + 1.3, 0.05]], 20, new THREE.Color('#ffffff'), (t, a) => 1 + 0.07 * Math.sin(a * 5 + t * 6) + 0.04 * Math.sin(a * 11)));
    const material = moltenWax();
    let landed = -1;
    shape.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.material = material;
      node.onBeforeRender = () => {
        (material.uniforms.uHeat as THREE.IUniform<number>).value = landed < 0 ? 0.74 : 0.08 + 0.62 * Math.exp(-(G.uTime.value - landed) * 0.7);
        material.uniformsNeedUpdate = true;
      };
    });
    group.add(shape);
    this.target(e, floor + 0.9, e.radius * 1.3, 6).traverse((node) => (node.visible = node.type === 'Group' || node.renderOrder === 4));
    this.keep(e, group, (t) => {
      if (landed < 0 && e.fallen >= 1) landed = t;
    });
    return group;
  }

  private candle(e: Entity, floor: number): THREE.Object3D {
    const group = made((bench) => candle(bench, e.radius * 0.96, floor, e.high, e.id));
    const flame = this.model(flameModel(this.site.assets));
    flame.position.y = e.high - 1;
    group.add(flame);
    const glow = halo(0, e.high + 0.4, 0, 2.9, '#e08020');
    glow.userData.own = true;
    group.add(glow);
    return this.keep(e, group, (t) => {
      flame.scale.set(1 + 0.1 * Math.sin(t * 17 + e.id), 0.94 + 0.12 * Math.sin(t * 11 + e.id * 2), 1);
      flame.rotation.z = 0.08 * Math.sin(t * 6.3 + e.id);
    });
  }

  private sausages(e: Entity): THREE.Object3D {
    const group = new THREE.Group();
    const { half } = this.setting(e.s);
    const long = 4.3;
    const r = e.radius * 0.95;
    const model = forge(this.site.assets, 'den_sausage', (bench) => glassOf(bench, [[0, 0.16], [0.16, 0.5], [0.5, 0.84], [1, 1.02], [1.7, 1.1], [long - 1.7, 1.1], [long - 1, 1.02], [long - 0.5, 0.84], [long - 0.16, 0.5], [long, 0.16]], 0.98, long - 0.05, '#ffc8b0', 14));
    const variant = letterGlass('den-sausage', { size: 0.62, layers: 3, speed: 0.06, liquid: '#4a1420', tone: '#ffb04c', power: 1.05 });
    const part = this.site.assets.parts(model)[0];
    if (!part) return group;
    const count = Math.ceil((half * 2 + 6) / (long + 0.45));
    const mesh = new THREE.InstancedMesh(part.geometry, surface('glass', variant), count);
    mesh.frustumCulled = false;
    const m = new THREE.Matrix4();
    const first = (-count * (long + 0.45)) / 2;
    const bow = (x: number): number => 0.16 * Math.sin(x * 0.5 + e.id);
    for (let i = 0; i < count; i++) {
      const x = first + i * (long + 0.45) + 0.2;
      const lean = (bow(x + long) - bow(x)) / long;
      m.copy(transform(x, bow(x), 0, 0, [r / 1.1, 1, r / 1.1], 0, -Math.PI / 2 + lean));
      mesh.setMatrixAt(i, m);
    }
    group.add(mesh, made((bench) => {
      const twine = bench('cloth');
      const tone = new THREE.Color('#f0dcb0');
      for (let i = 0; i <= count; i++) {
        const x = first + i * (long + 0.45);
        twine.ball(x, bow(x), 0, [0.36, 0.3, 0.3], tone, 7, 5);
        twine.tube([[x, bow(x), 0], [x + 0.1, bow(x) + 0.7, 0.2], [x - 0.24, bow(x) + 1.15, 0.1]], 0.07, 4, tone);
        // Beside the way they are tied to the ceiling: inside of it a string would look solid.
        if (Math.abs(x) > 13.4 && i % 2) twine.tube([[x, bow(x), 0], [x + Math.sign(x) * 1.2, 34, 0]], 0.12, 5, tone, { caps: false });
      }
    }));
    this.keep(e, group, () => undefined, () => mesh.dispose());
    return group;
  }

  private blotlet(e: Entity): THREE.Object3D {
    const group = new THREE.Group();
    const blot = this.model('den_blotlet');
    const size = e.radius / 1.75;
    group.add(blot);
    const beat = 5.2 + (e.id % 3) * 0.5;
    return this.keep(e, gait(group, 'still'), (t, _dt, ahead) => {
      // It hops, and gets flat whenever it comes down.
      const q = Math.abs(Math.sin(t * beat + e.id));
      const flat = 1 - 0.2 * Math.exp(-q * 7) + 0.07 * q;
      blot.scale.set((size * 1.02) / Math.sqrt(flat), size * flat, (size * 1.02) / Math.sqrt(flat));
      blot.position.y = 0.34 * q - 0.12;
      blot.rotation.set(0, 0.25 * Math.sin(t * 2.3 + e.id), 0.13 * Math.sin(t * beat * 0.5 + e.id));
      if (ahead < 90 && ahead > 0 && Math.random() < 0.07) {
        this.site.spot(e.s, e.x, e.y - e.radius * 0.7, this.v);
        this.drops.burst({ position: this.v, count: 1, spread: 3, radius: 0.8, size: 0.2, life: 0.7 }, t);
      }
    });
  }

  // -------------------------------------------------------------------------------- walls and rings

  hazard(e: Entity): THREE.Object3D | null {
    const setting = this.setting(e.s);
    if (e.look === 'coil') {
      const group = new THREE.Group();
      const ring = made((bench) => turn(bench, e.long, e.radius, 16));
      // The engine lets every ring begin at another angle; here all of them are one wire.
      ring.rotation.z = -(e.id % 7);
      group.add(ring);
      return group;
    }
    if (e.look === 'pigeonholes') return pigeonholes(e, setting);
    if (e.look === 'waxfall' || e.look === 'inkfall') {
      const wax = e.look === 'waxfall';
      const group = new THREE.Group();
      const reach = Math.min(setting.half + 5, 40) + Math.abs(e.move?.x ?? 0);
      const [top, bottom] = [Math.min(setting.top + 3, wax ? 26 : 24), setting.floor - 0.6];
      const sheet = curtain({ left: -reach, right: reach, top, bottom }, e.holes, wax);
      group.add(sheet);
      const light = rims(e.holes, wax ? '#ff9a40' : '#a8d0ff', 1.1);
      light.userData.own = true;
      group.add(light);
      for (const { x, y, w, h } of e.holes) {
        const glow = halo(x, y, -1.8, Math.min(w, h) * 2.8, wax ? '#a83c10' : '#5a6ad0');
        glow.userData.own = true;
        group.add(glow);
      }
      if (!wax) {
        group.add(made((bench) => {
          e.holes.forEach(({ x, y, w, h }, i) => umbrella(bench, x, y + h + 0.25, w + 0.9, i + e.id));
          // It runs over the edge of a gutter.
          bench('gold').tube([[-reach, top, -0.6], [reach, top, -0.6]], 1.1, 9, BRASS[0] as Tone, { caps: false });
        }));
        const shift = sheet.material.uniforms.uShift as THREE.IUniform<number>;
        this.keep(e, group, () => { shift.value = e.x - e.baseX; });
      }
      return group;
    }
    return null;
  }

  // ---------------------------------------------------------------------------------- every picture

  update(dt: number, t: number, flight: Flight, sideOf: (e: Entity) => Side): void {
    const { s, now } = flight;
    for (let i = this.alive.length - 1; i >= 0; i--) {
      const thing = this.alive[i] as Alive;
      const ahead = thing.e.s - s;
      if (ahead < -32) {
        thing.end?.();
        this.alive.splice(i, 1);
      } else if (ahead < 210) thing.act(t, dt, ahead);
    }
    this.spouts.begin();
    const { entities } = flight;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      if (e.s - s > 200) break;
      if (e.kind === 'jet' && Things.JETS.has(e.look) && e.s > s - 24) this.jet(e, sideOf(e), now, dt, t, s);
    }
    for (const e of this.springs) if (e.s > s - 12 && e.s < s + 170) this.jet(e, 'floor', now, dt, t, s);
    this.spouts.end();
    this.drops.update(t);
    for (let i = this.fresh.length - 1; i >= 0; i--) {
      const print = this.fresh[i] as { i: number; at: number };
      const wet = Math.exp(-(t - print.at) * 0.5);
      this.prints.wet(print.i, 0.35 + 0.9 * wet);
      if (wet < 0.02) this.fresh.splice(i, 1);
    }
  }

  private jet(e: Entity, side: Side, now: number, dt: number, t: number, s: number): void {
    const { floor, top, half } = this.setting(e.s);
    const stream: Stream = e.look === 'wax' ? 'wax' : e.look === 'tap' ? 'tap' : 'ink';
    const foot = this.v;
    const f = this.site.path.frame(e.s);
    let tall: number;
    if (side === 'floor') {
      const low = stream === 'wax' ? floor + 4.4 : floor + 0.1;
      this.site.path.point(e.s, e.x, 0, foot);
      this.way.set(f.ux, f.uy, f.uz);
      foot.addScaledVector(this.way, low);
      tall = Math.min(top - 2, 9.5) - low;
    } else if (side === 'roof') {
      const high = stream === 'tap' ? 9.4 : top;
      this.site.path.point(e.s, e.x, 0, foot);
      this.way.set(-f.ux, -f.uy, -f.uz);
      foot.addScaledVector(this.way, -high);
      tall = high - floor;
    } else {
      const way = side === 'left' ? 1 : -1;
      this.site.path.point(e.s, -way * half, e.y, foot);
      this.way.set(f.rx * way, f.ry * way, f.rz * way);
      tall = half * 2;
    }
    const what = this.spouts.add(e, stream, foot, this.way, tall, now, dt);
    if (!what || e.s < s - 8) return;
    const near = THREE.MathUtils.smoothstep(130 - (e.s - s), 0, 90);
    if (what === 'burst') {
      this.drops.burst({ position: foot, count: 16, velocity: this.way.clone().multiplyScalar(12), spread: 9, radius: e.radius * 0.8, size: 0.36, heat: stream === 'wax' ? 1 : 0 }, t);
      this.site.sound('jet_ink', { gain: 0.5 * near, rate: stream === 'wax' ? 0.7 : 1 });
    } else this.drops.burst({ position: stream === 'tap' ? foot.addScaledVector(this.way, tall) : foot, count: 12, velocity: new THREE.Vector3(0, 7, 0), spread: 8, radius: e.radius, size: 0.3, heat: stream === 'wax' ? 0.8 : 0 }, t);
  }

  event(event: FlightEvent, flight: Flight, t: number): void {
    if (event.type !== 'fall' || !event.landed) return;
    const e = flight.entities.find((x) => x.id === event.id);
    if (!e) return;
    const { floor } = this.setting(e.s);
    this.site.spot(e.s, e.x, floor + 0.4, this.v);
    const pan = Math.max(-1, Math.min(1, e.x / 12));
    if (e.look === 'waxdrop') {
      this.drops.burst({ position: this.v, count: 34, velocity: new THREE.Vector3(0, 7, 0), spread: 13, radius: e.radius * 1.4, size: 0.42, heat: 1 }, t);
      this.site.sound('splash_s', { gain: 0.8, rate: 0.7, pan });
      return;
    }
    if (e.look === 'stamp') {
      this.drops.burst({ position: this.v, count: 40, velocity: new THREE.Vector3(0, 5, 0), spread: 15, radius: e.radius * 1.2, size: 0.4 }, t);
      this.site.sound('stamp', { gain: 1, pan });
      // Ink squirts out all around, and it stays there.
      const size = e.radius * 2.1;
      this.fresh.push({ i: this.prints.add(this.site.place(e.s, e.x, floor + 0.2, e.id, size), 6, e.id % 4, 1.2), at: t });
    } else if (e.look === 'quill') {
      this.drops.burst({ position: this.v, count: 12, velocity: new THREE.Vector3(0, 5, 0), spread: 8, radius: 0.8, size: 0.26 }, t);
      this.site.sound('leaf_b', { gain: 0.9, pan });
    }
  }

  dispose(): void {
    for (const { end } of this.alive) end?.();
    this.spouts.dispose();
    this.drops.dispose();
    this.prints.mesh.dispose();
  }
}

type Gait = 'still' | 'roll' | 'tumble' | 'hang' | 'float';
function gait(object: THREE.Object3D, name: Gait): THREE.Object3D {
  const group = new THREE.Group();
  group.add(object);
  group.userData.gait = name;
  return group;
}

