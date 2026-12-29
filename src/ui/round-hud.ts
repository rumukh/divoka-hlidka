import type { Action, Device } from '../app/input';
import type { Challenge } from '../game/types';
import { EXPRESS_TIME, type Round } from '../round/round';
import type { RoundEvent, Tip } from '../round/types';
import { Board, type BoardHooks, keyName } from './board';
import { h, icon } from './dom';
import { POST_VILLAINS, postFace, postName } from './round-cast';
import { RoundGauges, type RoundHeads } from './round-gauges';
import { postIcon, STAMP_EDGE } from './round-icons';
import { type RoundWord, w } from './round-words';
import { number, t } from './strings';

/** Everything drawn over the picture during a round of world 2. What belongs to a task is on the board (`board.ts`). */

/** A place on the screen, 0 to 1 from the left and from the top. Not in `front`: it lies behind the camera. */
export interface Spot {
  x: number;
  y: number;
  front: boolean;
}

export interface RoundHudHooks extends BoardHooks, RoundHeads {
  /** Another way to walk, or the weather of the day. */
  sign: { icon: Element; name: string } | null;
  /** Where a place of the way can be seen. */
  spot(s: number, x: number, y: number): Spot;
}

/** Seconds for which a tip stays; the one for running counts only while she runs. */
const TIP = { run: 1.6, jump: 10, glide: 12, climb: 10, throw: 12, hide: 10, express: 4, ride: 6 } as const satisfies Record<Tip, number>;
/** The button that a tip is about. */
const BUTTON: Partial<Record<Tip, Action>> = { jump: 'dash', glide: 'dash', throw: 'echo', express: 'turbo' };
/** So long the jay shows the way, in seconds. */
const SHOWN = 6;
const HOW: Partial<Record<Challenge['task']['mechanic'], [RoundWord, RoundWord]>> = {
  pick: ['howBox', 'howBoxTouch'],
  gates: ['howDoor', 'howDoorTouch'],
  tunnel: ['howLog', 'howLogTouch'],
  hunt: ['howLetters', 'howLettersTouch'],
};

const clamp = (v: number, a: number, b: number): number => Math.min(b, Math.max(a, v));

export class RoundHud {
  readonly root: HTMLElement;
  readonly board: Board;
  private readonly gauges: RoundGauges;
  private readonly nuts = h('span', {}, '0');
  private readonly nutBox = h('div', { class: 'count nuts', 'aria-label': w('nuts') }, postIcon('nut'), this.nuts);
  private readonly letters = h('span', {}, '0');
  private readonly letterBox: HTMLElement;
  private readonly stamps = h('div', { class: 'stones stamps', 'aria-label': w('stamps') });
  private readonly combo = h('div', { class: 'combo' });
  private readonly fill = h('i');
  private readonly me: HTMLElement;
  /** Letterboxes and hollows along the line of progress. */
  private readonly stops: HTMLElement[] = [];
  private readonly hollows: { secret: number; node: HTMLElement }[] = [];
  private readonly abilities = h('div', { class: 'abilities' });
  private readonly buttons: Readonly<Record<'dash' | 'echo' | 'turbo', HTMLButtonElement>>;
  private readonly cones = h('b', { class: 'number' });
  private readonly ring: SVGCircleElement;
  private readonly aim = h('div', { class: 'aim' });
  private readonly guide: HTMLElement;
  private readonly stick = h('div', { class: 'stick' }, h('i'));
  private wayTo: { s: number; x: number; y: number; left: number } | null = null;
  private tip: { node: HTMLElement; kind: Tip; left: number } | null = null;
  /** A tip that waits for the end of the task. */
  private later: Tip | null = null;
  private readonly shown = { nuts: -1, letters: -1, stamps: -1, cones: -1 };
  private now = 0;

