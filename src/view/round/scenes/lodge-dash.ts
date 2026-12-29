import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { canvas, fitted, printed } from '../../scenes/books-print';
import { tone } from '../shapes';
import { armchair, balustrade, fireplace, knight, lampTable, masonry, onShelf, sideboard, trophy } from './lodge-furniture';
import { type Bench, box, BRASS, CREAM, damask, DARK, each, fire, GREEN, IRON, made, nightPane, nth, OAK, picture, PINE, RED, ring, runner, SILVER, STONES, tartan, TAU } from './lodge-kit';
import { fetches, sack, type Steed } from './lodge-ride';
import { banner, polished, portrait, type Room, type WallLook } from './lodge-rooms';
import { sconce } from './lodge-salon';
import type { LodgeSite } from './lodge-site';

/** Buřt's room, and the way that she rides on his back: along a corridor, down the great stairs, over the table, and out through his door. */

// -------------------------------------------------------------------------------------- his room

/** A picture with a name on it: Buřt means a fat sausage. */
const label = (text: string, ground: string, ink: string): string =>
  printed(
    `label ${text}`,
    () => {
      const pen = canvas(512, 160, ground);
      pen.strokeStyle = pen.fillStyle = ink;
      pen.lineWidth = 9;
      pen.strokeRect(14, 14, 484, 132);
      pen.textAlign = 'center';
      fitted(pen, text, 420, 104);
      pen.fillText(text, 256, 116);
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

const sausage = (): string =>
  printed(
    'sausage',
    () => {
      const [w, h] = [384, 288];
      const pen = canvas(w, h, '#3a4a3a');
      const glow = pen.createRadialGradient(150, 100, 20, 190, 150, 260);
      glow.addColorStop(0, '#8a8450');
      glow.addColorStop(1, '#1e2620');
      pen.fillStyle = glow;
      pen.fillRect(0, 0, w, h);
      pen.lineCap = 'round';
      for (const [color, wide, dy] of [['#7a2a1a', 74, 6], ['#c0502c', 62, 0], ['#e08050', 18, -16]] as const) {
        pen.strokeStyle = color;
        pen.lineWidth = wide;
        pen.beginPath();
        pen.moveTo(96, 130 + dy);
        pen.quadraticCurveTo(192, 214 + dy, 288, 130 + dy);
        pen.stroke();
      }
      pen.strokeStyle = '#5a1c10';
      pen.lineWidth = 6;
      for (const x of [150, 192, 234]) {
        pen.beginPath();
        pen.moveTo(x - 14, 150);
        pen.lineTo(x + 12, 186);
        pen.stroke();
      }
      return pen.canvas;
    },
    { name: 'skin', fromTop: true },
  );

/** A picture in a frame of gold. */
function framed(bench: Bench, x: number, y: number, wide: number, tall: number, name: string): void {
  picture(bench, `skin|${name}`, x - wide / 2, x + wide / 2, y - tall / 2, y + tall / 2, 0.16);
  const gold = bench('gold');
  for (const s of [-1, 1]) {
    box(gold, x + s * (wide / 2 + 0.16), y - tall / 2 - 0.3, y + tall / 2 + 0.3, 0.2, 0.44, 0.4, BRASS[0] as Tone, 0.12);
    box(gold, x, y + s * (tall / 2 + 0.16) - 0.22, y + s * (tall / 2 + 0.16) + 0.22, 0.2, wide + 0.6, 0.4, BRASS[1] as Tone, 0.12);
  }
}

function bone(bench: Bench, [x, y, z]: Point, turn: number, k: number): void {
  const m = bench('cap|matt');
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)];
  m.tube([[x - cos * k, y, z - sin * k], [x + cos * k, y, z + sin * k]], 0.17 * k, 8, CREAM[1] as Tone);
  for (const s of [-1, 1]) for (const t of [-1, 1]) m.ball(x + s * cos * k - t * sin * 0.17 * k, y, z + s * sin * k + t * cos * 0.17 * k, 0.24 * k, CREAM[1] as Tone, 9, 7);
}

