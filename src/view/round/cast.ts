import * as THREE from 'three';

import { type Foe, NET_TIME, NET_WIDE, sightOf } from '../../round/foes';
import { OWL, type Round } from '../../round/round';
import type { FoeKind, RoundEvent } from '../../round/types';
import type { Assets } from '../assets';
import type { Sparks } from '../effects';
import { G, shared } from '../globals';
import type { MoonShadow } from '../surface';
import { Burt } from './burt';
import { Cat } from './cat';
import type { FoeBody, FoeMode, FoePose } from './foes-kit';
import { Nimrod } from './nimrod';
import { Pytlik } from './pytlik';
import { blot } from './things';

/**
 * Those who are after her: hunters, their dog and the cats, with the light of their eyes on the ground, question and exclamation marks above
 * their heads, flying nets, and the shadow of the owl.
 */

const { clamp, damp } = THREE.MathUtils;

const BODIES: Readonly<Record<FoeKind, (assets: Assets, shells: number, id: number) => FoeBody>> = {
  nimrod: (assets, shells) => new Nimrod(assets, shells),
  pytlik: (assets, shells) => new Pytlik(assets, Math.min(shells, 14)),
  burt: (assets, shells) => new Burt(assets, Math.min(shells, 20)),
  cat: (assets, shells, id) => new Cat(assets, Math.min(shells, 22), id % 2 ? 'ginger' : 'black'),
};
/** Height of a mark above the ground. */
const HEAD: Readonly<Record<FoeKind, number>> = { nimrod: 4.9, pytlik: 4.1, burt: 2.3, cat: 2.1 };
const VIEW = 150;

// ----------------------------------------------------------------------------------- what they see

const RINGS = 7;
const SPOKES = 14;

/** The light of their eyes on the ground: whoever stands in it is seen. */
class Gaze {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly place: THREE.BufferAttribute;
  private readonly tone = new THREE.Color();
  private power = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    this.place = new THREE.BufferAttribute(new Float32Array((RINGS + 1) * (SPOKES + 1) * 3), 3);
    const uv = new Float32Array((RINGS + 1) * (SPOKES + 1) * 2);
    const index: number[] = [];
    for (let i = 0; i <= RINGS; i++) {
      for (let k = 0; k <= SPOKES; k++) {
        const o = i * (SPOKES + 1) + k;
        uv[o * 2] = (k / SPOKES) * 2 - 1;
        uv[o * 2 + 1] = i / RINGS;
        if (i < RINGS && k < SPOKES) index.push(o, o + 1, o + SPOKES + 1, o + 1, o + SPOKES + 2, o + SPOKES + 1);
      }
    }
    g.setAttribute('position', this.place);
    g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    g.setIndex(index);
    this.mesh = new THREE.Mesh(
      g,
      new THREE.ShaderMaterial({
        uniforms: { ...shared(), uColor: { value: this.tone }, uPower: { value: 0 }, uSure: { value: 0 } },
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        polygonOffset: true,
        polygonOffsetFactor: -3,
        polygonOffsetUnits: -3,
        vertexShader: /* glsl */ `varying vec2 vT; void main() { vT = uv; gl_Position = projectionMatrix * (viewMatrix * vec4(position, 1.0)); }`,
        fragmentShader: /* glsl */ `
          varying vec2 vT; uniform vec3 uColor; uniform float uPower, uSure, uTime;
          void main() {
            float side = 1.0 - smoothstep(0.82, 1.0, abs(vT.x));
            float far = 1.0 - smoothstep(0.86, 1.0, vT.y);
            // Fills from his feet the surer he is.
            float sure = smoothstep(uSure + 0.02, uSure - 0.02, vT.y) * step(0.01, uSure);
            float wave = 0.85 + 0.15 * sin(vT.y * 26.0 - uTime * 5.0);
            float edge = smoothstep(0.93, 0.985, vT.y) * (1.0 - smoothstep(0.985, 1.0, vT.y)) + smoothstep(0.9, 0.97, abs(vT.x)) * (1.0 - smoothstep(0.97, 1.0, abs(vT.x)));
            float a = (0.24 + 0.34 * sure) * side * far * wave + edge * 0.5;
            gl_FragColor = vec4(uColor * 1.4, a * uPower * smoothstep(0.02, 0.12, vT.y));
          }`,
      }),
    );
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 6;
  }

  update(dt: number, foe: Foe, round: Round): void {
    const { mesh, place, tone } = this;
    const awake = foe.state !== 'dizzy' && foe.state !== 'fetch' && foe.state !== 'sleep' && foe.state !== 'pounce';
    this.power = damp(this.power, awake && !round.challenge ? 1 : 0, 7, dt);
    mesh.visible = this.power > 0.02;
    if (!mesh.visible) return;
    const angry = foe.state === 'chase' || foe.state === 'aim' || foe.state === 'throw';
    tone.set(angry ? '#ff5a3a' : foe.state === 'notice' || foe.state === 'search' ? '#ffb02e' : '#ffe9a0');
    const u = mesh.material.uniforms as Record<string, THREE.IUniform>;
    (u.uPower as THREE.IUniform).value = this.power * 0.9;
    (u.uSure as THREE.IUniform).value = angry ? 1 : foe.sure;
    const { far, half } = sightOf(foe);
    const { land } = round;
    const v = new THREE.Vector3();
    for (let i = 0; i <= RINGS; i++) {
      const r = (i / RINGS) * far;
      for (let k = 0; k <= SPOKES; k++) {
        const a = foe.face + foe.look + ((k / SPOKES) * 2 - 1) * half;
        const s = foe.s + Math.cos(a) * r;
        const x = foe.x + Math.sin(a) * r;
        land.path.point(s, x, land.ground(s) + 0.09, v);
        place.setXYZ(i * (SPOKES + 1) + k, v.x, v.y, v.z);
      }
    }
    place.needsUpdate = true;
  }
}

