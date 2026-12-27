import type { Text } from '../learn/types';
import type { Goal } from './progress';

/** Everything the bats can wear. Prices are in stardust: one run through the world buys about half of it. */

export type LookSlot = 'fur' | 'wings' | 'hat' | 'neck' | 'trail';

export interface LookItem {
  id: string;
  slot: LookSlot;
  name: Text;
  price: number;
  /** Shown in the wardrobe but sold only after this condition holds. */
  needs?: { level: string; medal?: 1 | 2 | 3 | 4 } | { stars: number } | Goal;
  /** The condition in words, where it is a goal. */
  quest?: Text;
}

export interface FurLook {
  base: string;
  belly: string;
  dark: string;
  ear: string;
  iris: string;
  /** Drawing in the fur, in the dark colour. */
  marks?: 'stripes' | 'spots';
  /** Shimmer over the hair where it turns away from the eye. */
  sheen?: string;
}

export interface WingLook {
  /** Pattern number in the wing shader. */
  pattern: number;
  root: string;
  tip: string;
  glow: string;
  /** Strength of the glowing parts. */
  power: number;
}

export interface TrailLook {
  colors: [string, string, string];
  /** Shape of the particles: 0 spark, 1 star, 2 heart, 3 bubble, 4 snowflake, 5 note, 6 streak. */
  shape: number;
}

export const FURS: Record<string, FurLook> = {
  chestnut: { base: '#a8623c', belly: '#fbe0bd', dark: '#5c3030', ear: '#ffb3a8', iris: '#ffb13b' },
  midnight: { base: '#5f68c4', belly: '#d6dcff', dark: '#33398a', ear: '#e6a8ee', iris: '#5fe0ff' },
  lilac: { base: '#b98be8', belly: '#f7e8ff', dark: '#7a54b8', ear: '#ffb8dc', iris: '#7dffb8' },
  rose: { base: '#e58aa8', belly: '#fff0ee', dark: '#a84a74', ear: '#ffc2b8', iris: '#8a6bff' },
  honey: { base: '#e3a647', belly: '#fff1c9', dark: '#96602a', ear: '#ffbf9e', iris: '#4fd0a0' },
  snow: { base: '#e9edf8', belly: '#ffffff', dark: '#a3b0d6', ear: '#ffc9d6', iris: '#59a8ff' },
  mint: { base: '#5cbfa8', belly: '#e9fff2', dark: '#2a6f74', ear: '#ffc4b0', iris: '#ff9a4d' },
  ember: { base: '#c9503a', belly: '#ffe0bd', dark: '#5e2233', ear: '#ffb08a', iris: '#ffe14d' },
  candy: { base: '#ff9fcf', belly: '#c9f0ff', dark: '#b07cf0', ear: '#ffe0a8', iris: '#5fd0ff', sheen: '#8fd8ff' },
  panther: { base: '#3b3a5c', belly: '#6a6794', dark: '#201d3a', ear: '#a884c8', iris: '#a8ff5a', marks: 'spots', sheen: '#6f8cff' },
  blotted: { base: '#f4e6c2', belly: '#fffaf0', dark: '#2f3fc8', ear: '#ffcfa8', iris: '#5b6cff', marks: 'spots', sheen: '#8f9bff' },
  tiger: { base: '#f0913a', belly: '#fff6e2', dark: '#3a1d24', ear: '#ffc0a0', iris: '#7dff8a', marks: 'stripes' },
  // By nature: the other bats of the patrol.
  vlnka: { base: '#9d7a62', belly: '#eaf0fa', dark: '#6a4c42', ear: '#f0b8ae', iris: '#6fc4ff' },
  vrapek: { base: '#b9a59c', belly: '#f6ece2', dark: '#7b6a72', ear: '#f2b6b4', iris: '#c9a2ff' },
  rezek: { base: '#c2571f', belly: '#ef9a55', dark: '#4a2224', ear: '#b06a58', iris: '#a5e84a' },
  siska: { base: '#96613c', belly: '#f2d49a', dark: '#4a2a24', ear: '#a8705c', iris: '#ffc23d' },
  fousek: { base: '#94867c', belly: '#fdf6ea', dark: '#574a4a', ear: '#e8b5a4', iris: '#7fb4c8' },
  tlapka: { base: '#6d4a44', belly: '#c79a78', dark: '#3a2530', ear: '#8f5f66', iris: '#4fe8d0' },
  luna: { base: '#a4b4dc', belly: '#ccd6f0', dark: '#5f7cd8', ear: '#d8aede', iris: '#8fb4ff', sheen: '#4a6cff' },
};

