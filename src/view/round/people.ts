import * as THREE from 'three';

import type { Mechanic } from '../../learn/types';
import { AHEAD } from '../../round/counter';
import { COLLEAGUE_LOOKS } from '../../round/looks';
import { OWL, type Round, type Switch } from '../../round/round';
import type { FolkId, RoundEvent } from '../../round/types';
import type { Assets } from '../assets';
import type { MoonShadow } from '../surface';
import type { FoeBody } from './foes-kit';
import { Folk, type FolkMood } from './folk';
import { lendHunters } from './folk-hunters';
import { Krikla } from './krikla';
import { Marten } from './marten';
import { Owl } from './owl';
import { ease, lerp } from './shapes';
import { Squirrel, type SquirrelPose, STANDING } from './squirrel';

/**
 * Who else is on the way: those who wait for a letter, the jay who flies along, the owl, whatever comes from behind, and the squirrel she
 * races against. The hunters are in `cast.ts`.
 */

const { clamp, damp } = THREE.MathUtils;
const between = (angle: number): number => Math.atan2(Math.sin(angle), Math.cos(angle));

/** Whoever gets a letter stands beside the answers, on the right: so far from the middle of the way. */
const BESIDE: Readonly<Record<Mechanic, number>> = { pick: 6.7, gates: 8.6, tunnel: 7.6, chain: 5.4, hunt: 6.8, lock: 4.7 };
/** They are made when she comes so near, and hidden behind her. */
const VIEW = 120;
const PAST = 40;

// ------------------------------------------------------------------------------- what comes from behind

export interface ChaserState {
  /** How far it is behind her, and how fast it moves. */
  far: number;
  speed: number;
  /** It is on a trunk at the moment. */
  climbing: boolean;
  /** Where she is. */
  hero: THREE.Vector3;
}

/** Something that follows her. Its place is set from outside. */
export interface ChaserBody {
  readonly root: THREE.Object3D;
  /** It follows her every step, over branches and up trunks. Otherwise it stays on the ground, near the middle of the way. */
  readonly climbs: boolean;
  update(dt: number, state: ChaserState): void;
  dispose(): void;
}
export type ChaserMaker = (assets: Assets, shells: number) => ChaserBody;

/** Kuna runs on her heels, and leaps when she is near. */
const marten: ChaserMaker = (assets, shells) => {
  const body = new Marten(assets, shells);
  const gaze = new THREE.Vector3();
  let near = 0;
  return {
    root: body.root,
    climbs: true,
    update(dt, { far, speed, hero }) {
      near = far < 4.2 ? near + dt : 0;
      body.root.updateMatrixWorld(true);
      body.update(dt, { mode: near > 0 ? 'pounce' : 'chase', t: near % 0.9, speed, look: 0, gaze: body.root.worldToLocal(gaze.copy(hero).setY(hero.y + 0.6)) });
    },
    dispose: () => body.dispose(),
  };
};

interface Print {
  /** Units that she had gone in all. */
  at: number;
  s: number;
  x: number;
  y: number;
  climbing: boolean;
}

/** Where she has been, so that somebody can follow her. */
class Footprints {
  private list: Print[] = [];
  private at = 0;

  add(s: number, x: number, y: number, climbing: boolean): void {
    const last = this.list.at(-1);
    const step = last ? Math.hypot(s - last.s, x - last.x, y - last.y) : 0;
    if (last && step < 0.2) return;
    // She has been put somewhere else.
    if (step > 8) this.list = [];
    else this.at += step;
    this.list.push({ at: this.at, s, x, y, climbing });
    if (this.list.length > 240) this.list.shift();
  }

  /** The place `far` behind her. */
  behind(far: number): Print | null {
    const { list } = this;
    const at = this.at - far;
    const first = list[0];
    if (!first) return null;
    if (at <= first.at) return { ...first, s: first.s - (first.at - at) };
    let i = list.length - 1;
    while (i > 0 && (list[i] as Print).at > at) i--;
    const a = list[i] as Print;
    const b = list[i + 1] ?? a;
    const k = b.at > a.at ? (at - a.at) / (b.at - a.at) : 0;
    return { at, s: a.s + (b.s - a.s) * k, x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, climbing: b.climbing };
  }
}

// ----------------------------------------------------------------------------- the one from next door

