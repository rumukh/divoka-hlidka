import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import type { FoePose } from '../foes-kit';
import { Pytlik } from '../pytlik';
import { tone } from '../shapes';
import { blind, PLUM, ROSE } from './lodge-bedroom';
import { armchair, lampTable, masonry, onShelf, sideboard } from './lodge-furniture';
import { type Bench, BLUE, box, BRASS, CREAM, curved, damask, DARK, each, GREEN, hanging, IRON, made, mix, moonbeam, nightPane, nth, OAK, picture, RED, ring, runner, STONES, tartan, TAU } from './lodge-kit';
import { banner, polished, portrait, type Room, type WallLook } from './lodge-rooms';
import type { LodgeSite } from './lodge-site';

/** Nimrod's own rooms with their mirrors, his bed, Pytlík's dressing room, and the secret passage behind the portrait. */

const { smoothstep } = THREE.MathUtils;
/** So long is the hole in the ceiling through which she comes down. */
const DROP = 34;

/** A mirror in a golden frame, on a wall. */
function mirror(bench: Bench, x: number, low: number, wide: number, tall: number): void {
  picture(bench, `skin|${blind()}`, x - wide / 2, x + wide / 2, low, low + tall, 0.24);
  const gold = bench('gold');
  const [w, h] = [wide / 2 + 0.24, tall / 2 + 0.24];
  const y = low + tall / 2;
  for (const s of [-1, 1]) {
    box(gold, x + s * w, y - h, y + h, 0.3, 0.6, 0.5, BRASS[0] as Tone, 0.16);
    box(gold, x, y + s * h - 0.3, y + s * h + 0.3, 0.3, w * 2, 0.5, BRASS[1] as Tone, 0.16);
    // Leaves that roll up at the corners.
    for (const t of [-1, 1]) gold.tube(each(12).map((i): Point => {
      const a = (i / 11) * TAU * 0.9;
      const r = 0.75 * (1 - i / 15);
      return [x + s * (w + 0.1 - 0.5 + Math.cos(a) * r), y + t * (h + 0.1 - 0.4 + Math.sin(a) * r), 0.6];
    }), (t2) => 0.17 * (1 - 0.6 * t2), 6, BRASS[3] as Tone);
  }
  gold.lathe([x, y + h, 0.5], [0, 1, 0], [[0, 0.3], [0.3, 0.6], [0.8, 0.5], [1.2, 0.2], [1.5, 0.001]], 9, BRASS[1] as Tone, (t, a) => 1 + 0.14 * Math.sin(a * 5 + t * 12));
}

/** Two candles on an arm of brass, on a wall. */
export function sconce(site: LodgeSite, room: Room, side: 'left' | 'right' | 'end', x: number, y: number, radius = 0, color = '#ffb468'): void {
  const spot = room.place(side, [x, y, 0]);
  const gold = spot.bench('gold');
  gold.lathe([0, 0, 0.1], [0, 0, 1], [[0, 0.5], [0.1, 0.46], [0.2, 0.2], [0.3, 0.001]], 10, BRASS[0] as Tone);
  for (const k of [-1, 1]) {
    gold.tube([[0, 0, 0.3], [k * 0.5, -0.4, 0.7], [k * 0.75, 0.2, 0.9]], 0.07, 5, BRASS[1] as Tone);
    gold.lathe([k * 0.75, 0.2, 0.9], [0, 1, 0], [[0, 0.2], [0.08, 0.24]], 8, BRASS[1] as Tone);
    spot.bench('cap|matt').lathe([k * 0.75, 0.25, 0.9], [0, 1, 0], [[0, 0.12], [0.7, 0.1], [0.68, 0.001]], 8, CREAM[1] as Tone);
    spot.burn([[k * 0.75, 0.95, 0.9, 0.6]]);
  }
  if (radius > 0) site.lamp(spot.at(0, 1, 2), color, radius, 0.85, 0.1, 3);
}

