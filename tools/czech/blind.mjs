/**
 * Question sheets for a second reader who does not know our answers, and the comparison afterwards.
 *
 *   node tools/czech/blind.mjs sheets <folder>    writes pages.json and words.json without any key
 *   node tools/czech/blind.mjs compare <folder>   compares <folder>/pages-answers.json and words-answers.json
 *   node tools/czech/blind.mjs keep <folder>      the same, and keeps the answers when all of them agree
 *
 * The reader gets nothing but a sheet. Its answers are kept in tests/learn/second-reader.json, so that a
 * later change of the material that contradicts them is noticed. A page counts as read only in the version
 * that was read: whoever changes one needs a second reader again.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const [, , what, folder] = process.argv;
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
const { pages } = read(new URL('../../content/pages.json', import.meta.url));
const words = read(new URL('../../content/words.json', import.meta.url));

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

const lettersFor = ({ l, no }) => (/^[iíyý]$/.test(l) ? ['i', 'í', 'y', 'ý'] : /^[uúů]$/.test(l) ? ['u', 'ú', 'ů'] : [l, ...no].sort());

/** Every question with its right answer; the sheet leaves the answer out. */
function pageQuestions() {
  return pages.map((page) => ({
    page: page.id,
    text: page.text,
    questions: [
      ...page.facts.map((fact, i) => ({ id: `${page.id}/${i}`, statement: fact.cs, answers: ['ANO', 'NE'], right: fact.is ? 'ANO' : 'NE' })),
      { id: `${page.id}/3`, question: `Které slovo může v textu stát místo „${page.word.of}“ (věta ${page.word.at + 1}), aby se smysl nezměnil?`, answers: mix(page.word.answers, page.id), right: page.word.answers[0] },
      ...page.whole.map((ask, i) => ({ id: `${page.id}/${4 + i}`, question: ask.cs, answers: mix(ask.answers.map(([cs]) => cs), `${page.id}${i}`), right: ask.answers[0][0] })),
    ],
  }));
}

function wordQuestions() {
  const plain = (text) => text.replace(/\*/g, '');
  const letters = [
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
  ].filter((each, i, all) => all.findIndex(({ id }) => id === each.id) === i);
  const marked = words.marked.map(({ s, kind }) => ({ id: `marked/${plain(s)}`, sentence: s, right: kind }));
  return { letters: mix(letters, 'letters'), listed: mix(listed, 'listed'), families: mix(families, 'families'), opposites: mix(triples(words.opposites, 'opposite'), 'opposites'), same: mix(triples(words.same, 'same'), 'same'), groups: mix(groups, 'groups'), kinds: mix(kinds, 'kinds'), marked: mix(marked, 'marked') };
}

/** Everything Czech that can be read on a page, as a short number. tests/learn/czech-tasks.test.ts does the same. */
function version(page) {
  const all = [...page.text, ...page.facts.map((fact) => fact.cs), page.word.of, ...page.word.answers, ...page.whole.flatMap((ask) => [ask.cs, ...ask.answers.map(([cs]) => cs)])];
  let h = 2166136261;
  for (const c of all.join('|')) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}

const without = ({ right: _right, either: _either, ...question }) => question;

if (what === 'sheets') {
  writeFileSync(join(folder, 'pages.json'), JSON.stringify(pageQuestions().map((page) => ({ ...page, questions: page.questions.map(without) })), null, 1));
  writeFileSync(join(folder, 'words.json'), JSON.stringify(Object.fromEntries(Object.entries(wordQuestions()).map(([part, list]) => [part, list.map(without)])), null, 1));
} else if (what === 'compare' || what === 'keep') {
  const answers = { ...read(join(folder, 'pages-answers.json')), ...read(join(folder, 'words-answers.json')) };
  const all = [...pageQuestions().flatMap((page) => page.questions), ...Object.values(wordQuestions()).flat()];
  const same = (a, b) => (Array.isArray(a) ? Array.isArray(b) && a.length === b.length && a.every((x) => b.includes(x)) : a === b);
  let missing = 0;
  let different = 0;
  for (const { id, right, either = [], ...rest } of all) {
    if (!(id in answers)) {
      missing++;
      console.log(`no answer   ${id}`);
    } else if (!same(right, either.length > 0 ? answers[id].filter((word) => !either.includes(word)) : answers[id])) {
      different++;
      console.log(`different   ${id}\n            ours:   ${JSON.stringify(right)}\n            theirs: ${JSON.stringify(answers[id])}\n            ${JSON.stringify(rest)}`);
    }
  }
  console.log(`${all.length} questions, ${different} answered differently, ${missing} without an answer`);
  if (different + missing > 0) process.exitCode = 1;
  else if (what === 'keep') {
    const kept = { versions: Object.fromEntries(pages.map((page) => [page.id, version(page)])), answers: Object.fromEntries(all.map(({ id }) => [id, answers[id]])) };
    // One answer in a line: a change is easy to see.
    const lines = (map) => Object.entries(map).map(([id, value]) => `    ${JSON.stringify(id)}: ${JSON.stringify(value)}`).join(',\n');
    writeFileSync(new URL('../../tests/learn/second-reader.json', import.meta.url), `{\n  "versions": {\n${lines(kept.versions)}\n  },\n  "answers": {\n${lines(kept.answers)}\n  }\n}\n`);
  }
} else {
  console.log('sheets, compare or keep?');
}
