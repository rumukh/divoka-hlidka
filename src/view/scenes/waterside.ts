import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import type { Flight } from '../../game/flight';
import type { Entity, Spawn } from '../../game/types';
import { type Glow, glowField, Sparks } from '../effects';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, ribbon, type RibbonPart, type SceneryContext } from '../scenery';
import { dress, surface } from '../surface';
import { Water, type WaterLook } from '../water';
import { halo } from './pond-kit';

/**
 * What the flights of the pond have in common: water that follows the way, its banks, splashes when the
 * wings touch it, and obstacles that move by themselves.
 */

export interface WaterZone {
  /** Half width of the water. */
  width: number;
  mood: string;
  /** The way leaves the water here: up to the hills, down from the hills. */
  air?: boolean;
  /** Height of the way above the water, when it is not the usual one. */
  over?: number;
  /** No water to be seen: in a house, on dry land. */
  dry?: boolean;
  /** Firm ground below the way. */
  land?: boolean;
}

export interface WatersideOptions {
  zones: Readonly<Record<string, WaterZone>>;
  /** Stands in for zones that are not in the list. */
  usual: WaterZone;
  moods: Readonly<Record<string, Mood>>;
  water: WaterLook;
  /** Height of the way above the water. */
  over?: number;
  /** Distances from the way at which the columns of the ground lie. */
  columns?: readonly number[];
  /** Colour of the ground; y is the height above the water. */
  tint?(x: number, y: number, z: number, slope: number): THREE.Color;
  /** Stretch, view and detail of the copies of models. */
  sight?: readonly [size: number, view: number, detail: number];
}

/** Something that moves by itself. `run` is called for every picture while it is near. `alone`: it takes care of its whole pose. */
interface Mover {
  e: Entity;
  node: THREE.Object3D;
  alone: boolean;
  run(e: Entity, node: THREE.Object3D, flight: Flight, dt: number): void;
}

const COLUMNS = [-420, -330, -260, -205, -165, -132, -106, -86, -70, -57, -46, -37, -29, -22, -15, -8, 0, 8, 15, 22, 29, 37, 46, 57, 70, 86, 106, 132, 165, 205, 260, 330, 420];
const STEP = 10;
/** Never less room than this between the way and the water. */
const CLEAR = 4.9;
/** The water lies at least so far below the way where there is firm ground. */
const DRY = 13;
/** Halos and fireflies are seen from so far. */
const SPARKLE = 330;

export abstract class Waterside extends LevelScenery {
  protected readonly water: Water;
  protected readonly banks: RibbonPart[];
  protected readonly drops = new Sparks(1100);
  private readonly widths: number[] = [];
  private readonly levels: number[] = [];
  private readonly lands: number[] = [];
  private readonly movers: Mover[] = [];
  private touches = 0;
  /** Seconds until the wings may splash again (sound). */
  private wet = 0;

  constructor(
    context: SceneryContext,
    protected readonly o: WatersideOptions,
  ) {
    super(context, ...(o.sight ?? [60, 430, 105]));
    const { path, quality } = context;
    this.measure();
    const columns = o.columns ?? COLUMNS;
    const height = (s: number, x: number): number => this.ground(s, x);
    const tint = o.tint ?? bankTint;
    this.banks = ribbon(path, { from: -60, to: path.length + 320, step: 9, columns, height, tint: (x, y, z, slope, s) => tint(x, y - this.level(s), z, slope) });
    for (const part of this.banks) this.group.add(part.mesh);
    const [sheet] = ribbon(path, {
      from: -60,
      to: path.length + 320,
      step: 14,
      columns,
      height: (s) => this.level(s),
      chunk: 1e6,
      extra: { name: 'aDepth', value: (s, x) => Math.max(0, this.level(s) - height(s, x)) },
    });
    this.water = new Water((sheet as RibbonPart).mesh.geometry, this.level(0), o.water, quality.mirror);
    this.group.add(this.water.mesh, this.drops.mesh);
  }

