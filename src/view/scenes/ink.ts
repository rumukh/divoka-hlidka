import * as THREE from 'three';

import { fbm } from '../../core/noise';
import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent } from '../../game/types';
import { type Glow, glowField } from '../effects';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import type { SkyLook } from '../sky';
import type { Lamp } from '../surface';
import { Banks, type Site } from './ink-banks';
import { Columns, Drops } from './ink-flow';
import { Folk } from './ink-folk';
import { Gate, SOURCE } from './ink-gate';
import { bed, land, type LandPart, type Lie, rise } from './ink-land';
import { melt } from './ink-melt';
import { Ink } from './ink-river';
import { Sea } from './ink-sea';
import { Stage } from './ink-stage';
import { Store } from './ink-store';
import { type Story, storyOf } from './ink-story';
import { Things } from './ink-things';

/** Flight 2 of the library: a river of ink, from the gate of the library to the paper shore of a sea full of stars. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#4a55b0', ambientBottom: '#2c2450', moon: '#c0ccff', moonPower: 1.25, hazeLow: '#3a3c8c', hazeHigh: '#101440', hazeMoon: '#7a84d0',
  haze: 0.0026, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.14, ...over,
});

/** A part of the river: its light, its banks, and what swims on it. */
interface Zone {
  mood: Mood;
  /** Half width of the river to the left and to the right, and how far its banks wander. */
  bank: readonly [left: number, right: number];
  wander: number;
  /** Speed of the current and height of the waves. */
  current: number;
  swell: number;
  /** Crimson, emerald and gold on the ink, and how far they are combed. */
  dye: readonly [number, number, number, number];
  slope: number;
  high: number;
  hills: number;
  ground: readonly [string, string];
}

