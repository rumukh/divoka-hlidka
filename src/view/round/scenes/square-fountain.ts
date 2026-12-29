import * as THREE from 'three';

import type { Danger } from '../../../round/dangers';
import { G, GLSL_ATMOSPHERE, GLSL_NOISE, GLSL_SHARED, shared } from '../../globals';
import type { Point, Tone } from '../../mesher';
import { tones } from '../../mesher';
import { block, build, circle } from '../../scenes/town-kit';
import { dress } from '../../surface';
import { Water } from '../../water';
import type { PieceMaker } from '../pieces';
import { tone } from '../shapes';
import type { DangerLook, DangerMaker } from '../things';
import { made } from './square-stalls';

/** The fountain of the square: a wide basin, shells, a bowl, and a stone water sprite with a hat on which one can stand. Bronze frogs spit across the rim. */

const STONE = tones('#dccdb4', '#c9b89c', '#e8dcc4', '#b3a288');
const MOSS = new THREE.Color('#8a9058');
const BRONZE = tones('#5f9a86', '#7fb8a0', '#3f6f62');
/** Half width of the ring to run on, its middle, its height, and the level of the water. */
const RIM = { half: 1.25, radius: 14, top: 1.7, water: 0.95 };

// --------------------------------------------------------------------------------- falling water

/** Water in the air: streaks that run along a surface (V), brighter at its edges. */
function streamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uPower: { value: 1 } },
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    vertexShader: /* glsl */ `varying vec2 vT; varying vec3 vW, vN; void main() { vT = uv; vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; vN = mat3(modelMatrix) * normal; gl_Position = projectionMatrix * (viewMatrix * w); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vT; varying vec3 vW, vN; uniform float uPower;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_ATMOSPHERE}
      void main() {
        float run = vT.y - uTime * 1.7;
        float a = texture2D(uNoise, vec2(vT.x * 0.6, run * 0.35)).g, b = texture2D(uNoise, vec2(vT.x * 1.7 + 0.3, run * 0.9)).r;
        float streak = smoothstep(0.32, 0.72, a * 0.6 + b * 0.5);
        vec3 V = normalize(cameraPosition - vW), N = normalize(vN);
        float edge = pow(1.0 - abs(dot(V, N)), 1.5);
        vec3 c = mix(vec3(0.62, 0.8, 0.9), vec3(1.0), streak) * (uAmbientTop * 1.25 + uMoonColor * 0.62);
        float k = (0.2 + 0.62 * streak + 0.35 * edge) * uPower;
        gl_FragColor = vec4(atmosphere(c, vW, N), clamp(k, 0.0, 0.92));
      }`,
  });
}

/** A jet from one place to another in a high arc, `thick` at its start. V runs along it, in units. */
function jetShape(from: THREE.Vector3, to: THREE.Vector3, high: number, thick: number, rows = 14): THREE.BufferGeometry {
  const curve = new THREE.QuadraticBezierCurve3(from, from.clone().add(to).multiplyScalar(0.5).setY(Math.max(from.y, to.y) + high * 2 - Math.abs(from.y - to.y) / 2), to);
  const g = new THREE.TubeGeometry(curve, rows, thick, 7, false);
  const [p, uv] = [g.getAttribute('position'), g.getAttribute('uv') as THREE.BufferAttribute];
  const long = curve.getLength();
  const at = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    const t = uv.getX(i);
    curve.getPoint(t, at);
    // It frays at its end.
    v.fromBufferAttribute(p, i).sub(at).multiplyScalar(0.75 + 1.5 * t * t).add(at);
    p.setXYZ(i, v.x, v.y, v.z);
    uv.setXY(i, uv.getY(i) * 1.4, t * long);
  }
  return g;
}

// ------------------------------------------------------------------------------------- the pieces

