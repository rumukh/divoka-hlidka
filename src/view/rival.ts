import * as THREE from 'three';

import type { FlightPath } from '../core/path';
import { type Flight, STEP } from '../game/flight';
import { DEFAULT_LOOK, type HeroLook, WINGS } from '../game/looks';
import type { FlightEvent, HeroId } from '../game/types';
import type { Assets } from './assets';
import { Ribbon, type Sparks } from './effects';
import { G, shared } from './globals';
import { Hero, type HeroPose, IDLE_POSE } from './hero';
import { place } from './place';

/**
 * Another bat of the patrol in a race. He waits at the start, flies as alive as the hero himself, looks
 * back over his shoulder when he is in front, and leaves when it is over. A gate of light with a
 * chequered ribbon marks the start and the finish.
 */

const { clamp, damp, lerp, smoothstep } = THREE.MathUtils;

/** Seen from so far away he waits at the start. */
const SEEN = 230;
const LAMPIONS = ['#ff6a8a', '#ffd34a', '#6dffb0', '#6ab8ff', '#c98bff'];

interface Race {
  who: HeroId;
  from: number;
  to: number;
}

/** The races of a level, as the engine will fly them. */
function racesOf(flight: Flight): Race[] {
  const { sections } = flight.level;
  const { starts, length } = (flight.ways[0] as (typeof flight.ways)[number]).path;
  return sections.flatMap(({ race }, i) => (race ? [{ who: race.who, from: starts[i] as number, to: starts[i + race.sections] ?? length - 40 }] : []));
}

/** Both gates of all races in the level, with one geometry for each part. */
class Gates {
  readonly group = new THREE.Group();
  private readonly power = { value: 1 };
  private readonly made: { dispose(): void }[] = [];

