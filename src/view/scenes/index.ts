import { patiently } from '../../core/patience';
import type { ChapterId, LevelDef, LevelId } from '../../game/types';
import type { ModelGroup } from '../assets';
import type { Scenery, SceneryContext } from '../scenery';

type Maker = (context: SceneryContext) => Scenery;

/** Every flight has a scenery of its own, loaded when it is needed. The night patrol borrows one. */
export const sceneryFor = (level: LevelDef): Promise<Maker> => patiently(() => load(level.scenery ?? (level.id as LevelId)));

async function load(id: LevelId): Promise<Maker> {
  switch (id) {
    case 'cave': {
      const { CaveScenery } = await import('./cave');
      return (context) => new CaveScenery(context);
    }
    case 'grove': {
      const { GroveScenery } = await import('./grove');
      return (context) => new GroveScenery(context);
    }
    case 'rapids': {
      const { RapidsScenery } = await import('./rapids');
      return (context) => new RapidsScenery(context);
    }
    case 'mine': {
      const { MineScenery } = await import('./mine');
      return (context) => new MineScenery(context);
    }
    case 'pond': {
      const { PondScenery } = await import('./pond');
      return (context) => new PondScenery(context);
    }
    case 'reeds': {
      const { ReedScenery } = await import('./reeds');
      return (context) => new ReedScenery(context);
    }
    case 'mill': {
      const { MillScenery } = await import('./mill');
      return (context) => new MillScenery(context);
    }
    case 'deep': {
      const { DeepScenery } = await import('./deep');
      return (context) => new DeepScenery(context);
    }
    case 'town': {
      const { TownScenery } = await import('./town');
      return (context) => new TownScenery(context);
    }
    case 'market': {
      const { MarketScenery } = await import('./market');
      return (context) => new MarketScenery(context);
    }
    case 'clock': {
      const { ClockScenery } = await import('./clock');
      return (context) => new ClockScenery(context);
    }
    case 'castle': {
      const { CastleScenery } = await import('./castle');
      return (context) => new CastleScenery(context);
    }
    case 'isles': {
      const { IslesScenery } = await import('./isles');
      return (context) => new IslesScenery(context);
    }
    case 'thunder': {
      const { ThunderScenery } = await import('./thunder');
      return (context) => new ThunderScenery(context);
    }
    case 'fleet': {
      const { FleetScenery } = await import('./fleet');
      return (context) => new FleetScenery(context);
    }
    case 'storm': {
      const { StormScenery } = await import('./storm');
      return (context) => new StormScenery(context);
    }
    case 'books': {
      const { BooksScenery } = await import('./books');
      return (context) => new BooksScenery(context);
    }
    case 'ink': {
      const { InkScenery } = await import('./ink');
      return (context) => new InkScenery(context);
    }
    case 'paper': {
      const { PaperScenery } = await import('./paper');
      return (context) => new PaperScenery(context);
    }
    case 'blot': {
      const { BlotScenery } = await import('./blot');
      return (context) => new BlotScenery(context);
    }
  }
}

/** Groups of models each chapter needs. The secret passages are made of the stones of the cave. */
const MODELS: Record<ChapterId, readonly ModelGroup[]> = {
  cave: ['cave', 'trees', 'town'],
  pond: ['trees', 'pond', 'cave'],
  town: ['town', 'trees', 'cave'],
  storm: ['storm', 'cave'],
  library: ['cave'],
};

/** What single flights need besides. */
const MORE: Partial<Record<LevelId, readonly ModelGroup[]>> = {
  deep: ['town'],
  isles: ['trees', 'isles'],
  thunder: ['trees', 'isles'],
  fleet: ['fleet', 'isles', 'bosses'],
  storm: ['court', 'trees', 'isles'],
  town: ['pond'],
  castle: ['pond', 'storm'],
  books: ['books', 'trees'],
  ink: ['town', 'trees', 'pond'],
  paper: ['town', 'trees', 'pond'],
  blot: ['town', 'trees', 'pond'],
};

/** All groups of models that have to be loaded before a level starts. */
export const modelsOf = (level: LevelDef): readonly ModelGroup[] => [
  ...MODELS[level.chapter],
  'hazards',
  // The night patrol borrows the scenery of a flight, and needs its models.
  ...(MORE[level.scenery ?? (level.id as LevelId)] ?? []),
  // The big captains. Kaňka has a file of his own, and Komárula is with the other insects.
  ...(level.sections.some((s) => s.foe && s.foe.who !== 'komarula' && s.foe.who !== 'kanka') ? (['bosses'] as const) : []),
  ...(level.sections.some((s) => s.foe?.who === 'kanka') ? (['kanka'] as const) : []),
];
