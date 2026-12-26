import { FURS, LOOK_ITEMS, type LookItem, type LookSlot, TRAILS, WINGS } from '../game/looks';
import { LEVELS } from '../game/levels';
import { type FlightResult, LEVEL_IDS, type LevelId } from '../game/types';
import type { LearnEvent, SkillId, StrandId, Text, Tier } from '../learn/types';
import { type LevelProgress, levelOpen, owns, type Pilot, type Settings, today } from '../save/save';
import { url } from '../view/assets';
import { h, icon } from './dom';
import { lang, number, t, tr } from './strings';

/** The full-screen parts of the interface. Each function builds one and knows nothing of the rest. */

const picture = (name: string): string => url(`img/${name}`);

const ahead: HTMLImageElement[] = [];
/** Loads pictures in the background, so that no screen opens with an empty frame. */
export function loadPictures(names: readonly string[]): void {
  for (const name of names) {
    const image = new Image();
    image.src = picture(name);
    ahead.push(image);
  }
}

// ---------------------------------------------------------------------------------- medals

const METALS: readonly [string, string, string][] = [
  ['#f0b48a', '#b8693a', '#6e3515'],
  ['#ffffff', '#a9b6d6', '#5a6690'],
  ['#fff0a8', '#ffb52e', '#a05a08'],
  ['#ffffff', '#8fe6ff', '#6a5be0'],
];

export function medalSvg(medal: 0 | 1 | 2 | 3 | 4): string {
  if (medal === 0) return '';
  const [light, mid, dark] = METALS[medal - 1] as [string, string, string];
  const id = `m${medal}`;
  const rays = Array.from({ length: 24 }, (_, i) => {
    const a = (i / 24) * Math.PI * 2;
    const b = ((i + 0.5) / 24) * Math.PI * 2;
    return `${i ? 'L' : 'M'}${(60 + Math.cos(a) * 54).toFixed(1)} ${(60 + Math.sin(a) * 54).toFixed(1)}L${(60 + Math.cos(b) * 48).toFixed(1)} ${(60 + Math.sin(b) * 48).toFixed(1)}`;
  }).join('');
  return `<svg viewBox="0 0 120 120" width="100%" height="100%" role="img" aria-label="${t(`medal${medal}` as 'medal1')}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="0.7" y2="1"><stop offset="0" stop-color="${light}"/><stop offset="0.55" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <linearGradient id="${id}b" x1="1" y1="1" x2="0.2" y2="0"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
    <path d="${rays}Z" fill="${dark}"/><circle cx="60" cy="59" r="46" fill="url(#${id})"/><circle cx="60" cy="59" r="37" fill="url(#${id}b)" stroke="${dark}" stroke-width="1.6" stroke-opacity="0.5"/>
    <path d="M60 52c-4-7-8-10-10-10 1 4 1 7 2 10-9-6-19-4-26 6 7-2 11-1 13 4 5-2 9-1 11 4 4-2 7-1 10 5 3-6 6-7 10-5 2-5 6-6 11-4 2-5 6-6 13-4-7-10-17-12-26-6 1-3 1-6 2-10-2 0-6 3-10 10z" fill="${dark}"/>
    <path d="M36 28a40 40 0 0 1 30-8" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.7"/>
    ${medal === 4 ? '<path d="M88 22l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM26 84l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff"/>' : ''}</svg>`;
}

// ------------------------------------------------------------------------------------ title

export interface TitleActions {
  fly(): void;
  wardrobe(): void;
  stars(): void;
  settings(): void;
  parents(): void;
  pilots(): void;
}

export function logo(): HTMLElement {
  return h('h1', { class: 'logo' }, h('b', {}, 'Divoká'), h('b', {}, 'hlídka'), h('small', {}, t('world')));
}

export function titleScreen(pilot: Pilot, actions: TitleActions): HTMLElement {
  const button = (name: string, label: string, go: () => void, kind = ''): HTMLElement => h('button', { class: `btn ${kind}`, onclick: go }, icon(name), label);
  return h(
    'div',
    { class: 'screen home' },
    h(
      'div',
      { class: 'side' },
      logo(),
      h('div', { class: 'hello' }, t('hello', { name: pilot.name })),
      h('button', { class: 'btn gold big', 'data-first': true, onclick: actions.fly }, icon('play'), t('fly')),
      h('div', { class: 'row' }, button('hanger', t('wardrobe'), actions.wardrobe), button('star', t('stars'), actions.stars)),
    ),
    h('div', { class: 'who' }, h('div', { class: 'purse' }, icon('star'), number(pilot.dust)), h('button', { class: 'btn ghost small', onclick: actions.pilots }, pilot.name)),
    h('div', { class: 'foot' }, button('family', t('parents'), actions.parents, 'ghost small'), h('button', { class: 'btn ghost round', 'aria-label': t('settings'), onclick: actions.settings }, icon('gear'))),
  );
}

export function header(title: string, back: () => void, dust?: number): HTMLElement {
  return h(
    'div',
    { class: 'head' },
    h('button', { class: 'btn ghost round', 'aria-label': t('back'), 'data-back': true, onclick: back }, icon('back')),
    h('h2', {}, title),
    h('div', { class: 'space' }),
    dust === undefined ? null : h('div', { class: 'purse' }, icon('star'), h('span', { class: 'dust' }, number(dust))),
  );
}

// ----------------------------------------------------------------------------------- levels

