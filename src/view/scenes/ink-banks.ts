import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import { Random } from '../../core/rng';
import type { LevelDef } from '../../game/types';
import type { Assets } from '../assets';
import { mistField } from '../air';
import type { Tone } from '../mesher';
import { transform } from '../scatter';
import { surface } from '../surface';
import { curtain } from './ink-flow';
import { ANGLER } from './ink-folk';
import { crane, crumpled, dropper, INKS, loose, mountain, PINS, pile, pin, rubber, ruler, shavings, slateBoard, span } from './ink-kit';
import { whole } from './ink-melt';
import { boats, books, covers, glassy, graph, matches, mirrored, polish, scale, sheets, slate } from './ink-print';
import { crate, farBottle, farQuill, farTree, litter, lone, moored, protractor, quay, setSquare, sharpener, spill, tree } from './ink-props';
import type { Story } from './ink-story';
import { build, forge } from './town-kit';

/**
 * Everything on the banks of the river of ink that keeps still: a country made of the things on a desk. Every part of
 * the flight has its own plants, houses and lamps.
 */

/** What this file needs of the scenery. */
export interface Site {
  assets: Assets;
  path: FlightPath;
  level: LevelDef;
  story: Story;
  /** World height of the ink and of the ground. */
  ink(s: number): number;
  ground(s: number, x: number): number;
  bank(s: number, side: -1 | 1): number;
  /** Puts a copy of a model there, unless it reached into the way. */
  add(model: string, s: number, place: THREE.Matrix4, more: { variant: string; color?: THREE.Color | undefined; far?: string | undefined }): boolean;
  /** Something single that reaches along the way from `from` to `to`. It is seen from `far` units before that until the hero is past it. */
  stand(node: THREE.Object3D, from: number, to: number, far: number): void;
  lamp(position: THREE.Vector3, color: THREE.ColorRepresentation, radius: number, power: number, flicker: number, halo: number): void;
}

interface Set {
  turn?: number;
  scale?: number | [number, number, number];
  /** So deep it stands in the ground, or so high above it. */
  sink?: number;
  lean?: number;
  variant?: string;
  color?: THREE.Color | undefined;
  far?: string;
}

type Side = -1 | 1;
const SIDES: readonly Side[] = [-1, 1];
const QUILLS = ['quill_goose', 'quill_raven', 'quill_owl', 'quill_pheasant'] as const;
const BOTTLES = ['bottle_a', 'bottle_b', 'bottle_c', 'bottle_d'] as const;

/** The quills of this copy sway in the wind, each around its own root. */
function reedy(): string {
  const variant = polish('ink-reeds');
  for (const name of ['petal', 'skin']) {
    const material = surface(name, variant);
    if (material.defines.WIND) continue;
    material.defines.WIND = 1;
    material.uniforms.uLeafy = { value: 0 };
    material.needsUpdate = true;
  }
  return variant;
}

export class Banks {
  private readonly rng = new Random('banks');
  private readonly p = new THREE.Vector3();
  private readonly glass = glassy();
  private readonly plain = polish();
  private readonly written = sheets();
  private readonly bound = books();
  private readonly covered = covers();

  constructor(private readonly site: Site) {
    const { level, path } = site;
    level.sections.forEach((section, i) => {
      const from = path.starts[i] as number;
      const to = from + section.length;
      switch (section.zone) {
        case 'gate':
          this.gate(from, to);
          break;
        case 'quills':
          this.quills(from, to, section.challenges !== undefined);
          break;
        case 'falls':
          this.falls(from, to, section.challenges !== undefined);
          break;
        case 'harbour':
          this.harbour(from, to);
          break;
        case 'raft':
          this.roads(from, to);
          break;
        case 'compass':
          this.geometry(from, to, section.challenges !== undefined);
          break;
        case 'nibs':
          this.nibs(from, to);
          break;
        case 'blotters':
          this.blotters(from, to, section.challenges !== undefined);
          break;
        case 'flood':
        case 'tube':
          this.gorge(from, to);
          break;
        case 'mouth':
          this.mouth(from, to);
          break;
        default:
          break;
      }
    });
    this.dyes();
  }

  // ------------------------------------------------------------------------------ helpers

  /** World position of a place: `x` in path space, `up` units above the ground. */
  private at(s: number, x: number, up = 0): THREE.Vector3 {
    const { px, pz, rx, rz } = this.site.path.frame(s);
    const l = Math.hypot(rx, rz) || 1;
    return this.p.set(px + (rx / l) * x, this.site.ground(s, x) + up, pz + (rz / l) * x);
  }

