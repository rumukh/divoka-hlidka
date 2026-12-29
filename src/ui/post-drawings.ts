import type { FurLook, TrailLook } from '../game/looks';
import type { PostBadgeId } from '../round/badges';
import type { CourseId } from '../round/course';
import type { WeatherId } from '../round/daily';
import { type PostItem, POST_FURS, POST_TRAILS } from '../round/looks';
import type { PostModeId } from '../round/modes';
import type { StampKind } from '../round/stamps';
import type { PartId, RoundId } from '../round/types';
import { h, photo } from './dom';
import { GLIDER } from './post-door';
import { postIconBody as sign } from './round-icons';
import { t } from './strings';

/** What is drawn for the menus of world 2: medals, badges, postmarks, seals, and stand-ins for pictures that are still on their way. */

const svg = (body: string, box = '0 0 100 100', more = ''): string => `<svg viewBox="${box}" aria-hidden="true" ${more}>${body}</svg>`;

export const INK = '#1d3574';
const RED = '#cf3440';

// -------------------------------------------------------------------------- the flying postwoman

const GLIDER_FOLDS = '<path d="M39 28C32.500 36 31.500 50 36 60.500M61 28c6.500 8 7.500 22 3 32.500M50 73v13" fill="none" stroke="#fff6df" stroke-width="2.200" stroke-linecap="round" opacity=".42"/>';

export const glider = (color = INK): string => svg(`<path d="${GLIDER}" fill="${color}"/>${GLIDER_FOLDS}`, '6 3 88 95');

/** The name of the world, with the postwoman who flies a loop around it. */
export const postLogo = (): HTMLElement =>
  h(
    'div',
    { class: 'p-logo' },
    h('span', { class: 'loop', html: svg('<path d="M6 92C60 112 168 104 214 70c28-21 26-50 4-52-20-2-26 24-4 34 20 9 50 2 72-24" fill="none" stroke="#cf3440" stroke-width="3.400" stroke-linecap="round" stroke-dasharray="9 8"/>', '0 0 300 116') }),
    h('span', { class: 'mark', html: glider(INK) }),
    h('b', {}, 'Letecká'),
    h('b', { class: 'two' }, 'pošta'),
  );

/** The same in English. */
export const airMailLogo = (): HTMLElement => {
  const root = postLogo();
  const [one, two] = root.querySelectorAll('b');
  if (one) one.textContent = 'Air';
  if (two) two.textContent = 'Mail';
  root.classList.add('en');
  return root;
};

// ------------------------------------------------------------------------------------- medals

/** Bronze, silver, gold and platinum: light, middle, dark. */
const METALS: readonly [string, string, string][] = [
  ['#ffd0a8', '#c57842', '#7a3d18'],
  ['#ffffff', '#b3bed6', '#5f6b8c'],
  ['#fff3b0', '#ffbb35', '#a8610a'],
  ['#ffffff', '#9fe3f5', '#4a63b8'],
];

/** The horn of the post in a field of 40 by 24. */
const HORN = '<path d="M3 9h16a7.500 7.500 0 1 1-7.500 7.500C11.500 11.800 15 9 19.500 9H26" fill="none" stroke="currentColor" stroke-width="3.200" stroke-linecap="round"/><path d="M25.500 6.800c5-.4 9-2.600 11.300-6 .8-1.100 2.200-.7 2.200.7v15c0 1.400-1.400 1.800-2.200.7-2.300-3.400-6.300-5.600-11.300-6z" fill="currentColor"/>';

