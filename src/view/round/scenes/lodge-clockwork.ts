import * as THREE from 'three';

import type { Point, Tone } from '../../mesher';
import { group, type PieceMaker } from '../pieces';
import { tone } from '../shapes';
import type { DangerMaker } from '../things';
import { cog, cuckooClock, face, grandfather, pendulum as swinging, tell, type Ticking } from './lodge-clocks';
import { armchair, halberd as weapon, knight as armour, lampTable, onShelf, sideboard } from './lodge-furniture';
import { alive, BLUE, box, BRASS, COPPER, CREAM, curved, damask, DARK, each, GREEN, IRON, made, mix, nightPane, nth, OAK, PINE, RED, ring, runner, STEEL, STONES, TAU } from './lodge-kit';
import type { LodgeSite } from './lodge-site';
import { banner, polished, portrait, type WallLook } from './lodge-rooms';

/** The corridor of the knights in the moonlight, and the big clock from inside. */

const PLUMES = [RED[1], BLUE[1], GREEN[3], BRASS[1]] as Tone[];

// ------------------------------------------------------------------------------------- dangers

/** A knight who is tired: his halberd falls across the carpet, and he lifts it again. He stands on the side of the wall. */
export const halberd: DangerMaker = (d) => {
  const side = d.x < 0 ? 1 : -1;
  const [, half] = d.size;
  const root = new THREE.Group();
  const inner = new THREE.Group();
  inner.rotation.y = side > 0 ? 0 : Math.PI;
  root.add(inner);
  const low = -d.size[2];
  const stand = made((bench) => {
    box(bench('plaster'), 0, 0, 0.5, 0, 3.4, 3.4, STONES[1] as Tone, 0.12);
  });
  const body = made((bench) => armour(bench, 7.4, nth(PLUMES, d.id), false));
  body.position.y = 0.5;
  const figure = group(stand, body);
  figure.rotation.y = Math.PI / 2;
  figure.position.set(-half - 2, low, 0);
  const arm = made((bench) => weapon(bench, 0, 0, half * 2 + 1.3, 1.45));
  arm.position.set(-half - 0.7, low + 0.5, 0.2);
  inner.add(figure, arm);
  let angle = 0;
  let speed = 0;
  return {
    root,
    update: (power, _turn, now, dt) => {
      const step = Math.min(dt, 0.033);
      if (power === 2) {
        // It falls, and rings on the floor.
        speed += 34 * step;
        angle += speed * step;
        if (angle > 1.5) {
          angle = 1.5;
          speed *= -0.28;
        }
      } else {
        const goal = power > 0 ? 0.1 + 0.07 * Math.sin(now * 34) * power : 0;
        speed = 0;
        angle += (goal - angle) * (1 - Math.exp(-step * 3.4));
      }
      arm.rotation.z = -angle;
      body.rotation.z = 0.05 * Math.sin(angle);
    },
  };
};