  protected look(zone: string): WaterZone {
    return this.o.zones[zone] ?? this.o.usual;
  }

  /** Width and height of the water along the way, both without steps. */
  private measure(): void {
    const { path } = this.c;
    const over = this.o.over ?? 5.6;
    const count = Math.ceil((path.length + 400) / STEP) + 1;
    const highest: number[] = [];
    let before = NaN;
    for (let i = 0; i < count; i++) {
      const s = Math.min(i * STEP, path.length - 1);
      const zone = this.look(this.zone(s));
      const y = path.frame(s, this.frame).py;
      this.widths.push(zone.width);
      this.lands.push(zone.land ? 1 : 0);
      highest.push(y - CLEAR);
      if (!zone.air) before = y - (zone.over ?? over);
      // Firm ground is never below the water, whatever part of a flight came before it.
      this.levels.push(zone.land ? Math.min(Number.isNaN(before) ? Infinity : before, y - DRY) : before);
    }
    // Before the first water: as high as that.
    const first = this.levels.find((v) => !Number.isNaN(v)) ?? (highest[0] as number) - over;
    this.levels.forEach((v, i) => (this.levels[i] = Math.min(Number.isNaN(v) ? first : v, highest[i] as number)));
    for (const list of [this.widths, this.levels, this.lands]) {
      for (let pass = 0; pass < 2; pass++) {
        const copy = [...list];
        for (let i = 0; i < copy.length; i++) {
          let sum = 0;
          for (let k = -4; k <= 4; k++) sum += copy[Math.min(copy.length - 1, Math.max(0, i + k))] as number;
          list[i] = sum / 9;
        }
      }
    }
    this.levels.forEach((v, i) => (this.levels[i] = Math.min(v, highest[i] as number)));
  }

  private read(list: readonly number[], s: number): number {
    const i = Math.min(list.length - 1.001, Math.max(0, s / STEP));
    const k = Math.floor(i);
    return (list[k] as number) + ((list[k + 1] as number) - (list[k] as number)) * (i - k);
  }

  protected halfWidth(s: number): number {
    return this.read(this.widths, s);
  }

  /** 1 on firm ground, 0 on the water, softly from one to the other. */
  protected landAt(s: number): number {
    return this.read(this.lands, s);
  }

  /** World height of the water at a place of the way. */
  protected level(s: number): number {
    return this.read(this.levels, s);
  }

  /** Height of the water in path space. */
  protected surfaceAt(s: number): number {
    return this.level(s) - this.c.path.frame(s, this.frame).py;
  }

  /** Height of the ground: a hollow filled with water, banks, meadows and wooded hills. */
  protected ground(s: number, x: number): number {
    const w = this.halfWidth(s) * (1 + 0.35 * fbm(s * 0.013, x > 0 ? 4 : 9, 0, 3));
    const d = Math.abs(x) - w;
    const f = this.c.path.frame(s, this.frame);
    const u = f.px * 0.02 + x * 0.011;
    const v = f.pz * 0.02;
    let h = -7 + 9.5 * smooth(-16, 12, d);
    h += smooth(6, 60, d) * (3 + 6 * fbm(u, 0, v, 3));
    h += smooth(60, 330, d) * (46 + 40 * fbm(u * 0.5, 3, v * 0.5, 3));
    return this.level(s) + h + 0.5 * fbm(u * 6, 1, v * 6, 2);
  }

  /** World place on the ground beside the way; `s` may lie behind its end. */
  protected spot(s: number, x: number, sink = 0.3): THREE.Vector3 {
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    const [px, pz, rx, rz] = [f.px, f.pz, f.rx / l, f.rz / l];
    return new THREE.Vector3(px + rx * x, this.ground(s, x) - sink, pz + rz * x);
  }

  /** World place on the water beside the way. */
  protected afloat(s: number, x: number, lift = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    return out.set(f.px + (f.rx / l) * x, this.level(s) + lift, f.pz + (f.rz / l) * x);
  }