  constructor(
    private readonly round: Round,
    private readonly hooks: RoundHudHooks,
    onPause: () => void,
  ) {
    const { input } = hooks;
    this.board = new Board(round, hooks, {
      kind: 'hud post',
      teacher: 'razitko',
      face: postFace,
      nameOf: postName,
      villain: (who) => POST_VILLAINS.has(who),
      how: (c, device) => this.how(c, device),
      digits: 7,
      grouped: true,
      page: { title: () => h('h2', {}, w('pageTitle')), ask: () => w('pageAsk'), done: () => t('pageDone') },
    });
    this.gauges = new RoundGauges(round, hooks, () => input.device);
    this.letterBox = h('div', { class: 'count letters', 'aria-label': w('letters') }, postIcon('letter'), h('span', {}, this.letters, h('small', {}, ` / ${round.lettersAll}`)));
    const button = (action: 'dash' | 'echo' | 'turbo', name: RoundWord, sign: string, kind: string): HTMLButtonElement =>
      h('button', { class: `ability ${kind}`, 'aria-label': w(name), tabindex: '-1', onpointerdown: (e: PointerEvent) => {
        e.preventDefault();
        e.stopPropagation();
        input.press(action, e.pointerId);
      } }, postIcon(sign));
    this.buttons = { dash: button('dash', 'jump', 'jump', 'jump'), echo: button('echo', 'throw', 'cone', 'throw'), turbo: button('turbo', 'express', 'express', 'express') };
    this.buttons.echo.append(this.cones);
    this.buttons.turbo.insertAdjacentHTML('afterbegin', '<svg class="ring" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" stroke-dasharray="289" stroke-dashoffset="289"/></svg>');
    this.ring = this.buttons.turbo.querySelector('circle') as SVGCircleElement;
    this.abilities.append(this.buttons.echo, this.buttons.turbo, this.buttons.dash);
    this.aim.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true"><circle class="under" cx="24" cy="24" r="19"/><circle class="over" cx="24" cy="24" r="19"/></svg>';
    this.aim.append(h('span', { class: 'key' }));
    this.guide = h('div', { class: 'guide' }, h('i'), h('span', { class: 'bird' }, postIcon('jay')), h('b', {}, w('thisWay')));
    this.me = h('div', { class: 'me' }, hooks.head('hero'));
    this.root = this.board.root;
    this.root.append(
      this.gauges.danger,
      this.aim,
      this.guide,
      h('div', { class: 'counts' }, this.nutBox, this.letterBox, this.gauges.shields, this.combo),
      this.gauges.pops,
      this.drawTrack(),
      this.gauges.bar,
      h(
        'div',
        { class: 'corner' },
        hooks.sign ? h('span', { class: 'mode-sign', title: hooks.sign.name, 'aria-label': hooks.sign.name }, hooks.sign.icon) : null,
        this.stamps,
        h('button', { class: 'btn round pause', 'aria-label': t('pause'), tabindex: '-1', onclick: onPause }, icon('pause')),
      ),
      this.stick,
      this.board.layer,
      this.board.speech,
      this.abilities,
      this.gauges.net,
    );
    this.keys(input.device);
  }

  /** The line of progress: a mark for everybody who waits, and one for the hollow that lies somewhere there. */
  private drawTrack(): HTMLElement {
    const { round, stops, hollows } = this;
    const main = round.ways[0] as (typeof round.ways)[number];
    const { path } = main.land;
    const track = h('div', { class: 'track' }, h('span', { class: 'line' }, this.fill));
    const mark = (s: number, sign: string): HTMLElement => {
      const node = h('b', { class: sign, style: { left: `${(s / path.length) * 100}%` } }, postIcon(sign));
      track.append(node);
      return node;
    };
    for (const { s, secret } of main.hollows) hollows.push({ secret, node: mark(s, 'hollow') });
    round.def.stretches.forEach(({ stop }, i) => {
      if (!stop) return;
      stops.push(mark((path.starts[i] as number) + (stop.at ?? 14), 'letterbox'));
    });
    track.append(this.me);
    return track;
  }

  /** Writes the names of the keys under the buttons. */
  keys(device: Device): void {
    if (this.tip) this.tip.node.replaceChildren(...this.tipParts(this.tip.kind));
    this.board.keys(device);
    for (const [action, node] of Object.entries(this.buttons) as [Action, HTMLButtonElement][]) {
      node.querySelector('.key')?.remove();
      if (device !== 'touch') node.append(h('span', { class: 'key' }, keyName(action, device)));
    }
    const key = this.aim.querySelector('.key') as HTMLElement;
    key.textContent = device === 'touch' ? '' : keyName('echo', device);
  }

