/**
 * Czech grammar for numbers in running text: which form of a noun or a verb goes with 1, with
 * 2 to 4 and with 5 or more, number words in all cases, prepositions before numerals, and the
 * no-break spaces Czech typography asks for.
 */

/** No-break space. */
export const NBSP = '\u00A0';

/** Masculine animate, masculine inanimate, feminine, neuter. */
export type Gender = 'ma' | 'mi' | 'f' | 'n';

export type Case = 'nom' | 'gen' | 'dat' | 'acc' | 'loc' | 'ins';

export interface Noun {
  gender: Gender;
  /** Gender of the plural where it differs: dítě is neuter, děti are feminine. */
  plural?: Gender;
  /** 1 komár, 2 komáři, 5 komárů. */
  nom: readonly [string, string, string];
  /** 1 komára, 2 komáry, 5 komárů. */
  acc: readonly [string, string, string];
  /** Locative plural: po 5 komárech, na 3 větvích. */
  loc: string;
  /** English singular and plural. */
  en: readonly [string, string];
}

type Three = [string, string, string];

const three = (forms: string): Three => forms.split(' ') as Three;

function noun(
  gender: Gender,
  nom: string,
  acc: string | null,
  loc: string,
  en: string,
  plural?: Gender,
): Noun {
  const [one, many] = en.split('/') as [string, string];
  const entry: Noun = {
    gender,
    nom: three(nom),
    acc: three(acc ?? nom),
    loc,
    en: [one, many],
  };
  if (plural) entry.plural = plural;
  return entry;
}

