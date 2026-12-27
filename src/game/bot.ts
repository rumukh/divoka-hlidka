import { AGILITY, type Flight, STEP } from './flight';
import { depthOf, gapTo, OBSTACLES } from './obstacles';
import { type Entity, type FlightInput, NO_INPUT, type Shot } from './types';

/**
 * Plays by itself: collects stars and mosquitoes, avoids obstacles, answers tasks. Tests use it to
 * prove that every level can be finished and that every obstacle leaves a way; the studio pages use it
 * to reach any place.
 *
 * In the air it thinks one second ahead. It asks the same functions as the flight itself where every
 * obstacle will be then, so whatever it can fly through can be flown through.
 */
export interface BotOptions {
  /** Share of tasks answered right at the first try. */
  accuracy?: number;
  /** Seconds of thinking before an answer. */
  think?: number;
  /** 0 = flies straight on and crashes, 1 = careful pilot. */
  care?: number;
  /** Looks for secret passages. */
  explore?: boolean;
  /** Goes for mosquitoes only, and dashes into the thick of them. */
  hungry?: boolean;
  /** Slow hands: seconds until a decision is made and carried out, and how far it misses. */
  react?: number;
  aim?: number;
}

/** About what a child of nine manages. Shows how hard a flight is, not whether it is possible. */
export const CHILD: BotOptions = { react: 0.32, aim: 0.7, think: 7, accuracy: 0.8 };

const HORIZON = 1.3;
const TICK = 0.065;
/** Steps of the flight between two plans. */
const EVERY = 4;
/** The bot wants a little more room than its body needs. */
const MARGIN = 0.4;

export class Bot {
  private readonly accuracy: number;
  private readonly think: number;
  private readonly care: number;
  private readonly explore: boolean;
  private readonly hungry: boolean;
  private readonly every: number;
  private readonly aim: number;
  private decided = -1;
  private plan = true;
  private waited = 0;
  private wait = 0;
  private goal = { x: 0, y: 0 };
  /** Decided, but not yet done. */
  private later = { x: 0, y: 0 };
  private near: Entity[] = [];

  constructor(
    private readonly flight: Flight,
    options: BotOptions = {},
  ) {
    this.accuracy = options.accuracy ?? 1;
    this.think = options.think ?? 1.2;
    this.care = options.care ?? 1;
    this.explore = options.explore ?? false;
    this.hungry = options.hungry ?? false;
    this.every = options.react ? Math.round(options.react / STEP) : EVERY;
    this.aim = options.aim ?? 0;
  }

  next(dt: number): FlightInput {
    const { flight } = this;
    if (flight.challenge) {
      this.wait = 0;
      return this.answer(dt);
    }
    if (this.wait-- <= 0) {
      this.wait = this.every;
      let goal = this.prize();
      if (this.care > 0) goal = this.safe(goal);
      if (this.aim > 0) goal = { x: goal.x + flight.rng.range(-this.aim, this.aim), y: goal.y + flight.rng.range(-this.aim, this.aim) * 0.7 };
      this.goal = this.every > EVERY ? this.later : goal;
      this.later = goal;
    }
    const echo = flight.time % 7 < dt;
    const turbo = flight.charge >= 1 && flight.time % 3 < dt;
    return { ...this.towards(this.goal, flight.x, flight.y), dash: this.care > 0 && this.dashes(), echo, turbo };
  }

  // ------------------------------------------------------------------------------ tasks

