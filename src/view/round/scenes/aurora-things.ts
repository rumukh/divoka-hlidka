import * as THREE from 'three';

import { GLSL_HAZE, GLSL_SHARED, shared } from '../../globals';
import { Powder } from '../powder';
import { cushion, join, part, tone, turned } from '../shapes';
import type { DangerMaker, SwitchMaker } from '../things';
import { WINTER_DANGERS } from '../winter-dangers';
import { cluster, glowIce, hewn, icy, solidIce, spike } from './aurora-ice';

/** What has a light of its own in the polar night: flowers of ice that wake, blocks that slide down the frozen river, and halos. */

/** A soft light that always faces the camera. Its strength may change at any time. */
export class Halo {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private readonly uniforms;

  /** `rays`: 0 = a soft ball, 1 = with rays like a star. */
  constructor(color: THREE.ColorRepresentation, size: number, rays = 0) {
    this.uniforms = { ...shared(), uColor: { value: new THREE.Color(color) }, uPower: { value: 1 }, uSize: { value: size }, uRays: { value: rays } };
    this.mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(2, 2),
      new THREE.ShaderMaterial({
        uniforms: this.uniforms,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          ${GLSL_SHARED}
          ${GLSL_HAZE}
          uniform float uSize; varying vec2 vP; varying float vA;
          void main() {
            vP = position.xy;
            vec4 w = modelMatrix * vec4(0.0, 0.0, 0.0, 1.0), m = viewMatrix * w;
            float d = distance(w.xyz, cameraPosition);
            vA = smoothstep(1.0, 5.0, d) * (1.0 - 0.7 * hazeAmount(cameraPosition, (w.xyz - cameraPosition) / d, d));
            m.xy += position.xy * uSize;
            m.z += 0.4;
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying vec2 vP; varying float vA; uniform vec3 uColor; uniform float uPower, uRays, uTime;
          void main() {
            float r = length(vP), a = atan(vP.y, vP.x);
            float soft = pow(max(1.0 - r, 0.0), 2.4) * 0.7 + exp(-r * r * 60.0) * 0.8;
            float star = pow(0.5 + 0.5 * sin(a * 8.0 + uTime * 0.25), 6.0) * 0.6 + pow(0.5 + 0.5 * sin(a * 13.0 - uTime * 0.4), 8.0) * 0.5;
            gl_FragColor = vec4(uColor * (soft + uRays * star * pow(max(1.0 - r, 0.0), 1.7)) * uPower * vA, 1.0);
          }`,
      }),
    );
    this.mesh.renderOrder = 43;
    this.mesh.userData.own = true;
  }

  set power(value: number) {
    this.uniforms.uPower.value = value;
    this.mesh.visible = value > 0.01;
  }
}

/** How far the flower hangs above the ground when it does not simply grow there. */
const HIGH: Readonly<Record<string, number>> = { gate: 6.2 };
const PETALS = 7;

/** A flower of ice. In its bud sleeps a light; when it wakes the petals open, and a ring of light runs over the ground. */
export const iceflower: SwitchMaker = (each, { random }) => {
  const root = new THREE.Group();
  const material = glowIce({ glow: 0.75, bright: '#7fe6f2' });
  const stalk = HIGH[each.signal] ?? 0.85;
  root.add(icy(hewn(0.42, 0.42, stalk + 0.3, random.range(0, 20), { sides: 6, flare: 1.4, rough: 0.5, light: 1 }), material));
  root.add(icy(cluster(random, 5, Math.min(1.5, stalk), 1.1, [0, -stalk, 0]), solidIce()));
  const petals = Array.from({ length: PETALS }, (_, i) => {
    const hinge = new THREE.Group();
    hinge.rotation.y = (i / PETALS) * Math.PI * 2;
    const leaf = icy(spike([0, 0, 0], 1.5 + 0.2 * (i % 2), 0.3, i + 0.4), material);
    leaf.scale.z = 0.5;
    hinge.add(leaf);
    root.add(hinge);
    return leaf;
  });
  const core = part(turned([0, 0.42, 0], [[-0.3, 0.02], [-0.1, 0.24], [0.14, 0.24], [0.34, 0.02]], (_i, _a, _p, out) => out.copy(tone('#b8ffe6'))), 'glow');
  root.add(core);
  const halo = new Halo('#4affc0', 3.4, 0.6);
  halo.mesh.position.y = 0.5;
  root.add(halo.mesh);
  let open = 0;
  return {
    root,
    update(since, now, dt) {
      const rung = since >= 0;
      open = THREE.MathUtils.damp(open, rung ? 1 : 0.1 + 0.05 * Math.sin(now * 2.1), rung ? 5 : 3, dt);
      const swing = rung ? 0.16 * Math.exp(-since * 1.6) * Math.sin(since * 11) : 0;
      petals.forEach((leaf, i) => (leaf.rotation.x = 0.16 + 0.95 * open + swing * (i % 2 ? 1 : -1)));
      material.uniforms.uWake.value = rung ? 0.7 + 1.6 * Math.exp(-since * 1.4) : 0.12 + 0.1 * Math.sin(now * 2.1);
      halo.power = rung ? 0.75 + 1.3 * Math.exp(-since * 1.8) : 0.3 + 0.12 * Math.sin(now * 2.1);
      core.scale.setScalar(0.55 + 0.65 * open);
    },
  };
};

/** A block of ice that slides down the frozen river. */
export const slider: DangerMaker = (d, { random }) => {
  const r = d.size[0];
  const root = new THREE.Group();
  const block = icy(hewn(r * 0.8, r * 0.85, r * 1.7, random.range(0, 40), { sides: 9, square: 4, rough: 0.35, flare: 0.1, light: 1 }), glowIce({ light: '#a58cff', glow: 2, bright: '#b4c4ff' }));
  block.position.y = r * 0.75;
  const spray = new Powder({ count: 18, box: [r * 0.9, 0.7, r * 0.8], size: 0.5, mode: 'cloud', speed: 14 });
  spray.mesh.position.set(0, -r, r * 0.7);
  spray.power = 0.8;
  // It pushes a wave of snow in front of it.
  const bow = part(join(Array.from({ length: 7 }, (_, i) => {
    const a = (i / 6 - 0.5) * 2.2;
    return cushion(r * 0.34, r * 0.3, random, tone('#ffffff'), { x: Math.sin(a) * r * 1.05, z: Math.cos(a) * r * 1.05, y: -r, thick: r * random.range(0.3, 0.5) });
  })), 'snow');
  const glow = new Halo('#a58cff', r * 2.6);
  glow.power = 0.55;
  root.add(block, bow, spray.mesh, glow.mesh);
  let t = random.range(0, 9);
  return {
    root,
    update(_power, _turn, _now, dt) {
      t += dt;
      block.rotation.set(0.05 * Math.sin(t * 7), t * 1.3, 0.05 * Math.cos(t * 6));
    },
  };
};

/** The dangers of winter with light in their ice. */
const lit = (maker: DangerMaker | undefined): DangerMaker => (d, k) => {
  const look = (maker as DangerMaker)(d, k);
  look.root.traverse((node) => {
    if (node instanceof THREE.Mesh && (node.material as THREE.Material).name === 'ice') node.material = solidIce();
  });
  return look;
};

export const AURORA_DANGERS: Readonly<Record<string, DangerMaker>> = { icicle: lit(WINTER_DANGERS.icicle), chunk: lit(WINTER_DANGERS.cornice), slider };
export const AURORA_SWITCHES: Readonly<Record<string, SwitchMaker>> = { iceflower };
