import type { Action, Device, Input } from '../app/input';
import { TYPING } from '../game/judge';
import type { Challenge, FlightEvent } from '../game/types';
import { num } from '../learn/czech';
import { type Page, pageOf } from '../learn/pages';
import type { Explanation, Lesson, SkillId, Task, Text } from '../learn/types';
import type { RoundEvent } from '../round/types';
import { figureNode, h, icon, moveFocus, taskText } from './dom';
import { figureSvg } from './figure';
import { type Cover, sideCard } from './layout';
import { lang, t, tr } from './strings';

/**
 * Everything about a task that is drawn over the picture, for both worlds: the card with the question, explanations, the number
 * pad, lessons, pages to read, words of praise, and who is speaking. The HUD around it adds its own instruments to `root`.
 */

/** Whoever sits in front of a task: a flight of world 1 or a round of world 2. */
export interface Sitter {
  readonly challenge: Challenge | null;
  /** The number that was typed on the pad. */
  typed(value: number): void;
}

export interface BoardHooks {
  input: Input;
  readTask(): void;
  readText(text: Text): void;
  /** Whether the browser has a voice for the language of the game. */
  canRead(): boolean;
  skillName(id: SkillId): string;
  sound(id: string): void;
}

/** What is different in each world. */
export interface BoardStyle {
  /** Classes of the root. */
  kind: string;
  /** Who explains things. */
  teacher: string;
  face(who: string): HTMLElement;
  nameOf(who: string): string;
  villain(who: string): boolean;
  /** What to do in a task, in the words of the device in use. Fingers press no keys. */
  how(c: Challenge, device: Device): (Node | string)[];
  /** So many digits fit on the number pad. */
  digits: number;
  /** Numbers go up to a million here and stand in groups of three. */
  grouped: boolean;
  /** Words around a page that is read in peace. */
  page: { title(): HTMLElement; ask(): string; done(): string };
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

/** What is on the number pad after one more key. Zeros at the front go away, and what does not fit is not taken. */
export function typedOn(value: string, key: string, digits: number): string {
  if (key === 'erase') return value.slice(0, -1);
  return value.length < digits ? (value + key).replace(/^0+(?=\d)/, '') : value;
}

/** The key that comes next on the way to a number: a digit, `erase` after a wrong one, and `ok` when it is complete. */
export function nextKey(value: string, goal: string): string {
  if (value === goal) return 'ok';
  return goal.startsWith(value) ? (goal[value.length] as string) : 'erase';
}

/** Long answers stand on the card, their letters are on whatever is struck. */
function answers(task: Task): HTMLElement | null {
  if (task.mechanic !== 'pick' || !task.options.some(({ text }) => text)) return null;
  return h('ul', { class: 'answers' }, ...task.options.map(({ label, text }) => h('li', {}, h('b', {}, label), h('span', {}, text ? tr(text) : ''))));
}

export class Board {
  readonly root: HTMLElement;
  /** Cards, explanations and the number pad, and the words of whoever speaks. The HUD puts both in their places in the root. */
  readonly layer = h('div');
  readonly speech = h('div', { class: 'speech' });
  /** The card of this task lies at the side. */
  side = false;
  /**
   * Lower edge of the open card in screen coordinates (1 = top, -1 = bottom), so that the camera can
   * keep the actors below it; null without a card or with a card at the side.
   */
  edge: number | null = null;
  /** An explanation covers the left side of the picture (phones), so the action has to move aside. */
  aside = false;
  /** What an explanation covers on larger screens; the action moves aside as far as an answer needs it. */
  cover: Cover | null = null;
  /** Right edge of a card at the side with its buttons, in screen coordinates; null for a card in the middle. */
  beside: number | null = null;
  pad: { root: HTMLElement; out: HTMLElement; value: string } | null = null;
  private task: HTMLElement | null = null;
  private help: HTMLElement | null = null;
  private lesson: HTMLElement | null = null;
  private hintButton: HTMLButtonElement | null = null;
  private speechTimer = 0;
  private lastTask: Challenge | null = null;

  constructor(
    private readonly sitter: Sitter,
    private readonly hooks: BoardHooks,
    private readonly style: BoardStyle,
  ) {
    this.root = h('div', { class: style.kind });
  }

  /** Writes the names of the keys anew. */
  keys(device: Device): void {
    const c = this.sitter.challenge;
    if (!c) return;
    this.task?.querySelector('.note.how')?.replaceChildren(...this.how(c, device));
    this.measure();
  }

