import * as THREE from 'three';

import { Random } from '../../../core/rng';
import type { Land } from '../../../round/land';
import type { Round } from '../../../round/round';
import { mistField } from '../../air';
import { place } from '../../place';
import { surface } from '../../surface';
import { join } from '../shapes';
import { Burst } from './brook-dam';
import { pole } from './brook-kit';
import { type Fall, type Flow, waterfalls } from './brook-water';

/** The new dam breaks: it creaks, it leaks, it bursts, and the flood runs down the gorge in front of her. */

/** Units per second of the front of the flood, and how far it keeps ahead of her. */
const FAST = 40;
const AHEAD = 27;
const FLOATS = 26;

export interface FloodPlace {
  land: Land;
  /** Way positions: the edge of the dam, where the flood falls into the last lake, and the water below it. */
  dam: number;
  brink: number;
  group: THREE.Group;
  flow: Flow;
  sound(id: string, options?: { gain?: number; delay?: number; rate?: number }): void;
}

export class Flood {
  /** How much the ground trembles, 0 to 1. */
  tremble = 0;
  private stage: 'whole' | 'creaks' | 'leaks' | 'broken' = 'whole';
  private t = 0;
  private front = -1000;
  private readonly sides: Burst;
  private readonly middle: Burst;
  private readonly leaks: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly torrents: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly plunge: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private readonly spray: THREE.Mesh;
  private readonly floats: { bark: THREE.InstancedMesh; wood: THREE.InstancedMesh; seeds: { s: number; x: number; turn: number; size: number; pace: number }[] };
  private readonly dummy = new THREE.Object3D();
  private leak = 0;
  private burst = 0;
  private fall = 0;

  constructor(private readonly p: FloodPlace) {
    const { land, dam, brink, group } = p;
    const random = new Random('flood');
    const heading = land.path.heading(dam);
    const ahead = new THREE.Vector3(Math.sin(heading), 0, -Math.cos(heading));
    const top = land.ground(dam);
    const at = (s: number, x: number, y: number): THREE.Vector3 => {
      const v = new THREE.Vector3();
      land.path.point(s, x, 0, v);
      return v.setY(y);
    };
    this.sides = new Burst(random, 70, 13, 5, (x, y, z) => at(dam - 1.2 - z, x + Math.sign(x) * 5, top + 0.6 + y), ahead, -heading);
    this.middle = new Burst(random, 34, 7, 4, (x, y, z) => at(dam - 1 - z, x, top - 0.2 + y), ahead, -heading);
    const sheet = (s: number, x: number, wide: number, high: number, y: number, leap = 1): Fall => ({ at: at(s, x, y), out: ahead, wide, high, leap });
    this.leaks = waterfalls([sheet(dam - 1, -11, 1.6, 6.5, top - 1.5, 2), sheet(dam - 1, 9.4, 1.4, 6.5, top - 1, 2.2), sheet(dam - 1, 14, 2, 6.5, top - 1.6, 1.8), sheet(dam - 1, -5.4, 1.1, 6, top - 2, 2.4)]);
    this.torrents = waterfalls([sheet(dam - 2, -12, 11, 8, top - 0.4, 2.6), sheet(dam - 2, 12, 11, 8, top - 0.4, 2.6)]);
    const lip = land.ground(brink - 8);
    this.plunge = waterfalls([sheet(brink, -10.5, 13, 17.4, lip + 0.1, 1.5), sheet(brink, 10.5, 13, 17.4, lip + 0.1, 1.5), sheet(brink + 0.4, 0, 9, 17.4, lip - 0.4, 1.1)]);
    this.spray = mistField([-14, -7, 0, 7, 14].flatMap((x) => [{ position: at(brink + 5, x, lip - 15.5), size: 9 }, { position: at(brink + 9, x * 1.1, lip - 16), size: 7 }]), '#f2fbff', 0.6);
    this.floats = this.logs(random);
    group.add(this.sides.mesh, this.middle.mesh, this.leaks, this.torrents, this.plunge, this.spray, this.floats.bark, this.floats.wood);
    this.power();
  }

  private logs(random: Random): Flood['floats'] {
    const { bark, ends } = pole([0, 0, 1.8], [0, 0, -1.8], 0.42, { sides: 9, rows: 6, seed: 9 });
    const make = (g: THREE.BufferGeometry, name: string): THREE.InstancedMesh => {
      const mesh = new THREE.InstancedMesh(g, surface(name, name === 'bark' ? 'still' : ''), FLOATS);
      mesh.frustumCulled = false;
      mesh.userData.own = true;
      return mesh;
    };
    const seeds = Array.from({ length: FLOATS }, (_, i) => ({ s: random.range(-20, 110), x: (i % 2 ? 1 : -1) * random.range(8.5, 14.5), turn: random.range(-0.7, 0.7), size: random.range(0.6, 1.3), pace: random.range(-2.4, 3.2) }));
    return { bark: make(bark, 'bark'), wood: make(join(ends), 'wood'), seeds };
  }