export function kennel(site: LodgeSite, steed: Steed): void {
  const { from, to } = site.span('kennel');
  const dash = site.span('dash');
  const room = site.room(from, to, 14, 14, { seen: [from - 40, to + 50] });
  const stop = from + 12 + 15;
  const z = (s: number): number => -(s - from);
  const look: WallLook = { wood: OAK, panel: 4.4, paper: `plaster|${damask('#8a5438')}`, bay: 13 };
  room.floorboards(polished('parquet', 0.34), tone('#9a6c48'));
  room.carpet(`cloth|${tartan('dog', '#7a2a1c', '#2c4a3a', '#e8c060', 5)}`, 12, 14, room.long - 10);
  room.wall('left', look);
  room.wall('right', look, [{ at: from + 34, wide: 7, low: 4.4, high: 11.6 }]);
  room.window('right', { at: from + 34, wide: 7, low: 4.4, high: 11.6, curtain: [RED[1], RED[0]] as Tone[] }, OAK, nightPane(-18, site.point(from + 80, 70, room.floor + 28), 5));
  room.wall('end', look, [{ at: 0, wide: 15, low: 0, high: 11.8 }]);
  room.doorway('end', 0, 15, 11.8, DARK, { crown: false });
  room.ceiling(OAK, 13);
  // The fire in the middle of the left wall.
  const hearth = room.place('left', [room.along('left', stop + 12), 0, 0]);
  const burning = fireplace(hearth.bench, hearth.add, 0, 5.6, 5.4, 14);
  const [fx, fy, fz] = burning.at;
  site.shine(room, fire(burning.wide, burning.tall), 'left', room.along('left', stop + 12) + fx, fy, fz);
  site.lamp(hearth.at(0, 3, 5.2), '#ff8a38', 42, 1.6, 0.3, 7);
  hearth.burn(onShelf(hearth.bench, -4, 4, 8.2, 2.4, ['candle', 'mug', 'pine', 'candle']));
  // At the end sits he, before his basket. Beside it stands the mailbox he has made for himself, and a spider lives in it.
  const his = stop + 32.6;
  const basket = room.place(undefined, [9.4, 0, z(his + 4)]);
  basket.bench('bark|still').lathe([0, 0, 0], [0, 1, 0], [[0, 3.2], [0.3, 3.6], [1.2, 3.8], [1.5, 3.7], [1.3, 3.3], [0.4, 3]], 36, (_t, i) => (i % 2 ? tone('#c89a5c') : tone('#a87840')));
  basket.bench(`cloth|${tartan('dog', '#7a2a1c', '#2c4a3a', '#e8c060', 5)}`).lathe([0, 0.3, 0], [0, 1, 0], [[0, 3.1], [0.4, 3], [0.6, 2.2], [0.5, 0.001]], 30, new THREE.Color(1, 1, 1));
  const box1 = room.place(undefined, [-7.6, 0, z(his + 3)], 0.4);
  box1.bench('wood').tube([[0, 0, 0], [0.06, 2.6, 0]], 0.2, 8, PINE[0] as Tone);
  box(box1.bench('wood'), 0, 2.5, 4.2, 0, 2.6, 1.8, PINE[1] as Tone, 0.1);
  for (const s of [-1, 1]) box1.bench('wood').beam([s * 1.6, 4, 0], [0, 5.1, 0], 0.2, 2.3, RED[1] as Tone, 0.05);
  picture(box1.bench, `skin|${label('BUŘT', '#f4e2b4', '#8a2418')}`, -1.05, 1.05, 2.7, 3.4, 0.93);
  box(box1.bench('skin'), 0, 3.6, 3.86, 0.9, 1.7, 0.1, IRON[2] as Tone, 0.02);
  for (const i of each(6)) box1.bench('cloth').tube([[1.2, 4.1, 0.95], [1.2 - Math.cos(0.2 + i * 0.25) * 1.5, 4.1 - Math.sin(0.2 + i * 0.25) * 1.2, 0.95]], 0.016, 3, CREAM[1] as Tone);
  for (const r of [0.5, 0.9, 1.3]) box1.bench('cloth').tube(each(6).map((i): Point => [1.2 - Math.cos(0.2 + i * 0.25) * r, 4.1 - Math.sin(0.2 + i * 0.25) * r * 0.8, 0.95]), 0.014, 3, CREAM[1] as Tone);
  // His treasures.
  for (const [i, [x, s, turn]] of ([[8.6, 12, 0.4], [10.4, 14, 1.4], [9.6, 16.6, 2.4], [-9.4, 26, 0.9], [-8.4, 28, 2.2], [10.6, 25, 0.2]] as const).entries()) bone(room.place().bench, [x, 0.24, z(stop + s)], turn, 0.9 + 0.2 * (i % 3));
  const bowl = room.place(undefined, [8.8, 0, z(stop + 20)]);
  bowl.bench('metal').lathe([0, 0, 0], [0, 1, 0], [[0, 1.5], [0.7, 1.3], [0.76, 1.2], [0.3, 1.1], [0.3, 0.001]], 24, SILVER[1] as Tone);
  for (const i of each(9)) bowl.bench('skin').ball(Math.cos(i * 2.4) * 0.7, 0.44, Math.sin(i * 2.4) * 0.7, 0.22, tone('#9a5a30'), 7, 5);
  const toy = room.place(undefined, [-10.2, 0, z(stop + 2)]);
  toy.bench('skin').ball(0, 1, 0, 1, RED[1] as Tone, 18, 12);
  toy.bench('skin').tube(ring(0, 1, 0, 1.01, 20), 0.1, 5, CREAM[1] as Tone, { closed: true });
  const shelf = room.place('right', [room.along('right', stop + 26), 0, 0]);
  sideboard(shelf.bench, 0, 1.6, 6, 3.6, 2.6, OAK);
  shelf.burn(onShelf(shelf.bench, -2.4, 2.4, 3.6, 1.8, ['candle', 'jar', 'mug']));
  framed(shelf.bench, 0, 8.4, 4.4, 3.3, sausage());
  portrait(room.place('left', [room.along('left', stop - 6), 0, 0]).bench, 0, 8.4, 3, 0, 0.05);
  const boar = room.place('left', [room.along('left', stop + 27), 0, 0]);
  trophy(boar.bench, boar.add, 0, 9, 1.4, 1);
  const chair = room.place('right', [room.along('right', stop - 4), 0, 2.6], -0.4);
  armchair(chair.bench, chair.add, 'cloth', RED[0] as Tone, 0.9);
  for (const [side, s] of [['right', stop + 6], ['left', stop + 2], ['left', stop + 30], ['right', stop + 38]] as const) sconce(site, room, side, room.along(side, s), 7.6, 26);
  site.lamp(room.place(undefined, [0, 9.6, z(stop + 14)]).at(0, 0, 0), '#ffb870', 44, 1, 0.05);
  site.lamp(room.place(undefined, [3, 7, z(his)]).at(0, 0, 0), '#ffc488', 30, 1.1, 0.05);
  fetches(site, steed, 6, [his, 5.2], stop + 43, dash.from, site.span('yard').to);
}

