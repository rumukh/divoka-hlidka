import * as THREE from 'three';

import type { Random } from '../../../core/rng';
import type { Round } from '../../../round/round';
import { Debris } from '../../effects';
import { G } from '../../globals';
import type { Lamp } from '../../surface';
import type { FoePose } from '../foes-kit';
import { Machine, type MachinePose } from '../machine';
import type { Piece } from '../pieces';
import { Puffs } from '../powder';
import type { RoundContext } from '../scenery';
import { part } from '../shapes';
import { sock, underpants } from './camp-gear';
import { mound, snowBlock } from './eve-kit';
import { bellOn } from './eve-market';
import { boardGate, type Built, frozenWashing, lanebell, slab, snowyhouse } from './eve-yard';
import { each, IRON, mix, soft } from './lodge-kit';

/**
 * The hunt of the Veverkolap. It bursts out of a gate beside the post office and drives through everything that stands in the street: a
 * snowman, frozen washing, a stall. Then the snow of two roofs falls on it, it slides past her, spins, and comes to pieces in a heap of snow.
 */

export interface HuntSite {
  readonly c: RoundContext;
  readonly group: THREE.Group;
  readonly random: Random;
  /** Everything the script has put on the way, in its order. */
  readonly pieces: readonly Piece[];
  zone(name: string): { from: number; to: number };
  at(s: number, x: number, y?: number, out?: THREE.Vector3): THREE.Vector3;
  towards(s: number, turn?: number): number;
  stand(built: Built, s: number, x: number, o?: { turn?: number; reach?: number }): void;
  /** Shows what is behind her for so many seconds. */
  back(seconds: number): void;
  shake(power: number): void;
}

type Phase = 'away' | 'burst' | 'hunt' | 'buried' | 'wild' | 'wreck';

/** Something the machine will drive through. `s` = where it begins. */
interface Prop {
  s: number;
  piece?: Piece;
  hit(): void;
}

/** What flies about when something breaks. */
const BITS: Readonly<Record<string, { colors: readonly string[]; count: number; long: number; size: number; snow: number; sound: string }>> = {
  snowman: { colors: ['#f4f8ff', '#dfe8fb', '#f4f8ff', '#ff8a2a', '#2a2a34'], count: 60, long: 1.1, size: 0.5, snow: 46, sound: 'snowball_crash' },
  sledges: { colors: ['#b0774a', '#8a5a36', '#d84a3c', '#e8c078'], count: 46, long: 4.5, size: 0.24, snow: 16, sound: 'smash_wood' },
  parcel: { colors: ['#d8423c', '#f0b030', '#3f86c8', '#5aa85a', '#e86a94', '#fff4da'], count: 80, long: 0.12, size: 0.6, snow: 12, sound: 'smash_paper' },
  counter: { colors: ['#c85a3c', '#f4e6c4', '#8a5a36', '#b06a34', '#d8423c'], count: 90, long: 3.4, size: 0.34, snow: 30, sound: 'crate_break' },
  softdrift: { colors: ['#f4f8ff', '#e4ecff'], count: 24, long: 1, size: 0.4, snow: 60, sound: 'snow_thud' },
  gate: { colors: ['#8a5a36', '#b0774a', '#6e4930', '#d8b078'], count: 90, long: 6, size: 0.3, snow: 40, sound: 'gate_crash' },
};

/** What happens in the snow of the roofs: seconds until it lies in the street. */
const FALL = 1.35;
/** Half length and place of the machine when it has come to rest. */
const REST = { x: -6.6, before: 6.4 } as const;