export function levelsScreen(pilot: Pilot, skillName: (id: SkillId) => string, go: (id: LevelId) => void, back: () => void): HTMLElement {
  const next = LEVEL_IDS.find((id) => levelOpen(pilot, id) && !pilot.levels[id]?.medal) ?? 'cave';
  const cards = LEVEL_IDS.map((id, i) => {
    const level = LEVELS[id];
    if (!level) return null;
    const p: LevelProgress = pilot.levels[id] ?? { plays: 0, best: 0, medal: 0, gems: 0, badges: [], secret: false, modes: [], air: 0 };
    const open = levelOpen(pilot, id);
    const before = LEVELS[LEVEL_IDS[i - 1] as LevelId];
    const skills = [...new Set(level.skills)].slice(0, 4).map(skillName).join(', ');
    return h(
      'button',
      { class: 'level', disabled: !open, 'data-first': id === next, style: { animationDelay: `${i * 0.07}s` }, onclick: () => go(id) },
      h('span', { class: 'num' }, String(i + 1)),
      p.medal ? h('span', { class: 'medal', html: medalSvg(p.medal) }) : null,
      h('div', { class: 'pic', style: { backgroundImage: `url("${picture(`level-${id}.webp`)}")` } }),
      h(
        'div',
        { class: 'body' },
        h('h3', {}, tr(level.name)),
        h('p', {}, open ? tr(level.motto) : ''),
        open ? h('p', {}, h('b', {}, `${t('practises')}: `), skills) : null,
        open ? h('div', { class: 'gems', 'aria-label': `${t('moonstones')}: ${p.gems}/3` }, ...[0, 1, 2].map((k) => {
          const node = icon('moonstone');
          if (k < p.gems) node.classList.add('on');
          return node;
        }), p.best ? h('span', { style: { marginLeft: 'auto', color: 'var(--gold)', fontWeight: '800' } }, number(p.best)) : null) : null,
      ),
      open ? null : h('div', { class: 'wait' }, icon('lock'), before ? t('locked', { name: tr(before.name) }) : ''),
    );
  });
  return h('div', { class: 'screen levels shade' }, header(t('levels'), back, pilot.dust), h('div', { class: 'cards' }, ...cards));
}

// --------------------------------------------------------------------------------- results

export interface ResultActions {
  next: (() => void) | null;
  again(): void;
  home(): void;
}

export function resultsScreen(name: Text, result: FlightResult, dust: number, record: boolean, news: string[], actions: ResultActions, tick: (share: number) => void): HTMLElement {
  const points = h('div', { class: 'points' }, '0');
  const start = performance.now() + 700;
  const count = (now: number): void => {
    const k = Math.min(1, Math.max(0, (now - start) / 1100));
    points.textContent = number(result.points * (1 - (1 - k) ** 3));
    if (k > 0 && k < 1) tick(k);
    if (k < 1 && (points.isConnected || now < start + 200)) requestAnimationFrame(count);
  };
  requestAnimationFrame(count);
  const fact = (name_: string, value: string, label: string): HTMLElement => h('div', { class: 'fact' }, icon(name_), h('b', {}, value), h('span', {}, label));
  return h(
    'div',
    { class: 'screen results center shade' },
    h(
      'div',
      { class: 'panel' },
      h('h2', {}, tr(name)),
      h('div', { class: 'medal', html: medalSvg(result.medal) }),
      points,
      record ? h('div', { class: 'record' }, t('record')) : null,
      h(
        'div',
        { class: 'facts' },
        fact('check', `${result.firstTry}/${result.answers}`, t('resTasks')),
        fact('bug', `${result.bugs}/${result.bugsTotal}`, t('resBugs')),
        fact('moonstone', `${Math.min(3, result.gems)}/3`, t('resGems')),
        fact('star', `+${number(dust)}`, t('resDust')),
      ),
      news.length ? h('div', { class: 'news' }, ...news.slice(0, 5).map((n) => h('span', { class: 'chip' }, icon('star'), n))) : null,
      h(
        'div',
        { class: 'go' },
        h('button', { class: 'btn ghost', onclick: actions.home }, icon('home'), t('quit')),
        h('button', { class: 'btn', 'data-first': actions.next === null, onclick: actions.again }, icon('again'), t('again')),
        actions.next ? h('button', { class: 'btn gold', 'data-first': true, onclick: actions.next }, t('nextLevel'), icon('play')) : null,
      ),
    ),
  );
}

export function learnNews(events: readonly LearnEvent[], skillName: (id: SkillId) => string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const e of events) {
    if (e.type === 'tierDown') continue;
    const text = e.type === 'tierUp' ? t('tierUp', { name: skillName(e.skill) }) : t('starLit', { name: skillName(e.skill) });
    if (!seen.has(text)) out.push(text);
    seen.add(text);
  }
  return out;
}

// -------------------------------------------------------------------------------- wardrobe

const SLOTS: readonly { slot: LookSlot; label: 'slotFur' | 'slotWings' | 'slotHat' | 'slotNeck' | 'slotTrail' }[] = [
  { slot: 'fur', label: 'slotFur' },
  { slot: 'wings', label: 'slotWings' },
  { slot: 'hat', label: 'slotHat' },
  { slot: 'neck', label: 'slotNeck' },
  { slot: 'trail', label: 'slotTrail' },
];