// ------------------------------------------------------------------------------- along the corridor

export function dash(site: LodgeSite): void {
  const zone = site.span('dash');
  const feast = site.span('feast');
  const flap = site.span('flap');
  const cliff = zone.from + 106;
  corridor(site, zone.from, cliff);
  hall(site, cliff, feast.from, feast.to);
  tunnel(site, flap.from, flap.to);
}

function corridor(site: LodgeSite, from: number, to: number): void {
  const room = site.room(from, to, 11, 15, { seen: [from - 60, to + 20], moonlit: true });
  const look: WallLook = { wood: DARK, panel: 4.6, paper: `plaster|${damask('#9a3a34')}`, bay: 12 };
  const panes = [16, 42, 70].map((s) => ({ at: from + s, wide: 7, low: 4, high: 12.4 }));
  room.floorboards(polished('parquet', 0.46), tone('#8a5a40'));
  room.carpet(`cloth|${runner('#b01c2c', 8)}`, 8, 1, room.long - 2);
  room.wall('left', look);
  room.wall('right', look, panes);
  room.ceiling(DARK, 11.5);
  const night = nightPane(-18, site.point(from + 130, 70, room.floor + 30), 5);
  for (const pane of panes) room.window('right', { ...pane, curtain: [RED[1], RED[0]] as Tone[], panes: [3, 4] }, DARK, night);
  for (const [i, s] of [8, 24, 42, 58, 78, 98].entries()) {
    const spot = room.place('left', [room.along('left', from + s), 0, 0]);
    if (i % 2) portrait(spot.bench, 0, 9.2, 3.6, i, 0.03 * Math.sin(i * 4));
    else {
      const stand = room.place('left', [room.along('left', from + s), 0.6, 1.8]);
      box(stand.bench('plaster'), 0, -0.6, 0, 0, 3, 2.8, STONES[1] as Tone, 0.14);
      knight(stand.bench, 7.4, nth([RED[1], GREEN[1]] as Tone[], i), i !== 2);
    }
  }
  for (const [s, side] of [[4, 'right'], [16, 'left'], [28, 'right'], [50, 'left'], [54, 'right'], [68, 'left'], [84, 'right'], [90, 'left'], [100, 'right']] as const) sconce(site, room, side, room.along(side, from + s), 8.4, s % 12 === 4 ? 30 : 0);
  for (const s of [14, 44, 72, 98]) site.lamp(room.place(undefined, [0, 10.6, -s]).at(0, 0, 0), '#ffb468', 42, 1, 0.06);
  const stag = room.place('right', [room.along('right', from + 92), 0, 0]);
  trophy(stag.bench, stag.add, 0, 9.4, 1.5, 4);
}

