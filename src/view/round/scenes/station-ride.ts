import * as THREE from 'three';

import { RIDE_SPEED } from '../../../round/rounds/station';
import { type Point, type Tone, tones } from '../../mesher';
import type { Lamps } from '../../surface';
import { type House, HOUSES } from '../../scenes/town-kit';
import { townsman } from '../market-people';
import { lightHouse, type TownLook } from '../town';
import { awning, BAY, houseBay } from './station-house';
import { BRASS, CREAM, IRON, made, NAVY, PAPER, pillow, PLANK, RED, rod, WHITE } from './station-kit';
import { mailSack, parcelOf, suitcase } from './station-luggage';
import { beacon, fallen } from './station-guests';
import { Ground, Passing, SECOND } from './station-passing';
import { bridge, crossroad, islandRoof, kilometre, pole, slab } from './station-props';
import { lines, type Site, spot } from './station-site';
import { signalMast } from './station-track';
import { hen, mailcoach } from './station-wagons';
import { standing } from './station-trains';

/** The journey of the mail train. Its wagons lie on the way and never move; when it departs, the station, the town and the night run past them. */

/** Colours of the leaves in the light of the train, and after the first snow. */
const LEAVES = ['#ffa02c', '#f08020', '#e0602a', '#ffc648', '#f49028', '#ffb23c'];
const FROST = ['#c9d6f4', '#dfe8ff', '#b4c4ea'];
/** So many seconds until the train is fast. */
const RUN_UP = 4.2;
const SPRUCE = '#3f6a58';

export class Ride {
  readonly group = new THREE.Group();
  /** How far it has come, and how fast it is. */
  gone = 0;
  speed = 0;
  private readonly passing: Passing;
  private readonly ground: Ground;
  private readonly start: number;
  private started = false;
  /** Where on the line the snow begins, once it has been called. */
  private snowline = Infinity;
  private white = 0;
  /** Height of the roofs of the train. */
  readonly top: number;
  private puffs = 0;
  private readonly at = new THREE.Vector3();
  private readonly back = new THREE.Vector3();

  constructor(
    private readonly site: Site,
    lamps: Lamps,
    look: TownLook,
  ) {
    const { land, assets } = site;
    const { from } = site.zone('train');
    this.start = from;
    const base = land.ground(from - 2) - 1.6;
    this.top = base + 9.2;
    this.wagons(base);
    this.ground = new Ground(land, from - 3, land.path.length + 360, base);
    this.passing = new Passing(assets, land, lamps, site.shadow, base);
    this.group.add(this.ground.mesh, this.passing.group);
    this.station(from);
    this.country(from, look);
    // Rails do not show how fast one goes; therefore they may lie still.
    const rail = (x: number): readonly (readonly [number, number])[] => [[x - 0.13, -0.25], [x - 0.12, 0], [x + 0.12, 0], [x + 0.13, -0.25]];
    lines(site, from - 1, land.path.length + 330, [-2.1, 2.1, SECOND - 2.1, SECOND + 2.1].map((x) => ({ stuff: 'metal', tone: new THREE.Color('#b4c0da'), corners: rail(x) })), { y: () => base, step: 8, piece: 80 });
  }

  // ------------------------------------------------------------------------------- the train

