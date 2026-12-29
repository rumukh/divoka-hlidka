/**
 * Question sheets for a second reader who does not know our answers, and the comparison afterwards.
 *
 *   node tools/czech/blind.mjs sheets <folder>        writes a sheet for everything nobody has answered as we did
 *   node tools/czech/blind.mjs sheets <folder> all    writes all of them
 *   node tools/czech/blind.mjs compare <folder>       compares <folder>/*-answers.json, and what was answered before
 *   node tools/czech/blind.mjs keep <folder>          the same, and keeps the answers when all of them agree
 *
 * The reader gets nothing but a sheet. Its answers are kept in tests/learn/second-reader.json, so that a
 * later change of the material that contradicts them is noticed. A page counts as read only in the version
 * that was read: whoever changes one needs a second reader again.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , what, folder, all] = process.argv;
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { pages } = read(new URL('../../content/pages.json', import.meta.url));
const { pages: letters } = read(new URL('../../content/letters.json', import.meta.url));
const words = read(new URL('../../content/words.json', import.meta.url));
const post = read(new URL('../../content/post-words.json', import.meta.url));
const KEPT = new URL('../../tests/learn/second-reader.json', import.meta.url);

/** The same order every time, but one that says nothing. */
function mix(items, seed) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const next = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const plain = (text) => text.replace(/\*/g, '');
const lettersFor = ({ l, no }) => (/^[iíyý]$/.test(l) ? ['i', 'í', 'y', 'ý'] : /^[uúů]$/.test(l) ? ['u', 'ú', 'ů'] : [l, ...no].sort());

/** Every question with its right answer; the sheet leaves the answer out. */
const pageQuestions = (some) =>
  some.map((page) => ({
    page: page.id,
    text: page.text,
    questions: [
      ...page.facts.map((fact, i) => ({ id: `${page.id}/${i}`, statement: fact.cs, answers: ['ANO', 'NE'], right: fact.is ? 'ANO' : 'NE' })),
      { id: `${page.id}/3`, question: `Které slovo může v textu stát místo „${page.word.of}“ (věta ${page.word.at + 1}), aby se smysl nezměnil?`, answers: mix(page.word.answers, page.id), right: page.word.answers[0] },
      ...page.whole.map((ask, i) => ({ id: `${page.id}/${4 + i}`, question: ask.cs, answers: mix(ask.answers.map(([cs]) => cs), `${page.id}${i}`), right: ask.answers[0][0] })),
    ],
  }));

function wordQuestions() {
  const gaps = [
    // Where a quite different letter would fit as well, the game always gives letters to choose from.
    ...words.spelled.filter((gap) => !gap.twin).map((gap) => ({ id: `word/${gap.w}`, gap: gap.w, ...(gap.loose ? { choose: lettersFor(gap) } : {}), right: gap.l })),
    ...words.sentences.map((gap) => ({ id: `sentence/${gap.s}`, gap: gap.s, right: gap.l })),
  ];
  // Which word of the rhyme a related word belongs to.
  const listed = words.spelled.filter((gap) => gap.rule === 'listed' && gap.head && gap.w.replace('_', gap.l).toLowerCase() !== gap.head).map((gap) => ({ id: `listed/${gap.w.replace('_', gap.l)}`, word: gap.w.replace('_', gap.l), choose: words.rows[gap.after].map((word) => word.replace(/ (?:se|si)$/, '')), right: gap.head }));
  const families = words.families.map((f) => ({ id: `family/${f.word}`, word: f.word, choose: mix([...f.kin.map(plain), ...f.like, ...f.far], f.word), right: f.kin.map(plain) }));
  const triples = (list, kind) => list.map((x) => ({ id: `${kind}/${x.word}`, word: x.word, choose: mix([x.right, ...x.wrong], x.word), right: x.right }));
  // With every word that a swarm can bring from the other groups: some of them may belong here as well.
  const common = words.groups.filter((g) => !g.loose).flatMap((g) => g.members);
  const groups = words.groups.map((g) => ({ id: `group/${g.name}`, question: `Co patří mezi ${g.catch}?`, choose: mix([...new Set([...g.members, ...g.near, ...common])], g.name), right: g.members, either: g.also ?? [] }));
  const kinds = [
    ...Object.entries(words.kinds).flatMap(([kind, list]) => list.map((word) => ({ id: `kind/${word}`, word, right: kind }))),
    ...words.roots.flatMap((root) => Object.entries(root).map(([kind, word]) => ({ id: `kind/${word}`, word, right: kind }))),
  ].filter((each, i, list) => list.findIndex(({ id }) => id === each.id) === i);
  const marked = words.marked.map(({ s, kind }) => ({ id: `marked/${plain(s)}`, sentence: s, right: kind }));
  return { letters: mix(gaps, 'letters'), listed: mix(listed, 'listed'), families: mix(families, 'families'), opposites: mix(triples(words.opposites, 'opposite'), 'opposites'), same: mix(triples(words.same, 'same'), 'same'), groups: mix(groups, 'groups'), kinds: mix(kinds, 'kinds'), marked: mix(marked, 'marked') };
}

