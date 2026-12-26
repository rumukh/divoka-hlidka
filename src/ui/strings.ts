import type { Lang, Text } from '../learn/types';

/** Every text of the interface. Tasks, lessons and story lines have their own files. */

const s = (cs: string, en: string): Text => ({ cs, en });

export const STRINGS = {
  title: s('Divoká hlídka', 'Wild Patrol'),
  world: s('Noční křídla', 'Night Wings'),
  loading: s('Rozsvěcíme hvězdy…', 'Lighting the stars…'),
  loadError: s('Něco se nenačetlo. Možná vypadl internet.', 'Something did not load. Maybe the internet is down.'),
  loadAgain: s('Zkusit znovu', 'Try again'),
  upright: s('Otoč obrazovku na šířku. Netopýr potřebuje místo na křídla!', 'Turn your screen sideways. The bat needs room for his wings!'),
  noWebgl: s('Hra potřebuje prohlížeč s podporou WebGL 2.', 'The game needs a browser with WebGL 2.'),
  start: s('Ťukni nebo stiskni mezerník', 'Click or press Space'),

  fly: s('Letíme!', 'Let’s fly!'),
  levels: s('Kam poletíme?', 'Where to?'),
  wardrobe: s('Šatna', 'Wardrobe'),
  stars: s('Hvězdná mapa', 'Star map'),
  parents: s('Pro rodiče', 'For parents'),
  settings: s('Nastavení', 'Settings'),
  back: s('Zpět', 'Back'),
  pilots: s('Kdo dnes letí?', 'Who is flying today?'),
  newPilot: s('Nový netopýr', 'New bat'),
  nameAsk: s('Jak se jmenuje tvůj netopýr?', 'What is your bat called?'),
  nameHint: s('Třeba Blesk, Ušanka nebo tvoje jméno', 'Perhaps Flash, Fluffy, or your own name'),
  nameGo: s('To je ono!', 'That’s it!'),
  nameDefault: s('Blesk', 'Flash'),
  furAsk: s('A jaký má kožíšek?', 'And what colour is its fur?'),
  hello: s('Ahoj, {name}!', 'Hello, {name}!'),
  skip: s('Přeskočit', 'Skip'),
  next: s('Dál', 'Next'),

  locked: s('Nejdřív proleť „{name}“.', 'First fly through “{name}”.'),
  play: s('Vletět', 'Fly in'),
  again: s('Ještě jednou', 'Once more'),
  practises: s('Procvičíš', 'You will practise'),
  moonstones: s('Měsíční kameny', 'Moonstones'),

  pause: s('Přestávka', 'Pause'),
  resume: s('Letíme dál', 'Keep flying'),
  restart: s('Začít znovu', 'Start again'),
  quit: s('Domů', 'Home'),

  hint: s('Nápověda', 'Hint'),
  read: s('Přečti mi to', 'Read it to me'),
  halfway: s('Ano, to je první krok. Ještě jeden zbývá.', 'Yes, that is the first step. One more to go.'),
  solution: s('Řešíme spolu', 'Solving it together'),
  lessonTitle: s('Jak na to?', 'How does it work?'),
  lessonGo: s('Už to umím!', 'Got it!'),
  lessonSkip: s('To už umím', 'I know this'),
  sendEcho: s('Vyšli echo!', 'Send an echo!'),
  left: s('Zbývá {n}', '{n} left'),
  enter: s('Odemknout', 'Unlock'),
  typeKey: s('Napiš číslo a potvrď: Enter', 'Type the number, then press Enter'),
  given: s('Řada', 'Sequence'),

  dash: s('Výpad', 'Dash'),
  echo: s('Echo', 'Echo'),
  turbo: s('Turbo', 'Turbo'),
  tipSteer: s('Zatáčej', 'Steer'),
  tipSteerMouse: s('nebo myší', 'or with the mouse'),
  tipSteerPad: s('levou páčkou', 'with the left stick'),
  tipSteerTouch: s('tahem prstu', 'by dragging your finger'),
  tipAim: s('Zamiř na lucernu a udeř', 'Aim at a lantern and strike'),
  tipGate: s('Zamiř na bránu a proleť', 'Aim at a gate and fly through'),
  tipTouch: s('Ťukni na', 'Tap'),
  tipAimTouch: s('Ťukni na správnou lucernu', 'Tap the right lantern'),
  tipGateTouch: s('Ťukni na správnou bránu', 'Tap the right gate'),
  keySpace: s('mezerník', 'Space'),
  keyShift: s('Shift', 'Shift'),
  keyClick: s('klik', 'click'),
  keyRight: s('pravý klik', 'right click'),
  keyWheel: s('kolečko', 'wheel'),
  keyTap: s('ťuknutí', 'tap'),

  combo: s('Kombo ×{n}', 'Combo ×{n}'),
  streak: s('{n} v řadě!', '{n} in a row!'),
  charged: s('Turbo je nabité!', 'Turbo is charged!'),
  gemFound: s('Měsíční kámen!', 'A moonstone!'),
  starLit: s('Nová hvězda: {name}', 'A new star: {name}'),
  tierUp: s('Postup: {name}!', 'Level up: {name}!'),

  done: s('Hotovo!', 'Done!'),
  medal1: s('Bronz', 'Bronze'),
  medal2: s('Stříbro', 'Silver'),
  medal3: s('Zlato', 'Gold'),
  medal4: s('Platina', 'Platinum'),
  points: s('Body', 'Points'),
  record: s('Nový rekord!', 'A new record!'),
  yes: s('ANO', 'YES'),
  no: s('NE', 'NO'),
  resTasks: s('Úlohy napoprvé', 'Tasks at the first try'),
  resBugs: s('Ulovení komáři', 'Mosquitoes caught'),
  resGems: s('Měsíční kameny', 'Moonstones'),
  resDust: s('Hvězdný prach', 'Stardust'),
  nextLevel: s('Další let', 'Next flight'),
  moonGrows: s('Měsíc zase o kousek dorostl.', 'The moon has grown a little.'),
  moonFull: s('Měsíc je zase celý!', 'The moon is whole again!'),
  restGo: s('Jdu si odpočinout', 'I’ll take a rest'),
  restMore: s('Ještě jeden let', 'One more flight'),

  buy: s('Koupit', 'Buy'),
  wearing: s('Máš na sobě', 'You are wearing it'),
  notEnough: s('Chybí ti ještě {n}', 'You need {n} more'),
  slotFur: s('Kožíšek', 'Fur'),
  slotWings: s('Křídla', 'Wings'),
  slotHat: s('Na hlavu', 'Head'),
  slotNeck: s('Na krk', 'Neck'),
  slotTrail: s('Stopa', 'Trail'),
  needLevel: s('Získáš po letu „{name}“', 'Unlocked by “{name}”'),
  needMedal: s('Zlato v „{name}“', 'Gold in “{name}”'),
  needStars: s('Rozsviť {n} hvězd', 'Light up {n} stars'),
  nothing: s('Nic', 'Nothing'),

  starsInfo: s('Každá správně vyřešená úloha rozsvěcí hvězdy v souhvězdí.', 'Every solved task lights stars in a constellation.'),
  starsCount: s('Svítí {n} z {all} hvězd', '{n} of {all} stars are lit'),

  gateAsk: s('Tahle část je pro dospělé. Kolik je {a} · {b}?', 'This part is for grown-ups. What is {a} × {b}?'),
  parTitle: s('Přehled pro rodiče', 'For parents'),
  parIntro: s(
    'Hra připravuje na úlohy typu přijímací zkoušky na osmileté gymnázium (Matematika 5). Svět „Noční křídla“ učí jejich první stupeň. Obtížnost se sama přizpůsobuje.',
    'The game prepares for the tasks of the entrance exam to eight-year gymnasiums (Matematika 5). The world “Night Wings” teaches their first rung. The difficulty adapts by itself.',
  ),
  parSkill: s('Dovednost', 'Skill'),
  parStage: s('Stupeň', 'Stage'),
  parState: s('Stav', 'State'),
  parRight: s('Napoprvé', 'First try'),
  parTime: s('Čas', 'Time'),
  parUse: s('Procvičovat', 'Practise'),
  parGrade: s('{n}. třída', 'Class {n}'),
  stNew: s('ještě nezkoušeno', 'not tried yet'),
  stLearning: s('učí se', 'learning'),
  stMastered: s('umí', 'knows it'),
  stReview: s('opakuje', 'reviewing'),
  parMax: s('Nejvyšší obtížnost', 'Highest difficulty'),
  parMax1: s('jen základy', 'basics only'),
  parMax2: s('střední', 'medium'),
  parMax3: s('až k přijímačkám', 'towards the exam'),
  parDays: s('Poslední dny', 'Recent days'),
  parDay: s('{min} min, {n} úloh, {p} % napoprvé', '{min} min, {n} tasks, {p} % at the first try'),
  parNoDays: s('Zatím žádný let.', 'No flights yet.'),
  parBackup: s('Uložená hra', 'Saved game'),
  parExport: s('Uložit do souboru', 'Save to a file'),
  parImport: s('Načíst ze souboru', 'Load from a file'),
  parImported: s('Hra je načtená.', 'The game has been loaded.'),
  parBad: s('Tohle není uložená hra Divoké hlídky.', 'This is not a saved game of Wild Patrol.'),
  parDelete: s('Smazat pilota {name}', 'Delete {name}'),
  parDeleteAsk: s('Opravdu smazat všechno, co {name} dokázal(a)?', 'Really delete everything {name} has achieved?'),
  parDeleteYes: s('Ano, smazat', 'Yes, delete'),
  parPrivacy: s(
    'Hra nic neposílá a nepoužívá účty ani reklamy. Postup zůstává v tomto prohlížeči. Čtení úloh nahlas používá hlas prohlížeče: přirozené hlasy v Edge zpracovává online služba Microsoftu, dostává jen text úlohy.',
    'The game sends nothing and has no accounts or ads. Progress stays in this browser. Reading tasks aloud uses the browser’s voice: the natural voices in Edge are processed by a Microsoft online service, which receives only the text of the task.',
  ),
  parRest: s('Připomenout odpočinek po', 'Suggest a rest after'),
  parRestOff: s('nikdy', 'never'),
  parRestMin: s('{n} minutách', '{n} minutes'),

  setLang: s('Jazyk', 'Language'),
  setMusic: s('Hudba', 'Music'),
  setSfx: s('Zvuky', 'Sounds'),
  setVoice: s('Hlasy', 'Voices'),
  setQuality: s('Grafika', 'Graphics'),
  qAuto: s('sama', 'automatic'),
  qLow: s('úsporná', 'low'),
  qMedium: s('střední', 'medium'),
  qHigh: s('vysoká', 'high'),
  qUltra: s('nejvyšší', 'ultra'),
  setGentle: s('Klidnější kamera, bez záblesků', 'Calmer camera, no flashes'),
  setAutoRead: s('Číst úlohy nahlas samo', 'Read tasks aloud by itself'),
  setOnline: s('Přirozený hlas z internetu', 'Natural online voice'),
  noReader: s('Tento prohlížeč neumí číst úlohy nahlas česky. Microsoft Edge to umí.', 'This browser cannot read tasks aloud. Microsoft Edge can.'),
  setFull: s('Celá obrazovka', 'Full screen'),
  setCredits: s(
    'Hlasy ve hře jsou umělé. Hudba, hlasy a obrázky vznikly s pomocí umělé inteligence (ACE-Step 1.5, Azure Speech, Azure OpenAI).',
    'The voices in this game are synthetic. Music, voices and pictures were made with the help of AI (ACE-Step 1.5, Azure Speech, Azure OpenAI).',
  ),
  noSave: s('Prohlížeč teď nedovolí hru ukládat (soukromé okno?).', 'The browser does not allow saving right now (private window?).'),
} as const satisfies Record<string, Text>;

export type StringKey = keyof typeof STRINGS;

let current: Lang = 'cs';

export function setLang(lang: Lang): void {
  current = lang;
  document.documentElement.lang = lang;
}

export function lang(): Lang {
  return current;
}

/** A text of the interface with `{places}` filled in. */
export function t(key: StringKey, values: Record<string, string | number> = {}): string {
  return STRINGS[key][current].replace(/\{(\w+)\}/g, (whole, name: string) => (name in values ? String(values[name]) : whole));
}

/** A text from the game data in the present language. */
export function tr(text: Text): string {
  return text[current];
}

/** Numbers with a thin space between thousands, as Czech schools write them. */
export function number(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00a0');
}
