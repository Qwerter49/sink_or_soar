# The Valle de Bravo map (DEV only, steps 1 and 2 of 5, since Build 836)

The owner (2027-01-01): "The next big project should be Valle de Bravo Mexico, Wills wings headquarters", then picked the focus "Launch bowl and lake shore". The research with its
sources: https://claude.ai/artifact/1RJEKHFaZZphxFdxzZQb2x. This file holds what is built, the data, and what the next steps need.

**Files** (`src/world/worlds/`): `valle.js` (places, day, thermals, what is built), `valle-ground.js` (heights, colours, woods), `valle-data.js` and, not on a phone, `valle-fine-data.js`. The air,
thermals, houses and names are the Jungfrau map's modules, the people the Rio map's, the look of the rock the Dolomites'. `valle-bowl.js`: what stands in the launch bowl; `valle-houses.js`: its houses. Behind `SW_FEATURES.valle`; the site's key is `penon`. Test: `node tests/valle.cjs` (also flies to both fields).
Pictures: `node tests/playtest/valle.cjs <folder> [view ...] [--phone]`.

**Frame:** metres, x east, z south, 0,0 at 19.06162 N, 100.09058 W, the race's launch point. The square: x -19000 to 17000, z -21000 to 15000; the far ground reaches the Nevado de Toluca, 34 km east.

**Steps:** 1 ground, launch, both fields, the day (done). 2 the launch bowl: the rock and the Wall, the launch itself, the Piano, the village (done, Build 840). 3 the lake shore: the field, Santa María, roofs, water, La
Torre as a second launch. 4 the air: south-west wind from noon, the convergence, house thermals at their real spots, courses. 5 the career trip with the El Peñón Classic Race.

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
| The day | last week of February, 13:30: sun at 197 degrees, 59 up; cloud base 3,900 m |
| Wind | 225 to 235 degrees, 13 km/h on Medium, the same at every height |
| Thermals | 1.5 to 5.2 m/s, at most 1,650 m over their ground: those from the mesa reach cloud base and carry a cumulus, those from the lowland end in the blue |

- **Keep `mph0` and `mph1` the same.** With 6 in the valley and 8 at the launch the wind there came out at 12 m/s on Strong, and the run was blown.
- **The house thermal** stands 200 m in front of the launch. A spur stands to the left of the launch, higher than it: turn right, or out, until you are over it. (The real advice is to turn left.)
- **The lake field is hard, as the real one is.** The way in is over the water from the south, slightly downwind in the south-west wind; from the north the roofs of Santa María stand in the way. Too short is the water,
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

### Still rough

- The lake is a colour on flat ground, without waves or mirror. Houses are plain boxes where the land cover says built up; no roads, boats or pier (step 3). In the launch bowl they stand on their real outlines, and the roads are only what the picture shows.
- One wind for the whole map, no convergence, no courses, and only the rock, the peaks and the front thermal have their places: the Crazy Thermal Place and the G-spot are not pinned down (step 4).
- No gentle hour for beginners: Light wind is the gentlest day.
- Not seen on a real phone or graphics card.

## Decided

The owner said yes on 2027-01-01 to La Torre (Monte Alto) as a second launch and to the real names of the race and the school. No aerotow here. La Torre lies at -2424, -13612 on this map, 2,210 m, 1.5 km east of
the lake field, facing west; the ground there is the 10 m grid `lago`, made from the 5 m survey, so it only needs a launch, a `SITES` table as in dolomites.js, and a finer grid like `penon` round it.