  /** `d`: distance from the bank, outwards. */
  private set(model: string, s: number, side: Side, d: number, o: Set = {}): boolean {
    return this.put(model, s, side * (this.site.bank(s, side) + d), o);
  }

  private put(model: string, s: number, x: number, { turn = this.rng.range(0, 6.28), scale: size = 1, sink = 0, lean = 0, variant = this.plain, color, far }: Set = {}): boolean {
    // Somebody sits on the beach between the falls, and nothing may hide him.
    if (x < 0 && x > -80 && this.seated(s, 46)) return false;
    const p = this.at(s, x, -sink);
    const place = transform(p.x, p.y, p.z, -this.site.path.heading(s) + turn, size, lean * this.rng.range(-1, 1), lean * this.rng.range(-1, 1));
    return this.site.add(model, s, place, { variant, color, far });
  }

  /** Is Captain Kaňka so near? */
  private seated(s: number, near: number): boolean {
    const { drink } = this.site.story;
    return drink !== null && Math.abs(s - drink) < near;
  }

  /** The front of a model looks at the river. */
  private readonly facing = (side: Side): number => (-side * Math.PI) / 2;

  /** Map pins with glowing heads along both banks, in turn. */
  private pins(from: number, to: number, every: number, kinds: readonly number[], d = 3): void {
    const { rng, site } = this;
    let side: Side = 1;
    for (let s = from; s < to; s += every * rng.range(0.85, 1.15)) {
      side = side > 0 ? -1 : 1;
      const k = rng.pick(kinds);
      const size = rng.range(0.9, 1.25);
      const x = side * (site.bank(s, side) + d + rng.range(-1, 2.5));
      if (!this.put(pin(site.assets, k), s, x, { scale: size, lean: 0.12, sink: 0.3 })) continue;
      site.lamp(this.at(s, x, 10.3 * size), PINS[k] as Tone, 27, 1.35, 0, 5.4);
    }
  }

  /** A wood of pencils. */
  private wood(s: number, side: Side, d: number, count: number, size = 1): void {
    const { rng, site } = this;
    for (let i = 0; i < count; i++) {
      const k = rng.int(0, 4);
      this.set(tree(site.assets, k), s + rng.range(-9, 9), side, d + rng.range(0, 14) * size, { scale: size * rng.range(0.65, 1.2), lean: 0.1, far: farTree(site.assets, k) });
    }
  }

  /** Small things near the shore. */
  private strand(from: number, to: number, every: number): void {
    const { rng, site } = this;
    for (let s = from; s < to; s += every * rng.range(0.6, 1.4)) {
      const side = rng.pick(SIDES);
      const what = rng.next();
      const d = rng.range(1.5, 13);
      if (what < 0.32) this.set(crumpled(site.assets, rng.int(0, 2)), s, side, d, { scale: rng.range(0.9, 2.7), variant: this.written, sink: -0.4 });
      else if (what < 0.58) this.set(loose(site.assets, rng.int(0, 2)), s, side, d + 5, { turn: rng.range(-0.8, 0.8), scale: rng.range(0.7, 1.15), variant: this.written, lean: 0.06, sink: -0.35 });
      else if (what < 0.8) this.set(shavings(site.assets, rng.int(0, 4)), s, side, d, { scale: rng.range(0.9, 2), lean: 0.4, sink: -0.5 });
      else this.set(litter(site.assets, rng.int(0, 1)), s, side, d + 4, { scale: rng.range(0.7, 1.1) });
    }
  }

  /** Open books far away, one behind the other. */
  private mountains(from: number, to: number, every: number, size = 1): void {
    const { rng, site } = this;
    for (let s = from; s < to; s += every * rng.range(0.7, 1.3)) {
      for (const side of SIDES) {
        const d = rng.range(85, 185);
        const high = (22 + d * 0.22) * size * rng.range(0.75, 1.35);
        this.set(mountain(site.assets, rng.int(0, 7)), s, side, d, { turn: rng.range(-0.5, 0.5), scale: [high * rng.range(0.62, 0.9), high, high * rng.range(1.35, 1.8)], variant: this.covered, sink: 1.5 });
      }
    }
  }

  /** An inkwell as a tower, with a light in it. */
  private tower(s: number, side: Side, d: number, size: number, k = this.rng.int(0, 7)): void {
    const kind = this.rng.int(0, 3);
    const { site } = this;
    if (!this.set(BOTTLES[kind] as string, s, side, d, { turn: this.facing(side) + this.rng.range(-0.5, 0.5), scale: size, sink: 0.4, variant: this.glass, color: INKS[k], far: farBottle(site.assets, kind) })) return;
    if (d < 40) site.lamp(this.at(s, side * (site.bank(s, side) + d - size * 2.4), size * 2), INKS[k] as Tone, 22 + size * 3, 0.9, 0, 0);
  }