export class Hunt {
  readonly machine: Machine;
  private phase: Phase = 'away';
  /** Seconds in this phase. */
  private t = 0;
  private s = 0;
  private x = 0;
  /** Where it looks: 0 = along the way, to the right positive. */
  private turn = 0;
  private speed = 0;
  private hurt = 0;
  private damage = 0;
  /** Seconds since the snow has begun to slide, or -1. */
  private slide = -1;
  private readonly props: Prop[];
  private readonly gone = new Set<Piece>();
  private readonly debris = new Debris(420);
  private readonly puffs = new Puffs(420);
  private readonly beam: Lamp = { position: new THREE.Vector3(0, -9999, 0), color: new THREE.Color('#fff0cc').multiplyScalar(0.42), radius: 22 };
  private readonly fire: Lamp = { position: new THREE.Vector3(0, -9999, 0), color: new THREE.Color('#ff8a3c').multiplyScalar(0.5), radius: 14, flicker: 0.3 };
  private readonly gate = boardGate();
  private readonly gateAt: number;
  private readonly washing: THREE.Group;
  private readonly washingAt: number;
  /** What hangs over the lamp since then. */
  private readonly worn = new THREE.Group();
  private readonly snowed: THREE.Group;
  private readonly mound = mound(8, 7, 4.6, 4);
  private readonly slabs: { root: THREE.Group; s: number; side: number; late: number }[];
  /** Where the snow falls, and where the machine ends. */
  private readonly roofs: number;
  private readonly end: number;
  private readonly bell = bellOn(1.5, (bench) => void bench('metal').tube([[0, 0.4, 0], [0, 2.2, 0]], 0.12, 6, IRON[3] as never));
  private readonly pose: MachinePose = { drive: 0, arms: 1, suck: 1, hurt: 0, damage: 0, driver: { mode: 'chase', t: 0, speed: 0, look: 0 } };
  private readonly v = new THREE.Vector3();
  private readonly w = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private smoke = 0;

  constructor(private readonly site: HuntSite) {
    const { c, group, pieces, random } = site;
    const [escape, alley, wreck] = [site.zone('escape'), site.zone('alley'), site.zone('wreck')];
    this.machine = new Machine(c.assets, c.quality.shadows ? 18 : 10);
    this.machine.root.visible = false;
    this.gateAt = escape.from - 6;
    this.washingAt = escape.from + 121;
    this.roofs = alley.from + 151;
    this.end = wreck.from + 98;
    this.props = pieces
      .filter(({ solid }) => solid.look !== undefined && solid.look in BITS && solid.s > escape.from && solid.s < alley.to)
      .map((piece): Prop => ({ s: piece.solid.s - piece.solid.halfS, piece, hit: () => this.smash(piece) }));
    this.props.push({ s: this.washingAt, hit: () => this.wash() });
    this.props.sort((a, b) => a.s - b.s);

    // The gate from which it comes.
    this.place(this.gate.root, this.gateAt, -12.2, Math.PI / 2);
    // Nimrod's own washing, from house to house.
    this.washing = frozenWashing(12, 6.6, random);
    this.place(this.washing, this.washingAt, 0, 0);
    const pants = part(underpants(1), 'cloth');
    pants.scale.setScalar(1.75);
    const stocking = part(sock(random), 'cloth');
    stocking.scale.setScalar(1.5);
    stocking.position.set(0.9, 0.2, -0.3);
    this.worn.add(pants, stocking);
    this.worn.visible = false;
    // Snow on the machine after the roofs have come down.
    const cap = (x: number, y: number, z: number, r: number): THREE.Group => {
      const g = new THREE.Group().add(...snowBlock(r, r * 0.9, r * 0.5, { flare: 0.4, rough: 0.2, square: 2.4, seed: r * 9 }));
      g.position.set(x, y, z);
      return g;
    };
    this.snowed = new THREE.Group().add(cap(0, 3.7, 1.2, 1.3), cap(-0.9, 3.3, -1.5, 1.1), cap(1.1, 2.7, -0.6, 0.9), cap(0.1, 7.1, -0.3, 0.42));
    this.snowed.visible = false;
    this.machine.root.add(this.worn, this.snowed);

    // Two long houses with too much snow on their roofs, and the bell between them.
    const out = c.land.width(this.roofs) + 3.4;
    for (const side of [-1, 1]) site.stand(snowyhouse(30, 11, side > 0 ? 1 : 2), this.roofs - 1, side * out, { turn: (-side * Math.PI) / 2, reach: 24 });
    this.place(lanebell(out, this.bell.root), alley.from + 147, 0, 0, 14.6);
    this.slabs = each(8).map((i) => {
      const root = slab(i);
      root.visible = true;
      group.add(root);
      return { root, s: this.roofs - 11 + (i >> 1) * 6.6, side: i % 2 ? 1 : -1, late: 0.1 * ((i * 3) % 5) };
    });
    this.lie();
    // The heap in which it ends.
    this.place(mound(7.4, 6.6, 6.4, 2), this.end + REST.before + 0.8, REST.x - 1.6, 0.4);
    group.add(this.machine.root, this.mound, this.debris.mesh, this.puffs.mesh);
    this.mound.visible = false;
    c.lamps.add(this.beam);
    c.lamps.add(this.fire);
    if (c.quality.shadows) c.shadow.add(this.machine.root);
  }

