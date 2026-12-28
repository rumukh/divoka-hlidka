import { FlightPath } from '../core/path';
import { Random } from '../core/rng';
import { pageOf } from '../learn/pages';
import type { Task, TaskResult } from '../learn/types';
import { Duel } from './duel';
import { awayFrom, axisAt, CRUMBLY, depthOf, gapTo, girth, jetAt, OBSTACLES, PENDULUM, placeAt, type Spot, swingAt } from './obstacles';
import { type Perks, PLAIN } from './perks';
import type {
  Challenge,
  ChallengeSpec,
  Chaser,
  Entity,
  FlightEvent,
  FlightInput,
  FlightResult,
  LevelDef,
  Option,
  Rival,
  Section,
  Shot,
  Spawn,
  TaskSource,
} from './types';

/**
 * One flight through a level: steering, catching, crashing, echo, turbo, secret passages and the
 * challenges. Pure logic in path space with a fixed step; the view only reads it. The same seed, tasks
 * and inputs always give the same flight, which is what the bot tests rely on.
 */

export { axisAt, girth, PENDULUM };

export const STEP = 1 / 60;
export const CRUISE = 23;
const TAU = Math.PI * 2;
export const AGILITY = 17;
const DASH_TIME = 0.42;
const DASH_WAIT = 0.62;
export const TURBO_TIME = 4.2;
const ECHO_SPEED = 62;
const ECHO_TIME = 2.4;
const COMBO_TIME = 2.8;
/** Strike: time to reach an option, and to bounce back from a wrong one. */
const STRIKE_TIME = 0.3;
/**
 * The hero hovers nearer to the camera than the answers. At this share of an answer's distance from
 * the middle he appears right below it, so that is where he aims at it.
 */
const AIM = 0.57;
/** In front of answers he hovers this low, whatever is pressed, so that he never hides one of them. */
export const HOVER = -1.3;
/** Seconds until a direction held down moves the aim in a swarm once more: the first time, and then. */
const AGAIN = [0.38, 0.24] as const;
/** After a strike in a swarm the aim goes on by itself. For so many seconds a push still counts from the lantern that was struck. */
const LINGER = 0.5;
/** Distances at which rushing and crossing things start to move. */
const RUSH_AHEAD = 105;
const CROSS_AHEAD = 60;
/** A golden mosquito gives up after so many seconds and vanishes. */
const GOLD_TIME = 11;
/** Shooters spit once in so many seconds, while the hero is so far away. */
const RELOAD = 1.9;
const GUN_RANGE = [20, 66] as const;
/** From so many insects on a swarm counts as one that can be caught completely. */
const SWARM = 5;
/** Secret passages lie far below everything else. */
const BELOW = -2000;

