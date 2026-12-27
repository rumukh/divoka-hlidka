import { badgesFor } from '../game/badges';
import { LEVELS } from '../game/levels';
import { MODES } from '../game/modes';
import type { Patrol } from '../game/patrol';
import { type Chapter, type ChapterId, CHAPTERS, LEVEL_IDS, type LevelId, numberOf } from '../game/types';
import { landsOf, levelOpen, opener, type Pilot } from '../save/save';
import { head } from './cast';
import { h, icon, photo } from './dom';
import { medalSvg, modeIcon, pin } from './drawings';
import { header } from './screens';
import { t, tr } from './strings';
import { haul, treasureSign } from './treasures';
import { outOf } from './words';

/** The map of the journey: four landscapes side by side, and one way that winds through all of them. The library lies next door, with a way of its own. */

/** Where the flights of a chapter lie in its landscape, in percent. */
const PLACES: Record<ChapterId, readonly (readonly [x: number, y: number])[]> = {
  cave: [[15, 37], [38, 59], [62, 38], [85, 57]],
  pond: [[15, 57], [38, 38], [62, 60], [85, 40]],
  town: [[15, 58], [38, 39], [61, 57], [85, 35]],
  storm: [[14, 60], [37, 41], [62, 55], [85, 34]],
  library: [[15, 39], [38, 58], [62, 40], [85, 57]],
};
/** Height at which the way crosses from one landscape into the next. */
const BORDER = 48;

export interface MapActions {
  open(id: LevelId): void;
  patrol(): void;
  back(): void;
}

type Point = readonly [number, number];

/** One leg of the way as a curve; the points before and after it give its direction. */
function leg(before: Point, from: Point, to: Point, after: Point): string {
  const soft = 0.19;
  const a = [from[0] + (to[0] - before[0]) * soft, from[1] + (to[1] - before[1]) * soft];
  const b = [to[0] - (after[0] - from[0]) * soft, to[1] - (after[1] - from[1]) * soft];
  return `M${from.join(' ')}C${a.map((v) => v.toFixed(2)).join(' ')} ${b.map((v) => v.toFixed(2)).join(' ')} ${to.join(' ')}`;
}

/** The dotted way through a landscape. It shines as far as the player has come. */
function way(pilot: Pilot, chapter: ChapterId, levels: readonly LevelId[]): SVGSVGElement {
  const index = CHAPTERS.findIndex((c) => c.id === chapter);
  const stops: Point[] = [...PLACES[chapter]];
  const goals: (LevelId | undefined)[] = [...levels];
  if (index > 0) {
    stops.unshift([0, BORDER]);
    goals.unshift(levels[0]);
  }
  if (index >= 0 && index < CHAPTERS.length - 1) {
    stops.push([100, BORDER]);
    goals.push(CHAPTERS[index + 1]?.levels[0]);
  }
  const legs = stops.slice(1).map((to, i) => {
    const from = stops[i] as Point;
    return `<path class="${levelOpen(pilot, goals[i + 1] as LevelId) ? 'lit' : ''}" d="${leg(stops[i - 1] ?? [from[0] - 20, from[1]], from, to, stops[i + 2] ?? [to[0] + 20, to[1]])}"/>`;
  });
  const box = h('div', { html: `<svg class="way" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${legs.join('')}</svg>` });
  return box.firstElementChild as SVGSVGElement;
}

/** What has been won in a flight: stones in its plate, badges below, the other marks around the picture. */
function marks(pilot: Pilot, id: LevelId): (HTMLElement | null)[] {
  const p = pilot.levels[id];
  if (!p?.medal) return [];
  const token = (sign: Element, on: boolean, name: string, turn: number): HTMLElement => h('span', { class: `token${on ? ' on' : ''}`, title: name, style: { '--turn': `${turn}deg` } }, sign);
  return [
    h('span', { class: 'medal', html: medalSvg(p.medal) }),
    token(icon('door'), p.secret, t('secret'), 160),
    ...MODES.map((m, i) => token(modeIcon(m.id), p.modes.includes(m.id), tr(m.name), -9 + i * 21)),
    h('span', { class: 'pins' }, ...badgesFor(id).map((b) => pin(b.id, p.badges.includes(b.id), '', b.sign))),
  ];
}

