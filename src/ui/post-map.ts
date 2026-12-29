import { openerOf, partIndex, stateOf } from '../app/post-journey';
import type { DailyRound } from '../round/daily';
import { POST_BADGES } from '../round/badges';
import { POST_MODES } from '../round/modes';
import { ROUNDS } from '../round/rounds';
import { type Part, type PartId, PARTS, ROUND_IDS, type RoundId, roundNumber } from '../round/types';
import { nextRound, postLookOf } from '../save/post';
import type { Pilot } from '../save/save';
import type { Text } from '../learn/types';
import { h, icon, photo } from './dom';
import { desk, medalOf, nutPurse, printed, roundPhoto, stampRow, topBar } from './post-bits';
import { modeSign, partArt, postmark, postPin, WEATHER_SIGNS } from './post-drawings';
import { GLIDER } from './post-door';
import { p } from './post-strings';
import { postHead } from './round-cast';
import { postIcon } from './round-icons';
import { t, tr } from './strings';
import { outOf } from './words';

/**
 * The map of the postwoman: four sheets of paper side by side on the desk of the post office, with a red route from one address to the
 * next. Every round is a stamp that is stuck on the map; when its mail is delivered, it gets a postmark.
 */

/** Where the rounds lie on their sheet, in percent. The pictures have an open place there. */
const PLACES: Record<PartId, readonly (readonly [x: number, y: number])[]> = {
  woods: [[20, 64], [50, 35], [79, 63]],
  streets: [[19, 36], [49, 65], [80, 37]],
  peaks: [[20, 63], [50, 34], [80, 62]],
  trackers: [[19, 36], [49, 64], [80, 36]],
};
/** Height at which the route crosses from one sheet to the next. */
const BORDER = 50;
/** The sheets are three wide and two high. */
const WIDE = 1.5;

/** Names of the rounds; those that are not written yet have one, too. */
const NAMES: Record<RoundId, Text> = {
  oak: { cs: 'Pošta v dubu', en: 'The Oak Post Office' },
  brook: { cs: 'Bobří rokle', en: 'Beaver Gorge' },
  crowns: { cs: 'Koruny stromů', en: 'The Treetops' },
  square: { cs: 'Náměstí', en: 'The Square' },
  roofs: { cs: 'Střechy', en: 'The Roofs' },
  station: { cs: 'Nádraží', en: 'The Station' },
  snow: { cs: 'První sníh', en: 'First Snow' },
  cable: { cs: 'Lanovka', en: 'The Cable Car' },
  aurora: { cs: 'Polární záře', en: 'Northern Lights' },
  camp: { cs: 'Tábor lovců', en: 'The Hunters’ Camp' },
  lodge: { cs: 'Lovecký zámeček', en: 'The Hunting Lodge' },
  eve: { cs: 'Štědrý večer', en: 'Christmas Eve' },
};
export const roundName = (id: RoundId): string => tr(ROUNDS[id]?.name ?? NAMES[id]);

export interface PostMapView {
  /** The daily mail, once there is one, and whether it still waits today. */
  daily: DailyRound | null;
  fresh: boolean;
  /** A round that was broken off. */
  waits: RoundId | null;
  /** The round to suggest. */
  next: RoundId | null;
  /** The round to stand at, for those who come back from it. */
  at?: RoundId | undefined;
}

export interface PostMapActions {
  open(id: RoundId): void;
  daily(): void;
  back(): void;
}

type Point = readonly [number, number];

/** One leg of the route as a curve; the points before and after it give its direction. */
function leg(before: Point, from: Point, to: Point, after: Point): string {
  const soft = 0.2;
  const a = [from[0] + (to[0] - before[0]) * soft, from[1] + (to[1] - before[1]) * soft];
  const b = [to[0] - (after[0] - from[0]) * soft, to[1] - (after[1] - from[1]) * soft];
  return `M${from.join(' ')}C${a.map((v) => v.toFixed(2)).join(' ')} ${b.map((v) => v.toFixed(2)).join(' ')} ${to.join(' ')}`;
}

