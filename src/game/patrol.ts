import { Random } from '../core/rng';
import { knownIn, subjectOf, supports } from '../learn/curriculum';
import { type Mechanic, type SkillId, SKILLS, type SubjectId, type Text } from '../learn/types';
import { task } from './levels/kit';
import { mirroredSection } from './modes';
import type { ChallengeSpec, ChapterId, LevelDef, LevelId, Section, Spawn } from './types';

/**
 * The night patrol: every night another route, put together from parts of a flight the player already
 * knows, with tasks that are due for review. The same night always gives the same route.
 */

/** What is special tonight. */
export type OmenId = 'gold' | 'wind' | 'dark' | 'swift' | 'swarms' | 'armour';

export interface Omen {
  id: OmenId;
  name: Text;
  text: Text;
}

export const OMENS: readonly Omen[] = [
  { id: 'gold', name: { cs: 'Zlatá noc', en: 'Golden night' }, text: { cs: 'Dnes létají zlatí komáři. V každé části jeden.', en: 'Golden mosquitoes are out tonight. One in every part.' } },
  { id: 'wind', name: { cs: 'Větrná noc', en: 'Windy night' }, text: { cs: 'Vítr tě bude postrkovat ze strany na stranu.', en: 'The wind will push you from side to side.' } },
  { id: 'dark', name: { cs: 'Noc bez měsíce', en: 'Moonless night' }, text: { cs: 'Tma jako v pytli. Svítit budeš echem.', en: 'As dark as a sack. Your echo is your light.' } },
  { id: 'swift', name: { cs: 'Rychlá noc', en: 'Fast night' }, text: { cs: 'Dnes má všechno naspěch.', en: 'Everything is in a hurry tonight.' } },
  { id: 'swarms', name: { cs: 'Noc rojů', en: 'Night of swarms' }, text: { cs: 'Komárů je dvakrát tolik. Dobrou chuť!', en: 'Twice as many mosquitoes. Enjoy your meal!' } },
  { id: 'armour', name: { cs: 'Noc v brnění', en: 'Night in armour' }, text: { cs: 'Komáři si vzali helmy. Připrav si výpad!', en: 'The mosquitoes are wearing helmets. Get your dash ready!' } },
];

export interface Patrol {
  level: LevelDef;
  omen: Omen;
  chapter: ChapterId;
  pace: number;
  dark: boolean;
}

/** Tasks of one night, in this order: one after each part of the way. */
const TASKS: readonly Mechanic[] = ['pick', 'lock', 'tunnel', 'hunt', 'gates', 'lock'];
const PARTS = 6;

/** Everything of a subject that can be asked like this, except the pages: they have a place of their own. */
const about = (subject: SubjectId, mechanic: Mechanic): SkillId[] => SKILLS.filter((id) => subjectOf(id) === subject && knownIn(id, 1) && !id.startsWith('read.') && (supports(id, mechanic, 1) || supports(id, mechanic, 2)));
const sums = (mechanic: Mechanic): ChallengeSpec => ({ mechanic, skills: about('maths', mechanic), review: true });
const words = (mechanic: Mechanic, met: readonly SkillId[]): ChallengeSpec => ({ mechanic, or: (['pick', 'tunnel'] as const).filter((other) => other !== mechanic), skills: about('czech', mechanic).filter((id) => met.includes(id)), review: true });

/**
 * What is asked in a night. With Czech, half of the tasks are Czech; number locks stay with maths, and the
 * subjects swap the other four places from night to night. Every other night two of the Czech tasks are about
 * a page of the Kniha nocí, which has to be read once for both of them.
 */
function tasksOf(night: number, met: readonly SkillId[]): ChallengeSpec[][] {
  if (met.length === 0) return TASKS.map((mechanic) => [sums(mechanic)]);
  if (night % 2 === 0) {
    const page: ChallengeSpec[] = [
      { mechanic: 'tunnel', skills: ['read.facts'], or: ['pick'], review: true },
      { mechanic: 'pick', skills: [night % 4 === 0 ? 'read.whole' : 'read.facts'], or: ['tunnel'], review: true },
    ];
    // The page takes one of the six places, so that the other five have one task each.
    return [[words(night % 4 === 0 ? 'hunt' : 'gates', met)], [sums('lock')], page, [sums(night % 4 === 0 ? 'gates' : 'hunt')], [], [sums('lock')]];
  }
  const turn = ((night - 1) / 2) % 4;
  let word = 0;
  // Of the four places without a lock one is for maths, every night another one.
  return TASKS.map((mechanic) => [mechanic === 'lock' || word++ === turn ? sums(mechanic) : words(mechanic, met)]);
}
/** Steps through the flights: a prime greater than their number, so that none is left out. */
const STRIDE = 23;

