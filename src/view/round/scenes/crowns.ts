import * as THREE from 'three';

import { fbm } from '../../../core/noise';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { FOREST } from '../country';
import type { Season } from '../pieces';
import { FAR, type RoundContext, type RoundMood, RoundScenery } from '../scenery';
import { NO_MIRROR } from '../../scatter';
import { melt } from './brook-melt';
import { BUILT } from './crowns-built';
import { boards, nestfloor } from './crowns-deck';
import { bats, type Brink, Flock, kuna, moths, Watchers, wedge } from './crowns-life';
import { hangings } from './crowns-lights';
import { LEAP, MOODS, STARS } from './crowns-moods';
import { NATURE, sideOf, TRUNKS } from './crowns-nature';
import { type Anchor, FAR_TUFT, type Pine, pineModels, type Stem, stemModels, TUFTS } from './crowns-pines';
import { type Treetops, treetops } from './crowns-places';
import { CloudSea, type Foot, type SeaLook } from './crowns-sea';
import { squares } from './crowns-stops';
import { winterStore } from './crowns-store';
import { GRIPS, HIDEOUTS, PERILS, storeDoor } from './crowns-things';
import { tube, type TubePlace } from './crowns-tube';

/** Round 3: the crowns of the giant pines, above a sea of clouds, from the last sun into the night. */

const PINES: Season = { moss: '#7a7a34', leaves: ['#a89a3c', '#8f8a34', '#b8a444', '#7a7c34'], dry: false, bark: '#a5764e', wood: '#c49a6c', rock: '#8f8078' };

/** So far above the country the clouds lie. */
const CLOUDS = 10;

const SEAS: { all: SeaLook } & Readonly<Record<string, SeaLook>> = {
  all: { lit: '#f29a7e', shade: '#7c5aa8', edge: '#ff9a40' },
  ropes: { lit: '#ee7c6c', shade: '#65489a', edge: '#ff7a38' },
  trip: { lit: '#ee7c6c', shade: '#65489a', edge: '#ff7a38' },
  owls: { lit: '#b070a4', shade: '#46387e', edge: '#e0607a' },
  professor: { lit: '#b070a4', shade: '#46387e', edge: '#e0607a' },
  night: { lit: '#8ea2e0', shade: '#2a3474', edge: '#5a74c8' },
};
/** What grows out of a trunk beside the way, or hangs on it. */
const BRANCHES = new Set(['bough', 'spring', 'bignest', 'landing', 'birdhouse']);
/** Where in its zone the hollow trunk begins and ends. */
const TUBE = { from: 13, to: 147.6 } as const;
/** Colours of the boards of a square, by the zone in which it begins: honey at first, dark at the owl's, silver in the moonlight. */
const WOODS: { all: readonly string[] } & Readonly<Record<string, readonly string[]>> = {
  all: ['#c49a6c', '#b48a5e', '#d0a878', '#a88056'],
  houses: ['#cfa878', '#c0986a', '#dcb888', '#b48c60'],
  tower: ['#d8c0a0', '#c8ae8c', '#e2ceb0', '#bca07c'],
  ropes: ['#bc8a5c', '#ac7c50', '#c89a6a', '#9c7048'],
  owls: ['#9a7250', '#8a6446', '#a87e58', '#7c5a40'],
  inspection: ['#a89078', '#988068', '#b8a088', '#8a745e'],
  gorge: ['#a8a098', '#98908a', '#b8b0a6', '#8a847e'],
};
const DARK = new Set(['tube', 'inspection', 'marten', 'snapped', 'gorge', 'grandmother', 'home']);

export class CrownsScenery extends RoundScenery {
  private readonly sea: CloudSea;
  private readonly pines: readonly Pine[];
  private readonly stems: readonly Stem[];
  private readonly hung: ReturnType<typeof hangings>;
  private readonly watchers: Watchers;
  private readonly flocks: readonly Flock[];
  /** Everything that never moves, collected: what stands together is drawn together. */
  private readonly parts: { root: THREE.Object3D; at: number; shade: boolean }[] = [];
  /** Everything that is hidden while it is far away. */
  private readonly far: { mesh: THREE.Object3D; from: number; to: number }[] = [];
  private readonly brink: Brink;
  /** Trunks near the way, where they stand in the clouds. */
  private readonly feet: Foot[] = [];
  /** Where the moon comes out from behind the clouds, and how large it is at the moment. */
  private readonly moonrise: number;
  private moon: number = STARS.moonSize;

