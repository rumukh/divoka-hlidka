import type { PostCard } from '../app/post-journey';
import type { Rise } from '../app/journey';
import { POST_BADGES, type PostBadgeId } from '../round/badges';
import { colleague, type ColleagueId } from '../round/crew';
import type { DayWeather } from '../round/daily';
import { POST_MODES, type PostModeId } from '../round/modes';
import { type PartId, PARTS, type RoundResult } from '../round/types';
import type { SkillId, Text } from '../learn/types';
import { calledPost, POST_BADGE_NUTS } from '../save/post';
import type { Pilot } from '../save/save';
import { h, icon } from './dom';
import { cost, matePhoto, medalOf, rareStamp, roundPhoto, printed, stampRow } from './post-bits';
import { GLIDER } from './post-door';
import { modeSign, postmark, postPin, wareArt, waxSeal, WEATHER_SIGNS } from './post-drawings';
import { amount, p } from './post-strings';
import { Sequence } from './results';
import { postFace } from './round-cast';
import { postIcon } from './round-icons';
import { number, t, tr } from './strings';
import { prose } from './words';

/**
 * After a round: a letter slides out of its envelope and tells what the round has brought, one thing after another. The medal comes down
 * like a postmark. Then the good news follow as cards. A press of any key finishes what is just going on; nobody has to wait, and nothing
 * gets lost.
 */

export interface PostResultView {
  name: Text;
  result: RoundResult;
  /** All nuts of this round, with what medals, badges and trials have brought. */
  nuts: number;
  record: boolean;
  cards: readonly PostCard[];
  /** A round of the map; the daily mail has neither medals nor badges. */
  round?: { mode: PostModeId; badges: readonly PostBadgeId[]; newBadges: readonly PostBadgeId[]; newStamps: readonly number[]; trial: boolean; hollow: boolean };
  /** The daily mail: the weather, and how many days in a row. */
  daily?: { weather: DayWeather; row: number };
}

export interface PostCardHooks {
  pilot: Pilot;
  skillName(id: SkillId): string;
  sound(id: string, options?: { gain?: number; rate?: number }): void;
  /** Says a line at once; `chat`: something of this kind, when nobody speaks. */
  say(id: string): void;
  chat(prefix: string): void;
  read: ((text: Text) => void) | null;
  /** She carries the mail from now on. */
  pick(who: ColleagueId): void;
  /** To the postal course, and back to where the news was told. */
  course(): void;
}

export interface PostResultHooks extends PostCardHooks {
  /** null = there is nothing to go on to; then the map is the next thing. */
  next: (() => void) | null;
  map(): void;
  again(): void;
  home(): void;
}

const METALS = ['bronze', 'silver', 'gold', 'platinum'] as const;

/** The most important button is the last one, and it is chosen. */
function choose(where: HTMLElement, buttons: readonly HTMLElement[]): void {
  where.replaceChildren(...buttons);
  buttons.at(-1)?.focus({ preventScroll: true });
}

const CARD_SOUNDS: Record<PostCard['kind'], string> = { colleague: 'join', stamp: 'stamp_get', letter: 'letter_get', feats: 'feat', goods: 'unlock', skills: 'star', course: 'post_new', part: 'horn_call' };

/** Cards of good news over whatever is on the screen, one after another. `turn` shows the next one. */
function deck(list: readonly PostCard[], hooks: PostCardHooks, done: () => void): { layer: HTMLElement; turn(): void } {
  const layer = h('div', { class: 'p-cards' });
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
    layer.replaceChildren(h('div', { class: `p-sheet ${card.kind === 'letter' ? 'p-air ' : ''}p-card of-${card.kind}` }, ...content(card, hooks, turn, more), go));
    choose(go, [...more, h('button', { class: 'btn', 'data-more': true, onclick: turn }, t('next'), icon('play'))]);
    hooks.sound(CARD_SOUNDS[card.kind]);
    if (card.kind === 'colleague') hooks.say(`post-crew.${card.who}`);
    else if (card.kind === 'stamp') hooks.chat('post-stamp.');
  };
  return { layer, turn };
}

/** Good news without a round before it. */
export function postNewsScreen(cards: readonly PostCard[], hooks: PostCardHooks, done: () => void): HTMLElement {
  const { layer, turn } = deck(cards, hooks, done);
  const root = h('div', { class: 'screen post p-results p-veil' }, layer);
  root.addEventListener('open', turn);
  return root;
}

