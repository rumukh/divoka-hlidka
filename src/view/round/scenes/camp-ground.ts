import * as THREE from 'three';

import { smooth } from '../../../core/noise';
import type { Random } from '../../../core/rng';
import type { PieceMaker } from '../pieces';
import { Powder } from '../powder';
import type { RoundContext, RoundLook } from '../scenery';
import { board, cushion, join, part, tone, type Vec } from '../shapes';
import { SNOWY, SNOWY_BORDER } from '../winter-trees';
import { bathtub, boots, caught, chopping, skis, snowman, stuff, stumps, target } from './camp-fun';
import { compact, cord, hanging, pole } from './camp-gear';
import { pool } from './camp-light';
import { CAMP_PIECES } from './camp-pieces';
import { bellTent, ridgeTent } from './camp-tents';
import { campfire } from './camp-things';
import { PlacedScenery } from './placed';
import type { Zone } from './snow-country';

/** How the camp is built: tents, fires, lanterns on ropes, and whatever lies around between them. Where it stands is written in camp.ts. */

export type CampZone = 'edge' | 'lookout' | 'tents' | 'hare' | 'kitchen' | 'hedgehog' | 'tower' | 'crane' | 'nets' | 'pool' | 'depot' | 'den' | 'fire' | 'pen' | 'stampede' | 'breakout' | 'gate' | 'lodge';

/** Something that smokes, and perhaps burns. */
export interface Fire {
  s: number;
  at: THREE.Vector3;
  smoke: Powder;
  flame: THREE.Mesh | null;
}

/** What lies around at the edge of the way, again and again, and how much room it needs. */
const CLUTTER: readonly (readonly [make: (random: Random) => THREE.Group, radius: number])[] = [
  [stuff, 1.9], [stumps, 2.2], [skis, 1.7], [stuff, 1.9], [snowman, 1.6], [chopping, 2.1], [stumps, 2.2], [boots, 1.8], [stuff, 1.9], [target, 2.2],
  [stumps, 2.2], [caught, 1.7], [stuff, 1.9], [bathtub, 2.4], [chopping, 2.1], [stumps, 2.2],
];

export abstract class CampGround extends PlacedScenery {
  protected readonly fires: Fire[] = [];
  /** What stands already, so that nothing else gets built into it. */
  private readonly taken: { s: number; x: number; r: number }[] = [];
  private lying = 0;
  private burning = 0;

  constructor(
    c: RoundContext,
    look: RoundLook,
    protected readonly zones: Record<CampZone, Zone>,
  ) {
    super(c, look);
  }

  private wide(s: number): number {
    const { land } = this.c;
    return land.width(Math.min(land.path.length, Math.max(0, s)));
  }

  /** Beside the way, on level ground and not where somebody has to answer. */
  protected dry(s: number, x: number, radius: number): boolean {
    const { land, def } = this.c;
    const out = Math.abs(x) - radius - this.wide(s);
    const stretch = def.stretches[land.stretch(Math.min(land.path.length, Math.max(0, s)))];
    return out > (stretch?.stop ? 2 : 0.5) && !land.holes.some((hole) => s > hole.from - 4 - radius && s < hole.to + 4 + radius);
  }

  private room(s: number, x: number, radius: number): boolean {
    return this.dry(s, x, radius) && this.taken.every((each) => Math.hypot(each.s - s, each.x - x) > each.r + radius);
  }

  /** Bushes and small firs also keep away from what stands there. */
  protected override free(s: number, x: number, radius: number): boolean {
    return super.free(s, x, radius) && this.taken.every((each) => Math.hypot(each.s - s, each.x - x) > each.r + radius + 0.4);
  }

  protected claim(s: number, x: number, r: number): void {
    this.taken.push({ s, x, r });
  }

  protected override set(what: THREE.Object3D, s: number, x: number, turn = 0, y = 0): void {
    super.set(what, s, x, turn, y);
    this.claim(s, x, 1.5);
  }

  protected override extra(maker: PieceMaker, s: number, x: number, o: Parameters<PlacedScenery['extra']>[3]): void {
    super.extra(maker, s, x, o);
    this.claim(s, x, Math.max(o.halfX, o.halfS) + 0.4);
  }

