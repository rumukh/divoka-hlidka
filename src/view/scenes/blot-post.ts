import * as THREE from 'three';

import { emptyFrame } from '../../core/path';
import { type Point, type Tone, tones } from '../mesher';
import { transform } from '../scatter';
import { surface } from '../surface';
import { candle, conveyor, gearModel, girderModel, hangingLamp, litter, padModel, prop, RAGS } from './blot-dress';
import type { Placed, Site, Span } from './blot-kit';
import { quilt } from './blot-print';
import { badge, BRASS, corkModel, JAR, jarModel, made, PAPER, pencilModel, plain, Prints, signBoard, STEEL, TIMBER } from './blot-props';
import { BELT, cubbies } from './blot-things';
import { Copies } from './copies';
import { type Bench, block, forge } from './town-kit';

/** The post office of the den, with its machine, and the bedroom behind it. */

/** The rows in which things of a look stand: their places on the way, each once. */
const rows = (list: readonly Placed[]): number[] => [...new Set(list.map((p) => p.s))].sort((a, b) => a - b);

// --------------------------------------------------------------------------------- the machine

/** One mouth of the machine, out of which a stamp looks: its lower edge is y = 0. */
const mouth = (site: Site): string =>
  forge(site.assets, 'den_mouth', (bench: Bench) => {
    const gold = bench('gold');
    const skin = bench('skin');
    const red = tones('#a02c38', '#7a1c2a')[0] as Tone;
    gold.lathe([0, 0, 0], [0, 1, 0], [[3, 3.5], [0.2, 3.5], [0, 3.7], [0, 4.2], [0.3, 4.4], [1, 4.4], [1.3, 4.1], [2.6, 4.1], [2.9, 4.5], [3.2, 4.5]], 26, BRASS[1] as Tone);
    // Inside it is dark.
    skin.lathe([0, 0, 0], [0, -1, 0], [[-0.3, 3.45], [-6, 3.4], [-6.1, 0.001]], 22, tones('#1a1020')[0] as Tone);
    block(skin, 0, 3.1, 0, 10.4, 6.2, 9, red, 0.7);
    for (const y of [3.5, 8.7]) block(gold, 0, y, 0, 10.8, 0.5, 9.4, BRASS[0] as Tone, 0.12);
    for (const x of [-4.4, 4.4]) for (const y of [4.7, 7.8]) gold.lathe([x, y, 4.45], [0, 0, 1], [[0, 0.42], [0.2, 0.34], [0.3, 0.001]], 8, BRASS[1] as Tone);
    // A gauge whose hand trembles behind the glass, and a lever.
    gold.lathe([0, 6.2, 4.4], [0, 0, 1], [[0, 1.6], [0.35, 1.6], [0.45, 1.3], [0.3, 1.2]], 20, BRASS[1] as Tone);
    skin.lathe([0, 6.2, 4.72], [0, 0, 1], [[0, 1.25], [0.02, 0.001]], 20, PAPER[2] as Tone);
    skin.beam([-0.2, 5.8, 4.85], [0.62, 6.9, 4.85], 0.16, 0.08, red, 0.01);
    bench('metal').lathe([3.2, 9, 0], [0, 1, 0], [[0, 0.6], [6, 0.6]], 10, STEEL[1] as Tone);
    bench('metal').lathe([-3.2, 9, 1], [0, 1, 0], [[0, 0.45], [6, 0.45]], 10, STEEL[0] as Tone);
  });

