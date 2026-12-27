import * as THREE from 'three';

import { shared } from './globals';

/**
 * Warm signs of light where something is about to come from. A sign outside the picture stands at its edge,
 * so that nobody is taken by surprise.
 */

const MAX = 12;

export class Signs {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly way = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private count = 0;

  constructor() {
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.place.setUsage(THREE.DynamicDrawUsage);
    this.way.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aPlace', this.place);
    g.setAttribute('aWay', this.way);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace, aWay; varying vec2 vP; varying vec4 vWay;
          void main() {
            vP = position.xy; vWay = aWay;
            vec4 m = viewMatrix * vec4(aPlace.xyz, 1.0);
            float size = max(aPlace.w, -m.z * 0.045);
            vec4 c = projectionMatrix * m;
            vec2 seen = c.xy / max(c.w, 0.01), kept = clamp(seen, vec2(-0.92, -0.86), vec2(0.92, 0.86));
            vec4 p = projectionMatrix * (m + vec4(position.xy * size, 0.5, 0.0));
            p.xy += (kept - seen) * p.w;
            // At the edge of the picture nothing may hide it.
            if (distance(kept, seen) > 0.001) p.z = -p.w * 0.95;
            gl_Position = m.z > -1.0 ? vec4(2.0, 2.0, 2.0, 1.0) : p;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying vec4 vWay; uniform float uTime;
          void main() {
            float r = length(vP);
            float beat = fract(uTime * 1.6 + vWay.w);
            float ring = smoothstep(0.07, 0.0, abs(r - 0.25 - 0.7 * beat)) * (1.0 - beat);
            float halo = pow(max(1.0 - r, 0.0), 2.4) * 0.5;
            float arrows = 0.0;
            float way = length(vWay.xy);
            if (way > 0.1) {
              vec2 d = vWay.xy / way;
              float u = dot(vP, d), v = abs(dot(vP, vec2(-d.y, d.x)));
              float q = fract((u + v * 0.85) * 1.9 - uTime * 2.6);
              arrows = smoothstep(0.32, 0.2, abs(q - 0.5)) * smoothstep(0.62, 0.45, v) * smoothstep(1.0, 0.55, r) * smoothstep(-0.95, 0.1, u);
              ring *= 0.4;
            }
            gl_FragColor = vec4(vec3(1.0, 0.62, 0.22) * (ring + halo + arrows * 0.95) * vWay.z, 1.0);
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 44;
  }

  begin(): void {
    this.count = 0;
  }

  /** (dx, dy) is the direction in which it is going to move, as the player sees it; (0, 0) = towards him. */
  add(at: THREE.Vector3, dx: number, dy: number, size: number, power: number): void {
    if (this.count >= MAX || power < 0.02) return;
    this.place.setXYZW(this.count, at.x, at.y, at.z, size);
    this.way.setXYZW(this.count, dx, dy, power, (at.x * 0.37) % 1);
    this.count++;
  }

  end(): void {
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.place.needsUpdate = this.way.needsUpdate = true;
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
