import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import type { Solid } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { Debris, Sparks } from '../../effects';
import { G } from '../../globals';
import { Crowd, MUSICIANS, TOWNSPEOPLE } from '../market-people';
import { bunting, flowerPot, heap, HEAPS, lampionCord, marketStall, POTS, STALLS, windowBox } from '../market';
import { flock, type PigeonPlace, Pigeons } from '../pigeons';
import { AUTUMN, type Piece, type Season } from '../pieces';
import { type RoundContext, RoundScenery } from '../scenery';
import { useClimate } from '../../surface';
import { Water } from '../../water';
import type { House } from '../../scenes/town-kit';
import { COBBLES, FAR_AUTUMN, FarLand, MARKET_DAY, paintHouse, type PlacedHouse, repaint, sillsOf, Town, type TownLook } from '../town';
import { BAND_DANGERS, BAND_PIECES, bigWheel, fairTent, trombone, WHEEL, wheelStand } from './square-band';
import { CHEESE, Puffs, RollingCheese } from './square-cheese';
import { carp, MARKET_DANGERS } from './square-dangers';
import { FOUNTAIN_PIECES, FountainWater, frogJet } from './square-fountain';
import { MOODS } from './square-moods';
import { balance, STALL_PIECES } from './square-stalls';
import { bakeryFront, banner, basinRim, castleHill, cellarDoor, cheeseSign, cheeseTower, farm, junk, JUNK, postColumn, potCord, sundial, townWall } from './square-town';

/** Round 4: market day in a little town, in the late sun of November. */

const SEASON: Season = { ...AUTUMN, dry: false };
/** The same town when the lamps are lit. */
const EVENING: TownLook = { ...MARKET_DAY, lit: 0.62, glow: 0.9, pane: '#2a3458', coats: 1 };
/** The house with a high, flat front: for balconies. */
const GABLES: readonly House[] = ['house_a'];
const LINDEN = ['#f0b233', '#eb9f28', '#dd8a1f', '#f4c244', '#d87a22'] as const;

/** What the cheese breaks: colours of the pieces, and what flies up from it. */
const SMASH: Readonly<Record<string, { chips: readonly string[]; dust: readonly string[]; long: number; count: number }>> = {
  barrels: { chips: ['#a9764a', '#c99a68', '#966640', '#5a5660'], dust: ['#e8d8bc', '#d8c4a0'], long: 4, count: 46 },
  handcart_big: { chips: ['#a9764a', '#bd8a5a', '#c99a68', '#ee7f1e', '#d8322a'], dust: ['#e8d8bc'], long: 3.4, count: 54 },
  mattress: { chips: ['#ffffff', '#f4f0ff'], dust: ['#ffffff', '#f8f4ee', '#eef0ff'], long: 0.1, count: 60 },
  wall: { chips: ['#c8b698', '#d8c8ae', '#b85a34'], dust: ['#e0d0b8'], long: 1, count: 44 },
  shed: { chips: ['#b8522e', '#cc6a40', '#a9764a', '#966640'], dust: ['#e8d8bc'], long: 1.6, count: 48 },
};

interface Smashed {
  piece: Piece;
  s: number;
  done: boolean;
}

export class SquareScenery extends RoundScenery {
  private readonly town: Town;
  private readonly crowd: Crowd;
  private readonly pigeons: Pigeons;
  private readonly cheese: RollingCheese;
  private readonly debris = new Debris(360);
  private readonly puffs = new Puffs();
  private readonly notes = new Sparks(500);
  private readonly water: FountainWater;
  private readonly basin: Water;
  private readonly fragile: Smashed[] = [];
  private readonly springs: { piece: Piece; cloth: THREE.Object3D }[] = [];
  private readonly carts: { solid: Solid; wheels: readonly THREE.Object3D[]; r: number }[] = [];
  private readonly hill: THREE.Group;
  private readonly castle: THREE.Object3D;
  private readonly far: FarLand;
  private readonly wheel: THREE.Group;
  private readonly spin: { s: number; period: number; phase: number };
  private readonly scales: { beam: THREE.Object3D; pans: readonly [Piece, Piece]; s: number } | null = null;
  /** The cheese on its stall, before it breaks loose; seconds since then. */
  private readonly prize = RollingCheese.model();
  private readonly home = RollingCheese.model();
  private readonly ride: THREE.Object3D | undefined;
  private loose = -1;
  private band = 0;
  private beat = 0;
  private readonly spot = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();

