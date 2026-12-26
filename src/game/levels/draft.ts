import type { Mechanic, SkillId, Text } from '../../learn/types';
import type { ChallengeSpec, ChapterId, LevelDef, LevelId, Section, Spawn } from '../types';
import { action, bugs, gem, rings, slalom, task, trail } from './kit';

/** Stand-ins for flights that are not designed yet: the right tasks, and very plain action. */

type Slot = readonly [mechanic: Mechanic, skills: readonly SkillId[], more?: Partial<ChallengeSpec>];

const LOOK: Record<ChapterId, { zone: string; post: string; music: string; ambience: string }> = {
  cave: { zone: 'crystal', post: 'stalagmite', music: 'cave', ambience: 'amb_cave' },
  pond: { zone: 'open', post: 'trunk', music: 'pond', ambience: 'amb_pond' },
  town: { zone: 'roofs', post: 'chimney', music: 'town', ambience: 'amb_town' },
  storm: { zone: 'islets', post: 'chain', music: 'boss', ambience: 'amb_storm' },
};

export function draft(id: LevelId, chapter: ChapterId, name: Text, slots: readonly Slot[]): LevelDef {
  const look = LOOK[chapter];
  const sections: Section[] = [];
  slots.forEach(([mechanic, skills, more], i) => {
    const stones: Spawn[] = i === 1 || i === 3 || i === 5 ? [gem(200, 5, 2.5)] : [];
    sections.push(
      action(
        look.zone,
        600,
        { width: 10, height: 5.6, climb: i % 2 ? 3 : -3, turn: i % 2 ? 40 : -40 },
        rings([[60, 0, 0], [110, 3, 1]]),
        slalom(170, 5, 36, { look: look.post }),
        bugs('wave', 180, 9, 0, 0, 4),
        bugs('vee', 380, 7),
        trail([[360, 0, 0], [420, 4, 1], [480, -4, -1], [560, 0, 0]]),
        bugs('snake', 470, 9),
        stones,
      ),
      task(look.zone, { mechanic, skills, ...more }),
    );
  });
  sections.push(action(look.zone, 300, { width: 12, height: 6.5 }, rings([[60, 0, 0], [110, 3, 1], [160, 0, 0]])));
  return {
    id,
    chapter,
    name,
    motto: { cs: 'Tenhle let se teprve chystá.', en: 'This flight is still being prepared.' },
    music: look.music,
    ambience: look.ambience,
    par: 7000,
    swift: 999,
    skills: [...new Set(slots.flatMap(([, skills]) => skills))].slice(0, 6),
    sections,
  };
}