const GEAR_ART: Record<string, string> = {
  bow: '<path d="M50 50C30 20 12 25 12 50s18 30 38 0zM50 50C70 20 88 25 88 50s-18 30-38 0z" fill="#ff5f97"/><circle cx="50" cy="50" r="10" fill="#c92a6a"/>',
  goggles: '<path d="M8 48h84" stroke="#6b3a24" stroke-width="10"/><circle cx="31" cy="50" r="20" fill="#7be7ff" stroke="#d9a441" stroke-width="7"/><circle cx="69" cy="50" r="20" fill="#7be7ff" stroke="#d9a441" stroke-width="7"/>',
  wreath: '<ellipse cx="50" cy="54" rx="36" ry="17" fill="none" stroke="#5fae5b" stroke-width="7"/><g fill="#ff8fbd"><circle cx="20" cy="62" r="9"/><circle cx="50" cy="71" r="9"/><circle cx="80" cy="62" r="9"/></g><g fill="#fff3b0"><circle cx="35" cy="68" r="8"/><circle cx="66" cy="68" r="8"/><circle cx="50" cy="37" r="7"/></g>',
  cap: '<path d="M18 60a32 30 0 0 1 64 0z" fill="#ff5a4f"/><path d="M50 30a32 30 0 0 1 14 30H36a32 30 0 0 1 14-30z" fill="#fff0dc"/><path d="M14 58h50c18 0 28 6 30 14-24-6-54-6-80-2z" fill="#d93c36"/>',
  headphones: '<path d="M20 62V52a30 30 0 0 1 60 0v10" fill="none" stroke="#8089d6" stroke-width="9"/><rect x="10" y="54" width="18" height="30" rx="8" fill="#17c3b2"/><rect x="72" y="54" width="18" height="30" rx="8" fill="#17c3b2"/>',
  witch: '<path d="M50 14c14 2 20 8 18 14l-4-4 8 42H28z" fill="#7a5bd0"/><ellipse cx="50" cy="68" rx="42" ry="11" fill="#4b3790"/><path d="M29 60h42l1.500 8h-45z" fill="#ff9e3d"/><path d="M50 56l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z" fill="#ffe27a"/>',
  crown: '<path d="M16 74V34l17 17 17-27 17 27 17-17v40z" fill="#ffc64d" stroke="#c98a1c" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="62" r="6" fill="#ff4f7d"/><circle cx="30" cy="63" r="4.500" fill="#4fd0ff"/><circle cx="70" cy="63" r="4.500" fill="#8dff7a"/>',
  scarf: '<ellipse cx="50" cy="38" rx="34" ry="15" fill="none" stroke="#f2503b" stroke-width="15"/><ellipse cx="50" cy="38" rx="34" ry="15" fill="none" stroke="#ffd54f" stroke-width="15" stroke-dasharray="13 13"/><path d="M58 48l10 38 14-4-8-36z" fill="#f2503b"/><path d="M62 62l14-4 2 8-14 4z" fill="#ffd54f"/>',
  bowtie: '<path d="M50 50L16 32v36zM50 50l34-18v36z" fill="#1fb6a8" stroke="#178f84" stroke-width="4" stroke-linejoin="round"/><rect x="42" y="41" width="16" height="18" rx="6" fill="#178f84"/>',
  medal: '<path d="M26 14l24 40 24-40" fill="none" stroke="#a86a45" stroke-width="7"/><circle cx="50" cy="64" r="22" fill="#e8b84a" stroke="#c98a1c" stroke-width="4"/><path d="M56 51a14 14 0 1 0 6 24 13 13 0 0 1-6-24z" fill="#e6f0ff"/>',
};

