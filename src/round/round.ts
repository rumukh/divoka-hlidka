import { Random } from '../core/rng';
import { medalFor } from '../game/judge';
import type { Challenge, TaskSource } from '../game/types';
import { type Around, type Body, FOOT, type Mode, type Moment, move, newBody, RUN } from './body';
import { Counter } from './counter';
import { awayFrom, type Danger, dangerOf, falls, gapTo, powerAt } from './dangers';
import { type Foe, foeOf, hitFoe, type Prey, stumble, updateFoe } from './foes';
import { type Floor, Land, type Solid } from './land';
import { type PostPerks, POSTWOMAN } from './perks';
import type { Hit, RoundDef, RoundEvent, RoundResult, Stop, Stretch, Thing, WalkInput } from './types';

/**
 * One round of the postwoman: running, collecting, hiding, hunters, dangers and the stops with their tasks. Pure logic with a fixed step;
 * the view only reads it. The same seed, tasks and inputs always give the same round, which is what the bot relies on.
 */

export const STEP = 1 / 60;
/** While she thinks, the world around her nearly stands still. */
const CALM = 0.12;
export const EXPRESS_TIME = 4.6;
const COMBO_TIME = 4.2;
/** Seconds for which nothing can happen to her: after a blow, after a net, after a fall. */
const SAFE = { bump: 1.7, net: 2.7, fall: 1.6 } as const;
const HELD = 1.5;
const AWAY = 1.05;
/** She stands still for a moment when she is back, so that she sees where she is. */
const REST = 0.4;
/** Seconds of trying without getting anywhere until the jay shows the way, and until she carries her on. */
const LOST = 14;
const CARRY = 45;
/** A glide of so many units is worth points, and each thing that throws her up is so many times. */
const PROUD = 24;
const BOUNCES = 3;
/** So many falls at one place, and the jay carries her over. */
const SLIPS = 3;
/** What it costs. */
const LOSS = { bump: 5, net: 8, fall: 4 } as const;
/** From how far away nuts come to her, and how near one has to be to take things. */
const MAGNET = 2.3;
const TAKE = 1.15;
const CONE_RANGE = 27;
const CONE_SPEED = 34;
const CONE_WAIT = 0.45;
/** A heap of cones is full again after so many seconds. */
const REFILL = 9;
/** The owl: how long her shadow is on the ground, for how long it stands still before she comes, and how wide it is. */
export const OWL = { shadow: 2, still: 0.6, wide: 1.75, gone: 1.3 } as const;
/** Secret hollows lie far below everything else. */
const BELOW = -3000;
/** The round is over so far before the end of the way. */
const GOAL = 8;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));
const under: Floor = { y: 0, solid: null };

export interface Item {
  id: number;
  kind: 'nut' | 'letter' | 'stamp' | 'cones';
  s: number;
  x: number;
  y: number;
  alive: boolean;
  /** Hangs somewhere until a cone hits it. */
  stuck: boolean;
  /** On its way to her. */
  pulled: boolean;
  /** Not on the main way. */
  side: boolean;
  /** When it was knocked down, or when a heap was emptied; -1 = not yet. */
  since: number;
}

/** A place with borders: something to hide in, or rising air. */
export interface Room {
  id: number;
  look: string;
  zone: string;
  s: number;
  x: number;
  halfS: number;
  halfX: number;
  low: number;
  high: number;
}
export interface Draft extends Room {
  lift: number;
  cycle: { period: number; on: number; phase?: number } | null;
  /** What it waits for, and when it was woken; -1 = it still sleeps. */
  signal: string | null;
  woken: number;
}

export interface Trap {
  id: number;
  look: 'net' | 'box';
  s: number;
  x: number;
  y: number;
  sprung: boolean;
  /** She sits in it. */
  holds: boolean;
}

export interface Switch {
  id: number;
  look: string;
  signal: string;
  touch: boolean;
  frees: string | null;
  s: number;
  x: number;
  y: number;
  /** When it was rung, or -1. */
  rung: number;
}

export interface Hollow {
  id: number;
  secret: number;
  s: number;
  x: number;
  y: number;
  alive: boolean;
}

/** A cone in the air. */
export interface Cone {
  id: number;
  target: number;
  what: Hit;
  fromS: number;
  fromX: number;
  fromY: number;
  s: number;
  x: number;
  y: number;
  t: number;
  time: number;
}

export interface Owl {
  phase: 'away' | 'shadow' | 'swoop' | 'gone';
  t: number;
  s: number;
  x: number;
  y: number;
}

export interface Chaser {
  look: string;
  /** Distance behind her. */
  gap: number;
  start: number;
  pace: number;
  caught: number;
}

/** Another runner whose way was written down before the race: places for equal pieces of time. */
export interface Track {
  /** Seconds between two places. */
  every: number;
  /** s, x, y, mode, face for each of them. */
  places: Float32Array;
}
export interface Rival {
  track: Track;
  t: number;
  pace: number;
  s: number;
  x: number;
  y: number;
  mode: Mode;
  face: number;
  /** Way position of the finish. */
  to: number;
  state: 'race' | 'won' | 'lost';
}

/** The round itself or one of its hollows. */
export interface Way {
  land: Land;
  items: Item[];
  covers: Room[];
  drafts: Draft[];
  dangers: Danger[];
  traps: Trap[];
  foes: Foe[];
  switches: Switch[];
  hollows: Hollow[];
  stops: { s: number; stop: Stop; how: readonly string[] }[];
  stretch: number;
  lines: { s: number; line: string; free: boolean }[];
  cues: { s: number; cue: string }[];
  /** Number of the farthest nut of the main trail that she has taken. */
  trail: number;
}

export interface RoundOptions {
  perks?: PostPerks;
  /** Everything that moves by itself is this much faster or slower. */
  pace?: number;
  /** Goes on where an earlier round was broken off. */
  from?: RoundSnapshot | null;
  /** The way of the one she races against. */
  rival?: Track | null;
  /** Forgives people a late jump or a near miss. */
  help?: boolean;
}

/** Numbers that grow during a round. */
const COUNTERS = ['points', 'nuts', 'letters', 'stamps', 'answers', 'firstTry', 'helped', 'bestCombo', 'bumps', 'caught', 'falls', 'seen', 'time', 'air', 'glided', 'farthest', 'climbed', 'dizzy', 'unseen', 'sprung', 'freed', 'near', 'races', 'escapes', 'charge', 'cones'] as const;
type CounterName = (typeof COUNTERS)[number];

/** What is needed to go on with a round later. Plain data. */
export type RoundSnapshot = { s: number; secrets: number[]; taken: number[]; stops: number; tasks: number; streak: number; page?: string } & Record<CounterName, number>;

export class Round {
  readonly ways: readonly Way[];
  /** The way she is on: 0 = the round itself, then its hollows. */
  way = 0;
  readonly events: RoundEvent[] = [];
  readonly rng: Random;
  readonly perks: PostPerks;
  readonly pace: number;
  readonly body: Body = newBody();
  readonly counter: Counter;

