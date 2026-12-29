import { foundStamps } from '../app/post-journey';
import { type Stamp, type StampKind, STAMPS, stampsOf } from '../round/stamps';
import { PARTS, partOf } from '../round/types';
import type { Text } from '../learn/types';
import type { Pilot } from '../save/save';
import { h, icon } from './dom';
import { rareStamp, topBar } from './post-bits';
import { roundName } from './post-map';
import { p } from './post-strings';
import { postIcon } from './round-icons';
import { t, tr } from './strings';
import { outOf, prose } from './words';

/** The stamp album: a double page for each part of the world, nine rare stamps on the left and the story of one of them on the right. */

export interface StampHooks {
  isNew(id: string): boolean;
  looked(id: string): void;
  sound(id: string): void;
  read: ((text: Text) => void) | null;
  back(): void;
}

const KINDS: Record<StampKind, 'kindNature' | 'kindLand' | 'kindPost'> = { nature: 'kindNature', land: 'kindLand', post: 'kindPost' };

export function stampAlbumScreen(pilot: Pilot, hooks: StampHooks): HTMLElement {
  const found = new Set(foundStamps(pilot).map(({ id }) => id));
  const has = (stamp: Stamp): boolean => found.has(stamp.id);
  const fresh = (stamp: Stamp): boolean => has(stamp) && hooks.isNew(stamp.id);
  const first = STAMPS.find(fresh) ?? STAMPS.find(has) ?? (STAMPS[0] as Stamp);
  let chosen: Stamp | null = null;
  let now = -1;
  const sheet = h('div', { class: 'stock' });
  const story = h('div', { class: 'p-tale' });
  const book = h('div', { class: 'p-book' }, sheet, story);

  const mark = (): void => {
    for (const slot of sheet.querySelectorAll('.slot')) slot.classList.toggle('on', slot.getAttribute('data-stamp') === chosen?.id);
  };
  const choose = (stamp: Stamp): void => {
    if (chosen === stamp) return;
    chosen = stamp;
    const mine = has(stamp);
    story.classList.toggle('unknown', !mine);
    story.replaceChildren(
      ...[
        rareStamp(stamp, mine, 'large'),
        h('p', { class: `kind of-${stamp.kind}` }, p(KINDS[stamp.kind])),
        h('h2', {}, mine ? tr(stamp.name) : p('stampUnknown')),
        h('p', { class: 'text' }, mine ? prose(stamp.fact) : p('stampHides', { name: roundName(stamp.round) })),
        mine && hooks.read
          ? h('button', { class: 'btn small ghost', 'data-left': '.slot.on', 'data-up': '.slot.on', 'data-down': '.p-page.on', onclick: () => hooks.read?.({ cs: `${stamp.name.cs}. ${stamp.fact.cs}`, en: `${stamp.name.en}. ${stamp.fact.en}` }) }, icon('speaker'), t('readFact'))
          : null,
      ].filter((n): n is HTMLElement => n !== null),
    );
    mark();
    if (fresh(stamp)) hooks.looked(stamp.id);
  };
  /** With a gamepad, one press more leads to the button that reads aloud. */
  const press = (stamp: Stamp): void => {
    choose(stamp);
    story.querySelector<HTMLElement>('.btn')?.focus({ preventScroll: true });
  };
  const slot = (stamp: Stamp): HTMLElement => {
    const mine = has(stamp);
    return h(
      'button',
      { class: `slot${mine ? '' : ' empty'}`, 'data-stamp': stamp.id, 'data-first': stamp === first, 'aria-label': mine ? tr(stamp.name) : p('stampUnknown'), onclick: () => press(stamp), onfocus: () => choose(stamp), onblur: (e: Event) => (e.currentTarget as HTMLElement).querySelector('.fresh')?.remove() },
      rareStamp(stamp, mine),
      fresh(stamp) ? h('span', { class: 'fresh' }, t('brandNew')) : null,
    );
  };
  const turn = (page: number): void => {
    if (page === now) return;
    if (now >= 0) hooks.sound('page');
    now = page;
    const { rounds } = PARTS[page] as (typeof PARTS)[number];
    const stamps = rounds.flatMap(stampsOf);
    sheet.replaceChildren(...rounds.map((round) => h('div', { class: 'strip' }, h('small', {}, roundName(round)), ...stampsOf(round).map(slot))));
    book.classList.remove('turning');
    void book.offsetWidth;
    book.classList.add('turning');
    tabs.forEach((tab, i) => tab.classList.toggle('on', i === page));
    choose(stamps.find((s) => s === first) ?? stamps.find(fresh) ?? stamps.find(has) ?? (stamps[0] as Stamp));
    mark();
  };
  const tabs = PARTS.map((part, i) => {
    const stamps = part.rounds.flatMap(stampsOf);
    return h('button', { class: `p-page ${part.id}${stamps.some(fresh) ? ' dot' : ''}`, onclick: (e: Event) => {
      (e.currentTarget as HTMLElement).classList.remove('dot');
      turn(i);
    } }, h('b', {}, tr(part.name)), h('small', {}, outOf(stamps.filter(has).length, stamps.length)));
  });
  turn(PARTS.findIndex(({ id }) => id === partOf(first.round)));
  const purse = h('div', { class: 'p-purse' }, postIcon('stamp'), outOf(found.size, STAMPS.length));
  return h('div', { class: 'screen post p-album p-veil' }, topBar(p('stamps'), hooks.back, purse), h('nav', { class: 'p-pages' }, ...tabs), book);
}