/** A bust of the master of the house on a column. */
function bust(bench: Bench, x: number, z: number, tall: number): void {
  const m = bench('plaster');
  m.lathe([x, 0, z], [0, 1, 0], curved([[0, 1.1], [0.4, 1.1], [0.6, 0.8], [1.1, 0.7], [tall - 0.9, 0.62], [tall - 0.5, 0.8], [tall - 0.3, 1.05], [tall, 1.05]]), 18, STONES[3] as Tone, (t, a) => 1 - (t > 0.25 && t < 0.75 ? 0.05 * Math.abs(Math.sin(a * 6)) : 0));
  m.lathe([x, tall, z], [0, 1, 0], curved([[0, 0.8], [0.3, 0.7], [0.6, 0.4], [1, 0.6], [1.5, 1.05], [1.9, 0.6], [2.2, 0.42], [2.6, 0.58], [3.1, 0.56], [3.5, 0.001]]), 16, CREAM[1] as Tone);
  for (const t of [-1, 1]) m.tube([[x, tall + 2.6, z + 0.55], [x + t * 0.6, tall + 2.46, z + 0.56], [x + t * 0.95, tall + 2.84, z + 0.46]], (k) => 0.13 - 0.07 * k, 6, CREAM[1] as Tone);
}

/** A stove of green tiles, as they stand in every castle. */
function tileStove(bench: Bench, tall: number): void {
  const glaze = bench('skin');
  const iron = bench('metal');
  const [light, deep] = [tone('#3f8a5c'), tone('#2a6444')];
  for (const x of [-1.6, 1.6]) for (const z of [-1.2, 1.2]) iron.lathe([x, 0, z], [0, 1, 0], curved([[0, 0.3], [0.2, 0.36], [0.5, 0.16], [1, 0.3]]), 9, IRON[1] as Tone);
  const [row, columns] = [1.5, 3];
  const rows = Math.round((tall - 2.4) / row);
  const wide = (j: number): number => (j < rows * 0.55 ? 2.3 : 1.8);
  for (const j of each(rows)) {
    const [low, high, half] = [1 + j * row, 1 + (j + 1) * row, wide(j)];
    box(glaze, 0, low, high, 0, half * 1.6, half * 1.6, deep, 0.02);
    for (const i of each(columns)) {
      const w = (half * 2) / columns;
      const x = -half + (i + 0.5) * w;
      const [a, b] = (i + j) % 2 ? [light, deep] : [deep, light];
      box(glaze, x, low, high - 0.03, half - 0.2, w - 0.03, 0.4, a, 0.1);
      glaze.lathe([x, (low + high) / 2, half - 0.02], [0, 0, 1], [[0, 0.5], [0.1, 0.42], [0.04, 0.2], [0.14, 0.001]], 8, b);
      for (const s of [-1, 1]) box(glaze, s * (half - 0.2), low, high - 0.03, x, 0.4, w - 0.03, b, 0.1);
    }
  }
  for (const [y, half] of [[1, 2.5], [1 + Math.ceil(rows * 0.55) * row, 2.5], [1 + rows * row, 2.1]] as const) box(glaze, 0, y - 0.2, y + 0.3, 0, half * 2, half * 2, light, 0.16);
  glaze.crystal([0, 1.2 + rows * row, 0], [0, 1, 0], 1.4, 0.5, 8, light, light);
  box(iron, 0, 1.6, 3.2, 2.2, 1.7, 0.2, IRON[1] as Tone, 0.06);
  box(bench('glow'), 0, 1.9, 2.9, 2.28, 1.2, 0.12, tone('#d8621c'), 0.03);
  for (const i of each(4)) box(iron, -0.45 + i * 0.3, 1.85, 2.95, 2.36, 0.09, 0.08, IRON[0] as Tone, 0.02);
}

