import { rowBonus, rowToday } from '../app/post-journey';
import { expressTime, POST_BADGES } from '../round/badges';
import { colleague, type ColleagueId } from '../round/crew';
import type { DailyRound } from '../round/daily';
import { POST_MODES, type PostModeId } from '../round/modes';
import { ROUNDS } from '../round/rounds';
import { stampsOf } from '../round/stamps';
import { type RoundDef, type RoundId, roundNumber } from '../round/types';
import type { SkillId } from '../learn/types';
import { calledPost, type PostPause } from '../save/post';
import type { Pilot } from '../save/save';
import { h, icon } from './dom';
import { cost, desk, matePhoto, medalOf, nutPurse, printed, rareStamp, roundPhoto, topBar } from './post-bits';
import { modeSign, postmark, postPin, WEATHER_SIGNS } from './post-drawings';
import { roundName } from './post-map';
import { amount, dayName, p } from './post-strings';
import { postIcon } from './round-icons';
import { number, t, tr } from './strings';
import { prose } from './words';

/** The last look before a round: an opened letter that tells what the way is like, what can be won, how to go and who carries the mail. */

export interface BriefingActions {
  /** `resume`: goes on where the round was broken off. */
  walk(mode: PostModeId, resume: boolean): void;
  /** Somebody else carries the mail. */
  pick(who: ColleagueId): void;
  sound(id: string): void;
  back(): void;
}

/** Quick change among those who have joined. Alone, nobody has to choose. */
function carriers(pilot: Pilot, actions: Pick<BriefingActions, 'pick' | 'sound'>): HTMLElement | null {
  const { post } = pilot;
  if (post.crew.length < 2) return null;
  const row = h('div', { class: 'p-mates' });
  const talent = h('p', { class: 'talent' });
  const draw = (): void => {
    talent.replaceChildren(h('b', {}, `${calledPost(pilot)}: `), prose(colleague(post.who).talent));
    for (const button of row.children) {
      const on = button.getAttribute('data-who') === post.who;
      button.classList.toggle('on', on);
      button.setAttribute('aria-pressed', String(on));
    }
  };
  row.append(
    ...post.crew.map((who) =>
      h('button', { class: 'p-mate', 'data-who': who, 'aria-label': calledPost(pilot, who), onclick: () => {
        actions.pick(who);
        actions.sound('ui_move');
        draw();
      } }, matePhoto(who)),
    ),
  );
  draw();
  return h('div', { class: 'choice' }, h('h3', {}, p('whoCarries')), row, talent);
}

/** The ways to walk once more, each with what it is like and what it brings. */
function ways(pilot: Pilot, id: RoundId, chosen: PostModeId, pick: (mode: PostModeId) => void): HTMLElement | null {
  const r = pilot.post.rounds[id];
  if (!r?.medal) return null;
  const text = h('p', { class: 'talent' });
  const buttons = (['normal', ...POST_MODES.map((m) => m.id)] as PostModeId[]).map((mode) => {
    const info = POST_MODES.find((m) => m.id === mode);
    const done = info !== undefined && r.modes.includes(info.id);
    return h(
      'button',
      { class: 'btn way-to', 'data-mode': mode, onclick: () => {
        pick(mode);
        draw(mode);
      } },
      postIcon(modeSign(mode)),
      info ? tr(info.name) : t('modeNormal'),
      done ? icon('check') : null,
    );
  });
  const draw = (mode: PostModeId): void => {
    const info = POST_MODES.find((m) => m.id === mode);
    for (const b of buttons) {
      b.classList.toggle('on', b.dataset.mode === mode);
      b.classList.toggle('ghost', b.dataset.mode !== mode);
    }
    const [before, after] = t('modePrize').split('{n}') as [string, string];
    const prize = info ? (r.modes.includes(info.id) ? [' ', h('b', {}, t('modeDone'))] : [' ', before, cost(info.nuts), after]) : [];
    text.replaceChildren(info ? prose(info.text) : p('sameWay'), ...prize);
  };
  draw(chosen);
  return h('div', { class: 'choice' }, h('h3', {}, p('howToGo')), h('div', { class: 'ways' }, ...buttons), text);
}