  /** Everything of the train that is not a piece of its own. */
  private wagons(base: number): void {
    const { site } = this;
    const { land } = site;
    const train = site.zone('train');
    const night = site.zone('night');
    const mail = site.zone('mailcar');
    const engine = site.zone('engine');
    const top = base + 9.2;
    const put = (a: number, b: number, last = false): void => {
      const root = mailcoach(b - a, last);
      const s = (a + b) / 2;
      spot(land, s, 0, top, root.position);
      root.rotation.y = -land.path.heading(s);
      site.still(root, a, b);
    };
    for (const [a, b] of [[0, 28], [32.4, 60], [64.8, 92], [97, 127], [132, 166]] as const) put(train.from + a, train.from + b, a === 0);
    for (const [a, b] of [[72, 78], [146, 174], [179, 182.6]] as const) put(night.from + a, night.from + b);
    this.mailwagon(night.from + 182.6, engine.from + 8, base, mail.from);
    // Lanterns at the edges of the roofs, and leaves that the rain has stuck to them.
    const lit = (from: number, list: readonly (readonly [s: number, x: number, y: number])[]): void => {
      for (const [s, x, y] of list) {
        site.put(beacon(site.assets), from + s, x, top + y);
        site.lamp(spot(land, from + s, x * 0.86, top + y + 1.3, new THREE.Vector3()), '#ffb45c', 19, 1.7, 0.08, 2);
      }
    };
    lit(train.from, [[1.6, 3.6, -0.3], [26.6, -3.6, -0.3], [58.6, 3.6, -0.3], [90.6, -3.6, -0.3], [125.6, 3.6, -0.3], [164.6, -3.6, -0.3]]);
    lit(night.from, [[34.8, 3.7, -3.2], [52, -4.1, -2.9], [71.2, 4, -2.9], [77, -3.6, -0.3], [150, 3.6, -0.3], [172.6, -3.6, -0.3]]);
    lit(engine.from, [[14.4, 3.7, -1.2], [38, -3.7, -1.2], [47, 3.7, 0.9], [98, -3.4, -1.6], [108.4, 3.4, -1.6]]);
    for (let s = train.from + 3; s < night.from + 172; s += 5.3) {
      const local = s - night.from;
      const roof = s < night.from ? land.ground(s) > base + 9 : (local > 146 && local < 173);
      if (roof) site.put(fallen(site.assets, Math.round(s) % 3), s, site.random.range(-2.4, 2.4), top, site.random.range(0, 6.28), 0.8);
    }
    // Steam of the heating escapes between the wagons.
    for (const s of [train.from + 30.2, train.from + 62.4, train.from + 94.5, train.from + 129.5, night.from + 80, night.from + 111, night.from + 143.4, night.from + 176.5, engine.from + 11]) {
      for (const side of [-1, 1]) site.steam.vent({ at: spot(land, s, side * 3.6, base + 1.6, new THREE.Vector3()), speed: new THREE.Vector3(0, 0.6, 0), size: 0.5, grow: 2.6, life: 2.2, dense: 0.34, rate: 2.6, spread: 0.5 });
    }
  }

