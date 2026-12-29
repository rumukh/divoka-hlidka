import { readPages } from '../game/library';
import { type Page, PAGES } from '../learn/pages';
import type { Pilot } from '../save/save';
import { leaf } from './board';
import { h, icon, taskText } from './dom';
import { header } from './screens';
import { t } from './strings';
import { outOf } from './words';

/** The Kniha nocí. Every page that has been read stays here; the others are still covered in ink. */

export interface BookHooks {
  isNew(id: string): boolean;
  looked(id: string): void;
  sound(id: string): void;
  /** Reads a page aloud. Here nothing is asked any more. */
  read: ((text: string) => void) | null;
  back(): void;
}

export function bookScreen(pilot: Pilot, hooks: BookHooks): HTMLElement {
  const whole = new Set(readPages(pilot));
  const first = PAGES.find(({ id }) => whole.has(id) && hooks.isNew(id)) ?? PAGES.find(({ id }) => whole.has(id)) ?? (PAGES[0] as Page);
  let chosen: Page | null = null;
  const sheet = h('div', { class: 'sheet-of-paper' });
  const grid = h('div', { class: 'leaves' });
  const choose = (page: Page): void => {
    if (chosen === page) return;
    if (chosen) hooks.sound('leaf');
    chosen = page;
    const found = whole.has(page.id);
    sheet.classList.toggle('inked', !found);
    sheet.replaceChildren(
      ...(found
        ? [
            h('h2', { lang: 'cs' }, page.title.cs),
            leaf(page),
            hooks.read ? h('button', { class: 'btn small', 'data-left': '.leaf-of.on', 'data-up': '.leaf-of.on', 'data-down': '.leaf-of.on', onclick: () => hooks.read?.(`${page.title.cs}. ${page.text.join(' ')}`) }, icon('speaker'), t('readFact')) : null,
          ]
        : [h('h2', { 'aria-label': t('pageUntitled') }, taskText('_ _ _')), h('p', {}, t('bookMissing'))]
      ).filter((n): n is HTMLElement => n !== null),
    );
    sheet.scrollTop = 0;
    for (const cell of grid.children) cell.classList.toggle('on', cell.getAttribute('data-page') === page.id);
    if (found && hooks.isNew(page.id)) hooks.looked(page.id);
  };
  /** With a gamepad, one press more leads to the button that reads aloud. */
  const press = (page: Page): void => {
    choose(page);
    sheet.querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true });
  };
  grid.append(
    ...PAGES.map((page, i) => {
      const found = whole.has(page.id);
      return h(
        'button',
        { class: `leaf-of${found ? '' : ' unknown'}${found && hooks.isNew(page.id) ? ' new' : ''}`, 'data-page': page.id, 'data-first': page === first, 'aria-label': found ? page.title.cs : t('pageUntitled'), onclick: () => press(page), onfocus: () => choose(page), onblur: (e: Event) => (e.currentTarget as HTMLElement).classList.remove('new') },
        h('i', {}, String(i + 1)),
        h('b', { lang: 'cs' }, found ? page.title.cs : taskText('_')),
        found && hooks.isNew(page.id) ? h('span', { class: 'fresh' }, t('brandNew')) : null,
      );
    }),
  );
  choose(first);
  const top = header(t('book'), hooks.back);
  top.append(h('div', { class: 'purse' }, icon('pages'), outOf(whole.size, PAGES.length)));
  return h('div', { class: 'screen album shade' }, top, h('div', { class: 'panel open-book of-nights' }, grid, sheet));
}
