import { readLetters } from '../app/post-journey';
import { type Page, POST_PAGES } from '../learn/pages';
import type { Pilot } from '../save/save';
import { leaf } from './board';
import { h, icon } from './dom';
import { topBar } from './post-bits';
import { postmark } from './post-drawings';
import { p } from './post-strings';
import { postIcon } from './round-icons';
import { t } from './strings';
import { outOf } from './words';

/** The letters without envelopes that have been read on the way. They are Czech, whatever the language of the game is. */

export interface LetterHooks {
  isNew(id: string): boolean;
  looked(id: string): void;
  sound(id: string): void;
  /** Reads a letter aloud. Here nothing is asked any more. */
  read: ((text: string) => void) | null;
  back(): void;
}

export function lettersScreen(pilot: Pilot, hooks: LetterHooks): HTMLElement {
  const read = new Set(readLetters(pilot).map(({ id }) => id));
  const first = POST_PAGES.find(({ id }) => read.has(id) && hooks.isNew(id)) ?? POST_PAGES.find(({ id }) => read.has(id)) ?? (POST_PAGES[0] as Page);
  let chosen: Page | null = null;
  const sheet = h('div', { class: 'p-sheet written' });
  const pile = h('div', { class: 'pile' });
  const choose = (page: Page): void => {
    if (chosen === page) return;
    if (chosen) hooks.sound('post_paper');
    chosen = page;
    const mine = read.has(page.id);
    sheet.classList.toggle('unknown', !mine);
    sheet.replaceChildren(
      ...(mine
        ? [
            h('span', { class: 'cancel', html: postmark(p('office').toUpperCase(), '♥', p('world').toUpperCase(), { waves: true }) }),
            h('h2', { lang: 'cs' }, page.title.cs),
            leaf(page),
            hooks.read ? h('button', { class: 'btn small', 'data-left': '.cover.on', 'data-up': '.cover.on', 'data-down': '.cover.on', onclick: () => hooks.read?.(`${page.title.cs}. ${page.text.join(' ')}`) }, icon('speaker'), t('readFact')) : null,
          ]
        : [postIcon('letter'), h('p', {}, p('letterMissing'))]
      ).filter((n): n is HTMLElement => n !== null),
    );
    sheet.scrollTop = 0;
    for (const cover of pile.children) cover.classList.toggle('on', cover.getAttribute('data-page') === page.id);
    if (mine && hooks.isNew(page.id)) hooks.looked(page.id);
  };
  /** With a gamepad, one press more leads to the button that reads aloud. */
  const press = (page: Page): void => {
    choose(page);
    sheet.querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true });
  };
  pile.append(
    ...POST_PAGES.map((page) => {
      const mine = read.has(page.id);
      return h(
        'button',
        { class: `cover${mine ? '' : ' closed'}`, 'data-page': page.id, 'data-first': page === first, 'aria-label': mine ? page.title.cs : p('letterMissing'), onclick: () => press(page), onfocus: () => choose(page), onblur: (e: Event) => (e.currentTarget as HTMLElement).querySelector('.fresh')?.remove() },
        mine ? h('b', { lang: 'cs' }, page.title.cs) : icon('ask'),
        mine && hooks.isNew(page.id) ? h('span', { class: 'fresh' }, t('brandNew')) : null,
      );
    }),
  );
  choose(first);
  const purse = h('div', { class: 'p-purse' }, postIcon('letter'), outOf(read.size, POST_PAGES.length));
  return h('div', { class: 'screen post p-letters p-veil' }, topBar(p('letters'), hooks.back, purse), h('div', { class: 'both' }, pile, sheet));
}
