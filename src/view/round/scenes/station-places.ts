import * as THREE from 'three';

import type { Crowd } from '../market-people';
import { flock, type PigeonPlace } from '../pigeons';
import { Town, type TownLook } from '../town';
import { Builder, RAIL, TRACK } from './station-builder';
import { edge, fence, plate, strip } from './station-ground';
import { fallen } from './station-guests';
import { type Shed, gate, greatHall, hanging, kiosk, shed } from './station-halls';
import { BAY, bench, sign } from './station-house';
import { dial, pit } from './station-machines';
import { arcade, bigShed, brazier, quay, tall, timetable } from './station-props';
import { across, every, lines, type Site, spot } from './station-site';
import { beside, buffers, crossing, portal, signal, track } from './station-track';
import { standing } from './station-trains';

/** What stands where: the station house and its platforms, the yard, the three halls. The journey of the mail train is in `station-ride.ts`. */

/** The town in the rain: hardly a window is dark. */
export const EVENING: TownLook = { walls: ['#a98462', '#7480a4'], roofs: ['#574458'], lit: 0.78, glow: 1.05, pane: '#101a38' };
const AUTUMN = ['#ffa02c', '#f08020', '#e0602a', '#ffc648', '#f49028', '#ffb23c'];

export interface Gardener {
  /** Trees and pots: at the height of the country, with a light twin for the distance. */
  tree(model: string, far: string, s: number, x: number, scale: number, color: string): void;
  townPut: ConstructorParameters<typeof Town>[0]['put'];
}

export class Places extends Builder {
  readonly pigeons: PigeonPlace[] = [];
  private readonly town: Town;

  constructor(
    site: Site,
    crowd: Crowd,
    private readonly garden: Gardener,
  ) {
    super(site, crowd);
    const { assets, land, country, random } = site;
    this.town = new Town({ assets, land, country, random, put: garden.townPut, lamp: (...o) => site.lamp(...o) }, EVENING);
    this.arrival();
    this.luggage();
    this.tour();
    this.yard();
    this.trip();
    this.hall();
    this.porters();
    this.depot();
    this.captain();
    this.signals();
    this.departure();
    this.background();
    this.leaves();
  }

  /** Leaves of the maples lie on the wet stones wherever there is no roof. */
  private leaves(): void {
    const { site } = this;
    const { random, land } = site;
    const roofs = ['belts', 'hall', 'buffet', 'boarding', 'train', 'night', 'mailcar', 'engine'].map((name) => site.zone(name));
    const shed_ = site.zone('depot').from + 134;
    for (let s = 3; s < site.zone('departure').to; s += 3.1) {
      if (roofs.some(({ from, to }) => s > from - 4 && s < to) || (s > shed_ - 136 && s < shed_)) continue;
      const side = random.pick([-1, 1] as const);
      const x = side * this.wide(s) * (1 - 0.9 * random.next() ** 1.7);
      if (land.hole(s, x) || Math.abs(land.ground(s)) > 0.2) continue;
      site.put(fallen(this.assets, random.int(0, 2)), s, x, this.ground(s), random.range(0, 6.28), random.range(0.8, 1.2));
    }
  }

  // ---------------------------------------------------------------------------- zone after zone

  /** Platform one, with the mail train at its side. */
  private arrival(): void {
    const { site, assets } = this;
    const { from } = site.zone('platform');
    const { to } = site.zone('timetable');
    this.house(-48, to - 8, -1, [62, 206]);
    this.tracks(-52, to - 6, 1);
    this.posts(8, to - 8, 25, [1]);
    this.posts(20, to - 8, 50, [-1]);
    this.train(from + 216, (s) => this.wide(s) + TRACK[0], 'mail', 5, 1);
    this.train(from + 150, (s) => this.wide(s) + TRACK[2], 'express', 4, -1);
    this.wagons(from + 20, 5, this.wide(60) + TRACK[3]);
    for (const [s, x, lit] of [[22, 9.8, 'green'], [44, 31, 'red'], [96, 9.9, 'red'], [150, 31, 'green'], [252, 9.8, 'red']] as const) signal(site, from + s, this.wide(from + s) + x, lit, this.ground(from + s) + RAIL - 0.6);
    for (const x of TRACK) site.put(buffers(assets), to - 8, this.wide(to - 8) + x, this.ground(to) + RAIL);
    this.people(from + 20, to - 14, 26, -1, 1.6, 0.6);
    this.people(from + 60, from + 200, 34, 1, -1.2, 0.3);
    // The bag of the mail dog lies under the first belt.
    this.heap(2, from + 141, -4.4, 0.4, 0.9);
    this.heap(3, from + 150, -5.6, 0.1, 0.9);
    this.heap(2, from + 146.5, 0.8, -0.6, 0.72);
    for (const [s, x, kind] of [[52, -7.6, 'letter'], [172, -7.2, 'suitcase'], [222, 6.6, 'arrow']] as const) site.put(sign(assets, kind), from + s, x, this.ground(from + s) + 8.2, -site.land.path.heading(from + s), 0.9);
    this.pigeons.push(...flock(spot(site.land, from + 28, -6, 0.02, new THREE.Vector3()), from + 28, 6, 2.6, 'first'), ...flock(spot(site.land, from + 170, 6, 0.02, new THREE.Vector3()), from + 170, 5, 2, 'second'));
    this.timetable();
  }

