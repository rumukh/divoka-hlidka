import * as THREE from 'three';

import type { Assets } from '../../assets';
import { flowerPot } from '../market';
import type { Crowd } from '../market-people';
import { edge, fence, platform, strip } from './station-ground';
import { hanging } from './station-halls';
import { awning, BAY, bench, gable, houseBay, stack } from './station-house';
import { luggageHeap } from './station-luggage';
import { islandRoof } from './station-props';
import { across, every, type Site, spot } from './station-site';
import { track } from './station-track';
import { standing } from './station-trains';

/** The hands of the builders: lamps with their mirror images, people, the station house, tracks and trains. */

/** So deep lie the rails below the platforms. */
export const RAIL = -1.6;
/** Distance of the tracks from the edge of the way. */
export const TRACK = [5.4, 14.4, 33.6, 42.6] as const;
/** The other platform: from and to. */
const ISLAND = [19.6, 28.4] as const;
/** Heaps of luggage that stand everywhere: suitcases, parcels, a trolley. The others only have places of their own. */
const COMMON = [0, 1, 3] as const;
/** Flowers of the station: geraniums in pots, baskets and buckets. */
const POTS = [4, 2, 9] as const;
/** From the edge of the way to the front of the station house. */
const HOUSE = 7.7;

export class Builder {
  constructor(
    protected readonly site: Site,
    protected readonly crowd: Crowd,
  ) {}

  protected get assets(): Assets {
    return this.site.assets;
  }
  protected wide(s: number): number {
    return this.site.land.width(Math.min(Math.max(s, 0), this.site.land.path.length));
  }
  protected ground(s: number): number {
    return this.site.land.ground(Math.min(Math.max(s, 0), this.site.land.path.length));
  }

  // ------------------------------------------------------------------------------- small things

  /** A lamp on its post, and its light in the wet stones. */
  protected post(s: number, x: number, power = 1.25): void {
    const { site } = this;
    const y = this.ground(s);
    site.put('lamp_post', s, x, y - 0.05, across(site.land, s, x < 0 ? -1 : 1), 1.3);
    this.light(s, x, y + 6.95, '#ffae48', 20, power, 0.55, 3.2);
  }

  /** Light, its halo, and its mirror image. `wide`: half its width in the mirror; 0 = none. */
  protected light(s: number, x: number, y: number, color: string, radius: number, power: number, wide = 0.5, halo = 2.6): void {
    const { site } = this;
    const at = spot(site.land, s, x, y, new THREE.Vector3());
    site.lamp(at, color, radius, power, 0.04, halo);
    if (wide > 0) site.mirrors.add(at, this.ground(s), color, wide, 1.5);
  }

  protected posts(from: number, to: number, step: number, sides: readonly (-1 | 1)[], inside = 0.4): void {
    let k = 0;
    for (let s = from; s < to; s += step) for (const side of sides) this.post(s + (k++ % 2) * step * 0.5, side * (this.wide(s) - inside));
  }

  /** People on a line beside the way. `x`: from its edge outwards. */
  protected people(from: number, to: number, step: number, side: -1 | 1, x: number, spread = 1.4): void {
    const { crowd, site } = this;
    const { random, land } = site;
    for (let s = from + random.range(0, step); s < to; s += step * random.range(0.6, 1.4)) {
      const at = side * (this.wide(s) + x + random.range(-spread, spread));
      const turn = across(land, s, side) + random.range(-0.9, 0.9);
      crowd.add(random.int(0, 9), s, at, this.ground(s), turn);
      if (random.next() < 0.45) crowd.add(random.int(0, 9), s + 1.9, at + random.range(-0.5, 0.5), this.ground(s), turn + Math.PI * random.range(0.6, 1.3));
      if (random.next() < 0.5) site.put(luggageHeap(this.assets, random.pick(COMMON), random), s - 3, at, this.ground(s), turn + random.range(-0.4, 0.4), random.range(0.62, 0.85));
    }
  }

  protected pots(s: number, x: number, scale = 2.1): void {
    const { site } = this;
    site.put(flowerPot(this.assets, site.random.pick(POTS)), s, x, this.ground(s), site.random.range(0, 6.28), scale);
  }

  protected heap(kind: number, s: number, x: number, turn = 0, scale = 1): void {
    this.site.put(luggageHeap(this.assets, kind, this.site.random), s, x, this.ground(s), -this.site.land.path.heading(s) + turn, scale);
  }

  // ------------------------------------------------------------------------------ large things

