import * as THREE from 'three';

import type { Tone } from '../../mesher';
import { armchair, balustrade, fireplace, gramophone, knight, lampTable, onShelf, rails, sideboard, trophy } from './lodge-furniture';
import { jug } from './lodge-hall';
import { BLUE, box, BRASS, CREAM, damask, DARK, each, fire, GREEN, IRON, made, mix, nightPane, nth, OAK, RED, runner, STONES, TAU } from './lodge-kit';
import type { LodgeSite } from './lodge-site';
import { banner, polished, portrait, type Room, type WallLook } from './lodge-rooms';

/** The entrance with its boots and coats, the great hall with fireplace, gallery and staircase, and the way of the mice behind the panelling. */


/** Coats on their hooks, hats above them. */
function wardrobe(room: Room, side: 'left' | 'right', s: number, wide: number): void {
  const { bench } = room.place(side, [room.along(side, s), 0, 0]);
  const wood = bench('wood');
  const gold = bench('gold');
  box(wood, 0, 8.2, 9.4, 0.2, wide, 0.4, OAK[1] as Tone, 0.12);
  box(wood, 0, 10.6, 11, 0.9, wide + 0.6, 1.8, OAK[3] as Tone, 0.12);
  const count = Math.round(wide / 1.9);
  for (const i of each(count)) {
    const x = -wide / 2 + (i + 0.5) * (wide / count);
    gold.tube([[x, 8.9, 0.4], [x, 8.7, 1.1], [x, 9.2, 1.3]], 0.1, 6, BRASS[1] as Tone);
    if (i % 4 === 3) continue;
    // A coat: shoulders above, wide below.
    const tone = nth([GREEN[1], DARK[2], RED[2], BLUE[2], GREEN[0]] as Tone[], i * 2 + Math.round(s));
    const long = 5.4 + ((i * 7) % 3) * 0.7;
    bench('cloth').lathe([x, 8.8 - long, 1.05], [0, 1, 0], [[0, 0.95], [long * 0.3, 0.78], [long * 0.72, 0.66], [long * 0.9, 0.6], [long, 0.12]], 14, tone, (t, a) => 1 + 0.14 * Math.sin(a * 5 + t * 2) * (1 - t));
    for (const s2 of [-1, 1]) bench('cloth').tube([[x + s2 * 0.5, 8.5, 1.05], [x + s2 * 0.86, 7.2, 1.1], [x + s2 * 0.8, 5.9, 1.2]], (t) => 0.26 - 0.04 * t, 8, tone);
    if (i % 2 === 0) {
      // Nimrod's hats: every one has a feather.
      const felt = bench('cloth');
      felt.lathe([x, 11, 0.95], [0, 1, 0], [[0, 0.95], [0.08, 0.96], [0.1, 0.55], [0.7, 0.46], [0.86, 0.3], [0.8, 0.001]], 16, nth([GREEN[2], DARK[2], RED[2]] as Tone[], i));
      felt.tube([[x + 0.4, 11.3, 0.95], [x + 0.75, 12.1, 0.85], [x + 0.6, 12.8, 0.8]], (t) => 0.12 * (1 - 0.7 * t), 6, nth([BRASS[1], RED[3], CREAM[1]] as Tone[], i));
    }
  }
}

