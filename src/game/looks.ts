import type { Text } from '../learn/types';

/** Everything the hero can wear. Prices are in stardust. */

export type LookSlot = 'fur' | 'wings' | 'hat' | 'neck' | 'trail';

export interface LookItem {
  id: string;
  slot: LookSlot;
  name: Text;
  price: number;
  /** Shown in the wardrobe but sold only after this condition holds. */
  needs?: { level: string; medal?: 1 | 2 | 3 | 4 } | { stars: number };
}

export interface FurLook {
  base: string;
  belly: string;
  dark: string;
  ear: string;
  iris: string;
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
  /** Shape of the particles: 0 spark, 1 star, 2 heart, 3 bubble, 4 snowflake, 5 note. */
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
};

export const TRAILS: Record<string, TrailLook> = {
  dust: { colors: ['#fff1b8', '#ffd36b', '#ffb347'], shape: 0 },
  stars: { colors: ['#ffffff', '#a9c4ff', '#7a8dff'], shape: 1 },
  hearts: { colors: ['#ff9ac8', '#ff5fa2', '#ffd1e6'], shape: 2 },
  bubbles: { colors: ['#b8f4ff', '#6fd8ff', '#e4fbff'], shape: 3 },
  snow: { colors: ['#ffffff', '#d6ecff', '#a8d4ff'], shape: 4 },
  music: { colors: ['#8dffb8', '#ffe27a', '#ff8df0'], shape: 5 },
};

const item = (slot: LookSlot, id: string, cs: string, en: string, price: number, needs?: LookItem['needs']): LookItem => ({
  id,
  slot,
  name: { cs, en },
  price,
  ...(needs ? { needs } : {}),
});

export const LOOK_ITEMS: readonly LookItem[] = [
  item('fur', 'chestnut', 'Kaštanový', 'Chestnut', 0),
  item('fur', 'midnight', 'Půlnoční', 'Midnight', 0),
  item('fur', 'lilac', 'Šeříkový', 'Lilac', 0),
  item('fur', 'rose', 'Růžový', 'Rose', 250),
  item('fur', 'honey', 'Medový', 'Honey', 250),
  item('fur', 'mint', 'Mátový', 'Mint', 350),
  item('fur', 'ember', 'Ohnivý', 'Ember', 450, { level: 'town' }),
  item('fur', 'snow', 'Sněhový', 'Snow', 600, { level: 'pond' }),

  item('wings', 'dusk', 'Soumrak', 'Dusk', 0),
  item('wings', 'stars', 'Hvězdná obloha', 'Starry sky', 200),
  item('wings', 'butterfly', 'Motýl', 'Butterfly', 300),
  item('wings', 'hearts', 'Srdíčka', 'Hearts', 300),
  item('wings', 'flames', 'Plameny', 'Flames', 450, { level: 'pond' }),
  item('wings', 'aurora', 'Polární záře', 'Aurora', 600, { level: 'town' }),
  item('wings', 'rainbow', 'Duha', 'Rainbow', 700, { stars: 30 }),
  item('wings', 'galaxy', 'Galaxie', 'Galaxy', 900, { level: 'storm' }),

  item('hat', 'bow', 'Mašle', 'Bow', 120),
  item('hat', 'goggles', 'Pilotní brýle', 'Pilot goggles', 180),
  item('hat', 'wreath', 'Věneček', 'Flower wreath', 220),
  item('hat', 'cap', 'Kšiltovka', 'Cap', 220),
  item('hat', 'headphones', 'Sluchátka', 'Headphones', 320),
  item('hat', 'witch', 'Čarodějnický klobouk', 'Witch hat', 400, { level: 'cave', medal: 3 }),
  item('hat', 'crown', 'Koruna', 'Crown', 800, { level: 'storm' }),

  item('neck', 'scarf', 'Pruhovaná šála', 'Striped scarf', 150),
  item('neck', 'bowtie', 'Motýlek', 'Bow tie', 150),
  item('neck', 'medal', 'Měsíční medailon', 'Moon medallion', 500, { stars: 20 }),

  item('trail', 'dust', 'Hvězdný prach', 'Stardust', 0),
  item('trail', 'stars', 'Hvězdičky', 'Little stars', 200),
  item('trail', 'hearts', 'Srdíčka', 'Hearts', 250),
  item('trail', 'bubbles', 'Bublinky', 'Bubbles', 250),
  item('trail', 'snow', 'Sněhové vločky', 'Snowflakes', 300),
  item('trail', 'music', 'Notičky', 'Music notes', 400, { level: 'pond' }),
];

export interface HeroLook {
  fur: string;
  wings: string;
  hat: string | null;
  neck: string | null;
  trail: string;
}

export const DEFAULT_LOOK: HeroLook = { fur: 'chestnut', wings: 'dusk', hat: null, neck: null, trail: 'dust' };