/** Everything round that stands still. The origin is on the ground in the middle. */
const basin: PieceMaker = () => {
  const root = made((bench) => {
    const m = bench('rock');
    const { half, radius, top, water } = RIM;
    const sides = 72;
    const shade = (_t: number, i: number): Tone => STONE[[1, 3, 0, 2, 2, 0, 1, 3][i % 8] as number] as Tone;
    // A step all around, and the rim with a rounded edge.
    m.lathe([0, 0, 0], [0, 1, 0], [[-0.5, radius + half + 1.5], [0.32, radius + half + 1.4], [0.4, radius + half + 1.2], [0.4, radius + half - 0.1]], sides, STONE[1] as Tone);
    m.lathe([0, 0, 0], [0, 1, 0], [[0.38, radius + half - 0.25], [0.55, radius + half + 0.1], [1.0, radius + half - 0.35], [top - 0.34, radius + half - 0.2], [top - 0.16, radius + half + 0.06], [top - 0.02, radius + half - 0.06], [top, radius + half - 0.3]], sides, shade);
    // Upper side of the rim: a flat ring in stones of different colour.
    const n = 44;
    for (let i = 0; i < n; i++) {
      const at = (k: number, r: number): Point => [Math.cos((k / n) * Math.PI * 2) * r, top, Math.sin((k / n) * Math.PI * 2) * r];
      m.quad([at(i + 0.02, radius - half + 0.2), at(i + 0.98, radius - half + 0.2), at(i + 0.98, radius + half - 0.28), at(i + 0.02, radius + half - 0.28)], STONE[(i * 7) % 3] as Tone, 0.94 + ((i * 5) % 4) * 0.04);
    }
    m.lathe([0, 0, 0], [0, 1, 0], [[top, radius - half + 0.24], [top - 0.05, radius - half + 0.02], [top - 0.3, radius - half + 0.1], [water - 0.4, radius - half + 0.24], [0.1, radius - half + 0.3]].map(([y, r]) => [y as number, -(r as number)] as [number, number]).map(([y, r]) => [y, -r] as const), sides, shade);
    // The floor of the basin, with coins for luck.
    m.lathe([0, 0.16, 0], [0, 1, 0], [[0, 0.001], [0.001, radius - half + 0.4]].reverse() as [number, number][], 40, tone('#7fb0a4'));
    for (let i = 0; i < 46; i++) {
      const [a, r] = [i * 2.4, 3 + 9 * Math.sqrt(((i * 7) % 46) / 46)];
      bench('gold').lathe([Math.cos(a) * r, 0.2, Math.sin(a) * r], [0, 1, 0], [[0, 0.16], [0.03, 0.16], [0.031, 0.001]], 8, tone('#e8b84a'));
    }
    // The foot of the bowl.
    m.lathe([0, 0, 0], [0, 1, 0], [[0, 3.4], [0.7, 3.5], [0.9, 2.7], [1.5, 2.2], [2.4, 1.7], [3.4, 1.6], [3.8, 2.1], [4.1, 2.2], [4.3, 1.8]], 28, (_t, i) => STONE[i % 3] as Tone, (_t, a) => 1 + 0.03 * Math.cos(a * 8));
  });
  return root;
};

/** The upper bowl, with a thin film of water. */
const bowl: PieceMaker = (solid) => {
  const r = solid.halfS;
  return made((bench) => {
    const m = bench('rock');
    m.lathe([0, 0, 0], [0, 1, 0], [[-2.2, 1.7], [-1.9, 2.3], [-1.2, r * 0.72], [-0.7, r * 0.93], [-0.36, r + 0.06], [-0.12, r + 0.1], [0, r - 0.06], [0.01, r - 0.5]], 44, (_t, i) => (i < 3 ? mixed.copy(STONE[1] as Tone).lerp(MOSS, 0.35) : (STONE[i % 3] as Tone)), (t, a) => 1 + 0.025 * Math.cos(a * 16) * (t < 0.7 ? 1 : 0));
    m.lathe([0, 0, 0], [0, 1, 0], [[0.01, r - 0.48], [-0.06, r - 0.7], [-0.07, 0.001]], 40, tone('#a8c8bc'));
  });
};
const mixed = new THREE.Color();

/** A scallop shell of stone on a stem. */
const shell: PieceMaker = (solid, k) => {
  const r = solid.halfX * 1.08;
  return made((bench) => {
    const m = bench('rock');
    m.lathe([0, 0, 0], [0, 1, 0], [[-0.78, 0.5], [-0.5, r * 0.62], [-0.2, r * 0.94], [-0.02, r], [0.04, r * 0.95], [0, r * 0.8]], 40, (_t, i) => STONE[i % 3] as Tone, (t, a) => 1 + (0.03 + 0.05 * t) * Math.cos(a * 11));
    bench('cloth').lathe([0, 0, 0], [0, 1, 0], [[0, r * 0.84], [-0.03, r * 0.6], [-0.04, 0.001]], 30, tone('#7cc4c0'));
    m.lathe([0, k.below, 0], [0, 1, 0], [[0, 1], [0.6, 0.8], [1, 0.52], [-k.below - 0.9, 0.44], [-k.below - 0.6, 0.6]], 14, STONE[1] as Tone);
  });
};