const ZONES: Readonly<Record<string, Zone>> = {
  gate: { mood: mood({ hazeLow: '#4a4a9c' }), bank: [17, 17], wander: 3, current: 1.1, swell: 0.9, dye: [0.25, 0, 0, 0.1], slope: 0.4, high: 2, hills: 16, ground: ['#a8855c', '#d8b680'] },
  quills: { mood: mood({ ambientTop: '#3f6ab0', hazeLow: '#2c5490', hazeHigh: '#0e1c48' }), bank: [34, 34], wander: 9, current: 0.7, swell: 0.55, dye: [0.95, 0, 0.1, 0.35], slope: 0.25, high: 1.4, hills: 12, ground: ['#8a8a70', '#c4b080'] },
  falls: { mood: mood({ ambientTop: '#4668b0', hazeLow: '#28508c', hazeHigh: '#0c1838', haze: 0.0036 }), bank: [17, 17], wander: 3, current: 1.7, swell: 1.2, dye: [0.1, 0.95, 0, 0.6], slope: 2.4, high: 26, hills: 10, ground: ['#a07850', '#dcb478'] },
  harbour: { mood: mood({ ambientBottom: '#5a3a30', hazeLow: '#5a4478', hazeHigh: '#181640' }), bank: [44, 44], wander: 4, current: 0.6, swell: 0.7, dye: [0, 0.25, 0.95, 0.75], slope: 0.6, high: 3, hills: 14, ground: ['#b08454', '#e4bc80'] },
  raft: { mood: mood({ ambientBottom: '#5a3a30', hazeLow: '#4a4080', hazeHigh: '#161640' }), bank: [40, 40], wander: 6, current: 0.6, swell: 0.4, dye: [0.1, 0.1, 0.6, 0.6], slope: 0.4, high: 2, hills: 16, ground: ['#b08454', '#e4bc80'] },
  compass: { mood: mood({ ambientTop: '#4a7098', ambientBottom: '#3a3448', hazeLow: '#3a6088', hazeHigh: '#101c3c' }), bank: [26, 26], wander: 6, current: 0.9, swell: 0.6, dye: [0.5, 0.4, 0.3, 0.9], slope: 0.3, high: 1.6, hills: 10, ground: ['#a8a08c', '#e4cc98'] },
  nibs: { mood: mood({ ambientTop: '#4c5a90', hazeLow: '#38407c' }), bank: [19, 19], wander: 3, current: 1.3, swell: 1, dye: [0.7, 0, 0.5, 1], slope: 1.6, high: 12, hills: 14, ground: ['#9c8464', '#d0ac78'] },
  blotters: { mood: mood({ ambientTop: '#6a5aa0', ambientBottom: '#4a3040', hazeLow: '#5a4a88' }), bank: [26, 26], wander: 5, current: 0.9, swell: 0.8, dye: [0.3, 0.5, 0.1, 0.8], slope: 0.5, high: 4, hills: 16, ground: ['#c07a78', '#e8b098'] },
  flood: { mood: mood({ ambientTop: '#4a4ca8', ambientBottom: '#3a2a50', hazeLow: '#40389c', hazeHigh: '#120e3c', haze: 0.0034 }), bank: [15.5, 15.5], wander: 2, current: 2.6, swell: 1.7, dye: [0.8, 0.8, 0.8, 0.5], slope: 3, high: 30, hills: 8, ground: ['#9a7258', '#c89868'] },
  tube: { mood: mood({ ambientTop: '#4448b8', hazeLow: '#3a34b0', hazeHigh: '#100c40', haze: 0.0036 }), bank: [15.5, 15.5], wander: 1, current: 2.8, swell: 1.5, dye: [0.6, 0.6, 0.6, 0.4], slope: 3, high: 30, hills: 8, ground: ['#9a7258', '#c89868'] },
  mouth: { mood: mood({ hazeLow: '#34408c' }), bank: [30, 30], wander: 4, current: 0.9, swell: 0.4, dye: [0.3, 0.3, 0.3, 0.6], slope: 0.8, high: 6, hills: 14, ground: ['#b09470', '#e4cca0'] },
  sea: { mood: mood({ ambientTop: '#3c4cb0', hazeLow: '#3c4090', hazeHigh: '#141b5c', hazeMoon: '#4a5498', haze: 0.0013, exposure: 1.18 }), bank: [90, 90], wander: 4, current: 0.4, swell: 0.06, dye: [0, 0, 0, 0], slope: 0.8, high: 6, hills: 14, ground: ['#b09470', '#e4cca0'] },
  shore: { mood: mood({ ambientTop: '#6a72c4', ambientBottom: '#4a4a78', hazeLow: '#3c4090', hazeHigh: '#141b5c', haze: 0.0011, exposure: 1.2 }), bank: [90, 90], wander: 4, current: 0.4, swell: 0.1, dye: [0, 0, 0, 0], slope: 0.8, high: 6, hills: 14, ground: ['#b09470', '#e4cca0'] },
};

const SKY: SkyLook = { zenith: '#050824', middle: '#141b5c', horizon: '#3c4090', milky: '#9aa4ff', auroraA: '#5a7bff', auroraB: '#a05bff', aurora: 0.1, stars: 1.1, clouds: 0.4, moonSize: 0.12 };

/** The surface of the ink lies this far below the way. */
const DEPTH = 7.4;
/** Droppers have their mouths so high above the way. */
const SQUEEZE = 7.6;
/** Half the length of the beach on which Kaňka sits. */
const BEACH = 26;
/** In front of the first ink the bed of the river is dry so far. */
const DRY = 760;
const VIEW = 430;
/** On the river nothing that is further away is mirrored: the waves would hide it. Only the sea is smooth. */
const MIRRORED = 240;
/** Halos of lamps are drawn in stretches so long, and can be seen from further away than the lamps themselves. */
const HALOS = { long: 120, view: 580 } as const;

export class InkScenery extends LevelScenery {
  private readonly ink: Ink;
  private readonly land: LandPart[];
  private readonly tones = new Map<string, readonly [THREE.Color, THREE.Color]>();
  private readonly story: Story;
  /** Where the river ends in the sea. Without a sea it goes on for ever. */
  private readonly mouth: number;
  private readonly things: Things;
  /** Only where the story begins: the night patrol starts somewhere on the river. */
  private readonly gate: Gate | null = null;
  private readonly stage: Stage;
  private readonly sea: Sea | null = null;
  private readonly folk: Folk;
  /** What is behind the hidden door. */
  private readonly store: Store | null = null;
  /** The lantern of the raft goes with it. */
  private readonly beacon: Lamp;
  private readonly dry: THREE.Mesh | null = null;
  /** Single things that are only drawn when they can be seen. */
  private readonly pieces: { node: THREE.Object3D; from: number; to: number; far: number }[] = [];
  private readonly columns = new Columns();
  private readonly drops = new Drops();
  /** Jets that come from above, by their place. */
  private readonly hanging = new Set<string>();
  /** They are drawn here (see hazards.ts). */
  readonly ownJets: ReadonlySet<string> = new Set(['ink']);
  private s = 0;
  private heroX = 0;
  private heroY = 0;

