import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { G } from '../../globals';
import { materialName } from '../../surface';
import { Scatter, transform } from '../../scatter';
import { Crowd } from '../market-people';
import { AUTUMN, type Season } from '../pieces';
import { Pigeons } from '../pigeons';
import { FAR, type RoundContext, RoundScenery } from '../scenery';
import { Steam } from '../steam';
import { Mirrors } from '../wet';
import { Belts } from './station-belts';
import { stationDangers } from './station-dangers';
import { Guests, porterCap } from './station-guests';
import { IRON_PIECES } from './station-iron';
import { furnishLost, trunkDoor } from './station-lost';
import { LUGGAGE_DANGERS, LUGGAGE_PIECES } from './station-luggage';
import { Crossings, Machines, Whistle } from './station-machines';
import { MOODS } from './station-moods';
import { EVENING, Places } from './station-places';
import { Ride } from './station-ride';
import type { Site } from './station-site';
import { WAGON_PIECES } from './station-wagons';

/** Round 6: the railway station on a rainy evening, and the roofs of the mail train. */

const SEASON: Season = { ...AUTUMN, moss: '#4f5f3a' };
/** How deep the beds of the tracks lie below the platforms. */
const DEEP = 2.55;
/** Zones with tracks beside the way: [left, right]. */
const TRACKS: Readonly<Record<string, readonly [boolean, boolean]>> = { platform: [false, true], timetable: [false, true], tour: [false, true], hall: [true, true], buffet: [true, true], porters: [false, true], platforms: [false, true], departure: [false, true], boarding: [false, true] };
/** Zones with a roof: how much of the rain and of the wet comes in. */
const INSIDE: Readonly<Record<string, number>> = { belts: 0.3, hall: 0.42, buffet: 0.42, depot: 0.34 };

/** What is heard when a lever or a bell moves something. */
const SIGNALS: Readonly<Record<string, string>> = { barrier: 'signal', clock: 'clock_strike', spout: 'turntable' };

export class StationScenery extends RoundScenery {
  private readonly steam: Steam;
  private readonly mirrors = new Mirrors();
  private readonly belts: Belts;
  private readonly machines: Machines;
  private readonly crossings: Crossings;
  private readonly whistle: Whistle;
  private readonly crowd: Crowd;
  private readonly pigeons: Pigeons;
  private readonly ride: Ride;
  private readonly guests: Guests;
  /** Everything that was built: near copies are drawn with all their parts, farther ones as one piece. */
  private readonly works: Scatter;
  private readonly wind = new THREE.Vector3();
  private readonly spot = new THREE.Vector3();
  /** How much it rains where she is. */
  private rain = 1;
  private snowing = false;
  private flakes = 0;

  constructor(c: RoundContext) {
    const { land, def } = c;
    const steam = new Steam();
    const zone = (s: number): string => def.stretches[land.stretch(Math.min(Math.max(s, 0), land.path.length - 1))]?.zone ?? '';
    const tracks = (s: number, side: -1 | 1): number => {
      const beside = (at: number): number => (TRACKS[zone(at)]?.[side < 0 ? 0 : 1] ? 1 : 0);
      return (beside(s - 4) + beside(s) + beside(s + 4)) / 3;
    };
    super(c, {
      country: { ground: ['paving', 'gravel', 'stone'], way: '#8d8a9a', beside: '#6f6a7c', path: 1.2, wind: 0, water: { deep: '#101a30', shallow: '#33466a', foam: '#c8d4ea', scale: 0.06, waves: 0.4, flow: 0.1 } },
      season: SEASON,
      climate: { wet: true },
      answers: 'town',
      door: trunkDoor,
      furnish: furnishLost(c.assets),
      wear: porterCap,
      hills: (s, out, side) => -DEEP * smooth(0.5, 0.9, out) * smooth(56, 48, out) * tracks(s, side) + (fbm(s * 0.012, side * 9, out * 0.014, 3) + 0.4) * 16 * smooth(84, 180, out),
      pieces: { ...LUGGAGE_PIECES, ...IRON_PIECES, ...WAGON_PIECES, belt: () => new THREE.Group(), chute: () => new THREE.Group(), part: () => new THREE.Group() },
      dangers: { ...LUGGAGE_DANGERS, ...stationDangers(steam) },
      moods: MOODS,
      weather: [['rain', 1], ['embers', 0.7], ['snow', 1.2]],
    });
    this.steam = steam;
    const shadow = c.quality.shadows ? c.shadow : null;
    this.works = new Scatter(c.assets, 24, FAR, 46);
    const site: Site = {
      assets: c.assets,
      land,
      country: this.country,
      random: this.random,
      shadow,
      mirrors: this.mirrors,
      steam,
      put: (model, s, x, y, turn, scale = 1) => site.world(model, s, this.point(s, x, y, this.v), turn ?? this.towards(s), scale),
      world: (model, s, at, turn, scale) => this.works.add(model, s, transform(at.x, at.y, at.z, turn, scale)),
      lamp: (...o) => this.lamp(...o),
      still: (root, from, to) => this.still(root, from, to),
      zone: (name) => this.zone(name),
    };
    this.crowd = new Crowd(c.assets, land, this.random);
    const places = new Places(site, this.crowd, {
      tree: (model, far, s, x, scale, color) => this.put(model, s, x, scale, { y: -0.2, far, color, variant: 'dry' }),
      townPut: (model, ...o) => this.put(this.melted(model), ...o),
    });
    this.crowd.build(shadow);
    this.pigeons = new Pigeons(places.pigeons, () => c.sound('pigeons', { gain: 0.6 }));
    this.belts = new Belts(land, shadow);
    this.machines = new Machines(site);
    this.crossings = new Crossings(site, c.round.ways[0]?.dangers ?? [], (id, o) => c.sound(id, o));
    this.ride = new Ride(site, c.lamps, EVENING);
    this.guests = new Guests(site, this.ride.top);
    this.works.build(shadow ?? undefined, false, ['gold', 'claw', 'glass', 'cloth', 'skin', 'gravel', 'paving', 'roof', 'brick', 'plaster', 'wood', 'petal']);
    this.whistle = new Whistle(site, c.round.ways[0]?.dangers ?? [], (id, o) => c.sound(id, o));
    this.mirrors.build();
    this.group.add(this.works.group, this.ride.group, this.guests.group, this.mirrors.mesh, steam.mesh, this.belts.group, this.machines.group, this.crossings.group, this.crowd.group, this.pigeons.group);
    this.finish();
    // Fittings of brass, panes and stickers are too small to throw a shadow that anybody would miss.
    for (const mesh of c.shadow.casters) {
      const stuff = materialName(mesh.material);
      if (stuff === 'gold' || stuff === 'glass' || (stuff === 'cloth' && mesh.parent?.name !== 'umbrella')) c.shadow.casters.delete(mesh);
    }
  }