// ------------------------------------------------------------------------- the great hall once more

/** The same hall from the other side: down the stairs in its middle, along the table, to the fire and the sack. */
function hall(site: LodgeSite, cliff: number, table: number, end: number): void {
  const room = site.room(cliff, end, 18, 31, { seen: [cliff - 70, end + 14], floor: site.span('feast').floor });
  const look: WallLook = { wood: DARK, panel: 6.4, paper: `plaster|${damask('#9a6a3e')}`, bay: 14 };
  const at = (s: number): number => table + s;
  const z = (s: number): number => -(at(s) - cliff);
  const [high, steps, long, half] = [16, 38, 44, 8.6];
  const panes = [40, 92].map((s) => ({ at: at(s), wide: 9, low: 7, high: 25 }));
  room.floorboards(polished('parquet', 0.42), tone('#9a6440'));
  for (const x of [-9, 9]) room.carpet(`cloth|${runner('#b01c2c', 5)}`, 5, -z(20), -z(126), x);
  room.carpet(`cloth|${runner('#b01c2c', 8)}`, 8, long + 1, -z(6));
  room.carpet(`cloth|${runner('#b01c2c', 7)}`, 7, -z(122), room.long - 1);
  room.wall('left', look);
  room.wall('right', look, panes);
  room.ceiling(DARK, 14);
  const night = nightPane(-6, site.point(at(150), 90, 46), 6);
  for (const pane of panes) room.window('right', { ...pane, curtain: [RED[1], RED[0]] as Tone[], panes: [4, 7] }, DARK, night);
  room.wall('end', look, [{ at: 0, wide: 8, low: 0, high: 6 }]);
  // The stairs. Each step is as high as the way is there: it begins and ends softly.
  const flight = room.place();
  const [wood, cloth, gold] = [flight.bench('wood'), flight.bench('cloth'), flight.bench('gold')];
  const down = (k: number): number => site.ground(cliff + k * long) - room.floor;
  for (const i of each(steps)) {
    const deep = long / steps;
    const zz = -(i + 0.5) * deep;
    const top = down((i + 0.5) / steps) - 0.06;
    const next = Math.min(top - 0.1, down((i + 1.5) / steps));
    box(wood, 0, top - 0.3, top, zz, half * 2, deep + 0.16, OAK[1] as Tone, 0.06, i);
    box(wood, 0, next - 0.1, top - 0.26, zz - 0.05, half * 2, deep, DARK[3] as Tone, 0.02, i);
    box(cloth, 0, top, top + 0.05, zz, 5.6, deep + 0.18, RED[1] as Tone, 0);
    box(gold, 0, top, top + 0.1, zz - deep / 2 + 0.02, 5.8, 0.12, BRASS[1] as Tone, 0.03);
    for (const s of [-1, 1]) box(wood, s * (half + 0.1), 0, top - 0.1, zz, 0.5, deep, nth([OAK[2], OAK[0]] as Tone[], i), 0.05, i);
  }
  for (const side of ['left', 'right'] as const) {
    const rail = room.place(side, [0, 0, 18 - half]);
    // Even at both ends, and one slope in between.
    const cuts = [0.02, 0.12, 0.38, 0.64, 0.88, 1];
    for (const i of each(cuts.length - 1)) {
      const [k0, k1] = [cuts[i] as number, cuts[i + 1] as number];
      if (side === 'left') balustrade(rail.bench, k0 * long, k1 * long, down(k0) - 0.1, down(k1) - 0.1, 0);
      else balustrade(rail.bench, -k1 * long, -k0 * long, down(k1) - 0.1, down(k0) - 0.1, 0);
    }
    const s = side === 'left' ? -1 : 1;
    const edge = room.place(undefined, [s * (half + 18) * 0.5, 0, 0]);
    // What is left and right of the stairs on the upper floor.
    box(edge.bench('wood'), 0, high - 1, high, -1.6, 18 - half, 3.4, DARK[1] as Tone, 0.12, s);
    balustrade(edge.bench, -(18 - half) / 2 + 0.4, (18 - half) / 2 - 0.4, high, high, -3);
    for (const i of each(4)) box(edge.bench('wood'), -(18 - half) / 2 + (i + 0.5) * ((18 - half) / 4), 0, high - 0.9, -1.2, (18 - half) / 4 - 0.06, 0.5, nth(OAK, i), 0.12, i + s);
    banner(edge.bench, 0, 13, 4, 8.6, (s < 0 ? RED[1] : GREEN[1]) as Tone, -0.6);
  }

  // The fire on the left, and in front of it what she has been looking for all night.
  const s1 = 132;
  const hearth = room.place('left', [room.along('left', at(s1)), 0, 0]);
  const burning = fireplace(hearth.bench, hearth.add, 0, 9.4, 8.6, 31);
  const [fx, fy, fz] = burning.at;
  site.shine(room, fire(burning.wide, burning.tall), 'left', room.along('left', at(s1)) + fx, fy, fz);
  site.lamp(hearth.at(0, 4.4, 5.5), '#ff8a35', 54, 1.9, 0.34, 9);
  hearth.burn(onShelf(hearth.bench, -6.4, 6.4, 11.4, 2.6, ['candle', 'plate', 'pine', 'mug', 'plate', 'candle']));
  banner(hearth.bench, 0, 24, 5, 10.4, RED[1] as Tone, 3.8);
  const found = sack(1.25);
  const hold = new THREE.Group();
  hold.add(found);
  found.rotation.y = 0.9;
  site.loose(hold, [at(s1 + 1), -6.4, 0], cliff - 40, end + 10);
  site.lamp(site.point(at(s1), -4.6, 4.4), '#ffd890', 18, 0.9, 0, 5);
  let taken = false;
  site.on('sack', () => void (taken = true));
  site.tick(cliff - 40, end + 10, (now) => {
    // As if the letters could hardly wait.
    found.scale.setScalar(1.25 * (1 + 0.02 * Math.sin(now * 5)));
    if (taken) hold.visible = false;
  });

  for (const [s, side, arms, color] of [[24, 'left', true, GREEN[1]], [66, 'left', true, RED[1]], [66, 'right', false, GREEN[1]], [118, 'right', true, RED[1]], [104, 'left', false, GREEN[1]]] as const) {
    const base = room.place(side, [room.along(side, at(s)), 0, 2.2]);
    box(base.bench('plaster'), 0, 0, 1.4, 0, 3.8, 3.6, STONES[1] as Tone, 0.16);
    knight(room.place(side, [room.along(side, at(s)), 1.4, 2.2]).bench, 9, color as Tone, arms);
  }
  for (const [s, side, size, kind] of [[46, 'left', 2, 4], [84, 'left', 1.9, 2], [20, 'right', 1.9, 1], [146, 'right', 2, 0], [114, 'left', 1.6, 3]] as const) {
    const spot = room.place(side, [room.along(side, at(s)), 0, 0]);
    trophy(spot.bench, spot.add, 0, 11.4, size, kind);
  }
  for (const [s, side, kind, wide] of [[34, 'left', 2, 3.6], [74, 'left', 5, 4], [96, 'left', 1, 3.6], [152, 'left', 4, 3.8], [132, 'right', 3, 4], [6, 'left', 0, 4.2]] as const) portrait(room.place(side, [room.along(side, at(s)), 0, 0]).bench, 0, 11.4, wide, kind, 0.02 * Math.sin(s));
  for (const [s, side] of [[14, 'left'], [56, 'left'], [90, 'left'], [66, 'right'], [122, 'right'], [158, 'right']] as const) banner(room.place(side, [room.along(side, at(s)), 0, 0]).bench, 0, 24, 3.8, 9, nth([RED[1], GREEN[1]] as Tone[], Math.round(s / 20)), 0.7);
  for (const [s, side, turn] of [[142, 'left', -0.5], [122, 'left', 0.5], [140, 'right', 0.3]] as const) {
    const chair = room.place(side, [room.along(side, at(s)), 0, 2.8], turn);
    armchair(chair.bench, chair.add, 'cloth', RED[0] as Tone, 0.96);
  }
  const lamp = room.place('right', [room.along('right', at(148)), 0, 2.4]);
  const [lx, ly, lz] = lampTable(lamp.bench, 0, 0, 3.4, tone('#ffb860'));
  site.lamp(lamp.at(lx, ly, lz + 1), '#ffb45c', 26, 0.9, 0.05, 4);
  for (const [s, side] of [[2, 'left'], [2, 'right'], [40, 'left'], [54, 'right'], [78, 'left'], [80, 'right'], [108, 'left'], [106, 'right'], [158, 'left'], [150, 'right']] as const) sconce(site, room, side, room.along(side, at(s)), 9, s === 2 || s === 158 ? 30 : 0);
  for (const [s, y, k] of [[-30, 22, 1], [6, 18, 0.9], [34, 14, 0.95], [64, 14, 0.95], [94, 14, 0.95], [124, 14, 0.8], [156, 12, 0.8]] as const) site.lamp(room.place(undefined, [0, y, z(s)]).at(0, 0, 0), '#ffb060', 48, k, 0.06);
  for (const s of [-8, 44, 88, 132]) crown(room, z(s));

  // His own door in the great one: just as wide as a dachshund with a sack.
  const gate = room.place('end');
  const door = gate.bench('wood');
  for (const i of each(6)) {
    const x = -7.5 + i * 3;
    if (Math.abs(x) < 4) box(door, x, 6, 17, 0.5, 2.94, 0.7, nth(DARK, i), 0.12, i);
    else box(door, x, 0, 17, 0.5, 2.94, 0.7, nth(DARK, i), 0.12, i);
  }
  for (const y of [7.4, 15]) gate.bench('metal').beam([-8.6, y, 0.95], [8.6, y, 0.95], 0.8, 0.2, IRON[1] as Tone, 0.06);
  for (const s of [-1, 1]) {
    box(door, s * 9.8, 0, 18.6, 0.6, 1.8, 1.4, DARK[1] as Tone, 0.2, s);
    box(gate.bench('gold'), s * 4.2, 0, 6.2, 1, 0.4, 0.3, BRASS[1] as Tone, 0.08);
  }
  box(door, 0, 17, 19, 0.7, 21.4, 1.6, DARK[3] as Tone, 0.24, 5);
  box(gate.bench('gold'), 0, 6, 6.4, 1, 8.8, 0.3, BRASS[1] as Tone, 0.08);
  picture(gate.bench, `skin|${label('JEN PRO BUŘTA', '#7a1c22', '#f2cf86')}`, -2.6, 2.6, 7.9, 9.5, 1.12);
}

