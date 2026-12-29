import type { Text } from '../learn/types';
import { filled } from './strings';

/** What stands on the screen while a round of world 2 is running. The menus have their own words. */

const s = (cs: string, en: string): Text => ({ cs, en });

export const ROUND_WORDS = {
  loading: s('Třídíme dopisy…', 'Sorting the letters…'),
  upright: s('Otoč obrazovku na šířku. Poletuška potřebuje místo na skok!', 'Turn your screen sideways. The flying squirrel needs room to jump!'),

  nuts: s('Oříšky', 'Nuts'),
  letters: s('Dopisy', 'Letters'),
  stamps: s('Vzácné známky', 'Rare stamps'),
  cones: s('Šišky', 'Cones'),

  jump: s('Skok', 'Jump'),
  throw: s('Hodit šišku', 'Throw a cone'),
  express: s('Expres', 'Express'),

  letterFound: s('Dopis {n} z {all}', 'Letter {n} of {all}'),
  lettersWhole: s('Všechny dopisy!', 'All the letters!'),
  stampFound: s('Vzácná známka!', 'A rare stamp!'),
  stampCount: s('{n} ze 3', '{n} of 3'),
  stampsWhole: s('Všechny tři!', 'All three!'),
  hollow: s('Tajná dutina!', 'A secret hollow!'),

  popUnseen: s('Nikdo tě neviděl!', 'Nobody saw you!'),
  popAway: s('A jsme pryč!', 'We got away!'),
  popNear: s('O chlup!', 'So close!'),
  popOwl: s('Sova minula!', 'The owl missed!'),
  popHit: s('Trefa!', 'Good shot!'),
  popFetch: s('Aport!', 'Fetch!'),
  popTrap: s('Past sklapla naprázdno!', 'The trap snapped at nothing!'),
  popFreed: s('Svoboda!', 'Free again!'),
  popFar: s('{n} m vzduchem!', '{n} m through the air!'),
  popCarry: s('Křikla pomáhá!', 'Křikla helps!'),

  nobodySees: s('Nikdo tě nevidí', 'Nobody can see you'),
  someoneSees: s('Někdo tě zahlédl…', 'Somebody has noticed you…'),
  run: s('Utíkej!', 'Run!'),
  thisWay: s('Tudy!', 'This way!'),
  race: s('Závod!', 'A race!'),

  inNet: s('V síti!', 'In the net!'),
  inTrap: s('Past!', 'A trap!'),
  licked: s('Buřt tě olizuje!', 'Buřt is licking you!'),
  wriggle: s('Vrť sebou!', 'Wriggle!'),

  tipRunKeys: s('Běhej', 'Run'),
  tipRunMouse: s('Ukaž myší, kam má běžet', 'Point the mouse where she should run'),
  tipRunPad: s('Běhej levou páčkou', 'Run with the left stick'),
  tipRunTouch: s('Běhej levým palcem', 'Run with your left thumb'),
  tipJump: s('Skoč', 'Jump'),
  tipJumpMore: s('Čím déle držíš, tím výš.', 'The longer you hold, the higher.'),
  tipGlide: s('Plachti! Ve vzduchu drž', 'Glide! In the air, hold'),
  tipClimb: s('Šplhej! Běž rovnou na kmen.', 'Climb! Run straight at the trunk.'),
  tipThrow: s('Hoď šišku', 'Throw a cone'),
  tipHide: s('Schovej se, a nikdo tě neuvidí.', 'Hide, and nobody will see you.'),
  tipExpress: s('Expres je nabitý!', 'The express is charged!'),
  tipRide: s('To je jízda! Jen zatáčej a skákej.', 'What a ride! Just steer and jump.'),

  howBox: s('Postav se před schránku a skoč', 'Stand in front of a letterbox and jump'),
  howDoor: s('Postav se před dveře a skoč', 'Stand in front of a door and jump'),
  howLog: s('Vyber ANO, nebo NE, a skoč', 'Choose ANO (yes) or NE (no), and jump'),
  howLetters: s('Zamiř na dopis a skoč', 'Aim at a letter and jump'),
  howBoxTouch: s('Ťukni na správnou schránku', 'Tap the right letterbox'),
  howDoorTouch: s('Ťukni na správné dveře', 'Tap the right door'),
  howLogTouch: s('Ťukni na ANO, nebo NE', 'Tap ANO (yes) or NE (no)'),
  howLettersTouch: s('Ťukni na správné dopisy', 'Tap the right letters'),

  pageTitle: s('Dopis bez obálky', 'A letter without an envelope'),
  pageAsk: s('Obálku smyl déšť. Přečti si dopis v klidu, celý. Potom se tě na něj zeptám.', 'The rain has washed the envelope away. Read the whole letter in peace. Then I will ask you about it.'),

  goOn: s('Jdeme dál', 'Keep going'),
  kept: s('Obchůzka na tebe počká. Příště bude pokračovat odsud.', 'The round waits for you. Next time it goes on from here.'),
  restMore: s('Ještě jednu obchůzku', 'One more round'),
} as const satisfies Record<string, Text>;

export type RoundWord = keyof typeof ROUND_WORDS;

/** One of these texts in the present language. */
export const w = (key: RoundWord, values: Record<string, string | number> = {}): string => filled(ROUND_WORDS[key], values);
