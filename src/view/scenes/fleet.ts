import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent } from '../../game/types';
import { lightShaft } from '../air';
import type { Assets } from '../assets';
import { Sparks } from '../effects';
import { dressActor } from '../film';
import { G } from '../globals';
import { Mesher, tones } from '../mesher';
import { STUFF } from '../openings';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { surface } from '../surface';
import type { WallStyle } from '../walls';
import { Copies, takeOff } from './copies';
import { BAY, type Cabin, Deck, fins, Hold, pipes } from './hull';
import { between, Clouds, cloudscape, CloudSea, FirstLight, Flashes, type Hour, type Puff } from './skies';
import { Cow } from './stracena';

/** Flight 15: the striped airships of the Countess between steel-blue clouds, and the inside of the largest of them. */

const NIGHT: Hour = {
  mood: {
    ambientTop: '#6684d4', ambientBottom: '#4a4680', moon: '#e6eeff', moonPower: 1.3, hazeLow: '#5674ac', hazeHigh: '#2c4486', hazeMoon: '#5c78ac',
    haze: 0.0021, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.04,
  },
  sky: { zenith: '#06103a', middle: '#1c3a7e', horizon: '#6488bc', milky: '#a8b8ff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0, stars: 1, clouds: 0.45, moonSize: 0.1 },
  clouds: { light: '#bcd2f4', dark: '#1c3064', glow: '#3c3260' },
  light: 0.35,
};
/** Near the palace the sky turns red like velvet. */
const VELVET: Hour = {
  mood: {
    ambientTop: '#7a78cc', ambientBottom: '#6a3f74', moon: '#ffeaf0', moonPower: 1.2, hazeLow: '#7a5c98', hazeHigh: '#3a3a80', hazeMoon: '#86628c',
    haze: 0.0018, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.05,
  },
  sky: { zenith: '#0a0c3c', middle: '#33327e', horizon: '#94609c', milky: '#b8a8ff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0, stars: 1, clouds: 0.45, moonSize: 0.1 },
  clouds: { light: '#cfc4f4', dark: '#2a2864', glow: '#7a3460' },
  light: 0.75,
};
/** Below deck. */
const ENGINE: Partial<Mood> = { ambientTop: '#a8705a', ambientBottom: '#7a4034', moonPower: 0.45, hazeLow: '#4a2824', hazeHigh: '#3c2430', hazeMoon: '#000000', haze: 0.0055, exposure: 1.12 };
const STORE: Partial<Mood> = { ambientTop: '#8c7484', ambientBottom: '#5a4440', moonPower: 0.5, hazeLow: '#32262e', hazeHigh: '#2a2234', hazeMoon: '#000000', haze: 0.005, exposure: 1.1 };
const KITCHEN: Partial<Mood> = { ambientTop: '#92808c', ambientBottom: '#6c4c4c', moonPower: 0.4, hazeLow: '#4c3438', hazeHigh: '#3e2e42', hazeMoon: '#000000', haze: 0.0048, exposure: 1.04 };

const BELOW: Readonly<Record<string, { cabin: Cabin; mood: Partial<Mood> }>> = {
  engine: {
    mood: ENGINE,
    cabin: { wide: 15.8, floor: -6, roof: 9.6, low: ['#7c4a40', '#6c4240', '#8a5444'], high: ['#5c6480', '#525a76', '#66708c'], ground: ['#6e5a56', '#7a645c', '#645250'], above: ['#4c4a66', '#565470'], rib: '#9a4a34' },
  },
  hold: {
    mood: STORE,
    cabin: { wide: 16.6, floor: -6, roof: 9.2, low: ['#a8794e', '#96693f', '#b4865a'], high: ['#b58a60', '#a47a52', '#c49a6e'], ground: ['#8c6a4a', '#9a7652', '#7f5f42'], above: ['#8a6848', '#7c5c40'], rib: '#74482c' },
  },
  galley: {
    mood: KITCHEN,
    cabin: { wide: 17.4, floor: -6, roof: 9.6, low: ['#c03a4c', '#b03044', '#cc4656'], high: ['#d2ba92', '#c4aa82', '#dcc69e'], ground: ['#a8845e', '#96734f', '#b4906a'], above: ['#c4ac88', '#b69e7c'], rib: '#94303c' },
  },
};
const inShip = (zone: string): boolean => zone in BELOW;

const PI = Math.PI;
const helper = new THREE.Object3D();
const matrix = new THREE.Matrix4();
const other = new THREE.Matrix4();
const v = new THREE.Vector3();
const w = new THREE.Vector3();

export class FleetScenery extends LevelScenery {
  private readonly flashes = new Flashes(3);
  private readonly clouds: Clouds;
  private readonly sea: CloudSea;
  private readonly light: FirstLight;
  private readonly sparks = new Sparks(1100);
  private readonly level: number;
  private readonly armada: Armada;
  private readonly boats: Gunboats;
  private readonly mines: Mines;
  private readonly rooms: Room[] = [];
  private readonly decks: Deck[] = [];
  private readonly flagship: Flagship;
  private readonly palace: THREE.Object3D;
  private readonly beams: { mesh: THREE.Mesh; s: number; phase: number }[] = [];
  private hour = NIGHT;
  private told = -99;

  constructor(context: SceneryContext) {
    super(context, 60, 430, 110);
    const { path, assets, quality } = context;
    const rng = new Random('fleet');
    let lowest = Infinity;
    for (let s = 0; s <= path.length; s += 20) lowest = Math.min(lowest, path.frame(s, this.frame).py);
    this.level = lowest - 46;
    const amount = Math.max(0.5, Math.min(1.15, quality.density));

    const ships = this.formations(rng);
    this.armada = new Armada(assets, path, ships);
    this.boats = new Gunboats(assets, path, this.guns(rng));
    this.mines = new Mines(assets, path, this.field(rng, amount));
    this.belowDeck();
    this.onDeck(rng);
    this.searchlights(ships);
    this.rings();
    this.flagship = new Flagship(this);

    this.palace = this.model('palace');
    const far = path.frame(path.length, this.frame);
    const middle = this.at(path.length, 0, 0).addScaledVector(v.set(far.tx, 0, far.tz), 215);
    this.palace.position.copy(middle).add(w.set(far.rx * 34, -6, far.rz * 34));
    this.palace.rotation.y = -path.heading(path.length) + 0.25;
    this.palace.scale.setScalar(1.9);
    this.palace.traverse((node) => (node.frustumCulled = false));

    const puffs: Puff[] = cloudscape(path, rng, this.level, amount);
    // The palace rises out of a bank of clouds.
    for (let i = 0; i < 80 * amount; i++) {
      const a = rng.range(0, PI * 2);
      const r = rng.range(25, 120);
      puffs.push({ p: new THREE.Vector3(this.palace.position.x + Math.cos(a) * r, this.palace.position.y - 46 - rng.range(0, 26), this.palace.position.z + Math.sin(a) * r), size: rng.range(16, 34), lift: rng.range(0.2, 0.9) });
    }
    this.clouds = new Clouds(puffs, this.flashes, NIGHT.clouds);
    this.sea = new CloudSea(this.flashes, NIGHT.clouds);
    const heading = path.heading(path.length * 0.6) + 0.7;
    this.light = new FirstLight('#ffb89a', '#c87aa8', new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading)), 0.4);
    this.group.add(this.sea.mesh, this.clouds.mesh, this.light.mesh, this.sparks.mesh, this.armada.group, this.boats.group, this.mines.group, this.flagship.group, this.palace, ...this.rooms.map((r) => r.group), ...this.decks.map((d) => d.group));
    this.finish();
    context.sky.mesh.visible = true;
    this.moonAt(path.length * 0.5, -24, 25);
    this.tellTime(0);
    blendMood(this.hour.mood, 1, context.post);
  }

  private tellTime(s: number): void {
    this.told = s;
    this.hour = between(NIGHT, VELVET, THREE.MathUtils.smoothstep(s / this.c.path.length, 0.62, 0.95));
    this.c.sky.look(this.hour.sky);
    this.sea.tint(this.hour.clouds, 1);
    this.clouds.tint(this.hour.clouds, 1);
    this.light.power = this.hour.light;
  }

  // ------------------------------------------------------------------------------ the ships

  /** They fly in neat rows: each part of the flight has its own formation, and far away there are always more. */
  private formations(rng: Random): Ship[] {
    const { path, level } = this.c;
    const ships: Ship[] = [];
    const add = (s: number, x: number, y: number, size: number, turn: number, pace = 0): void => void ships.push({ s, x, y, size, turn, pace, phase: rng.range(0, 6.3) });
    level.sections.forEach((section, i) => {
      const start = path.starts[i] as number;
      const { zone, length } = section;
      const width = section.width ?? 11;
      if (zone === 'patrol') {
        // Wedges that come towards us, high above and far below.
        for (let k = 0; k * 150 < length; k++) {
          const s = start + 120 + k * 150;
          const [y, step] = k % 2 ? [-24, -3] : [26, 3];
          add(s, 0, y, 1.2, 0, 0.35);
          for (let n = 1; n < 4; n++) for (const side of [-1, 1]) add(s + n * 24, side * n * 27, y - step * n, 1.1, 0, 0.35);
        }
      } else if (zone === 'escort') {
        // One column comes, one goes with us.
        for (let s = start + 40; s < start + length; s += 66) {
          add(s, -(width + 17), -3 + (Math.round(s / 66) % 2) * 9, 1.15, 0.12, 0.3);
          add(s + 33, width + 18, 6 - (Math.round(s / 66) % 2) * 9, 1.15, PI - 0.1, -0.3);
        }
      } else if (zone === 'broadside') {
        for (let s = start + 30; s < start + length; s += 64) for (const side of [-1, 1]) add(s, side * (width + 38), side * 3 - 2, 1.5, side > 0 ? 0 : PI);
      } else if (zone === 'calm') {
        for (const side of [-1, 1]) add(start + length * 0.75 + side * 14, side * 46, 14 - side * 5, 1.3, side * 0.5, 0.2);
      }
      for (const spawn of section.spawn ?? []) {
        const s = start + spawn.at;
        if (spawn.kind === 'rotor' && zone === 'props' && spawn.x && Math.abs(spawn.x) > 2) {
          // The propeller at its side belongs to a ship that flies ahead of us.
          add(s + 13, Math.sign(spawn.x) * (width + 13), 2.5, 1.7, PI);
        } else if (spawn.kind === 'post' && spawn.look === 'anchor') {
          // Every second anchor hangs from a ship right above us.
          if (Math.round(spawn.at / 32) % 2) add(s, spawn.x, 31, 1.15, PI / 2 + (spawn.x > 0 ? 0.25 : -0.25));
        } else if (spawn.kind === 'post' && spawn.look === 'mast' && zone === 'broadside') add(s + 5, spawn.x, -17, 1.4, spawn.x > 0 ? 0.35 : PI - 0.35);
        else if (spawn.kind === 'door') {
          // The secret store: a ship that touches the way with its nose only.
          const side = Math.sign(spawn.x) || 1;
          add(s + 27, spawn.x + side * 14, spawn.y - 1, 1.35, side * 0.42 * -1);
        }
      }
      // Far away.
      if (zone !== 'free' && !inShip(zone)) {
        for (let s = start; s < start + length; s += 46) {
          const side = rng.chance(0.5) ? 1 : -1;
          add(s + rng.range(-14, 14), side * rng.range(84, 210), rng.range(-26, 58), rng.range(1, 1.7), rng.pick([0, PI]) + rng.range(-0.3, 0.3), rng.range(-0.3, 0.3));
        }
      }
    });
    return ships.filter((ship) => ship.s < path.length);
  }

  /** A gunboat stands where cannonballs come from; others fly along. */
  private guns(rng: Random): Boat[] {
    const { path, level } = this.c;
    const boats: Boat[] = [];
    level.sections.forEach((section, i) => {
      const start = path.starts[i] as number;
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'ball' || spawn.look !== 'cannonball' || !spawn.cross) continue;
        const side = Math.sign(spawn.x) || 1;
        boats.push({ s: start + spawn.at, x: spawn.x + side * 3.6, y: spawn.y + 1.6, turn: (-side * PI) / 2, pace: 0, shot: -9, phase: rng.range(0, 6.3) });
      }
      if (section.zone === 'escort' || section.zone === 'flagship') {
        for (let s = start + 50; s < start + section.length; s += 58) {
          const side = Math.round(s / 58) % 2 ? 1 : -1;
          boats.push({ s, x: side * rng.range(18, 24), y: rng.range(-9, 9), turn: PI + side * 0.2, pace: -0.45, shot: -9, phase: rng.range(0, 6.3) });
        }
      }
    });
    return boats;
  }

  /** Sour balloons as far as the eye can see. */
  private field(rng: Random, amount: number): Float[] {
    const { path, level } = this.c;
    const list: Float[] = [];
    level.sections.forEach((section, i) => {
      const start = path.starts[i] as number;
      const often = section.zone === 'mines' ? 25 : section.zone === 'patrol' ? 3 : 0;
      for (let k = 0; k < (section.length / 100) * often * amount; k++) {
        const s = start + rng.range(-50, section.length + 40);
        const x = (rng.chance(0.5) ? 1 : -1) * ((section.width ?? 11) + 4 + rng.next() ** 1.6 * 62);
        list.push({ s, x, y: rng.range(-24, 24), size: rng.range(1.5, 2.5), phase: rng.range(0, 6.3) });
      }
      if (section.zone !== 'mines') return;
      for (let k = 0; k < (section.length / 100) * 7 * amount; k++) {
        list.push({ s: start + rng.range(0, section.length), x: rng.range(-12, 12), y: (rng.chance(0.5) ? 1 : -1) * rng.range(12, 26), size: rng.range(1.5, 2.3), phase: rng.range(0, 6.3) });
      }
    });
    return list;
  }

  /** Cones of light that look for bats, below the ships of the formations. */
  private searchlights(ships: readonly Ship[]): void {
    let last = -200;
    for (const ship of ships) {
      if (Math.abs(ship.x) > 60 || Math.abs(ship.x) < 20 || ship.s < last + 95) continue;
      const zone = this.zone(Math.max(0, ship.s));
      if (zone !== 'patrol' && zone !== 'escort' && zone !== 'broadside') continue;
      last = ship.s;
      const beam = lightShaft('#cfe0ff', 0.8, 8.5, 74, 0.55);
      this.at(ship.s, ship.x, ship.y - 8.5 * ship.size, beam.position);
      this.group.add(beam);
      this.beams.push({ mesh: beam, s: ship.s, phase: ship.phase });
    }
  }

  /** The large propellers in the middle of the way turn in striped rings that hang from ships. */
  private rings(): void {
    const { path, level } = this.c;
    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'rotor' || spawn.look !== 'propeller' || Math.abs(spawn.x ?? 0) > 1) continue;
        const s = (path.starts[i] as number) + spawn.at;
        // Its inner edge lies outside of the corners of the corridor.
        const r = Math.max(Math.hypot(section.width ?? 11, section.height ?? 6) + 1.2, spawn.long + 2);
        const g = new THREE.TorusGeometry(r, 0.85, 10, 64);
        const color = new Float32Array(g.getAttribute('position').count * 3);
        const place = g.getAttribute('position');
        const [red, cream] = [new THREE.Color('#d02a48'), new THREE.Color('#ffdcaa')];
        for (let k = 0; k < place.count; k++) (Math.floor((Math.atan2(place.getY(k), place.getX(k)) / PI + 1.0001) * 12) % 2 ? red : cream).toArray(color, k * 3);
        g.setAttribute('color', new THREE.BufferAttribute(color, 3));
        const ring = new THREE.Mesh(g, surface('cap'));
        ring.userData.own = true;
        this.at(s - 0.4, 0, 0, ring.position);
        ring.rotation.y = -path.heading(s);
        this.group.add(ring);
        for (const x of [-r * 0.62, r * 0.62]) {
          const p = this.at(s, x, 40);
          this.scatter.add('chain', s, transform(p.x, p.y, p.z, 0, [0.7, (40 - r * 0.78) / 12, 0.7]));
        }
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * PI * 2 + 0.3;
          this.glows.push({ position: this.at(s - 1.2, Math.cos(a) * r, Math.sin(a) * r), size: 3.4, color: new THREE.Color('#ffb060') });
        }
      }
    });
  }

  // ---------------------------------------------------------------------------- below deck

  /** All rooms of a ship that follow each other: from the hatch at the stern to the one at the bow. */
  private belowDeck(): void {
    const { level, path } = this.c;
    const { sections } = level;
    for (let i = 0; i < sections.length; i++) {
      if (!inShip((sections[i] as { zone: string }).zone)) continue;
      let end = i;
      while (end + 1 < sections.length && inShip((sections[end + 1] as { zone: string }).zone)) end++;
      const hatches: number[] = [];
      for (let k = i; k <= end; k++) for (const spawn of sections[k]?.spawn ?? []) if (spawn.kind === 'wall' && spawn.look === 'hull') hatches.push((path.starts[k] as number) + spawn.at);
      const begin = path.starts[i] as number;
      const stop = (path.starts[end] as number) + (sections[end] as { length: number }).length;
      const first = hatches[0];
      const last = hatches[hatches.length - 1];
      const from = first !== undefined && first < begin + 120 ? first + 0.8 : begin + 14;
      const to = last !== undefined && last > from + 60 ? last - 0.8 : stop - 14;
      const parts = sections.slice(i, end + 1).map((section, k) => ({ zone: section.zone, from: Math.max(from, path.starts[i + k] as number), to: Math.min(to, (path.starts[i + k] as number) + section.length) }));
      const room = new Room(this, from, to, parts);
      this.rooms.push(room);
      for (const s of hatches.length ? [from - 1, to + 1] : []) {
        const f = path.frame(s, this.frame);
        const back = s < (from + to) / 2;
        const m = transform(f.px, f.py, f.pz, -path.heading(s) + (back ? 0 : PI), 1);
        this.group.add(fins(m.multiply(other.makeTranslation(0, 0, -7)), 24, 14));
      }
      i = end;
    }
  }

  private onDeck(rng: Random): void {
    const { level, path, shadow, quality } = this.c;
    level.sections.forEach((section, i) => {
      if (section.zone !== 'deck') return;
      const start = path.starts[i] as number;
      const deck = new Deck(path, start + 14, start + section.length - 30, -(section.height ?? 5.6) - 1.5, rng, quality.shadows ? shadow : undefined);
      this.decks.push(deck);
      const y = deck.floor;
      const put = (model: string, s: number, x: number, turn: number, size: number, up = 0): void => {
        const p = this.at(s, x, y + up);
        this.put(model, s, transform(p.x, p.y, p.z, -path.heading(s) + turn, size));
      };
      for (let s = deck.from + 60; s < deck.to - 40; s += 24) {
        for (const side of [-1, 1]) {
          const edge = deck.half(s) - 2.6;
          if (edge < 14.5) continue;
          const k = Math.round((s - deck.from) / 24) + (side > 0 ? 2 : 0);
          if (k % 3 === 0) put('cannon', s, side * (edge - 0.6), (side * PI) / 2, 1.25);
          else if (k % 3 === 1) {
            put(rng.pick(['barrel', 'crate']), s, side * edge, rng.range(0, 6), 1.3, 1.25);
            put('coil', s + 5, side * (edge - 0.5), rng.range(0, 6), 1);
          } else {
            put('funnel', s, side * (edge - 0.4), PI, 1.1);
            this.smoke.push(this.at(s, side * (edge - 0.4), y + 6.4));
          }
          const p = this.at(s + 12, side * deck.half(s + 12), y + 5.6);
          this.scatter.add('lantern_a', s, transform(p.x, p.y, p.z, 0, 1.7));
          if (s % 48 < 24) this.lamp(p.clone().setY(p.y - 1.4), '#ffb060', 30, 1.1, 0.15, 6);
          else this.glows.push({ position: p.clone().setY(p.y - 1.4), size: 5, color: new THREE.Color('#ffb060') });
        }
      }
      for (const [share, side] of [[0.3, 1], [0.62, -1]] as const) {
        const s = deck.from + (deck.to - deck.from) * share;
        const p = this.at(s, side * 16.4, y);
        const m = transform(p.x, p.y, p.z, -path.heading(s) - (side * PI) / 2, 1);
        this.scatter.add('deckhouse', s, m);
        this.lamp(this.at(s, side * 11.8, y + 3), '#ffb25a', 26, 1.2, 0.1, 0);
      }
      // Laundry between the masts.
      const masts = (section.spawn ?? []).filter((spawn) => spawn.kind === 'post' && spawn.look === 'mast');
      for (let k = 0; k + 1 < masts.length; k += 2) {
        const s = start + ((masts[k] as { at: number }).at + (masts[k + 1] as { at: number }).at) / 2;
        const p = this.at(s, 0, (section.height ?? 5.6) + 4);
        this.scatter.add('socks', s, transform(p.x, p.y, p.z, -path.heading(s) + 0.12, 1.3));
      }
    });
  }
  /** Where smoke rises from funnels. */
  private readonly smoke: THREE.Vector3[] = [];

  // --------------------------------------------------------------------------- obstacles

  wallStyle(_e: Entity): Partial<WallStyle> {
    return { cave: false, light: '#ffc070', tones: ['#c02a48', '#f2cfa0'] };
  }

  floorAt(s: number, _x: number): number | null {
    const deck = this.decks.find((d) => s > d.from && s < d.to);
    if (deck) return deck.floor;
    const zone = this.zone(s);
    return inShip(zone) ? (BELOW[zone] as { cabin: Cabin }).cabin.floor : null;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    switch (e.look) {
      case 'mast': {
        const o = this.model('mast');
        o.scale.set(e.radius, 1, e.radius);
        holder.add(o);
        return holder;
      }
      case 'rope': {
        const wide = f.width + 3.5;
        const o = this.model('bunting');
        o.scale.set(wide / 12, 1, 1);
        o.position.y = 0.1;
        holder.add(o);
        for (const side of [-1, 1]) {
          const pole = this.model('mast');
          pole.scale.set(0.5, 0.62, 0.5);
          pole.position.set(side * (wide + 0.3), 0, 0);
          holder.add(pole);
        }
        return holder;
      }
      default:
        return null;
    }
  }

  // ----------------------------------------------------------------------------- moments

  override cue(name: string): void {
    if (name === 'flagship') this.flagship.appear();
    else if (name === 'leak') this.flagship.leak();
    else if (name === 'bow') this.c.sound('jet_steam', { gain: 0.5, rate: 0.8 });
  }

  override event(event: FlightEvent, flight: Flight): void {
    if (event.type !== 'warn') return;
    const e = flight.entities.find((o) => o.id === event.id);
    if (e?.look === 'cannonball' && e.cross) this.boats.fire(e.s, Math.sign(e.baseX), this.sparks);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const { post, path } = this.c;
    const t = G.uTime.value;
    if (Math.abs(s - this.told) > 25) this.tellTime(s);
    const room = this.rooms.find((r) => s > r.from - 5 && s < r.to - 3);
    const below = room ? BELOW[this.zone(Math.min(path.length - 1, s + 8))] : undefined;
    blendMood(below ? { ...this.hour.mood, ...below.mood } : this.hour.mood, 1 - Math.exp(-dt * (room ? 2.6 : 1.3)), post);
    this.flashes.update(dt);
    this.sea.update(camera, this.level);
    this.clouds.update(dt, camera);
    this.armada.update(t, s);
    this.boats.update(t, s);
    this.mines.update(t, s);
    for (const r of this.rooms) r.update(dt, t, s, camera, this.sparks);
    for (const deck of this.decks) deck.group.visible = s > deck.from - 420 && s < deck.to + 30;
    for (const beam of this.beams) {
      const near = beam.s > s - 30 && beam.s < s + 330 && !room;
      beam.mesh.visible = near;
      if (!near) continue;
      // Slowly over the clouds, ahead of the ship and back.
      const f = path.frame(beam.s, this.frame);
      const a = 0.62 * Math.sin(t * 0.34 + beam.phase);
      v.set(f.rx * a - f.tx * 0.5 * Math.cos(t * 0.21 + beam.phase), -1, f.rz * a - f.tz * 0.5 * Math.cos(t * 0.21 + beam.phase)).normalize();
      beam.mesh.quaternion.setFromUnitVectors(w.set(0, -1, 0), v);
    }
    for (const p of this.smoke) {
      if (Math.random() > dt * 5 || p.distanceToSquared(camera.position) > 170 * 170) continue;
      this.sparks.burst({ position: p, count: 1, colors: ['#8a92b8', '#6a7098'], velocity: v.set(0, 5, 0), spread: 1.6, size: 2.6, life: 1.7, power: 0.22 }, t);
    }
    this.palace.visible = s > path.length - 1050;
    this.flagship.update(dt, t, flight, this.sparks);
  }

  // For the rooms and the flagship.
  get context(): SceneryContext {
    return this.c;
  }

  dressed(name: string): THREE.Object3D {
    return this.model(name);
  }

  place(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    return this.at(s, x, y, out);
  }

  /** Unless it would stand in the way. */
  put(model: string, s: number, place: THREE.Matrix4): boolean {
    if (this.inTheWay(model, s, place) > 0) return false;
    this.scatter.add(model, s, place);
    return true;
  }

  shining(position: THREE.Vector3, color: string, radius: number, power: number, flicker: number, halo: number): void {
    this.lamp(position, color, radius, power, flicker, halo);
  }

  override dispose(): void {
    super.dispose();
    this.armada.dispose();
    this.boats.dispose();
    this.mines.dispose();
    for (const room of this.rooms) room.dispose();
  }
}

