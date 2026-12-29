import type * as THREE from 'three';

import { fuse } from './fuse';

export interface StillPart {
  root: THREE.Object3D;
  from: number;
  to: number;
}

/**
 * Things that stand still, collected by their place on the way: neighbours are drawn as one. A scenery gives everything to `take` while it is built
 * and shows what `build` returns.
 */
export class StillParts {
  private readonly parts = new Map<number, { roots: THREE.Object3D[]; from: number; to: number }>();
  private built = false;

  /** `long`: length of a part of the way. What is longer than `most` stays alone. */
  constructor(private readonly long = 44, private readonly most = 110) {}

  /** False if it has to be shown by itself. */
  take(root: THREE.Object3D, from: number, to: number): boolean {
    if (this.built || to - from > this.most) return false;
    const key = Math.floor((from + to) / 2 / this.long);
    const part = this.parts.get(key);
    if (!part) this.parts.set(key, { roots: [root], from, to });
    else {
      part.roots.push(root);
      part.from = Math.min(part.from, from);
      part.to = Math.max(part.to, to);
    }
    return true;
  }

  build(): StillPart[] {
    this.built = true;
    const all = [...this.parts.values()].map(({ roots, from, to }) => ({ root: fuse(roots, (roots[0] as THREE.Object3D).position.clone()), from, to }));
    this.parts.clear();
    return all;
  }
}