  // ------------------------------------------------------------------------------ frame

  update(now: number): void {
    const { round, shown } = this;
    const dt = clamp((now - this.now) / 1000, 0, 0.1);
    this.now = now;
    if (round.nuts !== shown.nuts) {
      if (shown.nuts >= 0) this.bump(this.nutBox, round.nuts > shown.nuts ? 'bump' : 'loss');
      shown.nuts = round.nuts;
      this.nuts.textContent = number(round.nuts);
    }
    if (round.letters !== shown.letters) {
      if (shown.letters >= 0) this.bump(this.letterBox);
      shown.letters = round.letters;
      this.letters.textContent = String(round.letters);
      this.letterBox.classList.toggle('whole', round.letters > 0 && round.letters === round.lettersAll);
    }
    if (round.stamps !== shown.stamps) this.drawStamps();
    if (round.cones !== shown.cones) {
      if (round.cones > shown.cones && shown.cones >= 0) this.bump(this.buttons.echo);
      shown.cones = round.cones;
      this.cones.textContent = String(round.cones);
      this.buttons.echo.classList.toggle('none', round.cones === 0);
    }
    this.progress();
    this.gauges.update(dt);
    this.combo.classList.toggle('on', round.multiplier > 1 && !round.challenge);
    if (round.multiplier > 1) this.combo.textContent = t('combo', { n: round.multiplier });
    const { express, charge } = round;
    this.buttons.turbo.classList.toggle('full', charge >= 1 && express <= 0);
    this.buttons.turbo.classList.toggle('runs', express > 0);
    this.ring.style.strokeDashoffset = String(289 * (1 - (express > 0 ? express / (EXPRESS_TIME * round.perks.express) : charge)));
    // During a task only fingers need the big button, and never above the number pad.
    this.abilities.classList.toggle('away', round.challenge !== null && (this.hooks.input.device !== 'touch' || this.board.pad !== null));
    this.countTip(dt);
    this.showWay(dt);
    this.showAim();
    this.showStick();
    this.board.update();
  }

  /** A hollow leads away from the line of progress, and back to the same place. */
  private progress(): void {
    const { round } = this;
    if (round.way !== 0) return;
    const { s } = round.body;
    const at = `${clamp(s / round.path.length, 0, 1) * 100}%`;
    this.fill.style.width = at;
    this.me.style.left = at;
    // The round knows best who has got his letter: she may still hang in the air above somebody who waits.
    const last = this.stops.length - (round.ways[0] as (typeof round.ways)[number]).stops.length - 1;
    this.stops.forEach((node, i) => {
      node.classList.toggle('now', i === last && round.busy);
      node.classList.toggle('on', i < last || (i === last && !round.busy));
    });
    for (const { secret, node } of this.hollows) node.classList.toggle('on', round.secrets.includes(secret));
  }

  /** Those that were found have their colours, the others are only an edge: so one can see which of them is missing. */
  private drawStamps(): void {
    const { round, shown, stamps } = this;
    const { found } = round.result();
    const before = shown.stamps;
    shown.stamps = round.stamps;
    stamps.replaceChildren(
      ...[0, 1, 2].map((i) => {
        const sign = postIcon('stamp');
        if (found.includes(i)) sign.classList.add('on');
        else sign.innerHTML = `<path d="${STAMP_EDGE}"/>`;
        return sign;
      }),
    );
    if (before >= 0) this.bump(stamps);
  }

  private bump(node: HTMLElement, how = 'bump'): void {
    node.classList.remove('bump', 'loss');
    void node.offsetWidth;
    node.classList.add(how);
  }

  /** What a cone would fly at. */
  private showAim(): void {
    const { round, aim } = this;
    const { target } = round;
    const spot = target && round.cones > 0 && !round.challenge ? this.hooks.spot(target.s, target.x, target.y) : null;
    aim.classList.toggle('on', spot !== null && spot.front);
    aim.classList.toggle('foe', target?.what === 'foe');
    if (spot?.front) aim.style.transform = place(spot);
  }

