import * as THREE from 'three';

import { type FurLook, FURS, type HeroLook, WINGS } from '../game/looks';
import type { HeroId } from '../game/types';
import { type Build, BUILDS } from './bats';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from './globals';
import { gearMaterial } from './gear';
import { wingGeometry, wingMaterial, wingReach } from './wing';

/**
 * The hero, the other bats of the patrol (and Babička Echo, who is the same bat with grey fur and
 * glasses): real shell fur, thin ears and wings that glow against the moon, eyes that look around, and
 * procedural animation. Model space: +Z is forward, +Y up.
 */

export interface HeroPose {
  /** Forward speed relative to normal flight: 0 hovering, 1 cruising, 2 turbo. */
  speed: number;
  /** Steering, -1 to 1. Positive x = towards the player's right. */
  steerX: number;
  steerY: number;
  /** Progress of a dash, 0 = none, 1 = just started, falling to 0. */
  dash: number;
  turbo: number;
  /** Dizzy after a crash, 0 to 1. */
  hurt: number;
  /** Joy after a correct answer, 0 to 1. */
  joy: number;
  /** Sonar shout, 0 to 1. */
  shout: number;
  /** In front of the answers of a task, 0 to 1: smaller movements, so that the wings hide nothing. */
  calm: number;
  /** Where to look, in model space. */
  gaze?: THREE.Vector3;
  /** Turns the head, in radians: over the shoulder (positive = to his left), and down. */
  turn?: number;
  nod?: number;
}

export const IDLE_POSE: HeroPose = { speed: 1, steerX: 0, steerY: 0, dash: 0, turbo: 0, hurt: 0, joy: 0, shout: 0, calm: 0 };

const FUR_VERTEX = /* glsl */ `
attribute vec3 color;
uniform float uTime, uShells, uLength, uWorn, uHat;
uniform vec3 uComb, uBend;
varying vec3 vBase, vN, vLocalN, vW, vMask;
varying float vH;
${GLSL_NOISE}
void main() {
  float h = uShells > 1.5 ? float(gl_InstanceID) / (uShells - 1.0) : 0.0;
  vec3 n = normalize(normal);
  // Tufts: neighbouring hairs lean the same way and differ in length.
  vec3 tuft = vec3(noise3(position * 8.0), noise3(position * 8.0 + 31.7), noise3(position * 8.0 + 67.3)) - 0.5;
  float len = uLength * color.b * (0.86 + 0.5 * noise3(position * 5.0 + 11.0));
  // Clothes press the hair flat: around the neck and on the chest it is short under them.
  float pressed = uWorn * smoothstep(-0.02, -0.16, position.y) * smoothstep(0.05, 0.22, position.z) * smoothstep(0.92, 0.7, position.z);
  len *= 1.0 - 0.72 * pressed;
  len *= 1.0 - uHat * smoothstep(0.34, 0.43, position.y);
  vec3 comb = uComb + tuft * 1.5;
  comb -= n * dot(comb, n);
  vec3 dir = normalize(n + comb * (0.25 + 1.15 * h));
  vec3 p = position + dir * len * h;
  vec4 w = modelMatrix * vec4(p, 1.0);
  float gust = sin(uTime * 8.0 + position.x * 9.0 + position.y * 7.0 - position.z * 6.0) * 0.16 + sin(uTime * 13.0 + position.z * 15.0) * 0.08;
  w.xyz += (uBend + vec3(gust * 0.4, gust * 0.5, 0.0)) * h * h * len * 0.75;
  vBase = position;
  vLocalN = n;
  vN = normalize(mat3(modelMatrix) * n);
  vW = w.xyz;
  vMask = color;
  vH = h;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

const FUR_FRAGMENT = /* glsl */ `
varying vec3 vBase, vN, vLocalN, vW, vMask;
varying float vH;
${GLSL_SHARED}
${GLSL_NOISE}
${GLSL_ATMOSPHERE}
uniform vec3 uFur, uBelly, uDark, uTint, uSheen;
uniform float uDensity, uShells, uGhost, uShine, uSleek, uMarks, uCrescent;

// The hairs stand on two interleaved lattices, turned against the axes and jittered, so that
// no rows show. x = distance to the nearest hair, yzw = its random numbers.
const mat3 TURN = mat3(0.36, 0.48, -0.8, -0.8, 0.6, 0.0, 0.48, 0.64, 0.6);
vec4 hair(vec3 q, vec3 n) {
  vec3 ia = floor(q), ib = floor(q + 0.5);
  vec3 ra = hash33(ia), rb = hash33(ib + 157.0);
  vec3 a = q - ia - 0.5 - (ra - 0.5) * 0.8;
  vec3 b = q - ib - (rb - 0.5) * 0.8;
  a -= n * dot(a, n);
  b -= n * dot(b, n);
  float da = dot(a, a), db = dot(b, b);
  return da < db ? vec4(sqrt(da), ra) : vec4(sqrt(db), rb);
}