  constructor(c: RoundContext) {
    const starts = (zone: string): number => c.land.path.starts[c.def.stretches.findIndex((stretch) => stretch.zone === zone)] ?? 0;
    // It rolls between her and the camera, and must not become transparent there.
    useClimate(null);
    const cheese = new RollingCheese(c.land, () => c.round);
    let dive: (at: THREE.Vector3) => void = () => undefined;
    super(c, {
      country: { ...COBBLES, own: () => true },
      season: SEASON,
      hills: (s, out) => {
        // Meadows before the gate; inside the walls everything is level.
        const outside = 1 - smooth(60, 84, s);
        return outside * ((fbm(s * 0.02, 4, out * 0.03, 3) + 0.3) * 5 * smooth(3, 40, out) + smooth(50, 170, out) * 16) + (1 - outside) * smooth(95, 180, out) * 8;
      },
      pieces: { ...STALL_PIECES, ...FOUNTAIN_PIECES, ...BAND_PIECES },
      dangers: { ...MARKET_DANGERS, ...BAND_DANGERS, jet: frogJet(starts('fountain') + 74), carp: carp((at) => dive(at)) },
      chasers: { cheese: () => cheese },
      door: () => cellarDoor(),
      moods: MOODS,
      answers: 'town',
      shadeless: ['metal', 'gold', 'leaf', 'cap', 'stone'],
      weather: [['pollen', 0.5]],
    });
    this.cheese = cheese;
    this.behind = { back: 7.6, up: 7.2 };
    dive = (at) => this.basin.ripple(at.x, at.z, 0.8, G.uTime.value);
    this.town = new Town({ assets: c.assets, land: c.land, country: this.country, random: this.random, put: (...o) => this.put(...o), lamp: (...o) => this.lamp(...o) }, MARKET_DAY);
    this.crowd = new Crowd(c.assets, c.land, this.random);
    this.meadow();
    this.streets();
    this.market();
    this.crowds();
    this.fair();
    this.lane();
    this.evening();
    this.water = this.fountain();
    this.basin = this.carps();
    this.pigeons = new Pigeons(this.pigeonPlaces(), () => c.sound('pigeons', { gain: 0.6 }));
    [this.wheel, this.spin] = this.bigWheel();
    this.scales = this.townScales();
    this.ride = this.pieces.all.find(({ solid }) => solid.look === 'carousel')?.root.userData.turns as THREE.Object3D | undefined;
    this.hill = castleHill(c.assets, this.weak);
    // The castle itself, above the upper market: only when the one in the distance has gone.
    const upper = this.zone('steps').from + 158;
    this.castle = this.model(paintHouse(c.assets, 'castle', { ...MARKET_DAY, lit: 0.1 }, '#f2e4c8', '#c05a3c'));
    this.at(upper, -84, 2, this.castle.position);
    this.castle.rotation.y = this.town.facing(upper, -1);
    this.castle.scale.setScalar(1.1);
    this.group.add(this.castle);
    this.far = new FarLand(c.assets, FAR_AUTUMN);
    this.group.add(this.hill, this.far.group, this.crowd.group, this.pigeons.group, this.debris.mesh, this.puffs.mesh, this.notes.mesh);
    this.crowd.build(c.quality.shadows ? c.shadow : null);
    for (const piece of this.pieces.all) {
      const { springs, wheels, wheelRadius } = piece.root.userData as { springs?: THREE.Object3D; wheels?: THREE.Object3D[]; wheelRadius?: number };
      if (springs) this.springs.push({ piece, cloth: springs });
      if (wheels && piece.solid.move) this.carts.push({ solid: piece.solid, wheels, r: wheelRadius ?? 1 });
      if (SMASH[piece.solid.look] && ['lane', 'bend'].includes(piece.solid.zone)) this.fragile.push({ piece, s: piece.solid.s, done: false });
    }
    cheese.hooks = {
      thump: (at, power) => this.thump(at, power),
      pass: (s, _x, at) => this.smash(s, at),
      home: (at) => this.arrive(at),
    };
    this.finish();
  }

  // -------------------------------------------------------------------------------- the town

  /** Puts something made here on the ground for good. `turn` 0 looks back along the way. */
  private stand(what: THREE.Object3D, s: number, x: number, turn = 0, y = 0, reach = 12): THREE.Object3D {
    this.at(s, x, y, what.position);
    what.rotation.y = this.towards(s, turn);
    if (this.c.quality.shadows) this.c.shadow.add(what);
    this.still(what, s - reach, s + reach);
    return what;
  }

  /** A country road between meadows, and the gate of the town. */
  private meadow(): void {
    const { random, c } = this;
    const gate = 86;
    this.wood(-40, 74, { kinds: [{ model: 'linden_a', far: 'linden_lod', size: [0.8, 1.25], share: 3, colors: LINDEN }, { model: 'oak_a', far: 'oak_lod', size: [0.7, 1], share: 1, colors: ['#d9552b', '#e0821e', '#c8902a'] }], every: 13, near: 8, reach: 120 });
    this.border(-40, 74, { models: [{ model: 'grass_a', size: [0.7, 1.2], share: 5, colors: ['#c8a640', '#a89a3c', '#9aa84a'] }, { model: 'grass_b', size: [0.6, 1], share: 4, colors: ['#b8a03c', '#8f9a42'] }, { model: 'bush_a', size: [0.5, 0.9], share: 1, colors: LINDEN }], every: 1.1 });
    const model = paintHouse(c.assets, 'gatehouse', MARKET_DAY, '#e8c88a', '#b9573a');
    this.put(model, gate, 0, [1.12, 0.9, 1.1], { y: -0.2, turn: this.towards(gate) });
    // The wall of the town on both sides, with houses behind it.
    for (const side of [-1, 1] as const) {
      for (let i = 0; i < 7; i++) this.put(townWall(c.assets), gate + 0.6, side * (17 + 5 + i * 10), 1, { y: -0.3, turn: this.towards(gate) });
      this.town.behind({ from: gate + 12, to: gate + 60, side, out: 24, depth: 90 });
    }
    // Hay, churns and pumpkins of those who come to the market.
    for (const [s, x, model_, size] of [[12, 12, 'haybale', 1.6], [14.4, 13.8, 'haybale', 1.6], [13, 13, 'haybale', 1.5], [46, -13, 'haybale', 1.6], [48, -15, 'haybale', 1.6]] as const) this.put(model_, s, x, size, { turn: random.range(0, 6), y: size * 0.95 + (s === 13 ? 1.7 : 0) });
    for (const [s, x, kind] of [[36, 11.4, 2], [41, 12.6, 7], [62, -11.2, 2], [68, 11, 1], [73, -10.6, 4], [97, 10.4, 0], [101, -10.2, 7]] as const) this.put(heap(c.assets, kind), s, x, 1.15, { turn: this.towards(s, random.range(-0.6, 0.6)), small: true });
    for (const [s, x] of [[26, -12], [27, -13.6], [52, 13.4], [53, 12]] as const) this.put('sunflower', s, x, random.range(1, 1.3), { y: 0.2, small: true });
  }