/** A medal of the post: a coin with a milled edge and the golden horn. */
export function postMedal(medal: number): string {
  if (medal < 1) return '';
  const [light, mid, dark] = METALS[medal - 1] as [string, string, string];
  const id = `pm${medal}`;
  const edge = Array.from({ length: 28 }, (_, i) => {
    const a = (i / 28) * Math.PI * 2;
    const b = ((i + 0.5) / 28) * Math.PI * 2;
    const q = (angle: number, r: number): string => `${(60 + Math.cos(angle) * r).toFixed(1)} ${(60 + Math.sin(angle) * r).toFixed(1)}`;
    return `${i ? 'Q' : `M${q(a - Math.PI / 28, 52)}Q`}${q(a, 59)} ${q(b, 52)}`;
  }).join('');
  return `<svg viewBox="0 0 120 120" role="img" aria-label="${t(`medal${medal}` as 'medal1')}">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2=".7" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${mid}"/><stop offset="1" stop-color="${dark}"/></linearGradient>
    <linearGradient id="${id}b" x1="1" y1="1" x2=".2" y2="0"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${mid}"/></linearGradient></defs>
    <path d="${edge}Z" fill="${dark}"/><circle cx="60" cy="59" r="50" fill="url(#${id})"/><circle cx="60" cy="59" r="40" fill="url(#${id}b)" stroke="${dark}" stroke-width="1.600" stroke-opacity=".55"/>
    <circle cx="60" cy="59" r="35.500" fill="none" stroke="${dark}" stroke-width="1.800" stroke-opacity=".5" stroke-dasharray="1.500 4" stroke-linecap="round"/>
    <g transform="translate(28.500 44) scale(1.560)" color="${light}">${HORN}</g><g transform="translate(27.500 42.500) scale(1.560)" color="${dark}">${HORN}</g>
    <path d="M32 27a42 42 0 0 1 32-10" stroke="#fff" stroke-width="5" stroke-linecap="round" fill="none" opacity=".75"/>
    ${medal === 4 ? '<path d="M91 20l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM24 84l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#fff"/>' : ''}</svg>`;
}

// ------------------------------------------------------------------------------------- badges

/** A little shield with a scalloped top, as on the jacket of a postman. */
const SHIELD = 'M24 2.500c3 2.600 6.500 3.300 10 2.600 1.300 3 4 5 7.500 5.400.8 13-3.500 26.500-17.500 34.500C10 37 5.700 23.500 6.500 10.500 10 10.100 12.700 8.100 14 5.100c3.500.7 7 0 10-2.600z';
const FACE = 'M24 7c2.300 1.700 5 2.500 7.900 2.400 1.300 2 3.300 3.400 5.700 4.100.1 10.500-4 20.200-13.600 26.300C14.400 33.700 10.300 24 10.400 13.500c2.400-.7 4.400-2.100 5.700-4.100C19 9.500 21.700 8.700 24 7z';

const BADGE_SIGNS: Record<PostBadgeId, string> = { scholar: 'school', unseen: 'hide', letters: 'letter', explorer: 'compass', express: 'express' };

/** A badge as an enamel pin; those that are missing are only an outline. The style sheet has the colours. */
export const postPin = (id: PostBadgeId, on: boolean, kind = ''): HTMLElement =>
  h('span', {
    class: `p-pin ${id}${on ? ' on' : ''} ${kind}`,
    'data-badge': id,
    html: svg(`<path class="edge" d="${SHIELD}"/><path class="face" d="${FACE}"/><path class="shine" d="M12.500 22C12 18.500 12 15.500 12.200 14.800c2-.8 3.700-2 5-3.700 2.500 0 4.800-.7 6.800-1.900l5 1.700C22 12.500 15 16.500 12.500 22z"/><g transform="translate(13.200 12.400) scale(.900)">${sign(BADGE_SIGNS[id])}</g>`, '0 0 48 48'),
  });

const MODE_SIGNS: Record<PostModeId, string> = { normal: 'glide', express: 'express', night: 'lantern', mirror: 'mirror' };
export const modeSign = (mode: PostModeId): string => MODE_SIGNS[mode];

/** What the weather of the daily mail looks like. */
export const WEATHER_SIGNS: Record<WeatherId, string> = { gold: 'sun', wind: 'wind', patrol: 'hunter', night: 'lantern', hurry: 'express', mirror: 'mirror' };

export const COURSE_SIGNS: Record<CourseId, string> = { run: 'run', jump: 'jump', glide: 'glide', pockets: 'cone', express: 'express', quiet: 'hide', cover: 'shield' };

// --------------------------------------------------------------------------- postmarks and seals

