/**
 * Turns the text of a task into something a text-to-speech voice reads correctly: operators and
 * units become words, times are read as times, and Czech numbers are written out in the right case
 * and gender ("ze 12 žab" → "ze dvanácti žab", "2 žáby" → "dvě žáby"). A word with a letter missing is
 * read whole, as in a dictation, and single letters get their names.
 */

import { MONTHS, NOUNS, UNITS, ordinal, plural, timesSpoken, words } from './czech';
import type { Case, Gender, Noun, Unit } from './czech';
import { wordsEn } from './english';
import { CAPITALS_SPOKEN } from './post-words';
import type { Lang } from './types';
import { WORDS, full } from './words';

interface Token {
  text: string;
  /** Preceded by a space. */
  space: boolean;
}

/** A time, a number, a word (with an apostrophe or a hyphen inside), or a single mark. */
const TOKEN = /\d{1,2}:\d{2}(?!\d)|\d+|\p{L}+(?:['’-]\p{L}+)*|[^\s\p{L}\d]/gu;

function tokenize(text: string): Token[] {
  const clean = text
    .replace(/\u00A0/g, ' ')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1')
    .replace(/[„“”"]/g, '')
    .replace(/ [–—] /g, ', ');
  const tokens: Token[] = [];
  for (const match of clean.matchAll(TOKEN)) {
    const before = clean[match.index - 1];
    tokens.push({ text: match[0], space: before === undefined || /\s/.test(before) });
  }
  return tokens;
}

const isNumber = (token: Token | undefined): boolean => !!token && /^\d+$/.test(token.text);
const isWord = (token: Token | undefined): boolean => !!token && /^\p{L}/u.test(token.text);
const isUnit = (token: Token | undefined): token is Token & { text: Unit } =>
  !!token && token.space && Object.hasOwn(UNITS, token.text);

/** Collects words; punctuation sticks to the word before it. */
class Sentence {
  private out = '';

  add(text: string): void {
    this.out += this.out === '' ? text : ` ${text}`;
  }

  punctuation(mark: string): void {
    if (this.out !== '' && !/[,.;:!?…]$/.test(this.out)) this.out += mark;
    else if (/[.!?…]/.test(mark)) this.out = this.out.replace(/[,;:]$/, '') + mark;
  }

  toString(): string {
    return this.out;
  }
}

/** Division has a space on both sides ("28 : 4"); a colon in prose has one only behind it. */
const isDivision = (tokens: Token[], i: number): boolean =>
  tokens[i]?.text === ':' && tokens[i]?.space === true && tokens[i + 1]?.space === true;

// ---------------------------------------------------------------------------------------------
// Czech
// ---------------------------------------------------------------------------------------------

const PREPOSITIONS: Record<string, Case> = {
  z: 'gen', ze: 'gen', od: 'gen', do: 'gen', bez: 'gen', u: 'gen', kolem: 'gen', místo: 'gen',
  k: 'dat', ke: 'dat', proti: 'dat',
  s: 'ins', se: 'ins',
  po: 'loc', při: 'loc',
};
/** After these a thing in the feminine changes its form: za jednu hodinu, stojí jednu korunu. */
const ACCUSATIVE = new Set(
  'v ve za na o přes stojí trvá má mají zaplatí dostane každou letí měří váží'.split(' '),
);

const OPERATORS: Record<string, string> = {
  '+': 'plus',
  '−': 'minus',
  '·': 'krát',
  '=': 'rovná se',
  '<': 'je menší než',
  '>': 'je větší než',
};

/** Forms of the unit words that `UNITS` does not carry. */
const UNIT_ENDINGS: Record<'mi' | 'f', Record<'gen' | 'dat' | 'loc' | 'ins', [string, string]>> = {
  mi: { gen: ['u', 'ů'], dat: ['u', 'ům'], loc: ['u', 'ech'], ins: ['em', 'y'] },
  f: { gen: ['y', ''], dat: ['ě', 'ám'], loc: ['ě', 'ách'], ins: ['ou', 'ami'] },
};

function unitForm(unit: Unit, n: number, kase: Case): string {
  const thing: Noun = UNITS[unit];
  if (kase === 'nom' || kase === 'acc') return thing[kase][plural(n)];
  const gender = thing.gender === 'f' ? 'f' : 'mi';
  const stem = gender === 'f' ? thing.nom[0].slice(0, -1) : thing.nom[0];
  const ending = UNIT_ENDINGS[gender][kase][n === 1 ? 0 : 1];
  return stem + (ending === 'ě' && stem.endsWith('n') ? 'ě' : ending);
}

interface Reading {
  gender: Gender;
  /** What the form of the noun says about the case; the preposition decides the rest. */
  kase(n: number): Case | undefined;
}

const LEXICON: ReadonlyMap<string, Reading> = (() => {
  const map = new Map<string, Reading>();
  for (const thing of [...Object.values(NOUNS), ...Object.values(UNITS)] as Noun[]) {
    const forms = new Set([...thing.nom, ...thing.acc, thing.loc]);
    for (const form of forms) {
      if (map.has(form)) continue;
      map.set(form, {
        gender: thing.gender,
        kase(n) {
          if (form === thing.loc) return 'loc';
          const group = plural(n);
          if (group !== 2 && form === thing.nom[2] && form !== thing.nom[group]) return 'gen';
          return form === thing.acc[group] && form !== thing.nom[group] ? 'acc' : undefined;
        },
      });
    }
  }
  return map;
})();

/** The noun counted by the number at `i`: the next word, or the one after an adjective. */
function counted(tokens: Token[], i: number): Reading | undefined {
  for (let j = i + 1; j <= i + 2 && isWord(tokens[j]); j++) {
    const reading = LEXICON.get((tokens[j] as Token).text);
    if (reading) return reading;
  }
  return undefined;
}

/** In "porovnej to se 3 000 g" the word "se" is a preposition, in "kolikrát se 9 vejde" it belongs to the verb. */
const isPronoun = (tokens: Token[], i: number): boolean =>
  tokens[i]?.text.toLowerCase() === 'se' && !/^(?:to|ho|ji|je|spolu|porovn\p{L}*)$/iu.test(tokens[i - 1]?.text ?? '');

/** "Dělí 12 komárů mezi 4 kamarády", but "mezi čtyřmi lampiony jsou 3 mezery". */
const isSharing = (tokens: Token[]): boolean => tokens.some(({ text }) => /^(?:roz)?děl|^rozdá/i.test(text));

function clock(time: string, kase: Case): string {
  const [hour, minute] = time.split(':').map(Number) as [number, number];
  const hours = `${words(hour, kase, 'f')} ${unitForm('h', hour, kase)}`;
  return minute === 0 ? hours : `${hours} ${words(minute, kase, 'f')} ${unitForm('min', minute, kase)}`;
}

function ordinalForm(next: string): Parameters<typeof ordinal>[1] {
  if (next === 'pádě') return 'locM';
  if (/(?:ě|y|e)$/.test(next)) return 'genF';
  if (/u$/.test(next)) return 'accF';
  if (/(?:i|ém)$/.test(next)) return 'locM';
  return next.endsWith('a') ? 'f' : 'm';
}

/** "27. října", and the first number of "od 23. do 30. září". */
const isDate = (tokens: Token[], i: number): boolean =>
  tokens[i + 1]?.text === '.' && (MONTHS.includes(tokens[i + 2]?.text ?? '') || (tokens[i + 2]?.text === 'do' && isNumber(tokens[i + 3]) && isDate(tokens, i + 3)));

/** What a word with a gap sounds like. The missing letters sound the same whichever is right. */
const WHOLE: ReadonlyMap<string, string> = new Map([
  ...CAPITALS_SPOKEN,
  ...[...WORDS.sentences, ...WORDS.spelled].flatMap((gap): [string, string][] => {
    const { test = '', l } = gap;
    const at = test.lastIndexOf(l);
    return [[gap.w, full(gap)], ...(at < 0 ? [] : [[`${test.slice(0, at)}_${test.slice(at + l.length)}`, test] as [string, string]])];
  }),
]);

const LETTERS: Record<string, string> = {
  b: 'bé', c: 'cé', č: 'čé', d: 'dé', ď: 'ďé', f: 'ef', h: 'há', ch: 'chá', j: 'jé', k: 'ká', l: 'el', m: 'em', n: 'en', ň: 'eň', p: 'pé', r: 'er', ř: 'eř', s: 'es', š: 'eš', t: 'té', ť: 'ťé', v: 'vé', z: 'zet', ž: 'žet',
  i: 'měkké i', í: 'dlouhé měkké i', y: 'ypsilon', ý: 'dlouhé ypsilon', ú: 'dlouhé u s čárkou', ů: 'u s kroužkem', ě: 'e s háčkem',
};

/** The name of a letter, or nothing when the token is a word: "v lese", "i když". */
function letterName(tokens: Token[], i: number): string | undefined {
  const { text } = tokens[i] as Token;
  const name = LETTERS[text.toLowerCase()];
  if (!name) return undefined;
  if (/^[yýíúůě]$/.test(text)) return name;
  const next = tokens[i + 1]?.text;
  const alone = next === undefined || /^[.,;:!?…]$/.test(next) || (text === 'i' && next === 'nebo' && tokens[i + 2]?.text === 'í');
  if (alone) return name;
  // A capital in the middle of a sentence is a letter, at its beginning it is mostly a preposition.
  const starts = i === 0 || /^[.!?…:]$/.test(tokens[i - 1]?.text ?? '');
  return /^\p{Lu}/u.test(text) && (!starts || next === 'je') ? name : undefined;
}

/** Words that are followed by the name of a point or a line. */
const LINES = /^(?:bod(?:u|ě|em|y|ů|ech|ům)?|(?:polo)?přím\p{L}+|úseč\p{L}+|střed\p{L}*)$/iu;
/** Up to three points, or a line; without the letters that are Czech words. */
const NAME = /^(?:[A-Z]{1,3}|[e-hl-np-rt])$/;
const NAMES: Record<string, string> = { ...LETTERS, a: 'á', e: 'é', g: 'gé', q: 'kvé', x: 'iks' };

/** "bod A", "úsečka KL", "přímky p a q": letter by letter. */
function pointName(tokens: Token[], i: number): string | undefined {
  const at = (j: number): string => tokens[j]?.text ?? '';
  if (!NAME.test(at(i))) return undefined;
  let j = i - 1;
  while (NAME.test(at(j)) || /^[ai,]$/.test(at(j))) j--;
  return LINES.test(at(j)) ? [...at(i).toLowerCase()].map((letter) => NAMES[letter]).join(' ') : undefined;
}

function speakCzech(text: string): string {
  const tokens = tokenize(text.replace(/\p{L}*_\p{L}*/gu, (gap) => WHOLE.get(gap) ?? gap.replace('_', '')));
  const out = new Sentence();
  /** Open brackets: true for one inside an expression. */
  const brackets: boolean[] = [];
  /** Case of the number before, for "1 m 20 cm" and "mezi 40 a 50". */
  let carried: Case | undefined;

  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] as Token;
    const previous = tokens[i - 1];
    const next = tokens[i + 1];
    const word = token.text;

    if (/^\d/.test(word)) {
      const before = previous?.text.toLowerCase() ?? '';
      let kase: Case | undefined = isPronoun(tokens, i - 1) ? undefined : PREPOSITIONS[before];
      if (before === 'mezi') kase = next?.text !== 'a' && isSharing(tokens.slice(0, i)) ? 'acc' : 'ins';
      if (isDivision(tokens, i - 1)) kase = 'ins';
      if (!kase && carried && (before === 'a' || isUnit(previous))) kase = carried;

      if (word.includes(':')) {
        kase ??= ACCUSATIVE.has(before) ? 'acc' : 'nom';
        out.add(clock(word, kase));
        carried = kase;
        continue;
      }

      const n = Number(word);
      if (next && !next.space && (next.text === 'krát' || next.text === '×')) {
        out.add(timesSpoken(n));
        i++;
        continue;
      }
      if (n >= 1 && n <= 31 && isDate(tokens, i)) {
        out.add(ordinal(n, 'genM'));
        i++;
        continue;
      }
      if (next?.text === '.' && n >= 1 && n <= 12 && /^\p{Ll}/u.test(tokens[i + 2]?.text ?? '')) {
        out.add(ordinal(n, ordinalForm((tokens[i + 2] as Token).text)));
        i++;
        continue;
      }
      if (isUnit(next)) {
        // "o 5 cm", "za 1 h": only feminine words change in the accusative.
        kase ??= ACCUSATIVE.has(before) ? 'acc' : 'nom';
        out.add(`${words(n, kase, UNITS[next.text].gender)} ${unitForm(next.text, n, kase)}`);
        carried = kase;
        i++;
        continue;
      }
      const thing = counted(tokens, i);
      kase = thing?.kase(n) ?? kase ?? 'nom';
      if (kase === 'loc' && !thing && before !== 'po' && before !== 'při') kase = 'nom';
      // A bare 1 is counted as "jedna".
      out.add(words(n, kase, thing?.gender ?? (n === 1 ? 'f' : 'mi')));
      carried = kase;
      continue;
    }

    if (word === '□') {
      out.add(isDivision(tokens, i - 1) ? 'kolika' : 'kolik');
      if (isUnit(next)) {
        out.add(UNITS[next.text].nom[2]);
        i++;
      }
      continue;
    }

    if (isWord(token)) {
      if (word !== 'a') carried = undefined;
      out.add(pointName(tokens, i) ?? letterName(tokens, i) ?? (word === 'ANO' || word === 'NE' ? word.toLowerCase() : word));
      continue;
    }

    if (Object.hasOwn(OPERATORS, word)) {
      out.add(OPERATORS[word] as string);
    } else if (isDivision(tokens, i)) {
      out.add('děleno');
    } else if (word === '(') {
      const math = isNumber(next) || next?.text === '□' || next?.text === '(';
      brackets.push(math);
      if (math) out.add('závorka');
      else out.punctuation(',');
    } else if (word === ')') {
      if (brackets.pop()) {
        out.punctuation(',');
        out.add('konec závorky');
        if (next && !/^[.,!?]$/.test(next.text)) out.punctuation(',');
      } else if (next && !/^[.,!?]$/.test(next.text)) out.punctuation(',');
    } else if (/^[,.;:!?…]$/.test(word)) {
      out.punctuation(word);
    }
    if (word !== ',') carried = undefined;
  }
  return out.toString();
}

// ---------------------------------------------------------------------------------------------
// English
// ---------------------------------------------------------------------------------------------

const OPERATORS_EN: Record<string, string> = {
  '+': 'plus',
  '−': 'minus',
  '·': 'times',
  '=': 'equals',
  '<': 'is less than',
  '>': 'is greater than',
};

function speakEnglish(text: string): string {
  const tokens = tokenize(text);
  const out = new Sentence();
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i] as Token;
    const next = tokens[i + 1];
    const word = token.text;
    if (isNumber(token)) {
      if (next && !next.space && next.text === '×') {
        out.add(`${wordsEn(Number(word))} times`);
        i++;
      } else if (isUnit(next)) {
        out.add(`${word} ${UNITS[next.text].en[word === '1' ? 0 : 1]}`);
        i++;
      } else out.add(word);
    } else if (word === '□') {
      if (isUnit(next)) {
        out.add(`how many ${UNITS[next.text].en[1]}`);
        i++;
      } else out.add('what');
    } else if (Object.hasOwn(OPERATORS_EN, word)) {
      out.add(OPERATORS_EN[word] as string);
    } else if (isDivision(tokens, i)) {
      out.add('divided by');
    } else if (word === '(' || word === ')') {
      const math = word === '(' ? isNumber(next) || next?.text === '□' : /[\d□]/.test(tokens[i - 1]?.text ?? '');
      if (math) out.add(word === '(' ? 'open bracket' : 'close bracket');
      else if (word === '(' || (next && !/[.,!?]/.test(next.text))) out.punctuation(',');
    } else if (/^[,.;:!?…]$/.test(word)) {
      out.punctuation(word);
    } else {
      out.add(word);
    }
  }
  return out.toString();
}

/** What the read-aloud voice should be given for `text`. */
export function toSpeech(text: string, lang: Lang): string {
  return lang === 'cs' ? speakCzech(text) : speakEnglish(text);
}
