import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import type { RoundDef } from '../../round/types';
import { glowField } from '../effects';
import { type Climate, dress } from '../surface';
import type { DayLook } from './day';
import { FOREST } from './country';
import { brackets, giantTrunk, lantern, onTrunk, postFront, roundWindow } from './houses';
import { AUTUMN, type Season } from './pieces';
import { GOLDEN, type RoundContext, type RoundMood, RoundScenery } from './scenery';
import { bough, join, mottled, part, tone } from './shapes';
import type { WeatherKind } from './weather';

/**
 * The yard of the post office in the old oak: the place behind the menus of world 2. It is made like the scenery of a round, but nobody
 * walks here: she stands at `HER` and looks back at us. The season follows the journey.
 */

/** Where she stands, and where the front of the post office is, along the way. */
export const HER = 40;
const FRONT = 51.5;
/** The front stands a little to the left, so that one sees the door beside her. */
const ASIDE = -0.9;

/** A short straight way. It has no story and no tasks. */
export const YARD: RoundDef = {
  id: 'oak',
  part: 'woods',
  name: { cs: '', en: '' },
  motto: { cs: '', en: '' },
  music: '',
  ambience: '',
  stretches: [{ zone: 'yard', length: 110, width: 7 }],
  skills: [],
  par: 1,
  swift: 1,
};

export type YardSeason = 'gold' | 'late' | 'snow' | 'eve';

/** The seasons on the way: golden autumn in the forest, November in the town, snow in the mountains, Christmas at the end. */
export const seasonOf = (rounds: number): YardSeason => (rounds < 3 ? 'gold' : rounds < 6 ? 'late' : rounds < 9 ? 'snow' : 'eve');
export const isWhite = (season: YardSeason): boolean => season === 'snow' || season === 'eve';

const FIRE = ['#ee9426', '#e0621e', '#cc3a22', '#f0ae34', '#e67a1c', '#b92c24'] as const;
const GOLD = ['#f0b233', '#eb9f28', '#dd8a1f', '#f4c244'] as const;
const BUSH = ['#e08a2a', '#d96a22', '#e6a636', '#c9502a'] as const;
const DRY = ['#c8a640', '#a89a3c', '#d2b04c', '#8f8c38'] as const;
const NEEDLES = ['#8fa860', '#7f9c5a', '#9ab068'] as const;

const sky = (more: Partial<DayLook>): DayLook => ({ ...(GOLDEN.sky as DayLook), ...more });

