import { feastOrder } from '../app/post-journey';
import { POST_FEATS } from '../round/feats';
import { measurePost, type PostMeasure } from '../round/progress';
import type { Pilot } from '../save/save';
import { gauge, h, icon } from './dom';
import { cost, topBar } from './post-bits';
import { p } from './post-strings';
import { number, t, tr } from './strings';
import { outOf, prose } from './words';

/** Things to be proud of: all feats with how far they are, and the service record in numbers. */

/** The service record: what is counted, its name, and whether it is measured in metres. */
const record = (): readonly (readonly [PostMeasure, string, metres?: boolean])[] => [
  ['rounds', p('numRounds')],
  ['answers', t('numAnswers')],
  ['firstTry', t('numFirst')],
  ['letters', p('numLetters')],
  ['nuts', p('numNuts')],
  ['glided', p('numGlided'), true],
  ['farthest', p('numFarthest'), true],
  ['climbed', p('numClimbed'), true],
  ['combo', t('numCombo')],
  ['dizzy', p('numDizzy')],
  ['unseen', p('numUnseen')],
  ['freed', p('numFreed')],
  ['days', p('numDays')],
];

export function postFeatsScreen(pilot: Pilot, isNew: (id: string) => boolean, back: () => void): HTMLElement {
  const done = new Set(pilot.post.feats);
  const feats = feastOrder(pilot, POST_FEATS);
  const rows = feats.map((feat, i) => {
    const mine = done.has(feat.id);
    const { what, goal } = feat.goal;
    const have = Math.min(goal, measurePost(pilot, what));
    return h(
      'div',
      // Nothing to press here, but a gamepad has to come down to the last one.
      { class: `p-feat${mine ? ' done' : ''}${mine && isNew(feat.id) ? ' new' : ''}`, tabindex: '0', 'data-first': i === 0 },
      h('span', { class: 'rosette' }, icon(mine ? 'check' : 'cup')),
      h('div', {}, h('b', {}, tr(feat.name)), h('p', {}, prose(feat.text)), mine || goal < 2 ? null : h('div', { class: 'measure' }, gauge(have / goal), h('small', {}, outOf(have, goal)))),
      h('span', { class: 'prize' }, cost(feat.nuts)),
    );
  });
  return h(
    'div',
    { class: 'screen post p-feats p-veil' },
    topBar(t('feats'), back, h('div', { class: 'p-purse' }, icon('cup'), outOf(done.size, feats.length))),
    h('div', { class: 'p-sheet record-sheet' }, h('h3', {}, p('record')), h('table', {}, ...record().map(([what, name, metres]) => h('tr', {}, h('td', {}, name), h('td', {}, `${number(measurePost(pilot, what))}${metres ? '\u00a0m' : ''}`))))),
    h('div', { class: 'p-feat-list' }, ...rows),
  );
}