let marks = 0;

/** A round postmark with a text along its edge, and waves that cancel the stamp. `waves`: on which side. */
export function postmark(top: string, middle: string, bottom = '', { color = INK, waves = false }: { color?: string; waves?: boolean } = {}): string {
  const id = `mark${marks++}`;
  const lines = waves ? [36, 47, 58, 69, 80].map((y) => `<path d="M118 ${y}q9-7 18 0t18 0 18 0 18 0 18 0" fill="none" stroke-width="3"/>`).join('') : '';
  const half = 45;
  return `<svg viewBox="0 0 ${waves ? 214 : 116} 116" aria-hidden="true" class="p-mark"><defs><path id="${id}a" d="M${58 - half} 58a${half} ${half} 0 0 1 ${half * 2} 0"/><path id="${id}b" d="M${58 - half - 6.500} 58a${half + 6.500} ${half + 6.500} 0 0 0 ${(half + 6.500) * 2} 0"/></defs>
    <g fill="none" stroke="${color}"><circle cx="58" cy="58" r="55" stroke-width="3.400"/><circle cx="58" cy="58" r="37.500" stroke-width="2"/>${lines}</g>
    <g fill="${color}" font-family="'Baloo 2 Variable', sans-serif" font-weight="700" text-anchor="middle"><text font-size="12.500" letter-spacing=".8"><textPath href="#${id}a" startOffset="50%">${top}</textPath></text>
    <text font-size="11.500" letter-spacing=".8"><textPath href="#${id}b" startOffset="50%">${bottom}</textPath></text><text x="58" y="64.500" font-size="${middle.length > 7 ? 13 : 17}">${middle}</text></g></svg>`;
}

/** Red wax with the horn in it. */
export const waxSeal = (body = `<g transform="translate(28.500 38) scale(1.080)" color="#8e1722">${HORN}</g><g transform="translate(27.700 37) scale(1.080)" color="#ffb3a6" opacity=".9">${HORN}</g>`): string =>
  svg(
    `<path d="M50 3c9 0 12 6 20 8s16 3 19 11-1 13 3 21 8 11 4 19-11 8-15 15-3 15-11 19-13-1-22 1-14 6-22 1-7-12-13-18S1 72 3 63s7-11 8-20-4-15 1-22 12-6 19-11S41 3 50 3z" fill="#a81d2a"/><path d="M50 7c8 0 11 5.500 18.500 7.300S83 17 86 24.500 84.500 37 88 44s7 10 3.500 17-10 7-13.500 13.500-3 13-10 16.500-12-1-20 1-12.500 5.500-19.500 1S22 82 16.500 76.500 5.500 71 7 63s6.500-10 7.500-18-3.500-13.500 1-19.500S26 20 32.500 15.500 42 7 50 7z" fill="${RED}"/><circle cx="50" cy="50" r="29" fill="#b92634"/><circle cx="50" cy="51.500" r="28" fill="#d83c48"/>${body}<path d="M24 27c6-8 14-12 23-12.500" stroke="#ffc4ba" stroke-width="4" stroke-linecap="round" fill="none" opacity=".8"/>`,
  );

// ------------------------------------------------------------------------------ small pictures

const PLACE_SIGNS: Record<RoundId, string> = { oak: 'horn', brook: 'wave', crowns: 'feather', square: 'letterbox', roofs: 'home', station: 'express', snow: 'snowball', cable: 'glide', aurora: 'sky', camp: 'eye', lodge: 'hunter', eve: 'star' };

/** Sky, far hills, near hills and the ground of each part. */
const LANDS: Record<PartId, readonly [string, string, string, string, string]> = {
  woods: ['#bfe3f2', '#fbe3a6', '#e8a13a', '#c8622a', '#7c6a2c'],
  streets: ['#ffd9a0', '#f7a873', '#b1698a', '#7a4a78', '#53386a'],
  peaks: ['#7fb8f0', '#e6f3ff', '#b9d4f2', '#8db0dd', '#f7fbff'],
  trackers: ['#2c3f8c', '#8a78c8', '#4a5aa6', '#2d3b7c', '#1c2658'],
};

