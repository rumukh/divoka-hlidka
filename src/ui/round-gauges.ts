import type { Device } from '../app/input';
import type { FoeState } from '../round/foes';
import type { Round } from '../round/round';
import type { RoundEvent } from '../round/types';
import { ChaseBar, Pops, RaceBar } from './bars';
import { keyName } from './board';
import { h, icon } from './dom';
import { postName } from './round-cast';
import { postIcon } from './round-icons';
import { w } from './round-words';
import { t } from './strings';

/**
 * Instruments of world 2 that are there only while they matter: shields, a race, something from behind, the eye of the hunters, the net
 * around her, and small words for things well done. They go away while a task is on (see the style sheet).
 */

export interface RoundHeads {
  /** The drawn heads of her and of the one she races against. */
  head(who: 'hero' | 'rival'): HTMLElement;
}

/** From so far away the eye shows that somebody is there. */
const NEAR = 34;
const AWAKE: ReadonlySet<FoeState> = new Set(['walk', 'look', 'notice', 'search', 'chase', 'aim', 'throw', 'pounce']);
const AFTER: ReadonlySet<FoeState> = new Set(['chase', 'aim', 'throw', 'pounce']);
/** What comes from behind. */
const CHASERS: Readonly<Record<string, string>> = { marten: 'marten', kuna: 'marten', cheese: 'cheese', snowball: 'snowball', avalanche: 'avalanche', flood: 'wave', nimrod: 'hunter' };
/** A glide so long is worth a word. */
const FAR = 24;

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

/** How much the hunters know: one of them is near and awake, and how sure the most attentive one is, 0 to 1. At 1 he runs after her. */
export function watched({ current, body }: Pick<Round, 'current' | 'body'>): { near: boolean; sure: number } {
  let near = false;
  let sure = 0;
  for (const foe of current.foes) {
    if (!AWAKE.has(foe.state) || Math.abs(foe.s - body.s) > NEAR) continue;
    near = true;
    sure = Math.max(sure, AFTER.has(foe.state) ? 1 : foe.state === 'search' ? 0.5 : Math.min(0.94, foe.sure));
  }
  return { near, sure };
}

const EYE = 'M3 22C12 8 22 3 32 3s20 5 29 19c-9 14-19 19-29 19S12 36 3 22z';

export class RoundGauges {
  readonly shields: HTMLElement | null;
  /** In the middle under the line of progress. */
  readonly bar = h('div', { class: 'bars-top' });
  private readonly words = new Pops();
  readonly pops = this.words.root;
  /** Red edges of the picture. */
  readonly danger = h('div', { class: 'red-edge' });
  /** The net around her, and how to get out of it. */
  readonly net = h('div', { class: 'caught' });
  private readonly eye: HTMLElement;
  private readonly eyeSays = h('b');
  private open = 0;
  private shownShields = -1;
  private race: { bar: RaceBar; from: number } | null = null;
  private chase: ChaseBar | null = null;
  private held: { most: number; last: number; left: HTMLElement; key: HTMLElement } | null = null;

  constructor(
    private readonly round: Round,
    private readonly heads: RoundHeads,
    private readonly device: () => Device,
  ) {
    this.shields = round.perks.shields > 0 ? h('div', { class: 'count shields', 'aria-label': t('shields') }) : null;
    this.eye = h('div', {
      class: 'watch',
      html: `<svg viewBox="0 0 64 44" aria-hidden="true"><defs><clipPath id="watching"><path d="${EYE}"/></clipPath></defs><path class="ball" d="${EYE}"/><g clip-path="url(#watching)"><circle class="iris" cx="32" cy="22" r="12"/><circle class="pupil" cx="32" cy="22" r="6.200"/><circle class="spark" cx="36" cy="17.500" r="2.600"/><path class="lid up" d="M-2-24h68v46q-34 7-68 0z"/><path class="lid down" d="M-2 68h68V22q-34 7-68 0z"/></g><path class="lash" d="M9 21q23 14 46 0M14.500 26.500l-3.500 5M25.500 30l-1.800 6M38.500 30l1.800 6M49.500 26.500l3.500 5"/><path class="rim" d="${EYE}"/></svg>`,
    });
    this.eye.append(this.eyeSays);
    this.bar.append(this.eye);
  }

  /** `dt`: seconds since the last picture. */
  update(dt: number): void {
    const { round } = this;
    if (this.shields && round.shields !== this.shownShields) this.drawShields();
    this.caught();
    // Behind a task everything waits as it is.
    if (round.challenge) {
      this.danger.style.opacity = '0';
      this.danger.classList.remove('hunted');
      return;
    }
    this.rival();
    const chased = this.chaser();
    const hunted = this.watch(dt);
    this.danger.classList.toggle('hunted', hunted && chased < 0.5);
    this.danger.style.opacity = Math.max(chased, hunted ? 0.7 : 0).toFixed(2);
  }

