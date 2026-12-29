import * as THREE from 'three';

import { Random } from '../../core/rng';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from '../globals';
import { distanceField } from './paper-field';
import { GLSL_SEEN, type PageLook, paper } from './paper-kit';
import type { Land } from './paper-land';
import { DEEP } from './paper-things';

/**
 * The last page. It stands upright behind the end of the way, white and empty, until a drop as large as a house
 * falls on it. The blot runs up the page and over the ground towards the hero, and in its middle there is a hole:
 * the way into the den of the captain, who is not quite asleep.
 */

const TAU = Math.PI * 2;
const { clamp, degToRad, lerp, smoothstep } = THREE.MathUtils;

/** The sheet: half its width, how far it lies on the ground before it bends upwards, and how high it is. */
const HALF = 190;
const FLAT = 236;
const HIGH = 176;
/** The bend, half of its length, and how steep the page stands. */
const BEND = 15;
const STEEP = degToRad(84);

/** Side of the map of the blot in units and pixels; it covers the sheet from the ground to the top. */
const MAP = 420;
const PIXELS = 640;
/** The hole in the middle. */
const HOLE = 15.5;
/** So far the edges of the blot still are from where they end up, when it begins. */
const SHRUNK = 74;

/** The profile of the sheet: a place on it, measured along the paper from the middle of the bend. */
function profile(v: number): { along: number; high: number; angle: number } {
  const angle = STEEP * smoothstep(v, -BEND, BEND);
  if (v <= -BEND) return { along: v, high: 0, angle };
  let [along, high] = [-BEND, 0];
  const n = 24;
  const end = Math.min(v, BEND);
  for (let i = 0; i < n; i++) {
    const a = STEEP * smoothstep(-BEND + ((i + 0.5) / n) * (end + BEND), -BEND, BEND);
    along += (Math.cos(a) * (end + BEND)) / n;
    high += (Math.sin(a) * (end + BEND)) / n;
  }
  if (v > BEND) [along, high] = [along + Math.cos(STEEP) * (v - BEND), high + Math.sin(STEEP) * (v - BEND)];
  return { along, high, angle };
}

/** Where on the sheet the height of the way is. */
const CENTRE = ((): number => {
  let v = BEND;
  while (profile(v).high < DEEP) v += 0.1;
  return v;
})();

/** The outline of the blot around its middle: a body with fingers, tongues over the ground, runs, and drops around it. */
function splash(pen: CanvasRenderingContext2D): void {
  const k = PIXELS / MAP;
  const rng = new Random('blot');
  // Canvas rows go down, texture rows go up.
  const at = (x: number, y: number): readonly [number, number] => [PIXELS / 2 + x * k, PIXELS * 0.42 + y * k];
  const dot = (x: number, y: number, r: number, squash = 1, turn = 0): void => {
    pen.beginPath();
    const [px, py] = at(x, y);
    pen.ellipse(px, py, r * k, r * squash * k, turn, 0, TAU);
    pen.fill();
  };
  dot(0, 0, 66, 0.92);
  dot(-44, 18, 44);
  dot(48, 24, 40);
  dot(-24, -52, 46);
  dot(34, -58, 42);
  // Fingers that end in a drop.
  for (let i = 0; i < 38; i++) {
    const a = ((i + rng.range(-0.3, 0.3)) / 38) * TAU;
    const down = Math.sin(a) < 0;
    const long = rng.range(80, 122) * (down ? 1.22 : 1) * (i % 4 === 0 ? 1.18 : 1);
    const wide = rng.range(3.5, 9);
    const [x, y] = [Math.cos(a) * long, Math.sin(a) * long * (down ? 1.05 : 0.86)];
    pen.lineCap = 'round';
    pen.lineWidth = wide * k;
    pen.beginPath();
    pen.moveTo(...at(Math.cos(a) * 34, Math.sin(a) * 34));
    pen.quadraticCurveTo(...at(Math.cos(a + rng.range(-0.12, 0.12)) * long * 0.7, y * 0.7), ...at(x, y));
    pen.stroke();
    dot(x, y, wide * rng.range(0.75, 1.15));
    if (i % 2 === 0) dot(x * rng.range(1.12, 1.3), y * rng.range(1.12, 1.3), rng.range(1.6, 4.6), 0.72, a);
  }
  // Where fingers meet, the ink has run together.
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * TAU + 0.1;
    dot(Math.cos(a) * 68, Math.sin(a) * 60, rng.range(15, 25));
  }
  // Runs, straight down the page.
  for (const [x, top, long, wide] of [[-128, 84, 62, 3.4], [-104, 96, 40, 2.6], [112, 92, 74, 3.8], [134, 70, 36, 2.4], [88, 104, 30, 2.8]] as const) {
    pen.lineWidth = wide * k;
    pen.beginPath();
    pen.moveTo(...at(x, top));
    pen.lineTo(...at(x + 1, top - long));
    pen.stroke();
    dot(x, top, wide * 1.7);
    dot(x + 1, top - long, wide * 1.05, 1.3);
  }
  for (let i = 0; i < 90; i++) {
    const a = rng.range(0, TAU);
    const r = rng.range(104, 176);
    dot(Math.cos(a) * r, Math.sin(a) * r * 0.9, rng.range(0.6, 2.6), rng.range(0.6, 1), a);
  }
}