function itemArt(item: LookItem | null): string {
  const svg = (body: string): string => `<svg viewBox="0 0 100 100">${body}</svg>`;
  if (!item) return svg('<circle cx="50" cy="50" r="27" fill="none" stroke="#8f9bea" stroke-width="7"/><path d="M31 69l38-38" stroke="#8f9bea" stroke-width="7"/>');
  if (item.slot === 'fur') {
    const f = FURS[item.id] as (typeof FURS)[string];
    return svg(`<path d="M28 40C20 14 26 6 32 6c8 4 13 16 14 28zM72 40c8-26 2-34-4-34-8 4-13 16-14 28z" fill="${f.ear}" stroke="${f.base}" stroke-width="5"/><circle cx="50" cy="58" r="34" fill="${f.base}"/><path d="M50 92a34 34 0 0 1-30-18c8-9 18-12 30-12s22 3 30 12a34 34 0 0 1-30 18z" fill="${f.belly}"/><circle cx="37" cy="56" r="9" fill="#fff"/><circle cx="63" cy="56" r="9" fill="#fff"/><circle cx="37" cy="57" r="6.500" fill="${f.iris}"/><circle cx="63" cy="57" r="6.500" fill="${f.iris}"/><circle cx="37" cy="57" r="3.500" fill="#120a20"/><circle cx="63" cy="57" r="3.500" fill="#120a20"/><path d="M45 72q5 5 10 0" stroke="#3a1524" stroke-width="3" fill="none" stroke-linecap="round"/>`);
  }
  if (item.slot === 'wings') {
    const w = WINGS[item.id] as (typeof WINGS)[string];
    const id = `w-${item.id}`;
    const rainbow = item.id === 'rainbow';
    const stops = rainbow ? ['#ff5a5a', '#ffd34a', '#5aff8a', '#5ac8ff', '#c05aff'].map((c, i) => `<stop offset="${i / 4}" stop-color="${c}"/>`).join('') : `<stop offset="0" stop-color="${w.root}"/><stop offset="1" stop-color="${w.tip}"/>`;
    const deco = ({ stars: '<path d="M62 40l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L53 47l6-1zM38 56l2 4 4 .5-3 3 .5 4.500-3.500-2-3.500 2 .5-4.500-3-3 4-.5z"/>', hearts: '<path d="M60 58c-11-8-8-15-3.500-14 2 .5 3.500 2 3.500 4 0-2 1.500-3.500 3.500-4C68 43 71 50 60 58zM36 68c-8-6-6-11-2.500-10 1.500.3 2.500 1.500 2.500 3 0-1.500 1-2.700 2.500-3 3.500-1 5.500 4-2.500 10z"/>', butterfly: '<circle cx="66" cy="46" r="10"/><circle cx="44" cy="58" r="7"/>' } as Record<string, string>)[item.id] ?? '';
    return svg(`<defs><linearGradient id="${id}" x1="0" y1="0.600" x2="1" y2="0.200">${stops}</linearGradient></defs><path d="M10 52C24 30 46 18 92 20c-5 12-6 24-3 40-9-4-17-3-24 6-6-6-13-6-20 4-6-7-14-9-26-6z" fill="url(#${id})" stroke="#160c33" stroke-width="3" stroke-linejoin="round"/><path d="M34 32L65 66M36 31L88 60M34 32L45 70" stroke="#160c33" stroke-width="2" opacity="0.600"/><g fill="${w.glow}">${deco}</g>`);
  }
  if (item.slot === 'trail') {
    const [a, b, c] = (TRAILS[item.id] as (typeof TRAILS)[string]).colors;
    const shape = ({ dust: '<circle r="9"/>', stars: '<path d="M0-12l3.500 7.500 8 1-6 5.700 1.600 8.300L0 6.300-7.100 10.500l1.600-8.300-6-5.700 8-1z"/>', hearts: '<path d="M0 11C-16-1-11-12-5-10.500-2-10 0-7.500 0-5.500 0-7.500 2-10 5-10.500 11-12 16-1 0 11z"/>', bubbles: '<circle r="9" fill-opacity="0.350" stroke-width="2.500" stroke="#dff8ff"/>', snow: '<path d="M0-12V12M-10.400-6L10.400 6M10.400-6L-10.400 6" stroke-width="3.500" stroke="#e8f4ff" stroke-linecap="round"/>', music: '<path d="M-3 6V-11L8-13V3" fill="none" stroke-width="3" stroke="currentColor"/><circle cx="-7" cy="7" r="4.500"/><circle cx="4.500" cy="4" r="4.500"/>' } as Record<string, string>)[item.id] ?? '';
    return svg(`<g transform="translate(26 70) scale(1.500)" fill="${a}" color="${a}">${shape}</g><g transform="translate(54 46) scale(1.200)" fill="${b}" color="${b}">${shape}</g><g transform="translate(77 26) scale(0.900)" fill="${c}" color="${c}">${shape}</g>`);
  }
  return svg(GEAR_ART[item.id] ?? '');
}

export interface WardrobeHooks {
  /** Shows a look on the hero without saving it. */
  preview(look: Pilot['look'], turned: boolean): void;
  save(): void;
  sound(id: string): void;
  bought(): void;
  starCount(): number;
  back(): void;
}

/** Can this item be sold, and if not, why? */
function missing(item: LookItem, pilot: Pilot, stars: number): string | null {
  const n = item.needs;
  if (!n) return null;
  if ('stars' in n) return stars >= n.stars ? null : t('needStars', { n: n.stars });
  const medal = pilot.levels[n.level as LevelId]?.medal ?? 0;
  const name = tr(LEVELS[n.level as LevelId]?.name ?? { cs: '', en: '' });
  if (n.medal) return medal >= n.medal ? null : t('needMedal', { name });
  return medal > 0 ? null : t('needLevel', { name });
}

