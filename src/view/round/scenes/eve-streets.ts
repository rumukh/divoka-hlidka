import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Point } from '../../mesher';
import { Scatter, transform } from '../../scatter';
import type { House } from '../../scenes/town-kit';
import { marketStall, STALLS } from '../market';
import { type Crowd, MUSICIANS } from '../market-people';
import type { RoundContext } from '../scenery';
import { CHRISTMAS, lightPools, paintHouse, Town, type TownSite } from '../town';
import { SNOWY } from '../winter-trees';
import { mound, type Shine } from './eve-kit';
import { GAY } from './eve-lights';
import { choirStage, column, coneLights, crib, heaps, horseSleigh, ice, lonelyPlace, presents, sleighStop, snowKerb, swags } from './eve-things';
import { gateOfLights } from './eve-sledge';
import type { Built } from './eve-yard';
import { each, mix, nth } from './lodge-kit';
import { churchTower, distantNave } from './roofs-church';
import { angel, observatory } from './roofs-props';
import { castleHill, townWall } from './square-town';

/** Everything that stands in the streets and around the square on Christmas Eve, zone by zone. */

export interface StreetSite {
  readonly c: RoundContext;
  readonly random: Random;
  readonly crowd: Crowd;
  readonly town: Town;
  /** What the town needs, to build another part of it. */
  readonly houses: TownSite;
  readonly tree: THREE.Vector3;
  /** Rows of houses on both sides of the way: from, to, and how far beyond its edge. */
  readonly rows: readonly (readonly [from: number, to: number, out: number])[];
  zone(name: string): { from: number; to: number };
  at(s: number, x: number, y?: number, out?: THREE.Vector3): THREE.Vector3;
  towards(s: number, turn?: number): number;
  put(model: string, s: number, x: number, scale: number | [number, number, number], o: { y?: number; turn?: number }): void;
  build(built: Built, s: number, x: number, o?: { turn?: number; reach?: number; far?: number }): void;
  /** Lights at places in the space of the world. */
  shine(lights: readonly Shine[], s: number): void;
  lamp(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power?: number, flicker?: number, halo?: number): void;
  /** Something that never moves; `far` = from how far away one sees it. */
  still(root: THREE.Object3D, from: number, to: number, far?: number, shadow?: boolean): void;
}

/** Those who are out tonight: few kinds, because each kind is drawn by itself. */
const FOLK = [0, 2, 3, 6] as const;

const here = new THREE.Object3D();

export class Streets {
  /** Where the hill with the castle stands. No other house may be built there. */
  static castle(tree: THREE.Vector3): THREE.Vector3 {
    return new THREE.Vector3(tree.x - 44, tree.y, tree.z - 350);
  }

  constructor(private readonly site: StreetSite) {
    // Light falls from all the windows into the snow.
    for (const [from, to, out] of site.rows) for (let s = from + 4; s < to; s += 10) for (const side of [-1, 1]) this.pool(s, side * (site.c.land.width(s) + out - 2.4), 7.6);
    this.entrance();
    this.market();
    this.town();
    this.church();
    this.sleighs();
    this.rink();
    this.carols();
    this.lanes();
    this.square();
    this.hills();
    this.edge();
  }

  /** Places in the snow on which warm light falls. */
  private readonly pools: { position: THREE.Vector3; size: number }[] = [];

  private pool(s: number, x: number, size: number): void {
    this.pools.push({ position: this.site.at(s, x, 0.07, new THREE.Vector3()), size });
  }

  private p(s: number, x: number, y: number): Point {
    const v = this.site.at(s, x, y, new THREE.Vector3());
    return [v.x, v.y, v.z];
  }

  /** Strings of lights over the way, `out` beyond its edges and `high` above it. */
  private strings(from: number, to: number, every: number, out: number, high: number): void {
    const { site } = this;
    const count = Math.max(1, Math.round((to - from) / every) + 1);
    const at = each(count).map((i) => mix(from, to, count > 1 ? i / (count - 1) : 0.5));
    for (let i = 0; i < count; i += 4) {
      const some = at.slice(i, i + 4);
      const { root, lights } = swags(some.map((s, k) => {
        const half = site.c.land.width(s) + out;
        const y = high + 0.8 * Math.sin(s + k);
        return { a: this.p(s - 1.5, -half, y), b: this.p(s + 1.5, half, y + 0.6 * Math.cos(s)) };
      }));
      site.still(root, some[0] as number, some[some.length - 1] as number);
      site.shine(lights, some[0] as number);
    }
  }