/** The route across a sheet, red as far as it is open. On the leg to `goal` a tiny postwoman is on her way. */
function route(pilot: Pilot, part: Part, goal: RoundId | null): HTMLElement {
  const index = PARTS.indexOf(part);
  const stops: Point[] = PLACES[part.id].map(([x, y]) => [x * WIDE, y]);
  const goals: (RoundId | undefined)[] = [...part.rounds];
  if (index > 0) {
    stops.unshift([0, BORDER]);
    goals.unshift(part.rounds[0]);
  }
  if (index < PARTS.length - 1) {
    stops.push([100 * WIDE, BORDER]);
    goals.push(PARTS[index + 1]?.rounds[0]);
  }
  let flight = '';
  const legs = stops.slice(1).map((to, i) => {
    const from = stops[i] as Point;
    const id = goals[i + 1] as RoundId;
    const line = leg(stops[i - 1] ?? [from[0] - 20, from[1]], from, to, stops[i + 2] ?? [to[0] + 20, to[1]]);
    if (id === goal && part.rounds.includes(id) && !flight) flight = `<g class="flyer"><animateMotion dur="6s" repeatCount="indefinite" rotate="auto" keyPoints="0.1;0.86;0.86" keyTimes="0;0.75;1" calcMode="linear" path="${line}"/><path d="${GLIDER}" transform="rotate(90) scale(.075) translate(-50 -50)" fill="#1d3574" stroke="#fff6df" stroke-width="7" paint-order="stroke"/></g>`;
    return `<path class="${stateOf(pilot, id) === 'closed' ? '' : 'lit'}" d="${line}"/>`;
  });
  return h('div', { class: 'p-route', html: `<svg viewBox="0 0 ${100 * WIDE} 100" aria-hidden="true">${legs.join('')}${flight}</svg>` });
}

/** What has been won in a round, around its stamp. */
function honours(pilot: Pilot, id: RoundId): (HTMLElement | null)[] {
  const r = pilot.post.rounds[id];
  if (!r?.medal) return [];
  const token = (sign: Element, on: boolean, name: string): HTMLElement => h('span', { class: `p-token${on ? ' on' : ''}`, title: name }, sign);
  return [
    h('span', { class: 'mark', html: postmark(p('world').toUpperCase(), String(roundNumber(id)), p('delivered').toUpperCase(), { waves: true }) }),
    medalOf(r.medal),
    h('span', { class: 'p-tokens' }, ...POST_MODES.map((m) => token(postIcon(modeSign(m.id)), r.modes.includes(m.id), tr(m.name))), token(postIcon('hollow'), r.hollow, p('hollow'))),
    h('span', { class: 'pins' }, ...POST_BADGES.map((b) => postPin(b.id, r.badges.includes(b.id)))),
  ];
}