  /** Warm light on the snow. */
  protected shine(s: number, x: number, radius: number, power: number): void {
    this.keep(pool(radius, power, (right, ahead, out) => this.at(s + ahead, x + right, 0, out)), s);
  }

  // ------------------------------------------------------------------------------------ the forest

  /** The camp lies in a clearing; before and behind it is the forest. `wild` from 0 to 1; nothing grows where something has to be `seen`. */
  protected forest(wild: (s: number) => number, seen: (s: number, x: number) => boolean): void {
    const { random } = this;
    const { quality, land } = this.c;
    const { length } = land.path;
    const count = Math.round((length + 200) * 0.8 * Math.max(0.45, Math.min(1.1, quality.density)));
    for (let i = 0; i < count; i++) {
      const s = random.range(-40, length + 150);
      const out = (wild(s) > 0.5 ? 6 : 30) + 140 * random.next() ** 1.5;
      const x = random.pick([-1, 1]) * (this.wide(s) + out);
      const size = random.range(0.7, 1.2);
      if (!this.dry(s, x, 1.3 * size) || seen(s, x)) continue;
      this.put(out > 47 ? SNOWY.spruceFar : random.pick([SNOWY.spruceA, SNOWY.spruceB]), s, x, size, { y: -0.25, far: SNOWY.spruceFar });
    }
    for (let i = 0; i < 160; i++) {
      const s = random.range(-20, length + 60);
      const x = random.pick([-1, 1]) * (this.wide(s) + random.range(1.6, 26));
      if (random.next() < wild(s) && this.dry(s, x, 1.4) && !seen(s, x)) this.put(random.pick([SNOWY.firA, SNOWY.firA, SNOWY.firB]), s, x, random.range(0.8, 1.4), { small: true, y: -0.1 });
    }
  }

  // ------------------------------------------------------------------------------------- the tents

  /** Tents on both sides, in rows, and between them everything that nobody has put away. `dense`: 1 = as many as there is room for. */
  protected frontage(from: number, to: number, dense = 1): void {
    const { random } = this;
    for (const side of [-1, 1] as const) {
      for (let s = from + random.range(0, 7); s < to; s += random.range(10, 13.5) / dense) this.dwell(s, side * (this.wide(s) + random.range(6.4, 7.6)), side, 1);
      for (let s = from + random.range(4, 12); s < to; s += random.range(13, 18) / dense) this.dwell(s, side * (this.wide(s) + random.range(17, 20)), side, 1.25);
      for (let s = from + random.range(4, 20); s < to; s += random.range(18, 30) / dense) this.dwell(s, side * (this.wide(s) + random.range(28, 32)), side, 1.4);
      for (let s = from + random.range(0, 5); s < to; s += random.range(5.5, 9.5)) {
        const [make, radius] = CLUTTER[this.lying % CLUTTER.length] as (typeof CLUTTER)[number];
        const x = side * (this.wide(s) + radius + random.range(0.6, 1.6));
        if (!this.room(s, x, radius)) continue;
        this.lying++;
        this.set(make(random), s, x, -side * random.range(0.2, 0.8));
        if (make === stumps) this.shine(s, x, 3.6, 0.7);
      }
      // Here and there a spruce has been left standing.
      for (let s = from; s < to; s += random.range(9, 20)) {
        const x = side * (this.wide(s) + random.range(4, 27));
        if (this.room(s, x, 2)) this.put(random.pick([SNOWY.spruceA, SNOWY.spruceB, SNOWY.firA]), s, x, random.range(0.55, 0.95), { y: -0.2, far: SNOWY.spruceFar });
      }
    }
    this.border(from, to, { models: SNOWY_BORDER, every: 5 });
  }

  /** One tent, if there is room for it. It looks at the way, and a little towards the one who comes. */
  private dwell(s: number, x: number, side: number, size: number): void {
    const { random } = this;
    const round = random.next() < 0.2;
    const tall = random.range(4.7, 5.9) * size;
    const turn = -side * random.range(0.7, 1.2);
    if (!this.room(s, x, size > 1 ? 4.6 : 4)) return;
    const r = tall * 0.6;
    const long = random.range(5.8, 7.6) * size;
    const home = random.next() < 0.22 ? random.pick(['mug', 'snore'] as const) : undefined;
    const pipe = random.next() < 0.4;
    const dark = !home && random.next() < 0.26;
    this.set(round ? bellTent(random, { r, tall }) : ridgeTent(random, { wide: tall * random.range(1.08, 1.24), long, tall, pipe, dark, ...(home ? { home } : {}) }), s, x, turn);
    this.claim(s, x, 4.2 * size);
    if (dark && !round) return;
    const reach = (round ? r : long / 2) + 1.5;
    this.shine(s - Math.cos(turn) * reach, x + Math.sin(turn) * reach, home && !round ? 3.2 : 4.4, home && !round ? 0.45 : 0.9);
  }