  private someone(s: number, x: number, turn: number, scale = 1): void {
    const { site } = this;
    const { random } = site;
    site.crowd.add(random.pick(FOLK), s, x, site.at(s, x, 0, new THREE.Vector3()).y, site.towards(s, turn), scale * random.range(0.92, 1.05));
  }

  /** A stall beside the way with its lights, somebody who sells and somebody who buys. */
  private stall(s: number, side: -1 | 1, kind: number, out = 2.6): void {
    const { site } = this;
    const x = side * (site.c.land.width(s) + out);
    const turn = site.towards(s, (-side * Math.PI) / 2);
    site.put(marketStall(site.c.assets, kind % STALLS), s, x, 1, { turn, y: -0.05 });
    site.at(s, x, 0, here.position);
    here.rotation.set(0, turn, 0);
    here.updateMatrixWorld(true);
    site.shine(
      each(9).map((i): Shine => {
        const v = new THREE.Vector3(mix(-3.1, 3.1, i / 8), 4.1 - 0.3 * Math.abs(Math.sin((i / 8) * Math.PI * 2)), 2.2).applyMatrix4(here.matrixWorld);
        return { at: [v.x, v.y, v.z], color: nth(GAY, i + kind), size: 1.1 };
      }),
      s,
    );
    this.someone(s + 0.4, x + side * 0.9, (-side * Math.PI) / 2);
  }

  /** A small fir with lights. */
  private lit(s: number, x: number, size = 1): void {
    const { site } = this;
    const turn = (s * 1.7) % 6;
    site.put(SNOWY.firB, s, x, size * 1.25, { turn });
    const v = site.at(s, x, 0, new THREE.Vector3());
    this.pool(s, x, 5.4 * size);
    site.shine(coneLights(4.1 * size, 1.5 * size, Math.round(s)).map(({ at, color, size: big }): Shine => ({ at: [v.x + at[0], v.y + at[1], v.z + at[2]], color, ...(big ? { size: big } : {}) })), s);
  }

  /** Snow that has been shovelled to both sides. */
  private banks(from: number, to: number, out: number, every = 11): void {
    const { site } = this;
    const { random } = site;
    for (let start = from; start < to; start += 80) {
      const places: { at: THREE.Vector3; turn: number; wide: number; deep: number; tall: number }[] = [];
      for (let s = start; s < Math.min(to, start + 80); s += every * random.range(0.8, 1.3)) for (const side of [-1, 1]) {
        if (random.next() < 0.3) continue;
        const x = side * (site.c.land.width(s) + out + random.range(-0.4, 0.4));
        places.push({ at: site.at(s, x, -0.1, new THREE.Vector3()), turn: site.towards(s, Math.PI / 2), wide: random.range(2, 4.2), deep: random.range(0.9, 1.3), tall: random.range(0.7, 1.5) });
      }
      if (places.length > 0) site.still(heaps(places), start, start + 80);
    }
  }

  // ------------------------------------------------------------------------------------------------------- zones

  /** The gate of the town at the foot of the hill, and the astronomer with his telescope. */
  private entrance(): void {
    const { site } = this;
    const { assets } = site.c;
    const { from } = site.zone('gate');
    // Strings of lights over the track of the sledge show where to go.
    for (const at of [24, 80, 132, 176]) site.build(gateOfLights(site.c.land.width(at) + 2), at, 0, { turn: 0 });
    const s = from - 20;
    site.put(paintHouse(assets, 'gatehouse', CHRISTMAS, '#e8c88a', '#a84a38'), s, 0, [1.12, 0.9, 1.1], { y: -0.2, turn: site.towards(s) });
    for (const side of [-1, 1] as const) for (const i of each(8)) site.put(townWall(assets), s + 0.6, side * (22 + i * 10), 1, { y: -0.3, turn: site.towards(s) });
    site.build({ root: observatory(), lights: [] }, from + 15, -8.8, { turn: 0.4 });
    site.lamp(site.at(from + 14, -7, 3.4), '#ffc070', 14, 0.7);
    for (const [ds, x, turn] of [[20, -11.4, 0.6], [22, -9.8, 0.2], [24, 10.4, -0.7]] as const) this.someone(from + ds, x, turn);
    this.lit(from + 4, 12.4);
    this.lit(from + 4, -12.4);
    this.strings(from + 6, from + 34, 28, 3, 13);
  }