  /** Will the machine drive through this? Then it must stay a thing of its own. */
  breaks(solid: Piece['solid']): boolean {
    return this.props.some(({ piece }) => piece?.solid === solid);
  }

  /** Lights that belong to what stands here. */
  lights(): { built: Built; s: number }[] {
    return [{ built: this.gate, s: this.gateAt }];
  }

  private place(what: THREE.Object3D, s: number, x: number, turn: number, y = 0): void {
    const { site } = this;
    site.at(s, x, y, what.position);
    what.rotation.y = site.towards(s, turn);
    what.updateMatrixWorld(true);
    if (site.c.quality.shadows) site.c.shadow.add(what);
    site.group.add(what);
  }

  /** The snow on the roofs before it slides. */
  private lie(): void {
    for (const { root, s, side } of this.slabs) {
      const out = this.site.c.land.width(s) + 3.4;
      this.site.at(s, side * (out + 1.8), 13.4, root.position);
      root.rotation.set(0, this.site.towards(s, -side * (Math.PI / 2)), 0);
      root.rotateX(0.76);
      root.visible = true;
    }
  }

  private go(phase: Phase): void {
    this.phase = phase;
    this.t = 0;
  }

  private sound(id: string, gain = 1, o: { rate?: number; delay?: number } = {}): void {
    this.site.c.sound(id, { gain, ...o });
  }

  cue(name: string, round: Round): void {
    if (name === 'burst' && this.phase === 'away') {
      this.go('burst');
      this.site.back(2.6);
      this.site.shake(0.7);
      this.bits('gate', this.gateAt, -10.5, 3, 12);
      this.sound('train_horn', 0.7, { delay: 0.25 });
      this.sound('steam_puff', 0.8, { delay: 0.6 });
    } else if ((name === 'avalanche' || name === 'wreck') && this.slide < 0 && this.phase !== 'wreck' && this.phase !== 'wild') {
      if (this.phase === 'away') this.s = round.body.s - 15;
      this.slide = 0;
      this.sound('bell_big', 0.9);
      this.sound('avalanche', 0.9, { delay: 0.3 });
    }
  }

  /** Pieces and snow at a place, `ahead` = how fast they fly along the way. */
  private bits(kind: string, s: number, x: number, y: number, ahead: number): void {
    const { site, v, w } = this;
    const { colors, count, long, size, snow, sound } = BITS[kind] as (typeof BITS)[string];
    site.at(s, x, y, v);
    site.at(s + 1, x, y, w).sub(v).multiplyScalar(ahead);
    w.y = 5;
    this.debris.burst({ position: v, count, colors, long, size, spread: 9, radius: 2.4, velocity: w, life: 1.7 }, G.uTime.value);
    this.puffs.burst({ position: v, count: snow, size: 1.5, radius: 2.6, spread: 7, up: 4, life: 1.5, gravity: 5, velocity: w.multiplyScalar(0.5) });
    this.sound(sound, 0.95);
  }

  /** A blow: something breaks at the machine as well. */
  private blow(damage: number): void {
    this.hurt = 1;
    if (damage > this.damage) {
      this.damage = damage;
      this.sound('foe_hit', 0.6);
      this.sound('hunter_hey', 0.7, { delay: 0.2 });
    }
    this.site.shake(0.55);
  }

