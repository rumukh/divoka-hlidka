# Curriculum: what the game teaches, and why

The game grows from the 3rd class towards one goal: the entrance exam to an eight-year gymnasium,
CERMAT *Matematika 5*. A child who is in the 3rd class in the school year 2026/27 sits it in April
2029. This page explains what the exam asks for, how the 23 mathematical skills of world 1 lead to it, what world 1
and the ten new skills of world 2 cover, and what later worlds have to bring.

The exam has a second part of equal weight, Czech. It has [a page of its own](curriculum-czech.md).

The names, goals, classes and mechanics below are the ones in `src/learn/curriculum.ts`; that file is
the source, this page is the explanation.

## 1. The exam

- 14 tasks, 50 points, 70 minutes. Only writing and drawing tools are allowed, no calculator.
- Tasks 1 to 6 and 14 have open answers. Task 7 is drawn with a ruler and compasses. Task 8 is a
  set of true or false statements (ANO / NE). Tasks 9 to 12 offer five answers, A to E. Task 13
  matches three questions to six answers.
- A wrong answer costs nothing, so a guess is always better than an empty box. Partial points exist.
- The entrance exam has a second part, Czech language (60 minutes): see [curriculum-czech.md](curriculum-czech.md).

## 2. What the exam really asks

The table is our own count over six published papers (first and second dates 2026, the substitute
date 2026, both dates 2025, first date 2023): 84 tasks, 300 points. Every task was given **one** main
topic; the cells hold task numbers. The papers were read for their formats and typical traps only.
No task in the game is taken from them.

| Main topic | 2026 A | 2026 B | 2026 C | 2025 A | 2025 B | 2023 A | Papers | Points | First rung in world 1 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Constructions with ruler and compasses | 7 | 7 | 7 | 7 | 7 | 7 | 6 | 35 | only the words (`geometry.shapes`) |
| Stories in several steps: prices, rates | 3, 4 | 4, 9 | 4, 10 | 3, 9 | | 3, 4 | 5 | 34 | `story.steps`, `units.mass` |
| Sequences and growing patterns | 14 | 5 | 14 | 14 | 10, 11, 14 | 14 | 6 | 27 | `pattern.*` |
| Area and perimeter in a square grid | 5 | 6 | 5 | 11, 12 | 5, 13 | | 5 | 25 | `geometry.grid` |
| Charts, mostly with true or false statements | 8 | 8 | 8 | 8 | 8 | 13 | 6 | 25 | `data.chart`, `geometry.line` |
| Unknown numbers, completing equations and tables | 13 | 3 | 9 | 1, 2 | 1, 9 | | 5 | 24 | `unknown.*` |
| Perimeters and lengths of compound shapes | 6 | 11, 12 | 6 | 6 | | 8 | 5 | 21 | `geometry.grid`, `units.length` |
| Cubes and cuboids | 11 | 13 | 11 | 13 | 12 | 11, 12 | 6 | 20 | `geometry.cubes` |
| Parts of a whole | | | 13 | 10 | 4 | 2, 6, 9 | 4 | 19 | `parts.*` |
| Digits, logic, finding all possibilities | 2, 9 | | | 5 | 6 | 5 | 4 | 18 | later |
| Calculating with brackets and precedence | 1 | 1 | 1 | | | 1 | 4 | 17 | `calc.*` |
| “So many more”, “so many times as many” | | | 3, 12 | 4 | 3 | 10 | 4 | 15 | `compare.*` |
| Time and converting units | 12 | 2 | 2 | | 2 | | 4 | 12 | `units.*` |
| The most and the fewest, exchanging | 10 | 14 | | | | | 2 | 6 | `story.share` |
| Symmetry | | 10 | | | (13) | | 2 | 2 | `geometry.symmetry` |

(13) is one question of a task that is counted in another row.

One main topic per task hides the ideas that run through the whole exam, so we counted those too:

| Idea | Tasks that need it | Papers |
| --- | --- | --- |
| Reading a picture, a table or a chart | 46 of 84 | 6 of 6 |
| *O kolik*: so many more, differs by | 22 of 84 | 6 of 6 |
| *Kolikrát*: so many times as many, doubled | 18 of 84 | 6 of 6 |
| A half, a third, “by a quarter less” | 18 of 84 | 6 of 6 |
| The most, the fewest, find **all** solutions | 16 of 84 | 6 of 6 |

What follows for the game:

