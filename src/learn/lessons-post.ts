/** "Jak na to?" for what world 2 brings in maths, told by the postmaster. */

import { NBSP } from './czech';
import { adding, multiplying, onPaper, onlyRows, subtracting } from './generators/columns';
import { triangle } from './generators/geometry-perimeter';
import { bars, expr, piece, row, same, say, t, tableOf } from './generators/kit';
import { division } from './generators/written-divide';
import type { Explanation, Figure, Lesson, LinesFigure, NumberLineFigure, PlacesFigure, PolygonFigure, SkillId, TableFigure, Tier } from './types';

type Step = readonly [cs: string, en: string, figure: Figure];

/** "3 482" stays on one line. */
const thousands = (text: string): string => text.replace(/(\d) (?=\d{3}(?!\d))/g, `$1${NBSP}`);

const lesson = (skill: SkillId, tier: Tier, title: readonly [string, string], ...steps: readonly Step[]): Lesson => ({
  skill,
  tier,
  title: t(...title),
  steps: steps.map(([cs, en, figure]): Explanation => say(thousands(cs), thousands(en), figure)),
});

// ---------------------------------------------------------------------------------------------
// Pictures
// ---------------------------------------------------------------------------------------------

const places = (rows: string[], mark?: number): PlacesFigure => ({ kind: 'places', rows, ...(mark === undefined ? {} : { mark }) });

const ruler = (from: number, to: number, step: number, labels: number[], more: Partial<NumberLineFigure> = {}): NumberLineFigure => ({ kind: 'numberline', from, to, step, labels, ...more });

const shape = (corners: PolygonFigure['corners'], sides: string[], more: Partial<PolygonFigure> = {}): PolygonFigure => ({
  kind: 'polygon',
  corners,
  sides: sides.map((label) => label.replace(' ', NBSP)),
  ...more,
});
const TRIANGLE = triangle(5, 6, 7).corners;
const RECTANGLE: PolygonFigure['corners'] = [[0, 0], [7, 0], [7, 4], [0, 4]];
const SQUARE: PolygonFigure['corners'] = [[0, 0], [9, 0], [9, 9], [0, 9]];
const CORNER: PolygonFigure['corners'] = [[0, 0], [4, 0], [4, 3], [9, 3], [9, 7], [0, 7]];

const drawn = (lines: LinesFigure['lines'], more: Partial<LinesFigure> = {}): LinesFigure => ({ kind: 'lines', lines, ...more });

const TIMETABLE = tableOf([['Kam', 'To'], ['Odjezd', 'Departs'], ['Kolej', 'Track']], [['Borek', '7:35', '2'], ['Lípa', '8:50', '4'], ['Habřina', '10:15', '1']]);
const BUSES = tableOf([['Autobus', 'Bus'], ['Odjezd', 'Departs']], [['1.', '9:39'], ['2.', '9:46'], ['3.', '10:10']]);
const POSTAGE: TableFigure = tableOf([['Dopis', 'Letter'], ['Cena', 'Price']], [[t('do 50 g', 'up to 50 g'), '30\u00A0Kč'], [t('do 100 g', 'up to 100 g'), '36\u00A0Kč'], [t('do 500 g', 'up to 500 g'), '48\u00A0Kč']]);
const SHEET: TableFigure = tableOf([['Známky', 'Stamps'], ['Cena', 'Price']], [[t('jedna známka', 'one stamp'), '30\u00A0Kč'], [t('arch 10 známek', 'sheet of 10 stamps'), '270\u00A0Kč']]);

