import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import { type Danger, newInstance, placeDanger } from '../../../round/dangers';
import type { Round } from '../../../round/round';
import type { RoundEvent } from '../../../round/types';
import { Sparks } from '../../effects';
import { G } from '../../globals';
import { NIGHT_SKY } from '../../sky';
import { Folk } from '../folk';
import type { PieceMaker } from '../pieces';
import { Puffs } from '../powder';
import type { RoundContext, RoundMood } from '../scenery';
import { bough, cushion, join, part, tone, type Vec } from '../shapes';
import { footprints, grooves, OwnTracks, type Trace } from '../snow-marks';
import { FROST, SNOWFIELD, WINTER } from '../winter';
import { WINTER_PIECES } from '../winter-pieces';
import { SNOWY_BORDER, winterTrees } from '../winter-trees';
import { zonesOf } from './aurora-country';
import { Halo } from './aurora-things';
import { cord, grain, sign, TAU } from './camp-gear';
import { CampGround, type CampZone } from './camp-ground';
import { Beam, Moon, Sweep } from './camp-light';
import { CAMP_PIECES, mortar } from './camp-pieces';
import { cow, Gate, Stampede } from './camp-ride';
import { CAMP_DANGERS, CAMP_SWITCHES, crane, distantLodge } from './camp-things';
import { within, type Zone } from './snow-country';

/** Round 10: the camp of the hunters on a clear winter night. Tents under snow, fires, lanterns on ropes, and a tower with searchlights. */

const EVENING: RoundMood = {
  ...FROST,
  ambientTop: '#58659f',
  ambientBottom: '#80729a',
  moon: '#c4d4ff',
  moonPower: 0.5,
  hazeLow: '#2c3a78',
  hazeHigh: '#141d52',
  hazeMoon: '#5a74b4',
  haze: 0.0026,
  mist: 0.012,
  mistHeight: -2,
  exposure: 1.04,
  sun: [33, 27],
  sky: null,
  // The moon that one sees is another one, further down.
  night: { ...NIGHT_SKY, zenith: '#070c30', middle: '#16265e', horizon: '#33488e', milky: '#8f9cf0', aurora: 0.06, stars: 1.15, clouds: 0.5, moonSize: 0.0004 },
  grade: { bloom: 0.6, rays: 0.12, saturation: 1.1, contrast: 1.07, vignette: 0.36 },
};
/** Where the fires are, the air itself is warm. */
const FIRELIGHT: RoundMood = { ...EVENING, ambientBottom: '#8a6a6c', hazeLow: '#4a3f70', hazeMoon: '#80749c' };

/** From where the searchlights shine: on the hut of the tower. */
const LAMPS: readonly Vec[] = [[-2.2, 0.7, 0.6], [2.2, 0.7, 0.6], [-1.4, 1.1, -1.4], [1.4, 1.1, -1.4], [0, 1.4, 0]];

export class CampScenery extends CampGround {
  private readonly sparks = new Sparks(700);
  private readonly puffs = new Puffs(300);
  private readonly beams: { danger: Danger; beam: Beam; lamp: THREE.Vector3 }[] = [];
  private readonly siren = new Halo('#ff3c2a', 7, 0.7);
  private readonly moon = new Moon(0.044);
  private readonly sweep: Sweep;
  private readonly tracks = new OwnTracks((s, x, out) => this.at(s, x, 0, out));
  private readonly arms = new THREE.Group();
  private readonly stampede: Stampede;
  private readonly gate = new Gate();
  private readonly gateAt: number;
  /** Stračena behind her fence, before anybody has opened it. */
  private readonly cow: Folk;
  private readonly penAt: { s: number; x: number };
  /** The lodge of Nimrod, far away on a hill. */
  private readonly home: { s: number; x: number; y: number };
  private readonly o = newInstance();
  private readonly spot = new THREE.Vector3();
  private alarm = 0;
  private spark = 0;
  private freed = -1;
  /** The direction in which she runs, but slower: the moon does not jump about. */
  private heading = 0;

