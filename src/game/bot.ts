import type { Flight } from './flight';
import { type FlightInput, NO_INPUT } from './types';

/**
 * Plays by itself: collects stars and mosquitoes, avoids obstacles, answers tasks. Tests use it to
 * prove that every level can be finished; the studio pages use it to reach any place.
 */
export interface BotOptions {
  /** Share of tasks answered right at the first try. */
  accuracy?: number;
  /** Seconds of thinking before an answer. */
  think?: number;
  /** 0 = flies straight on and crashes, 1 = careful pilot. */
  care?: number;
}

export class Bot {
  private readonly accuracy: number;
  private readonly think: number;
  private readonly care: number;
  private decided = -1;
  private plan = true;
  private waited = 0;

  constructor(
    private readonly flight: Flight,
    options: BotOptions = {},
  ) {
    this.accuracy = options.accuracy ?? 1;
    this.think = options.think ?? 1.2;
    this.care = options.care ?? 1;
  }

  next(dt: number): FlightInput {
    const { flight } = this;
    const c = flight.challenge;
    if (c) {
      if (c.lesson) {
        flight.lessonSeen();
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

    // Free flight: go for the nearest prize, away from the nearest danger.
    let tx = 0;
    let ty = 0;
    let best = Infinity;
    for (const e of flight.entities) {
      const ahead = e.s - flight.s;
      if (ahead < 1) continue;
      if (ahead > 60) break;
      if (!e.alive || e.hidden) continue;
      if (e.kind === 'dust' || e.kind === 'ring' || e.kind === 'gem' || (e.kind === 'bug' && !e.armored)) {
        const cost = ahead + Math.hypot(e.x - flight.x, e.y - flight.y) * 1.6;
        if (cost < best) {
          best = cost;
          tx = e.x;
          ty = e.y;
        }
      }
    }
    if (this.care > 0) {
      for (const e of flight.entities) {
        const ahead = e.s - flight.s;
        if (ahead < -1) continue;
        if (ahead > 26) break;
        if (!e.alive) continue;
        if (e.kind === 'post' || e.kind === 'fall' || e.kind === 'ball') {
          const room = e.radius + 1.5;
          const high = e.kind === 'ball' ? Math.abs(ty - e.y) < room : ty > e.low - 1.2 && ty < e.high + 1.2;
          if (high && Math.abs(tx - e.x) < room) tx = e.x + (flight.x >= e.x ? room : -room) * 1.15;
        } else if (e.kind === 'beam') {
          const room = e.radius + 1.4;
          if (Math.abs(ty - e.y) < room) ty = e.y + (e.y > 0 ? -room : room) * 1.1;
        } else if (e.kind === 'bug' && e.armored && ahead < 12 && Math.hypot(e.x - flight.x, e.y - flight.y) < 3) {
          return { x: 0, y: 0, dash: true, echo: false, turbo: false };
        }
      }
    }
    const x = Math.max(-1, Math.min(1, (tx - flight.x) * 0.55));
    const y = Math.max(-1, Math.min(1, (ty - flight.y) * 0.6));
    return { x, y, dash: false, echo: flight.time % 7 < dt, turbo: flight.charge >= 1 && flight.time % 3 < dt };
  }
}