  /** The board with all trains, on which only little clocks and little trains are to be seen. */
  private timetable(): void {
    const { site, assets } = this;
    const { from, to } = site.zone('timetable');
    const s = (from + to) / 2 + 4;
    site.put(timetable(assets), s, -this.wide(s) - 1.6, this.ground(s), across(site.land, s, -1) - 0.5, 1.15);
    this.light(s - 1, -this.wide(s) + 0.6, this.ground(s) + 7.2, '#ffd08a', 14, 1.1, 1.2, 0);
  }

  /** The house of the luggage. */
  private luggage(): void {
    const { site, assets } = this;
    const { land, random } = site;
    const { from } = site.zone('belts');
    const [a, b] = [from + 1, from + 250];
    const o: Shed = { from: a, to: b, out: 1.6, eaves: 19, ridge: 27, bay: 12, kinds: ['shelf', 'panel', 'shelf', 'shelf'], name: 'luggage' };
    shed(site, o);
    const half = this.wide(a + 60) + o.out;
    const front = gate(assets, 'luggage', { half, eaves: o.eaves, ridge: o.ridge, open: 9.4, spring: 8.4, stuff: 'brick', emblem: 'horn' });
    for (const s of [a, b]) site.put(front, s, 0, this.ground(s));
    for (const side of [-1, 1] as const) strip(site, a - 3, b + 3, side, 0, 3);
    let k = 0;
    for (let s = a + 10; s < b - 6; s += 15) {
      const x = (k++ % 2 ? 1 : -1) * 6.6;
      site.put(hanging(assets, 8.4), s, x, this.ground(s) + 17.2);
      this.light(s, x, this.ground(s) + 16.6, '#ffbe6a', 34, 2.1, 0.7, 4.6);
      const y = this.ground(s) + 7.2;
      if (k % 2) this.light(s + 7, -x * 1.5, y, '#ffa850', 17, 1.3, 0.7, 2.2);
    }
    for (const [s, x, kind, turn, size] of [[8, -8.6, 3, 0.2, 1], [22, 7.4, 0, -0.3, 1.1], [30, -8, 1, 0.5, 1.2], [44, 8, 2, 0, 1.1], [54, -7.8, 4, 0.2, 1.2], [70, -7, 0, 0.6, 1.1], [88, -8, 3, 0.1, 1], [98, 9, 1, 0.2, 1], [176, 3.4, 2, 0.3, 0.8], [196, 8.6, 3, -0.1, 1], [204, -8.6, 0, 0.2, 1.1], [222, 8, 1, -0.4, 1.2], [230, -8, 4, 0.3, 1.2]] as const) this.heap(kind, from + s, x, turn, size);
    for (const [s, x, kind] of [[16, -7.6, 'suitcase'], [104, 0, 'arrow'], [170, 7.6, 'letter']] as const) site.put(sign(assets, kind), from + s, x, this.ground(from + s) + 9.6, -land.path.heading(from + s));
    for (const [s, x] of [[12, 8.4], [40, -8.6], [76, 9.2], [118, -9.4], [160, 9.2], [190, -9.2], [226, 4.6]] as const) this.crowd.add(random.pick([0, 2, 4, 9]), from + s, x, this.ground(from + s), across(land, from + s, x < 0 ? -1 : 1));
  }

