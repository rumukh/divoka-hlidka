import * as THREE from 'three';

import { type Point, type Tone, tones } from '../mesher';
import { transform } from '../scatter';
import { surface } from '../surface';
import { candle, jarOnWall, litter, RAGS } from './blot-dress';
import { curtain, pool } from './blot-ink';
import type { Site, Span } from './blot-kit';
import { post } from './blot-print';
import { ballModel, BRASS, hamModel, JAR, JARS, jarModel, made, PAGE, pageModel, signBoard } from './blot-props';
import { Copies } from './copies';
import { type Bench, forge } from './town-kit';

/** The hall in which Captain Kaňka lives: four parts, each of them wilder than the one before. */

/** Crumpled letters that stick to the walls, thousands of them if one counts those that are painted. */
function crumpled(site: Site, { from, to }: Span, per: number): void {
  const { assets, burrow, rng, quality } = site;
  const share = 0.5 + 0.5 * Math.min(1, quality.density);
  for (let n = Math.round(((to - from) / 100) * per * share); n > 0; n--) {
    const s = rng.range(from, to);
    const side = rng.chance(0.5) ? 1 : -1;
    const { p, n: out } = burrow.face(s, burrow.angle(s, rng.range(-8, burrow.size(s).top * 0.75), side));
    const size = rng.range(1.2, 3.6);
    site.put(ballModel(assets, rng.int(0, 1)), s, transform(p.x + out.x * size * 0.3, p.y + out.y * size * 0.3, p.z + out.z * size * 0.3, rng.range(0, 6), size, rng.range(0, 3)), { variant: post() });
  }
}

/** A string of golden letters from wall to wall, high above the way. */
function bunting(site: Site, s: number, y: number, k: number): void {
  const { assets, burrow } = site;
  const half = Math.min(burrow.size(s).half, 44);
  const n = 11;
  const at = (i: number): readonly [number, number] => { const t = (i / n) * 2 - 1; return [t * half, y + 7 * t * t]; };
  const line = made((bench) => bench('cloth').tube(Array.from({ length: n + 1 }, (_, i): Point => { const p = site.spot(s, ...at(i)); return [p.x, p.y, p.z]; }), 0.16, 5, tones('#e8d2a0')[0] as Tone, { caps: false }));
  site.stand(line, s, 10, 250);
  for (let i = 1; i < n; i++) {
    const [x, h] = at(i);
    site.put(hamModel(assets, i * 3 + k), s, site.place(s, x, h, 0.3 * Math.sin(i * 7 + k), 0.72), { small: true });
  }
}

/** A chandelier made of quills: a ring of brass, and a candle over every other feather. */
function chandelier(site: Site, s: number, x: number, y: number): void {
  const ring = forge(site.assets, 'den_lustre', (bench: Bench) => {
    const gold = bench('gold');
    for (const [r, h] of [[8.4, 0], [4.6, 2.6]] as const) gold.tube(Array.from({ length: 36 }, (_, i): Point => { const a = (i / 36) * Math.PI * 2; return [Math.cos(a) * r, h, Math.sin(a) * r]; }), 0.42, 7, BRASS[1] as Tone, { closed: true });
    gold.lathe([0, -3, 0], [0, 1, 0], [[0, 0.001], [0.4, 0.8], [1.4, 1.5], [2.6, 0.8], [4, 1.8], [6, 1], [9, 0.6], [30, 0.5]], 14, BRASS[0] as Tone);
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; gold.tube([[0, 4, 0], [Math.cos(a) * 5, 3.4, Math.sin(a) * 5], [Math.cos(a) * 8.4, 0.2, Math.sin(a) * 8.4]], 0.26, 6, BRASS[1] as Tone); }
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * Math.PI * 2 + 0.2;
      const [c, z] = [Math.cos(a) * 8.4, Math.sin(a) * 8.4];
      bench('cap').lathe([c, 0.3, z], [0, 1, 0], [[0, 0.62], [2.4, 0.5], [2.5, 0.001]], 9, tones('#e8cc98')[0] as Tone);
      bench('glow').lathe([c, 2.8, z], [0, 1, 0], [[0, 0.08], [0.5, 0.34], [1.6, 0.001]], 7, tones('#ffc868')[0] as Tone);
    }
  });
  site.put(ring, s, site.place(s, x, y, 0, 1));
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    // They point outwards and down: somebody only has to breathe on them.
    const m = site.place(s, x, y - 0.6, -a, 1).multiply(transform(8.6, 0, 0, 0, 0.44, 0, Math.PI + 0.75)).multiply(transform(0, -22, 0, 0, 1));
    site.put('den_quill', s, m);
  }
  site.lamp(site.spot(s, x, y + 1), '#ffc070', 78, 1.7, 0.16, 17);
}