  /** The post office on wheels: an open floor with shelves, a table, sacks, and lamps on a cord. */
  private mailwagon(from: number, to: number, base: number, stop: number): void {
    const { site } = this;
    const { land, random } = site;
    const y = base + 2.6;
    const wide = (s: number): number => land.width(s) + 0.1;
    const s0 = (from + to) / 2;
    const heading = land.path.heading(s0);
    const middle = spot(land, s0, 0, y, new THREE.Vector3());
    const [cos, sin] = [Math.cos(heading), Math.sin(heading)];
    // World places seen from the middle of the wagon, so that everything bends with the way.
    const local = (s: number, x: number, up: number): Point => {
      const p = spot(land, s, x, y + up, new THREE.Vector3()).sub(middle);
      return [p.x * cos + p.z * sin, up, -p.x * sin + p.z * cos];
    };
    const root = made((b) => {
      const wood = b.of('wood');
      for (let s = from + 0.4, i = 0; s < to; s += 0.8, i++) {
        const w = wide(s);
        const [px, , pz] = local(s, 0, 0);
        pillow(wood, [px, -0.12, pz], [w * 2, 0.24, 0.76], 0.04, PLANK[(i * 3) % 4] as Tone, { fine: 1, turn: 0 });
        // Boards of the sides, folded down and hung on chains.
        if (i % 6 === 0) for (const side of [-1, 1]) {
          pillow(wood, local(s + 2, side * (w + 0.12), -1.3), [0.22, 2.3, 4.6], 0.05, tones('#24387a', '#31499a')[(i / 6) % 2] as Tone, { fine: 1 });
          b.of('gold').tube([local(s + 0.2, side * w, 0), local(s + 0.2, side * (w + 0.14), -2.3)], 0.06, 5, BRASS[0] as Tone);
        }
      }
      for (const side of [-1, 1]) for (let s = from; s < to - 3; s += 4) b.of('gold').beam(local(s, side * wide(s), -0.06), local(s + 4, side * wide(s + 4), -0.06), 0.18, 0.3, BRASS[0] as Tone, 0.04);
      // Below: a long frame and many wheels.
      for (const side of [-1, 1]) b.of('metal').beam(local(from, side * 3, -0.6), local(to, side * 3, -0.6), 0.5, 0.7, NAVY[1] as Tone, 0.06);
      // Masts with a cord of lamps.
      const masts: number[] = [];
      for (let s = stop - 4; s < to - 2; s += 9.4) masts.push(s);
      for (const side of [-1, 1]) {
        masts.forEach((s, i) => {
          const foot = local(s, side * (wide(s) - 0.35), 0);
          const head = local(s, side * (wide(s) - 0.35), 6.2);
          rod(b.of('gold'), foot, head, 0.12, BRASS[2] as Tone, 7);
          b.of('gold').ball(head[0], head[1] + 0.1, head[2], 0.22, BRASS[1] as Tone, 10, 7);
          const next = masts[i + 1];
          if (next === undefined) return;
          const cord = Array.from({ length: 13 }, (_, k): Point => {
            const t = k / 12;
            return local(s + (next - s) * t, side * (wide(s + (next - s) * t) - 0.35), 6.1 - 1.1 * Math.sin(t * Math.PI));
          });
          b.of('cloth').tube(cord, 0.04, 5, IRON[1] as Tone);
          for (const k of [2, 4, 6, 8, 10]) {
            const [lx, ly, lz] = cord[k] as Point;
            b.of('glow').ball(lx, ly - 0.26, lz, 0.22, tones('#ffc35a', '#ff9a4a', '#ffe08a')[(k + i) % 3] as Tone, 9, 7);
          }
        });
      }
      // Shelves with pigeonholes for the letters, at the left side.
      const shelf = (s: number, x: number, turn: number): void => {
        const [cx, , cz] = local(s, x, 0);
        const at = (u: number, up: number, out: number): Point => [cx + u * Math.cos(turn) + out * Math.sin(turn), up, cz - u * Math.sin(turn) + out * Math.cos(turn)];
        pillow(wood, at(0, 2.1, 0), [5.6, 4.2, 0.2], 0.05, tones('#5a3522')[0] as Tone, { fine: 1, turn });
        for (let i = 0; i <= 6; i++) pillow(wood, at(-2.75 + i * 0.917, 2.1, 0.55), [0.14, 4.2, 1.1], 0.04, PLANK[1] as Tone, { fine: 1, turn });
        for (let k = 0; k <= 4; k++) pillow(wood, at(0, 0.1 + k * 1.02, 0.55), [5.7, 0.14, 1.16], 0.04, PLANK[3] as Tone, { fine: 1, turn });
        for (let i = 0; i < 6; i++) for (let k = 0; k < 4; k++) {
          const what = random.next();
          const place = at(-2.29 + i * 0.917, 0.2 + k * 1.02, 0.55);
          if (what < 0.62) for (let q = 0; q < 3; q++) pillow(b.of('cloth'), [place[0], place[1] + 0.3, place[2]], [0.5, 0.42, 0.05], 0.02, q === 1 ? (CREAM[1] as Tone) : WHITE, { fine: 1, turn: turn + (q - 1) * 0.24, tilt: 0.12 });
          else if (what < 0.86) pillow(b.of('cloth'), [place[0], place[1] + 0.28, place[2]], [0.6, 0.5, 0.7], 0.05, PAPER[k % 3] as Tone, { fine: 1, turn });
        }
        pillow(b.of('gold'), at(0, 4.36, 0.5), [6, 0.16, 1.4], 0.05, BRASS[0] as Tone, { fine: 1, turn });
      };
      const left = (s: number): number => -(wide(s) - 1.3);
      // Behind the place of the task, so that no answer is hidden.
      shelf(stop - 5, left(stop - 5), Math.PI / 2);
      shelf(stop + 27.4, left(stop + 27.4), Math.PI / 2 - 0.1);
      for (const [s, x, size] of [[4, -7, 1.1], [6.4, -7.4, 0.9], [5, 7, 1.2], [31, -7.2, 1], [33.6, 6.8, 0.9]] as const) mailSack(b, local(stop + s, Math.sign(x) * Math.min(Math.abs(x), wide(stop + s) - 1), 0), size, random);
      parcelOf(b, local(stop + 22, -6.6, 0.6), [1.5, 1.2, 1.5], random, 0.3, RED);
      parcelOf(b, local(stop + 23.4, -7.2, 0.5), [1.3, 1, 1.4], random, -0.2);
      suitcase(b, local(stop + 29.4, 7.2, 0.7), [2.4, 1.4, 1.1], tones('#8a4a26')[0] as Tone, random, -0.6);
      // A hen has changed into the wrong wagon.
      hen(b, local(stop + 22, -6.6, 1.2), 0.9, new THREE.Color('#f4ead8'));
    });
    root.position.copy(middle);
    root.rotation.y = -heading;
    site.still(root, from, to);
    for (const [s, x] of [[stop + 5, -7], [stop + 15, 7], [stop + 26, -7]] as const) site.lamp(spot(land, s, x, y + 5.4, new THREE.Vector3()), '#ffb85a', 17, 1.5, 0.05, 0);
  }