/** A great ring of candles below the ceiling. */
function crown(room: Room, z: number): void {
  const spot = room.place(undefined, [0, 22.6, z]);
  const iron = spot.bench('metal');
  const wood = spot.bench('wood');
  wood.tube(ring(0, 0, 0, 4, 36), 0.36, 8, DARK[1] as Tone, { closed: true });
  for (const i of each(4)) iron.tube([[Math.cos((i / 4) * TAU) * 4, 0.2, Math.sin((i / 4) * TAU) * 4], [0, 4.6, 0]], 0.08, 5, IRON[3] as Tone);
  iron.tube([[0, 4.6, 0], [0, 8.4, 0]], 0.1, 5, IRON[3] as Tone);
  const count = 14;
  for (const i of each(count)) {
    const [x, zz] = [Math.cos((i / count) * TAU) * 4, Math.sin((i / count) * TAU) * 4];
    spot.bench('gold').lathe([x, 0.3, zz], [0, 1, 0], [[0, 0.1], [0.08, 0.34], [0.14, 0.3]], 9, BRASS[1] as Tone);
    spot.bench('cap|matt').lathe([x, 0.4, zz], [0, 1, 0], [[0, 0.17], [0.9, 0.14], [0.9, 0.001]], 8, CREAM[1] as Tone);
    spot.burn([[x, 1.4, zz, 0.7]]);
  }
}