1. **Plain calculation earns 17 points out of 300.** It has to be fluent, because it hides inside
   almost every other task, but drilling it is not preparation for the exam. That is why only three
   of the 23 skills are calculation.
2. **The small words decide.** *O kolik* and *kolikrát* sit in 40 places, usually where a hurried
   reader falls. They have a strand of their own, with the turned sentence (“Vlnka has 12, that is 4
   more than Rezek”) as soon as tier 2.
3. **More than half of the tasks come with a picture.** Pictures are not decoration here: many tasks
   *are* the picture, and hints draw the relation as strips, groups or jumps, which is also the best
   tool a child can carry into the exam room.
4. **Patterns, charts and solids are in every paper**, 72 points of the 300. They ask for a good eye
   and a good order of work more than for school knowledge, so a young child can start with them early.
5. **Constructions are worth the most and cannot be learned by flying.** They need a hand, a ruler
   and compasses. See “What stays on paper”.

## 3. From the 23 skills to the exam tasks

A paper is not the same every year, but it has a clear shape. “Typical task” is the place where the
topic usually stands; the examples are the tasks of the six papers that use the skill most directly.

| Skill | What it is | Typical task | Examples |
| --- | --- | --- | --- |
| `calc.addsub` | Adding and subtracting | 1, and the working everywhere | 2026 C 1, 2025 A 5 |
| `calc.muldiv` | Times tables and division | 1, 9, and the working everywhere | 2026 C 9, 2025 B 9, 2023 A 3 |
| `calc.order` | Order of operations, brackets | 1 | 2026 A 1, 2026 B 1, 2026 C 1, 2025 A 1, 2023 A 1 |
| `unknown.box` | The missing number | 1, 2, 9 | 2025 A 1 and 2, 2026 B 3, 2025 B 2 |
| `unknown.think` | I think of a number | 1, 13 | 2026 A 13, 2025 B 1 |
| `compare.more` | How many more, how many fewer | 3, 6, 12 | 2026 C 3 and 12, 2026 A 12, 2025 B 6 |
| `compare.times` | How many times as many | 3, 4, 10 | 2025 A 4, 2025 B 3, 2023 A 4 and 10 |
| `compare.which` | *O kolik*, or *kolikrát*? | 2, 8 | 2026 B 2 and 8, 2025 B 8 |
| `parts.picture` | Parts in pictures | 8, 13 | 2026 B 8, 2023 A 13 |
| `parts.of` | A half, a third, a quarter of an amount | 2, 4, 9, 13 | 2023 A 2, 6 and 9, 2025 A 10, 2025 B 4, 2026 C 13 |
| `story.steps` | Two-step stories | 3, 4, 9, 10 | 2026 A 4, 2026 B 4, 2026 C 10, 2025 A 9, 2023 A 4 |
| `story.share` | Sharing, remainders, the most and the fewest | 10, 12, 14 | 2026 A 10, 2026 B 2 and 14, 2025 B 12 |
| `pattern.sequence` | Number sequences | 5, 14 | 2026 B 5, 2025 B 3, 2025 A 14 |
| `pattern.figure` | Growing patterns | 14 | 2026 A 14, 2026 C 14, 2025 B 10 and 11, 2023 A 14 |
| `units.time` | Clocks and time | 2, 12 | 2026 C 2, 2026 A 12, 2026 B 2 |
| `units.length` | Length | 2, 6 | 2025 B 2, 2026 B 2, 5 and 11 |
| `units.mass` | Mass | 2, 3, 4 | 2026 A 3, 2026 C 4, 2025 A 4, 2025 B 2 |
| `geometry.shapes` | Shapes, sides, corners | the words in 6, 7 and 8 | 2026 A 6, 2026 C 6, 2023 A 8 |
| `geometry.symmetry` | Symmetry | 10, 13 | 2026 B 10, 2025 B 13 |
| `geometry.grid` | Area and perimeter in squares | 5, 11, 12 | 2026 A 5, 2026 B 6, 2025 A 11 and 12, 2025 B 5 |
| `geometry.cubes` | Cube buildings | 11, 12, 13 | 2026 B 13, 2026 C 11, 2025 B 12, 2023 A 11 |
| `geometry.line` | The number line | the axes in 8 and 13 | 2025 A 8, 2023 A 13 |
| `data.chart` | Charts and tables | 8 | task 8 of every paper but 2023 A, where it is 13 |

## 4. What world 1 covers

