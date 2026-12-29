import type { Corner } from '../app/journey';
import { FURS, LOOK_ITEMS, type LookItem } from '../game/looks';
import { measure } from '../game/progress';
import { readPages } from '../game/library';
import { LEVEL_IDS, LIBRARY } from '../game/types';
import { knownIn, subjectOf } from '../learn/curriculum';
import { PAGES } from '../learn/pages';
import type { SkillId, StrandId, SubjectId, Text, Tier } from '../learn/types';
import { measurePost, POST_MOST } from '../round/progress';
import { type Pilot, type Settings, today } from '../save/save';
import { face } from './cast';
import { logo } from './cover';
import { h, icon, picture } from './dom';
import { postDoor } from './post-door';
import { lang, number, type StringKey, t, tr } from './strings';
import { many, outOf } from './words';

/** The full-screen parts of the interface. Each function builds one and knows nothing of the rest. */

const ahead: HTMLImageElement[] = [];
/** Loads pictures in the background, so that no screen opens with an empty frame. */
export function loadPictures(names: readonly string[]): void {
  for (const name of names) {
    const image = new Image();
    image.src = picture(name);
    ahead.push(image);
  }
}
// ------------------------------------------------------------------------------------ title

export interface TitleActions {
  /** What the big button does. */
  go(): void;
  /** To the other world. */
  world?(): void;
  to(corner: Corner): void;
  settings(): void;
  parents(): void;
  pilots(): void;
}

export interface TitleView {
  /** The big button: what happens, and where. */
  label: string;
  where: string;
  /** Corners that are there by now, and whether something new waits in them. */
  corners: ReadonlyMap<Corner, boolean>;
}

const CORNERS: Record<Corner, { sign: string; name: StringKey; short: StringKey }> = {
  map: { sign: 'map', name: 'map', short: 'map' },
  patrol: { sign: 'lantern', name: 'patrol', short: 'patrol' },
  crew: { sign: 'bat', name: 'crew', short: 'crew' },
  school: { sign: 'school', name: 'school', short: 'schoolShort' },
  wardrobe: { sign: 'hanger', name: 'wardrobe', short: 'wardrobe' },
  album: { sign: 'book', name: 'album', short: 'album' },
  pages: { sign: 'pages', name: 'book', short: 'bookShort' },
  feats: { sign: 'cup', name: 'feats', short: 'feats' },
  stars: { sign: 'sky', name: 'stars', short: 'starsShort' },
};

