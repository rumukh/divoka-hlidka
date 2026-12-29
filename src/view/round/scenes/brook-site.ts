import * as THREE from 'three';

import { banner, boardwalk, den, flags, gantry, lamppost, pile, RAIL, railway, type Site, stand } from './brook-build';
import { cabin } from './brook-dam';
import { rill } from './brook-water';

/** The places of the beavers: the crest of the great dam, the new dam at the end of the lake, and the workshop. */

/** Logs and sticks on both sides of a path: the top of a dam. */
function tangle(site: Site, models: { logs: string[]; stumps: string[] }, from: number, to: number, near: number, far: number, each: number): void {
  const { random } = site;
  for (let s = from; s < to; s += random.range(0.6, 1.4) * each) {
    for (const side of [-1, 1]) {
      const x = side * (near + (far - near) * random.next() ** 1.3);
      site.put(random.pick(models.logs), s, x, random.range(0.7, 1.25), { y: random.range(0, 0.3), turn: site.towards(s) + random.range(-0.5, 0.5) + (random.next() < 0.3 ? 1.5 : 0), lean: random.range(-0.12, 0.12) });
    }
  }
}

/** The crest of the great dam: cabins with lit windows, lanterns, flags, and beavers who are proud of it. */
export function crest(site: Site, models: { logs: string[]; stumps: string[] }): void {
  const { random, land, beavers } = site;
  const dam = site.start('dam');
  const base = land.ground(dam + 6);
  const step = base + 15.6;
  const top = base + 23;
  stand(site, cabin(random), dam + 88.4, -15, { y: step, turn: 0.2, reach: 6 });
  stand(site, cabin(random, { wide: 5.2, deep: 4 }), dam + 98.6, 15.4, { y: top, turn: -0.24, reach: 6 });
  stand(site, cabin(random, { wide: 4.2 }), dam + 108, -14.6, { y: top, turn: 0.5, reach: 6 });
  for (const [s, x, y] of [[88.4, -15, step], [98.6, 15.4, top], [108, -14.6, top]] as const) site.lamp(site.point(dam + s - 4, x, y + 1.8), 9);
  for (const [s, x, y] of [[86, -8, step], [94, -7.4, top], [94, 7.6, top], [112, 7.6, top]] as const) lamppost(site, dam + s, x, { y });
  flags(site, [dam + 94, -7.2, top + 2.5], [dam + 94, 7.4, top + 2.5], 1.1);
  boardwalk(site, dam + 118.4, dam + 137.4, 2.7);
  tangle(site, models, dam + 119, dam + 134, 5, 16, 1.5);
  // One waves from the edge, one measures, one dozes in the sun.
  const look = (s: number, turn = 0): number => site.towards(s, turn);
  beavers.add({ s: dam + 85.6, at: site.point(dam + 85.8, -11, step), turn: look(dam + 86, 0.25), size: 0.95, waves: 46 });
  beavers.add({ s: dam + 92.6, at: site.point(dam + 92.8, 4.6, top), turn: look(dam + 93, -0.1), size: 0.85, boss: true, waves: 24 });
  beavers.add({ s: dam + 106, at: site.point(dam + 106, 8.4, top), turn: look(dam + 106, -0.7), size: 0.8, does: 'sleep', waves: 0 });
  beavers.add({ s: dam + 122, at: site.point(dam + 122, -6.6, land.ground(dam + 122)), turn: look(dam + 122, 0.6), size: 0.7, waves: 13 });
  // Lodges at the foot of the dam. Somebody looks out.
  for (const [at, x, turn] of [[30, -17.4, 0.5], [58, 18, -0.55]] as const) {
    const s = dam + at;
    const y = base + 2.35;
    site.put('brook boulder 0', s, x, [4.4, 3, 4], { y: base - 1.6 - site.height(s, x) });
    stand(site, den(random), s, x, { y, turn, reach: 5 });
    const door = new THREE.Vector3(Math.sin(site.towards(s, turn)), 0, Math.cos(site.towards(s, turn)));
    beavers.add({ s, at: site.point(s, x, y - 0.3).addScaledVector(door, 2.05), turn: site.towards(s, turn), size: 0.82, waves: 30 });
  }
}

