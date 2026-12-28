/**
 * Writes content/words.json: the words and sentences of the Czech tasks. They come from `source.mjs` and
 * from the word bank of Perlové moře (same owner, MIT), which is only read:
 *   node tools/czech/build.mjs [--bank ../pearl-sea/content/pearl-sea.content.json]
 * Without the bank the words that the last run took from it are kept. Run `check.py` afterwards.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import * as source from './source.mjs';

const OUT = new URL('../../content/words.json', import.meta.url);
const at = process.argv.indexOf('--bank');
const path = at >= 0 ? process.argv[at + 1] : join(homedir(), '.copilot/repos/pearl-sea/content/pearl-sea.content.json');

const lines = (text) => text.split('\n').map((line) => line.trim()).filter(Boolean);
const words = (text) => text.split(/\s+/).filter(Boolean);

/** "kob[y]la" → the word with its gap, and what belongs there. */
function open(text) {
  const found = /^([^[\]]*)\[([^[\]]+)\]([^[\]]*)$/.exec(text);
  if (!found) throw new Error(`one pair of brackets expected in "${text}"`);
  return { w: `${found[1]}_${found[3]}`, l: found[2], before: found[1] };
}
const full = ({ w, l }) => w.replace('_', l);

/** The consonant before the gap; ch is one letter. */
const consonant = (before) => (/ch$/i.test(before) ? 'ch' : before.slice(-1).toLowerCase());

const spelled = new Map();
let own = 0;
let banked = 0;
/** The first one to name a word decides. */
function add(entry, from) {
  if (spelled.has(entry.w)) return;
  spelled.set(entry.w, entry);
  if (from === 'bank') banked++;
  else own++;
}

// --------------------------------------------------------------------------------- the bank

const bank = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')).data.lexicon : null;
const kept = bank ? null : JSON.parse(readFileSync(OUT, 'utf8'));
const skip = new Set(source.SKIP);
const short = (lemma) => lemma.replace(/ (?:se|si)$/, '');

/** The school rhymes, letter by letter. */
const rows = kept?.rows ?? {};
if (bank) {
  const lemmas = new Map(bank.words.map((w) => [w.id, w.lemma]));
  for (const f of bank.families.filter((x) => x.letter && x.core).sort((a, b) => a.order - b.order)) (rows[f.letter] ??= []).push(lemmas.get(f.head));
}
const inRow = (letter, head) => rows[letter].some((word) => short(word) === head);

// ------------------------------------------------------------------------------- own words

const BASIC = 14;
for (const [after, text] of Object.entries(source.OTHER)) {
  words(text).forEach((word, i) => {
    const { w, l, before } = open(word);
    if (consonant(before) !== after) throw new Error(`${word} does not ask after "${after}"`);
    add({ w, l, rule: 'other', after, ...(i < BASIC ? { basic: true } : {}) });
  });
}
for (const [after, text] of Object.entries(source.LISTED)) {
  for (const line of lines(text)) {
    const [head, list] = line.split(': ');
    if (!inRow(after, short(head))) throw new Error(`${head} is not in the rhyme of ${after}`);
    for (const word of words(list)) {
      const { w, l, before } = open(word);
      if (consonant(before) !== after) throw new Error(`${word} does not ask after "${after}"`);
      add({ w, l, rule: 'listed', after, head: short(head) });
    }
  }
}
for (const word of words(source.PREFIX)) {
  const { w, l } = open(word);
  add({ w, l, rule: 'prefix', after: 'v' });
}
for (const rule of ['hard', 'soft', 'heard', 'start', 'ring', 'plain']) {
  for (const word of words(source.LETTERS[rule])) {
    const { w, l, before } = open(word);
    add({ w, l, rule, ...(before && rule !== 'ring' && rule !== 'plain' ? { after: consonant(before) } : {}) });
  }
}
for (const line of lines(source.PAIRS)) {
  const [word, pair, third, test] = words(line);
  const { w, l } = open(word);
  add({ w, l, rule: 'pair', no: [pair, third], test });
}
for (const line of lines(source.HOOK)) {
  const [word, ...no] = words(line);
  const { w, l, before } = open(word);
  add({ w, l, rule: 'hook', after: consonant(before), no });
}