// ----------------------------------------------------------------------------------- airships

interface Ship {
  s: number;
  x: number;
  y: number;
  size: number;
  /** 0 = its nose points to the one who comes, PI = it flies ahead of him. */
  turn: number;
  /** How much farther away it is than its place: above 0 it comes towards us, below 0 it goes with us. */
  pace: number;
  phase: number;
}

class Armada {
  readonly group = new THREE.Group();
  private readonly near: Copies;
  private readonly far: Copies;
  private readonly screws: Copies;
  private readonly hubs: THREE.Matrix4[];

  constructor(
    assets: Assets,
    private readonly path: FlightPath,
    private readonly ships: readonly Ship[],
  ) {
    this.hubs = Object.values(takeOff(assets, 'airship', { airship_prop_a: 'airship_screw', airship_prop_b: 'airship_screw_b' }));
    this.near = new Copies(assets.parts('airship_body'), Math.min(9, ships.length));
    const melted = assets.merged('airship_body');
    this.far = new Copies([melted], Math.min(34, ships.length));
    this.screws = new Copies(assets.parts('airship_screw'), Math.min(18, ships.length * 2));
    this.group.add(this.near.group, this.far.group, this.screws.group);
  }

  update(t: number, s: number): void {
    for (const copies of [this.near, this.far, this.screws]) copies.begin();
    for (const ship of this.ships) {
      const at = ship.s + ship.pace * (ship.s - s);
      const ahead = at - s;
      if (ahead < -34 || ahead > 440) continue;
      this.path.point(at, ship.x, ship.y + Math.sin(t * 0.5 + ship.phase) * 0.9, helper.position);
      helper.rotation.set(0.02 * Math.sin(t * 0.37 + ship.phase), -this.path.heading(at) + ship.turn, 0.035 * Math.sin(t * 0.6 + ship.phase * 2), 'YXZ');
      helper.scale.setScalar(ship.size * THREE.MathUtils.smoothstep(440 - ahead, 0, 40));
      helper.updateMatrix();
      if (ahead > 150 || Math.abs(ship.x) > 120 || this.near.full) {
        this.far.add(helper.matrix);
        continue;
      }
      this.near.add(helper.matrix);
      for (const hub of this.hubs) this.screws.add(matrix.multiplyMatrices(helper.matrix, hub).multiply(other.makeRotationZ(t * 9 + ship.phase)));
    }
    for (const copies of [this.near, this.far, this.screws]) copies.end();
  }