  /** How a task is answered. The number pad is the same in both worlds, everything else they say in their own words. */
  private how(c: Challenge, device: Device): (Node | string)[] {
    if (c.task.mechanic !== 'lock') return this.style.how(c, device);
    if (device === 'gamepad') return [t('typePad'), h('span', { class: 'key' }, keyName('dash', device))];
    return device === 'keyboard' ? [t('typeKey')] : [];
  }

  /** What has happened to a task. Everything else is none of its business. */
  handle(event: FlightEvent | RoundEvent): void {
    switch (event.type) {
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
        if (event.phase === 'end') this.closeTask();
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

  toast(text: string, kind = ''): void {
    const same = this.root.querySelector(`.toast${kind.includes('low') ? '.low' : ':not(.low)'}`);
    same?.remove();
    const node = h('div', { class: `toast ${kind}` }, text);
    this.root.append(node);
    setTimeout(() => node.remove(), 1500);
  }

  /** Subtitles with the face of the speaker. */
  say(who: string, text: Text, seconds: number): void {
    const { style } = this;
    clearTimeout(this.speechTimer);
    this.speech.className = `speech on${style.villain(who) ? ' villain' : ''}`;
    this.speech.replaceChildren(style.face(who), h('div', { class: 'words panel' }, h('b', {}, style.nameOf(who)), tr(text)));
    this.speechTimer = window.setTimeout(() => this.speech.classList.remove('on'), seconds * 1000);
  }

  hushSpeech(): void {
    clearTimeout(this.speechTimer);
    this.speech.classList.remove('on');
  }

  // ------------------------------------------------------------------------------- tasks

  /** Call it for every picture. */
  update(): void {
    const c = this.sitter.challenge;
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
        note.replaceChildren(...parts, ...(how ? this.style.how(c, device) : []));
      }
    }
    this.hintButton?.toggleAttribute('disabled', c.solved || c.hints >= c.task.hints.length);
  }

  openTask(c: Challenge): void {
    this.closeTask();
    const { task } = c;
    this.side = sideCard(task, innerWidth / innerHeight);
    const prompt = tr(task.prompt);
    const math = /^[\d\s□·:+−=()\u00a0]+$/.test(prompt) && prompt.length < 26;
    const { device } = this.hooks.input;
    const note = h('div', { class: 'note' });
    if (task.mechanic === 'chain') {
      note.className = 'chain';
      this.fillChain(note, c);
    } else if (task.mechanic === 'lock' || (task.mechanic !== 'hunt' && c.id <= 3)) {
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
    const buttons = this.task?.querySelector<HTMLElement>('.helpers');
    this.beside = this.side && this.task && card && buttons ? (2 * (this.task.offsetLeft + Math.max(card.offsetLeft + card.offsetWidth, buttons.offsetLeft + buttons.offsetWidth))) / innerWidth - 1 : null;
  }

  private fillChain(box: HTMLElement, c: Challenge): void {
    if (c.task.mechanic !== 'chain') return;
    const { task } = c;
    const done = task.rows.slice(0, c.row + (c.phase === 'right' ? 1 : 0)).map((r) => r.options[r.correct] as number);
    box.replaceChildren(...task.given.map((v) => h('span', {}, this.written(v))), ...done.map((v, i) => h('span', { class: i === done.length - 1 ? 'new' : '' }, this.written(v))), h('span', { class: 'ask' }, '?'));
    while (box.children.length > 8) box.firstElementChild?.remove();
  }

  private written(value: number): string {
    return this.style.grouped ? num(value) : String(value);
  }

  private refreshChain(): void {
    const c = this.sitter.challenge;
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
      h('h3', {}, this.style.face(this.style.teacher), icon(name), title),
      extra ? h('p', { class: 'why' }, taskText(extra)) : null,
      h('p', {}, taskText(tr(what.text))),
      what.figure ? (what.figure.kind === 'paper' ? figureNode(what.figure, lang(), 'pic') : h('div', { html: figureSvg(what.figure, lang()) })) : null,
    );
    // The sentences that matter shine on the page itself.
    for (const sentence of this.task?.querySelectorAll('.leaf [data-at]') ?? []) sentence.classList.toggle('look', what.look?.includes(Number(sentence.getAttribute('data-at'))) ?? false);
    this.root.classList.add('helped');
    this.aside = !this.side && innerHeight <= 480;
    // Next to a side card the help continues the column; the right side belongs to the action.
    if (this.side && this.task) this.task.append(this.help);
    else this.layer.append(this.help);
    this.measure();
  }

  private why(): string | undefined {
    const c = this.sitter.challenge;
    const text = c?.options[c.lastWrong]?.why;
    return text ? tr(text) : c?.halfway ? t('halfway') : undefined;
  }