/** Everything that is ever counted in Měsíční údolí. */
export const NOUNS = {
  mosquito: noun('ma', 'komár komáři komárů', 'komára komáry komárů', 'komárech', 'mosquito/mosquitoes'),
  bat: noun('ma', 'netopýr netopýři netopýrů', 'netopýra netopýry netopýrů', 'netopýrech', 'bat/bats'),
  hedgehog: noun('ma', 'ježek ježci ježků', 'ježka ježky ježků', 'ježcích', 'hedgehog/hedgehogs'),
  beetle: noun('ma', 'brouk brouci brouků', 'brouka brouky brouků', 'broucích', 'beetle/beetles'),
  tadpole: noun('ma', 'pulec pulci pulců', 'pulce pulce pulců', 'pulcích', 'tadpole/tadpoles'),
  friend: noun('ma', 'kamarád kamarádi kamarádů', 'kamaráda kamarády kamarádů', 'kamarádech', 'friend/friends'),
  captain: noun('ma', 'kapitán kapitáni kapitánů', 'kapitána kapitány kapitánů', 'kapitánech', 'captain/captains'),

  lampion: noun('mi', 'lampion lampiony lampionů', null, 'lampionech', 'paper lantern/paper lanterns'),
  crystal: noun('mi', 'krystal krystaly krystalů', null, 'krystalech', 'crystal/crystals'),
  step: noun('mi', 'schod schody schodů', null, 'schodech', 'step/steps'),
  waterlily: noun('mi', 'leknín lekníny leknínů', null, 'leknínech', 'water lily/water lilies'),
  pebble: noun('mi', 'oblázek oblázky oblázků', null, 'oblázcích', 'pebble/pebbles'),
  chestnut: noun('mi', 'kaštan kaštany kaštanů', null, 'kaštanech', 'chestnut/chestnuts'),
  bun: noun('mi', 'koláč koláče koláčů', null, 'koláčích', 'bun/buns'),
  chimney: noun('mi', 'komín komíny komínů', null, 'komínech', 'chimney/chimneys'),
  basket: noun('mi', 'košík košíky košíků', null, 'košících', 'basket/baskets'),
  bag: noun('mi', 'pytlík pytlíky pytlíků', null, 'pytlících', 'bag/bags'),
  tree: noun('mi', 'strom stromy stromů', null, 'stromech', 'tree/trees'),
  house: noun('mi', 'dům domy domů', null, 'domech', 'house/houses'),
  tulip: noun('mi', 'tulipán tulipány tulipánů', null, 'tulipánech', 'tulip/tulips'),
  tile: noun('mi', 'čtvereček čtverečky čtverečků', null, 'čtverečcích', 'square/squares'),
  unitSide: noun('mi', 'dílek dílky dílků', null, 'dílcích', 'unit/units'),
  vertex: noun('mi', 'vrchol vrcholy vrcholů', null, 'vrcholech', 'corner/corners'),
  part: noun('mi', 'díl díly dílů', null, 'dílech', 'part/parts'),
  jump: noun('mi', 'skok skoky skoků', null, 'skocích', 'jump/jumps'),
  melon: noun('mi', 'meloun melouny melounů', null, 'melounech', 'melon/melons'),

  frog: noun('f', 'žába žáby žab', 'žábu žáby žab', 'žabách', 'frog/frogs'),
  firefly: noun('f', 'světluška světlušky světlušek', 'světlušku světlušky světlušek', 'světluškách', 'firefly/fireflies'),
  lantern: noun('f', 'lucerna lucerny luceren', 'lucernu lucerny luceren', 'lucernách', 'lantern/lanterns'),
  star: noun('f', 'hvězda hvězdy hvězd', 'hvězdu hvězdy hvězd', 'hvězdách', 'star/stars'),
  fly: noun('f', 'moucha mouchy much', 'mouchu mouchy much', 'mouchách', 'fly/flies'),
  moth: noun('f', 'můra můry můr', 'můru můry můr', 'můrách', 'moth/moths'),
  fish: noun('f', 'ryba ryby ryb', 'rybu ryby ryb', 'rybách', 'fish/fish'),
  boat: noun('f', 'loďka loďky loděk', 'loďku loďky loděk', 'loďkách', 'boat/boats'),
  coin: noun('f', 'mince mince mincí', 'minci mince mincí', 'mincích', 'coin/coins'),
  crown: noun('f', 'koruna koruny korun', 'korunu koruny korun', 'korunách', 'crown/crowns'),
  candle: noun('f', 'svíčka svíčky svíček', 'svíčku svíčky svíček', 'svíčkách', 'candle/candles'),
  marble: noun('f', 'kulička kuličky kuliček', 'kuličku kuličky kuliček', 'kuličkách', 'marble/marbles'),
  sticker: noun('f', 'samolepka samolepky samolepek', 'samolepku samolepky samolepek', 'samolepkách', 'sticker/stickers'),
  branch: noun('f', 'větev větve větví', 'větev větve větví', 'větvích', 'branch/branches'),
  mushroom: noun('f', 'houba houby hub', 'houbu houby hub', 'houbách', 'mushroom/mushrooms'),
  strawberry: noun('f', 'jahoda jahody jahod', 'jahodu jahody jahod', 'jahodách', 'strawberry/strawberries'),
  row: noun('f', 'řada řady řad', 'řadu řady řad', 'řadách', 'row/rows'),
  box: noun('f', 'krabička krabičky krabiček', 'krabičku krabičky krabiček', 'krabičkách', 'box/boxes'),
  stick: noun('f', 'špejle špejle špejlí', 'špejli špejle špejlí', 'špejlích', 'stick/sticks'),
  garland: noun('f', 'girlanda girlandy girland', 'girlandu girlandy girland', 'girlandách', 'garland/garlands'),
  night: noun('f', 'noc noci nocí', 'noc noci nocí', 'nocích', 'night/nights'),
  minute: noun('f', 'minuta minuty minut', 'minutu minuty minut', 'minutách', 'minute/minutes'),
  hour: noun('f', 'hodina hodiny hodin', 'hodinu hodiny hodin', 'hodinách', 'hour/hours'),
  side: noun('f', 'strana strany stran', 'stranu strany stran', 'stranách', 'side/sides'),
  cube: noun('f', 'kostka kostky kostek', 'kostku kostky kostek', 'kostkách', 'cube/cubes'),
  group: noun('f', 'skupinka skupinky skupinek', 'skupinku skupinky skupinek', 'skupinkách', 'group/groups'),
  gap: noun('f', 'mezera mezery mezer', 'mezeru mezery mezer', 'mezerách', 'gap/gaps'),
  flagstone: noun('f', 'dlaždice dlaždice dlaždic', 'dlaždici dlaždice dlaždic', 'dlaždicích', 'tile/tiles'),
  pumpkin: noun('f', 'dýně dýně dýní', 'dýni dýně dýní', 'dýních', 'pumpkin/pumpkins'),
  half: noun('f', 'půlka půlky půlek', 'půlku půlky půlek', 'půlkách', 'half/halves'),
  pear: noun('f', 'hruška hrušky hrušek', 'hrušku hrušky hrušek', 'hruškách', 'pear/pears'),

  window: noun('n', 'okno okna oken', null, 'oknech', 'window/windows'),
  light: noun('n', 'světlo světla světel', null, 'světlech', 'light/lights'),
  beat: noun('n', 'mávnutí mávnutí mávnutí', null, 'mávnutích', 'beat/beats'),
  batling: noun('n', 'netopýře netopýřata netopýřat', null, 'netopýřatech', 'baby bat/baby bats'),
  child: noun('n', 'dítě děti dětí', null, 'dětech', 'child/children', 'f'),

  // At the post office of world 2 and around it
  letter: noun('mi', 'dopis dopisy dopisů', null, 'dopisech', 'letter/letters'),
  parcel: noun('mi', 'balík balíky balíků', null, 'balících', 'parcel/parcels'),
  sack: noun('mi', 'pytel pytle pytlů', null, 'pytlech', 'sack/sacks'),
  wagon: noun('mi', 'vagon vagony vagonů', null, 'vagonech', 'wagon/wagons'),
  nut: noun('mi', 'oříšek oříšky oříšků', null, 'oříšcích', 'nut/nuts'),
  gingerbread: noun('mi', 'perník perníky perníků', null, 'pernících', 'gingerbread/gingerbreads'),
  bell: noun('mi', 'zvonek zvonky zvonků', null, 'zvoncích', 'bell/bells'),
  tea: noun('mi', 'čaj čaje čajů', null, 'čajích', 'tea/teas'),
  day: noun('mi', 'den dny dní', null, 'dnech', 'day/days'),
  week: noun('mi', 'týden týdny týdnů', null, 'týdnech', 'week/weeks'),
  stamp: noun('f', 'známka známky známek', 'známku známky známek', 'známkách', 'stamp/stamps'),
  postcard: noun('f', 'pohlednice pohlednice pohlednic', 'pohlednici pohlednice pohlednic', 'pohlednicích', 'postcard/postcards'),
  envelope: noun('f', 'obálka obálky obálek', 'obálku obálky obálek', 'obálkách', 'envelope/envelopes'),
  cone: noun('f', 'šiška šišky šišek', 'šišku šišky šišek', 'šiškách', 'cone/cones'),
  jay: noun('f', 'sojka sojky sojek', 'sojku sojky sojek', 'sojkách', 'jay/jays'),
  pigeon: noun('ma', 'holub holubi holubů', 'holuba holuby holubů', 'holubech', 'pigeon/pigeons'),
  roof: noun('f', 'střecha střechy střech', 'střechu střechy střech', 'střechách', 'roof/roofs'),
  mouse: noun('f', 'myška myšky myšek', 'myšku myšky myšek', 'myškách', 'mouse/mice'),
  cabin: noun('f', 'kabinka kabinky kabinek', 'kabinku kabinky kabinek', 'kabinkách', 'cabin/cabins'),
  second: noun('f', 'sekunda sekundy sekund', 'sekundu sekundy sekund', 'sekundách', 'second/seconds'),
  apple: noun('n', 'jablko jablka jablek', null, 'jablkách', 'apple/apples'),
  squirrelKit: noun('n', 'veverče veverčata veverčat', null, 'veverčatech', 'baby squirrel/baby squirrels'),

  // The places of a number
  one: noun('f', 'jednotka jednotky jednotek', 'jednotku jednotky jednotek', 'jednotkách', 'one/ones'),
  ten: noun('f', 'desítka desítky desítek', 'desítku desítky desítek', 'desítkách', 'ten/tens'),
  hundred: noun('f', 'stovka stovky stovek', 'stovku stovky stovek', 'stovkách', 'hundred/hundreds'),
  thousand: noun('mi', 'tisíc tisíce tisíc', null, 'tisících', 'thousand/thousands'),
  tenThousand: noun('mi', 'desetitisíc desetitisíce desetitisíců', null, 'desetitisících', 'ten thousand/ten thousands'),
  hundredThousand: noun('mi', 'statisíc statisíce statisíců', null, 'statisících', 'hundred thousand/hundred thousands'),
} as const satisfies Record<string, Noun>;

