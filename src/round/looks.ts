import type { FurLook, TrailLook } from '../game/looks';
import type { Text } from '../learn/types';
import type { RoundId } from './types';

/** Everything the postwoman and her colleagues can wear. Prices are in nuts. */

export type PostSlot = 'fur' | 'hat' | 'bag' | 'neck' | 'trail';

export interface PostItem {
  id: string;
  slot: PostSlot;
  name: Text;
  price: number;
  /** Shown in the wardrobe but sold only after this round has been walked, with this medal. */
  needs?: { round: RoundId; medal?: 1 | 2 | 3 | 4 };
}

export interface PostLook {
  fur: string;
  hat: string | null;
  bag: string | null;
  neck: string | null;
  trail: string;
}

/** The last four belong to her colleagues by nature. */
export const POST_FURS: Record<string, FurLook> = {
  silver: { base: '#ac978b', belly: '#f7e6d4', dark: '#57443b', ear: '#dfa594', iris: '#a85f1e' },
  cocoa: { base: '#80533a', belly: '#f5dcbc', dark: '#452a20', ear: '#ea9c88', iris: '#d2902c' },
  honey: { base: '#dda046', belly: '#fff1d0', dark: '#8f5b27', ear: '#ffb497', iris: '#38a287' },
  snow: { base: '#dfe6f0', belly: '#ffffff', dark: '#a3b1ca', ear: '#ffbcc0', iris: '#3f8fe0' },
  rose: { base: '#e291a8', belly: '#fff1ee', dark: '#a84f70', ear: '#ffbab2', iris: '#7a58e0' },
  bilberry: { base: '#6872b8', belly: '#e0e5fc', dark: '#393e7c', ear: '#e4a4d6', iris: '#4fc4f0' },
  lynx: { base: '#c99b63', belly: '#fcf1de', dark: '#5b3d29', ear: '#f0ac94', iris: '#6fae3a', marks: 'spots' },
  aurora: { base: '#3f9c94', belly: '#e2fbef', dark: '#3c3f86', ear: '#e8a2d2', iris: '#8a5cff', sheen: '#5a48c8' },
  assapan: { base: '#a08468', belly: '#fbeedb', dark: '#66503e', ear: '#eea593', iris: '#a05a20' },
  vakoveverka: { base: '#9a9da5', belly: '#f6f1ea', dark: '#26252b', ear: '#efab9f', iris: '#9a5a26' },
  poletucha: { base: '#94543a', belly: '#f9e6cf', dark: '#5a3122', ear: '#e79683', iris: '#a5621f' },
  zrzka: { base: '#c96c38', belly: '#fbead6', dark: '#84431f', ear: '#dd8a72', iris: '#4a9440' },
};

/**
 * The shapes 0 to 6 are those of world 1 (spark, star, heart, bubble, snowflake, note, streak). New are 7 a leaf, 8 a feather
 * and 9 a letter.
 */
export const POST_TRAILS: Record<string, TrailLook> = {
  leaves: { colors: ['#f2b03a', '#e2662b', '#c23f2a'], shape: 7 },
  snow: { colors: ['#ffffff', '#d9ecff', '#a9d0ff'], shape: 4 },
  feathers: { colors: ['#fff6e6', '#d8dce8', '#9fb6e0'], shape: 8 },
  stars: { colors: ['#fff3b0', '#ffd257', '#ffa63d'], shape: 1 },
  hearts: { colors: ['#ff9ab4', '#ff5a7e', '#ffd3da'], shape: 2 },
  letters: { colors: ['#fff4d8', '#ffe2a8', '#ff8f7a'], shape: 9 },
};

const item = (slot: PostSlot, id: string, cs: string, en: string, price: number): PostItem => ({ id, slot, name: { cs, en }, price });

