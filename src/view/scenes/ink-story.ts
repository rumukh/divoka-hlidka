import type { FlightPath } from '../../core/path';
import type { LevelDef } from '../../game/types';

/**
 * Where the story of the river is told, as places along the way. The night patrol flies through the same country, but
 * its parts come in another order and without cues and lines: there all of this is null, and the scenery leaves out
 * what belongs to the story.
 */
export interface Story {
  /** The inkwell falls over. Only then the flight begins in a courtyard, before a dry river. */
  gush: number | null;
  /** Where Captain Kaňka sits and drinks. */
  drink: number | null;
  /** The parts in which the page swims beside the way, for the first time and once more. */
  page: number | null;
  whole: number | null;
  /** He jumps into the river; the wave closes above the way; the dam at which it breaks. */
  leap: number | null;
  tube: number | null;
  dam: number | null;
  /** Where the sea begins, and its other shore. */
  sea: number | null;
  shore: number | null;
}

/** He hiccups when the hero is still so far away. */
const HEARD = 116;

export function storyOf({ sections }: LevelDef, path: FlightPath): Story {
  const start = (i: number): number | null => (i < 0 ? null : (path.starts[i] as number));
  const withCue = (cue: string): number => sections.findIndex((q) => q.cues?.some((c) => c.cue === cue));
  const at = (cue: string, more = 0): number | null => {
    const i = withCue(cue);
    const found = sections[i]?.cues?.find((c) => c.cue === cue);
    return found ? (path.starts[i] as number) + found.at + more : null;
  };
  /** The part behind the one in which somebody says this. */
  const after = (line: string): number | null => {
    const i = sections.findIndex((q) => q.lines?.some((l) => l.line === line));
    return i < 0 ? null : start(i + 1);
  };
  const narrow = sections.findIndex((q) => q.spawn?.some((w) => w.kind === 'wall' && w.look === 'bottleneck'));
  const wall = sections[narrow]?.spawn?.find((w) => w.kind === 'wall' && w.look === 'bottleneck');
  return {
    gush: at('gush'),
    drink: at('hik', HEARD),
    page: after('ink.page'),
    whole: after('ink.whole'),
    leap: at('leap'),
    tube: at('tube'),
    dam: wall ? (path.starts[narrow] as number) + wall.at : null,
    sea: start(withCue('whale')),
    shore: start(withCue('unfold')),
  };
}
