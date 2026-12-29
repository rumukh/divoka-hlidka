import * as THREE from 'three';

import { offset } from '../../../round/land';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { G } from '../../globals';
import { place } from '../../place';

import type { People } from '../people';
import { AUTUMN, type PieceMaker } from '../pieces';
import { type RoundContext, type RoundMood, RoundScenery } from '../scenery';
import type { CoverMaker, DangerMaker, SwitchMaker } from '../things';
import { bed, bedbench, bellpull, canopy, chest, curtain, drawer, jamb, laundry, pelmet, pillow, pillows, rail, secretdoor, slipper, wardrobe } from './lodge-bedroom';
import { NIGHT_SKY } from '../../sky';
import { SNOWFIELD } from '../winter';
import { winterTrees } from '../winter-trees';
import { longcase } from './lodge-clocks';
import { toytrain } from './lodge-furniture';
import { behind, hall, porch } from './lodge-ground';
import { cake, caketop, candelabra, chairleft, chairright, domed, elk, jelly, loaf, lustre, seat, stag, stool, table } from './lodge-hall';
import { anchor, armoury, clockwork, cogfloor, cogplate, cuckooloft, halberd, knight, pendulum, quintain } from './lodge-clockwork';
import { barrel, cheese, dresser, firewood, garlic, hotplate, kettle, kitchen, lift, ovendoor, pot, potrack, scuttle, sill, spicerack, steamjet, stove } from './lodge-kitchen';
import { attic } from './lodge-attic';
import type { Alive } from './lodge-kit';
import { bookcase, books, boxbook, desk, globe, greenlamp, inkpot, ladder, library, openbook, pouffe, quill, tapestry, tower } from './lodge-library';
import { dash, kennel } from './lodge-dash';
import { drum, key, music, pianolid, record, recordhalf } from './lodge-music';
import { bench, boot, hatbox, matchbox } from './lodge-porch';
import { pursuer, rolledrug, Steed, vasetable } from './lodge-ride';
import { Room } from './lodge-rooms';
import { salon } from './lodge-salon';
import type { LodgeSite } from './lodge-site';
import { cube, gondola, hill, jack, quay, rafter, seachest, signal, station, train } from './lodge-toys';
import { yard } from './lodge-yard';

/** Round 11: the hunting lodge at night, room after room. For a squirrel sofas are hills and shelves are cliffs. */

const PIECES: Readonly<Record<string, PieceMaker>> = {
  ...{ boot, bench, hatbox, matchbox },
  ...{ stool, seat, table, chairleft, chairright, dome: domed, cake, caketop, candelabra, jelly, lustre, elk, stag, longcase, loaf, toytrain },
  ...{ scuttle, ovendoor, stove, pot, firewood, garlic, potrack, kettle, dresser, barrel, spicerack, lift, sill },
  ...{ knight, cogplate, cogfloor, anchor, cuckooloft },
  ...{ books, bookcase, ladder, boxbook, greenlamp, tower, globe, pouffe, desk, openbook, inkpot, quill, tapestry },
  ...{ cube, jack, rafter, hill, train, station, quay, gondola, seachest },
  ...{ laundry, curtain, pelmet, rail, wardrobe, bedbench, bed, pillow, canopy, drawer, chest, jamb, secretdoor },
  ...{ drum, key, pianolid, record, recordhalf },
  ...{ rolledrug, console: vasetable },
};
const DANGERS: Readonly<Record<string, DangerMaker>> = { hotplate, steamjet, cheese, halberd, quintain, pendulum, signal };

const COVERS: Readonly<Record<string, CoverMaker>> = { slipper, pillows };
const SWITCHES: Readonly<Record<string, SwitchMaker>> = { bellpull };