const MOODS: Record<YardSeason, RoundMood> = {
  // The sun stands behind her on the right and lights the edges of her fur.
  gold: { ...GOLDEN, sun: [52, 24], ambientTop: '#b4cbf0', ambientBottom: '#b08a62', moonPower: 1.6, exposure: 0.94, grade: { bloom: 0.42, rays: 0.5, saturation: 1.2, contrast: 1.1, vignette: 0.34 } },
  late: {
    ...GOLDEN,
    sun: [58, 13],
    ambientTop: '#a9a6da',
    ambientBottom: '#96685a',
    moon: '#ffb070',
    moonPower: 1.6,
    hazeLow: '#f0a878',
    hazeHigh: '#8a8fd0',
    hazeMoon: '#ff9a50',
    haze: 0.0032,
    mist: 0.02,
    exposure: 0.95,
    sky: sky({ zenith: '#4a63b8', middle: '#c39ac4', horizon: '#ffbe85', sun: '#ffd09a', cloud: '#ffd9b8', shade: '#9a86b8', clouds: 0.5, veil: 0.6, near: '#7d6f7c', far: '#b39cc0' }),
    grade: { bloom: 0.46, rays: 0.5, saturation: 1.18, contrast: 1.1, vignette: 0.36 },
  },
  snow: {
    ...GOLDEN,
    sun: [48, 26],
    ambientTop: '#b8d2ff',
    ambientBottom: '#97a8d6',
    moon: '#ffe6bd',
    moonPower: 1.35,
    hazeLow: '#d3e4fb',
    hazeHigh: '#86b6ee',
    hazeMoon: '#f0dcb0',
    haze: 0.0026,
    mist: 0.014,
    exposure: 0.84,
    sky: sky({ zenith: '#2f7fdc', middle: '#8cc3f6', horizon: '#eaf2ff', sun: '#fff2d2', cloud: '#ffffff', shade: '#b4c8ea', clouds: 0.36, veil: 0.4, near: '#93a9c4', far: '#c4d6ee', hills: 0.13, rocky: 0.4 }),
    grade: { bloom: 0.36, rays: 0.36, saturation: 1.12, contrast: 1.08, vignette: 0.3 },
  },
  // Christmas Eve: the blue hour, and light in all windows.
  eve: {
    ...GOLDEN,
    sun: [40, 30],
    ambientTop: '#5f78d0',
    ambientBottom: '#4a4a8c',
    moon: '#a9c0ff',
    moonPower: 0.85,
    hazeLow: '#5566b4',
    hazeHigh: '#1f2f7c',
    hazeMoon: '#6f86d8',
    haze: 0.0042,
    mist: 0.02,
    exposure: 1.12,
    sky: sky({ zenith: '#131d5e', middle: '#3a4ba6', horizon: '#8f84cc', sun: '#dfe6ff', sunSize: 0.02, cloud: '#7f8ed0', shade: '#2b3880', clouds: 0.32, veil: 0.3, near: '#38457f', far: '#5564a6', hills: 0.12, rocky: 0.2, stars: 1 }),
    grade: { bloom: 0.62, rays: 0.2, saturation: 1.15, contrast: 1.06, vignette: 0.42 },
  },
};

const WEATHER: Record<YardSeason, readonly (readonly [WeatherKind, number])[]> = {
  gold: [['leaves', 0.8], ['pollen', 1]],
  late: [['leaves', 1.5]],
  snow: [['snow', 0.35]],
  eve: [['snow', 0.7]],
};

const winter: Season = { ...AUTUMN, moss: '#7c8a4a' };

/** The things of the post without boards for answers and their pegs, and with snow on them only in winter. */
function plain(what: THREE.Object3D, white: boolean): THREE.Object3D {
  const gone: THREE.Object3D[] = [];
  const parcel = what.name.includes('parcel');
  what.traverse((node) => {
    if (node.name.endsWith('_sign') || (!white && node.name.endsWith('_snow')) || (parcel && node instanceof THREE.Mesh && (node.material as THREE.Material).name === 'wood')) gone.push(node);
  });
  for (const node of gone) node.removeFromParent();
  return what;
}

/** Colours of the little lamps on Christmas Eve. */
const LAMPIONS = ['#ff5a4a', '#ffc53d', '#5fd36a', '#5aa8ff', '#ff8fd0'] as const;

export class PostYard extends RoundScenery {
  /** Where letters are thrown: into the sack beside her, and into the letterbox. */
  readonly sack: THREE.Object3D;
  readonly slot = new THREE.Vector3();
  /** The threshold of the post office, for somebody who stands in the door. */
  readonly threshold = new THREE.Vector3();
  readonly door: THREE.Object3D;

  constructor(
    c: RoundContext,
    readonly season: YardSeason,
  ) {
    // Nobody walks here, so nothing has to dissolve in front of her.
    const climate: Climate = { clear: false, snow: isWhite(season) };
    super(c, {
      country: { ...FOREST, path: 0.5, wind: 0.2 },
      season: isWhite(season) ? winter : AUTUMN,
      hills: (s, out, side) => {
        const bank = 0.35 * smooth(0, 3, out) + 0.7 * smooth(4, 16, out);
        const roll = (fbm(s * 0.012 + 4, side * 9, out * 0.014, 3) + 0.4) * 15 * smooth(14, 90, out);
        return bank + roll + smooth(60, 190, out) * 16;
      },
      moods: { all: MOODS[season] },
      weather: WEATHER[season],
      climate,
    });
    this.forest();
    const office = this.office();
    this.door = office.door;
    this.sack = this.props();
    if (season === 'eve') this.festoon(office.root);
    this.finish();
  }

