import type { TaskSource } from '../game/types';
import { type Body, type Mode, move } from './body';
import { gapTo } from './dangers';
import { Round, STEP, type Track, type Way } from './round';
import { type RoundDef, STAND_STILL, type WalkInput } from './types';

/**
 * Walks a round by itself: follows the nuts, throws cones at hunters, solves tasks. Tests use it to prove that every round can be finished
 * and that every letter can be reached, and the race is run against its way.
 *
 * It looks ahead with the physics of the round itself: it tries out on a copy of the body what would come of a few simple plans
 * ("run on", "jump now", "jump a little later and glide") and takes the one that comes farthest along the nuts.
 */
export interface BotOptions {
  /** Share of tasks answered right at the first try, and seconds of thinking. */
  accuracy?: number;
  think?: number;
  /** Goes after letters and stamps beside the way, and into the hollows. */
  explore?: boolean;
  /** Slow hands: seconds until a decision is carried out, and how far a direction is wrong. */
  react?: number;
  aim?: number;
}

/** About what a child of nine manages. Shows how hard a round is, not whether it is possible. */
export const CHILD: BotOptions = { react: 0.2, aim: 0.3, think: 7, accuracy: 0.8 };

interface Mark {
  s: number;
  x: number;
  y: number;
  /** Not only a sign on the way: something to be taken. It cannot be left out. */
  goal: boolean;
  /** What it is, and whether it is still there. */
  what?: { readonly alive: boolean };
}
/** So near she has to come to take something. */
const TAKES = 1;

/** One way to go on: when to jump, and until when to hold the button. */
interface Plan {
  /** Seconds until the jump; Infinity = none. */
  jump: number;
  /** Seconds for which the button is held: short hop, high jump, glide. */
  hold: number;
  /** Seconds of standing still before anything else. */
  wait: number;
  /** Seconds to look ahead. */
  far: number;
}