// The hunters and Zrzka get a letter, too.
lendHunters();
Folk.lend(
  'zrzka',
  (assets, shells) => {
    const body = new Squirrel(assets.scene('squirrel'), { look: COLLEAGUE_LOOKS.zrzka, who: 'zrzka', shells });
    const pose: SquirrelPose = { ...STANDING };
    let greeted = false;
    return {
      root: body.root,
      update(dt, { mood, t, gaze }) {
        if (mood === 'greet' && t < 0.3 && !greeted) body.play('salute');
        greeted = mood === 'greet';
        pose.joy = damp(pose.joy, mood === 'happy' && t < 2.4 ? 1 : 0, 6, dt);
        pose.hurt = mood === 'sorry' ? Math.max(0, 0.4 - t) : 0;
        pose.calm = mood === 'curious' ? 1 : 0.4;
        if (gaze) pose.gaze = gaze;
        body.update(dt, pose);
      },
      dispose: () => body.dispose(),
    };
  },
  { tall: 1.4, group: 'squirrel' },
);

// ----------------------------------------------------------------------------------------- the owl

/** How she comes down: seconds before and after she strikes, and where she is then, from the place of her shadow. */
const DIVE: readonly (readonly [t: number, s: number, x: number, y: number])[] = [
  [-2, 27, 15, 25],
  [-1.1, 15, 9, 9.5],
  [-0.45, 5.6, 3.6, 2.5],
  [0, 0, 0, 0.35],
  [0.35, -3.2, -4.4, 1.1],
  [1.3, -7, -22, 17],
];

function dive(t: number, out: { s: number; x: number; y: number }): void {
  const i = clamp(DIVE.findIndex(([at]) => at > t) - 1, 0, DIVE.length - 2);
  const at = (k: number): readonly number[] => DIVE[clamp(k, 0, DIVE.length - 1)] as readonly number[];
  const [p, a, b, q] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const span = (b[0] as number) - (a[0] as number);
  const k = clamp((t - (a[0] as number)) / span, 0, 1);
  const value = (n: number): number => {
    const [pv, av, bv, qv] = [p[n], a[n], b[n], q[n]] as [number, number, number, number];
    const m0 = ((bv - pv) / Math.max(1e-3, (b[0] as number) - (p[0] as number))) * span;
    const m1 = ((qv - av) / Math.max(1e-3, (q[0] as number) - (a[0] as number))) * span;
    const k2 = k * k;
    const k3 = k2 * k;
    return (2 * k3 - 3 * k2 + 1) * av + (k3 - 2 * k2 + k) * m0 + (3 * k2 - 2 * k3) * bv + (k3 - k2) * m1;
  };
  out.s = value(1);
  out.x = value(2);
  out.y = value(3);
}

// ----------------------------------------------------------------------------------------- everybody

/** Somebody who gets a letter. */
interface Resident {
  who: FolkId;
  way: number;
  s: number;
  x: number;
  /** Real height, when it is not that of the country there. */
  y: number | null;
  body: Folk;
  mood: FolkMood;
  t: number;
  /** She has been here. */
  done: boolean;
}

export interface PeopleOptions {
  shells: number;
  shadow: MoonShadow | null;
  /** Bodies for what comes from behind, by the look in the script. */
  chasers: Readonly<Record<string, ChaserMaker>>;
  /** Who hunts from above instead of the owl. */
  raptor?: () => FoeBody;
  /** Height of whatever is below a place on the main way. */
  floor(s: number, x: number): number;
}

export class People {
  readonly group = new THREE.Group();
  readonly jay: Krikla;
  private readonly residents: Resident[];
  private readonly prints = new Footprints();
  private readonly owl: FoeBody | null = null;
  /** The owl comes from the right or from the left. */
  private wing: 1 | -1 = 1;
  private readonly chasers = new Map<string, ChaserBody>();
  /** The last one that was after her, and for how long it has given up. */
  private chaser: { body: ChaserBody; gone: number } | null = null;
  private readonly rival: Squirrel | null = null;
  /** So far the rival keeps to the side of her own way. */
  private dodge = 0;
  /** After the race she runs on to the stop where she waits for her letter: how much of that she has done, 0 to 1. */
  private arrived = 0;
  private readonly place = new THREE.Vector3();
  private readonly pose: SquirrelPose = { ...STANDING };
  private turn = 0;
  private readonly ahead = new THREE.Vector3();
  private readonly v = new THREE.Vector3();
  private readonly gaze = new THREE.Vector3();
  private readonly o = { s: 0, x: 0, y: 0 };
  /** What the jay points at, and for how long. */
  private readonly wanted = new THREE.Vector3();
  private showing = 0;

