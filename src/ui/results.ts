import type { Card, Rise } from '../app/journey';
import { type BadgeId, badgesFor } from '../game/badges';
import { batOf } from '../game/crew';
import { type ModeId, MODES } from '../game/modes';
import type { FlightResult, HeroId, LevelId } from '../game/types';
import type { SkillId, Text } from '../learn/types';
import { BADGE_DUST, type Pilot } from '../save/save';
import { batName, face, portrait } from './cast';
import { h, icon, photo } from './dom';
import { dust, itemArt, medalSvg, modeIcon, pin } from './drawings';
import { number, t, tr } from './strings';
import { treasureName, treasures } from './treasures';
import { many, prose } from './words';

/**
 * After a flight: what it has brought, one thing after another, and then the good news as big cards. A
 * press of any key finishes what is just going on; nobody has to wait, and nothing gets lost.
 */

export interface ResultView {
  name: Text;
  result: FlightResult;
  /** All stardust of this flight, with what new badges and trials have brought. */
  dust: number;
  record: boolean;
  cards: readonly Card[];
  /** A flight of the map; the night patrol has neither medals nor badges. */
  flight?: { level: LevelId; mode: ModeId; badges: readonly BadgeId[]; newBadges: readonly BadgeId[]; trial: boolean; secret: boolean; stones: number };
  /** The night patrol: what was special, and how many nights in a row. */
  night?: { omen: Text; sign: string; row: number };
  /** What the moon does. */
  moon: string | null;
}

export interface CardHooks {
  pilot: Pilot;
  skillName(id: SkillId): string;
  sound(id: string, options?: { gain?: number; rate?: number }): void;
  /** Says a line at once; `chat`: something of this kind, when nobody speaks. */
  say(id: string): void;
  chat(prefix: string): void;
  read: ((text: Text) => void) | null;
  /** This bat flies from now on. */
  pick(bat: HeroId): void;
  /** To the flight school, and back to where the news was told. */
  school(): void;
}

export interface ResultHooks extends CardHooks {
  /** null = there is nothing to go on to; then the map is the next thing. */
  next: (() => void) | null;
  map(): void;
  again(): void;
  home(): void;
}

/** Things that happen one after another, each some milliseconds after the one before, as long as they can be seen. */
export class Sequence {
  private readonly steps: { wait: number; run: () => void }[] = [];
  private timer = 0;

  constructor(private readonly seen: () => boolean) {}

  add(wait: number, run: () => void): void {
    this.steps.push({ wait, run });
  }

  start(): void {
    const step = this.steps[0];
    if (!step) return;
    this.timer = window.setTimeout(() => {
      if (!this.seen()) return;
      this.steps.shift();
      step.run();
      this.start();
    }, step.wait);
  }

  /** Does everything that is left at once. */
  finish(): void {
    clearTimeout(this.timer);
    for (const step of this.steps.splice(0)) step.run();
  }
}

const METALS = ['bronze', 'silver', 'gold', 'platinum'] as const;

/** The most important button is the last one, and it is chosen. */
function choose(where: HTMLElement, buttons: readonly HTMLElement[]): void {
  where.replaceChildren(...buttons);
  buttons.at(-1)?.focus({ preventScroll: true });
}

/** Cards of good news over whatever is on the screen, one after another. `turn` shows the next one. */
function deck(list: readonly Card[], hooks: CardHooks, done: () => void): { layer: HTMLElement; turn(): void } {
  const layer = h('div', { class: 'cards' });
  const cards = [...list];
  const turn = (): void => {
    const card = cards.shift();
    if (!card) {
      layer.replaceChildren();
      done();
      return;
    }
    const more: HTMLElement[] = [];
    const go = h('div', { class: 'go' });
    layer.replaceChildren(h('div', { class: `panel card-of ${card.kind}` }, ...content(card, hooks, turn, more), go));
    choose(go, [...more, h('button', { class: 'btn', 'data-more': true, onclick: turn }, t('next'), icon('play'))]);
    hooks.sound({ bat: 'join', animal: 'album', page: 'album', feats: 'feat', goods: 'unlock', school: 'gem', skills: 'star' }[card.kind]);
    if (card.kind === 'bat') hooks.say(`crew.${card.bat}`);
    else if (card.kind === 'animal') hooks.chat('album.');
  };
  return { layer, turn };
}

/** Good news without a flight before it. */
export function newsScreen(cards: readonly Card[], hooks: CardHooks, done: () => void): HTMLElement {
  const { layer, turn } = deck(cards, hooks, done);
  const root = h('div', { class: 'screen results center shade' }, layer);
  root.addEventListener('open', turn);
  return root;
}

