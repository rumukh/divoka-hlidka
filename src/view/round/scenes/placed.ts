import * as THREE from 'three';

import type { Solid } from '../../../round/land';
import { useClimate } from '../../surface';
import { fuse } from '../fuse';
import type { PieceMaker } from '../pieces';
import { RoundScenery } from '../scenery';
import { fence } from '../winter-houses';
import { LAMP, lampPost } from './aurora-places';

/**
 * A scenery with many things that people have put there: they are placed one by one and drawn together with their neighbours. For the rounds
 * by night, with lanterns along the way.
 */

/** Makes something on which no snow lies: it is new, warm, or stands under a roof. */
export const bare = <T>(make: () => T): T => {
  useClimate({ clear: true });
  const made = make();
  useClimate({ clear: true, snow: true });
  return made;
};

/** Something to stand on that is only a part of the picture. */
export const BLANK: Solid = { id: -1, kind: 'block', look: '', s: 0, x: 0, halfS: 1, halfX: 1, top: 0, bottom: 0, riseS: 0, riseX: 0, aside: 0, sag: 0, thin: false, rough: false, bounce: 0, slick: 0, belt: null, move: null, wheel: null, weak: 0, call: null, called: -1, worn: -1, zone: '' };

/** How long one row of neighbours is. */
const ROW = 60;

export abstract class PlacedScenery extends RoundScenery {
  private readonly rows = new Map<number, { roots: THREE.Object3D[]; from: number; to: number }>();

  /** Puts something at a real height. `turn` 0 looks back along the way. */
  protected stand<T extends THREE.Object3D>(what: T, s: number, x: number, y: number, turn = 0): T {
    this.point(s, x, y, what.position);
    what.rotation.y = this.towards(s, turn);
    return what;
  }

  /** It never moves: it is drawn together with its neighbours. */
  protected keep(what: THREE.Object3D, s: number): void {
    const k = Math.floor(s / ROW);
    const row = this.rows.get(k);
    if (!row) this.rows.set(k, { roots: [what], from: s - 12, to: s + 12 });
    else {
      row.roots.push(what);
      row.from = Math.min(row.from, s - 12);
      row.to = Math.max(row.to, s + 12);
    }
  }

  /** Puts something on the ground for good. */
  protected set(what: THREE.Object3D, s: number, x: number, turn = 0, y = 0): void {
    this.keep(this.stand(what, s, x, this.country.height(s, x) + y, turn), s);
  }

  /** One of the pieces of the way as a part of the picture only. `top`: height of its upper side above the ground there. */
  protected extra(maker: PieceMaker, s: number, x: number, o: { halfX: number; halfS: number; top: number; tall?: number; turn?: number; more?: Partial<Solid> }): void {
    const top = this.country.height(s, x) + o.top;
    const id = this.random.int(1, 9999);
    const root = maker({ ...BLANK, id, s, x, halfX: o.halfX, halfS: o.halfS, top, bottom: top - (o.tall ?? o.top), ...o.more }, { assets: this.c.assets, random: this.random, below: -o.top - 0.3, season: this.look.season, grow: () => undefined });
    this.keep(this.stand(root, s, x, top, o.turn ?? 0), s);
  }

  /** A fence along the way. */
  protected railing(from: number, to: number, x: (s: number) => number, seed: number): void {
    const origin = this.at(from, x(from)).clone();
    const points = Array.from({ length: Math.round((to - from) / 2.7) + 1 }, (_, i) => this.at(from + i * 2.7, x(from + i * 2.7), 0, new THREE.Vector3()).sub(origin).toArray() as [number, number, number]);
    const g = fence(points, seed);
    g.position.copy(origin);
    this.keep(g, (from + to) / 2);
  }

  /** A post with a lantern beside the way; its arm reaches towards the way. */
  protected post(s: number, x: number, seed: number): void {
    const root = lampPost(seed);
    this.set(root, s, x, x > 0 ? Math.PI : 0);
    const at = new THREE.Vector3(...LAMP).applyAxisAngle(THREE.Object3D.DEFAULT_UP, root.rotation.y).add(root.position);
    this.lamp(at, '#ffa53c', 11, 1.15, 0.12, 2.6);
  }

  protected override finish(): void {
    for (const { roots, from, to } of this.rows.values()) {
      const root = fuse(roots, (roots[0] as THREE.Object3D).position);
      // The shadow of a chain or of a button is seen by nobody.
      if (this.c.quality.shadows) for (const mesh of root.children) if (!['metal', 'skin', 'glow', 'rock', 'gold'].includes(((mesh as THREE.Mesh).material as THREE.Material).name)) this.c.shadow.add(mesh);
      this.still(root, from, to);
    }
    this.rows.clear();
    super.finish();
  }
}
