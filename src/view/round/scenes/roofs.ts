import * as THREE from 'three';

import type { Solid } from '../../../round/land';
import type { Draft, Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { Debris, Sparks } from '../../effects';
import { G } from '../../globals';
import { HOUSES, plumes, WIDE } from '../../scenes/town-kit';
import type { Water } from '../../water';
import { AUTUMN, type Piece, type Season } from '../pieces';
import { type RoundContext, type RoundMood, RoundScenery } from '../scenery';
import { COBBLES, DUSK, type FarColors, FarLand, lightPools, type PlacedHouse, repaint, sillsOf, Town, type TownLook } from '../town';
import { windowBox } from '../market';
import { Crowd, TOWNSPEOPLE } from '../market-people';
import { flock, type PigeonPlace, Pigeons } from '../pigeons';
import { part, tone } from '../shapes';
import { billows } from './roofs-air';
import { ATTIC_PIECES, atticRoom, granaryGable, LUMBER, lumber, skyShaft, wardrobeDoor } from './roofs-attic';
import { CHURCH_PIECES, churchTower, distantNave } from './roofs-church';
import { ROOF_DANGERS } from './roofs-dangers';
import { housePieces, stack } from './roofs-houses';
import { MOODS } from './roofs-moods';
import { river, steamer, streaks } from './roofs-river';
import { angel, bandCorner, bellTurret, examDesk, landingMark, mouseSchool, nestChimney, observatory, postGable, skylight, sweepGear } from './roofs-props';
import { terrace } from './roofs-terrace';
import { compassMast, compassRose, ROOF_SWITCHES, ROOF_THINGS } from './roofs-things';
import { quarter } from './roofs-town';
import { cord, made, STALL_PIECES } from './square-stalls';
import { castleHill } from './square-town';

/** Round 5: over the roofs of the town in the blue hour, with the lights of the streets far below. */

const SEASON: Season = { ...AUTUMN, dry: false };
const EVENING: TownLook = { ...DUSK, coats: 1 };
const FAR_DUSK: FarColors = { fields: ['#33424a', '#3c4440', '#2f4046'], woods: ['#26363c', '#2c3638', '#24323a'], trees: ['#34463e', '#3e443a', '#2e4040'], spruces: '#1f3634', conifers: 1, high: 1.8, lights: 520 };
/** The church is never drawn farther away than this, so that one sees it from everywhere: at first, and when she comes near. */
const SIGHT = [330, 420] as const;
/** Half the width of its tower. */
const TOWER = 10;

interface Rose {
  root: THREE.Object3D;
  solid: Solid;
}

export class RoofScenery extends RoundScenery {
  private readonly town: Town;
  private readonly far: FarLand;
  private readonly hill: THREE.Group;
  private readonly church = new THREE.Group();
  /** Two naves beside the tower for the distance; near by there are the real ones. */
  private readonly bodies = new THREE.Group();
  private readonly tower = new THREE.Vector3();
  private readonly roses: Rose[] = [];
  private readonly smokes: { draft: Draft; mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial> }[] = [];
  private readonly springs: { piece: Piece; cloth: THREE.Object3D }[] = [];
  private readonly boat: THREE.Group;
  private readonly water: Water;
  private readonly pigeons: Pigeons;
  private readonly crowd: Crowd;
  private readonly sparks = new Sparks(900);
  private readonly debris = new Debris(160);
  /** Where stars fly up when a letter has been delivered: lanterns and chimneys. */
  private readonly lights: THREE.Vector3[] = [];
  /** Time until the next rocket and how many there are left; which side the clapper of the bell was on; when a weathercock creaked last. */
  private rocket = 0;
  private rockets = 9;
  private strike = 0;
  private creak = 0;
  private readonly spot = new THREE.Vector3();
  private readonly dir = new THREE.Vector3();
  private readonly inside: { from: number; to: number };

  constructor(c: RoundContext) {
    super(c, {
      country: { ...COBBLES, way: '#8a7a80', beside: '#847884', own: () => true },
      season: SEASON,
      hills: () => 0,
      pieces: { part: STALL_PIECES.part as never, washing: STALL_PIECES.washing as never, ...housePieces(c.land), ...ROOF_THINGS, ...ATTIC_PIECES, ...CHURCH_PIECES },
      dangers: ROOF_DANGERS,
      switches: ROOF_SWITCHES,
      door: wardrobeDoor,
      moods: MOODS,
      answers: 'town',
      shadeless: ['metal', 'gold', 'leaf', 'cap', 'stone', 'wood', 'cloth', 'petal'],
    });
    this.inside = { from: this.zone('lines').from + 215, to: this.zone('attic').from + 177 };
    this.town = new Town({ assets: c.assets, land: c.land, country: this.country, random: this.random, put: (...o) => this.put(...o), lamp: (...o) => this.lamp(...o) }, EVENING);
    this.crowd = new Crowd(c.assets, c.land, this.random);
    this.streets();
    this.water = this.river();
    this.attic();
    this.turning();
    this.landmark();
    this.furnish();
    this.pigeons = new Pigeons(this.dovePlaces(), () => c.sound('pigeons', { gain: 0.6 }));
    this.group.add(this.pigeons.group, this.crowd.group, this.sparks.mesh, this.debris.mesh);
    this.crowd.build(null);
    this.boat = steamer(9);
    this.group.add(this.boat);
    this.hill = castleHill(c.assets, this.weak, 'hill', true);
    this.far = new FarLand(c.assets, FAR_DUSK, 9);
    this.group.add(this.far.group, this.hill, this.church, this.bodies);
    for (const draft of c.round.ways[0]?.drafts ?? []) {
      const mesh = billows(draft, draft.look === 'steam');
      this.point(draft.s, draft.x, draft.low, mesh.position);
      mesh.rotation.y = this.towards(draft.s);
      this.group.add(mesh);
      this.smokes.push({ draft, mesh });
    }
    for (const piece of this.pieces.all) if (piece.root.userData.springs) this.springs.push({ piece, cloth: piece.root.userData.springs as THREE.Object3D });
    this.finish();
  }

  // -------------------------------------------------------------------------------- the town

  /** The houses on both sides, the quarters behind them, lamps and smoke. */
  private streets(): void {
    const { town, random, c } = this;
    const { land } = c;
    const end = land.path.length;
    const river = this.zone('lantern').from + 94;
    for (const side of [-1, 1] as const) {
      const { inside } = this;
      for (const [from, to, out] of [[-30, inside.from - 3, 0.8], [inside.from - 3, inside.to + 6, 5], [inside.to + 6, river - 18, 0.8], [river + 78, end + 40, 0.8]] as const) {
        // Each quarter has colours of its own.
        const long = (to - from) / Math.max(1, Math.round((to - from) / 330));
        for (let s = from, n = 0; s < to - 5; s += long, n++) {
          town.look = repaint(DUSK, Math.round(from / 200) + n);
          this.dress(town.row({ from: s, to: s + long, side, out, gaps: 0.12, tall: [1, 1.26] }));
        }
      }
      town.look = EVENING;
      for (const [from, to] of [[-30, river - 24], [river + 84, end + 150]] as const) {
        town.behind({ from, to, side, out: 28, depth: 86 });
        for (let s = from + 20; s < to - 10; s += 47) for (let x = 122; x < 260; x += 45) this.put(quarter(c.assets, random.int(0, 3)), s + random.range(-6, 6), side * (x + random.range(-5, 5)), [1, random.range(0.9, 1.25), 1], { y: -0.3, turn: this.towards(s, random.pick([0, Math.PI / 2, Math.PI]) + random.range(-0.2, 0.2)) });
      }
    }
    // Behind the last house the town goes on.
    for (const side of [-1, 1] as const) town.behind({ from: end + 34, to: end + 150, side, out: -9, depth: 30 });
    for (let s = end + 170; s < end + 330; s += 46) for (let x = -235; x <= 235; x += 47) this.put(quarter(c.assets, random.int(0, 3)), s, x + random.range(-5, 5), [1, random.range(0.9, 1.25), 1], { y: -0.3, turn: this.towards(s, random.pick([0, Math.PI / 2, Math.PI]) + random.range(-0.2, 0.2)) });
    // Lamps in the streets far below, and their light on the cobbles.
    const pools: { position: THREE.Vector3; size: number }[] = [];
    let i = 0;
    for (let s = -20; s < end + 40; s += 15) {
      if (s > river - 6 && s < river + 66) continue;
      const side = i++ % 2 ? 1 : -1;
      const x = side * 9.4;
      this.streetLamp(s, x, town.facing(s, side), pools);
      // Neighbours in the light of the lamps.
      for (let n = random.int(0, 3); n > 0; n--) this.crowd.add(random.int(0, TOWNSPEOPLE - 1), s + random.range(-4, 4), side * random.range(7.6, 11), land.country(s), random.range(0, 6.28));
      if (pools.length === 16) this.still(lightPools(pools.splice(0), '#ff9a44', 0.85), s - 130, s + 10);
    }
    if (pools.length > 0) this.still(lightPools(pools, '#ff9a44', 0.85), end - 130, end + 60);
    // Tall chimneys close to the way, every second one with a golden cock on it.
    const smoking: { s: number; at: THREE.Vector3 }[] = [];
    let n = 0;
    for (let s = 30; s < this.zone('spire').from - 20; s += random.range(38, 52)) {
      const stop = c.def.stretches[land.stretch(s)]?.stop;
      if (stop || (s > this.inside.from - 12 && s < this.inside.to + 12) || (s > river - 14 && s < river + 74)) continue;
      const x = (n % 2 ? 1 : -1) * (land.width(s) + random.range(2.2, 3.8));
      const top = land.ground(s) + random.range(1.4, 4.4);
      const [foot, turn] = [this.country.height(s, x), this.towards(s, random.range(-0.2, 0.2))];
      this.put(stack(c.assets, n), s, x, 1, { y: top - foot, turn });
      if (n % 4 < 2) this.put('weathercock', s, x, 1.55, { y: top - foot + 0.1, turn: random.range(0, 6.28) });
      else smoking.push({ s, at: this.point(s, x, top + 1) });
      n++;
    }
    // Smoke over the chimneys.
    for (let s = -20; s < end + 40; s += 90) this.still(plumes([...smoking.filter((each) => each.s >= s && each.s < s + 90).map(({ at }) => at), ...Array.from({ length: 9 }, () => {
      const at = s + random.range(0, 90);
      const x = random.pick([-1, 1]) * random.range(15, 44);
      return this.at(at, x, random.range(18, 21), new THREE.Vector3());
    })]), s, s + 90);
  }

  /** A lamp post that shines although it is too far away for a light of its own. */
  private streetLamp(s: number, x: number, turn: number, pools: { position: THREE.Vector3; size: number }[]): void {
    this.put('lamp_post', s, x, 1.12, { y: -0.1, turn });
    this.glows.push({ position: this.at(s, x, 5.9, new THREE.Vector3()), size: 5, color: new THREE.Color('#ffa850').multiplyScalar(0.9) });
    pools.push({ position: this.at(s, x, 0.12, new THREE.Vector3()), size: 12 });
  }

  /** Flower boxes at the windows across the street. */
  private dress(houses: readonly PlacedHouse[]): void {
    const { town, random, c } = this;
    for (const h of houses) {
      for (const sill of sillsOf(c.assets, h.house).filter((each) => each.y > 3.4 && each.y < 13)) {
        if (random.next() < 0.5) continue;
        const at = town.onHouse(h, sill.x, sill.y - 0.42, sill.z);
        this.put(windowBox(c.assets, random.int(0, 1)), at.s, at.x, [Math.min(1.15, sill.wide / 2), 1.05, 1.05], { y: at.y, turn: at.turn, small: true });
      }
    }
  }

  /** The river with its bridges, houses along both banks, and all their lights on the water. */
  private river(): Water {
    const { c, random, town } = this;
    const { from } = this.zone('lantern');
    const [a, b] = [from + 94, from + 154];
    const middle = (a + b) / 2;
    const level = c.land.hole(middle, 0)?.y ?? c.land.country(a - 3) - 1;
    const street = c.land.country(a - 3);
    const bridges = [-64, 78];
    for (const x of bridges) this.put('bridge', middle, x, [1.02, 0.86, 1], { y: street - this.country.height(middle, x) - 8, turn: this.towards(middle, Math.PI / 2) });
    const lights: { position: THREE.Vector3; color: THREE.Color }[] = [];
    const shine = (s: number, x: number, y: number, power: number): void => void lights.push({ position: this.point(s, x, street + y), color: new THREE.Color(random.pick(['#ff9c3e', '#ffb45a', '#ff8a3a'])).multiplyScalar(power) });
    const pools: { position: THREE.Vector3; size: number }[] = [];
    for (const [s, front, turn] of [[a - 10, a - 3, Math.PI], [b + 10, b + 3, 0]] as const) {
      for (const side of [-1, 1]) {
        let k = side > 0 ? 3 : 0;
        for (let x = 13.4; x < 150; ) {
          const house = HOUSES[(k++ * 3) % HOUSES.length] as (typeof HOUSES)[number];
          const wide = WIDE[house] + 0.1;
          const at = side * (x + wide / 2);
          x += wide;
          if (bridges.some((each) => Math.abs(each - at) < 13)) continue;
          town.house(house, s, at, turn, random.range(1, 1.24));
          for (let i = 0; i < 3; i++) shine(front, at + random.range(-4, 4), random.range(2, 11), random.range(0.25, 0.6));
        }
      }
      for (let x = -150; x <= 150; x += 15) if (Math.abs(x) > 7) {
        this.streetLamp(front + (turn ? 1.6 : -1.6), x, this.towards(front, turn), pools);
        shine(front + (turn ? 1.6 : -1.6), x, 5.9, 1.1);
      }
    }
    for (const x of bridges) for (let s = a + 4; s < b; s += 13) for (const side of [-7, 7]) shine(s, x + side, 9, 0.8);
    this.still(lightPools(pools, '#ff9a44', 0.85), a - 10, b + 10);
    this.still(streaks(lights, level), a, b);
    const water = river((s, x) => this.point(s, x, level), a - 1, b + 1, level);
    this.group.add(water.mesh);
    return water;
  }

  // --------------------------------------------------------------------------------- the attic

  private attic(): void {
    const { c, random } = this;
    const { land } = c;
    const { from, to } = this.inside;
    const { lanterns, hatches } = atticRoom(land, from, to, (root, a, b) => {
      if (c.quality.shadows) c.shadow.add(root);
      this.still(root, a, b);
    });
    for (const p of lanterns) this.lamp(p, '#ff9e48', 15, 1.25, 0.12, 2.2);
    for (const { s, side } of hatches) {
      const floor = land.ground(s);
      const wide = land.width(s);
      this.still(skyShaft(this.point(s, side * wide * 0.7, floor + 8), this.point(s + 1, -side * 1.4, floor)), s - 4, s + 4);
    }
    // The gables, and the roof between them as one sees it from outside.
    const floor = land.ground(from + 3);
    const base = land.ground(this.zone('lines').from);
    const front = granaryGable({ wide: 12.6, floor: floor - base, below: land.country(from + 3) - base, gate: { half: 4.3, sill: 2.2, high: 5.4 }, round: null, long: 13, random });
    const back = granaryGable({ wide: 11.7, floor: 0, below: land.country(to) - land.ground(to - 3), gate: null, round: { r: 3.9, y: 4.5 }, long: 13, random });
    for (const [gable, s, y, turn] of [[front, from, base, 0], [back, to + 0.5, land.ground(to - 3), Math.PI]] as const) {
      this.point(s, 0, y, gable.position);
      gable.rotation.y = this.towards(s, turn);
      if (c.quality.shadows) c.shadow.add(gable);
      this.still(gable, s - 14, s + 14);
    }
    this.still(this.longRoof(from + 11, to - 11), from, to);
    // Lanterns outside at the gate and at the window.
    for (const [s, x, y] of [[from - 3, 6.4, base + 5.4], [to + 5, 5.6, land.ground(to - 3) + 5]] as const) this.lamp(this.point(s, x, y), '#ff9e48', 17, 1.4, 0.1, 2);
    // What people forget under a roof.
    let kind = 0;
    for (let s = from + 14; s < to - 6; s += random.range(3.4, 6)) for (const side of [-1, 1] as const) {
      if (random.next() < 0.2) continue;
      const x = side * (land.width(s) - random.range(0.8, 2.2));
      if (land.solids.some((solid) => solid.look !== 'beam' && Math.abs(solid.s - s) < solid.halfS + 1.6 && Math.abs(solid.x - x) < solid.halfX + 1.6)) continue;
      if ((c.round.ways[0]?.hollows ?? []).some((each) => Math.hypot(each.s - s, each.x - x) < 5)) continue;
      const stretch = c.def.stretches[land.stretch(s)];
      if (stretch?.stop && side > 0) continue;
      this.put(lumber(c.assets, kind++ % LUMBER), s, x, random.range(0.95, 1.12), { y: land.ground(s) - this.country.height(s, x), turn: this.town.facing(s, side) + random.range(-0.5, 0.5), small: true });
    }
  }

  /** The roof of the granary above the attic: large faces with the texture of tiles. */
  private longRoof(from: number, to: number): THREE.Mesh {
    const { land } = this.c;
    const [points, normals, uv, colors, index]: [number[], number[], number[], number[], number[]] = [[], [], [], [], []];
    const n = Math.round((to - from) / 6);
    const color = tone('#b0452f');
    for (let i = 0; i <= n; i++) {
      const s = from + ((to - from) * i) / n;
      const [wide, floor] = [land.width(s) + 1.7, land.ground(s)];
      for (const [k, [x, y]] of ([[-wide, 2.8], [0, 19.6], [0, 19.6], [wide, 2.8]] as const).entries()) {
        const p = this.point(s, x, floor + y);
        points.push(p.x, p.y, p.z);
        const f = land.path.frame(s);
        const side = k < 2 ? -1 : 1;
        normals.push(f.rx * side * 0.72, 0.68, f.rz * side * 0.72);
        uv.push(s - from, k === 0 || k === 3 ? 0 : 21);
        colors.push(color.r, color.g, color.b);
      }
    }
    for (let i = 0; i < n; i++) for (const k of [0, 2]) {
      const q = i * 4 + k;
      index.push(q, q + 1, q + 4, q + 1, q + 5, q + 4);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    g.setIndex(index);
    return part(g, 'roof');
  }

  // ----------------------------------------------------------------------------- what turns

  /** The great weathercocks: their arms, and the masts that carry them. */
  private turning(): void {
    const { c } = this;
    const seen = new Set<number>();
    for (const solid of c.land.solids) {
      if (solid.look !== 'point' || !solid.wheel || seen.has(solid.s)) continue;
      seen.add(solid.s);
      const topped = c.land.solids.some((each) => each.look === 'hub' && Math.abs(each.s - solid.s) < 1);
      const root = compassRose(c.assets, solid.wheel.radius, !topped);
      this.point(solid.s, solid.x, solid.top, root.position);
      if (c.quality.shadows) c.shadow.add(root);
      this.group.add(root);
      this.roses.push({ root, solid });
      const mast = compassMast(solid.top - c.land.country(solid.s));
      this.point(solid.s, solid.x, solid.top, mast.position);
      if (c.quality.shadows) c.shadow.add(mast);
      this.still(mast, solid.s - 8, solid.s + 8);
    }
  }

  // -------------------------------------------------------------------------------- the church

  /** The tower beside the gallery, and simple shapes for the rest while it is far away. */
  private landmark(): void {
    const { c } = this;
    const { land } = c;
    const gallery = this.zone('gallery');
    const s = gallery.from + 42;
    const x = -(land.width(s) + 0.7 + TOWER);
    const street = land.country(s);
    const tower = churchTower(c.assets, TOWER, land.ground(gallery.from + 2) - street);
    this.point(s, x, street, this.tower);
    tower.position.copy(this.tower);
    tower.rotation.y = this.towards(s);
    if (c.quality.shadows) c.shadow.add(tower);
    this.church.add(tower);
    for (const [ds, dx, long, turn] of [[-24, 6, 46, 0], [4, 34, 40, Math.PI / 2]] as const) {
      const nave = distantNave(long, 11, 36);
      this.point(s + ds, x + dx, street, nave.position);
      nave.rotation.y = this.towards(s, turn);
      this.bodies.add(nave);
    }
  }

  protected override deck(look: string, from: number, to: number): void {
    if (look === 'attic') return;
    const { c } = this;
    const church = look === 'stone' || Math.abs(from - this.zone('home').from) < 20;
    const lamps = terrace(
      {
        land: c.land,
        assets: c.assets,
        random: this.random,
        add: (root, a, b) => this.still(root, a, b),
        put: (...o) => this.put(...o),
        shadow: (root) => {
          if (c.quality.shadows) c.shadow.add(root);
        },
      },
      from,
      to,
      church,
    );
    for (const p of lamps) this.lamp(p, '#ffaa50', 13, 1.05, 0.08, 1.7);
    this.lights.push(...lamps);
  }

  // --------------------------------------------------------------------------------- the stops

  /** Puts something made here on a terrace for good. `turn` 0 looks back along the way. */
  private stand(what: THREE.Object3D, s: number, x: number, turn = 0, y = 0, reach = 8): void {
    const { c } = this;
    this.point(s, x, c.land.ground(Math.min(s, c.land.path.length)) + y, what.position);
    what.rotation.y = this.towards(s, turn);
    if (c.quality.shadows) c.shadow.add(what);
    this.still(what, s - reach, s + reach);
  }

  /** What belongs to those who get the letters, and the post at the end of the way. */
  private furnish(): void {
    const { c } = this;
    const { land } = c;
    const at = (zone: string, ds: number): number => this.zone(zone).from + ds;
    this.stand(skylight(), at('eaves', 9), -5.6, 0.5);
    this.stand(sweepGear(), at('sweep', 19), -9.4, 0.7);
    this.stand(nestChimney(), at('nest', 25), -9);
    this.stand(mouseSchool(), at('granny', 25), 8.6, -0.5);
    this.stand(bandCorner(), at('practice', 20), -8.2, Math.PI / 2 - 0.15);
    this.stand(observatory(), at('stargazer', 21), -8.6, 0.5);
    this.stand(examDesk(), at('professor', 21), -8.6, 0.6);
    this.stand(bellTurret(), at('belfry', 24), -8.8, 0.3);
    for (const [s, x] of [[at('spire', 107), -10.6], [at('spire', 107), 10.6], [at('gallery', 24), 10.8], [at('home', 8), -10.6], [at('home', 8), 10.6]] as const) this.stand(angel(), s, x, x < 0 ? 0.5 : -0.5);
    for (const [zone, ds, x, y] of [['stargazer', 22, -5.6, 2.2], ['professor', 23, -7, 2.6], ['practice', 20, -8.6, 2.4], ['granny', 24, 6.6, 1.6]] as const) this.lamp(this.point(at(zone, ds), x, land.ground(at(zone, ds)) + y), '#ffa850', 9, 0.9, 0.15);
    // A second line above the first one: on it somebody pulls in the washing.
    const d = (c.round.ways[0]?.dangers ?? []).find((each) => each.look === 'shirt');
    if (d) {
      const [a, b] = [this.point(d.s + 4, d.x + 1.1, d.y + 1.1), this.point(d.s - 28, d.x - 7.8, d.y + 1.8)];
      this.still(made((bench) => cord(bench, a.toArray(), b.toArray(), 0.2, 0.07)), d.s - 28, d.s + 4);
    }
    const end = land.path.length;
    this.stand(postGable(land.country(end) - land.ground(end)), end + 6.4, 0, 0, 0, 16);
    this.stand(landingMark(5.4), end - 14, 0);
    for (const x of [-2.5, 2.5]) this.lamp(this.point(end + 3, x * 1.6, land.ground(end) + 4.2), '#ffa648', 13, 0.62, 0.08, 1.6);
  }

  private dovePlaces(): PigeonPlace[] {
    const cote = this.c.land.solids.find((each) => each.look === 'dovecote') as Solid;
    const all: PigeonPlace[] = [];
    // On the ledges between the holes, on the cap, and on the ridge before it.
    for (const [y, r, count] of [[-2.28, 0.2, 7], [-5.28, 0.2, 8], [-8.28, 0.2, 5]] as const) for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + y;
      const q = cote.halfS + r;
      all.push({ s: cote.s, at: this.point(cote.s - Math.cos(a) * q, cote.x + Math.sin(a) * q, cote.top + y) });
    }
    all.push(...flock(this.point(cote.s - 14, 3.4, this.c.land.ground(cote.s - 14) - 0.4), cote.s - 14, 5, 1.4, 'doves'));
    return all;
  }

  // ---------------------------------------------------------------------------- while it runs

  /** The attic begins behind its gate and ends at the round window. */
  protected override moodAt(s: number): RoundMood {
    const { from, to } = this.inside ?? { from: Infinity, to: Infinity };
    if (s > from + 5 && s < to) return MOODS.attic as RoundMood;
    const mood = super.moodAt(s);
    return mood === MOODS.attic ? MOODS.all : mood;
  }

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    const { s } = round.body;
    const { from: gate, to: window } = this.inside;
    this.haste = Math.min(Math.abs(s - gate - 5), Math.abs(s - window)) < 24 ? 4 : 1;
    super.update(dt, round, camera);
    const { clock } = round;
    // Under the roof one sees nothing of the town.
    const closed = s > this.inside.from + 14 && s < this.inside.to - 74;
    this.trees.group.visible = !closed;
    this.country.group.visible = !closed;
    for (const { root, solid } of this.roses) {
      root.visible = Math.abs(solid.s - s) < 230;
      const { period, phase = 0, flat = 1 } = solid.wheel as NonNullable<Solid['wheel']>;
      root.rotation.y = this.towards(solid.s) - (clock / period + phase) * Math.PI * 2 * flat;
    }
    for (const { draft, mesh } of this.smokes) {
      mesh.visible = draft.s > s - 40 && draft.s < s + 260 && !closed;
      (mesh.material.uniforms.uNow as THREE.IUniform<number>).value = clock;
    }
    for (const { piece, cloth } of this.springs) {
      if (!piece.root.visible) continue;
      const k = piece.kick;
      piece.root.scale.setScalar(1);
      cloth.position.y = -1.1 * Math.sin(Math.min(1, (1 - k) * 2.4) * Math.PI) * k * k - 0.34 * Math.sin((1 - k) * 22) * k * k;
      cloth.updateMatrix();
      piece.root.updateMatrix();
    }
    const { from } = this.zone('lantern');
    const { boat } = this;
    boat.visible = s > from - 120 && s < from + 260;
    this.water.mesh.visible = s > from - 330 && s < from + 250 && !closed;
    if (boat.visible) {
      const t = G.uTime.value;
      this.point(from + 114, 0, this.c.land.hole(from + 114, 0)?.y ?? this.c.land.country(from + 90), boat.position);
      boat.position.y += 0.16 * Math.sin(t * 0.9);
      boat.rotation.set(0.02 * Math.sin(t * 0.7), this.towards(from + 114), 0.014 * Math.sin(t * 1.1));
    }
    round.path.point(s, round.body.x, round.body.y, this.spot);
    this.pigeons.update(dt, this.spot, clock, s);
    this.crowd.update(dt, round, clock);
    this.debris.update(G.uTime.value);
    this.sight(dt, camera, s, closed);
    this.listen(dt, s, clock);
    this.celebrate(dt, s);
  }

  /** The bell strikes when its clapper is outermost, and weathercocks creak nearby. */
  private listen(dt: number, s: number, clock: number): void {
    const { c } = this;
    for (const d of c.round.ways[0]?.dangers ?? []) {
      const near = Math.abs(d.s - s);
      if (d.look === 'clapper' && d.move && near < 60) {
        const side = Math.sign(Math.cos((clock / d.move.period + (d.move.phase ?? 0)) * Math.PI * 2));
        if (side !== this.strike && this.strike !== 0) {
          c.sound('bell_big', { gain: 0.75 * (1 - near / 75) });
          this.shaking = Math.max(this.shaking, 0.24 * Math.max(0, 1 - near / 26));
        }
        this.strike = side;
      } else if (d.look === 'cock' && near < 16 && this.creak <= 0) {
        this.creak = 2.6;
        c.sound('weathercock', { gain: 0.5 });
      }
    }
    this.creak -= dt;
  }

  /** Fireworks over the town for the last part of the way home. */
  private celebrate(dt: number, s: number): void {
    const home = this.zone('home');
    if (s < home.from) this.rockets = 9;
    if (s < home.from + 96 || this.rockets <= 0 || this.c.gentle) return;
    this.rocket -= dt;
    if (this.rocket > 0) return;
    this.rocket = 0.75;
    const n = this.rockets--;
    const at = this.point(s + 95 + (n % 3) * 16, (n % 2 ? -1 : 1) * (22 + (n % 4) * 13), 30 + (n % 3) * 9, this.dir);
    const colors = [['#ffd24a', '#fff0b0'], ['#ff6a8a', '#ffc0d0'], ['#6ab8ff', '#d0ecff'], ['#8af08a', '#e0ffd0']][n % 4] as string[];
    for (const [count, spread, life] of [[90, 26, 2], [44, 13, 1.6]] as const) this.sparks.burst({ position: at, count, spread, life, size: 2.7, colors, shape: 1, gravity: 0.5, power: 1.5 }, G.uTime.value);
    this.c.sound((['firework_a', 'firework_b', 'firework_c'] as const)[n % 3] as string, { gain: 0.45, delay: 0.12 });
  }

  override cue(name: string, round: Round): void {
    if (name === 'doves') this.pigeons.scare(this.spot, 40);
    else super.cue(name, round);
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const now = G.uTime.value;
    if (event.type === 'answer' && event.correct && event.last) {
      // All lanterns of the terrace throw stars.
      for (const at of this.lights.filter((each) => each.distanceTo(this.spot) < 46).slice(0, 12)) this.sparks.burst({ position: at, count: 16, velocity: new THREE.Vector3(0, 6, 0), spread: 4, life: 1.6, size: 0.7, colors: ['#ffd060', '#fff2c0', '#ffa84a'], shape: 1, gravity: 0.7 }, now);
      if (round.stretch.zone === 'gallery') this.c.sound('church_bells', { gain: 0.8 });
      this.crowd.cheer(3);
    } else if (event.type === 'section' && event.zone === 'spire') this.c.sound('clock_strike', { gain: 0.7 });
    else if (event.type === 'crack') this.debris.burst({ position: this.spot, count: 16, colors: ['#b45a3a', '#c46a46', '#8a4634'], velocity: new THREE.Vector3(0, 2, 0), spread: 5, size: 0.16, long: 1.6, radius: 1.6, life: 1.2 }, now);
  }

  /** The church and the castle stay in sight, however far away they are. */
  private sight(dt: number, camera: THREE.PerspectiveCamera, s: number, closed: boolean): void {
    const { church, bodies, tower, dir, hill, far } = this;
    dir.subVectors(tower, camera.position).setY(0);
    const away = dir.length();
    church.position.set(0, 0, 0);
    const sight = THREE.MathUtils.lerp(...SIGHT, THREE.MathUtils.smoothstep(s, this.zone('professor').from, this.zone('race').from));
    if (away > sight) church.position.copy(dir).multiplyScalar(sight / away - 1);
    bodies.position.copy(church.position);
    bodies.visible = !closed && s < this.zone('race').from + 30;
    const heading = -0.62;
    hill.visible = !closed;
    far.group.visible = !closed;
    church.visible = !closed;
    if (closed) return;
    far.update(dt, camera.position, this.c.land, s, heading - Math.PI / 2);
    dir.set(Math.sin(heading), 0, -Math.cos(heading));
    hill.position.copy(camera.position).addScaledVector(dir, 372);
    hill.position.y = this.c.land.country(s) - 6;
    hill.rotation.y = -heading;
  }

  override dispose(): void {
    super.dispose();
    this.water.dispose();
    this.pigeons.dispose();
    this.crowd.dispose();
    this.debris.dispose();
    for (const { mesh } of this.smokes) mesh.geometry.dispose();
  }
}