/** Unit abbreviations and the words they stand for. */
export const UNITS = {
  km: noun('mi', 'kilometr kilometry kilometrů', null, 'kilometrech', 'kilometre/kilometres'),
  m: noun('mi', 'metr metry metrů', null, 'metrech', 'metre/metres'),
  cm: noun('mi', 'centimetr centimetry centimetrů', null, 'centimetrech', 'centimetre/centimetres'),
  mm: noun('mi', 'milimetr milimetry milimetrů', null, 'milimetrech', 'millimetre/millimetres'),
  kg: noun('mi', 'kilogram kilogramy kilogramů', null, 'kilogramech', 'kilogram/kilograms'),
  g: noun('mi', 'gram gramy gramů', null, 'gramech', 'gram/grams'),
  h: NOUNS.hour,
  min: NOUNS.minute,
  'Kč': NOUNS.crown,
} as const satisfies Record<string, Noun>;

export type Unit = keyof typeof UNITS;

// ---------------------------------------------------------------------------------------------
// Agreement with a number
// ---------------------------------------------------------------------------------------------

/** 0 for one thing, 1 for two to four, 2 for five and more (and for none). */
export function plural(n: number): 0 | 1 | 2 {
  if (n === 1) return 0;
  return n >= 2 && n <= 4 ? 1 : 2;
}

