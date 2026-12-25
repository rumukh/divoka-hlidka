import * as THREE from 'three';

import { fbm, smooth } from '../../core/noise';
import { Random } from '../../core/rng';
import type { Flight } from '../../game/flight';
import type { Entity } from '../../game/types';
import { mistField } from '../air';
import { type Glow, glowField, Sparks } from '../effects';
import { G } from '../globals';
import { blendMood, LevelScenery, type Mood, ribbon, type RibbonPart, type SceneryContext } from '../scenery';
import { transform } from '../scatter';
import { dress, surface } from '../surface';
import { Water } from '../water';

/** Level 2: Kuňkal Pond. Low flight over dark water with the moon in it. */

const MOODS: Record<string, Mood> = {
  open: { ambientTop: '#34559e', ambientBottom: '#132446', moon: '#b4cbff', moonPower: 1.25, hazeLow: '#1f4a86', hazeHigh: '#0c1a48', hazeMoon: '#5f86c4', haze: 0.0034, mist: 0.011, mistHeight: 0, mistFall: 0.11, exposure: 1.1 },
  willow: { ambientTop: '#2f6a86', ambientBottom: '#12302e', moon: '#a8d8f0', moonPower: 1.0, hazeLow: '#1c5a68', hazeHigh: '#0c2a40', hazeMoon: '#4f94a4', haze: 0.0062, mist: 0.016, mistHeight: 0, mistFall: 0.1, exposure: 1.18 },
  deep: { ambientTop: '#3a4a9e', ambientBottom: '#161a48', moon: '#a9b8ff', moonPower: 1.1, hazeLow: '#28408c', hazeHigh: '#101644', hazeMoon: '#6678c8', haze: 0.0044, mist: 0.02, mistHeight: 0, mistFall: 0.09, exposure: 1.12 },
};
const MOOD_OF: Record<string, string> = { shore: 'open', reeds: 'open', open: 'open', lilies: 'open', willow: 'willow', mill: 'willow', deep: 'deep', rise: 'open' };

/** Half width of the water in each part. */
const WATER: Record<string, number> = { shore: 20, reeds: 38, open: 120, lilies: 95, willow: 27, mill: 46, deep: 150, rise: 150 };

const COLUMNS = [-420, -330, -260, -205, -165, -132, -106, -86, -70, -57, -46, -37, -29, -22, -15, -8, 0, 8, 15, 22, 29, 37, 46, 57, 70, 86, 106, 132, 165, 205, 260, 330, 420];

export class PondScenery extends LevelScenery {
  private readonly level = 0;
  private readonly water: Water;
  private readonly banks: RibbonPart[];
  private readonly widths: number[] = [];
  private readonly wheel: THREE.Object3D | null = null;
  /** `bends`: the swaying of the body, one uniform for each of its materials. */
  private readonly fish: { root: THREE.Object3D; bends: ReadonlySet<THREE.IUniform<THREE.Vector4>>; t: number; from: THREE.Vector3; side: THREE.Vector3; ahead: THREE.Vector3 };
  private readonly drops = new Sparks(900);
  private readonly frogs: { root: THREE.Object3D; base: THREE.Vector3; phase: number; jump: number }[] = [];
  private readonly flies: { root: THREE.Object3D; base: THREE.Vector3; phase: number }[] = [];
  private splashes = 0;
  /** Seconds until the wings may splash again (sound). */
  private wet = 0;