  /** The band waits for its train. */
  private tour(): void {
    const { site } = this;
    const { land } = site;
    const { from, to } = site.zone('tour');
    this.house(from - 18, to + 4, -1);
    this.tracks(from - 20, to, 1);
    this.posts(from - 12, to + 2, 24, [1]);
    this.train(to - 22, (s) => this.wide(s) + TRACK[0], 'local', 0, 1);
    for (const [i, [s, x, turn]] of ([[17, -6.6, 0.7], [20.4, -7.6, 0.9], [23.6, -6.8, 1.1], [27, -7.8, 1.3]] as const).entries()) this.crowd.add(10 + (i % 4), from + s, x, this.ground(from), Math.PI - land.path.heading(from + s) - turn);
    this.heap(0, from + 25, -4.8, 0.3, 0.8);
  }

  /** The yard: tracks across the way, a street below, the turntable and the round shed of the engines. */
  private yard(): void {
    const { site, assets } = this;
    const { land } = site;
    const { from, to } = site.zone('yard');
    for (const s of [26, 42]) {
      crossing(site, from + s, 66, this.ground(from + s) + 0.02, this.wide(from + s) + 3);
      for (const side of [-1, 1] as const) site.put(portal(assets, 'brick'), from + s, side * 66, this.ground(from + s) + 0.02, across(land, from + s, side));
    }
    for (const side of [-1, 1]) {
      // One long roof over both gates.
      const s = from + 34;
      site.put(bigShed(assets), s, side * 78, this.ground(s), -land.path.heading(s));
      this.light(from + 34, side * 61, this.ground(from) + 11, '#ffb45a', 22, 1.2, 1, 3.4);
    }
    this.street(from + 64, from + 80, -8.5);
    pit(site, from + 118, 21, 2.6, (rows) => plate(site, rows, from + 118, 22));
    // The round shed: gates that look at the turntable, with engines in them.
    for (let i = 0; i < 5; i++) {
      const a = (i - 2) * 0.44;
      const at = (r: number): THREE.Vector3 => spot(land, from + 118 + Math.sin(a) * r, -Math.cos(a) * r, y, new THREE.Vector3());
      const s = from + 118 + Math.sin(a) * 50;
      const y = this.ground(from + 80);
      const [p, q] = [at(21.5), at(50)];
      const facing = Math.atan2(p.x - q.x, p.z - q.z);
      site.world(portal(assets, 'brick'), s, q, facing, 0.86);
      track(site, [{ at: p, s }, { at: new THREE.Vector3().lerpVectors(p, q, 1.1), s }], true);
      const inside = new THREE.Vector3().lerpVectors(p, q, i % 2 ? 0.92 : 1.12);
      if (i !== 2) site.world(standing.engine(assets, i % 2 ? 'local' : 'express'), s, inside.setY(y), facing + Math.PI, 0.94);
      const lamp = new THREE.Vector3().lerpVectors(p, q, 0.97).setY(y + 11.6);
      if (i % 2) {
        site.lamp(lamp, '#ffb050', 20, 1.2, 0.03, 3.4);
        site.mirrors.add(lamp, y, '#ffae48', 0.7, 1.4);
      }
    }
    // Goods wagons, coal and lamps on the right.
    beside(site, from + 90, to, this.wide(from + 120) + 13, 0.05);
    beside(site, from + 90, to, this.wide(from + 120) + 22, 0.05);
    this.wagons(from + 152, 5, this.wide(from + 120) + 13, 0.05);
    this.wagons(from + 100, 7, this.wide(from + 120) + 22, 0.05);
    for (const [s, x] of [[12, 14], [54, -12], [88, 13.6], [88, -13.4], [146, 14], [172, -16.4], [198, 14], [214, -14], [234, 14]] as const) this.post(from + s, x);
    for (const [s, x, lit] of [[34, -19, 'red'], [34, 17.5, 'green'], [100, 24, 'green'], [150, 17.6, 'red'], [205, 19, 'green']] as const) signal(site, from + s, x, lit, this.ground(from + s));
    // Rails for the wagons that are being shunted, and those under the museum piece.
    const line = (x: number, a: number, b: number): void => {
      const points: { at: THREE.Vector3; s: number }[] = [];
      for (let s = a; s <= b; s += 4) points.push({ at: spot(land, from + s, x, this.ground(from + s) + 0.02, new THREE.Vector3()), s: from + s });
      track(site, points, true);
    };
    line(1, 144, 196);
    line(-11, 158, 178);
    for (const s of [143.6, 196.4]) site.put(buffers(assets), from + s, 1, this.ground(from + s) + 0.02, -land.path.heading(from + s) + (s < 150 ? Math.PI : 0), 0.62);
    this.light(from + 170, -14.6, this.ground(from + 170) + 8, '#ffd08a', 15, 1.3, 0.8, 0);
    this.heap(2, from + 200, -10, 0.2);
    this.heap(1, from + 206, 11, -0.3, 1.2);
    this.people(from + 150, from + 180, 14, -1, 4, 1);
    this.pigeons.push(...flock(spot(land, from + 218, 5, this.ground(from + 218) + 0.02, new THREE.Vector3()), from + 218, 7, 3, 'yard'));
  }