  dispose(): void {
    for (const copies of [this.near, this.far, this.screws]) copies.dispose();
  }
}

// ----------------------------------------------------------------------------------- gunboats

interface Boat {
  s: number;
  x: number;
  y: number;
  turn: number;
  pace: number;
  /** When it fired last. */
  shot: number;
  phase: number;
}

const BOAT = 1.15;

class Gunboats {
  readonly group = new THREE.Group();
  private readonly hulls: Copies;
  private readonly screws: Copies;
  private readonly crew: Copies;
  private readonly hub: THREE.Matrix4;
  private readonly seat = new THREE.Matrix4().compose(new THREE.Vector3(0, 1.75, -0.1), new THREE.Quaternion(), new THREE.Vector3(1.55, 1.55, 1.55));

  constructor(
    assets: Assets,
    private readonly path: FlightPath,
    private readonly boats: Boat[],
  ) {
    this.hub = takeOff(assets, 'gunboat', { gunboat_prop: 'gunboat_screw' }).gunboat_prop ?? new THREE.Matrix4();
    const most = Math.min(12, boats.length);
    this.hulls = new Copies(assets.parts('gunboat_body'), most);
    this.screws = new Copies(assets.parts('gunboat_screw'), most);
    this.crew = Copies.actors(assets, 'mosquito', most);
    this.group.add(this.hulls.group, this.screws.group, this.crew.group);
  }