/** Digits with a no-break space between thousands and hundreds: "1 000". */
export function num(n: number): string {
  return String(n).replace(/\B(?=(?:\d{3})+$)/g, NBSP);
}

/** "5 komárů"; with `'acc'` "3 komáry", with `'loc'` "5 komárech". The genitive needs n ≥ 2. */
export function count(n: number, thing: Noun, kase: 'nom' | 'acc' | 'gen' | 'loc' = 'nom'): string {
  const form =
    kase === 'loc' ? thing.loc : kase === 'gen' ? thing.nom[2] : thing[kase][plural(n)];
  return num(n) + NBSP + form;
}

/** The form used after "kolik": komárů, žab, oken. */
export const many = (thing: Noun): string => thing.nom[2];

/** "jich" stands only next to five and more: "chytí jich 5", but "chytí 3". Ends with a space. */
export const ofThem = (n: number): string => (plural(n) === 2 ? 'jich ' : '');

/** Present-tense verb: `verb(3, 'zbývá', 'zbývají')` for two to four, otherwise the singular. */
export function verb(n: number, singular: string, pluralForm: string): string {
  return plural(n) === 1 ? pluralForm : singular;
}

const PAST_ENDINGS: Record<Gender, readonly [string, string]> = {
  ma: ['', 'i'],
  mi: ['', 'y'],
  f: ['a', 'y'],
  n: ['o', 'a'],
};

/**
 * Past tense with a counted subject: letěl 1 komár, letěli 3 komáři, letělo 5 komárů.
 * @param masculine the masculine singular ("letěl"); pass `stem` when a vowel drops ("našel", "našl")
 */
export function past(n: number, thing: Noun, masculine: string, stem = masculine): string {
  const form = plural(n);
  if (form === 2) return `${stem}o`;
  const gender = form === 1 ? (thing.plural ?? thing.gender) : thing.gender;
  const ending = PAST_ENDINGS[gender][form];
  return ending === '' ? masculine : stem + ending;
}

// ---------------------------------------------------------------------------------------------
// Number words
// ---------------------------------------------------------------------------------------------

type Declined = Record<Case, string>;

const declined = (forms: string): Declined => {
  const [nom, gen, dat, acc, loc, ins] = forms.split(' ') as [
    string, string, string, string, string, string,
  ];
  return { nom, gen, dat, acc, loc, ins };
};

