# Czech: what the game teaches, and why

The entrance exam to an eight-year gymnasium has two parts of equal weight, mathematics and Czech. This page
is about the second one: what it asks for, how the eight Czech skills of the learning core lead to it, where the
words and texts come from, and how they are checked. Mathematics has [a page of its own](curriculum.md).

The names, goals, classes and mechanics below are the ones in `src/learn/curriculum.ts`; that file is the source,
this page is the explanation.

## 1. The exam

*Český jazyk a literatura 5* has 28 tasks for 50 points and 60 minutes. The table is our own count over six
papers (2026: `C5A` to `C5D`, 2025: `C5A` and `C5B`), 300 points together. Every task was given **one** main
topic. The papers were read for their formats and topics only; nothing in the game is taken from them.

| Area | 26 A | 26 B | 26 C | 26 D | 25 A | 25 B | Points of 300 | Per paper |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Understanding a text or a picture | 13 | 15 | 14 | 15 | 14 | 13 | 84 | 14.0 |
| Working with a definition from a text | 4 | 4 | 4 | 4 | 4 | 4 | 24 | 4.0 |
| Order of the parts, a missing part | 4 | 4 | 4 | 3 | 4 | 4 | 23 | 3.8 |
| **Reading and text together** | **21** | **23** | **22** | **22** | **22** | **21** | **131** | **21.8** |
| Word classes, forms of nouns, adjectives, verbs | 11 | 10 | 8 | 11 | 8 | 7 | 55 | 9.2 |
| Related words, prefixes, how words are built | 2 | 5 | 2 | 5 | 4 | 5 | 23 | 3.8 |
| Meaning: same, opposite, general, idioms | 3 | 3 | 3 | 3 | 4 | 2 | 18 | 3.0 |
| **Words and grammar together** | **16** | **18** | **13** | **19** | **16** | **14** | **96** | **16.0** |
| **Spelling** | **8** | **8** | **8** | **8** | **8** | **8** | **48** | **8.0** |
| Sentences: compound, subject, word order | 1 | 1 | 3 | 1 | 3 | 4 | 13 | 2.2 |
| Standard and colloquial Czech | 3 | 0 | 3 | 0 | 0 | 1 | 7 | 1.2 |
| Literature: verse, rhyme, simile, fable | 1 | 0 | 1 | 0 | 1 | 2 | 5 | 0.8 |

What follows for the game:

1. **Reading decides.** Nearly half of the points come from working with a text, and spelling, which school
   drills most, brings 8 of 50. So one task in three is about a page the child has just read.
2. **Yes or no.** Five tasks of two points in every paper are answered with ANO or NE, and three of the five are
   statements about a text. That is what the tunnels are for.
3. **The text stays in view.** The exam tests understanding, not memory. The page stands beside the question
   until it is answered.

## 2. The eight skills

Every skill has three tiers, as in maths. Tier 1 is known or new in the first half of the 3rd class, tier 2 comes
in the second half, tier 3 is the first taste of the 4th class and the exam. Schools and textbooks differ, so
parents can switch off every skill, Czech as a whole, and cap the tier.

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as |
| --- | --- | --- | --- | --- | --- |
| `spell.first` Listed words: B, L, M | *kobyla* has y, *nabídka* has not | related words: *kobylka* | sound-alikes in a sentence: *byl*, *bil* | 3, 3, 3 | pick, tunnel, hunt |
| `spell.second` Listed words: P, S, V, Z | the same after P, S, V, Z | related words, the prefix *vy-* | sound-alikes: *výr*, *vír* | 3, 3, 3 | pick, tunnel, hunt |
| `spell.letters` Tricky letters | hard and soft consonants, *ú* or *ů* | *hrad* or *hrat*, *ě* | everything together, also inside a word | 2, 2, 3 | pick, tunnel, hunt |
| `words.family` Word families | *lesník* belongs to *les*, *strom* does not | *losos* only sounds like it | the root changes: *noha*, *nožka* | 3, 3, 4 | pick, gates, tunnel, hunt |
| `words.meaning` What words mean | opposites | nearly the same meaning | what things have in common | 2, 3, 3 | pick, gates, tunnel, hunt |
| `grammar.kinds` Kinds of words | noun, adjective, verb | pronoun, numeral, adverb, preposition | in a sentence, all but the particle | 3, 3, 4 | pick, gates, tunnel, hunt |
| `read.facts` What the text says | it stands there | it stands there in other words | what follows, and what the text does not say | 2, 3, 4 | pick, tunnel |
| `read.whole` What the text is about | what came first | a reason, a title | what the text as a whole wants to say | 2, 3, 4 | pick |