export function salon(site: LodgeSite): void {
  const zone = site.span('salon');
  const from = zone.from + 11.6;
  const room = site.room(from, zone.to, 17, 18.6, { seen: [zone.from - 16, zone.to + 6], floor: site.span('closet').floor, moonlit: true });
  const { long } = room;
  const at = (rel: number): number => zone.from + rel;
  const z = (rel: number): number => -(rel - 11.6);
  const look: WallLook = { wood: DARK, panel: 4.2, paper: `plaster|${damask('#8a4a68')}`, bay: 15 };
  const night: WallLook = { wood: DARK, panel: 4.2, paper: `plaster|${damask('#4a4a86')}`, bay: 15 };
  const middle = 142 - 11.6;
  room.floorboards(polished('parquet', 0.46), tone('#8a5a44'));
  room.carpet(`cloth|${runner('#6a2450', 10)}`, 10, 24, middle - 2);
  room.carpet(`cloth|${tartan('rug', '#2c3a6a', '#6a2450', '#e8c060', 7)}`, 25, middle + 5, middle + 60);
  const panes = [40, 74, 108].map((rel) => ({ at: at(rel), wide: 7, low: 3.4, high: 14.6 }));
  const more = [166, 196, 232].map((rel) => ({ at: at(rel), wide: 7, low: 3.4, high: 14.6 }));
  room.wall('left', look, [], { to: middle });
  room.wall('left', night, [], { from: middle });
  room.wall('right', look, panes, { to: middle });
  room.wall('right', night, more, { from: middle });
  room.wall('back', look);
  room.wall('end', night, [{ at: 0, wide: 12.6, low: 0, high: 11.4 }]);
  room.doorway('end', 0, 12.6, 11.4, DARK);
  room.ceiling(DARK, 14, true, DROP);
  const outside = nightPane(-18, site.point(at(150), 80, room.floor + 44), 6);
  for (const pane of panes) room.window('right', { ...pane, curtain: [PLUM[1], PLUM[0]] as Tone[], panes: [3, 5] }, DARK, outside);
  for (const pane of more) room.window('right', { ...pane, curtain: [BLUE[1], BLUE[0]] as Tone[], panes: [3, 5] }, DARK, outside);
  for (const pane of [...panes, ...more]) site.shine(room, moonbeam(6, 3.4, 14.6, new THREE.Vector3(-0.1, -0.62, 0.78), 0.55), 'right', room.along('right', pane.at), 0, 0.4);
  // The end of the shaft, high up.
  const shaft = room.place();
  const wood = shaft.bench('wood');
  for (const s of [-1, 1]) wood.quad(s < 0 ? [[-9.5, 18, 0], [-9.5, 18, -DROP], [-9.5, 20.1, -DROP], [-9.5, 20.1, 0]] : [[9.5, 18, -DROP], [9.5, 18, 0], [9.5, 20.1, 0], [9.5, 20.1, -DROP]], OAK[2] as Tone, 0.7);
  wood.quad([[-17, 18, -DROP], [17, 18, -DROP], [17, 20.1, -DROP], [-17, 20.1, -DROP]], OAK[0] as Tone, 0.7);
  for (const s of [-1, 1]) wood.quad([[Math.min(s * 9.5, s * 17), 18.5, -DROP], [Math.max(s * 9.5, s * 17), 18.5, -DROP], [Math.max(s * 9.5, s * 17), 18.5, 0], [Math.min(s * 9.5, s * 17), 18.5, 0]], DARK[2] as Tone, 0.7);

  // A curtain between the two halves, drawn to both sides.
  const arch = room.place(undefined, [0, 0, -middle]);
  for (const s of [-1, 1]) {
    hanging(arch.bench('cloth'), Math.min(s * 11, s * 17), Math.max(s * 11, s * 17), 0.1, 17.4, 0.6, PLUM[1] as Tone, { folds: 7, gather: 0.5, tied: 0.6, towards: s < 0 ? 'left' : 'right', deep: 0.4 });
    arch.bench('gold').tube(each(7).map((i): Point => [s * (12.6 + i * 0.75), 7 - 0.5 * Math.sin((i / 6) * Math.PI), 1.3]), 0.14, 6, BRASS[1] as Tone);
  }
  hanging(arch.bench('cloth'), -17, 17, 14.6, 18.4, 1, PLUM[0] as Tone, { folds: 26, deep: 0.3 });
  for (const i of each(5)) arch.bench('cloth').tube(each(9).map((k): Point => [mix(-17, 17, (i + k / 8) / 5), 15.6 - 1.8 * Math.sin((k / 8) * Math.PI), 1.5]), 0.24, 7, BRASS[1] as Tone);
  arch.bench('gold').tube([[-17, 18, 0.8], [0, 18, 0.8], [17, 18, 0.8]], 0.2, 8, BRASS[0] as Tone);

  // Mirrors, busts and portraits: he is everywhere.
  const wall = (side: 'left' | 'right', rel: number, y = 0, out = 0) => room.place(side, [room.along(side, at(rel)), y, out]);
  for (const [side, rel, wide, tall] of [['left', 48, 5, 9.4], ['left', 84, 6.4, 10.6], ['left', 118, 5, 9.4], ['right', 91, 5.4, 9.6], ['left', 206, 5, 9.4]] as const) mirror(wall(side, rel).bench, 0, 3.2, wide, tall);
  for (const [rel, kind, wide] of [[36, 1, 3.4], [66, 0, 4.4], [101, 0, 4.4], [132, 5, 3.6], [152, 0, 5], [188, 2, 3.6], [224, 4, 3.8]] as const) portrait(wall('left', rel).bench, 0, 10.6, wide, kind, 0.02 * Math.sin(rel));
  for (const [side, rel] of [['left', 75], ['left', 93], ['right', 57], ['right', 124], ['left', 216], ['right', 214]] as const) bust(wall(side, rel, 0, 2).bench, 0, 0, 4.6);
  for (const [side, rel] of [['left', 57], ['left', 110], ['right', 24], ['right', 125], ['left', 142], ['left', 196], ['right', 181], ['right', 248], ['left', 240]] as const) sconce(site, room, side, room.along(side, at(rel)), 8.4, 26, '#ffb070');
  // His dressing table, with three mirrors at once.
  const table = wall('left', 128, 0, 0);
  sideboard(table.bench, 0, 1.8, 8, 3.6, 3);
  for (const s of [-1, 0, 1]) {
    const wing = made((bench) => mirror(bench, 0, 0, 2.2, 3.6));
    wing.position.set(s * 2.7, 4, s === 0 ? 0.6 : 1.1);
    wing.rotation.y = -s * 0.5;
    table.add(wing);
  }
  table.burn(onShelf(table.bench, -3.6, 3.6, 3.6, 2.6, ['candle', 'jar', 'jar', 'candle']));
  // The stove, and Pytlík on his sack beside it.
  const warm = room.place('left', [room.along('left', at(62)), 0, 2.4]);
  tileStove(warm.bench, 11);
  site.lamp(warm.at(0, 2.6, 5), '#ff8a3c', 30, 1.3, 0.24, 5);
  sleeper(site, [at(68.6), -12.4, room.floor], at(20), at(120));
  for (const [rel, side, turn, cloth] of [[29, 'left', 0.5, PLUM[1]], [138, 'right', -0.4, ROSE[0]], [150, 'right', 0.3, BLUE[1]], [236, 'left', -0.5, BLUE[1]]] as const) {
    const chair = room.place(side, [room.along(side, at(rel)), 0, 2.6], turn);
    armchair(chair.bench, chair.add, 'cloth', cloth as Tone, 0.94);
  }
  for (const [rel, side] of [[35, 'left'], [157, 'left'], [198, 'left'], [205, 'right'], [242, 'right']] as const) {
    const [x, y, z1] = lampTable(room.place(side, [room.along(side, at(rel)), 0, 2.4]).bench, 0, 0, 3.4, new THREE.Color('#ffb890'), 1.3);
    site.lamp(room.place(side, [room.along(side, at(rel)), 0, 2.4]).at(x, y, z1 + 1), '#ffae78', 28, 1, 0.04, 4);
  }
  for (const [rel, y, r, k] of [[54, 11, 40, 0.8], [96, 11, 40, 0.8], [128, 11, 36, 0.7], [170, 9, 40, 0.9], [214, 11, 42, 0.9], [244, 10, 34, 0.8]] as const) site.lamp(room.place(undefined, [0, y, z(rel)]).at(0, 0, 0), '#ffb07c', r, k, 0.05);
  // Banners above the bed, and a clock that he has set to a time that suits him.
  for (const s of [-1, 1]) banner(room.place('end', [s * 11.6, 0, 0]).bench, 0, 15, 3.6, 8, (s < 0 ? PLUM[1] : BLUE[1]) as Tone, 0.5);
  if (long < 200) throw new Error('The bed needs room');
  closet(site);
}

