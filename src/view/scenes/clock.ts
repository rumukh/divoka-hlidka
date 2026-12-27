import * as THREE from 'three';

import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { mistField } from '../air';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import { Hero, type HeroPose, IDLE_POSE } from '../hero';
import { place } from '../place';
import { blendMood, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import type { SkyLook } from '../sky';
import { dress, type Lamp, surface } from '../surface';
import type { WallStyle } from '../walls';
import { BRASS, brassLamp, bulkhead, chain, comb, COPPER, DIAL, dialRing, drumRing, hammer, leaf, medal, pendulum, pillarWeight, pipes, pointer, towerFront, walkway, weight, Wheels, worksFrame } from './clock-kit';
import { type Face, faces } from './room';
import type { Quarter } from './street';
import { HallScenery, type Run } from './street-halls';
import { type Bench, block, build, forge, IRON, plumes, STONE, WOOD } from './town-kit';
import { gallery, type GalleryShape, type Site } from './town-rooms';
import { timber, yoke } from './town-things';

/** Flight 11: inside the clock of the tower. Its halls are larger than the tower itself, as in a dream. */

const night = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4a4fa8', ambientBottom: '#3a2438', moon: '#b8c2ff', moonPower: 1.2, hazeLow: '#4a3f8c', hazeHigh: '#151644', hazeMoon: '#6f74c8',
  haze: 0.0024, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.14, ...over,
});
/** Brass in warm light, with teal in the shadows. */
const hall = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#467684', ambientBottom: '#84522e', moon: '#ffd6a0', moonPower: 1.05, hazeLow: '#2a4a54', hazeHigh: '#16282e', hazeMoon: '#5a5a44',
  haze: 0.0046, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.2, ...over,
});

/** The dials are so high above the streets. */
const HIGH = 84;
const inner = (mood: Mood): Quarter => ({ below: HIGH, plan: 'none', line: 0, lamps: 0, still: true, mood });
const outer = (mood: Mood): Quarter => ({ below: HIGH, plan: 'roofs', line: 0, lamps: 46, still: true, mood });
const QUARTERS: Readonly<Record<string, Quarter>> = {
  tower: outer(night()),
  works: inner(hall()),
  shaft: inner(hall({ ambientTop: '#3c5a84', ambientBottom: '#4a3a44', moon: '#c0d0ff', moonPower: 0.8, hazeLow: '#24406a', hazeHigh: '#121c3c', haze: 0.0052 })),
  dials: inner(hall({ ambientTop: '#4a6474', ambientBottom: '#8a5a2c', hazeLow: '#5a5240', hazeHigh: '#222a30', haze: 0.004, exposure: 1.24 })),
  hammers: inner(hall({ ambientTop: '#4a4a6c', ambientBottom: '#84401f', moon: '#ffc490', hazeLow: '#4a2c34', hazeHigh: '#1e1628', haze: 0.0048 })),
  drum: inner(hall({ ambientTop: '#7a5a34', ambientBottom: '#7a5228', moon: '#ffe0a8', moonPower: 1.05, hazeLow: '#4a3a24', hazeHigh: '#241c14', haze: 0.0042, exposure: 1.18 })),
  belfry: outer(night({ ambientTop: '#565aa8', ambientBottom: '#5a3a2e', exposure: 1.2 })),
  night: outer(night({ ambientTop: '#565cb8', moonPower: 1.35, haze: 0.002 })),
};
const INNER: ReadonlySet<string> = new Set(['works', 'shaft', 'dials', 'hammers', 'drum', 'belfry']);

const SKY: SkyLook = { zenith: '#080a2a', middle: '#2a2468', horizon: '#6a4a94', milky: '#b48cff', auroraA: '#7a6bff', auroraB: '#ff6bc4', aurora: 0.12, stars: 1, clouds: 0.55, moonSize: 0.11 };

/** The tower stands so far before the end of the zone in front of the halls; behind the last dial so much is left. */
const FRONT = 98;
const REST = 27;
const WORKS = { half: 20, floor: -11, top: 17 };
const SHAFT = { half: 17.5, floor: -30, top: 32 };
const DIALS = { half: 21, floor: -10.5, top: 17.5 };
const HAMMERS = { half: 18, floor: -10.8, top: 15 };
const DRUM = 17;
const BELFRY: GalleryShape = { half: 17, floor: -11.4, arch: 9.4, eaves: 12, ridge: 24, bay: 15, fronts: false };
/** Beats of the clock in a second. */
const BEAT = 2;

export class ClockScenery extends HallScenery {
  private readonly wheels: Wheels;
  private readonly rings: { from: number; to: number; meshes: THREE.InstancedMesh[]; places: { s: number; kind: number; turn: number }[] }[] = [];
  private readonly medals: { s: number; at: THREE.Vector3; lamp: Lamp; on: number }[] = [];
  private glass: THREE.InstancedMesh | null = null;
  private readonly great: { node: THREE.Object3D; clapper: THREE.Object3D | null; s: number }[] = [];
  private readonly gates: { s: number; group: THREE.Group; leaves: THREE.InstancedMesh[]; open: number; opening: boolean }[] = [];
  private readonly hands: { hour: THREE.Object3D; minute: THREE.Object3D; s: number }[] = [];
  private readonly clappers = new Map<number, { node: THREE.Object3D; e: Entity }>();
  protected override readonly airy: ReadonlySet<string> = new Set(['belfry']);
  private struck = 0;
  private pealing = 0;
  /** Rezek, who passes by in the open night. */
  private visitor: { hero: Hero; age: number; from: number } | null = null;
  private readonly pose: HeroPose = { ...IDLE_POSE };

  protected quarters(): Readonly<Record<string, Quarter>> {
    return QUARTERS;
  }

