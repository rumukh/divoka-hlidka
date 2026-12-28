import * as THREE from 'three';

import { emptyFrame, type Frame } from '../core/path';
import type { Flight } from '../game/flight';
import type { FlightEvent } from '../game/types';
import type { Sparks } from './effects';
import { G, GLSL_NOISE, shared } from './globals';
import { AVALANCHE } from './scenes/books-chase';

/**
 * Danger from behind. The camera looks forward, so what follows the hero is felt at the edges of the
 * picture: water, cloud, whiskers or insects creep in the nearer it comes. The middle always stays free.
 */

const LOOKS: Readonly<Record<string, number>> = { flood: 0, hurricane: 1, catfish: 2, swarm: 3, avalanche: 4 };
/** From this distance on something is seen, and here it is right behind him. */
const FAR = 26;
const CLOSE = 4;
/** Insects at the edges of the picture. */
const INSECTS = 90;

const COMMON = /* glsl */ `
varying vec2 vP;
uniform float uTime, uNear, uCaught, uAspect, uGentle; uniform sampler2D uNoise;
uniform vec3 uAmbientTop, uMoonColor;
${GLSL_NOISE}
float tex(vec2 p) { return texture2D(uNoise, p).r; }
float fine(vec2 p) { return texture2D(uNoise, p).g; }
`;