/** Firelight and candles. The light comes from the fireplace and from the chandeliers. */
const WARM: RoundMood = {
  ambientTop: '#9a8478',
  ambientBottom: '#8a684e',
  moon: '#ffc78a',
  moonPower: 0.5,
  hazeLow: '#8a5a34',
  hazeHigh: '#54363a',
  hazeMoon: '#6a4420',
  haze: 0.0018,
  mist: 0,
  mistHeight: -40,
  mistFall: 0.3,
  exposure: 0.95,
  sun: [-52, 52],
  sky: null,
  grade: { bloom: 0.55, rays: 0, saturation: 1.08, contrast: 1.06, vignette: 0.32 },
};

/** Below the roof it is blue and quiet, with lanterns between the toys. */
const ROOF: RoundMood = {
  ...WARM,
  ambientTop: '#66709c',
  ambientBottom: '#54465a',
  moon: '#a9c6ff',
  moonPower: 1.8,
  hazeLow: '#2a3456',
  hazeHigh: '#1c2446',
  hazeMoon: '#3a5080',
  haze: 0.0026,
  exposure: 1.02,
  sun: [84, 40],
};

const MOODS: { all: RoundMood } & Record<string, RoundMood> = {
  all: WARM,
  attic: ROOF,
  loft: { ...ROOF, ambientTop: '#7a7488', ambientBottom: '#6e5450', moonPower: 1.4 },
  /** The moon shines in from the right. */
  armoury: {
    ...WARM,
    ambientTop: '#7682ae',
    ambientBottom: '#6a5c68',
    moon: '#a9c6ff',
    moonPower: 1.7,
    hazeLow: '#26304e',
    hazeHigh: '#1a2240',
    hazeMoon: '#30466e',
    haze: 0.0032,
    exposure: 1.02,
    sun: [74, 33],
  },

  /** All candles are lit: white, gold and the green of the sea. */
  music: { ...WARM, ambientTop: '#9c988c', ambientBottom: '#8c7458', moonPower: 0.55, moon: '#ffd8a4', hazeLow: '#7a6444', hazeHigh: '#3e5050', hazeMoon: '#6a5a34', exposure: 0.98 },
  /** Candles before the mirrors, and the moon on the parquet. */
  salon: { ...WARM, ambientTop: '#7c6a88', ambientBottom: '#76505a', moon: '#a9c6ff', moonPower: 1.25, hazeLow: '#54304a', hazeHigh: '#34264a', hazeMoon: '#4a4470', haze: 0.0022, sun: [84, 34] },
  /** Outside: moonlight on the snow, and all windows of the house. */
  yard: {
    ...WARM,
    ambientTop: '#3c5aa6',
    ambientBottom: '#22305e',
    moon: '#b4c8ff',
    moonPower: 0.95,
    hazeLow: '#28508e',
    hazeHigh: '#101c50',
    hazeMoon: '#5a7cc4',
    haze: 0.0034,
    exposure: 1.02,
    sun: [24, 24],
    night: { ...NIGHT_SKY, aurora: 0.12, clouds: 0.4, stars: 1.1 },
    grade: { bloom: 0.62, rays: 0.25, saturation: 1.12, contrast: 1.06, vignette: 0.38 },
  },
  porch: { ...WARM, ambientTop: '#7e7e90', ambientBottom: '#6e574a', moonPower: 0.5, moon: '#ffc890', hazeLow: '#4a3c3c', hazeHigh: '#2c2e40' },
};

/** What one hears at certain moments: name of the sound, how loud, how fast. */
const SOUNDS: Readonly<Record<string, readonly (readonly [id: string, gain: number, rate?: number, delay?: number])[]>> = {
  doors: [['door_open', 0.8, 0.85]],
  cuckoo: [['clock_strike', 0.7]],
  whistle: [['train_horn', 0.5, 1.7]],
  key: [['unlock', 0.9], ['door_wood', 0.7, 0.6, 0.5]],
  'left kennel': [['dog_happy', 0.9]],
  ride: [['dog_bark_b', 0.8], ['hunter_hey_a', 0.7, 1, 0.9]],
  bumps: [['tip_over', 0.6, 1, 0.8], ['hunter_dizzy', 0.6, 1, 1.4]],
  sack: [['letters_free', 1], ['dog_happy', 0.6, 1.1, 0.5]],
};