  constructor(context: SceneryContext) {
    super(context, 60, 430, 105);
    const { path, quality, assets } = context;
    // Width of the water, smoothed.
    for (let s = 0; s <= path.length + 200; s += 10) this.widths.push(WATER[this.zone(Math.min(s, path.length - 1))] ?? 40);
    for (let pass = 0; pass < 2; pass++) {
      const copy = [...this.widths];
      for (let i = 0; i < copy.length; i++) {
        let sum = 0;
        for (let k = -4; k <= 4; k++) sum += copy[Math.min(copy.length - 1, Math.max(0, i + k))] as number;
        this.widths[i] = sum / 9;
      }
    }
    const height = (s: number, x: number): number => this.ground(s, x);
    this.banks = ribbon(path, { from: -60, to: path.length + 320, step: 9, columns: COLUMNS, height, tint: bankTint });
    for (const part of this.banks) this.group.add(part.mesh);

    const surfaceParts = ribbon(path, {
      from: -60,
      to: path.length + 320,
      step: 14,
      columns: COLUMNS,
      height: () => this.level,
      chunk: 1e6,
      extra: { name: 'aDepth', value: (s, x) => Math.max(0, this.level - height(s, x)) },
    });
    this.water = new Water((surfaceParts[0] as RibbonPart).mesh.geometry, this.level, { deep: '#05202e', shallow: '#1d6a55', foam: '#d8f0ff', scale: 0.03, waves: 0.42, flow: 0.08 }, quality.mirror);
    this.group.add(this.water.mesh);

    const rng = new Random('pond');
    this.plant(rng);
    this.float(rng);
    this.lights(rng);

    if (assets.has('mill')) {
      const s = this.zoneStart('mill') + 190;
      const x = 44;
      const p = this.at(s, x, 0);
      const mill = this.model('mill');
      mill.position.set(p.x, this.ground(s, x) + 0.6, p.z);
      mill.rotation.y = -path.heading(s) - Math.PI / 2;
      mill.scale.setScalar(1.25);
      this.group.add(mill);
      context.shadow.add(mill);
      this.wheel = mill.getObjectByName('mill_wheel') ?? null;
      // A fence along the bank, and a signpost where the path to the mill begins.
      for (let i = 0; i < 7; i++) {
        const at = s - 78 + i * 7.8;
        const bank = this.halfWidth(at) + 8;
        const q = this.spot(at, bank, 0.1);
        this.scatter.add('fence', at, transform(q.x, q.y, q.z, -path.heading(at) + Math.PI / 2, 1.2));
      }
      const post = this.spot(s - 88, this.halfWidth(s - 88) + 5, 0.1);
      this.scatter.add('signpost', s - 88, transform(post.x, post.y, post.z, -path.heading(s) - 0.5, 1.5));
      for (const [dx, dy, dz] of [[-6, 9, 4], [-7, 6, -5], [-5, 15, 0]] as const) this.lamp(new THREE.Vector3(p.x + dx, dy + 3, p.z + dz), '#ffb25a', 34, 1.2, 0.15, 6);
    }

    const root = new THREE.Group();
    if (assets.has('catfish')) root.add(dress(assets.clone('catfish'), 'bend'));
    root.children[0]?.position.set(0, 0, 0);
    // The jaw hangs on the head, which does not sway: it stays stiff, only a little lower.
    const jaw = root.getObjectByName('catfish_jaw');
    if (jaw) jaw.position.y = 1.45;
    jaw?.traverse((n) => {
      if (n instanceof THREE.Mesh) n.material = surface((n.material as THREE.ShaderMaterial).name);
    });
    const bends = new Set<THREE.IUniform<THREE.Vector4>>();
    root.traverse((n) => {
      const bend = n instanceof THREE.Mesh ? (n.material as THREE.ShaderMaterial).uniforms.uBendWave : undefined;
      if (bend) bends.add(bend as THREE.IUniform<THREE.Vector4>);
    });
    root.visible = false;
    root.scale.setScalar(1.15);
    this.group.add(root, this.drops.mesh);
    this.fish = { root, bends, t: -1, from: new THREE.Vector3(), side: new THREE.Vector3(), ahead: new THREE.Vector3() };

    this.finish();
    context.sky.mesh.visible = true;
    context.sky.look({ zenith: '#060b2a', middle: '#123064', horizon: '#2f6a9c', milky: '#7fb0ff', auroraA: '#35ffb8', auroraB: '#4d8dff', aurora: 0.28, stars: 1, clouds: 0.5, moonSize: 0.12 });
    this.moonAt(this.zoneStart('open') + 200, 7, 15);
    blendMood(MOODS.open as Mood, 1, context.post);
  }