// ------------------------------------------------------------------------------------- world 2

const isBig = (letter) => letter !== letter.toLowerCase();
function capitalQuestions({ names, pairs }) {
  return {
    // Which letter it is can be seen in the game: only its size is asked for.
    sentences: mix(pairs.map(({ s, l }) => ({ id: `capitals/${s}`, sentence: l.reduce((left, letter) => left.replace('_', `(${letter.toUpperCase()}/${letter.toLowerCase()})`), s), right: l.join(', ') })), 'pairs'),
    words: mix(names.map(({ w, l }) => ({ id: `capital/${w}`, word: w, right: isBig(l) ? 'velké' : 'malé' })), 'names'),
  };
}

const THIS = { m: 'ten', f: 'ta', n: 'to' };
const GENDER = { m: 'mužský', f: 'ženský', n: 'střední' };
const NUMBER = { one: 'jednotné', many: 'množné' };
/** The questions of the seven cases, for a living being and for a thing. */
const ASKS = [['kdo?', 'co?'], ['bez koho?', 'bez čeho?'], ['komu?', 'k čemu?'], ['vidím koho?', 'vidím co?'], ['voláme'], ['o kom?', 'o čem?'], ['s kým?', 's čím?']];
const POINT = { ma: ['ten', 'ti'], mi: ['ten', 'ty'], f: ['ta', 'ty'], n: ['to', 'ta'] };
function nounQuestions({ genders, trios, forms, inSentences }) {
  const gender = new Map([
    ...Object.entries(genders).flatMap(([g, list]) => list.map((word) => [word, THIS[g]])),
    ...trios.flatMap((trio) => trio.map((word, i) => [word, ['ten', 'ta', 'to'][i]])),
  ]);
  const numbers = forms.flatMap(({ g, sg, pl }) => [[`${POINT[g][0]} ${sg[0]}`, 'jednotné'], ...(`ty ${sg[4]}` === `${POINT[g][1]} ${pl[0]}` ? [] : [[`${POINT[g][1]} ${pl[0]}`, 'množné']])]);
  // Which of its forms answers which question. When more than one can, all of them are to be named: "lese/lesu".
  const tables = forms.flatMap(({ w, who, sg, pl, also = [] }) =>
    [['one', sg], ['many', pl]].map(([number, row]) => ({
      id: `forms/${w}/${NUMBER[number]}`,
      word: `${w}, číslo ${NUMBER[number]}`,
      choose: mix([...new Set(row)], w + number),
      questions: ASKS.map((ask) => ask[who ? 0 : 1] ?? ask[0]),
      right: row,
      either: also.map(([form]) => form),
    })),
  );
  return {
    genders: mix([...gender].map(([word, right]) => ({ id: `gender/${word}`, word, right })), 'genders'),
    numbers: mix(numbers.map(([label, right]) => ({ id: `number/${label}`, words: label, right })), 'numbers'),
    cases: mix(ASKS.flatMap((ask, i) => ask.map((question) => ({ id: `question/${question}`, question, right: String(i + 1) }))), 'cases'),
    forms: mix(tables, 'forms'),
    sentences: mix(inSentences.map(({ s, kase, number, g }) => ({ id: `noun/${plain(s)}`, sentence: s, right: `${kase}. pád, ${NUMBER[number]}, ${GENDER[g]}` })), 'nouns'),
  };
}

