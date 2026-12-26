import type { Flight } from './flight';
import type { Attack, Foe, Section, Shot } from './types';

/**
 * The boss in front of the hero, and all drops in the air (his and those of ordinary shooters). While a
 * task is on, he waits behind his shield and nothing flies: action and thinking never meet.
 */

/** He keeps this far in front of the hero while he attacks, and while he only leads the way. */
const FIGHT = 34;
const LEAD = 58;
/** Speed at which drops come nearer. */
const CLOSING = 30;
const DROP = 0.7;
/** Seconds between the sign for a charge and the charge, and its speed. */
const SIGN = 0.85;
const RAM = 46;
/** Size of a charging boss. */
export const RAM_REACH = 2.7;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class Duel {
  foe: Foe | null = null;
  readonly shots: Shot[] = [];
  private readonly attacks: { s: number; attack: Attack }[] = [];
  private volley: { kind: 'aim' | 'spiral'; left: number; wait: number; every: number; turn: number } | null = null;
  private readonly goal = { x: 0, y: 0 };
  private count = 0;

  constructor(private readonly flight: Flight) {}

  /** The hero enters a section that starts at `start`. */
  enter(section: Section, start: number): void {
    const { flight } = this;
    const who = section.foe?.who;
    if (!who) {
      // Who was not beaten flies away; a beaten one is already gone.
      if (!section.challenges?.some((c) => c.boss)) this.leave();
      return;
    }
    if (this.foe?.who !== who || this.foe.mode === 'beaten') {
      const lives = flight.level.sections.reduce((n, s) => n + (s.challenges?.filter((c) => c.boss).length ?? 0), 0);
      this.foe = { who, ahead: LEAD + 40, x: 0, y: 14, hits: 0, lives, mode: 'wait', t: 0 };
      flight.events.push({ type: 'foe', who, phase: 'enter' });
    }
    for (const attack of section.foe?.attacks ?? []) this.attacks.push({ s: start + attack.at, attack });
    if (this.foe.mode === 'wait' && section.foe?.attacks?.length) this.turn('attack');
  }

  leave(): void {
    this.attacks.length = 0;
    this.volley = null;
    if (this.foe?.mode !== 'beaten') this.foe = null;
  }

  private turn(mode: Foe['mode']): void {
    if (!this.foe) return;
    this.foe.mode = mode;
    this.foe.t = 0;
  }

  /** A task of the fight begins or is over. */
  guard(on: boolean): void {
    this.shots.length = 0;
    this.volley = null;
    if (!this.foe || this.foe.mode === 'beaten') return;
    if (on) this.turn('guard');
    else if (this.foe.mode === 'guard') this.turn('attack');
  }

  /** The hero has solved a task of the fight. Returns true when the boss is beaten. */
  strike(final: boolean): void {
    const { foe, flight } = this;
    if (!foe) return;
    foe.hits++;
    const down = final || foe.hits >= foe.lives;
    this.turn(down ? 'beaten' : 'hurt');
    if (down) flight.foes++;
    flight.events.push({ type: 'foe', who: foe.who, phase: down ? 'down' : 'hit' });
  }

  update(dt: number): void {
    this.fly(dt);
    const { foe, flight } = this;
    if (!foe) return;
    foe.t += dt;
    const { width, height } = flight.path.frame(flight.s);
    const t = flight.now;
    let ahead = FIGHT;
    let x = Math.sin(t * 0.9) * width * 0.6;
    let y = 1.4 + Math.sin(t * 1.4) * height * 0.32;
    let quick = 3.2;
    switch (foe.mode) {
      case 'wait':
        ahead = LEAD;
        x = Math.sin(t * 0.8) * 8;
        y = 4 + Math.sin(t * 1.3) * 3;
        break;
      case 'attack':
        if (!flight.challenge) this.attack();
        break;
      case 'aim':
        // He draws back and marks the place he goes for.
        ahead = FIGHT + 6;
        x = this.goal.x;
        y = this.goal.y;
        quick = 6;
        if (foe.t > SIGN) this.turn('charge');
        break;
      case 'charge': {
        foe.ahead -= RAM * flight.pace * dt;
        foe.x += (this.goal.x - foe.x) * (1 - Math.exp(-dt * 8));
        foe.y += (this.goal.y - foe.y) * (1 - Math.exp(-dt * 8));
        if (Math.abs(foe.ahead) < 1.6 && Math.hypot(foe.x - flight.x, foe.y - flight.y) < RAM_REACH + flight.perks.body) this.meet();
        if (foe.ahead < -9) {
          // Past the camera; he comes back from above.
          foe.ahead = LEAD + 30;
          foe.y = 18;
          this.turn('attack');
        }
        return;
      }
      case 'guard': {
        const c = flight.challenge;
        ahead = (c?.distance ?? 15) + 20;
        x = -18 + Math.sin(t * 0.6) * 1.4;
        y = 3.4 + Math.sin(t * 1.1) * 0.7;
        quick = 2.6;
        break;
      }
      case 'hurt':
        ahead = FIGHT + 26 * Math.min(1, foe.t * 1.5);
        y = 9 - Math.sin(Math.min(1, foe.t) * Math.PI) * 5;
        if (foe.t > 1.7) this.turn('attack');
        break;
      case 'beaten':
        ahead = FIGHT + 12 + foe.t * 26;
        x = Math.sin(foe.t * 5) * (6 + foe.t * 7);
        y = 9 + foe.t * foe.t * 6;
        quick = 7;
        if (foe.t > 4.6) this.foe = null;
        break;
    }
    const k = 1 - Math.exp(-dt * quick);
    foe.ahead += (ahead - foe.ahead) * k;
    foe.x += (x - foe.x) * k;
    foe.y += (y - foe.y) * k;
  }

  /** The hero and the charging boss meet: a dash at the right moment throws him back. */
  private meet(): void {
    const { flight, foe } = this;
    if (!foe) return;
    if (flight.dash > 0.05 || flight.turbo > 0) {
      flight.parries++;
      flight.reward(120, 0.15);
      flight.events.push({ type: 'foe', who: foe.who, phase: 'parried' });
      foe.ahead = 6;
      this.turn('hurt');
    } else if (flight.open) {
      flight.crash(-1, foe.who, flight.x - foe.x, flight.y - foe.y);
      foe.ahead = -4;
    }
  }

  /** Lets the next attack begin when the hero has come so far. */
  private attack(): void {
    const { flight, foe } = this;
    if (!foe || this.volley) return;
    const next = this.attacks[0];
    if (!next || next.s > flight.s) return;
    this.attacks.shift();
    const { kind, count } = next.attack;
    const { width, height } = flight.path.frame(flight.s);
    flight.events.push({ type: 'foe', who: foe.who, phase: kind === 'charge' ? 'charge' : 'attack' });
    if (kind === 'charge') {
      this.goal.x = flight.x;
      this.goal.y = flight.y;
      this.turn('aim');
    } else if (kind === 'aim') this.volley = { kind, left: count ?? 3, wait: 0.25, every: 0.45, turn: 0 };
    else if (kind === 'spiral') this.volley = { kind, left: count ?? 14, wait: 0.25, every: 0.12, turn: flight.rng.range(0, 6) };
    else if (kind === 'fan') {
      const n = count ?? 5;
      for (let i = 0; i < n; i++) this.send(((i + 0.5) / n - 0.5) * 2 * width + flight.rng.range(-0.6, 0.6), flight.y);
    } else {
      // A curtain with one opening, never where the hero already is.
      const columns = Math.max(4, Math.round((width * 2) / 2.7));
      const rows = Math.max(2, Math.round((height * 2) / 3));
      const here = clamp(Math.floor(((flight.x + width) / (2 * width)) * columns), 0, columns - 1);
      const choices = Array.from({ length: columns - 1 }, (_, i) => i).filter((i) => Math.abs(i + 0.5 - here) >= 2 && Math.abs(i + 0.5 - here) <= 5);
      const free = choices.length > 0 ? flight.rng.pick(choices) : 0;
      for (let i = 0; i < columns; i++) {
        if (i === free || i === free + 1) continue;
        for (let j = 0; j < rows; j++) this.send(((i + 0.5) / columns - 0.5) * 2 * width, ((j + 0.5) / rows - 0.5) * 2 * height);
      }
    }
  }

  /** A drop from the boss that reaches the hero's distance at (x, y). */
  private send(x: number, y: number): void {
    const { foe, flight } = this;
    if (!foe) return;
    const time = foe.ahead / (CLOSING * flight.pace);
    this.add(flight.s + foe.ahead, foe.x, foe.y, flight.speed - CLOSING * flight.pace, (x - foe.x) / time, (y - foe.y) / time);
  }

  /** A drop from a shooter that stands at (s, x, y), aimed at the hero. */
  shoot(s: number, x: number, y: number): void {
    const { flight } = this;
    const own = 13 * flight.pace;
    const time = (s - flight.s) / (flight.speed + own);
    this.add(s, x, y, -own, (flight.x - x) / time, (flight.y - y) / time);
  }

  private add(s: number, x: number, y: number, vs: number, vx: number, vy: number): void {
    const id = ++this.count;
    this.shots.push({ id, s, x, y, vs, vx, vy, radius: DROP, mine: false, alive: true, age: 0 });
    this.flight.events.push({ type: 'shot', id });
  }

  private fly(dt: number): void {
    const { flight, volley, foe } = this;
    if (volley && foe) {
      volley.wait -= dt;
      if (volley.wait <= 0) {
        volley.wait += volley.every;
        volley.left--;
        if (volley.kind === 'aim') this.send(flight.x, flight.y);
        else {
          volley.turn += 0.62;
          const r = 1.5 + (volley.turn % 6.28) * 1.1;
          this.send(Math.cos(volley.turn) * r, Math.sin(volley.turn) * r * 0.7);
        }
        if (volley.left <= 0) this.volley = null;
      }
    }
    const { shots } = this;
    for (const shot of shots) {
      shot.age += dt;
      shot.s += shot.vs * dt;
      shot.x += shot.vx * dt;
      shot.y += shot.vy * dt;
      if (shot.mine) {
        const goal = foe && foe.mode !== 'beaten' ? { s: flight.s + foe.ahead, x: foe.x, y: foe.y } : null;
        if (goal) {
          shot.x += (goal.x - shot.x) * (1 - Math.exp(-dt * 6));
          shot.y += (goal.y - shot.y) * (1 - Math.exp(-dt * 6));
          if (shot.s >= goal.s - 2) {
            shot.alive = false;
            flight.reward(30, 0.05);
          }
        } else flight.hitByShot(shot);
      } else if (Math.abs(shot.s - flight.s) < 1.3 && Math.hypot(shot.x - flight.x, shot.y - flight.y) < shot.radius + flight.perks.body + (flight.dash > 0.05 ? 1 : 0)) {
        if (flight.dash > 0.05 || flight.turbo > 0) {
          flight.parries++;
          flight.reward(20, 0.04);
          const back = flight.perks.reflect && flight.dash > 0.05;
          flight.events.push({ type: 'parry', id: shot.id, back });
          if (back) Object.assign(shot, { mine: true, vs: flight.speed + 75, vx: 0, vy: 0, age: 0 });
          else shot.alive = false;
        } else if (flight.open) {
          shot.alive = false;
          flight.sting(shot.id, shot.x);
        }
      }
      if (shot.s < flight.s - 9 || shot.age > 6 || (shot.mine && shot.age > 1.6)) shot.alive = false;
    }
    for (let i = shots.length - 1; i >= 0; i--) if (!(shots[i] as Shot).alive) shots.splice(i, 1);
  }
}
