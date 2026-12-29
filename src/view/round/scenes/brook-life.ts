import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Hole, Land } from '../../../round/land';
import type { Assets } from '../../assets';
import { place } from '../../place';
import { NO_MIRROR } from '../../scatter';
import { dress, materialName } from '../../surface';

/** Dragonflies over the calm water, and reeds along its shores. */

const SEEN = 70;

interface Fly {
  root: THREE.Object3D;
  wings: THREE.Object3D[];
  s: number;
  x: number;
  y: number;
  seed: number;
}

export class Dragonflies {
  readonly group = new THREE.Group();
  private readonly all: Fly[] = [];

  constructor(
    assets: Assets,
    private readonly land: Land,
  ) {
    this.assets = assets;
  }

  private readonly assets: Assets;

  /** One that hunts around a place; `y`: real height. */
  add(s: number, x: number, y: number): void {
    const root = dress(this.assets.clone('dragonfly'));
    const wings: THREE.Object3D[] = [];
    root.traverse((node) => {
      if (node.name.startsWith('dragonfly_wings')) wings.push(node);
      if (!(node instanceof THREE.Mesh)) return;
      node.layers.set(NO_MIRROR);
      // Its lamp and its eyes are too small to be seen.
      node.visible = !['glow', 'eye'].includes(materialName(node.material));
    });
    root.scale.setScalar(0.42);
    root.visible = false;
    this.group.add(root);
    this.all.push({ root, wings, s, x, y, seed: this.all.length * 1.9 });
  }

  update(s: number, now: number): void {
    for (const fly of this.all) {
      const { root, wings, seed } = fly;
      root.visible = Math.abs(fly.s - s - 20) < SEEN;
      if (!root.visible) continue;
      // It hangs in the air, darts away and hangs there again.
      const at = (t: number): [number, number, number] => {
        const step = Math.floor(t);
        const k = THREE.MathUtils.smoothstep(t - step, 0.62, 1);
        const spot = (i: number): [number, number, number] => [4.5 * Math.sin(i * 2.4 + seed), 3.6 * Math.sin(i * 1.7 + seed * 2), 0.7 * Math.sin(i * 3.1 + seed)];
        const [a, b] = [spot(step), spot(step + 1)];
        return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + 0.08 * Math.sin(t * 9)];
      };
      const t = now * 0.75 + seed;
      const [ds, dx, dy] = at(t);
      const [es, ex] = at(t + 0.3);
      place(root, this.land.path, fly.s + ds, fly.x + dx, fly.y + dy);
      if (Math.hypot(es - ds, ex - dx) > 0.02) root.rotateY(Math.atan2(-(ex - dx), es - ds));
      wings.forEach((wing, i) => (wing.rotation.z = 0.42 * Math.sin(now * 70 + i * 2)));
    }
  }
}

/** Reeds where a calm lake is shallow. `height`: of the country, `put` as in the scenery. */
export function reeds(land: Land, hole: Hole, random: Random, height: (s: number, x: number) => number, put: (model: string, s: number, x: number, scale: number, o: { y: number; color: string; small: boolean }) => void): void {
  const tone = (): string => random.pick(['#a8a24a', '#8f9c46', '#c2a84c', '#b8903c']);
  const stand = (s: number, x: number): void => {
    if (Math.abs(x) < land.width(s) * 0.62) return;
    put(random.pick(['reeds_a', 'reeds_a', 'reeds_b']), s, x, random.range(0.34, 0.62), { y: -0.1, color: tone(), small: true });
  };
  for (const side of [-1, 1]) {
    for (let s = hole.from - 1; s < hole.to + 1; s += random.range(1.2, 3.4)) {
      // They grow in thickets.
      if (Math.sin(s * 0.19 + side) < -0.2) continue;
      for (let out = 4; out < 62; out += 0.7) {
        if (height(s, side * out) < hole.y - 0.9) continue;
        if (out > 6) stand(s, side * (out + random.range(-1.6, 0.4)));
        break;
      }
    }
    for (const [edge, dir] of [[hole.from, 1], [hole.to, -1]] as const) for (let x = 7; x < 34; x += random.range(1.2, 3.6)) if (Math.sin(x * 0.42 + side + edge) > -0.3) stand(edge + dir * random.range(0.1, 1.3), side * x);
  }
}
