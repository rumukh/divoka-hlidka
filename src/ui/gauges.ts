import { badgesFor } from '../game/badges';
import { type Flight } from '../game/flight';
import type { Entity, FlightEvent, HeroId } from '../game/types';
import { ChaseBar, Pops, RaceBar } from './bars';
import { NAMES } from './cast';
import { h, icon } from './dom';
import { pin } from './drawings';
import { t, tr } from './strings';

/**
 * Instruments that are there only while they matter: shields, the captain, a race, something behind the
 * hero, an ear for hidden things, and small words for good flying. They lie at the edges of the picture and
 * go away while a task is on (see the style sheet).
 */

export interface GaugeOptions {
  /** The heads of the hero and of a bat he meets, drawn small. */
  head(who: 'hero' | 'rival'): HTMLElement;
  face(who: string): HTMLElement;
  /** The name of a bat in a race. */
  called(who: HeroId): string;
}

/** How far the ear can feel, in units. */
const FEEL = 110;
const CHASERS: Readonly<Record<string, string>> = { flood: 'wave', hurricane: 'swirl', catfish: 'fish', swarm: 'swarm' };
/** Badges that are certain as soon as they are earned. The others are decided at the end. */
const EARLY: ReadonlySet<string> = new Set(['hunter', 'scout']);

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class Gauges {
  readonly shields: HTMLElement | null;
  /** In the middle under the line of progress. */
  readonly bar = h('div', { class: 'bars-top' });
  private readonly words = new Pops();
  readonly pops = this.words.root;
  readonly ear: HTMLElement | null;
  /** Red edges of the picture. */
  readonly danger = h('div', { class: 'red-edge' });
  private shownShields = -1;
  private foe: { root: HTMLElement; hearts: HTMLElement[] } | null = null;
  /** Tasks of the fight that were solved before a flight was broken off. */
  private readonly before: number;
  private race: RaceBar | null = null;
  private chase: ChaseBar | null = null;
  private readonly earned = new Set<string>();

  constructor(
    private readonly flight: Flight,
    private readonly options: GaugeOptions,
  ) {
    this.shields = flight.perks.shields > 0 ? h('div', { class: 'count shields', 'aria-label': t('shields') }) : null;
    this.ear = flight.perks.sense ? h('i', { class: 'ear' }, icon('ear')) : null;
    const { sections } = flight.level;
    this.before = sections.reduce((n, s, i) => n + ((flight.path.starts[i] as number) < flight.s ? (s.challenges?.filter((c) => c.boss).length ?? 0) : 0), 0);
    for (const b of badgesFor(flight.level.id)) if (EARLY.has(b.id) && b.earned(flight.level, flight.result())) this.earned.add(b.id);
  }

  /** The boss bar shows this many hearts; those that were won before a break are gone from the start. */
  private lives(): number {
    const { foe } = this.flight.duel;
    return foe ? Math.max(0, foe.lives - foe.hits - this.before) : 0;
  }

  update(): void {
    const { flight } = this;
    if (this.shields && flight.shields !== this.shownShields) this.drawShields();
    // Behind a task everything waits as it is.
    if (flight.challenge) {
      this.danger.style.opacity = '0';
      return;
    }
    this.captain();
    this.rival();
    this.chaser();
    this.listen();
  }

  private drawShields(): void {
    const { shields, flight } = this;
    if (!shields) return;
    const all = Math.max(flight.perks.shields, flight.shields);
    shields.replaceChildren(...Array.from({ length: all }, (_, i) => h('span', { class: i < flight.shields ? 'on' : this.shownShields > i ? 'lost' : '' }, icon('shield'))));
    this.shownShields = flight.shields;
  }

  private captain(): void {
    const { foe } = this.flight.duel;
    if (!foe || foe.mode === 'beaten') {
      this.foe?.root.classList.add('off');
      if (!foe && this.foe) {
        this.foe.root.remove();
        this.foe = null;
      }
      this.foe?.hearts.forEach((heart) => heart.classList.remove('on'));
      return;
    }
    if (!this.foe) {
      const hearts = Array.from({ length: Math.max(1, foe.lives - this.before) }, () => h('span', { class: 'on' }, icon('heart')));
      this.foe = { root: h('div', { class: 'gauge-of foe' }, this.options.face(foe.who), h('div', {}, h('b', {}, tr(NAMES[foe.who] ?? { cs: '', en: '' })), h('span', { class: 'hearts' }, ...hearts))), hearts };
      this.bar.append(this.foe.root);
    }
    const left = this.lives();
    this.foe.hearts.forEach((heart, i) => heart.classList.toggle('on', i < left));
  }

  private rival(): void {
    const { flight } = this;
    const { rival } = flight;
    if (!rival) {
      this.race?.root.remove();
      this.race = null;
      return;
    }
    if (!this.race) {
      this.race = new RaceBar(this.options.head('hero'), this.options.head('rival'), this.options.called(rival.who));
      this.bar.append(this.race.root);
    }
    this.race.update({ state: rival.state, mine: flight.s, his: rival.s, from: rival.from, to: rival.to });
  }

  private chaser(): void {
    const { chaser } = this.flight;
    if (!chaser) {
      this.chase?.root.remove();
      this.chase = null;
      this.danger.style.opacity = '0';
      return;
    }
    if (!this.chase) {
      this.chase = new ChaseBar(icon(CHASERS[chaser.look] ?? 'wave'), this.options.head('hero'));
      this.bar.append(this.chase.root);
    }
    const near = clamp(1 - chaser.gap / (chaser.start * 1.3), 0, 1);
    this.chase.update(near);
    this.danger.style.opacity = String(clamp((near - 0.4) / 0.5, 0, 1).toFixed(2));
  }

  /** Feels hidden stones and doors that lie ahead. */
  private listen(): void {
    const { ear, flight } = this;
    if (!ear) return;
    let near = 0;
    for (let i = flight.first; i < flight.entities.length; i++) {
      const e = flight.entities[i] as Entity;
      const ahead = e.s - flight.s;
      if (ahead > FEEL) break;
      if (e.hidden && e.alive && ahead > 0) near = Math.max(near, 1 - ahead / FEEL);
    }
    ear.classList.toggle('on', near > 0);
    if (near > 0) ear.style.setProperty('--near', near.toFixed(2));
  }

  // ----------------------------------------------------------------------------- events

  handle(event: FlightEvent): void {
    switch (event.type) {
      case 'near':
        this.pop(t('popNear'), 'feather');
        break;
      case 'pass':
        this.pop(t('popPass'), 'check');
        break;
      case 'formation':
        this.pop(t('popSwarm'), 'swarm', `+${event.points}`, 'good');
        break;
      case 'gold':
        if (event.caught) this.pop(t('popGold'), 'bug', '+40', 'gold');
        break;
      case 'parry':
        this.pop(t('popParry'), 'dash');
        break;
      case 'foe':
        if (event.phase === 'parried') this.pop(t('popParry'), 'dash', '', 'good');
        break;
      case 'chase':
        if (event.phase === 'end' && event.clean) this.pop(t('popAway'), 'check', '+20', 'good');
        break;
      case 'catch':
      case 'gem':
      case 'door':
        this.look();
        break;
      default:
        break;
    }
  }

  /** Has a badge just become certain? */
  private look(): void {
    const { flight } = this;
    for (const badge of badgesFor(flight.level.id)) {
      if (!EARLY.has(badge.id) || this.earned.has(badge.id) || !badge.earned(flight.level, flight.result())) continue;
      this.earned.add(badge.id);
      this.pop(t('popBadge', { name: tr(badge.name) }), pin(badge.id, true), '', 'badge');
    }
  }

  private pop(text: string, sign: string | Element, value = '', kind = ''): void {
    this.words.add(text, typeof sign === 'string' ? icon(sign) : sign, value, kind);
  }
}