  private drawShields(): void {
    const { shields, round } = this;
    if (!shields) return;
    const all = Math.max(round.perks.shields, round.shields);
    shields.replaceChildren(...Array.from({ length: all }, (_, i) => h('span', { class: i < round.shields ? 'on' : this.shownShields > i ? 'lost' : '' }, icon('shield'))));
    this.shownShields = round.shields;
  }

  /** The eye of the hunters. Returns true while one of them runs after her. */
  private watch(dt: number): boolean {
    const { near, sure } = watched(this.round);
    const { hidden } = this.round;
    const goal = hidden ? 0 : sure;
    this.open += (goal - this.open) * (1 - Math.exp(-dt * (goal > this.open ? 12 : 5)));
    const seen = sure >= 1 && !hidden;
    const { eye, eyeSays } = this;
    eye.classList.toggle('on', near || this.open > 0.06);
    eye.classList.toggle('seen', seen);
    eye.classList.toggle('hidden', hidden);
    eye.style.setProperty('--open', this.open.toFixed(3));
    const says = seen ? w('run') : hidden ? w('nobodySees') : sure > 0.2 ? w('someoneSees') : '';
    if (eyeSays.textContent !== says) eyeSays.textContent = says;
    return seen;
  }

  private rival(): void {
    const { rival, body } = this.round;
    if (!rival) {
      this.race?.bar.root.remove();
      this.race = null;
      return;
    }
    if (!this.race) {
      this.race = { bar: new RaceBar(this.heads.head('hero'), this.heads.head('rival'), postName('zrzka')), from: body.s };
      this.bar.prepend(this.race.bar.root);
    }
    this.race.bar.update({ state: rival.state, mine: body.s, his: rival.s, from: this.race.from, to: rival.to });
  }

  /** Something from behind. Returns how red the edges are, 0 to 1. */
  private chaser(): number {
    const { chaser } = this.round;
    if (!chaser) {
      this.chase?.root.remove();
      this.chase = null;
      return 0;
    }
    if (!this.chase) {
      this.chase = new ChaseBar(postIcon(CHASERS[chaser.look] ?? 'wave'), this.heads.head('hero'));
      this.bar.prepend(this.chase.root);
    }
    const near = clamp(1 - chaser.gap / (chaser.start * 1.3), 0, 1);
    this.chase.update(near);
    return clamp((near - 0.4) / 0.5, 0, 1);
  }

  /** In a net. Every press of the button shakes it. */
  private caught(): void {
    const { net, round } = this;
    if (round.held <= 0) {
      if (this.held) net.classList.remove('on');
      this.held = null;
      return;
    }
    if (!this.held) {
      const left = h('i');
      const key = h('span', { class: 'key' }, keyName('dash', this.device()));
      const by = round.heldBy === 'trap' ? w('inTrap') : round.heldBy === 'burt' ? w('licked') : w('inNet');
      net.replaceChildren(h('div', { class: 'ropes' }), h('div', { class: 'panel' }, h('small', {}, by), h('b', {}, w('wriggle')), key, h('span', { class: 'gauge' }, left)));
      net.classList.toggle('dog', round.heldBy === 'burt');
      net.classList.add('on');
      this.held = { most: round.held, last: round.held, left, key };
    }
    const { held } = this;
    if (held.last - round.held > 0.1) {
      held.key.classList.toggle('odd');
      net.classList.toggle('odd');
    }
    held.last = round.held;
    held.left.style.width = `${(100 * (1 - round.held / held.most)).toFixed(1)}%`;
  }

  // ----------------------------------------------------------------------------- events

  handle(event: RoundEvent): void {
    const good = (word: string, sign: Element, points = ''): void => this.words.add(word, sign, points, 'good');
    switch (event.type) {
      case 'unseen':
        good(w('popUnseen'), postIcon('eye'));
        break;
      case 'near':
        this.words.add(w('popNear'), icon('feather'));
        break;
      case 'owl':
        if (event.phase === 'missed') good(w('popOwl'), icon('feather'));
        break;
      case 'dizzy':
        good(w('popHit'), postIcon('cone'));
        break;
      case 'fetch':
        good(w('popFetch'), postIcon('cone'));
        break;
      case 'hit':
        if (event.what === 'trap') good(w('popTrap'), postIcon('net'));
        break;
      case 'signal':
        if (event.frees) good(w('popFreed'), icon('heart'));
        break;
      case 'land':
        if (event.far > FAR) good(w('popFar', { n: Math.round(event.far) }), postIcon('glide'));
        break;
      case 'chase':
        if (event.phase === 'end' && event.clean) good(w('popAway'), icon('check'), '+20');
        break;
      case 'carry':
        this.words.add(w('popCarry'), postIcon('jay'));
        break;
      default:
        break;
    }
  }
}