  /** The houses, and what hangs on them. */
  private streets(): void {
    const { town, random, c } = this;
    const z = (name: string): { from: number; to: number } => this.zone(name);
    const { path } = c.land;
    const street = z('street').from;
    const steps = z('steps').from;
    const rows: readonly (readonly [from: number, to: number, side: -1 | 1, out: number, kinds?: readonly House[]])[] = [
      [98, street + 6, -1, 4.5], [98, street + 6, 1, 4.5],
      // Behind the balconies stand high gables; elsewhere there is room for stalls.
      [street + 6, street + 77, 1, 5.2], [street + 78.4, street + 90, 1, 0.1, GABLES], [street + 89.8, street + 229, 1, 5.2], [street + 230.9, street + 243, 1, 0.1, GABLES], [street + 242.4, street + 254, 1, 4],
      [street + 6, street + 107, -1, 5.2], [street + 108.4, street + 120, -1, 0.1, GABLES], [street + 119.8, street + 254, -1, 5.2],
      [z('queue').from - 2, z('fruit').from + 4, -1, 3], [z('queue').from - 2, z('fruit').from + 4, 1, 3],
      [z('fruit').from + 4, z('school').to - 2, -1, 6.5], [z('fruit').from + 4, z('school').to - 2, 1, 6.5],
      [z('fountain').from - 2, z('fountain').to + 6, -1, 15], [z('fountain').from - 2, z('fountain').to + 6, 1, 17],
      [z('flowers').from + 6, z('flowers').from + 70, -1, 6], [z('flowers').from + 71, z('flowers').from + 142, -1, -3.7], [z('flowers').from + 142, z('junk').from + 4, -1, 5],
      [z('flowers').from + 6, z('junk').from + 4, 1, 7.5],
      [z('junk').from + 4, z('band').from - 6, -1, 6], [z('junk').from + 4, z('band').from - 6, 1, 5],
      [z('band').from - 6, z('gloves').from - 4, -1, 17], [z('band').from - 6, z('gloves').from - 4, 1, 15],
      [z('gloves').from - 4, steps + 16, -1, 4], [z('gloves').from - 4, steps + 16, 1, 4],
      [steps + 16, steps + 36, 1, 0.3], [steps + 36.4, steps + 48, 1, 0.1, GABLES], [steps + 47.8, steps + 118, 1, 0.3],
      [steps + 16, steps + 66, -1, 0.3], [steps + 66.4, steps + 78, -1, 0.1, GABLES], [steps + 77.8, steps + 118, -1, 0.3],
      [steps + 118, z('lane').from + 8, 1, 7.5], [steps + 118, z('lane').from + 8, -1, 9],
      [z('lane').from + 8, z('bakery').from - 4, -1, 0.8], [z('lane').from + 8, z('bakery').from - 4, 1, 0.8],
      [z('bakery').from - 4, z('evening').from + 4, 1, 4],
    ];
    // Every quarter has its own colours.
    const quarters = ['fruit', 'flowers', 'steps', 'bend'].map((name) => z(name).from - 12);
    const paint = (s: number): TownLook => repaint(MARKET_DAY, quarters.filter((from) => s >= from).length % 3);
    for (const [from, to, side, out, kinds] of rows) {
      town.look = paint(from);
      this.dress(town.row({ from, to, side, out, gaps: 0.03, ...(kinds ? { kinds } : {}) }));
    }
    town.look = EVENING;
    this.dress(town.row({ from: z('evening').from + 4, to: path.length + 120, side: -1, out: 7, gaps: 0.03 }));
    this.dress(town.row({ from: z('evening').from + 4, to: path.length + 120, side: 1, out: 7, gaps: 0.03 }));
    // The end of the square, across the way.
    town.behind({ from: path.length + 40, to: path.length + 130, side: 1, out: -8, depth: 14 });
    town.behind({ from: path.length + 40, to: path.length + 130, side: -1, out: -8, depth: 14 });
    town.behind({ from: z('evening').from, to: path.length + 120, side: 1, out: 25, depth: 60 });
    town.behind({ from: z('evening').from, to: path.length + 120, side: -1, out: 25, depth: 60 });
    for (const side of [-1, 1] as const) {
      const edges = [150, ...quarters.slice(0, 2), z('gloves').to];
      edges.slice(1).forEach((to, i) => {
        town.look = paint(edges[i] as number);
        town.behind({ from: edges[i] as number, to, side, out: 27, depth: 66 });
      });
      town.look = paint(z('steps').from);
      town.behind({ from: z('steps').from + 10, to: z('bakery').to, side, out: 18, depth: 50 });
    }
    town.look = MARKET_DAY;
    this.wood(110, path.length + 130, { kinds: [{ model: 'linden_lod', far: 'linden_lod', size: [0.9, 1.4], share: 3, colors: LINDEN }, { model: 'spruce_lod', far: 'spruce_lod', size: [0.8, 1.2], share: 1, tints: ['#8fa860', '#7f9c5a'] }], every: 18, near: 66, reach: 108 });
    // Trees between the houses and on the wide places.
    for (const [zone, at, x] of [['fountain', 24, -27], ['fountain', 20, 28], ['fountain', 128, 28], ['fountain', 134, -27], ['flowers', 150, 19], ['flowers', 60, -17], ['band', 20, -28], ['band', 88, 27], ['band', 168, -27], ['band', 214, 26], ['junk', 120, 17], ['fruit', 100, 15.6], ['fruit', 214, -16], ['evening', 96, -20], ['evening', 190, 20]] as const) this.put(random.pick(['linden_a', 'linden_a', 'oak_b']), z(zone).from + at, x, random.range(0.95, 1.25), { y: -0.2, far: 'linden_lod', variant: 'dry', color: random.pick(LINDEN) });
  }

  /** Flower boxes at the windows, and banners between them. */
  private dress(houses: readonly PlacedHouse[]): void {
    const { town, random, c } = this;
    for (const h of houses) {
      const sills = sillsOf(c.assets, h.house).filter((sill) => sill.y > 3.4 && sill.y < 13);
      const kind = random.int(0, 3);
      for (const sill of sills) {
        if (random.next() < 0.32) continue;
        const at = town.onHouse(h, sill.x, sill.y - 0.42, sill.z);
        this.put(windowBox(c.assets, random.next() < 0.7 ? kind : random.int(0, 3)), at.s, at.x, [Math.min(1.15, sill.wide / 2), 0.95, 0.95], { y: at.y, turn: at.turn, small: true });
      }
      if (random.next() < 0.3) {
        const at = town.onHouse(h, 0, 9.4, 6.62);
        this.put(banner(c.assets, random.int(0, 2)), at.s, at.x, 1, { y: at.y, turn: at.turn });
      }
    }
  }

  // -------------------------------------------------------------------------------- the market