const ONE: Record<Gender, Declined> = {
  ma: declined('jeden jednoho jednomu jednoho jednom jedním'),
  mi: declined('jeden jednoho jednomu jeden jednom jedním'),
  f: declined('jedna jedné jedné jednu jedné jednou'),
  n: declined('jedno jednoho jednomu jedno jednom jedním'),
};
const TWO_MASCULINE = declined('dva dvou dvěma dva dvou dvěma');
const TWO_OTHER = declined('dvě dvou dvěma dvě dvou dvěma');
const THREE = declined('tři tří třem tři třech třemi');
const FOUR = declined('čtyři čtyř čtyřem čtyři čtyřech čtyřmi');

/** Nominative and the single form of the other cases, from five up. */
const REGULAR: Record<number, readonly [string, string]> = {
  5: ['pět', 'pěti'],
  6: ['šest', 'šesti'],
  7: ['sedm', 'sedmi'],
  8: ['osm', 'osmi'],
  9: ['devět', 'devíti'],
  10: ['deset', 'deseti'],
  11: ['jedenáct', 'jedenácti'],
  12: ['dvanáct', 'dvanácti'],
  13: ['třináct', 'třinácti'],
  14: ['čtrnáct', 'čtrnácti'],
  15: ['patnáct', 'patnácti'],
  16: ['šestnáct', 'šestnácti'],
  17: ['sedmnáct', 'sedmnácti'],
  18: ['osmnáct', 'osmnácti'],
  19: ['devatenáct', 'devatenácti'],
  20: ['dvacet', 'dvaceti'],
  30: ['třicet', 'třiceti'],
  40: ['čtyřicet', 'čtyřiceti'],
  50: ['padesát', 'padesáti'],
  60: ['šedesát', 'šedesáti'],
  70: ['sedmdesát', 'sedmdesáti'],
  80: ['osmdesát', 'osmdesáti'],
  90: ['devadesát', 'devadesáti'],
};

const HUNDRED = declined('sto sta stu sto stu stem');
/** "Hundred" after two, after three and four, after five and more. */
const HUNDREDS: Record<'two' | 'few' | 'many', Declined> = {
  two: declined('stě set stům stě stech sty'),
  few: declined('sta set stům sta stech sty'),
  many: declined('set set stům set stech sty'),
};
const THOUSAND = declined('tisíc tisíce tisíci tisíc tisíci tisícem');
const THOUSANDS_FEW = declined('tisíce tisíc tisícům tisíce tisících tisíci');
const THOUSANDS_MANY = declined('tisíc tisíc tisícům tisíc tisících tisíci');
const MILLION = declined('milion milionu milionu milion milionu milionem');

function small(n: number, kase: Case, gender: Gender): string {
  if (n === 1) return ONE[gender][kase];
  if (n === 2) return (gender === 'ma' || gender === 'mi' ? TWO_MASCULINE : TWO_OTHER)[kase];
  if (n === 3) return THREE[kase];
  if (n === 4) return FOUR[kase];
  const [direct, oblique] = REGULAR[n] as readonly [string, string];
  return kase === 'nom' || kase === 'acc' ? direct : oblique;
}

/** A number from 0 to a million in words: `words(3, 'ins')` is "třemi", `words(2, 'nom', 'f')` "dvě". */
export function words(n: number, kase: Case = 'nom', gender: Gender = 'mi'): string {
  if (n === 0) return kase === 'nom' || kase === 'acc' ? 'nula' : 'nuly';
  if (n === 1_000_000) return MILLION[kase];
  const out: string[] = [];
  let rest = n;
  if (rest >= 1000) {
    const thousands = Math.floor(rest / 1000);
    rest %= 1000;
    if (thousands === 1) out.push(rest === 0 ? THOUSAND[kase] : 'tisíc');
    else {
      out.push(words(thousands, kase, 'mi'));
      out.push((thousands <= 4 ? THOUSANDS_FEW : THOUSANDS_MANY)[kase]);
    }
  }
  if (rest >= 100) {
    const hundreds = Math.floor(rest / 100);
    rest %= 100;
    if (hundreds === 1) out.push(rest === 0 ? HUNDRED[kase] : 'sto');
    else {
      out.push(small(hundreds, kase, 'n'));
      out.push(HUNDREDS[hundreds === 2 ? 'two' : hundreds <= 4 ? 'few' : 'many'][kase]);
    }
  }
  if (rest > 20 && rest % 10 !== 0) {
    out.push(small(rest - (rest % 10), kase, gender));
    // "dvacet jedna" and "dvacet dva" do not change with the gender of the noun.
    const ones = rest % 10;
    out.push(ones === 1 ? 'jedna' : small(ones, kase, 'mi'));
  } else if (rest > 0) {
    const compound = out.length > 0;
    out.push(rest === 1 && compound ? 'jedna' : small(rest, kase, compound ? 'mi' : gender));
  }
  return out.join(' ');
}