  private answer(dt: number): FlightInput {
    const { flight } = this;
    const c = flight.challenge;
    if (!c) return NO_INPUT;
    if (c.lesson) {
      flight.lessonSeen();
      return NO_INPUT;
    }
    if (c.reading) {
      flight.pageRead();
      return NO_INPUT;
    }
    const id = c.id * 100 + c.row;
    if (this.decided !== id) {
      this.decided = id;
      this.waited = 0;
      this.plan = flight.rng.next() < this.accuracy || c.solved;
    }
    if (c.phase !== 'think') return NO_INPUT;
    this.waited += dt;
    if (!c.revealed) return { ...NO_INPUT, echo: this.waited > 0.4 };
    if (this.waited < this.think) return NO_INPUT;
    if (c.task.mechanic === 'lock') {
      flight.typed(this.plan || c.solved ? c.task.answer : c.task.answer + 1);
      this.plan = true;
      this.waited = 0;
      return NO_INPUT;
    }
    const wanted = c.options.findIndex((o) => !o.gone && o.good === (this.plan || c.solved));
    const pick = wanted >= 0 ? wanted : c.options.findIndex((o) => !o.gone && o.good);
    if (pick >= 0) {
      flight.strike(pick);
      this.plan = true;
      this.waited = c.task.mechanic === 'hunt' ? this.think * 0.7 : 0;
    }
    return NO_INPUT;
  }

  // --------------------------------------------------------------------------- free flight

  private towards(goal: { x: number; y: number }, x: number, y: number): { x: number; y: number } {
    return { x: Math.max(-1, Math.min(1, (goal.x - x) * 0.55)), y: Math.max(-1, Math.min(1, (goal.y - y) * 0.6)) };
  }