  private market(): void {
    const { site } = this;
    const { random } = site;
    const { from } = site.zone('market');
    let kind = 0;
    for (const at of [10, 24, 38, 52, 66, 80, 94, 108, 120, 150, 164, 178, 192]) for (const side of [-1, 1] as const) {
      if (random.next() < 0.14) {
        this.lit(from + at, side * 12.6, 1.1);
        continue;
      }
      this.stall(from + at + side * 1.5, side, kind++);
      if (random.next() < 0.7) this.someone(from + at + random.range(-2, 2), side * 10.5, (side * Math.PI) / 2 + random.range(-0.6, 0.6));
    }
    this.strings(from + 8, from + 104, 24, 4, 14.4);
    this.strings(from + 166, from + 196, 30, 4, 14.4);
    // In front of the baker's stall they queue.
    const { from: stand } = site.zone('stand');
    this.stall(stand + 14, -1, 1);
    for (const i of each(4)) this.someone(stand + 15.5 + i * 1.7, -9 + 0.5 * Math.sin(i * 2), 0.2);
    this.stall(stand + 28, 1, 1);
    this.strings(stand + 8, stand + 30, 22, 4, 13.6);
  }

  /** Below the roofs there are streets as well: few people, sledges, trees with lights. */
  private town(): void {
    const { site } = this;
    const { from, to } = site.zone('roofs');
    for (const [at, x] of [[8, -12], [8, 12], [76, 11], [104, -11], [128, 11], [152, -11.4], [178, 11.4], [246, -11], [246, 11]] as const) this.lit(from + at, x);
    for (const at of [58, 80, 100, 122, 146, 170, 200, 250]) this.someone(from + at, at % 3 ? 9 : -9.4, at);
    this.banks(from, to, 0.6, 14);
    const { from: chimes } = site.zone('chimes');
    this.strings(chimes + 4, chimes + 22, 18, 5, 14);
    for (const [at, x] of [[14, -14], [14, 14], [28, -14], [28, 14]] as const) this.lit(chimes + at, x, 1.2);
    for (const [at, x, turn] of [[22, -9, 0.5], [24, -7.6, 0.2], [23, 9.4, -0.6], [90, 8, 2], [112, -9, 1], [134, 9, 2.6]] as const) this.someone(chimes + at, x, turn);
  }

  /** The nave beside the bell tower; another church with a lit tower, and the castle on its hill, for those who look far. */
  private church(): void {
    const { site } = this;
    const { assets, land } = site.c;
    const { from } = site.zone('chimes');
    const nave = distantNave(52, 11, 34);
    site.at(from + 60, 25.4, -0.4, nave.position);
    nave.rotation.y = site.towards(from + 60);
    site.still(nave, from + 20, from + 100, 300, true);
    const s = site.zone('battle').from + 6;
    const tower = churchTower(assets, 5.4, 40);
    site.at(s, 62, 0, tower.position);
    tower.rotation.y = site.towards(s);
    const [v, w] = [tower.position, site.at(s + 26, 62, 0, new THREE.Vector3())];
    const body = distantNave(40, 10, 28);
    body.position.copy(w);
    body.rotation.y = tower.rotation.y;
    const church = new THREE.Group().add(tower, body);
    site.still(church, from + 20, s, 240);
    site.shine([{ at: [v.x, v.y + 30, v.z], color: '#ffb350', size: 9 }], s);
    const hill = castleHill(assets, site.c.quality.density < 0.5, 'hill', true);
    hill.position.copy(Streets.castle(site.tree));
    hill.rotation.y = -0.18;
    site.still(hill, from - 140, land.path.length);
  }

