import * as THREE from 'three';

import { fbm, smooth } from '../../../core/noise';
import { FOREST } from '../country';
import { brackets, giantTrunk, lantern, onTrunk, postFront, roundWindow } from '../houses';
import { AUTUMN, group, type PieceMaker } from '../pieces';
import { GOLDEN, type RoundContext, RoundScenery } from '../scenery';
import { bough, join, mottled, part, tone, type Vec } from '../shapes';

/** Round 1: a golden forest after the storm, the giant oak that she climbs, and the post office in another one. */

const FIRE = ['#ee9426', '#e0621e', '#cc3a22', '#f0ae34', '#e67a1c', '#b92c24'] as const;
const GOLD = ['#f0b233', '#eb9f28', '#dd8a1f', '#f4c244'] as const;
const DRY = ['#c8a640', '#a89a3c', '#d2b04c', '#8f8c38'] as const;
/** Spruces keep their green, only deeper. */
const NEEDLES = ['#8fa860', '#7f9c5a', '#9ab068'] as const;

/** The oak that she climbs. Somebody lives behind every window. */
const greatoak: PieceMaker = (solid, k) => {
  const tall = -k.below;
  const root = group(giantTrunk({ radius: solid.halfS, tall, climbed: true, bark: '#a98258', moss: k.season.moss }));
  const inner = new THREE.Group();
  inner.position.y = -tall;
  inner.add(...root.children);
  root.add(inner);
  const r = solid.halfS;
  // Windows and lanterns beside the way up, shelves of fungus, and little balconies with flower boxes.
  for (const [a, y, size] of [[-0.95, 6, 0.8], [0.92, 9.5, 0.95], [-1.1, 14.5, 0.9], [0.98, 24.5, 0.85], [-0.92, 23, 0.75], [1.12, 35, 0.95], [-1.0, 37.5, 0.8]] as const) {
    const window = roundWindow(size, { box: true });
    inner.add(onTrunk(window, r + 0.12, a, y));
    const light = lantern({ size: 1.1 });
    inner.add(onTrunk(light, r + 0.45, a + 0.24, y + 0.7));
  }
  for (const [a, y, n, size] of [[-0.72, 17.6, 4, 0.8], [0.7, 29, 5, 0.7], [-0.66, 33, 3, 0.9], [0.78, 5, 3, 1]] as const) inner.add(onTrunk(brackets(n, size, y), r + 0.05, a, y));
  // Ivy with red leaves on both sides.
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1;
    const a = side * k.random.range(0.85, 1.9);
    const y = k.random.range(0.5, 40);
    k.grow('bush_a', [Math.sin(a) * (r + 0.1), y - tall, Math.cos(a) * (r + 0.1)], k.random.range(0.32, 0.6), { tilt: 0.9, turn: a, color: k.random.pick(['#b92c24', '#d8582a', '#8f9a3a', '#e08a2a']) });
  }
  return root;
};

export class OakScenery extends RoundScenery {
  constructor(c: RoundContext) {
    super(c, {
      country: FOREST,
      season: AUTUMN,
      hills: (s, out, side) => {
        // A soft bank, then hills that rise towards the horizon.
        const bank = 0.5 * smooth(0, 3, out) + 0.9 * smooth(4, 16, out);
        const roll = (fbm(s * 0.012, side * 9, out * 0.014, 3) + 0.35) * 16 * smooth(8, 90, out);
        return bank + roll + smooth(60, 190, out) * 16;
      },
      pieces: { greatoak },
      moods: { all: GOLDEN },
      weather: [
        ['leaves', 1],
        ['pollen', 1],
      ],
    });
    const { path } = c.land;
    this.wood(-40, path.length + 150, {
      kinds: [
        { model: 'oak_a', far: 'oak_lod', size: [0.75, 1.15], share: 3, colors: FIRE },
        { model: 'oak_b', far: 'oak_lod', size: [0.7, 1.1], share: 2, colors: FIRE },
        { model: 'linden_a', far: 'linden_lod', size: [0.8, 1.3], share: 3, colors: GOLD },
        { model: 'birch_a', far: 'birch_lod', size: [0.8, 1.2], share: 3, colors: GOLD },
        { model: 'spruce_a', far: 'spruce_lod', size: [0.7, 1.15], share: 2, tints: NEEDLES },
        { model: 'spruce_b', far: 'spruce_lod', size: [0.7, 1.1], share: 1, tints: NEEDLES },
      ],
      every: 3.6,
      near: 4,
      reach: 175,
    });
    this.border(-40, path.length + 60, {
      models: [
        { model: 'fern_a', size: [0.4, 0.8], share: 4, colors: ['#c98a3a', '#b8702c', '#9aa03a', '#d8a040'] },
        { model: 'bush_a', size: [0.5, 1], share: 3, colors: FIRE },
        { model: 'bush_b', size: [0.5, 0.9], share: 2, colors: GOLD },
        { model: 'grass_a', size: [0.7, 1.2], share: 5, colors: DRY },
        { model: 'grass_b', size: [0.6, 1], share: 4, colors: DRY },
      ],
      every: 1.1,
    });
    this.giant();
    this.office();
    this.finish();
  }