// ----------------------------------------------------------------------------------------- marks

const marks = new Map<string, THREE.Texture>();

function markTexture(sign: string, color: string): THREE.Texture {
  const found = marks.get(sign);
  if (found) return found;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 160;
  const c = canvas.getContext('2d') as CanvasRenderingContext2D;
  c.font = '900 140px "Baloo 2", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  c.lineWidth = 26;
  c.strokeStyle = '#2a1a10';
  c.strokeText(sign, 80, 88);
  c.fillStyle = color;
  c.fillText(sign, 80, 88);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  marks.set(sign, texture);
  return texture;
}

/** A question mark while he wonders, an exclamation mark when he has seen her. */
class Mark {
  readonly sprite = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false }));
  private shown = '';
  private t = 9;

  constructor() {
    this.sprite.visible = false;
    this.sprite.renderOrder = 58;
  }

  update(dt: number, foe: Foe, x: number, y: number, z: number): void {
    const sign = foe.state === 'notice' || foe.state === 'search' ? '?' : foe.state === 'chase' && foe.t < 1.1 ? '!' : '';
    this.t += dt;
    if (sign !== this.shown) {
      this.shown = sign;
      this.t = 0;
      if (sign) {
        this.sprite.material.map = markTexture(sign, sign === '!' ? '#ff5a3a' : '#ffc93a');
        this.sprite.material.needsUpdate = true;
      }
    }
    this.sprite.visible = this.shown !== '';
    // Jumps up, and sways a little.
    const k = Math.min(1, this.t / 0.22);
    const size = 1.5 * (k < 1 ? 1.25 * Math.sin(k * Math.PI * 0.62) : 1);
    this.sprite.scale.set(size, size, 1);
    this.sprite.position.set(x, y + 0.35 * k + Math.sin(this.t * 5) * 0.06, z);
  }
}

// ------------------------------------------------------------------------------------------ nets

/** A net of ropes: a dome of `wide` units with weights at its edge. `spread` 0 = a bundle, 1 = open. */
class NetShape {
  readonly mesh: THREE.LineSegments<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly uniforms: { uSpread: THREE.IUniform<number>; uFlat: THREE.IUniform<number>; uFade: THREE.IUniform<number>; uSize: THREE.IUniform<number> };