function mapOf(): THREE.DataTexture {
  const field = distanceField(PIXELS, splash);
  const texels = Uint16Array.from(field, (d) => THREE.DataUtils.toHalfFloat((d * MAP) / PIXELS));
  const map = new THREE.DataTexture(texels, PIXELS, PIXELS, THREE.RedFormat, THREE.HalfFloatType);
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.needsUpdate = true;
  return map;
}

/** The falling ink: black, with the sky in it and a soft light that stands behind the player. */
const GLSL_WET = /* glsl */ `
vec3 wet(vec3 N, vec3 V, float thin) {
  vec3 R = reflect(V, N), lamp = normalize(vec3(-uMoonDir.x * 0.7 - 0.3, 0.75, -uMoonDir.z * 0.8));
  float fresnel = 0.05 + 0.95 * pow(1.0 - clamp(dot(N, -V), 0.0, 1.0), 5.0), spot = max(dot(R, lamp), 0.0);
  vec3 body = mix(vec3(0.004, 0.006, 0.03), vec3(0.05, 0.09, 0.55), thin);
  return body + hazeColor(vec3(R.x, abs(R.y), R.z)) * fresnel * 0.8 + vec3(0.75, 0.84, 1.0) * (pow(spot, 90.0) * 1.7 + pow(spot, 14.0) * 0.16);
}
`;

/** The standing page in its own space: where the way meets it, up along it, and out of it. */
const MIDDLE = new THREE.Vector3(0, DEEP, -profile(CENTRE).along);
const glsl = (...list: number[]): string => `vec${list.length}(${list.map((v) => v.toFixed(5)).join(', ')})`;

function inkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uField: { value: mapOf() }, uShrink: { value: SHRUNK }, uLids: { value: new THREE.Vector2(0, 0) } },
    transparent: true,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `
      varying vec3 vW, vN, vL, vLn, vRay; varying vec2 vP;
      ${GLSL_SEEN}
      void main() {
        vP = uv;
        vL = position;
        vLn = normal;
        vec4 w = modelMatrix * vec4(position, 1.0);
        vW = w.xyz;
        vN = mat3(modelMatrix) * normal;
        vRay = transpose(mat3(modelMatrix)) * (vW - cameraPosition);
        gl_Position = seen(w.xyz);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vL, vLn, vRay; varying vec2 vP;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      uniform sampler2D uField;
      uniform float uShrink;
      /** How far his eyes are open: the left one, the right one. */
      uniform vec2 uLids;
      const vec3 MIDDLE = ${glsl(...MIDDLE.toArray())}, UP = ${glsl(0, Math.sin(STEEP), -Math.cos(STEEP))}, OUT = ${glsl(0, Math.cos(STEEP), Math.sin(STEEP))};
      const vec3 PAPER = vec3(0.56, 0.56, 0.6), INK = vec3(0.004, 0.006, 0.03);
      /** How far a place is inside of the ink; its edge is never quite at rest. */
      float ink(vec2 p) {
        float creep = texture2D(uNoise, p * 0.011 + uTime * 0.004).r - 0.5 + 0.2 * sin(uTime * 0.7 + p.x * 0.05 + p.y * 0.037);
        return texture2D(uField, p / ${MAP.toFixed(1)} + vec2(0.5, 0.42)).r - uShrink + creep * 2.6;
      }
      /** A soft patch of moonlight, far behind the player: long, blurred, never as white as the paper. */
      float sheen(vec2 d, vec2 at, vec2 size) {
        vec2 q = (d - at) / size;
        return exp(-dot(q, q));
      }
      /** What the ink mirrors: the page and the blot on it, the white ground, the sky. In the space of the page. */
      vec3 around(vec3 p, vec3 r) {
        float into = dot(r, OUT);
        vec2 d = vec2(atan(r.x, r.z), asin(clamp(r.y, -1.0, 1.0)));
        vec3 col = mix(uHazeLow, uHazeHigh, smoothstep(0.0, 0.5, d.y)) * 0.7 + vec3(0.5, 0.66, 1.0) * 4.2 * (sheen(d, vec2(-0.5, 0.52), vec2(0.13, 0.2)) + 0.6 * sheen(d, vec2(0.62, 0.6), vec2(0.09, 0.16)));
        vec3 white = PAPER * vec3(0.36, 0.44, 0.7);
        if (into < -0.01) {
          vec3 hit = p + r * dot(MIDDLE - p, OUT) / into;
          vec2 at = vec2(hit.x, ${CENTRE.toFixed(3)} + dot(hit - MIDDLE, UP));
          float page = step(abs(at.x), ${HALF.toFixed(1)}) * step(at.y, ${HIGH.toFixed(1)});
          col = mix(uHazeHigh, mix(white, INK, smoothstep(-6.0, 6.0, ink(at))), page);
        } else if (r.y < -0.01) {
          vec3 hit = p + r * (-p.y / r.y);
          col = mix(white, INK, smoothstep(-6.0, 6.0, ink(vec2(hit.x, -hit.z)))) * exp(-length(hit - p) * 0.004);
        }
        return col;
      }
      /** One of his eyes, half asleep. */
      vec3 eye(vec2 p, float open, inout float mask) {
        float r = length(p * vec2(1.0, 1.06));
        float lid = mix(-3.3, 1.5, open) + 0.05 * p.x * p.x;
        mask = smoothstep(3.3, 3.1, r) * smoothstep(0.12, -0.12, p.y - lid) * step(0.02, open);
        vec2 q = p - vec2(0.0, -0.5);
        float iris = length(q);
        vec3 c = mix(vec3(1.0, 0.93, 0.8), mix(vec3(1.0, 0.36, 0.05), vec3(1.0, 0.62, 0.14), smoothstep(0.7, 1.9, iris)), smoothstep(2.0, 1.85, iris));
        c = mix(c, vec3(0.02, 0.0, 0.03), smoothstep(0.95, 0.82, iris));
        c += smoothstep(0.42, 0.3, length(q - vec2(-0.75, 0.75)));
        return c * (0.75 + 0.25 * smoothstep(-3.0, 1.0, p.y)) * (0.45 + 0.55 * smoothstep(-0.2, 1.4, lid - p.y + 0.6));
      }
      vec3 wet(vec3 p, vec3 N, vec3 V, float thin) {
        float fresnel = 0.075 + 0.925 * pow(1.0 - clamp(dot(N, -V), 0.0, 1.0), 5.0);
        return mix(INK, vec3(0.05, 0.09, 0.55), thin) + around(p, reflect(V, N)) * fresnel;
      }
      void main() {
        vec3 V = normalize(vRay), face = normalize(vLn);
        float d = ink(vP);
        // The paper drinks: a pale blue border with frayed fibres.
        float soak = smoothstep(-2.6, 0.0, d + 1.8 * (texture2D(uNoise, vP * 0.09).g - 0.5));
        if (soak < 0.01) discard;
        float soft = max(fwidth(d), 0.02), open = smoothstep(-soft, soft, d);
        vec2 e = vec2(0.7, 0.0);
        vec2 slope = vec2(ink(vP + e.xy) - ink(vP - e.xy), ink(vP + e.yx) - ink(vP - e.yx)) / 1.4;
        vec3 side = vec3(1.0, 0.0, 0.0), up = vec3(0.0, face.z, -face.y);
        // Thick in the middle and round at the edge; slow waves run over it.
        float rounded = exp(-max(d, 0.0) * 0.5) * 1.3;
        vec2 wave = vec2(texture2D(uNoise, vP * 0.0085 + uTime * 0.011).r, texture2D(uNoise, vP * 0.0085 + 0.4 - uTime * 0.009).r) - 0.5;
        vec3 N = normalize(face - (side * slope.x + up * slope.y) * rounded + (side * wave.x + up * wave.y) * 0.17);
        vec3 col = wet(vL, N, V, exp(-max(d, 0.0) * 0.9) * 0.8);
        // The hole: a tunnel straight into the page.
        vec2 q = vP - vec2(0.0, ${CENTRE.toFixed(3)});
        float turn = atan(q.y, q.x), away = length(q), grown = smoothstep(${SHRUNK.toFixed(1)}, 8.0, uShrink);
        float edge = ${HOLE.toFixed(1)} * grown * (1.0 + 0.07 * sin(turn * 3.0 + uTime * 0.4) + 0.05 * sin(turn * 5.0 - uTime * 0.6)) - away;
        if (edge > 0.0 && grown > 0.02) {
          vec3 v = vec3(V.x, dot(V, UP), -dot(V, OUT));
          float R = away + edge, a = max(dot(v.xy, v.xy), 1e-5), b = dot(q, v.xy);
          float t = (-b + sqrt(max(b * b + a * (R * R - away * away), 0.0))) / a, deep = t * v.z;
          vec2 wall = normalize(q + v.xy * t);
          float ring = texture2D(uNoise, vec2(deep * 0.022 - uTime * 0.02, wall.x * 0.21 + 0.3)).r + 0.5 * texture2D(uNoise, vec2(deep * 0.05, wall.y * 0.4)).g;
          float gleam = smoothstep(0.62, 0.95, ring) * exp(-deep * 0.05);
          vec3 cave = vec3(0.03, 0.05, 0.3) * exp(-deep * 0.045) + vec3(0.25, 0.36, 0.95) * gleam * (0.35 + 0.65 * max(wall.y, 0.0));
          // Far inside somebody opens his eyes.
          vec2 p = q + v.xy * (54.0 / max(v.z, 0.05));
          float mask;
          vec3 left = eye(p - vec2(-4.4, 5.4), uLids.x, mask);
          cave = mix(cave, left, mask);
          vec3 right = eye(p - vec2(4.4, 5.4), uLids.y, mask);
          cave = mix(cave, right, mask);
          col = mix(wet(vL, normalize(face * 0.4 + side * wall.x + up * wall.y), V, 0.4), cave, smoothstep(0.0, 1.1, edge));
        }
        vec3 lit = mix(vec3(0.16, 0.22, 0.62), col, open);
        // White haze would take the black out of it.
        gl_FragColor = vec4(mix(lit, atmosphere(lit, vW, normalize(vN)), 0.4), max(open, soak * 0.42));
      }`,
  });
}