  /** The nearest thing worth catching. An opening in a wall counts more than anything behind it. */
  private prize(): { x: number; y: number } {
    const { flight } = this;
    const { entities } = flight;
    let best = Infinity;
    let goal = { x: 0, y: 0 };
    this.near = [];
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      const ahead = e.s - flight.s;
      if (ahead > 75) break;
      if (!e.alive || ahead < -3) continue;
      if (OBSTACLES.has(e.kind) || (e.kind === 'door' && !this.explore && !e.hidden)) {
        this.near.push(e);
        if (e.kind !== 'wall' || ahead < 1 || ahead > 60) continue;
        for (const hole of e.holes) {
          const x = e.baseX + hole.x;
          const y = e.baseY + hole.y;
          const cost = ahead - 14 + Math.hypot(x - flight.x, y - flight.y) * 1.2;
          if (cost < best) {
            best = cost;
            goal = { x, y };
          }
        }
        continue;
      }
      if (ahead < 1 || ahead > 60 || e.hidden) continue;
      if (this.hungry && e.kind !== 'bug' && e.kind !== 'gem' && e.kind !== 'door') continue;
      if (e.kind === 'dust' || e.kind === 'ring' || e.kind === 'gem' || (e.kind === 'door' && this.explore) || (e.kind === 'bug' && !e.armored)) {
        const cost = ahead + Math.hypot(e.x - flight.x, e.y - flight.y) * 1.6 - (e.kind === 'gem' || e.kind === 'door' ? 25 : 0);
        if (cost < best) {
          best = cost;
          goal = { x: e.x, y: e.y };
        }
      }
    }
    return goal;
  }

  /** The goal itself, or the best place next to it if the way there is dangerous. */
  private safe(goal: { x: number; y: number }): { x: number; y: number } {
    const { flight } = this;
    if (this.near.length === 0 && flight.duel.shots.length === 0 && !flight.duel.foe) return goal;
    let best = goal;
    let least = this.risk(goal);
    if (least <= 0) return goal;
    const { width, height } = flight.path.frame(flight.s + 20);
    const w = width - 1;
    const h = height - 0.8;
    const tries: { x: number; y: number }[] = [{ x: flight.x, y: flight.y }];
    for (const e of this.near) if (e.kind === 'wall') for (const hole of e.holes) tries.push({ x: e.x + hole.x, y: e.y + hole.y });
    for (let i = -3; i <= 3; i++) for (let j = -2; j <= 2; j++) tries.push({ x: (i / 3) * w, y: (j / 2) * h });
    for (const place of tries) {
      const cost = this.risk(place) + Math.hypot(place.x - goal.x, place.y - goal.y) * 0.4 + Math.hypot(place.x - flight.x, place.y - flight.y) * 0.15;
      if (cost < least) {
        least = cost;
        best = place;
      }
    }
    return best;
  }

  /** How dangerous is it to fly to this place now? 0 = not at all. */
  private risk(goal: { x: number; y: number }): number {
    const { flight } = this;
    const { body, agility: skill } = flight.perks;
    const { shots, foe } = flight.duel;
    const { width, height } = flight.path.frame(flight.s + 15);
    const agility = AGILITY * skill * flight.pace;
    const k = 1 - Math.exp(-TICK * 10);
    let { x, y, vx, vy, s } = flight;
    let risk = 0;
    for (let t = TICK; t < HORIZON; t += TICK) {
      const push = this.towards(goal, x, y);
      vx += (push.x * agility - vx) * k;
      vy += (push.y * agility * 0.78 - vy) * k;
      x = Math.max(-width + 0.7, Math.min(width - 0.7, x + (vx + flight.wind.x) * TICK));
      y = Math.max(-height + 0.5, Math.min(height - 0.5, y + (vy + flight.wind.y) * TICK));
      const step = Math.max(10, flight.speed) * TICK;
      s += step;
      const now = flight.now + t * flight.pace;
      const weight = 100 * (1.5 - t / HORIZON);
      for (const e of this.near) {
        const at = e.s - (e.began >= 0 ? e.rush * flight.pace * t : 0);
        const deep = e.kind === 'door' ? 2 : depthOf(e);
        if (Math.abs(at - s) > deep + step * 0.5 + 0.2) continue;
        const gap = e.kind === 'door' ? Math.hypot(x - e.x, y - e.y) - 3.2 : gapTo(e, x, y, now, body);
        if (gap <= body + MARGIN) risk += weight * (gap <= body ? 1 : 0.45);
      }
      for (const shot of shots) {
        if (!shot.mine && willMeet(shot, t, s, x, y, step, body + 0.35)) risk += weight * 0.8;
      }
      if (foe && (foe.mode === 'charge' || foe.mode === 'aim')) {
        const ahead = foe.ahead - (foe.mode === 'charge' ? 46 * flight.pace * t : 0);
        if ((Math.abs(ahead) < 3 || foe.mode === 'aim') && Math.hypot(foe.x - x, foe.y - y) < 4) risk += weight * 0.6;
      }
    }
    return risk;
  }

  /** A dash is good for armoured mosquitoes and for walls that burst. */
  private dashes(): boolean {
    const { flight } = this;
    const { entities } = flight;
    for (let i = flight.first; i < entities.length; i++) {
      const e = entities[i] as Entity;
      const ahead = e.s - flight.s;
      if (ahead > 13) break;
      if (!e.alive || ahead < 0) continue;
      if (e.kind === 'bug' && e.armored && ahead < 12 && Math.hypot(e.x - flight.x, e.y - flight.y) < 3) return true;
      if (this.hungry && e.kind === 'bug' && !e.gold && ahead < 4 && Math.hypot(e.x - flight.x, e.y - flight.y) < 2.9) return true;
      if (e.kind === 'bug' && e.gold && ahead < 7 && Math.hypot(e.x - flight.x, e.y - flight.y) < 2) return true;
      if (e.kind === 'wall' && e.brittle && ahead < 5.5 && gapTo(e, flight.x, flight.y, flight.now, 0.5) <= 0.9) return true;
      if (this.explore && e.kind === 'door' && e.needs === 'dash' && ahead < 5) return true;
    }
    return false;
  }
}

function willMeet(shot: Shot, t: number, s: number, x: number, y: number, step: number, body: number): boolean {
  if (Math.abs(shot.s + shot.vs * t - s) > 1.3 + step) return false;
  return Math.hypot(shot.x + shot.vx * t - x, shot.y + shot.vy * t - y) < shot.radius + body;
}