  // ------------------------------------------------------------------------- what runs past

  /** The rest of the platform with everybody who waves. */
  private station(from: number): void {
    const { site, passing } = this;
    const { assets } = site;
    const end = from + 172;
    const here = (at: number): boolean => at > from - 1 && at < end;
    const first = from + BAY / 2 - 0.4;
    passing.add({ model: slab(assets), every: BAY, shift: first, where: (at) => (here(at) ? { x: 0, y: 1.6 } : null) });
    const kinds = ['window', 'door', 'window'] as const;
    kinds.forEach((kind, k) => passing.add({ model: houseBay(assets, kind, k % 2), every: BAY * 3, shift: first + k * BAY, where: (at) => (here(at) ? { x: -17.4, y: 1.6, turn: Math.PI / 2 } : null) }));
    passing.add({ model: awning(assets), every: BAY, shift: first, where: (at) => (here(at) ? { x: -17.4, y: 1.6, turn: Math.PI / 2 } : null) });
    passing.add({ model: slab(assets, true), every: BAY, shift: first, where: (at) => (here(at) ? { x: 0, y: 1.6 } : null) });
    passing.add({ model: islandRoof(assets), every: BAY * 2, shift: first, where: (at) => (here(at) ? { x: 33, y: 1.6, scale: [1, 1, 2] } : null) });
    passing.add({ model: 'lamp_post', every: 21, shift: from + 9, where: (at) => (at > from && at < end + 160 ? { x: -6.6, y: at < end ? 1.6 : -1.2, turn: Math.PI / 2, scale: 1.3 } : null), light: { y: 7, color: '#ffae48', radius: 24, power: 1.8 } });
    for (let kind = 0; kind < 5; kind++) passing.add({ model: townsman(assets, (kind * 3 + 1) % 10), every: 23, shift: from + 6 + kind * 4.1, where: (at, _n, luck) => (here(at) ? { x: -8.4 - luck(1) * 3, y: 1.6, turn: Math.PI / 2 - 0.4 + luck(2) * 0.8 } : null) });
    // Behind the station wait the goods wagons.
    (['box', 'tank', 'open'] as const).forEach((kind, k) => passing.add({ model: standing.goods(assets, kind), every: 46.8, shift: end + 10 + k * 15.6, where: (at, n) => (at > end && (at < end + 260 || Math.floor(n / 6) % 7 === 3) ? { x: SECOND, turn: k ? 0 : Math.PI } : null) }));
  }