/** The frame around a row of the great press: two columns, a head with three guides, and the table with its ink. */
const frame = (site: Site): string =>
  forge(site.assets, 'den_press', (bench: Bench) => {
    const metal = bench('metal');
    const gold = bench('gold');
    const skin = bench('skin');
    const green = tones('#2c5c58', '#3c7a70') as readonly Tone[];
    for (const x of [-13.8, 13.8]) {
      skin.lathe([x, -12, 0], [0, 1, 0], [[0, 2.6], [1.2, 2.5], [1.6, 1.7], [28, 1.5], [28.6, 2], [30, 2]], 16, green[0] as Tone);
      for (const y of [3, 10, 20]) gold.lathe([x, -12 + y, 0], [0, 1, 0], [[-0.5, 1.6], [-0.4, 2], [0.4, 2], [0.5, 1.6]], 16, BRASS[1] as Tone);
      gold.ball(x, 19.4, 0, 1.6, BRASS[1] as Tone, 14, 9);
    }
    block(skin, 0, 13.6, 0, 31, 4.4, 5, green[1] as Tone, 0.5);
    block(gold, 0, 13.1, 0, 31.4, 0.6, 5.4, BRASS[0] as Tone, 0.12);
    for (const x of [-7, 0, 7]) gold.lathe([x, 12.4, 0], [0, 1, 0], [[0, 1.5], [0, 2.3], [0.7, 2.5], [1, 2.1]], 18, BRASS[1] as Tone);
    for (const x of [-10.5, -3.5, 3.5, 10.5]) gold.lathe([x, 15.8, 2.5], [0, 0, 1], [[0, 0.8], [0.3, 0.7], [0.45, 0.001]], 10, BRASS[1] as Tone);
    // The table: wet with ink, and the wood around it has seen many blows.
    block(bench('wood'), 0, -13, 0, 24, 5.6, 9, TIMBER[0] as Tone, 0.3);
    block(metal, 0, -7.5, 0, 22.4, 0.7, 7.6, STEEL[0] as Tone, 0.14);
    for (const [x, c] of [[-7, '#2434b8'], [0, '#b81e38'], [7, '#2434b8']] as const) bench('glass').lathe([x, -6.85, 0], [0, 1, 0], [[0, 3.1], [0.16, 2.95], [0.2, 0.001]], 22, new THREE.Color(c), (_t, a) => 1 + 0.04 * Math.sin(a * 5 + x));
  });

/** A row of pigeonholes that stands along the wall, 24 wide and 22 high; its middle below is the origin. */
function shelves(site: Site, s: number, side: number): void {
  const { burrow, path } = site;
  const x = side * (burrow.size(s).half - 4.6);
  const y = burrow.floor(s, x * 0.9) - 0.5;
  const root = new THREE.Group();
  const panel = new THREE.Mesh(new THREE.PlaneGeometry(23.2, 22).translate(0, 11.4, 0), cubbies([]));
  panel.userData.own = true;
  root.add(panel, made((bench) => {
    const wood = bench('wood');
    for (const u of [-12, 12]) block(wood, u, 0, -1, 1, 23.4, 3, TIMBER[0] as Tone, 0.12);
    for (const v of [-0.2, 22.4]) block(wood, 0, v, -1, 25.6, 1.1, 3.4, TIMBER[1] as Tone, 0.14);
    block(bench('gold'), 0, 23.4, 0.6, 9, 1.8, 0.3, BRASS[1] as Tone, 0.08);
  }));
  site.spot(s, x, y, root.position);
  root.rotation.y = -path.heading(s) - (side * Math.PI) / 2;
  site.stand(root, s, 14);
  site.put('den_book', s, site.place(s, x - side * 1, y + 23.6, side, 1.1), { small: true, tint: RAGS[Math.round(s) % RAGS.length] as string });
}