/** A number lock takes numbers at once, also while the hero still shakes his head about the last one. */
export const TYPING: ReadonlySet<Challenge['phase']> = new Set(['enter', 'think', 'wrong']);
/** Is the wrong answer `given` the number from which the second hint goes on? Then the first step is done. */
export function isHalfway(task: Task, given: string): boolean {
  if (task.mechanic !== 'pick' && task.mechanic !== 'lock') return false;
  // Some of the spaces do not break lines, and those in 1 000 belong to the number.
  const joined = (text: string): string => text.replace(/\s/g, ' ').replace(/(\d) (?=\d{3}(?!\d))/g, '$1');
  const number = /^\d+/.exec(joined(given))?.[0];
  if (number === undefined) return false;
  // How the hints name a result on the way: "6 · 5 = 30", "V závorce je 10", "Dohromady ubíráš 40", "Je to 130 cm".
  const named = `(?:=|V závorce (?:je|jsou)|ubíráš) ?${number}(?!\\d)|je to ${number} (?:cm|m|km|g|kg|Kč|min)`;
  return new RegExp(named, 'i').test(joined(task.hints[1]?.text.cs ?? ''));
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const spot: Spot = { x: 0, y: 0 };

export interface FlightOptions {
  perks?: Perks;
  /** The hero and everything that moves are this much faster or slower. */
  pace?: number;
  /** Goes on where an earlier flight was broken off. */
  from?: Snapshot | null;
}

/** Numbers that grow during a flight. */
const COUNTERS = ['points', 'dust', 'bugs', 'gems', 'bestCombo', 'crashes', 'stings', 'answers', 'firstTry', 'helped', 'streak', 'time', 'air', 'near', 'passes', 'formations', 'parries', 'gold', 'smashed', 'races', 'escapes', 'foes', 'charge'] as const;

/** What is needed to go on with a flight later. Plain data. */
export type Snapshot = { s: number; secrets: number[]; challenges: number; page?: string } & Record<(typeof COUNTERS)[number], number>;

/** The level itself or one of its secret passages. */
interface Way {
  path: FlightPath;
  sections: readonly Section[];
  entities: Entity[];
  /** Everything before this one lies far behind. */
  first: number;
  section: number;
  lines: { s: number; line: string }[];
  cues: { s: number; cue: string }[];
  queue: { spec: ChallengeSpec; start: number; limit: number }[];
}

export class Flight {
  /** The way that is flown now: 0 = the level itself, then its secret passages. */
  way = 0;
  readonly ways: readonly Way[];
  path: FlightPath;
  entities: Entity[];
  readonly events: FlightEvent[] = [];
  readonly rng: Random;
  readonly perks: Perks;
  readonly pace: number;
  readonly duel = new Duel(this);

  time = 0;
  /** Seconds without a task. */
  air = 0;
  s = 0;
  speed = CRUISE * 0.6;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** Steering actually applied (smoothed), for the pose. */
  steerX = 0;
  steerY = 0;
  /** What the wind does to the hero now, in units per second. */
  readonly wind = { x: 0, y: 0 };
  /** Remaining dash, 1 to 0. */
  dash = 0;
  private dashWait = 0;
  /** Seconds of turbo and ring boost left. */
  turbo = 0;
  boost = 0;
  charge = 0;
  /** Sonar: age in seconds or -1; origin in path space. */
  echoAge = -1;
  echoFrom = { s: 0, x: 0, y: 0 };
  echoWait = 0;
  hurt = 0;
  /** Seconds in which nothing can happen to him, without being hurt. */
  safe = 0;
  shields: number;
  joy = 0;
  /** Offset of a strike from the ordinary position: forward, and the place aimed at. */
  lunge = 0;
  challenge: Challenge | null = null;
  rival: Rival | null = null;
  chaser: Chaser | null = null;

  points = 0;
  dust = 0;
  bugs = 0;
  bugsTotal = 0;
  gems = 0;
  combo = 0;
  private comboLeft = 0;
  bestCombo = 0;
  crashes = 0;
  stings = 0;
  near = 0;
  passes = 0;
  formations = 0;
  parries = 0;
  gold = 0;
  smashed = 0;
  races = 0;
  escapes = 0;
  foes = 0;
  answers = 0;
  firstTry = 0;
  /** Answers that were right at once after a hint. */
  helped = 0;
  streak = 0;
  /** Numbers of the secret passages found. */
  readonly secrets: number[] = [];
  /** The page that lies open: the next questions are about it, too. */
  page: string | undefined;
  private closed = false;
  finished = false;
  private dustRun = 0;
  private dustPause = 0;
  private charged = false;

  private challengeCount = 0;
  private strikeFrom = { x: 0, y: 0 };
  private count = 0;
  private readonly swarms = new Map<number, { left: number; size: number }>();
  /** Where the stardust leads, in the order of the path. */
  private readonly trail: readonly Entity[];
  private back = { s: 0, x: 0, y: 0 };

  constructor(
    readonly level: LevelDef,
    private readonly source: TaskSource,
    seed: string,
    options: FlightOptions = {},
  ) {
    this.rng = new Random(seed);
    this.perks = options.perks ?? PLAIN;
    this.pace = options.pace ?? 1;
    this.shields = this.perks.shields;
    this.ways = [
      this.build(level.sections, level.start),
      ...(level.secrets ?? []).map((secret, i) => this.build(secret.sections, { x: 3000 * i, y: BELOW, z: 0 })),
    ];
    const main = this.ways[0] as Way;
    this.path = main.path;
    this.entities = main.entities;
    this.bugsTotal = main.entities.filter((e) => e.kind === 'bug').length;
    this.trail = main.entities.filter((e) => e.kind === 'dust' || e.kind === 'ring').map((e) => ({ ...e }));
    if (options.from) this.resume(options.from);
  }

  /** Time for everything that moves by itself. */
  get now(): number {
    return this.time * this.pace;
  }

  /** Can something hurt him at this moment? */
  get open(): boolean {
    return this.hurt <= 0 && this.safe <= 0;
  }

  private get current(): Way {
    return this.ways[this.way] as Way;
  }

  /** Index of the first entity that is not far behind. */
  get first(): number {
    return this.current.first;
  }

  /** The part of the level (or of the passage) he is in. */
  get section(): Section {
    const { sections, section } = this.current;
    return sections[Math.max(0, section)] as Section;
  }

  // ------------------------------------------------------------------------------- set-up

  private build(sections: readonly Section[], start?: { x: number; y: number; z: number }): Way {
    const path = new FlightPath(sections, start);
    const way: Way = { path, sections, entities: [], first: 0, section: -1, lines: [], cues: [], queue: [] };
    sections.forEach((section, i) => {
      const at = path.starts[i] as number;
      for (const line of section.lines ?? []) way.lines.push({ s: at + line.at, line: line.line });
      for (const cue of section.cues ?? []) way.cues.push({ s: at + cue.at, cue: cue.cue });
      for (const spawn of section.spawn ?? []) this.place(way, spawn, at);
    });
    way.entities.sort((a, b) => a.s - b.s);
    return way;
  }

  private add(way: Way, kind: Entity['kind'], s: number, x: number, y: number, radius: number, more: Partial<Entity> = {}): void {
    way.entities.push({
      id: this.count++,
      kind,
      s,
      x,
      y,
      radius,
      alive: true,
      baseX: x,
      baseY: y,
      phase: this.rng.range(0, TAU),
      swing: 0,
      armored: false,
      stunned: 0,
      hidden: false,
      low: 0,
      high: 0,
      look: '',
      fallen: 0,
      pulled: false,
      move: null,
      began: -1,
      rush: 0,
      cross: null,
      holes: [],
      brittle: false,
      arms: 0,
      long: 0,
      spin: 0,
      cycle: null,
      flat: false,
      group: 0,
      gun: false,
      reload: 0,
      gold: false,
      secret: 0,
      needs: null,
      passed: false,
      ...more,
    });
  }

  private place(way: Way, spawn: Spawn, start: number): void {
    const s = start + spawn.at;
    const move = 'move' in spawn ? (spawn.move ?? null) : null;
    switch (spawn.kind) {
      case 'dust': {
        const { count, gap = 3.2, x = 0, y = 0, amp = 3 } = spawn;
        const [toX, toY] = spawn.to ?? [x, y];
        for (let i = 0; i < count; i++) {
          const t = count > 1 ? i / (count - 1) : 0;
          let px = x + (toX - x) * t;
          let py = y + (toY - y) * t;
          let ps = s + i * gap;
          if (spawn.pattern === 'wave') px += Math.sin(t * Math.PI * 2) * amp;
          else if (spawn.pattern === 'arc') py += Math.sin(t * Math.PI) * amp;
          else if (spawn.pattern === 'helix') {
            px += Math.cos(i * 0.62) * amp;
            py += Math.sin(i * 0.62) * amp;
          } else if (spawn.pattern === 'ring') {
            ps = s;
            px += Math.cos((i / count) * Math.PI * 2) * amp;
            py += Math.sin((i / count) * Math.PI * 2) * amp;
          }
          this.add(way, 'dust', ps, px, py, 1.5);
        }
        break;
      }
      case 'bugs': {
        const { count, x = 0, y = 0, size = 3, armored = false, gun = false, gold = false } = spawn;
        const group = this.count + 1;
        if (count >= SWARM && !gold) this.swarms.set(group, { left: count, size: count });
        for (let i = 0; i < count; i++) {
          let bx = x;
          let by = y;
          let bs = s;
          let more: Partial<Entity> = {};
          const k = i - (count - 1) / 2;
          if (spawn.pattern === 'line') bx += k * size;
          else if (spawn.pattern === 'vee') {
            bx += k * size;
            bs += Math.abs(k) * 3.4;
            by += Math.abs(k) * 0.5;
          } else if (spawn.pattern === 'circle') {
            bx += Math.cos((i / count) * Math.PI * 2) * size;
            by += Math.sin((i / count) * Math.PI * 2) * size;
          } else if (spawn.pattern === 'wave') {
            bs += i * 5.5;
            bx += Math.sin(i * 0.9) * size;
            by += Math.cos(i * 0.7) * size * 0.35;
          } else if (spawn.pattern === 'snake') {
            // They follow one another along a line that winds all the time.
            bs += i * 4.4;
            more = { swing: size * 0.6, phase: -i * 0.55 };
          } else {
            bs += this.rng.range(0, count * 1.6);
            bx += this.rng.range(-size, size);
            by += this.rng.range(-size, size) * 0.55;
          }
          this.add(way, 'bug', bs, bx, by, armored ? 1.5 : 1.6, { armored, swing: this.rng.range(0.25, 0.8), group, gun, gold, reload: 0.5 + this.rng.range(0, 1.2), ...more });
        }
        break;
      }
      case 'ring':
        this.add(way, 'ring', s, spawn.x ?? 0, spawn.y ?? 0, 3.3, { move });
        break;
      case 'gem':
        this.add(way, 'gem', s, spawn.x, spawn.y, 1.9, { hidden: spawn.hidden ?? false });
        break;
      case 'post':
        this.add(way, 'post', s, spawn.x, 0, spawn.radius, { low: spawn.bottom ?? -60, high: spawn.top ?? 60, look: spawn.look, move });
        break;
      case 'beam':
        this.add(way, 'beam', s, 0, spawn.y, spawn.radius, { low: spawn.left ?? -60, high: spawn.right ?? 60, look: spawn.look, move });
        break;
      case 'ball': {
        const { cross } = spawn;
        this.add(way, 'ball', s, spawn.x, spawn.y, spawn.radius, {
          look: spawn.look,
          move,
          rush: spawn.rush ?? 0,
          cross: cross ? { x: cross.x, y: cross.y ?? spawn.y, time: cross.time, high: cross.high ?? 0, ahead: cross.ahead ?? CROSS_AHEAD } : null,
        });
        break;
      }
      case 'fall':
        this.add(way, 'fall', s, spawn.x, 0, spawn.radius, { low: -60, high: spawn.top, look: spawn.look });
        break;
      case 'wall':
        this.add(way, 'wall', s, spawn.x ?? 0, spawn.y ?? 0, 0.9, { look: spawn.look, holes: spawn.holes, brittle: spawn.brittle ?? false, move });
        break;
      case 'hoop':
        this.add(way, 'hoop', s, spawn.x, spawn.y, spawn.thick, { look: spawn.look, long: spawn.radius, move });
        break;
      case 'rotor':
        this.add(way, 'rotor', s, spawn.x, spawn.y, spawn.radius, { look: spawn.look, arms: spawn.arms, long: spawn.long, spin: spawn.speed, phase: spawn.phase ?? this.rng.next(), move });
        break;
      case 'jet': {
        const { from = 'floor', reach = 60 } = spawn;
        const flat = from === 'left' || from === 'right';
        const side = from === 'floor' || from === 'left';
        this.add(way, 'jet', s, spawn.x ?? 0, spawn.y ?? 0, spawn.radius, {
          look: spawn.look,
          flat,
          low: side ? -60 : reach === 60 ? -60 : reach,
          high: side ? reach : 60,
          cycle: { period: spawn.period, on: spawn.on, phase: spawn.phase ?? this.rng.next() },
        });
        break;
      }
      case 'door':
        this.add(way, 'door', s, spawn.x, spawn.y, 3.1, { hidden: true, secret: spawn.secret, needs: spawn.needs ?? null });
        break;
    }
  }

  // ------------------------------------------------------------------------- break and resume

  /** Everything needed to go on from the next part of the level. */
  snapshot(): Snapshot {
    const { path, section } = this.ways[0] as Way;
    const counters = Object.fromEntries(COUNTERS.map((key) => [key, this[key]])) as Record<(typeof COUNTERS)[number], number>;
    return { s: path.starts[section + 1] ?? this.s, secrets: [...this.secrets], challenges: this.challengeCount, ...(this.page === undefined ? {} : { page: this.page }), ...counters };
  }

  private resume(from: Snapshot): void {
    const main = this.ways[0] as Way;
    if (!(from.s > 0 && from.s < main.path.length - 60)) return;
    for (const key of COUNTERS) this[key] = Number(from[key]) || 0;
    this.s = from.s;
    this.challengeCount = Number(from.challenges) || 0;
    this.secrets.push(...(from.secrets ?? []));
    if (typeof from.page === 'string') {
      // It was read some time ago, so it is shown again before the next question.
      this.page = from.page;
      this.closed = true;
    }
    main.section = main.path.section(from.s) - 1;
    main.lines = main.lines.filter((line) => line.s >= from.s);
    main.cues = main.cues.filter((cue) => cue.s >= from.s);
    while (main.first < main.entities.length && (main.entities[main.first] as Entity).s < this.s - 25) main.first++;
    this.safe = 1.5;
  }

  // ---------------------------------------------------------------------------------- step

  step(input: FlightInput): void {
    if (this.finished) return;
    const dt = STEP;
    this.time += dt;
    if (!this.challenge) this.air += dt;
    this.timers(dt);
    this.enterSection();
    const { queue } = this.current;
    if (this.challenge) this.think(input, dt);
    else if (queue.length > 0 && this.s >= (queue[0] as { start: number }).start) this.begin();
    this.act(input);
    this.move(input, dt);
    this.meet(dt);
    this.duel.update(dt);
    this.race(dt);
    this.flee(dt);
    const left = this.path.length - this.s;
    if (this.way > 0) {
      if (left < 24) this.leaveSecret();
    } else if (left <= 30) {
      this.finished = true;
      this.events.push({ type: 'finish' });
    }
  }

  private timers(dt: number): void {
    this.dashWait = Math.max(0, this.dashWait - dt);
    this.echoWait = Math.max(0, this.echoWait - dt);
    this.dash = Math.max(0, this.dash - dt / (DASH_TIME * this.perks.dash));
    this.boost = Math.max(0, this.boost - dt);
    this.hurt = Math.max(0, this.hurt - dt / 0.9);
    this.safe = Math.max(0, this.safe - dt);
    this.joy = Math.max(0, this.joy - dt / 1.3);
    if (this.turbo > 0) {
      this.turbo = Math.max(0, this.turbo - dt);
      if (this.turbo === 0) this.events.push({ type: 'turbo', on: false });
    }
    if (this.combo > 0 && !this.challenge) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) {
        if (this.combo >= 5) this.events.push({ type: 'comboLost' });
        this.combo = 0;
      }
    }
    this.dustPause += dt;
    if (this.dustPause > 0.9) this.dustRun = 0;
    if (this.echoAge >= 0) {
      const before = this.echoAge * ECHO_SPEED;
      this.echoAge += dt;
      this.sweep(before, this.echoAge * ECHO_SPEED);
      if (this.echoAge > ECHO_TIME * this.perks.echo) this.echoAge = -1;
    }
  }

  private enterSection(): void {
    const { current } = this;
    const { path, sections, queue, lines, cues } = current;
    const index = path.section(this.s);
    while (current.section < index) {
      current.section++;
      const section = sections[current.section] as Section;
      const start = path.starts[current.section] as number;
      this.events.push({ type: 'section', index: current.section, zone: section.zone });
      for (const line of [section.say ?? []].flat()) this.events.push({ type: 'say', line });
      this.how = [section.how ?? []].flat();
      if (section.tip) this.events.push({ type: 'tip', tip: section.tip });
      const list = section.challenges ?? [];
      const slice = section.length / Math.max(1, list.length);
      list.forEach((spec, i) => queue.push({ spec, start: start + i * slice, limit: start + (i + 1) * slice - 24 }));
      if (this.way > 0) continue;
      this.duel.enter(section, start);
      if (section.race) {
        const { who, pace } = section.race;
        const to = path.starts[current.section + section.race.sections] ?? path.length - 40;
        this.rival = { who, s: this.s + 3, x: -4, y: 1, vx: 0, vy: 0, speed: this.speed, from: start, to, pace, state: 'race' };
        this.events.push({ type: 'race', who, phase: 'start' });
      }
      this.pursue(section);
    }
    while (lines[0] && lines[0].s <= this.s) this.events.push({ type: 'say', line: (lines.shift() as { line: string }).line });
    while (cues[0] && cues[0].s <= this.s) this.events.push({ type: 'cue', cue: (cues.shift() as { cue: string }).cue });
  }

  private act(input: FlightInput): void {
    if (input.echo && this.echoWait <= 0) {
      this.echoAge = 0;
      this.echoWait = 1.5;
      this.echoFrom = { s: this.s, x: this.x, y: this.y };
      if (this.challenge) this.challenge.revealed = true;
      this.events.push({ type: 'echo' });
    }
    if (input.turbo && this.charge >= 1 && this.turbo <= 0 && !this.challenge) {
      this.turbo = TURBO_TIME * this.perks.turbo;
      this.charge = 0;
      this.charged = false;
      this.events.push({ type: 'turbo', on: true });
    }
    if (input.dash && this.dashWait <= 0 && this.hurt < 0.6) {
      if (this.challenge) {
        if (this.challenge.phase === 'think' && this.challenge.target >= 0) this.strike(this.challenge.target);
      } else {
        this.dash = 1;
        this.dashWait = DASH_WAIT * this.perks.dashWait;
        this.events.push({ type: 'dash' });
      }
    }
  }

  /** The answer under the mouse pointer, or -1 while the hero aims by himself. */
  pointed = -1;
  /** Distance flown in successful strikes. The camera follows later, without a jump. */
  struck = 0;
  /** Place of the answer he aims at in a swarm. */
  private readonly sight = { x: 0, y: 0 };
  /** Direction held down in a swarm, and the time until it counts again. */
  private readonly push = { x: 0, y: 0, wait: 0 };
  /** Half width of the space for the hero. */
  private room = Infinity;

  private move(input: FlightInput, dt: number): void {
    const { section, perks } = this;
    let goal = CRUISE * (section.speed ?? 1) * this.pace * perks.speed;
    if (this.turbo > 0) goal *= 1.8;
    else if (this.boost > 0) goal *= 1.45;
    if (this.hurt > 0.45) goal *= 0.45;
    const c = this.challenge;
    if (c) {
      // Hover: slower and slower towards the limit, never beyond it.
      if (c.anchor >= 0) goal = clamp((c.limit - this.s) * 1.15, 0, 21);
      else {
        goal = Math.max(2.4, 11 * Math.exp(-c.thinkMs / 9000));
        goal = Math.min(goal, Math.max(0, (c.limit - this.s) * 0.45));
      }
      if (c.phase === 'strike') goal = Math.min(goal, 4);
    }
    this.speed += (goal - this.speed) * (1 - Math.exp(-dt * (goal > this.speed ? 2.4 : 4.2)));
    this.s += (this.speed + 30 * this.dash * this.dash) * dt;

    const frame = this.path.frame(this.s);
    // In front of a number lock there is nothing to aim at; he stays above the keys.
    const control = this.hurt > 0.55 || c?.phase === 'strike' || c?.task.mechanic === 'lock' ? 0.25 : 1;
    const ix = clamp(input.x, -1, 1) * control;
    const iy = clamp(input.y, -1, 1) * control;
    this.steerX += (ix - this.steerX) * (1 - Math.exp(-dt * 12));
    this.steerY += (iy - this.steerY) * (1 - Math.exp(-dt * 12));
    const agility = AGILITY * perks.agility * (c ? 0.85 : this.pace) * (this.turbo > 0 ? 1.15 : 1);
    this.vx += (ix * agility - this.vx) * (1 - Math.exp(-dt * 10));
    this.vy += (iy * agility * 0.78 - this.vy) * (1 - Math.exp(-dt * 10));
    const swarm = c?.task.mechanic === 'hunt';
    if (c && swarm && this.pointed < 0) this.browse(c, clamp(input.x, -1, 1), clamp(input.y, -1, 1), dt);
    if (c && c.phase !== 'strike') {
      // Below the answers: in front of a row he chooses by flying left and right, in a swarm he follows
      // the answer he aims at.
      this.vy = (HOVER + this.steerY * 0.3 - this.y) * 5;
      if (swarm) this.vx = (this.sight.x * AIM - this.x) * 5;
    }
    this.blow(c ? undefined : section.wind, dt);
    this.x += (this.vx + this.wind.x) * dt;
    this.y += (this.vy + this.wind.y) * dt;
    // During a task the corridor is only as wide as needed, so that he stays in the picture.
    const full = Math.max(1, frame.width - 0.7);
    const widest = c ? Math.max(0, ...c.options.map((o) => Math.abs(o.x))) : 0;
    const row = !c ? full : c.task.mechanic === 'hunt' ? widest + 1.2 : c.task.mechanic === 'lock' ? 1.5 : widest * AIM + 0.3;
    this.room = Math.min(this.room, full);
    this.room += (Math.min(row, full) - this.room) * (1 - Math.exp(-dt * 4));
    const w = this.room;
    const h = Math.max(1, frame.height - 0.5);
    if (Math.abs(this.x) > w) {
      this.x = clamp(this.x, -w, w);
      this.vx = 0;
    }
    if (Math.abs(this.y) > h) {
      this.y = clamp(this.y, -h, h);
      this.vy = 0;
    }
  }

  private blow(wind: Section['wind'], dt: number): void {
    const k = wind ? 1 - (wind.gust ?? 0) * (0.5 + 0.5 * Math.cos((this.now / (wind.period ?? 4)) * TAU)) : 0;
    const soft = 1 - Math.exp(-dt * 3);
    this.wind.x += ((wind?.x ?? 0) * k - this.wind.x) * soft;
    this.wind.y += ((wind?.y ?? 0) * k - this.wind.y) * soft;
  }

  /**
   * A push moves the aim to the next answer in that direction; held down, it goes on step by step. Pushes
   * count during a strike as well: whoever plays quickly is already on the way to the next lantern.
   */
  private browse(c: Challenge, ix: number, iy: number, dt: number): void {
    const { push, sight } = this;
    const flat = Math.abs(ix) >= Math.abs(iy);
    const dx = flat && Math.abs(ix) > 0.45 ? Math.sign(ix) : 0;
    const dy = !flat && Math.abs(iy) > 0.45 ? Math.sign(iy) : 0;
    const held = dx === push.x && dy === push.y;
    push.x = dx;
    push.y = dy;
    push.wait = held ? push.wait - dt : 0;
    if ((dx === 0 && dy === 0) || push.wait > 0 || c.phase === 'enter' || c.phase === 'done') return;
    push.wait = AGAIN[held ? 1 : 0];
    let best = -1;
    let least = Infinity;
    c.options.forEach((o, i) => {
      if (o.gone) return;
      const along = (o.x - sight.x) * dx + (o.y - sight.y) * dy;
      const aside = Math.abs(dx ? o.y - sight.y : o.x - sight.x);
      if (along < 1 || along + aside * 2 >= least) return;
      least = along + aside * 2;
      best = i;
    });
    if (best < 0) return;
    const { x, y } = c.options[best] as Option;
    Object.assign(sight, { x, y });
  }

  // ------------------------------------------------------------------------------ meetings

  private meet(dt: number): void {
    const { current, now, perks } = this;
    const list = current.entities;
    // Everything far behind has been dealt with.
    while (current.first < list.length && (list[current.first] as Entity).s < this.s - 25) current.first++;
    const fast = this.dash > 0.05 || this.turbo > 0;
    for (let i = current.first; i < list.length; i++) {
      const e = list[i] as Entity;
      const ahead = e.s - this.s;
      if (ahead > 130) break;
      if (!e.alive) continue;
      switch (e.kind) {
        case 'dust': {
          const reach = (this.turbo > 0 ? 7 : 3.3) * perks.magnet;
          const d = Math.hypot(e.x - this.x, e.y - this.y);
          if (!e.pulled && ahead < 9 && ahead > -2 && d < reach) e.pulled = true;
          if (e.pulled) {
            const k = 1 - Math.exp(-dt * 13);
            e.x += (this.x - e.x) * k;
            e.y += (this.y - e.y) * k;
            // Never far behind him: there it would hang right in front of the camera.
            e.s = Math.max(e.s + (this.s + 0.6 - e.s) * k * 0.6, this.s - 1.2);
          }
          if (Math.abs(ahead) < 1.7 && Math.hypot(e.x - this.x, e.y - this.y) < e.radius) this.takeDust(e);
          break;
        }
        case 'bug': {
          e.stunned = Math.max(0, e.stunned - dt);
          if (e.gold) this.lure(e, ahead, dt);
          else if (e.stunned <= 0) {
            e.x = e.baseX + Math.sin(now * 1.7 + e.phase) * e.swing * 1.6;
            e.y = e.baseY + Math.sin(now * 2.3 + e.phase * 1.7) * Math.min(e.swing, 1);
          }
          if (!e.alive) break;
          if (this.turbo > 0 && ahead < 14 && ahead > -1 && Math.hypot(e.x - this.x, e.y - this.y) < 6) {
            e.baseX += (this.x - e.baseX) * dt * 6;
            e.baseY += (this.y - e.baseY) * dt * 6;
          }
          if (e.gun && e.stunned <= 0 && !this.challenge && ahead > GUN_RANGE[0] && ahead < GUN_RANGE[1]) {
            e.reload -= dt * this.pace;
            if (e.reload <= 0) {
              e.reload += RELOAD;
              this.duel.shoot(e.s - 1.5, e.x, e.y);
            }
          }
          const reach = e.radius + (fast ? 1.1 : 0.25);
          if (Math.abs(ahead) < 1.5 + (fast ? 1 : 0) && Math.hypot(e.x - this.x, e.y - this.y) < reach) {
            if (e.armored && !fast && e.stunned <= 0) {
              if (this.open) {
                this.sting(e.id, e.x);
                e.stunned = 2.5;
              }
            } else this.takeBug(e);
          }
          break;
        }
        case 'ring':
          if (e.move) this.shift(e);
          if (ahead <= 0 && ahead > -3) {
            e.alive = false;
            if (Math.hypot(e.x - this.x, e.y - this.y) < e.radius + 0.5) {
              this.boost = 1.5;
              this.reward(25, 0.08);
              this.events.push({ type: 'ring', id: e.id });
            }
          }
          break;
        case 'gem':
          if (!e.hidden && Math.abs(ahead) < 1.9 && Math.hypot(e.x - this.x, e.y - this.y) < e.radius + 0.6) {
            e.alive = false;
            this.gems++;
            this.points += 250;
            this.addCharge(0.2);
            this.events.push({ type: 'gem', id: e.id, count: this.gems });
          }
          break;
        case 'door':
          if (!e.hidden && !this.challenge && Math.abs(ahead) < 1.9 && Math.hypot(e.x - this.x, e.y - this.y) < e.radius && this.opens(e)) {
            this.enterSecret(e);
            return;
          }
          break;
        default:
          this.wake(e, ahead, dt);
          this.obstacle(e, ahead);
      }
    }
  }

  private shift(e: Entity): void {
    const p = placeAt(e, this.now, spot);
    e.x = p.x;
    e.y = p.y;
  }

  /** Starts and moves what does not keep still. */
  private wake(e: Entity, ahead: number, dt: number): void {
    if (e.kind === 'fall') {
      if (e.fallen === 0 && ahead < 62) {
        e.fallen = 0.001;
        this.events.push({ type: 'fall', id: e.id, landed: false });
      } else if (e.fallen > 0 && e.fallen < 1) {
        e.fallen = Math.min(1, e.fallen + (dt * this.pace) / 1.05);
        if (e.fallen === 1) this.events.push({ type: 'fall', id: e.id, landed: true });
      }
    } else if (e.kind === 'jet') {
      const on = jetAt(e, this.now) === 2;
      if (on && e.fallen === 0 && ahead < 70 && ahead > -4) this.events.push({ type: 'jet', id: e.id });
      e.fallen = on ? 1 : 0;
    } else if (e.rush > 0 || e.cross) {
      if (e.began < 0 && !this.challenge && ahead < (e.cross?.ahead ?? RUSH_AHEAD)) {
        e.began = this.now;
        this.events.push({ type: 'warn', id: e.id });
      }
      if (e.began >= 0) e.s -= e.rush * this.pace * dt;
    }
    if (e.move || e.cross) this.shift(e);
    else if (e.look === 'pendulum') e.x = e.baseX + (PENDULUM.pivot - this.y) * Math.tan(this.swingOf(e));
  }

  /** Angle of a pendulum now, positive to the right. */
  swingOf(e: Entity): number {
    return swingAt(e, this.now);
  }

  private obstacle(e: Entity, ahead: number): void {
    if (this.challenge) return;
    const { body, crush, comet } = this.perks;
    if (!e.passed && ahead <= 0) {
      e.passed = true;
      if (this.open && (e.kind !== 'fall' || e.fallen >= 1)) {
        const gap = gapTo(e, this.x, this.y, this.now, body);
        if (e.kind === 'wall') {
          if (gap > body) {
            this.passes++;
            this.reward(20, 0.03);
            this.events.push({ type: 'pass', id: e.id });
          }
        } else if (gap > body && gap < body + 1.15) {
          this.near++;
          this.reward(10, 0.025);
          this.events.push({ type: 'near', id: e.id });
        }
      }
    }
    if (Math.abs(ahead) > depthOf(e) || (e.kind === 'fall' && e.fallen < 1)) return;
    if (gapTo(e, this.x, this.y, this.now, body) > body) return;
    const dashes = this.dash > 0.05 && (e.brittle || (crush && CRUMBLY.has(e.look)));
    if (this.turbo > 0 || dashes) {
      // A comet bursts through crystal and is gently led around everything else.
      if (dashes || e.look === 'crystal' || e.kind === 'wall' || e.brittle || comet) this.smash(e, 20);
      else if (e.kind !== 'jet') this.x += Math.sign(this.x - e.x || 1) * 0.35;
      return;
    }
    if (!this.open) {
      // Whoever still reels from the last blow must not stick in a wall.
      if (e.kind === 'wall') this.smash(e, 0);
      return;
    }
    const away = awayFrom(e, this.x, this.y, this.now, spot);
    this.crash(e.id, e.look, away.x, away.y);
    if (e.kind === 'wall') this.smash(e, 0);
  }

  private smash(e: Entity, points: number): void {
    e.alive = false;
    if (points > 0) {
      this.smashed++;
      this.reward(points, 0.02);
    }
    this.events.push({ type: 'smash', id: e.id, look: e.look });
  }

  /** A blow from an obstacle in the direction (dx, dy). */
  crash(id: number, look: string, dx: number, dy: number): void {
    if (this.shielded()) return;
    this.hurt = 1;
    this.crashes++;
    this.combo = 0;
    this.speed *= 0.4;
    const push = 11 / (Math.hypot(dx, dy) || 1);
    this.vx = dx * push;
    this.vy = dy * push;
    this.dust = Math.max(0, this.dust - 5);
    this.events.push({ type: 'crash', id, look });
  }

  sting(id: number, from: number): void {
    if (this.shielded()) return;
    this.hurt = 0.7;
    this.stings++;
    this.combo = 0;
    this.speed *= 0.65;
    this.dust = Math.max(0, this.dust - 3);
    this.vx = Math.sign(this.x - from || 1) * 8;
    this.events.push({ type: 'sting', id });
  }

  private shielded(): boolean {
    if (this.shields <= 0) return false;
    this.shields--;
    this.safe = 1;
    this.events.push({ type: 'shield', left: this.shields, lost: true });
    return true;
  }

  private takeDust(e: Entity): void {
    e.alive = false;
    this.dust++;
    this.points += 5;
    this.dustRun++;
    this.dustPause = 0;
    this.addCharge(0.006);
    this.events.push({ type: 'dust', id: e.id, run: this.dustRun });
  }

  get multiplier(): number {
    return Math.min(5, 1 + Math.floor(this.combo / 5));
  }

  /** Something well done in the air: points times the combo, which goes on. Returns the points. */
  reward(points: number, charge: number): number {
    const before = this.multiplier;
    this.combo++;
    this.comboLeft = COMBO_TIME * this.perks.combo;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const won = points * this.multiplier;
    this.points += won;
    this.addCharge(charge);
    if (this.multiplier > before) this.events.push({ type: 'combo', level: this.multiplier });
    return won;
  }

  private takeBug(e: Entity): void {
    e.alive = false;
    this.bugs++;
    if (e.gold) {
      this.gold++;
      this.dust += 40;
      this.reward(150, 0.4);
      this.events.push({ type: 'gold', id: e.id, caught: true });
      return;
    }
    const points = this.reward(e.armored ? 20 : 10, e.armored ? 0.06 : 0.035);
    this.events.push({ type: 'catch', id: e.id, armored: e.armored, combo: this.combo, points });
    const swarm = this.swarms.get(e.group);
    if (swarm && --swarm.left === 0) {
      this.formations++;
      this.dust += Math.min(10, swarm.size);
      const bonus = this.reward(10 * swarm.size, 0.1);
      this.events.push({ type: 'formation', id: e.id, count: swarm.size, points: bonus });
    }
  }

  /** A drop that was sent back looks for the nearest shooter. */
  hitByShot(shot: Shot): void {
    const list = this.entities;
    for (let i = this.current.first; i < list.length; i++) {
      const e = list[i] as Entity;
      if (e.s > shot.s + 6) break;
      if (e.kind !== 'bug' || !e.alive || !e.gun || e.s < this.s + 3) continue;
      if (Math.abs(e.s - shot.s) > 4) continue;
      shot.alive = false;
      this.takeBug(e);
      return;
    }
  }

  /** A golden mosquito lets the hero come near and then keeps just out of reach. */
  private lure(e: Entity, ahead: number, dt: number): void {
    if (this.challenge) return;
    if (e.began < 0) {
      if (ahead > 26) return;
      e.began = this.now;
      this.events.push({ type: 'warn', id: e.id });
    }
    const t = this.now - e.began;
    const { width, height } = this.path.frame(e.s);
    const tired = clamp((t - 3) / 5, 0, 1);
    e.x += (Math.sin(t * 1.9 + e.phase) * width * 0.62 - e.x) * (1 - Math.exp(-dt * 5));
    e.y += (Math.cos(t * 1.4 + e.phase) * height * 0.5 - e.y) * (1 - Math.exp(-dt * 5));
    // Later he gets tired, so that a well aimed dash is enough.
    const keep = t > GOLD_TIME ? 90 : 7.5 - 2.6 * tired;
    e.s += clamp(this.speed + (keep - ahead) * 3, 0, CRUISE * this.pace * (this.section.speed ?? 1) * 1.55 + (t > GOLD_TIME ? 40 : 0)) * dt;
    if (t > GOLD_TIME + 2) {
      e.alive = false;
      this.events.push({ type: 'gold', id: e.id, caught: false });
    }
  }

  private addCharge(amount: number): void {
    if (this.turbo > 0) return;
    this.charge = Math.min(1, this.charge + amount * this.perks.charge);
    if (this.charge >= 1 && !this.charged) {
      this.charged = true;
      this.events.push({ type: 'charged' });
    }
  }

  /** The sonar wave passes everything between two radii. */
  private sweep(from: number, to: number): void {
    const { stun } = this.perks;
    let stunned = 0;
    for (let i = this.current.first; i < this.entities.length; i++) {
      const e = this.entities[i] as Entity;
      const ds = e.s - this.echoFrom.s;
      if (ds > to) break;
      if (!e.alive || ds < -12) continue;
      const d = Math.hypot(ds, e.x - this.echoFrom.x, e.y - this.echoFrom.y);
      if (d < from || d >= to) continue;
      if (e.hidden) {
        e.hidden = false;
        this.events.push({ type: 'reveal', id: e.id });
      }
      if (e.kind === 'bug' && !e.gold && d < 90 * this.perks.echo) {
        e.stunned = (e.armored ? 4 : 1.6) * stun;
        // A shooter has to load again when he comes round.
        e.reload = Math.max(e.reload, 1.2);
        stunned++;
      }
    }
    if (stunned > 0) this.events.push({ type: 'stun', count: stunned });
  }

  // ----------------------------------------------------------------------- secret passages

  private opens(door: Entity): boolean {
    if (door.needs === 'dash') return this.dash > 0.05;
    if (door.needs === 'turbo') return this.turbo > 0;
    return true;
  }

  private enterSecret(door: Entity): void {
    door.alive = false;
    this.back = { s: door.s + 5, x: door.x, y: door.y };
    this.rival = null;
    this.chaser = null;
    if (!this.secrets.includes(door.secret)) this.secrets.push(door.secret);
    this.change(door.secret + 1, 0, 0, 0);
    this.bugsTotal += this.entities.filter((e) => e.kind === 'bug').length;
    this.events.push({ type: 'door', secret: door.secret, phase: 'enter' });
  }

  private leaveSecret(): void {
    const secret = this.way - 1;
    this.change(0, this.back.s, this.back.x, this.back.y);
    this.events.push({ type: 'door', secret, phase: 'leave' });
  }

  private change(way: number, s: number, x: number, y: number): void {
    this.way = way;
    this.path = this.current.path;
    this.entities = this.current.entities;
    Object.assign(this, { s, x, y, vx: 0, vy: 0, hurt: 0, dash: 0, boost: 1.2, safe: 1.2, room: Infinity, echoAge: -1 });
  }

  // ----------------------------------------------------------------------- race and chase

  /** Where the stardust leads at `s`: the safe way, for bats that fly by themselves. */
  lane(s: number, out: Spot): Spot {
    const { trail } = this;
    let low = 0;
    let high = trail.length;
    while (low < high) {
      const mid = (low + high) >> 1;
      if ((trail[mid] as Entity).s < s) low = mid + 1;
      else high = mid;
    }
    const after = trail[low];
    const before = trail[low - 1];
    const near = (e: Entity | undefined): e is Entity => !!e && Math.abs(e.s - s) < 32;
    if (near(after) && near(before)) {
      const t = clamp((s - before.s) / Math.max(0.5, after.s - before.s), 0, 1);
      out.x = before.baseX + (after.baseX - before.baseX) * t;
      out.y = before.baseY + (after.baseY - before.baseY) * t;
    } else {
      const only = near(after) ? after : near(before) ? before : null;
      out.x = only?.baseX ?? Math.sin(s * 0.03) * 3;
      out.y = only?.baseY ?? 0.5;
    }
    return out;
  }

  private race(dt: number): void {
    const { rival } = this;
    if (!rival || this.challenge) return;
    const lead = rival.s - this.s;
    const late = (this.s - rival.from) / Math.max(1, rival.to - rival.from) > 0.75;
    // Nobody runs away for good, but the last quarter is nearly honest.
    const elastic = 1 - clamp(lead / 55, -0.4, 0.4) * (late ? 0.25 : 0.6);
    const goal = CRUISE * (this.section.speed ?? 1) * this.pace * rival.pace * (rival.state === 'race' ? elastic : 1.35);
    rival.speed += (goal - rival.speed) * (1 - Math.exp(-dt * 2));
    rival.s += rival.speed * dt;
    const want = this.lane(rival.s + 9, spot);
    // He makes room when both are at the same place.
    const beside = Math.abs(lead) < 7 && Math.hypot(rival.x - this.x, rival.y - this.y) < 3.4 ? Math.sign(rival.x - this.x || 1) * 3.6 : 0;
    const wantY = want.y + (rival.state === 'race' ? 0 : 9);
    rival.vx += ((want.x + beside - rival.x) * 5 - rival.vx) * (1 - Math.exp(-dt * 6));
    rival.vy += ((wantY - rival.y) * 4 - rival.vy) * (1 - Math.exp(-dt * 6));
    rival.x += rival.vx * dt;
    rival.y += rival.vy * dt;
    if (rival.state === 'race' && Math.max(this.s, rival.s) >= rival.to) {
      const won = this.s >= rival.s;
      rival.state = won ? 'won' : 'lost';
      if (won) {
        this.races++;
        this.points += 200;
        this.dust += 30;
      }
      this.events.push({ type: 'race', who: rival.who, phase: won ? 'won' : 'lost' });
    } else if (rival.state !== 'race' && (rival.s > this.s + 150 || rival.s < this.s - 60)) this.rival = null;
  }

  private pursue(section: Section): void {
    const { chaser } = this;
    if (chaser && chaser.look !== section.chase?.look) {
      const clean = chaser.caught === 0;
      if (clean) {
        this.escapes++;
        this.points += 150;
        this.dust += 20;
      }
      this.events.push({ type: 'chase', look: chaser.look, phase: 'end', clean });
      this.chaser = null;
    }
    if (section.chase && !this.chaser) {
      const { look, gap, pace } = section.chase;
      this.chaser = { look, gap, start: gap, pace, caught: 0 };
      this.events.push({ type: 'chase', look, phase: 'start', clean: true });
    } else if (section.chase && this.chaser) this.chaser.pace = section.chase.pace;
  }

  private flee(dt: number): void {
    const { chaser } = this;
    if (!chaser || this.challenge) return;
    const own = this.speed + 30 * this.dash * this.dash;
    chaser.gap = Math.min(chaser.start * 1.35, chaser.gap + (own - CRUISE * (this.section.speed ?? 1) * this.pace * chaser.pace) * dt);
    if (chaser.gap > 0) return;
    chaser.caught++;
    chaser.gap = chaser.start * 0.7;
    this.events.push({ type: 'chase', look: chaser.look, phase: 'caught', clean: false });
    this.crash(-1, chaser.look, 0, 1);
    this.boost = 1.6;
  }

  // ----------------------------------------------------------------------------- challenges

  private begin(): void {
    const { spec, limit } = this.current.queue.shift() as { spec: ChallengeSpec; limit: number };
    const task = this.source.next({
      skills: spec.skills,
      mechanic: spec.mechanic,
      ...(spec.or === undefined ? {} : { or: spec.or }),
      ...(spec.review === undefined ? {} : { review: spec.review }),
      ...(spec.maxTier === undefined ? {} : { maxTier: spec.maxTier }),
      ...(this.page === undefined ? {} : { page: this.page }),
    });
    // The task says how it is played: it may be another way than the level has planned.
    const { mechanic } = task;
    const still = mechanic !== 'pick' && mechanic !== 'hunt';
    const stop = still ? Math.min(Math.max(limit, this.s + 20), this.s + 40) : Math.max(limit, this.s + 20);
    const anchor = still ? stop + (mechanic === 'lock' ? 23 : mechanic === 'chain' ? 14 : 18) : -1;
    const lesson = this.source.lessonDue(task);
    const reading = task.page && (this.closed || task.page.id !== this.page) ? pageOf(task.page.id) : undefined;
    if (task.page) {
      this.page = task.page.id;
      this.closed = false;
    }
    const challenge: Challenge = {
      id: ++this.challengeCount,
      spec,
      task,
      lesson,
      reading,
      phase: 'enter',
      t: 0,
      options: [],
      distance: still ? anchor - this.s : 15,
      anchor,
      revealed: task.mechanic !== 'hunt',
      target: -1,
      row: 0,
      wrong: 0,
      hints: 0,
      solved: false,
      thinkMs: 0,
      limit: stop,
      lastWrong: -1,
      halfway: false,
      caught: 0,
      missed: new Set(),
    };
    this.challenge = challenge;
    this.layout(challenge);
    Object.assign(this.sight, { x: 0, y: 0 });
    this.dash = 0;
    this.boost = 0;
    if (this.turbo > 0) {
      this.turbo = 0;
      this.events.push({ type: 'turbo', on: false });
    }
    this.duel.guard(spec.boss === true);
    if (!lesson && !reading) this.explain();
    this.events.push({ type: 'challenge', phase: 'start' });
  }

  /** What the script says about the task, once. */
  private explain(): void {
    for (const line of this.how.splice(0)) this.events.push({ type: 'say', line });
  }
  private how: string[] = [];

  private layout(c: Challenge): void {
    const { task } = c;
    const frame = this.path.frame(c.limit);
    const make = (label: string, good: boolean, x: number, y: number, more: Partial<Option> = {}): Option => ({ label, good, x, y, gone: false, ...more });
    const lanes = (n: number, want: number): number[] => {
      const gap = Math.min(want, ((frame.width - 1.6) * 2) / Math.max(1, n - 1));
      return Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * gap);
    };
    switch (task.mechanic) {
      case 'pick':
      case 'gates': {
        const xs = lanes(task.options.length, task.mechanic === 'gates' ? 8.4 : 6.3);
        c.options = task.options.map((o, i) =>
          make(o.label, i === task.correct, xs[i] as number, task.mechanic === 'gates' ? 1.2 : 1 - (i % 2) * 0.55, {
            ...(o.figure ? { figure: o.figure } : {}),
            ...(o.text ? { text: o.text } : {}),
            ...(o.why ? { why: o.why } : {}),
            ...(o.item ? { item: o.item } : {}),
          }),
        );
        break;
      }
      case 'tunnel': {
        const xs = lanes(2, 10.5);
        c.options = [make('ANO', task.truth, xs[0] as number, 1.2), make('NE', !task.truth, xs[1] as number, 1.2)];
        break;
      }
      case 'chain': {
        const row = task.rows[c.row] as (typeof task.rows)[number];
        const xs = lanes(row.options.length, 6);
        c.options = row.options.map((value, i) => make(String(value), i === row.correct, xs[i] as number, 1.5 + Math.sin(c.row * 2.1 + i) * 0.8));
        break;
      }
      case 'hunt': {
        const n = task.items.length;
        const columns = n > 6 ? 3 : 2;
        const rows = Math.ceil(n / columns);
        const xs = lanes(columns, 6.6);
        const tall = Math.min(3.7, (frame.height * 2 - 1.5) / Math.max(1, rows - 1));
        c.options = task.items.map((item, i) => {
          const row = Math.floor(i / columns);
          const col = i % columns;
          return make(item.label, item.good, (xs[col] as number) + (row % 2 ? 0.9 : -0.7), 1.1 + ((rows - 1) / 2 - row) * tall + (col === 1 ? 0.5 : 0), item.item ? { item: item.item } : {});
        });
        break;
      }
      case 'lock':
        c.options = [];
        break;
    }
  }

  private think(input: FlightInput, dt: number): void {
    const c = this.challenge as Challenge;
    c.t += dt;
    if (c.anchor >= 0) c.distance = Math.max(1, c.anchor - this.s);
    switch (c.phase) {
      case 'enter':
        if (c.t > (c.task.mechanic === 'chain' && c.row > 0 ? 0.12 : 0.9) && !c.lesson && !c.reading) this.phase(c, 'think');
        break;
      case 'think': {
        c.thinkMs += dt * 1000;
        this.aim(c, input);
        break;
      }
      case 'strike': {
        const o = c.options[c.target] as Option;
        const t = Math.min(1, c.t / (STRIKE_TIME * clamp(c.distance / 15, 1, 2.2)));
        const k = t * t * (3 - 2 * t);
        this.lunge = c.distance * k;
        this.x = this.strikeFrom.x + (o.x - this.strikeFrom.x) * k;
        this.y = this.strikeFrom.y + (o.y - this.strikeFrom.y) * k;
        this.vx = this.vy = 0;
        this.dash = Math.max(this.dash, 0.5);
        if (t >= 1) this.hit(c, o);
        break;
      }
      case 'wrong': {
        // Bounce back and shake the head. Nobody flies anywhere for a number that is typed.
        const t = Math.min(1, c.t / 0.55);
        this.lunge = c.lastWrong < 0 ? 0 : c.distance * (1 - t) ** 2;
        if (c.t > 1.05) this.phase(c, 'think');
        break;
      }
      case 'right': {
        const rest = c.task.mechanic === 'chain' || c.task.mechanic === 'hunt' ? 0.16 : 0.75;
        if (c.t > rest) this.next(c);
        break;
      }
      case 'done':
        break;
    }
  }

  private phase(c: Challenge, phase: Challenge['phase']): void {
    c.phase = phase;
    c.t = 0;
  }

  /** The option nearest to the direction the hero points at. */
  private aim(c: Challenge, _input: FlightInput): void {
    let best = -1;
    let bestDistance = Infinity;
    const swarm = c.task.mechanic === 'hunt';
    c.options.forEach((o, i) => {
      if (o.gone) return;
      const d = (swarm ? Math.hypot(o.x - this.sight.x, o.y - this.sight.y) : Math.abs(o.x * AIM - this.x)) - (i === c.target ? 0.3 : 0);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    if (this.pointed >= 0 && c.options[this.pointed]?.gone === false) best = this.pointed;
    const aimed = c.options[best];
    const lingers = swarm && this.pointed < 0 && c.caught + c.wrong > 0 && c.t < LINGER;
    if (aimed && !lingers) Object.assign(this.sight, { x: aimed.x, y: aimed.y });
    if (best !== c.target) {
      c.target = best;
      if (best >= 0) this.events.push({ type: 'target', index: best });
    }
  }

  /** Strikes option `index` (dash, a number key, or a tap on a lantern). */
  strike(index: number): void {
    const c = this.challenge;
    if (!c || c.phase !== 'think' || !c.revealed) return;
    const o = c.options[index];
    if (!o || o.gone) return;
    c.target = index;
    Object.assign(this.sight, { x: o.x, y: o.y });
    this.strikeFrom = { x: this.x, y: this.y };
    this.dash = 1;
    this.dashWait = 0.2;
    this.phase(c, 'strike');
    this.events.push({ type: 'dash' });
  }

  /** The child has seen the lesson; the task may start. */
  lessonSeen(): void {
    const c = this.challenge;
    if (!c?.lesson) return;
    this.source.markTaught(c.lesson);
    c.lesson = undefined;
    c.t = 0;
    if (!c.reading) this.explain();
  }

  /** The child has read the page. Only now the question is asked, and the clock for quick answers starts. */
  pageRead(): void {
    const c = this.challenge;
    if (!c?.reading) return;
    c.reading = undefined;
    c.t = 0;
    this.explain();
  }

  /** Answer of a number lock. */
  typed(value: number): void {
    const c = this.challenge;
    if (!c || c.lesson || c.task.mechanic !== 'lock' || !TYPING.has(c.phase)) return;
    if (value === c.task.answer) this.success(c, -1);
    else this.failure(c, -1, String(value));
  }

  /** Shows the next hint. Returns false when there is none left. */
  hint(): boolean {
    const c = this.challenge;
    if (!c || c.phase !== 'think' || c.solved) return false;
    if (c.hints >= c.task.hints.length) return false;
    c.hints++;
    this.events.push({ type: 'hint', index: c.hints - 1 });
    return true;
  }

  private hit(c: Challenge, o: Option): void {
    if (o.good) this.success(c, c.target);
    else this.failure(c, c.target);
  }

  private success(c: Challenge, index: number): void {
    const { task, spec } = c;
    if (index >= 0) (c.options[index] as Option).gone = true;
    c.caught++;
    // What was flown through stays behind.
    this.s += this.lunge;
    this.struck += this.lunge;
    c.limit = Math.max(c.limit, this.s + 4);
    this.lunge = 0;
    let last = true;
    if (task.mechanic === 'chain') last = c.row >= task.rows.length - 1;
    if (task.mechanic === 'hunt') last = !c.options.some((o) => o.good && !o.gone);
    let points = 0;
    if (last) {
      const quick = c.thinkMs < 7000 ? 100 : c.thinkMs < 14000 ? 50 : 0;
      points = (c.solved ? 60 : c.wrong > 0 ? 130 : c.hints > 0 ? 200 : 300 + quick) * (spec.gold ? 1.5 : 1);
      if (c.wrong === 0 && !c.solved) this.streak++;
      else this.streak = 0;
      this.answers++;
      if (c.wrong === 0 && c.hints === 0) this.firstTry++;
      else if (c.wrong === 0) this.helped++;
      this.points += points;
      this.dust += (c.wrong === 0 ? 10 : 5) * (spec.gold ? 3 : 1);
      this.addCharge(0.3);
      this.combo += 1;
      this.comboLeft = COMBO_TIME * this.perks.combo + 1;
      // Who thinks well flies safely: the shields come back.
      if (this.shields < this.perks.shields) {
        this.shields = this.perks.shields;
        this.events.push({ type: 'shield', left: this.shields, lost: false });
      }
    } else {
      points = 20;
      this.points += points;
    }
    this.joy = 1;
    this.events.push({ type: 'answer', correct: true, index, last, points, streak: this.streak });
    if (last) {
      const result: TaskResult = {
        task,
        firstTry: c.wrong === 0 && c.hints === 0,
        hintUsed: c.hints > 0,
        wrong: c.wrong,
        ms: Math.round(c.thinkMs),
        ...(c.missed.size > 0 ? { missed: [...c.missed] } : {}),
      };
      for (const event of this.source.report(result)) this.events.push({ type: 'learn', event });
      if (spec.boss) this.duel.strike(spec.final === true);
    }
    this.phase(c, 'right');
  }

  private failure(c: Challenge, index: number, given = c.options[index]?.label ?? ''): void {
    c.wrong++;
    c.lastWrong = index;
    c.halfway = isHalfway(c.task, given);
    if (index >= 0) (c.options[index] as Option).gone = true;
    const word = c.options[index]?.item;
    if (word) c.missed.add(word);
    // Of a swarm only the words that went wrong come back, of everything else the one that was asked for.
    if (c.task.mechanic !== 'hunt' && c.task.item) c.missed.add(c.task.item);
    this.streak = 0;
    this.hurt = 0.5;
    this.dash = 0;
    this.events.push({ type: 'answer', correct: false, index, last: false, points: 0, streak: 0 });
    const left = c.options.filter((o) => !o.gone).length;
    const enough = c.task.mechanic === 'hunt' ? c.wrong >= 3 : c.task.mechanic === 'chain' ? left <= 1 : c.wrong >= 2 || (c.options.length > 0 && left <= 1);
    if (enough && !c.solved) {
      if (c.task.mechanic !== 'chain') {
        c.solved = true;
        for (const o of c.options) if (o.good && !o.gone && o.item) c.missed.add(o.item);
        this.events.push({ type: 'solution' });
      }
    } else if (c.hints < c.task.hints.length) {
      // Who has done the first step needs the second hint: the first one asks for the number just given.
      c.hints = c.halfway ? 2 : c.hints + 1;
      this.events.push({ type: 'hint', index: c.hints - 1 });
    }
    this.phase(c, 'wrong');
  }

  private next(c: Challenge): void {
    const { task } = c;
    if (task.mechanic === 'chain' && c.row < task.rows.length - 1) {
      c.row++;
      c.target = -1;
      c.anchor += 27;
      c.limit = c.anchor - 14;
      c.distance = c.anchor - this.s;
      this.layout(c);
      this.phase(c, 'enter');
      this.events.push({ type: 'challenge', phase: 'row' });
      return;
    }
    if (task.mechanic === 'hunt' && c.options.some((o) => o.good && !o.gone)) {
      c.target = -1;
      this.phase(c, 'think');
      return;
    }
    this.phase(c, 'done');
    this.challenge = null;
    this.duel.guard(false);
    this.boost = 1.1;
    this.events.push({ type: 'challenge', phase: 'end' });
  }

  /** Are there more tasks in the part of the level he is in? */
  get busy(): boolean {
    return this.challenge !== null || this.current.queue.length > 0 || this.way > 0;
  }

  // -------------------------------------------------------------------------------- result

  result(): FlightResult {
    const { par } = this.level;
    const share = this.points / par;
    // Asking for a hint is a good habit: such answers still count for more than half.
    const known = this.answers > 0 ? (this.firstTry + 0.6 * this.helped) / this.answers : 0;
    const medal = share >= 0.9 && known >= 0.85 ? 4 : share >= 0.72 && known >= 0.6 ? 3 : share >= 0.5 && known >= 0.3 ? 2 : 1;
    return {
      points: Math.round(this.points),
      par,
      medal,
      dust: this.dust,
      bugs: this.bugs,
      bugsTotal: this.bugsTotal,
      gems: this.gems,
      answers: this.answers,
      firstTry: this.firstTry,
      bestCombo: this.bestCombo,
      crashes: this.crashes,
      stings: this.stings,
      seconds: this.time,
      air: this.air,
      secrets: [...this.secrets],
      near: this.near,
      passes: this.passes,
      formations: this.formations,
      parries: this.parries,
      gold: this.gold,
      smashed: this.smashed,
      races: this.races,
      escapes: this.escapes,
      foes: this.foes,
      ...(this.page === undefined ? {} : { page: this.page }),
    };
  }
}

export { OBSTACLES };
