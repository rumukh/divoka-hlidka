import * as THREE from 'three';

import { emptyFrame, type Frame } from '../core/path';
import type { Flight } from '../game/flight';
import { axisAt, girth, jetAt, placeAt, type Spot } from '../game/obstacles';
import type { Entity } from '../game/types';
import { G, shared } from './globals';
import type { Sky } from './sky';
import type { Lamp, Lamps } from './surface';

/**
 * Flights in the dark. The moon hides and the landscape goes black; lamps and everything that glows by
 * itself stay. Near the hero there is a hint of light, obstacles close by have a faint outline, and after an
 * echo everything is seen for about two seconds: the wave runs out and comes back to him.
 */

/** How much of the light of the moon, of the sky and of the haze is left. */
const LEFT = { moon: 0.04, ambient: 0.1, haze: 0.05, sky: 0.12 };
const GLIMMER = new THREE.Color('#2f9fb8');
const glimmer = new THREE.Color();
/** The echo turns round after so many seconds, comes back at this speed, and is over after so many. */
const TURN = 1.05;
const RETURN = 30;
const OVER = 2.4;
/** From here on obstacles have an outline. */
const NEAR = 44;
const LINES = 260;

export class Dark {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(LINES * 4), 4);
  private readonly to = new THREE.InstancedBufferAttribute(new Float32Array(LINES * 3), 3);
  private readonly colors: { now: THREE.Color; kept: THREE.Color; left: number }[];
  private readonly numbers: { now: THREE.IUniform<number>; kept: number; left: number }[];
  private readonly lamp: Lamp;
  private readonly frame: Frame = emptyFrame();
  private readonly spot: Spot = { x: 0, y: 0 };
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();
  private count = 0;
  private echo = 9;
  private lowered = false;

  constructor(
    sky: Sky,
    background: THREE.Color,
    lamps: Lamps,
  ) {
    const u = sky.mesh.material.uniforms as Record<string, THREE.IUniform>;
    const color = (now: THREE.Color, left: number): { now: THREE.Color; kept: THREE.Color; left: number } => ({ now, kept: now.clone(), left });
    this.colors = [
      color(G.uMoonColor.value, LEFT.moon), color(G.uAmbientTop.value, LEFT.ambient), color(G.uAmbientBottom.value, LEFT.ambient),
      color(G.uHazeLow.value, LEFT.haze), color(G.uHazeHigh.value, LEFT.haze), color(G.uHazeMoon.value, LEFT.haze), color(background, LEFT.haze),
      ...['uZenith', 'uMiddle', 'uHorizon', 'uMilky'].map((name) => color((u[name] as THREE.IUniform<THREE.Color>).value, LEFT.sky)),
    ];
    this.numbers = ([['uMoonSize', 0.02], ['uMoonGlow', 0.02], ['uAurora', 0.1], ['uClouds', 0.3]] as const).map(([name, left]) => ({ now: u[name] as THREE.IUniform<number>, kept: 0, left }));
    this.lamp = lamps.add({ position: new THREE.Vector3(), color: new THREE.Color('#5f86d0').multiplyScalar(0.42), radius: 34 });
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.from.setUsage(THREE.DynamicDrawUsage);
    this.to.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('aFrom', this.from);
    g.setAttribute('aTo', this.to);
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: shared(),
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        vertexShader: /* glsl */ `
          attribute vec4 aFrom; attribute vec3 aTo; varying float vX, vA;
          void main() {
            vec4 a = viewMatrix * vec4(aFrom.xyz, 1.0), b = viewMatrix * vec4(aTo, 1.0);
            vec2 d = normalize(b.xy / -b.z - a.xy / -a.z + vec2(1e-6, 0.0));
            vec4 m = mix(a, b, position.x);
            m.xy += vec2(-d.y, d.x) * position.y * max(0.13, -m.z * 0.006);
            vX = position.y; vA = aFrom.w * smoothstep(1.0, 5.0, -m.z);
            gl_Position = min(-a.z, -b.z) < 0.2 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * m;
          }`,
        fragmentShader: /* glsl */ `
          varying float vX, vA; uniform float uTime;
          void main() { float x = abs(vX); gl_FragColor = vec4(vec3(0.42, 0.85, 1.0) * (smoothstep(0.32, 0.0, x) * 0.55 + pow(max(1.0 - x, 0.0), 2.0) * 0.3) * vA, 1.0); }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 37;
  }

  /** The hero calls. */
  call(): void {
    this.echo = 0;
  }

  /** Before the scenery changes the light: everything as it left it. */
  lift(): void {
    if (!this.lowered) return;
    this.lowered = false;
    for (const c of this.colors) c.now.copy(c.kept);
    for (const n of this.numbers) n.now.value = n.kept;
  }

  /** `calm`: 1 while a task is open; then it gets a little brighter. */
  lower(dt: number, flight: Flight, hero: THREE.Vector3, calm: number): void {
    this.lift();
    this.lowered = true;
    this.echo += dt;
    // The hidden passages keep more of their light.
    const dark = (1 - 0.3 * calm) * (flight.way > 0 ? 0.55 : 1);
    for (const c of this.colors) {
      c.kept.copy(c.now);
      c.now.multiplyScalar(1 - (1 - c.left) * dark);
    }
    for (const n of this.numbers) {
      n.kept = n.now.value;
      n.now.value *= 1 - (1 - n.left) * dark;
    }
    const memory = this.memory;
    G.uAmbientTop.value.add(glimmer.copy(GLIMMER).multiplyScalar(0.42 * memory));
    G.uAmbientBottom.value.add(glimmer.copy(GLIMMER).multiplyScalar(0.16 * memory));
    if (memory > 0 && calm < 0.5 && this.echo > TURN) {
      // On its way back the wave runs towards the hero.
      G.uEcho.value.set(hero.x, hero.y, hero.z, Math.max(3, 42 - (this.echo - TURN) * RETURN));
      G.uEchoPower.value = 0.75 * memory;
    }
    const f = flight.path.frame(flight.s + 11, this.frame);
    this.lamp.position.set(f.px + f.ux * 2, f.py + f.uy * 2, f.pz + f.uz * 2);
    this.outlines(flight, memory);
  }

  /** 1 right after an echo, 0 when its picture has faded. */
  private get memory(): number {
    return this.echo < TURN ? 1 : Math.max(0, 1 - (this.echo - TURN) / (OVER - TURN)) ** 0.7;
  }

  // -------------------------------------------------------------------------- outlines

  private line(s: number, x0: number, y0: number, x1: number, y1: number, power: number, flight: Flight): void {
    if (this.count >= LINES) return;
    flight.path.point(s, x0, y0, this.p);
    flight.path.point(s, x1, y1, this.q);
    this.from.setXYZW(this.count, this.p.x, this.p.y, this.p.z, power);
    this.to.setXYZ(this.count++, this.q.x, this.q.y, this.q.z);
  }

  private circle(s: number, x: number, y: number, r: number, power: number, flight: Flight): void {
    const n = 14;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      this.line(s, x + Math.cos(a) * r, y + Math.sin(a) * r, x + Math.cos(b) * r, y + Math.sin(b) * r, power, flight);
    }
  }

  private outlines(flight: Flight, memory: number): void {
    this.count = 0;
    const { entities } = flight;
    const now = flight.now;
    const reach = NEAR + 30 * memory;
    if (!flight.challenge)
      for (let i = flight.first; i < entities.length; i++) {
        const e = entities[i] as Entity;
        const ahead = e.s - flight.s;
        if (ahead > reach + 4) break;
        if (!e.alive || ahead < 0) continue;
        const power = THREE.MathUtils.smoothstep(reach - ahead, 0, 18) * (0.34 + 0.4 * memory);
        const f = flight.path.frame(e.s, this.frame);
        const p = placeAt(e, now, this.spot);
        // A little in front of the thing, so that the line is not inside it.
        const s = e.s - Math.min(e.radius, 1.6) * 0.8;
        switch (e.kind) {
          case 'post':
          case 'fall': {
            const down = e.kind === 'fall' ? (e.fallen > 0 ? (1 - e.fallen * e.fallen) * 42 : 99) : p.y;
            if (down > 60) break;
            const low = Math.max(-f.height - 1, e.low + down);
            const high = Math.min(f.height + 1, e.high + down);
            if (high <= low) break;
            const steps = 5;
            for (let k = 0; k < steps; k++) {
              const [a, b] = [low + ((high - low) * k) / steps, low + ((high - low) * (k + 1)) / steps];
              const [xa, xb] = [axisAt(e, p.x, a - down, now), axisAt(e, p.x, b - down, now)];
              const [ra, rb] = [girth(e, a - down), girth(e, b - down)];
              for (const side of [-1, 1]) this.line(s, xa + side * ra, a, xb + side * rb, b, power, flight);
            }
            for (const end of [e.high < 50 ? high : null, e.low > -50 ? low : null]) {
              if (end === null) continue;
              const [x, r] = [axisAt(e, p.x, end - down, now), girth(e, end - down)];
              this.line(s, x - r, end, x + r, end, power, flight);
            }
            break;
          }
          case 'beam': {
            const [x0, x1] = [Math.max(-f.width - 1, e.low), Math.min(f.width + 1, e.high)];
            for (const side of [-1, 1]) this.line(s, x0, p.y + side * e.radius, x1, p.y + side * e.radius, power, flight);
            break;
          }
          case 'ball':
            this.circle(s, p.x, p.y, e.radius, power, flight);
            break;
          case 'hoop':
            this.circle(s, p.x, p.y, e.long + e.radius, power, flight);
            break;
          case 'jet':
            if (jetAt(e, now) === 0 && !e.flat) this.line(s, e.x - e.radius, -f.height, e.x + e.radius, -f.height, power * 0.7, flight);
            break;
          default:
            break;
        }
      }
    this.mesh.geometry.instanceCount = this.count;
    this.mesh.visible = this.count > 0;
    this.from.needsUpdate = this.to.needsUpdate = true;
  }

  dispose(): void {
    this.lift();
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