const TIMES = [
  '', 'jednou', 'dvakrát', 'třikrát', 'čtyřikrát', 'pětkrát', 'šestkrát', 'sedmkrát', 'osmkrát',
  'devětkrát', 'desetkrát', 'jedenáctkrát', 'dvanáctkrát',
];

/** "třikrát", from thirteen up "48krát". */
export const times = (n: number): string => TIMES[n] ?? `${num(n)}krát`;

/** The same without digits: "čtyřicetosmkrát". */
export const timesSpoken = (n: number): string => TIMES[n] ?? `${words(n).replace(/ /g, '')}krát`;

const FIGURES = [
  '', 'jedničk', 'dvojk', 'trojk', 'čtyřk', 'pětk', 'šestk', 'sedmičk', 'osmičk', 'devítk', 'desítk',
  'jedenáctk', 'dvanáctk', 'třináctk', 'čtrnáctk', 'patnáctk',
];

/** Numbers as things: "šestka", accusative "šestku", dative and locative "šestce". */
export function figure(n: number, form: 'nom' | 'acc' | 'gen' | 'dat' = 'nom'): string {
  const stem = FIGURES[n];
  if (!stem) throw new Error(`no noun for ${n}`);
  return form === 'dat' ? `${stem.slice(0, -1)}ce` : stem + { nom: 'a', acc: 'u', gen: 'y' }[form];
}

/** Stems of ordinal numbers; first and third are soft adjectives. */
const ORDINALS = [
  '', 'prvn', 'druh', 'třet', 'čtvrt', 'pát', 'šest', 'sedm', 'osm', 'devát', 'desát', 'jedenáct',
  'dvanáct', 'třináct', 'čtrnáct', 'patnáct', 'šestnáct', 'sedmnáct', 'osmnáct', 'devatenáct', 'dvacát',
];
const HARD = { m: 'ý', f: 'á', n: 'é', genF: 'é', genM: 'ého', locM: 'ém', accF: 'ou' } as const;
const SOFT = { m: 'í', f: 'í', n: 'í', genF: 'í', genM: 'ího', locM: 'ím', accF: 'í' } as const;

/** "pátý" (m), "pátá" (f), "páté" (n, genF), "pátého" (genM), "pátém" (locM), "pátou" (accF); up to 31. */
export function ordinal(n: number, form: keyof typeof HARD = 'm'): string {
  if (n > 20 && n < 32) return [n < 30 ? `dvacát${HARD[form]}` : `třicát${HARD[form]}`, ...(n % 10 ? [ordinal(n % 10, form)] : [])].join(' ');
  const stem = ORDINALS[n];
  if (!stem) throw new Error(`no ordinal for ${n}`);
  return stem + (n === 1 || n === 3 ? SOFT : HARD)[form];
}

/** Months as they stand in a date: "27. října". */
export const MONTHS = 'ledna února března dubna května června července srpna září října listopadu prosince'.split(' ');

/** Names of unit fractions: třetina, třetiny, třetinu… */
const PART_STEMS: Record<number, string> = {
  2: 'polovin',
  3: 'třetin',
  4: 'čtvrtin',
  5: 'pětin',
  6: 'šestin',
  7: 'sedmin',
  8: 'osmin',
  9: 'devítin',
  10: 'desetin',
};

/** "třetina" (nom), "třetinu" (acc), "třetiny" (gen and nominative plural), "třetině" (loc). */
export function fraction(parts: number, form: 'nom' | 'acc' | 'gen' | 'loc' | 'ins' = 'nom'): string {
  const stem = PART_STEMS[parts];
  if (!stem) throw new Error(`no name for 1/${parts}`);
  return stem + { nom: 'a', acc: 'u', gen: 'y', loc: 'ě', ins: 'ou' }[form];
}

