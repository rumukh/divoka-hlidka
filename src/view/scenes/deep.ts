import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent } from '../../game/types';
import { mistField } from '../air';
import type { Glow } from '../effects';
import { G } from '../globals';
import { NO_MIRROR, transform } from '../scatter';
import { type Mood, ribbon, type RibbonPart, type SceneryContext } from '../scenery';
import { anchorOnChain, Beacon, carp, duck, hawser, planktonMaterial, wreckage, wreckMast } from './deep-kit';
import { buoy, dinghy, PondKit } from './pond-kit';
import { Catfish, Waterside } from './waterside';

/** Flight 8: the deep of Old Whiskers. Open water under a huge moon, a wreck, light in the waves, and over the hill the town. */

const mood = (over: Partial<Mood> = {}): Mood => ({
  ambientTop: '#3a48a8', ambientBottom: '#141a50', moon: '#b8c4ff', moonPower: 1.35, hazeLow: '#233c92', hazeHigh: '#0c1040', hazeMoon: '#6a7cd8', haze: 0.0031, mist: 0.013, mistHeight: 0, mistFall: 0.09, exposure: 1.13, ...over,
});
const MOODS: Record<string, Mood> = {
  waves: mood(),
  carps: mood({ ambientTop: '#3c50b0', hazeLow: '#26469c', hazeMoon: '#7488e0' }),
  wreck: mood({ ambientTop: '#34609c', ambientBottom: '#123044', hazeLow: '#1c4a7c', hazeHigh: '#0a183c', hazeMoon: '#5a90b8', haze: 0.0058, mist: 0.022, exposure: 1.18 }),
  glow: mood({ ambientTop: '#1e3f84', ambientBottom: '#0c5c66', moonPower: 0.95, hazeLow: '#0c3a68', hazeHigh: '#070c34', hazeMoon: '#2c5c9c', haze: 0.0034, mist: 0.01, exposure: 1.16 }),
  chase: mood({ ambientTop: '#4448a8', ambientBottom: '#1c1c58', hazeLow: '#2c3890', haze: 0.0028, exposure: 1.15 }),
  duel: mood({ ambientTop: '#4a48b8', ambientBottom: '#3a1c5c', moon: '#c8c0ff', hazeLow: '#34298a', hazeHigh: '#120a40', hazeMoon: '#5c50b4', haze: 0.0024, mist: 0.009, exposure: 1.14 }),
  rise: mood({ ambientTop: '#4660b0', ambientBottom: '#22305c', moonPower: 1.6, hazeLow: '#34509c', hazeMoon: '#94a8e8', haze: 0.0019, mist: 0.008, mistFall: 0.05 }),
};

const ZONES = {
  waves: { width: 210, mood: 'waves', over: 6.4 },
  carps: { width: 190, mood: 'carps', over: 6.4 },
  wreck: { width: 150, mood: 'wreck', over: 6.6 },
  glow: { width: 190, mood: 'glow', over: 6.2 },
  chase: { width: 210, mood: 'chase', over: 6.6 },
  duel: { width: 230, mood: 'duel', over: 6.6 },
  rise: { width: 170, mood: 'rise', air: true },
  hill: { width: 60, mood: 'rise', air: true, land: true },
} as const;
/** How much the water glows by itself. */
const SHINE: Readonly<Record<string, number>> = { waves: 0.12, carps: 0.16, wreck: 0.4, glow: 1, chase: 0.3, duel: 0.42, rise: 0.4, hill: 0 };

const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
/** Height of the catfish's leap; higher, and he would leave the picture at the top. */
const LEAP = 11;

/** A carp that leaps somewhere beside the way. */
interface Leaper {
  node: THREE.Object3D;
  t: number;
  s: number;
  x: number;
  way: number;
}

export class DeepScenery extends Waterside {
  private readonly kit: PondKit;
  private readonly fish: Catfish;
  private readonly leap = { t: -1, from: new THREE.Vector3(), side: new THREE.Vector3(), ahead: new THREE.Vector3() };
  private readonly light: RibbonPart[];
  private readonly shine: THREE.ShaderMaterial;
  private readonly duck: THREE.Object3D;
  private readonly buoys: { node: THREE.Object3D; s: number }[] = [];
  private readonly leapers: Leaper[] = [];
  private readonly towers: Beacon[] = [];
  /** Seconds since the captain fell into the water, and where that was. */
  private adrift = -1;
  private adriftAt = 0;
  private surge = 0;
  private hop = 3;
  private readonly w = new THREE.Vector3();

