# Art bible

The look: **a hand-made animated feature film at night.** Chunky, rounded, slightly crooked shapes
with believable surfaces; deep indigo and violet shadows; moonlight from behind; small warm lights
that make you want to fly closer. Never grim, never flat, never default-looking.

## Shape language

- Exaggerate. Roofs sag, towers lean a little and get wider towards the top, tree crowns are big,
  trunks twist. Nothing is perfectly straight or perfectly symmetrical.
- Every edge is rounded or bevelled so that it catches the moonlight. No razor-sharp boxes.
- Big shape first (readable as a black silhouette), then two or three medium shapes, then a few
  small details where the player looks. No uniform noise everywhere.
- Good asset: you can tell what it is from its silhouette, and it has one charming detail (a round
  door, a crooked chimney pot, a snail on a leaf).
- Bad asset: primitives stuck together, visible facets on round things, floating or intersecting
  parts, evenly repeated details, missing undersides that the camera will see.

## Scale

1 unit = 1 "bat metre". The hero is about 1.5 long with a wingspan of 4.2; the camera flies 6 behind
it. The world is at cartoon scale: a frog is as big as the bat, a house 15 to 20 tall.

## Conventions for models

Scripts in `tools/blender` use `lib.py` (read it first; extend it only by adding functions). Blender
5.2.2: `& "C:\Program Files\Blender Foundation\Blender 5.2\blender.exe" --background --factory-startup --python tools\blender\<script>.py`.

- Z up in Blender; **the front looks towards -Y** (it becomes +Z in the game). Origin at the centre
  of the base on the ground, except hanging things (origin at the attachment point on top).
- One GLB per group. Every asset is **one top-level object** with exactly the listed name; moving
  parts are child objects with their own pivot and the listed names. No other top-level objects.
- No image textures and no UV-dependent shading inside the GLB: the game puts its own shaders on the
  **material names** below. UVs are in metres (`box_uv`) for materials that carry tiling textures,
  and leaf-card UVs for foliage.
- Colour is painted as vertex colour (`paint`), with gentle gradients (lighter where the moon
  touches, warmer near lights, moss and dirt at the base) and `bake_ao` multiplied in. Paint mid-tone
  colours, not dark ones: the night comes from the lights in the game. Colour variation between
  neighbouring planks, tiles and stones matters more than high-frequency detail.
- Smooth shading with hard edges only where they belong (`shade_smooth(obj, angle)`).
- Triangle budgets are per asset. Spend them on the silhouette.

| Material | Used for | Texture in the game |
| --- | --- | --- |
| `rock` | cave and field stone | tiling rock detail |
| `stone` | masonry, castle, bridge | tiling stone blocks |
| `plaster` | house walls | tiling plaster |
| `roof` | roof tiles (rows across the slope, U along the eaves, V up the slope, in metres) | tiling clay tiles |
| `wood` | beams, planks, boats | tiling old wood |
| `bark` | trunks, branches | tiling bark |
| `leaf` | leaf cards, needles, blades (alpha-tested) | leaf atlas |
| `skin` | smooth organic: frogs, fish, mushroom stems | none, soft sheen |
| `cap` | mushroom caps, petals: glows softly, light shines through | none |
| `petal` | flower petals | none, light shines through |
| `crystal` | crystals, coloured glass | none, shiny and glowing |
| `metal`, `gold` | iron, copper, brass | none |
| `cloth` | laundry, banners, ropes | none |
| `window` | lit window panes; paint warm yellow-orange, some dimmer | emissive |
| `glow` | anything that shines by itself (flames, spots) | emissive |
| `eye` | glossy eyes | none, mirror-like |

## Palette (sRGB)

