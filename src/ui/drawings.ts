import type { BadgeId } from '../game/badges';
import { FURS, type FurLook, type LookItem, type TrailLook, TRAILS, type WingLook, WINGS } from '../game/looks';
import type { ModeId } from '../game/modes';
import { h, icon, iconBody } from './dom';
import { number, t } from './strings';

/** Everything that is drawn and not photographed: medals, badges, faces of bats, things to wear. */

const svg = (body: string, box = 100): string => `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true">${body}</svg>`;

/** An amount of stardust. */
export const dust = (value: number, sign = ''): HTMLElement => h('span', { class: 'cost' }, icon('star'), `${sign}${number(value)}`);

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

// ---------------------------------------------------------------------------------- badges

/** A hexagon with soft corners, standing on its tip. */
function comb(radius: number, soft: number): string {
  const corner = (i: number): [number, number] => {
    const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
    return [24 + Math.cos(a) * radius, 24 + Math.sin(a) * radius];
  };
  const between = (a: [number, number], b: [number, number]): string => {
    const k = soft / Math.hypot(b[0] - a[0], b[1] - a[1]);
    return `${(a[0] + (b[0] - a[0]) * k).toFixed(2)} ${(a[1] + (b[1] - a[1]) * k).toFixed(2)}`;
  };
  return `${Array.from({ length: 6 }, (_, i) => {
    const at = corner(i);
    return `${i ? 'L' : 'M'}${between(at, corner(i + 5))}Q${at.map((v) => v.toFixed(2)).join(' ')} ${between(at, corner(i + 1))}`;
  }).join('')}Z`;
}
const EDGE = comb(23, 7);
const FACE = comb(18.500, 5.500);

const BADGE_SIGNS: Record<BadgeId, string> = { sums: 'sums', clean: 'feather', hunter: 'bug', scout: 'compass', swift: 'watch' };

/** A badge as a little enamel pin; those that are missing are only an outline. The style sheet has the colours. */
export const pin = (id: BadgeId, on: boolean, kind = '', sign = BADGE_SIGNS[id]): HTMLElement =>
  h('span', {
    class: `pin ${id}${on ? ' on' : ''} ${kind}`,
    html: svg(`<path class="edge" d="${EDGE}"/><path class="face" d="${FACE}"/><path class="shine" d="M9.500 21.500Q9.500 15.500 13 13.500L22 8.500Q24 7.500 26 8.500L30 10.700Q20 13 9.500 24z"/><g transform="translate(11.400 11.400) scale(1.050)">${iconBody(sign)}</g>`, 48),
  });

const MODE_SIGNS: Record<ModeId, string> = { normal: 'wing', wild: 'wild', dark: 'dark', mirror: 'mirror' };
export const modeIcon = (mode: ModeId): SVGSVGElement => icon(MODE_SIGNS[mode]);

// ------------------------------------------------------------------------------------ bats

const MARKS: Record<NonNullable<FurLook['marks']>, (color: string) => string> = {
  stripes: (c) => `<path d="M50 25v13M41 27l2 10M59 27l-2 10M17 58l11 2M18 68l10-1M83 58l-11 2M82 68l-10-1" stroke="${c}" stroke-width="4.500" stroke-linecap="round"/>`,
  spots: (c) => `<g fill="${c}"><circle cx="42" cy="33" r="3.500"/><circle cx="55" cy="30" r="3"/><circle cx="50" cy="40" r="2.500"/><circle cx="22" cy="58" r="3"/><circle cx="26" cy="68" r="2.500"/><circle cx="78" cy="58" r="3"/><circle cx="74" cy="68" r="2.500"/></g>`,
};