const fir = (x: number, y: number, s: number, color: string): string => `<path d="M${x} ${y - 26 * s}l${7 * s} ${11 * s}h-${3 * s}l${6 * s} ${9 * s}h-${20 * s}l${6 * s}-${9 * s}h-${3 * s}z" fill="${color}"/>`;

/** A small landscape that stands in for the picture of a round. */
export function placeArt(id: RoundId, part: PartId): Element {
  const [sky, glow, far, near, ground] = LANDS[part];
  const key = `pa${part}`;
  const trees = [8, 21, 80, 92].map((x, i) => fir(x, 84 + (i % 2) * 4, 0.8 + (i % 3) * 0.16, near)).join('');
  const root = h('span', {
    class: 'place-art',
    html: svg(
      `<defs><linearGradient id="${key}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky}"/><stop offset=".62" stop-color="${glow}"/></linearGradient></defs><path d="M0 0h100v114H0z" fill="url(#${key})"/><circle cx="72" cy="26" r="10" fill="#fff8e0" opacity=".9"/><path d="M0 66c14-14 26-12 38-4s26-16 62-8v60H0z" fill="${far}"/>${trees}<path d="M0 88c22-10 44-4 62-1s28-5 38-3v30H0z" fill="${ground}"/><circle cx="50" cy="54" r="20" fill="#fff6df" opacity=".92"/><g transform="translate(35.600 39.600) scale(1.200)" color="${INK}" fill="${INK}">${sign(PLACE_SIGNS[id])}</g>`,
      '0 0 100 114',
      'preserveAspectRatio="xMidYMid slice"',
    ),
  });
  return root;
}

// ------------------------------------------------------------------------- sheets of the map

const INKS = 'stroke="#7a5230" stroke-width=".45" stroke-linejoin="round" stroke-linecap="round"';
const leafy = (x: number, y: number, s: number, color: string): string => `<path d="M${x - 0.6 * s} ${y}v${-3 * s}h${1.2 * s}v${3 * s}z" fill="#a9794a" ${INKS}/><path d="M${x - 3.2 * s} ${y - 2.4 * s}c${-1.6 * s}-${3 * s} ${1 * s}-${4.6 * s} ${2 * s}-${4.2 * s} ${0.6 * s}-${2 * s} ${3.400 * s}-${2 * s} ${3.900 * s} ${0.200 * s} ${2.600 * s}-${0.200 * s} ${2.600 * s} ${3.200 * s} ${0.700 * s} ${4 * s}z" fill="${color}" ${INKS}/>`;
const pointed = (x: number, y: number, s: number, color: string): string => `<path d="M${x} ${y - 8 * s}l${2.200 * s} ${3.400 * s}h-${0.900 * s}l${1.900 * s} ${2.900 * s}h-${6.400 * s}l${1.900 * s}-${2.900 * s}h-${0.900 * s}zM${x - 0.400 * s} ${y - 1.700 * s}v${1.700 * s}h${0.800 * s}v-${1.700 * s}z" fill="${color}" ${INKS}/>`;
const hut = (x: number, y: number, s: number, roof: string): string => `<path d="M${x - 2.600 * s} ${y}v-${4 * s}h${5.200 * s}v${4 * s}z" fill="#fbeed2" ${INKS}/><path d="M${x - 3.300 * s} ${y - 3.700 * s}l${3.300 * s}-${3.600 * s} ${3.300 * s} ${3.600 * s}z" fill="${roof}" ${INKS}/><path d="M${x - 0.700 * s} ${y}v-${2 * s}h${1.400 * s}v${2 * s}z" fill="#8a5a34"/>`;
const peak = (x: number, y: number, s: number): string => `<path d="M${x - 11 * s} ${y}l${9 * s}-${15 * s} ${3 * s} ${3.500 * s} ${2.500 * s}-${2.500 * s} ${8.500 * s} ${14 * s}z" fill="#cfdcec" ${INKS}/><path d="M${x - 5.600 * s} ${y - 9 * s}l${3.600 * s}-${6 * s} ${3 * s} ${3.500 * s} ${2.500 * s}-${2.500 * s} ${2.600 * s} ${4.400 * s}-${2.400 * s}-${0.800 * s}-${1.900 * s} ${2.200 * s}-${2.300 * s}-${2.100 * s}-${2.300 * s} ${2.600 * s}z" fill="#fff"/>`;
const tent = (x: number, y: number, s: number): string => `<path d="M${x - 5 * s} ${y}l${5 * s}-${7 * s} ${5 * s} ${7 * s}z" fill="#8d9a5a" ${INKS}/><path d="M${x - 1.400 * s} ${y}l${1.400 * s}-${4.500 * s} ${1.400 * s} ${4.500 * s}z" fill="#54603a"/>`;

