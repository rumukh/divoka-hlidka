import * as THREE from 'three';

import { type Point, type Tone, tones } from '../mesher';
import { transform } from '../scatter';
import { candle, hangingLamp, litter, prop, stringModel } from './blot-dress';
import { lake } from './blot-ink';
import type { Site, Span } from './blot-kit';
import { Followers, letterGlass } from './blot-letters';
import { biscuitModel, BRASS, glassOf, HAMS, hamModel, JAR, JARS, jarModel, made, STEEL, TIMBER } from './blot-props';
import { type Bench, block, forge } from './town-kit';

/** The kitchen in which the seals are made, and the larder with everything that he has stolen. */

const HOT = '#ff7a2c';

// ----------------------------------------------------------------------------------------- wax

/** Black and red: a lake of molten wax, sticks as high as towers that melt over candles, and columns of old wax. */
export function kitchen(site: Site, span: Span, quiet: boolean): void {
  const { from, to, side } = span;
  const { path, burrow, rng, assets } = site;
  for (const { mesh, start, end } of lake(path, { from: from + 4, to: to - 4, half: 46, y: -11.2, wax: true })) site.stand(mesh, (start + end) / 2, (end - start) / 2);
  // The light of the lake comes from below, in pools and not everywhere.
  for (let s = from + 24, k = 0; s < to - 10; s += 44, k++) site.lamp(site.spot(s, (k % 2 ? 1 : -1) * 15, -8), k % 3 ? '#ff4a1c' : HOT, 40, 0.95, 0.12);
  const columns = quiet ? 46 : 58;
  for (let s = from + 34, k = 0; s < to - 14; s += columns, k++) {
    const way = k % 2 ? 1 : -1;
    const at = s + rng.range(-6, 6);
    site.put('den_wax_c', at, site.place(at, way * rng.range(20.5, 23.5), -12.4, k * 2.1, [0.92, 1.02, 0.92]), { cast: true });
    const other = at + 26;
    const x = -way * rng.range(16.8, 19.5);
    const size = rng.range(0.85, 1.15);
    site.put('den_wax_a', other, site.place(other, x, -12, k * 1.3, size));
    site.lamp(site.spot(other, x, -12 + 14 * size), '#ffa040', 36, 1.05, 0.3, 5.4);
    for (let i = 0; i < 2; i++) {
      const u = way * (i ? -1 : 1) * rng.range(10, 19);
      const d = at + 9 + i * 17;
      site.put('den_wax_b', d, site.place(d, u, burrow.size(d).top * 0.93, i + k, rng.range(0.9, 1.35)));
    }
  }
  // Towers of sealing wax beside the way.
  for (let s = from + 60, k = 0; s < to - 30; s += 118, k++) {
    const x = side * (k % 2 ? 1 : -1) * 16.6;
    site.put('den_stick', s, site.place(s, x, -12, k, [1, 1.06, 1], 0, -Math.sign(x) * 0.05), { cast: true });
    site.halo(site.spot(s, x, -7), 9, '#c83a10', 0.6);
  }
  // Every fountain has a pan that boils over.
  for (const p of site.placed('wax', from, to)) {
    site.put('den_kettle', p.s, site.place(p.s, p.x, -14.2, p.s, 1));
    site.halo(site.spot(p.s, p.x, -8.6), 9, HOT, 0.55);
  }
  // Tools of brass that hang on the wall, and one seal nobody has fetched.
  const tool = forge(assets, 'den_signet', (bench: Bench) => {
    bench('gold').lathe([0, 0, 0], [0, 1, 0], [[-9, 0.001], [-9, 2], [-8.2, 2.1], [-7.8, 1.2], [-7, 0.8], [-6.6, 1.3], [-6.2, 0.8], [-1.6, 1.15], [-0.8, 0.7], [0, 0.3]], 16, BRASS[1] as Tone);
  });
  for (let s = from + 48, k = 0; s < to - 20; s += 64, k++) {
    const x = (k % 2 ? -1 : 1) * 14.4;
    const y = 9 + 2 * Math.sin(k * 2);
    site.put(tool, s, site.place(s, x, y, k, 0.9, 0.05 * Math.sin(k * 3), 0.07 * Math.cos(k)));
    site.put(stringModel(assets), s, site.place(s, x, y, 0, [1, burrow.size(s).top + 3 - y, 1]));
  }
  site.each(from - 30, to, (_t, s, dt) => {
    // Sparks and drops from the ceiling, never in the way.
    if (Math.random() > dt * 3.4) return;
    const d = s + 26 + Math.random() * 70;
    site.splash({ position: site.spot(d, (Math.random() < 0.5 ? -1 : 1) * (13.5 + Math.random() * 8), 12), count: 1, spread: 0.4, radius: 0.2, size: 0.42, life: 1.7, gravity: 14, heat: 1 });
  });
  prop(site, from + 8, 15.8, 13, -12.4, 2, quiet ? undefined : 'VOSK');
}