  constructor(context: SceneryContext) {
    super(context, { zones: ZONES, usual: ZONES.waves, moods: MOODS, water: { deep: '#071238', shallow: '#1a4a7c', foam: '#dce8ff', scale: 0.022, waves: 0.78, flow: 0.18 }, sight: [80, 470, 130] });
    this.kit = new PondKit(context.assets);
    wreckage(context.assets);
    const rng = new Random('deep');
    this.shores(rng);
    this.wreck(rng);
    this.beacons();
    this.town(rng);
    this.lights(rng);
    this.shine = planktonMaterial(context.gentle);
    this.light = ribbon(context.path, {
      from: -40,
      to: context.path.length + 200,
      step: 12,
      columns: [-210, -150, -110, -80, -56, -38, -24, -12, 0, 12, 24, 38, 56, 80, 110, 150, 210],
      height: (s) => this.level(s) + 0.07,
      material: this.shine,
      extra: { name: 'aGlow', value: (s, x) => this.shineAt(s) * smooth(210, 90, Math.abs(x)) },
    });
    for (const { mesh } of this.light) {
      mesh.layers.set(NO_MIRROR);
      mesh.renderOrder = 6;
      this.group.add(mesh);
    }
    this.fish = new Catfish(context);
    this.duck = duck(this.kit);
    this.duck.visible = false;
    this.group.add(this.fish.root, this.duck);
    for (let i = 0; i < 3; i++) {
      const node = carp(this.kit, 1.5);
      node.visible = false;
      this.group.add(node);
      this.leapers.push({ node, t: 2, s: 0, x: 0, way: 1 });
    }
    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#060828', middle: '#161e62', horizon: '#3a4fa0', milky: '#9a8bff', auroraA: '#4fd8ff', auroraB: '#8f6bff', aurora: 0.16, stars: 1, clouds: 0.6, moonSize: 0.2 });
    this.moonAt(this.zoneStart('duel') + 300, 7, 18);
    this.begin();
  }

  private shineAt(s: number): number {
    let sum = 0;
    for (let k = -4; k <= 4; k++) sum += SHINE[this.zone(Math.min(this.c.path.length - 1, Math.max(0, s + k * 12)))] ?? 0.15;
    return sum / 9;
  }

  /** Behind the shore a hill, and behind the hill the valley with the town. */
  protected override ground(s: number, x: number): number {
    const wet = super.ground(s, x);
    const land = this.landAt(s);
    if (land <= 0) return wet;
    const f = this.c.path.frame(s, this.frame);
    const [u, v] = [f.px * 0.012 + x * 0.012, f.pz * 0.012];
    const end = this.c.path.length;
    const crest = f.py - 14 + 6 * fbm(u, 0, v, 3) * smooth(8, 50, Math.abs(x)) + 10 * smooth(60, 220, Math.abs(x));
    return wet + (crest - 26 * smooth(end - 200, end + 60, s) - wet) * smooth(0, 1, land);
  }

  // ------------------------------------------------------------------------------- far and near

