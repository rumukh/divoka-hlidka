import * as THREE from 'three';

import { type RoundContext, type RoundLook, RoundScenery } from '../scenery';
import { bough, boulder, join, lerp, mottled, part, tone, type Vec } from '../shapes';
import { footprints, grooves, type Trace, type Track } from '../snow-marks';
import { StillParts } from '../still-parts';
import { WINTER } from '../winter';
import { SNOWY } from '../winter-trees';
import { type CablePlaces, wooded } from './cable-country';
import { bare, bluff, CLOUDS } from './cable-pieces';
import { crag } from './cable-places';

/** The mountain of round 8: trees, rocks, faces of stone, tracks in the snow and poles along the way. What people have built is in `cable.ts`. */
export abstract class CableLand extends RoundScenery {
  private readonly stillParts = new StillParts();

  protected constructor(c: RoundContext, look: RoundLook, protected readonly zones: CablePlaces) {
    super(c, look);
  }

  /** Height of the slope when so much snow comes down that it fills the clefts. */
  protected packed(s: number, x: number): number {
    const cleft = this.c.land.holes.find(({ from, to }) => s > from - 9 && s < to + 9 && from > this.zones.slope.from && to < this.zones.slope.to);
    if (!cleft) return this.country.height(s, x);
    const [from, to] = [cleft.from - 9, cleft.to + 9];
    return lerp(this.country.height(from, x), this.country.height(to, x), (s - from) / (to - from));
  }

  /** Neighbours that never move are drawn as one. */
  protected override still(root: THREE.Object3D, from: number, to: number): void {
    if (!this.stillParts.take(root, from, to)) super.still(root, from, to);
  }

  /** Call it when everything stands. */
  protected joinStills(): void {
    for (const { root, from, to } of this.stillParts.build()) super.still(this.shaded(root), from, to);
  }

  protected shaded<T extends THREE.Object3D>(what: T): T {
    if (this.c.quality.shadows) this.c.shadow.add(what);
    return what;
  }

  /** Puts something at a real height. `turn` 0 looks back along the way. */
  protected placed<T extends THREE.Object3D>(what: T, s: number, x: number, y: number, turn = 0): T {
    this.point(s, x, y, what.position);
    what.rotation.y = this.towards(s, turn);
    return what;
  }

  /** Puts something on the ground for good. `reach`: how far it extends along the way. */
  protected set(what: THREE.Object3D, s: number, x: number, turn = 0, y = 0, reach = 14): void {
    this.still(this.placed(what, s, x, this.country.height(s, x) + y, turn), s - reach, s + reach);
  }

  // ------------------------------------------------------------------------------ what lies and grows there