const TENSE = { past: 'minulý', now: 'přítomný', later: 'budoucí' };
function verbQuestions({ times, persons, tenses, inSentences, twoWords, infinitives, like }) {
  const single = [...times.flatMap((verb) => Object.entries(verb).map(([time, word]) => [word, time])), ...Object.entries(twoWords).flatMap(([time, list]) => list.map((word) => [word, time]))];
  return {
    tenses: mix(single.map(([word, time]) => ({ id: `tense/${word}`, word, right: TENSE[time] })), 'tenses'),
    tensesInSentences: mix(tenses.map(({ s, time }) => ({ id: `tense/${plain(s)}`, sentence: s, right: TENSE[time] })), 'in sentences'),
    persons: mix(persons.map(({ inf, forms }) => ({ id: `persons/${inf}`, word: inf, choose: mix([...new Set(forms)], inf), right: forms.join(' ') })), 'persons'),
    infinitives: mix([...infinitives.map((word) => [word, 'ANO']), ...like.map((word) => [word, 'NE'])].map(([word, right]) => ({ id: `infinitive/${word}`, word, right })), 'infinitives'),
    sentences: mix(inSentences.map(({ s, inf, person, number, time }) => ({ id: `verb/${plain(s)}`, sentence: s, right: inf ? 'neurčitek' : `${person}. osoba, ${NUMBER[number]}, ${TENSE[time]}` })), 'verbs'),
  };
}

const WANTS = { tell: 'oznamovací', ask: 'tázací', order: 'rozkazovací', wish: 'přací' };
function sentenceQuestions({ kinds, clauses, joins, commas }) {
  return {
    kinds: mix(kinds.map(({ s, kind }) => ({ id: `wants/${s}`, sentence: s, right: WANTS[kind] })), 'wants'),
    clauses: mix(clauses.map(({ s, n }) => ({ id: `clauses/${plain(s)}`, sentence: plain(s), right: String(n) })), 'clauses'),
    // All that would make a good sentence are to be named: there must be only one.
    joins: mix(joins.map(({ s, right, wrong }) => ({ id: `join/${s}`, sentence: s, choose: mix([right, ...wrong], s), right: [right] })), 'joins'),
    commas: mix(commas.map(({ s, at }) => ({ id: `commas/${s}`, sentence: s, right: at.map((needed) => (needed ? 'ano' : 'ne')).join(' ') })), 'commas'),
  };
}

// ---------------------------------------------------------------------------------- the sheets

const PAGES_ON_A_SHEET = 5;
/** Everything that is asked, sheet by sheet. */
const sheets = {
  pages: pageQuestions(pages),
  words: wordQuestions(),
  ...Object.fromEntries(Array.from({ length: Math.ceil(letters.length / PAGES_ON_A_SHEET) }, (_, i) => [`letters-${i + 1}`, pageQuestions(letters.slice(i * PAGES_ON_A_SHEET, (i + 1) * PAGES_ON_A_SHEET))])),
  capitals: capitalQuestions(post.capitals),
  nouns: nounQuestions(post.nouns),
  verbs: verbQuestions(post.verbs),
  sentences: sentenceQuestions(post.sentences),
};
const questionsOn = (sheet) => (Array.isArray(sheet) ? sheet.flatMap((page) => page.questions) : Object.values(sheet).flat());

