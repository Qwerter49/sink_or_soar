# Moab: Anticline Overlook ("Antichrist") to Kane Creek valley

The owner (2027-01-01): "Do you have enough data to do one for moab/arches? Where antichrist launch is?", then, to "Build the Moab map with Antichrist at Anticline
Overlook?": "Yes, that is the launch". The research: https://claude.ai/artifact/7y7s4bwJyGtprWdqL7pdys.

World key `moab`, behind `SW_FEATURES.moab` (docs/DEV-ONLY.md): free flight, and a trip in career mode. The plan has four steps; **only step 1 is approved**:

1. **Done, first on DEV in Build 804:** the ground, the launch, a landing field and the air.
   Wilson Arch came in Build 817 (below).
2. The look: cliffs close up, bushes, the river as water, Delicate Arch.
3. Moab town, roads, the potash works, the La Sals.
4. A task. Launch to Moab was really flown (13.6 km).

## Settled by the owner

On Build 809 (2027-01-01) the owner flew the map and marked it good, with these choices: the launch goes off the north-west cliff, pilots land in Kane Creek
valley or on the nearer field by the river, and nothing stops a player from flying over Arches (in real life the park is closed to hang gliders).

## The map

- **Frame:** metres, x east, z south, 0,0 at the tip of the overlook (38.46680 N, 109.62790 W; `HOME` in `tools/moab/fetch.py`). Heights are over the sea.
- **Files** (`src/world/worlds/`): `moab.js` the site (places, fields, day, thermals, what is built), `moab-ground.js` heights, colours, what covers the ground, `moab-launch.js` the
  launch, `moab-data.js` the data. Air, thermals, rock faces and names come from the `jungfrau-*.js` modules, people and gliders on the ground from `rio-props.js`.
- **Data:** `tools/moab/fetch.py` downloads (into `tmp/moab`, not in git, 5 minutes), `tools/moab/make-data.py` makes `moab-data.js` (3 minutes). Terms: `open-data/LICENSE-DATA.md`.

| Grid    | Step  | Covers                                                                                 |
| ------- | ----- | -------------------------------------------------------------------------------------- |
| `rim`   | 2 m   | 440 x 440 m round the launch                                                           |
| `mesa`  | 5 m   | 2.8 x 2.8 km: the end of the overlook                                                  |
| `field` | 5 m   | 1.4 x 1.4 km: the landing field at Kane Creek                                          |
| `fine`  | 20 m  | 14 x 17 km: the flying area, from the river and the potash ponds to Moab               |
| `base`  | 80 m  | 48 x 59 km: Dead Horse Point, Arches, Castle Valley, and in the south-east Wilson Arch |
| `wide`  | 160 m | 82 x 82 km, with the La Sal Mountains                                                  |

`moab-data.js` is 1.86 MB, 1.4 MB as it is sent. The budget for a big map is 2 MB for a phone.

**To add a place that needs finer ground** (an arch, a second launch): a grid in `GRIDS` of make-data.py and a line in `NEST` of moab-ground.js; or, when it lies apart as Wilson Arch does,
a file of its own that hands its grids over with `SW.moabGround.add()`. A height grid cannot hold an opening: an arch needs a model of its own (`wilson-arch.js`).

**Where the launch's fine ground ends:** it is a square of 400 m (`near`), its border on the corners of the streamed ground's cells. `near.under` hides the streamed ground 70 m below it (the usual
12 m let coarse cells stick out of the 120 m wall), and `height()` in moab.js gives the last 16 m the shape of those cells, or sky shows in the wall.

**Colours** are measured: air photos of July 2024 in `mesa` and `field`, a satellite picture of 3 April 2024 elsewhere (that is why the La Sals have snow). `unlit()` takes the sun's light and
shade out of them, because the game lights the ground itself; ground in the black shadow of a cliff takes the colour of the lit ground round it. `GAIN` and `RICH` in moab-ground.js set how
light and how rich they are. A picture from above shows nothing of a wall, so steep rock gets level beds by height, from `strata()`: **invented**.