/** The water sprite of the fountain: a stone gentleman in a long coat, with a hat on which one can stand, and a shell in each hand. */
const sprite: PieceMaker = (solid) => {
  const tall = solid.top - solid.bottom;
  const r = solid.halfS;
  return made((bench) => {
    const m = bench('rock');
    const c = (i: number): Tone => STONE[i % 4] as Tone;
    m.lathe([0, -tall, 0], [0, 1, 0], [[0, 1.75], [0.3, 1.8], [0.5, 1.4], [1.2, 1.25], [1.4, 1.5], [1.6, 1.45]], 20, (_t, i) => c(i));
    // Coat with tails, buttons and wide sleeves.
    m.lathe([0, -tall + 1.55, 0], [0, 1, 0], [[0, r * 1.08], [0.3, r * 1.12], [1.4, r * 0.96], [2.3, r * 0.84], [3.1, r * 0.92], [3.7, r * 0.78], [4, r * 0.42]], 22, (t, i) => mixed.copy(c(i % 2)).lerp(MOSS, 0.25 * (1 - t)), (t, a) => 1 + 0.05 * (1 - t) * Math.sin(a * 7));
    for (let i = 0; i < 4; i++) m.ball(0, -tall + 2.7 + i * 0.6, r * 0.93 - i * 0.02, 0.11, c(2), 8, 6);
    // Head with bulging eyes, a wide smile and a pipe.
    const y = -tall + 6;
    m.ball(0, y, 0.05, [0.74, 0.7, 0.72], c(0), 18, 12);
    m.ball(0, y - 0.05, 0.76, [0.2, 0.15, 0.2], c(2), 9, 7);
    for (const s of [-1, 1]) {
      m.ball(s * 0.3, y + 0.26, 0.6, 0.19, c(2), 10, 8);
      m.ball(s * 0.32, y + 0.27, 0.75, 0.07, c(3), 7, 5);
      m.tube([[s * 0.04, y - 0.3, 0.72], [s * 0.34, y - 0.26, 0.64], [s * 0.5, y - 0.12, 0.5]], 0.05, 5, c(3));
      // Hair like water weed, down to the collar.
      for (let i = 0; i < 4; i++) m.tube([[s * 0.5, y + 0.4 - i * 0.05, 0.3 - i * 0.24], [s * 0.82, y - 0.1, 0.26 - i * 0.26], [s * 0.9, y - 0.75, 0.2 - i * 0.24]], (t) => 0.13 * (1 - 0.6 * t), 6, mixed.copy(c(1)).lerp(MOSS, 0.4).clone());
    }
    m.tube([[0.28, y - 0.3, 0.7], [0.5, y - 0.5, 1.1], [0.52, y - 0.35, 1.3]], 0.05, 6, c(3));
    m.lathe([0.52, y - 0.42, 1.3], [0, 1, 0], [[0, 0.1], [0.1, 0.17], [0.34, 0.19], [0.35, 0.12]], 9, c(1));
    // The hat ends exactly at the top.
    m.lathe([0, -1.2, 0], [0, 1, 0], [[0, r * 1.12], [0.1, r * 1.2], [0.2, r * 0.86], [0.9, r * 0.84], [1.16, r * 0.96], [1.2, r * 0.9], [1.2, 0.001]], 22, (_t, i) => (i === 2 ? c(3) : c(i)));
    for (const s of [-1, 1]) {
      m.tube([[s * r * 0.8, -tall + 5, 0], [s * 1.35, -tall + 4.5, 0.3], [s * 1.75, -tall + 4.9, 0.7]], (t) => 0.34 - 0.1 * t, 9, c(1));
      m.lathe([s * 1.9, -tall + 4.95, 0.85], [s * 0.3, 1, 0.35], [[0, 0.1], [0.16, 0.5], [0.34, 0.78], [0.36, 0.7], [0.2, 0.3]], 20, c(2), (_t, a) => 1 + 0.07 * Math.cos(a * 9));
    }
  });
};