  /** Stalls beside the way with their traders and what stands around them. */
  private market(): void {
    const { random, c, crowd } = this;
    const { land, assets } = c;
    const row = (zone: string, side: -1 | 1, from: number, to: number, every: number, out: number, kinds: readonly number[]): void => {
      const start = this.zone(zone).from;
      let i = 0;
      for (let at = from; at < to; at += every * random.range(0.9, 1.12)) {
        const s = start + at;
        const x = side * (land.width(s) + out);
        const turn = this.town.facing(s, side) + random.range(-0.06, 0.06);
        const kind = kinds[i++ % kinds.length] as number;
        this.put(marketStall(assets, kind), s, x, random.range(0.96, 1.08), { y: -0.05, turn });
        crowd.add(random.int(0, TOWNSPEOPLE - 1), s + random.range(-1.4, 1.4), x + side * 0.9, this.country.height(s, x), turn);
        for (const [ds, dx] of [[4, -1.4], [-4.1, -1.2]] as const) {
          if (random.next() < 0.3) continue;
          const model = random.next() < 0.5 ? heap(assets, random.int(0, HEAPS - 1)) : flowerPot(assets, random.int(0, POTS - 1));
          this.put(model, s + ds, x + side * dx, model.includes('pot') ? 1.25 : 1.1, { turn: turn + random.range(-0.5, 0.5), small: true });
        }
      }
    };
    row('milk', -1, -28, 32, 10, 4.2, [1, 4, 0]);
    row('milk', 1, -34, 6, 10, 4.2, [0, 3]);
    row('street', -1, 12, 104, 10.4, 2.7, [3, 0, 5, 2, 4, 1]);
    row('street', -1, 126, 250, 10.4, 2.7, [1, 4, 0, 3, 5, 2]);
    row('street', 1, 98, 226, 10.4, 2.7, [2, 5, 1, 0, 4, 3]);
    row('steps', 1, 124, 194, 10.6, 4.4, [1, 1, 4]);
    row('steps', -1, 144, 194, 10.6, 5, [1, 2, 1]);
    row('queue', -1, 10, 46, 10, 4, [2, 4, 5]);
    row('queue', 1, 24, 48, 10, 4, [3, 1]);
    row('fruit', 1, 8, 240, 9.6, 3.7, [0, 1, 3, 4, 2, 5]);
    row('fruit', -1, 10, 236, 9.6, 3.7, [3, 0, 4, 1, 5, 2]);
    row('school', -1, 8, 34, 10, 4, [5, 2]);
    row('fountain', -1, 10, 170, 10.4, 5.4, [0, 3, 1, 4, 2, 5]);
    row('fountain', 1, 8, 170, 10.4, 6.6, [4, 1, 3, 0, 5, 2]);
    row('flowers', 1, 4, 206, 10.6, 4.4, [3, 3, 0, 4, 3, 1]);
    row('flowers', -1, 6, 66, 10.6, 4, [3, 5, 3]);
    row('flowers', -1, 150, 246, 10.6, 3.4, [3, 2, 4]);
    row('band', 1, 6, 44, 10.4, 5.4, [2, 4, 1]);
    row('band', -1, 6, 44, 10.4, 5.4, [4, 0, 2]);
    row('gloves', -1, 4, 46, 10.4, 3.6, [1, 2, 0]);
    row('gloves', 1, 28, 48, 10.4, 3.6, [5, 4]);
    // The flea market has tables of its own.
    const flea = this.zone('junk');
    for (let at = 6; at < 250; at += random.range(3.6, 5.4)) for (const side of [-1, 1] as const) {
      if (random.next() < 0.18) continue;
      const s = flea.from + at + random.range(-1, 1);
      const out = random.range(1.9, 5);
      const x = side * (land.width(s) + out);
      // Other things in the second half than in the first one.
      this.put(junk(assets, at < 125 ? random.int(0, 2) : random.int(3, JUNK - 1)), s, x, random.range(0.95, 1.2), { turn: this.town.facing(s, side) + random.range(-0.5, 0.5) });
      if (random.next() < 0.4) crowd.add(random.int(0, TOWNSPEOPLE - 1), s + 2.4, side * (land.width(s) + random.range(1.4, 4.6)), this.country.height(s, x), random.range(0, 6.28));
    }
    // Pots and crates at the feet of the houses in the narrow streets.
    for (const [zone, from, to, every] of [['street', 6, 250, 5.4], ['steps', 18, 116, 6.5], ['lane', 8, 180, 8], ['bend', 6, 200, 8]] as const) {
      const start = this.zone(zone).from;
      for (let at = from; at < to; at += random.range(0.7, 1.3) * every) {
        const side = random.pick([-1, 1]);
        const s = start + at;
        if (land.solids.some((solid) => solid.top - land.country(s) < 3 && Math.abs(solid.s - s) < solid.halfS + 1.4 && Math.abs(solid.x - side * (land.width(s) - 0.6)) < solid.halfX + 1.2)) continue;
        const model = random.next() < 0.6 ? flowerPot(assets, random.int(0, POTS - 1)) : heap(assets, random.int(0, HEAPS - 1));
        this.put(model, s, side * (land.width(s) - 0.55), 1, { turn: this.town.facing(s, side as -1 | 1), small: true });
      }
    }
    // Towers of cheese where the cheese is sold.
    for (const [at, x, kind] of [[126, 9.4, 1], [150, 11.4, 0], [172, 10.8, 1], [148, -11.6, 1], [168, -11.4, 0], [184, 11.4, 0], [186, -11.8, 1]] as const) {
      const s = this.zone('steps').from + at;
      this.put(cheeseTower(assets, kind), s, x, 1.2, { turn: this.town.facing(s, x < 0 ? -1 : 1) + random.range(-0.4, 0.4) });
    }
    // Milk, eggs, straw.
    const milk = this.zone('milk');
    for (const [at, x, kind] of [[19, 8.6, 0], [23, 9.6, 1], [15, 9.4, 2], [27, 8.6, 0], [20, 10.8, 2]] as const) this.put(farm(assets, kind), milk.from + at, x, 1.15, { turn: random.range(-0.5, 0.5) + this.towards(milk.from + at), small: true });
    for (const [at, x] of [[12, 8.4], [13.4, 9.6], [25, 10.6]] as const) this.put('hen', milk.from + at, x, 1.3, { y: 0.02, turn: random.range(0, 6), small: true });
    // Little flags across the streets.
    for (let s = 120; s < this.zone('gloves').from; s += random.range(17, 25)) {
      const half = [14, 18, 24].find((each) => each > land.width(s) + 3.4) ?? 27;
      const zone = c.def.stretches[land.stretch(s)];
      if (zone?.stop) continue;
      this.put(bunting(assets, half, random.int(0, 1)), s, 0, 1, { y: random.range(11.2, 13.4), turn: this.towards(s, random.range(-0.3, 0.3)) });
    }
  }

