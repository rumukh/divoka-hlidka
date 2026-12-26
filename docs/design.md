# Divoká hlídka: game design

*Divoká hlídka* ("Wild Patrol") is a 3D action game that quietly prepares a Czech primary-school
child for the entrance exam to an eight-year gymnasium. The model is *Rush: A Disney•Pixar
Adventure*: several worlds, each with its own look and its own way of moving, short spectacular
levels, medals, collectibles, and no way to lose.

In every world the child becomes the animal that keeps nature healthy by hunting its parasites.
**World 1, "Noční křídla" (Night Wings), is about bats and mosquitoes.** It is the only world built
so far. Later worlds plug into the same learning core and the same level machinery (see
[extending.md](extending.md)).

## 1. Who it is for

- A child in the 3rd class (8 to 9 years), playing in Microsoft Edge on a Windows PC with a good
  graphics card. Keyboard, mouse, gamepad and touch all work.
- Target exam: CERMAT *Matematika 5* (eight-year gymnasium, sat in the 5th class): 14 tasks, 50
  points, mostly word problems. World 1 is the **beginner rung** of every topic in that exam that a
  flying game can carry. See [curriculum.md](curriculum.md).
- Language: Czech, because the exam is in Czech and reading the task is half the task. Every text
  also exists in English (a switch in the settings) so that parents can follow.

## 2. Principles

1. **Action and thinking never fight each other.** Flying is fast. The moment a task appears, time
   slows down ("netopýří čas") and there is **no time limit**. Quick answers earn bonus points, but
   medals do not depend on them.
2. **Nothing can be lost.** No death, no game over, no lives. A crash costs a little stardust and a
   funny wobble.
3. **Every task can be worked out.** Never a guess: a picture hint for *this exact problem* is one
   key away, and after two misses the solution is shown step by step.
4. **An answer is a deed in the world.** You strike the right lantern, fly through the right tunnel,
   or type the code of the gate. No quiz pop-ups that stop the game.
5. **New material is taught first.** Before the first task of a new kind, Babička Echo gives a
   three-step "Jak na to?".
6. **It feels like hers.** She names her bat, dresses it, and the moon in the title picture grows
   with her own progress.
7. **Coming back is a pleasure.** A return visit starts with something new; old material is mixed in
   quietly, never presented as a debt.

## 3. World 1: Noční křídla

### Story

In Měsíční údolí nobody can sleep. Hraběnka Komárula, the vainest mosquito in the world, stole the
moonlight piece by piece and locked it in lanterns with numbers. Her captains carry the lanterns:
only the one with the **right number** holds real moonlight, the rest are fakes. Bats are the only
ones who can catch them, and the newest member of the Divoká hlídka is you.

Every freed light makes the moon on the title screen grow: a thin crescent at the start, a full moon
after the finale.

### Cast

| Who | What |
| --- | --- |
| The hero | A young brown long-eared bat (netopýr ušatý): huge ears, big eyes, fluffy collar, glowing wings. The child chooses the name and the look. |
| Babička Echo | A wise old bat with round glasses. Teaches, never scolds. |
| Jiskra | A tiny, chatty firefly who flies along, lights the way and gives hints. |
| Kapitáni | Mosquito captains with helmets, moustaches and big egos. They carry the lanterns. |
| Hraběnka Komárula | The boss: a mosquito countess with a ruff collar, a tiara and a very long nose. Funny, not scary. |

Facts stay true: bats see well, Czech bats eat only insects and never drink blood, only female
mosquitoes bite.

### Levels

| # | Level | Look | Topics | Set pieces |
| --- | --- | --- | --- | --- |
| 1 | Křišťálová jeskyně | Purple and teal crystal cave, glowing mushrooms, underground lake | Adding and subtracting, times tables, missing numbers, sequences | Falling crystals; bursting through the waterfall into the moonlit valley |
| 2 | Rybník Kuňkal | Emerald night pond, moon on the water, reeds, water lilies, fireflies | "O kolik / kolikrát", parts of a whole, sharing, reading a chart | A giant catfish leaps over the player; frogs help |
| 3 | Střechy městečka | Warm windows under an indigo sky, red roofs, a church tower | Time, units, shapes, symmetry, grids, number line | Flying through the clockwork inside the tower and past the bells |
| 4 | Bouřkový zámek | Purple thunderclouds, lightning, a flying palace | Order of operations, two-step problems, a mix of everything | The fight with Komárula in three phases |

A level takes 4 to 6 minutes. Each ends with a medal (bronze, silver, gold, platinum) and hides
three moonstones.