/** Everything that travels on the belts, falls out of the chutes, or marches beside them. */
export function postOffice(site: Site, span: Span): void {
  const { from, to, side } = span;
  const { assets, path, burrow, rng } = site;
  const stamps = site.placed('stamp', from, to);
  const model = mouth(site);
  for (const p of stamps) site.put(model, p.s, site.place(p.s, p.x, 23.2, 0, 1));
  // Two rails carry all of it, and wheels drive it.
  const girder = girderModel(assets);
  const gears = new Copies([...assets.parts(gearModel(assets, 18))], 26);
  site.stand(gears.group, (from + to) / 2, (to - from) / 2 + 60, 1e6);
  const wheels: { s: number; place: THREE.Matrix4; speed: number }[] = [];
  const wheel = (s: number, x: number, y: number, size: number, speed: number, turn = 0): void => { wheels.push({ s, place: site.place(s, x, y, turn, size), speed }); };
  const groups: [number, number][] = [];
  for (const s of rows(stamps)) {
    const last = groups.at(-1);
    if (last && s - last[1] < 60) last[1] = s;
    else groups.push([s, s]);
  }
  groups.forEach(([a, b], k) => {
    for (let s = a - 20; s < b + 30; s += 20) for (const x of [-9.4, 9.4]) site.put(girder, s, site.place(s, x, 33.2, 0, 1));
    for (let s = a - 10; s < b + 20; s += 28) {
      wheel(s, side * 12.6, 27.4, 4.6, 0.5);
      wheel(s + 1, side * 17.2, 31.4, 3, -0.77);
      wheel(s + 4, -side * 13.4, 29.6, 3.6, -0.6);
      hangingLamp(site, s + 14, -side * (13.5 + (k % 2) * 2), 13.5, (k + Math.round(s)) % 2 === 0);
    }
  });
  const presses = rows(site.placed('press', from, to));
  for (const s of presses) {
    site.put(frame(site), s, site.place(s, 0, 0, 0, 1));
    wheel(s - 3.4, 0, 21.6, 4.4, 0.8);
    wheel(s - 3.4, 7.2, 23.2, 3.1, -1.14);
    wheel(s - 3.4, -7.2, 23.4, 3.1, -1.14);
  }
  const spin = new THREE.Matrix4();
  wheels.sort((a, b) => a.s - b.s);
  site.each(from - 260, to + 60, (t, s) => {
    gears.begin();
    for (const w of wheels) if (w.s > s - 30 && w.s < s + 250 && !gears.full) gears.add(spin.makeRotationZ(t * w.speed * 1.6).premultiply(w.place));
    gears.end();
  });

  // The belts on both sides, and what lies on them.
  const lanes = [{ x: 18.2, y: -4.4 }, { x: -18.6, y: -6 }] as const;
  const free = (s: number): boolean => presses.every((p) => Math.abs(p - s) > 7);
  for (const { x, y } of lanes) conveyor(site, from + 6, to - 8, x, y, 5.4);
  const cargo = [new Copies(assets.parts('den_parcel'), 14), new Copies(assets.parts('den_letter'), 30), new Copies(assets.parts(jarModel(assets, 1)), 8, (name) => surface(name, name === 'glass' || name === 'cloth' ? JAR : ''))];
  for (const c of cargo) site.stand(c.group, (from + to) / 2, (to - from) / 2 + 40, 1e6);
  const f = emptyFrame();
  const m = new THREE.Matrix4();
  site.each(from - 260, to + 50, (t, s) => {
    for (const c of cargo) c.begin();
    for (const [k, { x, y }] of lanes.entries()) {
      const gap = 11;
      const shift = (t * BELT) % gap;
      const turn = Math.floor((t * BELT) / gap);
      for (let i = Math.floor((Math.max(from + 8, s - 24) - from) / gap); i * gap + from < Math.min(to - 12, s + 190); i++) {
        const at = from + i * gap + shift;
        const n = i - turn + k * 1000;
        const kind = ((n * 7919) % 10 + 10) % 10;
        const wild = Math.sin(n * 12.9);
        if (at > to - 10 || at < from + 8) continue;
        path.frame(at, f);
        const px = x + wild * 0.9;
        const place = (lift: number, size: number, tilt = 0): THREE.Matrix4 => m.copy(transform(f.px + f.rx * px, f.py + y + lift, f.pz + f.rz * px, wild * 3, size, tilt));
        if (kind < 3) (cargo[0] as Copies).add(place(1.8, 1.1 + 0.25 * wild));
        else if (kind === 3) (cargo[2] as Copies).add(place(0.1, 0.8));
        else (cargo[1] as Copies).add(place(0.4, 0.86, -Math.PI / 2));
      }
    }
    // Letters that fall out of the ceiling onto the belts.
    for (const [k, at] of chutes.entries()) {
      if (at < s - 20 || at > s + 170) continue;
      const lane = lanes[k % 2] as (typeof lanes)[number];
      for (let i = 0; i < 6; i++) {
        const q = (t * 0.52 + i / 6 + k * 0.37) % 1;
        const p = site.spot(at + 1.6 * Math.sin(i * 5 + Math.floor(t * 0.52 + i / 6 + k * 0.37)), lane.x + 0.8 * Math.sin(i * 7), 16 + (lane.y - 15.6) * q * q);
        (cargo[1] as Copies).add(m.copy(transform(p.x, p.y, p.z, i + q * 5, 0.8, q * 7 + i, q * 3)));
      }
    }
    for (const c of cargo) c.end();
  });
  const chutes = [150, 222, 396, 470, 552, 640, 730, 800].map((d) => from + d).filter((s) => s < to - 20 && free(s));
  for (const [k, s] of chutes.entries()) {
    const lane = lanes[k % 2] as (typeof lanes)[number];
    site.put(chute(site), s, site.place(s, lane.x, 15.6, 0, 1));
  }

  // The soldiers and their captain. They stand where he has something to say.
  parade(site, from + 372, side);
  for (const [k, d] of [596, 624, 652, 682].entries()) if (from + d < to - 10) shelves(site, from + d, k % 2 ? -side : side);
  for (const d of [226, 566, 742]) if (from + d < to - 20) prop(site, from + d, 15.6, 13.4, -11.4, Math.round(d), d === 226 ? 'POZOR' : undefined);
  // Pads with ink of all colours, prints on the floor, and one who has got a stamp himself.
  const prints = new Prints(110);
  site.stand(prints.mesh, (from + to) / 2, (to - from) / 2, 1e6);
  for (let s = from + 26, k = 0; s < to - 6; s += 7.6, k++) {
    const x = rng.range(-12.4, 12.4);
    const y = burrow.floor(s, x);
    prints.add(site.place(s, x, y + 0.3, rng.range(-0.7, 0.7), rng.range(1.7, 3.1)), rng.int(0, 7), rng.int(0, 3), 0.25);
    if (k % 6 === 2) {
      const w = (k % 12 === 2 ? 1 : -1) * rng.range(12.6, 13.6);
      if (free(s)) site.put(padModel(assets, k), s, site.place(s, w, burrow.floor(s, w) + 0.1, rng.range(-0.5, 0.5) - Math.sign(w) * 0.5, 0.8));
    }
  }
  victim(site, from + 208, -side * 13.4);
  for (let s = from + 60, k = 0; s < to - 20; s += 92, k++) candle(site, s, (k % 2 ? 1 : -1) * 22.6, burrow.floor(s, (k % 2 ? 1 : -1) * 22.6), 1.15);
  litter(site, { ...span, from: from + 8, to: to - 6 }, { balls: 13, sheets: 12, letters: 12, books: 3, jars: 2 }, `post${from}`);
}