  constructor(context: SceneryContext) {
    super(context, 60, VIEW, 100);
    const { path, quality, level } = context;
    const story = (this.story = storyOf(level, path));
    const end = path.length + VIEW;
    const sea = (this.mouth = story.sea === null ? end : story.sea - 40);
    this.ink = new Ink(path, {
      from: story.gush === null ? -60 : SOURCE,
      sea,
      to: story.sea === null ? end : path.length,
      level: (s) => this.level(s),
      bank: (s, side) => this.bank(s, side),
      current: (s) => this.mix(s, (z) => z.current),
      swell: (s) => this.mix(s, (z) => z.swell),
      dye: (s) => [0, 1, 2, 3].map((k) => this.mix(s, (z) => z.dye[k] as number)) as unknown as [number, number, number, number],
      resolution: quality.mirror,
    });
    this.land = land(path, {
      from: -60,
      to: sea,
      level: (s) => this.level(s),
      bank: (s, side) => this.bank(s, side),
      lie: (s) => this.lie(s),
      shape: (s, x, height) => this.shape(s, x, height),
    });
    for (const { mesh } of this.land) this.group.add(mesh);
    this.group.add(this.ink.group);
    this.things = new Things(context.assets, path, this.ink, (s) => this.floorAt(s));
    this.group.add(this.columns.mesh, this.drops.mesh);
    if (story.gush !== null) {
      this.dry = bed(path, SOURCE, DRY, (s) => this.level(s), (s, side) => this.bank(s, side));
      this.group.add(this.dry);
    }
    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) if (spawn.kind === 'jet' && spawn.from === 'roof') this.hanging.add(`${(path.starts[i] as number) + spawn.at}|${spawn.x ?? 0}`);
    });
    const site: Site = {
      assets: context.assets,
      path,
      level,
      story,
      ink: (s) => this.level(s),
      ground: (s, x) => this.ground(s, x),
      bank: (s, side) => this.bank(s, side),
      add: (model, s, place, { variant, color, far = model }) => {
        if (this.inTheWay(model, s, place) > 0.2) return false;
        // Those without a copy of the materials are melted by the scatter itself.
        const one = variant ? melt(context.assets, model, variant) : model;
        const light = variant ? melt(context.assets, far, variant, true) : one;
        this.scatter.add(one, s, place, { variant, ...(color ? { color } : {}), ...(light === one ? {} : { far: light }) });
        return true;
      },
      stand: (node, from, to, far) => {
        this.pieces.push({ node, from, to, far });
        this.group.add(node);
      },
      lamp: (position, color, radius, power, flicker, halo) => this.lamp(position, color, radius, power, flicker, halo),
    };
    new Banks(site);
    if (story.gush !== null) this.gate = new Gate(site, this.ink, this.drops);
    this.stage = new Stage(site, this.group, this.ink, this.drops, context.sound, context.gentle);
    const plunge = (at: THREE.Vector3, size: number, now: number): void => this.stage.plunge(at, size, now);
    this.folk = new Folk(site, this.group, plunge);
    if (story.sea !== null) this.sea = new Sea(site, this.group, plunge, context.sound);
    const secret = level.secrets?.[0];
    // Until there is a flight it waits here, so that its materials are compiled with all others.
    if (secret) this.group.add((this.store = new Store(context.assets, context.lamps, secret)).group);
    this.beacon = context.lamps.add({ position: new THREE.Vector3(0, -999, 0), color: new THREE.Color('#ffcf8a').multiplyScalar(0.62), radius: 44 });
    this.shimmer(site);
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(SKY);
    this.moonAt(900, 18, 24);
    blendMood(this.look(0).mood, 1, context.post);
  }

  /** The halos of all lamps. Those of the base class would be drawn wherever they are, and the river is long. */
  private shimmer({ stand }: Site): void {
    const { path } = this.c;
    const stretches: Glow[][] = [];
    for (const glow of this.glows.splice(0)) {
      let [near, at] = [Infinity, 0];
      for (let s = 0; s <= path.length; s += 12) {
        const { px, pz } = path.frame(s, this.frame);
        const d = (px - glow.position.x) ** 2 + (pz - glow.position.z) ** 2;
        if (d < near) [near, at] = [d, s];
      }
      (stretches[Math.floor(at / HALOS.long)] ??= []).push(glow);
    }
    stretches.forEach((list, i) => stand(glowField(list), i * HALOS.long, (i + 1) * HALOS.long, HALOS.view));
  }

  // ------------------------------------------------------------------------- what is where

  private look(s: number): Zone {
    return ZONES[this.zone(THREE.MathUtils.clamp(s, 0, this.c.path.length - 1))] ?? (ZONES.quills as Zone);
  }

  /** A number of the zones, gliding over from one to the next. */
  private mix(s: number, value: (zone: Zone) => number): number {
    let sum = 0;
    for (let k = -3; k <= 3; k++) sum += value(this.look(s + k * 14));
    return sum / 7;
  }

  /** World height of the ink. The sea is level, whatever the way does above it. */
  private level(s: number): number {
    return this.c.path.frame(Math.min(s, this.mouth), this.frame).py - DEPTH;
  }

  private bank(s: number, side: -1 | 1): number {
    const wander = this.mix(s, (z) => z.wander);
    const river = this.mix(s, (z) => z.bank[side < 0 ? 0 : 1]) + wander * fbm(s * 0.013 + side * 5, side * 3, 1, 3);
    if (this.story.gush === null || s > SOURCE + 130) return river + (side > 0 ? 17 : 5) * this.pool(s);
    // The basin into which the inkwell falls; before it the courtyard.
    const basin = THREE.MathUtils.lerp(side < 0 ? 36 : 25, river, THREE.MathUtils.smoothstep(s, SOURCE + 14, SOURCE + 110));
    return THREE.MathUtils.lerp(53, basin, THREE.MathUtils.smoothstep(s, SOURCE - 8, SOURCE + 6));
  }

  /** Beaches and squares in the land. */
  private shape(s: number, x: number, height: number): number {
    // Between the cliffs of the falls there is a small beach where somebody sits and drinks.
    const { drink } = this.story;
    const away = drink === null ? Infinity : Math.abs(s - drink) / BEACH;
    if (x > 0 || away > 1.6) return height;
    const flat = THREE.MathUtils.smoothstep(1.5 - away, 0, 0.6) * THREE.MathUtils.smoothstep(66 + x, 0, 16);
    return THREE.MathUtils.lerp(height, Math.min(height, 0.35 + 0.02 * Math.max(0, -x - 18)), flat);
  }

  /** World height of the land, or of the ink where there is none. */
  private ground(s: number, x: number): number {
    const side = x < 0 ? -1 : 1;
    const d = Math.abs(x) - this.bank(s, side);
    const y = this.level(s);
    return s >= this.mouth ? y : y + Math.max(-0.4, this.shape(s, x, rise(s, side, d, this.lie(s))));
  }

  /** The river is wider where the page swims beside the way for the second time (0 to 1). */
  private pool(s: number): number {
    const from = this.story.whole;
    if (from === null) return 0;
    return THREE.MathUtils.smoothstep(s, from - 30, from + 20) * (1 - THREE.MathUtils.smoothstep(s, from + 128, from + 166));
  }

  private lie(s: number): Lie {
    const { ground } = this.look(s);
    let tones = this.tones.get(ground[0] + ground[1]);
    if (!tones) this.tones.set(ground[0] + ground[1], (tones = [new THREE.Color(ground[0]), new THREE.Color(ground[1])]));
    return { slope: this.mix(s, (z) => z.slope), high: this.mix(s, (z) => z.high), hills: this.mix(s, (z) => z.hills), ground: tones };
  }

  // ------------------------------------------------------------------------------- moving

  /** Jets from the floor have their source at the ink. */
  floorAt(s: number): number {
    const { py, uy } = this.c.path.frame(s, this.frame);
    return (this.level(s) - py) / uy;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    return this.things.obstacle(e);
  }

  hazard(e: Entity): THREE.Object3D | null {
    return this.things.hazard(e);
  }

  /** Columns of ink, from the river and from the droppers. */
  private burst(dt: number, flight: Flight): void {
    const { entities, s, now } = flight;
    const { columns, drops, ink, v } = this;
    const time = G.uTime.value;
    columns.begin();
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      if (e.s > s + 200) break;
      if (e.kind !== 'jet' || e.look !== 'ink' || e.s < s - 24) continue;
      const floor = this.floorAt(e.s);
      const above = this.hanging.has(`${e.s}|${e.baseX}`);
      this.at(e.s, e.x, above ? SQUEEZE : floor - 0.3, v);
      const did = columns.add(e, v, above ? -1 : 1, above ? SQUEEZE - floor + 1 : 8.4 - floor, now, dt);
      if (!did || e.s > s + 150) continue;
      // It drags the surface along when it leaves, and slaps on it when it comes back.
      this.at(e.s, e.x, floor, v);
      ink.drop(v.x, v.z, did === 'burst' ? 0.7 : 1.2, time);
      drops.burst({ position: v, count: did === 'burst' ? 12 : 20, spread: did === 'burst' ? 11 : 8, radius: e.radius, size: 0.42, life: 1.2 }, time);
    }
    columns.end();
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    this.s = s;
    this.heroX = flight.x;
    this.heroY = flight.y;
    this.gate?.update(dt, flight);
    if (this.dry) this.dry.visible = this.ink.uniforms.uFront.value < DRY;
    this.things.update(dt, flight);
    this.stage.update(dt, flight, camera);
    this.sea?.update(dt, flight);
    this.folk.update(dt, flight);
    this.store?.settle(flight, this.group.parent);
    const { beacon } = this.stage;
    if (beacon) this.beacon.position.copy(beacon);
    else this.beacon.position.set(0, -999, 0);
    this.burst(dt, flight);
    this.drops.update(G.uTime.value);
    this.ink.update(s, VIEW + 60);
    this.show(s);
    blendMood(this.look(s).mood, 1 - Math.exp(-dt * 1.3), this.c.post);
  }

  override cue(name: string, flight: Flight): void {
    this.gate?.cue(name);
    this.stage.cue(name, flight);
    this.sea?.cue(name, flight);
  }

  override event(event: FlightEvent, flight: Flight): void {
    this.stage.handle(event, flight);
    if (event.type === 'door') this.store?.show(event.phase === 'enter');
    if (event.type !== 'smash') return;
    // A wall that somebody has burst through is hidden by the flight. It stays here, with a hole where he was.
    const wall = this.things.walls.get(event.id);
    if (!wall) return;
    const { group, e, burst } = wall;
    this.group.attach(group);
    burst(this.heroX - e.x, this.heroY - e.y);
    this.pieces.push({ node: group, from: e.s, to: e.s, far: 200 });
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (!this.group.visible || !(this.gate?.flows ?? true)) return;
    const { s } = this;
    const sight = s > this.mouth - 2 * MIRRORED ? Infinity : MIRRORED;
    for (const { node, from } of this.pieces) if (from > s + sight) node.visible = false;
    for (const { mesh, from } of this.land) if (from > s + sight) mesh.visible = false;
    this.reflect(() => this.stage.reflect(() => this.ink.mirror(renderer, scene, camera, s), camera));
    this.show(s);
  }

  /** Shows what can be seen from `s`. */
  private show(s: number): void {
    for (const { mesh, from, to } of this.land) mesh.visible = to > s - 40 && from < s + VIEW;
    for (const { node, from, to, far } of this.pieces) node.visible = to > s - 60 && from < s + far;
  }

  override dispose(): void {
    super.dispose();
    this.ink.dispose();
    this.gate?.dispose();
    this.stage.dispose();
    this.sea?.dispose();
    this.folk.dispose();
    this.store?.dispose();
    this.columns.dispose();
    this.drops.dispose();
  }
}