  cue(name: string): void {
    const { sound } = this.p;
    if (name === 'creak' && this.stage === 'whole') {
      this.stage = 'creaks';
      sound('dam_creak');
    } else if (name === 'crack' && this.stage !== 'broken') {
      this.stage = 'leaks';
      sound('dam_crack');
      sound('jet_geyser', { gain: 0.5 });
    } else if (name === 'break') this.breaks(true);
    this.t = 0;
  }

  private breaks(loud: boolean): void {
    if (this.stage === 'broken') return;
    this.stage = 'broken';
    this.t = 0;
    this.front = this.p.dam - 2;
    this.sides.fire();
    if (!loud) return;
    this.p.sound('dam_break');
    this.p.sound('smash_wood', { gain: 0.9 });
  }

  private power(): void {
    for (const [mesh, value] of [[this.leaks, this.leak], [this.torrents, this.burst], [this.plunge, this.fall]] as const) {
      (mesh.material.uniforms.uPower as THREE.IUniform<number>).value = value;
      mesh.visible = value > 0.02;
    }
    this.spray.visible = this.fall > 0.4;
  }

  update(dt: number, round: Round, now: number): void {
    const { dam, brink, land, flow } = this.p;
    const { s } = round.body;
    const near = s > dam - 180 && s < brink + 90;
    this.t += dt;
    // Whoever begins behind the dam finds it broken.
    if (s > dam + 8 && this.stage !== 'broken') this.breaks(false);
    if (this.stage === 'broken' && s > dam - 3) this.middle.fire();
    const wants = this.stage === 'creaks' ? 0.25 * Math.max(0, 1 - this.t / 1.6) : this.stage === 'leaks' ? 0.4 * Math.max(0.25, 1 - this.t / 2) : this.stage === 'broken' ? Math.max(round.riding ? 0.06 : 0, 1 - this.t / 1.8) : 0;
    this.tremble += (wants - this.tremble) * (1 - Math.exp(-dt * 9));
    const soft = (v: number, goal: number, speed: number): number => v + (goal - v) * (1 - Math.exp(-dt * speed));
    this.leak = soft(this.leak, this.stage === 'leaks' ? 1 : this.stage === 'creaks' ? 0.35 : 0, 4);
    this.burst = soft(this.burst, this.stage === 'broken' ? 1 : 0, 9);
    if (this.stage === 'broken') {
      this.front = Math.max(this.front + FAST * dt, Math.min(s + AHEAD, brink + 40));
      flow.flood(this.front, 1);
    }
    this.fall = soft(this.fall, this.front > brink - 1 ? 1 : 0, 6);
    this.power();
    this.sides.update(dt, near, this.tremble, now);
    this.middle.update(dt, near, this.tremble * 0.6, now);
    this.drift(dt, s, near && this.stage === 'broken' && s > dam - 40, land, dam, brink, now);
  }

  /** Logs that float along with her, at the sides. */
  private drift(dt: number, s: number, visible: boolean, land: Land, dam: number, brink: number, now: number): void {
    const { bark, wood, seeds } = this.floats;
    bark.visible = wood.visible = visible;
    if (!visible) return;
    const { dummy } = this;
    seeds.forEach((seed, i) => {
      seed.s += seed.pace * dt;
      if (seed.s < -24) seed.s += 130;
      if (seed.s > 108) seed.s -= 130;
      const at = Math.max(dam + 6, s) + seed.s;
      const there = at > dam + 6 && at < Math.min(brink - 1, this.front - 4);
      place(dummy, land.path, Math.min(at, land.path.length), seed.x, there ? land.ground(at) + 0.12 + 0.16 * Math.sin(now * 2.1 + i) : -999);
      dummy.rotateY(seed.turn + 0.3 * Math.sin(now * 0.7 + i));
      dummy.rotateX(Math.atan2(land.ground(at + 1.5) - land.ground(at - 1.5), 3) + 0.08 * Math.sin(now * 2.7 + i));
      dummy.scale.setScalar(seed.size);
      dummy.updateMatrix();
      bark.setMatrixAt(i, dummy.matrix);
      wood.setMatrixAt(i, dummy.matrix);
    });
    bark.instanceMatrix.needsUpdate = wood.instanceMatrix.needsUpdate = true;
  }
}