  /** Here the sleighs leave. */
  private sleighs(): void {
    const { site } = this;
    const { from } = site.zone('sleighs');
    for (const [at, x, turn, kind] of [[24, -15, 2.7, 0], [39, -13.4, 3, 1], [47, 14.4, 3.5, 2]] as const) site.build(horseSleigh(kind), from + at, x, { turn });
    site.build(sleighStop(), from + 6, -8.4, { turn: 0.25 });
    for (const [at, x, turn] of [[9, -11, 0.8], [11, -12.4, 1.1], [31, 13.4, -0.9], [33, 14.6, -0.6], [34, -8.4, 2]] as const) this.someone(from + at, x, turn);
    for (const [at, x] of [[-10, -15], [-10, 15], [30, 17], [30, -17]] as const) this.lit(from + at, x, 1.3);
    this.strings(from + 4, from + 48, 22, 9, 14);
  }

  /** The pond on which they skate. */
  private rink(): void {
    const { site } = this;
    const { from } = site.zone('carols');
    const [a, b] = [from - 66, from - 3];
    const rows = each(31).map((i): [Point, Point] => {
      // Round at both ends.
      const t = 0.5 - 0.5 * Math.cos((i / 30) * Math.PI);
      const s = mix(a, b, t);
      const half = 0.6 + 11.8 * Math.sqrt(1 - (1 - Math.min(1, Math.min(t, 1 - t) / 0.2)) ** 2);
      return [this.p(s, -half, 0.05), this.p(s, half, 0.05)];
    });
    site.still(ice(rows), a, b);
    for (const side of [0, 1] as const) {
      const { root, lights } = snowKerb(rows.filter((_, i) => i > 4 && i < 26 && i % 2 === 0).map((row) => row[side]));
      site.still(root, a, b);
      site.shine(lights, a);
    }
    for (const [at, x, turn] of [[8, -14.4, 1.2], [22, 15, -1.4], [24, 14.4, -1.8], [40, -15, 1.6], [42, -14.4, 1.3], [56, 15, -1.2]] as const) this.someone(a + at, x, turn);
    this.strings(a + 4, b - 2, 14, 4, 12.6);
  }

  private carols(): void {
    const { site } = this;
    const { from } = site.zone('carols');
    site.build(choirStage(), from + 22, -10.6, { turn: 0.75 });
    const { crowd } = site;
    for (const [i, [at, x]] of ([[21.4, -12.6], [20, -10.4], [22.6, -10], [21, -8.6]] as const).entries()) crowd.add(nth(MUSICIANS, i), from + at, x, site.at(from + at, x).y + 0.7, site.towards(from + at, 0.75));
    for (const [at, x, turn] of [[12, -9.4, 3.4], [11, -11, 3.6], [30, 10.4, -2.4], [32, 11.6, -2.6]] as const) this.someone(from + at, x, turn);
    this.lit(from + 8, -14, 1.3);
    this.lit(from + 34, 14, 1.3);
    this.strings(from + 6, from + 40, 17, 4, 13);
  }

  /** The streets of the hunt. */
  private lanes(): void {
    const { site } = this;
    const [escape, alley, wreck] = [site.zone('escape'), site.zone('alley'), site.zone('wreck')];
    this.strings(escape.from + 30, escape.to - 10, 32, 1.4, 14);
    this.strings(alley.from + 14, alley.from + 122, 27, 1.4, 14);
    this.strings(wreck.from + 24, wreck.to, 26, 1.6, 14);
    this.banks(escape.from + 12, wreck.to - 34, -0.2, 13);
    for (const at of [26, 74, 108, 152, 200]) this.lit(escape.from + at, at % 4 ? 10.6 : -10.6, 0.9);
    for (const at of [20, 64, 112]) this.lit(alley.from + at, at % 8 ? 10 : -10, 0.9);
    for (const at of [40, 72, 118]) this.lit(wreck.from + at, 11.4, 1);
  }