// -------------------------------------------------------------------------- words of the bank

const RULES = { vyjm: 'listed', 'vyjm-prefix': 'prefix', 'obojetna-i': 'other', tvrda: 'hard', mekka: 'soft', 'dtn-mekke': 'heard', 'u-zacatek': 'start', 'u-uprostred': 'ring' };
if (bank) {
  const heads = new Map(bank.families.map((f) => [f.id, short(bank.words.find((w) => w.id === f.head).lemma)]));
  for (const word of bank.words) {
    if (word.grade !== 3) continue;
    const lemma = short(word.lemma);
    if (skip.has(lemma) || lemma.length > 11) continue;
    for (const { at: place, correct, rule } of word.spelling ?? []) {
      const kind = RULES[rule];
      if (!kind) continue;
      const before = lemma.slice(0, place);
      const w = `${before}_${lemma.slice(place + correct.length)}`;
      const after = consonant(before);
      const entry = { w, l: correct, rule: kind, ...(before && kind !== 'ring' ? { after } : {}) };
      if (kind === 'listed') entry.head = heads.get(word.family.id);
      add(entry, 'bank');
    }
  }
} else {
  for (const entry of kept.spelled) if (!spelled.has(entry.w)) add(entry, 'bank');
}

// ------------------------------------------------------------------------------- sentences

/** What decides in a sentence of the mixed kind. */
function letterRule(l, before) {
  const after = consonant(before);
  if (l === 'ú') return { rule: 'start' };
  if (l === 'ů') return { rule: 'ring' };
  if (l === 'ě') return { rule: 'hook', after, no: after === 'm' ? ['ně', 'e'] : 'dtn'.includes(after) ? ['e', 'je'] : ['je', 'e'] };
  if (/^[iíyý]$/.test(l)) return { rule: 'dtn'.includes(after) && /[ií]/.test(l) ? 'heard' : /^(?:h|ch|k|r|d|t|n)$/.test(after) ? 'hard' : 'soft', after };
  return { rule: 'pair' };
}

const sentences = [];
for (const [after, text] of Object.entries(source.SENTENCES)) {
  for (const line of lines(text)) {
    const [sentence, head] = line.split(' | ');
    const { w: s, l, before } = open(sentence);
    const w = s.split(/[\s.,?!]+/).find((part) => part.includes('_'));
    let entry;
    if (after === 'letters') {
      entry = { s, w, l, ...letterRule(l, before) };
      if (entry.rule === 'pair') {
        // The same consonant is asked in a word of its own; that one knows its pair and its test.
        const word = [...spelled.values()].find((x) => x.rule === 'pair' && x.w.toLowerCase() === w.toLowerCase());
        Object.assign(entry, word ? { no: word.no, test: word.test } : { le_: { d: { no: ['t', 'ď'], test: 'ledy' }, t: { no: ['d', 'ť'], test: 'lety' } } }[w.toLowerCase()][l]);
      }
    } else {
      if (consonant(before) !== after) throw new Error(`"${sentence}" does not ask after "${after}"`);
      if (/[yý]/.test(l) !== !!head) throw new Error(`"${sentence}": a y needs its word of the rhyme, an i has none`);
      const prefix = /^v[yý]-$/.test(head ?? '');
      if (head && !prefix && !inRow(after, head)) throw new Error(`${head} is not in the rhyme of ${after}`);
      entry = { s, w, l, rule: prefix ? 'prefix' : head ? 'listed' : 'other', after, ...(head && !prefix ? { head } : {}) };
    }
    sentences.push(entry);
  }
}

// ------------------------------------------------------------------- families, meaning, classes