/** "jedna třetina", "dvě třetiny", "pět šestin". */
export function fractionOf(filled: number, parts: number): string {
  const stem = PART_STEMS[parts] as string;
  return `${words(filled, 'nom', 'f')} ${stem}${['a', 'y', ''][plural(filled)]}`;
}

// ---------------------------------------------------------------------------------------------
// Prepositions before a number written in digits
// ---------------------------------------------------------------------------------------------

/** The part of a number that is spoken first: 24 begins like 2, 130 like 100. */
function spokenFirst(n: number): number {
  if (n < 20) return n;
  if (n < 100) return Math.floor(n / 10);
  if (n < 200) return 100;
  if (n < 1000) return Math.floor(n / 100);
  return n < 2000 ? 1000 : spokenFirst(Math.floor(n / 1000));
}

/** dva, tři, čtyři, dvanáct, třináct, čtrnáct, sto: hard to say right after v, k, s, z. */
const CLUSTER = new Set([2, 3, 4, 12, 13, 14, 100]);
/** šest, sedm, šestnáct, sedmnáct: also begin with a hiss. */
const HISS = new Set([6, 7, 16, 17]);

/** z 12 ("ze dvanácti") → "ze". */
export const from = (n: number): 'z' | 'ze' =>
  CLUSTER.has(spokenFirst(n)) || HISS.has(spokenFirst(n)) ? 'ze' : 'z';
/** se 3, s 5. */
export const withNum = (n: number): 's' | 'se' =>
  CLUSTER.has(spokenFirst(n)) || HISS.has(spokenFirst(n)) ? 'se' : 's';
/** ve 3 řadách, v 5 řadách. */
export const inNum = (n: number): 'v' | 've' => (CLUSTER.has(spokenFirst(n)) ? 've' : 'v');
/** ke 20, k 15. */
export const toNum = (n: number): 'k' | 'ke' => (CLUSTER.has(spokenFirst(n)) ? 'ke' : 'k');

// ---------------------------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------------------------

/** Words after a number that do not belong to it, so a line may break before them. */
const LOOSE = new Set(
  ('je jsou nebo ale se si na do ze ve ke už by to má mají patří ne ano než jako za od pod nad pak ' +
    'dá dají zbude zbudou zbývá zbývají vyjde bude budou is are and or of in from at').split(' '),
);

/** An expression: digits, □, brackets and operators, from the first number to the last. */
const EXPRESSION = /[(\d□][\d□() \u00A0+−·:=<>]*[\d□)]/g;
const LONG_EXPRESSION = 20;

/** Keeps an expression on one line; a long one may break after "=". */
function glueExpression(expression: string): string {
  if (!/[+−·:=<>]/.test(expression)) return expression;
  const glued = expression.replace(/ /g, NBSP);
  return expression.length > LONG_EXPRESSION ? glued.replace(/=\u00A0/g, '= ') : glued;
}

/** Puts no-break spaces inside expressions, between a number and its noun, and before a dash. */
export function glue(text: string): string {
  return text
    .replace(EXPRESSION, glueExpression)
    .replace(/(\d|□) (?=(\p{L}+))/gu, (match, digit: string, word: string) =>
      (word.length === 1 && !/[mgh]/.test(word)) || LOOSE.has(word) ? match : digit + NBSP,
    )
    // "1 m 20 cm" is one length; an operator stays with the number behind it.
    .replace(/(\d\u00A0(?:km|kg|m|cm|h)) (?=\d+\u00A0(?:m|cm|mm|g|min)(?!\p{L}))/gu, `$1${NBSP}`)
    .replace(/([+−·:]) (?=[\d□(])/g, (match, sign: string, at: number, all: string) =>
      sign === ':' && all[at - 1] !== ' ' ? match : sign + NBSP,
    )
    .replace(/ – /g, `${NBSP}– `);
}

/** Czech typography: `glue`, and no one-letter preposition or conjunction at the end of a line. */
export function typo(text: string): string {
  return glue(text).replace(/(?<=^|[\s(„–])([KkSsVvZzOoUuIiAa]) (?=\S)/g, `$1${NBSP}`);
}