## The launch

**Gliders:** Sport 3, Gecko, Litespeed RX and T3 (`gliders` in moab.js). The owner, 2027-01-01: "dont allow a falcon here for sure ... this is more a topless sight". The Malibu is out too, as a
single-surface glider: our reading.

On foot only (the owner, 2027-01-01): the tug flies at Lookout and Paradise Airsports only (docs/AEROTOW.md).

`moab-launch.js`. `LIP` (x -158, z 145) is a level, clean edge 215 m south-west of the tip, at 1,734 m; the run goes to 315°. Behind it the slab is flat; in front it falls 17 m at once to a ledge,
then 100 m more within 25 m. By hand: the last 14 m of the slab are smoothed to fall 1 in 10, and no ground stands in front of the edge. To move it: `LIP` and `BEARING`, then `rim` in make-data.py.

## The landing fields

`LZ` in `moab.js` (x 1262, z -3070; 38.4944 N, 109.6136 W) is the flattest open ground below the launch: 150 m across, level within 2.5 m. It needs a glide of 6.7 in a straight line, and the way goes round the
end of the mesa. Flown straight there, a Sport 3 comes down 500 to 900 m short; only the Litespeed RX makes it. So you climb first: the cliff lifts about 1.6 m/s in a medium wind, and a thermal
stands in front of it. `RIVER` (x -2480, z -260) is a bench over the near bank of the river, straight ahead, glide 4.8, for who finds no lift. Until Build 806 it lay at x -2220, z -935, on a bump of 13 m. No source names it either; the owner asked to keep it.
Each field has its name in the air, and `lzAt` gives the nearer one to the HUD's pointer, the glide box and the spot landing.
Any open ground with a slope under 0.14 can be landed on; the river, the ponds and the thickets cannot.

## The air

An afternoon in May: wind from the north-west up the cliff, 6 mph in the valley and 11 at the edge in Medium, sun in the west, cloud base 3,600 m. The real site's weather was not found in any source; the
yearly mean at the airport is west-south-west, and spring is the windy season. Thermals: `THERMALS` in `moab.js`, 1.25 times as strong as in the Alps.

## Wilson Arch

Since Build 817, a launch of its own on this map: world key `wilson`, behind the same switch. The owner (2027-01-01): "add the place wolfgang seiss flew through the arch (illegally) try to find
his launch point and what the arch was". Free flight only, the same four gliders, on foot only.

- **Which arch:** inferred. Siess said in Cloudbase Mayhem episode 93 that they and a Zach flew an arch, without its name; a GoPro film is called "Hang Gliding Wilson Arch". Nothing we could read
  joins the two or says that the flight was illegal. The game names nobody.
- **The launch is a guess** (`LIP`, `BEARING` in `wilson-arch.js`): a level ledge on the cliff edge, 454 m from the opening, 50 m over it and in line with it (310 degrees). Of the whole edge only this place
  has both a level run and the way clear. A glide of about 9 leads into the opening.
- **Measured:** the ground and the top of the span (1 m laser survey), and from single laser points under it the opening: 33 m wide at the far side and 19 m at yours, its roof at 1,890 to 1,896 m and its
  floor at 1,881 on the far side, 1,864 on yours (the Bureau of Land Management says 28 m wide, 14 m high). `OPENING` has the numbers. The rock between those points is a smooth curve: **invented**.