  time = 0;
  /** Seconds without a task. */
  air = 0;
  /** Time of everything that moves by itself. */
  clock = 0;
  private before = 0;
  readonly around: Around;
  /** Steering actually applied, for the pose. */
  steerX = 0;
  steerY = 0;

  /** 1 right after a blow, falling to 0. */
  hurt = 0;
  safe = 0;
  /** Seconds in a net, and who has thrown it. */
  held = 0;
  heldBy = '';
  /** Seconds since she fell, or -1. */
  away = -1;
  joy = 0;
  /** 1 right after landing and after a throw. */
  thud = 0;
  toss = 0;
  shields: number;
  hidden = false;
  charge = 0;
  express = 0;
  cones: number;
  private coneWait = 0;
  /** What a cone would fly at now, for the picture. */
  target: { id: number; what: Hit; s: number; x: number; y: number } | null = null;
  readonly flying: Cone[] = [];
  readonly owl: Owl = { phase: 'away', t: 0, s: 0, x: 0, y: 0 };
  chaser: Chaser | null = null;
  rival: Rival | null = null;
  riding: string | null = null;

  points = 0;
  nuts = 0;
  letters = 0;
  readonly lettersAll: number;
  stamps = 0;
  combo = 0;
  private comboLeft = 0;
  bestCombo = 0;
  bumps = 0;
  caught = 0;
  falls = 0;
  seen = 0;
  glided = 0;
  farthest = 0;
  climbed = 0;
  dizzy = 0;
  unseen = 0;
  sprung = 0;
  freed = 0;
  near = 0;
  races = 0;
  escapes = 0;
  answers = 0;
  firstTry = 0;
  helped = 0;
  readonly secrets: number[] = [];
  finished = false;

  private nutRun = 0;
  private nutPause = 0;
  private charged = false;
  private count = 0;
  /** Where she stood last without any danger. */
  private readonly foothold = { s: 0, x: 0, y: 0, t: 0 };
  private rest = 0;
  /** Seconds since she has got anywhere, and how often she has fallen at the same place. */
  private lost = 0;
  /** Units of the present glide that have been counted, and how often she has jumped on what. */
  private told = 0;
  private readonly bounced = new Map<number, number>();
  private readonly slips = { s: 0, count: 0 };
  private back = { s: 0, x: 0, y: 0 };
  private fellInto = '';
  private readonly track: Track | null;

  constructor(
    readonly def: RoundDef,
    readonly source: TaskSource,
    seed: string,
    options: RoundOptions = {},
  ) {
    this.rng = new Random(seed);
    this.perks = options.perks ?? POSTWOMAN;
    this.pace = options.pace ?? 1;
    this.shields = this.perks.shields;
    this.cones = Math.min(2, this.perks.cones);
    this.track = options.rival ?? null;
    this.ways = [this.build(def.stretches), ...(def.secrets ?? []).map((secret, i) => this.build(secret.stretches, { x: 4000 * i, y: BELOW, z: 0 }))];
    const { land } = this.current;
    this.lettersAll = this.ways.reduce((n, way) => n + way.items.filter((item) => item.kind === 'letter').length, 0);
    this.counter = new Counter({
      body: this.body,
      events: this.events,
      source,
      ground: (s) => this.current.land.ground(s),
      solved: (c, points, last) => this.solved(c, points, last),
      missed: () => (this.hurt = 0.5),
    });
    this.around = { land, perks: this.perks, from: 0, to: land.path.length, wind: { s: 0, x: 0 }, lift: (s, x, y, now) => this.lift(s, x, y, now), ride: 0, express: false, help: options.help ?? false };
    this.body.y = land.ground(0);
    this.body.s = 2;
    if (options.from) this.resume(options.from);
    this.settle();
  }

  get current(): Way {
    return this.ways[this.way] as Way;
  }
  get land(): Land {
    return this.current.land;
  }
  get challenge(): Challenge | null {
    return this.counter.challenge;
  }
  get path(): Land['path'] {
    return this.land.path;
  }
  get s(): number {
    return this.body.s;
  }
  /** The answer under the mouse pointer, or -1. */
  set pointed(index: number) {
    this.counter.sight.pointed = index;
  }
  /** The letter without an envelope that lies open. */
  get page(): string | undefined {
    return this.counter.desk.page;
  }
  get streak(): number {
    return this.counter.streak;
  }
  /** Can something happen to her at this moment? */
  get open(): boolean {
    return this.safe <= 0 && this.hurt <= 0.3 && this.held <= 0 && this.away < 0 && this.express <= 0 && !this.challenge;
  }
  get stretch(): Stretch {
    const { land } = this.current;
    return land.stretches[land.stretch(this.body.s)] as Stretch;
  }

  // ------------------------------------------------------------------------------- set-up

  private build(stretches: readonly Stretch[], start?: { x: number; y: number; z: number }): Way {
    const next = (): number => this.count++;
    const land = new Land(stretches, next, start);
    const way: Way = { land, items: [], covers: [], drafts: [], dangers: [], traps: [], foes: [], switches: [], hollows: [], stops: [], stretch: -1, lines: [], cues: [], trail: -1 };
    stretches.forEach((stretch, i) => {
      const from = land.path.starts[i] as number;
      const base = land.bases[i] as number;
      for (const line of stretch.lines ?? []) way.lines.push({ s: from + line.at, line: line.line, free: line.free ?? false });
      for (const cue of stretch.cues ?? []) way.cues.push({ s: from + cue.at, cue: cue.cue });
      if (stretch.stop) way.stops.push({ s: from + (stretch.stop.at ?? 14), stop: stretch.stop, how: [stretch.how ?? []].flat() });
      for (const thing of stretch.things ?? []) this.place(way, thing, from, base, stretch, next);
    });
    way.items.sort((a, b) => a.s - b.s);
    return way;
  }