/** The head of a bat in the colours of a fur. */
export function furFace(fur: FurLook | undefined): string {
  const f = fur ?? (FURS.chestnut as FurLook);
  return svg(
    `<path d="M28 40C20 14 26 6 32 6c8 4 13 16 14 28zM72 40c8-26 2-34-4-34-8 4-13 16-14 28z" fill="${f.ear}" stroke="${f.base}" stroke-width="5"/><circle cx="50" cy="58" r="34" fill="${f.base}"/>${f.marks ? MARKS[f.marks](f.dark) : ''}<path d="M50 92a34 34 0 0 1-30-18c8-9 18-12 30-12s22 3 30 12a34 34 0 0 1-30 18z" fill="${f.belly}"/>${f.sheen ? `<path d="M23 44a34 34 0 0 1 22-19" stroke="${f.sheen}" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.750"/>` : ''}<circle cx="37" cy="56" r="9" fill="#fff"/><circle cx="63" cy="56" r="9" fill="#fff"/><circle cx="37" cy="57" r="6.500" fill="${f.iris}"/><circle cx="63" cy="57" r="6.500" fill="${f.iris}"/><circle cx="37" cy="57" r="3.500" fill="#120a20"/><circle cx="63" cy="57" r="3.500" fill="#120a20"/><path d="M45 72q5 5 10 0" stroke="#3a1524" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  );
}

// -------------------------------------------------------------------------------- wardrobe

const GEAR_ART: Record<string, string> = {
  bow: '<path d="M50 50C30 20 12 25 12 50s18 30 38 0zM50 50C70 20 88 25 88 50s-18 30-38 0z" fill="#ff5f97"/><circle cx="50" cy="50" r="10" fill="#c92a6a"/>',
  goggles: '<path d="M8 48h84" stroke="#6b3a24" stroke-width="10"/><circle cx="31" cy="50" r="20" fill="#7be7ff" stroke="#d9a441" stroke-width="7"/><circle cx="69" cy="50" r="20" fill="#7be7ff" stroke="#d9a441" stroke-width="7"/>',
  wreath: '<ellipse cx="50" cy="54" rx="36" ry="17" fill="none" stroke="#5fae5b" stroke-width="7"/><g fill="#ff8fbd"><circle cx="20" cy="62" r="9"/><circle cx="50" cy="71" r="9"/><circle cx="80" cy="62" r="9"/></g><g fill="#fff3b0"><circle cx="35" cy="68" r="8"/><circle cx="66" cy="68" r="8"/><circle cx="50" cy="37" r="7"/></g>',
  cap: '<path d="M18 60a32 30 0 0 1 64 0z" fill="#ff5a4f"/><path d="M50 30a32 30 0 0 1 14 30H36a32 30 0 0 1 14-30z" fill="#fff0dc"/><path d="M14 58h50c18 0 28 6 30 14-24-6-54-6-80-2z" fill="#d93c36"/>',
  headphones: '<path d="M20 62V52a30 30 0 0 1 60 0v10" fill="none" stroke="#8089d6" stroke-width="9"/><rect x="10" y="54" width="18" height="30" rx="8" fill="#17c3b2"/><rect x="72" y="54" width="18" height="30" rx="8" fill="#17c3b2"/>',
  propeller: '<path d="M18 66a32 31 0 0 1 64 0z" fill="#4f8dff"/><path d="M50 35a32 31 0 0 1 13 31H37a32 31 0 0 1 13-31z" fill="#ffd34a"/><path d="M12 65h76v8q-38 8-76 0z" fill="#2f5fc4"/><path d="M50 36V24" stroke="#c98a1c" stroke-width="5"/><path d="M50 22C34 8 16 12 14 20c10 7 26 7 36 2zM50 22c16 10 34 8 36 0-10-8-26-8-36 0z" fill="#ff5a4f"/><circle cx="50" cy="22" r="5" fill="#ffe27a"/>',
  mushroom: '<path d="M38 58h24l4 24q-16 7-32 0z" fill="#fff0dc"/><path d="M8 58C10 30 30 16 50 16s40 14 42 42q-42 12-84 0z" fill="#e8413c"/><g fill="#fff"><circle cx="33" cy="38" r="7"/><circle cx="56" cy="30" r="8"/><circle cx="74" cy="47" r="6"/><circle cx="50" cy="51" r="5"/><circle cx="21" cy="53" r="4"/></g>',
  miner: '<path d="M16 62a34 34 0 0 1 68 0z" fill="#ffc23d"/><path d="M44 28h12v34H44z" fill="#e39a1c"/><path d="M8 61h84v9q-42 9-84 0z" fill="#d9891a"/><circle cx="50" cy="47" r="12" fill="#fffbe0" stroke="#8a93b8" stroke-width="5"/><path d="M36 24l5 9M64 24l-5 9M50 19v10" stroke="#fff3b0" stroke-width="4" stroke-linecap="round"/>',
  witch: '<path d="M50 14c14 2 20 8 18 14l-4-4 8 42H28z" fill="#7a5bd0"/><ellipse cx="50" cy="68" rx="42" ry="11" fill="#4b3790"/><path d="M29 60h42l1.500 8h-45z" fill="#ff9e3d"/><path d="M50 56l2.500 5 5.500.8-4 3.900 1 5.500-5-2.600-5 2.600 1-5.500-4-3.900 5.500-.8z" fill="#ffe27a"/>',
  sailor: '<path d="M20 44C20 22 80 22 80 44v8H20z" fill="#fff"/><path d="M12 50q38 10 76 0v16q-38 10-76 0z" fill="#2f5fc4"/><path d="M12 56q38 10 76 0" stroke="#fff" stroke-width="3" fill="none"/><circle cx="50" cy="62" r="7" fill="#ffc64d"/><path d="M80 66l12 20-10-4-4 8-6-22z" fill="#1f438f"/>',
  knight: '<path d="M20 80V48a30 32 0 0 1 60 0v32q-30 10-60 0z" fill="#aab6d8"/><path d="M50 16v66" stroke="#7d8ab4" stroke-width="5"/><path d="M26 50h48v11H26z" fill="#1a1f4a"/><path d="M34 70h8M34 77h8M58 70h8M58 77h8" stroke="#5a6690" stroke-width="4" stroke-linecap="round"/><path d="M50 18C48 2 74 0 86 12 74 10 66 16 62 26z" fill="#ff4f6d"/>',
  crown: '<path d="M16 74V34l17 17 17-27 17 27 17-17v40z" fill="#ffc64d" stroke="#c98a1c" stroke-width="3" stroke-linejoin="round"/><circle cx="50" cy="62" r="6" fill="#ff4f7d"/><circle cx="30" cy="63" r="4.500" fill="#4fd0ff"/><circle cx="70" cy="63" r="4.500" fill="#8dff7a"/>',
  scarf: '<ellipse cx="50" cy="38" rx="34" ry="15" fill="none" stroke="#f2503b" stroke-width="15"/><ellipse cx="50" cy="38" rx="34" ry="15" fill="none" stroke="#ffd54f" stroke-width="15" stroke-dasharray="13 13"/><path d="M58 48l10 38 14-4-8-36z" fill="#f2503b"/><path d="M62 62l14-4 2 8-14 4z" fill="#ffd54f"/>',
  bowtie: '<path d="M50 50L16 32v36zM50 50l34-18v36z" fill="#1fb6a8" stroke="#178f84" stroke-width="4" stroke-linejoin="round"/><rect x="42" y="41" width="16" height="18" rx="6" fill="#178f84"/>',
  bell: '<path d="M16 28q34 26 68 0" fill="none" stroke="#e0507a" stroke-width="9" stroke-linecap="round"/><circle cx="50" cy="62" r="23" fill="#ffc64d" stroke="#c98a1c" stroke-width="4"/><path d="M28 62h44" stroke="#c98a1c" stroke-width="4"/><circle cx="50" cy="72" r="5" fill="#7a4a08"/><path d="M50 74v10" stroke="#7a4a08" stroke-width="4"/><path d="M38 50q4-7 11-7" stroke="#fff6c8" stroke-width="4" stroke-linecap="round" fill="none"/>',
  star: '<path d="M22 14l28 34 28-34" fill="none" stroke="#d9e3ff" stroke-width="5" stroke-linejoin="round"/><path d="M50 40l8.500 17.500 19 2.700-13.800 13.400 3.300 19L50 83.600l-17 9 3.300-19L22.500 60.200l19-2.700z" fill="#ffe27a" stroke="#e8a32a" stroke-width="4" stroke-linejoin="round"/>',
  medal: '<path d="M26 14l24 40 24-40" fill="none" stroke="#a86a45" stroke-width="7"/><circle cx="50" cy="64" r="22" fill="#e8b84a" stroke="#c98a1c" stroke-width="4"/><path d="M56 51a14 14 0 1 0 6 24 13 13 0 0 1-6-24z" fill="#e6f0ff"/>',
};

const WING_DECO: Record<string, string> = {
  stars: '<path d="M62 40l3 6 6 1-4.500 4.500 1 6.500-5.500-3-5.500 3 1-6.500L53 47l6-1zM38 56l2 4 4 .5-3 3 .5 4.500-3.500-2-3.500 2 .5-4.500-3-3 4-.5z"/>',
  hearts: '<path d="M60 58c-11-8-8-15-3.500-14 2 .5 3.500 2 3.500 4 0-2 1.500-3.500 3.500-4C68 43 71 50 60 58zM36 68c-8-6-6-11-2.500-10 1.500.3 2.500 1.500 2.500 3 0-1.500 1-2.700 2.500-3 3.500-1 5.500 4-2.500 10z"/>',
  butterfly: '<circle cx="66" cy="46" r="10"/><circle cx="44" cy="58" r="7"/>',
  dragon: '<path d="M44 40q5 6 10 0 5 6 10 0 5 6 10 0M38 51q5 6 10 0 5 6 10 0 5 6 10 0M32 62q5 6 10 0" fill="none" stroke="currentColor" stroke-width="3"/>',
  frost: '<path d="M62 32v20M53.500 37l17 10M70.500 37l-17 10M38 52v14M32 55.500l12 7M44 55.500l-12 7" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
};

const TRAIL_SHAPES: readonly string[] = [
  '<circle r="9"/>',
  '<path d="M0-12l3.500 7.500 8 1-6 5.700 1.600 8.300L0 6.300-7.100 10.500l1.600-8.300-6-5.700 8-1z"/>',
  '<path d="M0 11C-16-1-11-12-5-10.500-2-10 0-7.500 0-5.500 0-7.500 2-10 5-10.500 11-12 16-1 0 11z"/>',
  '<circle r="9" fill-opacity="0.350" stroke-width="2.500" stroke="#dff8ff"/>',
  '<path d="M0-12V12M-10.400-6L10.400 6M10.400-6L-10.400 6" stroke-width="3.500" stroke="#e8f4ff" stroke-linecap="round"/>',
  '<path d="M-3 6V-11L8-13V3" fill="none" stroke-width="3" stroke="currentColor"/><circle cx="-7" cy="7" r="4.500"/><circle cx="4.500" cy="4" r="4.500"/>',
  '<path d="M-10 10L10-10M-11 2L3-12M-2 12L12-2" stroke="currentColor" stroke-width="3.500" stroke-linecap="round"/>',
];

function wingArt(id: string, w: WingLook): string {
  const stops =
    id === 'rainbow'
      ? ['#ff5a5a', '#ffd34a', '#5aff8a', '#5ac8ff', '#c05aff'].map((c, i) => `<stop offset="${i / 4}" stop-color="${c}"/>`).join('')
      : `<stop offset="0" stop-color="${w.root}"/><stop offset="1" stop-color="${w.tip}"/>`;
  return `<defs><linearGradient id="w-${id}" x1="0" y1="0.600" x2="1" y2="0.200">${stops}</linearGradient></defs><path d="M10 52C24 30 46 18 92 20c-5 12-6 24-3 40-9-4-17-3-24 6-6-6-13-6-20 4-6-7-14-9-26-6z" fill="url(#w-${id})" stroke="#160c33" stroke-width="3" stroke-linejoin="round"/><path d="M34 32L65 66M36 31L88 60M34 32L45 70" stroke="#160c33" stroke-width="2" opacity="0.600"/><g fill="${w.glow}" color="${w.glow}">${WING_DECO[id] ?? ''}</g>`;
}

function trailArt({ colors: [a, b, c], shape }: TrailLook): string {
  const one = TRAIL_SHAPES[shape] ?? TRAIL_SHAPES[0];
  return `<g transform="translate(26 70) scale(1.500)" fill="${a}" color="${a}">${one}</g><g transform="translate(54 46) scale(1.200)" fill="${b}" color="${b}">${one}</g><g transform="translate(77 26) scale(0.900)" fill="${c}" color="${c}">${one}</g>`;
}

/** The picture of something to wear; null = nothing at all. */
export function itemArt(item: Pick<LookItem, 'slot' | 'id'> | null): string {
  if (!item) return svg('<circle cx="50" cy="50" r="27" fill="none" stroke="#8f9bea" stroke-width="7"/><path d="M31 69l38-38" stroke="#8f9bea" stroke-width="7"/>');
  const { slot, id } = item;
  if (slot === 'fur') return furFace(FURS[id]);
  if (slot === 'wings') return svg(wingArt(id, WINGS[id] as WingLook));
  if (slot === 'trail') return svg(trailArt(TRAILS[id] as TrailLook));
  return svg(GEAR_ART[id] ?? `<g transform="translate(26 26) scale(2)" fill="#ffc64d" color="#ffc64d">${iconBody('star')}</g>`);
}
