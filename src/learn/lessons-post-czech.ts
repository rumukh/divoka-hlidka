/** "Jak na to?" for what world 2 brings in Czech, told by the postmaster. The pictures are words on paper or small tables. */

import { say, t } from './generators/kit';
import { paper } from './generators/spell';
import type { Explanation, Figure, Lesson, SkillId, TableFigure, Text, Tier } from './types';

/** What the postmaster says, the same in English, and what he shows: lines on paper or a table. */
type Step = readonly [cs: string, en: string, shows: Figure | readonly string[]];

const lesson = (skill: SkillId, tier: Tier, title: readonly [string, string], ...steps: readonly Step[]): Lesson => ({
  skill,
  tier,
  title: t(...title),
  steps: steps.map(([cs, en, shows]): Explanation => say(cs, en, 'kind' in shows ? shows : paper(...shows))),
});
const table = (head: Text[], ...rows: string[][]): TableFigure => ({ kind: 'table', head, rows });

const CASE = [t('pád', 'case'), t('otázka', 'question'), t('odpověď', 'answer')];

export const POST_CZECH_LESSONS: readonly Lesson[] = [
  // Capital letters ---------------------------------------------------------------------------
  lesson('spell.capitals', 1, ['Jméno na obálce', 'A name on an envelope'],
    ['Pořádek je půlka pošty. Jméno člověka, zvířete i města začíná velkým písmenem.', 'Good order is half of the post. The name of a person, an animal or a town begins with a capital letter.', ['*E*ma', 'kocour *F*erda', 'město *Z*lín']],
    ['Slova holka, kocour a město jsou obyčejná. Je jich na světě mnoho, a tak mají malé.', 'Holka (girl), kocour (tomcat) and město (town) are ordinary words. There are many of them, so they have a small letter.', ['*h*olka *E*ma', '*k*ocour *F*erda']],
    ['Než dopis orazítkuju, ptám se: je to něčí jméno? Když ano, chci velké.', 'Before I stamp a letter I ask: is this somebody’s name? If it is, I want a capital.', ['*F*erda: jméno', '*k*ocour: obyčejné slovo']],
  ),
  lesson('spell.capitals', 2, ['Adresa', 'An address'],
    ['Slovo ulice je obyčejné, ulic jsou tisíce. Téhle jedné se říká Krátká: to je její jméno.', 'Ulice (street) is an ordinary word, there are thousands of streets. This one is called Krátká (short): that is its name.', ['*K*rátká *u*lice', '*u*lice *K*rátká']],
    ['S horami, řekami a moři je to stejné. Velké písmeno má jen začátek jména.', 'It is the same with mountains, rivers and seas. Only the beginning of the name has a capital letter.', ['*J*izerské *h*ory', '*ř*eka *O*hře', '*R*udé *m*oře']],
    ['Města jsou pyšná: velké písmeno má každé jejich slovo, jen předložka ne.', 'Towns are proud: every word of theirs has a capital letter, only a preposition has none.', ['*N*ová *P*aka', '*Ú*stí *n*ad *L*abem']],
  ),
  lesson('spell.capitals', 3, ['Když se jméno převlékne', 'When a name changes its clothes'],
    ['Zlín je jméno. Slovo zlínský jen říká, jaký ten vlak je, a proto má malé písmeno.', 'Zlín is a name. Zlínský only says what kind of train it is, and so it has a small letter.', ['město *Z*lín', '*z*línský vlak']],
    ['Honzův i dědův říkají čí. Honza je jméno, děda obyčejné slovo. Podle toho písmeno vyberu.', 'Honzův and dědův both say whose. Honza is a name, děda (grandpa) an ordinary word. That decides the letter.', ['*H*onzův balík', '*d*ědův balík']],
    ['Stejné slovo může být jednou jméno a jindy ne. Tak si přečtu celou větu.', 'The same word can be a name in one place and none in another. So I read the whole sentence.', ['Píše nám pan *K*os.', 'Na plotě zpívá *k*os.']],
  ),
  // Nouns -------------------------------------------------------------------------------------
  lesson('grammar.noun', 1, ['Ten, ta, to', 'Ten, ta, to'],
    ['Řekni před slovo ten, ta, nebo to. Hned víš, jakého je rodu.', 'Say ten, ta or to in front of the word. At once you know its gender.', table([t('slovo', 'word'), t('rod', 'gender')], ['ten dub', 'mužský'], ['ta lípa', 'ženský'], ['to poupě', 'střední'])],
    ['Na konec slova nespoléhej. Kost a most končí stejně, a přece je to ta kost a ten most.', 'Do not rely on the end of the word. Kost (bone) and most (bridge) end in the same way, but it is ta kost and ten most.', ['ta *kost*', 'ten *most*']],
    ['Číslo říká, kolik jich je. Jeden je číslo jednotné, víc je číslo množné.', 'The number says how many there are. One is singular (číslo jednotné), more is plural (číslo množné).', ['jednotné: ten *dub*', 'množné: ty *duby*']],
  ),
  lesson('grammar.noun', 2, ['Sedm otázek', 'Seven questions'],
    ['Podstatné jméno mění konec podle toho, jak se na ně ptáš. Těm tvarům říkáme pády.', 'A noun changes its end with the question you ask. These forms are called cases (pády).', ['Kdo to je? *Liška.*', 'Bez koho? Bez *lišky*.', 'Komu? *Lišce.*']],
    ['Pádů je sedm a každý má svou otázku. Tady jsou první čtyři.', 'There are seven cases, and each has a question of its own. Here are the first four.', table(CASE, ['1.', 'kdo, co?', 'liška'], ['2.', 'bez koho, čeho?', 'bez lišky'], ['3.', 'komu, čemu?', 'lišce'], ['4.', 'vidím koho, co?', 'vidím lišku'])],
    ['A tady zbylé tři. Pátý se neptá, tím na někoho voláme.', 'And here are the other three. The fifth asks nothing, we use it to call somebody.', table(CASE, ['5.', 'voláme', 'liško!'], ['6.', 'o kom, o čem?', 'o lišce'], ['7.', 's kým, s čím?', 's liškou'])],
  ),
  lesson('grammar.noun', 3, ['Výslech jednoho slova', 'Questioning a word'],
    ['Zeptej se na slovo celou větou, i s předložkou. Podle otázky poznáš pád.', 'Ask for the word with the whole sentence and with its preposition. The question tells you the case.', ['Sova sedí na *plotě*.', 'Na čem sedí sova?', 'Na *plotě*: 6. pád']],
    ['Stejný tvar může mít různé pády. Kdo něco dělá, stojí v prvním. Koho vidím, stojí ve čtvrtém.', 'The same form can be in different cases. Whoever does something is in the first. Whom I see is in the fourth.', ['*Děvče* nese balík. (1. pád)', 'Vidím *děvče*. (4. pád)']],
    ['Zbývá číslo a rod. Vrať slovo do 1. pádu a dej před ně ten, ta, nebo to.', 'Number and gender are left. Take the word back to case 1 and put ten, ta or to in front of it.', ['běžím s *hříbaty*', 'to hříbě, ta hříbata', '7. pád, množné, střední']],
  ),
  // Verbs -------------------------------------------------------------------------------------
  lesson('grammar.verb', 1, ['Včera, teď a zítra', 'Yesterday, now and tomorrow'],
    ['Sloveso prozradí, kdy se něco děje. Přidej k němu včera, teď, nebo zítra.', 'A verb tells when something happens. Add včera (yesterday), teď (now) or zítra (tomorrow) to it.', table([t('kdy', 'when'), t('sloveso', 'verb'), t('čas', 'tense')], ['včera', 'maloval', 'minulý'], ['teď', 'maluje', 'přítomný'], ['zítra', 'namaluje', 'budoucí'])],
    ['Pozor na slova jako namaluje: s teď k sobě nejdou, se zítra ano. Je to čas budoucí.', 'Beware of words such as namaluje: they do not go with teď (now), but they do with zítra (tomorrow). It is the future.', ['teď *maluje*', 'zítra *namaluje*']],
  ),
  lesson('grammar.verb', 2, ['Kdo to dělá?', 'Who does it?'],
    ['Konec slovesa říká, kdo to dělá a kolik jich je. Zkus před ně já, ty, on, my, vy, oni.', 'The end of a verb says who does it and how many. Try já, ty, on, my, vy, oni in front of it.', table([t('osoba', 'person'), t('jednotné číslo', 'singular'), t('množné číslo', 'plural')], ['1.', 'já skládám', 'my skládáme'], ['2.', 'ty skládáš', 'vy skládáte'], ['3.', 'on skládá', 'oni skládají'])],
    ['V první osobě mluvím o sobě, ve druhé k tobě, ve třetí o někom jiném. Jako v dopise.', 'In person 1 I speak about myself, in person 2 to you, in person 3 about somebody else. Just as in a letter.', ['1. osoba: *já* píšu', '2. osoba: *ty* to čteš', '3. osoba: *on* o tom neví']],
  ),
  lesson('grammar.verb', 3, ['Sloveso ze dvou slov', 'A verb of two words'],
    ['Některá slovesa mají dvě slova. Patří k sobě jako dopis a obálka, čti je dohromady.', 'Some verbs have two words. They belong together like a letter and its envelope, so read them together.', ['Včera *jsem maloval*.', 'Zítra *budu malovat*.']],
    ['Neurčitek neříká kdo ani kdy. Končí na -t nebo -ct a hodí se ke slovu chci.', 'The infinitive (neurčitek) says neither who nor when. It ends in -t or -ct and goes with chci (I want to).', ['chci *malovat*', 'chci *říct*']],
  ),
  // Sentences ---------------------------------------------------------------------------------
  lesson('grammar.sentence', 1, ['Co ta věta chce?', 'What does the sentence want?'],
    ['Věta oznamovací něco říká. Věta tázací se ptá a na konci má otazník.', 'A statement (věta oznamovací) tells something. A question (věta tázací) asks and ends with a question mark.', ['Padá sníh.', 'Padá sníh?']],
    ['Věta rozkazovací chce, aby někdo něco udělal. Věta přací si něco přeje.', 'A command (věta rozkazovací) wants somebody to do something. A wish (věta přací) hopes for something.', ['Otevři deštník!', 'Kéž by nepršelo!']],
    ['Vykřičník sám nerozhodne. Rozkaz říkám klidně, a tak mi stačí tečka.', 'An exclamation mark alone decides nothing. I give my orders calmly, and so a full stop will do.', ['Podej mi hrnek.', 'Neběhej tady.']],
  ),
  lesson('grammar.sentence', 2, ['Počítám slovesa', 'Counting verbs'],
    ['Najdi slovesa, která říkají, co kdo dělá. Kolik jich je, tolik je tam vět.', 'Find the verbs that say what somebody does. There are as many clauses as there are such verbs.', ['Venku *taje*.', 'Venku *taje* a z okapu *kape*.']],
    ['Jedna věta sama je věta jednoduchá. Když se spojí dvě nebo víc, je to souvětí.', 'One clause alone is a simple sentence (věta jednoduchá). Two or more together make a compound sentence (souvětí).', ['jednoduchá: Myš *zpívá*.', 'souvětí: Myš *zpívá* a krtek *spí*.']],
    ['Umí plavat i bude pršet jsou dvě slova, ale počítám je jako jedno sloveso.', 'Umí plavat (can swim) and bude pršet (it will rain) have two words, but I count them as one verb.', ['Myš *umí plavat*.', 'Zítra *bude pršet*.']],
  ),
  lesson('grammar.sentence', 3, ['Spojky a čárky', 'Conjunctions and commas'],
    ['Spojka drží věty pohromadě jako provázek balík. Každá ale říká něco jiného.', 'A conjunction holds clauses together like string round a parcel. But each of them says something different.', ['Zmokl, *protože* pršelo.', 'Měl deštník, *ale* zmokl.']],
    ['Před ale, že, protože, aby a když dávám čárku. Před prosté a, i, nebo ji nedávám.', 'I put a comma before ale, že, protože, aby and když. I put none before a plain a, i or nebo.', ['Kos zpívá*,* protože svítá.', 'Kos zpívá *a* datel ťuká.']],
    ['Když slovo když stojí hned na začátku, čárka počká až za první větu.', 'When the word když stands at the very beginning, the comma waits until the first clause is over.', ['Když svítá*,* kos zpívá.']],
  ),
];