export function postMapScreen(pilot: Pilot, { daily, fresh, waits, next, at }: PostMapView, actions: PostMapActions): HTMLElement {
  const goal = waits ?? next;
  const start = at ?? goal ?? nextRound(pilot) ?? (ROUND_IDS.at(-1) as RoundId);
  const note = h('p', { class: 'p-note', role: 'status' });
  let hush = 0;
  const tell = (text: string): void => {
    note.textContent = text;
    note.classList.add('on');
    clearTimeout(hush);
    hush = window.setTimeout(() => note.classList.remove('on'), 4200);
  };
  const why = (id: RoundId): string | null => {
    const opener = openerOf(id);
    if (stateOf(pilot, id) === 'closed') return opener ? p('closed', { name: roundName(opener) }) : '';
    return ROUNDS[id] ? null : p('blocked');
  };

  const stop = (id: RoundId, i: number, [x, y]: Point): HTMLElement => {
    const place = ROUND_IDS.indexOf(id);
    const before = ROUND_IDS[place - 1];
    const after = ROUND_IDS[place + 1];
    const reason = why(id);
    const r = pilot.post.rounds[id];
    const here = id === goal;
    const button = h(
      'button',
      {
        class: `p-stop${reason === null ? '' : ' closed'}${r?.medal ? ' done' : ''}${here ? ' here' : ''}`,
        id: `stop-${id}`,
        style: { left: `${x}%`, top: `${y}%`, animationDelay: `${0.12 + i * 0.09}s` },
        'data-first': id === start,
        'data-left': before ? `#stop-${before}` : null,
        'data-right': after ? `#stop-${after}` : null,
        'data-up': daily ? '.p-peg' : '[data-back]',
        'data-down': `#to-${PARTS[partIndex(id)]?.id}`,
        'aria-disabled': reason === null ? null : 'true',
        'aria-label': [roundName(id), reason, here ? p(id === waits ? 'goesOn' : 'waiting') : null, r?.medal ? t(`medal${r.medal}` as 'medal1') : null].filter(Boolean).join('. '),
        onclick: () => {
          if (reason === null) {
            actions.open(id);
            return;
          }
          tell(reason);
          button.classList.remove('no');
          void button.offsetWidth;
          button.classList.add('no');
        },
      },
      printed(roundPhoto(id), 'place'),
      reason === null ? null : h('span', { class: 'shut' }, icon('lock')),
      h('span', { class: 'num' }, String(roundNumber(id))),
      here ? h('span', { class: 'guest' }, postHead(postLookOf(pilot))) : null,
      ...honours(pilot, id),
      h('span', { class: 'p-plate' }, h('b', {}, roundName(id)), here ? h('small', {}, p(id === waits ? 'goesOn' : 'waiting')) : r?.medal ? stampRow(r.stamps) : null),
    );
    // The badges come last, below the plate.
    const pins = button.querySelector('.pins');
    if (pins) button.append(pins);
    return button;
  };

  const lands = PARTS.map((part) => {
    const { id, rounds } = part;
    return h('section', { class: `p-land ${id}` }, h('div', { class: 'print' }, photo(`post-part-${id}`, partArt(id), 'scene'), route(pilot, part, goal), ...rounds.map((round, k) => stop(round, k, PLACES[id][k] as Point))));
  });
  const trek = h('div', { class: 'p-trek' }, h('div', { class: 'spread' }, ...lands));

  /** The stop to go to from the frame around the map. */
  const best = (i: number): RoundId => {
    const { rounds } = PARTS[i] as Part;
    return rounds.find((id) => id === start || id === goal) ?? rounds.find((id) => stateOf(pilot, id) === 'open') ?? (rounds[0] as RoundId);
  };
  const tabs = PARTS.map(({ id, name, rounds }, i) =>
    h('button', { class: `p-tab ${id}`, id: `to-${id}`, 'data-up': `#stop-${best(i)}`, onclick: () => go(i) }, h('b', {}, tr(name)), h('span', { class: 'p-pips' }, ...rounds.map((round) => h('i', { class: pilot.post.rounds[round]?.medal ? 'on' : round === goal ? 'here' : '' })))),
  );
  const sums = h('div', { class: 'sums' });
  const top = topBar('', actions.back, nutPurse(pilot.post.nuts));
  const back = top.querySelector<HTMLElement>('[data-back]') as HTMLElement;
  const title = top.querySelector('h2') as HTMLElement;
  title.after(sums);
  const arrow = (step: -1 | 1): HTMLButtonElement =>
    h('button', { class: `btn ghost round p-turner ${step < 0 ? 'west' : 'east'}`, 'data-skip': true, tabindex: '-1', 'aria-label': p(step < 0 ? 'before' : 'after'), onclick: () => go(now + step) }, icon(step < 0 ? 'back' : 'forth'));
  const west = arrow(-1);
  const east = arrow(1);
  const peg = daily
    ? h(
        'button',
        { class: `p-peg${fresh ? ' new' : ''}`, 'data-left': '[data-back]', onclick: actions.daily },
        h('i', { class: 'clip' }),
        h('span', { class: 'slip' }, h('span', { class: 'sun' }, postIcon(WEATHER_SIGNS[daily.weather.id])), h('span', {}, h('b', {}, p('daily')), h('small', {}, tr(daily.weather.name))), fresh ? null : h('span', { class: 'ticked' }, icon('check'))),
      )
    : null;

  let now = Math.max(0, partIndex(start));
  const arrive = (i: number): void => {
    now = i;
    const { name, rounds } = PARTS[i] as Part;
    const sum = (count: (id: RoundId) => number): number => rounds.reduce((n, id) => n + count(id), 0);
    title.textContent = tr(name);
    sums.replaceChildren(
      h('span', { class: 'sum' }, postIcon('stamp'), outOf(sum((id) => pilot.post.rounds[id]?.stamps.length ?? 0), rounds.length * 3)),
      h('span', { class: 'sum' }, postPin('scholar', true), outOf(sum((id) => pilot.post.rounds[id]?.badges.length ?? 0), rounds.length * POST_BADGES.length)),
    );
    tabs.forEach((tab, k) => tab.classList.toggle('on', k === i));
    lands.forEach((land, k) => land.classList.toggle('near', k === i));
    west.toggleAttribute('hidden', i === 0);
    east.toggleAttribute('hidden', i === PARTS.length - 1);
    for (const e of [back, peg]) e?.setAttribute('data-down', `#stop-${best(i)}`);
  };
  const go = (i: number, behavior: ScrollBehavior = 'smooth'): void => {
    const to = Math.max(0, Math.min(PARTS.length - 1, i));
    arrive(to);
    const land = lands[to] as HTMLElement;
    trek.scrollTo({ left: land.offsetLeft - (trek.clientWidth - land.offsetWidth) / 2, behavior });
  };

  const root = h('div', { class: 'screen post p-map' }, desk(), trek, west, east, top, peg, h('nav', { class: 'p-tabs' }, ...tabs), note);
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
    const middle = trek.scrollLeft + trek.clientWidth / 2;
    const i = lands.findIndex((land) => land.offsetLeft <= middle && middle < land.offsetLeft + land.offsetWidth);
    if (i >= 0 && i !== now) arrive(i);
  });
  return root;
}