export function porch(site: LodgeSite): void {
  const { from, to } = site.span('porch');
  const room = site.room(from - 3, to, 10.4, 17, { seen: [-1, to + 6] });
  const look: WallLook = { wood: OAK, panel: 5.4, paper: `plaster|${damask('#6a8468')}`, bay: 12 };
  room.floorboards('paving', new THREE.Color('#b8a898'));
  room.carpet(`cloth|${runner('#8a3a2c', 5)}`, 5, 16, room.long - 6);
  room.wall('left', look);
  room.wall('right', look, [{ at: from + 24, wide: 5, low: 6, high: 13.5 }]);
  room.ceiling(DARK, 12);
  room.window('right', { at: from + 24, wide: 5, low: 6, high: 13.5, curtain: [RED[0] as Tone, RED[1] as Tone] }, OAK, nightPane(0, site.point(from + 60, 70, 34), 5));
  // The front door with its letter slot. A spider has built her web over it: nobody has ever written to this house.
  room.wall('back', look, [{ at: 0, wide: 9, low: 0, high: 13 }]);
  room.doorway('back', 0, 9, 13, OAK, { crown: false });
  const door = room.place('back');
  const wood = door.bench('wood');
  for (const i of each(5)) box(wood, -3.6 + i * 1.8, 0, 13, -0.5, 1.74, 0.6, nth(DARK, i), 0.12, i);
  for (const y of [2, 7.4, 11.4]) door.bench('metal').beam([-4.4, y, -0.12], [3.2, y, -0.12], 0.7, 0.16, IRON[1] as Tone, 0.05);
  const gold = door.bench('gold');
  box(gold, 0, 4.7, 6.1, -0.16, 3.4, 0.16, BRASS[1] as Tone, 0.06);
  box(door.bench('cloth'), 0, 5.05, 5.75, -0.05, 2.7, 0.1, IRON[2] as Tone, 0.02);
  const web = door.bench('cloth');
  for (const i of each(9)) {
    const a = 0.2 + (i / 8) * 2.7;
    web.beam([1.7, 6.1, 0.02], [1.7 - Math.cos(a) * 1.9, 6.1 - Math.sin(a) * 1.5, 0.02], 0.022, 0.02, CREAM[1] as Tone, 0.004);
    for (const r of [0.45, 0.8, 1.15]) if (i < 8) web.beam([1.7 - Math.cos(a) * r, 6.1 - Math.sin(a) * r * 0.8, 0.02], [1.7 - Math.cos(a + 0.3375) * r, 6.1 - Math.sin(a + 0.3375) * r * 0.8, 0.02], 0.018, 0.02, CREAM[1] as Tone, 0.004);
  }
  // A mat, and snow that has blown in.
  const mat = room.place();
  box(mat.bench('bark|still'), 0, 0.02, 0.24, -7, 8, 5.4, new THREE.Color('#8a6a3c'), 0.08);
  wardrobe(room, 'left', from + 45, 24);
  wardrobe(room, 'right', from + 58, 20);
  const bin = room.place('right', [room.along('right', from + 40), 0, 2]);
  bin.bench('metal').lathe([0, 0, 0], [0, 1, 0], [[0, 0.8], [0.2, 0.9], [3, 1], [3.2, 1.1], [3.1, 0.9], [0.4, 0.8]], 16, BRASS[2] as Tone);
  for (const i of each(4)) bin.bench(i % 2 ? 'cloth' : 'wood').tube([[(i - 1.5) * 0.3, 0.4, 0], [(i - 1.5) * 0.44, 4, 0.1 * i], [(i - 1.5) * 0.5, 5.2 + i * 0.2, 0], [(i - 1.5) * 0.5 + 0.4, 5.6 + i * 0.2, 0]], 0.13, 7, nth([RED[1], OAK[0], GREEN[1], DARK[1]] as Tone[], i));
  // The doors to the hall. They open when she comes near.
  const [wide, tall1] = [7, 13] as const;
  const leaves = [-1, 1].map((s) => {
    const leaf = made((bench) => {
      const panel = bench('wood');
      box(panel, (-s * wide) / 2, 0, tall1, 0, wide - 0.06, 0.5, DARK[1] as Tone, 0.1, s);
      for (const [low, high] of [[0.8, 4.6], [5.4, 12.2]] as const) for (const z of [-1, 1]) box(panel, (-s * wide) / 2, low, high, z * 0.2, wide - 1.6, 0.34, DARK[3] as Tone, 0.2, low + s);
      for (const z of [-1, 1]) bench('gold').ball(-s * (wide - 0.7), 5, z * 0.5, 0.36, BRASS[1] as Tone, 12, 9);
    });
    site.loose(leaf, [to + 0.6, s * wide, 0], -1, to + 40);
    return { leaf, s, turn: leaf.rotation.y };
  });
  let open = 0;
  let wanted = 0;
  site.on('doors', () => void (wanted = 1));
  site.tick(-1, to + 40, (_now, dt, round) => {
    // Whoever comes back from somewhere else finds them open.
    if (round.body.s > to - 34) wanted = 1;
    open += (wanted - open) * (1 - Math.exp(-dt * 2.6));
    for (const { leaf, s, turn } of leaves) leaf.rotation.y = turn + s * 1.72 * open;
  });
  // A lantern hangs from the ceiling.
  for (const s of [from + 12, from + 42, from + 74]) {
    const lamp = room.place(undefined, [0, 12, -(s - room.from)]);
    const iron = lamp.bench('metal');
    iron.tube([[0, 1.6, 0], [0, 5, 0]], 0.06, 5, IRON[1] as Tone);
    iron.lathe([0, 1, 0], [0, 1, 0], [[0, 0.95], [0.12, 0.98], [0.5, 0.4], [0.7, 0.14], [0.8, 0.001]], 6, IRON[0] as Tone);
    iron.lathe([0, -1, 0], [0, 1, 0], [[0, 0.001], [0.1, 0.7], [0.24, 0.74], [0.26, 0.5]], 6, IRON[0] as Tone);
    for (const i of each(6)) {
      const [cos, sin] = [Math.cos((i / 6) * TAU), Math.sin((i / 6) * TAU)];
      iron.beam([cos * 0.72, -0.8, sin * 0.72], [cos * 0.86, 1.05, sin * 0.86], 0.08, 0.08, IRON[1] as Tone, 0.02);
    }
    lamp.burn([[0, -0.5, 0, 1.2]]);
    site.lamp(lamp.at(0, -1.6, 0), '#ffb468', 40, 1.35, 0.1, 5);
  }
}

