import type { FurLook } from '../game/looks';
import type { Text } from '../learn/types';
import { POST_FURS, type PostLook } from '../round/looks';
import { face, NAMES } from './cast';
import { h, photo } from './dom';
import { tr } from './strings';

/** Who is who in world 2: names and portraits of everybody who speaks or waits for a letter. Old friends keep those of world 1. */

export const POST_NAMES: Partial<Record<string, Text>> = {
  ...NAMES,
  razitko: { cs: 'Poštmistr Razítko', en: 'Postmaster Razítko' },
  krikla: { cs: 'Sojka Křikla', en: 'Křikla the jay' },
  nimrod: { cs: 'Nimrod', en: 'Nimrod' },
  pytlik: { cs: 'Pytlík', en: 'Pytlík' },
  burt: { cs: 'Buřt', en: 'Buřt' },
  kuna: { cs: 'Kuna', en: 'The marten' },
  sova: { cs: 'Sova', en: 'The owl' },
  zrzka: { cs: 'Zrzka', en: 'Zrzka' },

  jezek: { cs: 'Ježek Bodlík', en: 'Bodlík the hedgehog' },
  snek: { cs: 'Šnek Expres', en: 'Expres the snail' },
  mysky: { cs: 'Myšky ze školy', en: 'The school mice' },
  bobr: { cs: 'Bobr Hráz', en: 'Hráz the beaver' },
  rosnicka: { cs: 'Rosnička', en: 'Rosnička the tree frog' },
  vydra: { cs: 'Vydra', en: 'The otter' },
  strakapoud: { cs: 'Doktor Strakapoud', en: 'Doctor Strakapoud' },
  vyr: { cs: 'Profesor Výr', en: 'Professor Výr' },

  pekarka: { cs: 'Pekařka', en: 'The baker' },
  kvetinarka: { cs: 'Květinářka', en: 'The florist' },
  kapelnik: { cs: 'Kapelník', en: 'The bandmaster' },
  cap: { cs: 'Čáp z komína', en: 'The stork' },
  kominice: { cs: 'Kominice', en: 'The chimney sweep' },
  hvezdar: { cs: 'Hvězdář', en: 'The astronomer' },
  vypravci: { cs: 'Výpravčí', en: 'The station master' },

  zajic: { cs: 'Horský zajíc', en: 'The mountain hare' },
  hajny: { cs: 'Hajný', en: 'The gamekeeper' },
  kamzik: { cs: 'Kamzík', en: 'The chamois' },
  svist: { cs: 'Svišť', en: 'The marmot' },
  bernardyn: { cs: 'Bernardýn', en: 'The St Bernard' },
  rys: { cs: 'Rys', en: 'The lynx' },
  stracena: { cs: 'Kráva Stračena', en: 'Stračena the cow' },
  babicka: { cs: 'Babička ze Sibiře', en: 'Grandmother in Siberia' },
};

/** Those of whom she has to beware. */
export const POST_VILLAINS: ReadonlySet<string> = new Set(['nimrod', 'kuna']);

export const postName = (who: string): string => tr(POST_NAMES[who] ?? { cs: '', en: '' });

/** The portrait of somebody who speaks. As long as it is not there, a paw stands in its place. */
export const postFace = (who: string): HTMLElement => (who in NAMES ? face(who) : photo(`face-${who}`, 'paw', 'face'));

/** Tufts on the ears: only the red squirrel has them. */
const TUFTS = (f: FurLook): string => `<path d="M18 20C16 8 14 4 9 0c12 1 20 7 23 17zM82 20C84 8 86 4 91 0 79 1 71 7 68 17z" fill="${f.dark}"/>`;
const CAP = '<path d="M19 40C20 18 34 9 50 9s30 9 31 31c-19-7-43-7-62 0z" fill="#1f3a7a"/><path d="M17 41c20-8 46-8 66 0l-1 7c-20-7-44-7-64 0z" fill="#ffc21a"/><path d="M27 47c14-5 32-5 46 0-6 7-14 9-23 9s-17-2-23-9z" fill="#14275a"/><circle cx="50" cy="26" r="7.500" fill="#ffc21a"/><path d="M50 21l1.700 3.400 3.700.5-2.700 2.600.7 3.700L50 29.400l-3.400 1.800.7-3.700-2.700-2.600 3.700-.5z" fill="#1f3a7a"/>';

/** A small drawn head in the colours that she wears now, for lines of progress. */
export function postHead({ fur, hat }: PostLook): HTMLElement {
  const f = POST_FURS[fur] ?? (POST_FURS.silver as FurLook);
  const eye = (x: number): string => `<circle cx="${x}" cy="61" r="12.500" fill="${f.dark}"/><circle cx="${x}" cy="61" r="10" fill="#160f14"/><circle cx="${x + 3}" cy="56.500" r="3.600" fill="#fff"/>`;
  const ear = (side: 1 | -1): string => `<ellipse cx="${50 + side * 31}" cy="29" rx="13" ry="16" transform="rotate(${side * 24} ${50 + side * 31} 29)" fill="${f.ear}" stroke="${f.base}" stroke-width="6"/>`;
  return h('span', {
    class: 'head-of',
    html: `<svg viewBox="0 0 100 100" aria-hidden="true">${fur === 'zrzka' ? TUFTS(f) : ''}${ear(-1)}${ear(1)}<path d="M50 20c26 0 43 17 43 40 0 21-18 34-43 34S7 81 7 60c0-23 17-40 43-40z" fill="${f.base}" stroke="#fff8e6" stroke-width="3"/><path d="M50 94C30 94 15 86 10 72c6-7 14-8 22-3 7 4 12 5 18 5s11-1 18-5c8-5 16-4 22 3-5 14-20 22-40 22z" fill="${f.belly}"/>${eye(30)}${eye(70)}<path d="M44 74q6-4 12 0-1 6-6 7-5-1-6-7z" fill="#e0687a"/><path d="M50 81v3" stroke="#5a2a2a" stroke-width="2.500" stroke-linecap="round"/>${hat === 'post' ? CAP : ''}</svg>`,
  });
}