  protected nature(): void {
    const { random, zones, c: { land, quality } } = this;
    const { length } = land.path;
    const wide = (s: number): number => land.width(Math.min(length, Math.max(0, s)));
    const share = Math.max(0.45, Math.min(1.1, quality.density));
    for (let i = 0; i < Math.round((length + 260) * 0.75 * share); i++) {
      const s = random.range(-50, length + 170);
      const out = 4 + 150 * random.next() ** 1.4;
      const x = random.pick([-1, 1]) * (wide(s) + out);
      if (random.next() > wooded(s, zones) || !this.free(s, x, 1.4)) continue;
      const y = this.country.height(s, x);
      // No tree grows out of the clouds or on a wall.
      if (y < CLOUDS + 6 || Math.abs(this.country.height(s, x + 1.5) - y) > 3 || (s > length - 24 && Math.abs(x) < 26)) continue;
      this.put(Math.abs(x) > 80 ? SNOWY.spruceFar : random.pick([SNOWY.spruceA, SNOWY.spruceB]), s, x, random.range(0.62, 1.05), { y: -0.25, far: SNOWY.spruceFar });
    }
    // The far side of every cleft: a face of rock from the edge down into the clouds.
    for (const { to, look, right } of land.holes) {
      if (look !== 'deep' || right < 20 || (to > zones.engine.from && to < zones.engine.to)) continue;
      const top = this.country.height(to + 1, 0);
      const face = bluff(land.width(to) + 5, Math.min(110, top - CLOUDS + 8), { seed: to * 0.31, relief: 3.4, out: 7, before: 1.6, color: tone(to > zones.slope.from && to < zones.slope.to ? '#9fd0f2' : WINTER.rock) });
      this.still(this.placed(face, to - 0.05, 0, top + 0.03), to - 10, to + 6);
    }
    // The step that the red pylon leads up to.
    const step = zones.chairs.from + 97;
    const high = land.ground(step + 1) - land.ground(step - 4);
    this.still(this.placed(bluff(land.width(step) + 2, high + 0.6, { seed: 5.3, relief: 0.9, out: 3, before: 0.4, color: tone(WINTER.rock) }), step, 0, land.ground(step + 1) + 0.03), step - 6, step + 4);
    this.ledge();
    this.markers();
    this.crossings();
    // Above the last trees only rocks, dwarf pines and dry grass.
    for (let s = -20; s < length + 40; s += random.range(1.2, 3.2)) {
      const x = random.pick([-1, 1]) * (wide(s) + random.range(0.8, 5));
      if (!this.free(s, x, 0.4) || land.hole(s, x)) continue;
      this.put(random.pick([SNOWY.firC, SNOWY.straw, SNOWY.twigs, SNOWY.straw, SNOWY.firB, SNOWY.berries]), s, x, random.range(0.5, 1), { small: true, y: -0.06 });
    }
    const heights = { from: zones.ride.to - 20, to: zones.summit.to };
    for (let s = heights.from, i = 0; s < heights.to; s += random.range(4, 9), i++) {
      const size = random.range(1.1, 3.2);
      const x = random.pick([-1, 1]) * (wide(s) + 0.9 * size + random.range(0.4, 4));
      const inside = s > zones.engine.from - 6 && s < zones.engine.from + 140;
      if (inside || !this.free(s, x, size * 0.7) || land.hole(s, x) || land.hole(s + 4, x) || land.hole(s - 4, x)) continue;
      this.set(crag(size, i, random.pick(['#a18f82', '#968a8c', '#ad9680'])), s, x, random.range(0, 6), -0.7, 8);
    }
  }

  /** Tall poles show the way over the crest when everything is white, and here and there somebody has piled up stones. */
  private markers(): void {
    const { random, zones, c: { land } } = this;
    const inside = (s: number): boolean => s > zones.engine.from - 4 && s < zones.engine.from + 140;
    for (let s = zones.terrace.from + 6, i = 0; s < zones.summit.to; s += 13, i++) {
      const x = (i % 2 ? 1 : -1) * (land.width(s) + 0.9);
      if (inside(s) || !this.free(s, x, 0.3)) continue;
      const lean = random.range(-0.16, 0.16);
      const pole = bough([[0, -0.6, 0], [lean * 0.5, 1.6, 0], [lean, 3.5, 0]], () => 0.085, (t, _a, _p, out) => out.copy(tone(t > 0.86 ? '#f58a1f' : '#8a5f3e')), { sides: 7, rows: 14, rough: 0.03 });
      this.set(part(pole, 'claw'), s, x, 0, 0, 4);
      if (i % 3 || !this.free(s + 5, -x * 1.12, 1)) continue;
      const stones = Array.from({ length: 5 }, (_, k) => boulder(0.75 - k * 0.12, 0.65 - k * 0.1, 0.34, (_deep, p, out) => mottled(out, tone('#96867c'), p, 0.3, 1, k), (p, out) => mottled(out, tone('#a5958a'), p, 0.2), { square: 2.4, seed: s + k, rough: 0.1, sides: 12 })).flatMap((shapes, k) => shapes.map((shape) => shape.rotateY(k * 1.3).translate(0, 0.3 + k * 0.33, 0)));
      this.set(part(join(stones), 'rock'), s + 5, -x * 1.12, 0, -0.1, 4);
    }
  }

