# The Valle de Bravo map (DEV only, steps 1, 2 and 4 of 5, since Build 836)

The owner (2027-01-01): "The next big project should be Valle de Bravo Mexico, Wills wings headquarters", then picked the focus "Launch bowl and lake shore". The research with its
sources: https://claude.ai/artifact/1RJEKHFaZZphxFdxzZQb2x. This file holds what is built, the data, and what the next steps need.

**Files** (`src/world/worlds/`): `valle.js` (places, day, thermals, what is built), `valle-ground.js` (heights, colours, woods), `valle-data.js` and, not on a phone, `valle-fine-data.js`. The air is
`valle-air.js` ("The air"), on the Jungfrau map's `jungfrau-air.js` and `jungfrau-thermals.js`; the tasks are `valle-tasks.js`. Houses and names are the Jungfrau map's modules, the people the Rio map's, the look of the rock the Dolomites'. `valle-bowl.js`: what stands in the launch bowl; `valle-houses.js`: its houses. Behind `SW_FEATURES.valle`; the site's key is `penon`. Tests: `node tests/valle.cjs` (also flies to both fields), `node tests/valle-tasks.cjs` (every task).
Pictures: `node tests/playtest/valle.cjs <folder> [view ...] [--phone] [--sky evening]`.

**Frame:** metres, x east, z south, 0,0 at 19.06162 N, 100.09058 W, the race's launch point. The square: x -19000 to 17000, z -21000 to 15000; the far ground reaches the Nevado de Toluca, 34 km east.

**Steps:** 1 ground, launch, both fields, the day (done). 2 the launch bowl: the rock and the Wall, the launch itself, the Piano, the village (done, Build 840). 3 the lake shore: the field, Santa María, roofs, water, La
Torre as a second launch. 4 the air and the tasks: wind by place, thermals at their real spots, the evening's glass-off, ten tasks (done, Build 843). 5 the career trip with the El Peñón Classic Race.

## The data

`tools/valle/fetch.py` downloads everything into `tmp/valle` (not in git) in about a minute, `tools/valle/make-data.py` (45 s) thins and packs it; then `npm run site-cards`. `tools/valle/fetch-osm.py` writes the houses. Terms: open-data/LICENSE-DATA.md.

| What | Step | Covers | From |
|---|---|---|---|
| Heights, north | 5 m | lake, town, La Torre, Saucos, Monarcas: north of 19.125 N, and to 19.083 N east of 100 W | INEGI, 2017, 28 sheets, direct download |
| Heights, south | 15 m | launch, rock, Piano, mesa | INEGI's continuum, as terrain tiles on Amazon |
| Far ground | 30 m | to the horizon | Copernicus GLO-30 |
| Colours | 10 m | everything | Sentinel-2, 2026-02-19, the race's week, no cloud |
| Rock outline, houses | | the launch bowl | OpenStreetMap, through Overture Maps 2026-12-16 |
| Cover | 10 m | everything | ESA WorldCover 2021 |

- **The 15 m ground stands 4.4 m higher** than the 5 m one on open, level ground (the middle of all such places in the north), and the radar heights side with the 5 m one. So 4.4 m are taken off it. The launch point
  comes out at 2,336 m, the event page's figure; the rock at 2,437 m.
- **It comes in contour steps** of a few metres. They are smoothed off every slope that is no cliff.
- **The lake** lies at 1,779.4 m, 17.9 km². Where it is comes from the heights: the land cover took the water plants of 2021 for fields.
- **Shaped by hand** (`shaped()` in make-data.py): the launch, one even slope of 20 degrees (ours; the real slope may differ), the plateau at the Piano, and the lake field, half of which the survey has as lake.

## As built

| | |
|---|---|
| Launch | 14, -14, 2,343 m, facing 225 degrees |
| The Piano | -1462, 2084, 1,775 m, where the race has its goal; open 110 m round it, glide 4.5 |
| Lake field | -3910, -13482: a strip 45 x 85 m, as the satellite shows it, falling to the water at its south end. The race's own point lies 100 m south of it, in the lake |
| The day | last week of February, 13:30: sun at 197 degrees, 59 up; cloud base 3,600 m; or the evening ("The air") |
| Wind, thermals | "The air", below |