export const POST_LESSONS: readonly Lesson[] = [
  // Numbers -------------------------------------------------------------------------------------
  lesson('number.place', 1, ['Každá číslice má přihrádku', 'Every digit has its box'],
    ['Číslo třídím jako poštu. Vpravo mají přihrádku jednotky, vedle nich desítky a potom stovky.', 'I sort a number like the mail. The ones have their box on the right, then come the tens and then the hundreds.', places(['437'])],
    ['437 jsou 4 stovky, 3 desítky a 7 jednotek. Tedy 400 + 30 + 7.', '437 is 4 hundreds, 3 tens and 7 ones. That is 400 + 30 + 7.', { kind: 'blocks', hundreds: 4, tens: 3, ones: 7 }],
    ['Tři sta sedm nemá žádnou desítku. Přihrádka ale zmizet nesmí, a tak do ní dám nulu: 307.', 'Three hundred and seven has no tens. But the box must not disappear, so I put a zero into it: 307.', places(['307'], 1)],
  ),
  lesson('number.place', 2, ['Jakou má číslice hodnotu', 'What a digit is worth'],
    ['Od tisíce potřebuju čtvrtou přihrádku. V čísle 3 482 leží úplně vlevo 3 tisíce.', 'From a thousand on I need a fourth box. In the number 3 482 there are 3 thousands on the far left.', places(['3482'], 3)],
    ['Čtyřka tu stojí na místě stovek. Má proto hodnotu 400, ne 4.', 'The 4 stands in the place of the hundreds here. So it is worth 400, not 4.', places(['3482'], 2)],
    ['Když číslo skládám, do prázdné přihrádky patří nula: 5 · 1 000 + 2 · 10 + 6 = 5 026.', 'When I put a number together, an empty box gets a zero: 5 · 1 000 + 2 · 10 + 6 = 5 026.', places(['5026'], 2)],
  ),
  lesson('number.place', 3, ['Až do milionu', 'All the way to a million'],
    ['Velké číslo čtu po trojicích. 205 030: nejdřív dvě stě pět tisíc, potom třicet.', 'I read a large number in groups of three. 205 030: first two hundred and five thousand, then thirty.', places(['205030'])],
    ['Vlevo od tisíců jsou desetitisíce a statisíce. Dvojka je tu na místě statisíců a má hodnotu 200 000.', 'Left of the thousands are the ten thousands and the hundred thousands. The 2 stands there and is worth 200 000.', places(['205030'], 5)],
    ['Z těchhle kartiček je největší číslo 7 530 a nejmenší 3 057. Nulou totiž číslo nezačíná.', 'The greatest number from these cards is 7 530 and the smallest is 3 057. A number does not begin with a zero.', { kind: 'cards', cards: ['3', '0', '7', '5'] }],
  ),
  lesson('number.compare', 1, ['Čtu zleva', 'I read from the left'],
    ['Dvě čísla porovnávám zleva. Čtyři stovky jsou méně než pět, takže 485 je menší než 548.', 'I compare two numbers from the left. Four hundreds are fewer than five, so 485 is smaller than 548.', places(['485', '548'], 2)],
    ['Stovky jsou stejné? Rozhodnou desítky. 473 je menší než 491.', 'Are the hundreds the same? Then the tens decide. 473 is smaller than 491.', places(['473', '491'], 1)],
    ['Číslo hned za je o jednu větší, číslo hned před o jednu menší. Hned před 600 je 599.', 'The number just after is 1 more, the number just before is 1 less. Just before 600 comes 599.', ruler(598, 602, 1, [598, 599, 600, 601, 602], { mark: 599 })],
  ),
  lesson('number.compare', 2, ['Když se přihrádka naplní', 'When a box is full'],
    ['Počítám po desítkách: 970, 980, 990. Další desítka naplní celou stovku i tisíc: 1 000.', 'I count in tens: 970, 980, 990. The next ten fills up the hundred and the thousand: 1 000.', ruler(960, 1010, 10, [970, 1000], { jumps: [{ from: 970, to: 980 }, { from: 980, to: 990 }, { from: 990, to: 1000 }] })],
    ['Po stovkách je to stejné: po 2 900 přijde 3 000. A zpátky zase 2 900.', 'It is the same with hundreds: after 2 900 comes 3 000. And back again 2 900.', places(['2900', '3000'], 3)],
    ['Číslo, které má víc číslic, je větší. 1 002 je víc než 998, i když začíná jedničkou.', 'A number with more digits is greater. 1 002 is more than 998, although it begins with a 1.', places(['1002', ' 998'], 3)],
  ),
  lesson('number.compare', 3, ['Nejdřív spočítej číslice', 'Count the digits first'],
    ['U velkých čísel nejdřív počítám číslice. 98 750 jich má pět, 102 300 šest, a proto je větší.', 'With large numbers I count the digits first. 98 750 has five, 102 300 has six, so it is greater.', places([' 98750', '102300'], 5)],
    ['Mají jich stejně? Hledám zleva první místo, kde se liší. Tady rozhodly až stovky.', 'Do they have the same number? From the left I look for the first place where they differ. Here it is the hundreds.', places(['348216', '348621'], 2)],
  ),
  lesson('number.round', 1, ['Která desítka je blíž', 'Which ten is nearer'],
    ['Zaokrouhlit znamená najít nejbližší celou desítku. 47 leží mezi 40 a 50.', 'To round means to find the nearest whole ten. 47 lies between 40 and 50.', ruler(40, 50, 1, [40, 45, 50], { mark: 47 })],
    ['Od 47 jsou to do 50 tři kroky, do 40 sedm. Zaokrouhlím proto na 50.', 'From 47 it is three steps to 50, but seven to 40. So I round to 50.', ruler(40, 50, 1, [40, 45, 50], { jumps: [{ from: 47, to: 50, label: '3' }, { from: 47, to: 40, label: '7' }] })],
    ['45 stojí přesně uprostřed. Na to je dohoda: pětka jde nahoru, tedy na 50.', '45 stands exactly in the middle. There is an agreement: a 5 goes up, so to 50.', ruler(40, 50, 1, [40, 45, 50], { jumps: [{ from: 45, to: 50, label: '5' }] })],
  ),
  lesson('number.round', 2, ['Číslice, která rozhoduje', 'The digit that decides'],
    ['Na stovky rozhodují desítky. V čísle 3 482 je jich 8, jdu tedy nahoru na 3 500.', 'For hundreds the tens decide. In 3 482 there are 8 of them, so I go up to 3 500.', places(['3482'], 1)],
    ['Na tisíce rozhodují stovky. V čísle 3 482 jsou jen 4, jdu tedy dolů na 3 000.', 'For thousands the hundreds decide. In 3 482 there are only 4, so I go down to 3 000.', places(['3482'], 2)],
    ['Zaokrouhluj vždycky rovnou původní číslo. Kdo zaokrouhlí dvakrát, zabloudí.', 'Always round the number you began with. If you round twice, you get lost.', ruler(3000, 4000, 100, [3000, 3500, 4000], { spot: 3482 })],
  ),
  lesson('number.round', 3, ['Asi kolik to je', 'Roughly how much'],
    ['Odhad je nejrychlejší kontrola. 398 je skoro 400 a 203 je skoro 200.', 'An estimate is the quickest check. 398 is almost 400, and 203 is almost 200.', expr('398 + 203', '400 + 200')],
    ['400 + 200 = 600. Kdo by dostal 501, ten ví, že má počítat znovu.', '400 + 200 = 600. If you got 501, you would know that you have to work it out again.', expr('400 + 200 = 600')],
    ['Když zaokrouhluješ na tisíce, vyjde 4 000 ze všech čísel od 3 500 do 4 499.', 'Rounded to thousands, all the numbers from 3 500 to 4 499 become 4 000.', ruler(3000, 5000, 500, [3000, 3500, 4000, 4500, 5000])],
  ),

  // On paper --------------------------------------------------------------------------------------
  lesson('written.add', 1, ['Pěkně pod sebe', 'Neatly one below the other'],
    ['Vezmi si tužku a papír, já větší čísla také nepočítám z hlavy. Jednotky patří pod jednotky.', 'Take a pencil and paper, I do not add larger numbers in my head either. Ones belong below ones.', onlyRows('+', [486, 207])],
    ['Začínám vpravo: 6 + 7 = 13. Napíšu 3 a jedničku přičtu ve vedlejším sloupci.', 'I begin on the right: 6 + 7 = 13. I write 3 and add the 1 in the next column.', onPaper('+', [486, 207], adding(486, 207), 1, 1)],
    ['Při odčítání si půjčím: 7 a kolik je 13? 6. Jedničku pak přičtu vlevo ke spodní číslici.', 'When I subtract, I borrow: 7 and what makes 13? 6. Then I add the 1 to the lower digit on the left.', onPaper('−', [693, 207], subtracting(693, 207), 1, 1)],
  ),
  lesson('written.add', 2, ['Jednička za jedničkou', 'One after another'],
    ['Přechodů může být víc za sebou. Každou jedničku si napíšu malou, ať ji neztratím.', 'There can be several carries in a row. I write every one of them down small, so that it does not get lost.', onPaper('+', [1486, 757], adding(1486, 757))],
    ['1 003 − 257: od 3 se 7 odečíst nedá. 7 a 6 je 13, napíšu 6 a jedničku si držím.', '1 003 − 257: you cannot take 7 from 3. 7 and 6 makes 13, I write 6 and keep the 1.', onPaper('−', [1003, 257], subtracting(1003, 257), 1, 1)],
    ['5 a 1 je 6. Ani od nuly to nejde, a tak znovu: 6 a 4 je 10. Nuly se bát nemusíš.', '5 and 1 is 6. You cannot take it from zero either, so again: 6 and 4 makes 10. No need to fear a zero.', onPaper('−', [1003, 257], subtracting(1003, 257), 2, 2)],
  ),
  lesson('written.add', 3, ['Číslice, která utekla', 'The digit that ran away'],
    ['Na výpočet kápl déšť. Podívám se na sloupec s mezerou: kolik a 7 je 13? Jedině 6.', 'Rain has dropped on the sum. I look at the column with the gap: what and 7 makes 13? Only 6.', { kind: 'column', sign: '+', rows: ['48□', '257'], result: '743', mark: 0 }],
    ['Když sčítám tři čísla, jde celý sloupec najednou. 8 + 7 + 6 = 21, a tak přechází dvojka.', 'When I add three numbers, a whole column goes at once. 8 + 7 + 6 = 21, so a 2 is carried.', onPaper('+', [248, 157, 386], adding(248, 157, 386), 1, 1)],
  ),
  lesson('written.times', 1, ['Po částech', 'In parts'],
    ['Kolik je 4 · 23, to zpaměti neznám. Rozdělím si 23 na 20 a 3.', 'I do not know by heart what 4 · 23 is. I split 23 into 20 and 3.', bars(row([piece(20), piece(6, 'b', '3')], '23'))],
    ['Vynásobím každou část zvlášť: 4 · 20 = 80 a 4 · 3 = 12.', 'I multiply each part: 4 · 20 = 80 and 4 · 3 = 12.', expr('4 · 20 = 80', '4 · 3 = 12')],
    ['Nakonec obě části sečtu: 80 + 12 = 92. Hotovo, další v řadě.', 'At the end I add both parts: 80 + 12 = 92. Done. Next, please.', bars(row([piece(80), piece(18, 'b', '12')], '92'))],
  ),
  lesson('written.times', 2, ['Násobení na papíře', 'Multiplying on paper'],
    ['Na tohle si vezmu tužku a papír. Začínám od jednotek: 3 · 7 = 21.', 'For this I take a pencil and paper. I begin with the ones: 3 · 7 = 21.', onPaper('·', [247, 3], multiplying(247, 3), 0, 0)],
    ['Napíšu 1 a dvojku si držím. 3 · 4 = 12 a s tou dvojkou je to 14.', 'I write 1 and keep the 2. 3 · 4 = 12, and with the 2 it makes 14.', onPaper('·', [247, 3], multiplying(247, 3), 1, 1)],
    ['Napíšu 4 a jedničku si držím. 3 · 2 = 6 a jedna je 7. Vyšlo 741.', 'I write 4 and keep the 1. 3 · 2 = 6, and one more is 7. The result is 741.', onPaper('·', [247, 3], multiplying(247, 3))],
  ),
  lesson('written.times', 3, ['Celé desítky', 'Whole tens'],
    ['Kolik je 24 · 30? Nulu zakryju palcem a spočítám 24 · 3 = 72.', 'What is 24 · 30? I cover the zero with my thumb and work out 24 · 3 = 72.', expr('24 · 3 = 72')],
    ['Pak palec zvednu. 30 je desetkrát víc než 3, a tak je desetkrát víc i výsledek: 720.', 'Then I lift my thumb. 30 is ten times as much as 3, so the result is ten times as much, too: 720.', expr('24 · 3 = 72', '24 · 30 = 720')],
  ),
  lesson('written.divide', 1, ['Dělení po částech', 'Dividing in parts'],
    ['72 : 3 v násobilce není. Rozdělím 72 na 60 a 12, ty se třemi dělí dobře.', '72 : 3 is not in the times tables. I split 72 into 60 and 12, they are easy to divide by 3.', bars(row([piece(60), piece(16, 'b', '12')], '72'))],
    ['60 : 3 = 20 a 12 : 3 = 4. Dohromady 20 + 4 = 24.', '60 : 3 = 20 and 12 : 3 = 4. Together 20 + 4 = 24.', expr('60 : 3 = 20', '12 : 3 = 4', '20 + 4 = 24')],
    ['Důvěřuj, ale prověřuj. Zkouška: 3 · 24 = 72. Souhlasí.', 'Trust, but check. The check: 3 · 24 = 72. That is right.', expr('3 · 24 = 72')],
  ),
  lesson('written.divide', 2, ['Dělí se zleva', 'Dividing begins on the left'],
    ['Vezmi si papír. Dělení je jediné, co počítám zleva: do 8 se šestka vejde jednou a zbudou 2.', 'Take some paper. Division is the only thing I do from the left: 6 fits into 8 once, and 2 are left.', division(852, 6, 0)],
    ['K těm dvěma připíšu další číslici. Je z toho 25 a dělím dál, až do konce.', 'I write the next digit behind the 2. That makes 25, and I go on dividing to the end.', division(852, 6, 1)],
    ['612 : 6: do 1 se šestka nevejde ani jednou. Proto do výsledku patří nula: 102.', '612 : 6: the 6 does not fit into 1 even once. So a zero belongs in the result: 102.', division(612, 6)],
  ),
  lesson('written.divide', 3, ['Něco zbude', 'Something is left over'],
    ['437 : 5 = 87 a zbudou 2. Zbytek je vždycky menší než číslo, kterým dělím.', '437 : 5 = 87, remainder 2. The remainder is always smaller than the number I divide by.', division(437, 5)],
    ['Zkouška: 87 · 5 = 435 a k tomu zbytek, 435 + 2 = 437. Souhlasí.', 'The check: 87 · 5 = 435 and the remainder, 435 + 2 = 437. That is right.', expr('87 · 5 = 435', '435 + 2 = 437')],
  ),

  // Timetables and prices ---------------------------------------------------------------------------
  lesson('units.plan', 1, ['Řádek a sloupec', 'Row and column'],
    ['Kdy jede vlak do Lípy? Nejdřív najdu řádek Lípa, potom sloupec Odjezd.', 'When does the train to Lípa leave? First I find the row Lípa, then the column Departs.', TIMETABLE],
    ['Kde se potkají, tam je odpověď: 8:50. Na poště se tomu říká pořádek.', 'Where they meet, there is the answer: 8:50. At the post office we call that good order.', { ...TIMETABLE, rows: TIMETABLE.rows.slice(1, 2) }],
    ['Týden má 7 dní a minuta 60 sekund. Tři týdny jsou tedy 3 · 7 = 21 dní.', 'A week has 7 days and a minute has 60 seconds. So three weeks are 3 · 7 = 21 days.', bars(row(same(3, 7), '21'))],
  ),
  lesson('units.plan', 2, ['Přes celou hodinu', 'Over the full hour'],
    ['Vlak vyjíždí v 9:45 a přijede v 10:20. Čísla neodečítám, jdu přes celou hodinu.', 'The train leaves at 9:45 and arrives at 10:20. I do not subtract, I go over the full hour.', { kind: 'clock', hour: 9, minute: 45, to: { hour: 10, minute: 20 } }],
    ['Do 10:00 je to 15 minut a pak ještě 20. Dohromady 15 + 20 = 35.', 'Until 10:00 it is 15 minutes, and then 20 more. Together 15 + 20 = 35.', bars(row([piece(15, 'a', '15\u00A0min'), piece(20, 'b', '20\u00A0min')], '35\u00A0min'))],
    ['Den má 24 hodin, i s nocí. Dva dny jsou tedy 2 · 24 = 48 hodin.', 'A day has 24 hours, the night included. So two days are 2 · 24 = 48 hours.', bars(row(same(2, 24), '48'))],
  ),
  lesson('units.plan', 3, ['Přestup a konec měsíce', 'A change, and the end of a month'],
    ['Vlak přijede v 9:38 a k autobusu se jde 5 minut. Stihnu tedy až ten první po 9:43.', 'The train arrives at 9:38, and it is 5 minutes to the bus. So I catch the first one after 9:43.', BUSES],
    ['Dnes je 27. října a říjen má 31 dní. Do konce měsíce zbývají 4 dny.', 'Today is 27 October, and October has 31 days. 4 days are left to the end of the month.', expr('31 − 27 = 4')],
    ['Do 3. listopadu jsou to pak ještě 3 dny. Dohromady 4 + 3 = 7, takže za týden.', 'Then it is 3 more days until 3 November. Together 4 + 3 = 7, so in one week.', bars(row([piece(4), piece(3, 'b')], '7'))],
  ),
  lesson('story.price', 1, ['Ceník shora dolů', 'A price list from top to bottom'],
    ['Dopis váží 70 g. Do 50 g se nevejde, do 100 g ano. Stojí tedy 36 Kč.', 'A letter weighs 70 g. That is more than 50 g, but not more than 100 g. So it costs 36 Kč.', POSTAGE],
    ['Druhý dopis váží 30 g. Každou cenu najdu zvlášť a potom je sečtu: 36 + 30 = 66.', 'Another letter weighs 30 g. I find each price on its own and then add them: 36 + 30 = 66.', bars(row([piece(36), piece(30, 'b')], '66'))],
  ),
  lesson('story.price', 2, ['Nákup a vrácené peníze', 'Shopping and change'],
    ['Tři pohlednice po 18 Kč jsou 3 · 18 = 54. Tolik stojí celý nákup.', 'Three postcards at 18 Kč each are 3 · 18 = 54. That is the price of everything.', bars(row(same(3, 18), '54'))],
    ['Kdo platí stokorunou, tomu vrátím 100 − 54 = 46. Peníze si vždycky přepočítej.', 'If you pay with a note of 100, I give you back 100 − 54 = 46. Always count your change.', bars(row([piece(54), piece(46, 'b')], '100'))],
  ),
  lesson('story.price', 3, ['Co vyjde levněji', 'Which way is cheaper'],
    ['Levnější možnost od pohledu nepoznám. Spočítám obě a pak je porovnám.', 'I cannot see which way is cheaper. I work out both and then compare them.', SHEET],
    ['Po jedné: 10 · 30 = 300. Arch stojí 270, a tak ušetřím 30 Kč.', 'One by one: 10 · 30 = 300. The sheet costs 270, so I save 30 Kč.', bars(row([piece(300)]), row([piece(270, 'b'), piece(30, 'muted')]))],
    ['Kolik známek je nejvýš za 100 Kč? 3 · 30 = 90 ještě vyjde, 4 · 30 = 120 už je moc.', 'How many stamps can I get for 100 Kč at most? 3 · 30 = 90 still works, 4 · 30 = 120 is too much.', bars(row([...same(3, 30), piece(10, 'muted')], '100'))],
  ),

  // Geometry ------------------------------------------------------------------------------------------
  lesson('geometry.perimeter', 1, ['Jednou dokola', 'Once all the way round'],
    ['Obvod je cesta kolem dokola. Vyjdu z jednoho rohu a skončím zase v něm.', 'The perimeter is the way all round. I set out from one corner and end in it again.', shape(TRIANGLE, ['5 cm', '6 cm', '7 cm'], { mark: [0, 1, 2] })],
    ['Cestou sčítám všechny strany: 5 + 6 + 7 = 18. Obvod je 18 cm.', 'On the way I add all the sides: 5 + 6 + 7 = 18. The perimeter is 18 cm.', shape(TRIANGLE, ['5 cm', '6 cm', '7 cm'])],
  ),
  lesson('geometry.perimeter', 2, ['Stačí dvě strany', 'Two sides are enough'],
    ['Obdélník má protější strany stejné. 7 + 4 = 11, a to je půlka cesty.', 'Opposite sides of a rectangle are equal. 7 + 4 = 11, and that is half of the way.', shape(RECTANGLE, ['7 cm', '4 cm', '', ''], { mark: [0, 1] })],
    ['Druhá půlka je stejně dlouhá: 2 · 11 = 22. Obvod je 22 cm.', 'The other half is just as long: 2 · 11 = 22. The perimeter is 22 cm.', shape(RECTANGLE, ['7 cm', '4 cm', '7 cm', '4 cm'])],
    ['Čtverec má všechny strany stejné, stačí mu jediné číslo: 4 · 9 = 36.', 'All the sides of a square are equal, so one number is enough: 4 · 9 = 36.', shape(SQUARE, ['9 mm', '', '', ''])],
  ),
  lesson('geometry.perimeter', 3, ['Tvary s rohem navíc', 'Shapes with an extra corner'],
    ['Obvod čtverce je 36 cm. Čtyři strany jsou stejné, takže 36 : 4 = 9.', 'The perimeter of a square is 36 cm. Its four sides are equal, so 36 : 4 = 9.', shape(SQUARE, ['?', '', '', ''])],
    ['Tady dvě strany číslo nemají. Najdu je z protějších: 9 − 4 = 5 a 7 − 4 = 3.', 'Here two sides have no number. I find them from the opposite ones: 9 − 4 = 5 and 7 − 4 = 3.', shape(CORNER, ['4', '', '', '4', '9', '7'], { mark: [1, 2] })],
    ['Teď celý tvar obejdu: 4 + 3 + 5 + 4 + 9 + 7 = 32.', 'Now I walk all round the shape: 4 + 3 + 5 + 4 + 9 + 7 = 32.', shape(CORNER, ['4', '3', '5', '4', '9', '7'])],
  ),
  lesson('geometry.lines', 1, ['Kde čára končí', 'Where a line ends'],
    ['Úsečka začíná v bodě A a končí v bodě B. Celou ji změřím pravítkem.', 'A segment begins at A and ends at B. I can measure all of it with a ruler.', drawn([{ type: 'segment', a: [22, 66], b: [78, 38] }], { points: [{ at: [22, 66], name: 'A' }, { at: [78, 38], name: 'B' }] })],
    ['Polopřímka má začátek, ale nemá konec. Kreslím ji proto až k okraji papíru.', 'A half-line has a beginning, but no end. So I draw it up to the edge of the paper.', drawn([{ type: 'ray', a: [22, 66], b: [54, 50] }], { points: [{ at: [22, 66], name: 'A' }, { at: [54, 50], name: 'B' }] })],
    ['Přímka nemá začátek ani konec. Jde pořád dál na obě strany, papír nepapír.', 'A line has no beginning and no end. It goes on in both directions, paper or no paper.', drawn([{ type: 'line', a: [38, 58], b: [62, 46] }], { points: [{ at: [38, 58], name: 'A' }, { at: [62, 46], name: 'B' }] })],
  ),
  lesson('geometry.lines', 2, ['Potkají se, nebo ne?', 'Will they meet or not?'],
    ['Rovnoběžky jsou jako koleje: pořád stejně daleko od sebe. Nikdy se nepotkají.', 'Parallel lines are like rails: always at the same distance. They never meet.', drawn([{ type: 'line', a: [30, 38], b: [70, 26], name: 'p' }, { type: 'line', a: [30, 74], b: [70, 62], name: 'q' }])],
    ['Různoběžky se protnou, třeba až za okrajem papíru.', 'Lines that are not parallel cross, perhaps only outside the paper.', drawn([{ type: 'line', a: [30, 26], b: [70, 38], name: 'p' }, { type: 'line', a: [30, 78], b: [70, 64], name: 'q' }])],
    ['Kolmice svírají pravý úhel, jaký má roh obálky. Značím ho obloučkem s tečkou.', 'Perpendicular lines make a right angle, like the corner of an envelope. I mark it with an arc and a dot.', drawn([{ type: 'line', a: [30, 60], b: [70, 40], name: 'p' }, { type: 'line', a: [40, 30], b: [60, 70], name: 'q' }], { right: [{ at: [50, 50], from: -26.57 }] })],
  ),
  lesson('geometry.lines', 3, ['Trojúhelníky a kružnice', 'Triangles and circles'],
    ['Rovnostranný trojúhelník má stejné všechny strany, rovnoramenný dvě. Čtu čísla, ne dojmy.', 'An equilateral triangle has three equal sides, an isosceles one has two. I read the numbers, I do not guess.', shape(triangle(4, 4, 3).corners, ['4 cm', '4 cm', '3 cm'], { mark: [0, 1] })],
    ['Pravoúhlý trojúhelník má jeden pravý úhel. Přilož k němu roh sešitu a uvidíš.', 'A right-angled triangle has one right angle. Put the corner of an exercise book there and you will see.', shape([[0, 0], [7, 0], [0, 5]], ['', '', ''], { right: [0] })],
    ['Poloměr vede ze středu na kružnici. Průměr jde přes střed až na druhou stranu a jsou to dva poloměry.', 'A radius leads from the centre to the circle. A diameter goes through the centre to the other side and is made of two radii.', drawn([{ type: 'segment', a: [50, 50], b: [20, 50], tone: 'a' }, { type: 'segment', a: [50, 50], b: [80, 50], tone: 'b' }], { circles: [{ center: [50, 50], radius: 30 }], points: [{ at: [50, 50], name: 'S' }] })],
  ),
];