const RUN_ON: Plan = { jump: Infinity, hold: 0, wait: 0, far: 1.1 };
const PLANS: readonly Plan[] = [
  ...[0, 0.12, 0.26, 0.42].flatMap((jump): Plan[] => [
    { jump, hold: 0.45, wait: 0, far: 1.5 },
    { jump, hold: 9, wait: 0, far: 3.4 },
    { jump, hold: 1.1, wait: 0, far: 2.2 },
  ]),
  { jump: 0, hold: 0.08, wait: 0, far: 1.1 },
  { jump: 0, hold: 0.45, wait: 0.35, far: 1.9 },
  { jump: Infinity, hold: 0, wait: 0.4, far: 1.6 },
  { jump: Infinity, hold: 0, wait: 0.9, far: 2.1 },
];
/** Stays on what carries her: a wheel, a lift, a cabin. */
const STAY: Plan = { jump: Infinity, hold: 0, wait: 9, far: 1.6 };
/** Those that keep her where she is. */
const WAITS = PLANS.filter((plan) => plan.jump === Infinity);
/** Steps of the round between two decisions. */
const EVERY = 6;
/** A mark is reached when she is so near. */
const NEAR = 1.25;
const HIGH = 1.7;
/** So many marks ahead are looked at. */
const AHEAD = 26;
/** Seconds without progress until it looks for a nearer place of the trail, and until it gives a mark up. */
const STUCK = 1.7;
const GIVE_UP = 9;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class Bot {
  private readonly accuracy: number;
  private readonly think: number;
  private readonly explore: boolean;
  private readonly delay: number;
  private readonly aim: number;
  /** The marks of every way, and which one comes next. */
  private readonly routes: Mark[][];
  private readonly next: number[];
  private plan: Plan = RUN_ON;
  /** Seconds since the plan was made. */
  private age = 0;
  private wait = 0;
  private idle = 0;
  private decided = -1;
  private right = true;
  private waited = 0;
  private wobble = 0;
  private lost = false;
  private readonly later: WalkInput[] = [];
  private readonly fallen = new Set<number>();
  /** Marks that could not be reached. */
  readonly skipped: Mark[] = [];

  constructor(
    private readonly round: Round,
    options: BotOptions = {},
  ) {
    this.accuracy = options.accuracy ?? 1;
    this.think = options.think ?? 1;
    this.explore = options.explore ?? false;
    this.delay = Math.round((options.react ?? 0) / STEP);
    this.aim = options.aim ?? 0;
    this.routes = round.ways.map((way) => routeOf(way, this.explore));
    this.next = this.routes.map((route) => Math.max(0, route.findIndex((mark) => mark.s > round.body.s)));
  }

  step(): void {
    const input = this.decide();
    if (this.delay === 0) {
      this.round.step(input);
      return;
    }
    this.later.push(input);
    const now = this.later.length > this.delay ? (this.later.shift() as WalkInput) : STAND_STILL;
    // Even slow hands do not let go of a trunk by mistake.
    this.round.step(now.jump && this.upwards() ? { ...now, jump: false, hold: false } : now);
  }

  private decide(): WalkInput {
    const { round } = this;
    if (round.counter.open) return this.answer();
    if (round.held > 0) {
      this.lost = true;
      return { ...STAND_STILL, jump: Math.floor(round.time * 5) !== Math.floor((round.time - STEP) * 5) };
    }
    if (round.away >= 0) {
      this.lost = true;
      return STAND_STILL;
    }
    if (this.lost) {
      this.lost = false;
      this.resume();
    }
    this.age += STEP;
    this.progress();
    if (this.wait-- <= 0) {
      this.wait = EVERY;
      this.choose();
      this.wobble = this.aim > 0 ? round.rng.range(-this.aim, this.aim) : 0;
    }
    const { body } = round;
    const input = this.carry(body, this.next[round.way] as number, this.plan, this.age - STEP);
    if (this.wobble !== 0 && body.mode !== 'climb') {
      const { x, y } = input;
      input.x = clamp(x + y * this.wobble, -1, 1);
      input.y = clamp(y - x * this.wobble, -1, 1);
    }
    return { ...input, throw: this.throws(), express: round.charge >= 1 && !round.stretch.stop };
  }

  // ------------------------------------------------------------------------------ on the way

  private get route(): Mark[] {
    return this.routes[this.round.way] as Mark[];
  }

  /** Notes which marks have been reached. What a cone has knocked down becomes one more. */
  private progress(): void {
    const { round, route } = this;
    if (this.explore) {
      for (const item of round.current.items) {
        const { id, s, x, y } = item;
        if (item.kind === 'cones' || item.since < 0 || !item.alive || this.fallen.has(id)) continue;
        this.fallen.add(id);
        const floor = round.land.floor(s, x, y, round.clock, 0.2, 0.2, { y: 0, solid: null })?.y ?? y;
        // It is fetched when she comes by.
        let place = this.next[round.way] as number;
        while (place < route.length && (route[place] as Mark).s < s - 1) place++;
        route.splice(place, 0, { s, x, y: floor + 0.7, goal: true, what: item });
      }
    }
    let at = this.next[round.way] as number;
    // Nobody can turn round on a ride: what lies behind is lost.
    if (round.riding) for (let mark = route[at]; mark && mark.s < round.body.s - NEAR; mark = route[at]) {
      if (mark.goal && mark.what?.alive !== false) this.skipped.push(mark);
      at++;
    }
    const now = reached(route, at, round.body, !this.explore, true);
    this.idle = now > at ? 0 : this.idle + STEP;
    this.next[round.way] = now;
    if (this.idle < STUCK || at >= route.length) return;
    const tried = this.idle;
    if (!(route[at] as Mark).goal && Math.floor(tried * 2) !== Math.floor((tried - STEP) * 2)) this.resume();
    if (this.next[round.way] === at && tried > GIVE_UP) {
      this.skipped.push(route[at] as Mark);
      this.next[round.way] = at + 1;
      this.idle = 0;
    }
  }

  /** Takes up the trail where it is nearest: after a fall, or when a nut has been missed. */
  private resume(): void {
    const { round, route } = this;
    const { s, x, y } = round.body;
    const at = this.next[round.way] as number;
    let first = at;
    while (first > 0 && first > at - 40 && !(route[first - 1] as Mark).goal) first--;
    let best = at;
    let least = Infinity;
    for (let k = first; k < Math.min(route.length, at + 60); k++) {
      const mark = route[k] as Mark;
      const high = mark.y - 0.7 - y;
      const far = Math.hypot(mark.s - s, mark.x - x) + (high > 1.5 ? high * 4 : Math.abs(high)) + (mark.s < s - 2 ? 5 : 0);
      if (far < least) {
        least = far;
        best = k;
      }
      if (mark.goal && k >= at) break;
    }
    if (best > at) for (let k = at; k < best; k++) this.skipped.push(route[k] as Mark);
    if (best !== at) this.idle = 0;
    this.next[round.way] = best;
  }

  /** What a plan does at the moment `t` with a body that is on its way to mark `k`. */
  private carry(b: Body, k: number, plan: Plan, t: number): WalkInput {
    const to = this.towards(b, k);
    const go = t >= plan.wait;
    const since = t - plan.wait - plan.jump;
    return { x: go ? to.x : 0, y: go ? to.y : 0, jump: since >= 0 && since < STEP, hold: since >= 0 && since < plan.hold, throw: false, express: false };
  }

  /** Direction to the next mark; on a trunk also up and down. */
  private towards(b: Body, k: number): { x: number; y: number } {
    const { route } = this;
    let mark = route[Math.min(k, route.length - 1)];
    if (!mark || k >= route.length) return { x: clamp(-b.x * 0.3, -1, 1), y: 1 };
    if (b.mode === 'climb') {
      const up = mark.y - b.y - 0.7;
      const aside = mark.x - b.x;
      return { x: Math.abs(aside) > 0.4 ? clamp(aside, -1, 1) : 0, y: up > -0.6 ? (up < 0.5 && Math.abs(aside) > 1.5 ? 0.3 : 1) : -1 };
    }
    let ds = mark.s - b.s;
    let dx = mark.x - b.x;
    // Nuts high up on a trunk or a wall: into it, then she climbs.
    const wall = this.climbs(b, mark);
    if (wall) return wall;
    // Something right above or below her says nothing about a direction: she looks at the one after it.
    for (let i = 1; i < 14 && Math.hypot(ds, dx) < 0.35 && k + i < route.length; i++) {
      mark = route[k + i] as Mark;
      ds = mark.s - b.s;
      dx = mark.x - b.x;
    }
    const far = Math.max(0.01, Math.hypot(ds, dx));
    return { x: dx / far, y: ds / far };
  }

  /** Direction to something that she can climb, if the mark is high above her. */
  private climbs(b: Body, mark: Mark): { x: number; y: number } | null {
    if (Math.hypot(mark.s - b.s, mark.x - b.x) > 1.6 || mark.y - b.y < 2) return null;
    for (const solid of this.round.land.near(b.s)) {
      if (solid.thin || !(solid.kind === 'trunk' || solid.rough) || solid.top < b.y + 1 || solid.bottom > b.y + 1) continue;
      const ds = solid.s - b.s;
      const dx = solid.x - b.x;
      if (solid.kind === 'trunk') {
        const far = Math.hypot(ds, dx);
        if (far < solid.halfS + 1.6) return { x: dx / far, y: ds / far };
        continue;
      }
      const outS = Math.abs(ds) - solid.halfS;
      const outX = Math.abs(dx) - solid.halfX;
      if (outS < 1.6 && outX < 1.6) return outS > outX ? { x: 0, y: Math.sign(ds) } : { x: Math.sign(dx), y: 0 };
    }
    return null;
  }

  /** Is she on a trunk, and the next mark farther up or down on it? */
  private upwards(): boolean {
    const { body } = this.round;
    const mark = this.route[this.next[this.round.way] as number];
    if (body.mode !== 'climb' || !body.on || !mark || this.idle > STUCK) return false;
    return Math.abs(mark.y - 0.7 - body.y) > 0.6 && Math.abs(mark.s - body.on.s) < body.on.halfS + 1.8 && Math.abs(mark.x - body.on.x) < body.on.halfX + 1.8;
  }

  /** Does the mark lie on the way of what carries her: a wheel, or a cabin that has set off? */
  private brought(mark: Mark): boolean {
    const { on, mode, s } = this.round.body;
    if (mode !== 'ground' || !on) return false;
    const { wheel, call } = on;
    if (wheel && !wheel.flat) return Math.abs(Math.hypot(mark.s - on.s, mark.y - 0.7 - on.top) - wheel.radius) < 0.9 && Math.abs(mark.x - on.x) < on.halfX;
    if (!call?.s || on.called < 0 || this.round.clock > on.called + call.time) return false;
    return mark.s > s - 1 && mark.s < on.s + call.s + on.halfS && Math.abs(mark.x - on.x - (call.x ?? 0) / 2) < on.halfX + Math.abs(call.x ?? 0) / 2;
  }

  private choose(): void {
    const { round } = this;
    // A jump that has begun is carried through, unless it leads nowhere.
    const busy = round.body.mode === 'air' || round.body.mode === 'glide';
    const now = this.rate({ ...this.plan, far: Math.max(1, this.plan.far - this.age) }, this.age);
    if (busy && now > 0 && this.age < this.plan.far) return;
    const mark = this.route[this.next[round.way] as number];
    // What she stands on brings her there: she only has to stay, unless something comes at her.
    if (mark && this.idle < STUCK * 3 && this.brought(mark) && this.rate(STAY, 0) > -2.8) {
      this.plan = STAY;
      this.age = 0;
      return;
    }
    let best = RUN_ON;
    // In front of a trunk running into it is enough.
    let most = mark && round.body.mode === 'ground' && this.idle < STUCK * 2 && this.climbs(round.body, mark) ? 9 : this.rate(RUN_ON, 0);
    // As long as running is enough nothing else is needed, and whoever climbs does not leap off without a reason.
    const climbs = round.body.mode === 'climb';
    if (most < (climbs ? 0.8 : 2.4) || this.idle > 0.5) {
      const { on } = round.body;
      const carried = round.body.mode === 'ground' && on && (on.wheel || on.move || on.call);
      for (const plan of this.upwards() ? WAITS : carried ? [...PLANS, STAY] : PLANS) {
        const value = this.rate(plan, 0) - (climbs ? 1.5 : 0);
        if (value > most + 0.4) {
          most = value;
          best = plan;
        }
      }
    }
    this.plan = best;
    this.age = 0;
  }

  /** How good is it to go on like this? About the number of marks that are reached, less for whatever hurts. */
  private rate(plan: Plan, age: number): number {
    const { round, route } = this;
    const { around } = round;
    const start = this.next[round.way] as number;
    const b: Body = { ...round.body };
    let k = start;
    let clock = round.clock;
    let cost = 0;
    let last = 0;
    const steps = Math.round(plan.far / STEP);
    for (let i = 0; i < steps; i++) {
      const t = age + i * STEP;
      const then = clock;
      clock += STEP * round.pace;
      move(b, this.carry(b, k, plan, t), around, clock, then, STEP);
      const now = reached(route, k, b, !this.explore);
      if (now > k) {
        k = now;
        last = i;
      }
      const hole = round.land.hole(b.s, b.x);
      if (hole && b.y < hole.y) return k - start - 60;
      if (i % 4 === 0 && round.open) cost += this.danger(b, clock);
      if (b.s > around.to - 0.6) break;
    }
    const mark = route[k];
    const left = mark ? Math.min(6, Math.hypot(mark.s - b.s, mark.x - b.x, mark.y - 0.7 - b.y)) : 0;
    // Hanging in the air at the end is a risk.
    const hanging = b.mode === 'air' && round.land.hole(b.s, b.x) ? 3 : 0;
    return k - start - left * 0.35 - last / 240 - cost - hanging;
  }

  private danger(b: Body, clock: number): number {
    const { round } = this;
    const { dangers, traps } = round.current;
    let cost = 0;
    for (const d of dangers) {
      if (Math.abs(d.s - b.s) > 6 + (d.run ? Math.abs(d.run.s ?? 0) : 0)) continue;
      const gap = gapTo(d, clock, round.land, b.s, b.x, b.y);
      if (gap < 0.45) cost += gap < 0.1 ? 9 : 2;
    }
    for (const trap of traps) if (!trap.sprung && Math.hypot(trap.s - b.s, trap.x - b.x) < 1.5 && Math.abs(trap.y - b.y) < 1.2) cost += 4;
    const { owl } = round;
    if (owl.phase === 'shadow' && owl.t > 0.9 && Math.hypot(owl.s - b.s, owl.x - b.x) < 2) cost += 0.6;
    return cost;
  }

  /** A cone for whoever has seen her, for a trap on her way, and for everything that hangs out of reach. */
  private throws(): boolean {
    const { target, current, body, cones } = this.round;
    if (!target || cones === 0 || this.round.toss > 0 || this.round.flying.length > 0) return false;
    const far = Math.hypot(target.s - body.s, target.x - body.x);
    if (target.what === 'foe') {
      const foe = current.foes.find((f) => f.id === target.id);
      return foe !== undefined && far < 22 && (foe.state === 'notice' || foe.state === 'chase' || foe.state === 'aim' || (foe.state !== 'throw' && far < 15));
    }
    if (target.what === 'trap') return cones > 1 && far < 9;
    return far < 22 && (target.what === 'switch' || this.explore || cones > 2);
  }

  // ------------------------------------------------------------------------------ tasks

  private answer(): WalkInput {
    const { round } = this;
    const c = round.challenge;
    if (!c) return STAND_STILL;
    if (c.lesson) round.lessonSeen();
    else if (c.reading) round.pageRead();
    const id = c.id * 100 + c.row;
    if (this.decided !== id) {
      this.decided = id;
      this.waited = 0;
      this.right = round.rng.next() < this.accuracy || c.solved;
    }
    if (c.phase !== 'think') return STAND_STILL;
    this.waited += STEP;
    if (this.waited < this.think) return STAND_STILL;
    if (c.task.mechanic === 'lock') {
      round.typed(this.right || c.solved ? c.task.answer : c.task.answer + 1);
      this.right = true;
      this.waited = 0;
      return STAND_STILL;
    }
    const wanted = c.options.findIndex((o) => !o.gone && o.good === (this.right || c.solved));
    const pick = wanted >= 0 ? wanted : c.options.findIndex((o) => !o.gone && o.good);
    if (pick >= 0) {
      round.strike(pick);
      this.right = true;
      this.waited = c.task.mechanic === 'hunt' ? this.think * 0.7 : 0;
    }
    return STAND_STILL;
  }
}

