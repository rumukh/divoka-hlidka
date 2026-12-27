import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { blendMood, LevelScenery, type SceneryContext } from '../scenery';
import { Scatter, transform } from '../scatter';
import { type Kind, LampMap, type Model, page, PAPER, piece, readyPaper, variantOf } from './paper-kit';
import { bloom, combTree, flower, grassRow, hillSide, hungCloud, hungStars, small, tree, type TreeLook, type TreeShape, wayTree } from './paper-props';
import { PaperSky } from './paper-sky';
import { type Theme, WORLDS } from './paper-worlds';

/** Flight 3 of the library: a pop-up book as large as a hill. Everything in it is folded out of paper. */

/** The page lies so far below the way. */
const DEEP = 17;
const VIEW = 330;
const WIDE_VIEW = 480;

/** A piece of the way in one world. */
interface Room {
  theme: Theme;
  from: number;
  to: number;
}

interface Putting {
  y?: number;
  turn?: number;
  scale?: number | [number, number, number];
  tint?: string;
  kind?: Kind;
  /** It throws a shadow on the page. */
  shade?: boolean;
  /** Large layers far away. */
  wide?: boolean;
}

export class PaperScenery extends LevelScenery {
  private readonly rng = new Random('paper');
  private readonly rooms: Room[] = [];
  private readonly back: Scatter;
  private readonly shades: Scatter;
  private readonly heaven = new PaperSky();
  private readonly map: LampMap;
  private readonly pages: { mesh: THREE.Mesh; start: number; end: number }[] = [];
  private theme: Theme;

  constructor(context: SceneryContext) {
    super(context, 40, VIEW, 110);
    const { assets, path, level } = context;
    readyPaper();
    this.back = new Scatter(assets, 60, WIDE_VIEW, WIDE_VIEW);
    this.shades = new Scatter(assets, 40, 200, 200);
    this.group.add(this.back.group, this.shades.group, this.heaven.mesh);
    level.sections.forEach(({ zone, length }, i) => {
      const from = path.starts[i] as number;
      const theme = zone in WORLDS ? (zone as Theme) : 'meadow';
      const last = this.rooms.at(-1);
      if (last?.theme === theme) last.to = from + length;
      else this.rooms.push({ theme, from, to: from + length });
    });
    this.map = this.lampMap();
    for (const room of this.rooms) this.furnish(room);
    this.map.build();
    this.back.build(undefined, false);
    this.shades.build(undefined, false);
    this.shades.group.traverse((node) => (node.renderOrder = 2));
    this.finish();
    context.sky.mesh.visible = false;
    this.moonAt(1200, 16, 21);
    this.theme = this.themeAt(0);
    blendMood(WORLDS[this.theme].mood, 1, context.post);
    this.heaven.blend(WORLDS[this.theme].sky, 1);
  }

  // ----------------------------------------------------------------------------- helpers

  private themeAt(s: number): Theme {
    return (this.rooms.find((room) => s < room.to) ?? (this.rooms.at(-1) as Room)).theme;
  }

  private lampMap(): LampMap {
    const { path } = this.c;
    const box = new THREE.Box2();
    for (let s = -120; s <= path.length + 260; s += 20) {
      const f = path.frame(s, this.frame);
      box.expandByPoint(new THREE.Vector2(f.px, f.pz));
    }
    return new LampMap(box.min.x - 260, box.min.y - 260, box.max.x + 260, box.max.y + 260);
  }

  /** World height of the page at a place of the way. */
  private floor(s: number): number {
    return this.c.path.frame(s, this.frame).py - DEEP;
  }

  private spot(s: number, x: number, y = 0): THREE.Vector3 {
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    return new THREE.Vector3(f.px + (f.rx / l) * x, f.py - DEEP + y, f.pz + (f.rz / l) * x);
  }

