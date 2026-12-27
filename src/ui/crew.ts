import { batOf, CREW } from '../game/crew';
import { measure } from '../game/progress';
import type { HeroId } from '../game/types';
import type { Text } from '../learn/types';
import type { Pilot } from '../save/save';
import { batName, portrait, shadow } from './cast';
import { gauge, h, icon } from './dom';
import { header } from './screens';
import { t, tr } from './strings';
import { outOf, prose } from './words';

/** The crew: eight bats, what each of them can do, and how the missing ones can be won. */

export interface CrewHooks {
  /** Shows a bat in the picture behind the screen; null = one that is not here yet. */
  show(bat: HeroId | null): void;
  /** This one flies from now on. */
  pick(bat: HeroId): void;
  dress(bat: HeroId): void;
  isNew(bat: HeroId): boolean;
  looked(bat: HeroId): void;
  /** Reads aloud, if the browser has a voice. */
  read: ((text: Text) => void) | null;
  back(): void;
}

const BARS = [
  ['speed', 'barSpeed', 'turbo'],
  ['turns', 'barTurns', 'turn'],
  ['echo', 'barEcho', 'echo'],
  ['power', 'barPower', 'power'],
] as const;

export function crewScreen(pilot: Pilot, hooks: CrewHooks, at: HeroId = pilot.bat): HTMLElement {
  let chosen: HeroId | null = null;
  const card = h('div', { class: 'panel bat-card' });
  const mystery = h('div', { class: 'mystery' });
  const row = h('div', { class: 'crew-row' });

  const draw = (): void => {
    const bat = batOf(chosen as HeroId);
    const joined = pilot.crew.includes(bat.id);
    const flies = pilot.bat === bat.id;
    const { goal } = bat;
    card.replaceChildren(
      h('h2', {}, batName(pilot, bat.id)),
      h('p', { class: 'species' }, tr(bat.species), bat.latin ? h('i', {}, bat.latin) : null),
      h('p', { class: 'talent' }, icon('star'), h('span', {}, prose(bat.talent))),
      h('div', { class: 'bars' }, ...BARS.map(([key, label, sign]) => h('div', { class: 'bar-row' }, icon(sign), h('span', {}, t(label)), h('span', { class: 'five', 'aria-label': `${bat.bars[key]}/5` }, ...[1, 2, 3, 4, 5].map((n) => h('i', { class: n <= bat.bars[key] ? 'on' : '' })))))),
      ...(joined
        ? [
            h('div', { class: 'fact-box' }, h('h3', {}, t('didYouKnow'), hooks.read ? h('button', { class: 'btn ghost round tiny', 'aria-label': t('readFact'), onclick: () => hooks.read?.(bat.fact) }, icon('speaker')) : null), h('p', {}, prose(bat.fact))),
            h(
              'div',
              { class: 'go' },
              h('button', { class: 'btn', 'data-down': '.mate.on', onclick: () => hooks.dress(bat.id) }, icon('hanger'), t('dressUp')),
              flies
                ? h('span', { class: 'flying' }, icon('check'), t('flyingNow'))
                : h('button', { class: 'btn gold', 'data-down': '.mate.on', onclick: () => {
                    hooks.pick(bat.id);
                    draw();
                    mark();
                    row.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
                  } }, icon('wing'), t('flyTogether')),
            ),
          ]
        : goal
          ? [h('div', { class: 'quest' }, h('h3', {}, icon('lock'), t('howToJoin')), h('p', {}, prose(bat.quest)), h('div', { class: 'measure' }, gauge(measure(pilot, goal.what) / goal.goal), h('b', {}, outOf(Math.min(goal.goal, measure(pilot, goal.what)), goal.goal))))]
          : []),
    );
    mystery.replaceChildren(...(joined ? [] : [shadow(bat.id), icon('ask')]));
    hooks.show(joined ? bat.id : null);
  };
  const mark = (): void => {
    for (const button of row.children) {
      const id = button.getAttribute('data-bat') as HeroId;
      button.classList.toggle('on', id === chosen);
      button.classList.toggle('flies', id === pilot.bat);
    }
  };
  const choose = (id: HeroId): void => {
    if (id === chosen) return;
    chosen = id;
    draw();
    mark();
    if (hooks.isNew(id)) {
      hooks.looked(id);
      row.querySelector(`[data-bat="${id}"]`)?.classList.remove('new');
    }
  };
  /** With a gamepad, one press more leads to what can be done with this bat. */
  const press = (id: HeroId): void => {
    choose(id);
    (card.querySelector<HTMLElement>('.go .gold') ?? card.querySelector<HTMLElement>('.go .btn'))?.focus({ preventScroll: true });
  };
  row.append(
    ...CREW.map(({ id }) => {
      const joined = pilot.crew.includes(id);
      return h(
        'button',
        { class: `mate${joined ? '' : ' missing'}${joined && hooks.isNew(id) ? ' new' : ''}`, 'data-bat': id, 'data-first': id === at, 'data-up': '.go .btn', onclick: () => press(id), onfocus: () => choose(id) },
        joined ? portrait(id) : shadow(id),
        h('b', {}, batName(pilot, id)),
      );
    }),
  );
  choose(at);
  return h('div', { class: 'screen crew' }, header(t('crew'), hooks.back), mystery, card, row);
}