  /** Height of the ground below her. */
  get ground(): number {
    return this.country.height(HER, 0);
  }

  /** Trees behind the oak and on both sides, but an open view to the hills on the left. */
  private forest(): void {
    const { random } = this;
    const kinds = [
      { model: 'oak_a', far: 'oak_lod', size: [0.75, 1.1], colors: FIRE },
      { model: 'linden_a', far: 'linden_lod', size: [0.8, 1.25], colors: GOLD },
      { model: 'birch_a', far: 'birch_lod', size: [0.8, 1.2], colors: GOLD },
      { model: 'linden_a', far: 'linden_lod', size: [0.7, 1.1], colors: FIRE },
      { model: 'spruce_a', far: 'spruce_lod', size: [0.7, 1.15], tints: NEEDLES },
      { model: 'spruce_b', far: 'spruce_lod', size: [0.7, 1.1], tints: NEEDLES },
    ] as const;
    for (let i = 0; i < 230; i++) {
      const s = random.range(52, 225);
      const x = random.range(-120, 120);
      const deep = s - HER;
      // The oak stands here, and between it and the birches one looks far into the country.
      if (Math.abs(x - ASIDE) < 13 && s < 82) continue;
      if (x < 0 && Math.abs(x + deep * 0.62) < 4 + deep * 0.12 && s < 170) continue;
      if (Math.abs(x) < 9 && s < 60) continue;
      const kind = random.pick(kinds);
      const [small, large] = kind.size;
      const size = random.range(small, large);
      const color = 'colors' in kind ? random.pick(kind.colors) : random.pick(kind.tints);
      this.put(deep > 75 ? kind.far : kind.model, s, x, size, { y: -0.2, far: kind.far, color, ...('colors' in kind ? { variant: 'dry' } : {}) });
    }
    // A few birches that frame the picture, and low plants around the yard.
    for (const [s, x, size] of [[57, -15.5, 1.05], [62, -19, 0.9], [54, 15.5, 1.1], [60, 21, 1]] as const) this.put('birch_a', s, x, size, { y: -0.1, color: random.pick(GOLD), variant: 'dry' });
    for (let i = 0; i < 120; i++) {
      const s = random.range(41, 60);
      const side = random.pick([-1, 1]);
      const x = side * random.range(3.6 + (s - HER) * 0.34, 17);
      if (Math.abs(x - ASIDE) < 7.2 && s > FRONT - 4.4) continue;
      // Snow on a fern would look like splinters.
      const model = random.pick(isWhite(this.season) ? ['grass_a', 'bush_b', 'bush_a'] : ['fern_a', 'grass_a', 'grass_b', 'grass_a', 'bush_a', 'bush_b']);
      const size = random.range(0.4, model.startsWith('bush') ? 0.8 : 0.95);
      this.put(model, s, x, size, { small: true, y: -0.05, variant: 'dry', color: random.pick(model.startsWith('bush') ? BUSH : DRY) });
    }
  }