/** Pytlík sleeps on his sack. At least it looks as if he did. */
function sleeper(site: LodgeSite, [s, x, y]: readonly [number, number, number], from: number, to: number): void {
  const body = new Pytlik(site.assets, 12);
  const pose: FoePose = { mode: 'sleep', t: 0, speed: 0, look: 0 };
  const hold = new THREE.Group();
  body.root.rotation.y = Math.PI / 2 - 0.35;
  hold.add(body.root);
  site.loose(hold, [s, x, y], from, to);
  site.tick(from, to, (_now, dt) => {
    pose.t += dt;
    body.update(dt, pose);
  });
}

/** Where Pytlík lives between the coats: here he has written his letter. */
function closet(site: LodgeSite): void {
  const { from, to } = site.span('closet');
  const passage = site.span('stairs');
  // The stop itself; the first stretch behind it belongs to the passage.
  const end = from + 34;
  const room = site.room(from, end, 12, 14, { seen: [from - 60, passage.to + 8] });
  const look: WallLook = { wood: OAK, panel: 4, paper: `plaster|${damask('#6a7a5a')}`, bay: 12 };
  room.floorboards(polished('parquet', 0.3), tone('#a07850'));
  room.carpet(`cloth|${tartan('closet', '#5a2450', '#2c5a4a', '#e8c060', 4)}`, 9, 5, 29);
  room.wall('left', look);
  room.wall('right', look);
  room.wall('end', look, [{ at: 0, wide: 12, low: 0, high: 12 }]);
  room.ceiling(OAK, 11);
  // Coats and hats on both sides, one for each kind of glory.
  for (const side of ['left', 'right'] as const) {
    const { bench } = room.place(side, [room.along(side, from + (side === 'left' ? 24 : 24)), 0, 0]);
    const wood = bench('wood');
    const wide = 14;
    box(wood, 0, 9.6, 10, 1, wide, 1.9, OAK[3] as Tone, 0.1);
    bench('gold').tube([[-wide / 2, 8.8, 1], [wide / 2, 8.8, 1]], 0.13, 7, BRASS[1] as Tone);
    for (const s of [-1, 1]) box(wood, s * (wide / 2), 0, 9.8, 0.9, 0.5, 1.8, OAK[1] as Tone, 0.12, s);
    for (const i of each(10)) {
      const x = -wide / 2 + 0.9 + i * 1.36;
      const color = nth([RED[1], GREEN[1], tone('#c89a3a'), PLUM[1], BLUE[1], tone('#e0d0b0'), RED[2]] as Tone[], i * 3 + (side === 'left' ? 1 : 0));
      const deep = 4.6 + ((i * 5) % 3) * 0.7;
      bench('cloth').lathe([x, 8.6 - deep, 1], [0, 1, 0], [[0, 0.6], [deep * 0.5, 0.5], [deep * 0.92, 0.5], [deep, 0.1]], 12, color, (t, a) => (1 + 0.1 * Math.sin(a * 5 + t * 2)) * (Math.abs(Math.cos(a)) > 0.7 ? 1.15 : 0.9));
      for (const k of each(3)) bench('gold').ball(x, 8 - k * 0.8, 1.6, 0.09, BRASS[1] as Tone, 6, 4);
      if (i % 2) continue;
      const felt = bench('cloth');
      felt.lathe([x + 0.5, 10, 1], [0, 1, 0], [[0, 0.9], [0.08, 0.9], [0.1, 0.52], [0.7, 0.44], [0.84, 0.001]], 14, nth([GREEN[2], DARK[2], PLUM[2]] as Tone[], i));
      felt.tube([[x + 0.8, 10.3, 1], [x + 1.1, 11.1, 0.9], [x + 0.95, 11.8, 0.85]], (t) => 0.11 * (1 - 0.7 * t), 6, nth([BRASS[1], RED[3], CREAM[1]] as Tone[], i));
    }
    // Boots in a row.
    for (const i of each(6)) for (const k of [-0.3, 0.3]) {
      const x = -wide / 2 + 1.6 + i * 2.2 + k;
      bench('skin').tube([[x, 2, 1], [x, 0.4, 1], [x, 0.25, 1.7]], (t) => 0.32 - 0.06 * t, 9, nth([tone('#5a2e1a'), tone('#2a2226'), tone('#7a4a28')], i));
    }
  }
  // His own corner: a mattress under a table, a candle, and paper all over the floor, because the letter was difficult.
  const corner = room.place('left', [room.along('left', from + 10), 0, 0]);
  sideboard(corner.bench, 0, 2, 5.4, 3.4, 2.6, OAK);
  corner.burn(onShelf(corner.bench, -2.4, 2.4, 3.4, 2, ['candle', 'mug', 'jar']));
  portrait(corner.bench, 0, 8.6, 2.6, 2, -0.05);
  const floor = room.place();
  for (const i of each(9)) {
    const [x, zz] = [-6.4 - 3.6 * ((i * 0.618) % 1), -(4 + 13 * ((i * 0.381) % 1))];
    floor.bench('cloth').crystal([x, 0.02, zz], [Math.sin(i), 0.4, Math.cos(i)], 0.7, 0.34, 6, CREAM[1] as Tone, CREAM[0] as Tone, i);
  }
  const lamp = room.place(undefined, [0, 11, -16]);
  lamp.bench('metal').tube([[0, 1.4, 0], [0, 3, 0]], 0.07, 5, BRASS[2] as Tone);
  lamp.bench('metal').lathe([0, 0, 0], [0, 1, 0], curved([[0, 1.7], [0.12, 1.66], [0.7, 1], [1.1, 0.4], [1.4, 0.2]]), 18, GREEN[1] as Tone);
  lamp.bench('glow').ball(0, 0.1, 0, [0.5, 0.4, 0.5], tone('#a8702c'), 10, 7);
  site.lamp(lamp.at(0, -1.6, 0), '#ffc07c', 40, 1.2, 0.04, 5);
  site.lamp(room.place().at(-8, 6, -11), '#ffb060', 22, 0.8, 0.12);
  cart(site, room, from, end);
  secret(site, end, to, passage.to);
}