Every skill has three tiers. Tier 1 is what a child knows by the December of the 3rd class, tier 2 is
the spring of the 3rd class, and tier 3 is the start of the 4th class and the first taste of the exam.
“Classes” says in which class Czech schools usually teach tier 1, 2 and 3. Schools and textbooks
differ, so parents can switch off a skill that has not been taught yet and can cap the tier. “Played
as” lists the mechanics and “Flights” the flights (1 to 16) in which the skill has a task of its own,
both described in [design.md](design.md).

Numbers stay within 100, at tier 3 within 1,000 with round numbers, and every task can be solved in
the head.

One run through the world asks 128 tasks and, for those who find all secret passages, 16 more. 40 of
the 128 are open answers without options, like tasks 1 to 6 of the exam. Skills that weigh much in the
exam come more often: two-step stories ten times, charts eight, parts of an amount, the order of
operations, squares and perimeter, cube buildings and growing patterns seven times each. What one run
brings depends on the child; a simulation of 60 children for each row says:

| Right at the first try | Tier 1 finished | Tier 2 finished | Tier 3 finished | Tasks at tier 3 |
| --- | --- | --- | --- | --- |
| 95 % | 22 of 23 skills | 20 | 9 | 45 |
| 90, 85 and 80 % at tier 1, 2 and 3 | 22 | 16 | 4 | 34 |
| 80 % | 19 | 12 | 3 | 24 |
| 65 % | 6 | 1 | 0 | 3 |

What is still open after one run comes back in the night patrol.

### Calculation (Počítání)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `calc.addsub` | Adds and subtracts within 100 without carrying and with whole tens. | The same with carrying. | Adds three numbers in a clever order; round hundreds up to 1,000. | 2, 3, 4 | pick, tunnel, lock, hunt | 1, 2, 3, 7 |
| `calc.muldiv` | Times tables of 2, 3, 4, 5 and 10. | All the tables, and division within them. | Whole tens too: 30 · 4, 240 : 6. | 2, 3, 4 | pick, tunnel, lock, chain, hunt | 1, 2, 3, 5, 6 |
| `calc.order` | Multiplication before addition and subtraction. | Brackets. | Two products or quotients: 45 − 15 : 5. | 3, 3, 4 | pick, tunnel, lock | 11, 12, 13, 14, 16 |

### Unknown numbers (Neznámé číslo)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `unknown.box` | □ in a sum or a difference. | □ in multiplication and division. | □ with two operations. | 2, 3, 4 | pick, lock | 1, 2, 4, 15 |
| `unknown.think` | The secret number after one operation. | Multiplying, dividing, halves. | Two steps backwards. | 3, 3, 4 | pick, lock | 1, 3, 4, 13 |

### Comparing (Porovnávání)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `compare.more` | An amount greater or smaller by a given number. | The turned sentence: who has more? | Both together, when one amount is not given. | 2, 3, 4 | pick, tunnel, lock | 3, 4, 5, 6 |
| `compare.times` | An amount several times greater or smaller. | The turned sentence. | Both together, drawn as equal parts. | 3, 3, 4 | pick, tunnel, lock | 5, 6, 7, 8, 15 |
| `compare.which` | *O kolik více?* | *Kolikrát více?* | Tells the two questions apart. | 2, 3, 4 | pick, tunnel, lock | 1, 2, 3, 4, 14, 16 |

### Parts of a whole (Části celku)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `parts.picture` | A half, a third, a quarter in a picture. | Two thirds, three quarters; parts must be equal. | The same amount in different pictures. | 3, 4, 4 | gates | 5, 6, 7, 15 |
| `parts.of` | A half, a third, a quarter of a small number. | A fifth, a sixth, a tenth. | What is left, several parts, the whole from a part. | 3, 3, 4 | pick, tunnel, lock | 5, 6, 7, 8, 14, 16 |

### Word problems (Slovní úlohy)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `story.steps` | Something is added, something is taken away. | A multiplication, then adding or subtracting. | Shopping; a number that is not needed. | 3, 3, 4 | pick, lock | 7, 8, 10, 13, 14, 15, 16 |
| `story.share` | Fair sharing. | Remainders, and what to do with them. | The most, the fewest, when two things meet again. | 2, 3, 4 | pick, lock | 5, 6, 7, 8, 15, 16 |

### Sequences and patterns (Řady a vzory)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `pattern.sequence` | Grows by the same number. | Falls, or doubles. | Growing jumps, two rules taking turns. | 2, 3, 4 | chain, pick | 1, 2, 4, 13 |
| `pattern.figure` | The next figure. | A later figure that is not drawn. | Squares and triangles; the rule backwards. | 3, 3, 4 | pick, lock | 4, 6, 11, 13, 15, 16 |

