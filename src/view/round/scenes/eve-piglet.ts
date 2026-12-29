import * as THREE from 'three';

import { mix, soft, TAU } from './lodge-kit';

/**
 * The golden piglet: whoever has not eaten all day sees it on the wall on Christmas Eve. A spot of light in the shape of a pig that trots along
 * the houses and is gone behind the corner.
 */

const GOLD = new THREE.MeshBasicMaterial({ color: '#ffc648', transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });

/** Its outline looks to +X; it stands on y = 0 and is about three units long. */
function body(): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(-1.3, 1.1);
  shape.bezierCurveTo(-1.35, 1.95, -0.5, 2.1, 0.2, 2);
  // Ear, forehead, snout.
  shape.bezierCurveTo(0.45, 2.05, 0.5, 2.1, 0.62, 2.5);
  shape.bezierCurveTo(0.85, 2.4, 1, 2.2, 1.02, 1.95);
  shape.bezierCurveTo(1.2, 1.85, 1.3, 1.65, 1.62, 1.6);
  shape.lineTo(1.66, 1.16);
  shape.bezierCurveTo(1.4, 1.1, 1.3, 0.95, 1.05, 0.86);
  shape.bezierCurveTo(0.6, 0.55, -0.5, 0.5, -0.95, 0.62);
  shape.bezierCurveTo(-1.2, 0.7, -1.3, 0.9, -1.3, 1.1);
  return shape;
}

export class Piglet {
  readonly root = new THREE.Group();
  private readonly legs: THREE.Mesh[] = [];
  private readonly glow: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private t = -1;

  /** `place` puts it on the wall: `k` runs from 0 to 1 along its way. */
  constructor(private readonly place: (k: number, root: THREE.Object3D) => void) {
    const flat = (shape: THREE.Shape): THREE.Mesh => new THREE.Mesh(new THREE.ShapeGeometry(shape, 8), GOLD);
    this.root.add(flat(body()));
    for (const x of [-0.95, -0.6, 0.55, 0.9]) {
      const leg = new THREE.Shape();
      leg.moveTo(-0.14, 0);
      leg.lineTo(0.14, 0);
      leg.lineTo(0.1, -0.78);
      leg.lineTo(-0.1, -0.78);
      const mesh = flat(leg);
      mesh.position.set(x, 0.78, 0);
      this.legs.push(mesh);
      this.root.add(mesh);
    }
    // A tail with a curl.
    const curl = new THREE.CatmullRomCurve3(Array.from({ length: 12 }, (_, i) => new THREE.Vector3(-1.3 - i * 0.05 - 0.16 * Math.sin((i / 11) * TAU), 1.45 + 0.16 * Math.cos((i / 11) * TAU) + i * 0.02, 0)));
    this.root.add(new THREE.Mesh(new THREE.TubeGeometry(curl, 24, 0.055, 5), GOLD));
    this.glow = new THREE.Mesh(
      new THREE.PlaneGeometry(8, 6),
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: { uPower: { value: 0 } },
        vertexShader: 'varying vec2 vUv; void main() { vUv = uv * 2.0 - 1.0; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: 'varying vec2 vUv; uniform float uPower; void main() { float d = max(0.0, 1.0 - length(vUv)); gl_FragColor = vec4(vec3(1.0, 0.68, 0.22) * d * d * uPower, 1.0); }',
      }),
    );
    this.glow.position.set(0.1, 1.3, -0.02);
    this.root.add(this.glow);
    this.root.traverse((node) => (node.renderOrder = 6));
    this.root.scale.setScalar(1.7);
    this.root.visible = false;
  }

  start(): void {
    if (this.t < 0) this.t = 0;
  }

  update(dt: number): void {
    if (this.t < 0) return;
    this.t += dt;
    const k = this.t / 4.4;
    this.root.visible = k < 1;
    if (!this.root.visible) return;
    this.place(k, this.root);
    // It trots, and once it stops for a moment to look around.
    const trot = Math.sin(this.t * 13);
    this.root.position.y += 0.16 * Math.abs(trot);
    this.legs.forEach((leg, i) => (leg.rotation.z = 0.5 * Math.sin(this.t * 13 + i * 2.3)));
    this.root.rotateZ(0.05 * trot);
    const light = soft(0, 0.12, k) * (1 - soft(0.9, 1, k));
    GOLD.opacity = light * mix(0.8, 1, Math.sin(this.t * 7) * 0.5 + 0.5);
    this.glow.material.uniforms.uPower = { value: 0.8 * light };
  }

  dispose(): void {
    this.root.traverse((node) => {
      if (node instanceof THREE.Mesh) (node.geometry as THREE.BufferGeometry).dispose();
    });
    this.glow.material.dispose();
  }
}