/**
 * Pytlík stands on a trolley for boxes. When he hops for joy it begins to roll, and takes him to the hidden door: so he is there when she
 * comes, and she sees him read.
 */
function cart(site: LodgeSite, room: Room, from: number, end: number): void {
  const stop = 5;
  const [a, b] = [[from + 18.6, 6.6], [end - 1.6, 5]] as const;
  const high = 0.5;
  const wheels: THREE.Object3D[] = [];
  const root = made((bench, add) => {
    for (const i of each(4)) box(bench('wood'), 0, high - 0.24, high, 1.1 - i * 0.73, 3, 0.7, nth(OAK, i), 0.05, i * 2);
    for (const x of [-1.1, 1.1]) for (const zz of [-1, 1]) {
      const wheel = made((own) => own('metal').lathe([-0.1, 0, 0], [1, 0, 0], [[0, 0.001], [0.001, 0.26], [0.2, 0.26], [0.21, 0.001]], 12, (_t, i) => (i === 1 ? IRON[2] : IRON[3]) as Tone, (_t, k) => 1 - 0.1 * Math.max(0, Math.cos(k * 3))));
      wheel.position.set(x, 0.27, zz);
      wheels.push(wheel);
      add(wheel);
    }
    bench('metal').tube([[-1.4, high, -1.3], [-1.4, 3.1, -1.7], [1.4, 3.1, -1.7], [1.4, high, -1.3]], 0.09, 7, BRASS[0] as Tone);
  });
  const [soon, late] = [from - 80, end + 30];
  site.loose(root, [a[0], a[1], room.floor], soon, late);
  let began = -1;
  site.on('left closet', (round) => void (began = round.clock));
  site.tick(soon, late, (now) => {
    const t = began < 0 ? 0 : now - began;
    const k = smoothstep(t, 1.2, 4.6);
    const [s, x] = [mix(a[0], b[0], k), mix(a[1], b[1], k)];
    // A soft bump at the end.
    const bump = t > 4.6 ? -0.35 * Math.exp(-(t - 4.6) * 4) * Math.sin((t - 4.6) * 11) : 0;
    site.set(root, s + bump, x, room.floor);
    for (const wheel of wheels) wheel.rotation.x = -(s + bump) / 0.27;
    site.people()?.move(stop, s + bump, x, room.floor + high);
  });
}

