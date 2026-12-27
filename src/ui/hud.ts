import type { FlightPath } from '../core/path';
import { type Flight, TURBO_TIME, TYPING } from '../game/flight';
import { LETTERS } from '../game/library';
import type { Challenge, FlightEvent, HeroId, LevelId, Tip } from '../game/types';
import { type Page, pageOf } from '../learn/pages';
import type { Explanation, Lesson, SkillId, Task, Text } from '../learn/types';
import type { Action, Device, Input } from '../app/input';
import { face, NAMES, VILLAINS } from './cast';
import { figureNode, h, icon, moveFocus, taskText } from './dom';
import { figureSvg } from './figure';
import { Gauges } from './gauges';
import { treasures } from './treasures';
import { type Cover, sideCard } from './layout';
import { lang, number, t, tr } from './strings';

/** Everything drawn over the picture during a flight. */

export interface HudHooks {
  input: Input;
  readTask(): void;
  readText(text: Text): void;
  /** Whether the browser has a voice for the language of the game. */
  canRead(): boolean;
  skillName(id: SkillId): string;
  sound(id: string): void;
  /** The drawn heads of the hero and of the bat he races against. */
  head(who: 'hero' | 'rival'): HTMLElement;
  called(who: HeroId): string;
  /** Another way to fly, or what is special tonight. */
  sign: { icon: Element; name: string } | null;
}

/** Name of the control for an action on the device in use. */
export function keyName(action: Action, device: Device): string {
  if (device === 'gamepad') return ({ dash: 'A', echo: 'X', turbo: 'Y', hint: 'B', read: 'LB', pause: '☰' } as Record<string, string>)[action] ?? '';
  if (device === 'mouse') return ({ dash: t('keyClick'), echo: t('keyRight'), turbo: t('keyWheel'), hint: 'H', read: 'R', pause: 'Esc' } as Record<string, string>)[action] ?? '';
  if (device === 'touch') return action === 'dash' ? t('keyTap') : '';
  return ({ dash: t('keySpace'), echo: 'E', turbo: t('keyShift'), hint: 'H', read: 'R', pause: 'Esc' } as Record<string, string>)[action] ?? '';
}

/** The text of a page, sentence by sentence, always in Czech. */
export const leaf = (page: Page): HTMLElement => h('p', { class: 'leaf', lang: 'cs' }, ...page.text.map((sentence, i) => h('span', { 'data-at': i }, `${sentence} `)));

/** Long answers stand on the card, their letters are on the lanterns. */
function answers(task: Task): HTMLElement | null {
  if (task.mechanic !== 'pick' || !task.options.some(({ text }) => text)) return null;
  return h('ul', { class: 'answers' }, ...task.options.map(({ label, text }) => h('li', {}, h('b', {}, label), h('span', {}, text ? tr(text) : ''))));
}

export class Hud {
  readonly root: HTMLElement;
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
  private readonly speech = h('div', { class: 'speech' });
  private readonly layer = h('div');
  private task: HTMLElement | null = null;
  private help: HTMLElement | null = null;
  private pad: { root: HTMLElement; out: HTMLElement; value: string } | null = null;
  private tip: HTMLElement | null = null;
  private tipKind: Tip | null = null;
  /** Milliseconds until the tip goes away; the one for steering counts only while she steers. */
  private tipLeft = 0;
  private now = 0;
  private lesson: HTMLElement | null = null;
  private shownDust = -1;
  private shownBugs = -1;
  private shownStones = -1;
  private hintButton: HTMLButtonElement | null = null;
  private speechTimer = 0;
  private lastTask: Challenge | null = null;
  /** A tip that waits for the end of the task. */
  private later: Tip | null = null;
  /** The card of this task lies at the side. */
  private side = false;
  /**
   * Lower edge of the open card in screen coordinates (1 = top, -1 = bottom), so that the camera can
   * keep the actors below it; null without a card or with a card at the side.
   */
  edge: number | null = null;
  /** An explanation covers the left side of the picture (phones), so the flight has to move aside. */
  aside = false;
  /** What an explanation covers on larger screens; the flight moves aside as far as an answer needs it. */
  cover: Cover | null = null;

  constructor(
    private readonly flight: Flight,
    private readonly hooks: HudHooks,
    onPause: () => void,
  ) {
    const { input } = hooks;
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
    this.root = h(
      'div',
      { class: 'hud' },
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
      this.layer,
      this.speech,
      this.abilities,
    );
    this.keys(input.device);
  }

