import * as THREE from 'three';

import type { FlightPath } from '../../core/path';
import type { Assets } from '../assets';
import { gearMaterial } from '../gear';
import { materialName, surface } from '../surface';

/** Stračena the cow, whom nothing in the world can upset, and the hens of the same farm. She turns up in every flight of the storm. */

/** Lit a little more than the land, but not like the heroes: a white cow would shine like a lamp. */
function coat(name: string): THREE.ShaderMaterial {
  const material = gearMaterial(name, 'farm');
  const u = material.uniforms as { uFill: THREE.IUniform<number>; uClear: THREE.IUniform<number>; uTint: THREE.IUniform<THREE.Color> };
  u.uFill.value = 0.9;
  u.uClear.value = 0.35;
  u.uTint.value.setScalar(0.66);
  return material;
}

function dressed(assets: Assets, name: string): THREE.Object3D {
  const root = assets.clone(name);
  root.position.set(0, 0, 0);
  root.rotation.set(0, 0, 0);
  root.traverse((node) => {
    if (node instanceof THREE.Mesh) node.material = coat(materialName(node.material));
  });
  return root;
}

const v = new THREE.Vector3();

export class Cow {
  readonly root = new THREE.Group();
  private readonly head: THREE.Object3D | undefined;
  private readonly jaw: THREE.Object3D | undefined;
  private readonly tail: THREE.Object3D | undefined;
  private readonly hinge = new THREE.Vector3();
  private yaw = 0;

  constructor(assets: Assets, scale = 1) {
    const model = dressed(assets, 'cow');
    // Her middle is the origin, so that she can turn in the air.
    model.position.y = -2.2;
    const body = new THREE.Group();
    body.add(model);
    body.position.y = 2.2 * scale;
    body.scale.setScalar(scale);
    this.root.add(body);
    this.head = model.getObjectByName('cow_head');
    this.jaw = model.getObjectByName('cow_jaw');
    this.tail = model.getObjectByName('cow_tail');
    if (this.jaw) this.hinge.copy(this.jaw.position);
  }

  /** `eyes`: what she looks at, not very interested. */
  update(t: number, dt: number, eyes: THREE.Vector3): void {
    if (this.jaw) {
      // Cows chew sideways.
      const chew = t * 5.2;
      this.jaw.position.set(this.hinge.x + Math.sin(chew) * 0.075, this.hinge.y - 0.035 - 0.035 * Math.cos(chew * 2), this.hinge.z);
      this.jaw.rotation.x = 0.07 + 0.07 * Math.cos(chew);
    }
    if (this.tail) this.tail.rotation.set(0.1 * Math.sin(t * 0.7), 0, 0.42 * Math.sin(t * 1.3) * (0.5 + 0.5 * Math.sin(t * 0.41)));
    if (this.head) {
      this.root.worldToLocal(v.copy(eyes));
      const want = THREE.MathUtils.clamp(Math.atan2(v.x, Math.max(1, v.z)), -0.75, 0.75);
      this.yaw = THREE.MathUtils.damp(this.yaw, want, 1.6, dt);
      this.head.rotation.set(0.05 * Math.sin(t * 0.9), this.yaw, 0.05 * Math.sin(t * 0.6));
    }
  }
}

export class Hens {
  readonly group = new THREE.Group();
  readonly birds: { root: THREE.Object3D; left: THREE.Object3D | undefined; right: THREE.Object3D | undefined; phase: number }[] = [];

  constructor(
    assets: Assets,
    places: readonly { p: THREE.Vector3; turn: number }[],
    private readonly flying = false,
  ) {
    places.forEach(({ p, turn }, i) => {
      const root = dressed(assets, 'hen');
      root.position.copy(p);
      root.rotation.y = turn;
      root.scale.setScalar(flying ? 1.7 : 1.35);
      this.group.add(root);
      this.birds.push({ root, left: root.getObjectByName('hen_wing_l'), right: root.getObjectByName('hen_wing_r'), phase: i * 1.7 });
    });
  }

  update(t: number, _dt: number): void {
    for (const { root, left, right, phase } of this.birds) {
      // At home they sleep and lift a wing in their dreams; in the air they are busy.
      const dream = Math.max(0, Math.sin(t * 0.5 + phase)) ** 12;
      const a = this.flying ? Math.sin(t * 21 + phase) * 0.95 : -1.15 + dream * (0.7 + 0.5 * Math.sin(t * 24));
      if (left) left.rotation.z = -a;
      if (right) right.rotation.z = a;
      if (!this.flying) root.rotation.x = 0.05 * Math.sin(t * 1.4 + phase);
    }
  }
}

export interface Circle {
  /** Place of the middle on the way, and the radius. */
  s: number;
  x: number;
  y: number;
  far: number;
  phase: number;
}

const helper = new THREE.Object3D();
const matrix = new THREE.Matrix4();

/** Storks that sail round and round in warm or quiet air and never beat their wings. */
export class Storks {
  readonly group = new THREE.Group();
  private readonly parts: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private readonly from: number;
  private readonly to: number;

  constructor(
    assets: Assets,
    private readonly path: FlightPath,
    private readonly circles: readonly Circle[],
    private readonly speed = 0.62,
    private readonly scale = 1.25,
  ) {
    this.from = Math.min(...circles.map((c) => c.s));
    this.to = Math.max(...circles.map((c) => c.s));
    if (circles.length === 0) return;
    for (const part of assets.parts('stork')) {
      const mesh = new THREE.InstancedMesh(part.geometry, surface(materialName(part.material)), circles.length);
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.parts.push({ mesh, matrix: part.matrix });
    }
  }

  update(t: number, s: number): void {
    this.group.visible = this.circles.length > 0 && s > this.from - 330 && s < this.to + 60;
    if (!this.group.visible) return;
    this.circles.forEach((circle, i) => {
      const a = t * this.speed + circle.phase;
      const f = this.path.frame(circle.s);
      this.path.point(circle.s, circle.x + Math.cos(a) * circle.far, circle.y + Math.sin(t * 0.31 + circle.phase) * 2.4, helper.position);
      helper.position.addScaledVector(v.set(f.tx, 0, f.tz), Math.sin(a) * circle.far);
      // Along the circle, leaning into it.
      helper.rotation.set(0, Math.atan2(-Math.sin(a) * f.rx + Math.cos(a) * f.tx, -Math.sin(a) * f.rz + Math.cos(a) * f.tz), 0.42 + Math.sin(t * 0.8 + i) * 0.06, 'YXZ');
      helper.scale.setScalar(this.scale);
      helper.updateMatrix();
      for (const part of this.parts) part.mesh.setMatrixAt(i, matrix.multiplyMatrices(helper.matrix, part.matrix));
    });
    for (const { mesh } of this.parts) mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    for (const { mesh } of this.parts) mesh.dispose();
  }
}
