import type { PostCorner } from '../app/post-journey';
import type { PostItem } from '../round/looks';
import { h, icon } from './dom';
import { nightDoor } from './post-door';
import { nutPurse } from './post-bits';
import { airMailLogo, postLogo, postmark, wareArt, waxSeal } from './post-drawings';
import { p } from './post-strings';
import { postIcon } from './round-icons';
import { lang, t, tr } from './strings';

/** The first screens of world 2: its title on a letter from the post office, and the staff card on the first day. */

export interface PostTitleView {
  player: string;
  nuts: number;
  /** What the big button does, and where. */
  label: string;
  where: string;
  /** Corners that are there by now, and whether something new waits in them. */
  corners: ReadonlyMap<PostCorner, boolean>;
  /** How far one is in world 1, for the door that leads there. */
  flights: { done: number; all: number };
}

export interface PostTitleActions {
  go(): void;
  to(corner: PostCorner): void;
  settings(): void;
  parents(): void;
  pilots(): void;
  /** Back to world 1. */
  world(): void;
  /** Somebody has touched the picture beside the letter. */
  poke(x: number, y: number): void;
}

interface Corner {
  sign: SVGSVGElement;
  name: string;
  /** Under a small sign there is less room. */
  short?: string;
}
const cornerOf = (corner: PostCorner): Corner => {
  switch (corner) {
    case 'map':
      return { sign: icon('map'), name: t('map') };
    case 'daily':
      return { sign: postIcon('calendar'), name: p('daily') };
    case 'crew':
      return { sign: icon('paw'), name: p('crew') };
    case 'course':
      return { sign: postIcon('course'), name: p('course'), short: p('courseShort') };
    case 'wardrobe':
      return { sign: icon('hanger'), name: t('wardrobe') };
    case 'stamps':
      return { sign: icon('book'), name: p('stamps'), short: p('stampsShort') };
    case 'letters':
      return { sign: postIcon('express'), name: p('letters'), short: p('lettersShort') };
    case 'feats':
      return { sign: icon('cup'), name: t('feats') };
    case 'stars':
      return { sign: icon('sky'), name: t('stars'), short: t('starsShort') };
  }
};

export const worldLogo = (): HTMLElement => (lang() === 'cs' ? postLogo() : airMailLogo());

