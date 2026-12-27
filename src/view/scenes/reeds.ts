import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import type { Assets } from '../assets';
import { mistField } from '../air';
import type { Glow } from '../effects';
import { G, GLSL_HAZE, GLSL_SHARED, shared } from '../globals';
import { Mesher, type Point, type Tone, tones } from '../mesher';
import type { Mood, SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { materialName, surface } from '../surface';
import { bundle, enlist, PondKit, spider, wisp } from './pond-kit';
import { Waterside } from './waterside';

/** Flight 6: the maze of reeds. High walls of reeds, green and golden mist, false lights, and a family of fireflies. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#52663e', ambientBottom: '#1e2a16', moon: '#ffe0a0', moonPower: 1.2, hazeLow: '#566430', hazeHigh: '#152a26', hazeMoon: '#c09c46', haze: 0.0082, mist: 0.02, mistHeight: 0, mistFall: 0.1, exposure: 1.04, ...over,
});
const MOODS: Record<string, Mood> = {
  gold: mood(),
  pool: mood({ ambientTop: '#4c6a52', hazeLow: '#48683c', hazeHigh: '#12302e', hazeMoon: '#a8a058', haze: 0.0062, exposure: 1.08 }),
  dew: mood({ ambientTop: '#587656', ambientBottom: '#203226', moon: '#f0ecb8', hazeLow: '#5a7850', hazeHigh: '#1a3838', hazeMoon: '#a4b070', haze: 0.0076 }),
  wisps: mood({ ambientTop: '#264c78', ambientBottom: '#0f2034', moon: '#a8c8f0', moonPower: 0.85, hazeLow: '#183e5a', hazeHigh: '#081832', hazeMoon: '#3c7090', haze: 0.0098, mist: 0.026, exposure: 1.14 }),
  dusk: mood({ ambientTop: '#5e5c3c', ambientBottom: '#2c2612', moon: '#ffd084', hazeLow: '#665a2e', hazeHigh: '#1c2a26', hazeMoon: '#c8923e', haze: 0.0076 }),
  family: mood({ ambientTop: '#5c5a38', ambientBottom: '#3a2e10', moon: '#ffd890', moonPower: 1.0, hazeLow: '#5a5026', hazeHigh: '#182a2a', hazeMoon: '#b8923e', haze: 0.0056, mist: 0.013, exposure: 1.1 }),
  above: mood({ ambientTop: '#40609a', ambientBottom: '#22342a', moon: '#d8e0d8', moonPower: 1.4, hazeLow: '#38646c', hazeHigh: '#0e2046', hazeMoon: '#7c9890', haze: 0.0021, mist: 0.01, mistFall: 0.06, exposure: 1.1 }),
};

const ZONES = {
  channel: { width: 11, mood: 'gold' },
  pool: { width: 27, mood: 'pool' },
  webs: { width: 11.5, mood: 'dew' },
  woven: { width: 11.5, mood: 'gold' },
  wisps: { width: 12, mood: 'wisps' },
  guns: { width: 13, mood: 'dusk' },
  dragons: { width: 12.5, mood: 'dew' },
  maze: { width: 11.5, mood: 'dusk' },
  glow: { width: 15, mood: 'family' },
  exit: { width: 20, mood: 'above', air: true },
} as const;

const COLUMNS = [-300, -230, -175, -135, -108, -86, -68, -54, -42, -33, -26, -20, -15, -10, -5, 0, 5, 10, 15, 20, 26, 33, 42, 54, 68, 86, 108, 135, 175, 230, 300];

/** A strip inside the blades of the leaf atlas that is opaque from end to end, and what takes the green out of it. */
const STRIP = [[0.6302, 0.7261], [0.6201, 0.5586]] as const;
const TINT = [0.86, 0.99, 0.39] as const;

/** A long leaf that stands in the water and bows over at its end. */
function reed(m: Mesher, foot: Point, high: number, lean: number, turn: number, wide: number, colors: readonly [Tone, Tone, Tone], rows: number, keel: boolean): void {
  const [ox, oz] = [Math.cos(turn), Math.sin(turn)];
  const first = m.size;
  const across = keel ? [-1, 0, 1] : [-1, 1];
  for (let i = 0; i <= rows; i++) {
    const t = i / rows;
    const reach = lean * high * (0.3 * t + 0.7 * t ** 2.4);
    const rise = high * (t - 0.28 * lean * t ** 3);
    const w = wide * (t < 0.45 ? 0.6 + 0.4 * (t / 0.45) : Math.max(0.03, 1 - ((t - 0.45) / 0.55) ** 1.6));
    shade.copy(colors[0]).lerp(colors[1], Math.min(1, t * 2)).lerp(colors[2], Math.max(0, t * 2 - 1));
    for (const a of across) {
      const [x, y, z] = [foot[0] + ox * reach - oz * a * w, foot[1] + rise + (keel && a === 0 ? -0.12 * wide : 0), foot[2] + oz * reach + ox * a * w];
      const [nx, ny, nz] = [ox * 0.86 - oz * a * 0.35, 0.36, oz * 0.86 + ox * a * 0.35];
      const u = STRIP[0][0] + (STRIP[1][0] - STRIP[0][0]) * t + a * 0.003;
      const v = STRIP[0][1] + (STRIP[1][1] - STRIP[0][1]) * t;
      const dark = (0.42 + 0.58 * Math.min(1, t * 1.7)) * (a === 0 ? 0.74 : 1);
      tint.setRGB(shade.r / TINT[0], shade.g / TINT[1], shade.b / TINT[2]);
      m.vertex(x, y, z, nx, ny, nz, u, v, tint, dark);
    }
  }
  const n = across.length;
  for (let i = 0; i < rows; i++) for (let k = 0; k < n - 1; k++) {
    const q = first + i * n + k;
    m.triangle(q, q + 1, q + n);
    m.triangle(q + 1, q + n + 1, q + n);
  }
}
const shade = new THREE.Color();
const tint = new THREE.Color();

const FRESH = tones('#3f6a34', '#86b348', '#d2dc78') as [Tone, Tone, Tone];
const COOL = tones('#2f6248', '#5fa268', '#b8d884') as [Tone, Tone, Tone];
const DRY = tones('#6f5c34', '#c0a058', '#f0d898') as [Tone, Tone, Tone];
const COB = tones('#7a4526', '#a8663c', '#d09a62');

/** Tufts of high reeds, twelve units tall, each with a light model for the distance. */
function tufts(assets: Assets): void {
  for (const [k, name] of (['reed_tall_a', 'reed_tall_b', 'reed_tall_c'] as const).entries()) {
    enlist(assets, name, (rng) => {
      const leaf = new Mesher();
      const bark = new Mesher();
      const count = 15;
      for (let i = 0; i < count; i++) {
        const a = i * 2.4 + rng.range(-0.3, 0.3);
        const r = 0.95 * Math.sqrt((i + 0.4) / count);
        const colors = i % 5 === 4 ? DRY : i % 3 === 1 ? COOL : FRESH;
        reed(leaf, [Math.cos(a) * r, -1.2, Math.sin(a) * r], rng.range(8.6, 12.6), rng.range(0.08, 0.3), a + rng.range(-0.8, 0.8), rng.range(0.17, 0.26), colors, 6, true);
      }
      for (let i = 0; i < 3; i++) {
        const a = rng.range(0, 6.3);
        const high = rng.range(8.2, 11.8);
        const [x, z] = [Math.cos(a) * 0.5, Math.sin(a) * 0.5];
        const top = (t: number): Point => [x * (1 + t * 0.9), -1.2 + (high + 1.2) * t, z * (1 + t * 0.9)];
        bark.tube([top(0), top(0.4), top(0.8)], (t) => 0.075 - 0.02 * t, 3, FRESH[1], { caps: false });
        const [p, q] = [top(0.79), top(0.95)];
        const mid: Point = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2];
        bark.tube([p, [p[0], p[1] + 0.12, p[2]], mid, [q[0], q[1] - 0.12, q[2]], q], (t) => 0.04 + 0.21 * Math.sin(Math.min(1, t * 1.02) * Math.PI) ** 0.5, 6, (t) => shade.copy(COB[0] as Tone).lerp(COB[2] as Tone, t), { caps: false });
        bark.tube([q, [q[0] * 1.02, q[1] + 0.7, q[2] * 1.02]], 0.03, 3, DRY[2], { caps: false });
      }
      return [[leaf, 'leaf'], [bark, 'bark']];
    });
    enlist(assets, `${name}_far`, (rng) => {
      const leaf = new Mesher();
      for (let i = 0; i < 8; i++) {
        const a = i * 2.4 + k;
        const r = 0.9 * Math.sqrt((i + 0.4) / 8);
        reed(leaf, [Math.cos(a) * r, -1.2, Math.sin(a) * r], rng.range(8.6, 12.4), rng.range(0.08, 0.26), a, rng.range(0.34, 0.46), i % 4 === 3 ? DRY : i % 3 === 1 ? COOL : FRESH, 3, false);
      }
      for (let i = 0; i < 2; i++) {
        const [x, z, y] = [rng.range(-0.6, 0.6), rng.range(-0.6, 0.6), rng.range(7.4, 9.6)];
        for (const turn of [0, 1.57]) reed(leaf, [x, y, z], 1.9, 0, turn, 0.2, [COB[0], COB[1], COB[1]] as [Tone, Tone, Tone], 2, false);
      }
      return [[leaf, 'leaf']];
    });
  }
}
const TUFTS = ['reed_tall_a', 'reed_tall_b', 'reed_tall_c'] as const;
const POSITIONS = 16;

