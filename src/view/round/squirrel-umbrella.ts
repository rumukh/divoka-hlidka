import * as THREE from 'three';

import { gearOf } from './squirrel-clothes';
import { looking, type Rig, Spring } from './squirrel-rig';

/**
 * The red umbrella with which Zrzka glides. She leans on it while she stands, carries it on her back while she runs, and
 * hangs from it in the air.
 */

/** Size of the closed umbrella, and its length from the grip to the tip. */
const SMALL = 0.78;
const LONG = 0.635 * SMALL;

const place = new THREE.Vector3();
const tip = new THREE.Vector3();
const front = new THREE.Vector3();
const turn = new THREE.Quaternion();
/** In the palm of a closed paw. */
const PALM = new THREE.Vector3(0, -0.024, 0.056);

export class Umbrella {
  readonly group = new THREE.Group();
  private readonly closed: THREE.Group;
  private readonly roof: THREE.Group;
  private readonly stick: THREE.Group;
  private readonly open = new Spring();
  /** 0 = on her back, 1 = in her paw. */
  private held = 0;

  constructor(model: THREE.Object3D) {
    this.closed = gearOf(model, 'post_umbrella');
    this.roof = gearOf(model, 'post_umbrella_roof');
    this.stick = gearOf(model, 'post_umbrella_stick');
    this.closed.scale.setScalar(SMALL);
    this.group.add(this.closed, this.roof, this.stick);
  }

  /** `upper` and `lower`: the paws. `leans`: she stands and holds it, `glides`: she hangs from it. */
  update(dt: number, rig: Rig, upper: THREE.Object3D, lower: THREE.Object3D, leans: boolean, glides: boolean, first: boolean): void {
    this.held = first ? Number(leans || glides) : THREE.MathUtils.damp(this.held, leans || glides ? 1 : 0, glides ? 26 : 13, dt);
    const open = THREE.MathUtils.clamp(this.open.to(glides ? 1 : 0, 260, 17, dt), 0, 1.15);
    this.closed.visible = open < 0.16;
    this.roof.visible = this.stick.visible = !this.closed.visible;
    this.roof.scale.set(open, 1.3 - 0.3 * open, open);

    const { chest } = rig.joints;
    chest.carry(place.set(-0.15, 0.76, -0.2), this.group.position);
    this.aim(tip.set(0.55, -0.83, -0.06).applyQuaternion(chest.turn), this.group.quaternion);
    if (this.held < 0.01) return;
    place.copy(PALM).applyQuaternion(upper.quaternion).add(upper.position);
    if (open > 0.05) {
      // Its roof is right above her; the lower paw only helps.
      const { head } = rig.joints;
      tip.set(head.at.x * 0.6, head.at.y + 0.78, head.at.z - 0.12).sub(place);
      front.copy(PALM).applyQuaternion(lower.quaternion).add(lower.position).sub(place).negate().normalize();
      tip.normalize().addScaledVector(front, 0.12);
    } else {
      // Its tip stands on the ground beside her foot.
      const far = Math.sqrt(Math.max(0, LONG * LONG - place.y * place.y));
      tip.set(-0.45 * far, -place.y, 0.89 * far);
    }
    this.group.position.lerp(place, this.held);
    this.group.quaternion.slerp(this.aim(tip, turn), this.held);
  }

  /** The turn that points the tip of the umbrella somewhere. */
  private aim(to: THREE.Vector3, out: THREE.Quaternion): THREE.Quaternion {
    front.set(0, 0, 1).addScaledVector(to, -to.z / to.lengthSq());
    return looking(front, to, out);
  }
}
