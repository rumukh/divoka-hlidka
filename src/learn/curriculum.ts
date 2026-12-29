/**
 * What each skill is about: names for the star map, goals for parents, school classes, the kind of
 * exam task it prepares for, and the mechanics it can be played with. docs/curriculum.md tells the
 * whole story.
 */

import { typo } from './czech';
import { SKILLS, STRANDS } from './types';
import type { Mechanic, SkillId, SkillInfo, StrandId, SubjectId, Text, Tier, WorldNumber } from './types';

export const TIERS: readonly Tier[] = [1, 2, 3];

const text = (cs: string, en: string): Text => ({ cs: typo(cs), en });

export interface StrandInfo {
  id: StrandId;
  subject: SubjectId;
  name: Text;
  /** Name of the constellation in the star map. */
  nickname: Text;
}

const strand = (id: StrandId, name: Text, nickname: Text, subject: SubjectId = 'maths'): StrandInfo => ({ id, subject, name, nickname });

export const SUBJECT_NAME: Record<SubjectId, Text> = {
  maths: text('Matematika', 'Maths'),
  czech: text('Čeština', 'Czech'),
};

export const STRAND_INFO: Record<StrandId, StrandInfo> = {
  calc: strand('calc', text('Počítání', 'Calculation'), text('Velký netopýr', 'The Great Bat')),
  number: strand('number', text('Velká čísla', 'Large numbers'), text('Poštovní vůz', 'The Mail Coach')),
  written: strand('written', text('Písemné počítání', 'Written calculation'), text('Kapka inkoustu', 'The Drop of Ink')),
  unknown: strand('unknown', text('Neznámé číslo', 'Unknown numbers'), text('Zlatý klíč', 'The Golden Key')),
  compare: strand('compare', text('Porovnávání', 'Comparing'), text('Měsíční váhy', 'The Moon Scales')),
  parts: strand('parts', text('Části celku', 'Parts of a whole'), text('Půlměsíc', 'The Half Moon')),
  story: strand('story', text('Slovní úlohy', 'Word problems'), text('Loďka na rybníku', 'The Boat on the Pond')),
  pattern: strand('pattern', text('Řady a vzory', 'Sequences and patterns'), text('Svítící housenka', 'The Glowing Caterpillar')),
  units: strand('units', text('Jednotky', 'Units'), text('Přesýpací hodiny', 'The Hourglass')),
  geometry: strand('geometry', text('Geometrie', 'Geometry'), text('Noční motýl', 'The Night Butterfly')),
  data: strand('data', text('Grafy a tabulky', 'Charts and tables'), text('Soví oči', 'The Owl’s Eyes')),
  spell: strand('spell', text('Pravopis', 'Spelling'), text('Husí brk', 'The Goose Quill'), 'czech'),
  words: strand('words', text('Slova', 'Words'), text('Strom slov', 'The Word Tree'), 'czech'),
  grammar: strand('grammar', text('Mluvnice', 'Grammar'), text('Knihovní žebřík', 'The Library Ladder'), 'czech'),
  read: strand('read', text('Čtení', 'Reading'), text('Otevřená kniha', 'The Open Book'), 'czech'),
};

type Grades = readonly [2 | 3 | 4 | 5, 2 | 3 | 4 | 5, 2 | 3 | 4 | 5];

function skill(id: SkillId, name: Text, grades: Grades, goals: readonly [Text, Text, Text], exam: Text, mechanics: readonly Mechanic[], words?: number): SkillInfo {
  return {
    id,
    strand: id.split('.')[0] as StrandId,
    name,
    goals: { 1: goals[0], 2: goals[1], 3: goals[2] },
    grade: { 1: grades[0], 2: grades[1], 3: grades[2] },
    exam,
    mechanics: { 1: [...mechanics], 2: [...mechanics], 3: [...mechanics] },
    ...(words ? { words } : {}),
  };
}

/** What world 2 brings. */
const later = (info: SkillInfo): SkillInfo => ({ ...info, world: 2 });