### Units (Jednotky)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `units.time` | Full and half hours (*půl osmé* = 7:30), 60 minutes. | *Čtvrt na, tři čtvrtě na*, how long it took. | Across the full hour. | 2, 3, 4 | pick, tunnel, lock, gates | 9, 11, 12 |
| `units.length` | m and cm. | cm and mm, km and m. | Mixed units in one task. | 3, 3, 4 | pick, tunnel, lock, hunt | 9, 12, 14 |
| `units.mass` | kg and g, half a kilo, estimates. | Adding, subtracting, comparing. | A price by weight; balanced scales. | 3, 3, 4 | pick, tunnel, lock | 10, 12, 14, 15 |

### Geometry (Geometrie)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `geometry.shapes` | Names of the basic shapes. | Sides and corners, pentagon, hexagon. | Turned shapes, right angles, equal sides. | 2, 3, 4 | gates, tunnel | 9, 10, 12, 13 |
| `geometry.symmetry` | Two matching halves. | The second half of a picture. | The distance from the axis; the odd one out. | 3, 4, 4 | gates, tunnel | 9, 10, 11, 14 |
| `geometry.grid` | Counting squares. | Perimeter. | Half squares; a side from the perimeter. | 3, 4, 4 | pick, lock | 9, 10, 11, 12, 14 |
| `geometry.cubes` | Everything can be seen. | Hidden cubes. | What is missing to a full cube or cuboid. | 2, 3, 4 | pick, lock | 2, 4, 8, 13, 15, 16 |
| `geometry.line` | Reading a number. | How much one gap is worth. | Halfway between two numbers; tens and hundreds. | 2, 3, 4 | pick, lock | 3, 9, 12 |

### Charts and tables (Grafy a tabulky)

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as | Flights |
| --- | --- | --- | --- | --- | --- | --- |
| `data.chart` | One value; the most and the least. | Two values; a column between two lines. | Together, *kolikrát*, is the statement true? | 3, 3, 4 | pick, tunnel, lock | 5, 6, 7, 8, 10, 13 |

### World 2: the next rung

The [Letecká pošta](world-2.md) goes on in the spring of the 3rd class and in the 4th, with ten new skills and numbers up to a
million. For written calculation the child may take pencil and paper, and the lessons say so.

| Skill | Tier 1 | Tier 2 | Tier 3 | Classes | Played as |
| --- | --- | --- | --- | --- | --- |
| `number.place` Digits and places | Hundreds, tens and ones: *tři sta sedm* is 307. | To 10,000: what a digit is worth, splitting and putting together. | To a million: number words, digit cards. | 3, 4, 4 | pick, tunnel, lock, hunt |
| `number.compare` Greater and smaller numbers | Ordering; just before and just after. | To 10,000; counting on in tens, hundreds and thousands across zeros. | To a million. | 3, 4, 4 | pick, tunnel, hunt, chain |
| `number.round` Rounding and estimating | To tens. | To hundreds and thousands. | Estimates; which numbers round to 4,000. | 3, 4, 4 | pick, tunnel, lock, hunt |
| `written.add` Adding and subtracting on paper | Three digits, one carry. | Several carries, four digits, borrowing over a zero. | A missing digit; three addends. | 3, 4, 4 | pick, tunnel, lock |
| `written.times` Multiplying larger numbers | In parts: 4 · 23 = 80 + 12. | Three digits times one digit. | Four digits; times whole tens. | 3, 4, 4 | pick, tunnel, lock |
| `written.divide` Dividing larger numbers | In parts: 72 : 3 = 20 + 4. | Three digits by one digit, also with a zero in the result. | The remainder and the check. | 3, 4, 4 | pick, tunnel, lock |
| `geometry.perimeter` Perimeter from the sides | All sides are written. | Only the necessary sides. | A side from the perimeter; L, T and stairs. | 3, 4, 4 | pick, tunnel, lock |
| `geometry.lines` Lines and triangles | *Úsečka, polopřímka, přímka.* | Parallel, intersecting, perpendicular. | Kinds of triangles, radius and diameter. | 3, 4, 4 | gates, tunnel |
| `units.plan` Timetables and calendars | Reading them; weeks and days, minutes and seconds. | How long it takes and when it ends. | A change of trains; days across the end of a month. | 3, 4, 4 | pick, tunnel, lock |
| `story.price` Prices and postage | Reading a price list, adding. | Several pieces, the change. | The cheaper of two ways; how many at most. | 3, 4, 4 | pick, tunnel, lock |