export interface MapView {
  /** Tonight's patrol, once there is one, and whether it has not been flown yet. */
  patrol: Patrol | null;
  fresh: boolean;
  /** A flight that was broken off. */
  waits: LevelId | null;
  /** The flight to suggest. */
  next: LevelId | null;
  /** The flight to stand at, for those who come back from it. */
  at?: LevelId | undefined;
}

export function mapScreen(pilot: Pilot, { patrol, fresh, waits, next, at }: MapView, actions: MapActions): HTMLElement {
  const places = landsOf(pilot);
  const row = places.flatMap(({ levels }) => levels);
  const goal = waits ?? next;
  const start = at ?? goal ?? (LEVEL_IDS.at(-1) as LevelId);
  const stop = (id: LevelId, i: number, [x, y]: Point): HTMLElement => {
    const level = LEVELS[id];
    const place = row.indexOf(id);
    const open = levelOpen(pilot, id);
    const before = row[place - 1];
    const after = row[place + 1];
    const p = pilot.levels[id];
    const here = id === goal;
    const button = h(
      'button',
      {
        class: `stop${open ? '' : ' closed'}${p?.medal ? ' done' : ''}${here ? ' here' : ''}`,
        id: `stop-${id}`,
        style: { left: `${x}%`, top: `${y}%`, animationDelay: `${i * 0.07}s` },
        'data-first': id === start,
        'data-left': before ? `#stop-${before}` : null,
        'data-right': after ? `#stop-${after}` : null,
        'data-up': patrol ? '.hang' : '[data-back]',
        'data-down': `#to-${level.chapter}`,
        'aria-disabled': open ? null : 'true',
        onclick: () => {
          if (open) {
            actions.open(id);
            return;
          }
          button.classList.remove('no');
          void button.offsetWidth;
          button.classList.add('no');
        },
      },
      h('span', { class: 'round-photo' }, photo(`level-${id}`, open ? 'wing' : 'ask'), open ? null : h('span', { class: 'shut' }, icon('lock'))),
      h('span', { class: 'num' }, String(numberOf(id))),
      here ? h('span', { class: 'guest' }, head(pilot, pilot.bat)) : null,
      ...marks(pilot, id),
      h(
        'span',
        { class: 'plate' },
        h('b', {}, tr(level.name)),
        open ? (id === waits ? h('small', {}, t('waits')) : p?.medal ? haul(id, p.gems) : null) : h('small', {}, t('locked', { name: tr(LEVELS[opener(id) as LevelId].name) })),
      ),
    );
    // The badges come last, below the plate.
    const pins = button.querySelector('.pins');
    if (pins) button.append(pins);
    return button;
  };

  const scenes = places.map(() => h('div', { class: 'scene' }));
  const lands = places.map(({ id, levels }, i) => {
    const reached = levelOpen(pilot, levels[0] as LevelId);
    return h('section', { class: `land ${id}${reached ? '' : ' far'}` }, scenes[i] as HTMLElement, way(pilot, id, levels), ...levels.map((level, k) => stop(level, k, PLACES[id][k] as Point)));
  });
  const trek = h('div', { class: 'trek' }, ...lands);

  /** The stop to go to from the frame around the map. */
  const best = (i: number): LevelId => {
    const { levels } = places[i] as Chapter;
    return levels.find((id) => id === start || id === goal) ?? levels.find((id) => levelOpen(pilot, id) && !pilot.levels[id]?.medal) ?? (levels[0] as LevelId);
  };
  const tabs = places.map(({ id, name, short, levels }, i) =>
    h(
      'button',
      { class: `to ${id}`, id: `to-${id}`, 'data-up': `#stop-${best(i)}`, onclick: () => go(i) },
      photo(`chapter-${id}`, 'map'),
      h('b', {}, tr(short ?? name)),
      h('span', { class: 'pips' }, ...levels.map((level) => h('i', { class: pilot.levels[level]?.medal ? 'on' : level === goal ? 'here' : '' }))),
    ),
  );
  const top = header('', actions.back, pilot.dust);
  const back = top.querySelector<HTMLElement>('[data-back]') as HTMLElement;
  const title = top.querySelector('h2') as HTMLElement;
  const arrow = (step: -1 | 1): HTMLButtonElement =>
    h('button', { class: `btn ghost round turner ${step < 0 ? 'west' : 'east'}`, 'data-skip': true, tabindex: '-1', 'aria-label': t(step < 0 ? 'previous' : 'following'), onclick: () => go(now + step) }, icon(step < 0 ? 'back' : 'forth'));
  const west = arrow(-1);
  const east = arrow(1);
  const lamp = patrol
    ? h(
        'button',
        { class: `hang${fresh ? ' new' : ''}`, 'data-left': '[data-back]', onclick: actions.patrol },
        h('i'),
        h('span', { class: 'lamp' }, icon('lantern')),
        h('span', { class: 'tag' }, h('b', {}, t('patrol')), h('small', {}, tr(patrol.omen.name))),
      )
    : null;

  let now = Math.max(0, places.findIndex((c) => c.levels.includes(start)));
  /** Marks a chapter as the present one. Its picture is there by now, those of its neighbours follow. */
  const arrive = (i: number): void => {
    now = i;
    const chapter = places[i] as Chapter;
    const sum = (count: (id: LevelId) => number): number => chapter.levels.reduce((n, id) => n + count(id), 0);
    title.replaceChildren(
      tr(chapter.short ?? chapter.name),
      h('span', { class: 'sum' }, treasureSign(chapter.id), outOf(sum((id) => pilot.levels[id]?.gems ?? 0), 12)),
      h('span', { class: 'sum' }, pin('scout', true), outOf(sum((id) => pilot.levels[id]?.badges.length ?? 0), 20)),
    );
    tabs.forEach((tab, k) => tab.classList.toggle('on', k === i));
    west.toggleAttribute('hidden', i === 0);
    east.toggleAttribute('hidden', i === places.length - 1);
    for (const e of [back, lamp]) e?.setAttribute('data-down', `#stop-${best(i)}`);
    for (const k of [i, i + 1, i - 1]) {
      const scene = scenes[k];
      if (scene && !scene.hasChildNodes()) scene.append(photo(`chapter-${places[k]?.id}`, 'map'));
    }
  };
  const go = (i: number, behavior: ScrollBehavior = 'smooth'): void => {
    const to = Math.max(0, Math.min(places.length - 1, i));
    arrive(to);
    trek.scrollTo({ left: to * trek.clientWidth, behavior });
  };

  const root = h('div', { class: 'screen world' }, trek, h('div', { class: 'veil' }), west, east, top, lamp, h('nav', { class: 'lands' }, ...tabs));
  root.addEventListener('open', () => go(now, 'instant'));
  trek.addEventListener('focusin', (e) => {
    const land = lands.findIndex((l) => l.contains(e.target as Node));
    if (land >= 0 && land !== now) go(land);
  });
  let rolled = 0;
  trek.addEventListener('wheel', (e) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    e.preventDefault();
    if (e.timeStamp - rolled < 450) return;
    rolled = e.timeStamp;
    go(now + Math.sign(e.deltaY));
  }, { passive: false });
  // Swiped by a finger.
  trek.addEventListener('scrollend', () => {
    const i = Math.round(trek.scrollLeft / Math.max(1, trek.clientWidth));
    if (i !== now) arrive(i);
  });
  return root;
}