  /** Lamps, poles, trees, houses and bridges of the open line. */
  private country(from: number, look: TownLook): void {
    const { site, passing } = this;
    const { assets } = site;
    const open = from + 180;
    /** Villages: the first one is the edge of the town. */
    const village = (at: number): boolean => at > open - 20 && (at < open + 380 || (at - open) % 1150 < 260);
    const frosty = (at: number): boolean => at > this.snowline;
    passing.add({ model: pole(assets), every: 40, shift: open, view: 260, where: (at) => (at > open - 10 ? { x: 9, y: -1.2 } : null) });
    passing.add({ model: signalMast(assets, 'green'), every: 240, shift: open + 36, where: (at) => (at > open ? { x: 7.4, y: -1.1, scale: 1.2 } : null), light: { y: 9.4, x: 2, color: '#2fff9a', radius: 19, power: 1.2 } });
    passing.add({ model: signalMast(assets, 'red'), every: 240, shift: open + 156, where: (at) => (at > open ? { x: 22, y: -1.2, scale: 1.2 } : null), light: { y: 7.2, color: '#ff3428', radius: 19, power: 1.2 } });
    passing.add({ model: kilometre(assets), every: 27, shift: open + 5, where: (at) => (at > open ? { x: -6.2, y: -1.2 } : null) });
    passing.add({ model: bridge(assets), every: 610, shift: open + 330, view: 320, where: (at) => (at > open ? { x: 7.3, y: -1.2 } : null), light: { y: 15, color: '#ffb050', radius: 26, power: 1.6 } });
    passing.add({ model: crossroad(assets), every: 460, shift: open + 148, where: (at) => (at > open ? { x: 0, y: -1.1 } : null), light: { y: 5, x: -8, color: '#ff4030', radius: 18, power: 1.4 } });
    passing.add({ model: townsman(assets, 5), every: 460, shift: open + 152, where: (at) => (at > open ? { x: -14, y: -1.2, turn: 1.4 } : null) });
    passing.add({ model: townsman(assets, 2), every: 460, shift: open + 155, where: (at) => (at > open ? { x: -15.5, y: -1.2, turn: 1.2 } : null) });
    // Close to the rails: bushes. They are gone at once.
    for (const [model, k] of [['bush_a', 0], ['bush_b', 1]] as const) {
      passing.add({ model, every: 11, shift: open + k * 5.5, view: 150, dry: true, where: (at, n, luck) => (at > open && luck(1) < 0.8 ? { x: (n + k) % 2 ? -7.4 - luck(2) * 4 : 22.5 + luck(2) * 5, y: -1.5, scale: 0.7 + luck(3) * 0.9, turn: luck(4) * 6.28, color: frosty(at) ? (FROST[n % 3] as string) : (LEAVES[(n * 5 + k) % 6] as string) } : null) });
    }
    // Trees: single ones near the line, a wood behind them.
    for (const [model, k] of [['linden_lod', 0], ['oak_lod', 1], ['birch_lod', 2]] as const) {
      passing.add({ model, every: 26, shift: open + k * 8.7, view: 250, dry: true, where: (at, n, luck) => (at > open && luck(1) < (village(at) ? 0.45 : 0.86) ? { x: (luck(2) < 0.5 ? -1 : 1) * (luck(5) < 0.3 ? 15 : 27) - (luck(2) < 0.5 ? 1 : -1) * luck(3) * 9 + (luck(2) < 0.5 ? 0 : 10), y: -1.6, scale: 1.2 + luck(4) * 0.8, turn: luck(6) * 6.28, color: frosty(at) ? (FROST[(n + k) % 3] as string) : (LEAVES[(n * 7 + k) % 6] as string) } : null) });
    }
    for (const side of [-1, 1]) {
      passing.add({ model: 'linden_lod', every: 10, shift: open + side, view: 330, dry: true, where: (at, n, luck) => (at > open && luck(1) < (village(at) ? 0.3 : 0.75) ? { x: side * (58 + luck(2) * 28), y: 0, scale: 1.3 + luck(3) * 0.7, turn: luck(4) * 6.28, color: frosty(at) ? (FROST[n % 3] as string) : (LEAVES[(n * 5) % 6] as string) } : null) });
      passing.add({ model: 'spruce_far', every: 8, shift: open + side * 3, view: 330, dry: true, where: (at, n, luck) => (at > open + 300 && luck(1) < (village(at) ? 0.2 : frosty(at) ? 1 : 0.6) ? { x: side * (side > 0 ? 44 : 38) + side * luck(2) * 46, y: 0, scale: 1.3 + luck(3) * 1.1, turn: luck(4) * 6.28, color: frosty(at) ? (FROST[(n + 1) % 3] as string) : SPRUCE } : null) });
    }
    // Houses with warm windows.
    ([...HOUSES].slice(0, 6) as House[]).forEach((house, k) => {
      const model = lightHouse(assets, house, look, look.walls[k % look.walls.length] as string, look.roofs[k % look.roofs.length] as string);
      passing.add({ model, every: 78, shift: open + k * 13, view: 330, where: (at, _n, luck) => (village(at) ? { x: k % 2 ? -(26 + luck(1) * 26) : 40 + luck(1) * 26, y: -1 + luck(1), scale: 1 + luck(2) * 0.2, turn: (k % 2 ? 1 : -1) * (Math.PI / 2) + (luck(3) - 0.5) * 0.5 } : null) });
    });
  }