export function postTitleScreen(view: PostTitleView, actions: PostTitleActions): HTMLElement {
  const { corners } = view;
  const has = (list: readonly PostCorner[]): PostCorner[] => list.filter((c) => corners.has(c));
  const ways = has(['map', 'daily']);
  const nest = has(['crew', 'course', 'wardrobe', 'stamps', 'letters', 'feats', 'stars']);
  const corner = (c: PostCorner, small: boolean): HTMLElement => {
    const { sign, name, short = name } = cornerOf(c);
    const dot = corners.get(c) ?? false;
    return h(
      'button',
      { class: `${small ? 'p-nook' : 'btn'}${dot ? ' dot' : ''}`, 'data-corner': c, 'aria-label': dot ? `${name} (${t('somethingNew')})` : name, onclick: () => actions.to(c) },
      small ? h('span', { class: 'sign' }, sign) : sign,
      h('span', {}, small ? short : name),
    );
  };
  const root = h(
    'div',
    { class: 'screen post p-title' },
    h(
      'div',
      { class: 'p-letter' },
      h('span', { class: 'cancel', html: postmark(p('office').toUpperCase(), '♥', p('world').toUpperCase(), { waves: true }) }),
      worldLogo(),
      h('div', { class: 'hello' }, t('hello', { name: view.player })),
      h('button', { class: 'btn gold big onward', 'data-first': true, onclick: actions.go }, icon('play'), h('span', {}, view.label, view.where ? h('small', {}, view.where) : null)),
      h('div', { class: 'row' }, ...ways.map((c) => corner(c, false)), ...(ways.length < 2 ? nest.map((c) => corner(c, false)) : [])),
      ways.length < 2 ? null : h('div', { class: `nest n${nest.length}` }, ...nest.map((c) => corner(c, true))),
      h('span', { class: 'wax', html: waxSeal() }),
    ),
    h('div', { class: 'who' }, nutPurse(view.nuts), h('button', { class: 'btn ghost small', onclick: actions.pilots }, view.player)),
    nightDoor(view.flights.done, view.flights.all, actions.world),
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost small', onclick: actions.parents }, icon('family'), t('parents')), h('button', { class: 'btn ghost round', 'aria-label': t('settings'), onclick: actions.settings }, icon('gear'))),
  );
  root.addEventListener('pointerdown', (e) => {
    if (e.target === root) actions.poke((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  });
  return root;
}

// ------------------------------------------------------------------------------- the first day

/** Names to choose from; the first one is hers unless the child finds another. */
const NAMES: Record<'cs' | 'en', readonly string[]> = {
  cs: ['Vločka', 'Čiperka', 'Borůvka', 'Sněženka', 'Žofinka'],
  en: ['Vločka', 'Hazel', 'Skye', 'Juniper', 'Pip'],
};

/** The staff card. `furs`: those she may have for nothing. `dress` shows one on her at once. */
export function staffCardScreen(furs: readonly PostItem[], hooks: { dress(fur: string): void; stamp(): void; done(name: string, fur: string): void; back: (() => void) | null }): HTMLElement {
  const names = NAMES[lang()];
  let fur = furs[0]?.id ?? 'silver';
  let over = false;
  const input = h('input', { type: 'text', maxlength: '12', value: names[0], autocomplete: 'off', spellcheck: 'false', 'aria-label': p('name'), onkeydown: (e: KeyboardEvent) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    finish();
  }, oninput: () => mark() });
  const tags = names.map((name) => h('button', { class: 'tag', onclick: () => {
    input.value = name;
    mark();
  } }, name));
  const mark = (): void => tags.forEach((tag, i) => tag.classList.toggle('on', names[i] === input.value.trim()));
  const swatches = furs.map((item) => h('button', { class: 'swatch', 'aria-label': tr(item.name), onclick: () => {
    fur = item.id;
    choose();
    hooks.dress(fur);
  } }, wareArt(item), h('small', {}, tr(item.name))));
  const choose = (): void => swatches.forEach((swatch, i) => {
    const on = furs[i]?.id === fur;
    swatch.classList.toggle('on', on);
    swatch.setAttribute('aria-pressed', String(on));
  });
  const stamp = h('span', { class: 'approved', html: postmark(p('office').toUpperCase(), p('accepted').toUpperCase(), 'RAZÍTKO', { color: '#cf3440' }) });
  const finish = (): void => {
    if (over) return;
    over = true;
    input.blur();
    root.classList.add('stamped');
    hooks.stamp();
    setTimeout(() => hooks.done(input.value.trim() || (names[0] as string), fur), 1150);
  };
  const field = (label: string, ...value: (Node | string | null)[]): HTMLElement => h('div', { class: 'line' }, h('span', {}, label), h('div', {}, ...value));
  const root = h(
    'div',
    { class: 'screen post p-first' },
    hooks.back ? h('button', { class: 'btn ghost round away', 'aria-label': t('back'), 'data-back': true, onclick: hooks.back }, icon('back')) : null,
    h(
      'div',
      { class: 'p-sheet p-air id-card' },
      h('div', { class: 'top' }, postIcon('horn'), h('div', {}, h('small', {}, p('office')), h('h2', {}, p('card')))),
      h('p', { class: 'ask' }, p('cardAsk')),
      field(p('name'), h('div', { class: 'write' }, input), h('div', { class: 'tags' }, ...tags)),
      field(p('species'), h('b', {}, p('flyingSquirrel')), h('i', {}, 'Pteromys volans')),
      furs.length > 1 ? field(p('cardFur'), h('div', { class: 'swatches' }, ...swatches)) : null,
      stamp,
      h('div', { class: 'go' }, h('button', { class: 'btn gold big', 'data-first': true, onclick: finish }, p('cardGo'))),
    ),
  );
  mark();
  choose();
  return root;
}