/** A dummy for knights who want to practise. Whoever hits its shield gets the sack in his back. */
export const quintain: DangerMaker = (d) => {
  const [long] = d.size;
  const root = made((bench) => {
    const wood = bench('wood');
    const cloth = bench('cloth');
    wood.lathe([0, -1.1, 0], [0, 1, 0], [[0, 1.3], [0.12, 1.3], [0.2, 0.4], [1, 0.34], [2.6, 0.3]], 14, OAK[0] as Tone);
    wood.beam([-long, 0, 0], [long, 0, 0], 0.5, 0.5, OAK[1] as Tone, 0.1);
    for (const [x, k] of [[-long * 0.55, 0], [long * 0.55, 1], [-long * 0.86, 1], [long * 0.8, 0]] as const) box(cloth, x, -0.29, 0.29, 0, 0.7, 0.62, nth([RED[1], CREAM[1]] as Tone[], k), 0.05);
    // The body of straw with a bucket on its head.
    cloth.lathe([0, 1.3, 0], [0, 1, 0], curved([[0, 0.5], [0.5, 0.95], [1.4, 1.05], [2, 0.6], [2.3, 0.34]]), 14, PINE[1] as Tone, (t, a) => 1 + 0.05 * Math.sin(a * 11 + t * 9));
    cloth.tube(ring(0, 2, 0, 1.02, 16), 0.11, 5, RED[2] as Tone, { closed: true });
    bench('metal').lathe([0, 3.5, 0], [0, 1, 0], [[0, 0.72], [0.06, 0.76], [1.25, 0.58], [1.26, 0.001]], 16, STEEL[1] as Tone);
    bench('metal').tube(each(9).map((i): Point => [Math.cos((i / 8) * Math.PI) * 0.7, 3.5 - Math.sin((i / 8) * Math.PI) * 0.5, 0.3]), 0.05, 5, STEEL[2] as Tone);
    for (const s of [-1, 1]) bench('skin').ball(s * 0.24, 4.2, 0.62, [0.1, 0.13, 0.05], IRON[2] as Tone, 8, 6);
    bench('skin').tube([[-0.26, 3.86, 0.68], [0, 3.74, 0.72], [0.26, 3.86, 0.68]], 0.04, 5, IRON[2] as Tone);
    // A shield at one end of the beam, a sack of flour at the other.
    const m = bench('skin');
    m.lathe([-long + 0.1, 0.1, 0.36], [0, 0, 1], [[0, 1.15], [0.12, 1.15], [0.2, 0.9], [0.22, 0.001]], 22, (t) => (t > 0.5 ? RED[1] as Tone : CREAM[1] as Tone));
    bench('gold').ball(-long + 0.1, 0.1, 0.62, 0.26, BRASS[1] as Tone, 10, 7);
    cloth.lathe([long - 0.2, -0.95, 0], [0, 1, 0], curved([[0, 0.3], [0.2, 0.62], [0.8, 0.6], [1.2, 0.24], [1.4, 0.32]]), 12, CREAM[2] as Tone);
  });
  return { root };
};

/** A golden disc on a rod that hangs from the ceiling, 20 units above. */
export const pendulum: DangerMaker = (d) => {
  const long = 20;
  const root = new THREE.Group();
  const rod = swinging(long, d.size[0] * 1.02);
  const hold = new THREE.Group();
  rod.position.y = long;
  hold.add(rod);
  root.add(hold);
  const { move } = d;
  return {
    root,
    update: (_power, _turn, now) => {
      if (!move) return;
      const dx = (move.x ?? 0) * Math.sin((now / move.period + (move.phase ?? 0)) * TAU);
      hold.rotation.z = Math.atan2(dx, long);
    },
  };
};

// ------------------------------------------------------------------------------- what she climbs

/** A knight who does not mind being climbed. */
export const knight: PieceMaker = (solid) => {
  const tall = solid.top - Math.max(solid.bottom, solid.top - 9);
  const body = made((bench) => {
    armour(bench, (tall - 0.8) * 1.02, BLUE[1] as Tone, true);
  });
  body.position.y = -tall + 0.8;
  const base = made((bench) => {
    box(bench('plaster'), 0, -tall, -tall + 0.8, 0, 3.6, 3.4, STONES[1] as Tone, 0.14);
    // His plume is worn flat: she is not the first one up here.
    bench('metal').lathe([0, -0.2, 0], [0, 1, 0], [[0, 0.7], [0.12, 0.92], [0.2, 0.9], [0.2, 0.001]], 18, STEEL[1] as Tone);
  });
  body.rotation.y = 0.35;
  return group(body, base);
};