  private halfWidth(s: number): number {
    const i = Math.min(this.widths.length - 1.001, Math.max(0, s / 10));
    const k = Math.floor(i);
    return (this.widths[k] as number) + ((this.widths[k + 1] as number) - (this.widths[k] as number)) * (i - k);
  }

  /** Height of the ground: a hollow filled with water, banks, meadows and wooded hills. */
  private ground(s: number, x: number): number {
    const w = this.halfWidth(s) * (1 + 0.35 * fbm(s * 0.013, x > 0 ? 4 : 9, 0, 3));
    const d = Math.abs(x) - w;
    const f = this.c.path.frame(s, this.frame);
    const u = f.px * 0.02 + x * 0.011;
    const v = f.pz * 0.02;
    let h = -7 + 9.5 * smooth(-16, 12, d);
    h += smooth(6, 60, d) * (3 + 6 * fbm(u, 0, v, 3));
    h += smooth(60, 330, d) * (46 + 40 * fbm(u * 0.5, 3, v * 0.5, 3));
    return h + 0.5 * fbm(u * 6, 1, v * 6, 2);
  }

  private spot(s: number, x: number, sink = 0.3): THREE.Vector3 {
    const f = this.c.path.frame(s, this.frame);
    const l = Math.hypot(f.rx, f.rz) || 1;
    return new THREE.Vector3(f.px + (f.rx / l) * x, this.ground(s, x) - sink, f.pz + (f.rz / l) * x);
  }