/** `told`: everything has been seen before, and only what comes next is still to be chosen. */
export function postResultsScreen(view: PostResultView, hooks: PostResultHooks, told = false): HTMLElement {
  const { result, round, daily } = view;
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

  const fact = (sign: Element | null, value: string | Node, label: string, kind = ''): HTMLElement => h('div', { class: `fact ${kind}` }, sign, h('b', {}, value), h('span', {}, label));
  const stamps = stampRow([]);
  const record = view.record ? later(h('div', { class: 'record' }, t('record'))) : null;
  const medal = round ? later(h('div', { class: 'award' }, medalOf(result.medal), h('span', { class: 'metal' }, t(`medal${result.medal}` as 'medal1')))) : h('div', { class: 'award weather' }, h('span', { class: 'sun' }, postIcon(WEATHER_SIGNS[(daily as NonNullable<typeof daily>).weather.id])));
  const badges = round
    ? POST_BADGES.map((b) => {
        const fresh = round.newBadges.includes(b.id);
        const won = round.badges.includes(b.id);
        return later(h('div', { class: `won${fresh ? ' new' : ''}${won ? '' : ' missed'}` }, postPin(b.id, won), h('span', {}, tr(b.name)), fresh ? cost(POST_BADGE_NUTS, '+') : null));
      })
    : [];
  const chip = (sign: Element, text: string): HTMLElement => h('span', { class: 'chip' }, sign, text);
  const hollow = round?.hollow ? later(chip(postIcon('hollow'), p('hollowFound'))) : null;
  const trial = round?.trial ? later(chip(postIcon(modeSign(round.mode)), t('trialDone', { name: tr(POST_MODES.find((m) => m.id === round.mode)?.name ?? view.name) }))) : null;
  const days = daily ? [chip(postIcon('calendar'), p('dailyRow', { n: daily.row })), chip(postIcon(WEATHER_SIGNS[daily.weather.id]), tr(daily.weather.name))] : [];

  const go = h('div', { class: 'go' });
  const { layer, turn } = deck(told ? [] : view.cards, hooks, () => done());
  const letter = h(
    'div',
    { class: 'p-sheet p-air report' },
    h('span', { class: 'cancel', html: postmark(p('office').toUpperCase(), '♥', p('world').toUpperCase(), { waves: true }) }),
    h('div', { class: 'top' }, h('small', {}, tr(view.name)), h('h2', {}, p('done'))),
    h('div', { class: 'left' }, medal, points, record),
    h(
      'div',
      { class: 'right' },
      h(
        'div',
        { class: 'facts' },
        fact(icon('check'), `${result.firstTry}/${result.answers}`, t('resTasks'), 'tasks'),
        fact(postIcon('letter'), `${result.letters}/${result.lettersAll}`, p('resLetters'), result.lettersAll > 0 && result.letters >= result.lettersAll ? 'full' : ''),
        round ? fact(null, stamps, p('rareStamps'), 'stamps') : null,
        fact(postIcon('nut'), `+${number(view.nuts)}`, p('resNuts')),
      ),
      badges.length ? h('div', { class: 'badges-won' }, ...badges) : null,
      h('div', { class: 'chips' }, hollow, trial, ...days),
    ),
    go,
  );
  const root = h('div', { class: 'screen post p-results' }, h('div', { class: 'p-envelope', 'aria-hidden': 'true' }, h('i', { class: 'inside' }), h('i', { class: 'flap' })), letter, layer);

  const button = (sign: string, label: string, act: () => void, kind = ''): HTMLElement => h('button', { class: `btn ${kind}`, onclick: act }, icon(sign), label);
  const done = (): void =>
    choose(go, [
      button('home', t('quit'), hooks.home, 'ghost'),
      button('again', t('again'), hooks.again, 'ghost'),
      ...(hooks.next ? [button('map', t('map'), hooks.map), h('button', { class: 'btn gold', onclick: hooks.next }, p('nextRound'), icon('play'))] : [button('map', t('map'), hooks.map, 'gold')]),
    ]);

  run.add(900, () => {
    if (hurry) total();
    else requestAnimationFrame(count(performance.now()));
    if (!round && !hurry) hooks.say('post-daily.end');
  });
  run.add(1150, () => {
    total();
    show(medal);
    if (round) {
      play('stamp_postmark', { gain: 0.9 });
      play(`medal_${result.medal}`);
      if (!hurry) {
        letter.classList.add('thump');
        hooks.say(`post-medal.${METALS[result.medal - 1]}`);
      }
    }
  });
  if (record) run.add(420, () => show(record));
  if (round) {
    result.found.slice(0, 3).forEach((i) => {
      run.add(220, () => {
        stamps.children[i]?.classList.add('on');
        play('stamp_get', { gain: round.newStamps.includes(i) ? 0.8 : 0.35 });
      });
    });
  }
  for (const node of badges) {
    const won = !node.classList.contains('missed');
    run.add(won ? 260 : 60, () => {
      show(node);
      if (won) play('badge', { gain: node.classList.contains('new') ? 1 : 0.45 });
    });
  }
  for (const node of [hollow, trial]) {
    if (!node) continue;
    run.add(350, () => {
      show(node);
      play('mode', { gain: 0.8 });
    });
  }
  if (round?.newBadges.length) run.add(100, () => hooks.chat('post-badge.'));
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
  root.addEventListener('open', () => {
    if (told) rush();
    else {
      sound('post_envelope');
      run.start();
    }
  });
  return root;
}

