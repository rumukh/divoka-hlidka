import './post-door.css';

import type { Pilot } from '../save/save';
import { calledPost, doneRounds } from '../save/post';
import { ROUND_IDS } from '../round/types';
import { from } from '../learn/czech';
import type { Text } from '../learn/types';
import { h, icon, photo, picture } from './dom';
import { filled, lang, number } from './strings';

/**
 * The doors between the worlds: in the title of world 1 an airmail letter has arrived, and in the title of world 2 a picture of the night
 * leads back. World 1 knows nothing else about world 2, so this file is small.
 */

const s = (cs: string, en: string): Text => ({ cs, en });
const TEXTS = {
  two: s('Svět 2', 'World 2'),
  post: s('Letecká pošta', 'Air Mail'),
  arrived: s('Přišel ti dopis!', 'A letter for you!'),
  more: s('{name} má další dopisy', '{name} has more letters'),
  all: s('Všechno je doručené!', 'Everything is delivered!'),
  rounds: s('{n} obchůzek', '{n} rounds'),
  one: s('Svět 1', 'World 1'),
  night: s('Noční křídla', 'Night Wings'),
  flights: s('{n} letů', '{n} flights'),
} as const;
const say = (key: keyof typeof TEXTS, values: Record<string, string | number> = {}): string => filled(TEXTS[key], values);

/** "4 z 12 obchůzek". */
const of = (n: number, all: number, what: 'rounds' | 'flights'): string => `${number(n)}\u00a0${lang() === 'cs' ? from(all) : 'of'} ${say(what, { n: number(all) }).replace(' ', '\u00a0')}`;

/** She glides, seen from above. The field is 100 by 100. */
export const GLIDER =
  'M43.500 13.500C41 9 42.500 4.500 45.500 5.500c1.700.6 2.400 2.300 2.700 3.700q1.800-.5 3.600 0c.3-1.400 1-3.100 2.700-3.700 3-1 4.500 3.500 2 8 1.200 2.500 1.500 5 1 7.500 8.500-1.500 17.500-3.500 25-7.500 1.200-3 4-4.300 6-3.300 2 1 2.200 3.500.6 5.300C80.500 25 75.500 36 75 47.500c-.3 8 1.700 15.500 6 22 1.700 1.600 1.600 4.200-.2 5.300-1.900 1.100-4.600 0-5.700-2.500C70 68 62.500 65.500 55.800 65.700c6.700 6.300 9.200 14.800 6.200 22.800-2 5.500-7 8.500-12 8.500s-10-3-12-8.500c-3-8-.5-16.500 6.200-22.800-6.700-.2-14.200 2.300-19.300 6.600-1.100 2.500-3.800 3.600-5.700 2.500-1.800-1.100-1.900-3.700-.2-5.300 4.300-6.500 6.300-14 6-22C24.500 36 19.500 25 10.900 15.500 9.300 13.700 9.500 11.200 11.500 10.200c2-1 4.800.3 6 3.300C25 17.500 34 19.500 42.500 21c-.5-2.500-.2-5 1-7.500z';

/** The door to world 2: a letter that has just arrived. */
export function postDoor(pilot: Pilot, go: () => void): HTMLElement {
  const done = doneRounds(pilot).length;
  const all = ROUND_IDS.length;
  const begun = pilot.post.name !== '';
  const news = !begun ? say('arrived') : done >= all ? say('all') : say('more', { name: calledPost(pilot, 'vlocka') });
  const far = of(done, all, 'rounds');
  const waves = [9, 17, 25, 33].map((y) => `<path d="M42 ${y}q6-5 12 0t12 0 12 0 12 0"/>`).join('');
  return h(
    'button',
    { class: `door post-door${begun ? '' : ' new'}`, 'data-world': '2', 'aria-label': `${say('two')}: ${say('post')}. ${news}. ${far}`, onclick: go },
    h('span', { class: 'words' }, h('small', {}, say('two')), h('b', {}, say('post')), h('em', {}, begun ? far : news)),
    h('span', { class: 'stamp' }, h('i'), photo('face-vlocka', h('span', { html: `<svg viewBox="6 3 88 95"><path d="${GLIDER}" fill="#fff6df"/></svg>` }))),
    h('span', { class: 'cancelled', html: `<svg viewBox="0 0 92 42"><g fill="none" stroke="#22397c" stroke-width="2.200"><circle cx="21" cy="21" r="19.500"/><circle cx="21" cy="21" r="13"/>${waves}</g></svg>` }),
  );
}

/** The door back to world 1. */
export function nightDoor(done: number, all: number, go: () => void): HTMLElement {
  const far = of(done, all, 'flights');
  return h(
    'button',
    { class: 'door night-door', 'data-world': '1', 'aria-label': `${say('one')}: ${say('night')}. ${far}`, style: { backgroundImage: `linear-gradient(90deg, rgba(9, 12, 48, 0.86) 30%, rgba(9, 12, 48, 0.1) 90%), url("${picture('keyart')}")` }, onclick: go },
    icon('back'),
    h('span', { class: 'words' }, h('small', {}, say('one')), h('b', {}, say('night')), h('em', {}, far)),
  );
}
