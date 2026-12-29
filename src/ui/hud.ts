import type { FlightPath } from '../core/path';
import { type Flight, TURBO_TIME } from '../game/flight';
import { LETTERS } from '../game/library';
import type { Challenge, FlightEvent, HeroId, LevelId, Tip } from '../game/types';
import type { Page } from '../learn/pages';
import type { Lesson, Text } from '../learn/types';
import type { Action, Device } from '../app/input';
import { Board, type BoardHooks, keyName } from './board';
import { face, NAMES, VILLAINS } from './cast';
import { h, icon, taskText } from './dom';
import { Gauges } from './gauges';
import { treasures } from './treasures';
import type { Cover } from './layout';
import { number, t, tr } from './strings';

/** Everything drawn over the picture during a flight. What belongs to a task is on the board (`board.ts`). */

export interface HudHooks extends BoardHooks {
  /** The drawn heads of the hero and of the bat he races against. */
  head(who: 'hero' | 'rival'): HTMLElement;
  called(who: HeroId): string;
  /** Another way to fly, or what is special tonight. */
  sign: { icon: Element; name: string } | null;
}

export class Hud {
  readonly root: HTMLElement;
  readonly board: Board;
  private readonly dust = h('span', {}, '0');
  private readonly bugs = h('span', {}, '0');
  private readonly dustBox = h('div', { class: 'count' }, icon('star'), this.dust);
  private readonly bugBox = h('div', { class: 'count bugs' }, icon('bug'), this.bugs);
  private readonly combo = h('div', { class: 'combo' });
  private readonly stones = h('div', { class: 'stones' });
  private readonly fill = h('i');
  private readonly me = h('div', { class: 'me' });
  private readonly marks: { at: number; node: HTMLElement }[] = [];
  private readonly gauges: Gauges;
  /** The way through the level itself; secret passages lie beside it. */
  private readonly path: FlightPath;
  private readonly abilities = h('div', { class: 'abilities' });
  private readonly dashButton: HTMLButtonElement;
  private readonly echoButton: HTMLButtonElement;
  private readonly turboButton: HTMLButtonElement;
  private readonly turboRing: SVGCircleElement;
  private tip: HTMLElement | null = null;
  private tipKind: Tip | null = null;
  /** Milliseconds until the tip goes away; the one for steering counts only while she steers. */
  private tipLeft = 0;
  private now = 0;
  private shownDust = -1;
  private shownBugs = -1;
  private shownStones = -1;
  /** A tip that waits for the end of the task. */
  private later: Tip | null = null;

  constructor(
    private readonly flight: Flight,
    private readonly hooks: HudHooks,
    onPause: () => void,
  ) {
    const { input } = hooks;
    this.board = new Board(flight, hooks, {
      kind: 'hud',
      teacher: 'echo',
      face,
      nameOf: (who) => tr(NAMES[who] ?? { cs: '', en: '' }),
      villain: (who) => VILLAINS.has(who),
      how: (c, device) => this.how(c, device),
      digits: 5,
      grouped: false,
      page: { title: () => h('h2', { 'aria-label': t('pageUntitled') }, taskText('_ _ _')), ask: () => t('pageAsk'), done: () => t('pageDone') },
    });
    const ability = (action: Action, name: string): HTMLButtonElement =>
      h('button', { class: 'ability', 'aria-label': t(action === 'dash' ? 'dash' : action === 'echo' ? 'echo' : 'turbo'), tabindex: '-1', onpointerdown: (e: Event) => {
        e.preventDefault();
        e.stopPropagation();
        input.press(action);
      } }, icon(name));
    this.dashButton = ability('dash', 'dash');
    this.echoButton = ability('echo', 'echo');
    this.turboButton = ability('turbo', 'turbo');
    this.turboButton.insertAdjacentHTML('afterbegin', '<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="289"/></svg>');
    this.turboRing = this.turboButton.querySelector('circle') as SVGCircleElement;
    this.abilities.append(this.echoButton, this.turboButton, this.dashButton);
    this.me.innerHTML = '<svg viewBox="0 0 40 40" width="100%" height="100%"><path d="M20 15c-3-5-6-7-7-7 .5 3 .5 5 1 7C8 12 3 14 0 19c4-1 6 0 7 3 3-1 5 0 6 3 2-1 4 0 7 4 3-4 5-5 7-4 1-3 3-4 6-3 1-3 3-4 7-3-3-5-8-7-14-4 .5-2 .5-4 1-7-1 0-4 2-7 7z" fill="#fff3cf" stroke="#3a2a86" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    this.gauges = new Gauges(flight, { head: hooks.head, called: hooks.called, face });
    this.echoButton.append(...(this.gauges.ear ? [this.gauges.ear] : []));
    this.path = (flight.ways[0] as { path: FlightPath }).path;
    const { path } = this;
    const track = h('div', { class: 'track' }, this.fill);
    flight.level.sections.forEach((section, i) => {
      const n = section.challenges?.length ?? 0;
      section.challenges?.forEach((spec, k) => {
        const at = ((path.starts[i] as number) + (section.length * k) / n) / path.length;
        const node = h('b', { class: spec.boss ? 'boss' : '', style: { left: `${at * 100}%` } }, spec.final ? icon('crown') : null);
        this.marks.push({ at, node });
        track.append(node);
      });
    });
    track.append(this.me);
    this.root = this.board.root;
    this.root.append(
      this.gauges.danger,
      h('div', { class: 'counts' }, this.dustBox, this.bugBox, this.gauges.shields, this.combo),
      this.gauges.pops,
      track,
      this.gauges.bar,
      h(
        'div',
        { class: 'corner' },
        hooks.sign ? h('span', { class: 'mode-sign', title: hooks.sign.name, 'aria-label': hooks.sign.name }, hooks.sign.icon) : null,
        this.stones,
        h('button', { class: 'btn ghost round', 'aria-label': t('pause'), tabindex: '-1', onclick: onPause }, icon('pause')),
      ),
      this.board.layer,
      this.board.speech,
      this.abilities,
    );
    this.keys(input.device);
  }