/**
 * The first mark that has not been reached yet. Whoever comes to a later one has left out those before it. `over`: in a glide nobody turns
 * round for a nut that is right below.
 */
function reached(route: readonly Mark[], from: number, { s, x, y, mode }: Body, over: boolean, real = false): number {
  let last = from;
  const end = Math.min(route.length, from + AHEAD) - 1;
  while (last < end && !(route[last] as Mark).goal) last++;
  for (let k = last; k >= from && k < route.length; k--) {
    const mark = route[k] as Mark;
    if (real && mark.what && !mark.what.alive) return k + 1;
    if (Math.abs(mark.s - s) > NEAR) continue;
    const high = y - mark.y + 0.7;
    if (mark.goal) {
      if ((!real || !mark.what) && Math.hypot(mark.s - s, mark.x - x, high) < TAKES) return k + 1;
      continue;
    }
    if (Math.abs(mark.x - x) < NEAR && Math.abs(high) < HIGH) return k + 1;
    if (over && mode === 'glide' && high > 0 && Math.abs(mark.x - x) < 5) return k + 1;
  }
  return from;
}

/** The nuts of a way in the order of the script. For an explorer also the side trails, and what they lead to. */
function routeOf({ items, hollows }: Way, explore: boolean): Mark[] {
  const wanted = items.filter((item) => (item.kind === 'nut' ? explore || !item.side : explore && item.kind !== 'cones' && !item.stuck));
  const all = [
    ...wanted.map((item): Mark & { id: number } => ({ id: item.id, s: item.s, x: item.x, y: item.y, goal: item.kind !== 'nut', ...(item.kind === 'nut' ? {} : { what: item }) })),
    ...(explore ? hollows : []).map((hollow): Mark & { id: number } => ({ id: hollow.id, s: hollow.s, x: hollow.x, y: hollow.y + 0.7, goal: true, what: hollow })),
  ];
  return all.sort((a, b) => a.id - b.id);
}

const MODES: readonly Mode[] = ['ground', 'air', 'glide', 'climb'];

/** Writes down the way of a careful runner from one place to another, for the race against him. */
export function trackOf(round: Round, to: number, every = 0.1): Track {
  const bot = new Bot(round, { think: 0.1 });
  const places: number[] = [];
  const step = Math.round(every / STEP);
  for (let i = 0; i < 60 * 240 && round.body.s < to + 4 && !round.finished; i++) {
    if (i % step === 0) places.push(round.body.s, round.body.x, round.body.y, MODES.indexOf(round.body.mode), round.body.face);
    bot.step();
    round.events.length = 0;
  }
  return { every, places: Float32Array.from(places) };
}

/** The way of the one she races against in this round, or null if there is no race. */
export function rivalOf(def: RoundDef, source: TaskSource): Track | null {
  const index = def.stretches.findIndex((stretch) => stretch.race);
  if (index < 0) return null;
  const before = new Round(def, source, 'rival');
  const { starts, length } = before.path;
  const round = new Round(def, source, 'rival', { from: { ...before.snapshot(), s: starts[index] as number } });
  return trackOf(round, starts[index + ((def.stretches[index] as { race: { stretches: number } }).race.stretches)] ?? length);
}