  private smash(piece: Piece): void {
    const { solid } = piece;
    const look = solid.look as string;
    this.gone.add(piece);
    this.bits(look, solid.s, solid.x, Math.min(2.4, (solid.top - solid.bottom) * 0.6), 15);
    if (look === 'snowman') this.show(1);
    else if (look === 'counter') this.show(3);
    else this.site.shake(0.25);
  }

  /** One of the great moments: she looks back. */
  private show(damage: number): void {
    this.blow(damage);
    this.site.back(1.9);
  }

  /** The washing lands on the lamp. */
  private wash(): void {
    this.washing.visible = false;
    this.worn.visible = true;
    this.beam.position.y = -9999;
    this.sound('washing_line', 1);
    this.sound('awning', 0.6, { delay: 0.1 });
    this.site.at(this.washingAt, 0, 4.4, this.v);
    this.debris.burst({ position: this.v, count: 26, colors: ['#cfe4ff', '#ffffff', '#e8f0ff'], long: 2.4, size: 0.18, spread: 7, radius: 5, life: 1.2 }, G.uTime.value);
    this.show(2);
  }

  /** So far ahead of her nothing may stand in the way while she looks back. */
  private near(round: Round): number {
    return round.chaser ? Math.min(20, round.chaser.gap * 0.68) : 16;
  }

  update(dt: number, round: Round): void {
    const { site, machine } = this;
    const { body } = round;
    this.t += dt;
    this.hurt = Math.max(0, this.hurt - dt * 1.5);
    // She has begun in the middle of the round.
    if (this.phase === 'away') {
      if (body.s > this.end - 24) this.finished();
      else if (round.chaser && body.s > site.zone('escape').from + 12) this.join(round);
    }
    const last = this.s;
    this.move(dt, round);
    this.speed += (Math.min(40, Math.abs(this.s - last) / Math.max(dt, 1e-3)) - this.speed) * (1 - Math.exp(-dt * 9));
    this.knock(dt, round);
    this.snowfall(dt);
    this.bell.update(this.slide);
    this.gate.update(this.phase === 'away' ? -1 : this.phase === 'burst' ? this.t : 9, body.s > this.gateAt - 60 && this.t % 3.4 < 0.7 ? 1 : 0.12);
    for (const piece of this.gone) piece.root.visible = false;

    const shown = this.phase !== 'away' && Math.abs(this.s - body.s) < 150;
    machine.root.visible = shown;
    if (shown) this.present(dt, round);
    this.debris.update(G.uTime.value);
    this.puffs.update();
  }

  /** It is after her already, and what it has passed is broken. */
  private join(round: Round): void {
    this.s = round.body.s - this.near(round);
    this.go('hunt');
    while (this.props.length > 0 && (this.props[0] as Prop).s < this.s + 3) this.props.shift();
  }

  /** She comes from somewhere behind the end of the hunt: there it lies. */
  private finished(): void {
    [this.s, this.x, this.turn, this.damage] = [this.end, REST.x, Math.PI - 0.45, 4];
    this.props.length = 0;
    this.slide = 9;
    this.go('wreck');
  }