  /** Writes the names of the keys under the buttons. */
  keys(device: Device): void {
    if (this.tip && this.tipKind) this.tip.replaceChildren(...this.tipParts(this.tipKind));
    this.board.keys(device);
    for (const [button, action] of [
      [this.dashButton, 'dash'],
      [this.echoButton, 'echo'],
      [this.turboButton, 'turbo'],
    ] as const) {
      button.querySelector('span')?.remove();
      const name = keyName(action, device);
      if (name && device !== 'touch') button.append(h('span', { class: 'key' }, name));
    }
  }

  // ------------------------------------------------------------------------------ frame

  update(now: number): void {
    const { flight } = this;
    if (flight.dust !== this.shownDust) {
      if (flight.dust > this.shownDust && this.shownDust >= 0) this.bump(this.dustBox);
      this.shownDust = flight.dust;
      this.dust.textContent = number(flight.dust);
    }
    if (flight.bugs !== this.shownBugs) {
      if (this.shownBugs >= 0) this.bump(this.bugBox);
      this.shownBugs = flight.bugs;
      this.bugs.textContent = number(flight.bugs);
    }
    if (flight.gems !== this.shownStones) {
      this.shownStones = flight.gems;
      this.stones.replaceChildren(...treasures(flight.level.id, flight.gems));
    }
    // A secret passage leads away from the line of progress, and back to the same place.
    if (flight.way === 0) {
      const at = Math.min(1, flight.s / (this.path.length - 30));
      this.fill.style.width = `${at * 100}%`;
      this.me.style.left = `${at * 100}%`;
      for (const mark of this.marks) mark.node.classList.toggle('on', at > mark.at + 0.004 && !(flight.challenge && at < mark.at + 0.06));
    }
    this.gauges.update();
    this.combo.classList.toggle('on', flight.multiplier > 1 && !(flight.challenge && this.board.side));
    if (flight.multiplier > 1) this.combo.textContent = t('combo', { n: flight.multiplier });
    const full = flight.charge >= 1 && flight.turbo <= 0;
    this.turboButton.classList.toggle('full', full);
    this.turboRing.style.strokeDashoffset = String(289 * (1 - (flight.turbo > 0 ? flight.turbo / (TURBO_TIME * flight.perks.turbo) : flight.charge)));
    this.echoButton.classList.toggle('wait', flight.echoWait > 0);
    // During a task only fingers need these buttons (for the echo), and never above the number pad.
    this.abilities.classList.toggle('away', flight.challenge !== null && (this.hooks.input.device !== 'touch' || this.board.pad !== null));
    const passed = Math.min(100, Math.max(0, now - this.now));
    this.now = now;
    if (this.tip) {
      if (this.tipKind !== 'steer' || Math.hypot(flight.steerX, flight.steerY) > 0.35) this.tipLeft -= passed;
      if (this.tipLeft <= 0) this.hideTip();
    }
    this.board.update();
  }

  // What the camera and the game want to know about the card.
  get edge(): number | null {
    return this.board.edge;
  }
  get aside(): boolean {
    return this.board.aside;
  }
  get cover(): Cover | null {
    return this.board.cover;
  }

  private bump(node: HTMLElement): void {
    node.classList.remove('bump');
    void node.offsetWidth;
    node.classList.add('bump');
  }