/** A tin funnel in the ceiling. */
const chute = (site: Site): string =>
  forge(site.assets, 'den_chute', (bench: Bench) => {
    const metal = bench('metal');
    metal.lathe([0, 0, 0], [0, 1, 0], [[0, 2.2], [0.2, 2.5], [0.5, 2.3], [7, 2.3], [11, 4.6], [22, 4.8]], 18, STEEL[1] as Tone);
    bench('skin').lathe([0, 0, 0], [0, -1, 0], [[0, 2.25], [-6, 2.1], [-6.1, 0.001]], 16, tones('#1c1420')[0] as Tone);
    for (const y of [0.4, 6.8, 11]) bench('gold').lathe([0, y, 0], [0, 1, 0], [[-0.3, 2.3], [-0.2, y > 10 ? 4.8 : 2.62], [0.2, y > 10 ? 4.8 : 2.62], [0.3, 2.3]], 18, BRASS[1] as Tone);
  });

/** Two rows of soldiers with parcels, and a captain who beats time with a quill. */
function parade(site: Site, at: number, side: number): void {
  const { assets, burrow } = site;
  const soldiers = Copies.actors(assets, 'mosquito', 20);
  const loads = new Copies(assets.parts('den_parcel'), 20);
  const captain = Copies.actors(assets, 'captain_b', 1);
  const baton = new Copies(assets.parts('den_quill'), 1);
  for (const c of [soldiers, loads, captain, baton]) site.stand(c.group, at, 60, 220);
  const places: { s: number; x: number; y: number }[] = [];
  for (const row of [0, 1]) for (let i = 0; i < 10; i++) {
    const s = at - 26 + i * 6.4 + row * 3;
    const x = -side * (13.6 + row * 4.4);
    places.push({ s, x, y: burrow.floor(s, x) });
  }
  // He stands on the largest book that he could find, right where she passes.
  const [cs, cx] = [at + 30, side * 14.6];
  const cy = burrow.floor(cs, cx);
  site.put('den_pile', cs, site.place(cs, cx, cy - 11, 0.4, 1.35));
  const top = cy - 11 + 19 * 1.35 - 1.7;
  const m = new THREE.Matrix4();
  site.each(at - 190, at + 80, (t) => {
    const beat = t * 4.4;
    for (const c of [soldiers, loads, captain, baton]) c.begin();
    places.forEach(({ s, x, y }, i) => {
      // One of them is always late.
      const q = Math.abs(Math.sin(beat / 2 + (i === 13 ? 1.2 : 0)));
      const p = site.spot(s, x, y + 2.3 + q * 0.9);
      const turn = -site.path.heading(s) + side * 1.15;
      m.copy(transform(p.x, p.y, p.z, turn, 2.1, 0.12 * Math.sin(beat / 2 + i), i === 13 ? 0.3 * Math.sin(beat) : 0));
      soldiers.add(m);
      const [ox, oz] = [Math.sin(turn) * 2.1, Math.cos(turn) * 2.1];
      loads.add(m.copy(transform(p.x + ox, p.y - 0.4 + q * 0.25, p.z + oz, turn + i, 0.62)));
    });
    const p = site.spot(cs, cx, top + 3.4 + 0.3 * Math.sin(beat));
    const turn = -site.path.heading(cs) - side * 0.7;
    captain.add(m.copy(transform(p.x, p.y, p.z, turn, 2.6, 0.06 * Math.sin(beat), 0.12 * Math.sin(beat / 2))));
    const wave = 0.75 * Math.sin(beat / 2);
    baton.add(m.copy(transform(p.x + Math.cos(turn) * 2.6 * side * -1, p.y - 0.6, p.z - Math.sin(turn) * 2.6 * side * -1, turn, 0.36, 0.25, wave)));
    for (const c of [soldiers, loads, captain, baton]) c.end();
  });
  site.lamp(site.spot(at - 6, -side * 14, 9), '#ffb35a', 40, 1.1, 0.1);
}