  /** Recoil and smoke at the mouth of the horn. */
  fire(s: number, side: number, sparks: Sparks): void {
    const boat = this.boats.find((b) => Math.abs(b.s - s) < 1 && Math.sign(b.x) === side);
    if (!boat) return;
    const t = G.uTime.value;
    boat.shot = t;
    this.path.point(boat.s, boat.x - side * 3.4 * BOAT, boat.y - 1.5, v);
    const f = this.path.frame(boat.s);
    sparks.burst({ position: v, count: 14, colors: ['#ffffff', '#c8d4f0', '#ffd890'], velocity: w.set(-side * f.rx * 9, 2, -side * f.rz * 9), spread: 4, size: 1.7, life: 0.9, power: 0.45 }, t);
    sparks.burst({ position: v, count: 12, colors: ['#ffc84a', '#ff8a3a'], velocity: w.set(-side * f.rx * 14, 0, -side * f.rz * 14), spread: 7, size: 0.4, life: 0.4 }, t);
  }

  update(t: number, s: number): void {
    for (const copies of [this.hulls, this.screws, this.crew]) copies.begin();
    for (const boat of this.boats) {
      const at = boat.s + boat.pace * (boat.s - s);
      if (at < s - 16 || at > s + 210) continue;
      const kick = Math.exp(-(t - boat.shot) * 3.2) * Math.min(1, (t - boat.shot) * 14);
      const side = Math.sign(boat.x);
      this.path.point(at, boat.x + (boat.pace === 0 ? side * kick * 2.4 : 0), boat.y + Math.sin(t * 1.3 + boat.phase) * 0.35, helper.position);
      helper.rotation.set(-kick * 0.3, -this.path.heading(at) + boat.turn, 0.09 * Math.sin(t * 1.1 + boat.phase), 'YXZ');
      helper.scale.setScalar(BOAT * THREE.MathUtils.smoothstep(210 - (at - s), 0, 24));
      helper.updateMatrix();
      this.hulls.add(helper.matrix);
      this.screws.add(matrix.multiplyMatrices(helper.matrix, this.hub).multiply(other.makeRotationZ(t * 14)));
      this.crew.add(matrix.multiplyMatrices(helper.matrix, this.seat));
    }
    for (const copies of [this.hulls, this.screws, this.crew]) copies.end();
  }

