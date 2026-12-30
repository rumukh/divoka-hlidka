# Divoká hlídka

*Divoká hlídka* ("Wild Patrol") is a 3D action game in the browser that prepares a Czech
primary-school child for the entrance exam to an eight-year gymnasium (CERMAT *Matematika 5* and *Český jazyk a
literatura 5*).

There are two worlds, and the learning goes on from one to the other:

1. **Noční křídla** (Night Wings), for the 3rd class: the player is a young bat who catches mosquitoes at night, frees stolen
   moonlight from numbered lanterns, and in the end meets the vainest mosquito in the world.
2. **Letecká pošta** (Airmail), for the end of the 3rd class and for the 4th: a storm has blown away all the letters, and a
   young Siberian flying squirrel collects them in the forest, in the town and in the mountains. She runs, climbs, jumps and
   glides, brings them to those who are waiting, and keeps out of the way of two hunters.

**Play:** <https://rumukh.github.io/divoka-hlidka/>

![A bat above the roofs of a small town at night](public/img/keyart.webp)

## What is in it

**World 1, Noční křídla**

- 16 flights in four chapters, about two hours for one run: crystal caves, a forest of glowing
  mushrooms, an underground river, an old mine, a pond, a windmill, a night market, the inside of a
  tower clock, a castle, flying islands, a thundercloud, a mosquito fleet and a palace in the storm.
  Geysers, wheels, lightning, wind, chases, a race, three captains and a countess to beat.
- The Night Library: four more flights for Czech, through a canyon of bookshelves, down a river of ink and into a
  forest that unfolds like a pop-up book, to a captain who drinks letters and has a secret.
- 23 mathematical skills and 8 of Czech (spelling, words, reading).
- Seven more bats with talents of their own, a flight school, secret passages, an album of 28 night animals, a book of 24
  pages to read, wild, dark and mirrored flights, and a night patrol that is different every night.

**World 2, Letecká pošta**

- 12 rounds in four parts, two hours and more for one run: a golden autumn forest with a giant oak, a ravine that is
  flooded, the tops of the pines, a market square, the roofs at dusk, a railway station in the rain, a frozen lake, a cable
  car above the clouds, the northern lights, the hunters' camp, their lodge, and the town on Christmas Eve.
- She goes where she wants. Mushrooms, awnings and warm air carry her up; hunters, a dachshund, a marten and an owl are
  after her, and leaves, hollows and thrown cones help against them.
- 14 new skills, ten of maths (large numbers, rounding, written calculation, perimeters, lines, timetables, prices) and
  four of Czech (capital letters, nouns, verbs, sentences), and 20 letters to read. What world 1 has taught comes back
  among them.
- Four colleagues from all over the world, a course for postwomen, secret hollows, an album of 36 stamps with a true story each,
  rounds at night, in a mirror and by express, and a daily mail that is different every day.

**In both**

- Every skill has three tiers. The game chooses for the child as she plays and comes back after 1, 3, 7 and 16 days. Every
  task has hints for exactly that task and a worked solution.
- No time limit for thinking, no lives, no game over.
- Czech with recorded voices; English as a second language for the texts.
- Medals and badges, a wardrobe, a star map of what has been learned, and a page for parents.

What it teaches and how that leads to the exam: [docs/curriculum.md](docs/curriculum.md) for mathematics,
[docs/curriculum-czech.md](docs/curriculum-czech.md) for Czech.
Rules of the game: [docs/design.md](docs/design.md) and, for world 2, [docs/world-2.md](docs/world-2.md).

## Controls

| World 1, flying | Keyboard | Mouse | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Steer | arrows, WASD | move | left stick, D-pad | drag |
| Dash, answer | space | left button | A | tap |
| Echo | E | right button | X | button |
| Turbo | shift | wheel button | Y | button |

| World 2, on foot | Keyboard | Mouse | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Run, climb | arrows, WASD | move | left stick, D-pad | drag |
| Jump; hold to glide | space | left button | A | button |
| Throw a cone | E | right button | X | button |
| Express | shift | wheel button | Y | button |

| In both | Keyboard | Mouse | Gamepad | Touch |
| --- | --- | --- | --- | --- |
| Type a number | digits, Enter | button | D-pad and A | button |
| Hint | H | button | B | button |
| Read the task aloud | R | button | LB | button |
| Pause | Esc | button | Start | button |

Any current browser with WebGL 2 will do. On weak computers the game lowers its detail by itself.

Microsoft Edge is recommended: it has the best Czech voices for reading tasks aloud. These voices are
an online service, see *Privacy* in [docs/design.md](docs/design.md).

## Development

Node 22 or newer.

```
npm ci
npm run dev        # http://127.0.0.1:4340
npm run typecheck
npm test
npm run build      # static site in dist/
```

Every push to `main` is tested and published by GitHub Actions.

- [docs/extending.md](docs/extending.md): how to add a flight, a round, a skill or a whole new world
- [docs/art.md](docs/art.md): how models, textures, pictures, music and voices were made, and how to
  look at the game with the capture tools
- [docs/audio.md](docs/audio.md): music, voices and effects
- [docs/art-bible.md](docs/art-bible.md): the look of world 1; that of world 2 is in [docs/world-2.md](docs/world-2.md)

## Licence and credits

The code is under the [MIT licence](LICENSE). Sources of the pictures, sounds and textures, some of
them made with generative AI, are listed in [docs/credits.md](docs/credits.md).

This is a private project. It is not connected with CERMAT, and no task is copied from its papers.
