/**
 * Writes content/post-words.json: the words and sentences of `source-post.mjs`, as the game reads them.
 *   node tools/czech/build-post.mjs
 * Run `check.py` afterwards.
 */
import { writeFileSync } from 'node:fs';

import * as source from './source-post.mjs';

const OUT = new URL('../../content/post-words.json', import.meta.url);

const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);
const words = (text) => text.split(/\s+/).filter(Boolean);
const cells = (line) => line.split(' | ').map((cell) => cell.trim());
const must = (condition, message) => {
  if (!condition) throw new Error(message);
};
const inside = (line) => [...line.matchAll(/\[([^[\]]*)\]/g)].map(([, text]) => text);
/** "k [lesu]" → "k *lesu*" */
const mark = (line) => line.replace(/\[([^[\]]+)\]/g, '*$1*');
const number = { j: 'one', m: 'many' };
/** What goes wrong comes back by its name, so a name can stand for one thing only. */
const unique = (list, what) => must(new Set(list).size === list.length, `${what} twice: ${list.filter((each, i) => list.indexOf(each) !== i)}`);
const markedIn = (list) => list.map(({ s }) => /\*(.+)\*/.exec(s)[1].toLowerCase());

// ------------------------------------------------------------------------------ capital letters

const SMALL = new Set(['plain', 'common', 'adj', 'kin', 'day', 'month', 'time', 'speech', 'thing', 'ground']);
const isBig = (letter) => letter !== letter.toLowerCase();

const names = Object.entries(source.NAMES).flatMap(([tier, kinds]) =>
  Object.entries(kinds).flatMap(([kind, list]) =>
    words(list).map((word) => {
      must(word.length <= 9 && isBig(word[0]) !== SMALL.has(kind), `${word} is no ${kind} for a lantern`);
      return { w: `_${word.slice(1)}`, l: word[0], kind, tier: Number(tier) };
    }),
  ),
);
const pairs = Object.entries(source.PAIRS).flatMap(([tier, text]) =>
  lines(text).map((line) => {
    const [sentence, kinds] = cells(line);
    const letters = inside(sentence);
    const both = words(kinds);
    must(letters.length === 2 && both.length === 2 && !sentence.startsWith('['), `two gaps, and none at the beginning: ${line}`);
    letters.forEach((letter, i) => must(letter.length === 1 && isBig(letter) !== SMALL.has(both[i]), `${letter} is no ${both[i]}: ${line}`));
    return { s: sentence.replace(/\[.\]/g, '_'), l: letters, kinds: both, tier: Number(tier) };
  }),
);

unique([...names.map(({ w, l }) => w.replace('_', l)), ...pairs.map(({ s }) => s)], 'a name');

// ---------------------------------------------------------------------------------------- nouns

const genders = Object.fromEntries(Object.entries(source.GENDERS).map(([g, list]) => [g, words(list)]));
for (const word of Object.values(genders).flat()) must(word.length <= 9, `${word} is too long for a lantern`);
const forms = lines(source.FORMS).map((line) => {
  const [name, one, many, more] = cells(line);
  const [w, g] = words(name);
  const flags = words(more);
  const [sg, pl] = [words(one), words(many)];
  must(sg.length === 7 && pl.length === 7 && sg[0] === w && ['ma', 'mi', 'f', 'n'].includes(g), `seven cases twice: ${line}`);
  const also = Object.entries(source.ALSO).flatMap(([kase, list]) => words(list).filter((form) => sg.includes(form) || pl.includes(form)).map((form) => [form, Number(kase)]));
  return { w, g, who: flags.includes('kdo'), ...(flags.includes('se') ? { se: true } : {}), ...(flags.includes('ke') ? { ke: true } : {}), sg, pl, ...(also.length > 0 ? { also } : {}) };
});
const trios = lines(source.TRIOS).map(words);
for (const trio of trios) must(trio.length === 3 && trio.every((word) => word.length <= 9), `three short words: ${trio}`);
const inSentences = lines(source.NOUNS_IN_SENTENCES).map((line) => {
  const [sentence, what] = cells(line);
  const [kase, count, g, who] = words(what);
  must(inside(sentence).length === 1 && /^[1-7]$/.test(kase) && number[count] && 'mfn'.includes(g) && /^kdo|co$/.test(who), `one noun and its form: ${line}`);
  return { s: mark(sentence), kase: Number(kase), number: number[count], g, who: who === 'kdo' };
});

unique([...new Set([...Object.values(genders).flat(), ...trios.flat()]), ...markedIn(inSentences)], 'a noun');

// ---------------------------------------------------------------------------------------- verbs