/** Colours and things of each sheet, as long as the painted map is not there. */
const SHEETS: Record<PartId, { ground: string; water: string; things: ((x: number, y: number, s: number, i: number) => string)[]; extra: string }> = {
  woods: { ground: '#ecd296', water: 'M-4 82C22 74 34 90 58 80s34-22 54-14 26 4 44-4', things: [(x, y, s, i) => leafy(x, y, s, ['#e8a23a', '#dd7a2c', '#c9502a', '#e9bb4c'][i % 4] as string), (x, y, s) => pointed(x, y, s, '#8d9c57')], extra: '' },
  streets: { ground: '#f0cfa0', water: 'M-4 20C20 30 44 12 70 18s50-4 86 2', things: [(x, y, s, i) => hut(x, y, s, ['#c8563a', '#b5432f', '#d97a3c'][i % 3] as string), (x, y, s) => leafy(x, y, s * 0.8, '#d9983a')], extra: '<path d="M62 92C84 86 112 92 154 84M62 95C84 89 112 95 154 87" fill="none" stroke="#7a5230" stroke-width=".7"/>' },
  peaks: { ground: '#dfe8ef', water: 'M20 104C34 88 52 92 62 80s6-16 16-20', things: [(x, y, s) => peak(x, y, s), (x, y, s) => pointed(x, y, s, '#7f9a86')], extra: '<path d="M52 66L118 34" fill="none" stroke="#7a5230" stroke-width=".5"/><path d="M80 52.500v3h-3v4h6v-4h-3" fill="#c8313e" stroke="#7a5230" stroke-width=".4"/>' },
  trackers: { ground: '#dcc79a', water: 'M-4 88C24 96 44 84 70 90s50 8 86-2', things: [(x, y, s) => pointed(x, y, s, '#6f7f56'), (x, y, s, i) => (i % 5 === 1 ? tent(x, y, s * 0.8) : leafy(x, y, s, '#b0713a'))], extra: '' },
};

/** The stand-in for a painted sheet of the map: hills, and small things in brown ink. */
export function partArt(part: PartId): Element {
  const { ground, water, things, extra } = SHEETS[part];
  let seed = part.length * 7919;
  const roll = (): number => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const spots: [number, number][] = [];
  for (let tries = 0; tries < 900 && spots.length < 74; tries++) {
    const at: [number, number] = [5 + roll() * 140, 14 + roll() * 82];
    if (spots.every(([x, y]) => Math.hypot(x - at[0], (y - at[1]) * 1.3) > 7)) spots.push(at);
  }
  spots.sort((a, b) => a[1] - b[1]);
  const drawn = spots.map(([x, y], i) => (things[roll() < 0.68 ? 0 : 1] as (typeof things)[number])(x, y, 0.75 + roll() * 0.35, i)).join('');
  return h('span', {
    class: 'place-art',
    html: svg(
      `<path d="M0 0h150v100H0z" fill="${ground}" opacity=".75"/><path d="M0 34c20-10 40-6 62 2s54-8 88-4v68H0z" fill="#fff" opacity=".22"/><path d="M0 62c26-8 50 4 78 0s50-10 72-2v40H0z" fill="#a8763a" opacity=".1"/><path d="${water}" fill="none" stroke="#8fbfd6" stroke-width="4.500" stroke-linecap="round"/><path d="${water}" fill="none" stroke="#fff" stroke-width=".7" stroke-dasharray="5 7" opacity=".8"/>${extra}${drawn}`,
      '0 0 150 100',
      'preserveAspectRatio="xMidYMid slice"',
    ),
  });
}