export function postBriefingScreen(pilot: Pilot, id: RoundId, pause: PostPause | null, skillName: (id: SkillId) => string, actions: BriefingActions): HTMLElement {
  const round = ROUNDS[id] as RoundDef;
  const r = pilot.post.rounds[id];
  let mode: PostModeId = pause?.mode ?? 'normal';
  const badges = POST_BADGES.map((b) => {
    const have = r?.badges.includes(b.id) ?? false;
    const soFar = b.id === 'express' && !have && r?.air ? ` ${t('soFar', { n: Math.ceil(r.air) })}` : '';
    return h('li', { class: have ? 'have' : '' }, postPin(b.id, have), h('span', {}, h('b', {}, tr(b.name)), ` ${prose(b.text).replace('{n}', String(expressTime(round)))}${soFar}`));
  });
  const start = pause
    ? [
        h('button', { class: 'btn', onclick: () => actions.walk(mode, false) }, icon('again'), t('fromStart')),
        h('button', { class: 'btn gold big', 'data-first': true, onclick: () => actions.walk(pause.mode, true) }, icon('play'), p('goFurther')),
      ]
    : [h('button', { class: 'btn gold big', 'data-first': true, onclick: () => actions.walk(mode, false) }, icon('play'), p('go'))];
  const how = [
    ways(pilot, id, mode, (next) => {
      mode = next;
    }),
    carriers(pilot, actions),
  ].filter((n): n is HTMLElement => n !== null);
  return h(
    'div',
    { class: 'screen post p-brief' },
    desk(),
    topBar(p('roundNo', { n: roundNumber(id) }), actions.back, nutPurse(pilot.post.nuts)),
    h(
      'div',
      { class: `p-sheet p-air order${how.length ? ' wide' : ''}` },
      h(
        'div',
        { class: 'look' },
        printed(roundPhoto(id), 'place'),
        r?.medal ? h('span', { class: 'mark', html: postmark(p('world').toUpperCase(), String(roundNumber(id)), p('delivered').toUpperCase(), { waves: true }) }) : null,
        r?.medal ? medalOf(r.medal) : null,
        h('div', { class: 'under' }, h('small', {}, p('rareStamps')), h('div', { class: 'rares' }, ...stampsOf(id).map((stamp, i) => rareStamp(stamp, r?.stamps.includes(i) ?? false, 'small'))), r?.best ? h('p', { class: 'best' }, h('small', {}, t('best')), number(r.best)) : null),
      ),
      h(
        'div',
        { class: 'about' },
        h('h2', {}, roundName(id)),
        h('p', { class: 'motto' }, prose(round.motto)),
        h('p', { class: 'skills' }, h('b', {}, `${t('practises')}: `), [...new Set(round.skills)].slice(0, 5).map(skillName).join(', ')),
        h('ul', { class: 'to-win' }, ...badges),
      ),
      h('div', { class: 'how' }, ...how, h('div', { class: 'start' }, pause ? h('p', {}, p('endedAt', { n: pause.at.tasks })) : null, ...start)),
    ),
  );
}

// ------------------------------------------------------------------------------ the daily mail

/** A week of calendar leaves: the days of this row that are done, today, and those still to come. */
function week(day: number, row: number, done: boolean): HTMLElement {
  const first = day - ((row - 1) % 7);
  return h(
    'div',
    { class: 'week' },
    ...Array.from({ length: 7 }, (_, i) => {
      const at = first + i;
      const past = at < day || (at === day && done);
      return h('span', { class: `day-leaf${past ? ' done' : ''}${at === day ? ' today' : ''}` }, h('small', {}, dayName(at, 'week')), h('b', {}, dayName(at, 'date')), past ? h('i', {}, icon('check')) : null);
    }),
  );
}

export function dailyScreen(pilot: Pilot, daily: DailyRound, day: number, actions: BriefingActions): HTMLElement {
  const { best } = pilot.post.daily;
  const { row, done } = rowToday(pilot, day);
  const { weather, home } = daily;
  return h(
    'div',
    { class: 'screen post p-brief daily' },
    desk(),
    topBar(p('daily'), actions.back, nutPurse(pilot.post.nuts)),
    h(
      'div',
      { class: `p-sheet p-air order${pilot.post.crew.length > 1 ? ' wide' : ''}` },
      h('div', { class: `look sky-${weather.id}` }, printed(roundPhoto(home), 'place'), h('span', { class: 'weather' }, postIcon(WEATHER_SIGNS[weather.id])), h('div', { class: 'under' }, h('small', {}, p('dailyWay')), h('b', {}, roundName(home)))),
      h(
        'div',
        { class: 'about' },
        h('p', { class: 'date' }, dayName(day)),
        h('h2', {}, tr(weather.name)),
        h('p', { class: 'motto' }, prose(weather.text)),
        h('p', { class: 'skills' }, p('dailyAbout')),
        week(day, row, done),
        h(
          'ul',
          { class: 'numbers' },
          h('li', {}, postIcon('calendar'), p('dailyRow', { n: row })),
          best ? h('li', {}, icon('cup'), `${p('dailyBest')}: ${number(best)}`) : null,
          h('li', { class: done ? 'have' : '' }, done ? icon('check') : postIcon('nut'), done ? p('dailyDone') : p('dailyBonus', { n: amount(rowBonus(row), 'nut') })),
        ),
      ),
      h('div', { class: 'how' }, carriers(pilot, actions), h('div', { class: 'start' }, h('button', { class: 'btn gold big', 'data-first': true, onclick: () => actions.walk('normal', false) }, icon('play'), p('go')))),
    ),
  );
}