const times = lines(source.TIMES).map((line) => {
  const [past, now, later] = words(line);
  must([past, now, later].every((word) => word?.length <= 9), `three short verbs: ${line}`);
  return { past, now, later };
});
const persons = lines(source.PERSONS).map((line) => {
  const [inf, list] = cells(line);
  must(words(list).length === 6 && words(list).every((word) => word.length <= 9), `six short forms: ${line}`);
  return { inf, forms: words(list) };
});
const tenses = lines(source.TENSES).map((line) => {
  const [sentence, time] = cells(line);
  must(inside(sentence).length === 1 && inside(sentence)[0].length <= 9 && ['past', 'now', 'later'].includes(time), `one short verb and its tense: ${line}`);
  return { s: mark(sentence), time };
});
const verbs = lines(source.VERBS_IN_SENTENCES).map((line) => {
  const [sentence, what] = cells(line);
  must(inside(sentence).length === 1, `one verb: ${line}`);
  if (what === 'inf') return { s: mark(sentence), inf: true };
  const [person, count, time] = words(what);
  must(/^[123]$/.test(person) && number[count] && ['past', 'now', 'later'].includes(time), `person, number and tense: ${line}`);
  return { s: mark(sentence), person: Number(person), number: number[count], time };
});

const twoWords = Object.fromEntries(Object.entries(source.TWO_WORDS).map(([time, list]) => [time, list.split(', ')]));
for (const label of Object.values(twoWords).flat()) must(label.length <= 9 && words(label).length === 2, `two short words: ${label}`);
const infinitives = words(source.INFINITIVES);
unique([...times.flatMap((verb) => Object.values(verb)), ...Object.values(twoWords).flat(), ...infinitives, ...markedIn(tenses), ...markedIn(verbs)], 'a verb');

// ------------------------------------------------------------------------------------ sentences

const kinds = Object.entries(source.KINDS).flatMap(([kind, text]) =>
  lines(text).map((s) => {
    must(s.length <= 40, `too long for a card: ${s}`);
    return { s, kind };
  }),
);
const clauses = lines(source.CLAUSES).map((line) => ({ s: mark(line), n: inside(line).length }));
const joins = lines(source.JOINS).map((line) => {
  const [s, what] = cells(line);
  const [right, wrong] = what.split(' > ');
  must(s.split('_').length === 2 && words(wrong).length === 2, `one gap and two that do not fit: ${line}`);
  must(/, _/.test(s) !== (right === 'a'), `a comma stands before all but "a": ${line}`);
  return { s, right, wrong: words(wrong) };
});
const commas = lines(source.COMMAS).map((line) => {
  const found = inside(line);
  must(found.length <= 2 && found.length > 0 && found.every((each) => each === ',' || each === ''), `one or two places for a comma: ${line}`);
  return { s: line.replace(/\[,?\]/g, '_'), at: found.map((each) => each === ',') };
});

// ------------------------------------------------------------------------------------- the file

const out = {
  capitals: { names, pairs },
  nouns: { genders, trios, forms, inSentences },
  verbs: { times, persons, tenses, inSentences: verbs, twoWords, infinitives, like: words(source.LIKE_INFINITIVES) },
  sentences: { kinds, clauses, joins, commas },
};
const part = (value) => {
  if (!Array.isArray(value)) return `{\n${Object.entries(value).map(([key, list]) => `   ${JSON.stringify(key)}: ${JSON.stringify(list)}`).join(',\n')}\n  }`;
  return typeof value[0] === 'string' ? JSON.stringify(value) : `[\n${value.map((item) => `   ${JSON.stringify(item)}`).join(',\n')}\n  ]`;
};
writeFileSync(OUT, `{\n${Object.entries(out).map(([key, parts]) => ` ${JSON.stringify(key)}: {\n${Object.entries(parts).map(([name, value]) => `  ${JSON.stringify(name)}: ${part(value)}`).join(',\n')}\n }`).join(',\n')}\n}\n`);

const count = (list, key) => Object.entries(Object.groupBy(list, key)).map(([name, found]) => `${name} ${found.length}`).join(', ');
console.log(`${names.length} names and words (tier ${count(names, ({ tier }) => tier)}), ${pairs.length} pairs (tier ${count(pairs, ({ tier }) => tier)})`);
for (const tier of [1, 2, 3]) console.log(`  tier ${tier}: ${count(pairs.filter((pair) => pair.tier === tier), ({ l }) => l.map((letter) => (isBig(letter) ? 'X' : 'x')).join(''))}`);
console.log(`${Object.values(genders).flat().length} nouns by gender, ${forms.length} with all forms, ${inSentences.length} in sentences (case ${count(inSentences, ({ kase }) => kase)})`);
console.log(`${times.length} verbs in three tenses, ${persons.length} in six persons, ${tenses.length} tenses and ${verbs.length} forms in sentences (${count(verbs, (each) => (each.inf ? 'inf' : `${each.person}${each.number === 'one' ? 'j' : 'm'}`))})`);
console.log(`${kinds.length} sentences by kind, ${clauses.length} by clauses (${count(clauses, ({ n }) => n)}), ${joins.length} conjunctions (${count(joins, ({ right }) => right)}), ${commas.length} commas (${count(commas, ({ at }) => at.map((each) => (each ? ',' : '-')).join(''))})`);
