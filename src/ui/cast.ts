import { batOf } from '../game/crew';
import { FURS } from '../game/looks';
import type { HeroId } from '../game/types';
import type { Text } from '../learn/types';
import { lookOf, type Pilot } from '../save/save';
import { h, photo } from './dom';
import { furFace } from './drawings';

/** Who is who: names and portraits of everybody who speaks, flies or fights. */

export const NAMES: Partial<Record<string, Text>> = {
  echo: { cs: 'Babička Echo', en: 'Grandma Echo' },
  jiskra: { cs: 'Jiskra', en: 'Jiskra' },
  komarula: { cs: 'Hraběnka Komárula', en: 'Countess Komárula' },
  kapitan: { cs: 'Kapitán', en: 'Captain' },
  bodec: { cs: 'Kapitán Bodec', en: 'Captain Bodec' },
  splouch: { cs: 'Kapitán Šplouch', en: 'Captain Šplouch' },
  kudla: { cs: 'Kapitán Kudla', en: 'Captain Kudla' },
  kanka: { cs: 'Kapitán Kaňka', en: 'Captain Kaňka' },
  rezek: { cs: 'Rezek', en: 'Rezek' },
};

/** Those on the side of the mosquitoes. */
export const VILLAINS: ReadonlySet<string> = new Set(['komarula', 'kapitan', 'bodec', 'splouch', 'kudla', 'kanka']);

/** The portrait of somebody who speaks. */
export const face = (who: string): HTMLElement => photo(`face-${who}`, VILLAINS.has(who) ? 'helmet' : 'bat', 'face');

/** The player's own bat is called like the player. */
export const batName = (pilot: Pilot, bat: HeroId): string => batOf(bat).name ?? pilot.name;

/** The portrait of a bat of the patrol. */
export const portrait = (bat: HeroId): HTMLElement => photo(`bat-${bat}`, h('span', { html: furFace(FURS[bat] ?? FURS.chestnut) }), 'portrait');

/**
 * The shape of a bat that is not here yet. It is drawn: the portraits have a background, so nothing can be
 * cut out of them, and who it is shall stay a surprise.
 */
export const shadow = (bat: HeroId): HTMLElement => h('span', { class: 'photo portrait shadow' }, h('span', { html: furFace(FURS[bat] ?? FURS.chestnut) }));

/** A small drawn head in the colours that the bat wears now. */
export const head = (pilot: Pilot, bat: HeroId): HTMLElement => h('span', { class: 'head-of', html: furFace(FURS[lookOf(pilot, bat).fur] ?? FURS[bat]) });