  private mist(from: number, to: number, count: number, tone: string, power: number, d: readonly [number, number], up = 2): void {
    const { rng } = this;
    const places = Array.from({ length: count }, () => {
      const s = rng.range(from, to);
      const side = rng.pick(SIDES);
      return { position: this.at(s, side * (this.site.bank(s, side) + rng.range(...d)), up + rng.range(0, 3)).clone(), size: rng.range(16, 34) };
    });
    const node = mistField(places, tone, power);
    this.site.stand(node, from, to, 420);
  }

  // --------------------------------------------------------------------------------- parts

  /** In front of the library, and the first bends. */
  private gate(from: number, to: number): void {
    const { rng, site } = this;
    if (from < 100 && site.story.gush !== null) {
      // The courtyard. Somebody has left sheets and books there, and lamps stand along the way.
      const paved = (x: number, y: number): number => site.ground(from, x) - site.ink(from) - y - 0.4;
      for (let i = 0; i < 9; i++) this.put(loose(site.assets, i % 3), from + 8 + i * 20, (i % 2 ? 1 : -1) * rng.range(14, 32), { turn: rng.range(-0.8, 0.8), scale: rng.range(0.7, 1.1), variant: this.written, sink: paved(0, 0.3) });
      for (const s of [18, 66, 114, 162]) {
        for (const x of [-15.5, 15.5]) {
          if (x < 0 && s > 100) continue;
          this.put(pin(site.assets, 0), from + s, x, { scale: 1.1, lean: 0.08, sink: paved(x, 0) });
          site.lamp(this.at(from + s, x, 11.3 - paved(x, 0)), PINS[0] as Tone, 30, 1.3, 0, 5.4);
        }
      }
      for (let i = 0; i < 5; i++) for (const side of SIDES) this.wood(from + 100 + i * 20, side, 14, 3);
      this.mountains(from + 60, to, 56, 1.1);
      return;
    }
    this.pins(from + 24, to, 42, [0, 0, 1]);
    this.strand(from + 20, to, 8);
    this.mountains(from + 60, to, 62);
    for (let s = from + 40; s < to; s += 46) this.wood(s, s % 92 < 46 ? 1 : -1, rng.range(10, 24), 4);
    for (let s = from + 150; s < to; s += 95) this.set(lone(site.assets, rng.int(0, 7)), s, rng.pick(SIDES), 15, { variant: this.bound, scale: rng.range(0.9, 1.3) });
    this.tower(from + 176, 1, 21, 4.6, 2);
    this.tower(from + 330, -1, 26, 5.2, 4);
    this.set(sharpener(site.assets), from + 262, 1, 17, { turn: this.facing(1) + 0.5, scale: 1.5, sink: 0.3 });
    this.set(slateBoard(site.assets), from + 236, -1, 20, { turn: this.facing(-1) - 0.4, variant: slate(), sink: 0.2 });
    this.mist(from + 40, to, 16, '#8a9ae0', 0.22, [2, 40]);
  }

  /** Shallows full of quills. */
  private quills(from: number, to: number, asked: boolean): void {
    const { rng, site } = this;
    const swaying = reedy();
    for (let s = from - 10; s < to; s += asked ? 21 : 15) {
      for (const side of SIDES) {
        // Somebody is fishing here.
        if (!asked && side < 0 && s > from + ANGLER.at - ANGLER.before && s < from + ANGLER.at + ANGLER.behind) continue;
        // They stand in clumps, and between the clumps one sees the shore.
        const thick = 0.5 + 0.5 * Math.sin(s * 0.031 + side * 1.4);
        const count = Math.round(1 + 3.4 * thick);
        const middle = 17 + rng.range(0, 9) + 9 * (1 - thick);
        for (let i = 0; i < count; i++) {
          const k = rng.int(0, 3);
          this.put(QUILLS[k] as string, s + rng.range(-6, 6), side * (middle + rng.range(-3.4, 6 + 6 * thick)), { scale: rng.range(0.55, 1.12), sink: rng.range(0.5, 3), lean: 0.09, variant: swaying, far: farQuill(site.assets, k) });
        }
      }
    }
    this.pins(from + 10, to, 46, [2, 2, 0, 3], 1.5);
    this.strand(from, to, 12);
    this.mountains(from, to, 74, 0.9);
    for (let s = from + 60; s < to; s += 118) {
      this.wood(s, rng.pick(SIDES), 14, 3, 1.1);
      this.tower(s + 40, rng.pick(SIDES), rng.range(18, 34), rng.range(3.6, 6));
    }
    this.mist(from, to, Math.round((to - from) / 17), '#7ab0e8', 0.3, [-22, 26], 1);
  }