  /** Customers in little groups. */
  private crowds(): void {
    const { crowd, random, c } = this;
    const { land } = c;
    const group = (zone: string, at: number, x: number, count: number, wide = 1.6): void => {
      const s = this.zone(zone).from + at;
      for (let i = 0; i < count; i++) {
        const a = (i / count) * 6.28 + random.range(-0.4, 0.4);
        const [ds, dx] = [Math.cos(a) * wide, Math.sin(a) * wide];
        const y = this.country.height(s + ds, x + dx);
        crowd.add(random.int(0, TOWNSPEOPLE - 1), s + ds, x + dx, y, Math.PI - land.path.heading(s) + a + Math.PI + random.range(-0.5, 0.5));
      }
    };
    for (const [zone, at, x, n] of [['milk', 6, -14, 3], ['milk', 30, 14.5, 2], ['queue', 12, 14.6, 4], ['queue', 40, -14.6, 3], ['fruit', 30, 12.6, 2], ['fruit', 62, -12.4, 2], ['fruit', 112, 12.6, 3], ['fruit', 150, -12.8, 3], ['fruit', 190, 12.8, 3], ['fruit', 232, -12.6, 2], ['school', 30, 14.8, 2], ['fountain', 16, -20.4, 3], ['fountain', 42, 21, 4], ['fountain', 70, 21, 3], ['fountain', 96, -21, 4], ['fountain', 116, 21, 3], ['fountain', 150, -20.4, 4], ['flowers', 20, 14.6, 3], ['flowers', 58, 14.8, 2], ['flowers', 98, 14.8, 3], ['flowers', 140, 15, 3], ['flowers', 190, -14.4, 3], ['band', 8, -18.2, 4], ['band', 26, 18.4, 5], ['band', 36, -18.4, 5], ['band', 110, -14, 4], ['band', 126, 12, 4], ['band', 178, 14, 5], ['band', 200, -12.6, 4], ['band', 232, 13, 3], ['gloves', 14, -13.8, 3], ['street', 22, -11.6, 3], ['street', 60, -11.8, 2], ['street', 98, -11.4, 3], ['street', 108, 11.6, 3], ['street', 144, 11.4, 2], ['street', 172, -11.6, 3], ['street', 188, 11.8, 3], ['street', 222, -11.4, 2], ['steps', 134, 12, 4], ['steps', 156, 12.4, 3], ['steps', 158, -13, 4], ['steps', 180, 12, 3], ['steps', 178, -12.6, 4], ['bakery', 30, 12.6, 3]] as const) group(zone, at, x, n);
    // The queue of the snail: everybody waits behind him.
    const queue = this.zone('queue');
    for (let i = 0; i < 6; i++) crowd.add((i * 3 + 1) % TOWNSPEOPLE, queue.from + 24 + i * 2.1, 10.8 + 0.5 * Math.sin(i), this.country.height(queue.from + 24, 10.8), Math.PI - land.path.heading(queue.from + 24));
  }

  // --------------------------------------------------------------------------- fountain and pigeons

  private fountain(): FountainWater {
    const s = this.zone('fountain').from + 74;
    const base = this.c.land.ground(this.zone('fountain').from);
    const at = this.point(s, 0, base);
    const water = new FountainWater(at, this.towards(s), 14);
    this.group.add(water.group);
    return water;
  }