  /** A model for the distance with all its parts in one: the town behind the tracks has many houses. */
  private melted(model: string): string {
    const { assets } = this.c;
    const name = `${model} melted`;
    if (!assets.has(name)) {
      const { geometry, material, matrix } = assets.merged(model);
      const root = new THREE.Group();
      const mesh = new THREE.Mesh(geometry, material);
      mesh.applyMatrix4(matrix);
      root.add(mesh);
      assets.register(name, root);
    }
    return name;
  }

  /** All wagons are pieces or belong to the journey. */
  protected override deck(): void {}

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { body, clock } = round;
    round.path.point(body.s, body.x, body.y, this.spot);
    this.belts.update(body.s, clock);
    this.machines.update(body.s, clock);
    this.crossings.update(body.s, clock);
    this.shaking = Math.max(this.shaking, this.crossings.shake);
    this.guests.update(dt, round);
    this.crowd.update(dt, round, clock);
    this.pigeons.update(dt, this.spot, clock, body.s);
    const riding = this.ride.update(dt, body.s);
    if (riding && !round.challenge) this.whistle.update(dt, body.s, body.x, clock, this.ride.share);
    this.steam.update(dt, camera);
    this.works.update(body.s);
    const { land, def } = this.c;
    const inside = INSIDE[def.stretches[land.stretch(body.s)]?.zone ?? ''];
    this.rain += ((inside === undefined ? 1 : 0) - this.rain) * (1 - Math.exp(-dt * 2.4));
    this.air(dt, riding, body.s);
    G.uWet.value += ((inside ?? 1) - G.uWet.value) * (1 - Math.exp(-dt * 1.2));
    this.mirrors.wet = 0.35 + 0.65 * G.uWet.value;
  }

  /** Rain, sparks and snow. On the train they come from ahead. */
  private air(dt: number, riding: boolean, s: number): void {
    const { ride, wind, weather } = this;
    const heading = this.c.land.path.heading(s);
    wind.set(-Math.sin(heading), 0, Math.cos(heading)).multiplyScalar(riding ? ride.speed : 0);
    const snow = this.snowing ? 1 : 0;
    this.flakes += (snow - this.flakes) * (1 - Math.exp(-dt * 0.8));
    weather[0] && (weather[0].power = this.rain * (1 - this.flakes));
    weather[1] && (weather[1].power = riding ? ride.share : 0);
    weather[2] && (weather[2].power = this.flakes);
    for (const each of weather) each.blow(wind, dt);
  }

  override cue(name: string): void {
    if (name === 'pigeons' || name === 'doves') this.pigeons.scare(this.spot, 40);
    else if (name === 'depart') {
      this.ride.depart();
      this.c.sound('train_horn', { gain: 0.8 });
    } else if (name === 'snow') {
      this.snowing = true;
      this.ride.frost(this.c.round.body.s);
    }
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    if (event.type === 'answer' && event.correct && event.last) this.crowd.cheer(2.6);
    else if (event.type === 'signal') this.c.sound(SIGNALS[event.signal] ?? 'signal', { gain: 0.7 });
  }

  override relight(s: number): void {
    super.relight(s);
    this.steam.clear();
  }

  override dispose(): void {
    super.dispose();
    for (const each of [this.belts, this.steam, this.mirrors, this.crowd, this.pigeons, this.ride, this.guests, this.works]) each.dispose();
    G.uWet.value = 1;
  }
}