  /** All obstacles of the script with a certain look, with their places along the way. */
  protected scripted(look: string): { s: number; spawn: Extract<Spawn, { look: string }>; zone: string }[] {
    return this.c.level.sections.flatMap((section, i) =>
      (section.spawn ?? []).flatMap((spawn) => ('look' in spawn && spawn.look === look ? [{ s: (this.c.path.starts[i] as number) + spawn.at, spawn, zone: section.zone }] : [])),
    );
  }

  // ---------------------------------------------------------------------------- moving things

  protected move(e: Entity, node: THREE.Object3D, run: Mover['run'], alone = false): void {
    this.movers.push({ e, node, run, alone });
  }

  /** Lets an animal that crosses the way in an arc look where it leaps. `long`: how far its body stretches. */
  protected leaper(e: Entity, node: THREE.Object3D, long = 1.12): void {
    const base = node.scale.clone();
    const { cross } = e;
    if (!cross) return;
    const side = Math.sign(cross.x - e.baseX) || 1;
    node.rotation.set(0, (side * Math.PI) / 2, 0, 'YXZ');
    let state = 0;
    this.move(e, node, (_e, body, flight) => {
      const ahead = e.s - flight.s;
      const t = e.began < 0 ? 0 : (flight.now - e.began) / cross.time;
      if (t <= 0) {
        // It ducks before it leaps.
        const duck = smooth(cross.ahead + 16, cross.ahead + 1, ahead);
        body.scale.set(base.x * (1 + 0.08 * duck), base.y * (1 - 0.2 * duck), base.z * (1 + 0.06 * duck));
        body.rotation.x = -0.16 * duck;
        if (state === 0 && duck > 0.9) state = 1;
        return;
      }
      if (state < 2) {
        state = 2;
        this.splash(this.at(e.s, e.baseX, e.baseY - e.radius), 0.55);
      }
      if (t < 1) {
        // Steepness of the arc.
        const rise = (Math.cos(t * Math.PI) * Math.PI * cross.high + (cross.y - e.baseY)) / Math.abs(cross.x - e.baseX);
        body.rotation.x = -Math.atan(rise) * 0.8;
        const air = Math.sin(t * Math.PI);
        body.scale.set(base.x * (1 - 0.06 * air), base.y * (1 - 0.06 * air), base.z * (1 + (long - 1) * air));
      } else {
        body.rotation.x = 0;
        body.scale.copy(base);
        if (state === 2) {
          state = 3;
          this.splash(this.at(e.s, cross.x, cross.y - e.radius), 0.75);
          this.c.sound('splash_s', { gain: 0.45, rate: 0.8 + Math.random() * 0.3, pan: Math.max(-0.8, Math.min(0.8, cross.x / 14)) });
        }
      }
    }, true);
  }

  /** A dragonfly: it hovers and darts to and fro, or it hurries across the way. */
  protected darter(e: Entity): THREE.Object3D {
    const group = new THREE.Group();
    const body = this.model('dragonfly', 'bright');
    for (const [name, glow] of [['skin', 0.35], ['petal', 0.5]] as const) (surface(name, 'bright').uniforms.uFinishA as THREE.IUniform<THREE.Vector4>).value.w = glow;
    body.scale.setScalar(e.radius * 1.4);
    body.position.y = -0.3 * e.radius;
    group.add(body, halo('#7fe8e0', e.radius * 2.1));
    let last = e.baseX;
    let yaw = 0;
    this.move(e, body, (_e, node, _flight, dt) => {
      const speed = (e.x - last) / Math.max(dt, 1e-3);
      last = e.x;
      const want = THREE.MathUtils.clamp(speed * 0.11, -1.25, 1.25);
      yaw = THREE.MathUtils.damp(yaw, want, 5, dt);
      node.rotation.set(0.3, yaw, -yaw * 0.3, 'YXZ');
      flutter(node, G.uTime.value, e.phase);
    }, true);
    return group;
  }

  // ---------------------------------------------------------------------------------- water