### Moving

The bat flies forward along the level by itself; the player steers inside the flight corridor.

| Action | Keyboard | Mouse | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Steer | Arrows or WASD | Pointer | Left stick | Drag |
| Výpad (dash, strike) | Space | Left button | A | Tap |
| Echo (sonar) | E | Right button | X | Echo button |
| Turbo (when charged) | Shift | Middle button | Y / RT | Turbo button |
| Hint | H | Jiskra button | B | Jiskra button |
| Read aloud | R | Speaker button | LB | Speaker button |
| Pause | Esc | Pause button | Start | Pause button |

- **Mosquitoes**: fly into them to catch them. Chains of catches raise the multiplier up to x5.
- **Armoured mosquitoes** (red helmets) sting unless struck with a dash or stunned by echo.
- **Echo** sends a glowing sound wave over the whole scene, uncovers hidden moonstones and stuns.
- **Turbo** fills with catches and correct answers: a few seconds of comet-like flight.
- **Moon rings** give a speed burst.
- **In front of answers** the bat hovers below them, so that it never hides one. Left and right choose
  in a row; in a swarm each push of an arrow key or of the stick moves the aim to the next answer in
  that direction. A push during a strike counts from the lantern that is being struck, so quick players
  get where they point. A mouse or a finger simply points at the answer.

### Challenges

| Mechanic | In the game | Exam skill it trains |
| --- | --- | --- |
| `pick` | Three captains with lanterns; dash into the right one | Choosing among offered answers (A to E) |
| `gates` | Three glowing gates with shapes or pictures; fly through the right one | Pictures, shapes, symmetry |
| `tunnel` | Two tunnels, ANO and NE | True or false statements (A/N) |
| `chain` | Rows of numbers; follow the sequence | Patterns and regularities, fluent counting |
| `hunt` | A swarm in the fog; use echo and catch every number that fits | Sorting, "find all solutions" |
| `lock` | A number lock on a gate; type the answer | Open answers without options |

A first-try answer counts as mastered evidence. A wrong strike breaks a fake lantern, removes that
option and brings up the hint. After the second miss the worked solution is shown and the right
lantern glows, so the child always finishes by doing the correct thing. An answer that is the result
of the first of two steps gets "Yes, that is the first step" and the hint for the second one.

## 4. Learning core

- 23 skills in 9 strands, each with three tiers. World 1 reaches tier 3 only for children who are
  clearly ready for it.
- A tier is mastered after enough first-try answers; two unaided failures in a row bring the tier
  down again, silently.
- Items come back after 1, 3, 7 and 16 days, mixed into ordinary levels.
- Parents see accuracy per skill, set which school topics have been taught, and cap the difficulty.

## 5. Rewards

- **Stardust** buys fur colours, wing patterns, hats, scarves and trails in the wardrobe.
- **Medals** unlock special items. They depend on the flight and on the answers: gold needs most
  tasks right at once, platinum nearly all. An answer after a hint counts for more than half, so a
  child who asks for help every time can still win gold. The scale was set with the test bot; whether
  it suits a real child is one of the things to watch when she plays.
- **Hvězdná mapa** (the star map): every skill is a constellation whose stars light up with mastery.
- After about 25 minutes the sky brightens and Babička Echo suggests a rest: bats sleep by day.

## 6. Weak computers

The name of the graphics card gives a first guess of the quality. After that the game watches the time
between two pictures (`src/app/pace.ts`). When they come too late it goes down within seconds as far as
needed: resolution first, then shadows, mirror images, smooth edges and layers of fur. When all goes
well for a while it carefully tries more. It remembers the result for the next visit, and it notices
when the screen or the processor is the slow part, where fewer pixels would only look worse.

Drawn by the processor alone, without any graphics card, the cave reaches about 24 pictures a second,
the pond 18 and the town 15 (Ryzen 7 5800X, `node tools/slow.mjs`). Nobody has tried a real old laptop
yet. Who prefers a fixed quality finds it in the settings.

## 7. Privacy

No accounts, no tracking. Progress lives in the browser, and the name the child types never leaves
the device. When the game is open twice, each tab takes over what the other one has saved, so that
neither wipes out the other's progress.

One thing does use the internet: tasks and lessons are read aloud by the voices of the browser, and
the natural Czech voices of Microsoft Edge are online voices. When one is used, the text of the task
goes to the speech service of the browser's maker. The switch "Přirozený hlas z internetu" in the
settings turns this off; the game then uses a voice installed on the computer, if there is one.
