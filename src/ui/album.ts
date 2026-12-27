import { ALBUM, type Creature } from '../game/album';
import { LEVELS } from '../game/levels';
import { measure } from '../game/progress';
import { inLibrary, type LevelId } from '../game/types';
import type { Text } from '../learn/types';
import { hasCzech, type Pilot } from '../save/save';
import { gauge, h, icon, photo } from './dom';
import { header } from './screens';
import { t, tr } from './strings';
import { outOf, prose } from './words';

/** The album of night animals. Those that are missing are shadows, and tell where to look for them. */

export interface AlbumHooks {
  isNew(id: string): boolean;
  looked(id: string): void;
  read: ((text: Text) => void) | null;
  back(): void;
}

/** Where an animal waits that has not been met. */
export function hint({ goal: { what, goal } }: Creature): string {
  if (what.startsWith('secret:')) return t('hintSecret', { name: tr(LEVELS[what.slice(7) as LevelId].name) });
  if (what === 'nights') return goal > 1 ? t('hintNights', { n: goal }) : t('hintNightOne');
  return goal > 1 ? t('hintGold', { n: goal }) : t('hintGoldOne');
}

/** Everybody who can be met. Without Czech nobody comes to the animals of the library. */
export const albumOf = (pilot: Pilot): Creature[] => ALBUM.filter((c) => hasCzech(pilot) || pilot.album.includes(c.id) || !(c.goal.what.startsWith('secret:') && inLibrary(c.goal.what.slice(7) as LevelId)));

export function albumScreen(pilot: Pilot, hooks: AlbumHooks): HTMLElement {
  const has = (c: Creature): boolean => pilot.album.includes(c.id);
  const all = albumOf(pilot);
  const first = all.find((c) => has(c) && hooks.isNew(c.id)) ?? all.find(has) ?? (all[0] as Creature);
  let chosen: Creature | null = null;
  const page = h('div', { class: 'animal' });
  const grid = h('div', { class: 'animals', style: { '--columns': String(Math.ceil(all.length / 4)), '--low': String(Math.ceil(all.length / 3)) } });
  const choose = (c: Creature): void => {
    if (chosen === c) return;
    chosen = c;
    const found = has(c);
    const { what, goal } = c.goal;
    page.classList.toggle('unknown', !found);
    page.replaceChildren(
      photo(`album-${c.id}`, found ? 'paw' : 'ask', found ? '' : 'fog'),
      h('h2', {}, found ? tr(c.name) : t('whoIsIt')),
      ...(found
        ? [
            h('i', { class: 'latin' }, c.latin),
            h('p', {}, prose(c.fact)),
            hooks.read ? h('button', { class: 'btn small ghost', 'data-left': '.cell.on', 'data-up': '.cell.on', 'data-down': '.cell.on', onclick: () => hooks.read?.({ cs: `${c.name.cs}. ${c.fact.cs}`, en: `${c.name.en}. ${c.fact.en}` }) }, icon('speaker'), t('readFact')) : null,
          ]
        : [h('p', {}, hint(c)), goal > 1 ? h('div', { class: 'measure' }, gauge(measure(pilot, what) / goal), h('b', {}, outOf(Math.min(goal, measure(pilot, what)), goal))) : null]
      ).filter((n): n is HTMLElement => n !== null),
    );
    for (const cell of grid.children) cell.classList.toggle('on', cell.getAttribute('data-animal') === c.id);
    if (found && hooks.isNew(c.id)) hooks.looked(c.id);
  };
  /** With a gamepad, one press more leads to the button that reads aloud. */
  const press = (c: Creature): void => {
    choose(c);
    page.querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true });
  };
  grid.append(
    ...all.map((c) => {
      const found = has(c);
      return h(
        'button',
        { class: `cell${found ? '' : ' unknown'}${found && hooks.isNew(c.id) ? ' new' : ''}`, 'data-animal': c.id, 'data-first': c === first, 'aria-label': found ? tr(c.name) : t('whoIsIt'), onclick: () => press(c), onfocus: () => choose(c), onblur: (e: Event) => (e.currentTarget as HTMLElement).classList.remove('new') },
        photo(`album-${c.id}`, found ? 'paw' : 'ask', found ? '' : 'fog'),
        found && hooks.isNew(c.id) ? h('span', { class: 'fresh' }, t('brandNew')) : null,
      );
    }),
  );
  choose(first);
  const top = header(t('album'), hooks.back);
  top.append(h('div', { class: 'purse' }, icon('paw'), outOf(pilot.album.length, all.length)));
  return h('div', { class: 'screen album shade' }, top, h('div', { class: 'panel open-book' }, grid, page));
}