  constructor(c: RoundContext) {
    winterTrees(c.assets);
    const zones = zonesOf<CampZone>(c);
    super(c, {
      country: { ...SNOWFIELD, way: '#c6cfe6', path: 0.5, gorge: true, cliff: '#8a7a80' },
      season: WINTER,
      climate: { snow: true },
      answers: 'winter',
      lantern: 0.5,
      hills: (s, out, side) => {
        const { length } = c.land.path;
        const wild = Math.max(within(s, zones.edge, 40), within(s, { from: zones.breakout.from + 90, to: length + 200 }, 30));
        const bank = 0.35 * smooth(0, 3, out) + 0.9 * smooth(5, 18, out) + wild * 0.8 * smooth(1, 8, out);
        const roll = (fbm(s * 0.012, side * 9, out * 0.014, 3) + 0.35) * 15 * smooth(14, 100, out);
        return bank + roll + 24 * smooth(64, 180, out);
      },
      pieces: { ...WINTER_PIECES, ...CAMP_PIECES },
      dangers: CAMP_DANGERS,
      switches: CAMP_SWITCHES,
      rides: { cow },
      moods: { all: EVENING, fire: FIRELIGHT, kitchen: FIRELIGHT },
      weather: [['snow', 0.32]],
    }, zones);
    this.gateAt = zones.breakout.from + 93;
    this.penAt = { s: zones.fire.from + 242, x: 3.4 };
    const height = (s: number, x: number): number => this.country.height(s, x);
    const dangers = c.round.ways[0]?.dangers ?? [];
    this.stampede = new Stampede(c, this.puffs, {
      from: zones.stampede.from,
      to: zones.gate.from - 4,
      gate: zones.gate.from,
      flights: [{ from: zones.stampede.from + 58 }, { from: zones.stampede.from + 123 }, { from: zones.stampede.from + 240 }, { from: this.gateAt - 11, brave: true }],
      fences: dangers.filter((d) => d.look === 'lowfence').map((d) => d.s),
      height,
    });
    this.cow = new Folk(c.assets, 'stracena', 18);
    if (c.quality.shadows) c.shadow.add(this.cow.root);
    this.sweep = new Sweep(this.point(zones.tower.from + 127.4, -1.8, c.land.ground(zones.tower.from) + 27.6));
    this.group.add(this.sparks.mesh, this.puffs.mesh, this.siren.mesh, this.arms, this.stampede.group, this.cow.root, this.moon.mesh, this.sweep.beam.mesh, this.tracks.mesh);
    this.siren.power = 0;
    this.home = { s: c.land.path.length + 96, x: 19, y: 5 };
    // One has to see the lodge from the end of the way.
    const view = (s: number, x: number): boolean => s > c.land.path.length - 30 && Math.abs(x - this.home.x * smooth(-60, 96, s - c.land.path.length)) < 17 && s < this.home.s + 14;
    this.forest(this.wildness(this.gateAt), view);
    for (const [from, to] of [[-40, zones.edge.from + 160], [this.gateAt + 6, c.land.path.length + 40]] as const) this.border(from, to, { models: SNOWY_BORDER, every: 2.8 });
    this.entrance();
    this.street();
    this.kitchen();
    this.lights(dangers);
    this.drying();
    this.yard();
    this.heart();
    this.course();
    this.frontage(zones.edge.from + 186, this.gateAt - 9);
    this.traces();
    this.trodden();
    this.finish();
  }

