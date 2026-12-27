import * as THREE from 'three';

import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity, FlightEvent } from '../../game/types';
import { lightShaft } from '../air';
import { Sparks } from '../effects';
import { gearMaterial } from '../gear';
import { G, GLSL_HAZE, GLSL_NOISE, GLSL_SHARED, shared } from '../globals';
import { blendMood, LevelScenery, type Mood, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import type { SkyLook } from '../sky';
import { type Lamp, materialName, surface } from '../surface';
import type { WallStyle } from '../walls';
import { type CloudRoom, CloudTunnel } from './billows';
import { Bolt, Clouds, CloudSea, type CloudTones, Flashes, type Puff, Rain } from './skies';
import { type Circle, Storks } from './stracena';
import { type Loot, Whirl } from './whirl';

/** Flight 14: tunnels and halls inside a thundercloud, the hurricane, and its silent eye. */

const air = (over: Partial<Mood>): Mood => ({
  ambientTop: '#7674d2', ambientBottom: '#3c2f70', moon: '#c4bcff', moonPower: 0.7, hazeLow: '#352f72', hazeHigh: '#3f3a86', hazeMoon: '#000000',
  haze: 0.0068, mist: 0, mistHeight: 0, mistFall: 0.1, exposure: 1.08, ...over,
});
const tones = (light: string, dark: string, glow = '#000000'): CloudTones => ({ light, dark, glow });

const ROOMS: Readonly<Record<string, CloudRoom>> = {
  maw: { margin: 13, roof: 10, floor: 9, deep: 6, tones: tones('#8a80cc', '#17123f'), mood: air({ hazeLow: '#2f2968', hazeHigh: '#38327a' }) },
  lull: { margin: 27, roof: 18, floor: 14, deep: 8, tones: tones('#a99ce0', '#2f2670'), mood: air({ ambientTop: '#9c94e8', ambientBottom: '#5a4a94', hazeLow: '#4e4494', hazeHigh: '#5a4fa6', haze: 0.006, exposure: 1.08 }) },
  gallery: { margin: 17, roof: 12, floor: 9, deep: 7, tones: tones('#6c80dc', '#0d0c3a'), mood: air({ ambientTop: '#6c78dc', hazeLow: '#1d236a', hazeHigh: '#262f80' }) },
  hail: { margin: 16, roof: 13, floor: 9, deep: 6, tones: tones('#9fcdec', '#16305f'), mood: air({ ambientTop: '#8ab4e8', ambientBottom: '#3c5a98', hazeLow: '#2e5688', hazeHigh: '#38659c', moon: '#d8ecff' }) },
  rings: { margin: 14, roof: 11, floor: 9, deep: 6, tones: tones('#ac7cec', '#230e56'), mood: air({ ambientTop: '#9474e0', ambientBottom: '#4c2478', hazeLow: '#3c227e', hazeHigh: '#472b90' }) },
  drums: { margin: 21, roof: 12, floor: 8, deep: 6, tones: tones('#d288c8', '#330f4a'), mood: air({ ambientTop: '#a878d0', ambientBottom: '#6a2c68', hazeLow: '#50256a', hazeHigh: '#5a2e7a', moon: '#ffd2f0' }) },
  dark: { margin: 15, roof: 11, floor: 9, deep: 6, tones: tones('#36367a', '#07061e'), mood: air({ ambientTop: '#3a3c80', ambientBottom: '#18143c', moonPower: 0.25, hazeLow: '#0c0b2c', hazeHigh: '#100f38', haze: 0.009, exposure: 1.16 }) },
  hurricane: { margin: 18, roof: 15, floor: 12, deep: 5.5, whirl: 1, tones: tones('#8fa0dc', '#101232'), mood: air({ ambientTop: '#7c88dc', ambientBottom: '#3a3a78', hazeLow: '#2a3068', hazeHigh: '#343c7a' }) },
  eye: { margin: 78, roof: 66, floor: 36, deep: 19, whirl: 0.3, open: 1, wisps: 0.95, tones: tones('#d8d0fa', '#2e2a74'), mood: air({ ambientTop: '#8c88e4', ambientBottom: '#4c3f88', moon: '#e4e0ff', moonPower: 1.25, hazeLow: '#5a54a4', hazeHigh: '#33367c', hazeMoon: '#5c62a8', haze: 0.0028, exposure: 1.06 }) },
  wall: { margin: 18, roof: 15, floor: 12, deep: 5.5, whirl: 1, tones: tones('#ab9ae2', '#1a1342'), mood: air({ ambientTop: '#8a80dc', hazeLow: '#3b3274', hazeHigh: '#473e86' }) },
  above: { margin: 60, roof: 60, floor: 60, deep: 12, open: 3, wisps: 0, tones: tones('#cfc6ff', '#2a2668'), mood: air({ ambientTop: '#7c86e0', ambientBottom: '#5a4a8c', moon: '#e8e6ff', moonPower: 1.3, hazeLow: '#5f62b0', hazeHigh: '#2c357e', hazeMoon: '#7480c4', haze: 0.0016, exposure: 1.04 }) },
};
const roomOf = (zone: string): CloudRoom => ROOMS[zone] ?? (ROOMS.gallery as CloudRoom);
/** In front of the cloud it is still evening. */
const OUTSIDE = air({ ambientTop: '#7a74d0', ambientBottom: '#6a4478', moon: '#d8d0ff', moonPower: 1, hazeLow: '#5c4a90', hazeHigh: '#35347c', haze: 0.003 });

const DUSK: SkyLook = { zenith: '#0b1046', middle: '#3a3288', horizon: '#93588f', milky: '#b89cff', auroraA: '#7dffc8', auroraB: '#8a6bff', aurora: 0, stars: 0.8, clouds: 0.4, moonSize: 0.1 };
const STARRY: SkyLook = { zenith: '#050a30', middle: '#1b2470', horizon: '#565fb4', milky: '#a890ff', auroraA: '#58ffd0', auroraB: '#9a6bff', aurora: 0.25, stars: 1.35, clouds: 0.18, moonSize: 0.105 };
const SEA = tones('#cfd0ff', '#2c2f7c', '#4a2f6c');

/** The farm that the hurricane has taken with it. */
const LOOT: readonly Loot[] = [['barrel', 1.6, 2], ['crate', 1.4, 2], ['haybale', 2.2, 2.1], ['churn', 1.6, 2.2], ['apple', 8, 1.5], ['sunflower', 1.8, 1.5], ['isle_bit', 1.1, 0.95], ['spruce_lod', 0.9, 0.34], ['balloon', 0.7, 1.6]];

/** Colours of the lightning in the walls. */
const SPARKLE: Readonly<Record<string, string>> = { gallery: '#8fc0ff', hail: '#c8f0ff', rings: '#d0a0ff', drums: '#ffa8e0', dark: '#7fd8ff', lull: '#a8a0ff' };

const helper = new THREE.Object3D();
const matrix = new THREE.Matrix4();
const v = new THREE.Vector3();
const w = new THREE.Vector3();

export class ThunderScenery extends LevelScenery {
  private readonly flashes = new Flashes(9);
  private readonly tunnel: CloudTunnel;
  private readonly clouds: Clouds;
  private readonly cushions: Clouds;
  private readonly sea: CloudSea;
  private readonly rain: Rain;
  private readonly hail: Rain;
  private readonly sparks = new Sparks(600);
  private readonly band: Band;
  private readonly whirl: Whirl;
  private readonly storks: Storks;
  private readonly bolts = [new Bolt('#8c73ff'), new Bolt('#6f9bff')];
  private readonly orbs = new Set<{ object: THREE.Object3D; e: Entity }>();
  private readonly orbLamps: Lamp[] = [];
  private readonly key = new THREE.Vector3(0, 1, 0);
  /** Where the cloud begins and ends, and the height of the sea outside. */
  private readonly mouth: number;
  private readonly exit: number;
  private readonly level: number;
  private nextFlash = 1;
  private nextRumble = 3;
  private flashTone = new THREE.Color('#b9b0ff');

  constructor(context: SceneryContext) {
    super(context, 60, 420, 120);
    const { path, level, quality } = context;
    const rng = new Random('thunder');
    const zones = level.sections.map((section) => section.zone);
    this.mouth = zones[0] === 'maw' ? 104 : -Infinity;
    this.exit = zones[zones.length - 1] === 'above' ? (path.starts[zones.length - 1] as number) + 34 : Infinity;
    this.level = path.frame(Number.isFinite(this.exit) ? this.exit : path.length, this.frame).py - 30;
    this.tunnel = new CloudTunnel(path, (s) => roomOf(Number.isFinite(this.exit) && s > this.exit - 40 ? 'wall' : this.zone(s)), this.flashes, { mouth: this.mouth, end: this.exit, density: quality.density, spin: 0.085 });
    this.clouds = new Clouds(this.outside(rng), this.flashes, tones('#9b8fd8', '#241d5a', '#5a2f5c'), 620);
    this.band = new Band(this, rng);
    this.cushions = new Clouds(this.band.cushions, this.flashes, tones('#ffb8e4', '#4a1a66', '#a84a6a'), 260);
    const ranges = level.sections.flatMap((section, i) => (section.zone === 'hurricane' || section.zone === 'wall' ? [{ from: (path.starts[i] as number) + 20, to: (path.starts[i] as number) + section.length + 40 }] : []));
    this.whirl = new Whirl(context, this.tunnel, ranges, LOOT, rng, true);
    this.storks = this.birds(rng);
    this.sea = new CloudSea(this.flashes, SEA);
    const count = Math.round(520 * Math.min(1, quality.density));
    this.rain = new Rain(count, '#7f8fd8');
    this.hail = new Rain(Math.round(count * 0.55), '#cfe8ff', 40, [4.2, 0.16]);
    this.moonshine();
    this.fleetAfar();
    for (let i = 0; i < 4; i++) this.orbLamps.push(context.lamps.add({ position: new THREE.Vector3(0, -9999, 0), color: new THREE.Color('#4fb8ff').multiplyScalar(1.9), radius: 44 }));
    this.group.add(this.tunnel.group, this.sea.mesh, this.clouds.mesh, this.cushions.mesh, this.rain.mesh, this.hail.mesh, this.sparks.mesh, this.band.group, this.whirl.group, this.storks.group, ...this.bolts.map((b) => b.mesh));
    this.finish();
    context.sky.look(DUSK);
    this.moonAt(0, -22, 34);
    blendMood(OUTSIDE, 1, context.post);
  }

  // --------------------------------------------------------------------------- around it

  /** Clouds in front of the mouth, and the crests of the sea at the end. */
  private outside(rng: Random): Puff[] {
    const { path, quality } = this.c;
    const amount = Math.max(0.5, Math.min(1.1, quality.density));
    const puffs: Puff[] = [];
    if (Number.isFinite(this.mouth)) {
      for (let i = 0; i < 90 * amount; i++) {
        const s = rng.range(-20, this.mouth + 10);
        const x = rng.range(28, 150) * (rng.chance(0.5) ? 1 : -1);
        puffs.push({ p: this.at(Math.max(0, s), x, rng.range(-60, -12) + Math.abs(x) * 0.22), size: rng.range(14, 30), lift: rng.range(0.1, 0.8) });
      }
      // Around the mouth, so that its edge is soft.
      for (let i = 0; i < 34 * amount; i++) {
        const a = rng.range(0, Math.PI * 2);
        const r = rng.range(1.02, 1.5);
        puffs.push({ p: this.at(this.mouth + rng.range(4, 26), Math.cos(a) * 26 * r, Math.sin(a) * 19 * r), size: rng.range(7, 13), lift: rng.range(0.2, 0.9) });
      }
    }
    if (Number.isFinite(this.exit)) {
      const end = path.length + 520;
      const beyond = (s: number, x: number): THREE.Vector3 => {
        const p = this.at(Math.min(s, path.length), x, 0);
        if (s > path.length) p.addScaledVector(v.set(this.frame.tx, 0, this.frame.tz), s - path.length);
        return p;
      };
      for (let i = 0; i < (end - this.exit) * 0.5 * amount; i++) {
        const p = beyond(rng.range(this.exit + 50, end), rng.range(-1, 1) * 300);
        puffs.push({ p: p.setY(this.level + rng.range(-9, 5)), size: rng.range(18, 40), lift: rng.range(0.15, 0.6) });
      }
      // The cloud that is left behind towers on both sides.
      for (let i = 0; i < 120 * amount; i++) {
        const s = this.exit + rng.range(20, 150);
        const side = rng.chance(0.5) ? 1 : -1;
        const x = side * rng.range(34 + (s - this.exit) * 0.35, 170);
        puffs.push({ p: beyond(s, x).setY(this.level + rng.range(-6, 30) * Math.min(1, Math.abs(x) / 90)), size: rng.range(14, 30), lift: rng.range(0.2, 1) });
      }
    }
    return puffs;
  }

  /** Storks have found shelter in the eye of the storm. */
  private birds(rng: Random): Storks {
    const circles: Circle[] = [];
    this.c.level.sections.forEach((section, i) => {
      if (section.zone !== 'eye' || section.challenges) return;
      const s = (this.c.path.starts[i] as number) + section.length;
      for (let k = 0; k < 9; k++) {
        const side = k % 2 ? 1 : -1;
        const far = rng.range(12, 26);
        circles.push({ s: s + rng.range(-60, 190), x: side * (rng.range(18, 34) + far), y: rng.range(-6, 24), far, phase: rng.range(0, 6.3) });
      }
    });
    return new Storks(this.c.assets, this.c.path, circles, 0.4);
  }

  private readonly beams: { mesh: THREE.Mesh; s: number }[] = [];

  /** The moon looks into the eye from above. */
  private moonshine(): void {
    this.c.level.sections.forEach((section, i) => {
      if (section.zone !== 'eye') return;
      const start = this.c.path.starts[i] as number;
      for (let s = start + 60; s < start + section.length; s += 88) {
        const side = Math.round(s / 88) % 2 ? 1 : -1;
        const beam = lightShaft('#b8bcff', 5, 14, 120, 0.34);
        beam.position.copy(this.at(s + 60, side * 34 - 10, 74));
        beam.quaternion.setFromUnitVectors(v.set(0, -1, 0), this.at(s + 30, side * 26, -30).sub(beam.position).normalize());
        this.group.add(beam);
        this.beams.push({ mesh: beam, s });
      }
    });
  }

  private readonly fleet: THREE.InstancedMesh[] = [];

  /** Striped balloons far away behind the end of the way: the next flight. Two hang right over it, on their anchors. */
  private fleetAfar(): void {
    const { path, assets, level } = this.c;
    if (!Number.isFinite(this.exit)) return;
    const places: THREE.Matrix4[] = [];
    const heading = -path.heading(path.length);
    for (let i = 0; i < 9; i++) {
      const row = Math.floor(i / 3);
      const p = this.at(path.length, -90 + (i % 3) * 78 + row * 34, 22 + row * 16 + (i % 2) * 7).addScaledVector(v.set(this.frame.tx, 0, this.frame.tz), 250 + row * 90);
      places.push(transform(p.x, p.y, p.z, heading + 1.25 + (i % 3) * 0.1, 1.5));
    }
    level.sections.forEach((section, i) => {
      if (section.zone !== 'above') return;
      for (const spawn of section.spawn ?? []) {
        if (spawn.kind !== 'post' || spawn.look !== 'chain') continue;
        const s = (path.starts[i] as number) + spawn.at;
        const p = this.at(s, spawn.x, this.frame.height + 28);
        places.push(transform(p.x, p.y, p.z, -path.heading(s) + (spawn.x > 0 ? 0.5 : -0.4), 1.15));
      }
    });
    if (!assets.has('airship')) return;
    for (const part of [assets.merged('airship')]) {
      const mesh = new THREE.InstancedMesh(part.geometry, surface('merged'), places.length);
      places.forEach((place, i) => mesh.setMatrixAt(i, matrix.multiplyMatrices(place, part.matrix)));
      mesh.frustumCulled = false;
      this.group.add(mesh);
      this.fleet.push(mesh);
    }
  }

  // --------------------------------------------------------------------------- obstacles

  /** Walls of cloud go on until they meet the tunnel. */
  wallStyle(e: Entity): Partial<WallStyle> {
    const room = roomOf(this.zone(e.s));
    return { cave: false, reach: { side: Math.min(20, room.margin) + 1, up: Math.min(16, room.roof) + 1, down: Math.min(14, room.floor) + 2 } };
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const add = (name: string, scale: number | readonly [number, number, number], y = 0, variant = ''): THREE.Object3D => {
      const o = this.model(name, variant);
      if (typeof scale === 'number') o.scale.setScalar(scale);
      else o.scale.set(...scale);
      o.position.y = y;
      holder.add(o);
      return o;
    };
    switch (e.look) {
      case 'hail':
        add('hailstone', e.radius * 1.03);
        return holder;
      case 'icicle': {
        // It hits as far down as it reaches when it has come to rest.
        const top = Math.min(e.high, f.height + 10);
        const long = top - Math.max(e.low, -f.height - 6);
        add('icicle', [e.radius, long / 12, e.radius], top);
        return holder;
      }
      case 'orb':
        holder.add(new THREE.Mesh(ORB, plasma()));
        holder.scale.setScalar(e.radius);
        (holder.children[0] as THREE.Mesh).renderOrder = 36;
        this.orbs.add({ object: holder, e });
        return holder;
      case 'chain': {
        const top = f.height + 15;
        const long = top + f.height + 4;
        add('chain', [(e.radius * 1.12) / 1.2, long / 12, (e.radius * 1.12) / 1.2], top);
        return holder;
      }
      default:
        return null;
    }
  }

  // ------------------------------------------------------------------------------ moments

  override cue(name: string, flight: Flight): void {
    if (name === 'hurricane') {
      this.c.sound('thunder_a', { gain: 0.6, rate: 0.55 });
      if (!this.c.gentle) this.strike(flight.s + 120, 0.4);
    }
    if (name === 'cow') {
      this.whirl.release();
      this.c.sound('moo', { gain: 0.8 });
    }
  }

  override event(event: FlightEvent, flight: Flight): void {
    if (event.type !== 'jet') return;
    const e = flight.entities.find((o) => o.id === event.id);
    if (!e || e.look !== 'bolt') return;
    // The cloud above answers to every bolt.
    this.c.path.point(e.s, e.x, this.c.path.frame(e.s, this.frame).height + 9, v);
    this.flashes.fire(v, this.c.gentle ? 0.35 : 1.0, this.c.gentle ? 1.5 : 0.6);
  }

  /** Lightning inside the wall at some place ahead. */
  private strike(s: number, power: number): void {
    const { gentle } = this.c;
    const turn = Math.random();
    this.tunnel.at(s, turn, 1.12, v);
    this.flashes.fire(v, gentle ? power * 0.45 : power, gentle ? 2.2 : 0.55 + Math.random() * 0.5);
    if (gentle || power < 1) return;
    // Sometimes it is seen as a bolt, always beside the way.
    const bolt = this.bolts[Math.random() < 0.5 ? 0 : 1] as Bolt;
    const side = Math.random() < 0.5 ? 0 : 0.5;
    if (!bolt.mesh.visible) bolt.strike(this.tunnel.at(s, side + (side ? -0.12 : 0.12), 0.9, v), this.tunnel.at(s + 12, side + (side ? 0.1 : -0.1), 0.92, w), 0.8);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const { gentle, post, path, sky } = this.c;
    const t = G.uTime.value;
    const zone = this.zone(s + 16);
    const room = roomOf(zone);
    const before = s < this.mouth - 24;
    const after = s > this.exit + 12;
    const mood = before ? OUTSIDE : after ? (ROOMS.above as CloudRoom).mood : zone === 'above' && s < this.exit ? (ROOMS.wall as CloudRoom).mood : room.mood;
    blendMood(mood, 1 - Math.exp(-dt * (before || after ? 2.6 : 1.5)), post);

    // What can be seen of the sky?
    const open = Math.max(this.tunnel.open(s), this.tunnel.open(s + 60), this.tunnel.open(s + 160), this.tunnel.open(s + 260));
    sky.mesh.visible = open > 0.2;
    const starry = s > this.mouth + 200;
    if (starry !== this.starry) {
      this.starry = starry;
      sky.look(starry ? STARRY : DUSK);
    }
    // The moon stands ahead wherever the sky opens.
    const eye = zone === 'eye' || this.zone(Math.min(path.length - 1, s + 120)) === 'eye';
    const place = before || s < this.mouth + 60 ? 0 : eye ? 1 : 2;
    if (place !== this.moonPlace) {
      this.moonPlace = place;
      if (place === 0) this.moonAt(0, -22, 34);
      else if (place === 1) this.moonAt(s + 260, -9, 36);
      else this.moonAt(path.length - 150, -17, 22);
    }
    this.key.set(0, 1, 0).multiplyScalar(0.8);
    const f = path.frame(s, this.frame);
    this.key.addScaledVector(v.set(f.tx, f.ty, f.tz), before ? -0.7 : 0.45).addScaledVector(v.set(f.rx, f.ry, f.rz), 0.3 * Math.sin(s * 0.004));
    if (open > 0.2) this.key.lerp(G.uMoonDir.value, 0.6);
    this.tunnel.update(s, dt, this.key.normalize());
    this.tunnel.group.visible = s < this.exit + 60;

    const sea = s > this.exit - 60;
    this.sea.mesh.visible = sea;
    if (sea) this.sea.update(camera, this.level);
    this.clouds.mesh.visible = s < this.mouth + 40 || s > this.exit - 260;
    if (this.clouds.mesh.visible) this.clouds.update(dt, camera);
    this.cushions.mesh.visible = this.band.near(s);
    if (this.cushions.mesh.visible) this.cushions.update(dt, camera);
    for (const mesh of this.fleet) mesh.visible = s > this.exit - 40;
    for (const beam of this.beams) beam.mesh.visible = beam.s > s - 60 && beam.s < s + 260;

    // Rain at the edge, hail in its hall, both sideways in the hurricane.
    const wet = after ? 0 : zone === 'maw' ? 0.85 : zone === 'hurricane' || zone === 'wall' ? 0.6 : zone === 'gallery' ? 0.3 : 0;
    this.wet = THREE.MathUtils.damp(this.wet, wet, 1.2, dt);
    this.ice = THREE.MathUtils.damp(this.ice, zone === 'hail' ? 1 : 0, 1.2, dt);
    this.rain.update(dt, this.wet, camera);
    this.hail.update(dt, this.ice, camera);

    this.flashes.uniforms.uFlashColor.value.lerp(this.flashTone.set(SPARKLE[zone] ?? '#b9b0ff'), 1 - Math.exp(-dt * 2));
    this.flashes.update(dt);
    for (const bolt of this.bolts) bolt.update(dt);
    this.nextFlash -= dt;
    const quiet = flight.challenge !== null || zone === 'eye' || zone === 'lull';
    if (this.nextFlash < 0) {
      this.nextFlash = (gentle ? 2.6 : zone === 'hurricane' || zone === 'maw' ? 0.5 : 0.9) + Math.random() * (quiet ? 4 : 1.8);
      if (!after) this.strike(s + 40 + Math.random() * 130, quiet ? 0.7 : zone === 'dark' ? 0.55 : Math.random() < 0.25 ? 1.7 : 1.05);
      else {
        this.at(s, (Math.random() - 0.5) * 260, 0, v).addScaledVector(w.set(f.tx, 0, f.tz), 120 + Math.random() * 200).setY(this.level - 8);
        this.flashes.fire(v, gentle ? 0.4 : 1.1, gentle ? 2.4 : 0.8);
      }
    }
    this.nextRumble -= dt;
    if (this.nextRumble < 0 && !quiet) {
      this.nextRumble = 3.5 + Math.random() * 4;
      this.c.sound(Math.random() < 0.5 ? 'thunder_a' : 'thunder_b', { gain: 0.12 + Math.random() * 0.1, rate: 0.7 + Math.random() * 0.2, pan: Math.random() - 0.5 });
    }
    this.band.update(t, flight, this.sparks);
    this.whirl.update(dt, t, s, camera);
    this.storks.update(t, s);
    this.shine(s);
  }
  private starry = false;
  private moonPlace = 0;
  private wet = 0;
  private ice = 0;

  /** The nearest ball lightnings light up the cloud. */
  private shine(s: number): void {
    const near: { object: THREE.Object3D; e: Entity }[] = [];
    for (const orb of this.orbs) {
      if (orb.e.s < s - 30 || (!orb.object.parent?.parent && orb.e.s < s)) this.orbs.delete(orb);
      else if (orb.e.s < s + 180 && orb.object.parent?.parent?.visible) near.push(orb);
    }
    near.sort((a, b) => a.e.s - b.e.s);
    this.orbLamps.forEach((lamp, i) => {
      const orb = near[i];
      if (orb) orb.object.getWorldPosition(lamp.position);
      else lamp.position.set(0, -9999, 0);
    });
  }

  // For the band and the whirl.
  get context(): SceneryContext {
    return this.c;
  }

  get cloud(): CloudTunnel {
    return this.tunnel;
  }

  place(s: number, x: number, y: number, out = new THREE.Vector3()): THREE.Vector3 {
    return this.at(s, x, y, out);
  }

  shining(position: THREE.Vector3, color: string, radius: number, power: number, halo: number): void {
    this.lamp(position, color, radius, power, 0.2, halo);
  }

  put(model: string, s: number, place: THREE.Matrix4): void {
    this.scatter.add(model, s, place);
  }

  override dispose(): void {
    super.dispose();
    this.tunnel.dispose();
    this.band.dispose();
    this.whirl.dispose();
    this.storks.dispose();
    for (const mesh of this.fleet) mesh.dispose();
    this.c.sky.mesh.visible = true;
  }
}

// ----------------------------------------------------------------------------- ball lightning

/** As large as what hurts; the shader makes it wider for the light around it. */
const ORB = new THREE.PlaneGeometry(2.04, 2.04);
ORB.userData.shared = true;
let plasmaMaterial: THREE.ShaderMaterial | null = null;

/** A ball of light with veins of lightning on its skin. The bright rim is exactly as large as what hurts. */
function plasma(): THREE.ShaderMaterial {
  return (plasmaMaterial ??= new THREE.ShaderMaterial({
    uniforms: shared(),
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    vertexShader: /* glsl */ `
      varying vec2 vP; varying vec3 vC;
      void main() {
        vP = position.xy * 2.157; vC = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
        vec4 m = viewMatrix * vec4(vC, 1.0);
        m.xy += vP * length(modelMatrix[0].xyz);
        gl_Position = projectionMatrix * m;
      }`,
    fragmentShader: /* glsl */ `
      varying vec2 vP; varying vec3 vC;
      ${GLSL_SHARED}
      ${GLSL_NOISE}
      ${GLSL_HAZE}
      float vein(vec3 p) { float n = noise3(p) * 0.65 + noise3(p * 2.3 + 5.0) * 0.35; return pow(max(1.0 - abs(n - 0.5) * 7.0, 0.0), 3.0); }
      void main() {
        float r = length(vP), seed = dot(vC, vec3(0.13, 0.07, 0.17));
        float t = uTime * 1.3 + seed;
        vec3 c = vec3(0.0); float a = 0.0;
        if (r < 1.02) {
          float z = sqrt(max(1.0 - r * r, 0.0));
          vec3 n = vec3(vP, z);
          float co = cos(t * 0.7), si = sin(t * 0.7);
          vec3 q = vec3(n.x * co + n.z * si, n.y, n.z * co - n.x * si);
          vec3 back = vec3(-n.x * co + n.z * si, n.y, -n.z * co - n.x * si);
          float veins = vein(q * 2.1 + vec3(0.0, t * 0.9, 0.0)) + 0.5 * vein(back * 2.1 - vec3(0.0, t * 0.8, 0.0));
          float rim = smoothstep(0.62, 0.98, r) * smoothstep(1.02, 0.97, r);
          float core = exp(-r * r * 9.0);
          c = vec3(0.05, 0.16, 0.42) * (0.5 + z * 0.5) + vec3(0.5, 0.95, 1.5) * veins * 1.25 + vec3(0.35, 0.85, 1.35) * rim * 1.15 + vec3(1.1, 1.25, 1.45) * core * (0.85 + 0.15 * sin(t * 13.0));
          a = smoothstep(1.02, 0.97, r) * (0.42 + 0.3 * rim);
        }
        // Light around it, and short sparks that lick outwards.
        float angle = atan(vP.y, vP.x);
        float lick = pow(texture2D(uNoise, vec2(angle * 0.32 + seed, t * 0.21)).g, 3.0) * smoothstep(1.0 + 1.1 * texture2D(uNoise, vec2(angle * 0.5 - t * 0.1, seed)).r, 0.95, r) * step(0.98, r);
        c += vec3(0.22, 0.6, 1.1) * (exp(-max(r - 0.9, 0.0) * 3.2) * 0.42 + lick * 2.2) * smoothstep(2.2, 1.5, r);
        vec3 dir = normalize(vC - cameraPosition);
        float haze = hazeAmount(cameraPosition, dir, distance(vC, cameraPosition)) * 0.45;
        gl_FragColor = vec4(c, a) * (1.0 - haze);
      }`,
  }));
}

// ------------------------------------------------------------------------------- the drummers

interface Drummer {
  s: number;
  root: THREE.Matrix4;
  side: number;
}

/** Mosquitoes on ledges of cloud beat the kettledrums, in time with the bolts. One conducts, and is very pleased with himself. */
class Band {
  readonly group = new THREE.Group();
  readonly cushions: Puff[] = [];
  private readonly drummers: Drummer[] = [];
  private readonly parts: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private readonly sticks: { mesh: THREE.InstancedMesh; matrix: THREE.Matrix4 }[] = [];
  private readonly conductor: { root: THREE.Object3D; s: number; baton: THREE.Object3D; wings: THREE.Object3D[] } | null = null;
  private beat = -1;

  constructor(home: ThunderScenery, rng: Random) {
    const { level, path, assets } = home.context;
    const p = new THREE.Vector3();
    level.sections.forEach((section, i) => {
      if (section.zone !== 'drums') return;
      const start = path.starts[i] as number;
      let k = 0;
      for (let s = start + 46; s < start + section.length - 30; s += 41, k++) {
        const side = k % 2 ? 1 : -1;
        const f = path.frame(s);
        const y = -f.height - 1.2 + (k % 3) * 1.5;
        home.place(s, side * (f.width + 9.5), y, p);
        // They look at the way, and towards the one who comes.
        const turn = -path.heading(s) - side * 1.02;
        const root = transform(p.x, p.y, p.z, turn, 1.35);
        home.put('kettledrum', s, root);
        this.drummers.push({ s, root, side });
        for (let n = 0; n < 9; n++) {
          const a = rng.range(0, 6.3);
          const r = rng.range(0, 6.5);
          this.cushions.push({ p: new THREE.Vector3(p.x + Math.cos(a) * r, p.y - rng.range(2.2, 4.6), p.z + Math.sin(a) * r), size: rng.range(3.4, 5.6), lift: rng.range(0.35, 1) });
        }
        home.shining(p.clone().add(w.set(0, 7, 0)), '#ffb070', 30, 0.9, 0);
      }
    });
    if (this.drummers.length === 0) return;
    for (const [model, times, into] of [['mosquito', 1, this.parts], ['drumstick', 2, this.sticks]] as const) {
      for (const part of assets.parts(model)) {
        const mesh = new THREE.InstancedMesh(part.geometry, gearMaterial(materialName(part.material), 'actor'), this.drummers.length * times);
        mesh.frustumCulled = false;
        this.group.add(mesh);
        into.push({ mesh, matrix: part.matrix });
      }
    }
    const first = this.drummers[0] as Drummer;
    this.conductor = this.makeConductor(home, first.s + 6);
  }

  private makeConductor(home: ThunderScenery, s: number): Band['conductor'] {
    const { assets, path } = home.context;
    const root = assets.clone('captain_b');
    root.position.set(0, 0, 0);
    root.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = gearMaterial(materialName(node.material), 'actor');
    });
    const holder = new THREE.Group();
    const f = path.frame(s);
    home.place(s, f.width + 5.5, 4.2, holder.position);
    holder.rotation.y = -path.heading(s) - 0.62;
    holder.scale.setScalar(2.1);
    const baton = assets.clone('drumstick');
    baton.traverse((node) => {
      if (node instanceof THREE.Mesh) node.material = gearMaterial(materialName(node.material), 'actor');
    });
    baton.position.set(-1.35, -0.1, 0.85);
    baton.scale.setScalar(1.15);
    holder.add(root, baton);
    this.group.add(holder);
    for (let n = 0; n < 8; n++) this.cushions.push({ p: holder.position.clone().add(new THREE.Vector3(Math.cos(n * 2.4) * n * 0.5, -5.4 - (n % 3) * 0.9, Math.sin(n * 2.4) * n * 0.5)), size: 3.4 + (n % 3), lift: 0.4 + (n % 4) * 0.2 });
    const wings = ['l', 'r'].map((side) => root.getObjectByName(`captain_b_wing_${side}`)).filter((o): o is THREE.Object3D => o !== undefined);
    return { root: holder, s, baton, wings };
  }

  near(s: number): boolean {
    const first = this.drummers[0];
    const last = this.drummers[this.drummers.length - 1];
    return first !== undefined && last !== undefined && s > first.s - 260 && s < last.s + 30;
  }

  update(t: number, flight: Flight, sparks: Sparks): void {
    this.group.visible = this.near(flight.s);
    if (!this.group.visible) return;
    // Four beats while the bolts run once from side to side.
    const time = flight.now / 0.4;
    const beat = Math.floor(time);
    const part = time - beat;
    const struck = beat !== this.beat;
    this.beat = beat;
    this.drummers.forEach((drummer, i) => {
      const hop = Math.abs(Math.sin((time * Math.PI) / 2 + i)) * 0.14;
      // Upright behind the drum, the legs on its edge.
      helper.position.set(0, 3.35 + hop, -1.5);
      helper.rotation.set(-0.85 + 0.12 * Math.sin(time * Math.PI + i), 0.16 * Math.sin(t * 1.7 + i), 0);
      helper.scale.setScalar(2.3);
      helper.updateMatrix();
      const body = matrix.multiplyMatrices(drummer.root, helper.matrix).clone();
      for (const { mesh, matrix: local } of this.parts) mesh.setMatrixAt(i, matrix.multiplyMatrices(body, local));
      for (const [k, side] of [-1, 1].entries()) {
        // Left and right in turns; a stick falls quickly and rises slowly.
        const mine = (beat + k + i) % 2 === 0;
        const lift = mine ? (part < 0.25 ? 1 - part * 4 : 0) + (part > 0.25 ? 0.25 * Math.sin((part - 0.25) * 4.2) : 0) : Math.min(1, part * 1.3 + 0.1);
        helper.position.set(side * 0.62, 3.0 + lift * 0.25, -0.75);
        helper.rotation.set(-1.02 - lift * 1.05, side * -0.22, 0, 'YXZ');
        helper.scale.setScalar(1);
        helper.updateMatrix();
        const stick = matrix.multiplyMatrices(drummer.root, helper.matrix).clone();
        for (const { mesh, matrix: local } of this.sticks) mesh.setMatrixAt(i * 2 + k, matrix.multiplyMatrices(stick, local));
      }
      if (struck && drummer.s > flight.s && drummer.s < flight.s + 110) {
        v.set(0, 2.45, 0.1).applyMatrix4(drummer.root);
        sparks.burst({ position: v, count: 4, colors: ['#ffe08a', '#ff9ad0', '#ffffff'], spread: 5, size: 0.34, life: 0.6, gravity: 5, power: 1 }, t);
      }
    });
    for (const { mesh } of [...this.parts, ...this.sticks]) mesh.instanceMatrix.needsUpdate = true;
    const { conductor } = this;
    if (conductor) {
      conductor.root.visible = conductor.s > flight.s - 20;
      const swing = Math.sin((time * Math.PI) / 2);
      conductor.root.rotation.z = 0.07 * swing;
      conductor.baton.rotation.set(-2.3 + 0.5 * Math.abs(swing), 0, 0.75 * swing);
      conductor.baton.position.y = 0.2 + 0.25 * Math.abs(swing);
      conductor.wings.forEach((wing, i) => (wing.rotation.z = (i ? -1 : 1) * Math.sin(t * 38) * 0.35));
    }
  }

  dispose(): void {
    for (const { mesh } of [...this.parts, ...this.sticks]) mesh.dispose();
  }
}