  constructor(
    private readonly assets: Assets,
    private readonly round: Round,
    private readonly options: PeopleOptions,
  ) {
    const { shells, shadow } = options;
    const add = <T extends { readonly root: THREE.Object3D }>(body: T): T => {
      body.root.visible = false;
      shadow?.add(body.root);
      this.group.add(body.root);
      return body;
    };
    this.jay = new Krikla(assets, Math.min(20, shells));
    this.group.add(this.jay.root);
    // Everybody is made at the start: later the picture would stop for a moment.
    this.residents = round.ways.flatMap((way, i) =>
      way.stops.map(({ s, stop }): Resident => {
        const first = (stop.tasks[0] as { mechanic: Mechanic }).mechanic;
        // On something narrow there is only its edge to stand on.
        const built = way.land.ground(s) - way.land.country(s) > 0.6;
        const x = built ? Math.min(BESIDE[first], way.land.width(s) - 0.9) : BESIDE[first];
        if (!Folk.has(stop.who)) console.warn(`No body for ${stop.who}`);
        const body = add(new Folk(assets, Folk.has(stop.who) ? stop.who : 'razitko', Math.min(24, shells)));
        const at = s + Math.min(3.4, AHEAD[first] * 0.45);
        body.root.rotation.y = -way.land.path.heading(at);
        return { who: stop.who, way: i, s: at, x, y: built || i > 0 ? way.land.ground(s) : null, body, mood: 'wait', t: 0, done: false };
      }),
    );
    const { stretches } = round.def;
    if (stretches.some((stretch) => stretch.owl)) this.owl = add(options.raptor?.() ?? new Owl(assets, Math.min(20, shells)));
    for (const { chase } of stretches) if (chase && !this.chasers.has(chase.look)) this.chasers.set(chase.look, add((options.chasers[chase.look] ?? marten)(assets, shells)));
    if (stretches.some((stretch) => stretch.race)) this.rival = add(new Squirrel(assets.scene('squirrel'), { look: COLLEAGUE_LOOKS.zrzka, who: 'zrzka', shells: Math.min(24, shells) }));
  }

  /** Those who sit in a cage until it is opened. */
  private readonly captives: { each: Switch; folk: Folk }[] = [];

  /** The figure of somebody who sits in a cage. */
  captive(who: string): THREE.Object3D | null {
    if (!Folk.has(who as FolkId)) return null;
    const each = this.round.ways.flatMap((way) => way.switches).find((one) => one.frees === who && !this.captives.some((captive) => captive.each === one));
    if (!each) return null;
    const folk = new Folk(this.assets, who as FolkId, Math.min(18, this.options.shells));
    this.captives.push({ each, folk });
    return folk.root;
  }

  /** Whoever gets the letter at a stop of the main way, 0 = the first. */
  at(stop: number): Folk | undefined {
    return this.residents.filter((each) => each.way === 0)[stop]?.body;
  }

  /** Whoever gets the letter at a stop of the main way (0 = the first) stands somewhere else: in his door, on a balcony. */
  move(stop: number, s: number, x: number, y: number | null = null): void {
    const resident = this.residents.filter((each) => each.way === 0)[stop];
    if (resident) Object.assign(resident, { s, x, y });
  }

  handle(event: RoundEvent): void {
    const { round } = this;
    if (event.type === 'answer') {
      this.jay.react(event.correct);
      this.feel(event.correct ? 'happy' : 'sorry');
    } else if (event.type === 'stop') {
      this.feel(event.phase === 'arrive' ? 'greet' : 'happy', event.phase === 'leave');
    } else if (event.type === 'way') {
      round.path.point(event.s, event.x, event.y + 0.8, this.wanted);
      this.showing = 5;
    } else if (event.type === 'owl' && event.phase === 'shadow') this.wing = round.body.x > 0 ? -1 : 1;
  }

  private feel(mood: FolkMood, done = false): void {
    const resident = this.nearest();
    if (!resident) return;
    this.become(resident, mood);
    resident.done ||= done;
  }

  private become(resident: Resident, mood: FolkMood): void {
    resident.mood = mood;
    resident.t = 0;
  }