const KIND_SIGNS: Record<StampKind, string> = { nature: 'paw', land: 'flag', post: 'horn' };
const KIND_COLORS: Record<StampKind, readonly [string, string]> = { nature: ['#8fb457', '#4d7a34'], land: ['#e8a33a', '#b5552a'], post: ['#5f8ad8', '#2b4a9c'] };

/** The stand-in for the picture of a rare stamp. */
export function stampArt(kind: StampKind): Element {
  const [light, dark] = KIND_COLORS[kind];
  return h('span', {
    class: 'place-art',
    html: svg(`<defs><radialGradient id="sa${kind}" cx=".5" cy=".4" r=".75"><stop offset="0" stop-color="${light}"/><stop offset="1" stop-color="${dark}"/></radialGradient></defs><path d="M0 0h100v125H0z" fill="url(#sa${kind})"/><path d="M8 8h84v109H8z" fill="none" stroke="#fff6df" stroke-width="1.600" opacity=".6"/><g transform="translate(26 38) scale(2)" fill="#fff6df" color="#fff6df" opacity=".9">${sign(KIND_SIGNS[kind])}</g>`, '0 0 100 125', 'preserveAspectRatio="xMidYMid slice"'),
  });
}

// ------------------------------------------------------------------------------- the wardrobe

const TRAIL_SHAPES: Readonly<Record<number, string>> = {
  1: '<path d="M0-12l3.500 7.500 8 1-6 5.700 1.600 8.300L0 6.300-7.100 10.500l1.600-8.300-6-5.700 8-1z"/>',
  2: '<path d="M0 11C-16-1-11-12-5-10.500-2-10 0-7.500 0-5.500 0-7.500 2-10 5-10.500 11-12 16-1 0 11z"/>',
  4: '<path d="M0-12V12M-10.400-6L10.400 6M10.400-6L-10.400 6M-3.500-10L0-7l3.500-3M-3.500 10L0 7l3.500 3" fill="none" stroke-width="2.800" stroke="currentColor" stroke-linecap="round"/>',
  7: '<path d="M0-13c7 3 10 9 8 16-2 5-5 7-8 8-3-1-6-3-8-8-2-7 1-13 8-16z"/><path d="M0-8V15" stroke="#7a3a12" stroke-width="1.600" stroke-linecap="round" opacity=".6"/>',
  8: '<path d="M9-12C-1-11-9-4-8 7l-3 5 5-3C5 9 11-1 9-12z"/><path d="M6-9L-9 11" stroke="#6d7fae" stroke-width="1.400" stroke-linecap="round" opacity=".7"/>',
  9: '<path d="M-12-8h24V8h-24z" stroke="#c98a2b" stroke-width="1.200"/><path d="M-11-7L0 2 11-7" fill="none" stroke="#c98a2b" stroke-width="1.600"/><circle cy="2" r="2.800" fill="#d8343a"/>',
};

function trailArt({ colors: [a, b, c], shape }: TrailLook): string {
  const one = TRAIL_SHAPES[shape] ?? '<circle r="9"/>';
  return svg(`<path d="M10 90C34 84 60 66 88 14" fill="none" stroke="${b}" stroke-width="3" stroke-dasharray="1 8" stroke-linecap="round" opacity=".7"/><g transform="translate(26 72) rotate(-24) scale(1.450)" fill="${a}" color="${a}">${one}</g><g transform="translate(54 47) rotate(14) scale(1.250)" fill="${b}" color="${b}">${one}</g><g transform="translate(78 25) rotate(-10) scale(1)" fill="${c}" color="${c}">${one}</g>`);
}