/** A cogwheel that lies level and hangs on three chains: it goes up and down with the weights of the clock. */
export const cogplate: PieceMaker = (solid) => {
  const r = Math.min(solid.halfX, solid.halfS) * 1.1;
  const wheel = made((bench) => {
    cog(bench('gold'), 0, 0, 0, r, 0.42, 18, BRASS, 6);
    const m = bench('metal');
    m.lathe([0, 0, 0.12], [0, 0, 1], [[0, r * 0.84], [0.08, r * 0.82], [0.09, 0.001]], 30, (t) => (t > 0.5 ? BRASS[2] as Tone : BRASS[0] as Tone));
    for (const i of each(6)) m.beam([Math.cos((i / 6) * TAU) * r * 0.2, Math.sin((i / 6) * TAU) * r * 0.2, 0.2], [Math.cos((i / 6) * TAU) * r * 0.78, Math.sin((i / 6) * TAU) * r * 0.78, 0.2], 0.24, 0.05, BRASS[1] as Tone, 0.02);
  });
  wheel.rotation.x = -Math.PI / 2;
  wheel.position.y = -0.24;
  const chains = made((bench) => {
    const m = bench('metal');
    for (const i of each(3)) {
      const a = (i / 3) * TAU + Math.PI / 6;
      m.tube([[Math.cos(a) * r * 0.9, 0, Math.sin(a) * r * 0.9], [Math.cos(a) * r * 0.42, 3.4, Math.sin(a) * r * 0.42], [0, 6, 0]], 0.075, 5, IRON[3] as Tone);
    }
    for (const i of each(34)) m.tube(ring(0, 0, 0, 0.24, 8).map(([x, , z]): Point => (i % 2 ? [x * 0.7, 6.2 + i * 0.72 + z * 1.7, 0] : [0, 6.2 + i * 0.72 + z * 1.7, x * 0.7])), 0.06, 4, IRON[3] as Tone, { closed: true });
    bench('gold').lathe([0, 5.7, 0], [0, 1, 0], [[0, 0.1], [0.1, 0.4], [0.4, 0.44], [0.6, 0.1]], 12, BRASS[1] as Tone);
  });
  return group(wheel, chains);
};

/** A landing of boards in an iron frame. */
export const cogfloor: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const wheel = made((bench) => cog(bench('gold'), 0, 0, 0, 3.4, 0.5, 20, [COPPER[0], COPPER[1], COPPER[2], BRASS[1]] as Tone[], 5));
  wheel.position.set(0, -4.2, 0.6);
  const root = group(
    wheel,
    made((bench) => {
      const n = 6;
      for (const i of each(n)) box(bench('wood'), mix(-w + w / n, w - w / n, i / (n - 1)), -0.24, 0, 0, (w * 2) / n - 0.05, d * 2, nth(OAK, i * 3), 0.06, i * 2);
      const iron = bench('metal');
      for (const s of [-1, 1]) {
        box(iron, s * w, -0.66, 0.02, 0, 0.3, d * 2 + 0.3, IRON[1] as Tone, 0.06);
        box(iron, 0, -0.66, 0.02, s * d, w * 2, 0.3, IRON[1] as Tone, 0.06);
        iron.beam([s * (w - 0.2), -0.5, -d], [s * (w + 3), -7, -d - 0.6], 0.4, 0.4, IRON[0] as Tone, 0.08);
        iron.beam([s * (w - 0.2), -0.5, d], [s * (w + 3), -7, d + 0.6], 0.4, 0.4, IRON[0] as Tone, 0.08);
      }
    }),
  );
  return alive(root, [wheel], (_now, dt) => void (wheel.rotation.z += dt * 0.5));
};

/** One arm of the anchor that lets the wheel go on tooth by tooth. */
export const anchor: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  return made((bench) => {
    const gold = bench('gold');
    box(gold, 0, -0.5, 0, 0, w * 2, d * 2, BRASS[0] as Tone, 0.2);
    box(bench('metal'), 0, 0, 0.03, 0, w * 1.7, d * 1.7, BRASS[2] as Tone, 0.02);
    for (const i of each(16)) gold.ball(Math.cos((i / 16) * TAU) * w * 0.72, 0.05, Math.sin((i / 16) * TAU) * d * 0.72, 0.09, BRASS[3] as Tone, 7, 5);
    const s = solid.x < 0 ? -1 : 1;
    gold.tube([[s * (w - 0.3), -0.2, 0], [s * (w + 1.6), 2.6, 0], [s * (w + 0.4), 7, 0], [0, 10, 0]], (t) => 0.42 - 0.1 * t, 9, BRASS[1] as Tone);
    gold.ball(0, 10.2, 0, 0.7, BRASS[0] as Tone, 12, 9);
  });
};