  private place(way: Way, thing: Thing, from: number, start: number, stretch: Stretch, next: () => number): void {
    const { zone } = stretch;
    const below = (at: number): number => way.land.ground(from + at);
    const base = thing.low && 'at' in thing ? below('long' in thing ? thing.at + thing.long / 2 : thing.at) : start;
    const item = (kind: Item['kind'], at: number, x: number, y: number, more: Partial<Item> = {}): void => {
      way.items.push({ id: next(), kind, s: from + at, x, y: base + y, alive: true, stuck: false, pulled: false, side: false, since: -1, ...more });
    };
    const room = (r: { at: number; long: number; x: number; wide: number; look: string }, low: number, high: number): Room => ({ id: next(), look: r.look, zone, s: from + r.at + r.long / 2, x: r.x, halfS: r.long / 2, halfX: r.wide / 2, low: base + low, high: base + high });
    switch (thing.kind) {
      case 'nuts':
        for (const [at, x, y] of line(thing.places, thing.gap ?? 2.3)) item('nut', at, x, y + 0.7 + (thing.low ? below(at) - start : 0), { side: thing.side ?? false });
        break;
      case 'letter':
      case 'stamp':
        item(thing.kind, thing.at, thing.x, thing.y + (thing.stuck ? 0 : 0.8), { stuck: thing.stuck ?? false });
        break;
      case 'cones':
        item('cones', thing.at, thing.x, thing.y);
        break;
      case 'cover':
        way.covers.push(room(thing, (thing.y ?? 0) - 0.6, (thing.y ?? 0) + (thing.tall ?? 2.4)));
        break;
      case 'draft':
        way.drafts.push({ ...room(thing, thing.y, thing.y + thing.tall), lift: thing.lift, cycle: thing.cycle ?? null, signal: thing.signal ?? null, woken: thing.signal ? -1 : 0 });
        break;
      case 'danger':
        way.dangers.push(dangerOf(thing, from, base, zone, next()));
        break;
      case 'trap':
        way.traps.push({ id: next(), look: thing.look, s: from + thing.at, x: thing.x, y: thing.y === undefined ? below(thing.at) : base + thing.y, sprung: false, holds: false });
        break;
      case 'foe': {
        const foe = foeOf(thing, from, from + stretch.length, base, zone, next());
        foe.y = way.land.floor(foe.s, foe.x, foe.y + 1.5, 0, 0.3, 1.5, under)?.y ?? foe.y;
        way.foes.push(foe);
        break;
      }
      case 'switch':
        way.switches.push({ id: next(), look: thing.look, signal: thing.signal, touch: thing.touch ?? false, frees: thing.frees ?? null, s: from + thing.at, x: thing.x, y: base + thing.y, rung: -1 });
        break;
      case 'hollow':
        way.hollows.push({ id: next(), secret: thing.secret, s: from + thing.at, x: thing.x, y: base + thing.y, alive: true });
        break;
      default:
        break;
    }
  }

  // ------------------------------------------------------------------------- break and resume

  /** Everything needed to go on from the next part of the way. */
  snapshot(): RoundSnapshot {
    const main = this.ways[0] as Way;
    const counters = Object.fromEntries(COUNTERS.map((key) => [key, this[key]])) as Record<CounterName, number>;
    const { page } = this;
    return {
      s: main.land.path.starts[main.land.stretch(this.body.s) + 1] ?? this.body.s,
      secrets: [...this.secrets],
      taken: main.items.filter((item) => !item.alive && item.kind !== 'nut').map((item) => item.id),
      stops: this.counter.index + 1,
      tasks: this.counter.tasks,
      streak: this.counter.streak,
      ...(page === undefined ? {} : { page }),
      ...counters,
    };
  }

  private resume(from: RoundSnapshot): void {
    const main = this.ways[0] as Way;
    const { land } = main;
    if (!(from.s > 0 && from.s < land.path.length - 40)) return;
    for (const key of COUNTERS) this[key] = Number(from[key]) || 0;
    this.body.s = from.s + 1;
    this.body.y = land.ground(this.body.s);
    this.secrets.push(...(from.secrets ?? []));
    this.counter.index = (Number(from.stops) || 0) - 1;
    this.counter.tasks = Number(from.tasks) || 0;
    this.counter.streak = Number(from.streak) || 0;
    if (typeof from.page === 'string') Object.assign(this.counter.desk, { page: from.page, closed: true });
    main.stretch = land.stretch(from.s) - 1;
    main.lines = main.lines.filter((each) => each.s >= from.s);
    main.cues = main.cues.filter((each) => each.s >= from.s);
    main.stops = main.stops.filter((each) => each.s > from.s);
    const taken = new Set(from.taken ?? []);
    for (const item of main.items) if (taken.has(item.id)) item.alive = false;
    for (const hollow of main.hollows) if (this.secrets.includes(hollow.secret)) hollow.alive = false;
    this.around.from = from.s;
    this.safe = 1.5;
  }

  // ---------------------------------------------------------------------------------- step

  step(input: WalkInput): void {
    if (this.finished) return;
    const dt = STEP;
    this.time += dt;
    const { challenge } = this;
    if (!challenge) this.air += dt;
    this.before = this.clock;
    this.clock += dt * this.pace * (challenge ? CALM : 1);
    this.timers(dt);
    this.enterStretch();
    if (this.counter.open) this.counter.update(input, dt);
    else if (this.away >= 0) this.returning(dt);
    else if (this.held > 0) this.wriggle(input, dt);
    else this.walk(input, dt);
    this.steerX += (clamp(input.x, -1, 1) - this.steerX) * (1 - Math.exp(-dt * 10));
    this.steerY += (clamp(input.y, -1, 1) - this.steerY) * (1 - Math.exp(-dt * 10));
    this.meet(dt);
    this.throwCones(input, dt);
    if (!this.counter.open) {
      this.watch(dt);
      this.hunt(dt);
      this.flee(dt);
      this.race(dt);
    }
    this.arrive();
  }

  private timers(dt: number): void {
    this.hurt = Math.max(0, this.hurt - dt / 0.85);
    this.safe = Math.max(0, this.safe - dt);
    this.joy = Math.max(0, this.joy - dt / 1.4);
    this.thud = Math.max(0, this.thud - dt / 0.3);
    this.toss = Math.max(0, this.toss - dt / 0.35);
    this.coneWait = Math.max(0, this.coneWait - dt);
    if (this.express > 0) {
      this.express = Math.max(0, this.express - dt);
      if (this.express === 0) this.events.push({ type: 'express', on: false });
    }
    if (this.combo > 0 && !this.challenge) {
      this.comboLeft -= dt;
      if (this.comboLeft <= 0) {
        if (this.combo >= 5) this.events.push({ type: 'comboLost' });
        this.combo = 0;
      }
    }
    this.nutPause += dt;
    if (this.nutPause > 1.1) this.nutRun = 0;
  }

  private enterStretch(): void {
    const { current, events } = this;
    const { land, lines, cues } = current;
    const { s } = this.body;
    const index = land.stretch(s);
    while (current.stretch < index) {
      current.stretch++;
      const stretch = land.stretches[current.stretch] as Stretch;
      events.push({ type: 'section', index: current.stretch, zone: stretch.zone });
      for (const say of [stretch.say ?? []].flat()) events.push({ type: 'say', line: say });
      if (stretch.tip) events.push({ type: 'tip', tip: stretch.tip });
      if (this.way > 0) continue;
      this.pursue(stretch);
      if (stretch.race) this.startRace(current.stretch, stretch.race);
    }
    while (lines[0] && lines[0].s <= s) {
      const { line, free } = lines.shift() as Way['lines'][number];
      events.push({ type: 'say', line, ...(free ? { free } : {}) });
    }
    while (cues[0] && cues[0].s <= s) events.push({ type: 'cue', cue: (cues.shift() as { cue: string }).cue });
    const ride = (land.stretches[index] as Stretch).ride ?? null;
    if ((ride?.look ?? null) !== this.riding) {
      events.push({ type: 'ride', on: ride !== null, look: ride?.look ?? (this.riding as string) });
      this.riding = ride?.look ?? null;
    }
  }

  private settle(): void {
    this.around.land = this.land;
    const next = this.current.stops[0];
    this.around.to = next ? next.s : this.land.path.length - 1;
  }