  // ----------------------------------------------------------------------------- on the move

  /** The guard has whistled. */
  depart(): void {
    this.started = true;
  }

  /** From here on the trees that come are white. */
  frost(s: number): void {
    this.snowline = s + this.gone + 130;
  }

  /** How much of its speed the train has, 0 to 1. */
  get share(): number {
    return this.speed / RIDE_SPEED;
  }

  /** `s`: where she is. Returns whether she is on the train. */
  update(dt: number, s: number): boolean {
    const { start, site, at, back } = this;
    const near = s > start - 200;
    this.group.visible = near;
    if (!near) return false;
    if (s > start + 8 && !this.started) {
      this.started = true;
      // Somebody has been put into the middle of the journey.
      if (s > start + 40) {
        this.speed = RIDE_SPEED;
        this.gone = 420 + s - start;
      }
    }
    if (this.started) this.speed = Math.min(RIDE_SPEED, this.speed + (RIDE_SPEED / RUN_UP) * dt * (0.35 + 1.3 * this.share));
    this.gone += this.speed * dt;
    this.white += ((this.snowline < Infinity ? THREE.MathUtils.smoothstep(this.gone + s - this.snowline + 150, 0, 260) : 0) - this.white) * (1 - Math.exp(-dt * 2));
    this.passing.update(s, this.gone);
    this.ground.set(this.gone, this.speed, this.white);
    // The smoke of the engine flows back above the whole train.
    const heading = site.land.path.heading(s);
    back.set(-Math.sin(heading), 0, Math.cos(heading));
    site.steam.wind.set(0.8, 0, 0.3).addScaledVector(back, this.speed * 0.72);
    if (this.share > 0.3) {
      this.puffs += dt * 9 * this.share;
      for (; this.puffs > 1; this.puffs--) {
        const far = Math.min(s + 55 + Math.random() * 60, site.land.path.length - 16);
        spot(site.land, far, (Math.random() - 0.4) * 9, this.top + 5 + Math.random() * 5, at);
        site.steam.puff({ at, speed: back.clone().multiplyScalar(this.speed * 0.5).setY(1.6), size: 3, grow: 9, life: 3.6, dense: 0.46, tone: '#dcdcf0', spread: 0.2 });
      }
    }
    return s > start;
  }

  dispose(): void {
    this.passing.dispose();
    this.ground.dispose();
  }
}