  /** The street under the tracks. */
  private street(from: number, to: number, left: number): void {
    const { site, assets } = this;
    const { land } = site;
    const y = this.ground(from - 2);
    const reach = 60;
    // A little in front of the banks, which are steep but not upright.
    const walls = [{ s: from + 0.9, turn: Math.PI }, { s: to - 0.9, turn: 0 }];
    for (const { s, turn } of walls) for (let x = left + 4.8; x < reach; x += BAY) site.put(quay(assets), s, x, y, -land.path.heading(s) + turn, 1);
    site.put(quay(assets), (from + to) / 2, left + 0.5, y, across(land, (from + to) / 2, -1), [(to - from) / BAY, 1, 1]);
    for (const x of [2, 26, 46]) {
      const at = spot(land, from + 2.4, x, y - 2.6, new THREE.Vector3());
      site.put('lamp_wall', from + 1.3, x, y - 4.6, -land.path.heading(from) + Math.PI, 1.6);
      site.lamp(at, '#ffb050', 15, 1.2, 0.05, 2.6);
      site.mirrors.add(at, y - 8, '#ffae48', 0.6, 1.4);
    }
    this.crowd.add(7, from + 11, 12, y - 8, across(land, from, -1));
  }

  /** The mice on their school trip. */
  private trip(): void {
    const { site, assets } = this;
    const { from, to } = site.zone('trip');
    this.house(from + 6, to - 4, -1, [], 8.4);
    strip(site, from - 4, to + 6, 1, 0, 12);
    fence(site, from + 2, to, 1, 9);
    this.posts(from + 8, to, 20, [1]);
    for (const [model, s, x] of [['linden_a', 12, 28], ['oak_a', 30, 31], ['linden_a', 46, 29]] as const) this.garden.tree(model, 'linden_lod', from + s, x, 2.3, AUTUMN[Math.round(s) % 6] as string);
    this.heap(0, from + 34, -9.6, 0.4, 0.72);
    site.put(sign(assets, 'arrow'), from + 46, 0, this.ground(from) + 11.5, -site.land.path.heading(from + 46), 1.2);
  }

