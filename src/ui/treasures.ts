import { LETTERS } from '../game/library';
import type { ChapterId, LevelId } from '../game/types';
import { h, icon } from './dom';
import { t } from './strings';

/** What is hidden in each flight: three moonstones in the world, three golden letters in the library. */

/** The three signs of a flight; those that were found shine. A letter that is missing keeps its secret. */
export function treasures(level: LevelId | 'patrol', found: number): Element[] {
  const letters = LETTERS[level as LevelId];
  return [0, 1, 2].map((i) => {
    const sign = letters ? h('span', { class: 'gold-letter', lang: 'cs' }, letters[i] as string) : icon('moonstone');
    if (i < found) sign.classList.add('on');
    return sign;
  });
}

export const treasureName = (level: LevelId | 'patrol'): string => t(LETTERS[level as LevelId] ? 'letters' : 'moonstones');

/** The signs of a flight in a row, for screens. */
export const haul = (level: LevelId, found: number): HTMLElement => h('span', { class: 'moons', 'aria-label': `${treasureName(level)}: ${found}/3` }, ...treasures(level, found));

/** One of them for the head of a chapter. */
export const treasureSign = (chapter: ChapterId): Element => (chapter === 'library' ? h('span', { class: 'gold-letter on', 'aria-label': t('letters') }, 'A') : icon('moonstone'));