/** "pra[les]" → "pra*les*": the root is marked as everywhere in the game. */
const mark = (text) => text.replace('[', '*').replace(']', '*');
const cells = (line) => line.split(' | ').map((cell) => cell.trim());

const families = lines(source.FAMILIES).map((line) => {
  const [word, kin, like, far] = cells(line);
  return { word, kin: words(kin).map(mark), like: words(like), far: words(far) };
});
const triples = (text) =>
  lines(text).map((line) => {
    const [word, right, wrong] = line.split(' > ');
    return { word, right, wrong: words(wrong) };
  });
const groups = lines(source.GROUPS).map((line) => {
  const [name, catch_, en, members, near, also] = cells(line);
  return { name: name.replace('*', ''), ...(name.startsWith('*') ? { loose: true } : {}), catch: catch_, en, members: words(members), near: words(near), ...(also ? { also: words(also) } : {}) };
});
const roots = lines(source.ROOTS).map((line) => {
  const [noun, adj, verb, adv] = words(line);
  return Object.fromEntries(Object.entries({ noun, adj, verb, adv }).filter(([, word]) => word !== '-'));
});
const kinds = Object.fromEntries(Object.entries(source.KINDS).map(([kind, list]) => [kind, words(list)]));
const marked = lines(source.IN_SENTENCES).map((line) => {
  const [text, kind] = cells(line);
  return { s: mark(text), kind };
});

// -------------------------------------------------------------------------------- the file

/** Words that would also be right with another letter: these are asked only in a sentence. */
const twins = new Set(words(source.TWINS));
/** Words that need the letters to choose from. */
const loose = new Set(words(source.LOOSE));
const list = [...spelled.values()].map((entry) => (twins.has(entry.w) ? { ...entry, twin: true } : loose.has(entry.w) ? { ...entry, loose: true } : entry));
for (const each of loose) if (!spelled.has(each)) console.warn(`"${each}" is marked as loose but is not in the list`);
for (const twin of twins) if (!spelled.has(twin)) console.warn(`"${twin}" is marked as a twin but is not in the list`);

const out = { rows, spelled: list, sentences, families, opposites: triples(source.OPPOSITES), same: triples(source.SAME), groups, roots, together: words(source.TOGETHER), kinds, marked };
const body = Object.entries(out).map(([key, value]) => {
  if (typeof value[0] === 'string') return ` ${JSON.stringify(key)}: ${JSON.stringify(value)}`;
  if (Array.isArray(value)) return ` ${JSON.stringify(key)}: [\n${value.map((item) => `  ${JSON.stringify(item)}`).join(',\n')}\n ]`;
  return ` ${JSON.stringify(key)}: {\n${Object.entries(value).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(',\n')}\n }`;
});
writeFileSync(OUT, `{\n${body.join(',\n')}\n}\n`);

const count = (test) => list.filter(test).length;
console.log(`${list.length} words with a gap (${own} of our own, ${banked} from ${bank ? 'the bank' : 'the last run'}), ${twins.size} of them only in sentences`);
for (const after of 'blmpsvz') console.log(`  after ${after}: ${count((x) => x.after === after && x.rule === 'listed' && full(x) === x.head)} of the rhyme, ${count((x) => x.after === after && x.rule === 'listed' && full(x) !== x.head)} related, ${count((x) => x.after === after && x.rule === 'prefix')} with vy-, ${count((x) => x.after === after && x.rule === 'other')} with i`);
for (const rule of ['hard', 'soft', 'heard', 'start', 'ring', 'plain', 'pair', 'hook']) console.log(`  ${rule}: ${count((x) => x.rule === rule)}`);
console.log(`${sentences.length} sentences, ${families.length} families, ${out.opposites.length} opposites, ${out.same.length} of the same meaning, ${groups.length} groups, ${roots.length} roots, ${Object.values(kinds).flat().length} words by class, ${marked.length} in sentences`);