  /** The great hall, and the place of the baker behind it. */
  private hall(): void {
    const { site, assets } = this;
    const { land } = site;
    const { from } = site.zone('hall');
    const buffet = site.zone('buffet');
    const [a, b] = [from + 5, buffet.to - 3];
    greatHall(site, a, b);
    for (const side of [-1, 1] as const) {
      edge(site, a - 6, b + 4, side);
      const lane = (x: number): number => side * (this.wide(from + 100) + x);
      beside(site, a - 40, b + 40, lane(5.4), RAIL);
      this.train(side < 0 ? from + 226 : from + 60, () => lane(5.4), side < 0 ? 'express' : 'local', side < 0 ? 5 : 0, side < 0 ? 1 : -1);
      if (side > 0) this.train(from + 262, () => lane(5.4), 'mail', 4, 1);
      // The walls of the hall: shops with warm windows behind the tracks.
      every(a, b, BAY, (s, i, long) => {
        const x = side * 28.6;
        const k = spot(land, s - long / 2, x, 0).distanceTo(spot(land, s + long / 2, x, 0, new THREE.Vector3())) / BAY;
        site.put(arcade(assets, i % 4), s, x, this.ground(s) - 2.4, across(land, s, side), [k, 1, 1]);
      });
    }
    for (let s = a + 12, i = 0; s < b; s += 21, i++) {
      for (const side of [-1, 1]) this.post(s + (side > 0 ? 9 : 0), side * (this.wide(s) - 0.7), 1.2);
      if (i % 2 === 0) {
        site.put(hanging(assets, 9), s + 4, -9.6, this.ground(s) + 25.4, 0, 1.5);
        this.light(s + 4, -9.6, this.ground(s) + 24.8, '#ffc97c', 34, 1.4, 1, 6);
      }
    }
    dial(site, from + 108, -7.6, 16, 12.2);
    this.light(from + 104, -4.8, this.ground(from + 108) + 16, '#ffe2a8', 26, 1, 3.6, 0);
    for (const [s, x, kind] of [[50, 8.6, 0], [140, -9.4, 1], [226, 9.6, 2]] as const) {
      site.put(kiosk(assets, kind), from + s, x, this.ground(from + s), 0.4 * s);
      this.light(from + s - 3.6, x - Math.sign(x) * 2.6, this.ground(from + s) + 3.4, '#ffc070', 13, 1.2, 1.4, 0);
    }
    for (const [s, x, kind, turn] of [[24, 11, 3, 0.2], [66, -12, 0, 0.5], [92, 12, 1, -0.4], [122, 11.4, 4, 0.6], [158, -12, 2, 0], [190, 12, 3, -0.3], [212, -11.6, 0, 0.4], [250, -12, 1, 0.9]] as const) this.heap(kind, from + s, x, turn, 1.05);
    for (const [s, x] of [[16, -12.6], [36, 12.4], [78, -13], [100, 12.6], [150, 12.8], [176, -13], [204, 12.4], [240, -12.8], [272, 12.6]] as const) this.pots(from + s, x, 2.6);
    this.people(from + 14, from + 290, 20, -1, -3.4, 1);
    this.people(from + 24, from + 290, 22, 1, -3.2, 1);
    for (const [s, x, kind] of [[26, 7.4, 'letter'], [96, 9, 'cup'], [240, -7.6, 'suitcase']] as const) site.put(sign(assets, kind), from + s, x, this.ground(from + s) + 10.4, -land.path.heading(from + s), 1.2);
    // Pigeons on the ground, and on the girders under the roof.
    this.pigeons.push(...flock(spot(land, from + 26, 3, this.ground(from + 26) + 0.02, new THREE.Vector3()), from + 26, 12, 4, 'hall'), ...flock(spot(land, from + 184, -1.6, this.ground(from + 184) + 26.42, new THREE.Vector3()), from + 184, 7, 1.7, 'roof'), ...flock(spot(land, from + 282, -4, this.ground(from + 282) + 0.02, new THREE.Vector3()), from + 282, 8, 3, 'crumbs'));
    this.buffet(buffet.from, buffet.to);
  }

  private buffet(from: number, to: number): void {
    const { site, assets } = this;
    const s = (from + to) / 2 + 3;
    site.put(kiosk(assets, 1), s + 5, -11.4, this.ground(s), 0.7, 1.15);
    site.put(sign(assets, 'cup'), s + 3, -6.6, this.ground(s) + 9.8, -site.land.path.heading(s) + 0.3, 1.1);
    this.light(s + 2, -8, this.ground(s) + 6.4, '#ffc070', 17, 1.4, 1.2, 0);
    site.steam.vent({ at: spot(site.land, s + 5, -11.4, this.ground(s) + 8, new THREE.Vector3()), speed: new THREE.Vector3(0, 1.6, 0), size: 0.3, grow: 1.8, life: 2.6, dense: 0.4, rate: 2 });
  }