  /** The square with the big tree: houses around it, stalls in a ring, the living crib, a column with an angel. */
  private square(): void {
    const { site } = this;
    const { c, tree, random } = site;
    const { path } = c.land;
    const [stable, flight, photo] = [site.zone('stable'), site.zone('flight'), site.zone('photo')];
    const all = new Scatter(c.assets, 1e6, 1e6, 1e6);
    const v = new THREE.Vector3();
    const put: TownSite['put'] = (model, s, x, scale, o) => {
      site.at(s, x, o.y ?? 0, v);
      all.add(model, 0, transform(v.x, v.y, v.z, o.turn ?? 0, scale, o.tilt ?? 0), o.color ? { color: new THREE.Color(o.color) } : {});
    };
    const plaza = new Town({ ...site.houses, put }, { ...CHRISTMAS, coats: 1 });
    // The ring. Two streets lead out of it.
    const line = each(Math.ceil((path.length - stable.from + 140) / 5)).map((i) => site.at(stable.from - 140 + i * 5, 0, 0, new THREE.Vector3()));
    const clear = (x: number, z: number): number => line.reduce((least, p) => Math.min(least, Math.hypot(p.x - x, p.z - z)), Infinity);
    const kinds: readonly House[] = ['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_f', 'house_g', 'house_h'];
    const far = 76;
    const count = 28;
    const out = site.at(flight.from + 100, 0, 0, new THREE.Vector3()).sub(tree).setY(0).normalize();
    for (const i of each(count)) {
      const a = (i / count) * Math.PI * 2;
      const [x, z] = [tree.x + Math.sin(a) * far, tree.z + Math.cos(a) * far];
      if (clear(x, z) < 24) continue;
      // Towards the west the square is open: there it goes on.
      if (Math.sin(a) * out.x + Math.cos(a) * out.z > 0.86) continue;
      // In the same colours as in the rows, so that they are drawn together.
      const k = (i * 3 + (i >> 3)) % kinds.length;
      all.add(paintHouse(c.assets, kinds[k] as House, CHRISTMAS, nth(CHRISTMAS.walls, k), nth(CHRISTMAS.roofs, k)), 0, transform(x, tree.y - 0.1, z, Math.atan2(tree.x - x, tree.z - z), [1, random.range(0.96, 1.2), 1]));
    }
    for (const side of [-1, 1] as const) plaza.row({ from: flight.from + 76, to: photo.to + 26, side, out: 18, gaps: 0.02, tall: [0.98, 1.16] });
    all.build(undefined, false);
    all.update(0);
    site.still(all.group, stable.from - 60, photo.to, 200);

    // Light on the snow around the tree, and garlands from it to the houses.
    const rays: { a: Point; b: Point; size: number }[] = [];
    for (const i of each(12)) {
      const a = (i / 12) * Math.PI * 2 + 0.2;
      const d = [Math.sin(a), Math.cos(a)] as const;
      if (d[0] * out.x + d[1] * out.z > 0.8) continue;
      rays.push({ a: [tree.x + d[0] * 15, tree.y + 21, tree.z + d[1] * 15], b: [tree.x + d[0] * 68, tree.y + 13.5, tree.z + d[1] * 68], size: 1.5 });
    }
    const { root, lights } = swags(rays);
    site.still(root, stable.from - 60, photo.to);
    site.shine(lights, stable.from + 40);
    for (const i of each(6)) site.lamp(new THREE.Vector3(tree.x + Math.sin(i * 1.05) * 27, tree.y + 5, tree.z + Math.cos(i * 1.05) * 27), '#ffb866', 24, 0.36);

    // The crib with a real cow in it.
    site.build(crib(), stable.from + 27, -11.4, { turn: 0.62 });
    site.lamp(site.at(stable.from + 27, -9.6, 3.4), '#ffb050', 20, 1, 0.12);
    for (const [at, x, turn] of [[17, -11, 2.6], [18.6, -13, 2.2], [36, 11, -1.8], [38, 12.4, -2.2]] as const) this.someone(stable.from + at, x, turn);
    this.lit(stable.from + 10, -14, 1.4);
    this.lit(stable.from + 12, 14, 1.4);

    // Stalls, people and presents in a ring, but not where she comes down.
    const ring = new Scatter(c.assets, 1e6, 1e6, 1e6);
    for (const i of each(16)) {
      const a = (i / 16) * Math.PI * 2 + 0.1;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      const [x, z] = [tree.x + dx * 46, tree.z + dz * 46];
      if (clear(x, z) < 21) continue;
      const turn = Math.atan2(-dx, -dz);
      ring.add(marketStall(c.assets, i % STALLS), 0, transform(x, tree.y - 0.05, z, turn, 1));
      site.shine(each(9).map((k): Shine => ({ at: [x + Math.cos(turn) * mix(-3.1, 3.1, k / 8) + Math.sin(turn) * 2.2, tree.y + 4, z - Math.sin(turn) * mix(-3.1, 3.1, k / 8) + Math.cos(turn) * 2.2], color: nth(GAY, k + i), size: 1.2 })), stable.from + 40);
    }
    ring.build(undefined, false);
    ring.update(0);
    site.still(ring.group, stable.from - 20, photo.to, 150);
    for (const i of each(5)) {
      const a = i * 1.26 + 0.5;
      const heap = presents(i, 6);
      heap.root.position.set(tree.x + Math.sin(a) * 23.5, tree.y, tree.z + Math.cos(a) * 23.5);
      heap.root.rotation.y = a;
      site.still(heap.root, stable.from, photo.to, 120, true);
    }
    // Along the way to the west: a column with an angel, stalls, people who look up.
    const statue = angel();
    statue.scale.setScalar(1.5);
    site.build(column(statue, 12), flight.from + 104, -20, { turn: 0.5, reach: 260 });
    for (const [at, side] of [[92, 1], [106, 1], [122, 1], [122, -1], [138, -1], [138, 1]] as const) this.stall(flight.from + at, side, at, 7);
    for (const at of each(12)) this.someone(flight.from + 60 + at * 8, (at % 2 ? 1 : -1) * (13 + (at % 3) * 1.6), at % 2 ? -0.4 : 0.4);
    // An avenue of small trees leads away from the big one, until there are no more lights.
    for (const at of each(9)) for (const side of [-1, 1]) this.lit(flight.from + 66 + at * 12, side * 12.6, 1.1);
    this.strings(flight.from + 92, flight.from + 140, 24, 17, 14);
    site.lamp(site.at(flight.from + 104, -14, 5), '#ffb866', 24, 0.5);
    // The whole square is warm from all these lights.
    for (const i of each(14)) {
      const a = (i / 14) * Math.PI * 2;
      this.pools.push({ position: new THREE.Vector3(tree.x + Math.sin(a) * 27, tree.y + 0.08, tree.z + Math.cos(a) * 27), size: 17 });
    }
    site.still(lightPools(this.pools, '#ff9a4a', 0.42), 0, path.length, 1e4);
  }