/** Where the cuckoo lives. */
export const cuckooloft: PieceMaker = (solid) => {
  const { halfX: w, halfS: d } = solid;
  const bird = made((bench) => {
    const m = bench('skin');
    m.lathe([0, 0.5, 0], [0, 1, 0], curved([[0, 0.3], [0.3, 0.85], [1.1, 1.05], [1.9, 0.72], [2.3, 0.6], [2.8, 0.66], [3.3, 0.42], [3.45, 0.001]]), 18, (t) => (t < 0.45 ? tone('#d8c4a0') : tone('#4a86a8')), (t, a) => 1 + (t < 0.6 ? 0.1 * Math.max(0, Math.cos(a)) : 0));
    for (const s of [-1, 1]) {
      m.tube([[s * 0.8, 2, 0.1], [s * 1.12, 1.3, -0.2], [s * 0.8, 0.6, -1]], (t) => 0.4 * Math.sin(0.5 + t * 2.3) + 0.04, 8, tone('#34657f'));
      m.ball(s * 0.36, 3.2, 0.42, 0.17, CREAM[3] as Tone, 9, 7);
      m.ball(s * 0.39, 3.21, 0.54, 0.09, IRON[2] as Tone, 7, 5);
    }
    bench('gold').lathe([0, 3, 0.5], [0, 0.1, 1], [[0, 0.24], [0.3, 0.17], [0.85, 0.001]], 9, BRASS[1] as Tone);
    // It sits on a spring.
    bench('metal').tube(each(40).map((i): Point => [Math.cos(i * 0.9) * 0.42, i * 0.014, Math.sin(i * 0.9) * 0.42]), 0.06, 5, STEEL[1] as Tone);
    m.tube([[0, 1, -0.8], [0, 0.7, -1.7], [0, 0.9, -2.2]], (t) => 0.34 - 0.14 * t, 7, tone('#34657f'));
  });
  bird.position.set(w - 1.2, 0, -d + 2.4);
  bird.rotation.y = -0.6;
  const root = group(
    bird,
    made((bench) => {
      const n = 6;
      for (const i of each(n)) box(bench('wood'), mix(-w + w / n, w - w / n, i / (n - 1)), -0.3, 0, 0, (w * 2) / n - 0.05, d * 2, nth(PINE, i * 3), 0.07, i * 2);
      for (const s of [-1, 1]) {
        box(bench('wood'), s * w, -0.7, 0.2, 0, 0.36, d * 2 + 0.2, RED[1] as Tone, 0.08);
        for (const k of each(4)) box(bench('wood'), s * w, 0.2, 1.7, mix(d - 0.3, -d + 0.3, k / 3), 0.24, 0.24, PINE[2] as Tone, 0.05, k);
        box(bench('wood'), s * w, 1.6, 1.85, 0, 0.34, d * 2, RED[1] as Tone, 0.08);
      }
    }),
  );
  // It bows and calls, three times in a row.
  return alive(root, [bird], (now) => {
    const t = now % 6;
    bird.rotation.x = t < 3 ? 0.42 * Math.max(0, Math.sin(t * TAU)) : 0;
    bird.position.y = 0.05 * Math.sin(now * 9) * (t < 3 ? 1 : 0.2);
  });
};

// ------------------------------------------------------------------------------------ the rooms