/** Three basins, one over the other: the lowest an inkwell as large as a pond. The ink never stops. `power` 1: it runs over. */
function fountain(site: Site, s: number, x: number, power: number): void {
  const y = site.burrow.floor(s, x) - 0.6;
  const root = new THREE.Group();
  site.spot(s, x, y, root.position);
  const size = 1 + 0.35 * power;
  root.scale.setScalar(size);
  root.add(made((bench) => {
    const gold = bench('gold');
    gold.lathe([0, 0, 0], [0, 1, 0], [[0, 13], [0.6, 14.2], [3.4, 14.6], [4, 15.2], [4.8, 15.2], [5, 14], [3.2, 13.2]], 40, BRASS[0] as Tone);
    gold.lathe([0, 3, 0], [0, 1, 0], [[0, 3.4], [2, 2.4], [6, 1.7], [9, 2.6], [10, 8.4], [11, 8.8], [11.4, 8.3], [10.4, 7.4]], 32, BRASS[1] as Tone);
    gold.lathe([0, 13, 0], [0, 1, 0], [[0, 2], [2, 1.1], [6, 1], [7.4, 4.4], [8.2, 4.8], [8.5, 4.4], [7.8, 3.6]], 26, BRASS[1] as Tone);
    // A nib as its peak.
    gold.lathe([0, 20, 0], [0, 1, 0], [[0, 0.9], [2.6, 1.5], [7, 0.12]], 14, BRASS[3] as Tone);
  }));
  for (const [r, h] of [[13.4, 4.1], [7.8, 13.7], [3.9, 21.1]] as const) {
    const disc = pool(false);
    disc.scale.set(r, 1, r);
    disc.position.y = h;
    root.add(disc);
  }
  // Falling ink: round curtains.
  for (const [r, top, low] of [[8.7, 14.2, 4], [4.7, 21.4, 13.6], ...(power > 0.5 ? [[15.1, 4.9, 0]] : [])] as [number, number, number][]) {
    const sheet = curtain({ left: 0, right: r * Math.PI * 2, top, bottom: low }, [], false);
    const p = sheet.geometry.getAttribute('position');
    // The plane is rolled up; its folds are drawn by the shader as before.
    for (let i = 0; i < p.count; i++) {
      const a = p.getX(i) / r;
      const bulge = r + 0.5 * Math.sin(((top - p.getY(i)) / (top - low)) * Math.PI);
      p.setXYZ(i, Math.cos(a) * bulge, p.getY(i), Math.sin(a) * bulge);
    }
    (sheet.material as THREE.ShaderMaterial).vertexShader = (sheet.material as THREE.ShaderMaterial).vertexShader.replace('p.z *= smoothstep(-0.2, 2.6, gapAt(p.xy)) * 0.8 + 0.2;', 'p = position;');
    sheet.frustumCulled = false;
    root.add(sheet);
  }
  site.stand(root, s, 24, 290);
  site.lamp(site.spot(s, x * 0.8, y + 16), '#5a6cff', 60, 1.1 + 0.6 * power, 0.05);
  site.halo(site.spot(s, x, y + 24 * size), 26, '#3a48e8', 0.4 + 0.3 * power);
  site.each(s - 240, s + 40, (_t, _s, dt) => {
    if (Math.random() < dt * (5 + 16 * power)) site.splash({ position: site.spot(s, x, y + 27 * size), count: 2, velocity: new THREE.Vector3(0, 11 + 8 * power, 0), spread: 5 + 6 * power, radius: 0.6, size: 0.5, life: 1.9, gravity: 20 });
  });
}