  constructor(c: RoundContext) {
    const { path } = c.land;
    const snapped = path.starts[c.def.stretches.findIndex(({ zone }) => zone === 'snapped')] as number;
    const brink: Brink = { over: false, at: new THREE.Vector3(), turn: Math.PI - path.heading(snapped + 166.4) };
    path.point(snapped + 166.4, 0, c.land.ground(snapped + 1) + 9.42, brink.at);
    super(c, {
      country: { ...FOREST, ground: ['ground', 'moss', 'rock'], way: '#4a4434', beside: '#3e4630', path: 0 },
      season: PINES,
      hills: (s, out, side) => (fbm(s * 0.012, side * 9, out * 0.014, 3) - 0.35) * 8 * Math.min(1, out / 30),
      pieces: { ...NATURE, ...BUILT },
      dangers: PERILS,
      covers: HIDEOUTS,
      switches: GRIPS,
      door: storeDoor,
      furnish: winterStore,
      chasers: { marten: kuna(brink) },
      moods: MOODS,
      weather: [['pollen', 1.3]],
      detail: 55,
    });
    this.brink = brink;
    this.moonrise = snapped + 116;
    // The marten is tall enough to hide the way when she is near.
    this.behind = { back: 3.4, up: 2.3 };
    const { land, assets } = c;
    const register = (name: string, object: THREE.Object3D): void => assets.register(name, object);
    this.pines = pineModels(register, this.random);
    this.stems = stemModels(register);
    this.hung = hangings(register, this.random);
    this.watchers = new Watchers(this.random);
    this.flocks = this.birds();
    this.group.add(this.watchers.group, ...this.flocks.map(({ mesh }) => mesh));
    this.forest();
    this.trunks();
    const place: Treetops & TubePlace = {
      land,
      random: this.random,
      watchers: this.watchers,
      start: (zone) => this.zone(zone).from,
      height: (s) => land.ground(s),
      point: (s, x, y) => this.point(s, x, y),
      towards: (s, turn) => this.towards(s, turn),
      still: (root, from, to, shade = false) => this.parts.push({ root, at: (from + to) / 2, shade }),
      lamp: (at, radius, power = 0.9) => this.lamp(at, '#ffb04a', radius, power, 0.6, 1.4),
      put: (model, s, x, scale, o) => this.put(model, s, x, scale, o),
      register,
      trunk: (s, x, y) => this.stem(s, x, y, false),
      shine: (at, color, radius, power, halo) => this.lamp(at, color, radius, power, 0.15, halo),
      show: (mesh, from, to) => {
        mesh.layers.set(NO_MIRROR);
        this.group.add(mesh);
        this.far.push({ mesh, from, to });
      },
    };
    this.floors(place);
    const { from } = this.zone('tube');
    tube(place, from + TUBE.from, from + TUBE.to);
    treetops(place);
    squares(place, (c.round.ways[0]?.stops ?? []).map((stop) => stop.s));
    this.fireflies();
    for (const { kind, s, x, halfS, bottom } of land.solids) if (kind === 'trunk' && bottom < land.country(s) + CLOUDS) this.feet.push({ s, x, r: halfS });
    this.sea = new CloudSea(land, CLOUDS, this.seaAt(0), this.feet, this.weak);
    this.group.add(this.sea.group);
    this.assemble();
    this.finish();
  }

  /** Joins what never moves. */
  private assemble(): void {
    const { land, shadow, quality } = this.c;
    for (let from = 0; from < land.path.length + 60; from += 60) {
      for (const shade of [true, false]) {
        const here = this.parts.filter((each) => each.shade === shade && each.at >= from && each.at < from + 60);
        if (here.length === 0) continue;
        const root = melt(here.map((each) => each.root), this.point(from, 0, land.ground(from), new THREE.Vector3()));
        this.still(root, from, from + 60);
        if (shade && quality.shadows) shadow.add(root);
        else root.traverse((node) => node.layers.set(NO_MIRROR));
      }
    }
  }

  /** The squares, before anything is melted. */
  private floors(place: Treetops): void {
    const { land, def } = this.c;
    const { from: hollow } = this.zone('tube');
    const lantern = (s: number, x: number, y: number): void => {
      this.trees.add(this.hung.post, s, new THREE.Matrix4().makeRotationY(this.towards(s)).setPosition(this.point(s, x, y)));
      this.lamp(this.point(s, x, y - 1), '#ffb04a', 9, 0.85, 0.4, 1.5);
    };
    for (const { look, from, to } of this.decks()) {
      if (look === 'nestdeck') nestfloor(place, from, to);
      // The trunk brings a floor of its own.
      else boards(place, from, look === 'tube' && from < hollow + 5 ? hollow + TUBE.from + 2.5 : to, { wood: WOODS[def.stretches[land.stretch(from + 1)]?.zone ?? ''] ?? WOODS.all, light: lantern, every: 3 });
    }
  }