export function titleScreen(pilot: Pilot, view: TitleView, actions: TitleActions): HTMLElement {
  const { corners } = view;
  const has = (list: readonly Corner[]): Corner[] => list.filter((c) => corners.has(c));
  const flights = has(['map', 'patrol']);
  const nest = has(['crew', 'school', 'wardrobe', 'album', 'pages', 'feats', 'stars']);
  const corner = (c: Corner, small: boolean): HTMLElement => {
    const { sign, name, short } = CORNERS[c];
    const dot = corners.get(c) ?? false;
    return h(
      'button',
      { class: `${small ? 'nook' : 'btn'}${dot ? ' dot' : ''}`, 'data-corner': c, 'aria-label': dot ? `${t(name)} (${t('somethingNew')})` : t(name), onclick: () => actions.to(c) },
      small ? h('span', { class: 'sign' }, icon(sign)) : icon(sign),
      h('span', {}, t(small ? short : name)),
    );
  };
  return h(
    'div',
    { class: 'screen home' },
    h(
      'div',
      { class: 'side' },
      logo(),
      h('div', { class: 'hello' }, t('hello', { name: pilot.name })),
      h('button', { class: 'btn gold big onward', 'data-first': true, onclick: actions.go }, icon('play'), h('span', {}, view.label, view.where ? h('small', {}, view.where) : null)),
      // A newcomer sees no more than what he needs, in large buttons.
      h('div', { class: 'row' }, ...(flights.length ? flights : nest).map((c) => corner(c, false))),
      flights.length ? h('div', { class: 'nest' }, ...nest.map((c) => corner(c, true))) : null,
    ),
    h('div', { class: 'who' }, h('div', { class: 'purse' }, icon('star'), number(pilot.dust)), h('button', { class: 'btn ghost small', onclick: actions.pilots }, pilot.name)),
    actions.world ? postDoor(pilot, actions.world) : null,
    h('div', { class: 'foot' }, h('button', { class: 'btn ghost small', onclick: actions.parents }, icon('family'), t('parents')), h('button', { class: 'btn ghost round', 'aria-label': t('settings'), onclick: actions.settings }, icon('gear'))),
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

/** One part of the star map: the skills of a subject, and how many of their stars shine. */
function sky(skills: readonly SkillView[]): { root: HTMLElement; lit: number; all: number } {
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
  return { root: h('div', { class: `sky${skills.length < 12 ? ' few' : ''}` }, ...cells), lit, all };
}

/** Skills that are shown together. A sky without skills is left out. */
export interface Sky {
  id: string;
  name: string;
  skills: readonly SkillView[];
}

/** Several skies, one at a time. `first`: the one to begin with. */
export function skiesScreen(top: HTMLElement, skies: readonly Sky[], first: string, info: string): HTMLElement {
  const there = skies.filter(({ skills }) => skills.length > 0);
  const place = h('div', { class: 'heaven' });
  const foot = h('div', { class: 'foot' });
  const tabs = there.map(({ id, name }, i) => h('button', { class: 'btn small', 'data-first': id === first, onclick: () => draw(i) }, name));
  const draw = (now: number): void => {
    const { root, lit, all } = sky(there[now]?.skills ?? []);
    place.replaceChildren(root);
    foot.textContent = `${info} ${t('starsCount', { n: lit, all })}`;
    tabs.forEach((tab, i) => tab.classList.toggle('on', i === now));
  };
  draw(Math.max(0, there.findIndex(({ id }) => id === first)));
  if (tabs.length > 1) top.querySelector('h2')?.after(h('div', { class: 'tabs' }, ...tabs));
  return h('div', { class: 'screen starmap shade' }, top, place, foot);
}

/** The sky of world 1. `first`: the subject to begin with. Without Czech there is only one. */
export function starMapScreen(skills: readonly SkillView[], first: SubjectId, back: () => void): HTMLElement {
  const of = (subject: SubjectId): SkillView[] => skills.filter(({ id }) => knownIn(id, 1) && subjectOf(id) === subject);
  return skiesScreen(header(t('stars'), back), [{ id: 'maths', name: t('skyMaths'), skills: of('maths') }, { id: 'czech', name: t('skyCzech'), skills: of('czech') }], first, t('starsInfo'));
}
// -------------------------------------------------------------------------------- settings

/** `reader`: where the best voice for reading aloud comes from, if there is one. */
export function settingsScreen(settings: Settings, changed: (key: keyof Settings) => void, back: () => void, reader: 'none' | 'local' | 'online'): HTMLElement {
  const range = (key: 'music' | 'sfx' | 'voice', label: 'setMusic' | 'setSfx' | 'setVoice'): HTMLElement =>
    h('label', { class: 'field' }, t(label), h('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(settings[key]), oninput: (e: Event) => {
      settings[key] = Number((e.target as HTMLInputElement).value);
      changed(key);
    } }));
  const toggle = (key: 'calm' | 'gentle' | 'autoRead' | 'onlineVoice', label: 'setCalm' | 'setGentle' | 'setAutoRead' | 'setOnline'): HTMLElement =>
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
      toggle('calm', 'setCalm'),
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
  /** Words that went wrong, and in how many days they come back. */
  coming: readonly { word: string; days: number }[];
  changed(): void;
  exportSave(): string;
  importSave(text: string): boolean;
  remove(): void;
  back(): void;
}