  dispose(): void {
    for (const copies of [this.hulls, this.screws, this.crew]) copies.dispose();
  }
}

// -------------------------------------------------------------------------------- the mines

interface Float {
  s: number;
  x: number;
  y: number;
  size: number;
  phase: number;
}

class Mines {
  readonly group: THREE.Group;
  private readonly copies: Copies;

  constructor(
    assets: Assets,
    private readonly path: FlightPath,
    private readonly list: Float[],
  ) {
    list.sort((a, b) => a.s - b.s);
    this.copies = new Copies(assets.has('balloon') ? assets.parts('balloon') : [], Math.min(58, list.length));
    this.group = this.copies.group;
  }

  update(t: number, s: number): void {
    this.copies.begin();
    for (const one of this.list) {
      if (one.s < s - 10) continue;
      if (one.s > s + 240 || this.copies.full) break;
      this.path.point(one.s, one.x + Math.sin(t * 0.4 + one.phase) * 0.8, one.y + Math.sin(t * 0.9 + one.phase * 2) * 1.1, helper.position);
      helper.rotation.set(0.12 * Math.sin(t * 0.8 + one.phase), -this.path.heading(one.s) + 0.5 * Math.sin(t * 0.3 + one.phase), 0.14 * Math.sin(t * 1.1 + one.phase), 'YXZ');
      helper.scale.setScalar(one.size * THREE.MathUtils.smoothstep(240 - (one.s - s), 0, 20));
      helper.updateMatrix();
      this.copies.add(helper.matrix);
    }
    this.copies.end();
  }

  dispose(): void {
    this.copies.dispose();
  }
}

// ------------------------------------------------------------------- engine room, store, galley

interface Machine {
  s: number;
  wheel: THREE.Object3D;
  piston: THREE.Object3D;
  rod: THREE.Object3D;
  home: number;
  phase: number;
  speed: number;
}

/** The inside of the ship with everything that moves in it. */
class Room {
  readonly group = new THREE.Group();
  private readonly hold: Hold;
  private readonly machines: Machine[] = [];
  private readonly cogs: { s: number; place: THREE.Matrix4; turn: number; phase: number }[] = [];
  private readonly wheels: Copies;
  private readonly sleepers: { s: number; place: THREE.Matrix4; phase: number }[] = [];
  private readonly crew: Copies;
  private readonly vents: { p: THREE.Vector3; kind: 'steam' | 'soap' }[] = [];
  private readonly cow: Cow | null = null;
  private readonly cowAt: number = -1;
  private mooed = false;
  private readonly washers: Dishwashers | null = null;

  constructor(
    private readonly home: FleetScenery,
    readonly from: number,
    readonly to: number,
    parts: readonly { zone: string; from: number; to: number }[],
  ) {
    const { path, assets, shadow, quality } = home.context;
    const rng = new Random(`room${Math.round(from)}`);
    const zoneAt = (s: number): string => (parts.find((p) => s >= p.from && s < p.to) ?? (parts[parts.length - 1] as { zone: string })).zone;
    const cabinAt = (s: number): Cabin => (BELOW[zoneAt(s)] as { cabin: Cabin }).cabin;
    const doors = parts.slice(1).map((p) => p.from + ((Math.ceil((p.from - from) / BAY) * BAY - (p.from - from)) % BAY));
    this.hold = new Hold(path, from, to, cabinAt, rng, doors, quality.shadows ? shadow : undefined);
    this.group.add(this.hold.group);
    for (const { s, side, x } of this.hold.windows) {
      const p = home.place(s, side * (x - 0.05), 1.7);
      home.put('porthole', s, transform(p.x, p.y, p.z, -path.heading(s) - (side * PI) / 2, 1));
    }
    // Lanterns from beam to beam.
    let k = 0;
    for (let s = from + BAY; s < to - 6; s += BAY * 3, k++) {
      const c = cabinAt(s);
      const x = (k % 2 ? 1 : -1) * (c.wide - 4.3);
      const p = home.place(s, x, c.roof - 1.3);
      home.put('lantern_a', s, transform(p.x, p.y, p.z, -path.heading(s), 1.9));
      const zone = zoneAt(s);
      home.shining(p.clone().setY(p.y - 1.8), zone === 'engine' ? '#ff9a4a' : zone === 'hold' ? '#ffb468' : '#ffcf90', 32, zone === 'hold' ? 1.25 : 1.5, 0.12, 5);
    }
    for (const part of parts) {
      const c = (BELOW[part.zone] as { cabin: Cabin }).cabin;
      if (part.zone === 'engine') this.engineRoom(part.from, part.to, c, rng);
      else if (part.zone === 'hold') this.store(part.from, part.to, c, rng);
      else this.galley(part.from, part.to, c, rng);
    }
    this.wheels = new Copies(assets.parts('gearwheel'), Math.min(20, this.cogs.length));
    this.crew = Copies.actors(assets, 'mosquito', Math.min(8, this.sleepers.length));
    this.group.add(this.wheels.group, this.crew.group);
    const store = parts.find((p) => p.zone === 'hold');
    if (store) {
      // Nobody knows how she got in here. She does not mind.
      this.cow = new Cow(assets, 1.3);
      this.cowAt = store.to - 16;
      const side = -1;
      home.place(this.cowAt, side * 12.4, BELOW.hold?.cabin.floor ?? -6, this.cow.root.position);
      this.cow.root.rotation.y = -path.heading(this.cowAt) + 0.55;
      this.group.add(this.cow.root);
    }
    const kitchen = parts.find((p) => p.zone === 'galley');
    if (kitchen && kitchen.to - kitchen.from > 250 && assets.has('bodec')) {
      this.washers = new Dishwashers(home, kitchen.from + 205, (BELOW.galley as { cabin: Cabin }).cabin.floor);
      this.group.add(this.washers.group);
    }
  }

