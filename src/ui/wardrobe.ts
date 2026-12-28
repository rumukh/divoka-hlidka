import { LOOK_ITEMS, type LookItem, type LookSlot } from '../game/looks';
import { LEVELS } from '../game/levels';
import { measure } from '../game/progress';
import type { HeroId, LevelId } from '../game/types';
import { goodsKey, onSale } from '../app/journey';
import { dress, give, hasCzech, lookOf, owns, type Pilot } from '../save/save';
import { batName, portrait } from './cast';
import { h, icon } from './dom';
import { dust, itemArt } from './drawings';
import { header } from './screens';
import { number, type StringKey, t, tr } from './strings';
import { outOf } from './words';

/** The wardrobe: everything a bat can wear. Clothes belong to the whole patrol, fur and wings by nature to one bat. */

export interface WardrobeHooks {
  /** Shows a look on the bat without saving it. */
  preview(look: Pilot['look'], bat: HeroId, turned: boolean): void;
  save(): void;
  sound(id: string): void;
  bought(): void;
  /** Things that can be bought and have not been looked at. */
  fresh: ReadonlySet<string>;
  back(): void;
}

const SLOTS: readonly { slot: LookSlot; label: StringKey }[] = [
  { slot: 'fur', label: 'slotFur' },
  { slot: 'wings', label: 'slotWings' },
  { slot: 'hat', label: 'slotHat' },
  { slot: 'neck', label: 'slotNeck' },
  { slot: 'trail', label: 'slotTrail' },
];

/** What has to happen before an item is sold, or null when it is for sale. */
function condition(item: LookItem, pilot: Pilot): string | null {
  const { needs } = item;
  if (!needs || onSale(pilot, item)) return null;
  if ('what' in needs) return `${item.quest ? tr(item.quest) : ''} ${needs.goal > 1 ? outOf(measure(pilot, needs.what), needs.goal) : ''}`.trim();
  if ('stars' in needs) return t('needStars', { n: needs.stars });
  return t(needs.medal ? 'needMedal' : 'needLevel', { name: tr(LEVELS[needs.level as LevelId].name) });
}

type Ware = LookItem | null;

/** The shelf of a slot: first what the bat has by nature, then what is owned, then the rest. Without Czech nobody can find golden letters. */
export function shelf(pilot: Pilot, bat: HeroId, slot: LookSlot): Ware[] {
  const asksForLetters = ({ needs }: LookItem): boolean => needs !== undefined && 'what' in needs && needs.what === 'letters';
  const reachable = (item: LookItem): boolean => hasCzech(pilot) || !asksForLetters(item) || owns(pilot, slot, item.id) || onSale(pilot, item);
  const all = LOOK_ITEMS.filter((i) => i.slot === slot && reachable(i));
  const have = (i: LookItem): number => (owns(pilot, slot, i.id) ? 0 : 1);
  const list: Ware[] = [...all].sort((a, b) => have(a) - have(b));
  if (slot === 'hat' || slot === 'neck') list.unshift(null);
  if (bat !== 'usak' && (slot === 'fur' || slot === 'wings')) list.unshift({ id: bat, slot, name: { cs: t('byNature'), en: t('byNature') }, price: 0 });
  return list;
}

export function wardrobeScreen(pilot: Pilot, who: HeroId, hooks: WardrobeHooks): HTMLElement {
  let bat = who;
  let slot: LookSlot = 'fur';
  let look = { ...lookOf(pilot, bat) };
  let chosen: string | null = look.fur;
  let wares = shelf(pilot, bat, slot);
  const items = h('div', { class: 'items' });
  const act = h('div', { class: 'act' });
  const tabs = h('div', { class: 'tabs' });
  const root = h('div', { class: 'screen wardrobe' }, header(t('wardrobe'), hooks.back, pilot.dust), h('div', { class: 'shop panel' }, tabs, items, act));

  const turned = (): boolean => slot === 'wings';
  const wear = (id: string | null): void => {
    look = { ...look, [slot]: id };
    dress(pilot, look, bat);
    hooks.sound('equip');
    hooks.save();
    draw();
  };
  const open = (next: LookSlot): void => {
    slot = next;
    chosen = look[slot];
    wares = shelf(pilot, bat, slot);
    hooks.preview(look, bat, turned());
    draw();
    items.scrollTop = 0;
  };
  const cell = (item: Ware): HTMLElement => {
    const id = item?.id ?? null;
    const have = !item || owns(pilot, item.slot, item.id);
    const why = item && !have ? condition(item, pilot) : null;
    const fresh = item !== null && !have && hooks.fresh.has(goodsKey(item));
    return h(
      'button',
      { class: `item${chosen === id ? ' on' : ''}${why ? ' locked' : ''}`, 'data-first': chosen === id, onclick: () => {
        const buy = chosen === id ? act.querySelector<HTMLElement>('button') : null;
        if (buy) {
          buy.focus();
          return;
        }
        chosen = id;
        hooks.sound('ui_move');
        hooks.preview({ ...look, [slot]: id }, bat, turned());
        if (have && look[slot] !== id) wear(id);
        else draw();
      } },
      h('div', { class: 'art', html: itemArt(item) }),
      item ? tr(item.name) : t('nothing'),
      have ? (look[slot] === id ? h('span', { class: 'why' }, t('wearing')) : null) : why ? h('span', { class: 'why' }, why) : dust((item as LookItem).price),
      fresh ? h('span', { class: 'fresh' }, t('brandNew')) : null,
    );
  };
  const draw = (): void => {
    tabs.replaceChildren(
      ...SLOTS.map((s) => {
        const dot = LOOK_ITEMS.some((i) => i.slot === s.slot && hooks.fresh.has(goodsKey(i)) && !owns(pilot, i.slot, i.id));
        return h('button', { class: `btn ${s.slot === slot ? 'on' : 'ghost'}${dot ? ' dot' : ''}`, onclick: () => {
          hooks.sound('ui_move');
          open(s.slot);
        } }, t(s.label));
      }),
    );
    items.replaceChildren(...wares.map(cell));
    const item = LOOK_ITEMS.find((i) => i.slot === slot && i.id === chosen);
    act.replaceChildren();
    if (!item || owns(pilot, item.slot, item.id)) return;
    const why = condition(item, pilot);
    if (why) act.append(why);
    else if (pilot.dust < item.price) act.append(t('notEnough', { n: number(item.price - pilot.dust) }), icon('star'));
    else {
      act.append(
        h('button', { class: 'btn gold', onclick: () => {
          pilot.dust -= item.price;
          give(pilot, item.slot, item.id);
          hooks.sound('coin');
          hooks.bought();
          (root.querySelector('.dust') as HTMLElement).textContent = number(pilot.dust);
          wear(item.id);
          items.querySelector<HTMLElement>('.on')?.focus({ preventScroll: true });
        } }, t('buy'), dust(item.price)),
      );
    }
    items.querySelector('.on')?.scrollIntoView({ block: 'nearest' });
  };
  draw();
  if (pilot.crew.length > 1) {
    const row = h('div', { class: 'riders' });
    const mark = (): void => {
      for (const button of row.children) button.classList.toggle('on', button.getAttribute('data-bat') === bat);
    };
    row.append(
      ...pilot.crew.map((id) =>
        h('button', { class: 'rider', 'data-bat': id, 'aria-label': batName(pilot, id), onclick: () => {
          bat = id;
          look = { ...lookOf(pilot, bat) };
          hooks.sound('ui_move');
          open(slot);
          mark();
        } }, portrait(id)),
      ),
    );
    mark();
    root.append(row);
  }
  return root;
}