  /** The oak with the post office in it. */
  private office(): { root: THREE.Object3D; door: THREE.Object3D } {
    const { c, random } = this;
    const oak = new THREE.Group();
    const tall = 28;
    oak.add(giantTrunk({ radius: 7.4, tall, climbed: true, bark: '#a98258', moss: this.look.season.moss, seed: 8 }));
    const { root, lamps, door } = postFront(c.assets);
    plain(root, isWhite(this.season));
    root.position.set(0, 0.1, 8.1);
    door.rotation.y = -0.55;
    oak.add(root);
    for (const [a, y, size] of [[-0.62, 12.2, 1], [0.5, 13.8, 1.15], [-0.1, 18, 0.9], [0.95, 10.2, 0.85], [-1.05, 9, 0.85]] as const) oak.add(onTrunk(roundWindow(size, { box: true }), 7.55, a, y));
    for (const [a, y] of [[-0.95, 6.4], [0.98, 7], [0.2, 16]] as const) oak.add(onTrunk(brackets(4, 1, y), 7.4, a, y));
    oak.position.copy(this.point(FRONT + 8.1, ASIDE, c.land.ground(FRONT)));
    this.still(oak, 0, 200);
    if (c.quality.shadows) c.shadow.add(oak);
    for (const lamp of lamps) this.lamp(lamp.add(root.position).applyMatrix4(oak.matrixWorld), '#ffb04a', this.season === 'eve' ? 15 : 10, this.season === 'eve' ? 0.95 : 0.6, 0.12, 1.1);
    this.threshold.set(0.15, 0.62, 1.15).add(root.position).applyMatrix4(oak.matrixWorld);
    // Its crown, and boughs that reach over the yard.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 6;
      const out = 5 + 15 * ((i * 0.618) % 1);
      this.put(this.leavesOf(random.pick(['oak_a', 'oak_b'])), FRONT + 8 + Math.cos(a) * out, ASIDE + Math.sin(a) * out, random.range(0.8, 1.15), { y: tall - 6 + random.range(-4, 5) - out * 0.25, far: this.leavesOf('oak_lod'), variant: 'dry', color: random.pick(FIRE) });
    }
    const bark = tone('#8a6646');
    const boughs = ([[[-1.6, 9.6, 0], [-5.6, 9.2, 5.4], [-9.6, 7.8, 9.6], [-13, 7.4, 12.6]], [[2, 9.4, 0], [6, 9.4, 5], [9.4, 8.2, 9.4], [12, 8.2, 13]]] as const).map((points, i) =>
      bough(points.map(([x, y, z]) => [x + ASIDE, y, z - FRONT] as const), (t) => 0.8 * (1 - 0.72 * t), (_t, _a, p, out) => mottled(out, bark, p, 0.22, 0.6, i), { sides: 12, rows: 26, seed: i }),
    );
    const wood = part(join(boughs), 'bark', 'still');
    this.still(wood, 0, 200);
    for (const [x, y, z, size] of [[-9.4, 6.9, 9.4, 0.2], [-12.4, 6.7, 12.4, 0.24], [-6.6, 8, 6.4, 0.2], [9, 7.4, 9, 0.2], [11.8, 7.2, 12.8, 0.25], [6.4, 8.4, 5.4, 0.2]] as const) this.put(this.leavesOf('oak_a'), FRONT - z, x + ASIDE, size, { y, variant: 'dry', color: random.pick(FIRE) });
    return { root: oak, door };
  }

  /** Things of the post around her: sacks, parcels, a scale, letters that wait. */
  private props(): THREE.Object3D {
    const { c, random } = this;
    const put = (name: string, s: number, x: number, size: number, turn: number, y = 0): THREE.Object3D => {
      const object = dress(plain(c.assets.clone(name), isWhite(this.season)));
      object.scale.setScalar(size);
      object.rotation.y = turn;
      object.position.copy(this.at(s, x, y));
      if (c.quality.shadows) c.shadow.add(object);
      return object;
    };
    const still = (name: string, s: number, x: number, size: number, turn: number, y = 0): void => this.still(put(name, s, x, size, turn, y), 0, 200);
    const sack = put('mail_sack', HER + 0.75, 1.12, 0.4, -0.35);
    this.group.add(sack);
    still('mail_parcel_a', HER + 1.9, 2.15, 0.36, 0.3);
    still('mail_parcel_c', HER + 1.92, 2.12, 0.27, -0.5, 0.2);
    still('mail_sack', HER + 2.9, 1.5, 0.5, 0.5);
    still('mail_parcel_b', HER + 2.6, -1.5, 0.34, -0.35);
    still('mail_scales', HER + 5.2, 4.7, 0.5, -0.5);
    // A heap of letters that are still to be sorted, and a few that the wind has brought.
    for (let i = 0; i < 26; i++) {
      const near = i < 12;
      const letter = this.model('mail_letter');
      const s = near ? HER + 0.3 + random.range(-0.24, 0.24) : HER + random.range(0.8, 8);
      const x = near ? -0.82 + random.range(-0.28, 0.28) : random.range(-6, 6);
      letter.position.copy(this.at(s, x, 0.035 + (near ? i * 0.012 : 0)));
      letter.rotation.set(-Math.PI / 2 + random.range(-0.16, 0.16), random.range(-0.16, 0.16), random.range(0, 6.28));
      letter.scale.setScalar(0.24);
      this.still(letter, 0, 200);
    }
    this.slot.copy(this.at(FRONT - 2.2, ASIDE - 5, 2.6));
    return sack;
  }

  /** Christmas: strings of coloured lamps over the yard, and a lantern on the steps. */
  private festoon(oak: THREE.Object3D): void {
    const wire: THREE.BufferGeometry[] = [];
    const glows: { position: THREE.Vector3; size: number; color: THREE.Color }[] = [];
    const bulbs = new Map<string, THREE.Matrix4[]>();
    const strings = [[[-10.4, 6.4, 40], [-1, 7.2, FRONT - 0.4]], [[-1, 7.2, FRONT - 0.4], [9.4, 6.6, 40.5]], [[-13, 5.6, 46], [-6.4, 5.4, FRONT + 1]], [[5.4, 5.6, FRONT + 1], [12, 5.6, 46]]] as const;
    for (const [[ax, ay, as], [bx, by, bs]] of strings) {
      const point = (t: number): THREE.Vector3 => new THREE.Vector3(ax + (bx - ax) * t, ay + (by - ay) * t - 1.5 * 4 * t * (1 - t), -(as + (bs - as) * t));
      wire.push(bough([0, 0.2, 0.4, 0.6, 0.8, 1].map((t) => point(t).toArray()), () => 0.018, (_t, _a, _p, out) => out.copy(tone('#2c2a34')), { sides: 4, rows: 22, rough: 0 }));
      const count = Math.round(point(0).distanceTo(point(1)) / 0.95);
      for (let i = 1; i < count; i++) {
        const color = LAMPIONS[i % LAMPIONS.length] as string;
        const p = point(i / count);
        p.y -= 0.12;
        glows.push({ position: p, size: 0.55, color: new THREE.Color(color).multiplyScalar(0.8) });
        const list = bulbs.get(color) ?? [];
        list.push(new THREE.Matrix4().makeScale(0.09, 0.12, 0.09).setPosition(p));
        bulbs.set(color, list);
      }
    }
    this.still(part(join(wire), 'cloth'), 0, 200);
    const shape = new THREE.SphereGeometry(1, 10, 8);
    for (const [color, places] of bulbs) {
      const g = shape.clone();
      const paint = new THREE.Color(color);
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(Array.from({ length: g.getAttribute('position').count }, () => paint.toArray()).flat()), 3));
      const mesh = new THREE.InstancedMesh(g, part(g, 'glow').material as THREE.Material, places.length);
      places.forEach((place, i) => mesh.setMatrixAt(i, place));
      mesh.frustumCulled = false;
      this.group.add(mesh);
    }
    shape.dispose();
    this.group.add(glowField(glows));
    const light = lantern({ size: 1.3 });
    light.position.set(-2.4, 1.3, 11);
    light.applyMatrix4(oak.matrixWorld);
    this.still(light, 0, 200);
    this.lamp(light.position, '#ffb04a', 9, 0.8, 0.15, 0.9);
  }
}