The old skills come back there with the same maths and other stories: letters, nuts and jays instead of mosquitoes and bats.
Where a stop could ask for either, the new skill goes first until it is mastered, though never twice within a few tasks. After
that they take turns again, whichever was practised longest ago.

Where schools and textbooks differ, the game keeps to one way:

- **Subtraction in columns** the Czech way: what was borrowed is added to the lower digit of the next column.
- **Division** is written from the left, digit by digit, and a remainder in words: *437 : 5 = 87 a zbudou 2*.
- **Perpendicular lines** intersect as well, so nobody is asked whether they are *různoběžky*. In the same way a picture of an
  equilateral triangle never stands beside the question about *rovnoramenný*.
- **Days in the calendar.** The sentence always says what is counted: how many days are left until a date, or how many days
  something lasts with the first and the last one.
- **Prices** are made up, but close to those of 2026: a letter costs about 30 Kč. Everything costs whole crowns.

## 5. How a task is made

Tasks are generated, not stored: one generator per skill, driven by a seeded random source, so a child
practically never meets the same task twice and every task can be reproduced in a test.

- **A new idea is taught first.** Babička Echo explains it in two or three steps, each with a
  picture. There are 65 of these lessons, and Razítko, the postmaster of world 2, tells 30 more. A tier has none
  only where nothing new appears.
- **Wrong answers are real mistakes.** Every wrong lantern carries the number a child gets by one
  particular slip, and a kind sentence that names it. If your child breaks a lantern, that sentence
  tells you what happened in her head:

| Slip | Looks like this |
| --- | --- |
| *O* taken for *krát* | “4 more than 12” worked out as 4 · 12, and the other way round |
| The turned sentence | “Vlnka has 12, that is 4 more than Rezek”: 12 + 4 instead of 12 − 4 |
| Stopped half way | the answer to the first step of a two-step story |
| The forgotten ten | 38 + 27 = 55 |
| Left to right | 4 + 2 · 5 = 30 |
| One hour is a hundred minutes | from 7:40 to 8:10 takes 70 minutes |
| *Půl osmé* is half past eight | 8:30 instead of 7:30 |
| Squares instead of sides | the area when the question was the perimeter |
| Only what can be seen | hidden cubes left out |
| One tick aside | counting the lines on a number line, not the gaps |

And in world 2:

| Slip | Looks like this |
| --- | --- |
| The lost zero | *tři sta sedm* written as 370; 612 : 6 = 12 |
| Rounded twice | 8,496 to thousands: first 8,500, then 9,000 |
| The smaller digit from the greater one | 452 − 238 = 226 |
| Borrowed, but not taken away | 452 − 238 = 224 |
| Only the ones multiplied | 4 · 23 = 32 |
| Two sides instead of four | 6 cm and 4 cm make a perimeter of 10 cm |
| The price of one piece | five stamps for the price of one |

- **Hints belong to this exact task.** The first asks a guiding question or draws the picture, the
  second goes one step further. Neither gives the result away. The solution then shows all of it.
- **Reading is part of the task.** Stories have at most three short sentences. Everything can be read
  aloud, with units, times and signs spoken the way a Czech teacher would say them.
- **Everything is checked.** The tests run every skill, tier and mechanic hundreds of times. They
  read the Czech text, work out the answer independently of the generator, recount squares, cubes and
  perimeters, and check that the right answer cannot be guessed from its position or its size.

## 6. How the game decides what comes next

- A tier has three stars. The first comes with the first right answer, the second when two of the last
  three were right, the third when the tier is mastered.
- “Right” means at once and without a hint. A world is played once, so a child who does well should
  soon reach what is new for it: whoever is always right moves up after **two** answers and finishes
  the last tier after three. With 80 % it takes three or four. A child who is right half of the time
  stays in tier 1 and gets practice, not harder tasks.
- **Two misses in a row at tier 2 or 3** lead one tier down, silently. The stars stay, and when the
  child returns to the tier its lesson is offered once more. Taking a hint is not a miss.
- While three skills are shaky, no new one is opened.
- A skill returns for review after **1, 3, 7 and 16 days**. A failed review starts again at one day.
- The same skill does not come twice in a row when there is a choice, and the game remembers the last
  40 tasks so that they do not come back too soon.

