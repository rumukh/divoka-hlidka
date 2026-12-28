import { PAGE_READ } from '../learn/learner';
import { PAGES } from '../learn/pages';
import type { SkillId } from '../learn/types';
import type { Pilot } from '../save/save';
import type { LevelId } from './types';

/** What there is to collect in the Night Library, besides everything that can be won in any flight. */

/** Three golden letters are hidden in each flight. All of them together write the name of the patrol. */
export const LETTERS: Partial<Record<LevelId, readonly string[]>> = {
  books: ['D', 'I', 'V'],
  ink: ['O', 'K', 'Á'],
  paper: ['H', 'L', 'Í'],
  blot: ['D', 'K', 'A'],
};
export const ALL_LETTERS = Object.values(LETTERS).reduce((n, list) => n + list.length, 0);

/** Does this line of the story make sense? Where the parents have switched reading off, no page comes that it could speak of. */
export function heard(line: string, disabled: readonly SkillId[]): boolean {
  if (line.endsWith('.page')) return !disabled.includes('read.facts');
  if (line.endsWith('.whole')) return !disabled.includes('read.facts') && !disabled.includes('read.whole');
  return true;
}

/** Letters found so far. */
export const letters = (pilot: Pilot): number => Object.keys(LETTERS).reduce((n, id) => n + (pilot.levels[id as LevelId]?.gems ?? 0), 0);

/** Pages of the Kniha nocí that have been read, by their ids. */
export const readPages = (pilot: Pilot): string[] => PAGES.map(({ id }) => id).filter((id) => (pilot.learn?.pages?.[id]?.asked.length ?? 0) >= PAGE_READ);