// -------------------------------------------------------------------------------------- larder

/** Colours of the lights in the jars. */
const SYRUPS = ['#ffb43c', '#ff6a8c', '#5ce0ff', '#9a7cff', '#7cf0a0', '#ff8a3c'] as const;

/** A shelf of planks, 26 long and three boards high, that looks to +Z; its foot is the origin. */
const rack = (site: Site): string =>
  forge(site.assets, 'den_rack', (bench: Bench) => {
    const wood = bench('wood');
    for (const x of [-12.4, 0, 12.4]) block(wood, x, 0, -1.6, 0.9, 25.6, 1, TIMBER[2] as Tone, 0.12);
    for (const y of [0.4, 8.6, 16.8, 25]) block(wood, 0, y, 0, 26.4, 0.8, 5.2, TIMBER[0] as Tone, 0.12);
    for (const y of [0.4, 8.6, 16.8]) bench('gold').tube([[-13, y + 1.7, 2.5], [13, y + 1.7, 2.5]], 0.14, 5, BRASS[0] as Tone, { caps: false });
  });

export function larder(site: Site, span: Span): void {
  const { from, to, side } = span;
  const { assets, burrow, rng } = site;
  const great = { from: from + 486, to: from + 636 };
  const free = (s: number): boolean => s < great.from || s > great.to;
  const shelf = rack(site);
  for (let s = from + 26, k = 0; s < to - 16; s += 28, k++) {
    if (!free(s)) continue;
    for (const way of [-1, 1]) {
      const x = way * (burrow.size(s).half - 4.4);
      const y = burrow.floor(s, x * 0.86) - 0.4;
      const base = site.place(s, x, y, -way * (Math.PI / 2));
      site.put(shelf, s, base);
      for (let row = 0; row < 3; row++) {
        for (let u = -11.4; u < 11.8; u += rng.range(3.9, 5.2)) {
          const kind = rng.int(0, 9);
          const place = base.clone().multiply(transform(u, 1.2 + row * 8.2, rng.range(-0.3, 0.4), rng.range(-0.5, 0.5), rng.range(0.92, 1.12)));
          if (kind < 7) {
            site.put(jarModel(assets, rng.int(0, JARS - 1)), s, place, { variant: JAR });
            if (kind < 3) site.halo(new THREE.Vector3(0, 2, 0.6).applyMatrix4(place), 5.4, SYRUPS[(k * 3 + row * 2 + kind) % SYRUPS.length] as string, 0.5);
          } else if (kind < 9) site.put(biscuitModel(assets, rng.int(0, HAMS - 1)), s, place.multiply(transform(0, 0.2, 0, 0, 1, -Math.PI / 2)), { small: true });
          else site.put('den_cheese', s, place.multiply(transform(0, 0, 0, 0, 0.36)), { small: true });
        }
      }
    }
    if (k % 2) site.lamp(site.spot(s, side * 13, 6), k % 4 === 1 ? '#ffb04a' : '#6a8cff', 36, 0.9, 0.06);
  }
  // Wheels of cheese that are inkwells, and barrels of nothing but commas.
  for (let s = from + 52, k = 0; s < to - 30; s += 74, k++) {
    if (!free(s)) continue;
    const x = side * (k % 2 ? -1 : 1) * 15.4;
    site.put('den_cheese', s, site.place(s, x, burrow.floor(s, x), -Math.sign(x) * 0.7, 1.05));
    if (k % 2 === 0) site.put('den_cheese', s, site.place(s, x + 0.6, burrow.floor(s, x) + 4.6, k, 0.74));
  }
  // The organ of taps: each of its pipes ends where the ink comes out.
  const taps = site.placed('tap', from, to);
  for (const { s, x } of taps) site.put('den_tap', s, site.place(s, x, 9.4, Math.PI, 0.94));
  const [first, last] = [taps[0], taps.at(-1)];
  if (first && last) {
    const pipe = made((bench) => {
      const gold = bench('gold');
      for (const [k, x] of [-4.4, -1.4, 1.6, 4.6].entries()) {
        const line = Array.from({ length: 10 }, (_, i): Point => {
          const p = site.spot(first.s - 34 + ((last.s - first.s + 60) * i) / 9, x, 15.4 + 0.8 * (k % 2));
          return [p.x, p.y, p.z];
        });
        gold.tube(line, 0.85, 9, BRASS[k % 2] as Tone, { caps: false });
      }
    });
    site.stand(pipe, (first.s + last.s) / 2, 60);
  }
  for (let s = from + 62, k = 0; s < to - 30; s += 54, k++) if (free(s)) hangingLamp(site, s, (k % 2 ? 1 : -1) * 14, 13, k % 2 === 0);
  // Behind the script's hams there are many more.
  for (let s = from + 70; s < from + 330; s += 9) {
    const x = (rng.chance(0.5) ? 1 : -1) * rng.range(13.4, 19);
    const y = rng.range(5, 11);
    site.put(hamModel(assets, rng.int(0, HAMS - 1)), s, site.place(s, x, y, rng.range(-0.5, 0.5), rng.range(0.7, 1)), { small: true });
    site.put(stringModel(assets), s, site.place(s, x, y, 0, [1, burrow.size(s).top + 4 - y, 1]));
  }
  if (great.to < to) demijohn(site, from + 560, side);
  prop(site, from + 10, 15.8, 13, -11.6, 4, 'SPÍŽ');
  for (const d of [200, 346, 660, 820]) if (from + d < to - 12) prop(site, from + d, 15.8, 13.2, -12, Math.round(d / 7), d === 346 ? 'MŇAM' : undefined);
  litter(site, { ...span, from: from + 12, to: to - 8 }, { balls: 6, sheets: 5, letters: 5, jars: 9, biscuits: 8, books: 1 }, `larder${from}`);
}