/** Skákal pes přes oves, přes zelenou louku: half tones above the key C. */
const SONG = [7, 4, 4, 7, 4, 4, 7, 7, 9, 7, 7, 5] as const;

/** Something that comes down with a noise, the louder the nearer she is. */
const heard = (make: DangerMaker, id: string, sound: RoundContext['sound']): DangerMaker => (d, k) => {
  const look = make(d, k);
  let before = 2;
  return {
    root: look.root,
    update(power, turn, now, dt) {
      const near = 1 - look.root.position.distanceTo(G.uHeroPos.value) / 34;
      if (power === 2 && before < 2 && near > 0) sound(id, { gain: 0.6 * near });
      before = power;
      look.update?.(power, turn, now, dt);
    },
  };
};

export class LodgeScenery extends RoundScenery {
  private readonly rooms: { room: Room; seen: readonly [number, number] }[] = [];
  private readonly movers: { root: THREE.Object3D; from: number; to: number }[] = [];
  private readonly ticks: { from: number; to: number; update: (now: number, dt: number, round: Round) => void }[] = [];
  private readonly moments = new Map<string, ((round: Round) => void)[]>();
  private readonly o = { s: 0, x: 0, y: 0 };
  private guests: People | null = null;
  /** Way position of the door through which she leaves the house. */
  private readonly out: number;

  constructor(c: RoundContext) {
    winterTrees(c.assets);
    const steed = new Steed(c.assets, c.quality.shadows ? 16 : 8);
    const { land } = c;
    const out = land.path.starts[c.def.stretches.findIndex((stretch) => stretch.zone === 'yard')] as number;
    super(c, {
      country: SNOWFIELD,
      season: { ...AUTUMN, dry: false },
      // Flat below the house, and a white country around it.
      hills: (s, away, side) => (s < out - 30 ? 0 : THREE.MathUtils.smoothstep(away, 4, 90) * (7 + 4 * Math.sin(s * 0.03 + side)) + 0.5 * Math.sin(s * 0.17 + away * 0.21) * THREE.MathUtils.smoothstep(away, 1, 8)),
      pieces: PIECES,
      dangers: { ...DANGERS, halberd: heard(halberd, 'armour_clank', c.sound), signal: heard(signal, 'signal', c.sound) },
      covers: COVERS,
      switches: SWITCHES,
      rides: { burt: () => steed },
      chasers: { nimrod: pursuer },
      weather: [['snow', 0.6]],
      moods: MOODS,
      answers: 'town',
    });
    const site = this.site();
    porch(site);
    hall(site);
    behind(site);
    kitchen(site);
    armoury(site);
    clockwork(site);
    library(site);
    attic(site);
    salon(site);
    music(site);
    kennel(site, steed);
    dash(site);
    yard(site, steed);
    this.on('sack', () => void (steed.load.visible = true));
    this.out = out;
    for (const { room } of this.rooms) {
      room.finish();
      room.root.traverse((node) => {
        node.matrixAutoUpdate = false;
      });
      this.group.add(room.root);
      if (c.quality.shadows) c.shadow.add(room.solid);
    }
    // Parts that move inside of a thing.
    for (const { root } of this.pieces.all) for (const node of (root.userData.alive as Alive | undefined)?.loose ?? []) node.matrixAutoUpdate = true;
    this.finish();
  }

  /** What happens at a named moment. */
  private on(name: string, act: (round: Round) => void): void {
    this.moments.set(name, [...(this.moments.get(name) ?? []), act]);
  }