  /** Cliffs of books and slate, over which ink runs down everywhere. */
  private falls(from: number, to: number, asked: boolean): void {
    const { rng, site } = this;
    const { level, path, assets } = site;
    // Over every curtain a huge book lies across the river: from its edge the ink pours down.
    level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        const s = (path.starts[i] as number) + spawn.at;
        if (s < from || s >= to) continue;
        if (spawn.kind === 'wall' && spawn.look === 'inkfall') {
          const q = path.frame(s + 7.2);
          const wide = 62;
          site.add(span(assets, Math.round(s) % 8, wide), s, transform(q.px, path.frame(s).py + 9.3, q.pz, -path.heading(s), 1), { variant: this.bound });
          for (const side of SIDES) this.stack(s + 6, side, 3.2, 20);
        } else if (spawn.kind === 'jet' && spawn.from === 'roof' && spawn.x === 0) this.pipette(s, [-5.2, 0, 5.2]);
      }
    });
    for (let s = from + 26; s < to; s += asked ? 60 : 44) {
      const side = rng.pick(SIDES);
      this.stack(s, side, rng.range(1, 4), rng.range(12, 26));
      this.stack(s + 14, side > 0 ? -1 : 1, rng.range(5, 10), rng.range(20, 34));
    }
    // Falls at the sides, from slates and books that stick out of the cliff.
    let side: Side = -1;
    for (let s = from + 118; s < to - 20; s += asked ? 84 : 76) {
      side = side < 0 || this.seated(s, 60) ? 1 : -1;
      this.sideFall(s, side, rng.range(13, 18), rng.range(15, 21), rng.chance(0.5));
    }
    this.pins(from + 14, to, 38, [0, 2, 0], 1);
    this.strand(from, to, 16);
    for (let s = from + 40; s < to; s += 82) this.tower(s, rng.pick(SIDES), 4, rng.range(1.6, 2.6), rng.pick([1, 2, 6]));
    this.mist(from, to, Math.round((to - from) / 24), '#6fb8e0', 0.28, [-12, 8], 1);
  }

  /** A pile of books against a cliff. */
  private stack(s: number, side: Side, d: number, high: number): void {
    const { rng, site } = this;
    const { name } = pile(site.assets, rng.int(0, 5), 6, 20, 13);
    this.set(name, s, side, d + 4, { turn: this.facing(side) + rng.range(-0.35, 0.35), scale: high / 24, variant: this.bound, sink: 0.8 });
  }

  private sideFall(s: number, side: Side, wide: number, high: number, slated: boolean): void {
    const { site, rng } = this;
    const { path, assets } = site;
    const x = side * (site.bank(s, side) + 0.4);
    const q = path.frame(s);
    const l = Math.hypot(q.rx, q.rz) || 1;
    const [px, pz, y] = [q.px + (q.rx / l) * x, q.pz + (q.rz / l) * x, site.ink(s)];
    const turn = -path.heading(s) + this.facing(side);
    const sheet = curtain({ left: -wide / 2, right: wide / 2, top: high, bottom: -0.8, dye: rng.pick(['#0fae66', '#18a0c0', '#e08a18']), dyed: 0.65 });
    sheet.position.set(px, y, pz);
    sheet.rotation.y = turn;
    site.stand(sheet, s, s, 330);
    if (slated) {
      const board = transform(px + (q.rx / l) * side * 5.5, y + high - 0.6, pz + (q.rz / l) * side * 5.5, turn, [wide / 32, 0.32, 1], 1.35);
      site.add(slateBoard(assets), s, board, { variant: slate() });
    } else {
      const k = rng.int(0, 7);
      site.add(lone(assets, k), s, transform(px + (q.rx / l) * side * 6.4, y + high - 3.4, pz + (q.rz / l) * side * 6.4, turn, [(wide + 3) / 22, 0.8, 0.9]), { variant: this.bound });
    }
    site.lamp(new THREE.Vector3(px - (q.rx / l) * side * 4, y + 8, pz - (q.rz / l) * side * 4), slated ? '#7fd0ff' : '#ffb860', 26, 1, 0, 0);
  }

  /** Droppers hang from a ruler across the river. Their rubber is put on in ink-stage.ts, because it is squeezed. */
  private pipette(s: number, xs: readonly number[]): void {
    const { site } = this;
    const { path, assets } = site;
    const q = path.frame(s);
    const turn = -path.heading(s);
    const rack = forge(assets, 'ink_rack', (bench) => {
      ruler(bench('cloth'), -23, 23, 19.6, 1.2, 2.6);
      const [skin, gold] = [bench('skin'), bench('gold')];
      for (const x of xs) {
        gold.lathe([x, 18.2, 0], [0, 1, 0], [[0, 2.3], [0, 2.7], [0.9, 2.7], [0.9, 2.3]], 18, BRASSY);
        skin.beam([x, 18.8, 0], [x, 20.4, 0.9], 0.5, 0.5, STRING, 0.05);
      }
      for (const x of [-22, 22]) skin.beam([x, -9, 0.4], [x, 21.4, 0.4], 1.3, 1.3, STRING, 0.12);
    });
    site.add(rack, s, transform(q.px, q.py, q.pz, turn, 1), { variant: scale() });
    const l = Math.hypot(q.rx, q.rz) || 1;
    for (const x of xs) site.add(dropper(assets), s, transform(q.px + (q.rx / l) * x, q.py + 7.6, q.pz + (q.rz / l) * x, turn, 1), { variant: this.plain });
  }

  /** Quays of books, cranes of rulers, crates of matches. */
  private harbour(from: number, to: number): void {
    const { rng, site } = this;
    const { assets, path } = site;
    const wooden = matches();
    const measured = scale();
    const folded = boats();
    let k = 0;
    for (const side of SIDES) {
      for (let s = from + 40 + (side > 0 ? 24 : 0); s < to - 30; s += 49) {
        // Here and there the row of the quays is open.
        if (k++ % 5 === 4) continue;
        const x = side * (site.bank(s, side) - 1.5);
        if (!this.put(quay(assets, k % 4), s, x, { turn: this.facing(side), variant: this.bound, sink: 1.2 })) continue;
        const top = 5.6;
        for (let i = 0; i < 3; i++) {
          const [at, out] = [s + rng.range(-20, 20), x + side * rng.range(0, 5)];
          if (rng.chance(0.75)) this.put(crate(assets), at, out, { turn: this.facing(side) + rng.range(-0.5, 0.5), scale: rng.range(0.7, 1), variant: wooden, sink: -top + 1.2 });
        }
        if (k % 2) {
          this.put('desk_lamp', s + 8, x + side * 3, { turn: this.facing(side), scale: 1.05, sink: -top + 1.2 });
          site.lamp(this.at(s + 8, x + side * 1.6, top + 10), '#ffcf7a', 34, 1.7, 0, 6);
        } else {
          this.put(pin(assets, 1), s - 6, x + side * 2, { scale: 0.9, lean: 0.08, sink: -top + 1.2 });
          site.lamp(this.at(s - 6, x + side * 2, top + 8), PINS[1] as Tone, 26, 1.3, 0, 5);
        }
        // Boats lie at the wall and wait.
        if (rng.chance(0.7)) {
          const b = s + rng.range(-14, 14);
          const p = this.at(b, side * (site.bank(b, side) - 9 - rng.range(0, 4)));
          site.add(moored(assets), b, transform(p.x, site.ink(b) + 4.1, p.z, -path.heading(b) + this.facing(side) + rng.range(-0.8, 0.8), 0.86, 0.03, 0.05), { variant: folded });
          if (rng.chance(0.5)) site.lamp(p.clone().setY(site.ink(b) + 9), '#ffb45a', 18, 1.1, 0.1, 3.6);
        }
      }
    }
    // The cranes stand where a boat hangs over the way.
    let n = 0;
    site.level.sections.forEach((section, i) => {
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'post' || spawn.look !== 'swing') continue;
        const s = (path.starts[i] as number) + spawn.at;
        const side = n++ % 2 ? -1 : 1;
        const q = path.frame(s);
        const l = Math.hypot(q.rx, q.rz) || 1;
        const foot = site.ink(s) - 0.8;
        site.add(crane(assets, 20, -side * 21), s, transform(q.px + (q.rx / l) * side * 21, foot, q.pz + (q.rz / l) * side * 21, -path.heading(s), 1), { variant: measured });
        site.lamp(new THREE.Vector3(q.px + (q.rx / l) * side * 21, foot + 28.5, q.pz + (q.rz / l) * side * 21 + 1), '#ffbe68', 40, 1.5, 0, 9);
      }
    });
    for (let s = from + 60; s < to; s += 150) this.set(crane(assets, 26, 24), s + rng.range(-20, 20), rng.pick(SIDES), 16, { turn: rng.range(-1, 1), variant: measured, sink: 0.5 });
    for (let s = from + 20; s < to; s += 54) {
      this.set(pile(assets, rng.int(0, 5), 6, 20, 13).name, s, rng.pick(SIDES), rng.range(22, 44), { scale: rng.range(0.7, 1.3), variant: this.bound, sink: 0.6 });
      this.tower(s + 20, rng.pick(SIDES), rng.range(18, 40), rng.range(3, 5.6));
      this.wood(s + 30, rng.pick(SIDES), 26, 2);
    }
    lighthouse(site, from + (to - from) * 0.58, 74);
    this.mountains(from, to, 76, 1);
    this.mist(from, to, 18, '#e0a878', 0.2, [-20, 10], 1);
  }

  /** The roads before the harbour: wide and quiet. */
  private roads(from: number, to: number): void {
    const { rng, site } = this;
    this.pins(from + 10, to, 40, [0, 1, 0], 2);
    this.strand(from, to, 12);
    this.mountains(from, to, 62, 1.1);
    for (let s = from + 20; s < to; s += 66) {
      this.wood(s, rng.pick(SIDES), 12, 5);
      this.tower(s + 30, rng.pick(SIDES), rng.range(12, 30), rng.range(3, 5));
      const side = rng.pick(SIDES);
      const p = this.at(s, side * (site.bank(s, side) - 8));
      site.add(moored(site.assets), s, transform(p.x, site.ink(s) + 4.1, p.z, rng.range(0, 6), 0.8, 0.03, 0.05), { variant: boats() });
    }
    this.mist(from, to, 12, '#c8a0a8', 0.2, [-20, 20], 1);
  }

  /** Squared paper as far as one can see: here everything is measured. */
  private geometry(from: number, to: number, asked: boolean): void {
    const { rng, site } = this;
    const { assets } = site;
    const paper = graph();
    const bright = this.glass;
    for (let s = from + 10; s < to; s += 34) {
      for (const side of SIDES) this.set(loose(assets, rng.int(0, 2)), s + rng.range(-9, 9), side, rng.range(9, 32), { turn: rng.range(-0.8, 0.8), scale: rng.range(1.6, 3), variant: paper, sink: -0.5, lean: 0.03 });
    }
    for (let s = from + (asked ? 60 : 90), i = 0; s < to; s += 190, i++) {
      const side: Side = i % 2 ? -1 : 1;
      this.set(protractor(assets), s + 60, side, 92, { turn: -side * 0.7, scale: 62, sink: 5, variant: bright });
      this.set(setSquare(assets), s, side > 0 ? -1 : 1, 56, { turn: side * 0.6, scale: 48, sink: 3, variant: bright });
    }
    for (let s = from + 40; s < to; s += 88) this.set(sharpener(assets), s, rng.pick(SIDES), rng.range(8, 20), { scale: rng.range(1.1, 1.9), sink: 0.3 });
    for (let s = from; s < to; s += 7) this.set(shavings(assets, rng.int(0, 4)), s, rng.pick(SIDES), rng.range(1, 26), { scale: rng.range(1, 2.6), lean: 0.4, sink: -0.6 });
    for (let s = from + 20; s < to; s += 62) this.wood(s, rng.pick(SIDES), 16, 4, 1.1);
    this.pins(from + 16, to, 44, [2, 0, 2]);
    this.mountains(from, to, 96, 0.8);
    this.mist(from, to, Math.round((to - from) / 34), '#a8c8e8', 0.18, [-10, 40], 1);
  }

  /** Pens over pens: higher up there are more of the bridges. */
  private nibs(from: number, to: number): void {
    const { rng, site } = this;
    for (let s = from + 20, i = 0; s < to; s += 31, i++) {
      const side: Side = i % 2 ? -1 : 1;
      const q = site.path.frame(s);
      const l = Math.hypot(q.rx, q.rz) || 1;
      const x = side * rng.range(-9, 2);
      const size = rng.range(1.2, 1.7);
      // The pen lies along its own X, its point at the origin.
      const place = transform(q.px + (q.rx / l) * -x, q.py + rng.range(15, 27), q.pz + (q.rz / l) * -x, -site.path.heading(s) + (side > 0 ? Math.PI : 0) + rng.range(-0.25, 0.25), size, 0, side * rng.range(-0.12, 0.02));
      site.add('nib', s, place, { variant: this.plain });
      this.tower(s + 10, side, rng.range(3, 9), rng.range(1.6, 3.4));
      if (i % 2) this.stack(s + 16, side, 5, rng.range(10, 18));
    }
    this.pins(from + 12, to, 36, [0, 1], 1);
    this.strand(from, to, 14);
    for (let s = from + 30; s < to; s += 70) this.wood(s, rng.pick(SIDES), 16, 4);
    this.mist(from, to, 14, '#a898e0', 0.24, [-14, 8], 1);
  }

  /** Where the paper is pink and drinks. */
  private blotters(from: number, to: number, asked: boolean): void {
    const { rng, site } = this;
    const { assets } = site;
    const pink = mirrored();
    for (let s = from + 6; s < to; s += asked ? 34 : 26) {
      const side = rng.pick(SIDES);
      this.set(loose(assets, rng.int(0, 2)), s, side, rng.range(8, 26), { turn: rng.range(-0.8, 0.8), scale: rng.range(1.4, 2.6), variant: pink, sink: -0.5, lean: 0.04 });
    }
    // Blotters that rest on the banks like houses.
    for (let s = from + 30; s < to; s += 74) {
      const side = rng.pick(SIDES);
      const size = rng.range(1.5, 2.6);
      this.set('rocker', s, side, 8 + size * 5, { turn: this.facing(side) + rng.range(-0.6, 0.6), scale: size, sink: -size * 4.2, lean: 0.1 });
    }
    // Washing day: sheets hang between pencils.
    for (let s = from + 60; s < to; s += 96) this.set(this.line(), s, rng.pick(SIDES), 20, { turn: rng.range(-0.7, 0.7), variant: pink });
    this.pins(from + 14, to, 40, [1, 3, 1]);
    this.strand(from, to, 13);
    this.mountains(from, to, 70, 1);
    for (let s = from + 50; s < to; s += 90) this.tower(s, rng.pick(SIDES), rng.range(16, 30), rng.range(3, 5), rng.pick([0, 4, 7]));
    this.mist(from, to, 14, '#e8a0b8', 0.22, [-14, 24], 1);
  }

  /** Two sheets of blotting paper on a line between two pencils. */
  private line(): string {
    return forge(this.site.assets, 'ink_line', (bench) => {
      const [cloth, skin] = [bench('cloth'), bench('skin')];
      for (const x of [-17, 17]) skin.lathe([x, -2, 0], [0, 1, 0], [[0, 0.8], [18, 0.8], [20.4, 0.05]], 6, STRING);
      skin.tube([[-17, 15, 0], [-8, 14.1, 0], [0, 13.8, 0], [8, 14.1, 0], [17, 15, 0]], 0.12, 5, STRING);
      for (const [x, w, tall] of [[-7.5, 11, 9.5], [6.8, 12, 8.4]] as const) {
        cloth.quad([[x - w / 2, 14 - tall, 0.6], [x + w / 2, 14 - tall, 0.2], [x + w / 2, 14.1, 0], [x - w / 2, 14.2, 0]], PINK, [0.8, 0.8, 1.05, 1.05]);
      }
      rubber(bench, 12.6, -0.2, 3, 4.4, 2.6, 3);
    });
  }

  /** The gorge of the ink bottles: shelves up to the sky. */
  private gorge(from: number, to: number): void {
    const { rng, site } = this;
    const { path, assets } = site;
    const measured = scale();
    const board = forge(assets, 'ink_shelf', (bench) => {
      ruler(bench('cloth'), -17, 17, 0, 2.2, 2.4);
      const wood = bench('wood');
      wood.board(-17.4, 17.4, [0.2, 0.2], [0.9, 0.9], 2.1, 6.4, SHELF, 0.1);
      for (const x of [-12, 12]) wood.beam([x, 0.2, 1.4], [x, -4.2, -3.6], 0.8, 0.8, SHELF, 0.1, x);
    });
    for (const side of SIDES) {
      let row = 0;
      for (const up of [3.2, 12.6, 22.4]) {
        row++;
        for (let s = from + 6 + row * 11; s < to - 12; s += 36.5) {
          if (rng.chance(0.14)) continue;
          // The shelf sticks out of the cliff where the cliff is at this height.
          let d = 0;
          while (d < 26 && site.ground(s, side * (site.bank(s, side) + d)) < site.ink(s) + up + 2) d += 0.8;
          const x = side * (site.bank(s, side) + Math.max(1.6, d - 1.6));
          const q = path.frame(s);
          const l = Math.hypot(q.rx, q.rz) || 1;
          const y = site.ink(s) + up;
          const turn = -path.heading(s) + this.facing(side);
          if (!site.add(board, s, transform(q.px + (q.rx / l) * x, y, q.pz + (q.rz / l) * x, turn, 1), { variant: measured })) continue;
          let along = -15;
          while (along < 14) {
            const [kind, size, k] = [rng.int(0, 3), rng.range(0.95, 1.75), rng.int(0, 7)];
            along += size * 2;
            if (along + size * 2 > 16.5) break;
            const f = path.frame(s + side * along);
            const m = Math.hypot(f.rx, f.rz) || 1;
            const out = x + side * rng.range(-0.3, 1);
            site.add(BOTTLES[kind] as string, s + side * along, transform(f.px + (f.rx / m) * out, y + 0.9, f.pz + (f.rz / m) * out, turn + rng.range(-0.5, 0.5), size), { variant: this.glass, color: INKS[k], far: farBottle(assets, kind) });
            along += size * 2 + rng.range(0, 0.7);
          }
          const tone = INKS[rng.int(0, 7)] as Tone;
          if (row < 3) site.lamp(new THREE.Vector3(q.px + (q.rx / l) * (x - side * 3), y + 4, q.pz + (q.rz / l) * (x - side * 3)), tone, 24, 1.15, 0, 0);
        }
      }
    }
    for (let s = from + 20; s < to; s += 66) this.stack(s, rng.pick(SIDES), 16, rng.range(8, 16));
    this.mist(from, to, Math.round((to - from) / 26), '#8a80f0', 0.26, [-12, 5], 0.5);
  }

  /** Where the river meets the sea the land becomes low and lonely. */
  private mouth(from: number, to: number): void {
    const { rng } = this;
    this.pins(from + 16, to, 50, [2, 0], 1.5);
    this.strand(from, to + 100, 10);
    for (let s = from + 20; s < to + 120; s += 48) this.wood(s, rng.pick(SIDES), 12, 3);
    this.mountains(from, to + 120, 70, 1.1);
    this.tower(from + 90, 1, 14, 6.4, 2);
    this.tower(from + 150, -1, 22, 7.2, 6);
  }

  /** Bottles that have fallen over on the bank. Their ink runs into the river, and from here on its colour swims in it. */
  private dyes(): void {
    const { site } = this;
    const { path } = site;
    for (const [zone, at, side, k, kind, size] of [['quills', 76, -1, 0, 0, 5.2], ['falls', 34, 1, 1, 2, 4], ['harbour', 26, -1, 2, 1, 5]] as const) {
      const i = site.level.sections.findIndex((q) => q.zone === zone);
      if (i < 0) continue;
      const s = (path.starts[i] as number) + at;
      const edge = site.bank(s, side);
      const d = size * 5.6;
      const lying = this.at(s, side * (edge + d), size * 1.75).clone();
      // On its side, the mouth towards the river.
      const turn = -path.heading(s) - (side * Math.PI) / 2;
      const place = new THREE.Matrix4().makeRotationY(turn).multiply(new THREE.Matrix4().makeRotationX(Math.PI / 2 + 0.1)).scale(new THREE.Vector3(size, size, size)).setPosition(lying);
      site.add(BOTTLES[kind], s, place, { variant: this.glass, color: INKS[k] });
      const mouth = d - size * 4.6;
      const line = [0, 0.3, 0.6, 0.85, 1.15].map((t, i) => {
        const x = side * (edge + mouth - t * (mouth + 12));
        const p = this.at(s + (i % 2 ? 1.6 : -1.2) + t * 9, x).clone();
        p.y = Math.max(p.y, site.ink(s)) + (i === 0 ? size * 1.1 : 0.35) - (t > 0.8 ? 0.7 * (t - 0.8) : 0);
        return p;
      });
      const run = spill(line, [size * 0.8, size * 0.95, size * 1.3, size * 1.9, size * 2.8], INKS[k] as Tone);
      site.stand(run, s, s, 420);
      site.lamp(this.at(s, side * (edge + d * 0.5), 6), INKS[k] as Tone, 34, 1.2, 0, 0);
    }
  }
}

const BRASSY = new THREE.Color('#f0c264');
const STRING = new THREE.Color('#e8c08a');
const PINK = new THREE.Color('#ffffff');
const SHELF = new THREE.Color('#8a5a3c');

/** The lighthouse of the harbour: a candle in a bottle, on a rock of crumpled paper. */
function lighthouse(site: Site, s: number, x: number): void {
  const q = site.path.frame(s);
  const l = Math.hypot(q.rx, q.rz) || 1;
  const p = new THREE.Vector3(q.px + (q.rx / l) * x, site.ink(s), q.pz + (q.rz / l) * x);
  site.add('lighthouse', s, transform(p.x, p.y + 6, p.z, -site.path.heading(s) - Math.sign(x) * 0.7, 1.25), { variant: glassy(), color: INKS[1] });
  const rock = whole(build((bench) => rubber(bench, 0, -4, 0, 24, 10, 22)), polish());
  rock.position.copy(p);
  rock.rotation.y = 0.4;
  site.stand(rock, s, s, 460);
  site.lamp(p.clone().setY(p.y + 6 + 38 * 1.25), '#ffc46a', 90, 2.4, 0.16, 22);
}