export function wardrobeScreen(pilot: Pilot, hooks: WardrobeHooks): HTMLElement {
  let slot: LookSlot = 'fur';
  let chosen: string | null = pilot.look.fur;
  const items = h('div', { class: 'items' });
  const act = h('div', { class: 'act' });
  const tabs = h('div', { class: 'tabs' });
  const root = h('div', { class: 'screen wardrobe' }, header(t('wardrobe'), hooks.back, pilot.dust), h('div', { class: 'shop panel' }, tabs, items, act));
  const worn = (s: LookSlot): string | null => pilot.look[s];
  const price = (item: LookItem): HTMLElement => h('span', { class: 'cost' }, icon('star'), number(item.price));

  const wear = (id: string | null): void => {
    (pilot.look as unknown as Record<string, string | null>)[slot] = id;
    hooks.sound('equip');
    hooks.save();
    draw();
  };
  const draw = (): void => {
    const stars = hooks.starCount();
    tabs.replaceChildren(...SLOTS.map((s) => h('button', { class: `btn ${s.slot === slot ? 'on' : 'ghost'}`, onclick: () => {
      slot = s.slot;
      chosen = worn(slot);
      hooks.sound('ui_move');
      hooks.preview(pilot.look, slot === 'wings');
      draw();
    } }, t(s.label))));
    const list: (LookItem | null)[] = LOOK_ITEMS.filter((i) => i.slot === slot);
    if (slot === 'hat' || slot === 'neck') list.unshift(null);
    items.replaceChildren(
      ...list.map((item) => {
        const id = item?.id ?? null;
        const have = !item || owns(pilot, item.slot, item.id);
        const why = item && !have ? missing(item, pilot, stars) : null;
        return h(
          'button',
          { class: `item${chosen === id ? ' on' : ''}${why ? ' locked' : ''}`, 'data-first': chosen === id, onclick: () => {
            chosen = id;
            hooks.sound('ui_move');
            hooks.preview({ ...pilot.look, [slot]: id }, slot === 'wings');
            if (have && worn(slot) !== id) wear(id);
            else draw();
          } },
          h('div', { class: 'art', html: itemArt(item) }),
          item ? tr(item.name) : t('nothing'),
          have ? (worn(slot) === id ? h('span', { class: 'why' }, t('wearing')) : null) : why ? h('span', { class: 'why' }, why) : price(item),
        );
      }),
    );
    const item = LOOK_ITEMS.find((i) => i.slot === slot && i.id === chosen);
    act.replaceChildren();
    if (item && !owns(pilot, item.slot, item.id)) {
      const why = missing(item, pilot, stars);
      if (why) act.append(why);
      else if (pilot.dust < item.price) act.append(t('notEnough', { n: number(item.price - pilot.dust) }), icon('star'));
      else {
        act.append(
          h('button', { class: 'btn gold', onclick: () => {
            pilot.dust -= item.price;
            pilot.owned.push(`${item.slot}:${item.id}`);
            hooks.sound('coin');
            hooks.bought();
            (root.querySelector('.dust') as HTMLElement).textContent = number(pilot.dust);
            wear(item.id);
          } }, t('buy'), price(item)),
        );
      }
    }
  };
  draw();
  return root;
}

// -------------------------------------------------------------------------------- star map

export interface SkillView {
  id: SkillId;
  name: Text;
  strand: StrandId;
  tier: Tier;
  stars: Record<Tier, number>;
  attempts: number;
  firstTryRate: number;
  pace: number;
  status: 'new' | 'learning' | 'mastered' | 'review';
}

/** Nine stars for each skill; the shapes repeat with a twist. */
const SHAPES: readonly [number, number][][] = [
  [[12, 62], [24, 40], [38, 52], [50, 34], [62, 52], [76, 40], [88, 62], [58, 70], [42, 70]],
  [[50, 12], [58, 34], [82, 36], [63, 51], [71, 76], [50, 62], [29, 76], [37, 51], [18, 36]],
  [[14, 26], [30, 20], [44, 32], [40, 50], [54, 60], [70, 54], [84, 66], [78, 82], [60, 80]],
  [[20, 78], [24, 54], [18, 34], [36, 22], [52, 32], [50, 52], [66, 62], [82, 50], [84, 28]],
  [[16, 50], [34, 30], [52, 24], [70, 34], [84, 50], [70, 66], [52, 76], [34, 68], [50, 50]],
  [[22, 18], [34, 34], [26, 54], [40, 68], [58, 60], [54, 40], [70, 28], [84, 44], [78, 70]],
];

export function starMapScreen(skills: readonly SkillView[], back: () => void): HTMLElement {
  let lit = 0;
  const all = skills.length * 9;
  const cells = skills.map((skill, i) => {
    // The cells are wide, so the constellations are stretched to fill them.
    const shape = (SHAPES[i % SHAPES.length] as [number, number][]).map(([x, y]) => [8 + (Math.floor(i / SHAPES.length) % 2 ? 100 - x : x) * 1.84, y] as [number, number]);
    const on: boolean[] = [];
    for (const tier of [1, 2, 3] as const) for (let k = 0; k < 3; k++) on.push(k < (skill.stars[tier] ?? 0));
    const count = on.filter(Boolean).length;
    lit += count;
    const line = shape.map(([x, y], k) => {
      if (k === 0) return '';
      const [px, py] = shape[k - 1] as [number, number];
      const bright = on[k] && on[k - 1];
      return `<line x1="${px}" y1="${py}" x2="${x}" y2="${y}" stroke="${bright ? '#dbe5ff' : '#8390f0'}" stroke-width="${bright ? 2.4 : 1.3}" stroke-opacity="${bright ? 1 : 0.7}" ${bright ? '' : 'stroke-dasharray="3 4"'}/>`;
    });
    const star = (x: number, y: number, r: number): string => {
      const q = r * 0.3;
      return `M${x} ${y - r}L${x + q} ${y - q}L${x + r} ${y}L${x + q} ${y + q}L${x} ${y + r}L${x - q} ${y + q}L${x - r} ${y}L${x - q} ${y - q}Z`;
    };
    const dots = shape.map(([x, y], k) => {
      const tier = Math.floor(k / 3);
      return on[k]
        ? `<circle cx="${x}" cy="${y}" r="13" fill="${['#ffe08a', '#8fe6ff', '#ff9ae0'][tier]}" opacity="0.28"/><path d="${star(x, y, 10)}" fill="${['#ffe9a8', '#c8f4ff', '#ffc4ee'][tier]}"/>`
        : `<path d="${star(x, y, 6)}" fill="#1b2370" stroke="#a3aeff" stroke-width="1.4" stroke-linejoin="round"/>`;
    });
    return h(
      'div',
      { class: `constellation${count > 0 ? ' lit' : ''}` },
      h('div', { style: { minHeight: '0' }, html: `<svg viewBox="0 2 200 90" preserveAspectRatio="xMidYMid meet">${line.join('')}${dots.join('')}</svg>` }),
      h('h3', {}, tr(skill.name), h('small', {}, `${count}/9`)),
    );
  });
  return h('div', { class: 'screen starmap shade' }, header(t('stars'), back), h('div', { class: 'sky' }, ...cells), h('div', { class: 'foot' }, `${t('starsInfo')} ${t('starsCount', { n: lit, all })}`));
}
// -------------------------------------------------------------------------------- settings

