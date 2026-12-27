import { type LessonId, SCHOOL } from '../game/school';
import type { Text } from '../learn/types';
import { type Pilot, stones } from '../save/save';
import { face } from './cast';
import { h, icon } from './dom';
import { header } from './screens';
import { t, tr } from './strings';
import { many, prose } from './words';

/** The flight school: Babička Echo teaches seven skills, step by step, for moonstones. */

export interface SchoolHooks {
  /** Takes the next step; false when that is not possible. */
  learn(id: LessonId): boolean;
  read: ((text: Text) => void) | null;
  sound(id: string): void;
  back(): void;
}

const SIGNS: Record<LessonId, string> = { dash: 'dash', echo: 'echo', turbo: 'turbo', magnet: 'magnet', shield: 'shield', combo: 'combo', wings: 'wing' };

export function schoolScreen(pilot: Pilot, hooks: SchoolHooks): HTMLElement {
  const known = (id: LessonId): number => pilot.learned[id] ?? 0;
  /** At the start: the first lesson that the stones would pay for. */
  let chosen: LessonId = (SCHOOL.find((l) => (l.steps[known(l.id)]?.price ?? Infinity) <= stones(pilot)) ?? SCHOOL.find((l) => l.steps[known(l.id)]) ?? SCHOOL[0])?.id ?? 'dash';
  const purse = h('div', { class: 'purse stones-left' });
  const list = h('div', { class: 'lessons' });
  const speech = h('div', { class: 'panel bubble' });
  const top = header(t('school'), hooks.back);
  top.append(purse);

  const price = (n: number): HTMLElement => h('span', { class: 'cost' }, icon('moonstone'), String(n));
  const draw = (): void => {
    const left = stones(pilot);
    purse.replaceChildren(icon('moonstone'), String(left));
    purse.setAttribute('aria-label', many(left, 'stone'));
    list.replaceChildren(
      ...SCHOOL.map((lesson) => {
        const at = known(lesson.id);
        const next = lesson.steps[at];
        return h(
          'button',
          { class: `lesson-card${lesson.id === chosen ? ' on' : ''}${next ? '' : ' full'}${next && next.price <= left ? ' can' : ''}`, 'data-first': lesson.id === chosen, 'data-lesson': lesson.id, onclick: () => press(lesson.id), onfocus: () => choose(lesson.id) },
          h('span', { class: 'sign' }, icon(SIGNS[lesson.id])),
          h('b', {}, tr(lesson.name)),
          h('span', { class: 'steps' }, ...lesson.steps.map((step, i) => h('i', { class: i < at ? 'known' : i === at ? 'next' : '' }, i < at ? icon('check') : price(step.price)))),
        );
      }),
    );
    talk();
  };
  const talk = (): void => {
    const lesson = SCHOOL.find((l) => l.id === chosen) as (typeof SCHOOL)[number];
    const at = known(chosen);
    const next = lesson.steps[at];
    const missing = next ? next.price - stones(pilot) : 0;
    speech.replaceChildren(
      h('h2', {}, tr(lesson.name), hooks.read && next ? h('button', { class: 'btn ghost round tiny', 'aria-label': t('readFact'), onclick: () => hooks.read?.(next.text) }, icon('speaker')) : null),
      h('ol', {}, ...lesson.steps.map((step, i) => h('li', { class: i < at ? 'known' : i === at ? 'next' : '' }, i < at ? icon('check') : h('span', { class: 'nth' }, String(i + 1)), h('span', {}, prose(step.text))))),
      h(
        'div',
        { class: 'act' },
        !next
          ? h('p', { class: 'well' }, icon('check'), t('learnAll'))
          : missing > 0
            ? h('p', {}, t('learnShort', { n: many(missing, 'stone') }))
            : h('button', { class: 'btn gold', onclick: () => {
                if (!hooks.learn(chosen)) return;
                draw();
                speech.classList.remove('cheer');
                void speech.offsetWidth;
                speech.classList.add('cheer');
                list.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
              } }, t('learnIt'), price(next.price)),
      ),
    );
  };
  const choose = (id: LessonId): void => {
    if (id === chosen) return;
    chosen = id;
    for (const card of list.children) card.classList.toggle('on', card.getAttribute('data-lesson') === id);
    talk();
  };
  /** With a gamepad, one press more leads to the button that teaches it. */
  const press = (id: LessonId): void => {
    choose(id);
    speech.querySelector<HTMLElement>('.act .btn')?.focus({ preventScroll: true });
  };
  draw();
  return h('div', { class: 'screen school shade' }, top, h('div', { class: 'teacher' }, face('echo'), speech), list);
}
