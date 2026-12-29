import * as THREE from 'three';

import { fbm } from '../../core/noise';
import type { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import type { Round, Way } from '../../round/round';
import type { Secret, Stretch } from '../../round/types';
import type { Assets, ModelGroup } from '../assets';
import { type Glow, glowField } from '../effects';
import { G, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import type { Post } from '../post';
import { Scatter, transform } from '../scatter';
import { blendMood, type Mood } from '../scenery';
import type { Lamps } from '../surface';
import { brackets, lantern, roundWindow } from './houses';
import { AUTUMN, type PieceMaker, Pieces, type Season } from './pieces';
import { board, bough, clamp, cushion, ease, join, lerp, mottled, part, skin, tone, turned, type Vec } from './shapes';
import { Things } from './things';

/**
 * Secret hollows from the inside: a room along a way of its own, closed all around, with a bright door at its end. The theme decides what it
 * is: the inside of a hollow tree, a burrow under the ground, an attic, a cave of ice, a cellar.
 */

export type Theme = Secret['theme'];

/** Between the way and the wall, and how far the room goes on before its start and behind its end. */
const SIDE = 2.6;
const BEFORE = 11;
const AFTER = 5.5;
/** Points of the wall from one foot to the other. */
const AROUND = 40;

const inside = (over: Partial<Mood>): Mood => ({ ambientTop: '#8a7090', ambientBottom: '#5a3a28', moon: '#ffd8a0', moonPower: 0.32, hazeLow: '#4a2a18', hazeHigh: '#3a2016', hazeMoon: '#000000', haze: 0.009, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.06, ...over });

interface Style {
  /** From the right foot (t = 0) over the top to the left foot (t = 1); `half` = half the width, `high` = height. */
  outline(t: number, half: number, high: number): readonly [x: number, y: number];
  /** How uneven the wall is, in units. */
  rough: number;
  /** Surface and colours of wall and floor. */
  wall: readonly [stuff: string, light: string, dark: string];
  floor: readonly [stuff: string, color: string];
  season: Season;
  mood: Mood;
  /** What shines in through the door at the end, and the lamps. */
  day: string;
  lamp: string;
  needs: { models: readonly ModelGroup[]; tiles: readonly string[] };
  furnish(room: Room): void;
}

/** A vault: `p` 1 = round, smaller = with steeper walls. */
const vault = (p: number) => (t: number, half: number, high: number): readonly [number, number] => {
  const a = t * Math.PI;
  const [cos, sin] = [Math.cos(a), Math.sin(a)];
  return [Math.sign(cos) * Math.abs(cos) ** p * half, Math.abs(sin) ** p * high];
};
/** Two slanting roofs over low walls. */
const gable = (low: number) => (t: number, half: number, high: number): readonly [number, number] => {
  const u = 1 - Math.abs(t * 2 - 1);
  const side = t < 0.5 ? 1 : -1;
  return u < 0.18 ? [side * half, low * (u / 0.18)] : [side * half * (1 - (u - 0.18) / 0.82), lerp(low, high, (u - 0.18) / 0.82)];
};

/** The corners along the walls of a room, to be filled with things. */
export interface Room {
  random: Random;
  /** Length of the way. */
  long: number;
  /** Place of the wall at the floor. */
  wall(s: number): number;
  high: number;
  /** Puts a model there. */
  put(model: string, s: number, x: number, scale: number, o?: { y?: number; turn?: number; tilt?: number }): void;
  /** Adds something made here. `turn` 0 looks back along the way. */
  add(what: THREE.Object3D, s: number, x: number, y: number, turn?: number): void;
  lamp(s: number, x: number, y: number, o?: { color?: string; reach?: number; power?: number; halo?: number }): void;
  /** Light that falls in from a place in the wall to the floor. */
  beam(s: number, x: number, y: number, o?: { color?: string; wide?: number }): void;
  /** Is this part of the room free of answers? */
  quiet(s: number): boolean;
}

// ----------------------------------------------------------------------------------------- furniture

const GLASS = ['#c8582e', '#e0a22e', '#8f3a5a', '#6f8f3a', '#d9c27a'] as const;

/** A board on the wall with jars, books and letters. It looks towards +Z. */
function shelf(random: Random, wood: string, long = 3.4): THREE.Group {
  const g = new THREE.Group();
  const boards: THREE.BufferGeometry[] = [];
  const jars: THREE.BufferGeometry[] = [];
  const lids: THREE.BufferGeometry[] = [];
  const paper: THREE.BufferGeometry[] = [];
  const color = tone(wood);
  for (const y of [0, 1.35]) {
    boards.push(board([0, y, 0.35], [long, 0.14, 0.8], mottled(new THREE.Color(), color, new THREE.Vector3(y * 7, 1, 2), 0.2), { roll: random.range(-0.02, 0.02) }));
    for (const x of [-long * 0.4, long * 0.4]) boards.push(board([x, y - 0.22, 0.25], [0.14, 0.4, 0.5], color, { tilt: 0.35 }));
    for (let x = -long / 2 + 0.35; x < long / 2 - 0.25; x += random.range(0.42, 0.7)) {
      const kind = random.next();
      const z = random.range(0.25, 0.45);
      if (kind < 0.5) {
        const r = random.range(0.15, 0.23);
        const h = random.range(0.36, 0.62);
        const fill = tone(random.pick(GLASS));
        jars.push(turned([x, y + 0.07, z], [[0, r * 0.8], [0.05, r], [h * 0.75, r], [h * 0.9, r * 0.7], [h, r * 0.72]], (i, _a, _p, out) => out.copy(fill).multiplyScalar(i < 1 ? 1.25 : 1), { sides: 12 }));
        lids.push(turned([x, y + 0.07 + h, z], [[-0.02, r * 0.8], [0.07, r * 0.8], [0.09, r * 0.4]], (_i, _a, _p, out) => out.copy(tone(random.next() < 0.5 ? '#c8443a' : '#e8dcc0')), { sides: 12 }));
      } else if (kind < 0.8) {
        const h = random.range(0.42, 0.62);
        paper.push(board([x, y + 0.07 + h / 2, z], [random.range(0.12, 0.2), h, 0.42], tone(random.pick(['#8f3a3a', '#3a5a8f', '#4a7a4a', '#b8862e'])), { roll: random.range(-0.14, 0.14), bevel: 0.02 }));
      } else {
        for (let i = 0; i < 4; i++) paper.push(board([x, y + 0.1 + i * 0.055, z], [0.5, 0.04, 0.34], tone(i % 2 ? '#fff4d8' : '#e8d8b0'), { turn: random.range(-0.25, 0.25), bevel: 0.01 }));
      }
    }
  }
  g.add(part(join(boards), 'wood'));
  if (jars.length > 0) g.add(part(join(jars), 'skin'), part(join(lids), 'cloth'));
  if (paper.length > 0) g.add(part(join(paper), 'cloth'));
  return g;
}

/** Roots that hang from the ceiling. */
function roots(random: Random, color: string): THREE.Mesh {
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const [x, z] = [random.range(-1.4, 1.4), random.range(-1.4, 1.4)];
    const long = random.range(1.2, 3.4);
    all.push(bough([[x, 0.6, z], [x + random.range(-0.4, 0.4), -long * 0.4, z + random.range(-0.3, 0.3)], [x + random.range(-0.9, 0.9), -long, z + random.range(-0.7, 0.7)]], (t) => 0.2 * (1 - t) + 0.015, (_t, _a, p, out) => mottled(out, tone(color), p, 0.25, 1), { sides: 7, rows: 12, seed: i }));
  }
  return part(join(all), 'bark', 'still');
}

/** A nest of hay and cushions. */
function nest(random: Random): THREE.Group {
  const g = new THREE.Group();
  g.add(part(join([cushion(1.5, 1.2, random, tone('#d9b860'), { thick: 0.7 }), cushion(0.9, 0.7, random, tone('#c8443a'), { y: 0.42, thick: 0.4, x: 0.2 }), cushion(0.6, 0.5, random, tone('#3a5a9f'), { y: 0.38, thick: 0.45, x: -0.7, z: 0.2 })]), 'cloth'));
  return g;
}

/** Long cones of ice, up or down. */
function icicles(random: Random, count: number, long: number, up: boolean): THREE.Mesh {
  const all: THREE.BufferGeometry[] = [];
  for (let i = 0; i < count; i++) {
    const h = long * random.range(0.35, 1);
    const r = 0.12 + h * 0.09;
    const at: Vec = [random.range(-1.6, 1.6), up ? -0.2 : 0.4, random.range(-1, 1)];
    const line: [number, number][] = [[0, r], [h * 0.35, r * 0.72], [h * 0.75, r * 0.3], [h, 0.01]];
    all.push(turned(at, up ? line : line.map(([y, w]) => [-y, w] as [number, number]).reverse(), (k, _a, _p, out) => out.copy(tone('#bfe4ff')).lerp(tone('#ffffff'), k / 4), { sides: 9, wobble: 0.3, seed: i }));
  }
  return part(join(all), 'crystal');
}

/** A rib of stones or a beam that follows the outline. */
function rib(outline: Style['outline'], half: number, high: number, thick: number, stuff: 'wood' | 'stone', color: string): THREE.Mesh {
  const points: Vec[] = Array.from({ length: 21 }, (_, i) => {
    const [x, y] = outline(i / 20, half - thick * 0.4, high - thick * 0.4);
    return [x, y, 0];
  });
  return part(bough(points, () => thick, (t, _a, p, out) => mottled(out, tone(color), p, 0.2, 0.8).multiplyScalar(stuff === 'stone' && (t * 24) % 1 < 0.12 ? 0.55 : 1), { sides: 8, rows: stuff === 'stone' ? 100 : 40, rough: stuff === 'stone' ? 0.16 : 0.05 }), stuff);
}

/** A line from wall to wall with letters or flags on it. */
function bunting(random: Random, half: number, high: number, colors: readonly string[]): THREE.Group {
  const g = new THREE.Group();
  const at = (t: number): readonly [number, number] => [lerp(-half, half, t), high - 1.5 * Math.sin(t * Math.PI)];
  g.add(part(bough([0, 0.25, 0.5, 0.75, 1].map((t): Vec => [...at(t), 0]), () => 0.03, (_t, _a, _p, out) => out.copy(tone('#6e5640')), { sides: 5, rows: 18, rough: 0 }), 'cloth'));
  const sheets: THREE.BufferGeometry[] = [];
  for (let t = 0.1; t < 0.92; t += 0.075) {
    const [x, y] = at(t);
    sheets.push(board([x, y - 0.32, 0], [0.62, 0.44, 0.03], tone(random.pick(colors)), { roll: random.range(-0.16, 0.16), turn: random.range(-0.3, 0.3), bevel: 0.01 }));
  }
  g.add(part(join(sheets), 'cloth'));
  return g;
}

/** Along both walls, every `step` units: calls `make` with the side and the place of the wall. */
function along(room: Room, step: number, make: (s: number, side: -1 | 1, i: number) => void): void {
  let i = 0;
  for (let s = 6; s < room.long - 5; s += step * room.random.range(0.75, 1.25)) {
    const side = i % 2 ? 1 : -1;
    make(s, side, i++);
  }
}

const STYLES: Readonly<Record<Theme, Style>> = {
  /** The inside of a hollow tree: honey-coloured wood, round windows, a pantry. */
  hollow: {
    outline: vault(0.78),
    rough: 0.7,
    wall: ['wood', '#d8b48c', '#5e4030'],
    floor: ['litter', '#c8ae8c'],
    season: AUTUMN,
    mood: inside({ ambientTop: '#9a94ac', ambientBottom: '#66503f', moon: '#ffe2b4', moonPower: 0.45, hazeLow: '#5a3c26', hazeHigh: '#443020', haze: 0.0075 }),
    day: '#fff0c0',
    lamp: '#ffc070',
    needs: { models: ['den'], tiles: ['litter'] },
    furnish(room) {
      const { random } = room;
      for (let s = 1; s < room.long; s += random.range(8, 11)) room.add(rib(vault(0.78), room.wall(s) + 0.1, room.high + 0.1, random.range(0.4, 0.75), 'wood', '#a97f58'), s, 0, 0);
      for (let s = 14; s < room.long - 8; s += 19) room.add(bunting(random, room.wall(s) - 0.4, room.high * 0.74, ['#fff4d8', '#f2dcae', '#fff4d8', '#e9b98a']), s, 0, 0);
      along(room, 7.5, (s, side, i) => {
        const x = side * room.wall(s);
        if (i % 3 === 0) {
          const window = roundWindow(1.15, { frame: '#7c5230', light: '#ffe9b0' });
          room.add(window, s, x - side * 0.25, 4.7, -side * (Math.PI / 2));
          room.beam(s, x - side * 0.4, 4.7, { wide: 1.1 });
        } else if (i % 3 === 1) room.add(shelf(random, '#a8703c'), s, x - side * 0.35, 2.1, -side * (Math.PI / 2));
        else {
          room.add(brackets(4, 1.1, i), s, x, 2.6, -side * (Math.PI / 2));
          room.put('den_cushion', s + 1.5, x - side * 1.3, 0.2, { turn: random.range(0, 6) });
        }
        if (!room.quiet(s)) return;
        const thing = random.pick([['den_kettle', 0.13], ['den_bottle', 0.14], ['den_book', 0.28], ['den_cheese', 0.18], ['den_parcel', 0.4, 0.6]] as const);
        room.put(thing[0], s + random.range(-2.5, 2.5), x - side * random.range(1.1, 1.5), thing[1], { y: thing[2] ?? 0, turn: random.range(0, 6) });
      });
      room.add(nest(random), 5, -room.wall(5) + 1.8, 0);
    },
  },
  /** Under the ground: earth, stones, roots, and somebody who is at home here. */
  burrow: {
    outline: vault(0.9),
    rough: 1.1,
    wall: ['ground', '#c4a88a', '#6e5644'],
    floor: ['ground', '#b89a7c'],
    season: { ...AUTUMN, moss: '#7c8a3a' },
    mood: inside({ ambientTop: '#8e8698', ambientBottom: '#66503e', hazeLow: '#46301f', hazeHigh: '#362418', haze: 0.0095, exposure: 1.18 }),
    day: '#ffe9b8',
    lamp: '#ffbc68',
    needs: { models: ['den', 'cave'], tiles: [] },
    furnish(room) {
      const { random } = room;
      along(room, 6.5, (s, side, i) => {
        const x = side * room.wall(s);
        room.add(roots(random, '#8a6240'), s + 2, side * random.range(0.5, 4), room.high - 0.6);
        if (i % 2 === 0) room.add(shelf(random, '#94663a', 2.8), s, x - side * 0.5, 1.9, -side * (Math.PI / 2));
        else room.put(random.pick(['rock_a', 'rock_b', 'rock_c']), s, x - side * 0.5, random.range(0.7, 1.1), { y: -0.1 });
        if (!room.quiet(s)) return;
        room.put(random.pick(['mushroom_b', 'mushroom_c', 'mushroom_a']), s + 3, x - side * 0.9, random.range(0.3, 0.5));
        const thing = random.pick([['den_kettle', 0.12], ['den_cheese', 0.2], ['den_pillow', 0.06], ['den_stool', 0.4]] as const);
        room.put(thing[0], s - 2, x - side * 1.4, thing[1], { turn: random.range(0, 6) });
      });
      room.add(nest(random), 5, room.wall(5) - 1.8, 0);
    },
  },
  /** Under the roof of a house: beams, boards, and what nobody has needed for a long time. */
  attic: {
    outline: gable(2.6),
    rough: 0.06,
    wall: ['wood', '#a47a56', '#5c4032'],
    floor: ['parquet', '#b48a60'],
    season: { ...AUTUMN, wood: '#b08658' },
    mood: inside({ ambientTop: '#6d74a8', ambientBottom: '#6a4a3c', moon: '#9fb8ff', moonPower: 0.4, hazeLow: '#3a2c3c', hazeHigh: '#2e2838', haze: 0.0085 }),
    day: '#a8c4ff',
    lamp: '#ffb45a',
    needs: { models: ['den', 'books', 'hazards'], tiles: ['parquet'] },
    furnish(room) {
      const { random } = room;
      for (let s = 2; s < room.long; s += 7) {
        const half = room.wall(s);
        room.add(rib(gable(2.6), half, room.high, 0.3, 'wood', '#7a5236'), s, 0, 0);
        room.add(part(board([0, 0, 0], [half * 1.05, 0.42, 0.42], tone('#7f5638')), 'wood'), s, 0, room.high * 0.72);
      }
      along(room, 6.5, (s, side, i) => {
        const x = side * room.wall(s);
        if (i % 4 === 1) {
          const window = roundWindow(1.0, { frame: '#6a4a34', light: '#9fc0ff' });
          window.rotation.x = 0.7;
          room.add(window, s, x - side * 2.3, 5, -side * (Math.PI / 2));
          room.beam(s, x - side * 2.4, 5, { color: '#7f9fe8', wide: 1 });
        }
        if (!room.quiet(s)) return;
        const near = x - side * 1.3;
        const what = i % 5;
        if (what === 0) {
          room.put('crate', s, near, 1.2, { y: 1.1, turn: random.range(-0.4, 0.4) });
          room.put('den_pile', s + 2.3, near, 0.14, { turn: random.range(0, 6) });
        } else if (what === 1) room.put('hourglass', s, near, 0.17, { turn: random.range(0, 6) });
        else if (what === 2) room.put('telescope', s, near - side * 0.4, 0.17, { turn: side * 1.2 });
        else if (what === 3) {
          room.put('barrel', s, near, 1.05, { y: 1.05 });
          room.put('candle', s, near, 0.09, { y: 2.1 });
          room.lamp(s, near, 3.2, { reach: 9, halo: 1.4 });
        } else room.put('night_book', s, near - side * 0.3, 0.075, { turn: random.range(0, 6) });
      });
    },
  },
  /** A cave of ice with light in its walls. */
  ice: {
    outline: vault(0.85),
    rough: 1.3,
    wall: ['skin', '#9fd4f5', '#2f6fb8'],
    floor: ['snow', '#c4d8ee'],
    season: { moss: '#dfeeff', leaves: ['#ffffff', '#dcecff'], dry: false, bark: '#8a9cb4', wood: '#a8b4c0', rock: '#a4c8e8' },
    mood: inside({ ambientTop: '#5f8ed0', ambientBottom: '#2f5c9c', moon: '#dff0ff', moonPower: 0.3, hazeLow: '#1f5a9c', hazeHigh: '#184884', haze: 0.0095, exposure: 0.9 }),
    day: '#cfe8ff',
    lamp: '#6fc4e8',
    needs: { models: ['cave'], tiles: ['snow'] },
    furnish(room) {
      const { random } = room;
      along(room, 5, (s, side, i) => {
        const x = side * room.wall(s);
        room.add(icicles(random, 6, 3.4, false), s + 2, side * random.range(1, 5), room.high - 0.8);
        room.add(icicles(random, 4, 2, true), s, x - side * 0.7, 0);
        room.put(random.pick(['crystal_a', 'crystal_b', 'crystal_d']), s + 2.4, x - side * 0.8, random.range(0.5, 0.85), { tilt: random.range(-0.2, 0.2) });
        if (i % 2 === 0) room.lamp(s + 2.4, x - side * 1.4, 1.6, { color: i % 4 ? '#5ff0c0' : '#7f9cff', reach: 10, power: 0.7, halo: 1.6 });
      });
    },
  },
  /** A vault of old stones with barrels and cheeses. */
  cellar: {
    outline: vault(0.7),
    rough: 0.12,
    wall: ['brick', '#c4a894', '#75594e'],
    floor: ['paving', '#a8988c'],
    season: { ...AUTUMN, rock: '#a09488' },
    mood: inside({ ambientTop: '#7f7a92', ambientBottom: '#5e4c42', hazeLow: '#3c2a20', hazeHigh: '#2e1d18', haze: 0.0105, exposure: 1.12 }),
    day: '#ffe6b0',
    lamp: '#ffb866',
    needs: { models: ['den', 'hazards', 'books'], tiles: ['brick', 'paving'] },
    furnish(room) {
      const { random } = room;
      for (let s = 0; s < room.long; s += 8) room.add(rib(vault(0.7), room.wall(s), room.high, 0.5, 'stone', '#b0a090'), s, 0, 0);
      along(room, 6, (s, side, i) => {
        const x = side * (room.wall(s) - 1.2);
        if (i % 3 === 0) room.add(shelf(random, '#80552f'), s, side * (room.wall(s) - 0.3), 2.2, -side * (Math.PI / 2));
        if (!room.quiet(s)) return;
        if (i % 3 !== 0) {
          for (const [ds, y] of [[-1.3, 1.1], [1.3, 1.1], [0, 3]] as const) room.put('barrel', s + ds, x, 1.12, { y, turn: Math.PI / 2, tilt: Math.PI / 2 });
        } else room.put(random.pick(['den_cheese', 'sack']), s + 2, x, 0.24, { turn: random.range(0, 6) });
        room.put('candle', s + 3.3, x + side * 0.3, 0.09);
        room.lamp(s + 3.3, x + side * 0.1, 1.4, { reach: 10, halo: 1.3 });
      });
    },
  },
};

/** Models and surfaces that a hollow of this theme needs. */
export const hollowNeeds = (theme: Theme): Style['needs'] => STYLES[theme].needs;

// ------------------------------------------------------------------------------------------- light

let shine: THREE.ShaderMaterial | null = null;
/** A beam of light from a window: fades towards the floor, dust drifts in it. */
function beamMaterial(): THREE.ShaderMaterial {
  shine ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    vertexShader: /* glsl */ `
      attribute vec3 color; varying vec3 vC, vW, vN; varying float vT;
      void main() { vC = color; vT = uv.y; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec3 vC, vW, vN; varying float vT;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      void main() {
        vec3 V = normalize(cameraPosition - vW);
        float edge = pow(abs(dot(normalize(vN), V)), 1.6);
        float dust = 0.75 + 0.5 * noise3(vW * 1.3 + vec3(uTime * 0.12, -uTime * 0.2, 0.0));
        gl_FragColor = vec4(vC * edge * dust * pow(vT, 1.4) * smoothstep(1.0, 4.0, distance(cameraPosition, vW)), 1.0);
      }`,
  });
  return shine;
}