/** His throne on a hill of books and cushions. It is empty now: he is busy. */
function throne(site: Site, s: number, x: number): void {
  const { assets, burrow, rng } = site;
  const y = burrow.floor(s, x) - 1;
  const turn = -Math.sign(x) * 0.95;
  for (let i = 0; i < 46; i++) {
    const a = rng.range(0, 6.28);
    const r = 5 + 17 * Math.sqrt(rng.next());
    const h = Math.max(0, 9.4 * (1 - (r / 22) ** 1.4));
    const [dx, ds] = [Math.cos(a) * r, Math.sin(a) * r];
    if (i % 4 === 0) site.put('den_cushion', s, site.place(s + ds, x + dx, y + h + 0.8, a, 1.25, rng.range(-0.2, 0.2), rng.range(-0.2, 0.2)), { small: true, tint: RAGS[i % RAGS.length] as string });
    else for (let k = h; k > -2; k -= 3.6) site.put('den_book', s, site.place(s + ds, x + dx, y + k, a * 3 + k, 1.3, rng.range(-0.12, 0.12), rng.range(-0.12, 0.12)), { tint: RAGS[(i + Math.round(k)) % RAGS.length] ?? '#a83248', small: true });
  }
  site.put('den_chair', s, site.place(s, x, y + 8.6, turn, 1.3), { cast: true });
  for (const [k, d] of [-17, 17].entries()) candle(site, s + d, x - Math.sign(x) * 11, y + 2, 1.35, k === 0);
  for (let i = 0; i < 7; i++) site.put(jarModel(assets, i % JARS), s, site.place(s - 14 + i * 4.6, x - Math.sign(x) * (15 + 2 * Math.sin(i * 3)), y + 1.6, i, 1.15), { variant: JAR });
  const board = signBoard('KAPITÁN', 4.4, 'red', 0);
  site.spot(s, x, y + 47, board.position);
  board.rotation.set(0, -site.path.heading(s) + turn, 0.06);
  site.stand(board, s, 10, 260);
  site.lamp(site.spot(s, x - Math.sign(x) * 9, y + 27), '#ffc070', 60, 1.5, 0.1);
}

/** Pages that come down from the dome, beside the way. */
function rain(site: Site, { from, to }: Span, count: number): void {
  const { assets } = site;
  const sheets = new Copies(assets.parts(pageModel(assets, 0)), count, (name) => surface(name, PAGE));
  site.stand(sheets.group, (from + to) / 2, (to - from) / 2 + 60, 1e6);
  const m = new THREE.Matrix4();
  site.each(from - 120, to, (t, s) => {
    sheets.begin();
    for (let i = 0; i < count; i++) {
      const q = (t * (0.07 + 0.012 * (i % 5)) + i * 0.618) % 1;
      const d = Math.floor((s + 150 - i * 11.3) / 150) * 150 + i * 11.3 - 10;
      if (d < from || d > to) continue;
      const x = (i % 2 ? 1 : -1) * (14 + ((i * 7.7) % 26)) + 3 * Math.sin(t * 1.1 + i);
      const p = site.spot(d, x, 40 - 54 * q);
      sheets.add(m.copy(transform(p.x, p.y, p.z, t * 0.6 + i, 0.85, 1.2 + 0.7 * Math.sin(t * 1.7 + i * 2), 0.6 * Math.cos(t * 1.3 + i))));
    }
    sheets.end();
  });
}

/** A fall of ink that comes out of the wall, `wide` across. */
function fall(site: Site, s: number, side: number, wide: number): void {
  const { burrow, path } = site;
  const x = side * Math.min(burrow.size(s).half * 0.92, 44);
  const sheet = curtain({ left: -wide / 2, right: wide / 2, top: 34, bottom: burrow.floor(s, x) - 3 }, [], false);
  site.spot(s, x, 0, sheet.position);
  sheet.rotation.y = -path.heading(s) - side * 1.05;
  site.stand(sheet, s, wide / 2, 290);
  site.halo(site.spot(s, x - side * 4, -9), 20, '#3444e0', 0.5);
}