export function armoury(site: LodgeSite): void {
  const zone = site.span('armoury');
  const room = site.room(zone.from, zone.to, 11.4, 15.6, { seen: [zone.from - 74, zone.to + 34], moonlit: true });
  const look: WallLook = { wood: OAK, panel: 3.2, paper: 'plaster', tint: tone('#a3acc2'), pilasters: false };
  const at = (s: number): number => zone.from + s;
  const panes = each(6).map((i) => ({ at: at(12 + i * 19.6), wide: 6.6, low: 3.2, high: 12.6 }));
  room.floorboards(polished('parquet', 0.5), tone('#8a6448'));
  room.carpet(`cloth|${runner('#2c4a90', 6)}`, 6, 1, room.long - 1);
  room.wall('left', look);
  room.wall('right', look, panes);
  room.ceiling(DARK, 9.8, false);
  const night = nightPane(-18, site.point(at(150), 60, room.floor + 34), 5);
  for (const pane of panes) room.window('right', { ...pane, panes: [3, 5] }, OAK, night);
  // Ribs of stone that meet in a point above the carpet.
  const ribs = room.place();
  for (const i of each(12)) {
    const z = -(2.4 + i * 9.8);
    if (z < -room.long + 1) continue;
    for (const s of [-1, 1]) {
      const line = each(9).map((k): Point => {
        const a = (k / 8) * (Math.PI / 2);
        return [s * (11 * Math.cos(a) ** 0.85), 5 + 10.2 * Math.sin(a), z];
      });
      ribs.bench('plaster').tube(line, 0.55, 7, nth([STONES[1], STONES[0]] as Tone[], i));
      box(ribs.bench('plaster'), s * 11, 0, 5.2, z, 1.1, 1.3, STONES[3] as Tone, 0.16, i);
      box(ribs.bench('plaster'), s * 10.9, 4.9, 5.7, z, 1.5, 1.7, STONES[1] as Tone, 0.14, i);
    }
  }
  // Shields, banners and small flames on the dark side.
  for (const i of each(6)) {
    const s = 12 + i * 19.6;
    const spot = room.place('left', [room.along('left', at(s)), 0, 0]);
    if (i % 2) banner(spot.bench, 0, 12.6, 3.4, 7.2, nth([RED[1], BLUE[1], GREEN[1]] as Tone[], i), 0.5);
    else {
      const m = spot.bench('metal');
      for (const k of [-1, 1]) m.beam([k * 2.3, 5.4, 0.2], [-k * 2.3, 11.2, 0.2], 0.3, 0.1, STEEL[0] as Tone, 0.03);
      spot.bench('skin').lathe([0, 8.4, 0.3], [0, 0, 1], [[0, 1.7], [0.1, 1.7], [0.3, 1.2], [0.36, 0.001]], 24, (t) => (t < 0.4 ? CREAM[1] as Tone : nth([RED[1], BLUE[1], GREEN[1]] as Tone[], i / 2)));
      spot.bench('gold').ball(0, 8.4, 0.62, 0.4, BRASS[1] as Tone, 11, 8);
    }
  }
  for (const i of each(6)) {
    const s = 21 + i * 19.6;
    const spot = room.place('left', [room.along('left', at(s)), 0, 0]);
    spot.bench('metal').tube([[0, 7, 0.1], [0, 6.8, 0.9], [0, 7.6, 1.2]], 0.11, 6, IRON[3] as Tone);
    spot.bench('metal').lathe([0, 7.5, 1.2], [0, 1, 0], [[0, 0.2], [0.2, 0.36], [0.5, 0.4], [0.46, 0.3], [0.2, 0.001]], 10, IRON[1] as Tone);
    spot.burn([[0, 8.2, 1.2, 1.5]]);
    site.lamp(spot.at(0, 8.4, 2), '#ff9a44', 32, 1.1, 0.24, 4);
  }
}