  private shores(rng: Random): void {
    const { path, quality, assets } = this.c;
    const end = path.length + 280;
    const wood = Math.round((end / 9) * 3.6 * quality.density);
    for (let i = 0; i < wood; i++) {
      const s = rng.range(-20, end);
      // Nothing stands between the hill and the town.
      const view = s > path.length - 170;
      const x = (rng.chance(0.5) ? 1 : -1) * (this.landAt(s) > 0.5 ? rng.range(view ? 70 : 24, 230) : this.halfWidth(s) + 6 + rng.next() ** 1.3 * 170);
      if (Math.abs(x) > 400) continue;
      const p = this.spot(s, x, 0.7);
      if (p.y < this.level(s) + 0.4) continue;
      const model = Math.abs(x) < 130 || view ? rng.pick(['spruce_lod', 'oak_lod', 'linden_lod']) : rng.pick(['spruce_far', 'round_far', 'spruce_far']);
      this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.9, 1.5)));
    }
    for (let i = 0; i < 90 * quality.density; i++) {
      const s = path.length - 220 + rng.range(0, 420);
      if (this.landAt(s) < 0.7) continue;
      const p = this.spot(s, (rng.chance(0.5) ? 1 : -1) * rng.range(3, 60), 0.05);
      if (s > path.length + 80) continue;
      this.scatter.add(rng.pick(['grass_b', 'bush_a', 'bush_b', 'grass_a']), Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.6)));
    }
    // Rocks, boats and buoys give the eye something to hold on to.
    const boat = dinghy(assets);
    for (let s = 50; s < path.length - 200; s += 46) {
      if (['wreck', 'rise', 'hill'].includes(this.zone(s))) continue;
      const x = (Math.round(s / 46) % 2 ? 1 : -1) * rng.range(21, 74);
      const p = this.afloat(s, x);
      const kind = rng.next();
      if (kind < 0.5) {
        const tall = rng.range(1.6, 4.2);
        this.scatter.add('rock_d', s, transform(p.x, p.y - 1, p.z, rng.range(0, 6.3), [tall, tall * rng.range(1, 1.7), tall]));
        if (rng.chance(0.5)) this.scatter.add('rock_c', s, transform(p.x + 4, p.y - 0.8, p.z + 3, rng.range(0, 6.3), tall * 0.8));
      } else if (kind < 0.68) {
        this.scatter.add(boat, s, transform(p.x, p.y, p.z, rng.range(0, 6.3), 1.15));
        this.lamp(p.setY(p.y + 3), '#ffc06a', 28, 1.2, 0.25, 5);
      } else {
        const node = buoy(this.kit, 1.3, 1.2, -1.2);
        node.position.copy(p).setY(p.y + 1.2);
        this.group.add(node);
        this.buoys.push({ node, s });
      }
    }
  }

  /** Lighthouses on rocks far out in the pond: one can tell by them how fast one flies. */
  private beacons(): void {
    const { path, level } = this.c;
    let k = 0;
    level.sections.forEach((section, i) => {
      if (section.challenges?.length || !['waves', 'chase', 'duel'].includes(section.zone)) return;
      // Not in every part, or they would be nothing special.
      if (section.zone === 'duel' && k++ % 2) return;
      const s = (path.starts[i] as number) + section.length * (section.zone === 'chase' ? 0.44 : 0.7);
      const side = -Math.sign(section.turn || 1);
      const tower = new Beacon(this.kit, s);
      const { node } = tower;
      this.afloat(s, side * 62, 0.6, node.position);
      node.scale.setScalar(1.25);
      node.rotation.y = -path.heading(s) - side * 0.9;
      this.group.add(node);
      for (const [dx, ds, tall] of [[3, -5, 5.6], [-6, 3, 4.6], [5, 6, 4.2], [-2, -9, 2.6]] as const) {
        const p = this.afloat(s + ds, side * 62 + dx, -1.6);
        this.scatter.add(tall < 4.5 ? 'rock_c' : 'rock_d', s, transform(p.x, p.y, p.z, ds + dx, tall < 4.5 ? tall : [tall, tall * 0.8, tall]));
      }
      this.towers.push(tower);
    });
  }

  /** The good ship Rozárka: her hull on both sides, her ribs around the way, chests and planks afloat. */
  private wreck(rng: Random): void {
    const { path, level } = this.c;
    level.sections.forEach((section, i) => {
      if (section.zone !== 'wreck' || section.challenges?.length) return;
      const from = path.starts[i] as number;
      const long = section.length;
      for (const [at, x, y, turn, size, tilt, roll] of [[0.16, 33, -2.6, 0.5, 1.05, 0.06, -0.2], [0.42, -36, -4.4, 2.7, 1.15, -0.1, 0.26], [0.86, 37, -3.4, -0.4, 1.1, 0.12, 0.18]] as const) {
        const s = from + long * at;
        const p = this.afloat(s, x, y);
        this.scatter.add('deep_hull', s, transform(p.x, p.y, p.z, -path.heading(s) + turn, size, tilt, roll));
        this.lamp(this.afloat(s, x * 0.78, 7), '#5fffd0', 46, 1.1, 0.35, 8);
      }
      for (let at = long * 0.48; at < long * 0.72; at += 13) {
        const s = from + at;
        const p = this.at(s, 0, 0.4);
        const place = transform(p.x, p.y, p.z, -path.heading(s), 1);
        if (this.inTheWay('deep_rib', s, place) < 0.1) this.scatter.add('deep_rib', s, place);
      }
      for (let k = 0; k < 16; k++) {
        const s = from + rng.range(20, long - 20);
        const p = this.afloat(s, (rng.chance(0.5) ? 1 : -1) * rng.range(15, 30), -0.1);
        const chest = k % 4 === 0;
        const model = chest ? 'deep_chest' : 'log';
        const place = transform(p.x, p.y, p.z, rng.range(0, 6.3), chest ? 1.3 : rng.range(0.4, 0.8), rng.range(-0.2, 0.2), rng.range(-0.2, 0.2));
        if (this.inTheWay(model, s, place) > 0.3) continue;
        this.scatter.add(model, s, place);
        if (chest) this.glows.push({ position: p.setY(p.y + 1.4), size: 4, color: new THREE.Color('#ffd070').multiplyScalar(0.4) });
      }
    });
  }

  /** Beyond the hill: the town and its windows. */
  private town(rng: Random): void {
    const { assets, path, level } = this.c;
    if (level.sections.at(-1)?.zone !== 'hill' || !assets.has('house_a')) return;
    const end = path.length;
    const windows: { s: number; glow: Glow }[] = [];
    for (let i = 0; i < 46; i++) {
      const p = this.spot(end + rng.range(95, 235), rng.range(-68, 80), 0.5);
      this.scatter.add(rng.pick(['house_a', 'house_b', 'house_c', 'house_d', 'house_e', 'house_h']), end, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.85, 1.1)));
      windows.push({ s: end - 10, glow: { position: p.setY(p.y + rng.range(4, 12)), size: rng.range(5, 10), color: new THREE.Color('#ffb25a').multiplyScalar(0.4) } });
    }
    for (const [model, at, x, size, turn] of [['church', 170, -34, 1, 0.3], ['clocktower', 200, 22, 0.62, 0.3], ['castle', 285, 88, 1.1, 0.5]] as const) {
      const p = this.spot(end + at, x, 1);
      this.scatter.add(model, end, transform(p.x, p.y, p.z, -path.heading(end) + turn, size));
    }
    this.sparkle(windows);
  }

  private lights(rng: Random): void {
    const { path } = this.c;
    const list: { s: number; glow: Glow }[] = [];
    for (let i = 0; i < path.length * 0.3; i++) {
      const s = rng.range(0, path.length + 160);
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(5, 70);
      const land = this.landAt(s) > 0.5;
      const shine = this.shineAt(s);
      if (!land && !rng.chance(0.25 + shine)) continue;
      const position = land ? this.spot(s, x, -rng.range(1, 6)) : this.afloat(s, x, rng.range(0.2, shine > 0.6 ? 7 : 3));
      list.push({ s, glow: { position, size: rng.range(0.5, 1.2), color: new THREE.Color(land ? '#d8ff6a' : rng.pick(['#4fffe0', '#5fb8ff', '#8fffd0'])), roam: 1.6, blink: 0.8 } });
    }
    this.sparkle(list, 1);
    const mist = Array.from({ length: Math.round(path.length / 24) }, () => ({ position: this.afloat(rng.range(0, path.length), rng.range(-90, 90), rng.range(1, 4)), size: rng.range(18, 42) }));
    this.group.add(mistField(mist, '#8f9cf0', 0.22));
    for (let s = 40; s < path.length - 200; s += 72) {
      const shine = this.shineAt(s);
      if (shine > 0.25) this.lamp(this.afloat(s, (Math.round(s / 72) % 2 ? 1 : -1) * rng.range(6, 16), -0.4), '#2fe0d0', 34, 0.9 * shine, 0.2, 0);
    }
  }

  // ----------------------------------------------------------------------------- obstacles

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const water = this.surfaceAt(e.s);
    switch (e.look) {
      case 'carp': {
        const o = carp(this.kit, e.radius);
        holder.add(o);
        this.leaper(e, o, 1.05);
        const tail = o.getObjectByName('carp_tail');
        if (tail) this.move(e, tail, (_e, node) => (node.rotation.y = Math.sin(G.uTime.value * 15 + e.phase) * 0.5));
        return holder;
      }
      case 'buoy': {
        const o = buoy(this.kit, e.radius, e.high, water);
        holder.add(o);
        this.move(e, o, (_e, node) => {
          const t = G.uTime.value;
          node.rotation.set(Math.sin(t * 1.3 + e.phase) * 0.05, 0, Math.sin(t * 1.1 + e.phase) * 0.06);
        });
        return holder;
      }
      case 'mast':
        holder.add(wreckMast(this.kit, e.radius, e.high, water));
        return holder;
      case 'anchor':
        holder.add(anchorOnChain(this.kit, e.radius, e.low));
        return holder;
      case 'rope':
        holder.add(hawser(this.kit, e.radius, Math.round(f.width) + 7));
        return holder;
      case 'barrel':
        holder.add(this.kit.prop('barrel', e.radius));
        return holder;
      case 'stone': {
        const o = this.model('rock_d');
        o.scale.set(e.radius / 2.25, (e.high - water + 1.8) / 3.2, e.radius / 2);
        o.position.y = water - 1;
        o.rotation.y = e.phase > Math.PI ? Math.PI : 0;
        holder.add(o);
        return holder;
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------------------- moments

  override cue(name: string, flight: Flight): void {
    if (name === 'fish' && this.fish.ready) {
      const { leap } = this;
      const f = this.c.path.frame(flight.s + 74, this.frame);
      leap.from.set(f.px, this.level(flight.s + 74), f.pz);
      leap.side.set(f.rx, 0, f.rz).normalize();
      leap.ahead.set(f.tx, 0, f.tz).normalize();
      leap.t = 0;
      this.fish.root.visible = true;
    }
    if (name === 'afloat') {
      this.adrift = 0;
      this.adriftAt = flight.s + 62;
    }
  }

  override event(event: FlightEvent): void {
    // The water lights up when he is hit, and when somebody calls.
    if (event.type === 'foe' && event.phase === 'down') this.surge = 3;
    else if (event.type === 'foe' && (event.phase === 'hit' || event.phase === 'parried')) this.surge = 1.6;
    else if (event.type === 'echo') this.surge = Math.max(this.surge, 0.8);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const t = G.uTime.value;
    this.surge = THREE.MathUtils.damp(this.surge, 0, 1.1, dt);
    (this.shine.uniforms.uSurge as THREE.IUniform).value = this.surge * (this.c.gentle ? 0.4 : 1);
    for (const part of this.light) part.mesh.visible = part.end > s - 40 && part.start < s + 420;
    this.buoys.forEach(({ node, s: at }, i) => {
      node.visible = Math.abs(at - s) < 260;
      node.rotation.set(Math.sin(t * 1.2 + i) * 0.08, 0, Math.sin(t * 0.9 + i * 2) * 0.09);
    });
    for (const tower of this.towers) tower.update(s, t, camera);
    this.play(dt, s);
    this.jump(dt, t);
    if (flight.chaser) this.follow(dt, s, t);
    this.sail(dt, t);
  }

  /** Now and then a carp leaps far away, just because it likes to. */
  private play(dt: number, s: number): void {
    this.hop -= dt;
    if (this.hop < 0) {
      this.hop = 1.6 + Math.random() * 2.6;
      const free = this.leapers.find((l) => l.t >= 1);
      if (free && this.landAt(s + 130) === 0) Object.assign(free, { t: 0, s: s + 70 + Math.random() * 60, x: (Math.random() < 0.5 ? -1 : 1) * (26 + Math.random() * 34), way: Math.random() < 0.5 ? -1 : 1 });
    }
    for (const l of this.leapers) {
      if (l.t >= 1) continue;
      const fresh = l.t === 0;
      l.t += dt / 1.5;
      l.node.visible = l.t < 1;
      const tail = l.node.getObjectByName('carp_tail');
      if (tail) tail.rotation.y = Math.sin(l.t * 20) * 0.5;
      const p = this.afloat(l.s, l.x + l.way * (l.t - 0.5) * 12, Math.sin(l.t * Math.PI) * 7 - 1.6);
      l.node.position.copy(p);
      l.node.rotation.set(-Math.cos(l.t * Math.PI), -this.c.path.heading(l.s) + (l.way * Math.PI) / 2, 0, 'YXZ');
      if (fresh || l.t >= 1) this.splash(p.setY(this.level(l.s)), 0.7);
    }
  }

  /** The catfish swims right behind the hero: his wave runs along on both sides. */
  private follow(dt: number, s: number, t: number): void {
    if (Math.random() > dt * 22) return;
    const at = this.afloat(s + 4 + Math.random() * 26, (Math.random() < 0.5 ? -1 : 1) * (9 + Math.random() * 8));
    this.drops.burst({ position: at, count: 5, velocity: this.w.set(0, 7, 0), colors: ['#ffffff', '#bfe0ff'], spread: 4, size: 0.42, life: 0.9, gravity: 13, radius: 1.6, power: 0.7 }, t);
    if (Math.random() < 0.3) this.water.ripple(at.x, at.z, 1.3, t);
  }

  /** Old Whiskers jumps over the path in a high arc. */
  private jump(dt: number, t: number): void {
    const { leap, fish } = this;
    if (leap.t < 0) return;
    const before = leap.t;
    leap.t += dt / 2.7;
    const k = leap.t;
    const across = (k - 0.5) * 2;
    const { root } = fish;
    root.position.copy(leap.from).addScaledVector(leap.side, across * 42).addScaledVector(leap.ahead, -k * 26);
    root.position.y = leap.from.y + Math.max(-14, LEAP * (1 - across * across * 1.25) - 1);
    const slope = Math.atan2(-LEAP * 1.25 * 2 * across, 42);
    root.quaternion.setFromUnitVectors(FORWARD, this.v.copy(leap.side).multiplyScalar(Math.cos(slope)).addScaledVector(UP, Math.sin(slope)).normalize());
    root.rotateZ(Math.sin(k * 3.1) * 0.35);
    fish.swim(t, 7, 1.1, 0.35 + Math.sin(t * 6) * 0.12);
    if (Math.random() < dt * 60) this.drops.burst({ position: this.v.copy(root.position).add(this.w.set((Math.random() - 0.5) * 9, -1.5, (Math.random() - 0.5) * 9)), count: 2, colors: ['#ffffff', '#bfe0ff'], spread: 2, size: 0.32, life: 1.1, gravity: 13, power: 0.9 }, t);
    for (const [at, side] of [[0.055, -1], [0.95, 1]] as const) {
      if (before >= at || k < at) continue;
      this.splash(this.v.copy(leap.from).addScaledVector(leap.side, side * 38).addScaledVector(leap.ahead, -at * 26).setY(leap.from.y), 1.6);
      this.surge = Math.max(this.surge, 2);
    }
    if (k > 1.15) {
      leap.t = -1;
      root.visible = false;
    }
  }

  /** The captain comes down in his duck and drifts away, turning round and round. */
  private sail(dt: number, t: number): void {
    if (this.adrift < 0) return;
    const before = this.adrift;
    this.adrift += dt;
    const k = this.adrift;
    const fall = Math.max(0, 1 - k / 0.7);
    const at = this.afloat(this.adriftAt + k * 13, 13 + k * 1.6, 0.35 + Math.sin(t * 2.1) * 0.16 + fall * fall * 26);
    this.duck.visible = k < 9;
    this.duck.position.copy(at);
    this.duck.scale.setScalar(1.7);
    this.duck.rotation.set(Math.sin(t * 2.3) * 0.08, t * 0.9, Math.sin(t * 1.9) * 0.1);
    if (before < 0.7 && k >= 0.7) {
      this.splash(at, 1.5);
      this.c.sound('splash_l', { gain: 0.8, pan: 0.5 });
    } else if (k > 0.7 && Math.random() < dt * 4) this.water.ripple(at.x, at.z, 1, t);
    if (k > 9) this.adrift = -1;
  }

  override dispose(): void {
    super.dispose();
    this.kit.dispose();
    this.shine.dispose();
  }
}