/** `reader`: where the best voice for reading aloud comes from, if there is one. */
export function settingsScreen(settings: Settings, changed: (key: keyof Settings) => void, back: () => void, reader: 'none' | 'local' | 'online'): HTMLElement {
  const range = (key: 'music' | 'sfx' | 'voice', label: 'setMusic' | 'setSfx' | 'setVoice'): HTMLElement =>
    h('label', { class: 'field' }, t(label), h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings[key]), oninput: (e: Event) => {
      settings[key] = Number((e.target as HTMLInputElement).value);
      changed(key);
    } }));
  const toggle = (key: 'gentle' | 'autoRead' | 'onlineVoice', label: 'setGentle' | 'setAutoRead' | 'setOnline'): HTMLElement =>
    h('label', { class: 'field' }, t(label), h('input', { type: 'checkbox', class: 'switch', checked: settings[key], onchange: (e: Event) => {
      settings[key] = (e.target as HTMLInputElement).checked;
      changed(key);
    } }));
  const choices = <T extends string>(value: T, options: readonly [T, string][], pick: (v: T) => void): HTMLElement => {
    const box = h('div', { class: 'choices' });
    const draw = (now: T): void =>
      box.replaceChildren(...options.map(([v, name]) => h('button', { class: `btn ${v === now ? 'on' : 'ghost'}`, onclick: () => {
        draw(v);
        pick(v);
      } }, name)));
    draw(value);
    return box;
  };
  return h(
    'div',
    { class: 'screen center shade' },
    header(t('settings'), back),
    h(
      'div',
      { class: 'panel dialog fields', style: { width: 'min(40rem, 92vw)' } },
      h('div', { class: 'field' }, t('setLang'), choices(settings.lang, [['cs', 'Čeština'], ['en', 'English']], (v) => {
        settings.lang = v;
        changed('lang');
      })),
      range('music', 'setMusic'),
      range('sfx', 'setSfx'),
      range('voice', 'setVoice'),
      h('div', { class: 'field' }, t('setQuality'), choices(settings.quality, [['auto', t('qAuto')], ['low', t('qLow')], ['medium', t('qMedium')], ['high', t('qHigh')], ['ultra', t('qUltra')]], (v) => {
        settings.quality = v;
        changed('quality');
      })),
      toggle('gentle', 'setGentle'),
      reader === 'none' ? h('div', { class: 'field' }, h('small', {}, t('noReader'))) : toggle('autoRead', 'setAutoRead'),
      reader === 'online' ? toggle('onlineVoice', 'setOnline') : null,
      h('div', { class: 'go' }, h('button', { class: 'btn ghost', onclick: () => {
        if (document.fullscreenElement) void document.exitFullscreen();
        else void document.documentElement.requestFullscreen().catch(() => undefined);
      } }, t('setFull'))),
      h('p', { class: 'credits' }, t('setCredits')),
    ),
  );
}

// --------------------------------------------------------------------------------- parents

export interface ParentHooks {
  skills: readonly (SkillView & { goal: Text; exam: Text; grade: number })[];
  changed(): void;
  exportSave(): string;
  importSave(text: string): boolean;
  remove(): void;
  back(): void;
}