  /** Matrix of something that stands at a wall and looks at the way; `aside`: how much it looks at the one who comes. */
  private against(s: number, side: number, x: number, y: number, size: number, aside = 0): THREE.Matrix4 {
    const p = this.home.place(s, side * x, y);
    return transform(p.x, p.y, p.z, -this.home.context.path.heading(s) - side * (PI / 2 - aside), size);
  }

  private engineRoom(from: number, to: number, c: Cabin, rng: Random): void {
    const { path } = this.home.context;
    this.group.add(pipes(path, from + 1, to - 1, [[-c.wide + 3.4, 7.4, 0.42], [-c.wide + 4.5, 7.8, 0.26], [c.wide - 3.2, 7.2, 0.34], [c.wide - 1.1, -1.4, 0.3], [-c.wide + 1.1, -2.2, 0.24], [3.2, 8.9, 0.3]]));
    let k = 0;
    for (let s = from + 16; s < to - 14; s += 23, k++) {
      const side = k % 2 ? 1 : -1;
      if (k % 3 === 1) this.machine(s, side, c, rng);
      else {
        if (!this.home.put('boiler', s, this.against(s, side, c.wide - 3, c.floor, 1.22, 0.75))) this.home.put('boiler', s, this.against(s, side, c.wide - 2.3, c.floor, 1.05, 0));
        const fire = this.home.place(s - 1.6, side * (c.wide - 5.4), c.floor + 1.8);
        this.home.shining(fire, '#ff7a2a', 24, 1.5, 0.35, 4);
        this.vents.push({ p: this.home.place(s, side * (c.wide - 3), 3), kind: 'steam' });
      }
      // Cogs on the opposite wall that reach into each other.
      const n = 2 + (k % 3);
      let [z, y] = [s - 4, rng.range(-3, 0)];
      for (let i = 0; i < n; i++) {
        const r = 2;
        const m = this.against(z, -side, c.wide - 0.75, y, r);
        this.cogs.push({ s: z, place: m, turn: i % 2 ? -1 : 1, phase: i % 2 ? PI / 12 : 0 });
        const a = rng.range(0.15, 1.1);
        z += Math.cos(a) * r * 1.84;
        y += Math.sin(a) * r * 1.84;
      }
    }
  }

  private machine(s: number, side: number, c: Cabin, rng: Random): void {
    const root = this.home.dressed('engine');
    const [wheel, piston, rod] = ['engine_wheel', 'engine_piston', 'engine_rod'].map((name) => root.getObjectByName(name));
    if (!wheel || !piston || !rod) return;
    const holder = new THREE.Group();
    holder.applyMatrix4(this.against(s, side, c.wide - 3.1, c.floor, 1.25));
    holder.add(root);
    this.group.add(holder);
    this.machines.push({ s, wheel, piston, rod, home: piston.position.x, phase: rng.range(0, 6), speed: rng.range(3.4, 4.6) });
  }

  private store(from: number, to: number, c: Cabin, rng: Random): void {
    // Stacks along the walls; low ones where the answers are looked at.
    for (let s = from + 7; s < to - 5; s += rng.range(5.4, 8)) {
      for (const side of [-1, 1]) {
        if (rng.chance(0.18) || (side < 0 && s > to - 24)) continue;
        const what = rng.pick(['crate', 'crate', 'crate', 'barrel', 'sack']);
        const size = what === 'crate' ? rng.range(1.7, 2.2) : what === 'barrel' ? 1.7 : 1.35;
        const lift = what === 'sack' ? 0 : size * (what === 'crate' ? 0.9 : 1);
        this.home.put(what, s, this.against(s, side, c.wide - 3.2, c.floor + lift, size, rng.range(-0.25, 0.25)));
        if (what === 'crate' && rng.chance(0.55)) this.home.put('crate', s, this.against(s, side, c.wide - 3.1, c.floor + size * 1.8 + 1.3, 1.45, rng.range(-0.4, 0.4)));
      }
    }
    for (let s = from + 18; s < to - 30; s += 29) {
      const side = Math.round(s / 29) % 2 ? 1 : -1;
      const m = this.against(s, side, c.wide - 3.2, 5.2, 1.35);
      this.home.put('hammock', s, m);
      this.sleepers.push({ s, place: m.clone().multiply(transform(0.1, -1.02, 0, PI / 2, 1.5, 0.05, 1.45)), phase: rng.range(0, 6) });
    }
  }

  private galley(from: number, to: number, c: Cabin, rng: Random): void {
    const { path } = this.home.context;
    this.group.add(pipes(path, from + 1, to - 1, [[c.wide - 3.4, 7.6, 0.3], [-c.wide + 3.4, 7.6, 0.3]]));
    const tub = from + 205;
    let k = 0;
    for (let s = from + 20; s < to - 12; s += 26, k++) {
      const side = k % 2 ? 1 : -1;
      if (!(side > 0 && Math.abs(s - tub) < 17)) {
        if (k % 2 === 0 || k % 4 === 1) {
          this.home.put('stove', s, this.against(s, side, c.wide - 2.6, c.floor, 1.3, 0.12));
          this.home.shining(this.home.place(s, side * (c.wide - 5.5), c.floor + 2), '#ff9a40', 20, 1, 0.3, 0);
          this.vents.push({ p: this.home.place(s, side * (c.wide - 2.8), c.floor + 4.6), kind: 'steam' });
        } else for (let i = 0; i < 4; i++) this.home.put('plates', s, this.against(s - 4 + i * 2.6, side, c.wide - rng.range(2.6, 3.6), c.floor, rng.range(1.15, 1.6), rng.range(0, 6)));
      }
      // Pans, garlic and sausages on both walls, low enough to be seen.
      this.home.put('pans', s, this.against(s, -side, c.wide - 1.1, 5.6, 1.3));
      this.home.put('pans', s, this.against(s + 13, side, c.wide - 1.1, 5.6, 1.3));
      this.home.put(rng.pick(['barrel', 'sack', 'churn']), s, this.against(s + 9, -side, c.wide - 3, c.floor + 1.3, 1.4));
      if (k % 2 === 0) {
        // Socks dry above the soup.
        const p = this.home.place(s + 13, side * 2, c.roof - 0.9);
        this.home.put('socks', s, transform(p.x, p.y, p.z, -path.heading(s) + side * 0.2, 1.15));
      }
    }
  }

