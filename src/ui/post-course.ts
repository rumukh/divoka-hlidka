import { COURSE, type CourseId, type PostCourse } from '../round/course';
import type { Text } from '../learn/types';
import { stampsLeft } from '../save/post';
import type { Pilot } from '../save/save';
import { h, icon } from './dom';
import { stampPurse, topBar } from './post-bits';
import { COURSE_SIGNS } from './post-drawings';
import { amount, p } from './post-strings';
import { postFace } from './round-cast';
import { postIcon } from './round-icons';
import { t, tr } from './strings';
import { prose } from './words';

/** The postal course: Razítko teaches seven tricks of the trade, step by step, for rare stamps. */

export interface CourseHooks {
  /** Takes the next step; false when that is not possible. */
  learn(id: CourseId): boolean;
  read: ((text: Text) => void) | null;
  back(): void;
}

export function courseScreen(pilot: Pilot, hooks: CourseHooks): HTMLElement {
  const known = (id: CourseId): number => pilot.post.learned[id] ?? 0;
  const next = ({ id, steps }: PostCourse): PostCourse['steps'][number] | undefined => steps[known(id)];
  /** At the start: the first trick that the stamps would pay for. */
  let chosen: CourseId = (COURSE.find((c) => (next(c)?.price ?? Infinity) <= stampsLeft(pilot)) ?? COURSE.find(next) ?? (COURSE[0] as PostCourse)).id;
  const purse = h('div', { class: 'left' });
  const list = h('div', { class: 'tricks' });
  const board = h('div', { class: 'blackboard' });

  const price = (n: number): HTMLElement => h('span', { class: 'p-cost' }, postIcon('stamp'), String(n));
  const draw = (): void => {
    const left = stampsLeft(pilot);
    purse.replaceChildren(stampPurse(left));
    list.replaceChildren(
      ...COURSE.map((trick) => {
        const at = known(trick.id);
        const step = next(trick);
        return h(
          'button',
          { class: `trick${trick.id === chosen ? ' on' : ''}${step ? '' : ' full'}${step && step.price <= left ? ' can' : ''}`, 'data-first': trick.id === chosen, 'data-trick': trick.id, onclick: () => press(trick.id), onfocus: () => choose(trick.id) },
          h('span', { class: 'sign' }, postIcon(COURSE_SIGNS[trick.id])),
          h('b', {}, tr(trick.name)),
          h('span', { class: 'p-steps' }, ...trick.steps.map((each, i) => h('i', { class: i < at ? 'known' : i === at ? 'next' : '' }, i < at ? icon('check') : price(each.price)))),
        );
      }),
    );
    talk();
  };
  const talk = (): void => {
    const trick = COURSE.find((c) => c.id === chosen) as PostCourse;
    const at = known(chosen);
    const step = next(trick);
    const missing = step ? step.price - stampsLeft(pilot) : 0;
    board.replaceChildren(
      h('h2', {}, tr(trick.name), hooks.read && step ? h('button', { class: 'btn ghost round tiny', 'aria-label': t('readFact'), onclick: () => hooks.read?.(step.text) }, icon('speaker')) : null),
      h('ol', {}, ...trick.steps.map((each, i) => h('li', { class: i < at ? 'known' : i === at ? 'next' : '' }, i < at ? icon('check') : h('span', { class: 'nth' }, String(i + 1)), h('span', {}, prose(each.text))))),
      h(
        'div',
        { class: 'act' },
        !step
          ? h('p', { class: 'well' }, icon('check'), t('learnAll'))
          : missing > 0
            ? h('p', {}, p('courseShortOf', { n: amount(missing, 'stamp') }))
            : h('button', { class: 'btn gold', onclick: () => {
                if (!hooks.learn(chosen)) return;
                draw();
                board.classList.remove('cheer');
                void board.offsetWidth;
                board.classList.add('cheer');
                list.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
              } }, t('learnIt'), price(step.price)),
      ),
    );
  };
  const choose = (id: CourseId): void => {
    if (id === chosen) return;
    chosen = id;
    for (const card of list.children) card.classList.toggle('on', card.getAttribute('data-trick') === id);
    talk();
  };
  /** With a gamepad, one press more leads to the button that teaches it. */
  const press = (id: CourseId): void => {
    choose(id);
    board.querySelector<HTMLElement>('.act .btn')?.focus({ preventScroll: true });
  };
  draw();
  return h('div', { class: 'screen post p-course p-veil' }, topBar(p('course'), hooks.back, purse), h('div', { class: 'p-teacher' }, postFace('razitko'), h('p', { class: 'p-says' }, p('courseAbout')), board), list);
}