/** Her head in the colours of a fur, as long as there is no photo of it. */
export function squirrelFace(fur: FurLook | undefined): string {
  const f = fur ?? (POST_FURS.silver as FurLook);
  return svg(
    `<circle cx="20" cy="27" r="14" fill="${f.ear}" stroke="${f.base}" stroke-width="5"/><circle cx="80" cy="27" r="14" fill="${f.ear}" stroke="${f.base}" stroke-width="5"/><path d="M50 14c22 0 39 15 40 38 .5 24-17 40-40 40S9.500 76 10 52c1-23 18-38 40-38z" fill="${f.base}"/><path d="M50 14c5 0 9.500.8 13.700 2.300C59 24 57 33 56 44H44c-1-11-3-20-7.700-27.700C40.500 14.800 45 14 50 14z" fill="${f.dark}" opacity=".55"/><path d="M50 92C32 92 16.500 82 11.500 66c8-5 15-6 21-2 6 3.500 11 2 17.500-3 6.500 5 11.500 6.500 17.500 3 6-4 13-3 21 2-5 16-20.500 26-38.500 26z" fill="${f.belly}"/>${f.marks ? `<g fill="${f.dark}" opacity=".7"><circle cx="30" cy="26" r="3"/><circle cx="70" cy="26" r="3"/><circle cx="22" cy="38" r="2.500"/><circle cx="78" cy="38" r="2.500"/></g>` : ''}<circle cx="31" cy="51" r="13" fill="#fff"/><circle cx="69" cy="51" r="13" fill="#fff"/><circle cx="32" cy="52" r="10.500" fill="${f.iris}"/><circle cx="68" cy="52" r="10.500" fill="${f.iris}"/><circle cx="32" cy="52" r="7" fill="#1a0f14"/><circle cx="68" cy="52" r="7" fill="#1a0f14"/><circle cx="35.500" cy="48" r="3" fill="#fff"/><circle cx="71.500" cy="48" r="3" fill="#fff"/><path d="M45 63.500q5-3 10 0-1.500 5-5 5t-5-5z" fill="#c8646e"/><path d="M50 68.500v4M41 73q4.500 5 9 0 4.500 5 9 0" stroke="#5a2f2a" stroke-width="2.600" fill="none" stroke-linecap="round"/>`,
  );
}

const SLOT_ART: Record<'hat' | 'bag' | 'neck', string> = {
  hat: '<path d="M22 46c0-14 12-21 28-21s28 7 28 21l-4 12H26z" fill="#2c4ea0"/><path d="M24 56c17-6 35-6 52 0l2 9c-18-6-38-6-56 0z" fill="#1d3574"/><path d="M20 66c19-7 41-7 60 0-6 7-18 9-30 9s-24-2-30-9z" fill="#16285a"/>',
  bag: '<path d="M28 40C28 16 72 16 72 40" fill="none" stroke="#8a4b22" stroke-width="6"/><path d="M18 40h64l-4 40q-28 8-56 0z" fill="#2c4ea0"/><path d="M18 40h64l-3 22q-29 9-58 0z" fill="#1d3574"/><path d="M44 58h12v12H44z" fill="#ffc21a"/>',
  neck: '<path d="M18 34q32 22 64 0l-6 16q-14 9-26 34-12-25-26-34z" fill="#cf3440"/><path d="M18 34q32 22 64 0l-3 9q-29 19-58 0z" fill="#a81d2a"/>',
};

/** The picture of something to wear; null = nothing at all. */
export function wareArt(ware: Pick<PostItem, 'slot' | 'id'> | null): HTMLElement {
  const art = (html: string): HTMLElement => h('span', { class: 'art', html });
  if (!ware) return art(svg('<circle cx="50" cy="50" r="27" fill="none" stroke="#a9895c" stroke-width="7"/><path d="M31 69l38-38" stroke="#a9895c" stroke-width="7"/>'));
  const { slot, id } = ware;
  if (slot === 'trail') return art(trailArt(POST_TRAILS[id] as TrailLook));
  const instead = h('span', { html: slot === 'fur' ? squirrelFace(POST_FURS[id]) : svg(SLOT_ART[slot]) });
  return photo(`post-${slot}-${id}`, instead, 'art');
}