  private plant(rng: Random): void {
    const { path, quality } = this.c;
    const tone = new THREE.Color();
    const end = path.length + 260;
    // Heroes along the banks: willows, oaks, birches.
    for (let s = -20; s < end; s += 9) {
      const zone = this.zone(Math.min(Math.max(s, 0), path.length - 1));
      const w = this.halfWidth(s);
      for (const side of [-1, 1]) {
        if (!rng.chance((zone === 'willow' ? 0.95 : 0.5) * Math.min(1.1, quality.density + 0.2))) continue;
        const x = side * (w + rng.range(zone === 'willow' ? -3 : 4, zone === 'willow' ? 9 : 34));
        // Room for the mill.
        if (zone === 'mill' && x > 25 && Math.abs(s - this.zoneStart('mill') - 190) < 34) continue;
        const kind = zone === 'willow' ? (rng.chance(0.86) ? 'willow' : 'birch') : rng.pick(['willow', 'oak', 'oak', 'birch', 'spruce']);
        const model = { willow: rng.pick(['willow_a', 'willow_b']), oak: rng.pick(['oak_a', 'oak_b']), birch: 'birch_a', spruce: rng.pick(['spruce_a', 'spruce_b']) }[kind] as string;
        const p = this.spot(s + rng.range(-4, 4), x, 0.5);
        tone.setHSL(0.27 + rng.range(-0.04, 0.05), 0.12, 0.92);
        this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.85, 1.2)), { far: `${kind}_lod`, color: tone.clone() });
      }
    }
    // The wood behind.
    const wood = Math.round((end / 9) * 5 * quality.density);
    for (let i = 0; i < wood; i++) {
      const s = rng.range(-20, end);
      const w = this.halfWidth(s);
      const x = (rng.chance(0.5) ? 1 : -1) * (w + 26 + rng.next() ** 1.4 * 210);
      if (Math.abs(x) > 400) continue;
      const p = this.spot(s, x, 0.7);
      const far = Math.abs(x) - w > 90;
      const spruce = rng.chance(0.6);
      const model = far ? (spruce ? 'spruce_far' : 'round_far') : spruce ? 'spruce_lod' : rng.pick(['oak_lod', 'birch_lod', 'linden_lod']);
      this.scatter.add(model, Math.max(0, s), transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.8, 1.4)));
    }
    // Undergrowth near the water.
    const low = Math.round((end / 9) * 11 * quality.density);
    for (let i = 0; i < low; i++) {
      const s = rng.range(0, end);
      const x = (rng.chance(0.5) ? 1 : -1) * (this.halfWidth(s) + rng.range(-3, 26));
      if (Math.abs(x) > 75) continue;
      const p = this.spot(s, x, 0.1);
      if (p.y < 0.15) continue;
      this.scatter.add(rng.pick(['grass_a', 'grass_b', 'grass_b', 'fern_a', 'bush_a', 'bush_b']), s, transform(p.x, p.y, p.z, rng.range(0, 6.3), rng.range(0.9, 1.7)));
    }
    // Reeds stand in shallow water.
    const reeds = Math.round((end / 9) * 8 * quality.density);
    for (let i = 0; i < reeds; i++) {
      const s = rng.range(0, end);
      const w = this.halfWidth(s);
      const x = (rng.chance(0.5) ? 1 : -1) * (w + rng.range(-13, 3));
      if (Math.abs(x) < 15 || Math.abs(x) > 130) continue;
      if (fbm(s * 0.03, x > 0 ? 2 : 7, 0, 2) < -0.2) continue;
      const p = this.spot(s, x, 0);
      if (p.y > 0.4 || p.y < -4) continue;
      this.scatter.add(rng.pick(['reeds_a', 'reeds_b', 'reeds_c']), s, transform(p.x, Math.max(-1.4, p.y), p.z, rng.range(0, 6.3), rng.range(0.9, 1.45)));
    }
    for (let i = 0; i < end / 26; i++) {
      const s = rng.range(0, end);
      const x = (rng.chance(0.5) ? 1 : -1) * (this.halfWidth(s) + rng.range(-7, 7));
      if (Math.abs(x) < 14) continue;
      const p = this.spot(s, x, 0.25);
      this.scatter.add(rng.pick(['stone_a', 'stone_b', 'stone_a', 'stump', 'log']), s, transform(p.x, Math.max(-0.6, p.y), p.z, rng.range(0, 6.3), rng.range(0.7, 1.3)));
    }
  }

  /** Lily pads, flowers, boats and frogs on the water. */
  private float(rng: Random): void {
    const { path, quality, assets } = this.c;
    const patches = Math.round((path.length / 46) * Math.max(0.6, quality.density));
    const tone = new THREE.Color();
    for (let i = 0; i < patches; i++) {
      const s = rng.range(20, path.length);
      const zone = this.zone(s);
      const w = this.halfWidth(s);
      const centre = (rng.chance(0.5) ? 1 : -1) * rng.range(6, Math.min(w - 8, 48));
      const n = zone === 'lilies' ? rng.int(8, 16) : rng.int(3, 8);
      for (let k = 0; k < n; k++) {
        const at = s + rng.range(-9, 9);
        const x = centre + rng.range(-9, 9);
        const p = this.spot(at, x);
        if (p.y > -0.7) continue;
        tone.setHSL(0.3 + rng.range(-0.05, 0.04), 0.2, 0.86 + rng.range(-0.1, 0.1));
        const pad = rng.pick(['lilypad_a', 'lilypad_a', 'lilypad_b', 'lilypad_c']);
        this.lay(pad, at, transform(p.x, 0.05, p.z, rng.range(0, 6.3), rng.range(0.8, 1.35)), tone);
        if (rng.chance(0.3)) {
          const flower = rng.pick(['lotus_a', 'lotus_a', 'lotus_b']);
          this.lay(flower, at, transform(p.x + rng.range(-2, 2), 0.12, p.z + rng.range(-2, 2), rng.range(0, 6.3), rng.range(1, 1.6)));
          this.glows.push({ position: new THREE.Vector3(p.x, 0.9, p.z), size: 2.6, color: new THREE.Color('#ff9fd0').multiplyScalar(0.22) });
        }
        if (this.frogs.length < 14 && assets.has('frog') && rng.chance(0.16) && Math.abs(x) < 34) {
          const root = this.model('frog');
          root.position.set(p.x, 0.25, p.z);
          root.rotation.y = -path.heading(at) + rng.range(-0.8, 0.8);
          root.scale.setScalar(rng.range(0.95, 1.35));
          root.userData.s = at;
          this.group.add(root);
          this.frogs.push({ root, base: root.position.clone(), phase: rng.range(0, 6), jump: -1 });
        }
      }
    }
    if (assets.has('boat')) {
      for (const [zone, at, x, turn] of [['open', 120, -26, 0.5], ['deep', 240, 34, -0.7]] as const) {
        const s = this.zoneStart(zone) + at;
        const p = this.spot(s, x);
        this.scatter.add('boat', s, transform(p.x, -0.15, p.z, turn, 1.15));
        this.lamp(new THREE.Vector3(p.x, 4.2, p.z), '#ffc06a', 26, 1.2, 0.25, 5);
      }
    }
    if (assets.has('pier')) {
      for (const [zone, at, side] of [['shore', 120, 1], ['mill', 60, -1]] as const) {
        const s = this.zoneStart(zone) + at;
        const x = side * (this.halfWidth(s) - 2);
        const p = this.spot(s, x);
        this.scatter.add('pier', s, transform(p.x, 0.4, p.z, -path.heading(s) - side * 1.57, 1.2));
        this.lamp(new THREE.Vector3(p.x, 4.4, p.z), '#ffc06a', 26, 1.1, 0.25, 5);
      }
    }
    if (assets.has('dragonfly')) {
      for (let i = 0; i < 12; i++) {
        const s = rng.range(80, path.length - 100);
        const root = this.model('dragonfly');
        // On both sides of the way: they fly around their place, and nothing may cross in front of an answer.
        const side = rng.range(-1, 1);
        const base = this.at(s, side * 7 + Math.sign(side) * 17, rng.range(-2, 4));
        root.scale.setScalar(1.1);
        root.userData.s = s;
        this.group.add(root);
        this.flies.push({ root, base, phase: rng.range(0, 6) });
      }
    }
  }

  /** Puts something on the water, unless the hero would fly through it. */
  private lay(model: string, s: number, place: THREE.Matrix4, color?: THREE.Color): void {
    if (this.inTheWay(model, s, place) < 0.5) this.scatter.add(model, s, place, color ? { color: color.clone() } : {});
  }

  private lights(rng: Random): void {
    const { path } = this.c;
    const flies: Glow[] = [];
    const count = Math.round(path.length * 0.2);
    for (let i = 0; i < count; i++) {
      const s = rng.range(0, path.length + 200);
      const w = this.halfWidth(s);
      const x = (rng.chance(0.5) ? 1 : -1) * rng.range(7, w + 40);
      const p = this.spot(s, x);
      flies.push({ position: new THREE.Vector3(p.x, Math.max(0, p.y) + rng.range(1.5, 11), p.z), size: rng.range(0.55, 1.1), color: new THREE.Color(rng.chance(0.8) ? '#d8ff6a' : '#ffd86a'), roam: 2.4, blink: 0.95 });
    }
    // In stretches, so that they are culled.
    for (let s = 0; s < path.length + 200; s += 200) {
      const near = flies.splice(0, Math.ceil(count / ((path.length + 200) / 200)));
      if (near.length) this.group.add(glowField(near, 1));
    }
    const mist = Array.from({ length: Math.round(path.length / 26) }, () => {
      const s = rng.range(0, path.length + 200);
      const x = rng.range(-1, 1) * (this.halfWidth(s) + 12);
      const p = this.spot(s, x);
      return { position: new THREE.Vector3(p.x, rng.range(1, 4), p.z), size: rng.range(14, 34) };
    });
    this.group.add(mistField(mist, '#86b4dc', 0.24));
    // A few warm lights on the banks give the eye something to hold on to.
    for (let s = 60; s < path.length; s += 110) {
      const x = (Math.round(s / 110) % 2 ? 1 : -1) * (this.halfWidth(s) + 3);
      if (Math.abs(x) > 60) continue;
      const p = this.spot(s, x, 0);
      if (this.c.assets.has('mushroom_b')) this.scatter.add('mushroom_b', s, transform(p.x, p.y, p.z, s, 0.8), { color: new THREE.Color('#8fffd8') });
      this.lamp(p.clone().setY(p.y + 2), '#7dffc8', 22, 0.8, 0.1, 6);
    }
  }

  /**
   * A log for places close to the camera: without the patches of moss, whose edges are hard, and with
   * mushrooms that glow only faintly, because they would be white spots.
   */
  private deadwood(): THREE.Object3D {
    const o = this.model('log');
    o.traverse((n) => {
      if (!(n instanceof THREE.Mesh)) return;
      const { name } = n.material as THREE.ShaderMaterial;
      if (name === 'bark') n.geometry = withoutMoss(n.geometry as THREE.BufferGeometry);
      if (name !== 'glow' && name !== 'cap') return;
      const soft = surface(name, 'faint');
      (soft.uniforms.uTint as THREE.IUniform<THREE.Color>).value.set(name === 'glow' ? '#4a6a58' : '#8a9a86');
      n.material = soft;
    });
    return o;
  }

  override obstacle(e: Entity): THREE.Object3D | null {
    const f = this.c.path.frame(e.s, this.frame);
    const holder = new THREE.Group();
    const surfaceY = this.level - f.py;
    if (e.look === 'log') {
      const o = this.deadwood();
      o.scale.set((f.width * 2 + 10) / 16, e.radius / 0.9, e.radius / 0.9);
      // Turned so that the moss faces the player and the broken branch does not bar the way above.
      o.rotation.x = Math.PI / 2;
      o.position.z = (-1.1 * e.radius) / 0.9;
      holder.add(o);
      return holder;
    }
    if (e.look === 'stone') {
      const o = this.model('stone_b');
      const tall = e.high - surfaceY + 0.8;
      o.scale.set(e.radius / 1.6, tall / 1.7, e.radius / 1.6);
      o.position.y = surfaceY - 0.8;
      o.rotation.y = e.phase;
      holder.add(o);
      return holder;
    }
    // A dead trunk standing in the water.
    const o = this.deadwood();
    const tall = e.high - surfaceY + 3;
    o.rotation.z = Math.PI / 2;
    o.scale.set(tall / 16, e.radius / 0.95, e.radius / 0.95);
    // The middle of the trunk lies above the origin of the model.
    o.position.set((1.1 * e.radius) / 0.95, surfaceY - 2 + tall / 2, 0);
    const turn = new THREE.Group();
    turn.add(o);
    // The broken branches point at the player, more or less: beside the trunk the way is free.
    turn.rotation.y = Math.PI / 2 + (e.phase - Math.PI) * 0.1;
    holder.add(turn);
    return holder;
  }

  override cue(name: string, flight: Flight): void {
    if (name === 'fish' && this.fish.root.children.length > 0) {
      const f = this.c.path.frame(flight.s + 74, this.frame);
      this.fish.from.set(f.px, this.level, f.pz);
      this.fish.side.set(f.rx, 0, f.rz).normalize();
      this.fish.ahead.set(f.tx, 0, f.tz).normalize();
      this.fish.t = 0;
      this.fish.root.visible = true;
    }
    if (name === 'frogs') {
      for (const frog of this.frogs) {
        const ahead = (frog.root.userData.s as number) - flight.s;
        if (ahead > 0 && ahead < 200) frog.jump = -ahead * 0.01;
      }
    }
  }

  private splash(at: THREE.Vector3, size: number): void {
    const now = G.uTime.value;
    this.drops.burst({ position: at, count: Math.round(70 * size), velocity: new THREE.Vector3(0, 11 * size, 0), colors: ['#ffffff', '#a8d4ff', '#d8f4ff'], spread: 9 * size, size: 0.32 * size, life: 1.3, gravity: 17, radius: 3 * size, power: 0.9 }, now);
    this.drops.burst({ position: at, count: Math.round(34 * size), velocity: new THREE.Vector3(0, 6 * size, 0), colors: ['#8fc4ff', '#ffffff'], spread: 6 * size, size: 1.2 * size, life: 0.9, gravity: 9, radius: 4 * size, power: 0.25 }, now);
    for (let i = 0; i < 3; i++) this.water.ripple(at.x + (Math.random() - 0.5) * 5, at.z + (Math.random() - 0.5) * 5, 1.6 * size, now + i * 0.18);
  }

  override update(dt: number, flight: Flight, camera: THREE.PerspectiveCamera): void {
    super.update(dt, flight, camera);
    const { s } = flight;
    const mood = MOODS[MOOD_OF[this.zone(s + 15)] ?? 'open'] as Mood;
    blendMood(mood, 1 - Math.exp(-dt * 0.8), this.c.post);
    for (const part of this.banks) part.mesh.visible = part.end > s - 60 && part.start < s + 640;
    const t = G.uTime.value;

    // The wings touch the water.
    const f = this.c.path.frame(s, this.frame);
    const height = f.py + flight.y * f.uy - this.level;
    this.splashes -= dt * (flight.speed / 20);
    this.wet = Math.max(0, this.wet - dt);
    if (height < 2.2 && this.splashes < 0) {
      this.splashes = 0.13;
      if (this.wet === 0) {
        this.wet = 0.7;
        this.c.sound('splash_s', { gain: 0.22, rate: 0.9 + Math.random() * 0.3 });
      }
      const x = f.px + f.rx * flight.x;
      const z = f.pz + f.rz * flight.x;
      this.water.ripple(x, z, 0.9, t);
      this.drops.burst({ position: this.v.set(x, this.level + 0.1, z), count: 5, velocity: new THREE.Vector3(0, 3.4, 0), colors: ['#ffffff', '#bfe0ff'], spread: 2.6, size: 0.2, life: 0.6, gravity: 11, power: 0.9 }, t);
    }

    if (this.wheel) this.wheel.rotation.x -= dt * 0.75;
    for (const frog of this.frogs) {
      const far = Math.abs((frog.root.userData.s as number) - s) > 190;
      frog.root.visible = !far;
      if (far) continue;
      const croak = Math.max(0, Math.sin(t * 1.7 + frog.phase)) ** 6;
      const throat = frog.root.getObjectByName('frog_throat');
      throat?.scale.setScalar(1 + croak * 0.55);
      const blink = (t * 0.27 + frog.phase) % 1;
      const lids = frog.root.getObjectByName('frog_lids');
      if (lids) lids.rotation.x = blink < 0.06 ? Math.sin((blink / 0.06) * Math.PI) * 2.6 : 0;
      frog.root.position.y = frog.base.y + Math.sin(t * 1.3 + frog.phase) * 0.05;
      if (frog.jump > -5 && frog.jump !== -1) {
        frog.jump += dt * 1.25;
        if (frog.jump > 0 && frog.jump < 1) {
          frog.root.position.y += Math.sin(frog.jump * Math.PI) * 5.5;
          frog.root.rotation.x = -Math.cos(frog.jump * Math.PI) * 0.55;
        } else if (frog.jump >= 1) {
          frog.jump = -1;
          frog.root.rotation.x = 0;
          this.water.ripple(frog.base.x, frog.base.z, 1, t);
          this.c.sound('splash_s', { gain: 0.5, rate: 0.85 + Math.random() * 0.3 });
        }
      }
    }
    for (const fly of this.flies) {
      const near = Math.abs((fly.root.userData.s as number) - s) < 160;
      fly.root.visible = near;
      if (!near) continue;
      const q = t * 0.9 + fly.phase;
      fly.root.position.set(fly.base.x + Math.sin(q) * 5 + Math.sin(q * 3.1) * 1.2, fly.base.y + Math.sin(q * 1.7) * 1.3, fly.base.z + Math.cos(q * 0.8) * 5);
      fly.root.rotation.y = q + Math.PI / 2;
      const a = fly.root.getObjectByName('dragonfly_wings_a');
      const b = fly.root.getObjectByName('dragonfly_wings_b');
      if (a) a.rotation.z = Math.sin(t * 60 + fly.phase) * 0.35;
      if (b) b.rotation.z = Math.sin(t * 60 + fly.phase + 1.6) * 0.35;
    }
    this.leap(dt, t);
  }

  /** Old Whiskers jumps over the path in a high arc. */
  private leap(dt: number, t: number): void {
    const { fish } = this;
    if (fish.t < 0) return;
    const before = fish.t;
    fish.t += dt / 2.7;
    const k = fish.t;
    const across = (k - 0.5) * 2;
    const high = Math.max(-14, LEAP * (1 - across * across * 1.25) - 1);
    fish.root.position.copy(fish.from).addScaledVector(fish.side, across * 42).addScaledVector(fish.ahead, -k * 26);
    fish.root.position.y = high;
    const slope = Math.atan2(-LEAP * 1.25 * 2 * across, 42);
    fish.root.quaternion.setFromUnitVectors(FORWARD, this.v.copy(fish.side).multiplyScalar(Math.cos(slope)).addScaledVector(UP, Math.sin(slope)).normalize());
    fish.root.rotateZ(Math.sin(k * 3.1) * 0.35);
    for (const bend of fish.bends) bend.value.set(0.22, t * 7, 1.1, -0.35);
    const jaw = fish.root.getObjectByName('catfish_jaw');
    if (jaw) jaw.rotation.x = 0.35 + Math.sin(t * 6) * 0.12;
    if (Math.random() < dt * 60) this.drops.burst({ position: this.v.copy(fish.root.position).add(this.w.set((Math.random() - 0.5) * 9, -1.5, (Math.random() - 0.5) * 9)), count: 2, colors: ['#ffffff', '#bfe0ff'], spread: 2, size: 0.32, life: 1.1, gravity: 13, power: 0.9 }, t);
    for (const [at, side] of [[0.055, -1], [0.95, 1]] as const) {
      if (before < at && k >= at) this.splash(this.v.copy(fish.from).addScaledVector(fish.side, side * 38).addScaledVector(fish.ahead, -at * 26).setY(this.level), 1.6);
    }
    if (k > 1.15) {
      fish.t = -1;
      fish.root.visible = false;
    }
  }
  private readonly w = new THREE.Vector3();

  before(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera): void {
    this.reflect(() => this.water.mirror(renderer, scene, camera));
  }

  override dispose(): void {
    super.dispose();
    this.water.dispose();
  }
}
const FORWARD = new THREE.Vector3(0, 0, 1);
const UP = new THREE.Vector3(0, 1, 0);
/** Height of the catfish's leap; higher, and he would leave the picture at the top. */
const LEAP = 11;