  // ------------------------------------------------------------------------------- on the move

  private walk(input: WalkInput, dt: number): void {
    const { body, around, land } = this;
    this.settle();
    const { stretch } = this;
    around.ride = stretch.ride ? stretch.ride.speed * this.pace : 0;
    around.express = this.express > 0;
    this.blow(stretch.wind, dt);
    if (input.express && this.charge >= 1 && this.express <= 0) {
      this.express = EXPRESS_TIME * this.perks.express;
      this.charge = 0;
      this.charged = false;
      this.events.push({ type: 'express', on: true });
    }
    this.guide(input, dt);
    this.rest = Math.max(0, this.rest - dt);
    // Dazed after a blow, and still for a moment after a fall.
    const k = this.rest > 0 ? 0 : this.hurt > 0.55 ? 0.2 : 1;
    const from = body.y;
    move(body, k < 1 ? { ...input, x: input.x * k, y: input.y * k, jump: false } : input, around, this.clock, this.before, dt, this.felt);
    if (body.mode === 'climb') this.climbed += Math.max(0, body.y - from);
    if (body.mode === 'ground' && body.on && body.on.weak > 0 && body.on.worn < 0) {
      body.on.worn = this.clock;
      this.events.push({ type: 'crack', id: body.on.id });
    } else if (body.on && body.on.worn >= 0 && this.clock - body.on.worn > body.on.weak + 4) body.on.worn = -1;
    this.keepFoothold(dt);
    // Into the water, or into the depth.
    const hole = land.hole(body.s, body.x);
    if ((hole && body.y < hole.y) || body.y < land.ground(body.s) - 30) this.plunge(hole?.look ?? 'deep');
  }

  /** What the body has to tell. */
  private readonly felt = (what: Moment, value: number, solid: Solid | null): void => {
    switch (what) {
      case 'jump':
        this.told = 0;
        this.events.push({ type: 'jump', bounce: false });
        break;
      case 'bounce':
        this.events.push({ type: 'jump', bounce: true, ...(solid ? { look: solid.look } : {}) });
        this.told = 0;
        // Fun for ever, but nobody gets rich on one mushroom.
        if (solid) {
          const times = (this.bounced.get(solid.id) ?? 0) + 1;
          this.bounced.set(solid.id, times);
          if (times <= BOUNCES) this.reward(5, 0.01);
        }
        break;
      case 'land':
        if (value > 6) this.thud = clamp(value / 22, 0.25, 1);
        if (value > 3) this.events.push({ type: 'land', speed: value, far: this.body.far });
        this.told = 0;
        break;
      case 'open':
        this.events.push({ type: 'glide', on: true });
        break;
      case 'fold':
        this.glided += value - this.told;
        this.farthest = Math.max(this.farthest, value);
        this.events.push({ type: 'glide', on: false });
        // A long glide is something to be proud of. Whoever folds and opens again in the air is not paid twice for the same way.
        if (value > PROUD && value - this.told > PROUD / 3) this.reward(Math.round((value - (this.told > PROUD ? this.told : 0)) / 2) * 2, 0.04);
        this.told = value;
        break;
      case 'grab':
        this.told = 0;
        this.events.push({ type: 'climb', on: true });
        break;
      case 'leave':
        this.told = 0;
        this.events.push({ type: 'climb', on: false });
        break;
    }
  };

  private blow(wind: Stretch['wind'], dt: number): void {
    const k = wind ? 1 - (wind.gust ?? 0) * (0.5 + 0.5 * Math.cos((this.clock / (wind.period ?? 4)) * Math.PI * 2)) : 0;
    const soft = 1 - Math.exp(-dt * 3);
    const to = this.around.wind;
    to.s += ((wind?.s ?? 0) * k - to.s) * soft;
    to.x += ((wind?.x ?? 0) * k - to.x) * soft;
  }

  private lift(s: number, x: number, y: number, now: number): number {
    for (const draft of this.current.drafts) {
      if (draft.woken < 0 || Math.abs(s - draft.s) > draft.halfS || Math.abs(x - draft.x) > draft.halfX || y < draft.low - 0.5 || y > draft.high) continue;
      if (!draft.cycle || powerAt(draft.cycle, now) === 2) return draft.lift * clamp((draft.high - y) / 3, 0.12, 1);
    }
    return 0;
  }

  /** Remembers a place that is safe to come back to. */
  private keepFoothold(dt: number): void {
    const { body, foothold, land } = this;
    foothold.t += dt;
    if (body.mode !== 'ground' || foothold.t < 0.2) return;
    const { on } = body;
    if (on && (on.move || on.wheel || on.call || on.weak > 0 || on.belt || on.halfS < 0.9 || on.halfX < 0.6)) return;
    // Far enough from the edge for somebody who still holds the key.
    if (!on) for (const [ds, dx] of [[3.4, 0], [1.7, 0], [-1.6, 0], [0, 1.4], [0, -1.4]] as const) if (land.hole(body.s + ds, body.x + dx)) return;
    if (this.current.dangers.some((d) => Math.abs(d.s - body.s) < 5 && gapTo(d, this.clock, land, body.s, body.x, body.y) < 1.5)) return;
    const s = on ? clamp(body.s, on.s - Math.max(0, on.halfS - 0.6), on.s + Math.max(0, on.halfS - 3)) : body.s;
    const x = on ? clamp(body.x, on.x - Math.max(0, on.halfX - 0.5), on.x + Math.max(0, on.halfX - 0.5)) : body.x;
    Object.assign(foothold, { s, x, y: body.y, t: 0 });
  }

  /** Nobody gets stuck: the jay shows the next place of the trail, and after a while she carries her there. */
  private guide(input: WalkInput, dt: number): void {
    if (Math.hypot(input.x, input.y) < 0.3 && !input.jump && !input.hold) return;
    const then = this.lost;
    this.lost += dt;
    if (Math.floor(this.lost / LOST) === Math.floor(then / LOST)) return;
    const place = this.ahead(-Infinity);
    if (this.lost < CARRY) this.events.push({ type: 'way', ...place });
    else {
      this.lost = 0;
      Object.assign(this.foothold, place);
      this.fellInto = 'jay';
      this.away = 0;
      this.express = 0;
      Object.assign(this.body, { mode: 'air', on: null, vs: 0, vx: 0, vy: 0 });
      this.events.push({ type: 'carry', ...place });
    }
  }

  /** The next place of the main trail on which she can stand, beyond a place of the way. */
  private ahead(from: number): { s: number; x: number; y: number } {
    const { current, land, clock, around } = this;
    const nuts = current.items.filter((item) => item.kind === 'nut' && !item.side && item.id > current.trail && item.s > from && item.s < around.to).sort((a, b) => a.id - b.id);
    for (const { s, x, y } of nuts) {
      const floor = land.floor(s, x, y, clock, FOOT, 0.2, under);
      const on = floor?.solid;
      if (floor && y - floor.y < 2.2 && !(on && (on.move || on.wheel || on.call || on.weak > 0 || on.bounce > 0)) && !land.hole(s + (on ? 0 : 2), x)) return { s, x, y: floor.y };
    }
    return { s: around.to - 0.6, x: 0, y: land.ground(around.to - 0.6) };
  }