/** The reeds that stand across the way and bow to both sides when somebody comes who belongs to the family. */
class Curtain {
  readonly group = new THREE.Group();
  private readonly stalks: { place: THREE.Vector3; side: THREE.Vector3; x: number; row: number; turn: number; size: number }[] = [];
  private readonly parts: { mesh: THREE.InstancedMesh; local: THREE.Matrix4 }[] = [];
  open = -1;

  constructor(
    assets: Assets,
    readonly s: number,
    stalks: Curtain['stalks'],
  ) {
    this.stalks = stalks;
    for (const { geometry, material, matrix } of assets.parts('reed_tall_a')) {
      const mesh = new THREE.InstancedMesh(geometry, surface(materialName(material)), stalks.length);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      this.parts.push({ mesh, local: matrix });
      this.group.add(mesh);
    }
    this.pose();
  }

  private pose(): void {
    this.stalks.forEach((stalk, i) => {
      // First they shiver, then they bow, the middle before the sides.
      const shiver = this.open < 0 ? 0 : 0.05 * Math.sin(this.open * 38 + i) * smooth(0, 0.15, this.open) * smooth(0.6, 0.2, this.open);
      const k = this.open < 0 ? 0 : smooth(0, 1, this.open * 1.25 - 0.22 - stalk.row * 0.04 - Math.abs(stalk.x) * 0.012);
      const over = 1 + 0.12 * Math.sin(k * Math.PI);
      const way = Math.sign(stalk.x) || 1;
      const away = way * k * (15.5 - Math.abs(stalk.x) * 0.55) * over;
      // Lean outwards around the direction of flight.
      lean.setFromAxisAngle(axis.crossVectors(UP, stalk.side).normalize(), way * k * (0.62 + 0.02 * stalk.row) + shiver);
      spin.setFromAxisAngle(UP, stalk.turn);
      whole.compose(at.copy(stalk.place).addScaledVector(stalk.side, away), lean.multiply(spin), wide.setScalar(stalk.size));
      for (const { mesh, local } of this.parts) mesh.setMatrixAt(i, made.multiplyMatrices(whole, local));
    });
    for (const { mesh } of this.parts) mesh.instanceMatrix.needsUpdate = true;
  }

