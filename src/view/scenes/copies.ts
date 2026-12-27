import * as THREE from 'three';

import type { Assets } from '../assets';
import { actorMaterial } from '../film';
import { materialName, surface } from '../surface';

/** Many copies of one model that move: who is near is written anew in every picture. */

type Part = ReturnType<Assets['parts']>[number];

const product = new THREE.Matrix4();

export class Copies {
  readonly group = new THREE.Group();
  private readonly meshes: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private count = 0;

  constructor(
    parts: readonly Part[],
    private readonly most: number,
    material: (name: string) => THREE.Material = (name) => surface(name),
  ) {
    if (most < 1) return;
    for (const part of parts) {
      const mesh = new THREE.InstancedMesh(part.geometry, material(materialName(part.material)), most);
      mesh.frustumCulled = false;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.count = 0;
      this.meshes.push({ mesh, matrix: part.matrix });
      this.group.add(mesh);
    }
  }

  /** Insects and people: lit like the hero, their wings beat by themselves. */
  static actors(assets: Assets, model: string, most: number): Copies {
    return new Copies(assets.parts(model), most, (name) => actorMaterial(name));
  }

  get full(): boolean {
    return this.count >= this.most;
  }

  begin(): void {
    this.count = 0;
  }

  add(place: THREE.Matrix4): void {
    if (this.count >= this.most) return;
    for (const { mesh, matrix } of this.meshes) mesh.setMatrixAt(this.count, product.multiplyMatrices(place, matrix));
    this.count++;
  }

  end(): void {
    this.group.visible = this.count > 0;
    for (const { mesh } of this.meshes) {
      mesh.count = this.count;
      mesh.instanceMatrix.clearUpdateRanges();
      mesh.instanceMatrix.addUpdateRange(0, Math.max(1, this.count) * 16);
      mesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose(): void {
    for (const { mesh } of this.meshes) mesh.dispose();
  }
}

/** A model whose moving part (a child) is taken off, so that both can be copied: registers `<model>_body` and `<name>`. */
export function takeOff(assets: Assets, model: string, children: Readonly<Record<string, string>>): Record<string, THREE.Matrix4> {
  const places: Record<string, THREE.Matrix4> = {};
  const source = assets.get(model);
  const known = assets.has(`${model}_body`);
  const body = known ? source : assets.clone(model);
  for (const [child, name] of Object.entries(children)) {
    const at = source.getObjectByName(child);
    if (!at) continue;
    places[child] = new THREE.Matrix4().compose(at.position, at.quaternion, at.scale);
    if (known) continue;
    const part = body.getObjectByName(child) as THREE.Object3D;
    part.removeFromParent();
    part.position.set(0, 0, 0);
    part.rotation.set(0, 0, 0);
    part.scale.setScalar(1);
    if (!assets.has(name)) assets.register(name, part);
  }
  if (!known) {
    body.position.set(0, 0, 0);
    assets.register(`${model}_body`, body);
  }
  return places;
}
