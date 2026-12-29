import manifest from '../audio/manifest.json';

/** Music of world 2. A piece that has not been composed yet is played by one from world 1. */
const STAND_IN: Readonly<Record<string, string>> = {
  post_title: 'title',
  post_story: 'story',
  post_victory: 'victory',
  post_chase: 'chase',
  post_race: 'duel',
  daily: 'patrol',
  oak: 'grove',
  brook: 'river',
  crowns: 'isles',
  square: 'market',
  roofs: 'clock',
  station: 'mill',
  snow: 'pond',
  cable: 'castle',
  aurora: 'cave',
  camp: 'reeds',
  lodge: 'den',
  eve: 'town',
};

export const tune = (id: string): string => (id in manifest.music ? id : (STAND_IN[id] ?? 'grove'));