  /** The one at whose place she is. */
  private nearest(): Resident | null {
    const { body, way } = this.round;
    let best: Resident | null = null;
    for (const each of this.residents) if (each.way === way && (!best || Math.abs(each.s - body.s) < Math.abs(best.s - body.s))) best = each;
    return best && Math.abs(best.s - body.s) < 70 ? best : null;
  }

  update(dt: number, hero: THREE.Vector3, camera: THREE.Camera, alarm: number): void {
    const { round, ahead } = this;
    const { body, path } = round;
    const heading = path.heading(body.s);
    ahead.set(Math.sin(heading), 0, -Math.cos(heading));
    this.wait(dt, hero);
    this.showing = Math.max(0, this.showing - dt);
    this.jay.update(dt, hero, ahead, { task: round.challenge !== null, point: this.showing > 0 ? this.wanted : null, alarm }, camera);
    this.prints.add(body.s, body.x, body.y, body.mode === 'climb');
    this.hunt(dt, hero);
    this.follow(dt, hero);
    this.compete(dt);
    for (const { each, folk } of this.captives) {
      if (Math.abs(each.s - body.s) > VIEW) continue;
      const since = each.rung < 0 ? -1 : round.clock - each.rung;
      folk.update(dt, { mood: since >= 0 ? 'happy' : 'curious', t: Math.max(0, since) });
    }
  }

  /** Those who get letters. They look at her, and turn towards her. */
  private wait(dt: number, hero: THREE.Vector3): void {
    const { round, options, v } = this;
    const { body, way, challenge } = round;
    const here = challenge ? this.nearest() : null;
    for (const each of this.residents) {
      const { root } = each.body;
      root.visible = each.way === way && each.s - body.s < VIEW && body.s - each.s < PAST && !this.elsewhere(each);
      if (!root.visible) continue;
      round.path.point(each.s, each.x, each.y ?? options.floor(each.s, each.x), root.position);
      each.t += dt;
      if (each === here) {
        if (each.mood !== 'curious' && each.t > (each.mood === 'greet' ? 1.8 : 2.1)) this.become(each, 'curious');
      } else if (!each.done && each.mood === 'wait' && each.s > body.s && each.s - body.s < 26) this.become(each, 'greet');
      else if (!each.done && each.mood !== 'wait' && each.t > 3) this.become(each, 'wait');
      const by = between(Math.atan2(hero.x - root.position.x, hero.z - root.position.z) - root.rotation.y);
      root.rotation.y += by * (1 - Math.exp(-dt * 2.6));
      root.updateMatrixWorld(true);
      each.body.update(dt, { mood: each.mood, t: each.t, given: each.done, gaze: root.worldToLocal(v.copy(hero).setY(hero.y + 0.8)) });
    }
  }

  /** Does he still sit in a cage, or carry her? Then he does not stand at his stop. */
  private elsewhere({ who, s }: Resident): boolean {
    const { round } = this;
    if (this.carrier === who) return true;
    // Whoever still runs the race cannot wait at the finish.
    if (who === 'zrzka' && round.rival && this.arrived < 1 && s > round.rival.to - 5 && s < round.rival.to + 60) return true;
    const cage = round.current.switches.find((each) => each.frees === who && each.s < s);
    return cage !== undefined && round.body.s < s - 24 && (cage.rung < 0 || round.clock - cage.rung < 2.6);
  }
  /** Whoever carries her just now. */
  carrier: FolkId | null = null;

  /** The owl comes down where her shadow is, and off again to the other side. */
  private hunt(dt: number, hero: THREE.Vector3): void {
    const { round, v, o, wing } = this;
    const { owl } = round;
    if (!this.owl) return;
    const { root } = this.owl;
    const fresh = !root.visible;
    root.visible = owl.phase !== 'away';
    if (!root.visible) return;
    const t = owl.phase === 'shadow' ? owl.t - OWL.shadow : owl.t;
    dive(t, o);
    v.copy(root.position);
    round.path.point(owl.s + o.s, owl.x + o.x * wing, Math.max(owl.y, round.land.ground(owl.s)) + o.y, root.position);
    v.subVectors(root.position, v);
    const goal = fresh ? Math.PI - round.path.heading(owl.s) + Math.PI : Math.atan2(v.x, v.z);
    root.rotation.y = fresh ? goal : root.rotation.y + between(goal - root.rotation.y) * (1 - Math.exp(-dt * 9));
    root.updateMatrixWorld(true);
    const strikes = t > -0.7 && t < 0.18;
    this.owl.update(dt, { mode: strikes ? 'pounce' : 'chase', t: strikes ? t + 0.7 : 0.1, speed: 16, look: 0, gaze: root.worldToLocal(this.gaze.copy(hero)) });
  }