- Night: `#0b1030`, `#1a2360`, `#2a3f8f`; violet `#5a2ea6`; moonlight `#bcd0ff`; moon `#fff3d0`.
- Warm lights: `#ffb347`, `#ffd58a`, embers `#ff7a3c`. Fireflies `#d8ff6a`.
- Cave: rock `#6b5f8e` to `#8a79ad`, crystals teal `#1fd1c1`, magenta `#ff4fd8`, blue `#5b8cff`.
- Pond: leaves `#4f8f5b`, `#7fb069`, reeds `#8aa35a`, cattails `#7a4a2b`, lotus `#ff9fd0`.
- Town: plaster `#e8c9a0`, `#d9a3a0`, `#a9c4c9`, `#e6d9b8`, `#c5b3d9`; roofs `#b5533c` to `#d9744f`.
- Villains: mosquito red `#ff3b4e`, wine `#6d1532`, brass `#d9a441`.
- Night Library: every room has one colour of its own, and it is a dark one; what is bright are lamps, candles and
  letters. Leather `#8c2a30`, `#2a4a7c`, `#2a5a50`, `#6a3a7a`, oak `#a8764c`, pages `#f4ead0`, brass `#c9963c`; ink
  `#1a1ca0`, `#3428d0`, `#5c24b0`; sealing wax `#c8283a`; paper forest `#fbf2dc`, `#ff8a6c`, `#7cc8b4`, `#ffd268`.

## Quality loop

Render `preview(...)` for every asset (night and day light) and a `sheet(...)` per group into
`.captures/models/`, look at the pictures, compare them with this page, fix what looks cheap, and
render again. Two or three rounds per asset are normal. The first version is never good enough.

## Asset list

Sizes in units, triangles are upper limits.

### `cave.glb` (script `cave.py`)

| Asset | Size | Triangles | Notes |
| --- | --- | --- | --- |
| `stalactite_a`, `_b`, `_c` | 7, 11, 16 long | 700 | Hanging, origin on top. Dripstone: fluted, ringed, slightly bent; b has a twin tip. |
| `stalagmite_a`, `_b`, `_c` | 4, 7, 11 tall | 700 | Rounder than stalactites, layered like melted candles. |
| `pillar_a`, `_b` | 28 tall | 1500 | Floor to ceiling, thin waist, organ-pipe flutes. |
| `crystal_a`, `_b`, `_c`, `_d` | 3, 5.5, 9, 1.3 tall | 400 | Clusters of six-sided prisms with cut tips growing from a small rock base (`rock`). Paint crystals in greys: darker root, bright tip; the game tints them. c is one leaning giant with companions, d a little sprout. |
| `mushroom_a`, `_b`, `_c` | 5.5, 3.5, 2.5 | 1200 | Giant glowing mushrooms: a slender with a wide bell cap and visible gills underneath, b a family of three, c shelf mushrooms growing from a wall (back at y = 0). Stem `skin`, cap `cap`, spots `glow`. |
| `rock_a` to `rock_d` | 1.5 to 5 | 350 | Rounded boulders, flat-ish base. |
| `bathouse_a`, `_b`, `_c` | 5 to 6 tall | 2500 | Homes of the bats: hanging acorn- and pear-shaped little houses with shingle roofs, a round door, a lit round window, a tiny balcony with a lantern, laundry on b. Hanging, origin on top of the rope. |
| `lantern_a`, `_b` | 1.2 tall | 500 | Hanging lanterns: a brass with glass panes, b a paper lampion. |
| `ropebridge` | 18 long, 2.4 wide | 1800 | Sagging, uneven planks, ropes; along X, both ends at z = 0. |
| `minecart` | 3 long | 900 | Old cart full of crystals, one lantern. |

### `trees.glb` (script `trees.py`) and leaf atlas `public/textures/leaves.webp`

The leaf atlas is a 2048 x 2048 RGBA image with a 4 x 4 grid of cards, rendered in Blender from
modelled leaves (transparent film, even light, colours near neutral mid-green so that vertex colour
can tint them; bleed the colour into the transparent area to avoid dark fringes). Cells, row by row
from the top left: 0 oak spray, 1 oak spray 2, 2 birch spray, 3 linden spray, 4 willow strand, 5
willow strand 2, 6 spruce branch, 7 spruce branch 2, 8 fern frond, 9 grass tuft, 10 reed blades, 11
ivy, 12 bush spray, 13 water weed, 14 clover, 15 dead leaves.

