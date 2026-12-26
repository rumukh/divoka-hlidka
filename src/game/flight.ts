import { FlightPath } from '../core/path';
import { Random } from '../core/rng';
import type { Task, TaskResult } from '../learn/types';
import type {
  Challenge,
  ChallengeSpec,
  Entity,
  FlightEvent,
  FlightInput,
  FlightResult,
  LevelDef,
  Option,
  Section,
  Spawn,
  TaskSource,
} from './types';

/**
 * One flight through a level: steering, catching, crashing, echo, turbo and the challenges. Pure
 * logic in path space with a fixed step; the view only reads it. The same seed, tasks and inputs
 * always give the same flight, which is what the bot tests rely on.
 */

export const STEP = 1 / 60;
export const CRUISE = 23;
const AGILITY = 17;
const DASH_TIME = 0.42;
const TURBO_TIME = 4.2;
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
/** Pendulums hang from this height above the path and swing this far to each side (radians). */
export const PENDULUM = { pivot: 14, swing: 0.3, pace: 1.5 };
/** Obstacles that grow thinner towards their free end, like their models: share of the radius there, and over which length. */
const TAPER: Readonly<Record<string, readonly [number, number]>> = {
  stalactite: [0.35, 4],
  stalagmite: [0.35, 4],
  crystal: [0.4, 4],
  stone: [0.35, 1.6],
  chimney: [0.5, 1.6],
};