/** The new dam at the other end of the lake. It looks very good. */
export function newDam(site: Site, models: { logs: string[]; stumps: string[] }): void {
  const { random, land, beavers } = site;
  const lake = site.start('lake');
  boardwalk(site, lake + 97.6, lake + 149.4, 2.9);
  // Its edge: behind it the valley is empty.
  for (let x = -17; x < 18; x += 2.6) if (Math.abs(x) > 3.4) for (const at of [147.6, 149]) site.put(random.pick(models.logs), lake + at, x, random.range(0.9, 1.2), { y: random.range(-0.1, 0.4), turn: site.towards(lake + at) + random.range(-0.2, 0.2) });
  tangle(site, models, lake + 97, lake + 147, 4.6, 17, 0.8);
  banner(site, 'NEJLEPŠÍ HRÁZ V KRAJI', lake + 108, 5.2, 9.4);
  stand(site, cabin(random, { wide: 5 }), lake + 122, 15, { turn: -0.5, reach: 6 });
  site.lamp(site.point(lake + 119, 12.6, land.ground(lake + 120) + 2), 9);
  for (const [at, x] of [[101, 5.4], [101, -5.4], [130, 5.4], [130, -5.4]] as const) lamppost(site, lake + at, x);
  flags(site, [lake + 101, -5, land.ground(lake + 101) + 2.5], [lake + 108, -9.2, land.ground(lake + 108) + 6.6], 0.8);
  flags(site, [lake + 101, 5, land.ground(lake + 101) + 2.5], [lake + 108, 9.2, land.ground(lake + 108) + 6.6], 0.8);
  // They stand there and admire it.
  for (const [at, x, turn, size] of [[112, 7.6, -1.1, 0.9], [115, -7.4, 1.2, 0.8], [126, -8.2, 0.8, 0.7]] as const) beavers.add({ s: lake + at, at: site.point(lake + at, x, land.ground(lake + at) + 0.1), turn: site.towards(lake + at, turn), size, waves: 14 });
  for (const [s0, x0, s1, x1, seconds, size] of [[22, -13, 74, -19, 17, 0.9], [84, 17, 34, 12, 21, 0.75]] as const) {
    const y = land.ground(lake + 2) - 1.2 - 0.62;
    beavers.add({ s: lake + (s0 + s1) / 2, at: site.point(lake + s0, x0, y), turn: 0, size, swims: { to: site.point(lake + s1, x1, y), seconds } });
  }
}

/** The workshop: gantries, piles of logs, gnawed stumps, and beavers at work. */
export function workshop(site: Site, models: { logs: string[]; stumps: string[] }): void {
  const { random, land, beavers } = site;
  const works = site.start('works');
  // The channel in which the logs come down.
  const middle = works + 101;
  const channel = rill(6, 62, 7.5, (x, z, out) => out.copy(site.point(middle - z, x, land.ground(middle - z) + 0.1)));
  site.still(channel, middle - 31, middle + 31);
  gantry(site, works + 193, 18, 9.6);
  railway(site, works + 244.4, works + 263, 4.3 + RAIL, 13);
  // Piles of logs beside the way, held by posts.
  for (const [at, x, rows] of [[20, -13.6, 4], [118, -14, 3], [150, 14, 4], [182, -13.4, 3], [226, 13, 4], [272, -12.6, 4]] as const) stand(site, pile(random, rows), works + at, x, { turn: Math.PI / 2 + random.range(-0.15, 0.15), reach: 6 });
  for (let i = 0; i < 26; i++) {
    const at = random.range(4, 282);
    const side = random.pick([-1, 1]);
    site.put(random.pick(models.stumps), works + at, side * (land.width(works + at) + random.range(0.8, 5)), random.range(0.7, 1.2), { y: -0.05, tilt: random.range(-0.08, 0.08) });
  }
  tangle(site, models, works + 6, works + 280, 12.6, 19, 5);
  for (const [at, x] of [[29, -5.2], [66, 9.6], [134, 4.6], [180, -6.4], [222, 6.6], [246, 7.2]] as const) lamppost(site, works + at, x);
  for (const [at, x, y, turn, size, boss] of [[27, 7.4, 0, -0.5, 0.95, true], [62, -8.4, 3, 0.4, 0.8, false], [86, 7.4, 1.1, -0.8, 0.75, false], [139, -5.4, 0, 0.9, 0.85, false], [204, -8, 9, 0.6, 0.9, true], [243, -3.6, 13.6, 0.2, 0.7, false], [274, 8, 0, -0.7, 0.9, false]] as const) {
    const s = works + at;
    beavers.add({ s, at: site.point(s, x, (y === 0 ? land.ground(s) : land.ground(works + 1) + y) + 0.02), turn: site.towards(s, turn), size, boss, waves: 13 });
  }
}