export function parentsScreen(pilot: Pilot, persistent: boolean, hooks: ParentHooks): HTMLElement {
  const { settings } = pilot;
  const state = { new: 'stNew', learning: 'stLearning', mastered: 'stMastered', review: 'stReview' } as const;
  const rows = hooks.skills.map((s) => {
    const use = h('input', { type: 'checkbox', class: 'switch', 'aria-label': `${t('parUse')}: ${tr(s.name)}`, checked: !settings.disabled.includes(s.id), onchange: (e: Event) => {
      const on = (e.target as HTMLInputElement).checked;
      settings.disabled = on ? settings.disabled.filter((x) => x !== s.id) : [...settings.disabled, s.id];
      hooks.changed();
    } });
    const stage = h('span', { class: 'stage' }, h('b', {}, '●'.repeat(s.attempts ? s.tier : 0)), '●'.repeat(3 - (s.attempts ? s.tier : 0)));
    return h(
      'tr',
      {},
      h('td', {}, h('b', {}, tr(s.name)), h('small', {}, `${tr(s.goal)} ${tr(s.exam)}`)),
      h('td', {}, stage, h('small', {}, t('parGrade', { n: s.grade }))),
      h('td', {}, t(state[s.status])),
      h('td', {}, s.attempts ? `${Math.round(s.firstTryRate * 100)} % (${s.attempts})` : '–'),
      h('td', {}, s.pace > 0 ? `${Math.round(s.pace / 1000)} s` : '–'),
      h('td', {}, use),
    );
  });
  const choice = <T extends number>(value: T, options: readonly [T, string][], pick: (v: T) => void): HTMLElement => {
    const box = h('div', { class: 'choices' });
    const draw = (now: T): void => box.replaceChildren(...options.map(([v, name]) => h('button', { class: `btn ${v === now ? 'on' : 'ghost'}`, onclick: () => {
      pick(v);
      hooks.changed();
      draw(v);
    } }, name)));
    draw(value);
    return box;
  };
  const days = pilot.days.slice(-7).reverse();
  const names = [
    { cs: 'dnes', en: 'today' },
    { cs: 'včera', en: 'yesterday' },
  ];
  const dayName = (day: number): string => {
    const ago = today() - day;
    if (ago < 2) return tr(names[Math.max(0, ago)] as Text);
    return new Date(day * 86400000).toLocaleDateString(lang() === 'cs' ? 'cs-CZ' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'numeric', timeZone: 'UTC' });
  };
  const status = h('p', {}, persistent ? '' : t('noSave'));
  const file = h('input', { type: 'file', accept: 'application/json,.json', style: { display: 'none' }, onchange: async (e: Event) => {
    const picked = (e.target as HTMLInputElement).files?.[0];
    if (picked) status.textContent = hooks.importSave(await picked.text()) ? t('parImported') : t('parBad');
  } });
  const danger = h('div', { class: 'choices', style: { justifyContent: 'flex-start' } });
  const askDelete = (): void => {
    const no = h('button', { class: 'btn small ghost', onclick: calm }, t('back'));
    danger.replaceChildren(t('parDeleteAsk', { name: pilot.name }), h('button', { class: 'btn small danger', onclick: hooks.remove }, t('parDeleteYes')), no);
    // Whoever presses twice must not delete anything.
    no.focus();
  };
  const calm = (): void => danger.replaceChildren(h('button', { class: 'btn small ghost', onclick: askDelete }, t('parDelete', { name: pilot.name })));
  calm();
  return h(
    'div',
    { class: 'screen shade' },
    header(`${t('parTitle')}: ${pilot.name}`, hooks.back),
    h(
      'div',
      { class: 'sheet panel' },
      h('p', {}, t('parIntro')),
      h('h3', {}, t('parDays')),
      days.length
        ? h('table', {}, ...days.map((d) => h('tr', {}, h('td', {}, dayName(d.day)), h('td', {}, t('parDay', { min: Math.max(1, Math.round(d.seconds / 60)), n: d.answers, p: d.answers ? Math.round((d.firstTry / d.answers) * 100) : 0 })))))
        : h('p', {}, t('parNoDays')),
      h('h3', {}, t('stars')),
      h('table', {}, h('tr', {}, ...(['parSkill', 'parStage', 'parState', 'parRight', 'parTime', 'parUse'] as const).map((k) => h('th', {}, t(k)))), ...rows),
      h('h3', {}, t('settings')),
      h(
        'div',
        { class: 'fields' },
        h('div', { class: 'field' }, t('parMax'), choice(settings.maxTier, [[1, t('parMax1')], [2, t('parMax2')], [3, t('parMax3')]], (v) => (settings.maxTier = v))),
        h('div', { class: 'field' }, t('parRest'), choice(settings.rest, [[15, t('parRestMin', { n: 15 })], [25, t('parRestMin', { n: 25 })], [40, t('parRestMin', { n: 40 })], [0, t('parRestOff')]], (v) => (settings.rest = v))),
      ),
      h('h3', {}, t('parBackup')),
      h(
        'div',
        { class: 'choices', style: { justifyContent: 'flex-start' } },
        h('button', { class: 'btn small', onclick: () => {
          const link = h('a', { href: URL.createObjectURL(new Blob([hooks.exportSave()], { type: 'application/json' })), download: `divoka-hlidka-${new Date().toISOString().slice(0, 10)}.json` });
          link.click();
          setTimeout(() => URL.revokeObjectURL(link.href), 1000);
        } }, t('parExport')),
        h('button', { class: 'btn small', onclick: () => file.click() }, t('parImport')),
        file,
      ),
      status,
      danger,
      h('p', { style: { marginTop: '1rem', color: 'var(--soft)' } }, t('parPrivacy')),
    ),
  );
}

/** A small sum keeps children out of the part for parents. */
export function parentGate(pass: () => void, back: () => void): HTMLElement {
  const a = 12 + Math.floor(Math.random() * 7);
  const b = 6 + Math.floor(Math.random() * 3);
  const input = h('input', { type: 'text', inputmode: 'numeric', maxlength: '4', 'aria-label': t('gateAsk', { a, b }), 'data-first': true, oninput: () => {
    if (Number(input.value) === a * b) pass();
  } });
  return h('div', { class: 'screen center shade' }, header(t('parents'), back), h('div', { class: 'panel dialog' }, h('p', {}, t('gateAsk', { a, b })), input));
}

// ---------------------------------------------------------------------------------- pilots

export function pilotsScreen(pilots: readonly Pilot[], current: string | null, pick: (id: string) => void, add: () => void, back: (() => void) | null): HTMLElement {
  return h(
    'div',
    { class: 'screen center shade' },
    back ? header('', back) : null,
    h(
      'div',
      { class: 'panel dialog' },
      h('h2', {}, t('pilots')),
      h('div', { class: 'pilots' }, ...pilots.map((p) => h('button', { class: `btn ${p.id === current ? 'gold' : ''}`, 'data-first': p.id === current, onclick: () => pick(p.id) }, p.name, h('span', { class: 'cost' }, `★ ${number(p.dust)}`)))),
      pilots.length < 6 ? h('button', { class: 'btn ghost', onclick: add }, icon('plus'), t('newPilot')) : null,
    ),
  );
}

