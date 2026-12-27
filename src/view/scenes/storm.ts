import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { Sparks } from '../effects';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import type { SkyLook } from '../sky';
import { surface } from '../surface';
import type { WallStyle } from '../walls';
import { type CloudRoom, CloudTunnel } from './billows';
import { Ball, Homecoming, lampGlow, LIGHTS, mirrorGlass, type Player, type Run } from './courtiers';
import { type Ground, Grounds, Hall, HALL_BAY, type HallStyle, Roofs, skyway } from './palace';
import { Lights, Valley } from './release';
import { Bolt, Clouds, cloudscape, CloudSea, type CloudTones, FirstLight, Flashes } from './skies';
import { type Loot, Whirl } from './whirl';

/** Flight 16: the gardens, halls and towers of the flying palace, the last fight above it, and the night in which all lanterns open. */

const night = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#6c5cbc', ambientBottom: '#46286c', moon: '#d0c4ff', moonPower: 1.15, hazeLow: '#53388c', hazeHigh: '#231856', hazeMoon: '#6a5cc4',
  haze: 0.0024, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.06, ...over,
});
const GARDEN = night({ ambientTop: '#6c78c8', ambientBottom: '#4a3c74', hazeLow: '#5a4494' });
const VELVET = night({ ambientTop: '#7a5cbc', ambientBottom: '#5c2a5c', hazeLow: '#703a86', hazeHigh: '#2c1650' });
const CRIMSON = night({ ambientTop: '#7a54b0', ambientBottom: '#6a2248', hazeLow: '#7c2f66', hazeHigh: '#34123e', moon: '#ffd6e4', hazeMoon: '#8c4c84' });
const MOODS: Readonly<Record<string, Mood>> = {
  rise: night(), lawn: GARDEN, garden: GARDEN, court: VELVET, terrace: VELVET, towers: VELVET, roofs: CRIMSON, duel: CRIMSON, last: CRIMSON,
  salon: { ...VELVET, ambientTop: '#b48aac', ambientBottom: '#8a5474', moonPower: 0.6, hazeLow: '#6c3a62', hazeHigh: '#54305c', hazeMoon: '#000000', haze: 0.0036, exposure: 1 },
  ballroom: { ...VELVET, ambientTop: '#b09494', ambientBottom: '#8a5c54', moonPower: 0.6, hazeLow: '#6a4038', hazeHigh: '#54344a', hazeMoon: '#000000', haze: 0.0034, exposure: 1 },
  hurricane: night({ ambientTop: '#7c88dc', ambientBottom: '#4a3a78', hazeLow: '#352e6c', hazeHigh: '#403a80', haze: 0.0066, moonPower: 0.7 }),
  eye: night({ ambientTop: '#8c88e4', ambientBottom: '#54407c', hazeLow: '#5a4c9c', hazeHigh: '#352f78', haze: 0.003 }),
  free: { ambientTop: '#5c70cc', ambientBottom: '#4c4484', moon: '#dfe8ff', moonPower: 1.3, hazeLow: '#26397c', hazeHigh: '#0f1a4c', hazeMoon: '#46589c', haze: 0.001, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 0.98 },
};
const tones = (light: string, dark: string, glow: string): CloudTones => ({ light, dark, glow });
const CLOUDS = {
  early: tones('#a99ae8', '#231a5c', '#5a2a6c'), late: tones('#b48ae0', '#2a1656', '#7a2a66'), fight: tones('#c884c4', '#2e1048', '#96284e'), free: tones('#cfdcff', '#2c3c84', '#3c4c94'),
};
const cloudsOf = (zone: string): CloudTones => (['roofs', 'duel', 'last'].includes(zone) ? CLOUDS.fight : ['rise', 'lawn', 'garden'].includes(zone) ? CLOUDS.early : CLOUDS.late);