  /** The long platform of the two strange porters. */
  private porters(): void {
    const { site, assets } = this;
    const { from, to } = site.zone('porters');
    const stop = site.zone('platforms');
    this.house(from + 4, stop.to - 2, -1, [from + 74, from + 214]);
    this.tracks(from + 6, stop.to - 4, 1);
    this.posts(from + 12, stop.to - 4, 27, [1]);
    this.posts(from + 25, stop.to - 4, 54, [-1]);
    this.train(from + 130, (s) => this.wide(s) + TRACK[0], 'local', 3, 1);
    this.train(from + 200, (s) => this.wide(s) + TRACK[2], 'local', 5, 1);
    this.wagons(from + 40, 8, this.wide(from + 90) + TRACK[3]);
    for (const [s, x, lit] of [[20, 9.8, 'red'], [152, 9.8, 'green'], [190, 9.8, 'red'], [246, 9.8, 'green']] as const) signal(site, from + s, this.wide(from + s) + x, lit, this.ground(from + s) + RAIL - 0.6);
    for (const [s, x, kind, turn] of [[18, -9.6, 0, 0.3], [30, 10.4, 3, 0.1], [58, 10.6, 1, -0.3], [84, -9, 4, 0.2], [90, 8.6, 2, 0.4], [112, -10.6, 3, 0.1], [138, -9.8, 1, 0.2], [156, 10.4, 0, -0.4], [196, -10, 2, 0], [214, 10, 4, 0.3]] as const) this.heap(kind, from + s, x, turn, 1);
    this.people(from + 12, to, 32, -1, 1.7, 0.6);
    // Every arrow shows into another direction. No wonder that the owl is lost.
    for (const [s, x, turn] of [[16, -4, 0.5], [24, 5, -0.6], [38, -6, 2.4]] as const) site.put(sign(assets, 'arrow'), stop.from + s, x, this.ground(stop.from + s) + 8.8, -site.land.path.heading(stop.from + s) + turn, 1);
    // Above the trunk of lost things hangs a suitcase.
    site.put(sign(assets, 'suitcase'), from + 66, -12.4, this.ground(from + 66) + 6.6, -site.land.path.heading(from + 66) + 0.5, 0.86);
    this.light(from + 66, -10.4, this.ground(from + 66) + 4.4, '#ffb45c', 13, 1.3, 1, 0);
    this.pigeons.push(...flock(spot(site.land, from + 218, 4, this.ground(from + 218) + 0.02, new THREE.Vector3()), from + 218, 7, 3, 'porters'));
  }

  /** The shed in which the engines sleep; behind it the water tower. */
  private depot(): void {
    const { site, assets } = this;
    const { land } = site;
    const { from, to } = site.zone('depot');
    const [a, b] = [from + 3, from + 129];
    const o: Shed = { from: a, to: b, out: 12, eaves: 22, ridge: 33, bay: 14, kinds: ['forge', 'panel', 'forge'], name: 'depot' };
    shed(site, o);
    const half = this.wide(a + 60) + o.out;
    const front = gate(assets, 'depot', { half, eaves: o.eaves, ridge: o.ridge, open: 10.6, spring: 10.6, stuff: 'brick', emblem: 'clock' });
    for (const s of [a, b]) site.put(front, s, 0, this.ground(s));
    for (const side of [-1, 1] as const) {
      strip(site, a - 4, b + 6, side, 0, 13);
      const x = side * (this.wide(from + 60) + 6);
      track(site, Array.from({ length: 34 }, (_, i) => ({ at: spot(land, a + i * 3.9, x, this.ground(a) + 0.04, new THREE.Vector3()), s: a + i * 3.9 })), true);
      for (const [k, s] of (side < 0 ? [18, 72, 112] : [38, 84]).entries()) {
        const at = from + s;
        site.put(standing.engine(assets, (['express', 'mail', 'local'] as const)[(k + (side > 0 ? 1 : 0)) % 3] as 'mail'), at, x, this.ground(at) + 0.06, -land.path.heading(at) + (k % 2 ? 0 : Math.PI));
        site.steam.vent({ at: spot(land, at + (k % 2 ? 9 : -9), x, this.ground(at) + 9.4, new THREE.Vector3()), speed: new THREE.Vector3(0, 1.8, 0), size: 0.7, grow: 4, life: 5, dense: 0.34, tone: '#c8c4d2', glow: 0.1, rate: 1.4 });
        // A fire below the boiler lights the ground.
        this.light(at, x - side * 3.4, this.ground(at) + 1.6, '#ff7a30', 12, 1.3, 1.1, 0);
      }
    }
    for (let s = a + 8, i = 0; s < b; s += 17, i++) {
      const x = (i % 2 ? 1 : -1) * 8.4;
      site.put(hanging(assets, 12), s, x, this.ground(s) + 15.4, 0, 1.2);
      this.light(s, x, this.ground(s) + 14.8, '#ffa656', 32, 2.1, 0.8, 4.4);
    }
    for (const [s, x, kind, turn] of [[14, 10, 2, 0], [80, -9.6, 0, 0.4], [100, 9.6, 1, 0.2]] as const) this.heap(kind, from + s, x, turn, 0.9);
    // Baskets full of fire, at which the stokers warm their hands.
    for (const [s, x] of [[15, -7], [33, 8.6], [52, -8.4], [74, 7.4], [96, -7.6], [118, 8.4]] as const) {
      site.put(brazier(assets), from + s, x, this.ground(from + s), s);
      const at = spot(land, from + s, x, this.ground(from + s) + 3.4, new THREE.Vector3());
      site.lamp(at, '#ff8434', 21, 1.9, 0.3, 4.4);
      site.mirrors.add(at, this.ground(from + s), '#ff7a2c', 0.8, 1.5);
      site.steam.vent({ at: at.clone().setY(at.y + 0.6), speed: new THREE.Vector3(0, 2.4, 0), size: 0.4, grow: 1.6, life: 2.2, dense: 0.2, tone: '#8a7a88', glow: 0.7, rate: 2.4 });
      if (s % 2) this.crowd.add(s % 3 ? 4 : 9, from + s + 2, x + Math.sign(x) * 2, this.ground(from + s), across(land, from + s, Math.sign(x)));
    }
    // A lantern on the mast of the water tower.
    this.light(from + 157, -4, this.ground(from) + 22, '#ffb65c', 19, 1.4, 0, 3);
    site.put(tall(assets), from + 157, -4, this.ground(from) + 18);
    // The track of the engine that sleeps in the middle.
    track(site, Array.from({ length: 12 }, (_, i) => ({ at: spot(land, from + 28 + i * 4, 0, this.ground(from) + 0.03, new THREE.Vector3()), s: from + 28 + i * 4 })), true);
    // The rail of the coal tub.
    const rail = this.ground(from + 108) + 22.8;
    lines(site, from + 92, from + 124, [{ stuff: 'metal', tone: new THREE.Color('#d9941e'), corners: [[-0.2, -0.3], [-0.2, 0.3], [0.2, 0.3], [0.2, -0.3], [-0.2, -0.3]] }], { y: () => rail });
    for (const [s, x] of [[142, -12.4], [166, 12.4], [190, -12.4], [214, 12.4], [236, -12.4]] as const) this.post(from + s, x);
    for (const side of [-1, 1] as const) {
      strip(site, b + 2, to + 2, side, 0, 14);
      fence(site, b + 8, to, side, 13);
    }
    for (const [s, x, k] of [[150, 34, 2.4], [172, -33, 2.7], [196, 35, 2.5], [222, -32, 2.3], [240, 34, 2.6]] as const) this.garden.tree(s % 4 ? 'linden_a' : 'oak_a', 'linden_lod', from + s, x, k, AUTUMN[Math.round(s) % 6] as string);
    this.heap(2, from + 160, 8.4, 0.3);
    this.heap(3, from + 206, -9, 0.1);
    this.people(from + 180, to, 30, 1, -2, 0.5);
  }