  /** Writes the names of the keys under the buttons. */
  keys(device: Device): void {
    if (this.tip && this.tipKind) this.tip.replaceChildren(...this.tipParts(this.tipKind));
    const c = this.flight.challenge;
    if (c) this.task?.querySelector('.note.how')?.replaceChildren(...this.how(c, device));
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
    this.combo.classList.toggle('on', flight.multiplier > 1 && !(flight.challenge && this.side));
    if (flight.multiplier > 1) this.combo.textContent = t('combo', { n: flight.multiplier });
    const full = flight.charge >= 1 && flight.turbo <= 0;
    this.turboButton.classList.toggle('full', full);
    this.turboRing.style.strokeDashoffset = String(289 * (1 - (flight.turbo > 0 ? flight.turbo / (TURBO_TIME * flight.perks.turbo) : flight.charge)));
    this.echoButton.classList.toggle('wait', flight.echoWait > 0);
    // During a task only fingers need these buttons (for the echo), and never above the number pad.
    this.abilities.classList.toggle('away', flight.challenge !== null && (this.hooks.input.device !== 'touch' || this.pad !== null));
    const passed = Math.min(100, Math.max(0, now - this.now));
    this.now = now;
    if (this.tip) {
      if (this.tipKind !== 'steer' || Math.hypot(flight.steerX, flight.steerY) > 0.35) this.tipLeft -= passed;
      if (this.tipLeft <= 0) this.hideTip();
    }
    this.challenge();
  }

  private bump(node: HTMLElement): void {
    node.classList.remove('bump');
    void node.offsetWidth;
    node.classList.add('bump');
  }

  // ----------------------------------------------------------------------------- events

  handle(event: FlightEvent): void {
    this.gauges.handle(event);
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
      case 'answer':
        if (event.correct && event.last) {
          this.fillIn();
          this.toast(`+${event.points}`, 'good');
          if (event.streak >= 3) setTimeout(() => this.toast(t('streak', { n: event.streak }), 'low'), 650);
          this.closeHelp();
        } else if (event.correct) this.refreshChain();
        else if (this.pad) {
          this.pad.root.classList.remove('shake');
          void this.pad.root.offsetWidth;
          this.pad.root.classList.add('shake');
        }
        break;
      case 'hint':
        this.showHint(event.index);
        break;
      case 'solution':
        this.showSolution();
        break;
      case 'challenge':
        if (event.phase === 'start') this.hideTip();
        if (event.phase === 'end') {
          this.closeTask();
          if (this.later) this.showTip(this.later, 3.5);
          this.later = null;
        }
        if (event.phase === 'row') this.refreshChain();
        break;
      case 'learn':
        if (event.event.type === 'star') this.toast(t('starLit', { name: this.hooks.skillName(event.event.skill) }), 'low good');
        if (event.event.type === 'tierUp') this.toast(t('tierUp', { name: this.hooks.skillName(event.event.skill) }), 'low good');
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
    const same = this.root.querySelector(`.toast${kind.includes('low') ? '.low' : ':not(.low)'}`);
    same?.remove();
    const node = h('div', { class: `toast ${kind}` }, text);
    this.root.append(node);
    setTimeout(() => node.remove(), 1500);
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
    clearTimeout(this.speechTimer);
    this.speech.className = `speech on${VILLAINS.has(who) ? ' villain' : ''}`;
    this.speech.replaceChildren(face(who), h('div', { class: 'words panel' }, h('b', {}, tr(NAMES[who] ?? { cs: '', en: '' })), tr(text)));
    this.speechTimer = window.setTimeout(() => this.speech.classList.remove('on'), seconds * 1000);
  }

  hushSpeech(): void {
    clearTimeout(this.speechTimer);
    this.speech.classList.remove('on');
  }

  // ------------------------------------------------------------------------------- tasks