/** Parts that can stand alone: no fights, races or first lessons. Nor a spiral, which without its climb would lead back into itself. */
const portable = (s: Section): boolean => !s.challenges?.length && !s.foe && !s.race && !s.chase && !s.tip && !s.cues?.length && s.length >= 380 && (s.spawn?.length ?? 0) > 12 && Math.abs(s.turn ?? 0) <= 100;

/** Leaves only the action: the story and the treasures belong to the flights themselves. */
function plain(s: Section): Section {
  const { say: _say, lines: _lines, cues: _cues, rise: _rise, ...rest } = s;
  return { ...rest, spawn: (s.spawn ?? []).filter((x) => x.kind !== 'gem' && x.kind !== 'door' && !(x.kind === 'bugs' && x.gold)) };
}

/** `met`: Czech topics from the library so far. As soon as there are any, half of the tasks are Czech. */
export function patrolOf(night: number, chapters: readonly ChapterId[], levels: Readonly<Record<string, LevelDef>>, met: readonly SkillId[] = []): Patrol {
  const rng = new Random(`night ${night}`);
  const omen = OMENS[night % OMENS.length] as Omen;
  // Another flight every night, and all of them before one comes again.
  const known = Object.values(levels).filter((l) => chapters.includes(l.chapter) && l.sections.filter(portable).length >= 3);
  const home = known[(night * STRIDE) % known.length] as LevelDef;
  const { chapter } = home;
  const pool = rng.shuffle(home.sections.filter(portable));
  const sections: Section[] = [];
  // Turns take turns, so that the way never closes to a circle.
  let side = rng.next() < 0.5 ? 1 : -1;
  const tasks = tasksOf(night, met);
  for (let i = 0; i < PARTS; i++) {
    let part = plain(pool[i % pool.length] as Section);
    if (Math.sign(part.turn ?? side) !== side) part = mirroredSection(part);
    side = -side;
    sections.push(marked({ ...part, climb: i % 2 ? 2 : -2 }, omen.id, rng));
    const asked = tasks[i] as ChallengeSpec[];
    if (asked.length > 0) sections.push(task(part.zone, asked));
  }
  const last = plain(pool[PARTS % pool.length] as Section);
  sections.push({ zone: last.zone, length: 260, width: 12, height: 6.5, climb: 2, spawn: [{ kind: 'dust', pattern: 'helix', at: 40, count: 30, gap: 3, amp: 4.6 }, { kind: 'ring', at: 60 }, { kind: 'ring', at: 140 }] });
  return {
    level: {
      id: 'patrol',
      chapter,
      scenery: home.id as LevelId,
      name: { cs: 'Noční hlídka', en: 'Night patrol' },
      motto: omen.text,
      music: 'patrol',
      ambience: home.ambience,
      sections,
      skills: [],
      par: 9000,
      swift: 0,
    },
    omen,
    chapter,
    pace: omen.id === 'swift' ? 1.12 : 1,
    dark: omen.id === 'dark',
  };
}

/** Puts the mark of the night on a part of the way. */
function marked(section: Section, omen: OmenId, rng: Random): Section {
  const spawn = section.spawn ?? [];
  switch (omen) {
    case 'gold':
      return { ...section, spawn: [...spawn, { kind: 'bugs', pattern: 'line', at: 60, count: 1, gold: true }] };
    case 'wind':
      return { ...section, wind: { x: rng.next() < 0.5 ? 5 : -5, gust: 0.9, period: 5 } };
    case 'swarms':
      return { ...section, spawn: [...spawn, ...spawn.flatMap((s): Spawn[] => (s.kind === 'bugs' ? [{ ...s, at: Math.min(section.length - 20, s.at + 14), x: -(s.x ?? 0), y: (s.y ?? 0) + 1.4 }] : []))] };
    case 'armour':
      return { ...section, spawn: spawn.map((s, i): Spawn => (s.kind === 'bugs' && i % 2 ? { ...s, armored: true } : s)) };
    default:
      return section;
  }
}