  /** Puts a model on the page. */
  private put(model: Model, s: number, x: number, o: Putting = {}): void {
    const { y = 0, turn = 0, scale = 1, tint, kind = 'near', shade = true, wide = false } = o;
    const p = this.spot(s, x, y);
    const place = transform(p.x, p.y, p.z, -this.c.path.heading(s) + turn, scale);
    const at = Math.max(0, s);
    (wide ? this.back : this.scatter).add(model.near, at, place, { far: model.far, variant: variantOf(wide && kind === 'near' ? 'wide' : kind), ...(tint ? { color: new THREE.Color(tint) } : {}) });
    if (shade) this.shades.add(model.far, at, place, { far: model.far, variant: variantOf(wide && kind === 'near' ? 'wide' : kind, true) });
  }

  /** A lamp between the layers. */
  private light(s: number, x: number, radius: number, color: string, power = 1, halo = 1): void {
    const p = this.spot(s, x);
    const tone = new THREE.Color(color).multiplyScalar(power);
    this.map.add(p.x, p.z, radius, tone);
    if (halo > 0) this.glows.push({ position: p.clone().setY(p.y + radius * 0.1), size: radius * 0.95, color: tone.clone().multiplyScalar(0.3 * halo) });
    if (Math.abs(x) < 34) this.c.lamps.add({ position: p.setY(p.y + 5), color: tone.multiplyScalar(0.8), radius: 30 });
  }

  // ------------------------------------------------------------------------------ worlds

  private furnish(room: Room): void {
    const { path } = this.c;
    const { theme, from, to } = room;
    const world = WORLDS[theme];
    const start = room === this.rooms[0] ? from - 160 : from;
    const end = room === this.rooms.at(-1) ? to + 300 : to;
    for (const part of page(path, start, end, (s) => this.floor(s), world.page)) {
      this.group.add(part.mesh);
      this.pages.push(part);
    }
    this.rows(theme, start, end);
    if (theme === 'meadow') this.meadow(start, end);
    if (theme === 'woods') this.woods(start, end);
  }

  /** Grass and hills in rows, one behind the other, with lamps between them. */
  private rows(theme: Theme, from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    const { grass, hills, lamp } = WORLDS[theme];
    let k = 0;
    for (let s = from + 5; s < to; s += 13, k++) {
      const tint = grass[k % grass.length] as string;
      const start = rng.range(-6, 0);
      this.put(grassRow(assets, k % 6), s, start, { tint });
      this.put(grassRow(assets, (k + 3) % 6), s + 1.6, start + 1, { tint: grass[(k + 1) % grass.length] as string, scale: [-1, 1, 1] });
    }
    k = 0;
    for (let s = from + 12; s < to; s += 34, k++) {
      for (const side of [-1, 1] as const) {
        const tall = [17, 26, 12, 34, 21, 15][(k + (side > 0 ? 0 : 3)) % 6] as number;
        const x = side * rng.range(20, 30);
        this.put(hillSide(assets, (k * 2 + (side > 0 ? 1 : 0)) % 6, tall), s + side * 6, x, { scale: [side, 1, 1], tint: hills[(k + (side > 0 ? 2 : 0)) % hills.length] as string, wide: true });
        this.light(s + side * 6 + 9, x + side * rng.range(4, 30), rng.range(24, 36), lamp, 1.5);
        this.light(s + side * 6 + 10, x + side * rng.range(40, 100), rng.range(30, 44), lamp, 1.2);
      }
    }
  }

