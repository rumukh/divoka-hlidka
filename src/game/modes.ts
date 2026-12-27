import type { Text } from '../learn/types';
import type { HeroId, LevelDef, Motion, Section, Spawn } from './types';

/** Ways to fly a finished flight again. Each one is a challenge of its own and leaves a mark on the map. */
export type ModeId = 'normal' | 'wild' | 'dark' | 'mirror';
export type TrialId = Exclude<ModeId, 'normal'>;

export const MODES: readonly { id: TrialId; name: Text; text: Text; dust: number }[] = [
  { id: 'wild', name: { cs: 'Divoký let', en: 'Wild flight' }, text: { cs: 'Všechno je rychlejší. I komáři. I ty.', en: 'Everything is faster. So are the mosquitoes. So are you.' }, dust: 80 },
  { id: 'dark', name: { cs: 'Potmě', en: 'In the dark' }, text: { cs: 'Měsíc se schoval. Cestu ti ukáže jen echo.', en: 'The moon is hiding. Only your echo shows you the way.' }, dust: 80 },
  { id: 'mirror', name: { cs: 'Zrcadlo', en: 'Mirror' }, text: { cs: 'Co bylo vlevo, je vpravo. Myslíš, že cestu znáš?', en: 'What was on the left is on the right. You think you know the way?' }, dust: 80 },
];

/** How much faster a wild flight is, and how much slower a calm one. */
export const WILD = 1.17;
export const CALM = 0.87;

export interface Setup {
  level: LevelDef;
  pace: number;
  dark: boolean;
}

/** `bat`: who flies. */
export function setUp(level: LevelDef, mode: ModeId, calm = false, bat: HeroId = 'usak'): Setup {
  const own = withoutTwins(level, bat);
  return {
    level: mode === 'mirror' ? mirrored(own) : own,
    pace: mode === 'wild' ? WILD : calm ? CALM : 1,
    dark: mode === 'dark',
  };
}

/** Nobody races against himself: then the player's own bat takes his place. */
function withoutTwins(level: LevelDef, bat: HeroId): LevelDef {
  if (!level.sections.some((s) => s.race?.who === bat)) return level;
  return { ...level, sections: level.sections.map((s) => (s.race?.who === bat ? { ...s, race: { ...s.race, who: 'usak' } } : s)) };
}

/** The same flight with left and right exchanged. */
export function mirrored(level: LevelDef): LevelDef {
  return {
    ...level,
    sections: level.sections.map(mirroredSection),
    ...(level.secrets ? { secrets: level.secrets.map((secret) => ({ ...secret, sections: secret.sections.map(mirroredSection) })) } : {}),
  };
}

export function mirroredSection(section: Section): Section {
  return {
    ...section,
    ...(section.turn ? { turn: -section.turn } : {}),
    ...(section.wind?.x ? { wind: { ...section.wind, x: -section.wind.x } } : {}),
    ...(section.spawn ? { spawn: section.spawn.map(mirroredSpawn) } : {}),
  };
}

const turnMotion = (move: Motion): Motion => (move.x ? { ...move, x: -move.x } : move);
const OTHER = { left: 'right', right: 'left', floor: 'floor', roof: 'roof' } as const;

export function mirroredSpawn(spawn: Spawn): Spawn {
  const out = { ...spawn } as Spawn & { x?: number; move?: Motion };
  if (out.x) out.x = -out.x;
  if (out.move) out.move = turnMotion(out.move);
  switch (out.kind) {
    case 'dust':
      if (out.to) out.to = [-out.to[0], out.to[1]];
      if (out.pattern === 'wave') out.amp = -(out.amp ?? 3);
      break;
    case 'beam': {
      const { left, right } = out;
      delete out.left;
      delete out.right;
      if (right !== undefined) out.left = -right;
      if (left !== undefined) out.right = -left;
      break;
    }
    case 'ball':
      if (out.cross) out.cross = { ...out.cross, x: -out.cross.x };
      break;
    case 'wall':
      out.holes = out.holes.map((h) => ({ ...h, x: -h.x }));
      break;
    case 'rotor':
      out.speed = -out.speed;
      if (out.phase !== undefined) out.phase = 0.5 - out.phase;
      break;
    case 'jet':
      if (out.from) out.from = OTHER[out.from];
      if ((spawn as { from?: string }).from === 'left' || (spawn as { from?: string }).from === 'right') if (out.reach !== undefined) out.reach = -out.reach;
      break;
    default:
      break;
  }
  return out;
}