  /** Geese in the evening sky, and bats when it is dark. */
  private birds(): Flock[] {
    const { land } = this.c;
    const sky = (zone: string, at: number, x: number, high: number): THREE.Vector3 => {
      const s = this.zone(zone).from + at;
      return this.point(s, x, land.ground(s) + high, new THREE.Vector3());
    };
    /** Geese that set out when she is at a place, and cross the sky far ahead of her. */
    const geese = (zone: string, at: number, side: -1 | 1, high: number, count: number): Flock => {
      const { from } = this.zone(zone);
      return new Flock(wedge(sky(zone, at + 160, 0, high), land.path.heading(from + at + 20), side, 14, count, 3.4), from + at, from + at + 150, '#4a3a5c', 0.55);
    };
    return [
      geese('canopy', 58, 1, 40, 13),
      geese('winds', 96, -1, 34, 11),
      geese('tower', 58, 1, 50, 13),
      geese('ropes', 140, -1, 50, 9),
      // Moths circle where warm air rises.
      new Flock([sky('owls', 140, 6.4, 6), sky('owls', 140, 6.4, 13), sky('owls', 140, 6.4, 20)].flatMap((at) => moths(this.random, at, 9)), this.zone('trip').from, this.zone('professor').to, '#fff0d0', -0.2),
      new Flock([sky('owls', 118, 4, 12), sky('owls', 232, -8, 16), sky('professor', 30, 9, 9), sky('inspection', 24, -9, 10), sky('marten', 60, 9, 9), sky('snapped', 40, -9, 9), sky('snapped', 120, 8, 19), sky('gorge', 96, 8, 8), sky('grandmother', 10, 9, 9), sky('grandmother', 26, -8, 10), sky('home', 40, 6, 11)].flatMap((at) => bats(this.random, at, 7)), this.zone('owls').from - 60, this.zone('home').to, '#2c2a48', 0),
    ];
  }

  /** From dusk on they wander between the branches. */
  private fireflies(): void {
    const { random, c } = this;
    const { land } = c;
    const from = this.zone('owls').from;
    for (let s = from; s < land.path.length + 30; s += random.range(1.6, 4) / Math.max(0.4, Math.min(1, c.quality.density))) {
      const at = Math.min(land.path.length, s);
      const x = random.pick([-1, 1]) * land.width(at) * random.range(0.35, 1.7);
      this.glows.push({ position: this.point(s, x, land.ground(at) + random.range(-4, 8), new THREE.Vector3()), size: random.range(0.32, 0.6), color: new THREE.Color(random.pick(['#d8ff7a', '#ffe88a', '#b8ff9a'])), roam: random.range(0.8, 2), blink: 0.95 });
    }
  }

  /** Giant pines on both sides, smaller ones between them, and spruces that look out of the clouds. */
  private forest(): void {
    const { random, c } = this;
    const { land } = c;
    const end = land.path.length;
    const wide = (s: number): number => land.width(Math.min(end, Math.max(0, s)));
    for (const side of [-1, 1]) {
      for (let s = -50; s < end + 60; s += random.range(46, 90)) this.pine(s, side * (wide(s) + random.range(15, 26)), random.range(0.82, 1.1));
      for (let s = -60; s < end + 200; s += random.range(20, 40)) this.pine(s, side * (wide(s) + 34 + 120 * random.next() ** 1.2), random.range(0.7, 1.12));
      for (let s = -40; s < end + 240; s += random.range(3, 7)) {
        const x = side * (wide(s) + 7 + 150 * random.next() ** 1.4);
        const deep = Math.abs(x) > 95;
        this.put(deep ? 'spruce_far' : Math.abs(x) < 34 ? 'spruce_a' : 'spruce_lod', s, x, random.range(0.75, 1.15), { far: deep ? 'spruce_far' : 'spruce_lod', color: random.pick(['#6a6a5c', '#5a5e58', '#7a6a5a']) });
      }
    }
  }