  /** The jay shows the next place: above it, or at the edge of the picture when it lies outside. */
  private showWay(dt: number): void {
    const { round, guide, wayTo } = this;
    if (!wayTo) return;
    wayTo.left -= dt;
    const { body } = round;
    if (wayTo.left <= 0 || round.challenge || Math.hypot(body.s - wayTo.s, body.x - wayTo.x, (body.y - wayTo.y) / 2) < 2.4) {
      this.wayTo = null;
      guide.classList.remove('on');
      return;
    }
    const spot = this.hooks.spot(wayTo.s, wayTo.x, wayTo.y + 1.4);
    const inside = spot.front && spot.x > 0.07 && spot.x < 0.93 && spot.y > 0.42 && spot.y < 0.9;
    const turn = inside ? Math.PI / 2 : atEdge(spot);
    guide.classList.add('on');
    guide.classList.toggle('there', inside);
    guide.classList.toggle('low', !inside && Math.sin(turn) > 0.3);
    guide.style.transform = place(spot);
    guide.style.setProperty('--turn', `${turn}rad`);
  }

  /** A ring under the finger that steers, and where to put it. */
  private showStick(): void {
    const { input } = this.hooks;
    const { stick, round } = this;
    const on = input.device === 'touch' && !round.challenge;
    stick.classList.toggle('on', on);
    if (!on) return;
    const { finger } = input;
    stick.classList.toggle('held', finger !== null);
    const knob = stick.firstElementChild as HTMLElement;
    if (!finger) {
      stick.style.cssText = '';
      knob.style.transform = '';
      return;
    }
    stick.style.left = `${finger.x}px`;
    stick.style.top = `${finger.y}px`;
    stick.style.setProperty('--reach', `${finger.reach}px`);
    knob.style.transform = `translate(${finger.dx.toFixed(1)}px, ${finger.dy.toFixed(1)}px)`;
  }

  // ----------------------------------------------------------------------------- events

  handle(event: RoundEvent): void {
    this.gauges.handle(event);
    this.board.handle(event);
    const { round, board } = this;
    switch (event.type) {
      case 'combo':
        this.bump(this.combo);
        break;
      case 'letter':
        board.toast(event.count === round.lettersAll ? w('lettersWhole') : w('letterFound', { n: event.count, all: round.lettersAll }), event.count === round.lettersAll ? '' : 'low');
        break;
      case 'stamp':
        board.toast(w('stampFound'));
        board.toast(event.count === 3 ? w('stampsWhole') : w('stampCount', { n: event.count }), 'low');
        break;
      case 'door':
        if (event.phase === 'enter') this.banner(w('hollow'), postIcon('hollow'));
        break;
      case 'race':
        if (event.phase === 'start') this.banner(w('race'), icon('flag'));
        break;
      case 'chase':
        if (event.phase === 'start') this.banner(w('run'), postIcon('run'), 'alarm');
        break;
      case 'way':
        this.wayTo = { s: event.s, x: event.x, y: event.y, left: SHOWN };
        break;
      case 'carry':
        if (this.wayTo) this.wayTo.left = 0;
        break;
      case 'charged':
        // In the middle of a task it waits.
        if (round.challenge) this.later = 'express';
        else this.showTip('express');
        break;
      case 'tip':
        this.showTip(event.tip);
        break;
      // Understood: a tip has done its work.
      case 'jump':
        if (!event.bounce) this.understood('jump');
        break;
      case 'glide':
      case 'climb':
      case 'hide':
        if (event.on) this.understood(event.type, 1.4);
        break;
      case 'throw':
        this.understood('throw');
        break;
      case 'express':
        this.understood('express');
        break;
      case 'challenge':
        if (event.phase === 'start') this.hideTip();
        if (event.phase === 'end') {
          if (this.later) this.showTip(this.later);
          this.later = null;
        }
        break;
      default:
        break;
    }
  }

