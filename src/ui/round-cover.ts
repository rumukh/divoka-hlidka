import type { Text } from '../learn/types';
import { loadAgain } from './cover';
import { h, taskText } from './dom';
import { postIcon } from './round-icons';
import { w } from './round-words';
import { tr } from './strings';

/** A large envelope over everything while a round is being built: its name is the address, and a letter travels along while things load. */

export interface RoundCover {
  root: HTMLElement;
  /** 0 to 1. */
  share(value: number): void;
  /** Something could not be loaded. */
  fail(): void;
  /** Goes away softly. */
  lift(): void;
}

export function roundCover(name: Text, about: Text | null, sign: Element = postIcon('letterbox')): RoundCover {
  const rider = h('span', { class: 'rider' }, postIcon('letter'));
  const route = h('div', { class: 'route', 'aria-label': w('loading') }, h('i'), rider, h('span', { class: 'goal' }, postIcon('letterbox')));
  const card = h(
    'div',
    { class: 'envelope' },
    h('div', { class: 'postage' }, sign),
    h('div', { class: 'postmark' }),
    h('h2', {}, tr(name)),
    about ? h('p', {}, taskText(tr(about))) : null,
    route,
  );
  const root = h('div', { class: 'screen post-cover' }, card);
  return {
    root,
    share: (value) => route.style.setProperty('--share', String(Math.min(1, Math.max(0, value)))),
    fail: () => route.replaceWith(loadAgain()),
    lift: () => {
      root.classList.add('gone');
      setTimeout(() => root.remove(), 750);
    },
  };
}