  update(dt: number, t: number, s: number, camera: THREE.Camera, sparks: Sparks): void {
    const near = s > this.from - 330 && s < this.to + 30;
    this.group.visible = near;
    if (!near) return;
    for (const m of this.machines) {
      if (m.s < s - 20 || m.s > s + 200) continue;
      // The pin goes round, the piston to and fro, and the rod holds both together.
      const a = m.phase - t * m.speed;
      m.wheel.rotation.z = a;
      const [px, py] = [m.wheel.position.x + Math.cos(a) * 1.15, Math.sin(a) * 1.15];
      const reach = Math.sqrt(Math.max(0.1, 3.4 * 3.4 - py * py));
      m.piston.position.x = px - reach;
      m.rod.position.x = px - reach;
      m.rod.rotation.z = Math.atan2(py, reach);
    }
    this.wheels.begin();
    for (const cog of this.cogs) if (cog.s > s - 16 && cog.s < s + 190) this.wheels.add(matrix.multiplyMatrices(cog.place, other.makeRotationZ(cog.phase + cog.turn * t * 0.9)));
    this.wheels.end();
    this.crew.begin();
    for (const sleeper of this.sleepers) {
      if (sleeper.s < s - 16 || sleeper.s > s + 170) continue;
      // They breathe in their sleep.
      this.crew.add(matrix.copy(sleeper.place).multiply(other.makeScale(1, 1 + 0.07 * Math.sin(t * 1.6 + sleeper.phase), 1)));
    }
    this.crew.end();
    for (const { p } of this.vents) {
      if (Math.random() > dt * 7 || p.distanceToSquared(camera.position) > 110 * 110) continue;
      sparks.burst({ position: p, count: 1, colors: ['#fff0e0', '#e8d8d8'], velocity: v.set(0, 3.4, 0), spread: 1.2, size: 1.9, life: 1.3, power: 0.16 }, t);
    }
    if (this.cow && Math.abs(this.cowAt - s - 40) < 150) this.cow.update(t, dt, camera.position);
    if (this.cow && !this.mooed && s > this.cowAt - 42 && s < this.cowAt) {
      this.mooed = true;
      this.home.context.sound('moo', { gain: 0.7 });
    }
    this.washers?.update(dt, t, s, sparks);
  }

  dispose(): void {
    this.wheels.dispose();
    this.crew.dispose();
  }
}

/** Dim, because bubbles add their light to what is behind them. */
const FOAM = ['#4a5674', '#3a546c', '#604866'] as const;

/** Three captains whom we know do the dishes. */
class Dishwashers {
  readonly group = new THREE.Group();
  private readonly parts: Record<string, Map<string, THREE.Object3D>> = {};
  private readonly foam = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private readonly plates: Record<'bodec' | 'kudla', THREE.Object3D>;
  private splash = 1;

  constructor(
    home: FleetScenery,
    private readonly s: number,
    floor: number,
  ) {
    const { path, assets } = home.context;
    const heading = -path.heading(s);
    const tub = home.dressed('washtub');
    home.place(s, 13.6, floor, tub.position);
    tub.scale.setScalar(1.2);
    this.group.add(tub);
    this.foam.copy(tub.position).setY(tub.position.y + 4);
    // The diver sits in the tub, of course. The others stand beyond it, further in, where the foam hides nobody.
    for (const [who, ds, x, y, turn, size] of [['splouch', 0.4, 13.8, 5, -0.5, 1.5], ['bodec', 5.6, 12.8, 3.7, -0.4, 1.7], ['kudla', 14.5, 12.9, 3.5, -0.3, 1.6]] as const) {
      const figure = dressActor(assets.clone(who));
      home.place(s + ds, x, floor + y, figure.position);
      figure.rotation.y = heading + turn;
      figure.scale.setScalar(size);
      this.group.add(figure);
      const parts = new Map<string, THREE.Object3D>();
      figure.traverse((node) => {
        if (node.name.startsWith(`${who}_`)) parts.set(node.name.slice(who.length + 1), node);
      });
      parts.set('all', figure);
      this.parts[who] = parts;
      if (who === 'bodec') this.face.copy(figure.position).setY(figure.position.y + 2.2);
    }
    // Without his armour the baron is just a mosquito with a tea towel.
    const kudla = this.parts.kudla;
    for (const name of ['armour', 'helmet', 'cape']) {
      const part = kudla?.get(name);
      if (part) part.visible = false;
    }
    this.plates = { bodec: home.dressed('plates'), kudla: home.dressed('plates') };
    for (const plate of Object.values(this.plates)) {
      plate.scale.set(0.85, 0.16, 0.85);
      this.group.add(plate);
    }
    for (const [ds, x, size] of [[18.6, 15.4, 1.7], [20.6, 13.6, 1.2], [-5.2, 16, 1.5], [10, 15.8, 1.5]] as const) {
      const p = home.place(s + ds, x, floor);
      home.put('plates', s, transform(p.x, p.y, p.z, ds, size));
    }
    home.shining(home.place(s + 3, 8.4, 4), '#ffe0b0', 26, 0.55, 0.05, 0);
  }

  update(dt: number, t: number, s: number, sparks: Sparks): void {
    const near = Math.abs(this.s - s - 60) < 130;
    this.group.visible = near;
    if (!near) return;
    const turn = (who: string, part: string, x: number, y = 0, z = 0): void => void this.parts[who]?.get(part)?.rotation.set(x, y, z);
    // Bodec scrubs as if the plate had insulted him.
    turn('bodec', 'arm_a', -0.5 + 0.35 * Math.sin(t * 9), 0, 0.2);
    turn('bodec', 'arm_b', -0.5 + 0.35 * Math.sin(t * 9 + PI), 0, -0.2);
    turn('bodec', 'head', 0.22 + 0.06 * Math.sin(t * 9), 0.12 * Math.sin(t * 1.3));
    // Šplouch enjoys himself.
    this.splash -= dt;
    const wave = Math.max(0, Math.sin(Math.min(1, Math.max(0, 0.5 - this.splash) * 2) * PI));
    turn('splouch', 'arm_a', -0.3 - 1.1 * wave, 0, 0.35 * wave);
    turn('splouch', 'arm_b', -0.3 - 1.1 * wave, 0, -0.35 * wave);
    turn('splouch', 'head', -0.12 * wave + 0.05 * Math.sin(t * 5), 0.25 * Math.sin(t * 0.9), 0.08 * Math.sin(t * 2.1));
    if (this.splash < 0) {
      this.splash = 1.9;
      sparks.burst({ position: this.foam, count: 14, colors: FOAM, velocity: v.subVectors(this.face, this.foam).multiplyScalar(1.7).setY(5), spread: 4, size: 0.6, life: 1.1, gravity: 7, shape: 3, power: 1 }, t);
    }
    if (Math.random() < dt * 4) sparks.burst({ position: v.copy(this.foam).add(w.set((Math.random() - 0.5) * 5, 0, (Math.random() - 0.5) * 5)), count: 1, colors: FOAM, velocity: w.set(0, 2.2, 0), spread: 1.4, size: 0.8, life: 2.4, shape: 3, power: 0.9 }, t);
    // Kudla dries a plate, sees himself in it, and dries it again.
    const look = Math.max(0, Math.sin(t * 0.8));
    turn('kudla', 'arm_a', -0.75, 0, 0.25 + 0.2 * Math.sin(t * 7) * (1 - look));
    turn('kudla', 'arm_b', -0.75, 0, -0.25);
    turn('kudla', 'head', 0.18, 0.12 * look, 0.14 * Math.sin(t * 1.7) * look);
    this.hold('bodec', 0.6, 0.16 * Math.sin(t * 9));
    this.hold('kudla', 0.35, 0.4 * Math.sin(t * 7) * (1 - look));
  }