  private challenge(): void {
    const c = this.flight.challenge;
    if (!c) return;
    if (c.lesson && !this.lesson) return;
    if (this.lastTask !== c && !c.lesson && !c.reading && c.t > 0.05) {
      this.lastTask = c;
      this.openTask(c);
    }
    if (c.task.mechanic === 'hunt' && this.task) {
      const note = this.task.querySelector('.note');
      const left = c.options.filter((o) => o.good && !o.gone).length;
      const { device } = this.hooks.input;
      const count = c.revealed ? [t('left', { n: left })] : [];
      // Until the first strike the card also says how it is done.
      const how = !c.revealed || c.caught + c.wrong === 0;
      const state = `${count.join('')}${how ? device : ''}`;
      if (note && note.getAttribute('data-s') !== state) {
        note.setAttribute('data-s', state);
        // The card leaves space between elements only, not between pieces of text.
        const parts = [...count, ...(count.length && how ? ['·'] : [])].map((part) => h('span', {}, part));
        note.replaceChildren(...parts, ...(how ? this.how(c, device) : []));
      }
    }
    this.hintButton?.toggleAttribute('disabled', c.solved || c.hints >= c.task.hints.length);
  }

  /** What to do in a task, in the words of the device in use. Fingers press no keys. */
  private how(c: Challenge, device: Device): (Node | string)[] {
    const { mechanic } = c.task;
    const key = (action: Action): Node[] => (device === 'touch' ? [] : [h('span', { class: 'key' }, keyName(action, device))]);
    if (mechanic === 'hunt' && !c.revealed) return [icon('echo'), t('sendEcho'), ...key('echo')];
    const gate = mechanic === 'gates' || mechanic === 'tunnel';
    if (device === 'touch') return [t(gate ? 'tipGateTouch' : 'tipAimTouch')];
    return [t(gate ? 'tipGate' : 'tipAim'), ...key('dash')];
  }

  private openTask(c: Challenge): void {
    this.closeTask();
    const { task } = c;
    this.side = sideCard(task, innerWidth / innerHeight);
    const prompt = tr(task.prompt);
    const math = /^[\d\s□·:+−=()\u00a0]+$/.test(prompt) && prompt.length < 26;
    const { device } = this.hooks.input;
    const note = h('div', { class: 'note' });
    if (task.mechanic === 'lock') note.append(device === 'keyboard' ? t('typeKey') : '');
    else if (task.mechanic === 'chain') {
      note.className = 'chain';
      this.fillChain(note, c);
    } else if (task.mechanic !== 'hunt' && c.id <= 3) {
      note.className = 'note how';
      note.append(...this.how(c, device));
    }
    const read = h('button', { class: 'btn ghost round', 'aria-label': t('read'), tabindex: '-1', onclick: () => this.hooks.readTask() }, icon('speaker'));
    this.hintButton = h('button', { class: 'btn ghost round', 'aria-label': t('hint'), tabindex: '-1', onclick: () => this.hooks.input.press('hint') }, icon('bulb'));
    this.task = h(
      'div',
      { class: `task${this.side ? ' side' : ''}${task.page ? ' paged' : ''}` },
      h(
        'div',
        { class: 'card panel' },
        task.page ? leaf(pageOf(task.page.id) as Page) : null,
        task.figure ? figureNode(task.figure, lang(), 'pic') : null,
        h('div', { class: 'say' }, task.story ? h('div', { class: 'tale' }, taskText(tr(task.story))) : null, h('div', { class: `ask${math ? ' math' : ''}` }, taskText(prompt)), answers(task), note),
      ),
      h('div', { class: 'helpers' }, this.hooks.canRead() ? read : null, this.hintButton),
    );
    this.layer.append(this.task);
    this.root.classList.add('thinking');
    this.root.classList.toggle('side', this.side);
    if (task.mechanic === 'lock') this.openPad(task.unit);
    this.measure();
  }

  /** Offsets do not change with the animation of the card, unlike its bounding box. */
  private measure(): void {
    const card = this.task?.querySelector<HTMLElement>('.card');
    this.edge = this.task && card && !this.side ? 1 - (2 * (this.task.offsetTop + card.offsetTop + card.offsetHeight)) / innerHeight - 0.02 : null;
    const { help } = this;
    this.cover = help && !this.side && !this.aside ? { right: (2 * (help.offsetLeft + help.offsetWidth)) / innerWidth - 1, top: 1 - (2 * help.offsetTop) / innerHeight } : null;
  }

  private fillChain(box: HTMLElement, c: Challenge): void {
    if (c.task.mechanic !== 'chain') return;
    const { task } = c;
    const done = task.rows.slice(0, c.row + (c.phase === 'right' ? 1 : 0)).map((r) => r.options[r.correct] as number);
    box.replaceChildren(...task.given.map((v) => h('span', {}, String(v))), ...done.map((v, i) => h('span', { class: i === done.length - 1 ? 'new' : '' }, String(v))), h('span', { class: 'ask' }, '?'));
    while (box.children.length > 8) box.firstElementChild?.remove();
  }