  private meadow(from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    const { trees, flowers, lamp } = WORLDS.meadow;
    let k = 0;
    for (let s = from + 8; s < to; s += 9, k++) {
      const side = k % 2 ? 1 : -1;
      const tint = (trees[k % trees.length] as TreeLook).crown as string;
      const kind = (['round', 'layers', 'poplar', 'comb', 'round', 'layers'] as const)[k % 6] as TreeShape | 'comb';
      const tall = [20, 24, 27, 19][k % 4] as number;
      const x = side * rng.range(26, 56);
      if (kind === 'comb') this.put(combTree(assets, k % 3), s, x, { scale: tall / 24, tint });
      else this.put(tree(assets, kind, k % 4), s, x, { turn: rng.range(-0.3, 0.3), scale: tall / 30, tint });
      for (let i = 0; i < 4; i++) this.put(flower(assets, (k * 3 + i) % 6), s + rng.range(0, 9), rng.range(-1, 1) * 24, { scale: rng.range(0.8, 1.15), turn: rng.range(-0.4, 0.4), tint: (flowers[(k + i) % flowers.length] as readonly [string, string, string])[0] });
      if (k % 5 === 2) this.put(small(assets, (['hedgehog', 'mushroom', 'snail', 'stump'] as const)[(k / 5) % 4 | 0] as 'hedgehog'), s + 4, side * rng.range(8, 15), { turn: 0.2, scale: 1.2 });
      if (k % 3 === 0) this.put(hungCloud(assets, k % 4, 16 + (k % 3) * 5, '#d4ece4', '#a8d8ce'), s, -side * rng.range(17, 46), { y: rng.range(28, 40), kind: 'hung', shade: false });
      if (k % 2 === 0) this.put(hungStars(assets, k % 6, '#ffe6a0'), s + 3, side * rng.range(13, 40), { y: rng.range(24, 36), kind: 'hung', shade: false });
      if (k % 4 === 1) this.light(s + 4, side * rng.range(4, 16), 20, lamp, 1.1);
    }
  }

  private woods(from: number, to: number): void {
    const { rng } = this;
    const { assets } = this.c;
    const { trees, lamp } = WORLDS.woods;
    let k = 0;
    for (let s = from + 4; s < to; s += 6.5, k++) {
      for (const side of [-1, 1]) {
        const kind = (['spruce', 'layers', 'round', 'spruce', 'poplar'] as const)[(k + (side > 0 ? 2 : 0)) % 5] as TreeShape;
        const tall = [30, 36, 26, 40][(k + (side > 0 ? 1 : 0)) % 4] as number;
        this.put(tree(assets, kind, (k + (side > 0 ? 1 : 0)) % 4), s, side * rng.range(22, 64), { turn: rng.range(-0.3, 0.3), scale: tall / 30, tint: (trees[(k + (side > 0 ? 1 : 0)) % trees.length] as TreeLook).crown as string });
      }
      if (k % 4 === 0) this.light(s + 3, (k % 8 ? 1 : -1) * rng.range(8, 26), 30, lamp, 1.5);
      if (k % 6 === 3) this.put(small(assets, (['mushroom', 'stump', 'hedgehog'] as const)[(k / 6) % 3 | 0] as 'mushroom'), s, (k % 12 > 5 ? 1 : -1) * rng.range(8, 17), { scale: 1.3 });
    }
  }

  // --------------------------------------------------------------------------- obstacles

  /** A piece of paper in the way that stands on the page. */
  private standing(name: string, make: Parameters<typeof piece>[3]): THREE.Object3D {
    const mesh = piece(this.c.assets, name, 'hit', make);
    mesh.position.y = -DEEP;
    return new THREE.Group().add(mesh);
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const theme = this.themeAt(e.s);
    const { trees, flowers } = WORLDS[theme];
    const k = e.id % 3;
    switch (e.look) {
      case 'papertree': {
        const look = trees[k % trees.length] as TreeLook;
        return this.standing(`way_${theme}_${k}_${e.radius}`, (c) => wayTree(c, k, e.radius, DEEP, look));
      }
      case 'bloom': {
        const [tone, middle, green] = flowers[k % flowers.length] as readonly [string, string, string];
        return this.standing(`bloom_${theme}_${k}_${e.radius}_${e.high}`, (c) => bloom(c, k, e.radius, DEEP, e.high, tone, middle, green));
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------------------ update

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const heading = this.c.path.heading(s);
    PAPER.uAhead.value.set(Math.sin(heading), -Math.cos(heading));
    this.back.update(s);
    this.shades.update(s);
    for (const { mesh, start, end } of this.pages) mesh.visible = end > s - 40 && start < s + WIDE_VIEW;
    const theme = this.themeAt(s + 10);
    const k = 1 - Math.exp(-dt * 1.4);
    this.theme = theme;
    blendMood(WORLDS[theme].mood, k, this.c.post);
    this.heaven.blend(WORLDS[theme].sky, k);
  }

  override dispose(): void {
    super.dispose();
    this.back.dispose();
    this.shades.dispose();
    this.map.dispose();
  }
}