void main() {
  if (vMask.b < 0.03 && vH > 0.001) discard;
  // Size of a pixel on the skin, measured across the view so that slanted fur stays crisp.
  vec3 dx = dFdx(vBase), dy = dFdy(vBase);
  float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy);
  float wide = 0.5 * (xx + yy + sqrt((xx - yy) * (xx - yy) + 4.0 * xy * xy));
  float pixel = sqrt(max(xx * yy - xy * xy, 0.0) / max(wide, 1e-12)) * uDensity;
  float far = smoothstep(0.45, 1.6, pixel) * 0.85;
  // Smooth hair lies close: the dark undercoat must not show as dots between its shining tips.
  float calm = max(far, uSleek);

  vec4 near = hair(TURN * vBase * uDensity * 0.8, normalize(TURN * normalize(vLocalN)));
  float reach = 0.55 + 0.45 * near.y;
  float body = 1.0 - vH / reach;
  float radius = 0.62 * pow(max(body, 0.0), 0.75);
  float alpha = vH < 0.001 ? 1.0 : mix(clamp((radius - near.x) / max(pixel * 0.55, 0.12) + 0.5, 0.0, 1.0) * step(0.0, body), smoothstep(1.0, 0.1, vH) * 0.8, far);
  if (alpha < 0.12) discard;

  float patches = noise3(vBase * 7.0);
  vec3 color = mix(uFur, uBelly, smoothstep(0.12, 0.7, vMask.r + (patches - 0.5) * 0.22));
  color = mix(color, uDark, clamp(vMask.g * 1.1, 0.0, 1.0));
  if (uMarks > 1.5) {
    // Spots: small rings and dots.
    vec3 b = abs(vLocalN);
    vec2 q = b.x > max(b.y, b.z) ? vBase.yz : b.y > b.z ? vBase.xz : vBase.xy;
    float cell = texture2D(uNoise, q * 0.72).b;
    color = mix(color, uDark, 0.9 * smoothstep(0.5, 0.38, cell) * (1.0 - 0.6 * smoothstep(0.22, 0.1, cell)));
  } else if (uMarks > 0.5) {
    // Stripes across the body; they get thinner towards the belly.
    float wave = sin(vBase.z * 25.0 + abs(vBase.x) * 7.0 + noise3(vBase * vec3(7.0, 5.0, 7.0)) * 5.0);
    color = mix(color, uDark, 0.92 * smoothstep(0.2, 0.55, wave - 0.95 * vMask.r));
  }
  float moon = 0.0;
  if (uCrescent > 0.5 && vBase.z > 0.42) {
    vec2 q = vBase.xy - vec2(-0.008, 0.352);
    moon = smoothstep(0.01, -0.01, max(length(q) - 0.1, 0.086 - length(q - vec2(0.05, 0.022))));
    color = mix(color, uDark * 0.32, moon);
  }
  // Every hair has its own shade; light tips over a darker undercoat.
  color *= mix(0.8 + 0.4 * near.z, 0.9 + 0.2 * noise3(vBase * vec3(16.0, 16.0, 5.0)), calm);
  color = mix(color * color * 0.7, color * 1.12, mix(smoothstep(0.0, 0.7, vH + 0.16), 0.86, calm));

  vec3 N = normalize(vN);
  vec3 V = normalize(cameraPosition - vW);
  vec3 L = uMoonDir;
  float occlusion = mix(mix(0.5, 1.0, pow(vH, 0.6)), 0.9, calm);
  float wrap = max(dot(N, L) * 0.6 + 0.4, 0.0);
  vec3 light = uMoonColor * wrap * wrap * 1.15 + ambientLight(N) * 2.0;
  // A soft light from behind the camera keeps the hero readable against the moon.
  light += vec3(1.02, 0.92, 1.06) * (0.34 + 0.95 * pow(max(dot(N, normalize(V * 0.55 + vec3(0.0, 0.95, 0.0))), 0.0), 1.4)) * uTint;
  light += sparkLight(vW, N) * 1.25 + lampLight(vW, N) * 0.8;
  vec3 lit = color * light * occlusion;
  // Moonlight caught in the tips of the hair.
  float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
  float back = smoothstep(-0.35, 0.9, dot(-V, L));
  lit += (uMoonColor * 0.42 + color * 0.75 + uAmbientTop * 0.5) * rim * (0.35 + 1.1 * back) * mix(smoothstep(0.1, 1.0, vH), 0.7, far);
  vec3 T = normalize(N + vec3(0.0, -0.25, 0.0) + (near.yzw - 0.5) * 0.3);
  float sine = sqrt(max(1.0 - pow(dot(T, normalize(L + V)), 2.0), 0.0));
  lit += uMoonColor * color * pow(sine, 26.0) * 0.28 * mix(vH, 0.5, uSleek) * uShine;
  lit += uSheen * (0.3 * pow(1.0 - max(dot(N, V), 0.0), 1.6) * (0.4 + 0.6 * vH) + 0.02 + moon * 0.3);
  gl_FragColor = vec4(atmosphere(lit, vW, N) * uGhost, alpha);
}`;
const SKIN_VERTEX = /* glsl */ `
attribute vec3 color;
varying vec3 vW, vN, vMask, vLocal;
void main() {
  vec4 w = modelMatrix * vec4(position, 1.0);
  vW = w.xyz;
  vN = mat3(modelMatrix) * normal;
  vMask = color;
  vLocal = position;
  gl_Position = projectionMatrix * viewMatrix * w;
}`;

function earMaterial(look: FurLook) {
  const uniforms = {
    ...shared(),
    uOut: { value: new THREE.Color(look.base) },
    uIn: { value: new THREE.Color(look.ear) },
    uDark: { value: new THREE.Color(look.dark) },
  };
  return new THREE.ShaderMaterial({
    uniforms,
    side: THREE.DoubleSide,
    vertexShader: SKIN_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vMask, vLocal;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uOut, uIn, uDark;
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        if (dot(N, V) < 0.0) N = -N;
        vec3 L = uMoonDir;
        float velvet = noise3(vLocal * 90.0) * 0.5 + noise3(vLocal * 38.0) * 0.5;
        vec3 outer = mix(uOut, uDark, 0.2 + 0.4 * vMask.b) * (0.85 + 0.4 * velvet);
        vec3 inner = mix(uIn, uIn * vec3(0.72, 0.42, 0.5), smoothstep(0.35, 0.0, vMask.b)) * (0.92 + 0.16 * velvet);
        vec3 color = mix(outer, inner, vMask.r);
        color = mix(color, mix(uOut, uDark, 0.4), vMask.g * vMask.r * 0.65);
        float wrap = max(dot(N, L) * 0.6 + 0.4, 0.0);
        vec3 light = uMoonColor * wrap + ambientLight(N) * 1.9 + sparkLight(vW, N) + lampLight(vW, N) * 0.8;
        light += vec3(0.85, 0.78, 0.98) * (0.35 + 0.65 * max(dot(N, V), 0.0)) * mix(1.0, 0.62, vMask.r);
        vec3 lit = color * light;
        // Thin skin: the moon shines through it.
        float through = pow(max(dot(-V, L), 0.0), 2.0) + max(dot(-N, L), 0.0) * 0.5;
        float vein = smoothstep(0.06, 0.0, abs(texture2D(uNoise, vLocal.xy * vec2(0.9, 0.5)).r - 0.5));
        lit += uIn * uIn * vec3(1.35, 0.62, 0.55) * uMoonColor * through * 0.62 * (1.0 - 0.45 * vein) * (1.0 - 0.6 * vMask.g);
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.4);
        lit += uMoonColor * rim * 0.5 * (0.5 + 0.7 * velvet);
        gl_FragColor = vec4(atmosphere(lit, vW, N), 1.0);
      }`,
  });
}