- A spur stands to the left of the launch, higher than it: turn right, or go straight out, until you are over it. (The real advice is to turn left.)
- **The lake field is hard, as the real one is.** The way in is over the water from the south, heading about 345 degrees, across the wind off the lake ("The air"); from the north the roofs of Santa María stand in the way. Too short is the water,
  which counts as a crash like every lake in the game. Trees are kept 35 m back from its long sides.
- **The woods** take the satellite's own colours, so that the sheet of treetops close by and the painted woods beyond it match.
- **Heights of places** in `PLACES`: the rock, Cerro Gordo and the Nevado are the maps' figures, the others this ground's own.
- Cost: a phone downloads 1.7 MB, a computer 3.7. About 820 tiles on High.

## The launch bowl (step 2, Build 840)

**Real**

- The rock's outline, and its top edge on the north-west side (OpenStreetMap). That side is sheer: on the satellite picture, with the sun 51 degrees up, a belt 200 m wide lies in black shade there, where the 15 m ground has 45 degrees and would still be lit. How steep exactly is our guess.
- The cliffs of the Wall and the mesa's east rim lie where the 15 m ground is steep and the picture shows bare, pale rock. Both agree with OpenStreetMap's cliff lines.
- The dry slopes between the woods: where the picture is redder than it is green, the land cover's "trees" are taken away (`RED` in make-data.py).
- The launch's clearing (a square of 100 m in OpenStreetMap), the dirt road to it, the landing field's outline at the Piano, and 526 houses by their outlines.
- From photos (southwestairsports.com, wanderexpeditions.com; looked at, not copied): the rock is a steep round dome in upright grooves from top to foot, without beds, green on top; the turf covers the whole launch.
- From descriptions: a wide launch with artificial grass (new in 2025) and a weather station; food is sold at the Piano.

**Made up**

- Every rib, gully and ledge (`crag()` in make-data.py: a 5 m grid `crag` of 2.9 x 1.75 km, for phones too), and the drawing on the rock (dolomites-rock.js, stretched upright five times: `tall`). The dome (`DOME`) is fuller than the 15 m ground, which has a cone
  of 45 degrees there: shaped by eye after a photo from the Piano.
- The heights of the houses, every single tree and bush, the palm-leaf shades, cars, people and gliders, and the taco stand's exact place. One house of 46 m² that stands on the landing field's rings is left out.

**How it is drawn:** the ground is drawn every 5 m on the cliffs (10 on a phone), and finely from twice as far away as elsewhere. The heights, the lift and what you hit are the same shape. Bushes (`valle-bowl.js`) stop nobody.
The engine's spruces are gone at the launch: `trees()` puts oaks there with a pine for every three. `light` of a tree in `world.edgeTrees` is new, because the engine's broadleaf green is too bright for a dry February.

Cost: a phone downloads 1.85 MB (1.7 before), a computer 3.9. About 850 tiles on High (820).

**Looked for and not found:** an air photo or a laser survey of the rock that may be used; the airstrip at the Piano, which a source names but neither OpenStreetMap nor the 10 m picture shows. So there is none.

**La Torre** was not built in this step: it stands over the lake shore and belongs with step 3.

## The air (step 4, Build 843)

From all 186 tracks of the El Peñón Classic Race, 18 to 24 February 2024: 2,371 climbs of hang gliders. Times are local.

| The tracks | The map (`valle-air.js`) |
|---|---|
| Climbs of 1.8 m/s on average, 2.4 in the best tenth; the strongest 20 s 2.8, in the best tenth 4.1 | A Sport 3 that circles from the foot of a thermal to its top climbs at 1.4 to 1.7 m/s, its strongest 20 s 1.9 to 3. The air rises at 1.5 to 4.8 m/s |
| The best tenth of climbs ended at 3,175 to 3,660 m, day by day | Cloud base 3,600 m |
| Most climbs at a few places (`CLIMBS`), on two lines from the launch: west over the mesa to the Three Kings, north-east to Saucos | 14 thermals stand there, with the height the pilots reached. They work for 85% of their cycle; the house thermal has just begun to when you launch. The rest (210, 140 on a phone) stand where the sun warms slopes, and end 1,100 m over their ground |
| South-west wind, 215 to 245 degrees: 9 km/h below 2,700 m, 4 above 3,000; 13 at the launch (its weather station) | 225 degrees, 13 km/h on Medium up to 2,500 m, 6 from 3,100 m up |
| At the lake field 19 km/h from 285 degrees, up to 400 m over the water (28 landings) | `localWind`: that wind over the lake and about 2 km round it (ours), full up to 2,300 m, gone at 2,800 |
| No convergence line | None. Pilots describe one (Divisadero, the mesa, Monarcas); it would be an extra |