  constructor(path: FlightPath, races: readonly Race[]) {
    // Half circle on two posts of light, as a line of points and the way outwards at each of them.
    const line: { x: number; y: number; ox: number; oy: number; long: number }[] = [];
    let long = 0;
    const add = (x: number, y: number, ox: number, oy: number): void => {
      const last = line.at(-1);
      if (last) long += Math.hypot(x - last.x, y - last.y);
      line.push({ x, y, ox, oy, long });
    };
    for (let i = 0; i < 8; i++) add(-1, -1.35 + (i / 8) * 1.35, -1, 0);
    for (let i = 0; i <= 40; i++) {
      const a = Math.PI * (1 - i / 40);
      add(Math.cos(a), Math.sin(a), Math.cos(a), Math.sin(a));
    }
    for (let i = 1; i <= 8; i++) add(1, (-i / 8) * 1.35, 1, 0);
    const strip = (from: number, to: number, inner: number, outer: number): THREE.BufferGeometry => {
      const position: number[] = [];
      const uv: number[] = [];
      const index: number[] = [];
      line.slice(from, to).forEach((p, i) => {
        position.push(p.x + p.ox * inner, p.y + p.oy * inner, 0, p.x + p.ox * outer, p.y + p.oy * outer, 0);
        uv.push(p.long, 0, p.long, 1);
        if (i > 0) index.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(index);
      return g;
    };
    const glow = strip(0, line.length, -0.16, 0.16);
    const ribbon = strip(11, line.length - 11, -0.2, -0.02);
    const light = new THREE.ShaderMaterial({
      uniforms: { ...shared(), uPower: this.power },
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      vertexShader: /* glsl */ `varying vec2 vT; void main() { vT = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: /* glsl */ `
        varying vec2 vT; uniform float uTime, uPower;
        void main() {
          float across = abs(vT.y - 0.5) * 2.0;
          float core = smoothstep(0.26, 0.1, across), halo = pow(max(1.0 - across, 0.0), 2.4);
          float run = 0.6 + 0.4 * sin(vT.x * 9.0 - uTime * 5.0);
          float ends = smoothstep(0.0, 0.7, vT.x) * smoothstep(5.84, 5.1, vT.x);
          gl_FragColor = vec4((vec3(1.0, 0.95, 0.8) * core * 1.5 + vec3(1.0, 0.68, 0.28) * halo * 0.8 * run) * ends * uPower, 1.0);
        }`,
    });
    const cloth = new THREE.ShaderMaterial({
      uniforms: { ...shared(), uPower: this.power },
      side: THREE.DoubleSide,
      vertexShader: /* glsl */ `
        varying vec2 vT; varying float vWave; uniform float uTime;
        void main() {
          vT = uv;
          float loose = 1.0 - uv.y;
          vWave = sin(uv.x * 11.0 - uTime * 4.2) * loose;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position + vec3(0.0, 0.0, vWave * 0.06), 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vT; varying float vWave; uniform float uPower;
        void main() {
          vec2 g = vec2(vT.x * 17.0, vT.y * 3.0);
          vec2 f = abs(fract(g) - 0.5), w = fwidth(g);
          float on = mod(floor(g.x) + floor(g.y), 2.0);
          vec3 c = mix(vec3(0.05, 0.04, 0.13), vec3(1.0, 0.97, 0.88), on);
          c = mix(c, vec3(0.5), smoothstep(0.6, 1.6, max(w.x, w.y)));
          float hem = step(0.94, vT.y) + step(vT.y, 0.06);
          c = mix(c, vec3(1.0, 0.72, 0.2), min(1.0, hem));
          gl_FragColor = vec4(c * (0.72 + 0.22 * vWave + 0.35 * (uPower - 1.0)), 1.0);
        }`,
    });
    const count = 9;
    const bulbs = new THREE.InstancedBufferGeometry();
    const ball = new THREE.SphereGeometry(1, 16, 12);
    bulbs.index = ball.index;
    for (const name of ['position', 'normal']) bulbs.setAttribute(name, ball.getAttribute(name));
    const spot = new Float32Array(count * 3);
    const tone = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const a = Math.PI * (0.86 - (0.72 * i) / (count - 1));
      spot.set([Math.cos(a) * 0.79, Math.sin(a) * 0.79 - 0.06, i * 1.7], i * 3);
      new THREE.Color(LAMPIONS[i % LAMPIONS.length]).toArray(tone, i * 3);
    }
    bulbs.setAttribute('aSpot', new THREE.InstancedBufferAttribute(spot, 3));
    bulbs.setAttribute('aTone', new THREE.InstancedBufferAttribute(tone, 3));
    bulbs.instanceCount = count;
    const paper = new THREE.ShaderMaterial({
      uniforms: { ...shared(), uPower: this.power, uHalf: { value: new THREE.Vector2(1, 1) } },
      vertexShader: /* glsl */ `
        attribute vec3 aSpot, aTone; varying vec3 vC, vN; varying float vY; uniform float uTime; uniform vec2 uHalf;
        void main() {
          float swing = sin(uTime * 1.9 + aSpot.z) * 0.12;
          vec3 p = position * vec3(0.62, 0.74, 0.62);
          p.y -= 0.9;
          p.xy = mat2(cos(swing), sin(swing), -sin(swing), cos(swing)) * p.xy;
          vC = aTone; vN = normalMatrix * normal; vY = position.y;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(aSpot.xy + p.xy / uHalf, p.z, 1.0);
        }`,
      fragmentShader: /* glsl */ `
        varying vec3 vC, vN; varying float vY; uniform float uPower;
        void main() {
          float f = max(normalize(vN).z, 0.0);
          float ribs = 0.86 + 0.14 * sin(vY * 22.0);
          vec3 c = mix(vC * 0.75, mix(vC, vec3(1.0, 0.95, 0.8), 0.55) * 1.5, pow(f, 2.0)) * ribs;
          c = mix(c, vec3(0.55, 0.34, 0.12), smoothstep(0.86, 0.9, abs(vY)));
          gl_FragColor = vec4(c * uPower, 1.0);
        }`,
    });
    this.made.push(glow, ribbon, bulbs, ball, light, cloth, paper);
    for (const race of races) {
      for (const s of [race.from + 2, race.to]) {
        const { width, height } = path.frame(s);
        const gate = new THREE.Group();
        const meshes = [new THREE.Mesh(glow, light), new THREE.Mesh(ribbon, cloth), new THREE.Mesh(bulbs, paper)];
        (meshes[0] as THREE.Mesh).renderOrder = 26;
        for (const mesh of meshes) {
          mesh.frustumCulled = false;
          mesh.scale.set(width + 2.2, height + 3.4, 1);
          gate.add(mesh);
        }
        (paper.uniforms.uHalf as THREE.IUniform<THREE.Vector2>).value.set(width + 2.2, height + 3.4);
        place(gate, path, s, 0, 0);
        gate.userData.s = s;
        gate.visible = false;
        this.group.add(gate);
      }
    }
  }

  /** Somebody flies through. */
  flash(): void {
    this.power.value = 2.4;
  }

  update(dt: number, s: number): void {
    this.power.value = damp(this.power.value, 1, 2.2, dt);
    for (const gate of this.group.children) {
      const ahead = (gate.userData.s as number) - s;
      gate.visible = ahead < 260 && ahead > -14;
    }
  }

  dispose(): void {
    for (const thing of this.made) thing.dispose();
  }
}

export class RivalBat {
  readonly group = new THREE.Group();
  private readonly races: readonly Race[];
  private readonly gates: Gates | null;
  private hero: Hero | null = null;
  private who: HeroId | null = null;
  private tips: Ribbon[] = [];
  private readonly pose: HeroPose = { ...IDLE_POSE, gaze: new THREE.Vector3(0, 0, 1) };
  /** 0 = looks at the player, 1 = flies away from him. */
  private forth = 0;
  private dash = 0;
  private look = 0;
  private clock = 0;
  private ahead = 0;
  private started = false;
  private readonly p = new THREE.Vector3();
  private readonly q = new THREE.Vector3();

  constructor(
    private readonly assets: Assets,
    private readonly sparks: Sparks,
    flight: Flight,
    private readonly shells = 14,
    /** What the player's own bat wears, should it be the rival. */
    private readonly own: HeroLook = DEFAULT_LOOK,
  ) {
    this.races = racesOf(flight);
    const [first] = this.races;
    this.gates = first ? new Gates((flight.ways[0] as (typeof flight.ways)[number]).path, this.races) : null;
    if (this.gates) this.group.add(this.gates.group);
    // Built before the flight starts, so that nothing stumbles when he appears.
    if (first) this.invite(first.who);
  }

  private invite(who: HeroId): void {
    if (this.who === who && this.hero) return;
    this.dismiss();
    this.who = who;
    const look = who === 'usak' ? this.own : { fur: who, wings: who, hat: null, neck: null, trail: 'dust' };
    this.hero = new Hero(this.assets.scene('hero'), { bat: who, look, shells: this.shells, density: 40 });
    this.hero.root.visible = false;
    this.tips = [0, 1].map(() => new Ribbon(16, 0.09, WINGS[look.wings]?.glow ?? '#ffffff'));
    for (const tip of this.tips) tip.power = 0;
    this.group.add(this.hero.root, ...this.tips.map((tip) => tip.mesh));
  }

  /** Frees everything that was made for him. */
  private dismiss(): void {
    this.hero?.dispose();
    this.hero = null;
    for (const { mesh } of this.tips) {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.tips = [];
    this.who = null;
  }

  handle(event: FlightEvent, flight: Flight): void {
    if (event.type !== 'race') return;
    this.gates?.flash();
    const { sparks } = this;
    const now = G.uTime.value;
    flight.path.point(flight.s + (event.phase === 'start' ? 6 : 14), 0, 2, this.p);
    if (event.phase === 'start') {
      this.dash = 1;
      sparks.burst({ position: this.p, count: 50, colors: ['#ffffff', '#ffd36b'], spread: 20, size: 0.4, life: 0.9, radius: 6, power: 1.2 }, now);
    } else {
      // Confetti for the winner, whoever it is.
      for (const shape of [1, 2]) sparks.burst({ position: this.p, count: 60, colors: LAMPIONS, spread: 22, size: 0.6, life: 1.7, radius: 7, gravity: 5, shape, power: 1.3 }, now);
    }
  }

  /** The race that begins soon, while its rival is waiting. */
  private next(flight: Flight): Race | null {
    if (flight.way > 0 || flight.rival) return null;
    return this.races.find((r) => r.from > flight.s - 1 && r.from < flight.s + SEEN) ?? null;
  }

  update(dt: number, flight: Flight, alpha = 0): void {
    if (this.races.length === 0) return;
    this.gates?.update(dt, flight.way === 0 ? flight.s : -1e6);
    const { rival } = flight;
    const next = this.next(flight);
    const who = rival?.who ?? next?.who;
    if (who) this.invite(who);
    const { hero, pose } = this;
    if (!hero) return;
    if (!rival && !next) {
      if (!hero.root.visible) return;
      // The race is over: he is not needed any more.
      hero.root.visible = false;
      for (const tip of this.tips) tip.power = 0;
      if (!this.races.some((r) => r.from > flight.s)) this.dismiss();
      return;
    }
    const near = !hero.root.visible;
    hero.root.visible = true;
    const t = G.uTime.value;
    const racing = rival !== null;
    this.clock += dt;
    this.dash = Math.max(0, this.dash - dt / 0.5);
    this.forth = near ? (racing ? 1 : 0) : damp(this.forth, racing ? 1 : 0, 5, dt);

    let s = (next?.from ?? 0) + 3;
    let x = -4 + 0.4 * Math.sin(t * 0.9);
    let y = 1 + 0.35 * Math.sin(t * 1.7);
    let opening = 0;
    if (rival) {
      s = rival.s + rival.speed * STEP * alpha;
      x = rival.x + rival.vx * STEP * alpha;
      y = rival.y + rival.vy * STEP * alpha;
      const ahead = rival.s - flight.s;
      // Beside the camera he would fill the picture: there he keeps to the side, and lower.
      const close = smoothstep(ahead, -17, -9) * (1 - smoothstep(ahead, -5, 0.5));
      const away = Math.sign(x - flight.x * 0.74 || 1);
      x += away * close * Math.max(0, 6.5 - Math.abs(x - flight.x * 0.74));
      y -= close * 1.6;
      // Whoever passes the hero does it with a roll.
      if (this.started && this.ahead < -1 && ahead >= -1 && rival.state === 'race') this.dash = 1;
      // The opening shot looks back at the hero: there he flies beside him and higher, neither in front of the camera
      // nor hidden by the hero or Jiskra.
      opening = smoothstep(3.4 - flight.time, 0, 2.6);
      s = lerp(s, Math.min(s, flight.s - 1.5), opening);
      x = lerp(x, flight.x - 5.4, opening);
      y = lerp(y, flight.y + 1.3, opening);
      this.ahead = ahead;
      this.started = true;
      // Now and then he looks back for a moment.
      const wants = ahead > 3 && ahead < 50 && this.clock % 3.4 < 1.25 && rival.state !== 'won' ? 1 : 0;
      this.look = damp(this.look, wants, wants ? 7 : 5, dt);
      pose.speed = clamp(rival.speed / 23, 0.4, 1.8);
      pose.steerX = clamp(rival.vx / 11, -1, 1);
      pose.steerY = clamp(rival.vy / 9, -1, 1);
      pose.joy = rival.state === 'lost' ? 0.7 + 0.3 * Math.sin(t * 6) : 0.5 * this.look;
      pose.turbo = rival.state === 'race' ? 0 : 0.35;
    } else {
      this.started = false;
      this.look = 0;
      pose.speed = 0;
      pose.steerX = 0.15 * Math.sin(t * 0.8);
      pose.steerY = 0.1;
      // He waves the player on.
      pose.joy = 0.35 + 0.35 * Math.sin(t * 2.3);
      pose.turbo = 0;
    }
    // No roll in the opening shot: it would hide his face.
    pose.dash = opening > 0 ? 0 : this.dash;
    const side = (rival?.x ?? 0) < flight.x ? -1 : 1;
    pose.turn = side * 2.05 * this.look;
    pose.gaze?.set(-pose.steerX * 0.42 + side * 0.3 * this.look, 0.1, 1);

    place(hero.root, flight.path, s, x, y, true);
    hero.root.rotateY((1 - this.forth) * Math.PI * 0.93);
    // The farther away, the fewer hairs.
    const distance = Math.abs(s - flight.s);
    hero.setShells(Math.max(1, Math.round(this.shells * (1 - 0.85 * smoothstep(distance, 14, 75)))));
    hero.update(dt, pose);

    hero.root.getWorldPosition(this.q);
    this.tips.forEach((tip, i) => {
      if (near || !racing || opening > 0) tip.reset();
      tip.push(hero.wingTip(i, this.p));
      tip.power = racing && opening === 0 ? 0.4 + 0.5 * this.dash : 0;
    });
    if (racing && Math.random() < dt * 16) {
      this.p.set((Math.random() - 0.5) * 0.7, -0.1, -0.7).applyQuaternion(hero.root.quaternion).add(this.q);
      const { root, tip, glow } = WINGS[who === 'usak' ? 'dusk' : (who as string)] ?? { root: '#fff', tip: '#fff', glow: '#fff' };
      this.sparks.burst({ position: this.p, count: 1, colors: [root, tip, glow], spread: 1.2, size: 0.32, life: 0.9, power: 1.6 }, t);
    }
  }

  dispose(): void {
    this.dismiss();
    this.gates?.dispose();
    this.group.removeFromParent();
  }
}
