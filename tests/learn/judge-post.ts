/**
 * How the second reader would answer the Czech tasks of world 2. Words and sentences are looked up in what the reader
 * wrote; what follows from it about cases, persons and commas is worked out here once more, apart from the generators.
 */

import type { PickTask, Task } from '../../src/learn/types';
import { must } from './checks';
import { knows, reader, readerOn, readerSays } from './second-reader';
import { plain } from './truth';

export interface Verdict {
  /** Is this label right? */
  fits?: (label: string) => boolean;
  /** Is this statement true? */
  truth?: boolean;
}

/** A task as it can be read: its question, and what stands on the card. */
interface Seen {
  task: Task;
  prompt: string;
  paper: string;
  below: string | undefined;
  /** The paper without the stars around its marked word. */
  sentence: string;
}

const quoted = (text: string): string => /„([^“]+)“/.exec(text)?.[1] ?? '';
/** A long answer stands on the card, and its lantern has only a letter. */
const long = (task: Task, label: string): string => plain((task as PickTask).options.find((option) => option.label === label)?.text?.cs ?? label);
/** The statement claims it, or a label does. */
const claimed = ({ task }: Seen, said: string | undefined, right: (answer: string) => boolean): Verdict => (task.mechanic === 'tunnel' ? { truth: right(said ?? '') } : { fits: (label) => right(long(task, label)) });

/** Words as they stand in a question, and what the reader calls them. */
const NAMES: Record<string, string> = {
  jednotném: 'jednotné', množném: 'množné', minulém: 'minulý', přítomném: 'přítomný', budoucím: 'budoucí',
  mužský: 'ten', mužského: 'ten', ženský: 'ta', ženského: 'ta', střední: 'to', středního: 'to',
};
const named = (word: string | undefined): string | undefined => (word === undefined ? undefined : NAMES[word]);
const numberIn = (prompt: string): string | undefined => named(/v (\S+) čísle/.exec(prompt)?.[1]);
const tenseIn = (prompt: string): string | undefined => named(/v (\S+) čase/.exec(prompt)?.[1]);
const genderIn = (prompt: string): string | undefined => named(/rodu (\p{L}+)[.?]/u.exec(prompt)?.[1]);
const caseIn = (prompt: string): string | undefined => /(\d)\. pád/.exec(prompt)?.[1];
const personIn = (prompt: string): string | undefined => /(\d)\. osob/.exec(prompt)?.[1];

// ---------------------------------------------------------------------------------------------
// Capital letters
// ---------------------------------------------------------------------------------------------

function capitals({ task, prompt, paper }: Seen): Verdict {
  if (/^Která dvě písmena chybí/.test(prompt)) return { fits: (label) => label === reader(`capitals/${paper}`) };
  const [, size, letter = ''] = /(velké|malé) (?:písmeno|(\p{L}+))/u.exec(prompt) as RegExpExecArray;
  if (letter) must((letter !== letter.toLowerCase()) === (size === 'velké'), `${letter} is not ${size}`);
  if (paper.includes(' ')) return { truth: readerSays(`capitals/${paper}`).split(', ')[/druhé mezery/.test(prompt) ? 1 : 0] === letter };
  return task.mechanic === 'tunnel' ? { truth: reader(`capital/${paper}`) === size } : { fits: (label) => reader(`capital/${label}`) === size };
}

// ---------------------------------------------------------------------------------------------
// Nouns
// ---------------------------------------------------------------------------------------------

/** What the reader wrote for a noun: a cell for each case, "lese/lesu" where both are right. */
const TABLES = readerOn('forms').map(([name, cells]) => ({ many: name.endsWith('množné'), cells: (cells as string[]).map((cell) => cell.split('/')) }));
const answers = (label: string, kase: string, many?: boolean): boolean => TABLES.some((table) => (many === undefined || table.many === many) && table.cells[Number(kase) - 1]?.includes(label));
/** "bez koho, čeho": the first of the two questions tells the case. */
const caseOf = (question: string): string => readerSays(`question/${question.replace(/,.*|\?$/g, '')}?`);