  private refreshChain(): void {
    const c = this.flight.challenge;
    const box = this.task?.querySelector<HTMLElement>('.chain');
    if (c && box) this.fillChain(box, c);
    this.measure();
  }

  private explain(title: string, name: string, what: Explanation, kind: string, extra?: string): void {
    this.closeHelp();
    this.hushSpeech();
    this.help = h(
      'div',
      { class: `help panel ${kind}` },
      h('h3', {}, face('echo'), icon(name), title),
      extra ? h('p', { class: 'why' }, taskText(extra)) : null,
      h('p', {}, taskText(tr(what.text))),
      what.figure ? (what.figure.kind === 'paper' ? figureNode(what.figure, lang(), 'pic') : h('div', { html: figureSvg(what.figure, lang()) })) : null,
    );
    // The sentences that matter shine on the page itself.
    for (const sentence of this.task?.querySelectorAll('.leaf [data-at]') ?? []) sentence.classList.toggle('look', what.look?.includes(Number(sentence.getAttribute('data-at'))) ?? false);
    this.root.classList.add('helped');
    this.aside = !this.side && innerHeight <= 480;
    // Next to a side card the help continues the column; the right side belongs to the flight.
    if (this.side && this.task) this.task.append(this.help);
    else this.layer.append(this.help);
    this.measure();
  }

  private why(): string | undefined {
    const c = this.flight.challenge;
    const text = c?.options[c.lastWrong]?.why;
    return text ? tr(text) : c?.halfway ? t('halfway') : undefined;
  }

  private showHint(index: number): void {
    const c = this.flight.challenge;
    const what = c?.task.hints[index];
    if (!c || !what) return;
    this.explain(t('hint'), 'bulb', what, '', c.wrong > 0 ? this.why() : undefined);
  }

  private showSolution(): void {
    const c = this.flight.challenge;
    if (c) this.explain(t('solution'), 'check', c.task.solution, 'sol', this.why());
  }

  /** A right answer washes the ink away: the letter is back in its word. */
  private fillIn(): void {
    const task = this.flight.challenge?.task;
    if (task?.figure?.kind !== 'paper' || task.solution.figure?.kind !== 'paper' || !task.figure.lines[0]?.includes('_')) return;
    const whole = figureNode(task.solution.figure, lang(), 'pic');
    whole.classList.add('whole');
    this.task?.querySelector('.pic')?.replaceWith(whole);
  }

  private closeHelp(): void {
    this.help?.remove();
    this.help = null;
    this.root.classList.remove('helped');
    this.aside = false;
    this.cover = null;
  }

  private closeTask(): void {
    this.closeHelp();
    this.root.classList.remove('thinking', 'side');
    this.task?.remove();
    this.task = null;
    this.edge = null;
    this.hintButton = null;
    this.pad?.root.remove();
    this.pad = null;
    this.hooks.input.onType = null;
  }

  // --------------------------------------------------------------------------- number lock

  private openPad(unit?: string): void {
    const out = h('div', { class: 'out' });
    const keys = h('div', { class: 'keys' });
    const add = (label: string | Node, value: string, kind = ''): void => {
      keys.append(h('button', { class: `btn ${kind}`, tabindex: '-1', 'aria-label': value === 'erase' ? '⌫' : value === 'ok' ? t('enter') : value, onclick: () => this.type(value) }, label));
    };
    for (const n of ['1', '2', '3', '4', '5']) add(n, n);
    add(icon('erase'), 'erase', 'ghost');
    for (const n of ['6', '7', '8', '9', '0']) add(n, n);
    add(icon('check'), 'ok', 'gold');
    this.pad = { root: h('div', { class: 'pad panel' }, out, keys), out, value: '' };
    this.pad.root.dataset.unit = unit ?? '';
    this.layer.append(this.pad.root);
    if (this.hooks.input.device === 'gamepad') {
      this.pad.root.classList.add('stick');
      keys.querySelector('button')?.focus();
    }
    this.drawPad();
    this.hooks.input.onType = (key) => {
      if (/^\d$/.test(key)) this.type(key);
      else if (key === 'Backspace' || key === 'Delete') this.type('erase');
      else if (key === 'Enter' || key === ' ') this.type('ok');
      else return false;
      return true;
    };
  }