const STORMY: SkyLook = { zenith: '#0a0630', middle: '#2c1c66', horizon: '#64409c', milky: '#a07bff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0, stars: 0.8, clouds: 0.7, moonSize: 0.115 };
const CLEAR: SkyLook = { zenith: '#040828', middle: '#121f60', horizon: '#34509c', milky: '#a8b4ff', auroraA: '#58ffd0', auroraB: '#9a6bff', aurora: 0.55, stars: 1.5, clouds: 0.12, moonSize: 0.15 };

const HALLS: Readonly<Record<string, HallStyle>> = {
  salon: { beside: 6.5, above: 5, below: 1.7, paper: ['#c87c9c', '#e0a4b8'], panel: '#f0d8d4', white: '#fbeee6', curtain: '#a82850', floor: ['#8c5a44', '#a87054'], parquet: true, ceiling: ['#8c9cd0', '#a4b0dc'] },
  ballroom: { beside: 10.5, above: 7.5, below: 1.7, paper: ['#c49a5c', '#dcb478'], panel: '#7c2440', white: '#fbeee0', curtain: '#8c1c3c', floor: ['#7c3454', '#ecd8c8'], parquet: false, ceiling: ['#34407c', '#44508c'] },
};

const WHIRL: CloudRoom = { margin: 18, roof: 15, floor: 12, deep: 5.5, whirl: 1, tones: tones('#9c94dc', '#151036', '#000000'), mood: MOODS.hurricane as Mood };
const EYE: CloudRoom = { margin: 62, roof: 58, floor: 34, deep: 17, whirl: 0.3, open: 1, wisps: 0.95, tones: tones('#d2c4f6', '#2c2470', '#000000'), mood: MOODS.eye as Mood };
const NOTHING: CloudRoom = { margin: 60, roof: 60, floor: 60, deep: 10, open: 3, wisps: 0, tones: tones('#9c94dc', '#231a5c', '#000000'), mood: MOODS.rise as Mood };
const inCloud = (zone: string): boolean => zone === 'hurricane' || zone === 'eye';
/** Everything from her dressing room. */
const LOOT: readonly Loot[] = [['curler', 3, 1.5], ['wig', 1.4, 0.95], ['gown', 1.2, 0.95], ['mirror', 0.8, 0.62], ['vanity', 0.6, 0.8], ['barrel', 0.7, 1.8], ['apple', 4, 1.4]];

const PI = Math.PI;
const v = new THREE.Vector3();
const w = new THREE.Vector3();

export class StormScenery extends LevelScenery {
  private readonly flashes = new Flashes();
  private readonly clouds: Clouds;
  private readonly sea: CloudSea;
  private readonly dusk: FirstLight;
  private readonly tunnel: CloudTunnel | null = null;
  private readonly whirl: Whirl | null = null;
  private readonly bolts = [new Bolt('#8c73ff'), new Bolt('#ff7ac0')] as const;
  private readonly sparks = new Sparks(1600);
  private readonly lights: Lights;
  private readonly valley = new Valley();
  private readonly home: Homecoming;
  private readonly runs: Run[];
  private readonly halls: { hall: Hall; zone: string }[] = [];
  private readonly parts: { group: THREE.Group; from: number; to: number }[] = [];
  private readonly grounds: Grounds[] = [];
  private readonly roofs: Roofs[] = [];
  private readonly mirrors: THREE.Matrix4[] = [];
  private readonly vents: THREE.Vector3[] = [];
  private readonly players: Player[] = [];
  private readonly palace: THREE.Object3D;
  private readonly screws: THREE.Object3D[] = [];
  private readonly seats: { from: number; to: number; place: THREE.Matrix4 }[] = [];
  private readonly ball: Ball;
  private gilded: THREE.BufferGeometry | null = null;
  /** Height of the sea of clouds. */
  private readonly level: number;
  private seat = -1;
  /** Seconds since the lanterns are open. */
  private free = -1;
  private nextBolt = 2;
  private nextRocket = 1;

  constructor(context: SceneryContext) {
    super(context, 60, 430, 105);
    const { path, level, quality, shadow } = context;
    const rng = new Random('storm');
    this.runs = level.sections.map((section, i) => ({ zone: section.zone, from: path.starts[i] as number, to: (path.starts[i] as number) + section.length, section }));
    let lowest = Infinity;
    for (let s = 0; s <= path.length; s += 20) lowest = Math.min(lowest, path.frame(s, this.frame).py);
    this.level = lowest - 40;
    const cast = quality.shadows ? shadow : undefined;

    this.interiors(rng, cast);
    this.gardens(rng, cast);
    this.heights(rng, cast);
    this.ball = new Ball(context, this.halls, this.players);
    this.palace = this.landmark();

    const storms = this.runs.filter((run) => inCloud(run.zone));
    if (storms.length > 0) {
      const at = (s: number): CloudRoom => (this.zone(s) === 'hurricane' ? WHIRL : this.zone(s) === 'eye' ? EYE : NOTHING);
      this.tunnel = new CloudTunnel(path, at, this.flashes, { density: quality.density, spin: 0.085 });
      this.whirl = new Whirl(context, this.tunnel, storms.filter((run) => run.zone === 'hurricane').map((run) => ({ from: run.from + 20, to: run.to })), LOOT, rng);
      this.group.add(this.tunnel.group, this.whirl.group);
    }

    const amount = Math.max(0.5, Math.min(1.15, quality.density));
    this.clouds = new Clouds(cloudscape(path, rng, this.level, amount), this.flashes, CLOUDS.early);
    this.sea = new CloudSea(this.flashes, CLOUDS.early);
    const heading = path.heading(path.length * 0.4) + 1.1;
    this.dusk = new FirstLight('#ff8a7a', '#b04a8c', new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading)), 0.5);
    this.lights = new Lights(quality.density);
    this.home = new Homecoming(context, (name) => this.model(name), this.runs.some((run) => run.zone === 'free'));
    this.group.add(this.valley.mesh, this.sea.mesh, this.dusk.mesh, this.clouds.mesh, this.palace, this.ball.group, this.sparks.mesh, this.lights.mesh, this.home.group, ...this.bolts.map((b) => b.mesh));
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look(STORMY);
    this.moonAt(path.length * 0.3, -18, 26);
    blendMood(MOODS[this.zone(0)] ?? (MOODS.rise as Mood), 1, context.post);
  }

  // ------------------------------------------------------------------------------- helpers

  /** Puts something beside the way, unless it would stand in it. `turn`: 0 = looks at the one who comes. */
  private put(model: string, s: number, x: number, y: number, turn: number, size: number | [number, number, number], color?: string): void {
    const { path } = this.c;
    if (s < 0 || s > path.length) return;
    const p = this.at(s, x, y);
    const m = transform(p.x, p.y, p.z, -path.heading(s) + turn, size);
    if (this.inTheWay(model, s, m) > 0) return;
    this.scatter.add(model, s, m, color ? { color: new THREE.Color(color) } : {});
  }

  /** A stolen light behind bars. */
  private cage(s: number, x: number, y: number, size: number, k: number, lamp = false): void {
    const color = LIGHTS[k % LIGHTS.length] as string;
    this.put('lampcage', s, x, y, k * 1.3, size, color);
    const at = this.at(s, x, y + 2.7 * size);
    if (lamp) this.lamp(at, color, 26, 1.25, 0.25, 6.5 * size);
    else this.glows.push({ position: at, size: 5.5 * size, color: new THREE.Color(color).multiplyScalar(0.75) });
  }

  /** A slim golden pole. */
  private pole(s: number, x: number, y: number, top: number): void {
    this.put('column', s, x, (y + top) / 2, 0, [0.26, (top - y) / 26, 0.26]);
  }

  private hallAt(s: number): Hall | undefined {
    return this.halls.find(({ hall }) => s > hall.from && s < hall.to)?.hall;
  }

  // -------------------------------------------------------------------------------- halls

  private interiors(rng: Random, shadow: SceneryContext['shadow'] | undefined): void {
    const { path, assets } = this.c;
    for (const run of this.runs) {
      const style = HALLS[run.zone];
      if (!style) continue;
      const hall = new Hall(path, run.from + 26, run.to - 14, style, rng, shadow);
      this.halls.push({ hall, zone: run.zone });
      this.parts.push({ group: hall.group, from: hall.from, to: hall.to });
      this.group.add(hall.group);
      const { floor: F, wide: W, cornice: C } = hall;
      const ballroom = run.zone === 'ballroom';
      for (const side of [-1, 1]) {
        // Two towers beside the gate, so that it looks like a castle.
        this.put('tower_b', hall.from + 9, side * (W + 15), F - 16, side, 1.15);
        this.put('turret', hall.from - 1, side * (W + 9), F + 13, 0, [1.7, 1.15, 1.7]);
      }
      hall.niches.forEach(({ s, side }, i) => {
        const x = side * (W - 2.2);
        const look = (-side * PI) / 2;
        const p = this.at(s, side * (W - 1.05), F);
        const wall = transform(p.x, p.y, p.z, -path.heading(s) + look, 1);
        if (!ballroom) {
          const what = i % 6;
          if (what === 0 || what === 3) {
            this.put('mirror', s, side * (W - 1), F, look, 1);
            this.mirrors.push(wall);
          } else if (what === 1) this.put('vanity', s, x, F, look, 1.05);
          else if (what === 2) this.put('gown', s, side * (W - 3), F, look + 0.3, 1);
          else if (what === 4) this.put('wig', s, x, F, look, 1);
          else for (const d of [-2.4, 2.4]) this.put('gown', s + d, side * (W - 2.8), F, look + d * 0.2, 0.85);
          return;
        }
        if (i % 2) this.put('balcony', s, side * (W - 1.7), 2.6, look, 1);
        else {
          this.put('mirror', s, side * (W - 1), F, look, 1);
          this.mirrors.push(wall);
        }
        this.put('column', s - HALL_BAY / 2, side * (W - 3.4), (F + C) / 2, 0, [1.15, (C - F) / 26, 1.15]);
      });
      // Chandeliers high above the way, and their light on both sides.
      let k = 0;
      for (let s = hall.from + 16; s < hall.to - 8; s += 27, k++) {
        const y = C - (ballroom ? 1.4 : 0.6);
        if (assets.has('chandelier')) this.put('chandelier', s, 0, y, k, ballroom ? 2.2 : 1.5);
        this.lamp(this.at(s, (k % 2 ? 1 : -1) * 5, y - 2), ballroom ? '#ffcf80' : '#ffc4b0', 40, 1.35, 0.06, 0);
        this.glows.push({ position: this.at(s, 0, y), size: 11, color: new THREE.Color('#ffb060').multiplyScalar(0.6) });
      }
      // Hair dryers where the wind comes from.
      for (const spawn of run.section.spawn ?? []) {
        if (spawn.kind !== 'jet' || spawn.look !== 'gust') continue;
        const side = spawn.from === 'left' ? -1 : 1;
        const y = spawn.y ?? 0;
        this.put('dryer', run.from + spawn.at, side * (W - 1.2), y, (-side * PI) / 2, [0.95, (y - F) / 7.5, 0.95]);
      }
    }
    if (this.mirrors.length === 0) return;
    // The glass of the mirrors catches the light of whoever flies past.
    const shape = new THREE.Shape();
    shape.moveTo(-2.4, 1.2).lineTo(2.4, 1.2).lineTo(2.4, 5.2).absarc(0, 5.2, 2.4, 0, PI, false).lineTo(-2.4, 1.2);
    const mesh = new THREE.InstancedMesh(new THREE.ShapeGeometry(shape, 10), mirrorGlass(), this.mirrors.length);
    this.mirrors.forEach((m, i) => mesh.setMatrixAt(i, m));
    mesh.frustumCulled = false;
    mesh.userData.own = true;
    this.group.add(mesh);
  }

  // -------------------------------------------------------------------------------- gardens

  private gardens(rng: Random, shadow: SceneryContext['shadow'] | undefined): void {
    const { path } = this.c;
    const ground = (zone: string | undefined): Ground | null => (zone === 'lawn' || zone === 'garden' ? 'lawn' : zone === 'court' || zone === 'terrace' ? 'court' : null);
    const inside = (zone: string | undefined): boolean => zone !== undefined && zone in HALLS;
    for (let i = 0; i < this.runs.length; i++) {
      if (!ground(this.runs[i]?.zone)) continue;
      let last = i;
      while (ground(this.runs[last + 1]?.zone)) last++;
      const [first, end] = [this.runs[i], this.runs[last]] as [Run, Run];
      const [before, after] = [inside(this.runs[i - 1]?.zone), inside(this.runs[last + 1]?.zone)];
      const from = Math.max(6, first.from - (before ? 14 : 8));
      const to = Math.min(path.length, end.to + (after ? 26 : 14));
      const low = (s: number): number => -path.frame(s, this.frame).height - 2.4;
      const half = (s: number): number => {
        // Round at its free ends.
        const near = Math.min(before ? 99 : s - from, after ? 99 : to - s);
        return (this.zone(s) === 'terrace' ? 23 : 31) * Math.sqrt(1 - Math.max(0, 1 - near / 34) ** 2.2 * 0.6);
      };
      const strip = new Grounds(path, from, to, (s) => ground(this.zone(s)) ?? 'court', half, low, rng, shadow);
      this.grounds.push(strip);
      this.parts.push({ group: strip.group, from, to });
      this.group.add(strip.group);
      for (let k = i; k <= last; k++) this.plant(this.runs[k] as Run, strip, rng);
      i = last;
    }
  }

  private plant({ zone, from, to }: Run, strip: Grounds, rng: Random): void {
    let k = 0;
    for (let s = from + 7; s < to; s += 11, k++) {
      const [y, half] = [strip.low(s), strip.half(s)];
      for (const side of [-1, 1]) {
        const odd = side > 0 ? 1 : 0;
        if (zone === 'terrace') {
          if (k % 2 === 0) this.cage(s, side * (half - 3), y, 1.05, k + odd * 2, k % 6 === 0);
          else this.put('topiary', s, side * (half - 3), y + 8, side, [1.1, 0.62, 1.1]);
          continue;
        }
        if (zone === 'court') {
          if (k % 3 === 0) {
            this.put('banner', s, side * 17.5, 9.5, side * 0.35, 1.45);
            this.pole(s, side * 17.5, y, 10.6);
          } else if (k % 3 === 1) this.cage(s, side * 18.5, y, 1.25, k + odd, k % 2 === 0);
          else this.put('topiary', s, side * 20, y + 9.5, side, [1.35, 0.74, 1.35]);
          this.put('hedge', s, side * (half - 3), y, PI / 2, 1.15);
          continue;
        }
        // Beds of lamps between low hedges.
        this.cage(s, side * 16.2, y, rng.range(1, 1.3), k * 2 + odd, k % 3 === odd);
        if (k % 2) this.cage(s + 4, side * rng.range(20.5, 22.5), y, rng.range(0.85, 1.1), k + 3);
        else this.put('topiary', s + 3, side * 21.5, y + 9, side, [1.4, 0.7, 1.4]);
        this.put('hedge', s, side * 26.6, y, PI / 2 + rng.range(-0.05, 0.05), 1.1);
        if (zone === 'garden' && k % 4 === 0) {
          this.pole(s + 5, side * 14.6, y, 12);
          this.cage(s + 5, side * 13.6, 3.6, 0.8, k + 1);
        }
      }
    }
    if (zone === 'court') for (const side of [-1, 1]) this.statue(to - 46, side * 19.5, strip.low(to - 46), -side * 0.9);
  }

  /** Of pure gold, and twice as beautiful as in life: she has ordered it herself. */
  private statue(s: number, x: number, y: number, turn: number): void {
    const { assets, path, shadow, quality } = this.c;
    if (!this.gilded) {
      this.gilded = assets.merged('komarula').geometry.clone();
      const all = new Float32Array(this.gilded.getAttribute('position').count * 3);
      const gold = new THREE.Color('#e0a040');
      for (let i = 0; i < all.length; i += 3) gold.toArray(all, i);
      this.gilded.setAttribute('color', new THREE.BufferAttribute(all, 3));
    }
    const mesh = new THREE.Mesh(this.gilded, surface('gold'));
    this.at(s, x, y + 9.4, mesh.position);
    mesh.rotation.y = -path.heading(s) + turn;
    mesh.scale.setScalar(1.75);
    this.group.add(mesh);
    if (quality.shadows) shadow.casters.add(mesh);
    this.put('column', s, x, y - 2.4, 0, [3, 0.42, 3]);
    this.lamp(this.at(s - 5, x * 0.72, y + 3), '#ffc070', 30, 1.4, 0.1, 0);
  }

  // -------------------------------------------------------------------- towers, roofs, spires

  private heights(rng: Random, shadow: SceneryContext['shadow'] | undefined): void {
    const { path } = this.c;
    for (const { zone, from, to, section } of this.runs) {
      if (zone === 'towers') {
        let k = 0;
        for (let s = from + 26; s < to; s += 31, k++) {
          for (const side of [-1, 1]) {
            const thick = (k + (side > 0 ? 1 : 0)) % 2 === 0;
            this.put(thick ? 'tower_a' : 'tower_b', s, side * rng.range(27, 38), rng.range(-46, -28), rng.range(0, 6), rng.range(1, 1.3));
            this.put('turret', s + 14, side * rng.range(17, 20), rng.range(-9, -2), rng.range(0, 6), [1.7, 1.2, 1.7]);
            this.put(thick ? 'tower_b' : 'tower_a', s + 10, side * rng.range(62, 100), rng.range(-50, -20), rng.range(0, 6), rng.range(1.2, 1.7));
          }
          if (k % 3 === 1) {
            const bridge = skyway(path, s, 14.5, 33);
            this.parts.push({ group: bridge, from: s, to: s });
            this.group.add(bridge);
          }
          if (k % 3 === 0) this.cage(s + 6, (k % 2 ? 1 : -1) * 15, -5, 1, k, true);
        }
      } else if (zone === 'roofs') {
        const roof = new Roofs(path, from + 8, to - 10, -(section.height ?? 6) - 3, rng, shadow);
        this.roofs.push(roof);
        this.parts.push({ group: roof.group, from: roof.from, to: roof.to });
        this.group.add(roof.group);
        let k = 0;
        for (let s = roof.from + 14; s < roof.to - 6; s += 17, k++) {
          const side = k % 2 ? 1 : -1;
          this.put('chimney', s, side * 17.5, -3.6 + rng.range(-1.5, 1), rng.range(-0.1, 0.1), 1.15);
          this.vents.push(this.at(s, side * 17.5, -2.6));
          this.put('turret', s + 6, -side * rng.range(19, 25), -6, rng.range(0, 6), [2, 1.2, 2]);
          if (k % 2 === 0) for (const e of [-1, 1]) this.put('tower_a', s, e * rng.range(46, 64), rng.range(-44, -26), rng.range(0, 6), rng.range(1, 1.4));
          if (k % 3 !== 1) continue;
          // A trumpeter sits behind the chimney and blows across the way.
          this.put('trumpet', s + 8, side * 15, -3.4, -side * 0.75, 1.5);
          const p = this.at(s + 11, side * 17, -2.6);
          this.players.push({ s: s + 8, x: side * 13, place: transform(p.x, p.y, p.z, -path.heading(s) - side * 0.75, 2.6, -0.35) });
        }
      } else if (zone === 'duel' || zone === 'last' || zone === 'terrace') {
        // Only the points of the towers reach out of the clouds.
        const terrace = zone === 'terrace';
        for (let s = from + 10; s < to; s += terrace ? 46 : 38) {
          for (const side of [-1, 1]) this.put(rng.pick(['tower_a', 'tower_b']), s + rng.range(-8, 8), side * (terrace ? rng.range(44, 70) : rng.range(24, 62)), rng.range(-62, -44), rng.range(0, 6), rng.range(1, 1.35));
        }
      } else if (zone === 'rise') {
        // Her islands, chained so that nobody can take them away.
        for (let s = from + 60; s < to; s += 26) {
          const [x, y, size] = [(rng.chance(0.5) ? 1 : -1) * rng.range(24, 84), rng.range(-20, 20), rng.range(0.8, 1.5)];
          this.put(rng.pick(['islet_a', 'islet_b', 'islet_c']), s, x, y, rng.range(0, 6.3), size);
          this.put('chain', s, x + 3, y - 4, 0, [1, 3, 1]);
          if (rng.chance(0.6)) this.cage(s, x, y + 2.4 * size, 0.8, Math.round(s));
        }
      }
    }
  }

  /** The palace stands where the story needs it: behind the garden, beside the towers, and below us at the end. */
  private landmark(): THREE.Object3D {
    const { path } = this.c;
    const palace = this.model('palace');
    palace.traverse((node) => (node.frustumCulled = false));
    for (const name of ['palace_prop_a', 'palace_prop_b']) {
      const screw = palace.getObjectByName(name);
      if (screw) this.screws.push(screw);
    }
    const seat = (from: number, to: number, s: number, x: number, y: number, turn: number, size: number): void => {
      const p = this.at(Math.min(path.length, Math.max(0, s)), x, y);
      this.seats.push({ from, to, place: transform(p.x, p.y, p.z, -path.heading(s) + turn, size) });
    };
    const find = (...zones: string[]): Run | undefined => this.runs.find((run) => zones.includes(run.zone));
    const hall = find('salon', 'ballroom');
    const towers = find('towers', 'roofs');
    const free = find('free');
    if (hall) seat(-1, hall.from + 10, hall.from + 74, 58, -4, -0.35, 1.25);
    if (towers) seat(towers.from - 200, (find('hurricane', 'duel') ?? towers).to, towers.to, -104, -8, 0.6, 1.35);
    if (free) seat(free.from - 1000, path.length + 999, free.from + 190, -78, -58, 0.5, 1.3);
    if (this.seats.length === 0) seat(-1, path.length + 999, path.length * 0.6, 90, 10, -0.4, 1.4);
    return palace;
  }

  // --------------------------------------------------------------------------- obstacles

  wallStyle(e: Entity): Partial<WallStyle> {
    const hall = this.hallAt(e.s);
    if (!hall) return { cave: false, light: '#ffc0d8' };
    const f = this.c.path.frame(e.s, this.frame);
    return { cave: false, reach: { side: hall.wide - f.width + 0.6, up: hall.cornice - f.height + 1, down: -hall.floor - f.height + 0.4 }, light: '#ffd0e4', tones: ['#c0c8ff', '#f4f0ff'] };
  }

  floorAt(s: number, x: number): number | null {
    const roof = this.roofs.find((r) => s > r.from && s < r.to);
    return roof ? roof.height(x) + 0.6 : (this.hallAt(s)?.floor ?? null);
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const add = (name: string, scale: readonly [number, number, number], x = 0, y = 0): THREE.Object3D => {
      const o = this.model(name);
      o.scale.set(...scale);
      o.position.set(x, y, 0);
      holder.add(o);
      return o;
    };
    const ground = this.grounds.find((g) => e.s > g.from && e.s < g.to);
    switch (e.look) {
      case 'islet': {
        const k = e.radius * 1.06;
        add(`islet_m${1 + (e.id % 3)}`, [k, k, k], 0, e.radius * 0.27).rotation.y = (e.phase - PI) * 0.22;
        return holder;
      }
      case 'chain': {
        const top = f.height + 13;
        const long = top - Math.max(e.low, -f.height - 10);
        add('chain', [(e.radius * 1.12) / 1.2, long / 12, (e.radius * 1.12) / 1.2], 0, top);
        return holder;
      }
      case 'topiary': {
        // Its pot stands on the ground, her head looks over everything.
        const low = ground ? ground.low(e.s) : -f.height - 9;
        const k = (f.height + 1.4 - low) / 21.6;
        add('topiary', [e.radius, k, e.radius], 0, low + 13 * k).rotation.y = (e.id % 5) * 0.2 - 0.4;
        return holder;
      }
      case 'column': {
        const hall = this.hallAt(e.s);
        const [low, high] = hall ? [hall.floor, hall.cornice + 3.2] : [-13, 13];
        add('column', [e.radius, (high - low) / 26, e.radius], 0, (low + high) / 2);
        return holder;
      }
      case 'turret':
        add('turret', [e.radius, 1, e.radius]).rotation.y = e.phase;
        return holder;
      case 'cage': {
        const k = e.radius / 2.1;
        const o = add('lampcage', [k, k * 0.76, k], 0, -3.05 * k * 0.76);
        o.traverse((n) => {
          if (n instanceof THREE.Mesh && (n.material as THREE.ShaderMaterial).name === 'glow') n.material = lampGlow(LIGHTS[e.id % LIGHTS.length] as string);
        });
        add('chain', [0.26, (f.height + 16) / 12, 0.26], 0, f.height + 18);
        holder.userData.gait = 'hang';
        return holder;
      }
      case 'curler':
        add('curler', [e.radius * 0.86, e.radius, e.radius]);
        holder.userData.gait = 'roll';
        return holder;
      case 'garland': {
        const wide = f.width + 4;
        add('garland', [wide / 12, 1, 1]);
        const [low, high] = [ground ? ground.low(e.s) : -f.height - 6, f.height + 8];
        for (const side of [-1, 1]) add('column', [0.34, (high - low) / 26, 0.34], side * (wide + 0.4), (high + low) / 2);
        return holder;
      }
      default:
        return null;
    }
  }

  // ----------------------------------------------------------------------------- moments

  override cue(name: string, flight: Flight): void {
    if (name === 'thunder') this.strike(flight.s + 120, true);
    else if (name === 'cow') this.home.start();
    else if (name === 'hurricane') {
      this.c.sound('thunder_a', { gain: 0.6, rate: 0.55 });
      this.strike(flight.s + 90, false);
    } else if (name === 'free') {
      this.free = 0;
      this.c.sky.look(CLEAR);
      this.c.sound('light', { gain: 0.9 });
      this.c.sound('correct_big', { gain: 0.5, delay: 0.4 });
      // Every cage within sight bursts open.
      for (let k = 0; k < 12; k++) {
        this.at(flight.s + 20 + k * 9, (k % 2 ? 1 : -1) * (13 + (k % 4) * 5), -8 + (k % 3) * 4, v);
        this.sparks.burst({ position: v, count: 26, colors: [LIGHTS[k % LIGHTS.length] as string, '#ffffff', '#ffe8b0'], velocity: w.set(0, 16, 0), spread: 13, size: 0.75, life: 2.2, gravity: -3, power: 1.5 }, G.uTime.value);
      }
    }
  }

  /** A bolt beside the way, never closer than the towers; in calm mode only the clouds glow. */
  private strike(s: number, close: boolean): void {
    const { gentle, path } = this.c;
    const side = Math.random() < 0.5 ? 1 : -1;
    const at = Math.min(s, path.length);
    const x = side * (close ? 46 : 80 + Math.random() * 120);
    this.at(at, x, 10, w);
    this.flashes.fire(w, gentle ? 0.4 : close ? 1.6 : 1, gentle ? 2.4 : 0.8);
    if (gentle) return;
    const bolt = this.bolts[cloudsOf(this.zone(at)) === CLOUDS.fight ? 1 : 0];
    if (!bolt.mesh.visible) bolt.strike(this.at(at, x, 90, v), this.at(at, x + (Math.random() - 0.5) * 40, -40, w), close ? 1 : 0.7);
    this.c.sound(close ? 'lightning' : 'thunder_a', { gain: close ? 0.6 : 0.3, delay: close ? 0.1 : 0.7, pan: side * 0.6 });
    if (close) this.c.sound('thunder_b', { gain: 0.5, delay: 0.4, pan: side * 0.4 });
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const { post, path, sky } = this.c;
    const t = G.uTime.value;
    const { smoothstep } = THREE.MathUtils;
    const hall = this.halls.find(({ hall: h }) => s > h.from - 4 && s < h.to - 2);
    let zone = this.zone(Math.min(path.length - 1, s + 10));
    // The light of a hall begins behind its gate.
    if (!hall && zone in HALLS) zone = 'terrace';
    const won = this.free >= 0;
    if (won) this.free += dt;
    blendMood((won ? MOODS.free : (MOODS[hall?.zone ?? zone] ?? MOODS.rise)) as Mood, 1 - Math.exp(-dt * (hall ? 2.4 : won ? 0.8 : 1.1)), post);
    for (const part of this.parts) part.group.visible = s > part.from - 430 && s < part.to + 26;

    const k = 1 - Math.exp(-dt * 0.9);
    const colors = won ? CLOUDS.free : cloudsOf(zone);
    this.clouds.tint(colors, k);
    this.sea.tint(colors, k);
    const f = path.frame(s, this.frame);
    v.set(f.tx, f.ty, f.tz);
    const [open, lit] = won ? [smoothstep(this.free, 1, 7), smoothstep(this.free, 5, 17)] : [0, 0];
    this.sea.open = open;
    this.clouds.thin = open * 0.72;
    this.dusk.power = 0.5 * (1 - open);
    this.lights.update(won ? this.free : -1, camera.position, v);
    this.valley.update(open, lit, this.level - 250, camera);
    this.sea.update(camera, this.level);
    this.clouds.update(dt, camera);
    if (won) sky.phase = THREE.MathUtils.damp(sky.phase, 1, 0.7, dt);

    if (this.tunnel) {
      this.tunnel.group.visible = this.runs.some((run) => inCloud(run.zone) && s > run.from - 260 && s < run.to + 60);
      if (this.tunnel.group.visible) this.tunnel.update(s, dt, w.set(0, 0.8, 0).addScaledVector(v, 0.45).normalize());
    }
    this.whirl?.update(dt, t, s, camera);
    this.flashes.update(dt);
    for (const bolt of this.bolts) bolt.update(dt);
    if (!won) this.thunder(dt, s, zone, flight.challenge !== null || hall !== undefined);

    const seat = this.seats.findIndex((one) => s > one.from && s < one.to);
    if (seat !== this.seat && seat >= 0) {
      this.seat = seat;
      (this.seats[seat] as { place: THREE.Matrix4 }).place.decompose(this.palace.position, this.palace.quaternion, this.palace.scale);
    }
    this.palace.visible = seat >= 0 && !hall;
    for (const screw of this.screws) screw.rotation.z += dt * 6;
    this.ball.update(t, dt, flight, this.sparks);
    for (const p of this.vents) {
      if (Math.random() > dt * 4 || p.distanceToSquared(camera.position) > 160 * 160) continue;
      this.sparks.burst({ position: p, count: 1, colors: ['#b098c8', '#7a6498'], velocity: w.set(0, 5, 0), spread: 1.6, size: 2.7, life: 1.7, power: 0.2 }, t);
    }
    this.home.update(dt, t, flight, camera);
    if (won) this.celebrate(dt, t, s);
  }

  private thunder(dt: number, s: number, zone: string, quiet: boolean): void {
    this.nextBolt -= dt;
    if (this.nextBolt > 0) return;
    const { gentle } = this.c;
    this.nextBolt = (gentle ? 4 : 2.4) + Math.random() * 4;
    if (zone === 'hurricane' && this.tunnel) {
      this.tunnel.at(s + 40 + Math.random() * 110, Math.random(), 1.12, w);
      this.flashes.fire(w, gentle ? 0.4 : 1, gentle ? 2.2 : 0.7);
    } else if (!quiet) this.strike(s + 170 + Math.random() * 150, false);
  }

  /** Lights stream out of the palace, and there are fireworks for the Wild Patrol. */
  private celebrate(dt: number, t: number, s: number): void {
    const { path, gentle } = this.c;
    if (this.palace.visible && this.free < 16 && Math.random() < dt * 22) {
      v.set((Math.random() - 0.5) * 60, 8 + Math.random() * 60, (Math.random() - 0.5) * 30).applyMatrix4(this.palace.matrixWorld);
      this.sparks.burst({ position: v, count: 3, colors: [LIGHTS[Math.floor(Math.random() * LIGHTS.length)] as string, '#fff0c0'], velocity: w.set(0, 15, 0), spread: 4, size: 1.5, life: 2.4, gravity: -2, power: 1.2 }, t);
    }
    this.nextRocket -= dt;
    if (this.nextRocket > 0) return;
    this.nextRocket = (gentle ? 1.5 : 0.6) + Math.random() * 0.7;
    const side = Math.random() < 0.5 ? 1 : -1;
    this.at(Math.min(s + 80 + Math.random() * 90, path.length), side * (18 + Math.random() * 50), 8 + Math.random() * 34, v);
    const colors = [['#ff6fae', '#ffd1e6'], ['#6dffc9', '#ffffff'], ['#ffc64d', '#fff3cf'], ['#7d9bff', '#ffffff']][Math.floor(Math.random() * 4)] as string[];
    this.sparks.burst({ position: v, count: gentle ? 40 : 80, colors, spread: 24, size: 0.9, life: 1.9, gravity: 5, shape: Math.random() < 0.35 ? 1 : 0, power: gentle ? 0.9 : 1.6 }, t);
    this.c.sound('star', { gain: 0.25, pan: side * 0.4 });
  }

  override dispose(): void {
    super.dispose();
    this.tunnel?.dispose();
    this.whirl?.dispose();
    this.ball.dispose();
    this.gilded?.dispose();
  }
}