  private site(): LodgeSite {
    const { c } = this;
    const { land, def } = c;
    const { path } = land;
    return {
      random: this.random,

      span: (zone) => {
        const first = def.stretches.findIndex((stretch) => stretch.zone === zone);
        if (first < 0) throw new Error(`No zone ${zone}`);
        let last = first;
        while (def.stretches[last + 1]?.zone === zone) last++;
        const from = path.starts[first] as number;
        return { from, to: path.starts[last + 1] ?? path.length, floor: land.ground(from + 0.5) };
      },
      ground: (s) => land.ground(s),
      point: (s, x, y) => this.point(s, x, y),
      room: (from, to, half, top, { seen, floor = land.ground(from + 1), moonlit = false }) => {
        const room = new Room(land, from, to, floor, half, top, moonlit);
        this.rooms.push({ room, seen });
        return room;
      },
      lamp: (at, color, radius, power, flicker, halo) => this.lamp(at, color, radius, power, flicker, halo),
      shine: (room, mesh, side, x, y, z) => {
        const shape = mesh.geometry as THREE.BufferGeometry;
        if (!shape.getAttribute('normal')) shape.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(shape.getAttribute('position').count * 3), 3));
        room.extra(side, shape.translate(x, y, z), mesh.material as THREE.Material).renderOrder = mesh.renderOrder;
      },
      loose: (root, [s, x, y], from, to) => {
        place(root, path, s, x, y);
        if (c.quality.shadows) c.shadow.add(root);
        this.group.add(root);
        this.movers.push({ root, from, to });
      },
      set: (root, s, x, y) => place(root, path, s, x, y),
      grow: (model, s, x, size, far) => this.put(model, s, x, size, { y: -0.2, ...(far ? { far } : { small: true }) }),
      people: () => this.guests,
      assets: c.assets,
      tick: (from, to, update) => void this.ticks.push({ from, to, update }),
      on: (name, act) => this.on(name, act),
      sound: (id, options) => c.sound(id, options),
    };
  }

  /** Which note of the song comes next. */
  private note = 0;

  /** The piano plays a song about a dog who jumps, one note for each jump. */
  private play(): void {
    if (this.pieces.all.find((piece) => piece.kick === 1)?.solid.look !== 'key') return;
    this.c.sound('piano_key', { rate: 2 ** ((SONG[this.note++ % SONG.length] as number) / 12) });
  }

  override meet(people: People): void {
    this.guests = people;
  }

  override cue(name: string, round: Round): void {
    // The two of them once from in front.
    if (name === 'ride') this.glance = 1;
    for (const [id, gain, rate = 1, delay = 0] of SOUNDS[name] ?? []) this.c.sound(id, { gain, rate, delay });
    for (const act of this.moments.get(name) ?? []) act(round);
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    if (event.type === 'jump' && event.bounce) this.play();
    if (event.type === 'signal') this.cue(event.signal, round);
    else if (event.type === 'stop' && event.phase === 'leave') this.cue(`left ${round.stretch.zone}`, round);
  }

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { s } = round.body;
    for (const { room, seen } of this.rooms) room.root.visible = s >= seen[0] && s <= seen[1];
    const now = round.clock;
    for (const piece of this.pieces.all) {
      const { solid, root } = piece;
      if (!root.visible) continue;
      // Behind walls there is nothing to see.
      root.visible = this.sees(solid.s);
      if (!root.visible) continue;
      (root.userData.alive as Alive | undefined)?.act(G.uTime.value, dt, offset(solid, now, this.o), piece.kick);
    }
    for (const { root, from, to } of this.movers) root.visible = s >= from && s <= to;
    for (const { from, to, update } of this.ticks) if (s >= from && s <= to) update(now, dt, round);
    // The night, the snow and the trees are outside.
    const outside = s > this.out - 14;
    for (const thing of [this.c.sky.mesh, this.country.group, this.trees.group, ...this.weather.map(({ mesh }) => mesh)]) thing.visible = outside;
  }

  /** Is the room at this place of the way drawn at the moment? */
  private sees(at: number): boolean {
    let inside = false;
    for (const { room } of this.rooms) {
      if (at < room.from - 1 || at > room.to + 1) continue;
      if (room.root.visible) return true;
      inside = true;
    }
    return !inside;
  }
}