const FRAGMENT: readonly string[] = [
  // Flood: two waves race along the walls, high in the lower corners, with foam and spray.
  /* glsl */ `
  void main() {
    vec2 p = vP, q = vec2(p.x * uAspect, p.y);
    float wash = sin(min(uCaught, 1.0) * 3.14159);
    float swell = 0.045 * sin(q.x * 3.1 + uTime * 3.7) + 0.025 * sin(q.x * 7.3 - uTime * 5.9) + (tex(vec2(q.x * 0.17, uTime * 0.23)) - 0.5) * 0.36;
    float level = -1.32 + uNear * (0.33 + 0.72 * pow(abs(p.x), 2.1)) + swell * uNear;
    level = mix(level, 1.35 + swell * 2.2, wash);
    // The foam slides down from the crest and tears into lace.
    float depth0 = level - p.y;
    float lace = fine(vec2(q.x * 0.42 + 0.05 * sin(depth0 * 11.0 + uTime * 2.0), depth0 * 0.5 - uTime * 0.42)), broad = tex(vec2(q.x * 0.24 + 3.0, depth0 * 0.34 - uTime * 0.27));
    float depth1 = depth0 + (lace - 0.5) * 0.16;
    float body = smoothstep(0.0, 0.025, depth1), under = max(depth1, 0.0);
    float foam = clamp(exp(-under * 13.0) + smoothstep(0.5, 0.7, lace) * exp(-under * 3.6) * 0.9 + smoothstep(0.57, 0.72, broad) * 0.4 * exp(-under * 1.2), 0.0, 1.0);
    vec3 light = uAmbientTop * 1.1 + uMoonColor * 0.4 + 0.34;
    // Light shines through the thin upper part.
    vec3 c = mix(vec3(0.1, 0.72, 0.74), vec3(0.01, 0.13, 0.27), smoothstep(0.0, 0.55, under)) * light * (0.75 + 0.6 * broad);
    c = mix(c, vec3(0.84, 0.97, 1.0) * (light * 0.75 + 0.25) * (0.8 + 0.4 * lace), foam);
    float a = body * mix(mix(0.62, 0.9, smoothstep(0.0, 0.5, under)), 0.62, wash);
    a = max(a, foam * body * 0.94);
    // Spray over the crest.
    for (int i = 0; i < 2; i++) {
      float cells = i == 0 ? 13.0 : 21.0, column = floor(q.x * cells);
      vec2 cell = vec2(q.x * cells, q.y * cells - uTime * cells * (0.32 + 0.3 * hash11(column + 7.0 * float(i))));
      float r = length(fract(cell) - 0.5) / (0.16 + 0.26 * hash12(floor(cell) + 5.0));
      float drop = step(0.72, hash12(floor(cell) + 11.0 * float(i))) * smoothstep(1.0, 0.55, r) * smoothstep(-0.42 * uNear - 0.02, 0.0, depth0) * (1.0 - body) * uNear;
      c = mix(c, vec3(0.85, 0.98, 1.05) * (light * 0.7 + 0.35), drop); a = max(a, drop * 0.85);
    }
    a *= smoothstep(0.0, 0.12, uNear + wash);
    gl_FragColor = vec4(c * a, a);
  }`,  // Hurricane: a whirl of cloud closes in from all sides.
  /* glsl */ `
  void main() {
    vec2 p = vP * vec2(mix(1.0, uAspect, 0.35), 1.0);
    float r = length(p), a0 = atan(p.y, p.x) / 6.2831853;
    float n = tex(vec2(a0 * 2.0 + r * 0.45 - uTime * 0.16, r * 0.5 + uTime * 0.05)), m = fine(vec2(a0 * 5.0 + r * 0.8 - uTime * 0.31, r * 0.9));
    float wash = sin(min(uCaught, 1.0) * 3.14159);
    float edge = mix(1.72, 1.02, uNear) - wash * 0.62 + (n - 0.5) * 0.55 + (m - 0.5) * 0.16;
    float body = smoothstep(edge, edge + 0.42, r);
    float relief = clamp((n - tex(vec2(a0 * 2.0 + r * 0.45 - uTime * 0.16 + 0.014, r * 0.5 + uTime * 0.05 + 0.03))) * 4.0 + 0.5, 0.0, 1.0);
    vec3 c = mix(vec3(0.05, 0.04, 0.13), vec3(0.42, 0.38, 0.66), relief * 0.7 + 0.3 * m) * (uAmbientTop * 1.3 + uMoonColor * 0.4 + 0.3);
    float flash = max(0.0, sin(uTime * 2.7) * sin(uTime * 7.1)) * uGentle;
    c += vec3(0.6, 0.5, 1.4) * smoothstep(0.55, 0.8, n) * (0.1 + 0.7 * flash);
    // Torn wisps race along the edge.
    float wisp = smoothstep(0.66, 0.9, m) * smoothstep(edge - 0.35, edge, r);
    c += vec3(0.5, 0.5, 0.8) * wisp * 0.5;
    float a = clamp(body * 0.88 + wisp * 0.35, 0.0, 0.92) * smoothstep(0.0, 0.12, uNear + wash);
    gl_FragColor = vec4(c * a, a);
  }`,
  // The old catfish: his whiskers feel their way, his lips come up from below, and bubbles.
  /* glsl */ `
  // How much it covers, and the place across it (-1 to 1, towards the middle of the picture).
  vec2 whisker(vec2 p, float side, float k) {
    float reach = 0.8 + 0.62 * uNear - 0.26 * k, t = clamp((p.y + 1.1) / reach, 0.0, 1.0);
    float wave = 0.05 * sin(t * 6.0 - uTime * (2.3 + k) + k * 2.0 + side) * t;
    float x = side * (1.03 - k * 0.2 - (0.34 - 0.08 * k) * pow(t, 1.3) * (0.4 + 0.6 * uNear) + 0.22 * pow(max(t - 0.62, 0.0) / 0.38, 2.0) * uNear + wave);
    float wide = mix(0.052, 0.009, pow(t, 0.75)) * (1.0 - 0.22 * k), u = (p.x - x) / wide;
    return vec2(smoothstep(1.0, 0.84, abs(u)) * smoothstep(1.0, 0.975, t) * step(-1.1, p.y), -u * side);
  }
  void main() {
    vec2 p = vP, q = vec2(p.x * uAspect, p.y);
    float wash = sin(min(uCaught, 1.0) * 3.14159), come = max(uNear, wash);
    vec3 light = uAmbientTop * 1.2 + uMoonColor * 0.5 + 0.3;
    float n = tex(q * 0.3 + 2.0), spots = smoothstep(0.52, 0.7, fine(q * 0.5 + 5.0));
    // He looks out of the mouth: two thick lips, behind them gums with little blunt teeth, and the tongue.
    float gape = mix(1.62, mix(1.0, 0.3, wash), come);
    float low = -gape + 0.26 * p.x * p.x * come + 0.012 * sin(q.x * 5.0 + uTime * 1.7), high = gape + 0.3 - 0.3 * p.x * p.x * come;
    vec3 c = vec3(0.02, 0.03, 0.05); float a = 0.0;
    for (int i = 0; i < 2; i++) {
      float other = float(i), d = i == 0 ? low - p.y : p.y - high;
      float v = d / (0.13 * (1.0 - 0.35 * p.x * p.x) * (0.92 + 0.16 * tex(vec2(q.x * 0.21 + other * 0.4, 0.3))));
      float skin = smoothstep(0.0, 0.03, d), round = sqrt(max(1.0 - (v - 1.0) * (v - 1.0), 0.0));
      // Soft folds run across the wet skin.
      float fold = pow(0.5 + 0.5 * sin(q.x * 31.0 + 7.0 * n + other * 2.0), 4.0) * smoothstep(0.3, 1.8, v);
      vec3 lip = mix(vec3(0.05, 0.07, 0.03), vec3(0.5, 0.33, 0.1), round) * (0.8 + 0.4 * n);
      lip = mix(lip, vec3(0.07, 0.09, 0.03), spots * 0.6) * light * (0.55 + 0.75 * round) * (1.0 - 0.4 * fold);
      lip += vec3(0.6, 0.75, 0.7) * light * smoothstep(0.2, 0.0, abs(v - 0.42 - 0.12 * n)) * (0.16 + 0.2 * smoothstep(0.45, 0.65, n));
      float ridge = 0.5 + 0.5 * sin(v * 5.0 + 0.9 * sin(q.x * 2.4) + other);
      vec3 throat = mix(vec3(0.62, 0.17, 0.2), vec3(0.07, 0.015, 0.06), smoothstep(1.9, 6.5, v)) * light * (0.7 + 0.45 * ridge);
      vec2 peg = vec2(fract(q.x * 9.0 + 0.5 * other) - 0.5, min((v - 2.35) / 0.8, 0.0));
      float tooth = smoothstep(1.0, 0.82, length(peg * vec2(2.5, 1.0))) * smoothstep(2.75, 2.55, v);
      vec3 inside = mix(throat, vec3(0.95, 0.88, 0.68) * light * (0.72 - 0.4 * peg.y - 0.5 * peg.x), tooth);
      c = mix(c, mix(lip, inside, max(smoothstep(1.8, 2.0, v), tooth)), skin); a = max(a, skin);
    }
    vec2 g = (p - vec2(0.04 * sin(uTime * 2.3), -1.34 + 0.36 * wash + 0.03 * sin(uTime * 5.1))) / vec2(0.46, 0.44);
    float bulge = 1.0 - dot(g, g), tongue = smoothstep(0.0, 0.05, bulge) * smoothstep(0.35, 0.8, wash);
    vec3 pink = mix(vec3(0.42, 0.07, 0.14), vec3(1.0, 0.4, 0.46), sqrt(max(bulge, 0.0))) * light * (1.0 - 0.35 * exp(-g.x * g.x * 70.0)) * (0.9 + 0.2 * fine(q * 2.2));
    c = mix(c, pink, tongue); a = max(a, tongue);
    for (int i = 0; i < 2; i++) for (int j = 1; j >= 0; j--) {
      vec2 w = whisker(p, i == 0 ? -1.0 : 1.0, float(j)); w.x *= smoothstep(0.05, 0.35, uNear) * (1.0 - wash);
      float round = sqrt(max(1.0 - w.y * w.y, 0.0));
      vec3 skin = mix(vec3(0.13, 0.15, 0.08), vec3(0.66, 0.54, 0.24), clamp(0.42 + 0.5 * w.y, 0.0, 1.0)) * light * (0.4 + 0.75 * round);
      skin += vec3(0.7, 0.85, 0.8) * light * smoothstep(0.3, 0.0, abs(w.y - 0.45)) * 0.25;
      c = mix(c, skin, w.x); a = max(a, w.x);
    }
    vec2 cell = vec2(q.x * 5.0 + 0.2 * sin(uTime + q.y * 3.0), q.y * 5.0 - uTime * (1.1 + hash11(floor(q.x * 5.0))));
    float size = 0.14 + 0.2 * hash12(floor(cell) + 3.0), r = length(fract(cell) - 0.5) / size;
    float skin = smoothstep(1.0, 0.92, r) * (0.1 + 0.9 * smoothstep(0.62, 0.95, r)) + smoothstep(0.24, 0.1, length((fract(cell) - 0.5) / size - vec2(-0.35, 0.4)));
    float bubble = step(0.76, hash12(floor(cell))) * skin * smoothstep(0.45, 1.0, max(abs(p.x), -p.y)) * uNear;
    c = mix(c, vec3(0.75, 0.95, 1.0), bubble); a = max(a, bubble * 0.7);
    a *= smoothstep(0.0, 0.12, come);
    gl_FragColor = vec4(c * a, a);
  }`,  // Swarm: the picture darkens at its edges; the insects themselves are drawn one by one.
  /* glsl */ `
  void main() {
    float wash = sin(min(uCaught, 1.0) * 3.14159);
    float r = length(vP * vec2(0.9, 1.0)), n = tex(vP * 0.4 + vec2(uTime * 0.21, -uTime * 0.17)), m = fine(vP * 1.1 - uTime * 0.4);
    float edge = mix(1.7, 1.06, uNear) - wash * 0.6 + (n - 0.5) * 0.4;
    float a = smoothstep(edge, edge + 0.5, r) * (0.42 + 0.4 * m) * smoothstep(0.0, 0.12, uNear + wash);
    gl_FragColor = vec4(vec3(0.1, 0.035, 0.12) * a, a);
  }`,
  AVALANCHE,
];