/** The drop, and what it throws up when it lands. */
function dropMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: shared(),
    vertexShader: /* glsl */ `
      varying vec3 vW, vN;
      ${GLSL_SEEN}
      void main() {
        #ifdef USE_INSTANCING
          mat4 m = modelMatrix * instanceMatrix;
        #else
          mat4 m = modelMatrix;
        #endif
        vec4 w = m * vec4(position, 1.0);
        vW = w.xyz;
        vN = mat3(m) * normal;
        gl_Position = seen(w.xyz);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      ${GLSL_WET}
      void main() {
        vec3 N = normalize(vN), V = normalize(vW - cameraPosition);
        gl_FragColor = vec4(atmosphere(wet(N, V, 0.35 * pow(1.0 - clamp(dot(N, -V), 0.0, 1.0), 2.0)), vW, N), 1.0);
      }`,
  });
}

const SPLASHES = 46;

export class Ending {
  readonly group = new THREE.Group();
  /** Where the page begins that belongs to it: up to here the ordinary one goes on. */
  readonly start: number;
  private readonly ink = inkMaterial();
  private readonly wet = dropMaterial();
  private readonly blot: THREE.Mesh;
  private readonly drop: THREE.Mesh;
  private readonly splashes: THREE.InstancedMesh;
  private readonly flights: { way: THREE.Vector3; size: number }[];
  private readonly matrix = new THREE.Matrix4();
  private readonly size = new THREE.Vector3();
  private readonly turn = new THREE.Quaternion();
  private readonly place = new THREE.Vector3();