/** A mosquito who has been too slow: he has a print from head to foot, and a postage stamp on his nose. */
function victim(site: Site, s: number, x: number): void {
  const { assets, burrow } = site;
  const one = Copies.actors(assets, 'mosquito', 1);
  const y = burrow.floor(s, x);
  site.put('den_parcel', s, site.place(s, x, y + 2.7, -Math.sign(x) * 0.5, 2.1));
  site.stand(one.group, s, 20, 200);
  const mark = badge(1, '#b81e38');
  const stand = new THREE.Group();
  mark.scale.setScalar(1.05);
  mark.position.set(0.2, 0.5, 2.95);
  mark.rotation.set(-0.3, 0.1, 0.35);
  stand.add(mark);
  site.spot(s, x, y + 6.2, stand.position);
  stand.rotation.y = -site.path.heading(s) - Math.sign(x) * 0.5;
  site.stand(stand, s, 20, 200);
  const m = new THREE.Matrix4();
  site.each(s - 200, s + 30, (t) => {
    one.begin();
    m.copy(transform(stand.position.x, stand.position.y + 0.5 + 0.25 * Math.sin(t * 9), stand.position.z, stand.rotation.y, 2.7, 0.1, 0.14 * Math.sin(t * 3.1)));
    one.add(m);
    one.end();
    stand.children[0]?.rotation.set(-0.3, 0.1, 0.35 + 0.14 * Math.sin(t * 3.1));
  });
}

// --------------------------------------------------------------------------------- the bedroom