  constructor() {
    const points: number[] = [];
    const at = (r: number, a: number): [number, number, number] => [Math.cos(a) * r, 0, Math.sin(a) * r];
    const rings = 6;
    const spokes = 16;
    for (let i = 0; i < rings; i++) {
      for (let k = 0; k < spokes; k++) {
        const r0 = i / rings;
        const r1 = (i + 1) / rings;
        const a = ((k + (i % 2) * 0.5) / spokes) * Math.PI * 2;
        const b = ((k + 0.5 + (i % 2) * 0.5) / spokes) * Math.PI * 2;
        const c = ((k - 0.5 + (i % 2) * 0.5) / spokes) * Math.PI * 2;
        points.push(...at(r0, a), ...at(r1, b), ...at(r0, a), ...at(r1, c));
        if (i === rings - 1) points.push(...at(r1, b), ...at(r1, c));
      }
    }
    // Lines are only one pixel wide: every rope is drawn a few times side by side.
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
    g.setAttribute('aShift', new THREE.InstancedBufferAttribute(new Float32Array([0, 0, 0, 0.025, 0, 0, -0.025, 0, 0, 0, 0.03, 0, 0, 0, 0.025, 0, -0.025, 0]), 3));
    g.instanceCount = 6;
    this.uniforms = { uSpread: { value: 1 }, uFlat: { value: 0 }, uFade: { value: 1 }, uSize: { value: NET_WIDE } };
    const material = new THREE.ShaderMaterial({
      uniforms: { ...shared(), ...this.uniforms },
      transparent: true,
      vertexShader: /* glsl */ `
        attribute vec3 aShift; uniform float uSpread, uFlat, uSize, uTime; varying float vShade;
        void main() {
          float r = length(position.xz);
          vec3 p = position * mix(0.12, 1.0, uSpread) * uSize;
          float dome = (1.0 - r * r) * mix(1.6, 1.25, uSpread) * (1.0 - uFlat);
          p.y += max(dome, 0.0) + uFlat * (0.08 + 0.12 * sin(position.x * 9.0 + position.z * 7.0) * (1.0 - r)) + 0.05;
          p.xz *= 1.0 + 0.04 * sin(uTime * 14.0 + r * 8.0) * (1.0 - uFlat);
          vShade = 0.75 + 0.25 * r;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(p + aShift, 1.0);
        }`,
      fragmentShader: /* glsl */ `varying float vShade; uniform float uFade; uniform vec3 uMoonColor, uAmbientTop; void main() { gl_FragColor = vec4(vec3(0.86, 0.74, 0.5) * (uMoonColor * 0.7 + uAmbientTop * 0.9) * vShade, uFade); }`,
    });
    this.mesh = new THREE.LineSegments(g, material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }
}

interface Fallen {
  net: NetShape;
  t: number;
}

// ----------------------------------------------------------------------------------------- the cast

interface Actor {
  foe: Foe;
  body: FoeBody;
  gaze: Gaze | null;
  mark: Mark;
  net: NetShape;
  pose: FoePose;
}

export class Cast {
  readonly group = new THREE.Group();
  private readonly actors: Actor[] = [];
  private readonly fallen: Fallen[] = [];
  /** The net over her. */
  private readonly hold = new NetShape();
  private readonly owlShade = blot(1);
  private readonly v = new THREE.Vector3();

  constructor(
    assets: Assets,
    private readonly round: Round,
    private readonly sparks: Sparks,
    shells: number,
    shadow: MoonShadow | null,
    /** What they wear in this round. */
    wear?: (who: FoeKind, root: THREE.Object3D) => void,
  ) {
    this.owlShade.visible = false;
    this.group.add(this.hold.mesh, this.owlShade);
    // Everybody is made at the start: later the picture would stop for a moment.
    for (const { foes } of round.ways) {
      for (const foe of foes) {
        const body = BODIES[foe.who](assets, shells, foe.id);
        wear?.(foe.who, body.root);
        const actor: Actor = { foe, body, gaze: foe.who === 'cat' ? null : new Gaze(), mark: new Mark(), net: new NetShape(), pose: { mode: 'look', t: 0, speed: 0, look: 0 } };
        body.root.visible = false;
        shadow?.add(body.root);
        this.group.add(body.root, actor.mark.sprite, actor.net.mesh);
        if (actor.gaze) this.group.add(actor.gaze.mesh);
        this.actors.push(actor);
      }
    }
  }

  /** How near the next hunter is who is awake: 0 = nobody, 1 = he runs after her. */
  get alarm(): number {
    const { body } = this.round;
    let most = 0;
    for (const { foe } of this.actors) {
      const far = Math.hypot(foe.s - body.s, foe.x - body.x);
      if (far > 45 || foe.state === 'sleep' || foe.state === 'dizzy') continue;
      most = Math.max(most, foe.state === 'chase' || foe.state === 'aim' || foe.state === 'throw' ? 1 : foe.state === 'notice' ? 0.7 : clamp((36 - far) / 60, 0, 0.4));
    }
    return most;
  }

  handle(event: RoundEvent): void {
    const { round, v } = this;
    if (event.type === 'hit' && event.what === 'foe') {
      const foe = round.current.foes.find((each) => each.id === event.id);
      if (!foe) return;
      round.path.point(foe.s, foe.x, foe.y + HEAD[foe.who] - 1.2, v);
      this.sparks.burst({ position: v, count: 18, colors: ['#ffe27a', '#fff4d8'], spread: 6, size: 0.4, life: 0.8, shape: 1 }, G.uTime.value);
    }
  }