The parents' page shows for each skill the tier, the stars, the share of answers that were right at
once and the usual thinking time.

## 7. What stays on paper

Some things a flying game cannot teach, and pretending otherwise would cost points:

- **Constructions** (task 7, about 12 % of the exam). Ten minutes a week with a sharp pencil, a ruler, a
  set square and compasses do more than any screen. The 3rd class can start with straight lines,
  marked points, circles and copying a figure in a square grid.
- **Written algorithms.** World 2 explains them and asks for results. But the digits have to stand neatly under each
  other in a real exercise book, and only writing makes them stand there.
- **Writing results into a form.** In the 5th class the child should fill in a real answer sheet
  several times before April.

The game also does not replace what helps most of all: reading, card and board games, shopping with
real money, cooking with real scales, and a clock with hands on the wall.

## 8. Roadmap

World 1 gives the first rung to topics worth 247 of the 300 points above. It is a first rung: exam
tasks have more steps, larger numbers and longer texts. Later worlds use the same learning core with
new skills or new tiers. The themes are only ideas; they keep the rule that the hero is an animal that
keeps nature healthy.

From the school year 2026/27 the exam follows the new national curriculum, and CERMAT has published
[what changes](https://prijimacky.cermat.gov.cz/files/files/Specifikace-ve-vazbe-na-nova-RVP-ZV_2026-2027-shrnuti-zmen.pdf).
For the later worlds this means: no pie charts, symmetry only has to be recognised and not drawn,
units of length are converted only to the neighbouring unit, and nobody divides by a two-digit number
on paper. The older papers counted above still contain some of these things.

| World | When | New mathematics | Exam tasks it opens | Theme idea |
| --- | --- | --- | --- | --- |
| 1 Noční křídla | 3rd class | this page | the first rung | bats and mosquitoes |
| 2 Letecká pošta | 3rd class, spring, and 4th class, autumn | The ten skills of section 4: numbers to a million, rounding and estimating, written calculation with one digit, perimeters, lines and triangles, timetables, price lists. | 1, 2, 6, 9 | a flying squirrel who delivers letters |
| 3 | 4th class, spring | Fractions: writing, comparing, adding with equal denominators. “By a third more.” Written multiplication by two digits. Area in cm² and m². Finding **all** possibilities. Completing tables, stacked columns. Views and plans of cube buildings. | 2, 5, 8, 11, 13 | the woodpecker and the bark beetle |
| 4 | 5th class, autumn | Stories in three and four steps, prices and rates, proportion by reasoning. Logic and overlapping groups. Compound perimeters, plans and scale. Cuboids, painted cubes. The rule of a growing pattern. Decimal and negative numbers on the number line. | 3 to 6, 9 to 14 | the cleaner wrasse and the parasites of reef fish |
| 5 | 5th class, January to April | No new material. Whole papers with 14 tasks, the answer sheet, choosing the order, checking, 70 minutes. A repair list made from the child's own mistakes. | all | oxpeckers and ticks |

How the official requirements are spread over the worlds:

| Requirement (shortened) | World 1 | Later worlds |
| --- | --- | --- |
| Numbers to a million, digits, rounding | to 1,000, round numbers | 2 |
| Four operations, precedence, brackets | in the head | 2, 3 with larger numbers |
| Written algorithms | | 2, 3 |
| Number line, *o kolik*, *kolikrát* | yes | 4: decimal and negative numbers |
| Parts of a whole, fractions | halves to tenths, in words | 3: written fractions; 4: in long stories |
| Word problems, estimating, checking | two steps | 3, 4 |
| Time, mass, length | neighbouring units | 2: seconds, days, weeks |
| Tables and charts | reading them | 3: completing; 4: pie charts |
| Shapes and their parts | names, sides, corners, right angles | 2, 3: kinds of triangles, lines and half-lines |
| Drawing and constructing | | 2 to 5, on paper with a guide on the screen |
| Symmetry | recognising | 3: drawing |
| Perimeter and area | counting in a grid | 2 to 4: compound shapes, cm², m², km², scale |
| Solids | cube buildings | 3, 4: names of solids, views, cuboids |
| Unusual problems, regularities | sequences, growing patterns | 3, 4: logic, lists of all possibilities |

**The Czech language part.** It is worth as many points as mathematics. Its first rung is the Night Library of world 1:
spelling, words, kinds of words and reading, with eight skills in the same learning core.
[curriculum-czech.md](curriculum-czech.md) says what it covers and what waits for later worlds.
