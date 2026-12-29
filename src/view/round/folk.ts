import * as THREE from 'three';

import type { FolkId } from '../../round/types';
import type { Assets, ModelGroup } from '../assets';
import { G } from '../globals';
import { materialName } from '../surface';
import { foeMaterial } from './foes-looks';
import { cheer, type FolkMood, type Manner } from './folk-acts';
import { GUESTS } from './folk-guests';
import { Body } from './folk-moves';
import { PEAKS } from './folk-peaks';
import { Rig } from './folk-rig';
import { TOWN } from './folk-town';
import { WOODS } from './folk-woods';

/** Those who wait for a letter in World 2. Model space: +Z towards the one who comes, +Y up, the origin on the ground. */

export type { FolkMood } from './folk-acts';

export interface FolkPose {
  mood: FolkMood;
  /** Seconds in this mood. */
  t: number;
  /** She has brought the letter. False: he is only glad about a right answer. */
  given?: boolean;
  /** A place in model space, usually the heroine. */
  gaze?: THREE.Vector3;
}

/** A body that comes from somewhere else: old friends from World 1, the hunters, the squirrel from next door. */
export interface Guest {
  readonly root: THREE.Object3D;
  update(dt: number, pose: FolkPose): void;
  dispose(): void;
}
export type MakeGuest = (assets: Assets, shells: number) => Guest;

const MANNERS: Partial<Record<FolkId, Manner>> = { ...WOODS, ...TOWN, ...PEAKS };

interface Lent {
  make: MakeGuest;
  tall: number;
  group: ModelGroup | null;
}
const lent = new Map<FolkId, Lent>(Object.entries(GUESTS) as [FolkId, Lent][]);

/** The group of models in which somebody is. Null: whoever has lent the body loads what it needs. */
export function folkGroup(id: FolkId): ModelGroup | null {
  return MANNERS[id]?.group ?? lent.get(id)?.group ?? null;
}

/** An envelope of its own for everybody. */
function envelope(assets: Assets): THREE.Object3D {
  const mail = assets.clone('folk_letter');
  mail.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      node.material = foeMaterial(materialName(node.material));
      node.frustumCulled = false;
    }
  });
  mail.visible = false;
  return mail;
}

/** One figure. Most of the folk come alone; the mice are three. */
class Member {
  readonly holder = new THREE.Group();
  readonly body: Body;
  private readonly rig: Rig;
  private readonly eyes = new THREE.Vector3();

  constructor(
    assets: Assets,
    private readonly manner: Manner,
    model: string,
    private readonly index: number,
    shells: number,
    { at: [x, z], turn }: { at: readonly [x: number, z: number]; turn: number },
  ) {
    this.rig = new Rig(assets, model, shells);
    this.body = new Body(this.rig, manner.body);
    this.holder.position.set(x, 0, z);
    this.holder.rotation.y = turn;
    this.holder.scale.setScalar(manner.size ?? 1);
    this.holder.add(this.rig.model);
    if (index > 0) return;
    this.body.mail = envelope(assets);
    this.rig.joint(manner.mail ?? 'chest').node.add(this.body.mail);
  }

  update(dt: number, pose: FolkPose): void {
    const { body, manner, index, holder } = this;
    const g = body.clear();
    g.mail.at.set(0, manner.front[0], manner.front[1]);
    const act = pose.mood === 'happy' && pose.given === false ? cheer : manner.moods[pose.mood];
    act({ g, t: pose.t, who: manner, body, i: index });
    body.move(dt, this.eyes.copy(pose.gaze ?? AHEAD).sub(holder.position).applyAxisAngle(UP, -holder.rotation.y).divide(holder.scale));
    manner.extra?.(body, G.uTime.value);
  }

  dispose(): void {
    this.rig.dispose();
  }
}

export class Folk {
  readonly root = new THREE.Group();
  /** Height of the head, for speech and hearts. */
  readonly tall: number;
  private readonly members: Member[] = [];
  private readonly guest: Guest | null = null;

  constructor(assets: Assets, id: FolkId, shells = 22) {
    const manner = MANNERS[id];
    const other = lent.get(id);
    if (other) {
      this.tall = other.tall;
      this.guest = other.make(assets, shells);
      this.root.add(this.guest.root);
      return;
    }
    if (!manner) throw new Error(`Nobody has lent a body for ${id}`);
    this.tall = manner.tall * (manner.size ?? 1);
    (manner.cast ?? [{ model: id, at: [0, 0], turn: 0 }]).forEach((one, i) => {
      const member = new Member(assets, manner, one.model, i, shells, one);
      this.members.push(member);
      this.root.add(member.holder);
    });
  }

  /**
   * Takes a body from outside for somebody who has none here. `tall`: height of his head. `group`: models that he needs and
   * that are not loaded otherwise.
   */
  static lend(id: FolkId, make: MakeGuest, { tall = 1.8, group = null }: { tall?: number; group?: ModelGroup | null } = {}): void {
    lent.set(id, { make, tall, group });
  }

  /** Whether there is a body for somebody. */
  static has(id: FolkId): boolean {
    return id in MANNERS || lent.has(id);
  }

  update(dt: number, pose: FolkPose): void {
    this.root.updateWorldMatrix(true, false);
    if (this.guest) {
      this.guest.update(dt, pose);
      return;
    }
    Rig.light();
    for (const member of this.members) member.update(dt, pose);
  }

  dispose(): void {
    this.guest?.dispose();
    for (const member of this.members) member.dispose();
    this.root.removeFromParent();
  }
}

const UP = new THREE.Vector3(0, 1, 0);
const AHEAD = new THREE.Vector3(0, 1, 8);