`chain` and `lock` stay with numbers: typing words belongs to the 4th class.

### Where they are asked

The four flights of the Night Library ask 36 tasks, and 4 more in their secret passages. `kit-library.ts` holds
all of them at one glance.

| Flight | Topics |
| --- | --- |
| 1 Regálový kaňon | listed words B, L, M twice; tricky letters; family; meaning; kinds; a page with three questions |
| 2 Inkoustová řeka | the same mix, asked in other ways |
| 3 Papírový les | listed words P, S, V, Z twice instead of B, L, M |
| 4 Kaňkovo doupě | the same, and a duel in which four tasks break the captain's shield |

After that Czech comes back in the night patrol: half of its tasks are Czech, but only topics that a finished flight
of the library has already asked. Every other night one part of the patrol is about a new page.

One run is a beginning, the patrols do the rest. A simulation of 60 children for each row says:

| Right at the first try | After the four flights: tier 1, 2, 3 finished (of 8 skills) | After 20 night patrols more | Pages read by then |
| --- | --- | --- | --- |
| 95 % | 6.4, 2.2, 0.8 | 8, 7.3, 3.7 | 14 |
| 90, 85 and 80 % at tier 1, 2 and 3 | 5.7, 1.9, 0.3 | 7.9, 6.0, 1.9 | 14 |
| 80 % | 4.4, 1.1, 0.1 | 7.5, 4.3, 1.3 | 14 |
| 65 % | 1.7, 0.2, 0.1 | 3.6, 0.8, 0.2 | 12 |

## 3. The material

Maths tasks are calculated. Czech ones cannot be: whether a word is spelled with y has no formula. So the
material is written down and checked, and the generators only choose from it.

| File | What is in it |
| --- | --- |
| `tools/czech/source.mjs` | what was written for this game: words with a gap, families, sentences, opposites, kinds of words |
| `content/words.json` | built from it: 580 words with a gap, 136 sentences, 35 families, 48 opposites, 37 pairs of the same meaning, 16 groups, words of nine classes |
| `content/pages.json` | the 24 pages of the Kniha nocí with six questions each |
| `src/learn/lessons-czech.ts` | 24 lessons, one for each skill and tier |

Many of the listed words and their relatives come from the word bank of *Perlové moře*, a game of the same owner
(MIT licence). Its sentences are about the sea, so all sentences here are new.

### Pages

24 short texts of four to seven sentences, eight for each tier: true facts about night animals, small stories from
the valley, a notice, a letter, a diary. Each has three statements, one question about a word and two about the
whole. Every question knows the sentences that decide it, or that the text does not say; hints and solution show
these sentences. Each flight of the library brings one page, the others come on night patrols, and all that have been
read are collected in the *Kniha nocí*, where they can be read again. A page is never read aloud before it has been answered: reading it is
the exercise.

### Rules for fair tasks

- Exactly one answer is right, also for a child who knows more than expected. Words that share a root or a meaning
  are never wrong answers of each other (*být*, *bydlit*, *obyvatel*).
- A word that belongs to two groups is never a wrong answer in the other one: *třešeň* is a fruit and a tree, and a
  horse in the gym is *nářadí*.
- Words that sound alike are asked only in a sentence that decides (*výr*, *vír*).
- No gap where dictionaries allow both spellings, and none in the length of a vowel alone.
- **The game never shows a misspelled word.** There is a gap, and letters to choose from. In a task about its
  spelling a listed word is not shown whole either: looking for a y would be enough.