export function clockwork(site: LodgeSite): void {
  const zone = site.span('clockwork');
  const shop = site.span('clocks');
  const from = zone.from;
  const at = (s: number): number => from + 14 + s;
  const [front, back] = [at(30), at(87)];
  const room = site.room(from, shop.to, 17, 36, { seen: [from - 60, shop.to + 16] });
  const warm: WallLook = { wood: DARK, panel: 6, paper: `plaster|${damask('#5c7a62')}`, bay: 14 };
  const works: WallLook = { wood: [OAK[0], OAK[2], DARK[1], OAK[1]] as Tone[], panel: 0, paper: 'wood', tint: OAK[2] as Tone, bay: 9 };
  room.floorboards(polished('parquet', 0.35), tone('#8f6242'));
  room.carpet(`cloth|${runner('#7a2a1c', 6)}`, 6, 0, 40);
  room.carpet(`cloth|${runner('#7a2a1c', 6)}`, 6, 132, room.long - 2);
  room.wall('back', { ...warm, panel: 5 }, [{ at: 0, wide: 22.8, low: 0, high: 15.6 }]);
  room.ceiling(DARK, 12);
  for (const side of ['left', 'right'] as const) {
    room.wall(side, warm, [], { from: 0, to: front - from });
    room.wall(side, works, [], { from: front - from, to: back - from });
    room.wall(side, warm, [], { from: back - from, to: room.long });
  }
  room.wall('end', warm, [{ at: 0, wide: 12.6, low: 0, high: 11.4 }]);
  room.doorway('end', 0, 12.6, 11.4, DARK);

  // The front of the clock: two carved pillars, and the dial above them.
  const face1 = room.place(undefined, [0, 0, -(front - from)]);
  const wood = face1.bench('wood');
  for (const s of [-1, 1]) {
    box(wood, s * 15, 0, 15.4, 0, 4.4, 3, DARK[1] as Tone, 0.2, s);
    box(wood, s * 14.6, 0.6, 14.4, 1.4, 2.4, 0.6, DARK[3] as Tone, 0.2, s + 4);
    face1.bench('gold').lathe([s * 13.4, 0.2, 1.5], [0, 1, 0], curved([[0, 0.8], [0.6, 0.9], [1.2, 0.5], [7, 0.42], [13, 0.5], [13.6, 0.9], [14.4, 0.8]]), 16, BRASS[0] as Tone);
  }
  box(wood, 0, 15.2, 16.8, 0.1, 34, 3.4, DARK[0] as Tone, 0.2, 7);
  box(wood, 0, 16.7, 36, -0.2, 34, 2.4, DARK[2] as Tone, 0.2, 8);
  box(face1.bench('gold'), 0, 16.5, 16.8, 1.9, 33, 0.3, BRASS[1] as Tone, 0.08);
  const ticking: Ticking[] = [];
  const dial = made((bench, add) => {
    const { hour, minute } = face(bench, 0, 0, 0, 7.4);
    add(hour, minute);
    box(bench('gold'), 0, -8.4, 8.4, -0.3, 17.4, 0.3, BRASS[2] as Tone, 0.1);
    for (const x of [-1, 1]) for (const y of [-1, 1]) bench('gold').lathe([x * 7.6, y * 7.4, 0], [0, 0, 1], [[0, 0.9], [0.2, 0.7], [0.3, 0.001]], 5, BRASS[1] as Tone);
    ticking.push({ hour, minute });
  });
  const [soon, late] = [from - 60, shop.to + 16];
  site.loose(dial, [front - 1.2, 0, room.floor + 26], soon, late);

  // Behind it everything turns.
  const wheels: { mesh: THREE.Object3D; speed: number }[] = [];
  const set = (s: number, x: number, y: number, turn: number, r: number, teeth: number, speed: number, tones: readonly Tone[]): void => {
    const mesh = made((bench) => cog(bench('gold'), 0, 0, 0, r, 0.7, teeth, tones, 5));
    const hold = group(group(mesh));
    (hold.children[0] as THREE.Object3D).rotation.y = turn;
    site.loose(hold, [at(s), x, room.floor + y], soon, late);
    wheels.push({ mesh, speed });
  };
  const steel = [STEEL[2], STEEL[0], IRON[1], STEEL[1]] as Tone[];
  const copper = [COPPER[0], COPPER[1], COPPER[2], COPPER[3]] as Tone[];
  for (const [s, x, y, r, teeth, speed, kind] of [[40, -16, 9, 5.4, 26, 0.24, 0], [48.6, -15.6, 14.6, 4, 20, -0.31, 1], [57, -16, 21, 6.4, 32, 0.2, 2], [68, -15.6, 12, 5, 24, -0.25, 0], [78, -16, 20, 4.4, 22, 0.29, 1], [38, 16, 17, 5, 24, 0.26, 1], [47, 15.6, 9.6, 4.6, 22, -0.28, 2], [58, 16, 13.6, 6, 30, 0.21, 0], [69, 15.6, 22, 5.6, 28, -0.23, 2], [79, 16, 11, 4.8, 24, 0.27, 0]] as const) set(s, x, y, x < 0 ? Math.PI / 2 : -Math.PI / 2, r, teeth, speed, nth([BRASS, copper, steel], kind));
  for (const [s, x, y, r, teeth, speed, kind] of [[58, 9.4, 25, 5.2, 26, 0.22, 0], [63, -10, 28, 4.4, 22, -0.26, 1], [84, 10.6, 25, 5, 24, -0.24, 0], [84, -10.8, 26, 5.6, 28, 0.21, 2], [84.4, 10, 14.6, 4.2, 20, 0.3, 1]] as const) set(s, x, y, 0, r, teeth, speed, nth([BRASS, copper, steel], kind));
  const inside = room.place();
  for (const [s, x, low] of [[46, -9.6, 14], [54, 10.4, 6], [66, 11.4, 16], [75, -11, 8]] as const) {
    const z = -(at(s) - from);
    inside.bench('metal').tube([[x, low + 4, z], [x, 36, z]], 0.12, 5, IRON[3] as Tone);
    inside.bench('metal').lathe([x, low, z], [0, 1, 0], curved([[0, 0.3], [0.2, 1.3], [0.6, 1.5], [3.4, 1.5], [3.8, 1.3], [4.1, 0.3]]), 18, (t) => nth([IRON[1], BRASS[0], IRON[1], IRON[1], BRASS[0], IRON[1]] as Tone[], Math.floor(t * 5.9)));
  }
  // Rings on the floor show where the wheels come down.
  for (const [s, x] of [[38.6, -3], [47.6, 3]] as const) inside.bench('gold').lathe([x, 0.01, -(at(s) - from)], [0, 1, 0], [[0, 3.3], [0.06, 3.26], [0.06, 2.9], [0, 2.86]], 34, BRASS[1] as Tone);

  // The back of the clock, with the door of the cuckoo high up.
  const boards = room.place(undefined, [0, 0, -(back - from)]);
  const plank = (x0: number, x1: number, y0: number, y1: number): void => {
    const n = Math.max(1, Math.round((x1 - x0) / 2.6));
    for (const i of each(n)) box(boards.bench('wood'), mix(x0, x1, (i + 0.5) / n), y0, y1, 0, (x1 - x0) / n - 0.05, 0.7, nth(OAK, i * 3 + Math.round(x0)), 0.08, i * 1.7 + x0);
  };
  plank(-17, -4.6, 13, 36);
  plank(4.6, 17, 13, 36);
  plank(-4.6, 4.6, 13, 19.4);
  plank(-4.6, 4.6, 30, 36);
  for (const s of [-1, 1]) {
    plank(Math.min(s * 12.8, s * 17), Math.max(s * 12.8, s * 17), 0, 13);
    boards.bench('wood').beam([s * 5.4, 28.4, 0.6], [0, 32.4, 0.6], 0.9, 1.6, RED[1] as Tone, 0.14);
    box(boards.bench('wood'), s * 4.9, 19.4, 29, 0.4, 0.8, 1.2, PINE[1] as Tone, 0.12, s);
    // The doors have flown open to both sides.
    box(boards.bench('wood'), s * 5.3, 20.2, 28.4, -2.4, 0.4, 4, GREEN[1] as Tone, 0.12, s + 3);
  }
  box(boards.bench('wood'), 0, 12.6, 13.4, 0.2, 34, 1.4, DARK[0] as Tone, 0.14, 3);

  site.tick(soon, late, (now, dt) => {
    for (const each1 of ticking) tell(each1, now, new Date());
    for (const { mesh, speed } of wheels) mesh.rotation.z += speed * dt * (0.72 + 0.5 * Math.max(0, Math.sin(now * TAU))) * 1.6;
  });

  // Before the clock: small brothers of it. Behind it: the workshop.
  const wall = (side: 'left' | 'right', s: number) => room.place(side, [room.along(side, s), 0, 0]);
  for (const [i, [side, s]] of ([['left', at(4)], ['right', at(8)], ['left', at(18)], ['right', at(21)]] as const).entries()) {
    const spot = room.place(side, [room.along(side, s), 0, 2]);
    ticking.push(grandfather(spot.bench, (o) => spot.add(o), 4, 3, 12.5 + (i % 2), i % 2 ? OAK : DARK));
  }
  for (const i of each(22)) {
    const side = i % 2 ? 'left' : 'right';
    const s = back + 6 + i * 3.7;
    if (s > shop.to - 6) continue;
    const spot = wall(side, s);
    cuckooClock(spot.bench, 0, 11.6 + 5.4 * ((i * 0.618) % 1) + (i % 4 > 1 ? 7 : 0), 0, 1.5 + 0.9 * ((i * 0.37) % 1), i);
  }
  const bench = wall('right', shop.from + 26);
  sideboard(bench.bench, 0, 2.4, 12, 4, 4, OAK);
  bench.burn(onShelf(bench.bench, -5.4, 5.4, 4, 2.6, ['jar', 'candle', 'mug', 'jar']));
  cog(bench.bench('gold'), 1.6, 5.2, 3, 1.1, 0.2, 14, BRASS, 5);
  cog(bench.bench('gold'), -2.4, 5, 3.2, 0.9, 0.2, 12, copper, 4);
  for (const s of [shop.from - 14, shop.from + 12]) {
    const spot = room.place('left', [room.along('left', s), 0, 2.2]);
    ticking.push(grandfather(spot.bench, (o) => spot.add(o), 4.2, 3.2, 13.6, DARK));
  }
  const seat = room.place('left', [room.along('left', shop.from + 24), 0, 2.6], 0.4);
  armchair(seat.bench, seat.add, 'cloth', GREEN[1] as Tone, 0.9);
  for (const [s, y, r, k] of [[at(10), 13, 52, 1.1], [at(44), 9, 40, 0.9], [at(60), 26, 46, 1.1], [at(78), 24, 40, 1], [back + 26, 15, 54, 1.2], [shop.from + 22, 13, 48, 1]] as const) {
    const spot = room.place(undefined, [0, y, -(s - from)]);
    site.lamp(spot.at(0, 0, 0), '#ffba6a', r, k, 0.05);
  }
  for (const s of [at(12), back + 26, shop.from + 26]) {
    const spot = room.place(undefined, [0, 24, -(s - from)]);
    spot.bench('metal').tube([[0, 0.8, 0], [0, 12, 0]], 0.07, 5, BRASS[2] as Tone);
    spot.bench('glow').ball(0, 0, 0, 1, tone('#a8702c'), 14, 10);
    spot.bench('gold').lathe([0, 0.7, 0], [0, 1, 0], [[0, 0.7], [0.2, 0.6], [0.5, 0.16]], 14, BRASS[1] as Tone);
  }
  portrait(wall('left', shop.from + 10).bench, 0, 21, 4, 4, 0.03);
  nook(site);
}