/** A column with a golden capital. */
const column: PieceMaker = (solid, k) => {
  const r = solid.halfS;
  const tall = -k.below;
  return made((bench) => {
    const m = bench('rock');
    block(m, 0, -tall, 0, r * 3.4, 0.8, r * 3.4, STONE[1] as Tone, 0.14);
    block(m, 0, -tall + 0.8, 0, r * 2.7, 1.8, r * 2.7, STONE[0] as Tone, 0.14);
    block(m, 0, -tall + 2.6, 0, r * 3, 0.4, r * 3, STONE[2] as Tone, 0.12);
    m.lathe([0, -tall + 3, 0], [0, 1, 0], [[0, r * 0.94], [0.3, r * 0.98], [0.5, r * 0.8], [tall - 5, r * 0.7], [tall - 4.7, r * 0.8], [tall - 4.4, r * 0.8]], 26, (_t, i) => STONE[i % 3] as Tone, (t, a) => 1 + (t > 0.1 && t < 0.9 ? 0.035 * Math.cos(a * 12) : 0));
    bench('gold').lathe([0, -1.45, 0], [0, 1, 0], [[0, r * 0.76], [0.3, r * 0.94], [0.6, r * 0.8], [0.9, r * 1.04], [1.1, r * 1.1]], 26, tone('#e0ac48'), (t, a) => 1 + 0.08 * t * Math.cos(a * 8));
    m.lathe([0, -0.36, 0], [0, 1, 0], [[0, r * 1.06], [0.06, r * 1.16], [0.3, r * 1.16], [0.36, r * 1.06], [0.361, 0.001]], 28, STONE[2] as Tone);
    for (let i = 0; i < 9; i++) {
      const a = i * 0.9;
      const y = -tall + 3.6 + i * 0.95;
      bench('gold').ball(Math.cos(a) * r * 0.78, y, Math.sin(a) * r * 0.78, 0.13, tone('#e8b84a'), 7, 5);
    }
  });
};

export const FOUNTAIN_PIECES: Readonly<Record<string, PieceMaker>> = { fountain: basin, bowl, shell, putto: sprite, column };

// ------------------------------------------------------------------------------------------- jets

/** A frog of bronze that sits outside at the rim and spits into the basin. `middle`: way position of the fountain. */
export const frogJet = (middle: number): DangerMaker => (d: Danger): DangerLook => {
  const root = new THREE.Group();
  // The way to the middle, as seen from the jet.
  const [ds, dx] = [middle - d.s, -d.x];
  const n = Math.hypot(ds, dx) || 1;
  const turned = new THREE.Group();
  turned.rotation.y = Math.atan2(dx / n, -ds / n);
  root.add(turned);
  // +Z leads to the middle now; the origin is 1.3 above the rim.
  const down = RIM.top - 3;
  const frog = dress(
    build((bench) => {
      const m = bench('metal');
      const [z, y] = [-2.1, down - 0.1];
      block(bench('rock'), 0, y - 1.7, z, 1.5, 1.5, 1.3, STONE[1] as Tone, 0.12);
      m.ball(0, y + 0.3, z, [0.66, 0.56, 0.74], BRONZE[0] as Tone, 14, 10);
      m.ball(0, y + 0.72, z + 0.4, [0.54, 0.4, 0.46], BRONZE[1] as Tone, 14, 10);
      for (const s of [-1, 1]) {
        m.ball(s * 0.28, y + 1.06, z + 0.42, 0.18, BRONZE[1] as Tone, 9, 7);
        m.ball(s * 0.3, y + 1.08, z + 0.57, 0.08, BRONZE[2] as Tone, 7, 5);
        m.ball(s * 0.62, y + 0.12, z - 0.1, [0.26, 0.3, 0.5], BRONZE[0] as Tone, 9, 7);
        m.tube([[s * 0.42, y + 0.3, z + 0.4], [s * 0.52, y - 0.1, z + 0.62]], 0.12, 7, BRONZE[2] as Tone);
      }
      m.lathe([0, y + 0.72, z + 0.78], [0, 0.35, 1], [[0, 0.18], [0.16, 0.15], [0.17, 0.09]], 10, BRONZE[2] as Tone);
    }),
  );
  turned.add(frog);
  const water = streamMaterial();
  const arc = new THREE.Mesh(jetShape(new THREE.Vector3(0, down + 0.7, -1.2), new THREE.Vector3(0, RIM.water - 3, 4.6), 1.5, 0.34), water);
  const drip = new THREE.Mesh(jetShape(new THREE.Vector3(0, down + 0.7, -1.2), new THREE.Vector3(0, down + 0.02, -0.3), 0.2, 0.09, 6), water.clone());
  const splash = new THREE.Mesh(new THREE.RingGeometry(0.2, 1.6, 22).rotateX(-Math.PI / 2), foamMaterial());
  splash.position.set(0, RIM.water - 3 + 0.05, 4.6);
  for (const mesh of [arc, drip, splash]) {
    mesh.renderOrder = 8;
    mesh.userData.own = true;
    turned.add(mesh);
  }
  let power = 0;
  return {
    root,
    update: (state, _turn, now, dt) => {
      power += ((state === 2 ? 1 : 0) - power) * (1 - Math.exp(-dt * (state === 2 ? 16 : 9)));
      const u = (material: THREE.Material): THREE.IUniform => (material as THREE.ShaderMaterial).uniforms.uPower as THREE.IUniform;
      u(water).value = power;
      arc.visible = splash.visible = power > 0.03;
      arc.scale.set(0.6 + 0.4 * power, 1, 1);
      // Before it spits it gurgles.
      drip.visible = state < 2;
      u(drip.material as THREE.Material).value = state > 0 ? 1 : 0.35 + 0.25 * Math.sin(now * 5);
      frog.scale.y = 1 + (state > 0 && state < 2 ? 0.05 * Math.sin(now * 44) : 0) + 0.06 * power;
      u(splash.material as THREE.Material).value = power;
    },
  };
};