  /** Who has crossed the crest today, and what the wind has blown free of snow. Between the clefts, not where somebody waits for a letter. */
  private crossings(): void {
    const { random, zones, c: { land, def } } = this;
    const { starts } = land.path;
    const kinds: readonly Track[] = ['deer', 'boot', 'hare', 'deer', 'fox', 'boot'];
    const traces: Trace[] = [];
    def.stretches.forEach(({ zone, length, stop }, i) => {
      const from = starts[i] as number;
      if (from < zones.terrace.from || from >= zones.summit.to || zone === 'wall') return;
      const free = (s: number): boolean => s < from + length && !land.hole(s, 0) && !(zone === 'engine' && s < zones.engine.from + 142) && Math.abs(land.ground(s + 2) - land.ground(s - 2)) < 1.6;
      for (let a = from; a < from + length; a++) {
        let b = a;
        while (free(b)) b++;
        if (b - a > 12) {
          for (const share of [0.86, 0.62]) {
            const phase = random.range(0, 6);
            const line = Array.from({ length: Math.ceil((b - a - 3) / 5) + 1 }, (_, k): readonly [number, number] => {
              const s = Math.min(b - 1.5, a + 1.5 + k * 5);
              return [s, land.width(s) * share * Math.sin(s * 0.055 + phase)];
            });
            const kind = kinds[traces.length % kinds.length] as Track;
            traces.push({ kind, line, ...(kind === 'boot' ? { size: 0.62, step: 1.25, apart: 0.3 } : {}) });
          }
          if (!stop) this.stones(a + 2, b - 2);
        }
        a = b;
      }
    });
    this.group.add(footprints(traces, (at, x, out) => this.at(at, x, 0, out)));
  }

  /** Flat stones and dry grass that look out of the snow along both edges of the way. */
  private stones(from: number, to: number): void {
    const { random, c: { land } } = this;
    const origin = this.at((from + to) / 2, 0).clone();
    const stones: THREE.BufferGeometry[] = [];
    for (let s = from; s < to; s += random.range(1.4, 3.4)) {
      const x = random.pick([-1, 1]) * land.width(s) * random.range(0.68, 1.02);
      if (random.next() < 0.4) {
        this.put(random.pick([SNOWY.straw, SNOWY.straw, SNOWY.twigs]), s, x, random.range(0.4, 0.75), { small: true, y: -0.05 });
        continue;
      }
      const at = this.at(s, x, random.range(0.03, 0.22), new THREE.Vector3()).sub(origin);
      const [turn, lean] = [random.range(0, 3), random.range(-0.14, 0.14)];
      const shapes = boulder(random.range(0.35, 1.2), random.range(0.3, 0.8), 0.5, (_deep, p, out) => mottled(out, tone('#94857c'), p, 0.34, 1, s), (p, out) => mottled(out, tone('#a2938a'), p, 0.3), { square: 2.3, seed: s, rough: 0.16, edge: 0.1, sides: 14 });
      stones.push(...shapes.map((shape) => shape.rotateY(turn).rotateZ(lean).translate(at.x, at.y, at.z)));
    }
    if (stones.length === 0) return;
    const mesh = bare(() => part(join(stones), 'rock'));
    mesh.position.copy(origin);
    this.still(mesh, from, to);
  }