  /** `opens`: where the page before it has been turned; `end`: where the way ends. */
  constructor(
    land: Land,
    look: PageLook,
    private readonly opens: number,
    private readonly end: number,
  ) {
    const { path } = land;
    const stand = end + 20 - profile(CENTRE).along;
    this.start = stand - FLAT;
    const f = path.frame(stand);
    this.group.position.set(f.px, f.py - DEEP, f.pz);
    this.group.rotation.y = -path.heading(stand);

    // One strip for the paper and one for the ink on it.
    const rows: number[] = [];
    for (let v = -FLAT; v < -BEND; v += 26) rows.push(v);
    for (let v = -BEND; v < BEND; v += 2.5) rows.push(v);
    rows.push(BEND, 60, 110, HIGH);
    const [position, normal, plan, uv, color, sheets, folds, index]: number[][] = [[], [], [], [], [], [], [], []];
    const tone = new THREE.Color(look.tone);
    const side = new THREE.Color(look.side);
    const mixed = new THREE.Color();
    const xs = [-HALF, -140, -90, -50, -20, 0, 20, 50, 90, 140, HALF];
    rows.forEach((v, j) => {
      const { along, high, angle } = profile(v);
      xs.forEach((x, i) => {
        position.push(x, high, -along);
        normal.push(0, Math.cos(angle), Math.sin(angle));
        plan.push(x, v);
        uv.push(x, v);
        mixed.copy(tone).lerp(side, smoothstep(Math.abs(x), 14, 190) * (v > 0 ? 0.6 : 1));
        color.push(mixed.r, mixed.g, mixed.b);
        sheets.push(0.02, v > 0 ? 0.55 : 0, 0, 0);
        folds.push(0, 0, 0, 1);
        if (i < xs.length - 1 && j < rows.length - 1) {
          const q = j * xs.length + i;
          index.push(q, q + 1, q + xs.length + 1, q, q + xs.length + 1, q + xs.length);
        }
      });
    });
    const page = new THREE.BufferGeometry();
    page.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
    page.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
    page.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    page.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
    page.setAttribute('aSheet', new THREE.Float32BufferAttribute(sheets, 4));
    page.setAttribute('aFold', new THREE.Float32BufferAttribute(folds, 4));
    page.setIndex(index);
    const sheet = new THREE.Mesh(page, paper('book'));
    const over = page.clone();
    over.setAttribute('uv', new THREE.Float32BufferAttribute(plan, 2));
    this.blot = new THREE.Mesh(over, this.ink);
    this.blot.renderOrder = 3;
    // A little in front of the paper, everywhere.
    const p = over.getAttribute('position');
    const n = over.getAttribute('normal');
    for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i), p.getY(i) + n.getY(i) * 0.22, p.getZ(i) + n.getZ(i) * 0.22);
    sheet.userData.own = this.blot.userData.own = true;
    this.group.add(sheet, this.blot);

    const outline = [[0, 19], [0.7, 15], [2.1, 9], [4.2, 3], [5.6, -1.5], [5.8, -4.4], [4.6, -7.4], [2.4, -9.2], [0, -9.8]].reverse().map(([r, y]) => new THREE.Vector2(r, y));
    this.drop = new THREE.Mesh(new THREE.LatheGeometry(outline, 26), this.wet);
    this.splashes = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 9), this.wet, SPLASHES);
    this.splashes.frustumCulled = false;
    this.drop.userData.own = this.splashes.userData.own = true;
    const rng = new Random('splashes');
    this.flights = Array.from({ length: SPLASHES }, () => ({ way: new THREE.Vector3(rng.range(-1, 1) * 56, rng.range(12, 62), rng.range(22, 92)), size: rng.range(0.7, 3) }));
    this.group.add(this.drop, this.splashes);
  }

  /** Everything follows the place of the hero. */
  update(s: number): void {
    const { opens, end } = this;
    this.group.visible = s > opens - 90;
    if (!this.group.visible) return;
    const [falls, lands] = [opens + 6, opens + 24];
    const { along, high } = profile(CENTRE + 6);
    // The drop comes down along the page.
    const k = (s - falls) / (lands - falls);
    this.drop.visible = k > 0 && k < 1;
    this.drop.position.set(0, high + (1 - k * k) * 190, -along + 9);
    this.drop.scale.set(1.5, 1.5 + k * 0.5, 1.5);
    // Quickly first, then slower and slower, and never quite still.
    const age = Math.max(0, s - lands);
    const spread = 1 - Math.exp(-age / 21) * 0.86 - 0.14 * (1 - smoothstep(age, 0, end - lands));
    this.blot.visible = age > 0;
    (this.ink.uniforms.uShrink as THREE.IUniform<number>).value = lerp(SHRUNK, 0, clamp(spread, 0, 1));
    // One eye first, then the other; he blinks.
    const near = (from: number): number => smoothstep(s, end - from, end - from + 26);
    const blink = smoothstep(Math.abs(((G.uTime.value * 0.31) % 1) - 0.5), 0, 0.03);
    (this.ink.uniforms.uLids as THREE.IUniform<THREE.Vector2>).value.set(0.62 * near(128) * blink, 0.84 * near(96) * blink);
    // What flies up when it lands.
    const t = age / 24;
    this.splashes.visible = age > 0 && t < 3;
    if (!this.splashes.visible) return;
    this.flights.forEach(({ way, size }, i) => {
      this.place.set(way.x * t, high + way.y * t - 34 * t * t, -along + 4 + way.z * t);
      const lies = this.place.y < 0.2;
      this.size.setScalar(lies ? 0 : size * Math.min(1, t * 6));
      this.splashes.setMatrixAt(i, this.matrix.compose(this.place, this.turn, this.size));
    });
    this.splashes.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    (this.ink.uniforms.uField as THREE.IUniform<THREE.Texture>).value.dispose();
    this.ink.dispose();
    this.wet.dispose();
    this.splashes.dispose();
  }
}