  private plunge(look: string): void {
    const { slips, foothold } = this;
    slips.count = Math.abs(foothold.s - slips.s) < 12 ? slips.count + 1 : 1;
    slips.s = foothold.s;
    if (slips.count >= SLIPS) {
      slips.count = 0;
      const place = this.ahead(Math.max(this.body.s, foothold.s + 2));
      Object.assign(foothold, place);
      this.events.push({ type: 'carry', ...place });
    }
    this.falls++;
    this.fellInto = look;
    this.away = 0;
    this.combo = 0;
    this.nuts = Math.max(0, this.nuts - LOSS.fall);
    this.express = 0;
    this.body.vs = this.body.vx = 0;
    this.events.push({ type: 'fall', look });
  }

  /** She is under water, or gone in the clouds; then she is back. */
  private returning(dt: number): void {
    const { body, foothold } = this;
    this.away += dt;
    if (this.fellInto !== 'water') body.y += (this.fellInto === 'jay' ? 8 : -9) * dt;
    if (this.away < AWAY) return;
    const { s, x, y } = foothold;
    Object.assign(body, newBody(s, x, y), { face: body.face });
    this.away = -1;
    this.rest = REST;
    this.safe = SAFE.fall;
    for (const { call, s: from } of this.land.solids) if (call?.again && s < from + (call.s ?? 0)) this.unring(call.signal);
    this.events.push({ type: 'back' });
  }

  /** Everything that has answered a signal is back at its place, and the signal can be given once more. */
  private unring(signal: string): void {
    for (const solid of this.land.solids) if (solid.call?.signal === signal) solid.called = -1;
    for (const each of this.current.switches) if (each.signal === signal) each.rung = -1;
  }

  /** In a net: every press of a button helps. */
  private wriggle(input: WalkInput, dt: number): void {
    const { body } = this;
    this.held -= dt * this.perks.escape + (input.jump ? 0.14 : 0);
    const floor = this.land.floor(body.s, body.x, body.y, this.clock, FOOT, 0.3, under);
    body.vy = Math.max(-20, body.vy - 40 * dt);
    body.y = floor ? Math.max(floor.y, body.y + body.vy * dt) : body.y + body.vy * dt;
    if (this.held > 0) return;
    this.held = 0;
    this.safe = SAFE.net;
    for (const trap of this.current.traps) trap.holds = false;
    Object.assign(body, { mode: 'air', on: null, vy: 9, vs: 0, vx: 0, rising: false });
    this.events.push({ type: 'free' });
  }

  // ---------------------------------------------------------------------------- what she meets

  private meet(dt: number): void {
    const { body, current, clock } = this;
    const { items, covers, dangers, traps, switches, hollows, land } = current;
    const middle = body.y + 0.6;
    const reach = (this.express > 0 ? 6 : MAGNET) * this.perks.magnet;
    for (const item of items) {
      if (item.s < body.s - 14) continue;
      if (item.s > body.s + 14) break;
      if (item.kind === 'cones') {
        if (this.cones < this.perks.cones && (item.since < 0 || this.time - item.since > REFILL) && Math.hypot(item.s - body.s, item.x - body.x) < 1.5 && Math.abs(item.y - body.y) < 1.4) {
          item.since = this.time;
          this.cones = this.perks.cones;
          this.events.push({ type: 'cones', id: item.id });
        }
        continue;
      }
      if (!item.alive || this.away >= 0) continue;
      if (item.stuck) continue;
      if (item.since >= 0) {
        // Knocked down: it sails to what is below it.
        const floor = land.floor(item.s, item.x, item.y, clock, 0.2, 0.2, under)?.y ?? item.y;
        item.y = Math.max(floor + 0.8, item.y - 9 * dt);
      }
      const far = Math.hypot(item.s - body.s, item.x - body.x, item.y - middle);
      if (item.kind === 'nut') {
        if (!item.pulled && far < reach) item.pulled = true;
        if (item.pulled) {
          // It goes along with her, otherwise it would never catch up with a runner.
          const k = 1 - Math.exp(-dt * 14);
          item.s += body.vs * dt + (body.s - item.s) * k;
          item.x += body.vx * dt + (body.x - item.x) * k;
          item.y += (body.mode === 'ground' ? 0 : body.vy * dt) + (middle - item.y) * k;
        }
      }
      if (far < (item.kind === 'nut' ? 0.8 : TAKE + 0.35)) this.take(item);
    }
    const hidden = this.away < 0 && covers.some((c) => Math.abs(body.s - c.s) < c.halfS && Math.abs(body.x - c.x) < c.halfX && body.y > c.low - 0.4 && body.y < c.high);
    if (hidden !== this.hidden) {
      this.hidden = hidden;
      this.events.push({ type: 'hide', on: hidden });
    }
    if (this.challenge || this.away >= 0) return;
    for (const d of dangers) this.danger(d);
    for (const trap of traps) {
      if (trap.sprung || !this.open || Math.hypot(trap.s - body.s, trap.x - body.x) > 1.25 || Math.abs(trap.y - body.y) > 0.9) continue;
      trap.sprung = true;
      trap.holds = this.shields <= 0;
      this.events.push({ type: 'snap', id: trap.id, caught: trap.holds });
      this.catch('trap');
    }
    for (const each of switches) if (each.touch && each.rung < 0 && Math.hypot(each.s - body.s, each.x - body.x, each.y - middle) < 1.5) this.ring(each);
    for (const hollow of hollows) {
      if (hollow.alive && this.held <= 0 && Math.hypot(hollow.s - body.s, hollow.x - body.x) < 1.5 && Math.abs(hollow.y - body.y) < 1.6) {
        this.enterHollow(hollow);
        return;
      }
    }
  }

  private take(item: Item): void {
    item.alive = false;
    this.lost = 0;
    if (item.kind === 'nut' && !item.side) this.current.trail = Math.max(this.current.trail, item.id);
    if (item.kind === 'nut') {
      this.nuts++;
      this.points += 5;
      this.nutRun++;
      this.nutPause = 0;
      this.addCharge(0.007);
      this.comboLeft = Math.max(this.comboLeft, COMBO_TIME * this.perks.combo * 0.6);
      this.events.push({ type: 'nut', id: item.id, run: this.nutRun });
    } else if (item.kind === 'letter') {
      this.letters++;
      this.reward(40, 0.12);
      this.events.push({ type: 'letter', id: item.id, count: this.letters });
    } else {
      this.stamps++;
      this.points += 250;
      this.addCharge(0.2);
      this.events.push({ type: 'stamp', id: item.id, count: this.stamps });
    }
  }