function eyeMaterial(look: FurLook) {
  const uniforms = {
    ...shared(),
    uIris: { value: new THREE.Color(look.iris) },
    uGaze: { value: new THREE.Vector3(0, 0, 1) },
    uPupil: { value: 0.5 },
    uGlint: { value: 1 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: SKIN_VERTEX,
    fragmentShader: /* glsl */ `
      varying vec3 vW, vN, vMask, vLocal;
      ${GLSL_SHARED}
      ${GLSL_ATMOSPHERE}
      uniform vec3 uIris, uGaze;
      uniform float uPupil, uGlint;
      void main() {
        vec3 n = normalize(vLocal);
        vec3 g = normalize(uGaze);
        vec3 V = normalize(cameraPosition - vW);
        vec3 N = normalize(vN);
        float a = acos(clamp(dot(n, g), -1.0, 1.0));
        vec3 side = normalize(cross(vec3(0.0, 1.0, 0.0), g));
        float turn = atan(dot(n, cross(g, side)), dot(n, side));
        float iris = smoothstep(1.16, 1.1, a);
        float pupil = smoothstep(uPupil + 0.03, uPupil - 0.03, a);
        float fibres = 0.75 + 0.25 * sin(turn * 46.0 + sin(turn * 17.0) * 2.0) * smoothstep(uPupil, 1.05, a);
        vec3 col = mix(vec3(0.92, 0.9, 1.0), uIris * 0.35, smoothstep(1.22, 1.06, a));
        float k = clamp((a - uPupil) / (1.1 - uPupil), 0.0, 1.0);
        vec3 irisColor = mix(uIris * 1.35, uIris * 0.4, smoothstep(0.35, 1.0, k)) * fibres;
        // Light gathers at the lower edge of the iris.
        irisColor *= 0.7 + 0.8 * smoothstep(0.3, -0.7, dot(n, cross(g, side)) * 1.4);
        col = mix(col, irisColor, iris);
        col = mix(col, vec3(0.012, 0.008, 0.03), pupil);
        col = mix(col, vec3(0.02, 0.012, 0.035), smoothstep(0.98, 1.14, a) * iris * 0.9);
        vec3 light = ambientLight(N) * 2.2 + uMoonColor * max(dot(N, uMoonDir) * 0.5 + 0.5, 0.0) * 0.5 + vec3(0.42, 0.42, 0.58) + sparkLight(vW, N);
        col *= light;
        col += uIris * iris * (1.0 - pupil) * 0.16;
        // Shading under the upper lid, wet shine and catch lights.
        col *= mix(0.55, 1.0, smoothstep(0.95, 0.35, n.y));
        vec3 R = reflect(-V, N);
        col += hazeColor(R) * 0.35 * (0.2 + 0.8 * pow(1.0 - max(dot(N, V), 0.0), 3.0));
        vec3 up = vec3(0.0, 1.0, 0.0);
        vec3 right = normalize(cross(V, up));
        vec3 top = cross(right, V);
        vec2 s = vec2(dot(N, right), dot(N, top));
        float big = smoothstep(0.17, 0.12, length((s - vec2(-0.26, 0.36)) * vec2(1.0, 0.9)));
        float small = smoothstep(0.08, 0.05, length(s - vec2(0.27, -0.3)));
        col += vec3(1.0, 1.02, 1.1) * (big * 1.5 + small * 0.6) * uGlint;
        gl_FragColor = vec4(atmosphere(col, vW, N), 1.0);
      }`,
  });
  return { material, uniforms };
}