- **The floor is not the real one** since Build 824. That step of 17 m is a wall across the lower half of the arch as you fly at it, and the owner marked it NOT GOOD ("the arch has the cliff wall coming up
  halfway through"). Now one ramp leads through, from 1,864 to 1,871 m (`under()` in make-data.py): the hole is some 28 m high.
- **The ground leaves the span out** (`under()` in make-data.py), and `wilson-arch.js` draws it as one mesh and makes it solid (`clear()`).
- **Two fields, chosen on the map:** across the highway (`LZ` in `wilson.js`, x 22060, z 21728), for a Litespeed or T3, and by the road straight behind the arch (`ROAD`, x 22302, z 21422), for who comes out low. The
  ground under both targets is evened out. Nothing drives on the highway, and the houses south of the arch are left out on purpose: people live there.
- **Data:** `wilson-data.js`, 0.23 MB more than the Moab map; grids `wilsonNear` (2 m, 1,020 x 720 m) and `wilson` (10 m, 4.8 km). A phone downloads 1.6 MB for this launch.
- **Checks:** `node tests/wilson.cjs` (the opening is open, the rock solid, a pilot flies through on all four gliders and hits the rock when they aim beside it) and
  `node tests/playtest/wilson.cjs <folder> [view ...] [--level max] [--phone]` for pictures.

## In career mode

Since Build 808, behind the map's own switch. The owner (2027-01-01): "you dont have the option to visit until you have at least a sport 3 but this is more a topless sight. Give the option earlier
for gecko pilots than sport 3 pilots". It is a trip like the one to Rio (docs/RIO.md): the rules in `src/modes/career-moab.js`, the pages in `src/ui/career-moab-ui.js`, set-up area, van and places in
`src/world/worlds/moab-career.js`, the flight in in `src/scenes/alps-arrival.js`: since Build 824 it ends outside the cliff, facing the launch, as the owner asked, and in the site's own afternoon light. `career.js` has the three trips in `TRIPS`.

1. **The invitation** takes 16 points (`RULE`): a flight on a Litespeed or a T3 is worth 16, on a Gecko 2, on a Sport 3 1. So at once, after 8 or after 16 flights, in any mix. A Falcon's or a
   Malibu's count nothing. In older saves the flights on a Sport 3 and a Gecko can't be told apart: each counts 1. Dusty brings Cody's postcard.
2. **The ticket:** $150, there and back. Without a Sport 3, Gecko, Litespeed or T3 in one piece there is none.
3. **The stay:** as long as you like. A Falcon or Malibu can't be picked, and the ramp stays shut for who is left with one.
4. **Eight tasks** ($20 to $80, 15 to 60 recognition): the last is the flight to the town of Moab, which "Round the mesa" opens. Eight places to find. No course, no events.

All numbers are Claude's; the owner may change any. Cards: `moab` (Dusty), `talk_moab` (Cody, chalk talk), two points on the first flight (`GUIDE`), `moabDone` (Cody, after the flight to town).

## Checks

- `node tests/career-moab.cjs`: the trip in career mode, from the invitation to the flight home.
- `node tests/moab.cjs`: heights, launch, fields, river, air, and flights to both fields by `tests/playtest/pilot-moab.js` on three gliders.
- `node tests/playtest/moab.cjs <folder> [view ...] [--level max] [--phone]`: pictures from `VIEWS`, and of a flight.

Drawn on High: 460k to 870k triangles, 190 to 370 draw calls a picture (Rio's beach with its town: 2,021k). Not seen on a real phone or graphics card.

**Red walls on Max.** `world.redRock` (moab.js, wilson.js) gives bare walls within 32 m the world's own colour; without it `render/ultra/ground.js` paints
them as grey stone with lichen. It comes on top of `world.trueColours` and changes no other site.

**The cliff in the afternoon (`world.lateSun`, Build @@@).** On a day with a clock (career mode) the north-west cliff shades itself at noon, and the hill shadows
used to keep such a place dark to sunset. With `lateSun` a place in the shade at noon gets the sun again when it reaches it (`comesOut` in `world/hill-shadows.js`). At 6 PM
98% of the cliff by launch is in the sun (29% before). The price: a shadow that is there at noon and another that falls later cannot both be kept; the later one wins while
the sun is over 11°, and the sunset's own shadow is left out on those places. Only Moab's Antichrist map asks for it (`moab.js`).

## Still rough

- The river and the ponds are painted ground without reflections; Moab is a grey pattern without houses; no roads but what the photos show.
- Castleton Tower and the Fisher Towers are soft hills: the 80 m grid is too wide for them.
- The ground close up is soft; the bushes are simple balls, set where the photo is dark.
