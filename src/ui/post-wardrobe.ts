import { wareKey } from '../app/post-journey';
import type { ColleagueId } from '../round/crew';
import { COLLEAGUE_LOOKS, POST_LOOKS, type PostItem, type PostLook, type PostSlot } from '../round/looks';
import { buyPost, calledPost, dressPost, forSale, ownsPost, postLookOf } from '../save/post';
import type { Pilot } from '../save/save';
import { h, icon } from './dom';
import { cost, matePhoto, nutPurse, pay, topBar } from './post-bits';
import { wareArt } from './post-drawings';
import { roundName } from './post-map';
import { amount, p } from './post-strings';
import { t, tr } from './strings';

/** The wardrobe of the post office. Clothes belong to everybody, a coat of fur by nature to one of them. */

export interface PostWardrobeHooks {
  /** Shows a look on her without saving it. */
  preview(look: PostLook, who: ColleagueId): void;
  face(turned: boolean): void;
  save(): void;
  sound(id: string): void;
  bought(): void;
  /** Things that can be bought and have not been looked at. */
  fresh: ReadonlySet<string>;
  back(): void;
}

const SLOTS: readonly PostSlot[] = ['fur', 'hat', 'bag', 'neck', 'trail'];
const slotName = (slot: PostSlot): string => (slot === 'bag' ? p('slotBag') : t(({ fur: 'slotFur', hat: 'slotHat', neck: 'slotNeck', trail: 'slotTrail' } as const)[slot]));

type Ware = PostItem | null;

/** What has to happen before something is sold, or null when it is for sale. */
function condition(pilot: Pilot, item: PostItem): string | null {
  const { needs } = item;
  if (!needs || forSale(pilot, item)) return null;
  const { medal = 1 } = needs;
  const name = roundName(needs.round);
  return medal > 1 ? p('needMedal', { medal: t(`medal${medal}`), name }) : p('needRound', { name });
}

/** The shelf of a slot: first what she has by nature, then what is owned, then the rest. */
export function postShelf(pilot: Pilot, who: ColleagueId, slot: PostSlot): Ware[] {
  const have = (i: PostItem): number => (ownsPost(pilot, slot, i.id) ? 0 : 1);
  const list: Ware[] = POST_LOOKS.filter((i) => i.slot === slot).sort((a, b) => have(a) - have(b));
  if (slot === 'hat' || slot === 'bag' || slot === 'neck') list.unshift(null);
  if (slot === 'fur' && who !== 'vlocka') list.unshift({ id: COLLEAGUE_LOOKS[who].fur, slot, name: { cs: t('byNature'), en: t('byNature') }, price: 0 });
  return list;
}

export function postWardrobeScreen(pilot: Pilot, whose: ColleagueId, hooks: PostWardrobeHooks): HTMLElement {
  const { post } = pilot;
  let who = whose;
  let slot: PostSlot = 'fur';
  let look = { ...postLookOf(pilot, who) };
  let chosen: string | null = look.fur;
  let wares = postShelf(pilot, who, slot);
  let turned = false;
  const items = h('div', { class: 'items' });
  const act = h('div', { class: 'act' });
  const tabs = h('div', { class: 'tabs' });
  const purse = nutPurse(post.nuts);

  const has = (item: Ware): boolean => !item || ownsPost(pilot, item.slot, item.id);
  const wear = (id: string | null): void => {
    look = { ...look, [slot]: id };
    dressPost(pilot, look, who);
    hooks.sound('sew');
    hooks.save();
    draw();
  };
  const open = (next: PostSlot): void => {
    slot = next;
    chosen = look[slot];
    wares = postShelf(pilot, who, slot);
    hooks.preview(look, who);
    draw();
    items.scrollTop = 0;
  };
  const cell = (item: Ware): HTMLElement => {
    const id = item?.id ?? null;
    const have = has(item);
    const why = item && !have ? condition(pilot, item) : null;
    const fresh = item !== null && !have && hooks.fresh.has(wareKey(item));
    return h(
      'button',
      { class: `p-ware${chosen === id ? ' on' : ''}${why ? ' locked' : ''}`, 'data-first': chosen === id, onclick: () => {
        const buy = chosen === id ? act.querySelector<HTMLElement>('button') : null;
        if (buy) {
          buy.focus();
          return;
        }
        chosen = id;
        hooks.sound('ui_move');
        hooks.preview({ ...look, [slot]: id }, who);
        if (have && look[slot] !== id) wear(id);
        else draw();
      } },
      wareArt(item),
      h('b', {}, item ? tr(item.name) : t('nothing')),
      have ? (look[slot] === id ? h('small', { class: 'worn' }, icon('check'), p('wears')) : null) : why ? h('small', { class: 'why' }, why) : cost((item as PostItem).price),
      fresh ? h('span', { class: 'fresh' }, t('brandNew')) : null,
    );
  };
  const draw = (): void => {
    tabs.replaceChildren(
      ...SLOTS.map((each) => {
        const dot = POST_LOOKS.some((i) => i.slot === each && hooks.fresh.has(wareKey(i)) && !ownsPost(pilot, i.slot, i.id));
        return h('button', { class: `btn small ${each === slot ? 'on' : 'ghost'}${dot ? ' dot' : ''}`, onclick: () => {
          hooks.sound('ui_move');
          open(each);
        } }, slotName(each));
      }),
    );
    const { scrollTop } = items;
    const focused = items.contains(document.activeElement);
    items.replaceChildren(...wares.map(cell));
    items.scrollTop = scrollTop;
    const item = POST_LOOKS.find((i) => i.slot === slot && i.id === chosen);
    act.replaceChildren();
    if (item && !has(item)) {
      const why = condition(pilot, item);
      if (why) act.append(why);
      else if (post.nuts < item.price) act.append(t('notEnough', { n: amount(item.price - post.nuts, 'nut') }));
      else {
        act.append(
          h('button', { class: 'btn gold', onclick: () => {
            if (!buyPost(pilot, item.slot, item.id)) return;
            hooks.sound('nuts_pay');
            hooks.bought();
            pay(purse, post.nuts);
            wear(item.id);
            items.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
          } }, t('buy'), cost(item.price)),
        );
      }
    }
    const on = items.querySelector<HTMLElement>('.on');
    on?.scrollIntoView({ block: 'nearest' });
    // The button that was pressed has just been drawn anew.
    if (focused) (act.querySelector<HTMLElement>('button') ?? on)?.focus({ preventScroll: true });
  };
  draw();
  const spin = h('button', { class: 'btn ghost small spin', onclick: () => {
    turned = !turned;
    hooks.face(turned);
  } }, icon('again'), p('turnRound'));
  const root = h('div', { class: 'screen post p-wardrobe' }, topBar(t('wardrobe'), hooks.back, purse), h('div', { class: 'p-sheet shop' }, tabs, items, act), spin);
  if (post.crew.length > 1) {
    const row = h('div', { class: 'p-mates' });
    const mark = (): void => {
      for (const button of row.children) button.classList.toggle('on', button.getAttribute('data-who') === who);
    };
    row.append(
      ...post.crew.map((id) =>
        h('button', { class: 'p-mate', 'data-who': id, 'aria-label': calledPost(pilot, id), onclick: () => {
          who = id;
          look = { ...postLookOf(pilot, who) };
          hooks.sound('ui_move');
          open(slot);
          mark();
        } }, matePhoto(id)),
      ),
    );
    mark();
    root.append(row);
  }
  return root;
}
