import { AIM, Sight } from '../game/aim';
import { answer, ask, type Desk, extras, hint, resultOf, right, TYPING, worth, wrong } from '../game/judge';
import type { Challenge, ChallengeSpec, Option, TaskSource } from '../game/types';
import { num } from '../learn/czech';
import type { Mechanic } from '../learn/types';
import type { Body } from './body';
import type { FolkId, RoundEvent, Stop, WalkInput } from './types';

/**
 * A stop: somebody waits for a letter, and she solves tasks to deliver it. She stands in front of the answers, chooses by going left
 * and right, and leaps to the one she has chosen. Everything else waits as long as she likes.
 */

/** How far in front of her the answers are. */
export const AHEAD: Readonly<Record<Mechanic, number>> = { pick: 8.6, gates: 11, tunnel: 10.5, chain: 5, hunt: 9, lock: 6.6 };
/** Between two answers beside each other. */
const APART: Readonly<Record<Mechanic, number>> = { pick: 4, gates: 7.6, tunnel: 8.6, chain: 3.7, hunt: 4.2, lock: 0 };
/** Seconds until the answers are there, for one leap, and after a right answer. */
const ENTER = 1;
const LEAP = 0.36;
const REST: Readonly<Record<Mechanic, number>> = { pick: 0.95, gates: 0.7, tunnel: 0.7, chain: 0.2, hunt: 0.32, lock: 0.8 };
/** Beyond a door she goes on so far. */
const THROUGH = 1.6;
/** Height of a parcel that serves as a stepping stone. */
export const PARCEL = 0.55;
/** So fast she goes along the answers. */
const STROLL = 8.5;

/** What a stop has to do with the round around it. */
export interface House {
  readonly body: Body;
  readonly events: RoundEvent[];
  readonly source: TaskSource;
  /** Height of the ground at a place. */
  ground(s: number): number;
  /** Books a task that is done, or a step of one. */
  solved(c: Challenge, points: number, last: boolean): void;
  missed(): void;
}

export class Counter {
  challenge: Challenge | null = null;
  /** Way position where she stands, and height of what she stands on. */
  s = 0;
  floor = 0;
  who: FolkId = 'razitko';
  /** Stops so far. */
  index = -1;
  readonly sight = new Sight();
  readonly desk: Desk = { page: undefined, closed: false };
  /** How far she is on her way to the answer, 0 to 1. */
  lunge = 0;
  tasks = 0;
  /** Tasks in a row that were right at the first or second hint, without a mistake. */
  streak = 0;
  private queue: ChallengeSpec[] = [];
  private how: string[] = [];
  private startX = 0;
  private startS = 0;

  constructor(private readonly house: House) {}

  get open(): boolean {
    return this.challenge !== null || this.queue.length > 0;
  }

  /** She has arrived. `how`: what somebody says about the task, as soon as there is a question to see. */
  arrive(stop: Stop, s: number, how: readonly string[]): void {
    this.who = stop.who;
    this.s = s;
    this.floor = this.house.ground(s);
    this.index++;
    this.queue = [...stop.tasks];
    this.how = [...how];
    this.house.events.push({ type: 'stop', who: stop.who, phase: 'arrive', index: this.index });
    this.begin();
  }

  private begin(): void {
    const spec = this.queue.shift();
    if (!spec) return;
    const { body, source, events } = this.house;
    const c = ask(source, spec, this.desk, ++this.tasks, 2);
    c.revealed = true;
    c.distance = AHEAD[c.task.mechanic];
    this.challenge = c;
    this.startX = body.x;
    this.startS = body.s;
    this.lunge = 0;
    this.sight.at(0, 0);
    this.layout(c);
    if (!c.lesson && !c.reading) this.explain();
    events.push({ type: 'challenge', phase: 'start' });
  }

  private explain(): void {
    for (const line of this.how.splice(0)) this.house.events.push({ type: 'say', line });
  }

  private layout(c: Challenge): void {
    const { task } = c;
    const places = (n: number, apart = APART[task.mechanic]): number[] => Array.from({ length: n }, (_, i) => (i - (n - 1) / 2) * apart);
    switch (task.mechanic) {
      case 'pick':
      case 'gates': {
        const n = task.options.length;
        const xs = places(n, task.mechanic === 'pick' && n > 3 ? 3.5 : undefined);
        c.options = task.options.map((o, i) => answer(o.label, i === task.correct, xs[i] as number, task.mechanic === 'gates' ? 2.9 : 2.3, extras(o)));
        break;
      }
      case 'tunnel': {
        const [a, b] = places(2) as [number, number];
        c.options = [answer('ANO', task.truth, a, 2), answer('NE', !task.truth, b, 2)];
        break;
      }
      case 'chain': {
        const row = task.rows[c.row] as (typeof task.rows)[number];
        const xs = places(row.options.length);
        c.options = row.options.map((value, i) => answer(num(value), i === row.correct, xs[i] as number, PARCEL));
        break;
      }
      case 'hunt': {
        const columns = task.items.length > 6 ? 3 : 2;
        const rows = Math.ceil(task.items.length / columns);
        const xs = places(columns);
        c.options = task.items.map((item, i) => {
          const level = Math.floor(i / columns);
          const column = i % columns;
          return answer(item.label, item.good, (xs[column] as number) + (level % 2 ? 0.55 : -0.45), 1.9 + (rows - 1 - level) * 2.35 + (column === 1 ? 0.35 : 0), extras(item));
        });
        break;
      }
      case 'lock':
        c.options = [];
        break;
    }
  }