export const SKILL_INFO: Record<SkillId, SkillInfo> = {
  'calc.addsub': skill(
    'calc.addsub',
    text('Sčítání a odčítání', 'Adding and subtracting'),
    [2, 3, 4],
    [
      text('Sčítá a odčítá do 100 bez přechodu přes desítku a s celými desítkami.', 'Adds and subtracts within 100 without carrying and with whole tens.'),
      text('Sčítá a odčítá z hlavy do 100 i s přechodem přes desítku.', 'Adds and subtracts within 100 in the head, also with carrying.'),
      text('Sečte tři čísla výhodným způsobem a počítá s celými stovkami do 1 000.', 'Adds three numbers in a clever order and works with round hundreds up to 1,000.'),
    ],
    text('Krátké výpočty v úloze 1 a pomocné výpočty v téměř každé další úloze.', 'Short calculations in task 1 and the working in almost every other task.'),
    ['pick', 'tunnel', 'lock', 'hunt'],
  ),
  'calc.muldiv': skill(
    'calc.muldiv',
    text('Násobilka a dělení', 'Times tables and division'),
    [2, 3, 4],
    [
      text('Zná násobilku 2, 3, 4, 5 a 10.', 'Knows the times tables of 2, 3, 4, 5 and 10.'),
      text('Zná celou malou násobilku a dělí v jejím oboru.', 'Knows all the times tables up to 10 and divides within them.'),
      text('Násobí a dělí i celé desítky, například 30 · 4 nebo 240 : 6.', 'Also multiplies and divides whole tens, such as 30 · 4 or 240 : 6.'),
    ],
    text('Výpočty v úloze 1; bez jisté násobilky se nedá dokončit většina slovních úloh.', 'Calculations in task 1; most word problems cannot be finished without fluent tables.'),
    ['pick', 'tunnel', 'lock', 'chain', 'hunt'],
  ),
  'calc.order': skill(
    'calc.order',
    text('Pořadí výpočtu', 'Order of operations'),
    [3, 3, 4],
    [
      text('Ví, že násobení má přednost před sčítáním a odčítáním.', 'Knows that multiplication comes before addition and subtraction.'),
      text('Počítá se závorkami.', 'Works with brackets.'),
      text('Zvládne příklady se dvěma součiny nebo podíly, například 45 − 15 : 5.', 'Handles expressions with two products or quotients, such as 45 − 15 : 5.'),
    ],
    text('Úloha 1: výpočet se závorkami a více operacemi je v testu každý rok.', 'Task 1: a calculation with brackets and several operations appears every year.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'number.place': later(skill(
    'number.place',
    text('Číslice a řády', 'Digits and places'),
    [3, 4, 4],
    [
      text('Ví, kolik stovek, desítek a jednotek má trojciferné číslo, a nesplete se ani s nulou uprostřed.', 'Knows how many hundreds, tens and ones a three-digit number has and is not misled by a zero in the middle.'),
      text('Rozloží a složí čísla do 10 000 a ví, jakou hodnotu má která číslice.', 'Takes apart and puts together numbers to 10,000 and knows the value of each digit.'),
      text('Čte, zapisuje a skládá čísla do milionu.', 'Reads, writes and builds numbers to a million.'),
    ],
    text('Zápis čísel, rozklad podle řádů a úlohy s kartičkami číslic.', 'Writing numbers, splitting them by place value, and tasks with digit cards.'),
    ['pick', 'tunnel', 'lock', 'hunt'],
  )),
  'number.compare': later(skill(
    'number.compare',
    text('Větší a menší čísla', 'Greater and smaller numbers'),
    [3, 4, 4],
    [
      text('Porovná a seřadí čísla do 1 000 a ví, které číslo je hned před a hned za.', 'Compares and orders numbers to 1,000 and knows which number comes just before and just after.'),
      text('Porovná čísla do 10 000 a počítá po desítkách, stovkách a tisících i přes nulu.', 'Compares numbers to 10,000 and counts in tens, hundreds and thousands, also across zeros.'),
      text('Porovná a seřadí čísla do milionu.', 'Compares and orders numbers to a million.'),
    ],
    text('Řazení čísel, nejmenší a největší možné číslo, čtení hodnot v tabulkách.', 'Ordering numbers, the smallest and the greatest possible number, reading values in tables.'),
    ['pick', 'tunnel', 'hunt', 'chain'],
  )),
  'number.round': later(skill(
    'number.round',
    text('Zaokrouhlování a odhad', 'Rounding and estimating'),
    [3, 4, 4],
    [
      text('Zaokrouhlí číslo na desítky.', 'Rounds a number to tens.'),
      text('Zaokrouhlí číslo na stovky a na tisíce.', 'Rounds a number to hundreds and to thousands.'),
      text('Odhadne výsledek a pozná, která čísla se zaokrouhlí stejně.', 'Estimates a result and sees which numbers round to the same one.'),
    ],
    text('Odhady výsledků a kontrola, jestli odpověď dává smysl.', 'Estimating results and checking whether an answer makes sense.'),
    ['pick', 'tunnel', 'lock', 'hunt'],
  )),
  'written.add': later(skill(
    'written.add',
    text('Písemné sčítání a odčítání', 'Written addition and subtraction'),
    [3, 4, 4],
    [
      text('Sečte a odečte pod sebou trojciferná čísla s jedním přechodem.', 'Adds and subtracts three-digit numbers in columns with one carry.'),
      text('Zvládne i více přechodů a čtyřciferná čísla.', 'Also handles several carries and four-digit numbers.'),
      text('Doplní chybějící číslice a sečte tři čísla najednou.', 'Fills in missing digits and adds three numbers at once.'),
    ],
    text('Výpočty s většími čísly ve slovních úlohách a doplňování číslic.', 'Calculations with larger numbers in word problems, and filling in digits.'),
    ['pick', 'tunnel', 'lock'],
  )),
  'written.times': later(skill(
    'written.times',
    text('Násobení větších čísel', 'Multiplying larger numbers'),
    [3, 4, 4],
    [
      text('Násobí dvojciferné číslo po částech: 4 · 23 = 80 + 12.', 'Multiplies a two-digit number in parts: 4 · 23 = 80 + 12.'),
      text('Násobí písemně trojciferné číslo jednociferným.', 'Multiplies a three-digit number by one digit on paper.'),
      text('Násobí i čtyřciferná čísla a celé desítky, například 24 · 30.', 'Also multiplies four-digit numbers and whole tens, such as 24 · 30.'),
    ],
    text('Výpočty v úloze 1 a násobení cen, vzdáleností a počtů ve slovních úlohách.', 'Calculations in task 1 and multiplying prices, distances and amounts in word problems.'),
    ['pick', 'tunnel', 'lock'],
  )),
  'written.divide': later(skill(
    'written.divide',
    text('Dělení větších čísel', 'Dividing larger numbers'),
    [3, 4, 4],
    [
      text('Dělí dvojciferné číslo po částech: 72 : 3 = 20 + 4.', 'Divides a two-digit number in parts: 72 : 3 = 20 + 4.'),
      text('Dělí písemně trojciferné číslo jednociferným.', 'Divides a three-digit number by one digit on paper.'),
      text('Dělí se zbytkem a ověří výsledek zkouškou.', 'Divides with a remainder and checks the result.'),
    ],
    text('Výpočty v úloze 1 a rozdělování na stejné části ve slovních úlohách.', 'Calculations in task 1 and dividing into equal parts in word problems.'),
    ['pick', 'tunnel', 'lock'],
  )),
  'unknown.box': skill(
    'unknown.box',
    text('Chybějící číslo', 'The missing number'),
    [2, 3, 4],
    [
      text('Doplní chybějící číslo do součtu nebo rozdílu.', 'Fills in the missing number in a sum or a difference.'),
      text('Doplní chybějící číslo i v násobení a dělení.', 'Also fills in the missing number in multiplication and division.'),
      text('Najde chybějící číslo v příkladu se dvěma operacemi.', 'Finds the missing number in an expression with two operations.'),
    ],
    text('Doplňování čísel do rovností, tabulek a magických čtverců.', 'Filling numbers into equations, tables and magic squares.'),
    ['pick', 'lock'],
  ),
  'unknown.think': skill(
    'unknown.think',
    text('Myslím si číslo', 'I think of a number'),
    [3, 3, 4],
    [
      text('Najde myšlené číslo, když se s ním stala jedna věc.', 'Finds the secret number after one operation.'),
      text('Zvládne to i s násobením, dělením a polovinou.', 'Also does it with multiplying, dividing and halves.'),
      text('Postupuje pozpátku přes dva kroky.', 'Works backwards through two steps.'),
    ],
    text('Úlohy o neznámém čísle, které se řeší odzadu.', 'Problems about an unknown number, solved from the end.'),
    ['pick', 'lock'],
  ),
  'compare.more': skill(
    'compare.more',
    text('O kolik více, o kolik méně', 'How many more, how many fewer'),
    [2, 3, 4],
    [
      text('Vypočítá množství, které je o několik větší nebo menší.', 'Finds an amount that is greater or smaller by a given number.'),
      text('Pozná, kdo má více, i když je věta otočená: „Vlnka má 12, to je o 4 více než Rezek.“', 'Sees who has more even when the sentence is turned round: “Vlnka has 12, that is 4 more than Rezek.”'),
      text('Zjistí, kolik mají oba dohromady, i když jedno z čísel není řečené přímo.', 'Finds how many both have together even when one number is not given directly.'),
    ],
    text('Vztah „o několik více“ je základem většiny slovních úloh v testu.', 'The relation “so many more” is the basis of most word problems in the exam.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'compare.times': skill(
    'compare.times',
    text('Kolikrát více, kolikrát méně', 'How many times as many'),
    [3, 3, 4],
    [
      text('Vypočítá množství, které je několikrát větší nebo menší.', 'Finds an amount that is several times greater or smaller.'),
      text('Nesplete se, když je věta otočená.', 'Is not misled when the sentence is turned round.'),
      text('Zjistí, kolik mají oba dohromady, a umí si to nakreslit na stejné díly.', 'Finds how many both have together and can draw it as equal parts.'),
    ],
    text('Vztah „několikrát více“ v úlohách o počtech, cenách a hmotnostech.', 'The relation “several times as many” in problems about numbers, prices and masses.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'compare.which': skill(
    'compare.which',
    text('O kolik, nebo kolikrát?', 'How many more, or how many times?'),
    [2, 3, 4],
    [
      text('Odpoví na otázku „o kolik více“.', 'Answers the question “how many more”.'),
      text('Odpoví na otázku „kolikrát více“.', 'Answers the question “how many times as many”.'),
      text('Obě otázky bezpečně rozliší.', 'Tells the two questions apart reliably.'),
    ],
    text('Otázky „o kolik“ a „kolikrát“ stojí v testu často hned vedle sebe.', 'The questions “how many more” and “how many times” often stand side by side in the exam.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'parts.picture': skill(
    'parts.picture',
    text('Části na obrázku', 'Parts in pictures'),
    [3, 4, 4],
    [
      text('Pozná na obrázku polovinu, třetinu a čtvrtinu.', 'Recognises a half, a third and a quarter in a picture.'),
      text('Pozná i dvě třetiny nebo tři čtvrtiny a ví, že díly musí být stejné.', 'Also recognises two thirds or three quarters and knows that the parts must be equal.'),
      text('Najde na různých obrázcích stejně velkou část.', 'Finds equally large parts in different pictures.'),
    ],
    text('Úlohy o částech celku, často s obrázkem nebo kruhovým grafem.', 'Problems about parts of a whole, often with a picture or a pie chart.'),
    ['gates'],
  ),
  'parts.of': skill(
    'parts.of',
    text('Polovina, třetina, čtvrtina', 'A half, a third, a quarter'),
    [3, 3, 4],
    [
      text('Vypočítá polovinu, třetinu a čtvrtinu z menšího počtu.', 'Works out a half, a third and a quarter of a small number.'),
      text('Vypočítá i pětinu, šestinu nebo desetinu.', 'Also works out a fifth, a sixth or a tenth.'),
      text('Zjistí, kolik zbývá, a vypočítá i několik dílů nebo celek z jedné části.', 'Finds what is left, several parts, or the whole from one part.'),
    ],
    text('Úlohy, kde se utratí třetina, zbude čtvrtina nebo se z části hledá celek.', 'Problems where a third is spent, a quarter remains, or the whole is found from a part.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'story.steps': skill(
    'story.steps',
    text('Úlohy na dva kroky', 'Two-step stories'),
    [3, 3, 4],
    [
      text('Vyřeší příběh, ve kterém něco přibude a něco ubude.', 'Solves a story in which something is added and something is taken away.'),
      text('Vyřeší příběh, kde se násobí a pak přičítá nebo odečítá.', 'Solves a story with a multiplication followed by adding or subtracting.'),
      text('Zvládne nákupy a pozná číslo, které k řešení nepotřebuje.', 'Handles shopping and spots a number that is not needed.'),
    ],
    text('Slovní úlohy na dva a více kroků tvoří největší část testu.', 'Word problems with two or more steps make up the largest part of the exam.'),
    ['pick', 'lock'],
  ),
  'story.share': skill(
    'story.share',
    text('Rozdělování', 'Sharing'),
    [2, 3, 4],
    [
      text('Rozdělí věci spravedlivě.', 'Shares things out fairly.'),
      text('Počítá se zbytkem a ví, co se zbytkem udělat.', 'Divides with a remainder and knows what to do with it.'),
      text('Vyřeší, kolik nejvíce nebo nejméně, a kdy se dvě věci zase potkají.', 'Works out the most and the fewest possible, and when two things meet again.'),
    ],
    text('Otázky „kolik nejméně“ a „kolik nejvíce“, dělení se zbytkem, řady a sloupce.', 'Questions about the fewest and the most, remainders, rows and columns.'),
    ['pick', 'lock'],
  ),
  'story.price': later(skill(
    'story.price',
    text('Ceny a poštovné', 'Prices and postage'),
    [3, 4, 4],
    [
      text('Najde cenu v ceníku a sečte, kolik se zaplatí.', 'Finds a price in a price list and adds up what has to be paid.'),
      text('Vynásobí cenu počtem kusů a zjistí, kolik se vrátí.', 'Multiplies a price by the number of pieces and finds the change.'),
      text('Vybere levnější možnost a zjistí, kolik kusů se dá nejvýš koupit.', 'Chooses the cheaper way and finds how many pieces can be bought at most.'),
    ],
    text('Úlohy 3, 4 a 9: ceny a sazby, často s tabulkou a na více kroků.', 'Tasks 3, 4 and 9: prices and rates, often with a table and in several steps.'),
    ['pick', 'tunnel', 'lock'],
  )),
  'pattern.sequence': skill(
    'pattern.sequence',
    text('Číselné řady', 'Number sequences'),
    [2, 3, 4],
    [
      text('Pokračuje v řadě, která roste pořád o stejně.', 'Continues a sequence that grows by the same number.'),
      text('Pokračuje v řadě, která klesá nebo se zdvojnásobuje.', 'Continues a sequence that falls or doubles.'),
      text('Najde pravidlo, i když se skoky zvětšují nebo střídají.', 'Finds the rule even when the jumps grow or take turns.'),
    ],
    text('Úloha 14: pravidelnosti, které se opakují nebo rostou.', 'Task 14: patterns that repeat or grow.'),
    ['chain', 'pick'],
  ),
  'pattern.figure': skill(
    'pattern.figure',
    text('Rostoucí obrazce', 'Growing patterns'),
    [3, 3, 4],
    [
      text('Zjistí, kolik dílků má další obrazec.', 'Finds how many pieces the next figure has.'),
      text('Dopočítá se i obrazce, který na obrázku není.', 'Works out a figure that is not in the picture.'),
      text('Najde pravidlo čtverců a trojúhelníků a použije ho pozpátku.', 'Finds the rule of squares and triangles and uses it backwards.'),
    ],
    text('Úloha 14: řada obrazců a otázka na některý z dalších.', 'Task 14: a row of figures and a question about a later one.'),
    ['pick', 'lock'],
  ),
  'units.time': skill(
    'units.time',
    text('Hodiny a čas', 'Clocks and time'),
    [2, 3, 4],
    [
      text('Pozná celé hodiny a půlhodiny a ví, že hodina má 60 minut.', 'Reads full and half hours and knows that an hour has 60 minutes.'),
      text('Rozumí „čtvrt na“ a „tři čtvrtě na“ a zjistí, jak dlouho něco trvalo.', 'Understands Czech quarter hours and finds how long something took.'),
      text('Počítá s časem i přes celou hodinu.', 'Works with time across the full hour.'),
    ],
    text('Úlohy o jízdních řádech, délce zápasu nebo rychlosti práce.', 'Problems about timetables, the length of a match or the speed of work.'),
    ['pick', 'tunnel', 'lock', 'gates'],
  ),
  'units.length': skill(
    'units.length',
    text('Délka', 'Length'),
    [3, 3, 4],
    [
      text('Převádí metry a centimetry.', 'Converts metres and centimetres.'),
      text('Převádí centimetry a milimetry, kilometry a metry.', 'Converts centimetres and millimetres, kilometres and metres.'),
      text('Sčítá, odčítá a dělí délky v různých jednotkách.', 'Adds, subtracts and divides lengths in different units.'),
    ],
    text('Převody jednotek v úloze 2 a délky ve slovních úlohách.', 'Converting units in task 2, and lengths in word problems.'),
    ['pick', 'tunnel', 'lock', 'hunt'],
  ),
  'units.mass': skill(
    'units.mass',
    text('Hmotnost', 'Mass'),
    [3, 3, 4],
    [
      text('Ví, že kilogram má 1 000 gramů, a odhadne, co kolik váží.', 'Knows that a kilogram has 1,000 grams and can estimate what weighs how much.'),
      text('Sčítá, odčítá a porovnává hmotnosti.', 'Adds, subtracts and compares masses.'),
      text('Vypočítá cenu podle hmotnosti a rozumí rovnováze na vahách.', 'Works out a price by weight and understands balanced scales.'),
    ],
    text('Úlohy o ceně za 100 g nebo za kilogram a o vahách v rovnováze.', 'Problems about the price of 100 g or a kilogram and about balanced scales.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'units.plan': later(skill(
    'units.plan',
    text('Jízdní řád a kalendář', 'Timetables and calendars'),
    [3, 4, 4],
    [
      text('Vyčte z jízdního řádu, kdy co jede, a převádí týdny na dny a minuty na sekundy.', 'Reads from a timetable what leaves when, and turns weeks into days and minutes into seconds.'),
      text('Zjistí, jak dlouho cesta trvá a kdy skončí, i přes celou hodinu.', 'Finds how long a journey takes and when it ends, also across the full hour.'),
      text('Najde spojení s přestupem a počítá dny v kalendáři i přes konec měsíce.', 'Finds a connection with a change and counts days in the calendar, also across the end of a month.'),
    ],
    text('Úlohy o čase a jízdních řádech v úlohách 2 a 12.', 'Problems about time and timetables in tasks 2 and 12.'),
    ['pick', 'tunnel', 'lock'],
  )),
  'geometry.shapes': skill(
    'geometry.shapes',
    text('Tvary', 'Shapes'),
    [2, 3, 4],
    [
      text('Pozná a pojmenuje kruh, trojúhelník, čtverec a obdélník.', 'Recognises and names a circle, a triangle, a square and a rectangle.'),
      text('Spočítá strany a vrcholy a pozná pětiúhelník a šestiúhelník.', 'Counts sides and corners and recognises a pentagon and a hexagon.'),
      text('Pozná tvar i otočený a najde v něm pravé úhly a stejně dlouhé strany.', 'Recognises a turned shape and finds its right angles and equal sides.'),
    ],
    text('Slova potřebná pro konstrukční úlohu 7 a pro úlohy o obrazcích.', 'The words needed for the construction task 7 and for problems about shapes.'),
    ['gates', 'tunnel'],
  ),
  'geometry.symmetry': skill(
    'geometry.symmetry',
    text('Souměrnost', 'Symmetry'),
    [3, 4, 4],
    [
      text('Pozná obrázek, který má obě půlky stejné.', 'Recognises a picture with two matching halves.'),
      text('Najde druhou půlku souměrného obrázku.', 'Finds the second half of a symmetrical picture.'),
      text('Hlídá vzdálenost od osy a pozná obrázek, který souměrný není.', 'Watches the distance from the axis and spots a picture that is not symmetrical.'),
    ],
    text('Doplňování souměrných obrazců ve čtvercové síti a rýsování osy.', 'Completing symmetrical figures in a grid and drawing an axis.'),
    ['gates', 'tunnel'],
  ),
  'geometry.grid': skill(
    'geometry.grid',
    text('Čtverečky a obvod', 'Squares and perimeter'),
    [3, 4, 4],
    [
      text('Spočítá, kolik čtverečků obrazec zabírá.', 'Counts how many squares a figure covers.'),
      text('Obejde obrazec dokola a spočítá jeho obvod.', 'Goes round a figure and counts its perimeter.'),
      text('Spojuje půlky čtverečků a z obvodu zjistí chybějící stranu.', 'Joins half squares and finds a missing side from the perimeter.'),
    ],
    text('Obsah a obvod obrazce ve čtvercové síti jsou v testu téměř každý rok.', 'Area and perimeter of a figure in a grid appear almost every year.'),
    ['pick', 'lock'],
  ),
  'geometry.cubes': skill(
    'geometry.cubes',
    text('Stavby z kostek', 'Cube buildings'),
    [2, 3, 4],
    [
      text('Spočítá kostky ve stavbě, kde je všechno vidět.', 'Counts the cubes of a building in which all can be seen.'),
      text('Započítá i kostky, které jsou schované.', 'Also counts the hidden cubes.'),
      text('Zjistí, kolik kostek chybí do celé krychle nebo kvádru.', 'Finds how many cubes are missing to a full cube or cuboid.'),
    ],
    text('Prostorová úloha 11, 12 nebo 13 o tělesech složených z krychliček.', 'The spatial task 11, 12 or 13 about solids made of small cubes.'),
    ['pick', 'lock'],
  ),
  'geometry.line': skill(
    'geometry.line',
    text('Číselná osa', 'The number line'),
    [2, 3, 4],
    [
      text('Přečte číslo na číselné ose.', 'Reads a number on a number line.'),
      text('Zjistí, jak velký je na ose jeden dílek.', 'Finds how much one gap on the line is worth.'),
      text('Najde číslo uprostřed mezi dvěma jinými a čte osu po desítkách a stovkách.', 'Finds the number halfway between two others and reads lines in tens and hundreds.'),
    ],
    text('Čtení stupnic a os v grafech a úlohy o vzdálenostech na přímce.', 'Reading scales and chart axes, and problems about distances on a line.'),
    ['pick', 'lock'],
  ),
  'geometry.perimeter': later(skill(
    'geometry.perimeter',
    text('Obvod z délek stran', 'Perimeter from the sides'),
    [3, 4, 4],
    [
      text('Sečte strany trojúhelníku nebo obdélníku.', 'Adds up the sides of a triangle or a rectangle.'),
      text('Vypočítá obvod čtverce a obdélníku, i když jsou popsané jen potřebné strany.', 'Works out the perimeter of a square and a rectangle when only the necessary sides are given.'),
      text('Z obvodu zjistí chybějící stranu a zvládne i tvar složený z obdélníků.', 'Finds a missing side from the perimeter and handles a shape made of rectangles.'),
    ],
    text('Obvody a délky složených obrazců v úlohách 6, 11 a 12.', 'Perimeters and lengths of compound shapes in tasks 6, 11 and 12.'),
    ['pick', 'tunnel', 'lock'],
  )),
  'geometry.lines': later(skill(
    'geometry.lines',
    text('Přímky a trojúhelníky', 'Lines and triangles'),
    [3, 4, 4],
    [
      text('Rozliší úsečku, polopřímku a přímku.', 'Tells apart a segment, a half-line and a line.'),
      text('Pozná rovnoběžky, různoběžky a kolmice.', 'Recognises parallel, intersecting and perpendicular lines.'),
      text('Pozná rovnostranný, rovnoramenný a pravoúhlý trojúhelník a poloměr a průměr kružnice.', 'Recognises equilateral, isosceles and right-angled triangles, and the radius and the diameter of a circle.'),
    ],
    text('Slova, bez kterých se nedá narýsovat konstrukční úloha 7.', 'The words without which the construction in task 7 cannot be drawn.'),
    ['gates', 'tunnel'],
  )),
  'data.chart': skill(
    'data.chart',
    text('Grafy a tabulky', 'Charts and tables'),
    [3, 3, 4],
    [
      text('Přečte z grafu nebo tabulky jednu hodnotu.', 'Reads one value from a chart or a table.'),
      text('Porovná dvě hodnoty a přečte i sloupec, který končí mezi čarami.', 'Compares two values and reads a column that ends between two lines.'),
      text('Rozhodne, jestli je tvrzení o grafu pravdivé.', 'Decides whether a statement about a chart is true.'),
    ],
    text('Úloha 8: tvrzení o grafu nebo tabulce s odpovědí ANO, či NE.', 'Task 8: statements about a chart or a table, answered YES or NO.'),
    ['pick', 'tunnel', 'lock'],
  ),
  'spell.first': skill(
    'spell.first',
    text('Vyjmenovaná slova B, L, M', 'Listed words: B, L, M'),
    [3, 3, 3],
    [
      text('Zná vyjmenovaná slova po B, L a M a ví, že v ostatních se píše i.', 'Knows the listed words after B, L and M and that all others are written with i.'),
      text('Odvodí i příbuzná slova: „kobylka“ se píše jako „kobyla“.', 'Also works out related words: “kobylka” is spelled like “kobyla”.'),
      text('Rozliší ve větě slova, která znějí stejně, například „byl“ a „bil“.', 'Tells apart words that sound the same in a sentence, such as “byl” and “bil”.'),
    ],
    text('Doplňování i a y do slov a hledání chyb v textu; pravopis dává asi 8 bodů z 50.', 'Filling i and y into words and finding mistakes in a text; spelling brings about 8 points of 50.'),
    ['pick', 'tunnel', 'hunt'],
    6,
  ),
  'spell.second': skill(
    'spell.second',
    text('Vyjmenovaná slova P, S, V, Z', 'Listed words: P, S, V, Z'),
    [3, 3, 3],
    [
      text('Zná vyjmenovaná slova po P, S, V a Z a ví, že v ostatních se píše i.', 'Knows the listed words after P, S, V and Z and that all others are written with i.'),
      text('Odvodí příbuzná slova a pozná předponu vy-, vý-.', 'Works out related words and recognises the prefix vy-, vý-.'),
      text('Rozliší ve větě slova, která znějí stejně, například „výr“ a „vír“.', 'Tells apart words that sound the same in a sentence, such as “výr” and “vír”.'),
    ],
    text('Doplňování i a y do slov a hledání chyb v textu, dohromady se slovy po B, L a M.', 'Filling i and y into words and finding mistakes in a text, together with the words after B, L and M.'),
    ['pick', 'tunnel', 'hunt'],
    6,
  ),
  'spell.letters': skill(
    'spell.letters',
    text('Zrádná písmena', 'Tricky letters'),
    [2, 2, 3],
    [
      text('Píše správně i a y po tvrdých a měkkých souhláskách a rozliší ú a ů.', 'Writes i and y correctly after hard and soft consonants and tells ú from ů.'),
      text('Odůvodní si poslední písmeno ve slovech jako „hrad“ a píše správně ě.', 'Can explain the last letter of words such as “hrad” and writes ě correctly.'),
      text('Zvládne všechna tato pravidla najednou, i uprostřed slova a ve větě.', 'Handles all these rules at once, also in the middle of a word and in a sentence.'),
    ],
    text('Chyby v textu: v testu se hledají slova, která jsou napsaná špatně.', 'Mistakes in a text: the exam asks for the words that are spelled wrongly.'),
    ['pick', 'tunnel', 'hunt'],
    6,
  ),
  'spell.capitals': later(skill(
    'spell.capitals',
    text('Velká písmena', 'Capital letters'),
    [3, 4, 4],
    [
      text('Píše velké písmeno ve jménech lidí, zvířat a měst a malé v obyčejných slovech.', 'Writes a capital letter in the names of people, animals and towns and a small one in ordinary words.'),
      text('Zvládne i ulice, řeky, hory a státy, jak stojí na adresách.', 'Also handles streets, rivers, mountains and countries as they stand on addresses.'),
      text('Nesplete se u slov jako „pražský“, „Karlův“, „Vánoce“ a „vánoční“.', 'Is not misled by words such as “pražský”, “Karlův”, “Vánoce” and “vánoční”.'),
    ],
    text('Chyby v textu: v testu se hledají slova, která jsou napsaná špatně.', 'Mistakes in a text: the exam asks for the words that are spelled wrongly.'),
    ['pick', 'tunnel', 'hunt'],
    5,
  )),
  'words.family': skill(
    'words.family',
    text('Příbuzná slova', 'Word families'),
    [3, 3, 4],
    [
      text('Pozná, že „lesník“ je příbuzný se slovem „les“, ale „strom“ ne.', 'Sees that “lesník” is related to “les”, but “strom” is not.'),
      text('Nenechá se zmást slovem, které se jen podobá, například „losos“.', 'Is not misled by a word that only looks alike, such as “losos”.'),
      text('Najde slovo, které do rodiny nepatří, i když se kořen mění („noha“, „nožka“).', 'Finds the word that is not in the family even when the root changes (“noha”, “nožka”).'),
    ],
    text('Úlohy o stavbě slov: slova příbuzná, kořen a slova bez předpony. Asi 4 body z 50.', 'Tasks about how words are built: related words, roots and prefixes. About 4 points of 50.'),
    ['pick', 'gates', 'tunnel', 'hunt'],
    4,
  ),
  'words.meaning': skill(
    'words.meaning',
    text('Význam slov', 'What words mean'),
    [2, 3, 3],
    [
      text('Najde opak slova.', 'Finds the opposite of a word.'),
      text('Najde slovo, které znamená skoro totéž.', 'Finds a word that means nearly the same.'),
      text('Pozná, co mají slova společného a které mezi ně nepatří.', 'Sees what words have in common and which one does not belong.'),
    ],
    text('Slova stejného a opačného významu a slova nadřazená. Asi 3 body z 50.', 'Synonyms, opposites and general words. About 3 points of 50.'),
    ['pick', 'gates', 'tunnel', 'hunt'],
    5,
  ),
  'grammar.kinds': skill(
    'grammar.kinds',
    text('Slovní druhy', 'Kinds of words'),
    [3, 3, 4],
    [
      text('Pozná podstatné jméno, přídavné jméno a sloveso.', 'Recognises a noun, an adjective and a verb.'),
      text('Pozná i zájmeno, číslovku, příslovce a předložku.', 'Also recognises a pronoun, a numeral, an adverb and a preposition.'),
      text('Určí slovní druh ve větě, i spojku a citoslovce.', 'Names the kind of a word in a sentence, also a conjunction and an interjection.'),
    ],
    text('Určování slovních druhů ve větách; slovní druhy a tvary slov dávají asi 9 bodů z 50.', 'Naming the kinds of words in sentences; kinds and forms of words bring about 9 points of 50.'),
    ['pick', 'gates', 'tunnel', 'hunt'],
    5,
  ),
  'grammar.noun': later(skill(
    'grammar.noun',
    text('Podstatná jména', 'Nouns'),
    [3, 3, 4],
    [
      text('Určí u podstatného jména rod a číslo.', 'Names the gender and the number of a noun.'),
      text('Zeptá se pádovou otázkou a pozná pád.', 'Asks the question of a case and recognises the case.'),
      text('Určí pád, číslo a rod slova ve větě.', 'Names the case, the number and the gender of a word in a sentence.'),
    ],
    text('Tvary podstatných jmen; slovní druhy a tvary slov dávají asi 9 bodů z 50.', 'Forms of nouns; kinds and forms of words bring about 9 points of 50.'),
    ['pick', 'gates', 'tunnel', 'hunt'],
    4,
  )),
  'grammar.verb': later(skill(
    'grammar.verb',
    text('Slovesa', 'Verbs'),
    [3, 3, 4],
    [
      text('Pozná, jestli se něco stalo, děje se to, nebo se to teprve stane.', 'Sees whether something has happened, is happening or is still going to happen.'),
      text('Určí osobu a číslo slovesa.', 'Names the person and the number of a verb.'),
      text('Určí osobu, číslo a čas i u složených tvarů a pozná neurčitek.', 'Names person, number and tense, also of forms with two words, and recognises the infinitive.'),
    ],
    text('Tvary sloves; slovní druhy a tvary slov dávají asi 9 bodů z 50.', 'Forms of verbs; kinds and forms of words bring about 9 points of 50.'),
    ['pick', 'gates', 'tunnel', 'hunt'],
    4,
  )),
  'grammar.sentence': later(skill(
    'grammar.sentence',
    text('Věty a spojky', 'Sentences and conjunctions'),
    [3, 3, 4],
    [
      text('Pozná větu oznamovací, tázací, rozkazovací a přací.', 'Recognises statements, questions, commands and wishes.'),
      text('Rozliší větu jednoduchou a souvětí.', 'Tells a simple sentence from a compound one.'),
      text('Spojí věty správnou spojkou a ví, před kterou se píše čárka.', 'Joins sentences with the right conjunction and knows which ones need a comma.'),
    ],
    text('Věta jednoduchá a souvětí, spojky a stavba vět; asi 2 body z 50, a pomáhá i při čtení.', 'Simple and compound sentences, conjunctions; about 2 points of 50, and a help in reading.'),
    ['pick', 'gates', 'tunnel'],
  )),
  'read.facts': skill(
    'read.facts',
    text('Co se v textu píše', 'What the text says'),
    [2, 3, 4],
    [
      text('Najde v krátkém textu odpověď, která tam přímo stojí.', 'Finds an answer that is given directly in a short text.'),
      text('Najde ji, i když je řečená jinými slovy.', 'Finds it even when it is said in other words.'),
      text('Pozná, co z textu vyplývá a co se v něm vůbec nepíše.', 'Tells what follows from a text and what it does not say at all.'),
    ],
    text('Tvrzení o textu s odpovědí ANO, či NE. Práce s texty dává asi 22 bodů z 50, nejvíc ze všeho.', 'Statements about a text, answered YES or NO. Working with texts brings about 22 points of 50, the most of all.'),
    ['pick', 'tunnel'],
  ),
  'read.whole': skill(
    'read.whole',
    text('O čem text je', 'What the text is about'),
    [2, 3, 4],
    [
      text('Ví, co se stalo dříve a co později.', 'Knows what happened earlier and what later.'),
      text('Najde důvod a vybere nadpis, který se k textu hodí.', 'Finds a reason and chooses a title that suits the text.'),
      text('Pozná, co chtěl text říct jako celek.', 'Sees what the text as a whole wanted to say.'),
    ],
    text('Pořadí vět a částí příběhu, hlavní myšlenka a nadpis; jedna až dvě úlohy v každém testu.', 'The order of sentences and parts of a story, the main idea and the title; one or two tasks in every exam.'),
    ['pick'],
  ),
};

export const strandOf = (id: SkillId): StrandId => SKILL_INFO[id].strand;

export const subjectOf = (id: SkillId): SubjectId => STRAND_INFO[strandOf(id)].subject;

/** Skills of one strand, in the order of the star map. */
export const skillsOf = (id: StrandId): SkillId[] => SKILLS.filter((each) => SKILL_INFO[each].strand === id);

/** The star map from left to right, all skies one after another. */
export const STAR_MAP: readonly { strand: StrandInfo; skills: readonly SkillInfo[] }[] = STRANDS.map((id) => ({
  strand: STRAND_INFO[id],
  skills: skillsOf(id).map((each) => SKILL_INFO[each]),
}));

export const supports = (id: SkillId, mechanic: Mechanic, tier: Tier): boolean => SKILL_INFO[id].mechanics[tier].includes(mechanic);

/** Is this skill taught in that world, or before it? */
export const knownIn = (id: SkillId, world: WorldNumber): boolean => (SKILL_INFO[id].world ?? 1) <= world;

/** All skills of a subject that can be played with this mechanic in a world. */
export const skillsWith = (mechanic: Mechanic, tier: Tier = 1, subject: SubjectId = 'maths', world: WorldNumber = 1): SkillId[] =>
  SKILLS.filter((each) => subjectOf(each) === subject && knownIn(each, world) && supports(each, mechanic, tier));