  /** One pine: its bark, and every tuft of needles on it. */
  private pine(s: number, x: number, size: number): void {
    const { random } = this;
    const pine = random.pick(this.pines);
    const p = this.at(s, x, -2, new THREE.Vector3());
    if (Math.abs(x) < 60) this.feet.push({ s, x, r: 3 * size });
    const turn = random.range(0, 6.28);
    const whole = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(UP, turn), new THREE.Vector3(size, size, size));
    this.grow(pine, s, whole);
  }

  private grow(pine: { name: string; far: string; anchors: readonly Anchor[] }, s: number, whole: THREE.Matrix4): void {
    const { random } = this;
    this.trees.add(pine.name, s, whole, { far: pine.far, variant: 'still' });
    const tone = new THREE.Color(random.pick(['#ffffff', '#e8e0c8', '#d8e8d0', '#fff0d0']));
    const q = new THREE.Quaternion();
    const m = new THREE.Matrix4();
    // On weak computers two of three tufts, which are larger instead.
    const tufts = this.weak ? pine.anchors.filter((_, i) => i % 3 < 2).map((each) => ({ ...each, size: each.size * 1.2 })) : pine.anchors;
    for (const { at, way, size } of tufts) {
      // Its own turn around the twig, so that no tuft is like the next one.
      q.setFromUnitVectors(AHEAD, way).multiply(spin.setFromAxisAngle(AHEAD, random.range(-0.5, 0.5)));
      m.compose(at, q, new THREE.Vector3(size, size, size)).premultiply(whole);
      this.trees.add(random.pick(TUFTS), s, m, { far: FAR_TUFT, color: tone });
    }
  }

  /** Every branch on which she lands comes from a trunk beside the way. High above, its boughs reach over the way, and lanterns hang there. */
  private trunks(): void {
    const { c } = this;
    const placed: { s: number; side: number }[] = [];
    for (const { solid } of this.pieces.all) {
      if (!BRANCHES.has(solid.look)) continue;
      const side = sideOf(solid);
      if (placed.some((each) => each.side === side && Math.abs(each.s - solid.s) < 7)) continue;
      placed.push({ s: solid.s, side });
      this.stem(solid.s, side * TRUNKS, solid.top, c.def.stretches[c.land.stretch(solid.s)]?.zone !== 'winds');
    }
  }

  /** One of those trunks. `y`: real height at which its branch is. */
  private stem(s: number, x: number, y: number, hung = true): void {
    const { random } = this;
    const stem = random.pick(this.stems);
    this.feet.push({ s, x, r: 3 });
    const whole = new THREE.Matrix4().makeRotationY(this.towards(s, x < 0 ? Math.PI : 0)).setPosition(this.point(s, x, y));
    this.grow(stem, s, whole);
    if (!hung) return;
    for (const arm of stem.arms) {
      const p = arm.clone().applyMatrix4(whole);
      const at = new THREE.Matrix4().makeRotationY(this.towards(s, random.range(-0.4, 0.4))).setPosition(p);
      if (random.next() < 0.25) {
        this.trees.add(this.hung.cones, s, at);
        continue;
      }
      const what = random.next() < 0.6 ? random.pick(this.hung.lights) : random.pick(this.hung.houses);
      this.trees.add(what.name, s, at);
      this.lamp(p.setY(p.y - what.light), '#ffb04a', 9 * what.glow, 0.8 * what.glow, 0.4, 1.7 * what.glow);
    }
  }

  /** The floors are built by the round itself. */
  protected override deck(): void {}

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { s } = round.body;
    this.watchers.update(dt, s, round.clock);
    for (const flock of this.flocks) flock.update(s, round.clock);
    this.swell(this.moonAt(s), dt * 0.055);
    // While she leaps one looks back: who is still sitting there?
    const at = s - this.zone('gorge').from;
    if (this.brink.over && !this.c.gentle && round.body.mode === 'glide') this.turned = smoothstep(at, 0, 10) * (1 - smoothstep(at, 30, 43));
    for (const { mesh, from, to } of this.far) mesh.visible = to > s - 30 && from < s + 150;
    if (round.way === 0) this.sea.look(this.seaAt(s), 1 - Math.exp(-dt * 0.9));
    this.sea.update(s, FAR);
  }

  /** Colours of the clouds at a place. */
  private seaAt(s: number): SeaLook {
    const { def, land, night } = this.c;
    const zone = def.stretches[land.stretch(Math.min(land.path.length - 1, Math.max(0, s)))]?.zone ?? 'all';
    return (night || DARK.has(zone) ? SEAS.night : SEAS[zone]) ?? SEAS.all;
  }

  /** From the last branch on the moon is large. */
  private moonAt(s: number): number {
    return s < this.moonrise ? STARS.moonSize : 0.19;
  }

  private swell(size: number, most: number): void {
    if (this.moon === size) return;
    this.moon += THREE.MathUtils.clamp(size - this.moon, -most, most);
    this.c.sky.look({ ...STARS, moonSize: this.moon });
  }

  protected override moodAt(s: number): RoundMood {
    return s >= this.moonrise && s < this.zone('gorge').to ? LEAP : super.moodAt(s);
  }

  override cue(name: string): void {
    if (name === 'moon') this.c.sound('moon_out', { gain: 0.8 });
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    if (event.type === 'chase') this.brink.over = event.phase === 'end' && Math.abs(round.body.s - this.zone('gorge').from) < 30;
  }

  override relight(s: number): void {
    super.relight(s);
    this.swell(this.moonAt(s), 1);
    this.sea.look(this.seaAt(s), 1);
  }

  override dispose(): void {
    super.dispose();
    this.sea.dispose();
  }
}

const { smoothstep } = THREE.MathUtils;
const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 0, 1);
const spin = new THREE.Quaternion();