  private move(dt: number, round: Round): void {
    const { body } = round;
    const { t } = this;
    const goal = body.s - this.near(round);
    switch (this.phase) {
      case 'burst': {
        // Out of the gate, and in a curve onto the street.
        const k = soft(0.1, 1.5, t);
        const [s0, x0] = [this.gateAt, -19];
        const u = 1 - k;
        const [s1, x1] = [s0 + 1, -0.5];
        this.s = u * u * s0 + 2 * u * k * s1 + k * k * goal;
        this.x = u * u * x0 + 2 * u * k * x1 + k * k * body.x * 0.35;
        this.turn = Math.atan2(2 * u * (x1 - x0) + 2 * k * (body.x * 0.35 - x1), Math.max(0.5, 2 * u * (s1 - s0) + 2 * k * (goal - s1)));
        if (k >= 1) this.go('hunt');
        break;
      }
      case 'hunt': {
        this.s += Math.max(-4 * dt, Math.min(30 * dt, (goal - this.s) * (1 - Math.exp(-dt * 6))));
        const x = this.x;
        this.x += (body.x * 0.35 - this.x) * (1 - Math.exp(-dt * 2.4));
        this.turn += ((this.x - x) / Math.max(dt, 1e-3) / 12 + 0.05 * Math.sin(t * 5) * this.damage - this.turn) * (1 - Math.exp(-dt * 6));
        while (this.props.length > 0 && (this.props[0] as Prop).s < this.s + 3.6) (this.props.shift() as Prop).hit();
        break;
      }
      case 'buried':
        this.turn *= Math.exp(-dt * 3);
        if (t > 1) this.breakOut();
        break;
      case 'wild': {
        const left = this.end - this.s;
        this.s += Math.min(left, 44 * soft(0, 0.5, t) * dt * mix(0.45, 1, soft(0, 14, left)));
        this.x = mix(this.x, REST.x, 1 - Math.exp(-dt * 2.2));
        // First it swings from side to side, then it turns around itself.
        this.turn = 0.2 * Math.sin(t * 6) * soft(14, 40, left) + (Math.PI - 0.45) * (1 - soft(0, 30, left));
        if (left < 0.05) this.crash();
        break;
      }
      default:
    }
  }

  private breakOut(): void {
    this.go('wild');
    this.mound.visible = false;
    this.snowed.visible = true;
    this.hurt = 1;
    this.site.at(this.s, this.x, 2, this.v);
    this.puffs.burst({ position: this.v, count: 90, size: 1.9, radius: 3.4, spread: 11, up: 7, life: 1.6, gravity: 7 });
    this.debris.burst({ position: this.v, count: 60, colors: ['#f4f8ff', '#dfe8fb'], long: 1, size: 0.55, spread: 12, radius: 3, life: 1.5 }, G.uTime.value);
    this.sound('snow_blow', 1);
    this.sound('train_horn', 0.8, { rate: 1.12 });
    this.sound('train_pass', 0.7, { delay: 0.5 });
  }

  private crash(): void {
    this.go('wreck');
    [this.s, this.x, this.turn] = [this.end, REST.x, Math.PI - 0.45];
    this.damage = 4;
    this.hurt = 1;
    this.snowed.visible = false;
    this.site.shake(0.9);
    this.site.at(this.s + 4, this.x - 1, 2.4, this.v);
    this.puffs.burst({ position: this.v, count: 120, size: 2.2, radius: 4, spread: 10, up: 8, life: 2, gravity: 6 });
    this.debris.burst({ position: this.v, count: 70, colors: ['#f4f8ff', '#dfe8fb', '#96662a', '#565a6c'], long: 1.2, size: 0.45, spread: 11, radius: 3, life: 1.6 }, G.uTime.value);
    this.sound('snow_thud', 1);
    this.sound('topple', 0.9, { delay: 0.35 });
    this.sound('pot_drop', 0.7, { delay: 0.9 });
    this.sound('steam_puff', 0.9, { delay: 1.3 });
    this.sound('hunter_dizzy', 0.8, { delay: 2.2 });
    this.sound('cabin_bell', 0.8, { delay: 3.3, rate: 1.5 });
  }

  /** Before it comes: smoke behind the gate, and knocking. */
  private knock(dt: number, round: Round): void {
    const near = this.gateAt - round.body.s;
    if (this.phase !== 'away' || near > 60 || near < -4) return;
    this.smoke -= dt;
    if (this.smoke > 0) return;
    this.smoke = 0.42;
    this.site.at(this.gateAt, -17, 8, this.v);
    this.puffs.burst({ position: this.v, count: 3, size: 1.7, radius: 0.8, spread: 0.6, up: 3.4, life: 2.4, gravity: -0.4, color: '#d8c4c8' });
  }

