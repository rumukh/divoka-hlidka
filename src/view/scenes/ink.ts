import * as THREE from 'three';

import { fbm } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import type { SkyLook } from '../sky';
import { land, type LandPart, type Lie } from './ink-land';
import { Ink } from './ink-river';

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
  sea: { mood: mood({ ambientTop: '#3c4cb0', hazeLow: '#1c2468', hazeHigh: '#0a0c34', haze: 0.0013, exposure: 1.18 }), bank: [90, 90], wander: 4, current: 0.4, swell: 0.06, dye: [0, 0, 0, 0], slope: 0.8, high: 6, hills: 14, ground: ['#b09470', '#e4cca0'] },
  shore: { mood: mood({ ambientTop: '#5a62b8', hazeLow: '#3a4494', haze: 0.0016 }), bank: [90, 90], wander: 4, current: 0.4, swell: 0.1, dye: [0, 0, 0, 0], slope: 0.8, high: 6, hills: 14, ground: ['#b09470', '#e4cca0'] },
};

const SKY: SkyLook = { zenith: '#050824', middle: '#141b5c', horizon: '#3c4090', milky: '#9aa4ff', auroraA: '#5a7bff', auroraB: '#a05bff', aurora: 0.1, stars: 1.1, clouds: 0.4, moonSize: 0.12 };

/** The surface of the ink lies this far below the way. */
const DEPTH = 7.4;
/** Where the first ink runs: from the gate on. */
const SOURCE = 150;
const VIEW = 430;

export class InkScenery extends LevelScenery {
  private readonly rng = new Random('ink');
  private readonly ink: Ink;
  private readonly land: LandPart[];
  private readonly tones = new Map<string, readonly [THREE.Color, THREE.Color]>();
  /** Where the river ends in the sea. */
  private readonly mouth: number;
  private s = 0;

  constructor(context: SceneryContext) {
    super(context, 60, VIEW, 100);
    const { path, quality, level } = context;
    const sea = (this.mouth = this.zoneStart('sea') - 40);
    this.ink = new Ink(path, {
      from: SOURCE,
      sea,
      to: path.length,
      level: (s) => this.level(s),
      bank: (s, side) => this.bank(s, side),
      current: (s) => this.mix(s, (z) => z.current),
      swell: (s) => this.mix(s, (z) => z.swell),
      dye: (s) => [0, 1, 2, 3].map((k) => this.mix(s, (z) => z.dye[k] as number)) as unknown as [number, number, number, number],
      resolution: quality.mirror,
    });
    this.land = land(path, {
      from: 0,
      to: sea,
      level: (s) => this.level(s),
      bank: (s, side) => this.bank(s, side),
      lie: (s) => this.lie(s),
    });
    for (const { mesh } of this.land) this.group.add(mesh);
    this.group.add(this.ink.group);
    void this.rng;
    void level;
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(SKY);
    this.moonAt(900, 18, 24);
    blendMood(this.look(0).mood, 1, context.post);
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
    return this.mix(s, (z) => z.bank[side < 0 ? 0 : 1]) + wander * fbm(s * 0.013 + side * 5, side * 3, 1, 3);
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

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    this.s = s;
    this.ink.update(s, VIEW + 60);
    for (const { mesh, from, to } of this.land) mesh.visible = to > s - 40 && from < s + VIEW;
    blendMood(this.look(s).mood, 1 - Math.exp(-dt * 1.3), this.c.post);
  }

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    if (this.group.visible) this.reflect(() => this.ink.mirror(renderer, scene, camera, this.s));
  }

  override dispose(): void {
    super.dispose();
    this.ink.dispose();
  }
}