export function hall(site: LodgeSite): void {
  const a = site.span('hall');
  const b = site.span('wainscot');
  const room = site.room(a.from, b.to, 17, 31, { seen: [a.from - 60, b.to + 4] });
  const look: WallLook = { wood: DARK, panel: 6.4, paper: `plaster|${damask('#9a6a3e')}`, bay: 14 };
  const at = (s: number): number => a.from + 14 + s;
  room.floorboards(polished('parquet', 0.42), new THREE.Color('#9a6440'));
  // Carpets on both sides of the table, and one from there to the stairs.
  for (const x of [-9, 9]) room.carpet(`cloth|${runner('#b01c2c', 5)}`, 5, 36, 134, x);
  room.carpet(`cloth|${runner('#b01c2c', 7)}`, 7, 150, room.long - 1);
  room.carpet(`cloth|${runner('#8a3a2c', 5)}`, 5, 0, 18);
  room.wall('left', look);
  room.wall('right', look);
  room.wall('back', look, [{ at: 0, wide: 14, low: 0, high: 13 }]);
  room.doorway('back', 0, 14, 13, DARK);
  room.ceiling(DARK, 14);
  const tall = { at: 0, wide: 14, low: 19, high: 29.4 };
  room.wall('end', look, [{ at: 0, wide: 12.6, low: 0, high: 11.4 }], { top: 17 });
  room.wall('end', look, [tall], { low: 17 });
  room.doorway('end', 0, 12.6, 11.4, DARK);
  room.window('end', { ...tall, curtain: [RED[1] as Tone, RED[0] as Tone], panes: [6, 5] }, DARK, nightPane(-6, site.point(room.to + 11, 2.4, 26), 2));

  gallery(site, room);
  // The great fireplace, on the left of the table.
  const hearth = room.place('left', [room.along('left', at(66)), 0, 0]);
  const burning = fireplace(hearth.bench, hearth.add, 0, 9.4, 8.6, 31);
  const flame = fire(burning.wide, burning.tall);
  const [fx, fy, fz] = burning.at;
  site.shine(room, flame, 'left', room.along('left', at(66)) + fx, fy, fz);
  site.lamp(hearth.at(0, 4.4, 5.5), '#ff8a35', 52, 1.9, 0.34, 9);
  hearth.burn(onShelf(hearth.bench, -6.4, 6.4, 11.4, 2.6, ['candle', 'mug', 'plate', 'pine', 'plate', 'mug', 'candle']));
  banner(hearth.bench, 0, 24, 5, 10.4, RED[1] as Tone, 3.8);

  // Knights, chairs and pictures along both walls.
  for (const [s, side, arms, color] of [[40, 'left', true, RED[1]], [92, 'left', true, BLUE[1]], [30, 'right', true, GREEN[1]], [106, 'right', false, RED[1]], [150, 'left', false, GREEN[1]], [176, 'right', true, BLUE[1]]] as const) {
    const base = room.place(side, [room.along(side, at(s)), 0, 2.2]);
    box(base.bench('plaster'), 0, 0, 1, 0, 4, 3.8, STONES[1] as Tone, 0.16);
    box(base.bench('plaster'), 0, 1, 1.4, 0, 3.4, 3.2, STONES[3] as Tone, 0.12);
    const stand = room.place(side, [room.along(side, at(s)), 1.4, 2.2]);
    knight(stand.bench, 9, color as Tone, arms);
  }
  for (const [s, side, size, kind] of [[36, 'right', 1.9, 0], [70, 'right', 2.1, 1], [152, 'right', 2, 2], [120, 'right', 1.5, 3], [166, 'left', 2.2, 4], [184, 'left', 1.7, 0], [196, 'right', 2.2, 4]] as const) {
    const spot = room.place(side, [room.along(side, at(s)), 0, 0]);
    trophy(spot.bench, spot.add, 0, 11.4, size, kind);
  }
  const wallAt = (side: 'left' | 'right', s: number) => room.place(side, [room.along(side, at(s)), 0, 0]);
  for (const [s, side, y, wide, kind, tilt] of [[54, 'right', 11.6, 3.4, 1, 0.03], [88, 'right', 11.8, 4.2, 3, 0], [24, 'left', 11.4, 3.6, 4, -0.02], [106, 'left', 11.6, 4, 5, 0.02], [136, 'left', 11.6, 4.4, 0, 0], [16, 'right', 11.2, 3.4, 2, -0.03], [168, 'right', 11.4, 4, 4, 0.02]] as const) portrait(wallAt(side, s).bench, 0, y, wide, kind, tilt);
  for (const [s, side] of [[44, 'left'], [90, 'left'], [120, 'left'], [102, 'right'], [140, 'right'], [186, 'right']] as const) banner(wallAt(side, s).bench, 0, 16.8, 3.6, 8.6, nth([RED[1], GREEN[1]] as Tone[], Math.round(s / 20)), 0.7);

  // The gramophone on its sideboard, armchairs by the fire, small tables with lamps.
  const music = room.place('right', [room.along('right', at(84)), 0, 0]);
  sideboard(music.bench, 0, 1.7, 7.4, 4.6, 2.8);
  gramophone(music.bench, 0.6, 4.6, 1.8, 1.5);
  jug(music.bench('metal'), -2.6, 4.6, 1.8, 0.9, BRASS[0] as Tone);
  for (const [s, side, turn, cloth] of [[146, 'left', 0.5, 0], [158, 'left', -0.5, 1], [164, 'right', 0.3, 1]] as const) {
    const chair = room.place(side, [room.along(side, at(s)), 0, 2.4], turn);
    armchair(chair.bench, chair.add, 'cloth', (cloth ? GREEN[1] : RED[0]) as Tone, 0.94);
  }
  for (const [s, side] of [[152, 'left'], [172, 'right']] as const) {
    const table = room.place(side, [room.along(side, at(s)), 0, 2]);
    const [x, y, z] = lampTable(table.bench, 0, 0, 3.4, new THREE.Color('#ffb860'));
    site.lamp(table.at(x, y, z + 0.6), '#ffb45c', 24, 0.9, 0.05, 4);
  }
  // Lights on the walls.
  for (const s of [18, 48, 78, 108, 138, 170, 196]) for (const side of ['left', 'right'] as const) {
    if (side === 'left' && Math.abs(s - 66) < 16) continue;
    const spot = wallAt(side, s + (side === 'left' ? 4 : -3));
    const gold = spot.bench('gold');
    gold.lathe([0, 8.6, 0.1], [0, 0, 1], [[0, 0.5], [0.1, 0.46], [0.2, 0.2], [0.3, 0.001]], 10, BRASS[0] as Tone);
    for (const k of [-1, 1]) {
      gold.tube([[0, 8.6, 0.3], [k * 0.5, 8.2, 0.7], [k * 0.75, 8.8, 0.9]], 0.07, 5, BRASS[1] as Tone);
      gold.lathe([k * 0.75, 8.8, 0.9], [0, 1, 0], [[0, 0.2], [0.08, 0.24]], 8, BRASS[1] as Tone);
      spot.bench('cap|matt').lathe([k * 0.75, 8.85, 0.9], [0, 1, 0], [[0, 0.12], [0.7, 0.1], [0.68, 0.001]], 8, CREAM[1] as Tone);
      spot.burn([[k * 0.75, 9.55, 0.9, 0.6]]);
    }
    if (s % 60 < 30) site.lamp(spot.at(0, 9.6, 2), '#ffae58', 26, 0.7, 0.12, 3);
  }
  for (const s of [22, 52, 84, 112]) site.lamp(room.place(undefined, [0, 8, -(at(s) - room.from)]).at(0, 0, 0), '#ffb060', 30, 0.75, 0.06);
  // Rails for the toy train beside the table, with a buffer at each end.
  const track = room.place();
  rails(track.bench, 11.4, 25, 137);
  for (const [s, turn] of [[24, -1], [138, 1]] as const) {
    for (const x of [-0.7, 0.7]) track.bench('wood').beam([11.4 + x, 0, -s - turn * 1.4], [11.4 + x, 1.5, -s], 0.34, 0.34, OAK[1] as Tone, 0.05);
    box(track.bench('wood'), 11.4, 1, 1.8, -s + turn * 0.2, 2.6, 0.4, RED[1] as Tone, 0.08);
  }
}