  protected splash(at: THREE.Vector3, size: number): void {
    const now = G.uTime.value;
    this.drops.burst({ position: at, count: Math.round(70 * size), velocity: new THREE.Vector3(0, 11 * size, 0), colors: ['#ffffff', '#a8d4ff', '#d8f4ff'], spread: 9 * size, size: 0.32 * size, life: 1.3, gravity: 17, radius: 3 * size, power: 0.9 }, now);
    this.drops.burst({ position: at, count: Math.round(34 * size), velocity: new THREE.Vector3(0, 6 * size, 0), colors: ['#8fc4ff', '#ffffff'], spread: 6 * size, size: 1.2 * size, life: 0.9, gravity: 9, radius: 4 * size, power: 0.25 }, now);
    const rings = size > 1 ? 3 : 1;
    for (let i = 0; i < rings; i++) this.water.ripple(at.x + (Math.random() - 0.5) * 5 * (rings - 1), at.z + (Math.random() - 0.5) * 5 * (rings - 1), 1.6 * size, now + i * 0.18);
  }

  /** The wings touch the water. */
  private skim(dt: number, flight: Flight): void {
    const { s } = flight;
    const f = this.c.path.frame(s, this.frame);
    const level = this.level(s);
    const height = f.py + flight.y * f.uy - level;
    this.touches -= dt * (flight.speed / 20);
    this.wet = Math.max(0, this.wet - dt);
    if (height > 2.2 || this.touches > 0) return;
    this.touches = 0.13;
    if (this.wet === 0) {
      this.wet = 0.7;
      this.c.sound('splash_s', { gain: 0.22, rate: 0.9 + Math.random() * 0.3 });
    }
    const x = f.px + f.rx * flight.x;
    const z = f.pz + f.rz * flight.x;
    this.water.ripple(x, z, 0.9, G.uTime.value);
    this.drops.burst({ position: this.v.set(x, level + 0.1, z), count: 5, velocity: UPWARDS, colors: ['#ffffff', '#bfe0ff'], spread: 2.6, size: 0.2, life: 0.6, gravity: 11, power: 0.9 }, G.uTime.value);
  }

  /** The mood of a place; a flight may choose another one for a while. */
  protected moodAt(s: number): string {
    return this.look(this.zone(s)).mood;
  }

  /** How quickly one mood follows another. */
  protected moodPace = 0.8;

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    blendMood(this.o.moods[this.moodAt(s + 15)] as Mood, 1 - Math.exp(-dt * this.moodPace), this.c.post);
    for (const part of this.banks) part.mesh.visible = part.end > s - 60 && part.start < s + 640;
    // The mirror lies where the hero is; the mist lies on the water.
    const level = this.level(s + 20);
    (this.water as { level: number }).level = level;
    G.uHaze.value.z = level;
    this.water.mesh.visible = this.wetFrom(s);
    if (!this.look(this.zone(s)).dry) this.skim(dt, flight);
    for (let i = this.movers.length - 1; i >= 0; i--) {
      const { e, node, run, alone } = this.movers[i] as Mover;
      const ahead = e.s - s;
      if (ahead < -30) this.movers.splice(i, 1);
      if (ahead < -20 || ahead > 175 || !e.alive) continue;
      // Rolling and swaying is meant for things. Animals know by themselves how to hold their bodies.
      if (alone) node.parent?.parent?.rotation.set(0, 0, 0);
      run(e, node, flight, dt);
    }
    for (const field of this.fields) field.mesh.visible = field.to > s - 40 && field.from < s + SPARKLE;
  }

  /** Is there water in sight? */
  private wetFrom(s: number): boolean {
    for (let ahead = -30; ahead <= 270; ahead += 50) if (!this.look(this.zone(Math.min(Math.max(0, s + ahead), this.c.path.length - 1))).dry) return true;
    return false;
  }

  /** Halos and fireflies in stretches of the way: only what is near is drawn. */
  private readonly fields: { mesh: THREE.Mesh; from: number; to: number }[] = [];

  protected sparkle(glows: readonly { s: number; glow: Glow }[], sharp = 0, long = 150): void {
    const lists = new Map<number, Glow[]>();
    for (const { s, glow } of glows) {
      const k = Math.floor(s / long);
      const list = lists.get(k) ?? [];
      list.push(glow);
      lists.set(k, list);
    }
    for (const [k, list] of lists) {
      const mesh = glowField(list, sharp);
      this.fields.push({ mesh, from: k * long, to: (k + 1) * long });
      this.group.add(mesh);
    }
  }

  protected override finish(): void {
    const { path } = this.c;
    this.sparkle(this.glows.map((glow) => ({ s: path.nearest(glow.position.x, glow.position.z, 24).s, glow })));
    this.glows.length = 0;
    super.finish();
  }

  /** For jets: they come out of the water. */
  floorAt(s: number): number {
    return this.surfaceAt(s) - 0.3;
  }

  /** Sets the light of the first place at once. */
  protected begin(): void {
    blendMood(this.o.moods[this.moodAt(0)] as Mood, 1, this.c.post);
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.water.mesh.visible) this.reflect(() => this.water.mirror(renderer, scene, camera));
  }

  override dispose(): void {
    super.dispose();
    this.water.dispose();
  }
}
const UPWARDS = new THREE.Vector3(0, 3.4, 0);