  private danger(d: Danger): void {
    const { body, clock, land } = this;
    const reach = 26 + (d.run ? Math.abs(d.run.s ?? 0) : 0);
    if (Math.abs(d.s - body.s) > reach) return;
    if (falls(d, clock, body.s, body.x)) this.events.push({ type: 'drop', id: d.id, landed: false });
    if (d.cycle) {
      const power = powerAt(d.cycle, clock);
      if (power === 2 && !d.on) this.events.push({ type: 'burst', id: d.id });
      d.on = power === 2;
    }
    const gap = gapTo(d, clock, land, body.s, body.x, body.y);
    if (gap <= 0) {
      if (!this.open) return;
      const away = awayFrom(d, clock, land, body.s, body.x);
      this.bump(d.id, d.look, away.s, away.x);
      d.passed = true;
    } else if (!d.passed && body.s > d.s + d.size[0] && !d.run) {
      d.passed = true;
      if (gap < 0.9 && this.open) {
        this.near++;
        this.reward(10, 0.02);
        this.events.push({ type: 'near', id: d.id });
      }
    }
  }

  /** A blow in the direction (s, x). */
  bump(id: number, look: string, s: number, x: number): void {
    if (this.shielded()) return;
    const { body } = this;
    this.hurt = 1;
    this.safe = SAFE.bump;
    this.bumps++;
    this.combo = 0;
    this.nuts = Math.max(0, this.nuts - LOSS.bump);
    if (body.mode === 'climb') body.left = body.on;
    Object.assign(body, { mode: 'air', on: null, vy: 7.5, vs: s * 8, vx: x * 8, rising: false, letGo: 0.3 });
    this.events.push({ type: 'bump', id, look });
  }

  /** Into a net, a box, or the arms of somebody. */
  private catch(by: string): void {
    if (this.shielded()) return;
    this.held = HELD * (by === 'burt' ? 0.7 : 1);
    this.heldBy = by;
    this.caught++;
    this.combo = 0;
    this.nuts = Math.max(0, this.nuts - LOSS.net);
    const { body } = this;
    Object.assign(body, { mode: 'ground', on: null, vs: 0, vx: 0, vy: 0 });
    this.events.push({ type: 'caught', by });
  }

  private shielded(): boolean {
    if (this.shields <= 0) return false;
    this.shields--;
    this.safe = 1.2;
    this.events.push({ type: 'shield', left: this.shields, lost: true });
    return true;
  }

  // ------------------------------------------------------------------------------------- cones

  private throwCones(input: WalkInput, dt: number): void {
    if (!this.challenge && this.held <= 0 && this.away < 0) {
      this.target = this.aim();
      if (input.throw && this.coneWait <= 0 && this.cones > 0) this.throw();
    } else this.target = null;
    for (let i = this.flying.length - 1; i >= 0; i--) {
      const cone = this.flying[i] as Cone;
      cone.t += dt;
      const to = this.placeOf(cone.target, cone.what) ?? cone;
      const k = Math.min(1, cone.t / cone.time);
      cone.s = cone.fromS + (to.s - cone.fromS) * k;
      cone.x = cone.fromX + (to.x - cone.fromX) * k;
      cone.y = cone.fromY + (to.y - cone.fromY) * k + Math.sin(k * Math.PI) * 1.2;
      if (k < 1) continue;
      this.flying.splice(i, 1);
      this.arrived(cone);
    }
  }

  /** Where a target is now; null for a cone that is thrown at nothing. */
  private placeOf(id: number, what: Hit): { s: number; x: number; y: number } | null {
    const { foes, items, switches, traps } = this.current;
    if (what === 'foe') {
      const foe = foes.find((f) => f.id === id) as Foe;
      return { s: foe.s, x: foe.x, y: foe.y + (foe.who === 'burt' || foe.who === 'cat' ? 0.9 : 3) };
    }
    const list: readonly { id: number; s: number; x: number; y: number }[] = what === 'switch' ? switches : what === 'trap' ? traps : what === 'nothing' ? [] : items;
    return list.find((each) => each.id === id) ?? null;
  }

  /** The nearest thing in front of her that a cone is good for. */
  private aim(): Round['target'] {
    const { body } = this;
    const { foes, items, switches, traps } = this.current;
    let best: Round['target'] = null;
    let least = Infinity;
    const look = (id: number, what: Hit, s: number, x: number, y: number, prefer: number): void => {
      const ds = s - body.s;
      const dx = x - body.x;
      const far = Math.hypot(ds, dx, (y - body.y) * 0.6);
      if (far > CONE_RANGE || ds < -9) return;
      const turned = 1 - Math.cos(Math.atan2(dx, ds) - body.face);
      const cost = far * (1 + turned) - prefer;
      if (cost < least) {
        least = cost;
        best = { id, what, s, x, y };
      }
    };
    for (const f of foes) if (f.state !== 'dizzy' && f.state !== 'fetch' && f.state !== 'sleep' && Math.abs(f.y - body.y) < 14) look(f.id, 'foe', f.s, f.x, f.y + 3, f.state === 'chase' || f.state === 'aim' ? 14 : 4);
    for (const item of items) if (item.stuck && item.alive) look(item.id, item.kind === 'stamp' ? 'stamp' : 'letter', item.s, item.x, item.y, 2);
    for (const each of switches) if (each.rung < 0) look(each.id, 'switch', each.s, each.x, each.y, 3);
    for (const trap of traps) if (!trap.sprung) look(trap.id, 'trap', trap.s, trap.x, trap.y + 0.3, -2);
    return best;
  }

  private throw(): void {
    const { body, target } = this;
    this.cones--;
    this.coneWait = CONE_WAIT;
    this.toss = 1;
    const ahead = { s: body.s + Math.cos(body.face) * 13, x: body.x + Math.sin(body.face) * 13 };
    const to = target ?? { id: -1, what: 'nothing' as const, ...ahead, y: this.land.floor(ahead.s, ahead.x, body.y + 2, this.clock, 0.2, 1, under)?.y ?? body.y };
    if (target) body.face = Math.atan2(to.x - body.x, to.s - body.s);
    const far = Math.hypot(to.s - body.s, to.x - body.x, to.y - body.y);
    this.flying.push({ id: this.count++, target: to.id, what: to.what, fromS: body.s, fromX: body.x, fromY: body.y + 1, s: to.s, x: to.x, y: to.y, t: 0, time: 0.12 + far / CONE_SPEED });
    this.events.push({ type: 'throw', id: to.id });
  }

  /** A cone has arrived. */
  private arrived(cone: Cone): void {
    const { foes, items, switches, traps } = this.current;
    this.events.push({ type: 'hit', id: cone.target, what: cone.what });
    // Buřt runs after every cone that comes down near him.
    for (const foe of foes) if (foe.who === 'burt' && foe.id !== cone.target && foe.state !== 'fetch' && Math.hypot(foe.s - cone.s, foe.x - cone.x) < 15) this.daze(foe, cone.s, cone.x);
    if (cone.what === 'foe') {
      const foe = foes.find((f) => f.id === cone.target) as Foe;
      const { body } = this;
      const away = Math.atan2(foe.x - body.x, foe.s - body.s);
      this.daze(foe, foe.s + Math.cos(away) * 9, foe.x + Math.sin(away) * 9);
    } else if (cone.what === 'letter' || cone.what === 'stamp') {
      const item = items.find((each) => each.id === cone.target);
      if (item) Object.assign(item, { stuck: false, since: this.time });
      this.reward(10, 0.02);
    } else if (cone.what === 'switch') this.ring(switches.find((each) => each.id === cone.target) as Switch);
    else if (cone.what === 'trap') {
      const trap = traps.find((each) => each.id === cone.target) as Trap;
      if (trap.sprung) return;
      trap.sprung = true;
      this.sprung++;
      this.reward(20, 0.04);
      this.events.push({ type: 'snap', id: trap.id, caught: false });
    }
  }