  /** `trapped`: she sits in a trap, which has a net of its own. */
  update(dt: number, hero: THREE.Vector3, trapped: boolean): void {
    const { round } = this;
    const { path } = round;
    for (const actor of this.actors) {
      const { foe, body, gaze, mark, net, pose } = actor;
      const near = round.current.foes.includes(foe) && Math.abs(foe.s - round.body.s) < VIEW;
      body.root.visible = near;
      mark.sprite.visible = false;
      if (gaze) gaze.mesh.visible = false;
      net.mesh.visible = false;
      if (!near) continue;
      path.point(foe.s, foe.x, foe.y, body.root.position);
      const { x, y, z } = body.root.position;
      body.root.rotation.y = Math.PI - (path.heading(foe.s) + foe.face);
      const mode: FoeMode = round.challenge && foe.state !== 'sleep' && foe.state !== 'dizzy' ? 'wait' : foe.state;
      pose.mode = mode;
      pose.t = foe.t;
      pose.speed = round.challenge ? 0 : foe.speed;
      // He turns his head to his left with a positive angle; in way space positive is to the right.
      pose.look = -foe.look;
      pose.carry = foe.who === 'burt' && foe.state === 'fetch' && foe.t > 2.2;
      if (foe.state === 'notice' || foe.state === 'chase' || foe.state === 'aim' || foe.state === 'throw' || mode === 'wait') {
        body.root.updateMatrixWorld(true);
        pose.gaze = body.root.worldToLocal((pose.gaze ?? new THREE.Vector3()).copy(hero).setY(hero.y + 0.8));
      } else delete pose.gaze;
      body.update(dt, pose);
      gaze?.update(dt, foe, round);
      mark.update(dt, foe, x, y + HEAD[foe.who], z);
      if (foe.net) {
        const k = clamp(foe.net.t / NET_TIME, 0, 1);
        path.point(foe.net.s + (foe.net.toS - foe.net.s) * k, foe.net.x + (foe.net.toX - foe.net.x) * k, foe.net.y + (foe.net.toY - foe.net.y) * k + Math.sin(k * Math.PI) * 1.6, net.mesh.position);
        net.mesh.rotation.y = foe.net.t * 9;
        net.uniforms.uSpread.value = k;
        net.uniforms.uFlat.value = 0;
        net.mesh.visible = true;
        actor.net.mesh.userData.flying = true;
      } else if (net.mesh.userData.flying) {
        // It has come down: over her, or it lies on the ground for a while.
        net.mesh.userData.flying = false;
        if (round.held <= 0) this.drop(net.mesh.position, body.root.position.y);
      }
    }
    for (let i = this.fallen.length - 1; i >= 0; i--) {
      const each = this.fallen[i] as Fallen;
      each.t += dt;
      each.net.uniforms.uFlat.value = clamp(each.t / 0.25, 0, 1);
      each.net.uniforms.uFade.value = clamp((2.4 - each.t) / 0.8, 0, 1);
      if (each.t < 2.4) continue;
      this.group.remove(each.net.mesh);
      each.net.mesh.geometry.dispose();
      this.fallen.splice(i, 1);
    }
    // The net over her trembles while she wriggles.
    const caught = round.held > 0 && round.heldBy !== 'burt' && !trapped;
    if (this.hold.mesh.visible && !caught) this.drop(this.hold.mesh.position, this.hold.mesh.position.y);
    this.hold.mesh.visible = caught;
    if (caught) {
      this.hold.mesh.position.copy(hero);
      this.hold.mesh.rotation.y = Math.sin(round.time * 21) * 0.12;
      this.hold.uniforms.uSize.value = 1.35 + 0.05 * Math.sin(round.time * 17);
      this.hold.uniforms.uSpread.value = 1;
    }
    this.owl();
  }

  private drop(at: THREE.Vector3, y: number): void {
    const net = new NetShape();
    net.mesh.position.set(at.x, y, at.z);
    net.mesh.visible = true;
    this.group.add(net.mesh);
    this.fallen.push({ net, t: 0 });
  }

  /** Her shadow grows and becomes darker before she comes. */
  private owl(): void {
    const { round, owlShade } = this;
    const { owl } = round;
    owlShade.visible = owl.phase === 'shadow';
    if (!owlShade.visible) return;
    const k = clamp(owl.t / OWL.shadow, 0, 1);
    round.path.point(owl.s, owl.x, Math.max(owl.y, round.land.ground(owl.s)) + 0.12, owlShade.position);
    owlShade.scale.setScalar(OWL.wide * (1.9 - 0.8 * k));
  }

  dispose(): void {
    for (const { body } of this.actors) body.dispose();
  }
}