/** A bottle as high as a tower, in which thousands of letters whirl. Those behind the glass come along with the bat. */
function demijohn(site: Site, s: number, side: number): void {
  const [radius, inside, full] = [27, 26, 58];
  const root = new THREE.Group();
  const variant = letterGlass('den-demijohn', { size: 2.5, layers: 6, speed: 0.26, liquid: '#0a1840', tone: '#ffb03a', power: 1.05, follow: true });
  const model = made((bench) => {
    glassOf((name) => bench(name === 'glass' ? `glass|${variant}` : name), [[0, 0.001], [0, 21], [2, 25], [8, 26.8], [30, radius], [44, 26], [56, 21], [66, 13], [73, 7.4], [80, 6], [86, 6], [87, 7.2], [89, 7.2]], inside, full, '#cfe4ff', 56);
    // Woven of string and pencils, as such bottles are.
    const wood = bench('wood');
    for (const y of [1.5, 5, 8.5]) wood.lathe([0, y, 0], [0, 1, 0], [[-1.5, 26.6], [-1, 28], [1, 28], [1.5, 26.8]], 44, TIMBER[y === 5 ? 1 : 0] as Tone);
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; wood.tube([[Math.cos(a) * 27.8, -1, Math.sin(a) * 27.8], [Math.cos(a) * 28.6, 10.4, Math.sin(a) * 28.6]], 0.7, 6, TIMBER[i % 3] as Tone); }
    bench('wood').lathe([0, 84, 0], [0, 1, 0], [[0, 5.4], [8, 6.6], [8.2, 0.001]], 22, TIMBER[3] as Tone);
    bench('metal').lathe([0, 86.5, 0], [0, 1, 0], [[-0.7, 7], [0, 7.9], [0.7, 7]], 26, STEEL[0] as Tone);
  });
  root.add(model);
  site.spot(s, side * 47, -17, root.position);
  root.updateMatrixWorld(true);
  site.stand(root, s, 60, 300);
  const crowd = new Followers(root.position.clone(), inside, site.quality.density < 0.8 ? 150 : 280);
  site.stand(crowd.mesh, s, 120, 300);
  site.each(s - 220, s + 120, (_t, _s, dt) => crowd.update(dt, root.position.y + 9, root.position.y + 50));
  // Its light falls on the way, and that of the others stays away from it.
  for (const d of [-34, 0, 34]) site.lamp(site.spot(s + d, side * 15, 4), '#ffb040', 44, 0.85, 0.05);
  site.halo(site.spot(s, side * 24, 10), 44, '#c87a1c', 0.3);
  candle(site, s - 44, -side * 17, site.burrow.floor(s - 44, -side * 17), 1.2);
  candle(site, s + 46, -side * 18, site.burrow.floor(s + 46, -side * 18), 1.05);
}

// --------------------------------------------------------------------------------- the last quiet room