const PHRASES = [/^to (?:je|jsou) /, /^bez /, /^(?:ke?|patří) /, /^vidím /, /!$/, /^o /, /^se? /];
/** The little word in front of the noun, or the exclamation mark behind it, decides the case. */
function caseOfPhrase({ paper, below }: Seen): string {
  const kase = String(PHRASES.findIndex((pattern) => pattern.test(paper)) + 1);
  must(answers(/\*(.+)\*/.exec(paper)?.[1]?.toLowerCase() as string, kase), `"${paper}" is not in case ${kase}`);
  if (below) must(caseOf(below) === kase, `"${below}" does not ask for "${paper}"`);
  return kase;
}
const SHORT_QUESTIONS: Record<string, string> = { 'kdo, co?': '1', 'koho, čeho?': '2', 'komu, čemu?': '3', 'koho, co?': '4', 'kom, čem?': '6', 'kým, čím?': '7' };

function nouns(seen: Seen): Verdict {
  const { task, prompt, paper, sentence } = seen;
  const inCase = (kase: string): Verdict => claimed(seen, caseIn(prompt), (said) => (caseIn(said) ?? said) === kase);

  if (knows(`noun/${sentence}`)) {
    const [kase, number, gender] = readerSays(`noun/${sentence}`).split(', ') as [string, string, string];
    if (/^Co platí/.test(prompt)) return { fits: (label) => long(task, label) === `${kase}, číslo ${number}, rod ${gender}` };
    if (/rodu/.test(prompt)) return claimed(seen, genderIn(prompt), (said) => (named(said) ?? said) === named(gender));
    return numberIn(prompt) ? { truth: numberIn(prompt) === number } : inCase(caseIn(kase) as string);
  }
  if (paper) {
    const kase = caseOfPhrase(seen);
    return /^Na kterou otázku/.test(prompt) ? { fits: (label) => SHORT_QUESTIONS[label] === kase } : inCase(kase);
  }

  // Gender and number of a word.
  const word = quoted(prompt);
  if (/patří před/.test(prompt)) return { fits: (label) => label === reader(`gender/${word}`) };
  if (/^Jakého rodu/.test(prompt)) return { fits: (label) => named(label) === reader(`gender/${word}`) };
  const gender = genderIn(prompt);
  if (gender) return word ? { truth: reader(`gender/${word}`) === gender } : { fits: (label) => reader(`gender/${label}`) === gender };
  const number = numberIn(prompt);
  if (number) return word ? { truth: reader(`number/${word}`) === number } : { fits: (label) => reader(`number/${label}`) === number };

  // The questions of the cases, and the forms that answer them.
  const asks = /otázku (.+?)(?:\?|\.$| odpovídá)/.exec(prompt)?.[1];
  if (/^Který pád použiješ|^Když na někoho voláme/.test(prompt)) return inCase(readerSays('question/voláme'));
  if (/^Který pád odpovídá|^Na otázku/.test(prompt)) return inCase(caseOf(asks as string));
  const kase = /^Jak zavoláš/.test(prompt) ? readerSays('question/voláme') : asks ? caseOf(asks) : (caseIn(prompt) as string);
  if (task.mechanic === 'hunt') return { fits: (label) => answers(label, kase, /množného/.test(prompt) || undefined) };
  // Three forms of one noun stand side by side.
  const labels = (task as PickTask).options.map(({ label }) => label);
  const own = TABLES.filter(({ cells }) => labels.every((label) => cells.flat().includes(label)));
  return { fits: (label) => own.some(({ cells }) => cells[Number(kase) - 1]?.includes(label)) };
}

// ---------------------------------------------------------------------------------------------
// Verbs
// ---------------------------------------------------------------------------------------------

/** "nesu neseš nese neseme nesete nesou" */
const ROWS = readerOn('persons').map(([, forms]) => (forms as string).split(' '));
interface Form {
  person?: string | undefined;
  number?: string | undefined;
  tense?: string | undefined;
}
function formOf(verb: string): Form {
  const row = ROWS.find((forms) => forms.includes(verb)) ?? [];
  const at = row.indexOf(verb);
  must(at >= 0, `the second reader does not know "${verb}"`);
  // "Letí" is said of one and of many.
  return { person: String((at % 3) + 1), number: row.lastIndexOf(verb) > at ? undefined : at < 3 ? 'jednotné' : 'množné' };
}
const wordsIn = (text: string): string[] => text.toLowerCase().match(/\p{L}+/gu) ?? [];
/** The verb stands alone, or it was marked in a sentence. */
const tenseOf = (verb: string): string | undefined =>
  knows(`tense/${verb}`) ? readerSays(`tense/${verb}`) : (readerOn('tense').find(([sentence]) => /[.!?]$/.test(sentence) && wordsIn(sentence).includes(verb))?.[1] as string | undefined);