  private daze(foe: Foe, s: number, x: number): void {
    hitFoe(foe, s, x);
    this.dizzy++;
    this.reward(25, 0.05);
    this.events.push({ type: foe.who === 'burt' ? 'fetch' : 'dizzy', id: foe.id, who: foe.who });
  }

  private ring(each: Switch): void {
    if (each.rung >= 0) return;
    each.rung = this.clock;
    for (const solid of this.land.solids) if (solid.call?.signal === each.signal) solid.called = this.clock;
    for (const draft of this.current.drafts) if (draft.signal === each.signal) draft.woken = this.clock;
    if (each.frees) {
      this.freed++;
      this.reward(50, 0.08);
    }
    this.events.push({ type: 'signal', signal: each.signal, id: each.id, frees: each.frees });
  }

  // ----------------------------------------------------------------------------------- hunters

  private watch(dt: number): void {
    const { body, clock, land, perks } = this;
    const prey: Prey = { s: body.s, x: body.x, y: body.y, vs: body.vs, vx: body.vx, hidden: this.hidden, safe: !this.open, loud: Math.hypot(body.vs, body.vx) > 5.5 && body.mode === 'ground' };
    for (const foe of this.current.foes) {
      if (Math.abs(foe.s - body.s) > 70 && foe.state === 'walk') continue;
      updateFoe(foe, prey, land, clock, dt * this.pace, perks.quiet, (what, f) => {
        if (what === 'caught') {
          if (f.who === 'cat') this.bump(f.id, 'cat', Math.sign(body.s - f.s) || -1, 0);
          else {
            this.catch(f.who);
            stumble(f);
          }
        } else if (what === 'net') this.events.push({ type: 'net', id: f.id });
        else {
          if (what === 'seen') this.seen++;
          this.events.push({ type: what, id: f.id, who: f.who });
        }
      });
      if (!foe.passed && body.s > foe.high && this.way === 0) {
        foe.passed = true;
        if (!foe.spotted && foe.who !== 'cat') {
          this.unseen++;
          this.reward(40, 0.06);
          this.events.push({ type: 'unseen', id: foe.id, who: foe.who });
        }
      }
    }
  }

  /** The owl: first her shadow, then she herself. */
  private hunt(dt: number): void {
    const { owl, body } = this;
    const { owl: hunts } = this.stretch;
    if (this.way > 0 || (!hunts && owl.phase === 'away')) return;
    owl.t += dt * this.pace;
    const covered = this.hidden || this.roofed();
    if (owl.phase === 'away') {
      if (hunts && owl.t > hunts.every && !covered && this.open) {
        Object.assign(owl, { phase: 'shadow', t: 0, s: body.s + 5, x: body.x, y: body.y });
        this.events.push({ type: 'owl', phase: 'shadow' });
      }
    } else if (owl.phase === 'shadow') {
      if (owl.t < OWL.shadow - OWL.still && !covered) {
        const k = 1 - Math.exp(-dt * 4.2);
        owl.s += (body.s - owl.s) * k;
        owl.x += (body.x - owl.x) * k;
        owl.y += (body.y - owl.y) * k;
      }
      if (owl.t > OWL.shadow) {
        const caught = this.open && !covered && Math.hypot(body.s - owl.s, body.x - owl.x) < OWL.wide && Math.abs(body.y - owl.y) < 3;
        this.events.push({ type: 'owl', phase: 'swoop' });
        this.events.push({ type: 'owl', phase: caught ? 'caught' : 'missed' });
        if (caught) this.bump(-1, 'owl', 1, 0);
        else this.reward(30, 0.04);
        Object.assign(owl, { phase: 'gone', t: 0 });
      }
    } else if (owl.t > OWL.gone) Object.assign(owl, { phase: 'away', t: 0 });
  }

  /** Is there a roof of leaves or boards above her? */
  roofed(): boolean {
    const { body, land, clock } = this;
    const above = land.floor(body.s, body.x, body.y + 9, clock, 0.1, 0, under);
    return above?.solid != null && above.y > body.y + 1.6;
  }

  // ----------------------------------------------------------------------------- chase and race

  private pursue(stretch: Stretch): void {
    const { chaser } = this;
    if (chaser && chaser.look !== stretch.chase?.look) {
      const clean = chaser.caught === 0;
      if (clean) {
        this.escapes++;
        this.points += 150;
        this.nuts += 20;
      }
      this.events.push({ type: 'chase', look: chaser.look, phase: 'end', clean });
      this.chaser = null;
    }
    if (stretch.chase && !this.chaser) {
      const { look, gap, pace } = stretch.chase;
      this.chaser = { look, gap, start: gap, pace, caught: 0 };
      this.events.push({ type: 'chase', look, phase: 'start', clean: true });
    } else if (stretch.chase && this.chaser) this.chaser.pace = stretch.chase.pace;
  }

  private flee(dt: number): void {
    const { chaser, body } = this;
    if (!chaser || this.held > 0 || this.away >= 0) return;
    // Where she has to climb, whoever follows has to climb as well.
    const climbing = body.mode === 'climb';
    const speed = RUN * this.pace * chaser.pace * (climbing ? 0.3 : 1);
    chaser.gap = Math.min(chaser.start * 1.4, chaser.gap + ((climbing ? 0 : body.vs) - speed) * dt);
    if (chaser.gap > 0) return;
    chaser.caught++;
    chaser.gap = chaser.start * 0.75;
    this.events.push({ type: 'chase', look: chaser.look, phase: 'caught', clean: false });
    this.bump(-1, chaser.look, 1, 0);
  }

  private startRace(index: number, race: NonNullable<Stretch['race']>): void {
    if (!this.track) return;
    const { path } = this.land;
    const to = path.starts[index + race.stretches] ?? path.length - GOAL;
    this.rival = { track: this.track, t: 0, pace: race.pace, s: this.body.s, x: 0, y: this.body.y, mode: 'ground', face: 0, to, state: 'race' };
    this.events.push({ type: 'race', phase: 'start' });
  }