  /** The snow comes down from both roofs. */
  private snowfall(dt: number): void {
    const { slide, site, slabs } = this;
    if (slide < 0) return;
    this.slide += dt;
    if (slide > FALL + 1) return;
    for (const { root, s, side, late } of slabs) {
      const t = slide - late * 0.6;
      const out = site.c.land.width(s) + 3.4;
      // First down the roof, then through the air.
      const roof = Math.min(1, Math.max(0, t / 0.55)) ** 2;
      const air = Math.max(0, t - 0.55);
      const x = out + 1.8 - 2.9 * roof - air * 13;
      const y = 13.4 - 2.6 * roof - air * 5 - 13 * air * air;
      site.at(s, side * x, Math.max(-3, y), root.position);
      if (air > 0) root.rotateX(dt * 1.5);
      if (y < 0.2 && root.visible) {
        root.visible = false;
        this.puffs.burst({ position: root.position.setY(root.position.y + 2.6), count: 12, size: 2, radius: 3, spread: 7, up: 5, life: 1.2, gravity: 7 });
      }
    }
    if (this.phase === 'hunt' && slide > FALL - 0.45 && slide - dt <= FALL - 0.45) site.back(2.7);
    if (this.phase === 'hunt' && slide >= FALL) {
      this.go('buried');
      this.damage = 3;
      this.blow(3);
      site.shake(1);
      site.at(this.s, this.x, 0, this.mound.position);
      this.mound.visible = true;
      this.sound('snow_thud', 1);
      this.sound('hunter_huh', 0.8, { delay: 0.7 });
    }
  }

  /** How it stands, what Nimrod does on it, and its light. */
  private present(dt: number, round: Round): void {
    const { site, machine, pose, phase, t } = this;
    const { root } = machine;
    site.at(this.s, this.x, 0, root.position);
    root.rotation.set(0, site.towards(this.s, Math.PI - this.turn), 0);
    if (phase === 'buried') root.position.y -= 0.9;
    if (phase === 'wild') root.rotation.z = 0.12 * Math.sin(t * 9);
    root.updateMatrixWorld(true);
    pose.drive = phase === 'buried' || phase === 'wreck' ? 0 : Math.max(6, this.speed);
    pose.arms = phase === 'buried' ? 0.3 : 1;
    pose.suck = phase === 'hunt' || phase === 'burst' ? 0.7 + 0.3 * Math.sin(t * 1.7) : 0;
    pose.hurt = this.hurt;
    pose.damage = this.damage;
    const { driver } = pose as { driver: FoePose };
    const mode: FoePose['mode'] = phase === 'buried' || phase === 'wreck' ? 'dizzy' : phase === 'wild' ? 'caught' : this.hurt > 0.25 ? 'notice' : this.damage === 2 ? 'search' : 'chase';
    driver.t = driver.mode === mode ? driver.t + dt : 0;
    driver.mode = mode;
    round.path.point(round.body.s, round.body.x, round.body.y + 0.8, this.gaze);
    driver.gaze = root.worldToLocal(this.gaze);
    machine.update(dt, pose);
    if (this.mound.visible) this.mound.scale.setScalar(soft(0, 0.18, t) * (1 + 0.03 * Math.sin(t * 40) * soft(0.4, 1, t)));

    if (this.worn.visible) {
      root.worldToLocal(machine.lamp(this.v));
      this.worn.position.copy(this.v).add(this.w.set(0, 0.62, 0.1));
      this.worn.rotation.set(-0.1 - 0.18 * Math.abs(Math.sin(t * 9)), 0, 0.1 * Math.sin(t * 7));
    }
    if (this.damage < 2 && phase !== 'wreck') machine.lamp(this.beam.position).addScaledVector(this.w.set(Math.sin(root.rotation.y), -0.1, Math.cos(root.rotation.y)), 7);
    this.fire.position.copy(root.position).setY(root.position.y + 2.6);
  }

  dispose(): void {
    this.machine.dispose();
    this.debris.dispose();
    this.puffs.dispose();
  }
}