/** What the wardrobe shows. */
export const POST_LOOKS: readonly PostItem[] = [
  item('fur', 'silver', 'Stříbrný', 'Silver', 0),
  item('fur', 'cocoa', 'Kakaový', 'Cocoa', 400),
  item('fur', 'honey', 'Medový', 'Honey', 500),
  item('fur', 'rose', 'Růžový', 'Rose', 600),
  item('fur', 'bilberry', 'Borůvkový', 'Bilberry', 700),
  item('fur', 'snow', 'Sněhový', 'Snow', 900),
  item('fur', 'lynx', 'Rysí', 'Lynx', 1200),
  item('fur', 'aurora', 'Polární záře', 'Northern lights', 1500),

  item('hat', 'post', 'Pošťácká čepice', 'Postman’s cap', 0),
  item('hat', 'beret', 'Červený baret', 'Red beret', 300),
  item('hat', 'straw', 'Slaměný klobouk', 'Straw hat', 350),
  item('hat', 'leaves', 'Věnec z listí', 'Wreath of leaves', 400),
  item('hat', 'acorn', 'Žaludová čepička', 'Acorn cap', 450),
  item('hat', 'red', 'Červená kšiltovka', 'Red cap', 450),
  item('hat', 'winter', 'Kulich s bambulí', 'Woolly hat', 500),
  item('hat', 'ranger', 'Cestovatelský klobouk', 'Explorer’s hat', 550),
  item('hat', 'pilot', 'Letecká kukla', 'Pilot’s helmet', 700),
  item('hat', 'crown', 'Zlatá koruna', 'Golden crown', 2000),

  item('bag', 'post', 'Pošťácká brašna', 'Postman’s bag', 0),
  item('bag', 'satchel', 'Kožená brašna', 'Leather satchel', 300),
  item('bag', 'basket', 'Proutěný košík', 'Wicker basket', 400),
  item('bag', 'rucksack', 'Batoh', 'Rucksack', 500),
  item('bag', 'cross', 'Brašna první pomoci', 'First-aid bag', 600),
  item('bag', 'gold', 'Zlatá brašna', 'Golden bag', 1800),

  item('neck', 'kerchief', 'Pošťácký šátek', 'Postman’s scarf', 250),
  item('neck', 'bow', 'Puntíkatá mašle', 'Spotted bow', 300),
  item('neck', 'scarf', 'Zelená šála', 'Green scarf', 350),
  item('neck', 'stripes', 'Pruhovaná šála', 'Striped scarf', 400),
  item('neck', 'bell', 'Rolnička', 'Little bell', 450),

  item('trail', 'leaves', 'Podzimní listí', 'Autumn leaves', 0),
  item('trail', 'feathers', 'Peříčka', 'Feathers', 400),
  item('trail', 'snow', 'Sněhové vločky', 'Snowflakes', 450),
  item('trail', 'hearts', 'Srdíčka', 'Hearts', 450),
  item('trail', 'stars', 'Hvězdičky', 'Little stars', 500),
  item('trail', 'letters', 'Psaníčka', 'Little letters', 700),
];

export const DEFAULT_POST_LOOK: PostLook = { fur: 'silver', hat: 'post', bag: 'post', neck: null, trail: 'leaves' };

/** What her colleagues wear when they join the post. */
export const COLLEAGUE_LOOKS: Record<'vlocka' | 'assapan' | 'vakoveverka' | 'poletucha' | 'zrzka', PostLook> = {
  vlocka: DEFAULT_POST_LOOK,
  assapan: { fur: 'assapan', hat: 'red', bag: 'satchel', neck: null, trail: 'stars' },
  vakoveverka: { fur: 'vakoveverka', hat: 'ranger', bag: 'satchel', neck: null, trail: 'feathers' },
  poletucha: { fur: 'poletucha', hat: 'straw', bag: 'satchel', neck: null, trail: 'leaves' },
  zrzka: { fur: 'zrzka', hat: null, bag: null, neck: 'scarf', trail: 'letters' },
};
