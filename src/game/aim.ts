import type { Challenge, Option } from './types';

/**
 * Which answer somebody aims at. In front of a row he chooses by moving left and right; in a swarm every push moves the aim to the
 * next answer in that direction. The mouse simply points.
 */

/**
 * The hero is nearer to the camera than the answers. At this share of an answer's distance from the middle he appears right
 * below it, so that is where he aims at it.
 */
export const AIM = 0.57;
/** Seconds until a direction held down moves the aim in a swarm once more: the first time, and then. */
const AGAIN = [0.38, 0.24] as const;
/** After a strike in a swarm the aim goes on by itself. For so many seconds a push still counts from the lantern that was struck. */
const LINGER = 0.5;

export class Sight {
  /** Place of the answer he aims at in a swarm. */
  x = 0;
  y = 0;
  /** The answer under the mouse pointer, or -1 while he aims by himself. */
  pointed = -1;
  /** Direction held down in a swarm, and the time until it counts again. */
  private readonly push = { x: 0, y: 0, wait: 0 };

  at(x: number, y: number): void {
    this.x = x;
    this.y = y;
  }

  /**
   * A push moves the aim to the next answer in that direction; held down, it goes on step by step. Pushes
   * count during a strike as well: whoever plays quickly is already on the way to the next lantern.
   */
  browse(c: Challenge, ix: number, iy: number, dt: number): void {
    const { push } = this;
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
      const along = (o.x - this.x) * dx + (o.y - this.y) * dy;
      const aside = Math.abs(dx ? o.y - this.y : o.x - this.x);
      if (along < 1 || along + aside * 2 >= least) return;
      least = along + aside * 2;
      best = i;
    });
    if (best < 0) return;
    const { x, y } = c.options[best] as Option;
    this.at(x, y);
  }

  /** Aims at the answer nearest to where he is (`x`), or to where he looks in a swarm. True when it is another one than before. */
  choose(c: Challenge, x: number): boolean {
    let best = -1;
    let bestDistance = Infinity;
    const swarm = c.task.mechanic === 'hunt';
    c.options.forEach((o, i) => {
      if (o.gone) return;
      const d = (swarm ? Math.hypot(o.x - this.x, o.y - this.y) : Math.abs(o.x * AIM - x)) - (i === c.target ? 0.3 : 0);
      if (d < bestDistance) {
        bestDistance = d;
        best = i;
      }
    });
    if (this.pointed >= 0 && c.options[this.pointed]?.gone === false) best = this.pointed;
    const aimed = c.options[best];
    const lingers = swarm && this.pointed < 0 && c.caught + c.wrong > 0 && c.t < LINGER;
    if (aimed && !lingers) this.at(aimed.x, aimed.y);
    if (best === c.target) return false;
    c.target = best;
    return true;
  }
}