export const WINGS: Record<string, WingLook> = {
  dusk: { pattern: 0, root: '#5b2b6e', tip: '#ff7e8f', glow: '#ffb38a', power: 0.5 },
  stars: { pattern: 1, root: '#1c2a7a', tip: '#5a63e8', glow: '#ffe89a', power: 1.4 },
  butterfly: { pattern: 2, root: '#7a2a16', tip: '#ff9a2e', glow: '#5fd8ff', power: 1.1 },
  flames: { pattern: 3, root: '#5e1020', tip: '#ff4d2a', glow: '#ffd23f', power: 1.4 },
  aurora: { pattern: 4, root: '#12305c', tip: '#1fbf9a', glow: '#7dffc8', power: 1.3 },
  hearts: { pattern: 5, root: '#7a1f5c', tip: '#ff6fae', glow: '#ffd1e6', power: 1.0 },
  galaxy: { pattern: 6, root: '#1a1048', tip: '#7a2fd0', glow: '#ff8df0', power: 1.5 },
  rainbow: { pattern: 7, root: '#3a2f8f', tip: '#ffffff', glow: '#ffffff', power: 0.9 },
  dragon: { pattern: 11, root: '#0d4a3a', tip: '#2fd06a', glow: '#ffe27a', power: 1.1 },
  ink: { pattern: 4, root: '#0d1048', tip: '#3a48d8', glow: '#c4a8ff', power: 1.2 },
  frost: { pattern: 15, root: '#123a7a', tip: '#3f86c0', glow: '#dff4ff', power: 0.6 },
  // By nature: the other bats of the patrol.
  vlnka: { pattern: 9, root: '#3a4a72', tip: '#8fb4c8', glow: '#c8f0ff', power: 0.7 },
  vrapek: { pattern: 10, root: '#4a3a5c', tip: '#b48fa8', glow: '#ffd0c8', power: 0.6 },
  rezek: { pattern: 12, root: '#3a1a1c', tip: '#d8602a', glow: '#ffb04a', power: 0.8 },
  siska: { pattern: 11, root: '#4a2a1c', tip: '#b8834a', glow: '#ffd98a', power: 0.6 },
  fousek: { pattern: 13, root: '#3f3f58', tip: '#c8a88f', glow: '#ffe2b8', power: 0.5 },
  tlapka: { pattern: 14, root: '#2c1a3c', tip: '#8a4a80', glow: '#7dffe0', power: 0.9 },
  luna: { pattern: 8, root: '#1f2a86', tip: '#5a55c8', glow: '#dfe9ff', power: 0.95 },
};

export const TRAILS: Record<string, TrailLook> = {
  dust: { colors: ['#fff1b8', '#ffd36b', '#ffb347'], shape: 0 },
  stars: { colors: ['#ffffff', '#a9c4ff', '#7a8dff'], shape: 1 },
  hearts: { colors: ['#ff9ac8', '#ff5fa2', '#ffd1e6'], shape: 2 },
  bubbles: { colors: ['#b8f4ff', '#6fd8ff', '#e4fbff'], shape: 3 },
  snow: { colors: ['#ffffff', '#d6ecff', '#a8d4ff'], shape: 4 },
  music: { colors: ['#8dffb8', '#ffe27a', '#ff8df0'], shape: 5 },
  sparkler: { colors: ['#ffffff', '#ffd76a', '#ff8a4a'], shape: 6 },
  rainbow: { colors: ['#ff6a8a', '#7dff9a', '#6ab4ff'], shape: 0 },
  ink: { colors: ['#4a5cff', '#7a5cff', '#b4c0ff'], shape: 3 },
};

const item = (slot: LookSlot, id: string, cs: string, en: string, price: number, needs?: LookItem['needs'], quest?: readonly [cs: string, en: string]): LookItem => ({
  id,
  slot,
  name: { cs, en },
  price,
  ...(needs ? { needs } : {}),
  ...(quest ? { quest: { cs: quest[0], en: quest[1] } } : {}),
});