  /** The crown of the giant oak: mighty boughs, and leaves around the boardwalk. */
  private giant(): void {
    const { random, c } = this;
    const { land } = c;
    const { from } = this.zone('tree');
    const top = land.ground(from + 70);
    const down = land.country(from + 70);
    const end = this.zone('flight').from + 16;
    const middle = from + 64;
    const bark = tone('#a07a52');
    const origin = this.point(middle, 0, top);
    const boughs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 11; i++) {
      const s = middle + 4 + ((end - middle) * i) / 11;
      const side = i % 2 ? 1 : -1;
      const wide = random.range(13, 22);
      const points: Vec[] = [[middle + 2, 0, top - 5], [lerp(middle, s, 0.6), side * wide * 0.4, top - 3.4], [s, side * wide, top + random.range(-1, 3)], [s + 5, side * (wide + 6), top + random.range(3, 8)]].map(([at, x, y]) => {
        const p = this.point(at as number, x as number, y as number).sub(origin);
        return [p.x, p.y, p.z] as const;
      });
      boughs.push(bough(points, (t) => 2.3 * (1 - 0.72 * t), (_t, _a, p, out) => mottled(out, bark, p, 0.22, 0.5, i), { sides: 14, rows: 30, seed: i }));
    }
    const wood = group(part(join(boughs), 'bark', 'still'));
    wood.position.copy(origin);
    this.still(wood, middle, end);
    // Whole trees grow out of the boughs: together they are the crown.
    for (let i = 0; i < 46; i++) {
      const s = random.range(middle - 5, end + 5);
      const side = random.pick([-1, 1]);
      const x = side * random.range(land.width(s) + 7, 34);
      this.put(this.leavesOf(random.pick(['oak_a', 'oak_b', 'linden_a'])), s, x, random.range(0.62, 1), { y: top - down + random.range(-8, 4) + (Math.abs(x) - 18) * -0.15, far: this.leavesOf('oak_lod'), variant: 'dry', color: random.pick(FIRE) });
    }
    for (let i = 0; i < 90; i++) {
      const s = random.range(middle + 5, end);
      const side = random.pick([-1, 1]);
      this.put(random.pick(['bush_a', 'bush_b']), s, side * (land.width(s) + random.range(0.4, 3)), random.range(0.6, 1.3), { y: top - down + random.range(-1.8, -0.4), small: true, variant: 'dry', color: random.pick(FIRE) });
    }
    for (let s = middle + 8; s < end - 6; s += 13) {
      for (const side of [-1, 1]) {
        const light = lantern({ size: 1.4 });
        light.position.copy(this.point(s, side * (land.width(s) + 0.1), top + 1.9));
        this.still(light, s, s);
        this.lamp(this.point(s, side * (land.width(s) + 0.1), top + 1.6), '#ffb04a', 9, 0.8, 0.1);
      }
    }
  }

  /** The post office at the end of the round, in an oak of its own. */
  private office(): void {
    const { c, random } = this;
    const { path } = c.land;
    const s = path.length + 9;
    const ground = c.land.country(path.length);
    const oak = new THREE.Group();
    const tall = 30;
    oak.add(giantTrunk({ radius: 7.6, tall, climbed: false, bark: '#a07a52', moss: AUTUMN.moss, seed: 8 }));
    const { root, lamps } = postFront(c.assets);
    root.position.set(0, 0.2, 8.3);
    oak.add(root);
    for (const [a, y, size] of [[-0.62, 12.5, 1], [0.5, 14.5, 1.15], [-0.1, 18.5, 0.9], [0.95, 20.5, 0.8], [-1.05, 19.5, 0.85]] as const) oak.add(onTrunk(roundWindow(size, { box: true }), 7.75, a, y));
    for (const [a, y] of [[-0.9, 8], [0.95, 9], [0.2, 23]] as const) oak.add(onTrunk(brackets(4, 1, y), 7.6, a, y));
    oak.position.copy(this.point(s, 0, ground));
    oak.rotation.y = this.towards(s);
    this.still(oak, s - 30, s + 30);
    if (c.quality.shadows) c.shadow.add(oak);
    for (const lamp of lamps) this.lamp(lamp.add(root.position).applyMatrix4(oak.matrixWorld), '#ffb04a', 11, 0.6, 0.12, 1.1);
    // Its crown.
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 * 3;
      const out = 5 + 15 * ((i * 0.618) % 1);
      this.put(this.leavesOf(random.pick(['oak_a', 'oak_b'])), s + Math.cos(a) * out, Math.sin(a) * out, random.range(0.8, 1.15), { y: tall - 3 + random.range(-4, 6) - out * 0.25, far: this.leavesOf('oak_lod'), variant: 'dry', color: random.pick(FIRE) });
    }
    for (const side of [-1, 1]) for (let i = 0; i < 9; i++) this.put(random.pick(['bush_a', 'bush_b', 'fern_a']), path.length - 4 + random.range(-6, 8), side * random.range(7, 12), random.range(0.7, 1.4), { variant: 'dry', color: random.pick(FIRE) });
  }
}

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
