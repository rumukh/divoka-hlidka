import { colleague, type ColleagueId, COLLEAGUES } from '../round/crew';
import { measurePost } from '../round/progress';
import type { Text } from '../learn/types';
import { calledPost } from '../save/post';
import type { Pilot } from '../save/save';
import type { Room } from '../view/round/post-home';
import { gauge, h, icon } from './dom';
import { matePhoto, printed, topBar } from './post-bits';
import { p } from './post-strings';
import { postIcon } from './round-icons';
import { t, tr } from './strings';
import { outOf, prose } from './words';

/** The colleagues: five gliders and climbers from all over the world, each with a staff card, and how those who are missing can be won. */

export interface PostCrewHooks {
  /** Shows somebody in the picture behind the screen; null = she is not here yet. */
  show(who: ColleagueId | null): void;
  /** She carries the mail from now on. */
  pick(who: ColleagueId): void;
  dress(who: ColleagueId): void;
  isNew(who: ColleagueId): boolean;
  looked(who: ColleagueId): void;
  read: ((text: Text) => void) | null;
  back(): void;
}

const BARS = [
  ['run', 'barRun', 'run'],
  ['jump', 'barJump', 'jump'],
  ['glide', 'barGlide', 'glide'],
  ['nose', 'barNose', 'nose'],
] as const;

/** The part of the screen that is free for whoever stands in the picture: beside the card, below the heading and above the row of the others. */
export function freePlace(screen: HTMLElement): () => Room {
  const [head, card, row] = ['.p-head', '.mate-card', '.mate-row'].map((name) => screen.querySelector(name)) as [HTMLElement, HTMLElement, HTMLElement];
  return () => ({ left: 0, right: card.offsetLeft / screen.clientWidth, top: (head.offsetTop + head.offsetHeight) / screen.clientHeight, bottom: row.offsetTop / screen.clientHeight });
}

export function postCrewScreen(pilot: Pilot, hooks: PostCrewHooks, at: ColleagueId = pilot.post.who): HTMLElement {
  const { post } = pilot;
  let chosen: ColleagueId | null = null;
  const card = h('div', { class: 'p-sheet p-air mate-card' });
  const mystery = h('div', { class: 'p-mystery' });
  const row = h('div', { class: 'mate-row' });

  const draw = (): void => {
    const mate = colleague(chosen as ColleagueId);
    const { goal } = mate;
    const joined = post.crew.includes(mate.id);
    const walks = post.who === mate.id;
    card.replaceChildren(
      h('div', { class: 'top' }, postIcon('horn'), h('small', {}, p('card'))),
      h('h2', {}, calledPost(pilot, mate.id)),
      h('p', { class: 'species' }, tr(mate.species), h('i', {}, mate.latin)),
      h('p', { class: 'line' }, h('span', {}, p('livesIn')), h('b', {}, prose(mate.home))),
      h('p', { class: 'talent' }, icon('star'), h('span', {}, prose(mate.talent))),
      h('div', { class: 'bars' }, ...BARS.map(([key, label, sign]) => h('div', { class: 'bar-row' }, postIcon(sign), h('span', {}, p(label)), h('span', { class: 'five', 'aria-label': `${mate.bars[key]}/5` }, ...[1, 2, 3, 4, 5].map((n) => h('i', { class: n <= mate.bars[key] ? 'on' : '' })))))),
      ...(joined
        ? [
            h('div', { class: 'fact-box' }, h('h3', {}, t('didYouKnow'), hooks.read ? h('button', { class: 'btn ghost round tiny', 'data-down': '.go .btn', 'aria-label': t('readFact'), onclick: () => hooks.read?.(mate.fact) }, icon('speaker')) : null), h('p', {}, prose(mate.fact))),
            h(
              'div',
              { class: 'go' },
              h('button', { class: 'btn ghost', 'data-down': '.p-mate.on', onclick: () => hooks.dress(mate.id) }, icon('hanger'), t('dressUp')),
              walks
                ? h('span', { class: 'together' }, icon('check'), p('together'))
                : h('button', { class: 'btn gold', 'data-down': '.p-mate.on', onclick: () => {
                    hooks.pick(mate.id);
                    draw();
                    mark();
                    row.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
                  } }, icon('paw'), p('goTogether')),
            ),
          ]
        : goal
          ? [
              h(
                'div',
                { class: 'quest' },
                h('h3', {}, icon('lock'), p('howToJoin')),
                h('p', {}, prose(mate.quest)),
                goal.goal > 1 ? h('div', { class: 'measure' }, gauge(measurePost(pilot, goal.what) / goal.goal), h('b', {}, outOf(Math.min(goal.goal, measurePost(pilot, goal.what)), goal.goal))) : null,
              ),
            ]
          : []),
    );
    mystery.replaceChildren(...(joined ? [] : [printed(matePhoto(mate.id, 'shadow'), 'portrait'), icon('ask')]));
    hooks.show(joined ? mate.id : null);
  };
  const mark = (): void => {
    for (const button of row.children) {
      const id = button.getAttribute('data-who');
      button.classList.toggle('on', id === chosen);
      button.classList.toggle('walks', id === post.who);
    }
  };
  const choose = (id: ColleagueId): void => {
    if (id === chosen) return;
    chosen = id;
    draw();
    mark();
    if (hooks.isNew(id)) {
      hooks.looked(id);
      row.querySelector(`[data-who="${id}"]`)?.classList.remove('dot');
    }
  };
  /** With a gamepad, one press more leads to what can be done with her. */
  const press = (id: ColleagueId): void => {
    choose(id);
    (card.querySelector<HTMLElement>('.go .gold') ?? card.querySelector<HTMLElement>('.go .btn'))?.focus({ preventScroll: true });
  };
  row.append(
    ...COLLEAGUES.map(({ id }) => {
      const joined = post.crew.includes(id);
      return h(
        'button',
        { class: `p-mate big${joined ? '' : ' missing'}${joined && hooks.isNew(id) ? ' dot' : ''}`, 'data-who': id, 'data-first': id === at, 'data-up': '.go .btn', onclick: () => press(id), onfocus: () => choose(id) },
        printed(matePhoto(id, joined ? '' : 'shadow'), 'portrait'),
        h('b', {}, calledPost(pilot, id)),
      );
    }),
  );
  choose(at);
  return h('div', { class: 'screen post p-crew' }, topBar(p('crew'), hooks.back), mystery, card, row);
}