// ----------------------------------------------------------------------------------------- the way out

/** Through the thick wall. Cold air comes in from below the flap. */
function tunnel(site: LodgeSite, from: number, to: number): void {
  const room = site.room(from, to, 4.4, 6, { seen: [from - 60, to + 12] });
  room.floorboards('paving', tone('#a89a94'));
  room.carpet(`bark|still`, 5, 2, room.long - 2, 0, false);
  for (const side of ['left', 'right'] as const) {
    const pieces = Math.round(room.long / 6);
    for (const i of each(pieces)) {
      const [x0, x1] = [(i * room.long) / pieces, ((i + 1) * room.long) / pieces];
      masonry(room.place(side).bench('plaster'), side === 'left' ? x0 : -x1, side === 'left' ? x1 : -x0, 0, 6, 0.1, 0.4, { course: 1.5, tones: [STONES[0], STONES[2], STONES[1]] as Tone[] });
    }
  }
  room.ceiling(OAK, 6, false);
  for (const i of each(4)) for (const s of [-1, 1]) room.place().bench('wood').beam([s * 4.2, 3.4, -(3 + i * 6)], [s * 1.6, 5.8, -(3 + i * 6)], 0.6, 0.6, nth(OAK, i), 0.1, i);
  // Hooks with small coats for dogs, and a lantern.
  for (const [x, color] of [[5, RED[1]], [8, GREEN[1]]] as const) {
    const hook = room.place('left', [x, 3.8, 0.3]);
    hook.bench('gold').tube([[0, 0.2, 0], [0, 0, 0.3], [0, 0.3, 0.4]], 0.05, 5, BRASS[1] as Tone);
    hook.bench('cloth').lathe([0, -1.9, 0.35], [0, 1, 0], [[0, 0.7], [1, 0.55], [1.8, 0.2], [2, 0.05]], 12, color as Tone, (_t, a) => 1 + 0.1 * Math.sin(a * 5));
  }
  const lamp = room.place(undefined, [0, 5, -room.long / 2]);
  lamp.burn([[0, 0, 0, 1]]);
  site.lamp(lamp.at(0, -0.4, 0), '#ffb060', 24, 1, 0.1, 3);
  // The flap itself, hung on rings. It swings when somebody has gone through.
  const flap = made((bench) => {
    const wood = bench('wood');
    for (const i of each(4)) box(wood, -3 + i * 2, -5.6, 0, 0, 1.96, 0.36, nth([RED[1], RED[0]] as Tone[], i), 0.08, i);
    for (const y of [-1, -4.6]) box(bench('metal'), 0, y - 0.3, y + 0.3, 0.05, 8, 0.44, IRON[1] as Tone, 0.05);
    const gold = bench('gold');
    // A paw.
    for (const s of [-1, 1]) {
      gold.ball(0, -3.1, s * 0.22, [0.7, 0.55, 0.1], BRASS[1] as Tone, 14, 9);
      for (const k of [-1.5, -0.5, 0.5, 1.5]) gold.ball(k * 0.42, -2.3 + 0.16 * Math.abs(k), s * 0.22, [0.2, 0.28, 0.1], BRASS[1] as Tone, 9, 7);
    }
  });
  const hold = new THREE.Group();
  hold.add(flap);
  site.loose(hold, [to - 0.6, 0, 5.8], from - 60, to + 40);
  let swing = 0;
  let speed = 0;
  let before = 0;
  site.tick(from - 60, to + 40, (now, dt, round) => {
    const { s } = round.body;
    if (before < to - 2.4 && s >= to - 2.4) speed = 7;
    before = s;
    speed += (-34 * Math.sin(swing) - 1.5 * speed) * dt;
    swing += speed * dt;
    flap.rotation.x = Math.max(-1.45, Math.min(1.45, swing)) + 0.03 * Math.sin(now * 1.7);
  });
}