/** Everything Czech that can be read on a page, as a short number. tests/learn/czech-tasks.test.ts does the same. */
function version(page) {
  const seen = [...page.text, ...page.facts.map((fact) => fact.cs), page.word.of, ...page.word.answers, ...page.whole.flatMap((ask) => [ask.cs, ...ask.answers.map(([cs]) => cs)])];
  let h = 2166136261;
  for (const c of seen.join('|')) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** What was answered before. A page that has changed since then has to be read again. */
function answeredBefore() {
  const { versions, answers } = read(KEPT);
  const changed = new Set([...pages, ...letters].filter((page) => versions[page.id] !== version(page)).map(({ id }) => id));
  return Object.fromEntries(Object.entries(answers).filter(([id]) => !changed.has(id.slice(0, id.lastIndexOf('/')))));
}

const answersIn = (folder) => Object.assign(answeredBefore(), ...readdirSync(folder).filter((name) => name.endsWith('-answers.json')).map((name) => read(join(folder, name))));

const without = ({ right: _right, either: _either, ...question }) => question;
/** A sheet without our answers, and without what has been settled before. */
function open(sheet, answers) {
  const left = (list) => list.filter((question) => !(question.id in answers && agrees(question, answers[question.id]))).map(without);
  if (Array.isArray(sheet)) return sheet.map((page) => ({ ...page, questions: left(page.questions) })).filter((page) => page.questions.length > 0);
  return Object.fromEntries(Object.entries(sheet).map(([part, list]) => [part, left(list)]).filter(([, list]) => list.length > 0));
}

/** A list may be in any order, but a row of forms may not. Whatever is in `either` may be named or left out. */
function agrees({ id, right, either = [] }, answer) {
  if (!Array.isArray(right)) return right === answer;
  if (!Array.isArray(answer)) return false;
  if (id.startsWith('forms/')) return right.length === answer.length && right.every((form, i) => answer[i].split('/').includes(form) && answer[i].split('/').every((other) => other === form || either.includes(other)));
  const left = answer.filter((word) => !either.includes(word));
  return right.length === left.length && right.every((word) => left.includes(word));
}

if (what === 'sheets') {
  const answers = all === 'all' ? {} : answersIn(folder);
  for (const [name, sheet] of Object.entries(sheets)) {
    const left = open(sheet, answers);
    if (Object.keys(left).length === 0) continue;
    writeFileSync(join(folder, `${name}.json`), JSON.stringify(left, null, 1));
    console.log(`${name}.json: ${questionsOn(left).length} questions`);
  }
} else if (what === 'compare' || what === 'keep') {
  const answers = answersIn(folder);
  const asked = Object.values(sheets).flatMap(questionsOn);
  let missing = 0;
  let different = 0;
  for (const question of asked) {
    const { id, right, either: _either, ...rest } = question;
    if (!(id in answers)) {
      missing++;
      console.log(`no answer   ${id}`);
    } else if (!agrees(question, answers[id])) {
      different++;
      console.log(`different   ${id}\n            ours:   ${JSON.stringify(right)}\n            theirs: ${JSON.stringify(answers[id])}\n            ${JSON.stringify(rest)}`);
    }
  }
  console.log(`${asked.length} questions, ${different} answered differently, ${missing} without an answer`);
  if (different + missing > 0) process.exitCode = 1;
  else if (what === 'keep') {
    const kept = { versions: Object.fromEntries([...pages, ...letters].map((page) => [page.id, version(page)])), answers: Object.fromEntries(asked.map(({ id }) => [id, answers[id]])) };
    // One answer in a line: a change is easy to see.
    const lines = (map) => Object.entries(map).map(([id, value]) => `    ${JSON.stringify(id)}: ${JSON.stringify(value)}`).join(',\n');
    writeFileSync(KEPT, `{\n  "versions": {\n${lines(kept.versions)}\n  },\n  "answers": {\n${lines(kept.answers)}\n  }\n}\n`);
  }
} else {
  console.log('sheets, compare or keep?');
}
