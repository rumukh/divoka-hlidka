import { strandOf } from '../learn/curriculum';
import type { StrandId } from '../learn/types';
import { topBar } from './post-bits';
import { p } from './post-strings';
import { type Sky, type SkillView, skiesScreen } from './screens';
import { t } from './strings';

/** The sky above the old oak: everything that is practised in both worlds. There is so much of it that it takes three skies. */

const SKIES: readonly { id: string; name: 'skyNumbers' | 'skyShapes' | 'skyWords'; strands: readonly StrandId[] }[] = [
  { id: 'numbers', name: 'skyNumbers', strands: ['calc', 'number', 'written', 'unknown', 'compare', 'story'] },
  { id: 'shapes', name: 'skyShapes', strands: ['parts', 'pattern', 'units', 'geometry', 'data'] },
  { id: 'words', name: 'skyWords', strands: ['spell', 'words', 'grammar', 'read'] },
];

export const postSkies = (skills: readonly SkillView[]): Sky[] => SKIES.map(({ id, name, strands }) => ({ id, name: p(name), skills: skills.filter((skill) => strands.includes(strandOf(skill.id))) }));

export function postStarsScreen(skills: readonly SkillView[], back: () => void): HTMLElement {
  const root = skiesScreen(topBar(t('stars'), back), postSkies(skills), 'numbers', p('skyInfo'));
  root.classList.add('post', 'p-stars');
  return root;
}