/** The way out: day behind a round opening. */
function exit(theme: Theme): THREE.Group {
  const { day, wall } = STYLES[theme];
  const g = new THREE.Group();
  const ring: Vec[] = Array.from({ length: 13 }, (_, i) => {
    const a = -0.25 + ((Math.PI + 0.5) * i) / 12;
    return [Math.cos(a) * 2.6, Math.sin(a) * 2.9 + 0.7, 0];
  });
  g.add(part(bough(ring, () => 0.42, (_t, _a, p, out) => mottled(out, tone(wall[2]), p, 0.25, 1), { sides: 9, rows: 40, rough: 0.14 }), theme === 'ice' ? 'crystal' : 'bark', theme === 'ice' ? '' : 'still'));
  const hole = new THREE.Mesh(
    new THREE.CircleGeometry(2.65, 32),
    new THREE.ShaderMaterial({
      uniforms: { ...shared(), uDay: { value: new THREE.Color(day) } },
      vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vP; uniform vec3 uDay; uniform float uTime; uniform sampler2D uNoise;
        void main() {
          float a = atan(vP.x, vP.y + 3.4);
          float rays = texture2D(uNoise, vec2(a * 0.9, uTime * 0.02)).r;
          gl_FragColor = vec4(uDay * (1.15 + 0.7 * smoothstep(0.35, 0.75, rays)) * (1.0 - 0.12 * length(vP)), 1.0);
        }`,
    }),
  );
  hole.scale.y = 1.08;
  hole.position.set(0, 0.8, -0.1);
  g.add(hole);
  return g;
}

// -------------------------------------------------------------------------------------- the hollow

export interface InsideContext {
  assets: Assets;
  way: Way;
  stretches: readonly Stretch[];
  theme: Theme;
  lamps: Lamps;
  post: Post;
  seed: string;
  /** Looks of what she stands on that only this round has. */
  pieces?: Readonly<Record<string, PieceMaker>>;
  /** What only this round puts into its hollow. */
  furnish?: (room: Room) => void;
}

export class Inside {
  readonly group = new THREE.Group();
  readonly theme: Theme;
  /** How far above the floor the camera may be. */
  readonly roof: number;
  readonly pieces: Pieces;
  private readonly things: Things;
  private readonly plants: Scatter;
  private readonly path: FlightPath;
  private readonly glows: Glow[] = [];

  constructor(private readonly c: InsideContext) {
    const { assets, way, theme } = c;
    const { land } = way;
    const style = STYLES[theme];
    this.theme = theme;
    this.path = land.path;
    this.group.visible = false;
    this.plants = new Scatter(assets, 60, 260, 200);
    const random = new Random(`${c.seed}${theme}`);
    const highest = land.solids.reduce((most, solid) => Math.max(most, solid.top - land.ground(solid.s)), 0);
    const high = clamp(highest + 6.5, 10, 24);
    this.roof = high - 2.4;
    this.pieces = new Pieces(land, c.pieces ?? {}, assets, style.season, null, this.plants);
    this.things = new Things(way, assets, style.season, {}, null);
    this.group.add(this.pieces.group, this.things.group, this.plants.group);
    this.shell(style, high, random);
    const room = this.room(style, high, random);
    style.furnish(room);
    c.furnish?.(room);
    for (let s = 6; s < land.path.length; s += 13) {
      const light = lantern({ size: 1.5, light: style.lamp });
      const y = high - 2.6;
      const x = Math.sin(s) * 2;
      this.place(light, s, x, y);
      this.group.add(light);
      const rope = part(bough([[0, 0.3, 0], [0.03, 1.2, 0], [0, 2.8, 0]], () => 0.035, (_t, _a, _p, out) => out.copy(tone('#5a4632')), { sides: 5, rows: 5, rough: 0 }), 'cloth');
      light.add(rope);
      this.lamp(s, x, y - 0.6, style.lamp, 15, 0.9, 2);
    }
    const door = exit(theme);
    this.place(door, land.path.length + 1.5, 0, 0);
    this.group.add(door);
    this.lamp(land.path.length - 1.5, 0, 3, style.day, 17, 1.3, 5);
    if (this.glows.length > 0) this.group.add(glowField(this.glows));
    this.plants.build(undefined, false);
    this.group.updateMatrixWorld(true);
  }

  /** Something stands in the room; `turn` 0 = it looks back along the way. */
  private place(what: THREE.Object3D, s: number, x: number, y: number, turn = 0): void {
    const { land } = this.c.way;
    this.path.point(s, x, land.ground(clamp(s, 0, land.path.length)) + y, what.position);
    what.rotation.y += turn - this.path.heading(clamp(s, 0, this.path.length));
  }

  private lamp(s: number, x: number, y: number, color: string, reach: number, power: number, halo: number): void {
    const at = new THREE.Vector3();
    this.path.point(s, x, this.c.way.land.ground(clamp(s, 0, this.path.length)) + y, at);
    this.c.lamps.add({ position: at, color: new THREE.Color(color).multiplyScalar(power), radius: reach, flicker: 0.12 });
    if (halo > 0) this.glows.push({ position: at.clone(), size: halo, color: new THREE.Color(color).multiplyScalar(0.55) });
  }

  private wall(s: number): number {
    return this.c.way.land.width(clamp(s, 0, this.path.length)) + SIDE;
  }

  private room(_style: Style, high: number, random: Random): Room {
    const { assets, way, stretches } = this.c;
    const { land } = way;
    const { group, plants } = this;
    const v = new THREE.Vector3();
    return {
      random,
      long: this.path.length,
      high,
      wall: (s) => this.wall(s),
      put: (model, s, x, scale, o = {}) => {
        if (!assets.has(model)) return;
        const { y = 0, turn = random.range(0, 6.28), tilt = 0 } = o;
        this.path.point(s, x, land.ground(clamp(s, 0, this.path.length)) + y, v);
        plants.add(model, s, transform(v.x, v.y, v.z, turn - this.path.heading(clamp(s, 0, this.path.length)), scale, tilt, 0));
      },
      add: (what, s, x, y, turn = 0) => {
        this.place(what, s, x, y, turn);
        group.add(what);
      },
      lamp: (s, x, y, o = {}) => this.lamp(s, x, y, o.color ?? STYLES[this.theme].lamp, o.reach ?? 11, o.power ?? 0.8, o.halo ?? 1.4),
      beam: (s, x, y, o = {}) => {
        const { color = '#ffe2b0', wide = 1 } = o;
        const to = -Math.sign(x) * 1.2;
        const long = Math.hypot(x - to, y);
        const cone = new THREE.CylinderGeometry(wide, wide * 1.7, long, 18, 1, true);
        const tint = new THREE.Color(color).multiplyScalar(0.3);
        const count = cone.getAttribute('position').count;
        cone.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: count }, () => [tint.r, tint.g, tint.b]).flat(), 3));
        cone.translate(0, -long / 2, 0).rotateZ(-Math.atan2(to - x, -y) + Math.PI);
        cone.rotateZ(Math.PI);
        const mesh = new THREE.Mesh(cone, beamMaterial());
        mesh.renderOrder = 38;
        this.place(mesh, s, x, y);
        group.add(mesh);
        this.lamp(s, x * 0.35, 1.2, color, 9, 0.5, 0);
      },
      quiet: (s) => !stretches[land.stretch(clamp(s, 0, this.path.length))]?.stop,
    };
  }

  /** Walls, ceiling, floor and the end of the room. */
  private shell(style: Style, high: number, random: Random): void {
    const { path } = this;
    const { land } = this.c.way;
    const seed = random.range(0, 50);
    const long = path.length;
    const [stuff, light, dark] = style.wall;
    const v = new THREE.Vector3();
    const point = (s: number, x: number, y: number, out: THREE.Vector3): void => {
      path.point(s, x, land.ground(clamp(s, 0, long)) + y, out);
    };
    const place = (s: number, t: number, out: THREE.Vector3): void => {
      const half = this.wall(s);
      const [x, y] = style.outline(t, half, high);
      // It closes softly behind her, and ends in a wall in front.
      const k = Math.sqrt(ease(clamp((s + BEFORE) / 6, 0.002, 1)));
      const n = style.rough * (fbm(s * 0.2 + seed, t * 7, seed, 3) + 0.15);
      const r = 1 - n / Math.max(4, Math.hypot(x, y));
      point(s, x * k * r, Math.max(-0.25, y * k * r), out);
    };
    const paint = (t: number, p: THREE.Vector3, out: THREE.Color): void => {
      const deep = Math.sin(t * Math.PI);
      mottled(out, tone(light), p, 0.2, 0.35, seed).lerp(tone(dark), 0.18 + 0.5 * deep ** 3);
      // Dark at the foot of the walls.
      out.multiplyScalar(0.62 + 0.38 * clamp(deep * 5, 0, 1));
    };
    const step = 1.5;
    for (let from = -BEFORE; from < long + AFTER; from += 36) {
      const to = Math.min(long + AFTER, from + 36);
      const rows = Math.max(3, Math.ceil((to - from) / step) + 1);
      const at = (i: number): number => from + ((to - from) * i) / (rows - 1);
      const vaulted = skin(rows, AROUND, (i, k, out) => place(at(i), k / AROUND, out), (_i, k, p, out) => paint(k / AROUND, p, out), true);
      const across = 16;
      const floor = skin(
        rows,
        across,
        (i, k, out) => {
          const s = at(i);
          const x = lerp(-1, 1, k / across) * (this.wall(s) + 0.6);
          const hole = land.hole(clamp(s, 0, long), x);
          const flat = Math.abs(x) < land.width(clamp(s, 0, long));
          point(s, x, hole ? hole.y - land.ground(clamp(s, 0, long)) - 0.4 : flat ? 0 : 0.12 * fbm(s * 0.3, x * 0.3, seed, 2) + 0.25 * ease(clamp((Math.abs(x) - land.width(clamp(s, 0, long))) / SIDE, 0, 1)), out);
        },
        (_i, k, p, out) => {
          mottled(out, tone(style.floor[1]), p, 0.2, 0.5, seed);
          const x = Math.abs(lerp(-1, 1, k / across));
          out.multiplyScalar(1.05 - 0.4 * x ** 4);
        },
        true,
      );
      const walls = part(vaulted, stuff, stuff === 'wood' ? 'still' : '');
      const ground = part(floor, style.floor[0]);
      for (const mesh of [walls, ground]) mesh.userData.span = [from, to];
      this.group.add(walls, ground);
    }
    // The wall at the end, from its outline to its middle.
    const end = long + AFTER - 0.3;
    const closed = skin(
      9,
      AROUND,
      (i, k, out) => {
        const [x, y] = style.outline(k / AROUND, this.wall(end) + 0.4, high + 0.4);
        const r = 1 - i / 8;
        point(end - style.rough * 1.4 * (fbm(x * r * 0.3, y * r * 0.3, seed, 3) + 0.3) * (1 - r) - 2.6 * (1 - r) ** 2, x * r, Math.max(-0.3, y * r), out);
      },
      (i, k, p, out) => {
        paint(k / AROUND, p, out);
        out.multiplyScalar(0.8 + 0.05 * i);
      },
      true,
    );
    this.group.add(part(closed, stuff, stuff === 'wood' ? 'still' : ''));
    if (this.theme === 'hollow' || this.theme === 'burrow') {
      const moss: THREE.BufferGeometry[] = [];
      for (let s = 2; s < long; s += 5) {
        const side = random.pick([-1, 1]);
        const x = side * (land.width(s) + random.range(0.2, 1.6));
        const pad = cushion(random.range(0.7, 1.5), random.range(0.6, 1.2), random, tone(style.season.moss), { thick: 0.18 });
        point(s, x, 0.12, v);
        moss.push(pad.translate(v.x, v.y, v.z));
      }
      this.group.add(part(join(moss), 'moss'));
    }
  }

  /** She comes in: the light of the room at once. */
  enter(): void {
    const { post } = this.c;
    this.group.visible = true;
    blendMood(STYLES[this.theme].mood, 1, post);
    Object.assign(post.settings, { bloom: 0.45, rays: 0, saturation: 1.15, contrast: 1.06, vignette: 0.42 });
    G.uShadowOn.value = 0;
    const heading = this.path.heading(this.path.length * 0.5);
    G.uMoonDir.value.set(Math.sin(heading + 0.6) * 0.7, 0.7, -Math.cos(heading + 0.6) * 0.7).normalize();
  }

  leave(): void {
    this.group.visible = false;
  }

  update(dt: number, round: Round): void {
    const { s } = round.body;
    this.pieces.update(dt, s, round.clock);
    this.things.update(dt, round);
    this.plants.update(s);
  }

  dispose(): void {
    this.plants.dispose();
    this.pieces.dispose();
  }
}