/** Galleries along both walls, the staircases that lead up to them, and what is below. */
function gallery(site: LodgeSite, room: Room): void {
  const high = 17.4;
  const stairs = 38;
  for (const side of ['left', 'right'] as const) {
    const { bench } = room.place(side);
    const wood = bench('wood');
    const x = (a: number): number => (side === 'left' ? a : -a);
    const long = room.long - stairs + 2;
    // The floor of the gallery on brackets.
    const pieces = Math.round(long / 14);
    for (const i of each(pieces)) {
      const [p, q] = [x(mix(4, long, i / pieces)), x(mix(4, long, (i + 1) / pieces))];
      const [x0, x1] = [Math.min(p, q), Math.max(p, q)];
      box(wood, (x0 + x1) / 2, high - 0.5, high, 1.7, x1 - x0, 3.4, nth(DARK, i % 2 ? 1 : 0), 0.08, i);
      box(wood, (x0 + x1) / 2, high - 1.1, high - 0.45, 3.2, x1 - x0, 0.5, DARK[3] as Tone, 0.12, i);
      wood.beam([x0, high - 4.4, 0.3], [x0, high - 0.8, 3], 0.7, 0.6, DARK[1] as Tone, 0.1);
      wood.beam([x0, high - 4.6, 0.3], [x0, high - 0.5, 0.3], 0.7, 0.5, DARK[0] as Tone, 0.1);
    }
    const [u, w] = [x(4), x(long)];
    balustrade(bench, Math.min(u, w), Math.max(u, w), high, high, 3.1);
    // Stairs down along the wall towards the end of the hall.
    const steps = 26;
    for (const i of each(steps)) {
      const [k0, k1] = [i / steps, (i + 1) / steps];
      const [p, q] = [x(mix(room.long - stairs, room.long - 7, k0)), x(mix(room.long - stairs, room.long - 7, k1))];
      const top = high * k1;
      const wide = Math.abs(q - p);
      box(wood, (p + q) / 2, top - 0.2, top, 2.05, wide + 0.12, 4.1, OAK[1] as Tone, 0.06, i);
      box(wood, (p + q) / 2, top - high / steps, top - 0.18, 1.95, wide, 3.9, DARK[3] as Tone, 0.02, i);
      box(bench('cloth'), (p + q) / 2, top, top + 0.05, 2, wide + 0.02, 2.2, RED[1] as Tone, 0);
      // Panels below the stairs.
      if (i % 3 !== 0) continue;
      const [a0, a1] = [x(mix(room.long - stairs, room.long - 7, i / steps)), x(mix(room.long - stairs, room.long - 7, Math.min(1, (i + 3) / steps)))];
      const [u0, u1, rise] = [Math.min(a0, a1), Math.max(a0, a1), (high * 3) / steps];
      const foot = high * (i / steps);
      wood.board(u0, u1, [0, 0], side === 'left' ? [foot, foot + rise] : [foot + rise, foot], 3.85, 0.4, OAK[2] as Tone, 0.06, i);
      if (foot > 1.6) wood.board(u0 + 0.5, u1 - 0.5, [0.9, 0.9], side === 'left' ? [foot - 0.7, foot + rise - 1.2] : [foot + rise - 1.2, foot - 0.7], 4, 0.3, OAK[0] as Tone, 0.16, i + 5);
    }
    const [low, up] = [x(room.long - stairs), x(room.long - 7)];
    if (low < up) balustrade(bench, low, up, 0.4, high, 3.9, { posts: true });
    else balustrade(bench, up, low, high, 0.4, 3.9, { posts: true });
  }
  // The bridge at the end, above the door.
  const { bench, burn } = room.place('end');
  const wood = bench('wood');
  box(wood, 0, high - 0.7, high, 3.5, room.half * 2, 7, DARK[1] as Tone, 0.12, 3);
  box(wood, 0, high - 1.5, high - 0.6, 6.9, room.half * 2, 0.6, DARK[3] as Tone, 0.14, 4);
  for (const x of [-11, 11]) box(wood, x, 0, high - 0.6, 6.4, 1.2, 1.2, DARK[0] as Tone, 0.14, x);
  balustrade(bench, -room.half + 0.6, room.half - 0.6, high, high, 6.6);
  burn([-12, -5, 5, 12].map((x) => [x, high + 3.9, 6.6, 0.8] as const));
  site.lamp(room.place('end').at(0, high + 5, 9), '#ffb464', 34, 0.8, 0.08);
  site.lamp(room.place('end').at(0, 8, 9), '#ffb060', 26, 0.7, 0.08);
}

