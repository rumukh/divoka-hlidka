import * as THREE from 'three';

import type { Assets } from '../../assets';
import { NO_MIRROR } from '../../scatter';
import { materialName, type MoonShadow } from '../../surface';
import { Folk, type FolkMood } from '../folk';

/** The beavers of the building site: they measure, doze, wave, look out of their lodges and swim across the lake. */

export interface Job {
  s: number;
  at: THREE.Vector3;
  /** Angle around Y: where he looks. */
  turn: number;
  size?: number;
  /** What he does as long as nobody comes. */
  does?: FolkMood;
  /** With helmet, ruler and plans. */
  boss?: boolean;
  /** He swims from here to there and back, in so many seconds. */
  swims?: { to: THREE.Vector3; seconds: number };
  /** She has to come so near before he waves. 0 = he never does. */
  waves?: number;
}

interface Beaver extends Job {
  folk: Folk;
  mood: FolkMood;
  t: number;
  greeted: boolean;
  /** Teeth and claws: from far away nobody sees them. */
  fine: THREE.Object3D[];
}

/** What only hat, ruler and plans are made of. */
const TOOLS = new Set(['cloth', 'glow', 'gold', 'metal', 'paint']);
const FINE = new Set(['claw', 'mouth', 'tooth']);
const AHEAD = 95;
const PAST = 14;

export class Beavers {
  readonly group = new THREE.Group();
  private readonly all: Beaver[] = [];
  private readonly gaze = new THREE.Vector3();

  constructor(
    private readonly assets: Assets,
    private readonly shadow: MoonShadow | null,
    private readonly shells: number,
  ) {}

  add(job: Job): void {
    const folk = new Folk(this.assets, 'bobr', Math.min(7, this.shells));
    const { root } = folk;
    root.scale.setScalar(job.size ?? 0.85);
    root.position.copy(job.at);
    root.rotation.set(0, job.turn, 0);
    if (!job.boss) for (const name of ['hat', 'tool', 'toy']) root.getObjectByName(`bobr_${name}`)?.scale.setScalar(0.001);
    root.visible = false;
    const fine: THREE.Object3D[] = [];
    root.traverse((node) => {
      if (!(node instanceof THREE.SkinnedMesh)) return;
      const name = materialName(node.material);
      // His fur alone throws a shadow, and what belongs to hat and tools is only there with them.
      if (name === 'fur') {
        this.shadow?.casters.add(node);
        return;
      }
      node.layers.set(NO_MIRROR);
      if (!job.boss && TOOLS.has(name)) node.visible = false;
      if (FINE.has(name)) fine.push(node);
    });
    this.group.add(root);
    this.all.push({ ...job, folk, mood: job.does ?? 'wait', t: this.all.length * 2.7, greeted: false, fine });
  }

  /** Everybody between two places is glad. */
  cheer(from: number, to: number): void {
    for (const each of this.all) if (each.s > from && each.s < to && !each.swims) Object.assign(each, { mood: 'happy', t: 0 });
  }

  update(dt: number, s: number, hero: THREE.Vector3, now: number): void {
    for (const each of this.all) {
      const { folk, swims, at } = each;
      const { root } = folk;
      root.visible = each.s < s + AHEAD && each.s > s - PAST;
      if (!root.visible) continue;
      each.t += dt;
      const near = root.position.distanceTo(hero);
      for (const node of each.fine) node.visible = near < 30;
      if (!each.greeted && !swims && near < (each.waves ?? 15)) Object.assign(each, { greeted: true, mood: 'greet', t: 0 });
      else if ((each.mood === 'greet' && each.t > 2.6) || (each.mood === 'happy' && each.t > 3.4)) Object.assign(each, { mood: each.does === 'sleep' ? 'curious' : (each.does ?? 'wait'), t: 0 });
      if (swims) {
        const k = (now / swims.seconds) % 2;
        const back = k > 1;
        const t = back ? 2 - k : k;
        root.position.lerpVectors(at, swims.to, t);
        root.position.y += 0.05 * Math.sin(now * 2.3);
        // Only his head and his back are above the water.
        const turn = Math.atan2(swims.to.x - at.x, swims.to.z - at.z) + (back ? Math.PI : 0);
        root.rotation.set(1.12, turn + 0.1 * Math.sin(now * 1.7), 0, 'YXZ');
      }
      folk.update(dt, { mood: each.mood, t: each.t, given: true, gaze: root.worldToLocal(this.gaze.copy(hero).setY(hero.y + 0.8)) });
    }
  }

  dispose(): void {
    for (const { folk } of this.all) folk.dispose();
  }
}