  constructor(context: SceneryContext) {
    super(context, 'clock');
    const { assets, path, quality, shadow } = context;
    this.settle();
    this.wheels = new Wheels(assets);
    this.findRuns(INNER, { zone: 'tower', share: FRONT }, REST);
    for (const run of this.runs) {
      this.entrance(run);
      run.halls.forEach((part, i) => {
        const { zone, from, to } = part;
        if (zone === 'works') this.works(from, to);
        else if (zone === 'shaft') this.shaft(from, to);
        else if (zone === 'dials') this.dialRow(from, to);
        else if (zone === 'hammers') this.smithy(from, to);
        else if (zone === 'drum') this.drum(from, to);
        else this.belfry(from, to);
        const next = run.halls[i + 1];
        if (next) this.passage(to, zone, next.zone);
      });
      this.exit(run);
    }
    this.wheels.build((mesh) => {
      if (quality.shadows) shadow.casters.add(mesh);
    });
    this.group.add(this.wheels.group);
    this.medallions();
    this.landmarks();
    if (context.level.sections.some((q) => q.cues?.some((c) => c.cue === 'rezek'))) {
      const hero = new Hero(assets.scene('hero'), { bat: 'rezek', look: { fur: 'rezek', wings: 'rezek', hat: null, neck: null, trail: 'dust' }, shells: 8, density: 36 });
      hero.root.visible = false;
      this.group.add(hero.root);
      this.visitor = { hero, age: 0, from: -1 };
    }
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(SKY);
    this.moonAt(Math.min(300, path.length), 17, 26);
    blendMood(this.moodAt(0), 1, context.post);
  }

  /** From so high up the town is seen as far as the hills. */
  protected override get lead(): number {
    return 380;
  }

  /** Lights in the lanes far below, and the castle on its mountain in front of the end. */
  private landmarks(): void {
    const { path } = this.c;
    const { rng } = this;
    const lights: Glow[] = [];
    for (const stretch of this.stretches) {
      const { quarter, to } = stretch;
      if (quarter.plan !== 'roofs') continue;
      const from = this.origin(stretch);
      for (let s = from; s < to + 200; s += 13) {
        for (let k = -3; k <= 3; k++) {
          if (!rng.chance(0.62)) continue;
          const x = 17.5 + 9 * Math.sin(s * 0.011 + 1) + k * 35;
          const p = this.at(s, x, 0);
          const y = this.ground(s, x);
          const tone = rng.pick(['#ffb35a', '#ffb35a', '#ff8a4a', '#ffd48a']);
          lights.push({ position: p.clone().setY(y + 6), size: rng.range(2.2, 3.4), color: new THREE.Color(tone).multiplyScalar(1.5) });
          this.halo(p.setY(y + 2), rng.range(12, 19), tone, 0.62);
        }
      }
      // A church stands out here and there.
      for (let s = from + 120; s < to + 60; s += 330) this.beside('church', s, rng.pick([-1, 1]) * 62, { turn: rng.range(-1, 1), scale: 1.15 });
    }
    lights.sort((a, b) => a.position.z - b.position.z);
    for (let i = 0; i < lights.length; i += 60) this.piece(glowField(lights.slice(i, i + 60), 1));
    const end = path.length;
    const f = path.frame(end, this.frame);
    const l = Math.hypot(f.tx, f.tz) || 1;
    const p = new THREE.Vector3(f.px + (f.tx / l) * CASTLE.s + f.rx * CASTLE.x, this.floor(end) + CASTLE.high - 5, f.pz + (f.tz / l) * CASTLE.s + f.rz * CASTLE.x);
    this.scatter.add('castle', end - 1, transform(p.x, p.y, p.z, -path.heading(end) - 0.2, 1.7));
    for (let i = 0; i < 18; i++) this.halo(new THREE.Vector3(p.x + rng.range(-60, 60), p.y + rng.range(20, 90), p.z + rng.range(-20, 50)), rng.range(7, 13), '#ffb25a', 0.32);
    const mist = Array.from({ length: 34 }, () => ({ position: new THREE.Vector3(p.x + rng.range(-150, 150), p.y + rng.range(-26, 12), p.z).add(new THREE.Vector3(-f.tx, 0, -f.tz).multiplyScalar(rng.range(20, 120))), size: rng.range(26, 52) }));
    this.group.add(mistField(mist, '#a49ae8', 0.4));
  }

  protected override relief(s: number, x: number): number {
    const away = s - this.c.path.length - CASTLE.s;
    if (away < -300) return 0;
    const d = Math.hypot(away, (x - CASTLE.x) * 0.9);
    return CASTLE.high * THREE.MathUtils.smoothstep(190 - d, 0, 118);
  }

  // ------------------------------------------------------------------------------ helpers

  private wheel(model: 'gear_a' | 'gear_b' | 'gear_c', s: number, x: number, y: number, turn: number, scale: number, speed: number): void {
    const p = this.at(s, x, y);
    this.wheels.add(model, s, transform(p.x, p.y, p.z, -this.c.path.heading(s) + turn, scale), speed, this.rng.range(0, 6));
  }

  private brass(s: number, x: number, y: number, power = 1.5, color = '#ffb25a', radius = 27): void {
    const side = Math.sign(x);
    this.put(brassLamp(this.c.assets), s, x, y, (-side * Math.PI) / 2, 1.25);
    this.lamp(this.at(s, x - side * 1.6, y), color, radius, power, 0.1, 5);
  }

  // --------------------------------------------------------------------- in and out again