/** Foam where water falls into water. */
function foamMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: { ...shared(), uPower: { value: 1 } },
    transparent: true,
    depthWrite: false,
    vertexShader: /* glsl */ `varying vec2 vP; void main() { vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; uniform float uPower;
      ${GLSL_SHARED}
      void main() {
        float r = length(vP);
        float n = texture2D(uNoise, vP * 0.35 + vec2(uTime * 0.2, -uTime * 0.13)).g;
        float ring = 0.5 + 0.5 * sin(r * 11.0 - uTime * 9.0);
        float a = smoothstep(1.6, 0.4, r) * smoothstep(0.35, 0.75, n * 0.7 + ring * 0.4) * uPower;
        gl_FragColor = vec4((uAmbientTop * 1.3 + uMoonColor * 0.7), a * 0.85);
      }`,
  });
}

/** The water of the fountain: in the basin, and in streams from the shells and the bowl. `at` = its middle on the ground. */
export class FountainWater {
  readonly group = new THREE.Group();
  private readonly water: Water;
  private readonly middle: THREE.Vector3;
  private readonly falls: { x: number; z: number }[] = [];
  private next = 0;

  constructor(at: THREE.Vector3, turn: number, top: number) {
    this.middle = at.clone();
    const disc = new THREE.CircleGeometry(RIM.radius - RIM.half + 0.28, 48).rotateX(-Math.PI / 2).translate(at.x, at.y + RIM.water, at.z);
    this.water = new Water(disc, at.y + RIM.water, { deep: '#2a7f88', shallow: '#74c8c0', foam: '#ffffff', scale: 0.09, waves: 0.42, flow: 0.05 }, 0);
    this.group.add(this.water.mesh);
    const streams: THREE.BufferGeometry[] = [];
    const add = (from: Point, to: Point, high: number, thick: number): void => {
      streams.push(jetShape(new THREE.Vector3(...from), new THREE.Vector3(...to), high, thick));
    };
    // From the bowl into the basin all around, and from the two shells of the sprite into the bowl.
    for (const [x, y] of circle(0, 0, 1, 10)) {
      add([x * 4.95, 6.15, y * 4.95], [x * 6.7, RIM.water, y * 6.7], 0.25, 0.17);
      this.falls.push({ x: x * 6.7, z: y * 6.7 });
    }
    for (const s of [-1, 1]) add([s * 2.1, top - 2.6, 1.2], [s * 3.5, 6.16, 2], 0.3, 0.2);
    const material = streamMaterial();
    const body = new THREE.Group();
    for (const g of streams) {
      const mesh = new THREE.Mesh(g, material);
      mesh.renderOrder = 7;
      mesh.userData.own = true;
      body.add(mesh);
    }
    const foam = foamMaterial();
    for (const { x, z } of this.falls) {
      const ring = new THREE.Mesh(new THREE.CircleGeometry(1.5, 18).rotateX(-Math.PI / 2), foam);
      ring.position.set(x, RIM.water + 0.04, z);
      ring.renderOrder = 6;
      ring.userData.own = true;
      body.add(ring);
    }
    body.position.copy(at);
    body.rotation.y = turn;
    this.group.add(body);
    this.group.updateMatrixWorld(true);
  }

  /** Rings where somebody falls in. */
  splash(x: number, z: number, power: number): void {
    this.water.ripple(x, z, power, G.uTime.value);
  }

  update(dt: number): void {
    this.next -= dt;
    if (this.next > 0) return;
    this.next = 0.35;
    const { x, z } = this.falls[Math.floor(Math.random() * this.falls.length)] as { x: number; z: number };
    this.splash(this.middle.x + x, this.middle.z + z, 0.35);
  }

  dispose(): void {
    this.water.dispose();
  }
}