  /** A gamepad types on the number pad: directions move from key to key, A presses the key. */
  typePad(action: Action): boolean {
    if (!this.pad) return false;
    const { root } = this.pad;
    root.classList.add('stick');
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      moveFocus(root, action);
      this.hooks.sound('ui_move');
      return true;
    }
    if (action !== 'confirm') return false;
    const key = document.activeElement;
    if (key instanceof HTMLElement && root.contains(key)) key.click();
    else root.querySelector<HTMLElement>('.keys button')?.focus();
    return true;
  }

  private drawPad(): void {
    if (!this.pad) return;
    const { out, value, root } = this.pad;
    out.replaceChildren(value, h('span', { class: 'cursor' }), ...(root.dataset.unit ? [h('em', {}, root.dataset.unit)] : []));
  }

  type(key: string): void {
    const { pad, flight } = this;
    const { challenge } = flight;
    if (!pad || !challenge || !TYPING.has(challenge.phase)) return;
    if (key === 'ok') {
      if (pad.value === '') return;
      const misses = challenge.wrong;
      flight.typed(Number(pad.value));
      // Empty at once: the first digit of the next try must not get lost.
      if (challenge.wrong > misses) pad.value = '';
    } else if (key === 'erase') {
      pad.value = pad.value.slice(0, -1);
      this.hooks.sound('key_del');
    } else if (pad.value.length < 5) {
      pad.value = (pad.value + key).replace(/^0+(?=\d)/, '');
      this.hooks.sound('key');
    }
    this.drawPad();
  }

  // ------------------------------------------------------------------------------- lesson

  /** "Jak na to?": two or three steps before the first task of a new kind. Who knows it already may skip it. */
  openLesson(lesson: Lesson, done: () => void): { next(): void } {
    let step = 0;
    const title = h('h2', {}, `${t('lessonTitle')} ${tr(lesson.title)}`);
    const body = h('div', { class: 'step' });
    const dots = h('div', { class: 'dots' });
    const label = h('span', {}, t('next'));
    const show = (): void => {
      const s = lesson.steps[step] as Explanation;
      body.replaceChildren(h('p', {}, taskText(tr(s.text))), ...(s.figure ? [figureNode(s.figure, lang(), 'pic', 1.45)] : []));
      dots.replaceChildren(...lesson.steps.map((_, i) => h('i', { class: i <= step ? 'on' : '' })));
      label.textContent = step === lesson.steps.length - 1 ? t('lessonGo') : t('next');
      this.hooks.readText(s.text);
    };
    const close = (): void => {
      if (!this.lesson) return;
      this.lesson.remove();
      this.lesson = null;
      done();
    };
    const next = (): void => {
      if (step < lesson.steps.length - 1) {
        step++;
        this.hooks.sound('ui_ok');
        show();
      } else close();
    };
    const go = h('button', { class: 'btn gold', 'data-first': true, onclick: next }, label, icon('play'));
    this.lesson = h(
      'div',
      { class: 'screen lesson shade' },
      h('div', { class: 'panel' }, h('div', { class: 'echo' }, face('echo')), h('div', {}, title, body, h('div', { class: 'bar' }, dots, h('span', { class: 'space' }), h('button', { class: 'btn ghost', onclick: close }, t('lessonSkip')), go))),
    );
    this.root.append(this.lesson);
    show();
    go.focus();
    return { next };
  }

  /** A page of the Kniha nocí, to be read in peace before the first question about it. Its title is the last thing to come back. */
  openPage(page: Page, done: () => void): { next(): void } {
    const close = (): void => {
      if (!this.lesson) return;
      this.lesson.remove();
      this.lesson = null;
      done();
    };
    const go = h('button', { class: 'btn gold', 'data-first': true, onclick: close }, h('span', {}, t('pageDone')), icon('play'));
    this.lesson = h(
      'div',
      { class: 'screen lesson reading shade' },
      h('div', { class: 'sheet-of-paper' }, h('h2', { 'aria-label': t('pageUntitled') }, taskText('_ _ _')), leaf(page)),
      h('div', { class: 'bar' }, face('echo'), h('p', {}, t('pageAsk')), go),
    );
    this.root.append(this.lesson);
    go.focus();
    return { next: close };
  }

  get lessonOpen(): boolean {
    return this.lesson !== null;
  }

  dispose(): void {
    clearTimeout(this.speechTimer);
    this.hooks.input.onType = null;
    this.root.remove();
  }
}