/** `told`: everything has been seen before, and only what comes next is still to be chosen. */
export function resultsScreen(view: ResultView, hooks: ResultHooks, told = false): HTMLElement {
  const { result, flight, night } = view;
  const { sound } = hooks;
  const run = new Sequence(() => root.isConnected);
  let hurry = false;
  const play = (id: string, options?: { gain?: number; rate?: number }): void => {
    if (!hurry) sound(id, options);
  };

  const points = h('div', { class: 'points' }, '0');
  let counted = false;
  const count = (began: number) => (now: number): void => {
    if (counted) return;
    const k = Math.min(1, Math.max(0, (now - began) / 1100));
    points.textContent = number(result.points * (1 - (1 - k) ** 3));
    if (k < 1) {
      if (k > 0) sound('count', { gain: 0.35 });
      requestAnimationFrame(count(began));
    }
  };
  const total = (): void => {
    counted = true;
    points.textContent = number(result.points);
  };

  /** Appears when its turn comes. */
  const later = <T extends HTMLElement>(node: T): T => {
    node.classList.add('later');
    return node;
  };
  const show = (node: Element | null): void => node?.classList.remove('later');

  const fact = (sign: string | null, value: string | Node, label: string): HTMLElement => h('div', { class: 'fact' }, sign ? icon(sign) : null, h('b', {}, value), h('span', {}, label));
  const stones = flight ? treasures(flight.level, 0) : [];
  const record = view.record ? later(h('div', { class: 'record' }, t('record'))) : null;
  const badges = flight
    ? badgesFor(flight.level).map((b) => {
        const fresh = flight.newBadges.includes(b.id);
        return later(h('div', { class: `won${fresh ? ' new' : ''}${flight.badges.includes(b.id) ? '' : ' missed'}`, 'data-badge': b.id }, pin(b.id, flight.badges.includes(b.id), '', b.sign), h('span', {}, tr(b.name)), fresh ? dust(BADGE_DUST, '+') : null));
      })
    : [];
  const secret = flight?.secret ? later(h('span', { class: 'chip' }, icon('door'), t('secretFound'))) : null;
  const trial = flight?.trial ? later(h('span', { class: 'chip' }, modeIcon(flight.mode), t('trialDone', { name: tr(MODES.find((m) => m.id === flight.mode)?.name ?? view.name) }))) : null;
  const moon = view.moon ? later(h('span', { class: 'chip' }, icon('moonstone'), view.moon)) : null;
  const nights = night ? [h('span', { class: 'chip' }, icon('moonstone'), t('patrolRow', { n: night.row })), h('span', { class: 'chip' }, icon(night.sign), tr(night.omen))] : [];

  const go = h('div', { class: 'go' });
  const { layer, turn } = deck(told ? [] : view.cards, hooks, () => done());
  const root = h(
    'div',
    { class: 'screen results center shade' },
    h(
      'div',
      { class: 'panel' },
      h('h2', {}, tr(view.name)),
      h('div', { class: 'left' }, flight ? h('div', { class: 'medal', html: medalSvg(result.medal) }) : h('div', { class: 'medal lamp' }, icon('lantern')), points, record),
      h(
        'div',
        { class: 'right' },
        h(
          'div',
          { class: 'facts' },
          fact('check', `${result.firstTry}/${result.answers}`, t('resTasks')),
          fact('bug', `${result.bugs}/${result.bugsTotal}`, t('resBugs')),
          flight ? fact(null, h('span', { class: 'moons' }, ...stones), treasureName(flight.level)) : null,
          fact('star', `+${number(view.dust)}`, t('resDust')),
        ),
        badges.length ? h('div', { class: 'badges-won' }, ...badges) : null,
        h('div', { class: 'chips' }, secret, trial, moon, ...nights),
      ),
      go,
    ),
    layer,
  );

  const button = (sign: string, label: string, act: () => void, kind = ''): HTMLElement => h('button', { class: `btn ${kind}`, onclick: act }, icon(sign), label);
  const done = (): void =>
    choose(go, [
      button('home', t('quit'), hooks.home, 'ghost'),
      button('again', t('again'), hooks.again),
      hooks.next ? h('button', { class: 'btn gold', onclick: hooks.next }, t('nextLevel'), icon('play')) : button('map', t('map'), hooks.map, 'gold'),
    ]);

  run.add(700, () => {
    if (hurry) total();
    else requestAnimationFrame(count(performance.now()));
    if (flight) play(`medal_${result.medal}`);
    if (!hurry) hooks.say(flight ? `medal.${METALS[result.medal - 1]}` : 'patrol.end');
  });
  run.add(1200, () => {
    total();
    show(record);
  });
  for (const node of badges) {
    const won = !node.classList.contains('missed');
    run.add(won ? 260 : 60, () => {
      show(node);
      if (won) play('badge', { gain: node.classList.contains('new') ? 1 : 0.45 });
    });
  }
  stones.slice(0, Math.min(3, flight?.stones ?? 0)).forEach((stone) => {
    run.add(180, () => {
      stone.classList.add('on');
      play('gem', { gain: 0.4 });
    });
  });
  for (const node of [secret, trial, moon]) {
    if (!node) continue;
    run.add(350, () => {
      show(node);
      play('mode', { gain: 0.8 });
    });
  }
  if (flight?.newBadges.length) run.add(100, () => hooks.chat('badge.'));
  run.add(view.cards.length ? 900 : 200, () => {
    go.replaceChildren();
    turn();
  });
  /** Everything that is still to come at once, up to the first card. */
  const rush = (): void => {
    hurry = true;
    root.classList.add('hurry');
    total();
    run.finish();
    hurry = false;
  };
  choose(go, [h('button', { class: 'btn', 'data-more': true, onclick: rush }, t('next'), icon('play'))]);
  root.addEventListener('open', told ? rush : () => run.start());
  return root;
}