/** Three stars of a skill, as many lit as there are. */
const starsOf = (rise: Rise): HTMLElement => h('span', { class: 'three' }, ...[0, 1, 2].map((i) => {
  const star = icon('star');
  if (i < rise.stars) star.classList.add('on');
  return star;
}));

const PART_DONE: Record<PartId, 'partWoods' | 'partStreets' | 'partPeaks' | 'partTrackers'> = { woods: 'partWoods', streets: 'partStreets', peaks: 'partPeaks', trackers: 'partTrackers' };

/** What is on a card of good news. `more` takes buttons besides the one that leads on. */
function content(card: PostCard, hooks: PostCardHooks, turn: () => void, more: HTMLElement[]): (HTMLElement | null)[] {
  const { pilot, read } = hooks;
  switch (card.kind) {
    case 'colleague': {
      const mate = colleague(card.who);
      more.push(
        h('button', { class: 'btn gold', onclick: () => {
          hooks.pick(card.who);
          turn();
        } }, icon('paw'), p('goTogether')),
      );
      return [h('h3', {}, p('joined')), printed(matePhoto(card.who), 'portrait'), h('h2', {}, calledPost(pilot, card.who)), h('p', { class: 'species' }, tr(mate.species)), h('p', { class: 'talent' }, icon('star'), h('span', {}, prose(mate.talent)))];
    }
    case 'stamp': {
      const { stamp } = card;
      if (read) more.push(h('button', { class: 'btn ghost', onclick: () => read({ cs: `${stamp.name.cs}. ${stamp.fact.cs}`, en: `${stamp.name.en}. ${stamp.fact.en}` }) }, icon('speaker'), t('readFact')));
      return [h('h3', {}, p('newStamp')), rareStamp(stamp, true), h('h2', {}, tr(stamp.name)), h('p', {}, prose(stamp.fact))];
    }
    case 'letter':
      return [h('h3', {}, p('letterRead')), h('span', { class: 'p-note-paper', lang: 'cs' }, h('b', {}, card.page.title.cs), h('i'), h('i'), h('i'), h('span', { class: 'wax', html: waxSeal() })), h('p', {}, p('letterKept'))];
    case 'feats':
      return [h('h3', {}, t('newFeats')), h('div', { class: 'list' }, ...card.feats.map((f) => h('div', { class: 'p-feat done' }, h('span', { class: 'rosette' }, icon('cup')), h('div', {}, h('b', {}, tr(f.name)), h('p', {}, prose(f.text))), h('span', { class: 'prize' }, cost(f.nuts, '+')))))];
    case 'goods':
      return [h('h3', {}, t('newGoods')), h('div', { class: 'wares' }, ...card.items.map((item) => h('div', { class: 'p-ware' }, wareArt(item), h('b', {}, tr(item.name)), cost(item.price))))];
    case 'course':
      more.push(h('button', { class: 'btn gold', onclick: hooks.course }, postIcon('course'), p('toCourse')));
      return [h('h3', {}, p('courseCalls')), postFace('razitko'), h('p', {}, p('courseEnough', { n: amount(card.stamps, 'haveStamp') }))];
    case 'skills':
      return [h('h3', {}, t('newStars')), h('div', { class: `list${card.rises.length > 4 ? ' two' : ''}` }, ...card.rises.map((r) => h('div', { class: `skill-up${r.up ? ' up' : ''}` }, icon('sky'), h('b', {}, hooks.skillName(r.skill)), r.up ? h('em', {}, t('levelUp')) : starsOf(r))))];
    case 'part': {
      const part = PARTS.find(({ id }) => id === card.part) as (typeof PARTS)[number];
      const next = PARTS[PARTS.indexOf(part) + 1];
      return [
        h('h3', {}, tr(part.name)),
        h('div', { class: 'three-stamps' }, ...part.rounds.map((id) => printed(roundPhoto(id), 'place')), h('span', { class: 'glider', html: `<svg viewBox="6 3 88 95" aria-hidden="true"><path d="${GLIDER}" fill="#1d3574"/></svg>` })),
        h('h2', {}, p(PART_DONE[card.part])),
        next ? h('p', {}, p('partNext', { name: tr(next.name) })) : null,
      ];
    }
  }
}