| Asset | Size | Triangles | Notes |
| --- | --- | --- | --- |
| `oak_a`, `oak_b` | 22 tall | 4500 | Gnarled trunk with a hollow, a few big branches, crown of leaf cards in clear clumps. Normals of the cards point outwards from the clump centre so that the crown shades like soft balls. |
| `willow_a`, `willow_b` | 20 tall | 4500 | Bent trunk, long hanging strands forming a curtain down to about z = 3. |
| `birch_a` | 18 tall | 2500 | White bark with dark marks (vertex colour), airy crown. |
| `linden_a` | 16 tall | 3500 | Round town tree. |
| `spruce_a`, `spruce_b` | 26, 17 tall | 3000 | Drooping tiers of branch cards, visible trunk at the bottom. |
| `oak_lod`, `willow_lod`, `birch_lod`, `linden_lod`, `spruce_lod` | same | 500 | Same silhouette and colours, few big cards. |
| `spruce_far`, `round_far` | 22, 16 tall | 60 | Solid low-poly silhouettes for far hills, material `leaf` replaced by `skin`. |
| `bush_a`, `bush_b` | 3, 4 tall | 700 | |
| `fern_a` | 2.2 tall | 200 | |
| `grass_a`, `grass_b` | 1.2, 2 tall | 60 | Tufts of crossed cards. |

### `pond.glb` (script `pond.py`)

| Asset | Size | Triangles | Notes |
| --- | --- | --- | --- |
| `reeds_a`, `_b`, `_c` | 5 to 8 tall | 600 | Clumps with bent blades (real geometry, not cards) and brown cattail heads. |
| `lilypad_a`, `_b`, `_c` | radius 1.5 to 2.6 | 300 | Thick leaves with a notch, turned-up rim, veins by colour; b is a group of three, c carries a snail. z = 0 is the water level. |
| `lotus_a`, `lotus_b` | 1.8 wide | 900 | Open flower with layered petals (`petal`) and a `glow` centre; b is a bud. |
| `frog` | 1.9 tall | 2500 | Sitting frog, big friendly eyes, wide smile. Children `frog_throat` (scales when croaking), `frog_lids`. |
| `catfish` | 24 long | 4500 | Giant old catfish along Y, head towards -Y, whiskers, small kind eyes, open mouth, pale belly. One mesh with enough length-wise segments to bend. Child `catfish_jaw`. |
| `dragonfly` | 2 long | 700 | Children `dragonfly_wings_a`, `dragonfly_wings_b`. |
| `log` | 16 long | 1200 | Fallen mossy trunk along X with a broken branch and shelf mushrooms. |
| `stump` | 3 tall | 700 | |
| `pier` | 9 x 3.5 | 1500 | Crooked plank pier along Y with posts, a lantern and a bucket. |
| `boat` | 8 long | 1800 | Rowing boat along Y with oars and a lantern on a pole. |
| `mill` | 20 tall | 7000 | Half-timbered water mill with a sagging shingle roof, lit windows, stairs. Child `mill_wheel` (radius 5.5, turns around X). |
| `signpost`, `fence` | 3 tall, 6 long | 500 | |
| `stone_a`, `stone_b` | 2, 3.5 | 350 | Smooth wet stones with moss. |

### `town.glb` (script `town.py`)

A small Bohemian town: renaissance and baroque gables, arcades, steep tiled roofs.