  // --------------------------------------------------------------------------------- step

  update(input: WalkInput, dt: number): void {
    const c = this.challenge;
    if (!c) {
      this.begin();
      return;
    }
    const { body } = this.house;
    c.t += dt;
    body.vs = body.vx = body.vy = 0;
    body.mode = 'ground';
    body.on = null;
    body.face = 0;
    switch (c.phase) {
      case 'enter': {
        // She walks to her place by herself.
        const k = Math.min(1, c.t / (c.row > 0 ? 0.25 : 0.7));
        const soft = k * k * (3 - 2 * k);
        body.s = this.startS + (this.s - this.startS) * soft;
        body.x = this.startX * (1 - soft);
        body.y = this.floor;
        if (k < 1) body.vs = Math.hypot(this.s - this.startS, this.startX) / 0.7;
        if (c.t > (c.row > 0 ? 0.3 : ENTER) && !c.lesson && !c.reading) this.phase(c, 'think');
        break;
      }
      case 'think':
        c.thinkMs += dt * 1000;
        this.stroll(c, input, dt);
        if (this.sight.choose(c, body.x) && c.target >= 0) this.house.events.push({ type: 'target', index: c.target });
        if (input.jump && c.target >= 0 && c.t > 0.12) this.strike(c.target);
        break;
      case 'strike': {
        const t = Math.min(1, c.t / LEAP);
        this.fly(c, t * (2 - t));
        if (t >= 1) this.hit(c);
        break;
      }
      case 'wrong': {
        const t = Math.min(1, c.t / 0.5);
        if (c.lastWrong >= 0) this.fly(c, (1 - t) ** 2);
        if (c.t > 1) this.phase(c, 'think');
        break;
      }
      case 'right':
        this.linger(c);
        break;
      case 'done':
        break;
    }
    if (c.task.mechanic === 'hunt' && this.sight.pointed < 0) this.sight.browse(c, input.x, input.y, dt);
  }

  private phase(c: Challenge, phase: Challenge['phase']): void {
    c.phase = phase;
    c.t = 0;
  }

  /** Left and right along the answers. In front of a swarm she follows the letter she looks at. */
  private stroll(c: Challenge, input: WalkInput, dt: number): void {
    const { body } = this.house;
    const widest = Math.max(0, ...c.options.map((o) => Math.abs(o.x))) * AIM + 0.35;
    const before = body.x;
    if (c.task.mechanic === 'hunt') body.x += (this.sight.x * AIM - body.x) * (1 - Math.exp(-dt * 7));
    else if (c.task.mechanic !== 'lock') body.x += Math.max(-1, Math.min(1, input.x)) * STROLL * dt;
    body.x = Math.min(widest, Math.max(-widest, body.x));
    body.vx = (body.x - before) / dt;
    body.s = this.s;
    body.y = this.floor;
  }

  /** Where she is on her way to the answer she has struck, `k` 0 to 1. */
  private fly(c: Challenge, k: number): void {
    const { body } = this.house;
    const index = c.phase === 'wrong' ? c.lastWrong : c.target;
    const o = c.options[index] as Option;
    const { mechanic } = c.task;
    const high = mechanic === 'pick' ? 0.9 : mechanic === 'hunt' ? o.y - 0.8 : mechanic === 'chain' ? this.ground(c.distance) + PARCEL - this.floor : 0;
    this.lunge = k;
    body.mode = k > 0.01 && mechanic !== 'gates' && mechanic !== 'tunnel' ? 'air' : 'ground';
    body.s = this.s + c.distance * k;
    body.x = this.startX + (o.x - this.startX) * k;
    body.y = this.floor + high * k + (body.mode === 'air' ? Math.sin(k * Math.PI) * 1.1 : 0);
    body.face = Math.atan2(o.x - this.startX, c.distance);
    body.vs = (c.phase === 'strike' ? c.distance : -c.distance) / LEAP;
  }

  private ground(ahead: number): number {
    return this.house.ground(this.s + ahead);
  }