/** The two pairs of wings of a dragonfly beat one after the other. */
export function flutter(root: THREE.Object3D, t: number, phase: number): void {
  const a = root.getObjectByName('dragonfly_wings_a');
  const b = root.getObjectByName('dragonfly_wings_b');
  if (a) a.rotation.z = Math.sin(t * 60 + phase) * 0.35;
  if (b) b.rotation.z = Math.sin(t * 60 + phase + 1.6) * 0.35;
}

const meadow = new THREE.Color('#4c8a50');
const lush = new THREE.Color('#6fa04a');
const mud = new THREE.Color('#5c5244');
const shore = new THREE.Color('#8a7c62');
const out = new THREE.Color();
export function bankTint(x: number, y: number, z: number, slope: number): THREE.Color {
  out.copy(meadow).lerp(lush, fbm(x * 0.03, 0, z * 0.03, 3) * 0.5 + 0.5);
  out.lerp(shore, smooth(1.4, 0.2, y));
  out.lerp(mud, smooth(0.1, -1.5, y));
  out.lerp(mud, smooth(0.25, 0.5, slope) * 0.5);
  return out;
}

// ------------------------------------------------------------------------------ the old catfish

/** Old Whiskers. `bends`: the swaying of his body, one uniform for each of its materials. */
export class Catfish {
  readonly root = new THREE.Group();
  private readonly jaw: THREE.Object3D | undefined;
  private readonly bends = new Set<THREE.IUniform<THREE.Vector4>>();

  constructor(context: SceneryContext) {
    const { assets } = context;
    if (assets.has('catfish')) this.root.add(dress(assets.clone('catfish'), 'bend'));
    this.root.children[0]?.position.set(0, 0, 0);
    // The jaw hangs on the head, which does not sway: it stays stiff, only a little lower.
    this.jaw = this.root.getObjectByName('catfish_jaw');
    if (this.jaw) this.jaw.position.y = 1.45;
    this.jaw?.traverse((n) => {
      if (n instanceof THREE.Mesh) n.material = surface((n.material as THREE.ShaderMaterial).name);
    });
    this.root.traverse((n) => {
      const bend = n instanceof THREE.Mesh ? (n.material as THREE.ShaderMaterial).uniforms.uBendWave : undefined;
      if (bend) this.bends.add(bend as THREE.IUniform<THREE.Vector4>);
    });
    this.root.visible = false;
    this.root.scale.setScalar(1.15);
  }

  get ready(): boolean {
    return this.root.children.length > 0;
  }

  /** `power`: how far the body sways; `open`: the mouth. */
  swim(t: number, pace: number, power: number, open: number, arch = -0.35): void {
    for (const bend of this.bends) bend.value.set(0.22, t * pace, power, arch);
    if (this.jaw) this.jaw.rotation.x = open;
  }
}