const bare = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** The same shape without its moss, a shell of green faces around the bark. */
function withoutMoss(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const found = bare.get(geometry);
  if (found) return found;
  const color = geometry.getAttribute('color');
  const index = geometry.index as THREE.BufferAttribute;
  const green = (i: number): boolean => color.getY(i) > 1.25 * Math.max(color.getX(i), color.getZ(i));
  const kept: number[] = [];
  for (let i = 0; i < index.count; i += 3) {
    const face = [index.getX(i), index.getX(i + 1), index.getX(i + 2)];
    if (!face.every(green)) kept.push(...face);
  }
  const made = geometry.clone();
  made.setIndex(kept);
  bare.set(geometry, made);
  return made;
}

const meadow = new THREE.Color('#4c8a50');
const lush = new THREE.Color('#6fa04a');
const mud = new THREE.Color('#5c5244');
const shore = new THREE.Color('#8a7c62');
const out = new THREE.Color();
function bankTint(x: number, y: number, z: number, slope: number): THREE.Color {
  out.copy(meadow).lerp(lush, fbm(x * 0.03, 0, z * 0.03, 3) * 0.5 + 0.5);
  out.lerp(shore, smooth(1.4, 0.2, y));
  out.lerp(mud, smooth(0.1, -1.5, y));
  out.lerp(mud, smooth(0.25, 0.5, slope) * 0.5);
  return out;
}