  /** The front of the tower. Its dial is a ring: the way leads through the middle. */
  private entrance(run: Run): void {
    const { path, shadow, quality } = this.c;
    const s = run.from;
    const p = this.at(s, 0, 0);
    const group = new THREE.Group();
    group.position.copy(p);
    group.rotation.y = -path.heading(s);
    const foot = this.ground(s, 0) - p.y - 1;
    const front = dress(build((bench) => towerFront(bench, foot)));
    const dial = dress(build((bench) => dialRing(bench, DIAL.hole, DIAL.edge)));
    dial.position.z = 0.4;
    group.add(front, dial);
    const minute = dress(build((bench) => pointer(bench, DIAL.hole - 0.2, DIAL.edge - 0.8, 1.05, 0.9)));
    const hour = dress(build((bench) => pointer(bench, DIAL.hole - 0.2, DIAL.edge - 4.2, 1.5, 0.6)));
    group.add(hour, minute);
    this.hands.push({ hour, minute, s });
    this.stand(group, s, 8, 620);
    if (quality.shadows) shadow.add(front);
    // The dial shines far into the night.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      this.lamp(this.at(s - 5, Math.cos(a) * 17, Math.sin(a) * 17), '#ffcf7a', 34, 1.1, 0, 0);
    }
    this.halo(this.at(s - 2, 0, 0), 46, '#ffc46a', 0.7);
    for (const x of [-24, 24]) this.halo(this.at(s - 2, x, -46), 12, '#ff9d4a', 0.3);
  }

  /** The last dial, seen from behind. Its middle opens like a flower. */
  private exit(run: Run): void {
    const { path } = this.c;
    const s = run.to;
    const group = new THREE.Group();
    group.position.copy(this.at(s, 0, 0));
    group.rotation.y = -path.heading(s);
    group.add(dress(build((bench) => bulkhead(bench, DIAL.edge + 0.4, DIAL.edge + 0.4, { side: 34, up: 34, down: 36 }, true))));
    const dial = dress(build((bench) => dialRing(bench, DIAL.hole, DIAL.edge, true, 0.44)));
    dial.position.z = 0.2;
    group.add(dial);
    const minute = dress(build((bench) => pointer(bench, DIAL.hole - 0.2, DIAL.edge - 0.8, 1.05, 0.7)));
    const hour = dress(build((bench) => pointer(bench, DIAL.hole - 0.2, DIAL.edge - 4.2, 1.5, 0.5)));
    group.add(hour, minute);
    this.hands.push({ hour, minute, s });
    const leaves: THREE.InstancedMesh[] = [];
    dress(build(leaf)).traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const mesh = new THREE.InstancedMesh(node.geometry as THREE.BufferGeometry, node.material as THREE.Material, 12);
      mesh.frustumCulled = false;
      mesh.userData.own = true;
      group.add(mesh);
      leaves.push(mesh);
    });
    this.stand(group, s, 3);
    const gate = { s, group, leaves, open: 0, opening: false };
    this.gates.push(gate);
    this.fold(gate);
    for (const [x, y] of [[-15, 4], [15, 4], [0, 14], [0, -8]] as const) this.lamp(this.at(s - 6, x, y), '#ffd488', 36, 1.2, 0, 0);
  }

  private fold({ leaves, open }: { leaves: THREE.InstancedMesh[]; open: number }): void {
    for (let i = 0; i < 12; i++) {
      const wait = (i % 4) * 0.06;
      const k = THREE.MathUtils.smootherstep(open, wait, wait + 0.8);
      turned.makeRotationZ(((i + 0.5) / 12) * Math.PI * 2);
      moved.makeTranslation(0, DIAL.hole, 0.3);
      turned.multiply(moved).multiply(folded.makeRotationX(k * 1.92));
      for (const mesh of leaves) mesh.setMatrixAt(i, turned);
    }
    for (const mesh of leaves) mesh.instanceMatrix.needsUpdate = true;
  }

  /** A wall with an opening between two halls. */
  private passage(s: number, before: string, after: string): void {
    const { path } = this.c;
    const f = path.frame(s, this.frame);
    const round = before === 'drum' || after === 'drum';
    const open = before === 'belfry' || after === 'belfry';
    const [wide, tall] = round ? [15, 15] : [f.width + 3.4, f.height + 3];
    const group = dress(build((bench) => bulkhead(bench, wide, tall, open ? { side: 21, up: 25, down: 16 } : { side: 24, up: 36, down: 34 }, round, before === 'shaft')));
    group.position.copy(this.at(s, 0, 0));
    group.rotation.y = -path.heading(s);
    this.stand(group, s, 4);
    if (before === 'drum' || before === 'belfry') return;
    for (const x of [-1, 1]) {
      this.put(brassLamp(this.c.assets), s - 0.8, x * (wide + 2.3), 3, 0, 1.25);
      this.lamp(this.at(s - 3, x * (wide + 2), 3), '#ffb25a', 30, 1.7, 0.1, 5);
    }
  }

  // ------------------------------------------------------------------------------- halls

  /** The hall of the wheels. */
  private works(from: number, to: number): void {
    const { rng } = this;
    const { assets, path } = this.c;
    const { half, floor, top } = WORKS;
    const low = top - 3.6;
    const planks = (n: number): number => 0.78 + ((n * 7) % 5) * 0.07;
    const plates = 8;
    this.room(
      [
        ...faces([[-half * 0.5, top], [half * 0.5, top], [half, low]], { stuff: 'wood', tone: '#6d4a3c', shade: [0.7, 0.95], piece: planks }),
        { a: [half, low], b: [half, -3.2], stuff: 'wood', tone: '#8a5d48', shade: [0.95, 0.9], piece: planks },
        { a: [half, -3.2], b: [half, floor], stuff: 'wood', tone: '#5f4240', shade: [1, 0.7], piece: planks },
        ...Array.from({ length: plates }, (_, i): Face => ({ a: [half - (2 * half * i) / plates, floor], b: [half - (2 * half * (i + 1)) / plates, floor], stuff: 'metal', tone: '#8a6a3e', piece: (n) => ((n + i) % 2 ? 0.72 : 1) })),
        { a: [-half, floor], b: [-half, -3.2], stuff: 'wood', tone: '#5f4240', shade: [0.7, 1], piece: planks },
        { a: [-half, -3.2], b: [-half, low], stuff: 'wood', tone: '#8a5d48', shade: [0.9, 0.95], piece: planks },
        { a: [-half, low], b: [-half * 0.5, top], stuff: 'wood', tone: '#6d4a3c', shade: [0.95, 0.7], piece: planks },
      ],
      from,
      to,
    );
    const frame = worksFrame(assets, half, floor, top);
    for (let s = from + 7; s < to - 3; s += 16) this.put(frame, s, 0, 0);
    this.strips.push(...pipes(path, from, to, [
      { x: half - 0.9, y: -3.2, r: 0.42, tone: COPPER[0] as THREE.Color },
      { x: half - 0.8, y: -4.5, r: 0.26, tone: BRASS[0] as THREE.Color, joints: 17 },
      { x: -half + 0.9, y: -3.4, r: 0.5, tone: COPPER[1] as THREE.Color, joints: 14 },
      { x: -half + 1.1, y: 9.4, r: 0.34, tone: BRASS[2] as THREE.Color },
      { x: 4.6, y: top - 1.2, r: 0.6, tone: COPPER[2] as THREE.Color, joints: 13 },
    ]).map(({ mesh, start, end }) => ({ mesh: dress(mesh), start, end, far: 240 })));
    let k = 0;
    for (let s = from + 9; s < to - 5; s += 8) {
      const side = k % 2 ? 1 : -1;
      const way = (k >> 1) % 2 ? 1 : -1;
      // Large ones look out of the walls, others lie flat on them.
      if (k % 3 === 0) this.wheel('gear_a', s, side * (half + 1.5), rng.range(-4, 7), 0, rng.range(1.05, 1.5), way * 0.13);
      else if (k % 3 === 1) this.wheel('gear_b', s, side * (half - 1.2), rng.range(-1, 8.5), (-side * Math.PI) / 2, rng.range(1.1, 1.5), way * 0.26);
      else this.wheel('gear_a', s, side * (half - 4.4), floor - 2.6, 0, rng.range(0.9, 1.1), way * 0.2);
      this.wheel('gear_c', s + 3, -side * (half - 1.1), rng.range(-7.5, 9), (side * Math.PI) / 2, rng.range(1.1, 1.8), -way * 0.5);
      if (k % 4 === 1) this.wheel('gear_a', s + 2, side * rng.range(1, 8), top + 3.6, 0, 1.25, way * 0.16);
      if (k % 2 === 0) this.brass(s + 1.5, side * (half - 2), 3.6);
      k++;
    }
    for (let s = from + 34; s < to - 20; s += 62) this.beam(s, k++ % 2 ? 8 : -8, top - 0.5, [rng.range(-6, 6), floor], '#8fc8d8', 0.75);
    const steam = Array.from({ length: Math.round((to - from) / 40) }, (_, i) => this.at(from + 18 + i * 40, (i % 2 ? 1 : -1) * (half - 2.4), floor + 0.4));
    if (steam.length > 0) this.piece(plumes(steam, 6));
  }

  /** The shaft of the weights: deep, cool and full of ropes. */
  private shaft(from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    const { half, floor, top } = SHAFT;
    const bricks = (n: number): number => 0.86 + ((n * 5) % 4) * 0.06;
    this.room(
      [
        ...faces([[-half, top], [half, top]], { stuff: 'wood', tone: '#4c3a3c', shade: [0.5, 0.5], piece: bricks }),
        { a: [half, top], b: [half, 7], stuff: 'stone', tone: '#94869c', shade: [0.55, 0.95], piece: bricks },
        { a: [half, 7], b: [half, -9], stuff: 'stone', tone: '#94869c', shade: [0.95, 0.85], piece: bricks },
        { a: [half, -9], b: [half, floor], stuff: 'stone', tone: '#94869c', shade: [0.85, 0.24], piece: bricks },
        ...faces([[half, floor], [-half, floor]], { stuff: 'stone', tone: '#4a4a5c', shade: [0.3, 0.3] }),
        { a: [-half, floor], b: [-half, -9], stuff: 'stone', tone: '#94869c', shade: [0.24, 0.85], piece: bricks },
        { a: [-half, -9], b: [-half, 7], stuff: 'stone', tone: '#94869c', shade: [0.85, 0.95], piece: bricks },
        { a: [-half, 7], b: [-half, top], stuff: 'stone', tone: '#94869c', shade: [0.95, 0.55], piece: bricks },
      ],
      from,
      to,
      6,
    );
    const frame = forge(assets, 'shaft_frame', (bench) => {
      const stone = bench('stone');
      const wood = bench('wood');
      for (const side of [-1, 1]) {
        block(stone, side * (half - 0.5), floor, 0, 1.4, top - floor, 2.4, STONE[1] as THREE.Color, 0.16);
        for (let y = floor + 4; y < top; y += 9) block(stone, side * (half - 0.5), y, 0, 2, 0.8, 3, STONE[2] as THREE.Color, 0.14);
        wood.beam([side * (half - 1), 13, 0], [side * (half - 5.4), 17.4, 0], 0.8, 0.8, WOOD[1] as THREE.Color, 0.08);
      }
      wood.beam([-half, 17.6, 0], [half, 17.6, 0], 1.3, 1.3, WOOD[2] as THREE.Color, 0.12);
      wood.beam([-half, -20, 0], [half, -20, 0], 1.3, 1.3, WOOD[2] as THREE.Color, 0.12);
      for (const x of [-12.6, 12.6]) bench('metal').lathe([x, 17.5, -1.2], [0, 0, 1], [[0, 0.001], [0.001, 1.6], [0.5, 1.6], [0.7, 1.3], [1.7, 1.3], [1.9, 1.6], [2.4, 1.6], [2.401, 0.001]], 18, BRASS[0] as THREE.Color);
    });
    for (let s = from + 6; s < to - 3; s += 18) this.put(frame, s, 0, 0);
    const long = 9;
    const walk = walkway(assets, long);
    const lines = Array.from({ length: 5 }, (_, i) =>
      forge(assets, `shaft_weight_${i}`, (bench) => {
        const y = -14 + i * 4.6;
        const hung = bench('metal');
        chain(hung, 0, 0, y + 3, 17, 0.62, BRASS[2] as THREE.Color);
        hung.tube([[1.2, 17, 0], [1.2, -26, 0]], 0.09, 4, IRON[1] as THREE.Color);
        const gold = bench('gold');
        gold.lathe([0, y - 2.4, 0], [0, 1, 0], [[0, 0.001], [0.001, 1.3], [0.5, 1.6], [0.8, 1.4], [4.4, 1.4], [4.7, 1.6], [5.2, 1.1], [5.9, 0.3], [5.91, 0.001]], 20, (_t, n) => BRASS[[2, 1, 1, 0, 0, 1, 1, 0][n] ?? 0] as THREE.Color);
      }),
    );
    // Walkways: low on one side, high on the other, with stairs between them.
    for (let s = from + long / 2; s < to - 4; s += long) {
      this.hang(walk, s, -half + 0.1, -7.6);
      if (Math.floor((s - from) / 90) % 2) this.hang(walk, s, half - 0.1, 9.2);
    }
    let k = 0;
    for (let s = from + 14; s < to - 6; s += 13) {
      const side = k % 2 ? 1 : -1;
      this.put(lines[(k * 3) % 5] as string, s, side * (side > 0 ? 13.6 : 14.4), 0, rng.range(0, 6));
      if (k % 2 === 0) this.brass(s + 5, -side * (half - 2), -side > 0 ? 4 : -2.6, 1.5, '#ffb566', 30);
      if (k % 3 === 1) {
        this.wheel('gear_a', s + 4, side * (half + 0.5), rng.range(8, 16), 0, 1.2, 0.13);
        this.wheel('gear_b', s + 4, -side * (half - 1), rng.range(-18, -12), (side * Math.PI) / 2, 1.5, -0.2);
      }
      if (k % 4 === 2) this.beam(s, half - 0.6, 21, [-9, -16], '#a8c4ff', 1.05, 1.5);
      k++;
    }
    const mist = Array.from({ length: Math.round((to - from) / 13) }, () => ({ position: this.at(rng.range(from, to), rng.range(-14, 14), rng.range(-27, -17)), size: rng.range(9, 16) }));
    this.group.add(mistField(mist, '#5a90c0', 0.4));
    // Somebody sits on a beam and watches.
    const eyes: Glow[] = [];
    for (let s = from + 60; s < to - 30; s += 118) for (const dx of [-0.42, 0.42]) eyes.push({ position: this.at(s, -9 + dx, 18.9), size: 0.62, color: new THREE.Color('#ffd66a'), blink: 0.5 });
    if (eyes.length > 0) this.piece(glowField(eyes, 1));
  }

  /** The gallery behind the dials of the tower. */
  private dialRow(from: number, to: number): void {
    const { assets } = this.c;
    const { half, floor, top } = DIALS;
    const planks = (n: number): number => 0.8 + ((n * 7) % 5) * 0.06;
    const boards = 12;
    this.room(
      [
        ...faces([[-half, top - 5], [-half * 0.3, top], [half, top]], { stuff: 'wood', tone: '#6a4838', shade: [0.9, 0.8], piece: planks }),
        { a: [half, top], b: [half, floor], stuff: 'stone', tone: '#a08c84', shade: [0.9, 0.8] },
        ...Array.from({ length: boards }, (_, i): Face => ({ a: [half - (2 * half * i) / boards, floor], b: [half - (2 * half * (i + 1)) / boards, floor], stuff: 'wood', tone: '#96684a', piece: (n) => 0.8 + (((n >> 1) * 5 + i * 3) % 4) * 0.08 })),
        { a: [-half, floor], b: [-half, top - 5], stuff: 'wood', tone: '#7a5242', shade: [0.75, 1], piece: planks },
      ],
      from,
      to,
    );
    const pier = forge(assets, 'dials_pier', (bench) => {
      const stone = bench('stone');
      const wood = bench('wood');
      block(stone, half - 0.7, floor, 0, 1.8, top - floor, 3.4, STONE[0] as THREE.Color, 0.2);
      for (const y of [floor, -1, top - 2]) block(stone, half - 0.9, y, 0, 2.6, 1.2, 4.2, STONE[2] as THREE.Color, 0.18);
      block(wood, -half + 0.8, floor, 0, 1.5, top - floor - 5, 1.6, WOOD[2] as THREE.Color, 0.12);
      wood.beam([-half, top - 5.2, 0], [-half * 0.3, top - 0.5, 0], 1.2, 1.4, WOOD[0] as THREE.Color, 0.1);
      wood.beam([-half * 0.3, top - 0.5, 0], [half, top - 0.5, 0], 1.2, 1.4, WOOD[0] as THREE.Color, 0.1);
      wood.beam([-half + 1, 5, 0], [-half * 0.58, top - 3, 0], 0.7, 0.7, WOOD[1] as THREE.Color, 0.08);
    });
    // Each shows the same: a minute to midnight.
    const face = forge(assets, 'dial_back', (bench) => {
      dialRing(bench, 1.3, 12.6, true, 0.5, 2.7, 9.2);
      const ink = bench('cloth');
      ink.beam([0, 0, -0.4], [0.9, 8.8, -0.4], 0.7, 0.16, new THREE.Color('#7a5a3a'), 0.02);
      ink.beam([0, 0, -0.3], [0.1, 6, -0.3], 1, 0.16, new THREE.Color('#7a5a3a'), 0.02);
      const gold = bench('gold');
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        gold.beam([Math.cos(a) * 1.4, Math.sin(a) * 1.4, 0.3], [Math.cos(a) * 12.6, Math.sin(a) * 12.6, 0.3], 0.2, 0.24, BRASS[2] as THREE.Color, 0.02);
      }
      gold.lathe([0, 0, 0.2], [0, 0, 1], [[0, 1.6], [0.6, 1.5], [1.4, 0.7], [2.6, 0.7], [2.61, 0.001]], 18, BRASS[1] as THREE.Color);
    });
    let k = 0;
    const gap = 34;
    for (let s = from + 6; s < to - 4; s += gap / 2) {
      if (k % 2 === 0) this.put(pier, s, 0, 0);
      else {
        this.hang(face, s, half - 0.7, 2.2);
        this.lamp(this.at(s, half - 7, 2.2), '#ffd890', 40, 1.5, 0, 0);
        this.halo(this.at(s, half - 1.4, 2.2), 22, '#ffd080', 0.28);
        // A shaft from the dial to the works on the other side.
        const axle = forge(assets, 'dial_axle', (bench) => {
          const metal = bench('metal');
          metal.lathe([half - 2, 0, 0], [-1, 0, 0], [[0, 0.5], [half * 2 - 4, 0.5]], 10, BRASS[0] as THREE.Color);
          for (let i = 0; i < 6; i++) metal.lathe([half - 5 - i * 6.4, 0, 0], [-1, 0, 0], [[0, 0.5], [0, 0.95], [1, 0.95], [1, 0.5]], 12, BRASS[1] as THREE.Color);
        });
        this.put(axle, s, 0, 12.6);
        this.wheel('gear_b', s, half - 2.6, 9.6, -Math.PI / 2, 0.95, 0.26);
        this.wheel('gear_a', s, -half + 1.6, 5.6, Math.PI / 2, 1.05, -0.26);
        this.wheel('gear_b', s + 9, -half + 1.9, -2.6, Math.PI / 2, 1.1, 0.39);
        this.wheel('gear_a', s - 6, -half - 1.4, 3, 0, 1.2, 0.13);
      }
      if (k % 4 === 0) this.brass(s + 2, -half + 2, 1.4, 1.2);
      k++;
    }
  }

  /** Where the hammers live. Bells hang in rows, and it is warm. */
  private smithy(from: number, to: number): void {
    const { rng } = this;
    const { assets, path } = this.c;
    const { half, floor, top } = HAMMERS;
    const stones = (n: number): number => 0.84 + ((n * 5) % 4) * 0.07;
    this.room(
      [
        ...faces([[-half, top - 4], [-half * 0.6, top], [half * 0.6, top], [half, top - 4]], { stuff: 'stone', tone: '#6a5c70', shade: [0.8, 0.7], piece: stones }),
        { a: [half, top - 4], b: [half, floor], stuff: 'stone', tone: '#8f7a84', shade: [0.95, 0.75], piece: stones },
        ...Array.from({ length: 6 }, (_, i): Face => ({ a: [half - (2 * half * i) / 6, floor], b: [half - (2 * half * (i + 1)) / 6, floor], stuff: 'stone', tone: '#7a6a70', piece: (n) => ((n + i) % 2 ? 0.74 : 1) })),
        { a: [-half, floor], b: [-half, top - 4], stuff: 'stone', tone: '#8f7a84', shade: [0.75, 0.95], piece: stones },
      ],
      from,
      to,
    );
    const frame = forge(assets, 'hammers_frame', (bench) => {
      const metal = bench('metal');
      const n = 12;
      const at = (i: number): [number, number, number] => {
        const a = (i / n) * Math.PI;
        return [Math.cos(a) * (half - 0.7), top - 7.4 + Math.sin(a) * 6.8, 0];
      };
      for (let i = 0; i < n; i++) metal.beam(at(i), at(i + 1), 1.3, 1.5, IRON[0] as THREE.Color, 0.08, i);
      for (const side of [-1, 1]) {
        metal.beam([side * (half - 0.7), floor, 0], [side * (half - 0.7), top - 7.4, 0], 1.3, 1.5, IRON[0] as THREE.Color, 0.08);
        for (let y = floor + 1; y < top - 7; y += 3.2) metal.ball(side * (half - 0.7), y, 0.84, 0.24, BRASS[1] as THREE.Color, 7, 5);
        block(metal, side * (half - 1), floor, 0, 2.6, 1.4, 2.6, IRON[2] as THREE.Color, 0.14);
      }
      // The rail on which the bells hang.
      for (const side of [-1, 1]) metal.beam([side * (half - 0.7), 6.4, 0], [side * (half - 3.6), 6.4, 0], 0.5, 0.5, BRASS[2] as THREE.Color, 0.05);
    });
    for (let s = from + 5; s < to - 3; s += 15) this.put(frame, s, 0, 0);
    this.strips.push(...pipes(path, from, to, [
      { x: half - 3.4, y: 6.6, r: 0.3, tone: BRASS[0] as THREE.Color, joints: 15 },
      { x: -half + 3.4, y: 6.6, r: 0.3, tone: BRASS[0] as THREE.Color, joints: 15 },
      { x: half - 1.4, y: -7.2, r: 0.7, tone: COPPER[0] as THREE.Color, joints: 12 },
      { x: -half + 1.4, y: -6.6, r: 0.55, tone: COPPER[1] as THREE.Color, joints: 16 },
    ]).map(({ mesh, start, end }) => ({ mesh: dress(mesh), start, end, far: 240 })));
    let k = 0;
    for (let s = from + 7; s < to - 4; s += 5) {
      const side = k % 2 ? 1 : -1;
      // The bells of a tune, small and large in turn.
      this.put('bell', s, side * (half - 3.4), 5.8, 0, 0.42 + ((k * 3) % 5) * 0.07);
      if (k % 5 === 0) this.brass(s + 1, side * (half - 2), -1.6, 1.7, '#ff9a4a', 30);
      if (k % 7 === 3) this.wheel('gear_a', s, side * (half + 1.4), rng.range(-3, 3), 0, 1.15, side * 0.2);
      if (k % 9 === 4) this.wheel('gear_b', s, -side * (half - 1.1), rng.range(-2, 3), (side * Math.PI) / 2, 1.3, side * 0.26);
      k++;
    }
    // Stoves glow along the walls.
    const stove = forge(assets, 'clock_stove', (bench) => {
      const metal = bench('metal');
      metal.lathe([0, 0, 0], [0, 1, 0], [[0, 2.4], [0.6, 2.6], [4.6, 2.3], [5.6, 1.2], [5.7, 0.8], [15, 0.8]], 16, IRON[2] as THREE.Color);
      for (const y of [1, 4.4]) metal.lathe([0, y, 0], [0, 1, 0], [[0, 2.4], [0.1, 2.72], [0.5, 2.72], [0.6, 2.4]], 16, BRASS[2] as THREE.Color);
      const fire = bench('glow');
      for (let i = 0; i < 5; i++) fire.beam([-1 + i * 0.5, 1.9, 2.42], [-1 + i * 0.5, 3.7, 2.36], 0.32, 0.2, new THREE.Color(i % 2 ? '#ff7a26' : '#ff5a1a'), 0.02);
    });
    for (let s = from + 24, i = 0; s < to - 10; s += 44, i++) {
      const side = i % 2 ? 1 : -1;
      this.hang(stove, s, side * (half - 2.6), floor);
      this.lamp(this.at(s, side * (half - 6), floor + 3), '#ff7a30', 30, 2, 0.35, 7);
    }
  }

  /** Inside the drum of a music box: its pins go round, the comb plays. */
  private drum(from: number, to: number): void {
    const { assets, quality, shadow } = this.c;
    const { rng } = this;
    const n = 26;
    const at = (i: number): [number, number] => {
      const a = (-i / n) * Math.PI * 2 + Math.PI / 2;
      return [Math.cos(a) * DRUM, Math.sin(a) * DRUM];
    };
    this.room(Array.from({ length: n }, (_, i): Face => ({ a: at(i), b: at(i + 1), stuff: 'metal', tone: '#a87c3e', piece: (k) => (k % 3 === 0 ? 0.55 : (i + k) % 2 ? 0.86 : 1) })), from, to, 4);
    const kinds = [0, 1, 2, 3].map((k) => drumRing(assets, DRUM, k));
    const places: { s: number; kind: number; turn: number }[] = [];
    for (let s = from + 3; s < to - 2; s += 4) places.push({ s, kind: rng.int(0, 3), turn: rng.range(0, 6) });
    const meshes = kinds.map((model, kind) => {
      const part = assets.parts(model)[0] as { geometry: THREE.BufferGeometry };
      const mesh = new THREE.InstancedMesh(part.geometry, surface('gold'), places.filter((p) => p.kind === kind).length + 1);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      if (quality.shadows) shadow.casters.add(mesh);
      this.group.add(mesh);
      return mesh;
    });
    this.rings.push({ from, to, meshes, places });
    const teeth = comb(assets);
    for (let s = from + 6; s < to - 5; s += 10) for (const side of [-1, 1]) this.hang(teeth, s, side * (DRUM - 2.2), -8.4);
    let k = 0;
    for (let s = from + 12; s < to - 4; s += 22) {
      const side = k++ % 2 ? 1 : -1;
      this.brass(s, side * (DRUM - 1.4), 3, 1.35, '#ffc06a', 30);
    }
  }

  /** Open to all sides, high over the town. Here hang the bells, and the twelve hours. */
  private belfry(from: number, to: number): void {
    const { assets, path, quality, shadow } = this.c;
    const site: Site = {
      assets,
      path,
      rng: this.rng,
      group: this.group,
      put: (model, s, x, y, turn = 0, scale = 1, color) => this.put(model, s, x, y, turn, scale, color),
      lamp: (position, color, radius, power, flicker, halo) => this.lamp(position, color, radius, power, flicker, halo),
      at: (s, x, y) => this.at(s, x, y),
      casts: () => undefined,
    };
    this.rooms.push(...gallery(site, from, to, -16, BELFRY));
    for (let s = from + 40; s < to - 30; s += 60) {
      const bell = this.model('bell');
      const holder = new THREE.Group();
      holder.position.copy(this.at(s, 0, 17.6));
      holder.rotation.y = -path.heading(s);
      bell.scale.setScalar(1.5);
      const swing = new THREE.Group();
      swing.add(bell);
      holder.add(swing);
      this.stand(holder, s, 8);
      if (quality.shadows) shadow.add(bell);
      this.great.push({ node: swing, clapper: bell.getObjectByName('bell_clapper') ?? null, s });
    }
    const wide = BELFRY.half;
    for (let s = from + 22, k = 0; s < to - 10; s += 30, k++) this.wheel('gear_a', s, (k % 2 ? 1 : -1) * (wide - 1), 15.6, 0, 0.8, k % 2 ? 0.2 : -0.2);
    const start = this.stretches.find((q) => q.zone === 'belfry' && q.to > from && q.from <= from + 5)?.from ?? from;
    for (let i = 0; i < 12; i++) {
      const s = start + 36 + 48 * i + 36;
      if (s > to - 12) break;
      const x = (i % 2 ? -1 : 1) * (wide - 4.6);
      const position = this.at(s, x, 8.6);
      this.medals.push({ s, at: position, lamp: this.c.lamps.add({ position: this.at(s - 2, x * 0.86, 7.6), color: new THREE.Color(0, 0, 0), radius: 30 }), on: 0 });
      this.put(forge(assets, `medal_${i + 1}`, (bench) => medal(bench, i + 1, false)), s, x, 8.6);
    }
  }

  /** The glass of the twelve hours: dark until their stroke comes. */
  private medallions(): void {
    if (this.medals.length === 0) return;
    const mesh = dress(build((bench: Bench) => medal(bench, 1, true))).children[0] as THREE.Mesh;
    const glass = new THREE.InstancedMesh(mesh.geometry, surface('glow'), this.medals.length);
    glass.userData.own = true;
    glass.frustumCulled = false;
    this.medals.forEach(({ s, at }, i) => {
      glass.setMatrixAt(i, transform(at.x, at.y, at.z, -this.c.path.heading(s), 1));
      glass.setColorAt(i, DARK);
    });
    this.group.add(glass);
    this.glass = glass;
  }

  // --------------------------------------------------------------------------- obstacles

  /** Walls between the halls end at the walls around them. */
  wallStyle(e: Entity): Partial<WallStyle> {
    const f = this.c.path.frame(e.s, this.frame);
    const zone = this.zone(e.s);
    if (zone === 'drum') return { cave: true, reach: { side: DRUM - f.width + 0.5, up: DRUM - f.height + 0.5, down: DRUM - f.height + 0.5 } };
    if (zone === 'belfry') return { cave: true, reach: { side: BELFRY.half - f.width, up: 6, down: -BELFRY.floor - f.height } };
    return { cave: true, reach: { side: WORKS.half - f.width, up: WORKS.top - f.height, down: -WORKS.floor - f.height } };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const { width } = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const made = (make: (bench: Bench) => void): THREE.Object3D => holder.add(dress(build(make)));
    switch (e.look) {
      case 'pendulum':
        return made((bench) => pendulum(bench, e.low, 14, e.radius));
      case 'weight': {
        // One that falls stands on the floor afterwards, the others hang on their chains.
        const falls = e.kind === 'fall';
        const inside = this.zone(e.s) === 'belfry' ? BELFRY.floor : -11;
        made((bench) => (falls ? pillarWeight(bench, e.radius, inside, e.high) : weight(bench, e.radius, 15)));
        if (!falls) holder.position.y = e.low + e.radius * 0.95;
        return new THREE.Group().add(holder);
      }
      case 'tooth_iron':
        return made((bench) => hammer(bench, e, 14));
      case 'timber':
        return made((bench) => timber(bench, width + 5, e.radius * 0.92, e.id));
      case 'gear': {
        const model = this.model('gear_b');
        model.scale.setScalar(e.radius / 4.7);
        return holder.add(model);
      }
      case 'bell': {
        const scale = e.radius / 3;
        const long = 12.4 - e.low - 3.2 * scale;
        const hang = new THREE.Group();
        hang.position.y = e.low + 3.2 * scale;
        const bell = this.model('bell');
        bell.scale.setScalar(scale);
        bell.position.y = 2.9 * scale;
        hang.add(bell, dress(build((bench) => yoke(bench, e.radius, scale, long))));
        this.swing(e, hang, long);
        const clapper = bell.getObjectByName('bell_clapper');
        if (clapper) this.clappers.set(e.id, { node: clapper, e });
        return holder.add(hang);
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------------------ update

  override cue(name: string, flight: Flight): void {
    const { sound } = this.c;
    if (name === 'strike') {
      const hour = this.medals[this.struck++];
      if (hour) hour.on = G.uTime.value;
      sound('bell', { gain: 1, rate: 0.56 });
      sound('gear', { gain: 0.5, rate: 0.8, delay: 0.12 });
    } else if (name === 'peal') {
      this.pealing = 1;
      for (let i = 0; i < 9; i++) sound('bell', { gain: 0.75, rate: [0.75, 0.94, 1.12][i % 3] as number, delay: i * 0.5, pan: (i % 3) * 0.5 - 0.5 });
    } else if (name === 'dial') {
      for (const gate of this.gates) if (gate.s > flight.s) gate.opening = true;
      sound('gate_open', { gain: 1 });
      sound('light', { gain: 0.9, delay: 0.5 });
    } else if (name === 'rezek') {
      if (this.visitor) this.visitor.from = flight.s;
      sound('turbo_on', { gain: 0.7, rate: 1.25, pan: -0.5 });
      sound('flap_big', { gain: 0.8, delay: 0.2 });
    }
  }

  protected override inside(s: number): boolean {
    return this.runs.some((run) => s > run.from + 12 && s < run.to + 2) && !this.stretches.some((q) => q.zone === 'belfry' && s > q.from - 70 && s < q.to + 4);
  }

  protected override moodAt(s: number): Mood {
    const run = this.runAt(s, -6, 10);
    return run ? this.hallAt(run, s).mood : super.moodAt(s);
  }

  protected override haste(s: number): number {
    return this.runs.some((r) => s > r.from - 4 && s < r.from + 60) ? 3.2 : this.runs.some((r) => s > r.to - 6 && s < r.to + 60) ? 3 : 1.5;
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s, now } = flight;
    const beat = now * BEAT;
    this.showHalls(s);
    this.wheels.update(s, beat, this.rearView(s, 45));
    this.turnDrum(s, now);
    const time = G.uTime.value;
    this.hands.forEach(({ hour, minute }, i) => {
      // The first dial is stuck at midnight and trembles; the last one runs again.
      const stuck = 0.012 * Math.sin(Math.min(1, (beat % 1) * 3) * Math.PI);
      const run = this.gates.some((g) => g.opening) && i > 0 ? (time * 0.9) % (Math.PI * 24) : 0;
      minute.rotation.z = stuck + run;
      hour.rotation.z = stuck * 0.5 + run / 12;
    });
    this.lightHours(s, time);
    this.pealing = Math.max(0, this.pealing - dt * 0.07);
    for (const [i, { node, clapper, s: place }] of this.great.entries()) {
      if (place < s - 40 || place > s + 260) continue;
      const a = Math.sin(time * 2.9 + i * 1.1) * 0.5 * Math.min(1, this.pealing * 2.5);
      node.rotation.z = a;
      if (clapper) clapper.rotation.z = -a * 1.4;
    }
    for (const [id, { node, e }] of this.clappers) {
      if (e.s < s - 30) this.clappers.delete(id);
      else if (e.move) node.rotation.z = -Math.cos((now / e.move.period + (e.move.phase ?? 0)) * Math.PI * 2 - 0.6) * 0.42;
    }
    for (const gate of this.gates) {
      if (gate.open >= 1 || gate.s < s - 20) continue;
      if (gate.s - s < 44) gate.opening = true;
      if (!gate.opening) continue;
      gate.open = Math.min(1, gate.open + dt / 1.1);
      this.fold(gate);
    }
    this.guest(dt, flight);
  }

  /** The drum goes on by one step with every beat. */
  private turnDrum(s: number, now: number): void {
    const beat = now * BEAT;
    const k = beat - Math.floor(beat);
    const angle = -(Math.floor(beat) + Math.min(1, k * 2.6) ** 0.8) * 0.105;
    for (const { from, to, meshes, places } of this.rings) {
      const back = this.rearView(s, 40);
      const near = from < s + 240 && to > s - back;
      for (const mesh of meshes) mesh.visible = near;
      if (!near) continue;
      const count = meshes.map(() => 0);
      for (const { s: place, kind, turn } of places) {
        if (place < s - back || place > s + 220) continue;
        const f = this.c.path.frame(place, this.frame);
        basis.makeBasis(axisX.set(f.rx, f.ry, f.rz), axisY.set(f.ux, f.uy, f.uz), axisZ.set(-f.tx, -f.ty, -f.tz)).setPosition(f.px, f.py, f.pz);
        meshes[kind]?.setMatrixAt(count[kind] as number, basis.multiply(turned.makeRotationZ(angle + turn)));
        count[kind] = (count[kind] as number) + 1;
      }
      meshes.forEach((mesh, i) => {
        mesh.count = count[i] as number;
        mesh.instanceMatrix.needsUpdate = true;
      });
    }
  }

  private lightHours(s: number, time: number): void {
    const { glass } = this;
    if (!glass) return;
    this.medals.forEach((hour, i) => {
      if (!hour.on && hour.s < s + 36) hour.on = time;
      const age = hour.on ? time - hour.on : -1;
      const k = age < 0 ? 0 : Math.min(1, age * 5) * (1 + 1.3 * Math.exp(-age * 2.4));
      glass.setColorAt(i, shade.copy(DARK).lerp(LIT, Math.min(1, k)).multiplyScalar(Math.max(1, k)));
      hour.lamp.color.copy(LIT).multiplyScalar(k * 1.3);
    });
    if (glass.instanceColor) glass.instanceColor.needsUpdate = true;
  }

  /** Somebody passes by, quick as lightning, turns around once, and is gone. */
  private guest(dt: number, flight: Flight): void {
    const { visitor, pose } = this;
    if (!visitor || visitor.from < 0) return;
    visitor.age += dt;
    const { age, hero } = visitor;
    const ahead = -16 + 27 * age + 7 * age ** 2;
    hero.root.visible = age < 3.4;
    if (age > 3.6) {
      hero.dispose();
      hero.root.removeFromParent();
      this.visitor = null;
      return;
    }
    Object.assign(pose, { speed: 1.8, turbo: 1, dash: Math.max(0, 1 - Math.abs(age - 0.75) * 2.4), steerX: 0.7 * Math.cos(age * 2.2), steerY: 0.2, joy: age > 1 && age < 2 ? 1 : 0.2, turn: age > 1.05 && age < 1.9 ? -1.9 : 0 });
    place(hero.root, this.c.path, visitor.from + (flight.s - visitor.from) + ahead, -8 + 12 * Math.min(1, age * 0.75), 3 + Math.sin(age * 2.4) * 1.4, true);
    hero.root.scale.setScalar(1);
    hero.update(dt, pose);
  }

  override dispose(): void {
    super.dispose();
    this.visitor?.hero.dispose();
    this.wheels.dispose();
    for (const { meshes } of this.rings) for (const mesh of meshes) mesh.dispose();
    for (const { leaves } of this.gates) for (const mesh of leaves) mesh.dispose();
    this.glass?.dispose();
  }
}

/** The castle behind the end of the way, and how high its mountain is. */
const CASTLE = { s: 400, x: 70, high: 96 };
const DARK = new THREE.Color('#1c2248').multiplyScalar(0.35);
const LIT = new THREE.Color('#ffb84a');
const shade = new THREE.Color();
const turned = new THREE.Matrix4();
const moved = new THREE.Matrix4();
const folded = new THREE.Matrix4();
const basis = new THREE.Matrix4();
const axisX = new THREE.Vector3();
const axisY = new THREE.Vector3();
const axisZ = new THREE.Vector3();