  /** The basin of the carps in the middle of the way. */
  private carps(): Water {
    const { land } = this.c;
    const hole = land.holes.find((each) => each.look === 'water') as (typeof land.holes)[number];
    const [rows, half] = [8, hole.right];
    const points: number[] = [];
    const index: number[] = [];
    for (let i = 0; i <= rows; i++) for (const x of [-half, 0, half]) points.push(...this.point(hole.from + ((hole.to - hole.from) * i) / rows, x, hole.y).toArray());
    for (let i = 0; i < rows; i++) for (let k = 0; k < 2; k++) {
      const q = i * 3 + k;
      index.push(q, q + 1, q + 3, q + 1, q + 4, q + 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(points.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setIndex(index);
    const water = new Water(g, hole.y, { deep: '#1d6a6e', shallow: '#5fb4a4', foam: '#ffffff', scale: 0.08, waves: 0.45, flow: 0.06 }, 0);
    this.group.add(water.mesh);
    const middle = (hole.from + hole.to) / 2;
    this.stand(basinRim(hole.to - hole.from, half, hole.y - land.ground(hole.from - 1)), middle, 0, 0, land.ground(hole.from - 1) - this.country.height(middle, 0));
    return water;
  }

  private pigeonPlaces(): PigeonPlace[] {
    const all: PigeonPlace[] = [];
    const add = (zone: string, at: number, x: number, count: number, radius: number): void => {
      const s = this.zone(zone).from + at;
      all.push(...flock(this.at(s, x, 0.02, new THREE.Vector3()), s, count, radius, `${zone}${at}`));
    };
    add('fountain', 40, -4, 12, 4);
    add('fountain', 46, 9, 7, 3);
    add('fountain', 124, -7, 8, 3.4);
    add('fruit', 184, 6, 6, 2.4);
    add('gate', 134, 5, 5, 2.2);
    add('flowers', 196, 7, 6, 2.6);
    add('band', 206, 5, 7, 3);
    add('evening', 134, -7, 6, 3);
    return all;
  }

  // ------------------------------------------------------------------------------------- the fair

  private fair(): void {
    const { c, random, crowd } = this;
    const { land } = c;
    const band = this.zone('band');
    // The band: brass on the left, wood and drums on the right.
    const y = land.ground(band.from) + 3.4;
    const face = (s: number, turn: number): number => Math.PI - land.path.heading(s) + Math.PI + turn;
    for (const [i, [at, x, turn]] of ([[60, 9.4, -0.5], [63.4, 10.6, -0.7], [67, 9.6, -0.9], [70.6, 10.8, -1.2], [60.6, -10.4, 0.5], [70.8, -9.8, 1.1], [73.6, -11, 1.2], [88, 10.8, -1.6]] as const).entries()) crowd.add(MUSICIANS[i % 4] as number, band.from + at, x, y, face(band.from + at, turn));
    // The one with the trombone: its slide goes right across the stage.
    const s = band.from + 65;
    crowd.add(MUSICIANS[0], s + 0.5, -9.3, y, face(s, 1.5));
    const brass = trombone();
    this.point(s, -9.2, y + 1.1, brass.position);
    brass.rotation.y = this.towards(s);
    if (c.quality.shadows) c.shadow.add(brass);
    this.still(brass, s - 6, s + 6);
    // Tents around the square.
    for (const [at, x, r, colors] of [[112, -25, 7, 'red'], [134, 24, 6.4, 'blue'], [180, 26, 7.4, 'red'], [196, -24, 6.2, 'amber'], [226, 22, 6, 'green']] as const) this.stand(fairTent(r, colors), band.from + at, x, random.range(0, 1), -0.1, r + 4);
    for (let at = 14; at < 240; at += 22) {
      const p = band.from + at;
      this.put(lampionCord(c.assets, 24, (at / 22) % 2 | 0), p, 0, 1, { y: at > 50 && at < 100 ? 20 : 15.5, turn: this.towards(p, random.range(-0.2, 0.2)) });
    }
  }

  private bigWheel(): [THREE.Group, { s: number; period: number; phase: number }] {
    const { c } = this;
    const gondolas = c.land.solids.filter((solid) => solid.look === 'gondola' && solid.wheel);
    const first = gondolas[0] as Solid;
    const { radius, period, phase = 0 } = first.wheel as NonNullable<Solid['wheel']>;
    const wheel = bigWheel(radius);
    const high = first.top + WHEEL.hang;
    this.point(first.s, first.x, high, wheel.position);
    wheel.rotation.order = 'YXZ';
    wheel.rotation.y = this.towards(first.s);
    if (c.quality.shadows) c.shadow.add(wheel);
    this.group.add(wheel);
    const stand = wheelStand(high - c.land.country(first.s));
    this.at(first.s, first.x, 0, stand.position);
    stand.rotation.y = this.towards(first.s);
    if (c.quality.shadows) c.shadow.add(stand);
    this.still(stand, first.s - 14, first.s + 14);
    return [wheel, { s: first.s, period, phase }];
  }

  /** The big scales of the market: a post with a beam that carries both pans. */
  private townScales(): { beam: THREE.Object3D; pans: readonly [Piece, Piece]; s: number } | null {
    const pans = this.pieces.all.filter(({ solid }) => solid.look === 'pan');
    const [a, b] = pans as [Piece, Piece];
    if (!a || !b) return null;
    const s = (a.solid.s + b.solid.s) / 2;
    const { post, beam } = balance(b.solid.s - a.solid.s, a.solid.top + 8.6 - this.c.land.country(s));
    this.stand(post, s, 0);
    this.point(s, 0, a.solid.top + 8.6, beam.position);
    beam.rotation.order = 'YXZ';
    beam.rotation.y = this.towards(s);
    if (this.c.quality.shadows) this.c.shadow.add(beam);
    this.group.add(beam);
    return { beam, pans: [a, b], s };
  }

  // ------------------------------------------------------------------------------------- the lane

  private lane(): void {
    const { c, random } = this;
    const { land, assets } = c;
    // Cords with pots where something may fall, washing in between.
    for (const d of c.round.ways[0]?.dangers ?? []) if (d.look === 'pot') this.put(potCord(assets, Math.round(land.width(d.s) + 1.4), d.id % 2), d.s, 0, 1, { y: d.drop + 1.6, turn: this.towards(d.s) });
    for (const [zone, places] of [['lane', [14, 40, 60, 104, 132, 160, 176]], ['bend', [10, 34, 64, 112, 148, 176, 194]], ['steps', [24, 104]]] as const) {
      for (const at of places) {
        const s = this.zone(zone).from + at;
        this.put(random.next() < 0.5 ? 'laundry_a' : 'laundry_b', s, random.range(-1, 1), 1.25, { y: random.range(10.5, 12.5), turn: this.towards(s, random.range(-0.15, 0.15)) });
      }
    }
    // The prize cheese on its stall.
    const stall = c.land.solids.find((solid) => solid.look === 'cheesestall') as Solid;
    this.point(stall.s, -3.9, stall.top + CHEESE.radius, this.prize.position);
    this.prize.rotation.y = this.towards(stall.s, 0.5);
    this.group.add(this.prize);
    if (c.quality.shadows) {
      c.shadow.add(this.prize);
      c.shadow.add(this.home);
    }
    // The bare sides of the first two houses.
    const top = this.zone('lane').from + 7.75;
    this.stand(sundial(), top, 13.6, 0, 7.4);
    this.stand(cheeseSign(), top, -13.4, 0, 6.8);
    // The bakery at the foot of the lane, with its door wide open.
    const bakery = this.zone('bakery');
    const s = bakery.from + 25;
    const x = -(land.width(s) + 1.6);
    const house = paintHouse(assets, 'house_e', MARKET_DAY, '#e8b27e', '#b9573a');
    const turn = this.town.facing(s, -1);
    this.put(house, s, x - 6.4, 1, { y: -0.12, turn });
    const front = bakeryFront();
    this.at(s, x, 0, front.position);
    front.rotation.y = turn;
    if (c.quality.shadows) c.shadow.add(front);
    this.still(front, s - 10, s + 10);
    this.lamp(this.at(s, x + 1.6, 2.4, new THREE.Vector3()), '#ff9a3a', 13, 1.1, 0.25, 2.2);
    this.at(s, x + 0.9, CHEESE.radius * 0.96, this.home.position);
    this.home.rotation.y = turn + Math.PI / 2 - 0.25;
    this.home.visible = false;
    this.group.add(this.home);
    this.cheese.goal = { s, x: x + 1.2, pass: -5.2 };
    this.dress(this.town.row({ from: bakery.from - 4, to: s - 7.2, side: -1, out: 1.4 }));
    this.dress(this.town.row({ from: s + 7.2, to: this.zone('evening').from + 4, side: -1, out: 2.4 }));
  }

  // ----------------------------------------------------------------------------------- the evening

  private evening(): void {
    const { c, random, crowd } = this;
    const { land, assets } = c;
    const evening = this.zone('evening');
    const { length } = land.path;
    this.town.lamps({ from: evening.from, to: length + 20, every: 24, out: 1.4, power: 0.75, halo: 2.4 });
    this.town.lamps({ from: this.zone('fountain').from, to: this.zone('gloves').to, every: 36, out: 1.6, power: 0 });
    for (let s = evening.from + 12; s < length + 24; s += 19) this.put(lampionCord(assets, land.width(s) > 13 ? 24 : 18, s % 2 | 0), s, 0, 1, { y: random.range(11, 14), turn: this.towards(s, random.range(-0.2, 0.2)) });
    for (let s = evening.from + 8; s < length + 10; s += random.range(10, 13)) for (const side of [-1, 1] as const) {
      const x = side * (land.width(s) + 4.6);
      if (!this.free(s, x, 1.4)) continue;
      const turn = this.town.facing(s, side);
      this.put(marketStall(assets, random.int(0, STALLS - 1)), s, x, 1, { turn, y: -0.05 });
      crowd.add(random.int(0, TOWNSPEOPLE - 1), s, x + side * 0.9, this.country.height(s, x), turn);
      if (random.next() < 0.6) crowd.add(random.int(0, TOWNSPEOPLE - 1), s + 1.2, x - side * 3.2, this.country.height(s, x), turn + Math.PI + random.range(-0.5, 0.5));
    }
    const { root, lamps } = postColumn();
    const s = length + 7;
    this.at(s, 0, 0, root.position);
    root.rotation.y = this.towards(s);
    root.scale.setScalar(1.12);
    if (c.quality.shadows) c.shadow.add(root);
    this.still(root, s - 30, s + 30);
    for (const lamp of lamps) this.lamp(lamp.applyMatrix4(root.matrixWorld), '#ffb04a', 11, 0.9, 0.1, 1.3);
    for (const [at, x] of [[-3, -5.4], [-2.4, 5.2], [1, -6.6], [2, 6.8], [-5, 8], [-5, -8.4]] as const) this.put(flowerPot(assets, random.int(0, POTS - 1)), s + at, x, 1.5, { turn: random.range(0, 6) });
  }

  // ---------------------------------------------------------------------------- while it runs

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { clock, body } = round;
    const { s } = body;
    round.path.point(s, body.x, body.y, this.spot);
    this.water.group.visible = Math.abs(s - this.zone('fountain').from - 74) < 260;
    if (this.water.group.visible) this.water.update(dt);
    this.crowd.update(dt, round, clock);
    this.pigeons.update(dt, this.spot, clock, s);
    this.debris.update(G.uTime.value);
    this.puffs.update();
    for (const each of this.fragile) {
      if (s < each.s - 3) each.done = false;
      if (each.done) each.piece.root.visible = false;
    }
    // Cloths give way under her, and nothing else does.
    for (const { piece, cloth } of this.springs) {
      if (!piece.root.visible) continue;
      const k = piece.kick;
      piece.root.scale.setScalar(1);
      cloth.position.y = -1.1 * Math.sin(Math.min(1, (1 - k) * 2.4) * Math.PI) * k * k - 0.34 * Math.sin((1 - k) * 22) * k * k;
      cloth.scale.y = 1 + 0.5 * Math.sin((1 - k) * 17) * k * k;
      cloth.updateMatrix();
      piece.root.updateMatrix();
    }
    for (const { solid, wheels, r } of this.carts) {
      const { s: along = 0, x: aside = 0, period, phase = 0 } = solid.move as NonNullable<Solid['move']>;
      const turn = (Math.sin((clock / period + phase) * Math.PI * 2) * (along || aside)) / r;
      for (const wheel of wheels) {
        wheel.rotation.x = -turn;
        wheel.updateMatrix();
      }
    }
    // The wheel turns with its gondolas.
    this.wheel.visible = Math.abs(s - this.spin.s) < 330;
    this.wheel.rotation.x = -(clock / this.spin.period + this.spin.phase) * Math.PI * 2;
    if (this.ride) {
      this.ride.rotation.y = clock * 0.55;
      this.ride.updateMatrix();
      this.ride.updateMatrixWorld(true);
    }
    if (this.scales) {
      const { beam, pans: [a, b] } = this.scales;
      beam.visible = Math.abs(this.scales.s - s) < 210;
      beam.rotation.x = Math.atan2(b.root.position.y - a.root.position.y, Math.abs(b.solid.s - a.solid.s));
    }
    this.sight(dt, round, camera);
    this.trouble(dt, round);
    this.play(dt, round);
  }

  /** The castle stays above the roofs in front of her, always as far away. */
  private sight(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    const { hill, far, dir } = this;
    const { s } = round.body;
    hill.visible = s < this.zone('gloves').to + 6 || s > this.zone('evening').from;
    this.castle.visible = !hill.visible && s < this.zone('steps').to + 30;
    const heading = (s > this.zone('evening').from ? 62 : 6) * (Math.PI / 180);
    far.update(dt, camera.position, this.c.land, s, hill.visible ? heading - Math.PI / 2 : undefined);
    if (!hill.visible) return;
    dir.set(Math.sin(heading), 0, -Math.cos(heading));
    hill.position.copy(camera.position).addScaledVector(dir, 370);
    hill.position.y = this.c.land.country(s) - 6;
    hill.rotation.y = -heading;
  }

  // ---------------------------------------------------------------------------------- the cheese

  /** On its stall it begins to rock, falls down, and rolls after her. */
  private trouble(dt: number, round: Round): void {
    const { prize, home } = this;
    const { s } = round.body;
    prize.visible = this.loose < 3.4 && !round.chaser;
    if (s < this.zone('steps').to - 60) {
      this.loose = -1;
      home.visible = false;
    }
    const stall = this.zone('steps').from + 160;
    prize.visible &&= Math.abs(s - stall) < 130;
    if (this.loose >= 0) this.loose += dt;
    const t = this.loose;
    // She runs on while one sees what happens behind her.
    if (t >= 0 && t < 2 && !this.c.gentle) this.glance = 0.86;
    const { radius } = CHEESE;
    const top = this.c.land.ground(stall) + 1.6;
    if (t < 0) return;
    const rock = Math.min(t, 1);
    const fall = Math.max(0, t - 0.95);
    const roll = Math.max(0, t - 1.4);
    const at = stall + (fall > 0 ? 2.6 * Math.min(1, fall / 0.45) : 0) + 3 * roll + 5.4 * roll * roll;
    const x = -3.9 + 2.6 * Math.min(1, roll);
    const ground = this.c.land.ground(at);
    this.point(at, x, Math.max(ground, top - 21 * fall * fall) + radius, prize.position);
    prize.rotation.set(at - stall > 0 ? (at - stall) / radius : 0, this.towards(at, Math.PI) + 0.5 * (1 - Math.min(1, fall * 3)), 0.16 * Math.sin(t * 19) * rock * (fall > 0 ? 0 : 1), 'YXZ');
    if (fall > 0.27 && fall - dt <= 0.27) this.thump(prize.position, 1);
  }

  private thump(at: THREE.Vector3, power: number): void {
    const near = Math.max(0, 1 - at.distanceTo(this.spot) / 34);
    this.shaking = Math.max(this.shaking, 0.62 * power * near);
    this.puffs.burst({ position: this.dir.copy(at).setY(at.y - CHEESE.radius * 0.9), count: Math.round(5 + 8 * power), colors: ['#e4d4b8', '#d4c2a4', '#efe4d0'], size: 0.5, spread: 5, life: 0.75, lift: 0.25 });
    this.c.sound('cheese_thump', { gain: 0.25 + 0.5 * power * near });
  }

  /** Whatever is in its way bursts. */
  private smash(s: number, at: THREE.Vector3): boolean {
    let hit = false;
    for (const each of this.fragile) {
      if (each.done || s < each.s - each.piece.solid.halfS - CHEESE.radius * 0.5 || s > each.s + 12) continue;
      each.done = hit = true;
      const { chips, dust, long, count } = SMASH[each.piece.solid.look] as (typeof SMASH)[string];
      const heading = this.c.land.path.heading(s);
      const velocity = new THREE.Vector3(Math.sin(heading) * 13, 6, -Math.cos(heading) * 13);
      this.point(each.s, at.x === 0 ? 0 : each.piece.solid.x * 0.5, Math.min(each.piece.solid.top - 0.4, this.c.land.ground(each.s) + 2.4), this.dir);
      this.debris.burst({ position: this.dir, count, colors: chips, velocity, spread: 11, size: long < 0.5 ? 0.22 : 0.24, long, radius: 3.4, life: long < 0.5 ? 3 : 1.7 }, G.uTime.value);
      this.puffs.burst({ position: this.dir, count: long < 0.5 ? 30 : 12, colors: dust, size: long < 0.5 ? 0.6 : 0.42, spread: 9, radius: 3, life: 0.9 });
      this.shaking = Math.max(this.shaking, 0.7);
      this.c.sound(long < 0.5 ? 'cheese_feathers' : 'cheese_crash', { gain: 0.8 });
    }
    return hit;
  }

  /** Home at last: a cloud of flour, and it fits exactly into the door. */
  private arrive(at: THREE.Vector3): void {
    this.home.visible = true;
    this.shaking = 0.9;
    this.puffs.burst({ position: this.dir.copy(at), count: 60, colors: ['#ffffff', '#fdf6ea', '#f4ead8'], size: 1.25, spread: 13, radius: 2.4, life: 1.8, lift: 0.5 });
    this.debris.burst({ position: this.dir, count: 26, colors: ['#c98542', '#b8702e', '#e8b46a'], spread: 11, size: 0.36, long: 2.2, radius: 1.6, life: 1.6 }, G.uTime.value);
    this.crowd.cheer(3);
    this.c.sound('cheese_home', { gain: 0.9 });
  }

  // ----------------------------------------------------------------------------------- the music

  /** Notes fly from the band while it plays. */
  private play(dt: number, round: Round): void {
    const band = this.zone('band');
    const { s } = round.body;
    this.band = s > band.from - 40 && s < band.from + 130 ? 1 : 0;
    if (!this.band) return;
    this.beat -= dt;
    if (this.beat > 0) return;
    this.beat = 0.42;
    for (const [at, x, y] of [[60, 9.4, 7], [65, -3.6, 7.4], [70, 10.8, 7], [86.5, 4.4, 5]] as const) {
      if (Math.random() < 0.4) continue;
      this.notes.burst({ position: this.at(band.from + at, x, y, this.dir), count: 2, velocity: new THREE.Vector3(0, 3, 0), spread: 2.6, life: 1.9, size: 0.75, colors: ['#ffcf4a', '#ff8ab0', '#8ad4ff', '#a8f08a'], shape: 5, gravity: -0.6 }, G.uTime.value);
    }
  }

  override cue(name: string, round: Round): void {
    if (name === 'pigeons') this.pigeons.scare(this.spot, 34);
    else if (name === 'music') this.crowd.cheer(9);
    else if (name === 'cheese') {
      this.loose = 0;
      this.shaking = 0.3;

      this.c.sound('cheese_rock', { gain: 0.7 });
    } else super.cue(name, round);
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const { body } = round;
    switch (event.type) {
      case 'chase':
        if (event.phase === 'start') {
          this.cheese.start();
          for (const each of this.fragile) each.done = false;
        } else if (event.phase === 'end') {
          if (body.s > this.zone('bakery').from - 6) this.cheese.finish();
        } else this.shaking = 0.9;
        break;
      case 'answer':
        if (event.correct && event.last) this.crowd.cheer(2.4);
        break;
      case 'fall':
        if (event.look === 'deep') this.water.splash(this.spot.x, this.spot.z, 1.4);
        else if (event.look === 'water') this.basin.ripple(this.spot.x, this.spot.z, 1.5, G.uTime.value);
        break;
      default:
        break;
    }
  }

  override dispose(): void {
    super.dispose();
    this.crowd.dispose();
    this.pigeons.dispose();
    this.water.dispose();
    this.basin.dispose();
    this.debris.dispose();
    this.puffs.dispose();
  }
}