export function hall(site: Site, span: Span, part: number): void {
  const { from, to, side } = span;
  const { burrow, rng } = site;
  // Candles in clusters, with real dark between them.
  for (let s = from + 36, k = 0; s < to - 10; s += 62, k++) {
    const way = (k + part) % 2 ? 1 : -1;
    const x = way * rng.range(19, 26);
    const y = burrow.floor(s, x);
    site.put('den_pile', s, site.place(s, x, y - 10, k, 1.05));
    candle(site, s, x, y + 7.8, 1.2, true, part === 3 ? '#ffb468' : '#ffa648');
    candle(site, s + 7, x + way * 4.4, y, 1.05, false);
    if (k % 2) candle(site, s - 6, x + way * 3, y, 0.8, false);
  }
  for (let s = from + 90, k = 0; s < to - 40; s += 150, k++) bunting(site, s, 20 + (k % 2) * 4, k + part);
  crumpled(site, span, part === 2 ? 20 : 15);
  litter(site, { ...span, from: from + 6, to: to - 6 }, { balls: 13, sheets: 7, letters: 5, books: 4, jars: 8 }, `hall${part}`);
  // Jars on every ledge: what he has not yet drunk.
  for (let s = from + 14; s < to - 10; s += 15) {
    const way = rng.chance(0.5) ? 1 : -1;
    jarOnWall(site, s, rng.range(1, 18), way, rng.int(0, JARS - 1), rng.range(1.2, 1.8));
  }
  for (const { s, x, radius } of site.placed('inkjet', from, to)) {
    // The puddle that it comes from.
    const puddle = pool(false);
    puddle.scale.set(radius * 2.3, 1, radius * 2.3);
    site.spot(s, x, burrow.floor(s, x) + 0.42, puddle.position);
    site.stand(puddle, s, 8, 250);
  }
  if (part === 0) {
    chandelier(site, from + 122, -side * 5, 27);
    chandelier(site, from + 254, 0, 25);
    throne(site, from + 330, -side * 43);
    fountain(site, from + 500, side * 36, 0);
  } else if (part === 1) {
    for (let k = 0; k < 9; k++) site.geyser({ s: from + 70 + k * 56, x: (k % 2 ? 1 : -1) * (19 + 5 * Math.sin(k * 3)), radius: 1.5, period: 3.6, on: 1.3, phase: k * 0.37 });
    fall(site, from + 210, side, 15);
    fountain(site, from + 420, -side * 36, 0.2);
    chandelier(site, from + 330, side * 4, 27);
  } else if (part === 2) {
    rain(site, span, 26);
    for (let s = from + 60; s < to - 20; s += 17) {
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(15, 38);
      site.put('den_quill', s, site.place(s, x, burrow.floor(s, x) - 1, rng.range(0, 6), rng.range(0.7, 1), rng.range(-0.2, 0.2), rng.range(-0.2, 0.2)));
    }
    chandelier(site, from + 210, -side * 4, 28);
    chandelier(site, from + 522, 0, 26);
  } else {
    for (let k = 0; k < 12; k++) site.geyser({ s: from + 60 + k * 46, x: (k % 2 ? 1 : -1) * (18 + 7 * Math.abs(Math.sin(k * 2))), radius: 1.9, period: 3, on: 1.4, phase: k * 0.29 });
    for (const [k, d] of [130, 236, 420, 540].entries()) fall(site, from + d, k % 2 ? side : -side, 16);
    fountain(site, from + 300, side * 37, 1);
    // The floor drowns.
    const flood = site.flood(from - 60, to + 40, 90, -16.4);
    let level = 0;
    let on = false;
    site.on('gush', () => { on = true; });
    site.each(from - 200, to + 60, (t, s, dt) => {
      if (on || s > from + 30) level += (1 - level) * (1 - Math.exp(-dt * 0.5));
      for (const mesh of flood) mesh.position.y = 3.7 * level + 0.12 * Math.sin(t * 1.3) * level;
    });
  }
}