| Asset | Size | Triangles | Notes |
| --- | --- | --- | --- |
| `house_a` to `house_h` | 9 to 13 wide, 10 to 14 deep, 14 to 21 tall | 3500 | Eight different houses to be put side by side in rows (side walls plain, width along X): stepped gable, baroque volutes, half-timbered, narrow with an oriel, arcade on the ground floor, a corner house with a round turret, one with a roof terrace, one with sgraffito bands. Framed windows with sills and shutters, some lit, some with flower boxes. The roofs are seen from above and up close: tile rows at the edges, ridges, dormers, chimneys. |
| `chimney_a`, `_b`, `_c` | 3 to 6 tall | 400 | Free-standing extras for roofs and obstacles. |
| `church` | 60 tall | 9000 | Nave with a steep roof and one tall tower with an onion dome (`metal`, green copper). |
| `clocktower` | 30 x 30 x 78 | 9000 | Square town tower. The middle is hollow: a passage along Y, 16 wide and 16 high, from z = 24 to 40, open at the front and the back through round arches, and a second passage the same size from z = 50 (the belfry, open arches on all four sides). Steep roof with four little turrets. |
| `clock_face` | radius 6 | 1500 | Glowing dial (`window`) with `gold` marks and frame, facing -Y. Children `clock_hour`, `clock_minute`, turning around Y. |
| `gear_a`, `_b`, `_c` | radius 7, 4.5, 2.5 | 1200 | Brass and iron cogwheels, spokes, chunky teeth; axis along Y, origin in the centre. |
| `bell` | 6 tall | 900 | Bronze, origin at the headstock (hanging); child `bell_clapper`. |
| `pendulum` | 14 long | 400 | Origin on top. |
| `castle` | 90 wide, 65 tall | 12000 | On its own rocky hilltop; round and square towers, walls, bridge, many lit windows. Seen from 100 and more away, never close. |
| `gatehouse` | 26 wide, 34 tall | 5000 | Town gate; opening 15 wide and 14 high along Y. |
| `bridge` | 64 long, 9 wide, deck at z = 14 | 6000 | Stone arches along X, statues and lamps on the parapet; two arches 16 wide are open to fly through. |
| `lamp_post`, `lamp_wall` | 6, 1.5 | 500 | Wrought iron, warm glass. |
| `laundry_a`, `_b` | 14 long | 900 | Line along X with shirts, socks, a sheet; origin at the left end. |
| `cat` | 2.4 tall | 1500 | Sitting black cat with shining eyes. Child `cat_tail`. |
| `weathercock`, `flowerbox`, `stall`, `fountain`, `well` | fitting | 900 | |
| `lampion` | 1.8 tall | 250 | Paper sky lantern (`cap`) with a small flame (`glow`). |

### `storm.glb` (script `storm.py`)

| Asset | Size | Triangles | Notes |
| --- | --- | --- | --- |
| `palace` | 110 wide, 120 tall | 16000 | Komárula's flying palace. A gigantic balloon in the shape of a striped, swollen mosquito abdomen (red glass `crystal` between dark `metal` ribs), below it on chains a small crooked baroque palace with pointed towers, a throne balcony facing -Y, lit windows, banners, brass trumpets, propellers. Vain and comical, not horror. Origin at the centre of the balcony floor. Children `palace_prop_a`, `palace_prop_b`. |
| `lampcage` | 6 tall | 1200 | Ornate brass cage holding the last moonlight (`glow` sphere). |
| `islet_a`, `_b`, `_c` | 12 to 26 wide | 1500 | Floating rocks with roots below, on top dead trees, thorns, a broken lantern. |
| `thornring` | radius 8 | 1500 | Ring of twisted thorny branches to fly through, facing Y, origin in the centre. |
| `chain` | 12 long | 700 | Chunky links hanging down, origin on top. |
| `banner` | 5 x 9 | 300 | Wine-red banner with a gold mosquito crest, hanging, origin on top. |
| `trumpet` | 6 long | 500 | Brass horn along Y, bell towards -Y. |

### The Night Library: `books.glb`, `ink.glb`, `den.glb` (scripts of the same names) and `kanka.glb` (`kanka.py`)