  /** What she does with a right answer: back from the box, through the door, on to the next parcel. */
  private linger(c: Challenge): void {
    const { body } = this.house;
    const { mechanic } = c.task;
    const t = Math.min(1, c.t / REST[mechanic]);
    if (mechanic === 'pick') this.fly(c, t < 0.35 ? 1 : 1 - ((t - 0.35) / 0.65) ** 2);
    else if (mechanic === 'hunt') this.fly(c, 1 - t * t);
    else if (mechanic === 'gates' || mechanic === 'tunnel') {
      body.s = this.s - THROUGH * (1 - t);
      body.x = this.startX * (1 - t * 0.6);
      body.y = this.floor;
      body.vs = THROUGH / REST[mechanic];
    } else if (mechanic === 'chain') {
      body.s = this.s;
      body.y = this.floor;
    }
    if (t >= 1) this.next(c);
  }

  private next(c: Challenge): void {
    const { task } = c;
    const { body, events } = this.house;
    this.lunge = 0;
    this.startX = body.x;
    this.startS = body.s;
    if (task.mechanic === 'chain' && c.row < task.rows.length - 1) {
      c.row++;
      c.target = -1;
      this.layout(c);
      // She stays on the parcel, wherever it is; the next row lies around the middle again.
      this.phase(c, 'enter');
      events.push({ type: 'challenge', phase: 'row' });
      return;
    }
    if (task.mechanic === 'hunt' && c.options.some((o) => o.good && !o.gone)) {
      c.target = -1;
      this.phase(c, 'think');
      return;
    }
    this.phase(c, 'done');
    this.challenge = null;
    this.floor = this.house.ground(this.s);
    body.y = this.floor;
    events.push({ type: 'challenge', phase: 'end' });
    if (this.queue.length === 0) events.push({ type: 'stop', who: this.who, phase: 'leave', index: this.index });
  }

  // ------------------------------------------------------------------------------- answers

  /** Leaps to answer `index` (jump, a number key, or a tap on a box). */
  strike(index: number): void {
    const c = this.challenge;
    const o = c?.options[index];
    if (!c || c.phase !== 'think' || !o || o.gone) return;
    c.target = index;
    this.sight.at(o.x, o.y);
    this.startX = this.house.body.x;
    this.phase(c, 'strike');
    this.house.events.push({ type: 'strike', index });
  }

  typed(value: number): void {
    const c = this.challenge;
    if (!c || c.lesson || c.task.mechanic !== 'lock' || !TYPING.has(c.phase)) return;
    if (value === c.task.answer) this.success(c, -1);
    else this.failure(c, -1, String(value));
  }

  hint(): boolean {
    const c = this.challenge;
    if (!hint(c)) return false;
    this.house.events.push({ type: 'hint', index: (c as Challenge).hints - 1 });
    return true;
  }

  lessonSeen(): void {
    const c = this.challenge;
    if (!c?.lesson) return;
    this.house.source.markTaught(c.lesson);
    c.lesson = undefined;
    c.t = 0;
    this.startS = this.house.body.s;
    this.startX = this.house.body.x;
    if (!c.reading) this.explain();
  }

  pageRead(): void {
    const c = this.challenge;
    if (!c?.reading) return;
    c.reading = undefined;
    c.t = 0;
    this.explain();
  }

  private hit(c: Challenge): void {
    if ((c.options[c.target] as Option).good) this.success(c, c.target);
    else this.failure(c, c.target);
  }

  private success(c: Challenge, index: number): void {
    const { house } = this;
    const { mechanic } = c.task;
    const last = right(c, index);
    if (mechanic === 'gates' || mechanic === 'tunnel') this.s += c.distance + THROUGH;
    else if (mechanic === 'chain') this.s += c.distance;
    if (mechanic === 'gates' || mechanic === 'tunnel' || mechanic === 'chain') {
      this.startX = house.body.x;
      this.floor = house.ground(this.s) + (mechanic === 'chain' ? PARCEL : 0);
      this.lunge = 0;
    }
    if (last) this.streak = c.wrong === 0 && !c.solved ? this.streak + 1 : 0;
    const points = last ? worth(c) : 20;
    house.solved(c, points, last);
    house.events.push({ type: 'answer', correct: true, index, last, points, streak: this.streak });
    if (last) for (const event of house.source.report(resultOf(c))) house.events.push({ type: 'learn', event });
    this.phase(c, 'right');
  }

  private failure(c: Challenge, index: number, given?: string): void {
    const next = wrong(c, index, given);
    this.streak = 0;
    this.house.missed();
    this.house.events.push({ type: 'answer', correct: false, index, last: false, points: 0, streak: 0 });
    if (next === 'solution') this.house.events.push({ type: 'solution' });
    else if (next === 'hint') this.house.events.push({ type: 'hint', index: c.hints - 1 });
    this.phase(c, 'wrong');
  }
}