  /** A quiet corner with a bench under a tree: here somebody waits for a letter. */
  private captain(): void {
    const { site, assets } = this;
    const { land } = site;
    const { from, to } = site.zone('captain');
    for (const side of [-1, 1] as const) {
      strip(site, from - 3, to + 4, side, 0, 14);
      fence(site, from, to, side, 13);
    }
    this.posts(from + 6, to + 3, 22, [-1, 1]);
    site.put(bench(assets), from + 27, -8.6, this.ground(from + 27), across(land, from + 27, -1) - 0.4, 1.3);
    this.heap(0, from + 31, -9.4, 0.5, 0.8);
    for (const [s, x, k] of [[10, -31, 2.4], [30, -34, 2.8], [22, 33, 2.5]] as const) this.garden.tree('linden_a', 'linden_lod', from + s, x, k, AUTUMN[Math.round(s) % 6] as string);
    for (const [s, x] of [[12, -11], [20, 11.4], [34, 11]] as const) this.pots(from + s, x, 2.4);
  }

  /** Where the expresses cross the way; behind it the last platform begins. */
  private signals(): void {
    const { site, assets } = this;
    const { land } = site;
    const { from } = site.zone('signals');
    for (const s of [25, 42]) {
      crossing(site, from + s, 102, this.ground(from + s) + 0.02, this.wide(from + s) + 3);
      for (const side of [-1, 1] as const) site.put(portal(assets, 'stone'), from + s, side * 102, this.ground(from + s) + 0.02, across(land, from + s, side), [1, 1, 1]);
    }
    // More tracks that nobody uses today, with signals on both sides.
    for (const s of [64, 82, 100]) for (const side of [-1, 1]) {
      const at = (x: number): { at: THREE.Vector3; s: number } => ({ at: spot(land, from + s, x, this.ground(from + s) + 0.25, new THREE.Vector3()), s: from + s });
      track(site, side > 0 ? [at(this.wide(from + s) + 3), at(120)] : [at(-120), at(-this.wide(from + s) - 3)]);
    }
    for (const [s, x, lit] of [[12, -17, 'red'], [12, 15.6, 'green'], [34, -18.4, 'green'], [52, 17, 'red'], [72, -20, 'red'], [74, 24, 'green'], [92, -26, 'green'], [92, 19, 'red'], [114, -19, 'red'], [116, 21, 'green']] as const) signal(site, from + s, x, lit, this.ground(from + s), 1.35);
    for (const [s, x] of [[4, -13.8], [54, 13.8], [54, -13.8], [92, -13.6], [122, 13.6], [146, -13.6], [168, 13.6]] as const) this.post(from + s, x);
    this.light(from + 141, 3, this.ground(from) + 9.6, '#ffc068', 22, 1.3, 1.5, 0);
    this.light(from + 71, 0, this.ground(from) + 10.8, '#ffb85a', 18, 0.9, 0.7, 0);
    for (const s of [150, 156]) this.garden.tree('oak_a', 'oak_lod', from + s, s === 150 ? -34 : 35, 2.6, AUTUMN[s % 6] as string);
    // The post by pipes: brass that comes out of the ground and runs along the wall.
    this.light(from + 188, -13, this.ground(from) + 6, '#ffc878', 14, 1.3, 0.9, 2);
    this.heap(2, from + 194, -12.6, 0.3, 0.8);
  }