/** The way behind the walls: rough stone, cobwebs, and peepholes in the eyes of the portraits. */
function secret(site: LodgeSite, door: number, to: number, end: number): void {
  const [from, last] = [door + 0.4, end];
  const room = site.room(from, last, 7.4, 12, { seen: [door - 34, last + 26] });
  void to;
  const { long } = room;
  room.floorboards('paving', tone('#8a7a78'));
  room.ceiling(OAK, 6);
  for (const side of ['left', 'right'] as const) {
    const pieces = Math.round(long / 6);
    for (const i of each(pieces)) {
      const [x0, x1] = [(i * long) / pieces, ((i + 1) * long) / pieces];
      const { bench } = room.place(side);
      masonry(bench('plaster'), side === 'left' ? x0 : -x1, side === 'left' ? x1 : -x0, 0, 12, 0.1, 0.4, { course: 1.7, tones: [STONES[0], STONES[2], STONES[1], STONES[2]] as Tone[] });
    }
    // Two holes to look through, at the height of the eyes of a man, with light behind them.
    for (const i of each(3)) {
      const x = (side === 'left' ? 1 : -1) * (8 + i * 12 + (side === 'left' ? 0 : 5));
      const spot = room.place(side, [x, 6.4, 0.32]);
      box(spot.bench('wood'), 0, -0.9, 0.9, 0, 3, 0.2, OAK[2] as Tone, 0.06);
      for (const s of [-1, 1]) spot.bench('glow').lathe([s * 0.6, 0, 0.08], [0, 0, 1], [[0, 0.3], [0.05, 0.28], [0.06, 0.001]], 12, tone('#e8a850'));
      if (i === 1) site.lamp(spot.at(0, 0, 2), '#ffb868', 22, 1.1, 0.06, 2);
    }
  }
  const lantern = room.place(undefined, [0, 9.4, -long * 0.5]);
  lantern.bench('metal').tube([[0, 1, 0], [0, 3, 0]], 0.06, 5, IRON[1] as Tone);
  lantern.bench('metal').tube(ring(0, 0.9, 0, 0.6, 10), 0.1, 5, IRON[1] as Tone, { closed: true });
  lantern.burn([[0, 0.2, 0, 1.2]]);
  site.lamp(lantern.at(0, 0, 0), '#ffa850', 30, 1.1, 0.12, 4);
  // Webs in the corners.
  const web = room.place();
  for (const [x, z1] of [[-7, -4], [7, -13], [-7, -24], [7, -30]] as const) {
    const s = Math.sign(x);
    const p = (a: number, r: number): Point => [x - s * Math.cos(a) * r, 11.6 - Math.sin(a) * r, z1];
    for (const i of each(6)) web.bench('cloth').tube([p(0.1 + i * 0.27, 0.1), p(0.1 + i * 0.27, 3)], 0.02, 3, CREAM[1] as Tone);
    for (const r of [0.8, 1.5, 2.2, 2.8]) web.bench('cloth').tube(each(6).map((i) => p(0.1 + i * 0.27, r * (i % 2 ? 0.94 : 1))), 0.018, 3, CREAM[1] as Tone);
  }
}