  private race(dt: number): void {
    const { rival, body } = this;
    if (!rival) return;
    const { places, every } = rival.track;
    const n = places.length / 5;
    // Nobody runs away for good, but the end is honest.
    const lead = rival.s - body.s;
    const late = body.s > rival.to - 60;
    rival.t += dt * this.pace * rival.pace * (rival.state === 'race' && !late ? 1 - clamp(lead / 70, -0.35, 0.45) : 1);
    const at = clamp(rival.t / every, 0, n - 1.001);
    const i = Math.floor(at) * 5;
    const k = at - Math.floor(at);
    const mix = (j: number): number => (places[i + j] as number) + ((places[i + 5 + j] as number) - (places[i + j] as number)) * k;
    rival.s = mix(0);
    rival.x = mix(1);
    rival.y = mix(2);
    rival.mode = (['ground', 'air', 'glide', 'climb'] as const)[places[i + 3] as number] as Mode;
    rival.face = places[i + 4] as number;
    if (rival.state === 'race' && Math.max(rival.s, body.s) >= rival.to) {
      const won = body.s >= rival.s;
      rival.state = won ? 'won' : 'lost';
      if (won) {
        this.races++;
        this.points += 200;
        this.nuts += 30;
      }
      this.events.push({ type: 'race', phase: won ? 'won' : 'lost' });
    }
  }

  // ---------------------------------------------------------------------------- hollows and stops

  private enterHollow(hollow: Hollow): void {
    hollow.alive = false;
    this.back = { s: hollow.s, x: hollow.x, y: hollow.y };
    this.chaser = null;
    if (!this.secrets.includes(hollow.secret)) this.secrets.push(hollow.secret);
    this.change(hollow.secret + 1, 1.5, 0);
    this.events.push({ type: 'door', secret: hollow.secret, phase: 'enter' });
  }

  private leaveHollow(): void {
    const secret = this.way - 1;
    this.change(0, this.back.s, this.back.x, this.back.y);
    this.events.push({ type: 'door', secret, phase: 'leave' });
  }

  private change(way: number, s: number, x: number, y?: number): void {
    this.way = way;
    const at = y ?? this.land.ground(s);
    Object.assign(this.body, newBody(s, x, at));
    Object.assign(this.foothold, { s, x, y: at, t: 0 });
    Object.assign(this, { hurt: 0, safe: 1.4, held: 0, express: 0, hidden: false });
    this.flying.length = 0;
    this.around.from = way > 0 ? 0 : this.since;
    this.settle();
  }
  /** She does not go back behind the last stop. */
  private since = 0;

  private arrive(): void {
    const { body, current, counter } = this;
    const { stops, land } = current;
    if (counter.open) return;
    const next = stops[0];
    if (next) {
      if (body.s < next.s - 0.5 || body.mode !== 'ground' || this.held > 0 || this.away >= 0) return;
      stops.shift();
      this.express = 0;
      this.hurt = 0;
      this.flying.length = 0;
      counter.arrive(next.stop, next.s, next.how);
      if (this.way === 0) {
        this.since = next.s;
        this.around.from = next.s;
      }
      return;
    }
    if (this.way > 0) {
      if (body.s > land.path.length - 6) this.leaveHollow();
    } else if (body.s >= land.path.length - GOAL && body.mode === 'ground') {
      this.finished = true;
      this.events.push({ type: 'finish' });
    }
  }

  private solved(c: Challenge, points: number, last: boolean): void {
    this.points += points;
    this.joy = 1;
    if (!last) return;
    this.answers++;
    if (c.wrong === 0 && c.hints === 0) this.firstTry++;
    else if (c.wrong === 0) this.helped++;
    this.nuts += (c.wrong === 0 ? 10 : 5) * (c.spec.gold ? 3 : 1);
    this.addCharge(0.34);
    this.combo++;
    this.comboLeft = COMBO_TIME * this.perks.combo + 1.5;
    if (this.shields < this.perks.shields) {
      this.shields = this.perks.shields;
      this.events.push({ type: 'shield', left: this.shields, lost: false });
    }
  }

  // ------------------------------------------------------------------------------------- points

  get multiplier(): number {
    return Math.min(5, 1 + Math.floor(this.combo / 4));
  }

  /** Something well done: points times the combo, which goes on. */
  private reward(points: number, charge: number): void {
    const before = this.multiplier;
    this.combo++;
    this.comboLeft = COMBO_TIME * this.perks.combo;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    this.points += points * this.multiplier;
    this.addCharge(charge);
    if (this.multiplier > before) this.events.push({ type: 'combo', level: this.multiplier });
  }

  private addCharge(amount: number): void {
    if (this.express > 0) return;
    this.charge = Math.min(1, this.charge + amount * this.perks.charge);
    if (this.charge >= 1 && !this.charged) {
      this.charged = true;
      this.events.push({ type: 'charged' });
    }
  }

  /** Are there more tasks at the stop where she is, or is she in a hollow? */
  get busy(): boolean {
    return this.counter.open || this.way > 0;
  }

  // For the learning part of the screen, the same as in the air.
  strike(index: number): void {
    this.counter.strike(index);
  }
  typed(value: number): void {
    this.counter.typed(value);
  }
  hint(): boolean {
    return this.counter.hint();
  }
  lessonSeen(): void {
    this.counter.lessonSeen();
  }
  pageRead(): void {
    this.counter.pageRead();
  }

  result(): RoundResult {
    const { page } = this;
    return {
      points: Math.round(this.points),
      par: this.def.par,
      medal: medalFor(this.points, this.def.par, this.answers, this.firstTry, this.helped),
      nuts: this.nuts,
      letters: this.letters,
      lettersAll: this.lettersAll,
      stamps: this.stamps,
      found: this.ways.flatMap((way) => way.items.filter((item) => item.kind === 'stamp')).sort((a, b) => a.id - b.id).flatMap((item, i) => (item.alive ? [] : [i])),
      answers: this.answers,
      firstTry: this.firstTry,
      bestCombo: this.bestCombo,
      bumps: this.bumps,
      caught: this.caught,
      falls: this.falls,
      seen: this.seen,
      seconds: this.time,
      air: this.air,
      secrets: [...this.secrets],
      glided: Math.round(this.glided),
      farthest: Math.round(this.farthest),
      climbed: Math.round(this.climbed),
      dizzy: this.dizzy,
      unseen: this.unseen,
      sprung: this.sprung,
      freed: this.freed,
      near: this.near,
      races: this.races,
      escapes: this.escapes,
      ...(page === undefined ? {} : { page }),
    };
  }
}

const soft = (t: number): number => t * t * (3 - 2 * t);

/** Places with equal gaps along a soft line through several others. */
function line(places: readonly (readonly [number, number, number])[], gap: number): (readonly [number, number, number])[] {
  const out: (readonly [number, number, number])[] = [];
  places.forEach((from, i) => {
    const to = places[i + 1];
    if (!to) {
      out.push(from);
      return;
    }
    const count = Math.max(1, Math.round(Math.hypot(to[0] - from[0], to[1] - from[1], to[2] - from[2]) / gap));
    for (let k = 0; k < count; k++) {
      const t = k / count;
      out.push([from[0] + (to[0] - from[0]) * t, from[1] + (to[1] - from[1]) * soft(t), from[2] + (to[2] - from[2]) * soft(t)]);
    }
  });
  return out;
}