  /** The last platform: everybody waves, and the mail train stands at its end. */
  private departure(): void {
    const { site, assets } = this;
    const { from } = site.zone('signals');
    const stop = site.zone('departure');
    const start = from + 172;
    this.house(start, stop.to + 6, -1, [stop.from + 26]);
    this.tracks(start, stop.to + 2, 1);
    this.posts(start + 10, stop.to + 4, 25, [1]);
    this.posts(start + 22, stop.to + 4, 50, [-1]);
    this.train(stop.from + 40, (s) => this.wide(s) + TRACK[2], 'express', 4, 1);
    for (const [s, x, lit] of [[6, 9.8, 'green'], [52, 9.8, 'green']] as const) signal(site, stop.from + s, this.wide(stop.from + s) + x, lit, this.ground(stop.from + s) + RAIL - 0.6);
    this.people(start + 8, stop.from + 10, 16, -1, 1.6, 0.5);
    this.people(stop.from + 30, stop.to, 13, -1, 2.4, 0.6);
    for (const [s, x, kind] of [[40, -7.6, 'letter'], [54, 0, 'letter']] as const) site.put(sign(assets, kind), stop.from + s, x, this.ground(stop.from + s) + 9.6, -site.land.path.heading(stop.from + s), 1.1);
    this.heap(3, stop.from + 50, -6.4, 0.1, 0.9);
    this.heap(2, stop.from + 57, 6, -0.4, 0.9);
    this.pigeons.push(...flock(spot(site.land, start + 26, 4, this.ground(start) + 0.02, new THREE.Vector3()), start + 26, 6, 3, 'last'));
  }

  /** Roofs and windows of the town behind the tracks, the tower of its church, and trees on the hills. */
  private background(): void {
    const { town, site, garden } = this;
    const { random } = site;
    const { to } = site.zone('departure');
    town.behind({ from: -40, to: to + 20, side: 1, out: 62, depth: 122, dense: 0.8 });
    town.behind({ from: 540, to: 1200, side: -1, out: 74, depth: 122, dense: 0.7 });
    town.behind({ from: 1560, to: 2040, side: -1, out: 60, depth: 112, dense: 0.7 });
    for (const [s, x] of [[210, 108], [980, -110], [1700, 104]] as const) site.put('church', s, x, this.ground(s) - 0.4, across(site.land, s, x < 0 ? -1 : 1), 1.7);
    for (let s = -40; s < to + 30; s += random.range(9, 17)) {
      for (const side of [-1, 1]) {
        const x = side * (side > 0 ? random.range(66, 80) : random.range(48, 66));
        if (random.next() < 0.62) garden.tree(random.pick(['linden_a', 'oak_a', 'birch_a']), 'linden_lod', s, x, random.range(1.5, 2.2), random.pick(AUTUMN));
      }
    }
  }
}