One unit is a little more than an inch here, on the river of ink 4 mm: a book is as large as a door, a pencil as a
tree. Whatever carries a picture or writing, whatever is cut out of paper, and the shelves with their thousands of
books are built in the game (`src/view/scenes/books-*.ts`, `ink-*.ts`, `paper-*.ts`, `blot-*.ts`). The paper forest
has no models at all.

| Asset | Size | Triangles | Notes |
| --- | --- | --- | --- |
| `flyer` | 2.4 wide | 1400 | A book that flies like a bird. Children `flyer_left`, `flyer_right` beat around Y. What hurts is a ball of radius 1. |
| `nest`, `chick` | 10 wide, 3 tall | 1100, 900 | A nest of torn pages, and a young book that waits to be fed. |
| `owl`, `cat`, `moth` | 11 tall, 21 long, 3 long | 2900, 2900, 1500 | The stone owl with golden spectacles; the cat asleep on her bookcase (children `cat_ear`, `cat_tail`); a moth that reads (children `moth_left`, `moth_right`). |
| `library` | 192 wide, 219 tall | 15500 | The house from outside. The way leads through its great window, 34 wide. |
| `casement`, `postern` | 45, 35 tall | 500, 1000 | One leaf of that window, its hinge on the Z axis; the little back door, ink running out below it. |
| `lustre` | radius 1 | 2600 | Chandelier, a brass ring of stars and moons with eight candles. The game scales it. |
| `candle`, `reading_lamp`, `inkwell`, `spectacles`, `cup`, `pencil`, `hourglass`, `telescope` | 8 to 36 | 1700 | What lies on the great desk. |
| `night_book` | 34 wide | 600 | The Kniha nocí, open. Its pages shine; nothing is written on them. |
| `quill_goose`, `_raven`, `_owl`, `_pheasant` | 25 to 36 tall | 1400 | Feathers with their cut tips in the ink. z = 0 is the surface. |
| `nib` | 46 long | 1300 | Steel pen in its holder, along X. Origin at the tip. |
| `compass_head`, `_point`, `_pencil` | 36 tall | 1300 | A pair of compasses that dances. Origin at the hinge. |
| `bottle_a` to `_d`, `rocker` | 5 to 10 | 800 | Ink bottles in greys, tinted by the game; a blotter on its rockers. |
| `wax_a`, `_b`, `_c` | 14, 16, 29 tall | 1500 | Icebergs of sealing wax. b has a burning wick, c is for the distance. |
| `desk_lamp`, `lighthouse` | 13, 42 tall | 900, 2100 | A street lamp of the quays; a candle in a bottle that shows the way. |
| `letter_a` … `letter_zz`, `letter_whale` | 5, 34 tall | 420, 2500 | Letters as living things, drawn with a few strokes of a brush. The whale is a Ž, its hook the fin. |
| `library_back` | 214 wide | 14000 | The back of the house, with a gate and stairs down to the sea of ink. |
| `den_bottle`, `_stub`, `_wax_a`, `_wax_b`, `_wax_c`, `_stick`, `_bar`, `_kettle` | 4 to 64 | 2200 | Candles, old wax in all colours, sticks that melt, a copper pan that boils over. |
| `den_pillow`, `_nightcap`, `_slipper`, `_cushion`, `_chair` | 9 to 39 | 3500 | His bedroom and his armchair. |
| `den_cheese`, `_pile`, `_book`, `_open`, `_letter`, `_parcel`, `_pencil`, `_quill`, `_lamp`, `_stool`, `_tap`, `_primer` | 5 to 27 | 2200 | What he has dragged into his den. The primer lies open at its first page, and never got any further. |
| `den_blotlet` | radius 1.8 | 1300 | One of his little blots: eyes, a grin, two feet. |
| `kanka` | 5 tall | 39000 | Captain Kaňka. The belly is only a ball: what is in it is drawn by the game (`src/view/kanka.ts`). It gets smaller with every hit, and the coat with it. |
