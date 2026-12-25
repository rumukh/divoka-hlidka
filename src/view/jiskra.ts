import * as THREE from 'three';

import type { Assets } from './assets';
import { filmMaterial } from './actors';
import { gearMaterial } from './gear';
import { G } from './globals';
import { materialName } from './surface';

/** The firefly who flies along: a warm little lamp with a face. */
export class Jiskra {
  readonly root = new THREE.Group();
  private readonly body: THREE.Object3D;
  private readonly tail: THREE.Object3D | undefined;
  private readonly glow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly wanted = new THREE.Vector3();
  private readonly moved = new THREE.Vector3();
  private readonly lastHero = new THREE.Vector3();
  private readonly offset = new THREE.Vector3();
  private readonly face = new THREE.Vector3();
  private mood = 0;
  private light = 1;
  private started = false;

  constructor(assets: Assets) {
    this.body = assets.clone('jiskra');
    this.body.position.set(0, 0, 0);
    this.body.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      const name = materialName(n.material);
      n.material = name === 'film' ? filmMaterial() : gearMaterial(name);
      n.frustumCulled = false;
    });
    this.tail = this.body.getObjectByName('jiskra_tail');
    this.body.scale.setScalar(1.15);
    this.root.add(this.body);
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: { uPower: { value: 1 } },
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: `varying vec2 vP; void main() { vP = position.xy; vec4 m = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0); m.xy += position.xy * 1.25; gl_Position = projectionMatrix * m; }`,
        fragmentShader: `varying vec2 vP; uniform float uPower; void main() { float r = length(vP); gl_FragColor = vec4(vec3(1.0, 0.68, 0.24) * pow(max(1.0 - r, 0.0), 2.6) * uPower, 1.0); }`,
      }),
    );
    this.glow.position.set(0, -0.3, -0.25);
    this.glow.renderOrder = 38;
    this.root.add(this.glow);
  }

  react(good: boolean): void {
    this.mood = good ? 1 : -1;
  }

  /** `helping` = 1 while a task is open. `spot`: her place next to the hero in the menus. */
  update(dt: number, hero: THREE.Vector3, turn: THREE.Quaternion, helping: number, camera: THREE.Camera, spot?: THREE.Vector3): void {
    const t = G.uTime.value;
    this.mood = THREE.MathUtils.damp(this.mood, 0, 1.6, dt);
    const happy = Math.max(0, this.mood);
    // Model space of the hero: +x is the left of the picture.
    // While someone is thinking she keeps beside the wing, not above it: that is where the answers are.
    const calm = 1 - 0.5 * helping;
    this.offset.set(1.75 + helping * 1.25 + 0.35 * calm * Math.sin(t * 1.1), 0.95 - helping * 1.15 + 0.3 * calm * Math.sin(t * 1.7) + happy * Math.sin(t * 9) * 0.5, 0.5 + 0.4 * Math.sin(t * 0.8));
    if (happy > 0.05) this.offset.applyAxisAngle(FORWARD, happy * 5.5);
    this.offset.applyQuaternion(turn);
    if (spot) this.offset.set(spot.x + 0.16 * Math.sin(t * 1.1), spot.y + 0.16 * Math.sin(t * 1.7), spot.z);
    this.wanted.copy(this.offset).add(hero);
    // She travels with the hero; only the rest is smoothed. Otherwise speed would drag her back
    // into the camera.
    if (this.started) this.root.position.add(this.moved.subVectors(hero, this.lastHero));
    this.lastHero.copy(hero);
    if (!this.started || this.root.position.distanceTo(this.wanted) > 14) {
      this.root.position.copy(this.wanted);
      this.started = true;
    }
    this.root.position.lerp(this.wanted, 1 - Math.exp(-dt * (spot ? 3 : 11)));
    // Faces the camera a little, looks at the hero otherwise.
    this.face.copy(camera.position).sub(this.root.position).normalize();
    this.root.quaternion.copy(turn);
    const back = Math.atan2(this.face.x, this.face.z);
    euler.setFromQuaternion(turn, 'YXZ');
    this.root.rotation.set(0, THREE.MathUtils.lerp(euler.y, back, 0.72), Math.sin(t * 1.9) * 0.16, 'YXZ');
    this.root.position.y += Math.sin(t * 5.2) * 0.01;
    if (this.tail) this.tail.rotation.x = Math.sin(t * 4) * 0.12;
    this.light = THREE.MathUtils.damp(this.light, 0.85 + 0.12 * Math.sin(t * 3.1) + happy * 1.1 - Math.max(0, -this.mood) * 0.5, 8, dt);
    (this.glow.material.uniforms.uPower as THREE.IUniform).value = this.light * 0.62;
    G.uSparkPos.value.copy(this.root.position).y -= 0.2;
    G.uSparkPower.value = this.light;
  }
}
const FORWARD = new THREE.Vector3(0, 0, 1);
const euler = new THREE.Euler();