/** Three stars of a skill, as many lit as there are. */
const starsOf = (rise: Rise): HTMLElement => h('span', { class: 'three' }, ...[0, 1, 2].map((i) => {
  const star = icon('star');
  if (i < rise.stars) star.classList.add('on');
  return star;
}));

/** What is on a card of good news. `more` takes buttons besides the one that leads on. */
function content(card: Card, hooks: CardHooks, turn: () => void, more: HTMLElement[]): (HTMLElement | null)[] {
  const { pilot, read } = hooks;
  switch (card.kind) {
    case 'bat': {
      const bat = batOf(card.bat);
      more.push(
        h('button', { class: 'btn gold', onclick: () => {
          hooks.pick(card.bat);
          turn();
        } }, icon('wing'), t('flyTogether')),
      );
      return [h('h3', {}, t('joined')), portrait(card.bat), h('h2', {}, batName(pilot, card.bat)), h('p', { class: 'species' }, tr(bat.species)), h('p', { class: 'talent' }, icon('star'), h('span', {}, prose(bat.talent)))];
    }
    case 'animal': {
      const { creature } = card;
      if (read) more.push(h('button', { class: 'btn ghost', onclick: () => read(creature.fact) }, icon('speaker'), t('readFact')));
      return [h('h3', {}, t('newAnimal')), photo(`album-${creature.id}`, 'paw'), h('h2', {}, tr(creature.name)), h('p', { class: 'species' }, h('i', {}, creature.latin)), h('p', {}, prose(creature.fact))];
    }
    case 'page':
      return [h('h3', {}, t('pageWhole')), h('span', { class: 'sheet-of-paper small', lang: 'cs' }, h('b', {}, card.page.title.cs), h('i'), h('i'), h('i')), h('p', {}, t('pageKept'))];
    case 'feats':
      return [h('h3', {}, t('newFeats')), h('div', { class: 'list' }, ...card.feats.map((f) => h('div', { class: 'feat done new' }, h('span', { class: 'seal' }, icon('cup')), h('div', {}, h('b', {}, tr(f.name)), h('p', {}, prose(f.text))), h('span', { class: 'prize' }, dust(f.dust, '+')))))];
    case 'goods':
      return [h('h3', {}, t('newGoods')), h('div', { class: 'wares' }, ...card.items.map((item) => h('div', { class: 'item' }, h('div', { class: 'art', html: itemArt(item) }), tr(item.name), dust(item.price))))];
    case 'school':
      more.push(h('button', { class: 'btn gold', onclick: hooks.school }, icon('school'), t('toSchool')));
      return [h('h3', {}, t('newLessons')), face('echo'), h('p', {}, t('newLessonsText', { n: many(card.stones, 'stone') }))];
    case 'skills':
      return [h('h3', {}, t('newStars')), h('div', { class: `list${card.rises.length > 4 ? ' two' : ''}` }, ...card.rises.map((r) => h('div', { class: `skill-up${r.up ? ' up' : ''}` }, icon('sky'), h('b', {}, hooks.skillName(r.skill)), r.up ? h('em', {}, t('levelUp')) : starsOf(r))))];
  }
}
