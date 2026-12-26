import { patiently } from '../../core/patience';
import type { ChapterId } from '../../game/types';
import type { Scenery, SceneryContext } from '../scenery';

/** Sceneries are loaded with their chapter. */
export const sceneryOf = (id: ChapterId): Promise<(context: SceneryContext) => Scenery> => patiently(() => load(id));

async function load(id: ChapterId): Promise<(context: SceneryContext) => Scenery> {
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
export const MODELS: Record<ChapterId, readonly ('cave' | 'trees' | 'pond' | 'town' | 'storm')[]> = {
  cave: ['cave', 'trees', 'town'],
  pond: ['trees', 'pond', 'cave'],
  town: ['town', 'trees', 'cave'],
  storm: ['storm', 'cave'],
};