function isInfinitive(verb: string): boolean {
  if (knows(`infinitive/${verb}`)) return reader(`infinitive/${verb}`) === 'ANO';
  if (readerOn('verb').some(([sentence, answer]) => answer === 'neurčitek' && wordsIn(sentence).includes(verb))) return true;
  must(tenseOf(verb) !== undefined || ROWS.some((forms) => forms.includes(verb)), `the second reader does not know "${verb}"`);
  return false;
}

function verbs(seen: Seen): Verdict {
  const { task, prompt, paper, sentence } = seen;
  const word = quoted(prompt);
  /** What is claimed about one verb, or asked about it. */
  const about = ({ person, number, tense }: Form): Verdict => {
    if (/^Co platí/.test(prompt)) return { fits: (label) => long(task, label) === [`${person}. osoba`, `číslo ${number}`, ...(tense ? [`čas ${tense}`] : [])].join(', ') };
    if (/osob/.test(prompt)) return claimed(seen, personIn(prompt), (said) => (personIn(said) ?? said) === person);
    if (/čísle/.test(prompt)) return { truth: numberIn(prompt) === number };
    return claimed(seen, tenseIn(prompt), (said) => said.replace(/^čas /, '') === (tense ?? 'neurčitek'));
  };
  if (knows(`verb/${sentence}`)) {
    const [first = '', number, tense] = readerSays(`verb/${sentence}`).split(', ');
    if (/neurčitek\.$/.test(prompt)) return { truth: first === 'neurčitek' };
    return about({ person: personIn(first), number, tense });
  }
  if (paper) return about({ tense: readerSays(`tense/${sentence}`) });
  if (/neurčit/.test(prompt)) return { fits: isInfinitive };
  if (/čase/.test(prompt)) return word ? about({ tense: tenseOf(word) }) : { fits: (label) => tenseOf(label) === tenseIn(prompt) };
  if (word) return about(formOf(word));
  return { fits: (label) => (personIn(prompt) ? formOf(label).person === personIn(prompt) : formOf(label).number === numberIn(prompt)) };
}

// ---------------------------------------------------------------------------------------------
// Sentences
// ---------------------------------------------------------------------------------------------

function sentences(seen: Seen): Verdict {
  const { task, prompt, paper } = seen;
  if (/čárka/.test(prompt)) {
    const [first, second] = readerSays(`commas/${paper}`).split(' ').map((each) => each === 'ano');
    if (task.mechanic === 'tunnel') return { truth: first === true };
    const place = first ? (second ? 'do obou' : 'do první') : second ? 'do druhé' : 'nikam';
    return { fits: (label) => label === place };
  }
  if (/spojka/.test(prompt)) return claimed(seen, quoted(prompt), (said) => (reader(`join/${paper}`) as string[]).includes(said));
  if (/^Z kolika vět/.test(prompt)) return { fits: (label) => label.split(' ')[0] === reader(`clauses/${paper}`) };
  const isWanted = (sentence: string): boolean => {
    if (/souvětí|jednoduchá/.test(prompt)) return Number(reader(`clauses/${sentence}`)) > 1 === /souvětí/.test(prompt);
    return reader(`wants/${sentence}`) === /(\p{L}+)[.?]$/u.exec(prompt)?.[1];
  };
  if (task.mechanic === 'gates') return { fits: (label) => label === reader(`wants/${paper}`) };
  return task.mechanic === 'tunnel' ? { truth: isWanted(paper) } : { fits: (label) => isWanted(long(task, label)) };
}

const JUDGES: Record<string, (seen: Seen) => Verdict> = { 'spell.capitals': capitals, 'grammar.noun': nouns, 'grammar.verb': verbs, 'grammar.sentence': sentences };
export function judgePost(task: Task): Verdict | undefined {
  const [paper = '', below] = task.figure?.kind === 'paper' ? task.figure.lines.map(plain) : [];
  return JUDGES[task.skill]?.({ task, prompt: plain(task.prompt.cs), paper, below, sentence: paper.replace(/\*/g, '') });
}
