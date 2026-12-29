import * as THREE from 'three';

import { emptyFrame } from '../core/path';
import { type Flight, STEP } from '../game/flight';
import type { FlightEvent } from '../game/types';
import type { Flash, Sparks } from './effects';
import { G, GLSL_ATMOSPHERE, GLSL_SHARED, shared } from './globals';

/**
 * Drops that mosquitoes and captains spit at the hero, and those that he sends back. Each is a glowing ball
 * with a tail; all of them are drawn with two calls.
 */

const MAX = 72;

/** Hot colours mean danger, everywhere in the game; what flies for the hero is bright and cool. */
const HOSTILE = ['#ff3a4a', '#ff9a3a', '#ffe0a0'] as const;
const FRIENDLY = ['#7dffd8', '#ffffff', '#bfe8ff'] as const;
/** Captain Kaňka splutters ink: dark drops with a light rim, so that nobody takes them for something friendly. */
const INK = ['#4a52ff', '#8a4cff', '#c9c4ff'] as const;

interface Known {
  /** Where it was last seen. */
  s: number;
  x: number;
  y: number;
  mine: boolean;
  ink: boolean;
  seen: number;
}

const VARY = /* glsl */ `varying vec2 vP; varying float vMine, vSeed, vInk; varying vec3 vW;`;
/** Ink is told by a seed above 1; sent back it shines like every other drop. */
const KIND = /* glsl */ `vMine = step(aPlace.w, 0.0); vInk = step(1.0, aTail.w) * (1.0 - vMine); vSeed = fract(aTail.w); vW = aPlace.xyz;`;
const TONES = /* glsl */ `
// Not too bright, or else the red turns into pink and orange.
vec3 rimTone() { return mix(vec3(0.62, 0.015, 0.045), vec3(0.12, 0.8, 0.6), vMine); }
vec3 coreTone() { return mix(vec3(1.0, 0.24, 0.03), vec3(0.7, 1.15, 1.05), vMine); }
`;

export class Drops {
  readonly group = new THREE.Group();
  private readonly place = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly tail = new THREE.InstancedBufferAttribute(new Float32Array(MAX * 4), 4);
  private readonly balls = new THREE.InstancedBufferGeometry();
  private readonly tails = new THREE.InstancedBufferGeometry();
  private readonly known = new Map<number, Known>();
  private readonly parried = new Set<number>();
  private readonly ink = new Set<number>();
  private readonly frame = emptyFrame();
  private readonly p = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private turn = 0;