export class Chase {
  readonly group = new THREE.Group();
  private readonly frame: Frame = emptyFrame();
  private readonly uniforms;
  private readonly covers = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>>();
  private readonly insects: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> | null = null;
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private look = '';
  private near = 0;
  private caught = 1;
  private clock = 0;

  constructor(
    private readonly flight: Flight,
    private readonly sparks: Sparks,
    private readonly gentle: boolean,
  ) {
    this.uniforms = { ...shared(), uNear: { value: 0 }, uCaught: { value: 1 }, uAspect: { value: 1 }, uGentle: { value: gentle ? 0 : 1 } };
    const used = new Set(flight.level.sections.flatMap((section) => (section.chase ? [section.chase.look] : [])));
    for (const look of used) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      const mesh = new THREE.Mesh(
        g,
        new THREE.ShaderMaterial({
          uniforms: this.uniforms,
          transparent: true,
          depthTest: false,
          depthWrite: false,
          blending: THREE.CustomBlending,
          blendSrc: THREE.OneFactor,
          blendDst: THREE.OneMinusSrcAlphaFactor,
          vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
          fragmentShader: `${COMMON}${FRAGMENT[LOOKS[look] ?? 1] as string}`,
        }),
      );
      mesh.frustumCulled = false;
      mesh.renderOrder = 90;
      mesh.visible = false;
      this.covers.set(look, mesh);
      this.group.add(mesh);
    }
    if (used.has('swarm')) {
      this.insects = this.makeInsects();
      this.group.add(this.insects);
    }
  }

  private makeInsects(): THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const seed = new Float32Array(INSECTS * 4);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = INSECTS;
    const mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed; uniform float uTime, uNear, uCaught, uAspect; varying vec2 vP; varying float vA, vS;
          void main() {
            vP = position.xy; vS = aSeed.x;
            float wash = sin(min(uCaught, 1.0) * 3.14159);
            float a = aSeed.x * 6.2831853 + sin(uTime * (0.5 + aSeed.y) + aSeed.z * 9.0) * 0.5;
            float r = mix(1.6, mix(0.84, 1.2, aSeed.w), uNear) - wash * 0.75 * aSeed.w + 0.07 * sin(uTime * (5.0 + 6.0 * aSeed.y) + aSeed.z * 20.0);
            vec2 at = vec2(cos(a) * r * 1.08, sin(a) * r) + vec2(sin(uTime * 7.0 * (0.6 + aSeed.z) + aSeed.w * 30.0), cos(uTime * 8.3 * (0.6 + aSeed.y) + aSeed.x * 30.0)) * 0.035;
            float size = mix(0.055, 0.19, aSeed.z * aSeed.z * aSeed.z);
            float turn = sin(uTime * 4.0 + aSeed.y * 30.0) * 0.5;
            vec2 q = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * position.xy * size;
            vA = smoothstep(aSeed.y * 0.75, aSeed.y * 0.75 + 0.15, max(uNear, wash));
            gl_Position = vec4(at + q / vec2(uAspect, 1.0), 0.0, 1.0);
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying float vA, vS; uniform float uTime; uniform vec3 uAmbientTop, uMoonColor;
          void main() {
            vec2 p = vP;
            float body = smoothstep(1.0, 0.8, length((p - vec2(0.0, -0.12)) * vec2(5.2, 1.7)));
            float head = smoothstep(1.0, 0.75, length((p - vec2(0.0, 0.5)) * vec2(4.6, 5.0)));
            float nose = smoothstep(0.04, 0.015, abs(p.x)) * step(0.6, p.y) * step(p.y, 0.97);
            float beat = 0.55 + 0.45 * sin(uTime * 70.0 + vS * 50.0);
            vec2 w = vec2(abs(p.x) - 0.45, p.y - 0.12 - abs(p.x) * 0.3 * beat);
            float wing = smoothstep(1.0, 0.7, length(w * vec2(2.2, 4.6)));
            float legs = smoothstep(0.03, 0.01, abs(abs(p.x) - 0.24 - 0.1 * sin(p.y * 6.0))) * step(-0.85, p.y) * step(p.y, 0.0) * 0.8;
            float solid = max(max(body, head), max(nose, legs));
            vec3 light = uAmbientTop * 1.3 + uMoonColor * 0.5 + 0.25;
            vec3 c = mix(vec3(0.75, 0.8, 1.0), mix(vec3(0.2, 0.08, 0.2), vec3(0.75, 0.3, 0.5), 0.5 + 0.5 * p.y), solid) * light;
            // Red eyes, more cheeky than evil.
            c += vec3(1.2, 0.35, 0.2) * smoothstep(0.075, 0.03, length(vec2(abs(p.x) - 0.12, p.y - 0.54)));
            gl_FragColor = vec4(c, max(solid * 0.96, wing * 0.42) * vA);
          }`,
      }),
    );
    mesh.frustumCulled = false;
    mesh.renderOrder = 91;
    mesh.visible = false;
    return mesh;
  }

  handle(event: FlightEvent): void {
    if (event.type !== 'chase') return;
    if (event.phase === 'start') this.look = event.look;
    else if (event.phase === 'caught') this.caught = 0;
  }

  /** 0 = far away, 1 = right behind the hero. Makes the camera shake a little. */
  get power(): number {
    return Math.max(this.near, this.caught < 1 ? Math.sin(this.caught * Math.PI) : 0);
  }

  update(dt: number, hero: THREE.Vector3, camera: THREE.PerspectiveCamera): void {
    const { flight, uniforms } = this;
    const { chaser } = flight;
    if (chaser) this.look = chaser.look;
    const want = chaser && !flight.challenge ? THREE.MathUtils.smoothstep(FAR - chaser.gap, 0, FAR - CLOSE) : 0;
    this.near = THREE.MathUtils.damp(this.near, want, want > this.near ? 5 : 2.4, dt);
    this.caught = Math.min(1, this.caught + dt / 1.05);
    uniforms.uNear.value = this.near;
    uniforms.uCaught.value = this.caught;
    uniforms.uAspect.value = camera.aspect;
    const seen = this.near > 0.01 || this.caught < 1;
    for (const [look, mesh] of this.covers) mesh.visible = seen && look === this.look;
    if (this.insects) this.insects.visible = seen && this.look === 'swarm';
    if (this.near < 0.05) return;
    // Something of it overtakes him on both sides: spray, shreds of cloud, bubbles.
    this.clock += dt * this.near * (this.gentle ? 16 : 30);
    const f = flight.path.frame(flight.s, this.frame);
    while (this.clock > 1) {
      this.clock -= 1;
      const side = Math.random() < 0.5 ? -1 : 1;
      const x = side * (2.6 + Math.random() * 4);
      const y = -1.6 - Math.random() * 2.4;
      this.p.copy(hero);
      this.p.x += f.rx * x + f.ux * y - f.tx * 1.5;
      this.p.y += f.ry * x + f.uy * y - f.ty * 1.5;
      this.p.z += f.rz * x + f.uz * y - f.tz * 1.5;
      this.v.set(f.tx, f.ty, f.tz).multiplyScalar(flight.speed + 9 + Math.random() * 8);
      this.v.x += f.ux * 6;
      this.v.y += f.uy * 6;
      this.v.z += f.uz * 6;
      const now = G.uTime.value;
      switch (LOOKS[this.look]) {
        case 0:
          this.sparks.burst({ position: this.p, count: 4, colors: ['#ffffff', '#bff0ff', '#8fdcff'], velocity: this.v, spread: 5, size: 0.26, life: 0.9, gravity: 17, power: 0.8 }, now);
          break;
        case 2:
          this.sparks.burst({ position: this.p, count: 1, colors: ['#bff0ff', '#ffffff'], velocity: this.v, spread: 3, size: 0.55, life: 1, shape: 3, power: 0.9 }, now);
          break;
        case 3:
          break;
        case 4:
          this.sparks.burst({ position: this.p, count: 2, colors: ['#f0dcb0', '#d8a870', '#fff4dc'], velocity: this.v, spread: 5, size: 0.42, life: 0.9, gravity: 11, power: 0.6 }, now);
          break;
        default:
          this.sparks.burst({ position: this.p, count: 1, colors: ['#8a80c8', '#c8c0ff'], velocity: this.v, spread: 5, size: 1.4, life: 0.8, power: 0.28 }, now);
      }
    }
  }

  dispose(): void {
    for (const node of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      node.geometry.dispose();
      node.material.dispose();
    }
  }
}
