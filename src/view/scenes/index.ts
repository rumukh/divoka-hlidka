import { patiently } from '../../core/patience';
import { type ChapterId, chapterOf, type LevelDef, type LevelId } from '../../game/types';
import type { ModelGroup } from '../assets';
import type { Scenery, SceneryContext } from '../scenery';

type Maker = (context: SceneryContext) => Scenery;

/** The scenery of a flight: its own, or else the one of its chapter. Loaded when it is needed. */
export const sceneryFor = (level: LevelDef): Promise<Maker> => patiently(() => own(level.scenery ?? (level.id as LevelId)));

/** Flights with a scenery of their own get a case here. */
async function own(id: LevelId): Promise<Maker> {
  switch (id) {
    default:
      return load(chapterOf(id));
  }
}

export const sceneryOf = (id: ChapterId): Promise<Maker> => patiently(() => load(id));

async function load(id: ChapterId): Promise<Maker> {
  switch (id) {
    case 'pond': {
      const { PondScenery } = await import('./pond');
      return (context) => new PondScenery(context);
    }
    case 'town': {
      const { TownScenery } = await import('./town');
      return (context) => new TownScenery(context);
    }
    case 'storm': {
      const { StormScenery } = await import('./storm');
      return (context) => new StormScenery(context);
    }
    default: {
      const { CaveScenery } = await import('./cave');
      return (context) => new CaveScenery(context);
    }
  }
}

/** Groups of models each chapter needs. The secret passages are made of the stones of the cave. */
const MODELS: Record<ChapterId, readonly ModelGroup[]> = {
  cave: ['cave', 'trees', 'town'],
  pond: ['trees', 'pond', 'cave'],
  town: ['town', 'trees', 'cave'],
  storm: ['storm', 'cave'],
};

/** All groups of models that have to be loaded before a level starts. */
export const modelsOf = (level: LevelDef): readonly ModelGroup[] => [...MODELS[level.chapter]];