  update(dt: number, s: number): void {
    this.group.visible = s > this.s - 330 && s < this.s + 60;
    if (this.open < 0 || this.open > 1.9 || !this.group.visible) return;
    this.open += dt;
    this.pose();
  }

  dispose(): void {
    for (const { mesh } of this.parts) mesh.dispose();
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const axis = new THREE.Vector3();
const at = new THREE.Vector3();
const wide = new THREE.Vector3();
const lean = new THREE.Quaternion();
const spin = new THREE.Quaternion();
const whole = new THREE.Matrix4();
const made = new THREE.Matrix4();

const KNOTS = 15;
/** Four hundred fireflies: they rise from the reeds, gather, and flow ahead of the hero along the safe way. */
class Family {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly knots = Array.from({ length: KNOTS }, () => new THREE.Vector3());
  /** 0 = asleep, 1 = everybody is in the air. */
  private awake = 0;
  private together = 0;
  private readonly lane = { x: 0, y: 0 };
  up = false;

  constructor(count: number) {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const rng = new Random('family');
    const seed = new Float32Array(count * 4).map(() => rng.next());
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = count;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uKnots: { value: this.knots }, uAwake: { value: 0 }, uTogether: { value: 0 }, uFloor: { value: 0 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aSeed;
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          uniform vec3 uKnots[${KNOTS}]; uniform float uAwake, uTogether, uFloor;
          varying vec2 vP; varying vec3 vC;
          void main() {
            vP = position.xy;
            // Everyone has a place along the way, and drifts slowly forward.
            float u = fract(aSeed.x + uTime * (0.012 + 0.02 * aSeed.w)) * ${(KNOTS - 2).toFixed(1)};
            int i = int(floor(u));
            float f = u - float(i);
            vec3 a = uKnots[i], b = uKnots[i + 1];
            vec3 mid = mix(a, b, f);
            vec3 along = normalize(b - a), right = normalize(cross(along, vec3(0.0, 1.0, 0.0)));
            float turn = aSeed.z * 6.2832 + uTime * (0.5 + 0.8 * aSeed.y) * (aSeed.w > 0.5 ? 1.0 : -1.0);
            // In the stream: a hose of light around the safe way, with an empty middle so that one can see.
            float ring = 1.9 + 1.5 * aSeed.y * aSeed.y + 0.5 * sin(uTime * 0.8 + aSeed.x * 30.0);
            vec3 stream = mid + right * cos(turn) * ring * 1.15 + vec3(0.0, 1.0, 0.0) * sin(turn) * ring * 0.8;
            // Everywhere: over the water and between the reeds.
            float side = aSeed.y * 2.0 - 1.0;
            float high = 1.0 + 11.0 * aSeed.w;
            vec3 wild = vec3(mid.x, uFloor, mid.z) + right * (side * 23.0 + 1.6 * sin(uTime * 0.7 + aSeed.z * 20.0)) + vec3(0.0, mix(-2.5, high, smoothstep(aSeed.z * 0.5, aSeed.z * 0.5 + 0.5, uAwake)) + 0.7 * sin(uTime * 1.1 + aSeed.x * 40.0), 0.0);
            float join = smoothstep(aSeed.w * 0.45, aSeed.w * 0.45 + 0.55, uTogether) * step(aSeed.w, 0.72);
            vec3 p = mix(wild, stream, join);
            float d = distance(p, cameraPosition);
            vec3 dir = (p - cameraPosition) / max(d, 1e-3);
            float blink = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(uTime * (1.6 + 2.2 * aSeed.z) + aSeed.x * 50.0), 2.0);
            vC = mix(vec3(0.85, 1.0, 0.34), vec3(1.0, 0.72, 0.26), step(0.55, aSeed.z)) * blink * (1.0 - 0.8 * hazeAmount(cameraPosition, dir, d));
            vC *= smoothstep(2.0, 8.0, d) * smoothstep(0.0, 0.25, uAwake) * smoothstep(${(KNOTS - 2).toFixed(1)}, ${(KNOTS - 4).toFixed(1)}, u);
            vec4 m = viewMatrix * vec4(p, 1.0);
            m.xy += position.xy * (0.5 + 0.55 * aSeed.w) * (1.0 + 0.012 * d);
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec3 vC;
          void main() { float r = length(vP); gl_FragColor = vec4(vC * (exp(-r * r * 60.0) * 4.0 + pow(max(1.0 - r, 0.0), 2.6) * 0.5), 1.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 42;
    this.mesh.visible = false;
  }

  update(dt: number, flight: Flight, floor: number): void {
    this.awake = Math.max(0, Math.min(1, this.awake + (this.up ? dt * 0.5 : -dt * 0.7)));
    this.together = Math.max(0, Math.min(1, this.together + (this.up && this.awake > 0.55 ? dt * 0.42 : this.up ? 0 : -dt)));
    this.mesh.visible = this.awake > 0.001;
    if (!this.mesh.visible) return;
    const { path } = flight;
    for (let i = 0; i < KNOTS; i++) {
      const s = flight.s - 3 + i * 7.6;
      const lane = flight.lane(s, this.lane);
      path.point(s, lane.x, lane.y, this.knots[i] as THREE.Vector3);
    }
    const u = this.mesh.material.uniforms as Record<string, THREE.IUniform>;
    (u.uAwake as THREE.IUniform).value = this.awake;
    (u.uTogether as THREE.IUniform).value = this.together;
    (u.uFloor as THREE.IUniform).value = floor;
  }
}

export class ReedScenery extends Waterside {
  private readonly kit: PondKit;
  private readonly curtains: Curtain[] = [];
  private readonly family: Family;
  private readonly cousins: { root: THREE.Object3D; phase: number; x: number; y: number; ahead: number; glow: THREE.Object3D | null }[] = [];

  constructor(context: SceneryContext) {
    super(context, {
      zones: ZONES,
      usual: ZONES.channel,
      moods: MOODS,
      water: { deep: '#0c2018', shallow: '#4a6a2c', foam: '#f0f4c8', scale: 0.045, waves: 0.26, flow: 0.05 },
      columns: COLUMNS,
      tint: swampTint,
      sight: [40, 260, 62],
    });
    this.kit = new PondKit(context.assets);
    tufts(context.assets);
    const rng = new Random('reeds');
    this.walls(rng);
    this.pools(rng);
    this.above(rng);
    this.lights(rng);
    this.family = new Family(Math.round(420 * Math.max(0.45, Math.min(1.2, context.quality.density))));
    this.group.add(this.family.mesh);
    this.relatives();
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#0a1c30', middle: '#2c5058', horizon: '#8a9458', milky: '#c8d890', auroraA: '#b8ff8a', auroraB: '#5fd8b0', aurora: 0.12, stars: 0.75, clouds: 0.55, moonSize: 0.13 });
    this.moonAt(this.zoneStart('webs') + 260, -9, 16);
    this.begin();
  }

  protected override ground(s: number, x: number): number {
    const w = this.halfWidth(s) + 2.2 * fbm(s * 0.03, x > 0 ? 3 : 8, 0, 2);
    const d = Math.abs(x) - w;
    const f = this.c.path.frame(s, this.frame);
    const [u, v] = [f.px * 0.02 + x * 0.013, f.pz * 0.02];
    // Shallow water with mud, far away hills.
    let h = -4.5 + 4.6 * smooth(-7, 5, d) + 0.7 * fbm(u * 5, 1, v * 5, 2);
    h += smooth(90, 290, Math.abs(x)) * (26 + 26 * fbm(u * 0.6, 3, v * 0.6, 3));
    return this.level(s) + h;
  }

  private readonly tips = new Map<string, readonly (readonly [left: number, right: number])[]>();
  /** How far the leaves of a tuft bow to the left and to the right, for each of its 16 positions. */
  private bows(model: string): readonly (readonly [left: number, right: number])[] {
    const known = this.tips.get(model);
    if (known) return known;
    const list = Array.from({ length: POSITIONS }, (): [number, number] => [0, 0]);
    for (const { geometry, matrix } of this.c.assets.parts(model)) {
      const position = geometry.getAttribute('position');
      for (let i = 0; i < position.count; i++) {
        const q = this.v.fromBufferAttribute(position, i).applyMatrix4(matrix);
        if (q.y < 0.2) continue;
        list.forEach((bow, k) => {
          const a = (k / POSITIONS) * Math.PI * 2;
          const x = q.x * Math.cos(a) + q.z * Math.sin(a);
          bow[0] = Math.max(bow[0], -x);
          bow[1] = Math.max(bow[1], x);
        });
      }
    }
    this.tips.set(model, list);
    return list;
  }

  /** High reeds on both sides, row behind row. */
  private walls(rng: Random): void {
    const { path, quality } = this.c;
    const tone = new THREE.Color();
    const end = path.length + 230;
    const thick = Math.max(0.55, Math.min(1.1, quality.density));
    const zoneAt = (s: number): string => this.zone(Math.min(Math.max(s, 0), path.length - 1));
    for (let row = 0; row < 6; row++) {
      const gap = (row < 2 ? 1.75 : 2.3) / thick;
      for (let s = -14; s < end; s += gap) {
        const zone = zoneAt(s);
        if (zone === 'exit' && row > 2 && rng.chance(0.4)) continue;
        for (const side of [-1, 1]) {
          const from = this.halfWidth(s) + 0.9 + row * 1.75;
          const model = rng.pick(TUFTS);
          const position = rng.int(0, POSITIONS - 1);
          // The leaves of the first rows bow as far as the way, and no farther.
          const bow = row < 2 ? (this.bows(model)[position]?.[side > 0 ? 0 : 1] ?? 0) : 0;
          const x = side * Math.max(from + rng.range(-0.5, 0.7) + 1.6 * Math.max(0, fbm(s * 0.05, side * 4, row, 2)), path.frame(s, this.frame).width + bow - 0.3);
          const tall = rng.range(0.84, 1.16) + row * 0.035 + (zone === 'pool' ? -0.12 : 0) + 0.12 * fbm(s * 0.04, side * 2, 3, 2);
          const p = this.afloat(s + rng.range(-0.7, 0.7), x);
          tone.setHSL(0.21 + rng.range(-0.05, 0.05), 0.3, 0.86 + rng.range(-0.12, 0.12));
          // Everybody bows a little towards the open water.
          const place = transform(p.x, p.y, p.z, (position / POSITIONS) * Math.PI * 2 - path.heading(Math.max(0, s)), [1, tall, 1], 0, 0);
          this.scatter.add(row < 2 ? model : `${model}_far`, Math.max(0, s), place, row < 2 ? { far: `${model}_far`, color: tone.clone() } : { color: tone.clone() });
        }
      }
    }
    // Low plants at the foot of the walls, so that the edge of the water is not a line.
    for (let s = 0; s < end; s += 5.5 / thick) {
      const side = rng.chance(0.5) ? 1 : -1;
      const x = side * (this.halfWidth(s) + rng.range(-0.9, 0.4));
      const p = this.afloat(s, x, -0.3);
      const model = rng.pick(['reeds_a', 'grass_b', 'reeds_a', 'fern_a']);
      const place = transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.7, 1.05));
      if (this.inTheWay(model, s, place) > 0.3) continue;
      this.scatter.add(model, Math.max(0, s), place);
    }
  }

  /** The quiet water where the tasks are: lilies, a few stones, a signpost that knows every way. */
  private pools(rng: Random): void {
    const { level, path, assets } = this.c;
    const tone = new THREE.Color();
    level.sections.forEach((section, i) => {
      const from = path.starts[i] as number;
      const calm = section.zone === 'pool' || section.zone === 'glow';
      const count = Math.round((section.length / (calm ? 9 : 34)) * Math.max(0.5, this.c.quality.density));
      for (let k = 0; k < count; k++) {
        const s = from + rng.range(0, section.length);
        const w = this.halfWidth(s);
        const x = (rng.chance(0.5) ? 1 : -1) * rng.range(calm ? 5 : w - 3, w - 0.5);
        const p = this.afloat(s, x, 0.05);
        tone.setHSL(0.25 + rng.range(-0.04, 0.05), 0.3, 0.95);
        const place = transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.7, 1.3));
        const pad = rng.pick(['lilypad_a', 'lilypad_b', 'lilypad_c']);
        if (this.inTheWay(pad, s, place) > 0.5) continue;
        this.scatter.add(pad, s, place, { color: tone.clone() });
        if (calm && rng.chance(0.4)) {
          const flower = transform(p.x + 0.9, p.y + 0.05, p.z, rng.range(0, 6), rng.range(1, 1.5));
          if (this.inTheWay('lotus_b', s, flower) > 0.4) continue;
          this.scatter.add('lotus_b', s, flower);
          this.glows.push({ position: p.clone().setY(p.y + 0.9), size: 2.4, color: new THREE.Color('#ffe0a0').multiplyScalar(0.22) });
        }
      }
      if (section.zone !== 'pool' && section.length > 300 && assets.has('signpost')) {
        // Arrows in all directions. They do not help.
        for (const [at, side] of [[section.length * 0.3, 1], [section.length * 0.72, -1]] as const) {
          const s = from + at;
          const p = this.afloat(s, side * (this.halfWidth(s) - 0.4), -0.2);
          const place = transform(p.x, p.y, p.z, -path.heading(s) + side * 0.6 + rng.range(-0.5, 0.5), 1.5);
          if (this.inTheWay('signpost', s, place) < 0.2) this.scatter.add('signpost', s, place);
        }
      }
    });
  }

  /** What one sees from above the reeds: a sea of reeds to the hills, and the old mill with its lit windows. */
  private above(rng: Random): void {
    const { level, path, assets, quality } = this.c;
    level.sections.forEach((section, i) => {
      if (section.zone !== 'exit') return;
      const from = path.starts[i] as number;
      const to = from + section.length + (i === level.sections.length - 1 ? 300 : 0);
      const count = Math.round((to - from) * 6.5 * quality.density);
      const tone = new THREE.Color();
      for (let k = 0; k < count; k++) {
        const s = from + rng.range(20, to - from);
        const x = (rng.chance(0.5) ? 1 : -1) * (this.halfWidth(s) + 11 + rng.next() ** 1.5 * 170);
        const p = this.spot(s, x, 0);
        tone.setHSL(0.21 + rng.range(-0.05, 0.06), 0.3, 0.84 + rng.range(-0.14, 0.12));
        const k2 = 1 + Math.abs(x) * 0.012;
        this.scatter.add(`${rng.pick(TUFTS)}_far`, Math.max(0, s), transform(p.x, Math.max(this.level(s), p.y), p.z, rng.range(0, 6.3), [k2 * 1.6, rng.range(0.85, 1.15), k2 * 1.6]), { color: tone.clone() });
      }
      if (!assets.has('mill')) return;
      const s = to - 178;
      const p = this.spot(s, -43, 0);
      const mill = this.model('mill');
      mill.position.set(p.x, this.level(s) + 1.5, p.z);
      mill.rotation.y = -path.heading(s) + Math.PI / 2 + 0.5;
      mill.scale.setScalar(2.4);
      mill.userData.s = s;
      this.group.add(mill);
      this.wheels.push(mill);
      // Its lamps hang on the side that one sees.
      for (const [ds, dx, y] of [[-20, 14, 9], [-15, 20, 20], [-20, 4, 27]] as const) this.lamp(this.afloat(s + ds, -43 + dx, y), '#ffb25a', 70, 1.7, 0.12, 12);
    });
  }
  private readonly wheels: THREE.Object3D[] = [];

  private lights(rng: Random): void {
    const { path } = this.c;
    const end = path.length + 160;
    const flies: { s: number; glow: Glow }[] = [];
    const count = Math.round(path.length * 0.24);
    for (let i = 0; i < count; i++) {
      const s = rng.range(0, end);
      const zone = this.zone(Math.min(s, path.length - 1));
      const cold = zone === 'wisps';
      if (cold && rng.chance(0.35)) continue;
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(6, this.halfWidth(s) + 7);
      const p = this.afloat(s, x, rng.range(1, 11));
      flies.push({ s, glow: { position: p, size: cold ? rng.range(0.9, 1.9) : rng.range(0.6, 1.15), color: new THREE.Color(cold ? '#5fc8ff' : rng.chance(0.75) ? '#e0ff6a' : '#ffd05a').multiplyScalar(cold ? 0.8 : 1), roam: cold ? 1.2 : 2.2, blink: cold ? 0.6 : 0.95 } });
    }
    this.sparkle(flies, 1, 120);
    const mist = Array.from({ length: Math.round(path.length / 17) }, () => {
      const s = rng.range(0, end);
      return { position: this.afloat(s, rng.range(-1, 1) * (this.halfWidth(s) + 5), rng.range(0.6, 4)), size: rng.range(9, 22) };
    });
    this.group.add(mistField(mist, '#d8d890', 0.26));
    // Lamps in the colour of each part: the moon does not come down here.
    for (let s = 40; s < end; s += 46) {
      const zone = this.zone(Math.min(s, path.length - 1));
      const side = Math.round(s / 46) % 2 ? 1 : -1;
      const color = zone === 'wisps' ? '#58b8ff' : zone === 'glow' ? '#ffd060' : '#e8f070';
      this.lamp(this.afloat(s, side * (this.halfWidth(s) + 1), rng.range(2.5, 6)), color, 24, zone === 'wisps' ? 0.9 : 0.6, 0.25, zone === 'wisps' ? 5 : 3.4);
    }
  }

  /** The curtain of reeds, and the closest relatives of Jiskra who fly beside the hero. */
  private relatives(): void {
    const { level, path, assets } = this.c;
    const rng = new Random('relatives');
    level.sections.forEach((section, i) => {
      const part = section.cues?.find(({ cue }) => cue === 'part');
      if (section.zone !== 'glow' || !part) return;
      const from = (path.starts[i] as number) + part.at + 50;
      const stalks: ConstructorParameters<typeof Curtain>[2] = [];
      for (let row = 0; row < 9; row++) {
        for (let x = -this.halfWidth(from) - 1; x <= this.halfWidth(from) + 1; x += 1.45) {
          const s = from + row * 2.6 + rng.range(-0.8, 0.8);
          const across = x + rng.range(-0.5, 0.5);
          const place = this.afloat(s, across);
          const f = path.frame(s, this.frame);
          stalks.push({ place, side: new THREE.Vector3(f.rx, 0, f.rz).normalize(), x: across || 0.01, row, turn: rng.range(0, 6.3), size: rng.range(1.15, 1.45) });
        }
      }
      const curtain = new Curtain(assets, from, stalks);
      this.curtains.push(curtain);
      this.group.add(curtain.group);
    });
    if (this.curtains.length === 0 || !assets.has('jiskra')) return;
    // Mum, dad, aunts and the little ones.
    for (const [x, y, ahead, size] of [[-4.6, 2.4, 13, 1.7], [4.8, 1.8, 15, 1.9], [-6.6, 0.2, 19, 1.4], [6.4, 3.4, 21, 1.3], [3.4, 4, 11, 0.8], [-3.2, 4.2, 12, 0.75], [-8, 3.6, 25, 1.2]] as const) {
      const root = assets.clone('jiskra');
      root.traverse((n) => {
        if (n instanceof THREE.Mesh) {
          const name = materialName(n.material as THREE.Material);
          n.material = surface(name === 'film' ? 'petal' : name, 'family');
          n.frustumCulled = false;
        }
      });
      root.scale.setScalar(size);
      root.visible = false;
      this.group.add(root);
      this.cousins.push({ root, phase: rng.range(0, 6), x, y, ahead, glow: null });
    }
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const water = this.surfaceAt(e.s);
    switch (e.look) {
      case 'wisp': {
        const o = wisp(this.kit, e.radius);
        holder.add(o);
        this.move(e, o, (_e, node, flight) => {
          const t = G.uTime.value;
          node.rotation.z = Math.sin(t * 2.1 + e.phase) * 0.16;
          // It looks at the hero, curious.
          node.rotation.y = THREE.MathUtils.clamp((flight.x - e.x) * 0.06, -0.5, 0.5);
        });
        return holder;
      }
      case 'spider': {
        const o = spider(this.kit, e.radius);
        holder.add(o);
        this.move(e, o, (_e, node) => {
          const t = G.uTime.value;
          const body = node.getObjectByName('body');
          if (body) body.rotation.set(Math.sin(t * 1.3 + e.phase) * 0.1, Math.sin(t * 0.9 + e.phase) * 0.35, Math.sin(t * 1.7 + e.phase) * 0.14);
        });
        return holder;
      }
      case 'dragonfly':
        holder.add(this.darter(e));
        return holder;
      case 'crystal':
        return null;
      default: {
        const high = Math.min(e.high, f.height + 3.5);
        holder.add(bundle(this.kit, e.radius, water - 1.2, high, e.id % 3));
        return holder;
      }
    }
  }

  override cue(name: string, flight: Flight): void {
    if (name !== 'part') return;
    for (const curtain of this.curtains) if (curtain.s > flight.s && curtain.s < flight.s + 140) curtain.open = 0;
    this.family.up = true;
    this.c.sound('light', { gain: 0.7, delay: 0.5 });
    this.c.sound('star', { gain: 0.8, delay: 1.1 });
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const zone = this.zone(s);
    for (const curtain of this.curtains) curtain.update(dt, s);
    if (zone !== 'glow') this.family.up = false;
    this.family.update(dt, flight, this.level(s));
    this.fly(dt, flight);
    for (const mill of this.wheels) {
      mill.visible = (mill.userData.s as number) - s < 720;
      const wheel = mill.getObjectByName('mill_wheel');
      if (wheel) wheel.rotation.x -= dt * 0.6;
    }
  }

  /** Jiskra's relatives fly ahead on both sides; they come from the reeds and go back there. */
  private fly(dt: number, flight: Flight): void {
    if (this.cousins.length === 0) return;
    this.met = THREE.MathUtils.damp(this.met, this.family.up ? 1 : 0, this.family.up ? 0.9 : 1.6, dt);
    const t = G.uTime.value;
    const show = this.met > 0.02 && !flight.challenge;
    for (const { root, phase, x, y, ahead } of this.cousins) {
      root.visible = show;
      if (!show) continue;
      const out = 1 - this.met;
      const s = flight.s + ahead + 2.5 * Math.sin(t * 0.7 + phase) + out * 30;
      const f = this.c.path.frame(s, this.frame);
      const [px, py] = [x * (1 + out * 2.4) + 0.8 * Math.sin(t * 1.3 + phase * 2), y + 0.7 * Math.sin(t * 1.9 + phase) - out * 6];
      root.position.set(f.px + f.rx * px + f.ux * py, f.py + f.ry * px + f.uy * py, f.pz + f.rz * px + f.uz * py);
      root.rotation.set(0, Math.atan2(-f.tx, -f.tz) + 0.9 * Math.sin(t * 0.6 + phase), 0.2 * Math.sin(t * 2.3 + phase));
      for (const [name, k] of [['jiskra_wing_l', 1], ['jiskra_wing_r', -1]] as const) {
        const wing = root.getObjectByName(name);
        if (wing) wing.rotation.z = Math.sin(t * 58 + phase) * 0.6 * k;
      }
    }
  }
  private met = 0;

  override dispose(): void {
    super.dispose();
    this.kit.dispose();
    for (const curtain of this.curtains) curtain.dispose();
  }
}

const moss = new THREE.Color('#5a7038');
const peat = new THREE.Color('#4a3c26');
const straw = new THREE.Color('#8a8a4c');
const soil = new THREE.Color();
function swampTint(x: number, y: number, z: number, _slope: number): THREE.Color {
  soil.copy(moss).lerp(straw, fbm(x * 0.05, 0, z * 0.05, 3) * 0.5 + 0.5);
  return soil.lerp(peat, smooth(0.6, -0.8, y));
}