/** Distance from the axis of an obstacle (or from the centre of a ball) at which it is hit, at height `y`. */
export function girth(e: Entity, y: number): number {
  // Floating rocks are pointed at the bottom.
  if (e.kind === 'ball') return e.look === 'islet' ? e.radius * (1 - 0.45 * clamp((e.y - y) / e.radius, 0, 1)) : e.radius;
  const taper = e.kind === 'beam' ? undefined : TAPER[e.look];
  if (!taper) return e.radius;
  const end = e.low > -50 ? y - e.low : e.high < 50 ? e.high - y : Infinity;
  return e.radius * Math.min(1, taper[0] + ((1 - taper[0]) * Math.max(0, end)) / taper[1]);
}

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class Flight {
  readonly path: FlightPath;
  readonly entities: Entity[] = [];
  readonly events: FlightEvent[] = [];
  readonly rng: Random;

  time = 0;
  s = 0;
  speed = CRUISE * 0.6;
  x = 0;
  y = 0;
  vx = 0;
  vy = 0;
  /** Steering actually applied (smoothed), for the pose. */
  steerX = 0;
  steerY = 0;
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
  joy = 0;
  /** Offset of a strike from the ordinary position: forward, and the place aimed at. */
  lunge = 0;
  challenge: Challenge | null = null;

  points = 0;
  dust = 0;
  bugs = 0;
  bugsTotal = 0;
  gems = 0;
  combo = 0;
  private comboLeft = 0;
  bestCombo = 0;
  crashes = 0;
  answers = 0;
  firstTry = 0;
  /** Answers that were right at once after a hint. */
  private helped = 0;
  streak = 0;
  finished = false;
  private dustRun = 0;
  private dustPause = 0;
  private charged = false;

  private section = -1;
  private readonly pendingLines: { s: number; line: string }[] = [];
  private readonly pendingCues: { s: number; cue: string }[] = [];
  private queue: { spec: ChallengeSpec; start: number; limit: number }[] = [];
  private challengeCount = 0;
  private strikeFrom = { x: 0, y: 0 };
  private first = 0;

  constructor(
    readonly level: LevelDef,
    private readonly source: TaskSource,
    seed: string,
  ) {
    this.rng = new Random(seed);
    this.path = new FlightPath(level.sections, level.start);
    level.sections.forEach((section, i) => this.populate(section, this.path.starts[i] as number));
    this.entities.sort((a, b) => a.s - b.s);
    this.bugsTotal = this.entities.filter((e) => e.kind === 'bug').length;
  }

  // ------------------------------------------------------------------------------- set-up

  private add(kind: Entity['kind'], s: number, x: number, y: number, radius: number, more: Partial<Entity> = {}): void {
    this.entities.push({
      id: this.entities.length,
      kind,
      s,
      x,
      y,
      radius,
      alive: true,
      baseX: x,
      baseY: y,
      phase: this.rng.range(0, Math.PI * 2),
      swing: 0,
      armored: false,
      stunned: 0,
      hidden: false,
      low: 0,
      high: 0,
      look: '',
      fallen: 0,
      pulled: false,
      ...more,
    });
  }

  private populate(section: Section, start: number): void {
    for (const line of section.lines ?? []) this.pendingLines.push({ s: start + line.at, line: line.line });
    for (const cue of section.cues ?? []) this.pendingCues.push({ s: start + cue.at, cue: cue.cue });
    for (const spawn of section.spawn ?? []) this.place(spawn, start);
  }

  private place(spawn: Spawn, start: number): void {
    const s = start + spawn.at;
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
          this.add('dust', ps, px, py, 1.5);
        }
        break;
      }
      case 'bugs': {
        const { count, x = 0, y = 0, size = 3, armored = false } = spawn;
        for (let i = 0; i < count; i++) {
          let bx = x;
          let by = y;
          let bs = s;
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
          } else {
            bs += this.rng.range(0, count * 1.6);
            bx += this.rng.range(-size, size);
            by += this.rng.range(-size, size) * 0.55;
          }
          this.add('bug', bs, bx, by, armored ? 1.5 : 1.6, { armored, swing: this.rng.range(0.25, 0.8) });
        }
        break;
      }
      case 'ring':
        this.add('ring', s, spawn.x ?? 0, spawn.y ?? 0, 3.3);
        break;
      case 'gem':
        this.add('gem', s, spawn.x, spawn.y, 1.9, { hidden: spawn.hidden ?? false });
        break;
      case 'post':
        this.add('post', s, spawn.x, 0, spawn.radius, { low: spawn.bottom ?? -60, high: spawn.top ?? 60, look: spawn.look });
        break;
      case 'beam':
        this.add('beam', s, 0, spawn.y, spawn.radius, { low: spawn.left ?? -60, high: spawn.right ?? 60, look: spawn.look });
        break;
      case 'ball':
        this.add('ball', s, spawn.x, spawn.y, spawn.radius, { look: spawn.look });
        break;
      case 'fall':
        this.add('fall', s, spawn.x, 0, spawn.radius, { low: -60, high: spawn.top, look: spawn.look });
        break;
    }
  }

  // ---------------------------------------------------------------------------------- step

  step(input: FlightInput): void {
    if (this.finished) return;
    const dt = STEP;
    this.time += dt;
    this.timers(dt);
    this.enterSection();
    if (this.challenge) this.think(input, dt);
    else if (this.queue.length > 0 && this.s >= (this.queue[0] as { start: number }).start) this.begin();
    this.act(input);
    this.move(input, dt);
    this.meet(dt);
    if (this.s >= this.path.length - 30) {
      this.finished = true;
      this.events.push({ type: 'finish' });
    }
  }

  private timers(dt: number): void {
    this.dashWait = Math.max(0, this.dashWait - dt);
    this.echoWait = Math.max(0, this.echoWait - dt);
    this.dash = Math.max(0, this.dash - dt / DASH_TIME);
    this.boost = Math.max(0, this.boost - dt);
    this.hurt = Math.max(0, this.hurt - dt / 0.9);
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
      if (this.echoAge > ECHO_TIME) this.echoAge = -1;
    }
  }

  private enterSection(): void {
    const index = this.path.section(this.s);
    while (this.section < index) {
      this.section++;
      const section = this.level.sections[this.section] as Section;
      const start = this.path.starts[this.section] as number;
      this.events.push({ type: 'section', index: this.section, zone: section.zone });
      for (const line of typeof section.say === 'string' ? [section.say] : (section.say ?? [])) this.events.push({ type: 'say', line });
      if (section.tip) this.events.push({ type: 'tip', tip: section.tip });
      const list = section.challenges ?? [];
      const slice = section.length / Math.max(1, list.length);
      list.forEach((spec, i) => this.queue.push({ spec, start: start + i * slice, limit: start + (i + 1) * slice - 24 }));
    }
    while (this.pendingLines[0] && this.pendingLines[0].s <= this.s) this.events.push({ type: 'say', line: (this.pendingLines.shift() as { line: string }).line });
    while (this.pendingCues[0] && this.pendingCues[0].s <= this.s) this.events.push({ type: 'cue', cue: (this.pendingCues.shift() as { cue: string }).cue });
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
      this.turbo = TURBO_TIME;
      this.charge = 0;
      this.charged = false;
      this.events.push({ type: 'turbo', on: true });
    }
    if (input.dash && this.dashWait <= 0 && this.hurt < 0.6) {
      if (this.challenge) {
        if (this.challenge.phase === 'think' && this.challenge.target >= 0) this.strike(this.challenge.target);
      } else {
        this.dash = 1;
        this.dashWait = 0.62;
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
    const section = this.level.sections[Math.max(0, this.section)] as Section;
    let goal = CRUISE * (section.speed ?? 1);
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
    const before = this.s;
    this.s += (this.speed + 30 * this.dash * this.dash) * dt;
    void before;

    const frame = this.path.frame(this.s);
    // In front of a number lock there is nothing to aim at; he stays above the keys.
    const control = this.hurt > 0.55 || c?.phase === 'strike' || c?.task.mechanic === 'lock' ? 0.25 : 1;
    const ix = clamp(input.x, -1, 1) * control;
    const iy = clamp(input.y, -1, 1) * control;
    this.steerX += (ix - this.steerX) * (1 - Math.exp(-dt * 12));
    this.steerY += (iy - this.steerY) * (1 - Math.exp(-dt * 12));
    const agility = AGILITY * (this.turbo > 0 ? 1.15 : 1) * (c ? 0.85 : 1);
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
    this.x += this.vx * dt;
    this.y += this.vy * dt;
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
    const list = this.entities;
    // Everything far behind has been dealt with.
    while (this.first < list.length && (list[this.first] as Entity).s < this.s - 25) this.first++;
    const fast = this.dash > 0.05 || this.turbo > 0;
    for (let i = this.first; i < list.length; i++) {
      const e = list[i] as Entity;
      const ahead = e.s - this.s;
      if (ahead > 130) break;
      if (!e.alive) continue;
      switch (e.kind) {
        case 'dust': {
          const reach = this.turbo > 0 ? 7 : 3.3;
          const d = Math.hypot(e.x - this.x, e.y - this.y);
          if (!e.pulled && ahead < 9 && ahead > -2 && d < reach) e.pulled = true;
          if (e.pulled) {
            const k = 1 - Math.exp(-dt * 13);
            e.x += (this.x - e.x) * k;
            e.y += (this.y - e.y) * k;
            e.s += (this.s + 0.6 - e.s) * k * 0.6;
          }
          if (Math.abs(ahead) < 1.7 && Math.hypot(e.x - this.x, e.y - this.y) < e.radius) this.takeDust(e);
          break;
        }
        case 'bug': {
          e.stunned = Math.max(0, e.stunned - dt);
          if (e.stunned <= 0) {
            e.x = e.baseX + Math.sin(this.time * 1.7 + e.phase) * e.swing * 1.6;
            e.y = e.baseY + Math.sin(this.time * 2.3 + e.phase * 1.7) * e.swing;
          }
          if (this.turbo > 0 && ahead < 14 && ahead > -1 && Math.hypot(e.x - this.x, e.y - this.y) < 6) {
            e.baseX += (this.x - e.baseX) * dt * 6;
            e.baseY += (this.y - e.baseY) * dt * 6;
          }
          const reach = e.radius + (fast ? 1.1 : 0.25);
          if (Math.abs(ahead) < 1.5 + (fast ? 1 : 0) && Math.hypot(e.x - this.x, e.y - this.y) < reach) {
            if (e.armored && !fast && e.stunned <= 0) {
              if (this.hurt <= 0) this.sting(e);
            } else this.takeBug(e);
          }
          break;
        }
        case 'ring':
          if (ahead <= 0 && ahead > -3) {
            e.alive = false;
            if (Math.hypot(e.x - this.x, e.y - this.y) < e.radius + 0.5) {
              this.boost = 1.5;
              this.points += 25;
              this.addCharge(0.08);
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
        case 'fall':
          if (e.fallen === 0 && ahead < 62) {
            e.fallen = 0.001;
            this.events.push({ type: 'fall', id: e.id, landed: false });
          } else if (e.fallen > 0 && e.fallen < 1) {
            e.fallen = Math.min(1, e.fallen + dt / 1.05);
            if (e.fallen === 1) this.events.push({ type: 'fall', id: e.id, landed: true });
          }
          this.obstacle(e, ahead, e.fallen >= 1);
          break;
        default:
          if (e.look === 'pendulum') e.x = e.baseX + (PENDULUM.pivot - this.y) * Math.tan(this.swingOf(e));
          this.obstacle(e, ahead, true);
      }
    }
  }

  /** Angle of a pendulum now, positive to the right. */
  swingOf(e: Entity): number {
    return Math.sin(this.time * PENDULUM.pace + e.phase) * PENDULUM.swing;
  }

  private obstacle(e: Entity, ahead: number, solid: boolean): void {
    if (!solid || this.hurt > 0 || this.challenge) return;
    if (Math.abs(ahead) > e.radius + 0.6) return;
    const body = 0.5;
    let dx = 0;
    let dy = 0;
    if (e.kind === 'beam') {
      if (this.x < e.low - body || this.x > e.high + body) return;
      dy = this.y - e.y;
    } else if (e.kind === 'ball') {
      dx = this.x - e.x;
      dy = this.y - e.y;
    } else {
      if (this.y < e.low - body || this.y > e.high + body) return;
      dx = this.x - e.x;
      // Near the top of a post, slide over it.
      if (e.high < 50 && this.y > e.high - 0.4) dy = 0.5;
    }
    const d = Math.hypot(dx, dy);
    if (d > girth(e, this.y) + body) return;
    if (this.turbo > 0) {
      // A comet bursts through crystal and is gently led around everything else.
      if (e.look === 'crystal') {
        e.alive = false;
        this.points += 20;
        this.events.push({ type: 'smash', id: e.id, look: e.look });
      } else this.x += Math.sign(dx || 1) * 0.35;
      return;
    }
    this.hurt = 1;
    this.crashes++;
    this.combo = 0;
    this.speed *= 0.4;
    const push = 11 / (d || 1);
    if (e.kind === 'beam') this.vy = (Math.sign(dy) || 1) * 10;
    else {
      this.vx = (dx || 0.3) * push;
      this.vy = dy * push;
    }
    this.dust = Math.max(0, this.dust - 5);
    this.events.push({ type: 'crash', id: e.id, look: e.look });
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

  private takeBug(e: Entity): void {
    e.alive = false;
    this.bugs++;
    const before = this.multiplier;
    this.combo++;
    this.comboLeft = COMBO_TIME;
    this.bestCombo = Math.max(this.bestCombo, this.combo);
    const points = (e.armored ? 20 : 10) * this.multiplier;
    this.points += points;
    this.addCharge(e.armored ? 0.06 : 0.035);
    this.events.push({ type: 'catch', id: e.id, armored: e.armored, combo: this.combo, points });
    if (this.multiplier > before) this.events.push({ type: 'combo', level: this.multiplier });
  }

  private sting(e: Entity): void {
    this.hurt = 0.7;
    this.combo = 0;
    this.speed *= 0.65;
    this.dust = Math.max(0, this.dust - 3);
    e.stunned = 2.5;
    this.vx = Math.sign(this.x - e.x || 1) * 8;
    this.events.push({ type: 'sting', id: e.id });
  }

  private addCharge(amount: number): void {
    if (this.turbo > 0) return;
    this.charge = Math.min(1, this.charge + amount);
    if (this.charge >= 1 && !this.charged) {
      this.charged = true;
      this.events.push({ type: 'charged' });
    }
  }

  /** The sonar wave passes everything between two radii. */
  private sweep(from: number, to: number): void {
    let stunned = 0;
    for (let i = this.first; i < this.entities.length; i++) {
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
      if (e.kind === 'bug' && d < 75) {
        e.stunned = e.armored ? 4 : 1.6;
        stunned++;
      }
    }
    if (stunned > 0) this.events.push({ type: 'stun', count: stunned });
  }

  // ----------------------------------------------------------------------------- challenges

  private begin(): void {
    const { spec, limit } = this.queue.shift() as { spec: ChallengeSpec; limit: number };
    const still = spec.mechanic !== 'pick' && spec.mechanic !== 'hunt';
    const stop = still ? Math.min(Math.max(limit, this.s + 20), this.s + 40) : Math.max(limit, this.s + 20);
    const anchor = still ? stop + (spec.mechanic === 'lock' ? 23 : spec.mechanic === 'chain' ? 14 : 18) : -1;
    const task = this.source.next({
      skills: spec.skills,
      mechanic: spec.mechanic,
      ...(spec.review === undefined ? {} : { review: spec.review }),
      ...(spec.maxTier === undefined ? {} : { maxTier: spec.maxTier }),
    });
    const lesson = this.source.lessonDue(task);
    const challenge: Challenge = {
      id: ++this.challengeCount,
      spec,
      task,
      lesson,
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
    this.events.push({ type: 'challenge', phase: 'start' });
  }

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
            ...(o.why ? { why: o.why } : {}),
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
          return make(item.label, item.good, (xs[col] as number) + (row % 2 ? 0.9 : -0.7), 1.1 + ((rows - 1) / 2 - row) * tall + (col === 1 ? 0.5 : 0));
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
        if (c.t > (c.task.mechanic === 'chain' && c.row > 0 ? 0.12 : 0.9) && !c.lesson) this.phase(c, 'think');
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
    const { task } = c;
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
      points = c.solved ? 60 : c.wrong > 0 ? 130 : c.hints > 0 ? 200 : 300 + quick;
      if (c.wrong === 0 && !c.solved) this.streak++;
      else this.streak = 0;
      this.answers++;
      if (c.wrong === 0 && c.hints === 0) this.firstTry++;
      else if (c.wrong === 0) this.helped++;
      this.points += points;
      this.dust += c.wrong === 0 ? 10 : 5;
      this.addCharge(0.3);
      this.combo += 1;
      this.comboLeft = COMBO_TIME + 1;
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
      };
      for (const event of this.source.report(result)) this.events.push({ type: 'learn', event });
    }
    this.phase(c, 'right');
  }

  private failure(c: Challenge, index: number, given = c.options[index]?.label ?? ''): void {
    c.wrong++;
    c.lastWrong = index;
    c.halfway = isHalfway(c.task, given);
    if (index >= 0) (c.options[index] as Option).gone = true;
    this.streak = 0;
    this.hurt = 0.5;
    this.dash = 0;
    this.events.push({ type: 'answer', correct: false, index, last: false, points: 0, streak: 0 });
    const left = c.options.filter((o) => !o.gone).length;
    const enough = c.task.mechanic === 'hunt' ? c.wrong >= 3 : c.task.mechanic === 'chain' ? left <= 1 : c.wrong >= 2 || (c.options.length > 0 && left <= 1);
    if (enough && !c.solved) {
      if (c.task.mechanic !== 'chain') {
        c.solved = true;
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
    this.boost = 1.1;
    this.events.push({ type: 'challenge', phase: 'end' });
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
      seconds: this.time,
    };
  }
}