  private hold(who: 'bodec' | 'kudla', lean: number, roll: number): void {
    const figure = this.parts[who]?.get('all');
    if (!figure) return;
    this.plates[who].position.set(0, -0.1, 2.1).applyMatrix4(figure.matrixWorld);
    this.plates[who].rotation.set(PI / 2 - lean, figure.rotation.y, roll, 'YXZ');
  }
}

// ------------------------------------------------------------------------------ the flagship

/** A crown as wide as three mosquitoes, on the back of the ship. */
function crown(): THREE.Mesh {
  const m = new Mesher();
  const [gold, bright, red] = tones('#e0a040', '#ffe08a', '#e8304e') as [THREE.Color, THREE.Color, THREE.Color];
  m.lathe([0, 4.7, 0], [0, 1, 0], [[0, 2.2], [0, 2.7], [0.35, 2.75], [0.5, 2.55], [1.3, 2.6], [1.45, 2.75], [1.45, 2.4], [0, 2.2]], 24, gold);
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * PI * 2;
    const [c, s] = [Math.cos(a), Math.sin(a)];
    m.crystal([c * 2.55, 6, s * 2.55], [c * 0.16, 1, s * 0.16], 2.2, 0.62, 4, gold, bright, 0, 0.75, 0.5);
    m.ball(c * 2.95, 8.35, s * 2.95, 0.3, bright, 8, 6);
    m.ball(c * 2.62, 5.6, s * 2.62, 0.24, red, 8, 6);
  }
  const mesh = new THREE.Mesh(m.geometry(), STUFF.gold());
  mesh.userData.own = true;
  return mesh;
}

/** The admiral's ship, puffed up fit to burst. It loses its air, whizzes around the way, and is gone. */
class Flagship {
  readonly group = new THREE.Group();
  private readonly ship = new THREE.Group();
  private readonly screws: THREE.Object3D[] = [];
  private readonly admiral: THREE.Object3D;
  private readonly wings: THREE.Object3D[] = [];
  private readonly before = new THREE.Vector3();
  private shown = -1;
  private leaked = -1;
  private hiss = 0;

  constructor(private readonly home: FleetScenery) {
    const { assets } = home.context;
    const hull = home.dressed('airship');
    for (const name of ['airship_prop_a', 'airship_prop_b']) {
      const screw = hull.getObjectByName(name);
      if (screw) this.screws.push(screw);
    }
    this.ship.add(hull);
    // A crown for the largest of all ships, and the admiral right in it.
    this.ship.add(crown());
    this.admiral = dressActor(assets.clone('captain_a'));
    this.admiral.position.set(0, 7.6, 1.2);
    this.admiral.scale.setScalar(1.25);
    for (const side of ['l', 'r']) {
      const wing = this.admiral.getObjectByName(`captain_a_wing_${side}`);
      if (wing) this.wings.push(wing);
    }
    this.ship.add(this.admiral);
    this.ship.traverse((node) => (node.frustumCulled = false));
    this.group.add(this.ship);
    this.group.visible = false;
  }

  appear(): void {
    this.shown = 0;
    this.leaked = -1;
    this.group.visible = true;
  }

  leak(): void {
    if (this.shown < 0) this.appear();
    this.leaked = 0;
    this.home.context.sound('jet_steam', { gain: 0.9, rate: 0.75, pan: 0.4 });
  }

  update(dt: number, t: number, flight: Flight, sparks: Sparks): void {
    if (this.shown < 0) return;
    this.shown += dt;
    const { ship } = this;
    const { path } = this.home.context;
    const { smoothstep, lerp } = THREE.MathUtils;
    let [ahead, x, y, size] = [0, 0, 0, 3.3];
    const rise = smoothstep(this.shown, 0, 6.5);
    const q = this.leaked < 0 ? 0 : (this.leaked += dt);
    if (q < 1.7) {
      // It comes up beside the way, majestic; then something hisses.
      ahead = lerp(240, 104, rise) + 5 * Math.sin(t * 0.5);
      x = 56 + 3 * Math.sin(t * 0.4) + (q > 0 ? Math.sin(q * 30) * q * 1.2 : 0);
      y = lerp(-70, 7, rise) + 1.6 * Math.sin(t * 0.7);
      ship.rotation.set(0.04 * Math.sin(t * 0.6), -path.heading(flight.s + ahead) - 0.62 + (q > 0 ? Math.sin(q * 23) * 0.05 * q : 0), 0.05 * Math.sin(t * 0.5), 'YXZ');
    } else {
      // Round and round, smaller and smaller, always at a distance from the way that it cannot reach.
      const k = q - 1.7;
      const life = Math.min(1, k / 7.4);
      size = 3.3 * Math.max(0.05, (1 - life) ** 0.9);
      const a = -0.12 + 2.1 * k ** 1.22;
      const r = lerp(58, 17 + size * 11 + 2.5 * Math.sin(k * 5.3), smoothstep(k, 0, 1.2));
      ahead = lerp(104, 74, smoothstep(k, 0, 1.5)) + 15 * Math.sin(k * 2.6) + 150 * smoothstep(life, 0.72, 1);
      x = Math.cos(a) * r;
      y = Math.sin(a) * r * 0.95;
      if (life >= 1) {
        path.point(flight.s + ahead, x, y, v);
        sparks.burst({ position: v, count: 24, colors: ['#ffffff', '#ffe08a', '#ff9ab8'], spread: 12, size: 1.6, life: 0.9, shape: 1, power: 1.8 }, t);
        this.home.context.sound('star', { gain: 0.6 });
        this.shown = -1;
        this.group.visible = false;
        return;
      }
    }
    path.point(flight.s + ahead, x, y, ship.position);
    if (q > 1.7) {
      // Tail first, as balloons do, and spinning.
      v.subVectors(ship.position, this.before);
      if (v.lengthSq() > 1e-4) {
        ship.lookAt(w.copy(ship.position).add(v));
        ship.rotateZ(q * 5);
      }
    }
    this.before.copy(ship.position);
    // The emptier, the more it flutters.
    const loose = q > 0 ? 0.05 + 0.12 * Math.min(1, q / 6) : 0;
    ship.scale.set(size * (1 + loose * Math.sin(t * 31)), size * (1 - loose * Math.sin(t * 31 + 1)), size);
    for (const screw of this.screws) screw.rotation.z += dt * (q > 0 ? 24 : 7);
    this.wings.forEach((wing, i) => (wing.rotation.z = (i ? -1 : 1) * Math.sin(t * 40) * 0.35));
    this.admiral.rotation.set(0, 0.3 * Math.sin(t * 0.8), q > 0 ? 0.5 * Math.sin(t * 19) : 0.08 * Math.sin(t * 2.2));
    if (q <= 0) return;
    // Air streams out of the hole.
    ship.localToWorld(v.set(0, 0, -16.5));
    w.set(0, 0, -1).transformDirection(ship.matrixWorld).multiplyScalar(26);
    for (let i = 0; i < 3; i++) if (Math.random() < dt * 48) sparks.burst({ position: v, count: 2, colors: ['#ffffff', '#dfe8ff', '#ffc8d8'], velocity: w, spread: 5, size: 0.7 + size * 0.75, life: 0.9, power: 0.4 }, t);
    this.hiss -= dt;
    if (this.hiss < 0) {
      this.hiss = 0.55;
      this.home.context.sound('jet_steam', { gain: 0.5 * Math.min(1, size), rate: 0.9 + q * 0.09, pan: THREE.MathUtils.clamp(x / 60, -0.8, 0.8) });
    }
  }
}