  /** The wall, the first signs, and the first tents behind it. */
  private entrance(): void {
    const { from } = this.zones.edge;
    this.set(sign('arrow', 1), from + 24, -13.4, 0.3);
    this.set(sign('forbidden', 2), from + 62, 13.6, -0.3);
    this.set(sign('danger', 3), from + 118, -13.8, 0.35);
    this.set(sign('forbidden', 4), from + 166, 9.4, -0.2);
    const { palisade } = CAMP_PIECES as { palisade: PieceMaker };
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) this.extra(palisade, from + 176 + (i + 1) * 1.6, side * (25.5 + i * 24.6), { halfX: 12.4, halfS: 0.75, top: 4.6, turn: side * -0.06 * (i + 1) });
    this.garland([[from + 178, -11.4, 6.2], [from + 194, -14, 5], [from + 212, -13.6, 5], [from + 232, -14.4, 5]]);
    this.garland([[from + 178, 11.4, 6.2], [from + 192, 14, 5], [from + 214, 14.4, 5], [from + 234, 13.8, 5]]);
    this.fire(from + 212, -17, { size: 0.8 });
    this.boxes(from + 190, 16, 1.6, 1.4, 2.4, 0.3);
    this.casks(from + 186, -15.4, 3);
    this.empty(from + 222, 15.6, -0.6);
    const { from: stop, to: end } = this.zones.lookout;
    this.garland([[stop + 2, -14, 5], [stop + 26, -15, 5], [end - 2, -14.4, 5]]);
    this.boxes(stop + 40, -16, 2.4, 1.4, 3.4, 0.2);
    this.casks(stop + 12, 17, 4);
  }

  /** Tents on both sides of the street, and washing everywhere. */
  private street(): void {
    const { tents, hare } = this.zones;
    this.garland([[tents.from + 10, -15, 5.4], [tents.from + 34, -14.6, 5.4], [tents.from + 60, -15, 5.4], [tents.from + 88, -15.6, 5.4]]);
    this.garland([[tents.from + 18, 14.8, 5.4], [tents.from + 44, 15, 5.4], [tents.from + 72, 14.8, 5.4], [tents.from + 100, 15, 5.4], [tents.from + 128, 14.6, 5.4]]);
    this.garland([[tents.from + 180, 14.8, 5.6], [tents.from + 206, 15, 5.4], [tents.from + 236, 14.8, 5.4], [hare.from + 8, 15.4, 5.4]]);
    this.fire(tents.from + 146, -4, { size: 0.9, smoke: 11 });
    this.fire(tents.from + 108, 11.4, { kettle: true, size: 0.8 });
    this.fire(tents.from + 236, -14, { size: 0.8 });
    this.boxes(tents.from + 120, -14.8, 1.4, 2.4, 2.6, 0.1);
    this.boxes(tents.from + 204, 9.8, 1.3, 1.6, 2.2, 0.4);
    this.casks(tents.from + 178, 10.6, 5);
    this.casks(tents.from + 66, -12.4, 3);
    this.empty(tents.from + 190, -9, 0.5);
    this.empty(tents.from + 193.4, -10.2, 0.2);
    this.empty(tents.from + 191.8, -9.6, 0.36, 2.9);
    this.hay(tents.from + 200, 7.4, 0.8);
    this.set(sign('arrow', 6), tents.from + 140, 11.8, -0.4);
    this.set(sign('arrow', 9), tents.from + 141.4, 13.4, 2.4);
    this.wash(tents.from + 150, 9, 13.5, 16);
  }

  /** Where the goulash comes from. */
  private kitchen(): void {
    const { kitchen, hedgehog } = this.zones;
    const { random } = this;
    for (const x of [-7.6, -2.6, 2.6, 7.6]) this.set(mortar(random), kitchen.from + 127, x, 0);
    this.fire(kitchen.from + 141, 0, { size: 1.1, smoke: 13 });
    this.fire(kitchen.from + 170, -5, { kettle: true, size: 1.15, smoke: 14 });
    this.fire(kitchen.from + 202, 5, { kettle: true, size: 1.15, smoke: 14 });
    for (const side of [-1, 1]) this.garland(Array.from({ length: 5 }, (_, i) => [kitchen.from + 8 + i * 26 + side * 4, side * 15.8, 5.4] as const));
    this.garland([[kitchen.from + 216, -8.4, 6], [kitchen.from + 238, -12, 5.4], [kitchen.from + 262, -12.4, 5.2], [hedgehog.from + 6, -14.6, 5.2]]);
    // Potatoes, cabbages, and a table on which everything has been left lying.
    this.boxes(kitchen.from + 150, 11, 1.5, 2.2, 1.7, 0.1);
    this.casks(kitchen.from + 156, -12.6, 5);
    this.casks(kitchen.from + 58, 12.8, 3);
    this.set(this.table(), kitchen.from + 184, -11, 0.4);
    this.set(this.table(), kitchen.from + 246, 11.6, -0.3);
    this.hay(kitchen.from + 267, 6.6, 0.8);
    this.empty(kitchen.from + 271, 9.4, -0.8);
    this.set(sign('danger', 8), kitchen.from + 24, 14.6, -0.4);
  }

  /** The field on which the searchlights wander, and the tower from which they shine. */
  private lights(dangers: readonly Danger[]): void {
    const { tower, crane: stop } = this.zones;
    const top = this.c.land.ground(tower.from) + 26;
    const at = (ds: number, x: number, y: number): THREE.Vector3 => this.point(tower.from + 127.4 + ds, -1.8 + x, top + y, new THREE.Vector3());
    const lamps: THREE.BufferGeometry[] = [];
    const glass: THREE.BufferGeometry[] = [];
    dangers.filter((d) => d.look === 'searchlight').forEach((danger, i) => {
      const [ds, y, x] = LAMPS[i % LAMPS.length] as Vec;
      const lamp = at(ds, x, y);
      const beam = new Beam(2.5);
      this.group.add(beam.mesh);
      this.beams.push({ danger, beam, lamp });
    });
    for (const [ds, y, x] of LAMPS) {
      lamps.push(bough([[x, 0, -ds], [x, y, -ds]], () => 0.08, grain(tone('#474b5c')), { sides: 6, rows: 3 }), bough([[x, y, -ds - 0.5], [x, y, -ds + 0.36]], (t) => 0.26 + 0.16 * t, grain(tone('#5a6078')), { sides: 12, rows: 5, rough: 0 }));
      glass.push(cushion(0.36, 0.36, this.random, tone('#fff2c8'), { y: 0, thick: 0.06, square: 2 }).rotateX(Math.PI / 2).translate(x, y, -ds + 0.4));
    }
    const lights = new THREE.Group();
    lights.add(part(join(lamps), 'metal'), part(join(glass), 'glow'));
    this.keep(this.stand(lights, tower.from + 127.4, -1.8, top), tower.from + 127);
    this.glows.push({ position: at(0, 0, 1.6), size: 7, color: new THREE.Color('#ffdf9a').multiplyScalar(0.55) });
    this.siren.mesh.position.copy(at(0, 0, 2.6));
    for (const y of [7.8, 15.2]) this.lamp(this.point(tower.from + 126, 3, this.c.land.ground(tower.from) + y, new THREE.Vector3()), '#ffa53c', 11, 0.9, 0.1);
    this.lamp(this.point(tower.from + 124, 0, top - 2.4, new THREE.Vector3()), '#ffb45a', 12, 1, 0.1);
    this.fire(tower.from + 140, 1.2, { size: 1.1, smoke: 15 });
    this.fire(tower.from + 176, 3, { kettle: true, size: 1.2, smoke: 16 });
    // An open field, with boxes at its edges and tents behind it.
    for (const [ds, x] of [[24, 13.6], [48, -14.2], [70, 14.4], [92, -14], [116, 13.4], [204, 12.6], [222, -12.4]] as const) this.boxes(tower.from + ds, x, 1.4, 1.4, this.random.range(1.6, 3.4), this.random.range(-0.4, 0.4));
    this.set(sign('forbidden', 11), tower.from + 14, 14.4, -0.4);
    this.set(sign('danger', 12), tower.from + 108, 10.6, -0.3);
    this.garland([[tower.from + 186, -13, 5.4], [tower.from + 210, -14.4, 5.4], [tower.from + 236, -13.6, 5.6], [tower.from + 262, -14.4, 5.4], [stop.from + 4, -14.6, 5.4]]);
    // From this arm the beaver hangs.
    this.set(crane(17.4, 11), tower.from + 248, 9.4, Math.PI / 2 + 0.24);
    this.casks(tower.from + 256, 12, 4);
    this.boxes(stop.from + 34, -17, 2.4, 1.6, 3.4, 0.3);
  }

  /** Nets that dry, boats for the summer, and the pit. */
  private drying(): void {
    const { nets, pool } = this.zones;
    const { netrack, sledge } = CAMP_PIECES as { netrack: PieceMaker; sledge: PieceMaker };
    for (const [ds, x, half, turn, top] of [[20, -20, 5, 1.2, 5], [46, 20, 6, -1.1, 5.6], [72, -20.6, 6, 1.35, 5.2], [100, 19.4, 5, -1, 5], [154, 19, 5, -1.2, 5], [176, -19.4, 6, 1.1, 5.6]] as const) this.extra(netrack, nets.from + ds, x, { halfX: half, halfS: 0.55, top, turn });
    this.set(crane(18, 13.4), nets.from + 131, 15.6, Math.PI / 2);
    this.fire(nets.from + 106, -11.4, { size: 0.9 });
    this.fire(nets.from + 192, 11.6, { kettle: true, size: 0.9 });
    // Sledges from which the barrels come.
    this.extra(sledge, nets.from + 254, -9.6, { halfX: 2.2, halfS: 3.6, top: 1.8, turn: 0.2 });
    this.extra(sledge, nets.from + 253, 10, { halfX: 2.2, halfS: 3.6, top: 1.8, turn: -0.2 });
    for (const x of [-6, 0, 6]) this.casks(nets.from + 251.4, x * 1.02 + (x === 0 ? 2.4 : 0), 1);
    this.garland([[nets.from + 6, 14.8, 5.4], [nets.from + 26, 14.6, 5.4], [nets.from + 50, 14.8, 5.4], [nets.from + 78, 14.6, 5.4], [nets.from + 104, 14.8, 5.4]]);
    this.garland([[nets.from + 158, -14.6, 5.4], [nets.from + 184, -14.8, 5.4], [nets.from + 212, -14.6, 5.4], [nets.from + 240, -14.6, 5.4], [pool.from + 6, -14.8, 5.4]]);
    this.set(sign('danger', 14), nets.from + 108, 9.6, -0.3);
    this.empty(nets.from + 168, -7.4, 0.5);
    this.hay(nets.from + 160, -6.6, 0.7);
    this.boxes(pool.from + 32, 17, 2.2, 1.4, 2.6, -0.3);
  }

  /** Wood for the whole winter, and whatever has been built from it. */
  private yard(): void {
    const { depot, den } = this.zones;
    const { woodpile } = CAMP_PIECES as { woodpile: PieceMaker };
    for (const [ds, x, half, top, turn] of [[14, -15, 2.6, 3, 0.1], [28, 15.4, 2.8, 3.6, -0.1], [46, -16, 2.6, 2.6, 0.2], [82, 15.6, 2.4, 3, -0.2], [170, 15.4, 2.6, 3.4, 0.1]] as const) this.extra(woodpile, depot.from + ds, x, { halfX: half, halfS: 2, top, turn });
    // The arms of the merry-go-round for socks.
    const middle = depot.from + 54;
    const beams: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU;
      beams.push(bough([[0, 0, 0], [Math.sin(a) * 3.4, 0.06, -Math.cos(a) * 3.4], [Math.sin(a) * 6.6, -0.1, -Math.cos(a) * 6.6]], () => 0.16, grain(tone('#74502f')), { sides: 8, rows: 10, rough: 0.06, seed: i }), cord([[0, 3.4, 0], [Math.sin(a) * 3.3, 1.5, -Math.cos(a) * 3.3], [Math.sin(a) * 6.4, 0, -Math.cos(a) * 6.4]], 0.05));
    }
    beams.push(bough([[0, -0.4, 0], [0, 1.6, 0], [0, 3.6, 0]], () => 0.16, grain(tone('#74502f')), { sides: 8, rows: 6 }));
    this.arms.add(part(join(beams), 'wood'));
    this.point(middle, 0, this.c.land.ground(depot.from) + 6.9, this.arms.position);
    this.fire(depot.from + 90, 11.4, { size: 0.9 });
    this.fire(depot.from + 152, 11.8, { size: 0.9 });
    this.fire(depot.from + 226, 12, { kettle: true, size: 1 });
    this.lamp(this.point(middle, 0, this.c.land.ground(depot.from) + 10, new THREE.Vector3()), '#ffa53c', 14, 1, 0.1);
    this.garland([[depot.from + 84, -14.8, 5.4], [depot.from + 108, -14.6, 5.4], [depot.from + 134, -14.8, 5.4], [depot.from + 176, -14.6, 5.4], [depot.from + 206, -14.8, 5.4], [depot.from + 238, -14.6, 5.4]]);
    this.boxes(depot.from + 232, 9.8, 2.2, 1.4, 3, -0.2);
    this.empty(depot.from + 256, 6, -0.6);
    this.empty(depot.from + 258, 9.2, -0.4);
    this.empty(depot.from + 257, 7.6, -0.5, 2.9);
    this.boxes(den.from + 30, -17, 2, 2, 3.4, 0.4);
    this.casks(den.from + 12, 17, 4);
  }

  /** The great fire, and the way out by cannon. */
  private heart(): void {
    const { fire, pen } = this.zones;
    this.fire(fire.from + 74, 0, { kettle: true, size: 1.7, smoke: 16 });
    // Lanterns run together above the fire.
    for (const [ds, x] of [[50, -14.6], [98, -14.4], [52, 15.4], [98, 15]] as const) this.garland([[fire.from + ds, x, 6.4], [fire.from + 74, x * 0.18, 9.8]], false);
    for (const [ds, x] of [[50, -14.6], [98, -14.4], [52, 15.4], [98, 15]] as const) this.mast(fire.from + ds, x, 6.6);
    this.casks(fire.from + 68, -11.6, 3);
    this.boxes(fire.from + 82, 11.6, 1.6, 1.3, 1.6, 0.4);
    this.boxes(fire.from + 88, -13.6, 1.4, 1.4, 1.6, -0.3);
    this.set(this.table(), fire.from + 90, 9.4, 0.8);
    this.casks(fire.from + 134, 10.4, 5);
    this.boxes(fire.from + 146, -9.6, 1.5, 1.5, 1.6, 0.2);
    this.fire(fire.from + 186, 11.6, { size: 0.9 });
    this.garland([[fire.from + 128, -14.6, 5.4], [fire.from + 154, -14.8, 5.4], [fire.from + 182, -14.6, 5.4], [fire.from + 212, -14.8, 5.4], [fire.from + 236, -13.4, 4.6]]);
    this.garland([[fire.from + 200, 14.8, 5.4], [fire.from + 236, 13.4, 4.6], [fire.from + 262, 14.6, 5], [pen.from + 8, 15.4, 5]]);
    // The pen.
    for (const [ds, x, size] of [[245, -7, 1.3], [249, 8, 1.2], [252, -9.6, 1]] as const) this.hay(fire.from + ds, x, size);
    this.boxes(pen.from + 40, -17.4, 2.2, 1.6, 2.6, 0.3);
  }

  /** The course of the stampede: tents close to the way, washing above it, and the gate at its end. */
  private course(): void {
    const { stampede, gate, lodge } = this.zones;
    for (const ds of [30, 92, 136, 194, 232]) this.garland([[stampede.from + ds, -15, 7.6], [stampede.from + ds + 3, 15, 7.6]]);
    for (const ds of [62, 160, 212]) {
      const { washing } = CAMP_PIECES as { washing: PieceMaker };
      const s = stampede.from + ds;
      this.extra(washing, s, 0, { halfX: 0.3, halfS: 14.4, top: 8.4, turn: Math.PI / 2, more: { kind: 'rope', sag: 1.2 } });
      for (const x of [-14.6, 14.6]) this.mast(s, x, 8.6);
    }
    this.fire(stampede.from + 104, 11.6, { kettle: true, size: 0.9 });
    this.fire(stampede.from + 176, -11.8, { size: 0.9 });
    this.group.add(this.stand(this.gate.root, this.gateAt, 0, this.country.height(this.gateAt, 0)));
    const { palisade } = CAMP_PIECES as { palisade: PieceMaker };
    for (const side of [-1, 1]) for (let i = 0; i < 3; i++) this.extra(palisade, this.gateAt, side * (27.6 + i * 24.6), { halfX: 12.3, halfS: 0.75, top: 4.5 });
    for (const x of [-7.4, 7.4]) this.lamp(this.at(this.gateAt - 1, x, 4, new THREE.Vector3()), '#ffb858', 13, 1.1, 0.12, 2);
    for (const [ds, x] of [[2, -13.6], [22, 13.8], [44, -13.6], [62, 13.8]] as const) this.post(gate.from + ds, x, 200 + ds);
    for (const [ds, x] of [[14, -13], [40, 13.2]] as const) this.post(lodge.from + ds, x, 300 + ds);
    // Far away, on the hill, there are lights in the windows of a lodge.
    const far = distantLodge();
    const { s, x, y } = this.home;
    this.keep(this.stand(far, s, x, this.country.height(s, x) + y, -0.3), s);
    this.glows.push({ position: this.at(s - 9, x, y + 7, new THREE.Vector3()), size: 30, color: new THREE.Color('#ffb458').multiplyScalar(0.3) });
  }

  /** Boots, wellingtons, paws and runners: everything leads to the camp, and out of it again. */
  private traces(): void {
    const { zones } = this;
    const ground = (s: number, x: number, out: THREE.Vector3): THREE.Vector3 => this.at(s, x, 0, out);
    const from = ({ from: start }: Zone, line: readonly (readonly [number, number])[]): (readonly [number, number])[] => line.map(([at, x]) => [start + at, x] as const);
    this.group.add(
      footprints([
        { kind: 'boot', line: from(zones.edge, [[0, 3], [18, 1], [40, -2], [64, 2], [92, 0], [122, -2], [150, 1], [172, 5]]), size: 0.55, step: 1.35 },
        { kind: 'boot', line: from(zones.edge, [[0, 5], [22, 4], [46, 0], [74, 4], [104, 3], [136, 0], [172, 7]]), size: 0.44, step: 1.1 },
        { kind: 'paw', line: from(zones.edge, [[2, 1], [20, -4], [36, 3], [56, -2], [80, -5], [110, 4], [140, -3], [170, 4]]) },
      ], ground),
      grooves(from(zones.edge, [[-6, 0], [30, 2], [70, 0], [120, 2], [172, 6]]), 1.1, ground),
      footprints([
        { kind: 'boot', line: from(zones.lodge, [[-40, 7], [-10, 5], [20, 6], [52, 9], [90, 16]]), size: 0.55, step: 1.35 },
      ], ground),
      grooves(from(zones.lodge, [[-60, 9], [-20, 4], [10, 3.4], [40, 5], [80, 12], [120, 24]]), 1.1, ground),
    );
  }

  /** In the camp itself everybody walks about all day long. */
  private trodden(): void {
    const { random } = this;
    const { land } = this.c;
    const ground = (s: number, x: number, out: THREE.Vector3): THREE.Vector3 => this.at(s, x, 0, out);
    const last = this.gateAt - 10;
    const edges = [...land.holes.filter((hole) => hole.from > this.zones.lookout.from && hole.to < last)].sort((a, b) => a.from - b.from);
    let start = this.zones.edge.from + 184;
    for (const end of [...edges.map((hole) => hole.from - 3), last]) {
      for (let from = start; from < end - 24; from += 180) {
        const to = Math.min(from + 190, end);
        const line = (reach: number, middle = 0): Trace['line'] => Array.from({ length: Math.max(3, Math.round((to - from) / 13)) }, (_, i, all = Math.max(3, Math.round((to - from) / 13))) => {
          const s = from + ((to - from) * i) / (all - 1);
          return [s, land.width(s) * (middle + random.range(-reach, reach))] as const;
        });
        this.group.add(footprints([
          { kind: 'boot', line: line(0.42), size: 0.55, step: 1.35 },
          { kind: 'boot', line: line(0.5, 0.1), size: 0.44, step: 1.1 },
          { kind: 'boot', line: line(0.16, 0.86), size: 0.5, step: 1.25 },
          { kind: 'boot', line: line(0.16, -0.86), size: 0.5, step: 1.25 },
          { kind: 'paw', line: line(0.7) },
        ], ground));
        if (random.next() < 0.6) this.group.add(grooves(line(0.12, random.range(-0.4, 0.4)), 1.1, ground));
      }
      start = (edges.find((hole) => hole.from - 3 === end)?.to ?? last) + 3;
    }
  }

  // -------------------------------------------------------------------------------- while it runs

  override update(dt: number, round: Round, camera: THREE.PerspectiveCamera): void {
    super.update(dt, round, camera);
    const { body, clock } = round;
    const { s, x } = body;
    const { land } = this.c;
    this.puffs.update();
    this.tracks.update(s, x, body.mode === 'ground' && !body.on && !round.riding);
    const heading = land.path.heading(Math.min(land.path.length, Math.max(0, s)));
    if (Math.abs(heading - this.heading) > 0.8) this.heading = heading;
    this.heading += (heading - this.heading) * Math.min(1, dt * 1.2);
    this.moon.update(this.heading, 18, 13);
    this.sweep.update(heading, s > this.zones.lookout.from && s < this.zones.tower.from + 150);
    this.stampede.update(dt, s, x, round.riding === 'cow');
    if (this.stampede.thud) {
      this.stampede.thud = false;
      this.shaking = Math.max(this.shaking, 0.3);
    }
    this.gate.root.visible = Math.abs(s - this.gateAt) < 300;
    if (this.gate.root.visible) this.gate.update(dt);
    if (round.riding === 'cow' && s > this.gateAt - 3 && s < this.gateAt + 6 && this.gate.crash()) this.smash(s);
    // The searchlights.
    for (const { danger, beam, lamp } of this.beams) {
      const near = Math.abs(danger.s - s) < 190;
      beam.power = near ? 1 : 0;
      if (!near) continue;
      placeDanger(danger, 0, clock, land, this.o);
      beam.aim(lamp, this.point(this.o.s, this.o.x, land.ground(this.o.s) + 0.1, this.spot));
    }
    this.alarm = Math.max(0, this.alarm - dt * 0.3);
    this.siren.power = this.alarm > 0 ? 1.6 * Math.max(0, Math.sin(G.uTime.value * 9)) * Math.min(1, this.alarm * 2) : 0;
    this.arms.rotation.y = this.towards(this.zones.depot.from + 54) - (clock / 12) * TAU;
    this.wait(dt, s, round);
    this.glow(dt, s);
  }

  /** The cow in her pen, until the gate is open and she walks out. */
  private wait(dt: number, s: number, round: Round): void {
    const { root } = this.cow;
    const { penAt } = this;
    const lock = round.ways[0]?.switches.find((each) => each.signal === 'free-stracena');
    this.freed = lock && lock.rung >= 0 ? round.clock - lock.rung : -1;
    root.visible = round.way === 0 && this.freed < 2.6 && Math.abs(penAt.s - s) < 190;
    if (!root.visible) return;
    const gone = Math.max(0, this.freed - 0.5) * 7;
    this.stand(root, penAt.s + gone, penAt.x + gone * 0.1, this.country.height(penAt.s + gone, penAt.x) + 0.24 * Math.abs(Math.sin(gone * 1.3)), gone > 0 ? Math.PI * Math.min(1, gone / 3) : -0.35);
    root.updateMatrixWorld(true);
    this.cow.update(dt, { mood: this.freed >= 0 ? 'happy' : 'curious', t: Math.max(0, this.freed) });
  }

  /** Sparks fly from the fires that are near. */
  private glow(dt: number, s: number): void {
    this.spark -= dt;
    const near = this.blaze(s);
    if (this.spark > 0) return;
    this.spark = 0.14;
    const fire = near[Math.floor(Math.random() * near.length)];
    if (fire) this.sparks.burst({ position: fire.at, count: 2, colors: ['#ffb24a', '#ff7a2a', '#ffd98a'], spread: 1.1, size: 0.14, life: 2.4, radius: 0.7, power: 1.5, gravity: -0.5, velocity: this.spot.set(0, 2.6, 0) }, G.uTime.value);
  }

  /** Through the gate, which nobody has opened. */
  private smash(s: number): void {
    const { puffs, spot, sparks, c } = this;
    this.point(this.gateAt, 0, this.country.height(s, 0) + 1.8, spot);
    puffs.burst({ position: spot, count: 60, size: 1.5, radius: 2.4, spread: 9, up: 6, life: 1.6, gravity: 6 });
    sparks.burst({ position: spot, count: 40, colors: ['#ffe27a', '#fff4d8', '#ffb347'], spread: 11, size: 0.5, life: 1, shape: 1, radius: 1.6 }, G.uTime.value);
    this.shaking = 1;
    c.sound('gate_crash', { gain: 1 });
  }

  override cue(name: string): void {
    if (name === 'free') {
      this.stampede.start();
      this.glance = 1;
      this.c.sound('stampede', { gain: 0.9 });
    }
  }

  override event(event: RoundEvent, round: Round): void {
    super.event(event, round);
    const { c, puffs, spot } = this;
    const { s, x, y } = round.body;
    switch (event.type) {
      case 'bump':
        if (event.look === 'searchlight') {
          this.alarm = 1;
          c.sound('siren', { gain: 0.8 });
        } else if (event.look === 'dumpling') c.sound('splat', { gain: 0.8 });
        break;
      case 'jump': {
        if (!event.bounce) break;
        const piece = this.pieces.all.find(({ kick }) => kick === 1);
        const look = piece?.solid.look;
        if (look === 'cannon') {
          puffs.burst({ position: this.point(s, x, y + 0.6, spot), count: 46, size: 1.3, radius: 1.4, spread: 6, up: 9, life: 1.8, gravity: 3, color: '#e4dce8' });
          this.shaking = Math.max(this.shaking, 0.7);
          c.sound('cannon', { gain: 1 });
        } else if (look === 'tent') {
          puffs.burst({ position: this.point(s, x, y + 0.2, spot), count: 22, size: 0.6, radius: 2, spread: 5, up: 3.4, life: 1, gravity: 7 });
          c.sound('tent_bounce', { gain: 0.8 });
        }
        break;
      }
      case 'land':
        if (event.speed > 14) puffs.burst({ position: this.point(s, x, y, spot), count: 12, size: 0.6, radius: 0.7, spread: 4, up: 2.4, life: 0.9, gravity: 5, color: '#cfd6ff' });
        break;
      default:
        break;
    }
  }

  override dispose(): void {
    super.dispose();
    this.stampede.dispose();
    this.cow.dispose();
    this.tracks.dispose();
    this.puffs.dispose();
  }
}