  // ----------------------------------------------------------------------------- events

  handle(event: FlightEvent): void {
    this.gauges.handle(event);
    this.board.handle(event);
    switch (event.type) {
      case 'combo':
        this.bump(this.combo);
        break;
      case 'door':
        if (event.phase === 'enter') this.banner(t('secret'));
        break;
      case 'reveal': {
        // Some doors have to be opened.
        const door = this.flight.entities.find((e) => e.id === event.id);
        if (door?.needs && !this.flight.challenge) this.showTip(door.needs, 5);
        break;
      }
      case 'charged':
        // In the middle of a task it waits.
        if (this.flight.challenge) this.later = 'turbo';
        else this.showTip('turbo', 3.5);
        break;
      case 'gem':
        this.toast(t(LETTERS[this.flight.level.id as LevelId] ? 'letterFound' : 'gemFound'));
        break;
      case 'tip':
        this.showTip(event.tip, event.tip === 'steer' ? 1.3 : 10);
        break;
      case 'dash':
      case 'echo':
      case 'turbo':
        // Understood: the tip has done its work.
        if (this.tipKind === event.type) this.tipLeft = Math.min(this.tipLeft, 600);
        break;
      case 'challenge':
        if (event.phase === 'start') this.hideTip();
        if (event.phase === 'end') {
          if (this.later) this.showTip(this.later, 3.5);
          this.later = null;
        }
        break;
      default:
        break;
    }
  }

  /** A great moment: large, and only for a while. */
  private banner(text: string): void {
    const node = h('div', { class: 'banner' }, icon('door'), h('b', {}, text));
    this.root.append(node);
    setTimeout(() => node.remove(), 2600);
  }

  toast(text: string, kind = ''): void {
    this.board.toast(text, kind);
  }

  showTip(tip: Tip, seconds: number): void {
    this.hideTip();
    this.tipKind = tip;
    this.tipLeft = seconds * 1000;
    this.tip = h('div', { class: `tip panel ${tip}` }, ...this.tipParts(tip));
    this.root.append(this.tip);
    if (tip !== 'steer') ({ dash: this.dashButton, echo: this.echoButton, turbo: this.turboButton })[tip].classList.add('wanted');
  }

  private tipParts(tip: Tip): (Node | string)[] {
    const { device } = this.hooks.input;
    const key = (name: string): HTMLElement => h('span', { class: 'key' }, name);
    const what = tip === 'turbo' && this.flight.charge >= 1 ? t('charged') : tip === 'steer' ? '' : t(tip);
    if (tip !== 'steer') return device === 'touch' ? [t('tipTouch'), icon(tip), t(tip)] : [icon(tip), what, key(keyName(tip, device))];
    if (device === 'gamepad') return [`${t('tipSteer')} ${t('tipSteerPad')}`];
    if (device === 'touch') return [`${t('tipSteer')} ${t('tipSteerTouch')}`];
    return [t('tipSteer'), h('span', { class: 'arrows' }, ...['←', '↑', '↓', '→'].map(key)), t('tipSteerMouse')];
  }

  private hideTip(): void {
    this.tip?.remove();
    this.tip = null;
    this.tipKind = null;
    this.abilities.querySelector('.wanted')?.classList.remove('wanted');
  }

  /** Subtitles with the face of the speaker. */
  say(who: string, text: Text, seconds: number): void {
    this.board.say(who, text, seconds);
  }

  hushSpeech(): void {
    this.board.hushSpeech();
  }

  // ------------------------------------------------------------------------------- tasks

  /** What to do in a task, in the words of the device in use. Fingers press no keys. */
  private how(c: Challenge, device: Device): (Node | string)[] {
    const { mechanic } = c.task;
    const key = (action: Action): Node[] => (device === 'touch' ? [] : [h('span', { class: 'key' }, keyName(action, device))]);
    if (mechanic === 'hunt' && !c.revealed) return [icon('echo'), t('sendEcho'), ...key('echo')];
    const gate = mechanic === 'gates' || mechanic === 'tunnel';
    if (device === 'touch') return [t(gate ? 'tipGateTouch' : 'tipAimTouch')];
    return [t(gate ? 'tipGate' : 'tipAim'), ...key('dash')];
  }

  /** A gamepad types on the number pad. */
  typePad(action: Action): boolean {
    return this.board.typePad(action);
  }

  openLesson(lesson: Lesson, done: () => void): { next(): void } {
    return this.board.openLesson(lesson, done);
  }

  /** A page of the Kniha nocí. */
  openPage(page: Page, done: () => void): { next(): void } {
    return this.board.openPage(page, done);
  }

  dispose(): void {
    this.board.dispose();
  }
}
