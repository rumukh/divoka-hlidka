import { h, icon, photo } from './dom';
import { placeArt, postMedal, stampArt, wareArt } from './post-drawings';
import { amount } from './post-strings';
import { postIcon } from './round-icons';
import { number, t } from './strings';
import type { ColleagueId } from '../round/crew';
import { COLLEAGUE_LOOKS } from '../round/looks';
import type { Stamp } from '../round/stamps';
import { partOf, type RoundId } from '../round/types';

/** Building blocks that all menus of world 2 share. */

/** The nuts she has. */
export const nutPurse = (nuts: number): HTMLElement => h('div', { class: 'p-purse', 'aria-label': amount(nuts, 'nut') }, postIcon('nut'), h('span', { class: 'amount' }, number(nuts)));

/** A price, or what something brings. */
export const cost = (nuts: number, sign = ''): HTMLElement => h('span', { class: 'p-cost' }, postIcon('nut'), `${sign}${number(nuts)}`);

/** Rare stamps to spend. */
export const stampPurse = (stamps: number): HTMLElement => h('div', { class: 'p-purse stamps', 'aria-label': amount(stamps, 'stamp') }, postIcon('stamp'), h('span', { class: 'amount' }, number(stamps)));

/** The top of a screen: the way back, its name on an enamel sign, and what belongs to the right. */
export const topBar = (title: string, back: () => void, ...right: (HTMLElement | null)[]): HTMLElement =>
  h('div', { class: 'p-head' }, h('button', { class: 'btn ghost round', 'aria-label': t('back'), 'data-back': true, onclick: back }, icon('back')), h('h2', { class: 'enamel' }, title), h('div', { class: 'space' }), ...right);

/** A picture printed as a stamp with a perforated edge. */
export const printed = (picture: HTMLElement, kind = ''): HTMLElement => h('span', { class: `p-stamp ${kind}` }, h('i'), picture);

/** The picture of a round. */
export const roundPhoto = (id: RoundId, kind = ''): HTMLElement => photo(`post-level-${id}`, placeArt(id, partOf(id)), kind);

/** Somebody of the post office. Of those who are not there yet one sees a shadow; it is made of a picture without a background. */
export function matePhoto(who: ColleagueId, kind: '' | 'shadow' = ''): HTMLElement {
  const { fur } = COLLEAGUE_LOOKS[who];
  return photo(kind === 'shadow' ? `post-fur-${fur}` : `crew-${who}`, wareArt({ slot: 'fur', id: fur }), kind);
}

/** The desk of the post office, behind maps and letters. */
export const desk = (): HTMLElement => h('div', { class: 'p-desk' }, photo('post-desk', h('span')));

/** A rare stamp as it sits in the album. `found`: otherwise only its place is there. */
export const rareStamp = (stamp: Stamp, found: boolean, kind = ''): HTMLElement =>
  found ? printed(photo(`stamp-${stamp.id}`, stampArt(stamp.kind)), `rare ${kind}`) : h('span', { class: `p-stamp rare missing ${kind}` }, h('i'), postIcon('stamp'));

/** Three small places for the stamps of a round. */
export const stampRow = (found: readonly number[]): HTMLElement =>
  h('span', { class: 'p-three' }, ...[0, 1, 2].map((i) => {
    const place = postIcon('stamp');
    if (found.includes(i)) place.classList.add('on');
    return place;
  }));

export const medalOf = (medal: number, kind = ''): HTMLElement => h('span', { class: `p-medal ${kind}`, html: postMedal(medal) });

/** Writes a new amount into a purse and lets it hop. */
export function pay(purse: HTMLElement, left: number): void {
  const field = purse.querySelector('.amount');
  if (field) field.textContent = number(left);
  purse.classList.remove('hop');
  void purse.offsetWidth;
  purse.classList.add('hop');
}