/** What the wardrobe shows. The natural looks of the bats are not among it: they belong to their bat. */
export const LOOK_ITEMS: readonly LookItem[] = [
  item('fur', 'chestnut', 'Kaštanový', 'Chestnut', 0),
  item('fur', 'midnight', 'Půlnoční', 'Midnight', 0),
  item('fur', 'lilac', 'Šeříkový', 'Lilac', 0),
  item('fur', 'rose', 'Růžový', 'Rose', 500),
  item('fur', 'honey', 'Medový', 'Honey', 500),
  item('fur', 'mint', 'Mátový', 'Mint', 600),
  item('fur', 'candy', 'Cukrový', 'Candy', 900),
  item('fur', 'snow', 'Sněhový', 'Snow', 1000, { level: 'pond' }),
  item('fur', 'ember', 'Ohnivý', 'Ember', 800, { level: 'town' }),
  item('fur', 'panther', 'Panteří', 'Panther', 1200, { what: 'secrets', goal: 5 }, ['Najdi pět tajných chodeb.', 'Find five secret passages.']),
  item('fur', 'tiger', 'Tygří', 'Tiger', 1500, { what: 'foes', goal: 2 }, ['Poraz dva velké kapitány.', 'Beat two of the big captains.']),

  item('fur', 'blotted', 'Papír s kaňkami', 'Blotted paper', 1300, { what: 'letters', goal: 12 }, ['Najdi všech dvanáct zlatých písmen.', 'Find all twelve golden letters.']),

  item('wings', 'dusk', 'Soumrak', 'Dusk', 0),
  item('wings', 'stars', 'Hvězdná obloha', 'Starry sky', 500),
  item('wings', 'butterfly', 'Motýl', 'Butterfly', 600),
  item('wings', 'hearts', 'Srdíčka', 'Hearts', 600),
  item('wings', 'flames', 'Plameny', 'Flames', 800, { level: 'pond' }),
  item('wings', 'aurora', 'Polární záře', 'Aurora', 1000, { level: 'town' }),
  item('wings', 'frost', 'Ledové květy', 'Frost flowers', 1100, { what: 'nights', goal: 3 }, ['Leť na tři noční hlídky.', 'Fly three night patrols.']),
  item('wings', 'ink', 'Inkoust', 'Ink', 1000, { what: 'letters', goal: 8 }, ['Najdi osm zlatých písmen.', 'Find eight golden letters.']),
  item('wings', 'rainbow', 'Duha', 'Rainbow', 1200, { stars: 30 }),
  item('wings', 'dragon', 'Dračí šupiny', 'Dragon scales', 2000, { what: 'gold3', goal: 8 }, ['Získej osm zlatých medailí.', 'Win eight gold medals.']),
  item('wings', 'galaxy', 'Galaxie', 'Galaxy', 3000, { level: 'storm' }),

  item('hat', 'bow', 'Mašle', 'Bow', 300),
  item('hat', 'goggles', 'Pilotní brýle', 'Pilot goggles', 350),
  item('hat', 'wreath', 'Věneček', 'Flower wreath', 400),
  item('hat', 'cap', 'Kšiltovka', 'Cap', 400),
  item('hat', 'headphones', 'Sluchátka', 'Headphones', 500),
  item('hat', 'propeller', 'Čepice s vrtulkou', 'Propeller cap', 600),
  item('hat', 'mushroom', 'Muchomůrka', 'Toadstool', 500, { level: 'grove' }),
  item('hat', 'miner', 'Hornická přilba', 'Miner helmet', 600, { level: 'mine' }),
  item('hat', 'witch', 'Čarodějnický klobouk', 'Witch hat', 700, { level: 'cave', medal: 3 }),
  item('hat', 'sailor', 'Námořnická čepice', 'Sailor hat', 600, { level: 'deep' }),
  item('hat', 'knight', 'Rytířská přilba', 'Knight helmet', 900, { level: 'castle' }),
  item('hat', 'crown', 'Koruna', 'Crown', 2000, { level: 'storm' }),

  item('neck', 'scarf', 'Pruhovaná šála', 'Striped scarf', 300),
  item('neck', 'bowtie', 'Motýlek', 'Bow tie', 300),
  item('neck', 'bell', 'Rolnička', 'Little bell', 400),
  item('neck', 'star', 'Hvězdný přívěsek', 'Star pendant', 700, { what: 'gold', goal: 5 }, ['Chyť pět zlatých komárů.', 'Catch five golden mosquitoes.']),
  item('neck', 'medal', 'Měsíční medailon', 'Moon medallion', 800, { stars: 20 }),

  item('trail', 'dust', 'Hvězdný prach', 'Stardust', 0),
  item('trail', 'stars', 'Hvězdičky', 'Little stars', 400),
  item('trail', 'hearts', 'Srdíčka', 'Hearts', 450),
  item('trail', 'bubbles', 'Bublinky', 'Bubbles', 450),
  item('trail', 'snow', 'Sněhové vločky', 'Snowflakes', 500),
  item('trail', 'music', 'Notičky', 'Music notes', 600, { level: 'pond' }),
  item('trail', 'sparkler', 'Prskavka', 'Sparkler', 800, { level: 'market' }),
  item('trail', 'ink', 'Kapičky inkoustu', 'Drops of ink', 600, { what: 'letters', goal: 4 }, ['Najdi čtyři zlatá písmena.', 'Find four golden letters.']),
  item('trail', 'rainbow', 'Duhový prach', 'Rainbow dust', 900, { what: 'badges', goal: 15 }, ['Získej patnáct odznaků.', 'Earn fifteen badges.']),
];

export interface HeroLook {
  fur: string;
  wings: string;
  hat: string | null;
  neck: string | null;
  trail: string;
}

export const DEFAULT_LOOK: HeroLook = { fur: 'chestnut', wings: 'dusk', hat: null, neck: null, trail: 'dust' };