  /** Whatever comes from behind. When it is over it falls back. */
  private follow(dt: number, hero: THREE.Vector3): void {
    const { round } = this;
    const now = round.chaser;
    const next = now && this.chasers.get(now.look);
    if (next && next !== this.chaser?.body) {
      if (this.chaser) this.chaser.body.root.visible = false;
      this.chaser = { body: next, gone: 0 };
    }
    const { chaser } = this;
    if (!chaser) return;
    chaser.gone = now ? 0 : chaser.gone + dt;
    const { root } = chaser.body;
    root.visible = chaser.gone < 4 && round.way === 0;
    if (!root.visible) return;
    const far = (now?.gap ?? 6) + chaser.gone * 9;
    const print = chaser.body.climbs ? this.prints.behind(Math.max(0.8, far)) : null;
    const s = print?.s ?? round.body.s - far;
    const x = print?.x ?? round.body.x * 0.35;
    this.v.copy(root.position);
    round.path.point(s, x, print?.y ?? round.land.ground(s), root.position);
    const climbing = print?.climbing ?? false;
    root.rotation.set(damp(root.rotation.x, climbing ? -Math.PI / 2 : 0, 14, dt), Math.PI - round.path.heading(s), 0, 'YXZ');
    chaser.body.update(dt, { far, speed: clamp(this.v.distanceTo(root.position) / Math.max(dt, 1e-3), 0, 24), climbing, hero });
  }

  /** Zrzka runs her own race. */
  private compete(dt: number): void {
    const { round, pose, v } = this;
    const { rival } = round;
    if (!rival || !this.rival) return;
    const { root } = this.rival;
    const home = this.residents.find((each) => each.way === 0 && each.who === 'zrzka' && each.s > rival.to - 5 && each.s < rival.to + 60);
    this.arrived = rival.state === 'race' || !home ? 0 : Math.min(1, this.arrived + dt / 1.5);
    root.visible = round.way === 0 && this.arrived < 1;
    v.copy(root.position);
    // Side by side they do not run through each other, and nobody stands between her and the camera.
    const [ahead, aside] = [rival.s - round.body.s, rival.x - round.body.x];
    this.dodge = damp(this.dodge, ahead > -10 && ahead < 3.5 && Math.abs(aside) < 2.4 ? 2.1 * (aside < -0.3 ? -1 : 1) : 0, 5, dt);
    round.path.point(rival.s, rival.x + this.dodge, rival.y, root.position);
    if (home && this.arrived > 0) {
      round.path.point(home.s, home.x, home.y ?? round.land.ground(home.s), this.place);
      const k = ease(this.arrived);
      root.position.set(lerp(root.position.x, this.place.x, k), lerp(root.position.y, this.place.y, Math.min(1, this.arrived * 3)), lerp(root.position.z, this.place.z, k));
    }
    const up = root.position.y - v.y;
    v.subVectors(root.position, v).setY(0);
    const pace = v.length() / Math.max(dt, 1e-3) / 11.5;
    this.turn += between(round.path.heading(rival.s) + rival.face - this.turn) * (1 - Math.exp(-dt * 12));
    root.rotation.y = Math.PI - this.turn;
    pose.mode = rival.mode === 'ground' || this.arrived > 0.3 ? (pace > 0.06 ? 'run' : 'stand') : rival.mode;
    pose.speed = damp(pose.speed, clamp(pace, 0, 1.6), 10, dt);
    pose.rise = clamp(up / Math.max(dt, 1e-3) / 15.6, -2, 1);
    pose.climbY = pose.mode === 'climb' ? 1 : 0;
    pose.joy = rival.state === 'lost' && rival.mode === 'ground' ? 1 : 0;
    this.rival.update(dt, pose);
  }

  dispose(): void {
    for (const { body } of this.residents) body.dispose();
    for (const { folk } of this.captives) folk.dispose();
    for (const body of this.chasers.values()) body.dispose();
    this.owl?.dispose();
    this.rival?.dispose();
    this.jay.dispose();
  }
}