- **Wind by place:** `world.localWind(P, out, steady)` changes the wind of a height into the wind of a place. `windHere` and `wind.meanAt` (sim/wind.js) ask it, so the glider, the windsocks, the sound, the slope lift,
  the flight computer and the glide cruise follow it. The launch does not: it asks the world's profile alone. So a launch at the lake starts from the lake's wind, `windAtLaunch(facing, true)`, and `localWind` turns it back elsewhere.
- **The names** Crazy Thermal Place and G-spot fit the mesa's rim and the Espinazo by description only, so they stand nowhere in the game.
- **More cumulus than that week had:** over the high ground thermals carry a cloud, because a player finds them by it. Those from the lowland end in the blue.

**The evening** (`EVENING`; the menu's Evening, in free flight and freestyle) is the glass-off that pilots describe from 16:00 or 17:00 on. No track was flown that late, so its numbers are ours: 2.3 m/s of smooth rise, enough for a Falcon to climb without circling, over
the sunny slopes up to about 400 m over the crests, thermals of 62% of the strength and 1.5 times the width, 30% of the bumps, the sun 20 degrees up in the west. It is the gentle hour for beginners.

## The tasks (step 4, Build 843)

`valle-tasks.js`. Seven were set at the race in 2024 (task sheets: airtribune.com/el-penon-classic-race-2024), with the real turnpoints and the real cylinders up to 1 km. Larger ones (2 to 12 km), which pilots only
touch, are 1 km here, with their edge where the shortest way touches the real one: that way the shortest line comes out within 1 km of every official length. The km in the menu go from middle to middle, so they are more.

| Task | Class | Official km | In the menu | A good time | Test pilot |
|---|---|---|---|---|---|
| Down to the Piano (ours) | sport | | 4 | 12 min | 8 min |
| To the lake (ours) | sport | | 15 | 50 | 59 |
| Round the mesa (ours) | sport | | 19 | 50 | 58 |
| Classic task 6, sport | sport | 42.6 | 49 | 69 | 193 |
| Classic task 1, sport | sport | 50.3 | 56 | 95 (ours: nobody finished) | 211 |
| Classic task 6 | open | 50.3 | 58 | 69 | 133 |
| Classic task 3 | open | 56.8 | 65 | 69 | 136 |
| Classic task 2 | open | 62.0 | 70 | 115 | 166 |
| Classic task 4 | open | 67.0 | 76 | 115 | 195 |
| Classic task 1 | open | 74.1 | 83 | 117 | 196 |

- A good time in a race task is the winner's of that day. The test pilot (Sport 3, or Litespeed RX in the open class; Medium wind) climbs to the top of every thermal and glides slowly, so it takes twice as long.
- It gets home on most skies, not on all: most often it lands short of the lake, where the air sinks behind the ridge. Leave the last climb with a glide of 7 to 1 in hand, as the race pilots did.
- Left out: task 5 (82 km, turns outside the map), and the sport class's tasks 2 to 5, whose sheets were not read.
- You fly them alone: the other pilots line up at a ramp that points north.

### Still rough

- The lake is a colour on flat ground, without waves or mirror. Houses are plain boxes where the land cover says built up; no roads, boats or pier (step 3). In the launch bowl they stand on their real outlines, and the roads are only what the picture shows.
- No convergence line ("The air").
- Not seen on a real phone or graphics card.

## Decided

The owner said yes on 2027-01-01 to La Torre (Monte Alto) as a second launch and to the real names of the race and the school. No aerotow here. La Torre lies at -2424, -13612 on this map, 2,210 m, 1.5 km east of
the lake field, facing west; the ground there is the 10 m grid `lago`, made from the 5 m survey, so it only needs a launch, a `SITES` table as in dolomites.js, and a finer grid like `penon` round it.