/** Between two walls: laths and plaster, pipes, and what mice need for living. */
export function behind(site: LodgeSite): void {
  const { from, to } = site.span('wall');
  const room = site.room(from, to, 6.6, 11.4, { seen: [from - 46, to + 6] });
  const look: WallLook = { wood: OAK, panel: 0, paper: 'wood', tint: OAK[0] as Tone, pilasters: false };
  room.floorboards('wood', OAK[2] as Tone);
  room.wall('left', look, [], { top: 11.4 });
  room.wall('right', look, [], { top: 11.4 });
  room.ceiling(OAK, 6);
  for (const side of ['left', 'right'] as const) {
    const { bench, burn } = room.place(side);
    const wood = bench('wood');
    const flip = side === 'left' ? 1 : -1;
    // Studs and slanting laths.
    for (const i of each(9)) {
      const x = flip * (2 + i * 4.6);
      box(wood, x, 0, 11.4, 0.25, 0.8, 0.5, nth(OAK, i), 0.1, i);
      if (i % 2) wood.beam([x + flip * 0.4, 1.4, 0.2], [x + flip * 4.2, 8.6, 0.2], 0.5, 0.3, OAK[3] as Tone, 0.06);
    }
    // Pictures of the mice: stamps. And a thimble with a candle on a nail.
    for (const i of each(4)) {
      const x = flip * (6.6 + i * 9.2);
      const cloth = bench('cloth');
      box(cloth, x, 5.6, 7.6, 0.3, 1.6, 0.08, CREAM[1] as Tone, 0.02);
      box(cloth, x, 5.8, 7.4, 0.36, 1.2, 0.06, nth([BLUE[1], RED[1], GREEN[1], BRASS[0]] as Tone[], i + (flip > 0 ? 0 : 2)), 0.02);
      bench('gold').ball(x, 6.7, 0.42, [0.34, 0.4, 0.06], CREAM[2] as Tone, 9, 7);
    }
    for (const i of each(3)) {
      const x = flip * (11 + i * 10.4);
      bench('metal').lathe([x, 4.6, 0.8], [0, 1, 0], [[0, 0.42], [0.7, 0.34], [0.72, 0.3], [0.6, 0.001]], 12, STEELY);
      bench('cap|matt').lathe([x, 5.2, 0.8], [0, 1, 0], [[0, 0.16], [0.7, 0.13], [0.7, 0.001]], 8, CREAM[1] as Tone);
      burn([[x, 5.95, 0.8, 0.7]]);
      if (flip > 0) site.lamp(room.place(side).at(x, 6.2, 1.6), '#ffb45c', 18, 1, 0.12, 2.4);
    }
  }
  // A copper pipe, and the washing of the mice on a thread.
  const { bench } = room.place();
  bench('metal').tube([[5.9, 9.4, 0], [5.9, 9.4, -room.long]], 0.34, 9, new THREE.Color('#b8683a'));
  bench('cloth').tube(each(9).map((i) => [mix(-6.2, 6.2, i / 8), 9.6 - 0.7 * Math.sin((i / 8) * Math.PI), -17] as const), 0.03, 4, CREAM[1] as Tone);
  for (const i of each(7)) {
    const x = -4.6 + i * 1.5;
    const y = 9.55 - 0.7 * Math.sin(((x + 6.2) / 12.4) * Math.PI);
    box(bench('cloth'), x, y - (i % 2 ? 0.7 : 1), y, -17, i % 2 ? 0.5 : 0.8, 0.05, nth([RED[3], CREAM[1], BLUE[3], BRASS[3]] as Tone[], i), 0.02);
  }
}
const STEELY = new THREE.Color('#a8b0bc');