  /** The ledge along the wall: rock below it, and snow that hangs over its edge. */
  private ledge(): void {
    const { random, c: { land } } = this;
    const hole = land.holes.find(({ look, left }) => look === 'deep' && Math.abs(left) < 9);
    if (!hole) return;
    const long = (hole.to - hole.from) / 6;
    for (let i = 0; i < 6; i++) {
      const s = hole.from + (i + 0.5) * long;
      const y = land.ground(s);
      const face = bluff(long / 2 + 0.9, 60, { seed: 40 + i, relief: 1.4, out: 5, before: 0.6, color: tone(WINTER.rock) });
      this.still(this.placed(face, s, hole.left + 0.1, y - 0.4, Math.PI / 2), s - long, s + long);
      const other = land.holes.find(({ from, to, right }) => right < 9 && s + long / 2 > from && s - long / 2 < to);
      for (const [from, to] of other ? [[s - long / 2, other.from], [other.to, s + long / 2]] as const : [[s - long / 2 - 0.6, s + long / 2 + 0.6]] as const) {
        const half = (to - from) / 2;
        const seed = random.range(0, 90);
        const rim = bough(Array.from({ length: 7 }, (_, k): Vec => [0.16 * Math.sin(k * 1.9 + seed), 0, lerp(half, -half, k / 6)]), (t) => 0.94 * Math.min(1, 0.5 + 6 * Math.min(t, 1 - t)) + 0.12 * Math.sin(t * 9 + seed), (_t, _a, _p, out) => out.set('#ffffff'), { sides: 14, rows: 26, rough: 0.12, seed }).scale(1, 0.42, 1);
        this.still(this.placed(part(rim, 'snow'), (from + to) / 2, hole.left - 0.5, land.ground((from + to) / 2) - 0.12, 0), s - long, s + long);
      }
    }
  }

  /** Who has been on the slope before her: skis, poles that mark its edge, and what still looks out of the snow. */
  protected piste(): void {
    const { random, zones: { slope, cliff, summit }, c: { land } } = this;
    const ground = (at: number, x: number, out: THREE.Vector3): THREE.Vector3 => this.at(at, x, 0, out);
    const clefts = land.holes.filter(({ from }) => from > slope.from && from < slope.to);
    const wave = (from: number, to: number, x: number, wide: number, long: number): void => {
      const line = Array.from({ length: Math.ceil((to - from) / 6) + 1 }, (_, i): readonly [number, number] => {
        const s = Math.min(to, from + i * 6);
        return [s, x + wide * Math.sin((s - from) / long)];
      });
      this.group.add(grooves(line, 0.3, ground));
    };
    const [cleft] = clefts;
    const middle = cleft ? cleft.from - 1.5 : slope.from + 80;
    wave(summit.from + 44, middle, 3.4, 2.6, 9);
    wave(summit.from + 48, middle, 5.2, 3.4, 11);
    wave(middle + 9, slope.to - 44, 6, 3.4, 10);
    wave(slope.to - 20, cliff.to - 16, -5, 3, 9);
    for (let from = slope.from + 12; from < cliff.to - 8; from += 48) {
      const origin = this.at(from + 24, 0).clone();
      const wood: THREE.BufferGeometry[] = [];
      for (let k = 0; k < 4; k++) for (const side of [-1, 1]) {
        const s = from + k * 12;
        const x = side * (land.width(s) + 1.4);
        const p = this.at(s, x, 0, new THREE.Vector3()).sub(origin);
        const lean = random.range(-0.18, 0.18);
        wood.push(bough([[p.x, p.y - 0.4, p.z], [p.x + lean, p.y + 1.1, p.z], [p.x + lean * 2, p.y + 2.5, p.z]], () => 0.075, (t, _a, _p, out) => out.copy(tone(Math.floor(t * 7) % 2 ? '#fff0d2' : side < 0 ? '#d3352a' : '#2466c4')), { sides: 7, rows: 16, rough: 0 }));
      }
      const mesh = part(join(wood), 'claw');
      mesh.position.copy(origin);
      this.still(mesh, from, from + 40);
    }
    for (let s = slope.from + 16; s < cliff.to - 6; s += random.range(2.5, 6)) {
      const x = random.pick([-1, 1]) * (land.width(s) + random.range(3, 40) ** 1.02);
      if (!this.free(s, x, 1.4) || land.hole(s, x)) continue;
      this.put(random.pick([SNOWY.firA, SNOWY.firB, SNOWY.firB, SNOWY.firC]), s, x, random.range(0.7, 1.3), { small: true, y: -random.range(0.3, 1.6) });
    }
  }
}