/** The door as round as its owner: his coat on both wings, strained by one cord, and behind the glass his supper. */
export function bellyRoom(site: Site, span: Span): void {
  const { from, to, side } = span;
  const { path, burrow, rng } = site;
  const s = to - 5;
  const root = new THREE.Group();
  site.spot(s, 0, 0, root.position);
  root.rotation.y = -path.heading(s);
  const radius = 11.4;
  const variant = letterGlass('den-belly', { size: 1.3, layers: 4, speed: 0.2, liquid: '#101a6c', tone: '#ffb83c', power: 0.95 });
  const [coat, dark] = tones('#7a2440', '#3c1430') as [Tone, Tone];
  root.add(made((bench) => {
    // The wall around it, and a ring of brass.
    const gold = bench('gold');
    const skin = bench('skin');
    const n = 48;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      const p = (q: number, r: number, z: number): Point => [Math.cos(q) * r, Math.sin(q) * r, z];
      skin.quad([p(a, radius, 0), p(a, 32, 0), p(b, 32, 0), p(b, radius, 0)], dark, [0.9, 0.35, 0.35, 0.9]);
    }
    gold.tube(Array.from({ length: n }, (_, i): Point => { const a = (i / n) * Math.PI * 2; return [Math.cos(a) * (radius + 0.4), Math.sin(a) * (radius + 0.4), 0.3]; }), 0.95, 10, BRASS[1] as Tone, { closed: true });
    // His collar, and a hat that hangs over all of it.
    for (const k of [-1, 1]) skin.quad([[0, 11.8, 2.2], [k * 7, 13.4, 1.6], [k * 8.4, 10, 2], [k * 1.4, 9, 3]].map((q) => q as unknown as Point) as unknown as [Point, Point, Point, Point], coat, 1.1);
  }));
  const wings = [-1, 1].map((k) => {
    const wing = new THREE.Group();
    wing.position.x = k * radius;
    wing.add(made((bench) => {
      // Half a ball that swells towards the visitor.
      const glass = bench(`glass|${variant}`);
      const cloth = bench('skin');
      const gold = bench('gold');
      const n = 14;
      const at = (i: number, j: number, out = 0): Point => {
        const v = (i / n) * Math.PI - Math.PI / 2;
        const u = (j / n) * (Math.PI / 2);
        const r = radius + out;
        return [k * Math.cos(v) * Math.cos(u) * r - k * radius, Math.sin(v) * r, Math.cos(v) * Math.sin(u) * r * 0.42];
      };
      const face = (m: ReturnType<Bench>, i: number, j: number, out: number, tone: Tone, light: number): void => {
        const q = [at(i, j, out), at(i, j + 1, out), at(i + 1, j + 1, out), at(i + 1, j, out)] as [Point, Point, Point, Point];
        m.quad(k > 0 ? [q[1], q[0], q[3], q[2]] : q, tone, light);
      };
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          // Where the coat does not close any more one sees the glass.
          const open = Math.abs(i + 0.5 - n * 0.44) < 4.6 && j > n * 0.62;
          if (open) face(glass, i, j, 0, new THREE.Color('#dfe8ff'), 1);
          else face(cloth, i, j, 0.3, coat, 0.7 + 0.5 * (j / n));
        }
      }
      for (const y of [-6, -1, 4, 8]) gold.ball(-k * radius + k * 3.4, y, Math.sqrt(Math.max(0, radius ** 2 - y * y)) * 0.42 + 0.3, [0.85, 0.85, 0.5], BRASS[1] as Tone, 12, 8);
    }));
    root.add(wing);
    return { wing, k };
  });
  site.stand(root, s, 14, 290);
  let open = 0;
  site.each(from - 40, to + 60, (t, now, dt) => {
    const wanted = now > to - 74 ? 1 : 0;
    if (wanted && open < 0.02) {
      site.sound('door_open', { gain: 0.9, rate: 0.75 });
      site.sound('light', { gain: 0.5, delay: 0.3 });
    }
    open += (wanted - open) * (1 - Math.exp(-dt * 2.6));
    if (wanted && open < 0.02) open = 0.021;
    // Until then it breathes.
    const breath = 1 + 0.018 * Math.sin(t * 1.4) * (1 - open);
    for (const { wing, k } of wings) {
      wing.rotation.y = k * open * 1.85;
      wing.scale.set(1, 1, breath);
    }
  });
  site.lamp(site.spot(to - 26, 0, 13), '#ffb858', 46, 1.1, 0.06, 5);
  for (const [k, d] of [28, 78, 126].entries()) {
    const x = side * (k % 2 ? -1 : 1) * 18;
    candle(site, from + d, x, burrow.floor(from + d, x), rng.range(1, 1.25));
  }
  prop(site, from + 6, 15.6, 12.6, -10.8, 6);
  litter(site, { ...span, from: from + 10, to: to - 14 }, { balls: 7, sheets: 7, letters: 6, books: 5, jars: 7, hung: 2 }, `belly${from}`);
}