export function newPilotScreen(preview: (fur: string) => void, done: (name: string, fur: string) => void, back: (() => void) | null): HTMLElement {
  let fur = 'chestnut';
  const input = h('input', { type: 'text', maxlength: '14', placeholder: t('nameDefault'), 'aria-label': t('nameAsk'), 'data-first': true, spellcheck: 'false', autocomplete: 'off' });
  const furs = h('div', { class: 'furs' });
  const draw = (): void =>
    furs.replaceChildren(...['chestnut', 'midnight', 'lilac'].map((id) => {
      const f = FURS[id] as (typeof FURS)[string];
      return h('button', { class: id === fur ? 'on' : '', 'aria-label': tr((LOOK_ITEMS.find((i) => i.slot === 'fur' && i.id === id) as LookItem).name), style: { background: `radial-gradient(circle at 50% 78%, ${f.belly} 26%, ${f.base} 28%)` }, onclick: () => {
        fur = id;
        preview(id);
        draw();
      } });
    }));
  draw();
  const go = (): void => done(input.value.trim() || t('nameDefault'), fur);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') go();
    e.stopPropagation();
  });
  return h(
    'div',
    { class: 'screen' },
    back ? header('', back) : null,
    h(
      'div',
      { class: 'panel dialog', style: { position: 'absolute', right: '6vw', top: '50%', translate: '0 -50%' } },
      h('h2', {}, t('nameAsk')),
      input,
      h('p', { style: { color: 'var(--soft)', fontSize: '0.95rem' } }, t('nameHint')),
      h('p', {}, t('furAsk')),
      furs,
      h('div', { class: 'go' }, h('button', { class: 'btn gold big', onclick: go }, t('nameGo'))),
    ),
  );
}

// ----------------------------------------------------------------------------------- pause

export function pauseScreen(actions: { resume(): void; restart(): void; settings(): void; home(): void }): HTMLElement {
  return h(
    'div',
    { class: 'screen center shade' },
    h(
      'div',
      { class: 'panel dialog', style: { width: 'min(24rem, 90vw)' } },
      h('h2', {}, t('pause')),
      h('button', { class: 'btn gold', 'data-first': true, onclick: actions.resume }, icon('play'), t('resume')),
      h('button', { class: 'btn', onclick: actions.restart }, icon('again'), t('restart')),
      h('button', { class: 'btn', onclick: actions.settings }, icon('gear'), t('settings')),
      h('button', { class: 'btn ghost', onclick: actions.home }, icon('home'), t('quit')),
    ),
  );
}

export function restScreen(face: string, words: Text, rest: () => void, more: () => void): HTMLElement {
  return h(
    'div',
    { class: 'screen center shade' },
    h(
      'div',
      { class: 'panel dialog' },
      h('div', { class: 'speech on', style: { position: 'static', maxWidth: 'none' } }, h('div', { class: 'face', style: { backgroundImage: `url("${face}")` } }), h('div', { class: 'words panel' }, tr(words))),
      h('div', { class: 'go' }, h('button', { class: 'btn ghost', onclick: more }, t('restMore')), h('button', { class: 'btn gold', 'data-first': true, onclick: rest }, t('restGo'))),
    ),
  );
}

/** Covers the picture on upright screens, which are too narrow for a flight (see the style sheet). */
export function uprightNote(): HTMLElement {
  return h('div', { class: 'upright' }, h('i'), t('upright'));
}

/** When something could not be loaded. Nothing is lost: progress is saved, and the page starts anew. */
export function loadAgain(): HTMLElement {
  return h('div', { class: 'failed' }, t('loadError'), h('button', { class: 'btn gold', 'data-first': true, onclick: () => location.reload() }, icon('again'), t('loadAgain')));
}

// ----------------------------------------------------------------------------------- story

export interface StoryPage {
  picture: string;
  who: string;
  text: Text;
}

/** Pictures with spoken words. `speak` starts the voice and resolves when it is over. */
export function storyScreen(pages: readonly StoryPage[], names: (who: string) => string, speak: (index: number) => Promise<void>, sound: (id: string) => void, done: () => void): { root: HTMLElement; next(): void } {
  let index = -1;
  let over = false;
  const stage = h('div', { style: { position: 'absolute', inset: '0' } });
  const words = h('div', { class: 'words' });
  const finish = (): void => {
    if (over) return;
    over = true;
    done();
  };
  const next = (): void => {
    if (over) return;
    index++;
    if (index >= pages.length) {
      finish();
      return;
    }
    const page = pages[index] as StoryPage;
    if (index > 0) sound('page');
    const node = h('div', { class: 'page', style: { backgroundImage: `url("${picture(page.picture)}")` } });
    stage.append(node);
    while (stage.children.length > 2) stage.firstElementChild?.remove();
    words.replaceChildren(h('b', {}, names(page.who)), tr(page.text));
    const mine = index;
    const began = performance.now();
    void speak(mine).then(() => {
      const least = 1600 + page.text[lang()].length * 38;
      setTimeout(() => {
        if (index === mine && !over) next();
      }, Math.max(900, least - (performance.now() - began)));
    });
  };
  const root = h(
    'div',
    { class: 'screen story' },
    stage,
    words,
    h('div', { class: 'ctl top' }, h('button', { class: 'btn ghost small', onclick: finish }, t('skip'))),
    h('div', { class: 'ctl' }, h('button', { class: 'btn small', 'data-first': true, onclick: next }, t('next'), icon('play'))),
  );
  next();
  return { root, next };
}
