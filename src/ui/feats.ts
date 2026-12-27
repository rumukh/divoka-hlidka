import { type Feat, FEATS, LIBRARY_FEATS } from '../game/feats';
import { type Measure, measure } from '../game/progress';
import { hasCzech, type Pilot } from '../save/save';
import { gauge, h, icon } from './dom';
import { dust } from './drawings';
import { header } from './screens';
import { number, type StringKey, t, tr } from './strings';
import { outOf, prose } from './words';

/** Things to be proud of: all feats with how far they are, and the numbers of a pilot's life. */

const NUMBERS: readonly (readonly [Measure, StringKey])[] = [
  ['flights', 'numFlights'],
  ['answers', 'numAnswers'],
  ['firstTry', 'numFirst'],
  ['streak', 'numStreak'],
  ['bugs', 'numBugs'],
  ['gold', 'numGold'],
  ['formations', 'numSwarms'],
  ['combo', 'numCombo'],
  ['near', 'numNear'],
  ['parries', 'numParries'],
  ['nights', 'numNights'],
];

/** The feats in the order in which they are shown: new ones, then those that are nearly done, then the old ones. */
export function inOrder(pilot: Pilot, isNew: (id: string) => boolean): Feat[] {
  const share = (f: Feat): number => Math.min(1, measure(pilot, f.goal.what) / f.goal.goal);
  const rank = (f: Feat): number => (pilot.feats.includes(f.id) ? (isNew(f.id) ? 0 : 2) : 1);
  // Without Czech there is no library, unless something was won there before.
  return FEATS.filter((f) => hasCzech(pilot) || !LIBRARY_FEATS.has(f.id) || pilot.feats.includes(f.id)).sort((a, b) => rank(a) - rank(b) || share(b) - share(a));
}

export function featsScreen(pilot: Pilot, isNew: (id: string) => boolean, back: () => void): HTMLElement {
  const top = header(t('feats'), back);
  const feats = inOrder(pilot, isNew);
  top.append(h('div', { class: 'purse' }, icon('cup'), outOf(pilot.feats.length, feats.length)));
  const rows = feats.map((feat, i) => {
    const done = pilot.feats.includes(feat.id);
    const { what, goal } = feat.goal;
    const have = Math.min(goal, measure(pilot, what));
    return h(
      'div',
      // Nothing to press here, but a gamepad has to come down to the last one.
      { class: `feat${done ? ' done' : ''}${done && isNew(feat.id) ? ' new' : ''}`, tabindex: '0', 'data-first': i === 0 },
      h('span', { class: 'seal' }, icon(done ? 'check' : 'cup')),
      h('div', {}, h('b', {}, tr(feat.name)), h('p', {}, prose(feat.text)), done || goal < 2 ? null : h('div', { class: 'measure' }, gauge(have / goal), h('small', {}, outOf(have, goal)))),
      h('span', { class: 'prize' }, dust(feat.dust)),
    );
  });
  return h(
    'div',
    { class: 'screen feats shade' },
    top,
    h('div', { class: 'panel life' }, h('h3', {}, t('yourNumbers')), h('table', {}, ...NUMBERS.map(([what, name]) => h('tr', {}, h('td', {}, t(name)), h('td', {}, number(measure(pilot, what))))))),
    h('div', { class: 'feat-list' }, ...rows),
  );
}