  showHint(index: number): void {
    const c = this.sitter.challenge;
    const what = c?.task.hints[index];
    if (!c || !what) return;
    this.explain(t('hint'), 'bulb', what, '', c.wrong > 0 ? this.why() : undefined);
  }

  showSolution(): void {
    const c = this.sitter.challenge;
    if (c) this.explain(t('solution'), 'check', c.task.solution, 'sol', this.why());
  }

  /** A right answer washes the ink away: the letter is back in its word. */
  private fillIn(): void {
    const task = this.sitter.challenge?.task;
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

  closeTask(): void {
    this.closeHelp();
    this.root.classList.remove('thinking', 'side');
    this.task?.remove();
    this.task = null;
    this.edge = null;
    this.beside = null;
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
      keys.append(h('button', { class: `btn ${kind}`, tabindex: '-1', 'data-key': value, 'aria-label': value === 'erase' ? '⌫' : value === 'ok' ? t('enter') : value, onclick: () => this.type(value) }, label));
    };
    for (const n of ['1', '2', '3', '4', '5']) add(n, n);
    add(icon('erase'), 'erase', 'ghost');
    for (const n of ['6', '7', '8', '9', '0']) add(n, n);
    add(icon('check'), 'ok', 'gold');
    this.pad = { root: h('div', { class: 'pad panel' }, out, keys), out, value: '' };
    this.pad.root.dataset.unit = unit ?? '';
    this.layer.append(this.pad.root);
    if (this.hooks.input.device === 'gamepad') keys.querySelector('button')?.focus();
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
    if (action === 'left' || action === 'right' || action === 'up' || action === 'down') {
      moveFocus(root, action);
      this.hooks.sound('ui_move');
      return true;
    }
    if (action !== 'confirm') return false;
    // The last leap on the way here must not type a digit.
    if (this.sitter.challenge?.phase === 'enter') return true;
    const key = document.activeElement;
    if (key instanceof HTMLElement && root.contains(key)) key.click();
    else root.querySelector<HTMLElement>('.keys button')?.focus();
    return true;
  }

  private drawPad(): void {
    if (!this.pad) return;
    const { out, value, root } = this.pad;
    out.replaceChildren(value && this.written(Number(value)), h('span', { class: 'cursor' }), ...(root.dataset.unit ? [h('em', {}, root.dataset.unit)] : []));
    // After the solution every right answer shines. Here it is the key that comes next.
    const c = this.sitter.challenge;
    const next = c?.solved && c.task.mechanic === 'lock' ? nextKey(value, String(c.task.answer)) : null;
    for (const key of root.querySelectorAll('[data-key]')) key.classList.toggle('next', key.getAttribute('data-key') === next);
  }

  type(key: string): void {
    const { pad, sitter } = this;
    const { challenge } = sitter;
    if (!pad || !challenge || !TYPING.has(challenge.phase)) return;
    if (key === 'ok') {
      if (pad.value === '') return;
      const misses = challenge.wrong;
      sitter.typed(Number(pad.value));
      // Empty at once: the first digit of the next try must not get lost.
      if (challenge.wrong > misses) pad.value = '';
    } else {
      const next = typedOn(pad.value, key, this.style.digits);
      if (key === 'erase') this.hooks.sound('key_del');
      else if (pad.value.length < this.style.digits) this.hooks.sound('key');
      pad.value = next;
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
      h('div', { class: 'panel' }, h('div', { class: 'echo' }, this.style.face(this.style.teacher)), h('div', {}, title, body, h('div', { class: 'bar' }, dots, h('span', { class: 'space' }), h('button', { class: 'btn ghost', onclick: close }, t('lessonSkip')), go))),
    );
    this.root.append(this.lesson);
    show();
    go.focus();
    return { next };
  }

  /** A page to be read in peace before the first question about it. Its title is the last thing to come back. */
  openPage(page: Page, done: () => void): { next(): void } {
    const { page: words, face, teacher } = this.style;
    const close = (): void => {
      if (!this.lesson) return;
      this.lesson.remove();
      this.lesson = null;
      done();
    };
    const go = h('button', { class: 'btn gold', 'data-first': true, onclick: close }, h('span', {}, words.done()), icon('play'));
    this.lesson = h(
      'div',
      { class: 'screen lesson reading shade' },
      h('div', { class: 'sheet-of-paper' }, words.title(), leaf(page)),
      h('div', { class: 'bar' }, face(teacher), h('p', {}, words.ask()), go),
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