/** A soft light around the one from the legend. */
function haloMaterial(color: THREE.ColorRepresentation): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uPower: { value: 1 } },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * length(modelMatrix[0].xyz); gl_Position = projectionMatrix * m; }`,
    fragmentShader: /* glsl */ `varying vec2 vP; uniform vec3 uColor; uniform float uPower; void main() { float r = length(vP); gl_FragColor = vec4(uColor * pow(max(1.0 - r, 0.0), 2.4) * uPower, 1.0); }`,
  });
}

/** Whose part is it? Those of the first bat have plain names, the others start with the name of the bat. */
function ownerOf(part: string): string {
  const start = part.slice(0, part.indexOf('_'));
  return start in BUILDS ? start : 'usak';
}

const GEAR = /^(hat|neck|face)_/;
const ON_HEAD = /^(head|hair|ear_|eye_|lid_|brow_|whiskers|nose|mouth_|fangs|hat_|face_)/;
/** Around these places hats and things for the neck grow and shrink. */
const CROWN = new THREE.Vector3(0, 0.5, 0.31);
const THROAT = new THREE.Vector3(0, 0.06, 0.42);
const MARKS = { stripes: 1, spots: 2 } as const;
/** How flat a hat presses the hair on top of the head; most of them cover it completely. */
const PRESSED: Record<string, number> = { bow: 0, goggles: 0, headphones: 0.3, wreath: 0.55, crown: 0.4 };

interface Spring {
  value: number;
  velocity: number;
}

const spring = (s: Spring, target: number, stiffness: number, damping: number, dt: number): number => {
  s.velocity += ((target - s.value) * stiffness - s.velocity * damping) * dt;
  s.value += s.velocity * dt;
  return s.value;
};

export interface HeroOptions {
  look: HeroLook;
  /** Which bat of the patrol; the player's own if left out. */
  bat?: HeroId;
  /** Fur layers; fewer on weaker devices. */
  shells?: number;
  /** Hairs per unit: coarse for the small hero in flight, fine for portraits. */
  density?: number;
  /** Fixed colours instead of `look.fur` (Babička Echo). */
  fur?: FurLook;
  glasses?: boolean;
}

export class Hero {
  readonly root = new THREE.Group();
  /** Tilts with the flight; children are the parts. */
  readonly body = new THREE.Group();
  private readonly headPivot = new THREE.Group();
  private readonly parts = new Map<string, THREE.Object3D>();
  private readonly build: Build;
  private readonly furUniforms;
  /** Made for this bat alone. */
  private readonly own: THREE.Material[] = [];
  private readonly furry: THREE.InstancedBufferGeometry[] = [];
  private readonly wings: { mesh: THREE.Mesh; uniforms: ReturnType<typeof wingMaterial>['uniforms'] }[] = [];
  private readonly eyes: ReturnType<typeof eyeMaterial>;
  private readonly lids: THREE.Object3D[] = [];
  private readonly brows: THREE.Object3D[] = [];
  /** The propeller of a cap. */
  private turning: THREE.Object3D | null = null;
  private readonly halo: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial> | null = null;
  private readonly ears: { node: THREE.Object3D; base: THREE.Euler; side: number; back: Spring; out: Spring }[] = [];
  private readonly rollSpring: Spring = { value: 0, velocity: 0 };
  private readonly pitchSpring: Spring = { value: 0, velocity: 0 };
  private readonly yawSpring: Spring = { value: 0, velocity: 0 };
  private readonly headYaw: Spring = { value: 0, velocity: 0 };
  private readonly headPitch: Spring = { value: 0, velocity: 0 };
  private phase = 0;
  private flap = 1;
  private fold = 0;
  private cloak = 0;
  /** Size of the open mouth. */
  private readonly gape: number;
  private spin = 0;
  private blink = 2;
  private blinkValue = 0;
  private readonly gaze = new THREE.Vector3(0, 0, 1);
  private readonly bend = new THREE.Vector3();
  private readonly last = new THREE.Vector3();
  private lastFlap = 0;
  /** Set for one frame when the wings start a down stroke (for the sound). */
  stroke = false;

  constructor(model: THREE.Object3D, options: HeroOptions) {
    const look = options.look;
    const bat = options.bat ?? 'usak';
    const build = BUILDS[bat];
    const fur = options.fur ?? (FURS[look.fur] as FurLook);
    const shells = options.shells ?? 32;
    this.build = build;
    this.body.scale.setScalar(build.size);
    this.root.add(this.body);
    this.root.name = 'hero';

    this.furUniforms = {
      ...shared(),
      uFur: { value: new THREE.Color(fur.base) },
      uBelly: { value: new THREE.Color(fur.belly) },
      uDark: { value: new THREE.Color(fur.dark) },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
      uSheen: { value: new THREE.Color(fur.sheen ?? 0) },
      uShine: { value: build.shine },
      uSleek: { value: build.sleek },
      uMarks: { value: fur.marks ? MARKS[fur.marks] : 0 },
      uCrescent: { value: build.halo },
      uShells: { value: shells },
      uLength: { value: 0.125 * build.hair },
      uDensity: { value: options.density ?? 64 },
      uComb: { value: new THREE.Vector3(0, -0.32, -0.85) },
      uBend: { value: this.bend },
      uGhost: { value: 1 },
      uWorn: { value: look.neck ? 1 : 0 },
      uHat: { value: look.hat ? (PRESSED[look.hat] ?? 0.85) : 0 },
    };
    const furMaterial = new THREE.ShaderMaterial({
      uniforms: this.furUniforms,
      vertexShader: FUR_VERTEX,
      fragmentShader: FUR_FRAGMENT,
      alphaToCoverage: true,
    });
    const ear = earMaterial(fur);
    this.eyes = eyeMaterial(fur);
    this.own.push(furMaterial, ear, this.eyes.material);

    model.updateMatrixWorld(true);
    const neck = (model.getObjectByName('head') as THREE.Object3D).position.clone();
    this.headPivot.position.copy(neck);
    this.body.add(this.headPivot);
    const wanted = new Set([look.hat ? `hat_${look.hat}` : '', look.hat ? `hat_${look.hat}_turns` : '', look.neck ? `neck_${look.neck}` : '', options.glasses ? 'face_glasses' : '']);
    for (const source of model.children) {
      const gear = GEAR.test(source.name);
      if (gear ? !wanted.has(source.name) : ownerOf(source.name) !== bat) continue;
      const name = gear || bat === 'usak' ? source.name : source.name.slice(bat.length + 1);
      const node = new THREE.Group();
      node.name = name;
      node.position.copy(source.position);
      node.quaternion.copy(source.quaternion);
      node.scale.copy(source.scale);
      const add = (from: THREE.Object3D): void => from.traverse((child) => {
        if (!(child instanceof THREE.Mesh)) return;
        const type = (child.material as THREE.Material).name.replace(/\.\d+$/, '');
        node.add(this.mesh(child.geometry as THREE.BufferGeometry, type, furMaterial, ear, shells, name));
      });
      add(source);
      // Eyes and open mouths are the same for all; the others only say where they are and how large.
      if (node.children.length === 0) add(model.getObjectByName(name) as THREE.Object3D);
      if (ON_HEAD.test(name)) {
        node.position.sub(neck);
        this.headPivot.add(node);
      } else {
        this.body.add(node);
      }
      if (gear) {
        const [up, forward, size] = name.startsWith('neck_') ? build.neck : build.hat;
        node.position.multiplyScalar(size).addScaledVector(name.startsWith('neck_') ? THROAT : CROWN, 1 - size);
        node.position.y += up;
        node.position.z += forward;
        node.scale.setScalar(size);
      }
      this.parts.set(name, node);
      if (name.startsWith('lid_')) this.lids.push(node);
      if (name.startsWith('brow_')) this.brows.push(node);
      if (name.endsWith('_turns')) this.turning = node;
      if (name.startsWith('ear_')) {
        this.ears.push({ node, base: node.rotation.clone(), side: name.endsWith('l') ? 1 : -1, back: { value: 0, velocity: 0 }, out: { value: 0, velocity: 0 } });
      }
    }
    this.show('mouth_open', false);
    this.gape = this.parts.get('mouth_open')?.scale.x ?? 1;

    const geometry = wingGeometry(build.wing);
    for (const side of [1, -1]) {
      const { material, uniforms } = wingMaterial(WINGS[look.wings] as (typeof WINGS)[string], fur.dark);
      const mesh = new THREE.Mesh(geometry, material);
      mesh.position.set(side * build.shoulder, 0.1, 0.2);
      mesh.scale.set(side * build.span, 1, build.depth);
      mesh.frustumCulled = false;
      this.body.add(mesh);
      this.wings.push({ mesh, uniforms });
      this.own.push(material);
    }
    // Skin between the legs.
    const tail = new THREE.Mesh(tailGeometry(), wingMaterial({ ...(WINGS[look.wings] as (typeof WINGS)[string]), pattern: 0 }, fur.dark).material);
    tail.position.set(0, -0.06, -0.42);
    tail.frustumCulled = false;
    this.body.add(tail);
    this.own.push(tail.material);
    if (build.halo > 0) {
      this.halo = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), haloMaterial('#7f9cff'));
      this.halo.scale.setScalar(2.1);
      this.halo.position.z = 0.1;
      this.halo.renderOrder = 37;
      this.halo.frustumCulled = false;
      this.body.add(this.halo);
      this.own.push(this.halo.material);
    }
  }

  private mesh(geometry: THREE.BufferGeometry, type: string, fur: THREE.Material, ear: THREE.Material, shells: number, part: string): THREE.Mesh {
    if (type === 'fur') {
      const lid = part.startsWith('lid_');
      const shell = new THREE.InstancedBufferGeometry();
      shell.index = geometry.index;
      for (const name of ['position', 'normal', 'color']) shell.setAttribute(name, geometry.getAttribute(name));
      shell.instanceCount = lid ? 1 : shells;
      if (!lid) this.furry.push(shell);
      const mesh = new THREE.Mesh(shell, fur);
      mesh.frustumCulled = false;
      return mesh;
    }
    const material = type === 'ear' ? ear : type === 'eye' ? this.eyes.material : gearMaterial(type);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.frustumCulled = false;
    return mesh;
  }

  /** Fewer layers of fur take less time to draw. */
  setShells(count: number): void {
    if (this.furUniforms.uShells.value === count) return;
    this.furUniforms.uShells.value = count;
    for (const geometry of this.furry) geometry.instanceCount = count;
  }

  private show(name: string, visible: boolean): void {
    const part = this.parts.get(name);
    if (part) part.visible = visible;
  }

  /** World position of a wing tip (0 = left, 1 = right), for the trails. */
  wingTip(index: number, out: THREE.Vector3): THREE.Vector3 {
    const wing = this.wings[index] as (typeof this.wings)[number];
    const u = wing.uniforms;
    const r = wingReach(this.build.wing) * (1 - 0.65 * u.uFold.value);
    const b = u.uCurl.value / 2.6;
    const a = u.uLift.value;
    const x = Math.abs(b) < 0.02 ? Math.cos(a) * r : (Math.sin(a + b * r) - Math.sin(a)) / b;
    const y = Math.abs(b) < 0.02 ? Math.sin(a) * r : (Math.cos(a) - Math.cos(a + b * r)) / b;
    return wing.mesh.localToWorld(out.set(x, y, -0.1 - 0.5 * u.uFold.value));
  }

  /** World position of the mouth. */
  mouth(out: THREE.Vector3): THREE.Vector3 {
    return this.headPivot.localToWorld(out.set(0, -0.05, 0.75));
  }

  update(dt: number, pose: HeroPose): void {
    const step = Math.min(dt, 0.05);
    // Wing beat: slow and deep when hovering, quick when climbing, gliding when diving.
    const lively = 1 - 0.75 * pose.calm;
    const climb = THREE.MathUtils.clamp(pose.steerY, -1, 1) * lively;
    const effort = THREE.MathUtils.clamp(0.62 + 0.5 * climb + 0.35 * (1 - Math.min(pose.speed, 1)), 0.16, 1.15);
    this.flap += (effort - this.flap) * Math.min(1, step * 5);
    const rate = 9.5 + 5 * Math.max(0, climb) + 3.5 * (1 - Math.min(pose.speed, 1)) + pose.turbo * 6;
    this.phase += rate * this.build.beat * step;
    const beat = Math.sin(this.phase);
    this.stroke = this.lastFlap <= 0.985 && beat > 0.985;
    this.lastFlap = beat;
    const down = Math.cos(this.phase);
    const dashing = pose.dash > 0.02 ? 1 : 0;
    const wantFold = Math.max(dashing * 0.86, pose.turbo * 0.32, pose.hurt * 0.5);
    this.fold += (wantFold - this.fold) * Math.min(1, step * (dashing ? 22 : 7));
    const upFold = Math.max(0, down) * 0.26 * this.flap;
    const amplitude = 0.62 * this.flap * (1 - this.fold * 0.75) * (1 - 0.45 * pose.calm);
    const lift = 0.16 + beat * amplitude - pose.turbo * 0.1 - pose.calm * 0.08;
    const curl = Math.sin(this.phase - 1.05) * 0.95 * this.flap * (1 - this.fold) - 0.18;
    const hug = this.build.cloak * THREE.MathUtils.smoothstep(0.55 - pose.speed, 0, 0.35) * (1 - pose.joy);
    this.cloak += (hug - this.cloak) * Math.min(1, step * 4);
    this.wings.forEach(({ uniforms }, i) => {
      const side = i === 0 ? 1 : -1;
      const inner = side * pose.steerX * lively;
      uniforms.uLift.value = THREE.MathUtils.lerp(lift, -0.55 + 0.1 * beat, this.cloak) + inner * 0.16;
      uniforms.uCurl.value = THREE.MathUtils.lerp(curl, -1.75 + 0.12 * down, this.cloak) + inner * 0.2;
      uniforms.uFold.value = THREE.MathUtils.clamp(this.fold + upFold * 0.7 + 0.12 * this.cloak, 0, 1);
      uniforms.uBillow.value = -Math.cos(this.phase) * 0.7 * this.flap + 0.55;
      uniforms.uTwist.value = -Math.cos(this.phase) * 0.12 * this.flap;
      uniforms.uFlare.value = Math.max(pose.turbo, pose.joy * 0.8, pose.dash);
    });

    // Banking, nose up and down, barrel roll while dashing, wobble when dizzy.
    const roll = spring(this.rollSpring, pose.steerX * 0.75 * lively, 60, 11, step);
    const pitch = spring(this.pitchSpring, -pose.steerY * 0.42 * lively - 0.06, 60, 12, step);
    const yaw = spring(this.yawSpring, -pose.steerX * 0.3, 50, 11, step);
    this.spin = pose.dash > 0.02 ? this.spin + step * 19 : THREE.MathUtils.damp(this.spin % (Math.PI * 2), this.spin % (Math.PI * 2) > Math.PI ? Math.PI * 2 : 0, 14, step);
    const wobble = Math.sin(G.uTime.value * 26) * pose.hurt;
    this.body.rotation.set(pitch - 0.05 * down * this.flap, yaw + wobble * 0.25, roll + this.spin + wobble * 0.35, 'YXZ');
    this.body.position.y = -beat * 0.075 * this.flap;

    // The head leads the turn and stays calm.
    const lookX = spring(this.headYaw, -pose.steerX * 0.42, 40, 9, step);
    const lookY = spring(this.headPitch, -pose.steerY * 0.35 - pitch * 0.55, 40, 9, step);
    this.headPivot.rotation.set(lookY + 0.05 * down * this.flap - pose.shout * 0.12 + (pose.nod ?? 0), lookX + (pose.turn ?? 0), -roll * 0.35, 'YXZ');
    this.headPivot.position.y = 0.1 + beat * 0.018 * this.flap;

    // Ears lag behind and stream back with speed.
    for (const ear of this.ears) {
      const wind = 0.12 + 0.3 * Math.min(pose.speed, 2) * 0.7 + pose.dash * 0.6 + pose.turbo * 0.25 - pose.shout * 0.45;
      const back = spring(ear.back, -(wind + 0.1 * down * this.flap) * 0.9, 90, 9, step) * this.build.ears;
      const out = spring(ear.out, ear.side * (0.05 + 0.16 * pose.joy * Math.sin(G.uTime.value * 14)) + pose.steerX * 0.14, 90, 9, step);
      ear.node.rotation.set(ear.base.x + back, ear.base.y, ear.base.z - out, 'XYZ');
    }
    this.turning?.rotateY(step * (5 + 13 * Math.min(pose.speed, 2) + 25 * pose.dash));
    for (const brow of this.brows) brow.position.y = 0.035 * pose.joy + 0.02 * pose.shout - (pose.dash > 0.02 ? 0.025 : 0);

    // Eyes: blink, look where the bat steers, wide open when excited.
    this.blink -= step;
    if (this.blink < 0) {
      this.blink = 1.6 + Math.random() * 3.4;
      this.blinkValue = 1;
    }
    this.blinkValue = Math.max(0, this.blinkValue - step * 6.5);
    const closed = Math.sin(Math.min(1, this.blinkValue) * Math.PI);
    const squint = pose.dash > 0.02 ? 0.35 : pose.hurt * 0.65;
    const tired = this.build.lids * (1 - pose.joy) * (1 - Math.max(closed, squint));
    for (const lid of this.lids) lid.rotation.x = -1.02 + 0.2 * (1 - pose.joy) + tired + Math.max(closed, squint) * 1.85;
    const gaze = pose.gaze ?? this.gaze.set(-pose.steerX * 0.42, pose.steerY * 0.32, 1);
    this.eyes.uniforms.uGaze.value.lerp(gaze, Math.min(1, step * 10)).normalize();
    this.eyes.uniforms.uPupil.value = 0.64 + this.build.pupil + 0.06 * Math.sin(G.uTime.value * 0.7) + pose.joy * 0.1 - pose.turbo * 0.12;

    const open = pose.joy > 0.12 || pose.shout > 0.05 || pose.hurt > 0.3 || pose.dash > 0.1;
    this.show('mouth_open', open);
    this.show('mouth_smile', !open);
    this.show('fangs', !open);
    const mouth = this.parts.get('mouth_open');
    if (mouth) mouth.scale.setScalar((0.8 + 0.45 * Math.max(pose.joy * 0.8, pose.shout)) * this.gape);
    if (this.halo) (this.halo.material.uniforms.uPower as THREE.IUniform).value = (0.2 + 0.03 * Math.sin(G.uTime.value * 1.3) + 0.3 * pose.joy + 0.3 * pose.turbo) * (1 - 0.55 * pose.calm);

    // Fur streams against the movement.
    this.root.getWorldPosition(this.last);
    this.root.getWorldDirection(this.bend);
    this.bend.multiplyScalar(-0.55 * Math.min(pose.speed, 2) - pose.dash).y -= 0.25;
  }

  setGhost(value: number): void {
    this.furUniforms.uGhost.value = value;
    for (const wing of this.wings) wing.uniforms.uGhost.value = value;
  }

  /** Frees what was made for this bat; the models stay. */
  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh && !(node.geometry as THREE.BufferGeometry).userData.shared) (node.geometry as THREE.BufferGeometry).dispose();
    });
    for (const material of this.own) material.dispose();
  }
}

function tailGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const rig: number[] = [];
  const info: number[] = [];
  const index: number[] = [];
  const nu = 10;
  const nv = 6;
  for (let j = 0; j <= nv; j++) {
    for (let i = 0; i <= nu; i++) {
      const u = (i / nu) * 2 - 1;
      const v = j / nv;
      position.push(u * lerpWidth(v), -0.02 * v + 0.03 * (1 - u * u) * v, -v * (0.3 + 0.12 * (1 - u * u) - 0.05 * Math.cos(u * 6)));
      rig.push(0, 0, 0, 0);
      info.push(0, v, 1, i / nu);
    }
  }
  for (let j = 0; j < nv; j++) {
    for (let i = 0; i < nu; i++) {
      const a = j * (nu + 1) + i;
      const b = a + nu + 1;
      index.push(a, a + 1, b, a + 1, b + 1, b);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('aRig', new THREE.Float32BufferAttribute(rig, 4));
  geometry.setAttribute('aInfo', new THREE.Float32BufferAttribute(info, 4));
  geometry.setIndex(index);
  return geometry;
}

function lerpWidth(v: number): number {
  return 0.12 + 0.05 * v;
}

export const ECHO_FUR: FurLook = { base: '#9a9cb8', belly: '#eef0fa', dark: '#5f6288', ear: '#e6b5c4', iris: '#7fc4ff' };