  /** Wooded hills behind the last houses: one sees them on the way down from the tree. */
  private hills(): void {
    const { site } = this;
    const { random } = site;
    const { to } = site.zone('photo');
    const trees = new Scatter(site.c.assets, 1e6, 1e6, 1e6);
    const all = new THREE.Group();
    const v = new THREE.Vector3();
    for (const [i, [ds, x, rx, rz, tall]] of ([[330, -150, 170, 90, 34], [360, 30, 190, 90, 46], [320, 220, 170, 90, 36]] as const).entries()) {
      const hill = mound(rx, rz, tall, i + 2, 54);
      site.at(to + ds, x, -1, hill.position);
      hill.rotation.y = site.towards(to);
      hill.updateMatrixWorld(true);
      all.add(hill);
      const p = hill.geometry.getAttribute('position');
      for (let k = 0; k < 190; k++) {
        v.fromBufferAttribute(p, random.int(55, p.count - 220)).applyMatrix4(hill.matrixWorld);
        trees.add(random.next() < 0.75 ? 'spruce_far' : 'round_far', 0, transform(v.x + random.range(-4, 4), v.y - 1, v.z + random.range(-4, 4), random.range(0, 6), random.range(0.7, 1.2)), { color: new THREE.Color(random.pick(['#5f7a88', '#6f8294', '#55707e'])) });
      }
    }
    trees.build(undefined, false);
    trees.update(0);
    all.add(trees.group);
    site.still(all, site.zone('flight').from - 10, to, 1);
  }

  /** The edge of the square, where it is dark. */
  private edge(): void {
    const { site } = this;
    const { from } = site.zone('letter');
    site.build(lonelyPlace(), from + 19, 8.4, { turn: -0.35, reach: 110 });
    // Dark firs close the square.
    const { to } = site.zone('photo');
    for (const i of each(26)) {
      const [s, x] = [to + 34 + 18 * ((i * 0.618) % 1), mix(-38, 38, i / 25)];
      site.put(i % 3 ? SNOWY.spruceA : SNOWY.firA, s, x, i % 3 ? 0.5 + 0.2 * ((i * 0.383) % 1) : 1.3, { turn: i * 2 });
    }
    this.banks(from, to, 4, 12);
  }
}