  /** The station house beside the way. Where it has a gable there is no roof over the platform. */
  protected house(from: number, to: number, side: -1 | 1, gables: readonly number[] = [], out = HOUSE): void {
    const { site, assets } = this;
    const { land, random } = site;
    // Few different bays: each of them costs a handful of draw calls.
    const order = ['window', 'window', 'door', 'window', 'poster', 'window'] as const;
    strip(site, from - 4, to + 4, side, 0.4, out + 0.4);
    every(from, to, BAY, (s, i, long) => {
      const at = (q: number): number => side * (this.wide(q) + out);
      const y = this.ground(s);
      const turn = across(land, s, side);
      const k = spot(land, s - long / 2, at(s), 0).distanceTo(spot(land, s + long / 2, at(s), 0, new THREE.Vector3())) / BAY;
      const near = gables.some((g) => Math.abs(g - s) < 12);
      const kind = order[i % order.length] as (typeof order)[number];
      site.put(houseBay(assets, near ? 'window' : kind, kind === 'window' ? 0 : 1), s, at(s), y, turn, [k, 1, 1]);
      if (i % 3 === 1) site.put(stack(assets), s, side * (this.wide(s) + out + 7), y + 21.4, turn);
      // Warm windows lie on the wet stones like carpets.
      if (kind !== 'poster') site.mirrors.add(spot(land, s, side * (this.wide(s) + out - 0.4), y + 4, new THREE.Vector3()), y, '#ff9a3c', 1.7, 0.42);
      if (near) return;
      site.put(awning(assets), s, at(s), y, turn, [k, 1, 1]);
      if (i % 2 === 0) {
        site.put(hanging(assets, 2.2), s, side * (this.wide(s) + out - 3.6), y + 6.6, turn, 0.8);
        this.light(s, side * (this.wide(s) + out - 3.6), y + 6.5, '#ffb050', 14, 1.1, 0.7, 2.4);
      }
      if (i % 3 === 0) site.put(bench(assets), s, side * (this.wide(s) + out - 1.6), y, turn, 1.15);
      else if (i % 3 === 1) this.pots(s + 1.4, side * (this.wide(s) + out - 1.9));
      else this.heap(random.pick(COMMON), s, side * (this.wide(s) + out - 2.4), (side * Math.PI) / 2, 0.95);
      if (i % 4 === 2) this.pots(s - 2.4, side * (this.wide(s) + 0.9), 1.9);
    });
    for (const s of gables) {
      const { model, clock } = gable(assets);
      const y = this.ground(s);
      site.put(model, s, side * (this.wide(s) + out + 0.2), y, across(land, s, side));
      const at = spot(land, s, side * (this.wide(s) + out - 3), y + clock[1], new THREE.Vector3());
      site.lamp(at, '#ffdf9a', 18, 0.7, 0, 5);
      site.mirrors.add(at, y, '#ffd9a0', 2.4, 0.9);
      for (const dz of [-9, 9]) this.pots(s + dz, side * (this.wide(s) + out - 3.4), 2.6);
    }
  }

  /** Tracks beside the platform, another platform behind them, and a fence. */
  protected tracks(from: number, to: number, side: -1 | 1, all = true): void {
    const { site, assets } = this;
    edge(site, from, to, side);
    // A line changes its place when the way becomes wider: it follows slowly.
    const lane = (x: number): void => {
      const line: { at: THREE.Vector3; s: number }[] = [];
      for (let s = from; s <= to; s += 4) line.push({ at: spot(site.land, s, side * (this.wide(s) + x), this.ground(s) + RAIL, new THREE.Vector3()), s });
      track(site, line);
    };
    for (const x of all ? TRACK : TRACK.slice(0, 2)) lane(x);
    if (!all) return;
    platform(site, from, to, side, ...ISLAND);
    fence(site, from, to, side, 49);
    const mid = (ISLAND[0] + ISLAND[1]) / 2;
    every(from, to, BAY * 1.5, (s, i, long) => {
      const x = side * (this.wide(s) + mid);
      const y = this.ground(s);
      site.put(islandRoof(assets), s, x, y, -site.land.path.heading(s), [1, 1, long / BAY]);
      if (i % 2) this.light(s, x, y + 6.4, '#ffb45a', 17, 1, 0.8, 3);
      if (i % 3 === 0) site.put(bench(assets), s, x - side * 1.4, y, across(site.land, s, side), 1.1);
    });
    this.people(from + 6, to - 6, 17, side, mid, 2.6);
  }

  /** Coaches behind an engine on one of the tracks. `head`: place of the engine; `dir` 1 = it looks along the way. */
  protected train(head: number, x: (s: number) => number, livery: 'mail' | 'express' | 'local', coaches: number, dir: 1 | -1, steam = true): void {
    const { site, assets } = this;
    const { land } = site;
    const y = (s: number): number => this.ground(s) + RAIL;
    const turn = (s: number): number => -land.path.heading(s) + (dir > 0 ? 0 : Math.PI);
    site.put(standing.engine(assets, livery), head, x(head), y(head), turn(head));
    for (let i = 0; i < coaches; i++) {
      const s = head - dir * (12.4 + 15 + i * 28.6);
      site.put(standing.coach(assets, livery, 27, i === coaches - 1), s, x(s), y(s), turn(s));
    }
    const front = head + dir * 8.9;
    if (steam) site.steam.vent({ at: spot(land, front, x(front), y(front) + 9.4, new THREE.Vector3()), speed: new THREE.Vector3(0, 5.5, 0), size: 1.1, grow: 7.5, life: 5.2, dense: 0.5, tone: '#dfe0f2', rate: 5.5, spread: 0.3 });
    const cylinder = head + dir * 7;
    if (steam) for (const side of [-1, 1]) site.steam.vent({ at: spot(land, cylinder, x(cylinder) + side * 3, y(cylinder) + 1.4, new THREE.Vector3()), speed: new THREE.Vector3(side * 0.6, 0.5, 0), size: 0.6, grow: 3.4, life: 3.4, dense: 0.4, rate: 2.2, spread: 0.5 });
    const lamp = spot(land, head + dir * 12.6, x(head), y(head) + 6.6, new THREE.Vector3());
    site.lamp(lamp, '#ffe0a0', 20, 0.9, 0, 4);
    site.mirrors.add(lamp, this.ground(head), '#ffe0a0', 0.8, 1.2);
  }

  /** A row of goods wagons. */
  protected wagons(from: number, count: number, x: number, y = RAIL): void {
    const { site, assets } = this;
    for (let i = 0; i < count; i++) {
      const s = from + i * 15.6;
      site.put(standing.goods(assets, (['box', 'tank', 'open', 'box'] as const)[(i * 3 + Math.round(from)) % 4] as 'box'), s, x, this.ground(s) + y, -site.land.path.heading(s) + (i % 2 ? Math.PI : 0));
    }
  }
}