/** A small corridor around the corner. */
function nook(site: LodgeSite): void {
  const { from, to } = site.span('nook');
  const room = site.room(from, to, 7.8, 12, { seen: [from - 50, to + 20] });
  const look: WallLook = { wood: DARK, panel: 4.6, paper: `plaster|${damask('#5c7a62')}`, bay: 9 };
  room.floorboards(polished('parquet', 0.35), tone('#8f6242'));
  room.carpet(`cloth|${runner('#7a2a1c', 5)}`, 5, 0, room.long);
  room.wall('left', look);
  room.wall('right', look);
  room.ceiling(DARK, 7);
  for (const [side, s, kind] of [['left', 8, 1], ['right', 14, 5], ['left', 20, 2]] as const) portrait(room.place(side, [room.along(side, from + s), 0, 0]).bench, 0, 7.8, 2.7, kind, 0.02 * (kind - 2));
  const table = room.place('right', [room.along('right', from + 23), 0, 1.2]);
  const [x, y, z] = lampTable(table.bench, 0, 0, 2.8, new THREE.Color('#ffb860'), 1.1);
  site.lamp(table.at(x, y, z + 1), '#ffb45c', 26, 1, 0.05, 3);
  site.lamp(room.place(undefined, [0, 9, -6]).at(0, 0, 0), '#ffb45c', 24, 0.7);
}