  // --------------------------------------------------------------------------------- single things

  protected boxes(s: number, x: number, halfX: number, halfS: number, top: number, turn = 0): void {
    this.extra(CAMP_PIECES.crates as PieceMaker, s, x, { halfX, halfS, top, turn });
  }

  protected casks(s: number, x: number, count: number): void {
    const { keg } = CAMP_PIECES as { keg: PieceMaker };
    for (let i = 0; i < count; i++) {
      const a = i * 2.3 + s;
      this.extra(keg, s + Math.cos(a) * 1.1 * Math.sqrt(i), x + Math.sin(a) * 1.1 * Math.sqrt(i), { halfX: 0.72, halfS: 0.72, top: 1.5 + 0.2 * (i % 2) });
    }
  }

  /** Lanterns on a rope from pole to pole. `spots`: way position, to the right, height of the rope. */
  protected garland(spots: readonly (readonly [s: number, x: number, y: number])[], poles = true): void {
    const [s0, x0] = spots[0] as readonly [number, number, number];
    const origin = this.at(s0, x0).clone();
    const g = new THREE.Group();
    const wood: THREE.BufferGeometry[] = [];
    const ropes: THREE.BufferGeometry[] = [];
    const places = spots.map(([s, x, y]) => this.at(s, x, y, new THREE.Vector3()).sub(origin));
    places.forEach((p, i) => {
      const [s, x, y] = spots[i] as readonly [number, number, number];
      if (poles) {
        wood.push(pole([p.x, p.y - y, p.z], y + 0.3, 0.17, 0.1 * Math.sin(i * 3)));
        this.claim(s, x, 0.4);
      }
      const next = places[i + 1];
      const after = spots[i + 1];
      if (!next || !after) return;
      const far = p.distanceTo(next);
      const at = (t: number): Vec => [p.x + (next.x - p.x) * t, p.y + (next.y - p.y) * t - far * 0.07 * 4 * t * (1 - t), p.z + (next.z - p.z) * t];
      ropes.push(cord(Array.from({ length: 9 }, (_, k) => at(k / 8)), 0.05));
      const n = Math.max(1, Math.round(far / 4.6));
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        g.add(hanging(at(t), 0.22, 1.3));
        this.shine(s + (after[0] - s) * t, x + (after[1] - x) * t, 3.1, y > 7 ? 0.4 : 0.66);
      }
      this.lamp(new THREE.Vector3(...at(0.5)).add(origin), '#ffb858', 13, 0.8, 0.1);
    });
    if (wood.length > 0) g.add(part(join(wood), 'wood'));
    if (ropes.length > 0) g.add(part(join(ropes), 'cloth'));
    g.position.copy(origin);
    this.keep(compact(g), s0);
  }

  /** A fire that burns, with its smoke and its light. */
  protected fire(s: number, x: number, o: { kettle?: boolean; size?: number; smoke?: number } = {}): void {
    const { kettle = false, size = 1, smoke: high = 7 } = o;
    const { root, flame } = campfire(this.burning++, { kettle, size });
    this.stand(root, s, x, this.country.height(s, x));
    root.updateMatrixWorld(true);
    this.group.add(root);
    root.traverse((node) => (node.matrixAutoUpdate = false));
    const at = root.position.clone();
    this.lamp(at.clone().setY(at.y + 1.5), '#ff9a40', 19 * Math.sqrt(size), 1.5, 0.3, 4.2 * size);
    this.shine(s, x, 7.4 * Math.sqrt(size), 1);
    this.smoke(s, at.clone().setY(at.y + 2), size, high, flame);
    this.claim(s, x, 4.4 * size);
    // Logs to sit on.
    if (size >= 1) for (const a of [0.5, 2.4, 3.9]) super.extra(CAMP_PIECES.keg as PieceMaker, s + Math.cos(a) * 3.7, x + Math.sin(a) * 3.7, { halfX: 0.62, halfS: 0.62, top: 0.9 });
  }

  protected smoke(s: number, at: THREE.Vector3, size: number, high: number, flame: THREE.Mesh | null = null): void {
    const smoke = new Powder({ count: 30, box: [0.7 * size, high, 0.7 * size], size: 0.9 * size, mode: 'cloud', speed: 10, color: '#c8bcc4' });
    smoke.mesh.position.copy(at);
    smoke.power = 0.5;
    this.group.add(smoke.mesh);
    this.fires.push({ s, at: at.clone().setY(at.y - 1), smoke, flame });
  }

  /** A cage that is empty, still or again. */
  protected empty(s: number, x: number, turn: number, y = 0): void {
    const wrap = new THREE.Group();
    wrap.add(this.model('mail_cage'));
    this.set(wrap, s, x, turn, y);
    this.claim(s, x, 2);
  }

  protected hay(s: number, x: number, size = 1): void {
    const straw = tone('#e8c668');
    const heaps = [0, 1, 2, 3].map((i) => cushion(1.5 * size * (1 - 0.14 * i), 1.3 * size * (1 - 0.14 * i), this.random, straw, { y: i * 0.42 * size, thick: 0.6 * size, x: 0.2 * Math.sin(i * 2) }));
    this.set(compact(new THREE.Group().add(part(join(heaps), 'cloth'))), s, x);
  }

  /** A pole in the snow, for ropes. */
  protected mast(s: number, x: number, tall: number): void {
    this.set(compact(new THREE.Group().add(part(pole([0, 0, 0], tall, 0.2, 0.1), 'wood'))), s, x);
  }

  /** A washing line beside the way. */
  protected wash(s: number, x0: number, x1: number, long: number): void {
    const high = 4;
    this.extra(CAMP_PIECES.washing as PieceMaker, s, (x0 + x1) / 2, { halfX: 0.3, halfS: long / 2, top: high, more: { kind: 'rope', aside: x1 - x0, sag: 0.7 } });
    this.mast(s - long / 2, x0, high + 0.2);
    this.mast(s + long / 2, x1, high + 0.2);
  }

  /** A table with bowls, bread and dumplings that have not been shot yet. */
  protected table(): THREE.Group {
    const { random } = this;
    const [light, mid, dark] = [tone('#c89a64'), tone('#b0804e'), tone('#94683f')];
    const wood = [board([0, 1.35, 0], [4.4, 0.16, 1.7], light), board([0, 0.7, 1.5], [4, 0.14, 0.5], mid), board([0, 0.7, -1.5], [4, 0.14, 0.5], mid)];
    for (const x of [-1.8, 1.8]) wood.push(board([x, 0.66, 0], [0.2, 1.3, 1.4], dark), board([x, 0.34, 0], [0.18, 0.7, 3.2], dark));
    const food: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 9; i++) food.push(cushion(0.24, 0.24, random, tone(random.pick(['#f8e6b4', '#d8904c', '#ecd8a0'])), { x: random.range(-1.9, 1.9), z: random.range(-0.6, 0.6), y: 1.43, thick: 0.3, square: 2 }));
    const g = new THREE.Group();
    g.add(part(join(wood), 'wood'), part(join(food), 'skin'), hanging([1.7, 2.1, 0], 0.1, 1.2));
    return compact(g);
  }

  /** What burns and smokes near her. */
  protected blaze(s: number): Fire[] {
    for (const { s: at, smoke, flame } of this.fires) {
      const near = at > s - 60 && at < s + 200;
      if (flame) flame.visible = near;
      smoke.mesh.visible = near && at < s + 120;
    }
    return this.fires.filter((fire) => fire.flame && fire.s > s - 14 && fire.s < s + 60);
  }

  /** How much forest there is; the camp begins behind the wall and ends at the gate. */
  protected wildness(gateAt: number): (s: number) => number {
    const { edge } = this.zones;
    return (s) => Math.max(1 - smooth(edge.from + 130, edge.from + 180, s), smooth(gateAt, gateAt + 16, s));
  }

  override dispose(): void {
    super.dispose();
    for (const { smoke } of this.fires) smoke.dispose();
  }
}