export function parentsScreen(pilot: Pilot, persistent: boolean, hooks: ParentHooks): HTMLElement {
  const { settings } = pilot;
  const state = { new: 'stNew', learning: 'stLearning', mastered: 'stMastered', review: 'stReview' } as const;
  const switches = new Map<SkillId, HTMLInputElement>();
  const using = (...ids: SkillId[]): void => {
    const off = ids.filter((id) => !switches.get(id)?.checked);
    settings.disabled = [...settings.disabled.filter((id) => !ids.includes(id)), ...off];
    whole.checked = czech.some(({ id }) => !settings.disabled.includes(id));
    hooks.changed();
  };
  const czech = hooks.skills.filter(({ id }) => subjectOf(id) === 'czech');
  // Czech as a whole; the switches in its table follow.
  const whole = h('input', { type: 'checkbox', class: 'switch', 'aria-label': t('parCzechUse'), checked: czech.some(({ id }) => !settings.disabled.includes(id)), onchange: () => {
    const on = whole.checked;
    for (const { id } of czech) (switches.get(id) as HTMLInputElement).checked = on;
    using(...czech.map(({ id }) => id));
  } });
  const row = (s: ParentHooks['skills'][number]): HTMLElement => {
    const use = h('input', { type: 'checkbox', class: 'switch', 'aria-label': `${t('parUse')}: ${tr(s.name)}`, checked: !settings.disabled.includes(s.id), onchange: () => using(s.id) });
    switches.set(s.id, use);
    const stage = h('span', { class: 'stage' }, h('b', {}, '●'.repeat(s.attempts ? s.tier : 0)), '●'.repeat(3 - (s.attempts ? s.tier : 0)));
    return h(
      'tr',
      {},
      h('td', {}, h('b', {}, tr(s.name)), knownIn(s.id, 1) ? null : h('span', { class: 'from-world' }, t('parFrom')), h('small', {}, `${tr(s.goal)} ${tr(s.exam)}`)),
      h('td', {}, stage, h('small', {}, t('parGrade', { n: s.grade }))),
      h('td', {}, t(state[s.status])),
      h('td', {}, s.attempts ? `${Math.round(s.firstTryRate * 100)} % (${s.attempts})` : '–'),
      h('td', {}, s.pace > 0 ? `${Math.round(s.pace / 1000)} s` : '–'),
      h('td', {}, use),
    );
  };
  const table = (list: ParentHooks['skills']): HTMLElement =>
    h('table', {}, h('tr', {}, ...(['parSkill', 'parStage', 'parState', 'parRight', 'parTime', 'parUse'] as const).map((k) => h('th', {}, t(k)))), ...list.map(row));
  const soon = ['parToday', 'parTomorrow'] as const;
  const coming = hooks.coming.map(({ word, days }) => `${word} (${days < 2 ? t(soon[Math.max(0, days)] as 'parToday') : t('parInDays', { n: days })})`);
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
  // Saves from the time before the tallies know their tasks only by the days.
  const solved = Math.max(measure(pilot, 'answers'), pilot.days.reduce((n, d) => n + d.answers, 0));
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
  const postSum = (what: 'done' | 'stamps' | 'pages'): string => outOf(measurePost(pilot, what), POST_MOST[what] ?? 0);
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
      h('p', { class: 'so-far' }, t('parWorld', { name: pilot.name, flights: outOf(measure(pilot, 'levels'), LEVEL_IDS.length), tasks: many(solved, 'solved') })),
      h('p', { class: 'so-far' }, t('parLibrary', { flights: outOf(LIBRARY.levels.filter((id) => (pilot.levels[id]?.medal ?? 0) > 0).length, LIBRARY.levels.length), pages: outOf(readPages(pilot).length, PAGES.length) })),
      h('p', { class: 'so-far' }, t('parPost', { rounds: postSum('done'), stamps: postSum('stamps'), letters: postSum('pages') })),
      h('h3', {}, t('parDays')),
      days.length
        ? h('table', {}, ...days.map((d) => h('tr', {}, h('td', {}, dayName(d.day)), h('td', {}, t('parDay', { min: Math.max(1, Math.round(d.seconds / 60)), n: d.answers, p: d.answers ? Math.round((d.firstTry / d.answers) * 100) : 0 })))))
        : h('p', {}, t('parNoDays')),
      h('h3', {}, t('parMaths')),
      table(hooks.skills.filter(({ id }) => subjectOf(id) === 'maths')),
      h('h3', {}, t('parCzech')),
      h('div', { class: 'fields' }, h('label', { class: 'field' }, h('span', {}, t('parCzechUse'), h('small', {}, t('parCzechInfo'))), whole)),
      table(czech),
      coming.length ? h('p', { class: 'coming' }, h('b', {}, `${t('parComing')}: `), h('span', { lang: 'cs' }, coming.join(', '))) : null,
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
    if (e.key === 'Enter') {
      // Otherwise the same press would turn the first page of the story, whose button gets the focus.
      e.preventDefault();
      go();
    }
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

/** `kept`: the flight can go on later from here. `words`: what is said about it in the other world. */
export function pauseScreen(kept: boolean, actions: { resume(): void; restart(): void; settings(): void; home(): void }, words = { resume: t('resume'), kept: t('kept') }): HTMLElement {
  return h(
    'div',
    { class: 'screen center shade' },
    h(
      'div',
      { class: 'panel dialog', style: { width: 'min(24rem, 90vw)' } },
      h('h2', {}, t('pause')),
      h('button', { class: 'btn gold', 'data-first': true, onclick: actions.resume }, icon('play'), words.resume),
      h('button', { class: 'btn', onclick: actions.restart }, icon('again'), t('restart')),
      h('button', { class: 'btn', onclick: actions.settings }, icon('gear'), t('settings')),
      h('button', { class: 'btn ghost', onclick: actions.home }, icon('home'), t('quit')),
      kept ? h('p', { class: 'kept' }, words.kept) : null,
    ),
  );
}

export function restScreen(words: Text, rest: () => void, more: () => void, who = face('echo'), again = t('restMore')): HTMLElement {
  return h(
    'div',
    { class: 'screen center shade' },
    h(
      'div',
      { class: 'panel dialog' },
      h('div', { class: 'speech on', style: { position: 'static', maxWidth: 'none' } }, who, h('div', { class: 'words panel' }, tr(words))),
      h('div', { class: 'go' }, h('button', { class: 'btn ghost', onclick: more }, again), h('button', { class: 'btn gold', 'data-first': true, onclick: rest }, t('restGo'))),
    ),
  );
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
    // Several people may speak in front of the same picture.
    if (pages[index - 1]?.picture !== page.picture) stage.append(h('div', { class: 'page', style: { backgroundImage: `url("${picture(page.picture)}")` } }));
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