  constructor(
    private readonly flight: Flight,
    private readonly sparks: Sparks,
    private readonly flash: Flash,
  ) {
    const quad = new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3);
    for (const g of [this.balls, this.tails]) {
      g.setAttribute('position', quad);
      g.setIndex([0, 1, 2, 0, 2, 3]);
      g.setAttribute('aPlace', this.place);
      g.setAttribute('aTail', this.tail);
      g.instanceCount = 0;
    }
    this.place.setUsage(THREE.DynamicDrawUsage);
    this.tail.setUsage(THREE.DynamicDrawUsage);
    const blend = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;
    const ball = new THREE.Mesh(
      this.balls,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        ...blend,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace, aTail; ${VARY}
          void main() {
            vP = position.xy * 2.6; ${KIND}
            vec4 m = viewMatrix * vec4(aPlace.xyz, 1.0);
            m.xy += position.xy * 2.6 * max(abs(aPlace.w), -m.z * 0.007);
            gl_Position = projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          ${VARY}
          ${GLSL_SHARED}
          ${GLSL_ATMOSPHERE}
          ${TONES}
          void main() {
            float a = atan(vP.y, vP.x);
            // It quivers like a real drop.
            float r = length(vP) * (1.0 + 0.05 * sin(a * 2.0 + uTime * 21.0 + vSeed * 9.0) + 0.03 * sin(a * 3.0 - uTime * 17.0));
            float d = distance(vW, cameraPosition), near = smoothstep(0.8, 4.5, d);
            float halo = pow(max(1.0 - r / 2.6, 0.0), 2.2) * (0.75 + 0.25 * sin(uTime * 13.0 + vSeed * 20.0));
            vec3 c = mix(rimTone() * 1.5, vec3(0.3, 0.2, 0.95), vInk) * halo;
            float cover = smoothstep(1.02, 0.94, r);
            if (r < 1.02) {
              vec3 n = vec3(vP, sqrt(max(1.0 - r * r, 0.0)));
              vec3 body = mix(coreTone(), rimTone() * 0.8, smoothstep(0.1, 0.8, r));
              body *= 0.72 + 0.45 * n.y;
              body += vec3(1.1, 0.95, 0.85) * smoothstep(0.32, 0.1, length(vP - vec2(-0.34, 0.4)));
              // A thin bright edge sets it off against everything behind it.
              body += mix(vec3(1.0, 0.42, 0.2), vec3(0.6, 1.0, 0.95), vMine) * smoothstep(0.78, 0.95, r) * 0.8;
              // Ink: nearly black in the middle, violet where light comes through, a window mirrored in it.
              vec3 ink = mix(vec3(0.012, 0.014, 0.13), vec3(0.11, 0.05, 0.62), smoothstep(-0.2, 0.9, r - n.y * 0.7));
              ink += vec3(0.95, 0.98, 1.25) * smoothstep(0.3, 0.12, length((vP - vec2(-0.36, 0.42)) * vec2(1.0, 1.35)));
              ink += vec3(0.35, 0.36, 0.9) * smoothstep(0.24, 0.05, length((vP - vec2(0.4, -0.44)) * vec2(0.8, 1.4)));
              ink += vec3(0.72, 0.74, 1.35) * smoothstep(0.76, 0.93, r);
              c = mix(c, mix(body, ink, vInk), cover);
            }
            gl_FragColor = vec4(c, cover * 0.95) * near;
          }`,
      }),
    );
    const streak = new THREE.Mesh(
      this.tails,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        ...blend,
        side: THREE.DoubleSide,
        vertexShader: /* glsl */ `
          attribute vec4 aPlace, aTail; ${VARY}
          void main() {
            vP = vec2(position.x, position.y * 0.5 + 0.5); ${KIND}
            vec3 side = normalize(cross(aTail.xyz, cameraPosition - aPlace.xyz) + 1e-4);
            vec3 w = aPlace.xyz + aTail.xyz * vP.y + side * position.x * abs(aPlace.w) * (0.95 - 0.7 * vP.y);
            gl_Position = projectionMatrix * (viewMatrix * vec4(w, 1.0));
          }`,
        fragmentShader: /* glsl */ `
          ${VARY}
          uniform float uTime;
          ${TONES}
          void main() {
            float across = 1.0 - vP.x * vP.x;
            float wave = 0.75 + 0.25 * sin(vP.y * 18.0 + uTime * 26.0 + vSeed * 9.0);
            float light = max(across, 0.0) * pow(max(1.0 - vP.y, 0.0), 1.6) * wave;
            // Ink leaves a dark tail with light edges.
            vec3 ink = mix(vec3(0.03, 0.025, 0.3), vec3(0.62, 0.6, 1.25), smoothstep(0.45, 0.85, abs(vP.x))) * light;
            gl_FragColor = mix(vec4(mix(coreTone(), rimTone(), vP.y) * light * 0.8, 0.0), vec4(ink, light * 0.85), vInk);
          }`,
      }),
    );
    ball.frustumCulled = streak.frustumCulled = false;
    ball.renderOrder = 42;
    streak.renderOrder = 41;
    this.group.add(streak, ball);
  }

  handle(event: FlightEvent): void {
    if (event.type === 'shot') {
      // Ordinary shooters may be around, too: his drops start where he is.
      const { duel, s } = this.flight;
      const { foe } = duel;
      const shot = foe?.who === 'kanka' && duel.shots.find((one) => one.id === event.id);
      if (foe && shot && Math.abs(shot.s - s - foe.ahead) < 2 && Math.hypot(shot.x - foe.x, shot.y - foe.y) < 2) this.ink.add(event.id);
    } else if (event.type === 'parry') {
      this.parried.add(event.id);
      const known = this.known.get(event.id);
      const { flight } = this;
      flight.path.point(flight.s + 1.2, known ? (known.x + flight.x) / 2 : flight.x, known ? (known.y + flight.y) / 2 : flight.y, this.p);
      // Clang!
      this.flash.fire(this.p, '#8a7a50', 3.4, 0.3);
      this.sparks.burst({ position: this.p, count: 22, colors: ['#ffffff', '#ffe08a', '#ffb04a'], velocity: this.ahead(flight.speed), spread: 13, size: 0.7, life: 0.4, shape: 6, power: 1.3 }, G.uTime.value);
      this.sparks.burst({ position: this.p, count: 8, colors: event.back ? FRIENDLY : ['#ffe08a', '#ffffff'], velocity: this.ahead(flight.speed), spread: 8, size: 0.42, life: 0.6, shape: 1 }, G.uTime.value);
    }
  }

  private ahead(speed: number): THREE.Vector3 {
    const f = this.flight.path.frame(this.flight.s, this.frame);
    return this.v.set(f.tx, f.ty, f.tz).multiplyScalar(speed);
  }

  update(alpha: number): void {
    const { flight, known, frame } = this;
    const { path } = flight;
    const { shots } = flight.duel;
    const now = G.uTime.value;
    const late = alpha * STEP;
    this.turn++;
    let n = 0;
    for (const shot of shots) {
      const s = shot.s + shot.vs * late;
      const x = shot.x + shot.vx * late;
      const y = shot.y + shot.vy * late;
      const before = known.get(shot.id);
      const ink = this.ink.has(shot.id);
      if (before) Object.assign(before, { s, x, y, mine: shot.mine, seen: this.turn });
      else {
        known.set(shot.id, { s, x, y, mine: shot.mine, ink, seen: this.turn });
        // Spat out with a little splash.
        path.point(s, x, y, this.p);
        this.sparks.burst({ position: this.p, count: 6, colors: ink ? INK : HOSTILE, spread: 5, size: 0.4, life: 0.35 }, now);
      }
      if (n >= MAX) continue;
      const f = path.frame(s, frame);
      const [px, py, pz] = [f.px + f.rx * x + f.ux * y, f.py + f.ry * x + f.uy * y, f.pz + f.rz * x + f.uz * y];
      // The tail points away from where it flies, seen from the hero, who flies himself.
      const along = -(shot.vs - flight.speed * 0.35) * 0.075;
      const [ax, ay] = [-shot.vx * 0.075, -shot.vy * 0.075];
      const grow = Math.min(1, 0.35 + shot.age * 6);
      this.place.setXYZW(n, px, py, pz, (shot.mine ? -1.15 : 1) * shot.radius * grow);
      this.tail.setXYZW(n, f.tx * along + f.rx * ax + f.ux * ay, f.ty * along + f.ry * ax + f.uy * ay, f.tz * along + f.rz * ax + f.uz * ay, ((shot.id * 0.618) % 1) + (ink ? 1 : 0));
      if (shot.mine && Math.random() < 0.7) {
        this.p.set(px, py, pz);
        this.sparks.burst({ position: this.p, count: 1, colors: FRIENDLY, spread: 1.6, size: 0.4, life: 0.5, shape: 1 }, now);
      }
      n++;
    }
    for (const [id, last] of known) {
      if (last.seen === this.turn) continue;
      known.delete(id);
      const parried = this.parried.delete(id);
      this.ink.delete(id);
      const close = Math.abs(last.s - flight.s) < 3.5 && Math.hypot(last.x - flight.x, last.y - flight.y) < 3;
      if (parried && !last.mine) continue;
      if (last.mine || close) {
        path.point(last.mine ? last.s : flight.s + 0.6, last.x, last.y, this.p);
        const colors = last.mine ? FRIENDLY : last.ink ? INK : HOSTILE;
        this.sparks.burst({ position: this.p, count: 26, colors, velocity: this.ahead(flight.speed * 0.8), spread: 9, size: 0.34, life: 0.6, gravity: 12 }, now);
        this.sparks.burst({ position: this.p, count: 7, colors, velocity: this.ahead(flight.speed * 0.8), spread: 5, size: 0.8, life: 0.45, shape: 3, power: 1.1 }, now);
      }
    }
    this.balls.instanceCount = this.tails.instanceCount = n;
    this.group.visible = n > 0;
    if (n > 0) this.place.needsUpdate = this.tail.needsUpdate = true;
  }

  dispose(): void {
    for (const mesh of this.group.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]) {
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
  }
}