  /** A great moment: large, and only for a while. */
  private banner(text: string, sign: Element, kind = ''): void {
    this.root.querySelector('.banner')?.remove();
    const node = h('div', { class: `banner ${kind}` }, sign, h('b', {}, text));
    this.root.append(node);
    setTimeout(() => node.remove(), 2600);
  }

  // ------------------------------------------------------------------------------- tips

  private showTip(kind: Tip): void {
    this.hideTip();
    const node = h('div', { class: `tip panel ${kind}` }, ...this.tipParts(kind));
    this.tip = { node, kind, left: TIP[kind] };
    this.root.append(node);
    const action = BUTTON[kind];
    if (action) this.buttons[action as 'dash'].classList.add('wanted');
  }

  private countTip(dt: number): void {
    const { tip, round } = this;
    if (!tip || (tip.kind === 'run' && Math.hypot(round.steerX, round.steerY) < 0.35)) return;
    tip.left -= dt;
    if (tip.left <= 0) this.hideTip();
  }

  private understood(kind: Tip, left = 0.6): void {
    if (this.tip?.kind === kind) this.tip.left = Math.min(this.tip.left, left);
  }

  private hideTip(): void {
    this.tip?.node.remove();
    this.tip = null;
    this.abilities.querySelector('.wanted')?.classList.remove('wanted');
  }

  private tipParts(kind: Tip): (Node | string)[] {
    const { device } = this.hooks.input;
    const key = (name: string): HTMLElement => h('span', { class: 'key' }, name);
    // Fingers press no keys: they see the button itself.
    const press = (action: 'dash' | 'echo' | 'turbo', sign: string): HTMLElement => (device === 'touch' ? h('span', { class: 'touch' }, postIcon(sign)) : key(keyName(action, device)));
    switch (kind) {
      case 'run':
        if (device === 'gamepad') return [postIcon('run'), w('tipRunPad')];
        if (device === 'touch') return [postIcon('run'), w('tipRunTouch')];
        if (device === 'mouse') return [postIcon('run'), w('tipRunMouse')];
        return [postIcon('run'), w('tipRunKeys'), h('span', { class: 'arrows' }, ...['←', '↑', '↓', '→'].map(key)), t('tipSteerMouse')];
      case 'jump':
        return [postIcon('jump'), w('tipJump'), press('dash', 'jump'), h('small', {}, w('tipJumpMore'))];
      case 'glide':
        return [postIcon('glide'), w('tipGlide'), press('dash', 'jump')];
      case 'climb':
        return [postIcon('climb'), w('tipClimb')];
      case 'throw':
        return [postIcon('cone'), w('tipThrow'), press('echo', 'cone')];
      case 'hide':
        return [postIcon('hide'), w('tipHide')];
      case 'express':
        return [postIcon('express'), w('tipExpress'), press('turbo', 'express')];
      case 'ride':
        return [postIcon('run'), w('tipRide')];
    }
  }

  /** What to do in a task, in the words of the device in use. */
  private how(c: Challenge, device: Device): (Node | string)[] {
    const words = HOW[c.task.mechanic];
    if (!words) return [];
    return device === 'touch' ? [w(words[1])] : [w(words[0]), h('span', { class: 'key' }, keyName('dash', device))];
  }

  dispose(): void {
    this.board.dispose();
  }
}

/** Moves a place that cannot be seen to the edge of the picture, between the instruments. Returns the direction in which it lies. */
export function atEdge(spot: Spot, wide = innerWidth / innerHeight): number {
  const { x, y, front } = spot;
  // Behind the camera everything is upside down, and there is only one way: back.
  const dx = (x - 0.5) * wide * (front ? 1 : -1);
  const dy = front ? y - 0.55 : Math.max(0.3, 0.55 - y);
  const k = Math.min((0.42 * wide) / Math.max(1e-4, Math.abs(dx)), (dy > 0 ? 0.16 : 0.22) / Math.max(1e-4, Math.abs(dy)));
  spot.x = 0.5 + (dx * k) / wide;
  spot.y = 0.55 + dy * k;
  return Math.atan2(dy, dx);
}

const place = ({ x, y }: Spot): string => `translate(${(x * innerWidth).toFixed(1)}px, ${(y * innerHeight).toFixed(1)}px)`;