- Half of the answers in every spelling task are *i*. Whoever always writes *y* has not understood it.
- The voice says the word as in a dictation. *I* and *y* sound the same, so this gives nothing away.

### What a wrong answer tells

| Slip | What Jiskra says about it |
| --- | --- |
| *y* in a word that is not listed | leads to the rhyme: is it there, or a relative of it? |
| *i* in a relative of a listed word | asks which word of the rhyme hides in it |
| the right letter in the wrong length | say it aloud: is it short or long? |
| *hrat* for *hrad* | say the word so that a vowel follows: *hrady* |
| a word that only sounds alike | *losos* has nothing to do with a forest |
| a word that only has to do with it | *strom* grows there, but its root is another one |
| yes to something the text does not say | shows that no sentence speaks about it |

## 4. How the game decides

Stars, tiers and reviews work as in maths ([section 6](curriculum.md#6-how-the-game-decides-what-comes-next)).
Four things are different:

- **Czech has its own strength.** A child who is quick at sums must not be rushed through Czech, so shaky skills and
  the last 40 tasks are counted for each subject. A maths flight never falls back to Czech, or the other way round.
- **Single words are remembered.** One who can spell *kobyla* need not know *netopýr*. A word that went wrong comes
  back after 1, 3 and 7 days, at any tier, and a tier of a spelling skill is finished only when several **different**
  words were right. It calls for its topic only where it can be asked: an opposite does not fit into a swarm.
- **A page lies open.** Tasks that follow each other can ask about the same page, and a page that comes back asks
  other questions. The clock for quick answers starts only after the page has been read. When a page is too hard for
  one of its questions, a wrong answer is no step down, but it ends the run of right ones.
- **In English** the questions, hints and lessons are English, words and pages stay Czech, and the night patrol asks
  only maths.

## 5. How it is checked

- **The rules of maths, too.** Every skill, tier and mechanic runs hundreds of times in `tests/learn`: one right
  answer, no hint that gives it away, no answer that can be guessed from its place or length.
- **A second solver** in `tests/learn/czech-tasks.test.ts` answers the generated tasks with tables of its own.
- **A dictionary.** `tools/czech/check.py` looks up every word in MorfFlex CZ: does it exist, can it be of another
  class, and does another letter in the gap also make a word? The dictionary is only a tool. Nothing of it is in the
  game or in this repository.
- **A devil's advocate.** A blind reader finds questions that cannot be answered. He does not find wrong options that a
  clever child could defend, because he simply takes the better one. So another model got all texts **with** our answers
  and tried to defend every wrong one ("no flowers, no food, fewer mosquitoes"). Whoever writes new texts should do the same.
- **A second reader.** Another AI model got the questions without our answers (`tools/czech/blind.mjs`) and answered
  all 1,309 of them, 144 about the pages. Differences were discussed and the texts repaired until there were none. Its answers
  are kept in `tests/learn/second-reader.json` together with a fingerprint of every page, so a page that changes counts
  as unread again.

None of this replaces a Czech person who reads the pages, and nothing here says whether they are fun.

### Changing something

```
node tools/czech/build.mjs                       after a change of tools/czech/source.mjs
python tools/czech/check.py <dictionary>         looks up every word
node tools/czech/blind.mjs sheets <folder>       question sheets without answers for a second reader
node tools/czech/blind.mjs compare <folder>      his answers against ours
node tools/czech/blind.mjs keep <folder>         keeps them for the tests
```

## 6. What waits

| When | What | Exam |
| --- | --- | --- |
| 3rd class, spring | gender, number and case of nouns; person, number and tense of verbs; kinds of sentences and conjunctions; capital letters | forms of words, 9 points with the word classes |
| 4th class | prefixes and roots, noun patterns, agreement (*psi štěkali*, *kočky mňoukaly*), *mě* and *mně*, typing whole words | how words are built, spelling |
| 4th class | mistakes hidden in a text, sentences and paragraphs in the right order, working with a definition | spelling, reading |
| 5th class | poems, rhyme and simile, tables with texts, colloquial Czech, whole papers in 60 minutes | everything |

A quarter of an hour with a real book every evening does more for this exam than any game.