/** A sheet of cloth over hills: `height` for a place on it, in units; it looks up. */
function blanket(wide: number, deep: number, height: (x: number, z: number) => number, step = 1.1): THREE.BufferGeometry {
  const g = new THREE.PlaneGeometry(wide, deep, Math.round(wide / step), Math.round(deep / step)).rotateX(-Math.PI / 2);
  const p = g.getAttribute('position');
  const uv = g.getAttribute('uv');
  for (let i = 0; i < p.count; i++) {
    const [x, z] = [p.getX(i), p.getZ(i)];
    p.setY(i, height(x, z));
    uv.setXY(i, x, z);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * His bedroom. The bed is a drawer somebody has pulled out, the quilt is patched from everything that was once cloth,
 * and the pillow is as large as a hill. What he hides under it glows. `middle`: where the hero hovers while she reads.
 */
export function bedroom(site: Site, { from, to, side }: Span): void {
  const { assets, burrow, path } = site;
  const at = from + 158;
  // The bed, on the side to which the way does not turn.
  const bed = new THREE.Group();
  const [bx, by] = [side * 34, burrow.floor(at, side * 30) - 0.4];
  site.spot(at, bx, by, bed.position);
  bed.rotation.y = -path.heading(at) - side * 0.62;
  const body = made((bench) => {
    const wood = bench('wood');
    const gold = bench('gold');
    for (const x of [-17.6, 17.6]) block(wood, x, 0, -2, 1.5, 9.6, 44, TIMBER[0] as Tone, 0.24);
    block(wood, 0, 0, 20.4, 36.8, 7.4, 1.6, TIMBER[1] as Tone, 0.3);
    // The head of the bed: a comb for a giant, or for a giant's wig.
    block(wood, 0, 0, -24, 38, 22, 1.7, TIMBER[0] as Tone, 0.4);
    for (let i = 0; i < 9; i++) wood.lathe([-16 + i * 4, 21.6, -24], [0, 1, 0], [[0, 0.9], [4 + 3 * Math.sin((i / 8) * Math.PI), 0.7], [4.9 + 3 * Math.sin((i / 8) * Math.PI), 1.1], [5.9 + 3 * Math.sin((i / 8) * Math.PI), 0.001]], 10, TIMBER[1] as Tone);
    // The drawer still has its handle.
    gold.tube(Array.from({ length: 13 }, (_, i): Point => { const a = (i / 12) * Math.PI; return [-5 + 10 * (i / 12), 3.6 - 2.1 * Math.sin(a), 21.4 + 1.1 * Math.sin(a)]; }), 0.42, 8, BRASS[1] as Tone);
    for (const x of [-5, 5]) gold.lathe([x, 3.7, 21.1], [0, 0, 1], [[0, 1.3], [0.3, 1.1], [0.6, 0.6], [0.7, 0.001]], 14, BRASS[2] as Tone);
  });
  bed.add(body);
  const cover = plain(blanket(38, 32, (x, z) => {
    const edge = Math.max(0, Math.abs(x) - 16.6);
    const front = Math.max(0, z - 13.2);
    // Somebody round has slept here.
    const lie = 2.6 * Math.exp(-((x / 8) ** 2) - ((z + 6) / 8) ** 2);
    const folds = 0.5 * Math.sin(x * 0.5 + 2 * Math.sin(z * 0.21)) * Math.sin(z * 0.4 + 1) + 0.3 * Math.sin(x * 1.1 + z * 0.7);
    return 9.4 - lie + folds - edge * 2.6 - front * 2.1;
  }), surface('cloth', quilt()), '#ffffff');
  cover.position.set(0, 0, 6.4);
  bed.add(cover);
  site.stand(bed, at, 40, 280);
  const heading = bed.rotation.y;
  const local = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z).applyAxisAngle(UP, heading).add(bed.position);
  const put = (model: string, x: number, y: number, z: number, turn: number, size: number, options = {}): void => {
    const p = local(x, y, z);
    site.put(model, at, transform(p.x, p.y, p.z, heading + turn, size), options);
  };
  site.put('den_pillow', at, transform(...local(0, 7.6, -14).toArray(), heading, 0.98, 0.1), { variant: ticking() });
  put('den_nightcap', 17.6, 13.6, 20.4, 0.7, 0.95);
  put('den_slipper', 22.4, 0.2, 14, 0.3, 1.1);
  put('den_slipper', 26.6, 0.2, 10.6, 1.4, 1.1);
  put('den_open', -9, 10.6, 9, 0.5, 0.8);
  // The page sticks out from under the pillow: golden light falls out there.
  const page = goldenPage();
  page.position.copy(local(4.6, 10.4, -1.4));
  page.rotation.set(0, heading, 0);
  page.rotateX(-1.05);
  page.rotateZ(-0.24);
  site.stand(page, at, 40, 280);
  site.lamp(local(4.6, 14.4, 2.4), '#ffc860', 40, 1.5, 0.08, 0);
  site.halo(local(4.6, 11.4, 0.4), 13, '#ffb84a', 0.55);
  // Beside the bed: a pile of books with a candle, and the bottle for the night.
  const ns = at + 34;
  const nx = side * 17.4;
  const ny = burrow.floor(ns, nx);
  site.put('den_pile', ns, site.place(ns, nx, ny - 8.4, 1, 1.1));
  site.put('den_stub', ns, site.place(ns, nx, ny + 11.2, 0, 1.1));
  site.lamp(site.spot(ns, nx, ny + 16), '#ffa648', 46, 1.4, 0.3, 6);
  site.put(jarModel(assets, 2), ns, site.place(ns + 6, nx + side * 4, ny, 0, 1.3), { variant: JAR });
  hammock(site, at + 28, -side * 25, side);
  const board = signBoard('TICHO', 3.6, 'blue', 14);
  site.spot(from + 96, -side * 12.6, 8.4, board.position);
  board.rotation.set(0, -path.heading(from + 96), 0.06);
  site.stand(board, from + 96, 8, 220);
  prop(site, from + 16, 15.8, 12.6, -10.6, 3, 'LOŽNICE');
  prop(site, to - 14, 15.6, 12.4, -10.6, 5);
  candle(site, from + 74, side * 20, burrow.floor(from + 74, side * 20), 1.1);
  candle(site, at + 86, -side * 22, burrow.floor(at + 86, -side * 22), 1.2);
  candle(site, to - 40, side * 20, burrow.floor(to - 40, side * 20), 1);
  site.put(corkModel(assets), at, site.place(from + 60, -side * 14.6, burrow.floor(from + 60, -side * 14.6) + 1.2, 1, 1.1, 1.4));
  // Socks that he has hung up, and a string of cushions.
  for (let i = 0; i < 9; i++) {
    const s = at + 6 + i * 7;
    const x = -side * (16 + 3 * Math.sin(i * 1.9));
    site.put('den_cushion', s, site.place(s, x, burrow.floor(s, x) + 0.1, i * 1.7, 0.95, 0.06 * Math.sin(i * 3), 0.08 * Math.cos(i * 5)), { small: true, tint: RAGS[i % RAGS.length] as string });
  }
  litter(site, { from: from + 12, to: to - 8, side }, { balls: 9, sheets: 9, letters: 8, books: 7, jars: 4, hung: 2, biscuits: 4 }, `bed${from}`);
}

const UP = new THREE.Vector3(0, 1, 0);

/** Striped ticking for the pillow: the texture coordinates are tens of units. */
const ticking = (): string => {
  const material = surface('cloth', 'den-ticking');
  if (!material.userData.striped) {
    material.userData.striped = true;
    material.fragmentShader = material.fragmentShader.replace(
      '#ifdef INSECT_EYE',
      /* glsl */ `{
    float u = vT.x * 10.0 + 0.4 * (texture2D(uNoise, vT * 0.6).r - 0.5);
    float band = fract(u / 2.6), soft = fwidth(u / 2.6) + 0.01;
    float stripe = smoothstep(0.3 - soft, 0.3 + soft, band) * smoothstep(0.62 + soft, 0.62 - soft, band) + smoothstep(0.74 - soft, 0.74 + soft, band) * smoothstep(0.84 + soft, 0.84 - soft, band);
    color *= mix(vec3(1.0, 0.94, 0.82), vec3(0.2, 0.32, 0.78), stripe * 0.86);
    // Where he has drooled ink.
    float spot = smoothstep(0.66, 0.72, texture2D(uNoise, vT * 0.31 + 0.2).r);
    color = mix(color, vec3(0.012, 0.018, 0.16), spot * 0.92);
    // The weave.
    color *= 0.94 + 0.12 * texture2D(uNoise, vT * 7.0).g;
  }
  #ifdef INSECT_EYE`,
    );
    material.needsUpdate = true;
  }
  return 'den-ticking';
};

/** A page of the Kniha nocí: golden letters that glow. 11 wide, 13 high, its lower edge the origin. */
function goldenPage(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(11, 13, 6, 8).translate(0, 6.5, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setZ(i, 0.022 * p.getX(i) ** 2 + 0.5 * Math.sin(p.getY(i) * 0.34));
  g.computeVertexNormals();
  const material = surface('cloth', 'den-golden-page');
  if (!material.userData.golden) {
    material.userData.golden = true;
    material.fragmentShader = material.fragmentShader.replace(
      '#ifdef INSECT_EYE',
      /* glsl */ `{
    vec2 q = vec2(vT.x, 1.0 - vT.y) * vec2(11.0, 13.0);
    float line = fract(q.y / 0.82), row = floor(q.y / 0.82);
    float word = step(0.32, texture2D(uNoise, vec2(q.x * 0.09 + row * 0.37, row * 0.171)).a) , cut = step(0.2, fract(q.x * 0.62 + 7.0 * fract(sin(row * 91.7) * 43.0)));
    float text = smoothstep(0.24, 0.3, line) * smoothstep(0.62, 0.56, line) * step(1.2, q.x) * step(q.x, 9.8 - 3.0 * step(0.8, fract(row * 0.37))) * step(1.6, q.y) * step(q.y, 11.6) * cut * (0.4 + 0.6 * word);
    color = mix(vec3(0.95, 0.85, 0.62), vec3(0.9, 0.5, 0.08), text);
    glowing += vec3(1.0, 0.66, 0.2) * (text * (0.9 + 0.3 * sin(uTime * 2.0 + q.x)) + 0.12);
  }
  #ifdef INSECT_EYE`,
    );
    material.needsUpdate = true;
  }
  return plain(g, material);
}

/** A hammock between two pencils; in it sleeps one of his soldiers, with his mouth open. */
function hammock(site: Site, s: number, x: number, side: number): void {
  const { assets, burrow, path } = site;
  const y = burrow.floor(s, x);
  const [a, b] = [site.spot(s - 13, x + side * 2, y), site.spot(s + 13, x - side * 1, y)];
  for (const [i, p] of [a, b].entries()) site.put(pencilModel(assets, i + 1), s, transform(p.x, p.y - 0.6, p.z, i, [0.8, 0.52, 0.8], 0, (i ? -1 : 1) * 0.06));
  const cloth = made((bench) => {
    const m = bench('cloth');
    const n = 14;
    const along = b.clone().sub(a);
    const long = along.length();
    along.normalize();
    const out = new THREE.Vector3(-along.z, 0, along.x);
    const at = (i: number, k: number): Point => {
      const t = i / n;
      const w = 3.4 * Math.sin(Math.PI * (0.08 + 0.84 * t)) ** 0.7;
      const sag = 14.5 - 7 * 4 * t * (1 - t) + (Math.abs(k) / 2) ** 2 * 2.4 * Math.sin(Math.PI * t);
      const p = a.clone().addScaledVector(along, 1.4 + (long - 2.8) * t).addScaledVector(out, (k / 2) * w);
      return [p.x, y + sag, p.z];
    };
    const colors = tones('#d8485c', '#f4e4c0', '#4f8ab0', '#f4e4c0');
    for (let i = 0; i < n; i++) for (let k = -2; k < 2; k++) m.quad([at(i, k), at(i, k + 1), at(i + 1, k + 1), at(i + 1, k)], colors[i % 4] as Tone, 0.9 + 0.08 * k);
    for (const [i, p] of [[0, a], [n, b]] as const) for (const k of [-2, 0, 2]) m.tube([at(i, k), [p.x, y + 15.4, p.z]], 0.09, 4, tones('#e8d2a0')[0] as Tone, { caps: false });
  });
  site.stand(cloth, s, 20, 260);
  const sleeper = Copies.actors(assets, 'mosquito', 1);
  site.stand(sleeper.group, s, 20, 200);
  const m = new THREE.Matrix4();
  const mid = a.clone().add(b).multiplyScalar(0.5);
  site.each(s - 200, s + 40, (t) => {
    sleeper.begin();
    sleeper.add(m.copy(transform(mid.x, y + 9.6 + 0.24 * Math.sin(t * 1.3), mid.z, -path.heading(s) + side * 1.2, 2.3 * (1 + 0.03 * Math.sin(t * 1.3)), -1.15, 0.2)));
    sleeper.end();
  });
}

/** The entrance of the post office, as one sees it out of the tank. */
export function postSign(site: Site, s: number): void {
  prop(site, s, 14.6, 12.2, -10.6, 1, 'POŠTA');
}

