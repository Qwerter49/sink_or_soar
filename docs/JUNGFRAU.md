# The Jungfrau map

A real piece of the Swiss Alps to fly in: the Lauterbrunnen valley and the mountains round it, 41 km square, from lidar.
It is on DEV only, behind `SW_FEATURES.jungfrau` (docs/DEV-ONLY.md).

## Why this place

The ask was the most vertical and breathtaking hang gliding place on earth. The Lauterbrunnen valley is a trench a kilometre wide between
rock walls up to 800 m high, with 72 waterfalls, under the Eiger, Mönch and Jungfrau (4,158 m). From the lip of the wall at Mürren the
ground falls 770 m to the valley floor within 400 m, the first 350 of them in 60, and the Jungfrau stands 2,500 m over the launch, 6 km away. Pilots fly here in real
life. The runner-up was Chamonix under Mont Blanc: higher, but its launches sit on slopes, not on a wall.

## The frame

Metres. x is east, z is south (north is -z), and 0, 0 is Kleine Scheidegg, at 2,640,000 / 1,160,000 on the Swiss grid (LV95). Heights are
metres above sea level. The map reaches 20,480 m to each side.

| Place | x | z | Height, m |
| --- | --- | --- | --- |
| Mürren, the launch deck | -4,946 | 3,464 | 1,621 |
| The landing field under it | -4,330 | 3,520 | 852 |
| Lauterbrunnen | -3,940 | -334 | 785 |
| Staubbach falls | -4,106 | 1 | |
| Stechelberg | -4,481 | 5,250 | 914 |
| Wengen | -2,954 | -2,007 | |
| Männlichen | -1,652 | -2,950 | 2,294 |
| Kleine Scheidegg | 43 | 530 | |
| Eiger | 3,453 | 1,358 | 3,966 |
| Mönch | 2,832 | 3,489 | 4,105 |
| Jungfrau | 195 | 5,924 | 4,157 |
| Jungfraujoch | 1,935 | 4,712 | |
| Schilthorn | -9,614 | 3,694 | 2,968 |
| Grindelwald | 6,165 | -3,838 | |
| First | 7,153 | -7,703 | |
| Wetterhorn | 11,825 | -5,493 | |
| Finsteraarhorn | 12,736 | 5,764 | 4,273 |
| Interlaken Ost | -7,079 | -11,121 | |

## The data

Ground heights come from swissALTI3D, the lidar ground model of the Swiss Federal Office of Topography, on a 2 m grid. It is free geodata:
it may be used, processed and shipped in a public game, and the source must be named: **©swisstopo**. The credit is in
`src/world/worlds/open-data/LICENSE-DATA.md` and in the README's table of map data.

The downloaded tiles (1,764 of them, 1.9 GB) are not in the repo. To make the game's data again:

1. `node tools/jungfrau/fetch.mjs` downloads the tiles into `tmp/jf/alti2m/` (ignored by Git). It skips what is there.
2. `npm install geotiff@2` in `tmp/jf/tool`, then `node tools/jungfrau/mosaic.mjs` joins them into one grid of 4 m and writes a shaded
   picture to check it by, `tmp/jf/alti.png`.
3. `node tools/jungfrau/make-data.mjs` writes the two data files, and `node tools/pack-map-data.cjs src/world/worlds/jungfrau-data.js
   src/world/worlds/jungfrau-fine-data.js` packs them.

| File | What | Size |
| --- | --- | --- |
| `jungfrau-data.js` | `SW.jungfrauData.base`: the whole map every 40 m, 1,025 x 1,025 heights in metres | 0.67 MB |
| `jungfrau-fine-data.js` | `SW.jungfrauFine.fly`: the flying area (x -11,520 to 8,960, z -8,320 to 8,320) every 10 m, in half metres | 1.74 MB |
| `jungfrau-cover-data.js` | `SW.jungfrauCover.cells`: the kind of ground every 20 m: grass, woods, shrubs, built, bare, snow and ice, water | 0.29 MB |

A phone does without the fine ground (`src/world/world-files.js`) and draws the ground from the 40 m grid.

The land cover is ESA WorldCover 2021 (10 m, CC BY 4.0, credited in `LICENSE-DATA.md` as the training hills' cover is).
`node tools/jungfrau/cover.mjs` reads the part of WorldCover's tile that the map needs over the network (29 million points, kept in
`tmp/jf/worldcover.u8`) and writes the file; `node tools/pack-map-data.cjs src/world/worlds/jungfrau-cover-data.js` packs it. A third of
the map is grass, a quarter woods, 22% snow and ice, 16% bare.

## The world (`src/world/worlds/jungfrau.js`)

One map, several sites: each site in `SITES` is a world of its own in `SW.worlds` that differs in where you launch and land, the wind and
the sun. There are three:

| Site | Launch | Faces | Landing field | Drop |
| --- | --- | --- | --- | --- |
| `murren` | the lip of the Lauterbrunnen wall, 1,621 m | east, 90 | the valley floor under the wall, 852 m | 770 m |
| `schilthorn` | just off the summit, 2,965 m | east-south-east, 118: the Jungfrau a little left of ahead | Mürren's field | 2,110 m |
| `mannlichen` | the east slope under the gondola station, 2,271 m | east, 100: the Wetterhorn ahead, the Eiger's north face to the right | the meadows at Grund, 944 m, 5.8 km out | 1,330 m |

The last two were picked by printing the ground along rays from candidate points: it must fall away faster than the glider sinks from the first metres (at
the Schilthorn 5 m in 26 m and 54 m in 100 m; at Männlichen 8 m in 26 m and 30 m in 100 m, the gentlest that still works), and the field
is the flattest open ground the land cover shows in reach.

- **Ground**: the fine grid inside the flying area, blended into the coarse one over 320 m at its edge.
- **Cover**: the kind of ground from the land cover, and how steep it is from the lidar (not from the engine's mesh, which is coarse far
  away). Woods, meadows, villages, snow and glaciers are where they really are. Bare ground is rock where it is steeper than 15 to 30
  degrees and scree where it lies flatter; any ground steeper than 37 to 52 degrees is rock; snow and ice let go of walls steeper than 52 to
  65 degrees, so the Eiger's north face is dark with snow fields. The lakes of Thun and Brienz are water at their levels, tarns by the cover.
  The edges of each kind are ragged by noise, because the grid's own edges are straight lines 20 m long.
- **Woods** (`woods`, `SOFT`, `RIM`): the grid's share of woods from five points 16 m apart with a noise on it, so their edge is about
  30 m wide and wanders. With a sharp edge they were jagged dark patches on the meadows, because the engine paints the ground with one
  colour every 10 m or coarser. There are none on ground steeper than 45 to 60 degrees, and none within 40 m of a wall's rim or foot
  (where the ground 40 m away is 34 to 48 m higher or lower): the engine's sheet of treetops has cells of up to 25 m, and one with a
  corner in the woods and the next down the wall hung over the rock as a green curtain. Far woods are painted 0.6 as dark as open
  ground (`canopyFarK`). Between 950 and 1,350 m the woods turn from the leafy green of the valley floors to spruce, darker and a
  little blue (`SPRUCE`): on the ground by `color()`, on the engine's sheet of treetops by `canopyCol`. The single trees are the
  engine's: spruce cones on Low and High, its own leafy trees and pines on Ultra and Max.
- **Relief** (`relief`, `RELIEF`): how far a place stands out of the ground 45 m round it. Gullies are painted darker and ribs lighter,
  rock most of all, and snow lies in the gullies of a face that is too steep for it on the ribs. Far away, where the engine's mesh is too
  coarse to shade a rib, this is what shows the face's shape.
- **Sun** (`SUN`): from the south-south-east (158), 52 degrees up, at every site: its light rakes along both walls of the Lauterbrunnen
  valley. From the south-east (135) the wall across from Mürren was one dark shape. Ground in a mountain's shadow is painted
  `shadowTint` [0.6, 0.65, 0.78] of its colour; at [0.5, 0.54, 0.64] a shadowed wall close up was near black.
- **Rock on Max**: Max paints the far ground from a picture of the country from above (`render/ultra/country-photo.js`), which reads
  two things into a world's own colour: dark ground is a wood's floor and gets brush, and ground with more red than green is bare clay
  with grass creeping in. The dark beds and gullies of the warm grey rock came out as green streaks on olive walls. While Max is on,
  `color()` keeps the rock above that tone (`MAX_ROCK`) and takes its red out. Ground painted on another level keeps its colours
  until it is built again, so right after a switch to or from Max the near rock can be a little lighter or darker than it should.
- **Launch**: a timber deck 26 m long that stands out over the falling ground on a trestle (`DECK`), solid through `world.surface`:
  boards laid across in four tones, the last one red, on posts with crossed braces and rails between them in storeys of at most 6 m.
  On bare posts it read as a table on stilts from the air. The pilot stands 4 m from its back end and runs off the far end. On the bare lip the glider stood half in the slope, and a cliff launch off the deck put the wing tips
  through its planks in the dive, so it is a run.
- **Landing field**: open meadow on a valley floor. No woods are grown at launches and landing fields (`cleared`).
- **Wind**: onto the launch, growing gently with height (at Mürren 5 mph at the valley floor to 9 mph at 2,400 m, as a shape: the wind
  pick sets the speed at the launch). It is the same wind over the whole map, so the site also decides which slopes lift.
- **Landing**: the final is flown into the wind (the field has no line of its own).
- **Tiles** (`TILES`): 10 m cells close by on a computer, 40 m on a phone. On Ultra and Max a tile is split while the camera is nearer
  than 4.5 of its sizes (the other levels and sites: 3), because the far ground here is rock faces in full view. That is 955 tiles and
  about a million vertices drawn where the other levels have 535 tiles; all of them take about 10 s to build after a jump to a new place,
  coarse ones first, so the far ground sharpens in the first seconds of a flight.

## The rock faces close up (`src/world/worlds/jungfrau-rock.js`)

The engine draws the ground as a grid seen from above, so on a wall of 75 degrees its triangles are 10 m wide and 40 m tall with one
colour at each corner: close up a wall was a flat grey slab that filled the screen (Golden Hour flies 30 to 60 m out along it). On Low
and High a second skin lies on the steep rock within 800 m of the camera: the ground's own two triangles for each cell again, 0.5 m in
front of it along the ground's normal, with a picture of limestone laid on the face itself, beds lying level with a ledge's shadow
under each, cracks, streaks of running water. The picture is drawn once on a canvas (512 px for 46 m, tiling) and laid on from the east
and from the south, mixed by which way the face looks.

- **Where**: where the map says rock and no snow, and the ground is steeper than 39 degrees (in full from 49), by the map's own
  steepness over 15 m. The skin is see-through by that share, so it has no edge: the ground itself shows where it ends. (Painted solid
  in the ground's colour it showed as a stepped pale border beside the launch, where the engine's finer grid shades differently.)
- **Cost**: made in squares of 16 cells (160 m), the nearest first, one a frame, 1 to 6 ms each; about 45,000 triangles near a wall. Dropped
  300 m past its reach. Round the launch it follows the engine's fine grid (`world.near`) and leaves the tiles' cells out.
- **Ultra and Max**: not made. They paint the ground their own way close up, and the skin stood out on it as pale patches.
- **A phone**: made from its 40 m ground, so the skin has the same coarse shape as the wall under it. Built in Node only, never seen.

## The villages (`src/world/worlds/jungfrau-villages.js`)

A chalet stands on 0.62 of every second point that the land cover marks as built up inside the flying area (a phone: 0.2), picked by
the point's own numbers, so a village is the same in every flight: Mürren on its terrace, Wengen, Lauterbrunnen and Stechelberg along
the valley floor, Grindelwald, and the hamlets between them. They are the engine's own chalets (`api.chalets`: timber or plaster walls,
a pitched roof), so they are solid to the glider and Ultra and Max dress them as they do at the other sites. Each is turned so that its
ridge runs down the slope (one in four along it), stands on the lowest ground under its corners and is that much taller. None on ground
steeper than 1 in 2, on water, within 170 m of a launch or on a landing field. Interlaken and the towns outside the flying area have
none: they are more than 8 km from any launch.

## The air (`src/world/worlds/jungfrau-air.js`)

The ridge lift of the other sites is tuned for a ridge of 400 m. Here it gave a whole valley of sink, up to 10 m/s, and no lift on the
wall. So the map has air of its own, read from the ground on a grid of 80 m when the world is built:

- **Sun**: a steep face that the sun shines on sends air up. More the more squarely the sun hits it and the taller it stands; woods warm
  less, snow hardly at all.
- **Wind**: where the wind blows up a slope the air rises, and where it blows down one the air sinks and is rough.
- Both spread about 300 m out from the face and reach from its foot to a ceiling over its crest (120 m plus 0.3 of the height from foot
  to crest).

With Medium wind the air in front of the wall at the launch rises 3 to 3.7 m/s within 100 m of the face, 1 m/s at 300 m out, and nothing
in the middle of the valley; the lift fades out between 1,900 and 2,100 m. The west-facing slope under Wengen, in the lee, sinks 1 to
1.8 m/s. The numbers are in `SW.jungfrauAirTune`, each with its meaning, and can be changed live in the console.
`node tests/playtest/jungfrau.cjs <folder> air` prints the air on a section across the valley.

## Thermals and clouds (`src/world/worlds/jungfrau-thermals.js`)

The slope lift ends a few hundred metres over a crest. From there thermals carry on to cloud base, which is at 3,900 m: a good summer
day in the high Alps. The Eiger, Mönch and Jungfrau stand into the clouds, and the Jungfraujoch (3,463 m) is open under them.

It is the cloud system of the other sites (`world/cloud-air.js`, `site-air.js`), laid out as `valley-thermals.js` does it: up to 140
cycling columns, each with a cumulus of flat puffs that the engine merges and that Ultra and Max draw as volumes, and a shadow on the
ground. What is this map's own is where they stand: a few house thermals per site (`house` in `SITES`: Mürren's terrace, Birg, the
Schilthorn's ridge, Wengen, Männlichen, Kleine Scheidegg, Lauterbrunnen, Stechelberg, Grindelwald, First), and the rest where the sun
warms steep ground, each moved up its slope to the crest or shoulder where warm air lets go. No thermal starts over a lake or within 500 m
of cloud base. A new flight rolls a new field. The birds circle in them and the glide help finds them (`world.rivalThermals`).

Strengths: house thermals 3 to 3.5 m/s in the core, the others 1.8 to 4. The columns lean with the wind, and over 2,000 m the engine adds
its own wind aloft for a world with clouds (`src/sim/wind.js` ALOFT), so the site's own wind profile grows only gently with height.

## Testing

`node tests/playtest/jungfrau.cjs <folder> [view ...] [fly] [air] [--level ultra|max|high|low] [--site murren|schilthorn|mannlichen] [--size 1600x900] [--k 6] [--short]`
opens the game in a hidden browser on the PC's graphics card. A view is a still from a named place (`launch`, `valley`, `wall`,
`jungfrau`, `eiger`, `trio`, `grindelwald`, `high`, `lakes`, `edge`, `west`; close to the wall and the launch: `rim`, `face`, `monk`,
`deck`, `ramp`, `lip`, `crags`; the villages: `village`, `floor`), printed with what it cost in tiles and in squares of the rock skin; `--k` tries another split
distance for the tiles and `--bare` hides the rock skin. For each view the world is built again at that place, because the sheet of
treetops is made in full only at a world's start. The test saves `gfxUltra` with its level: without it the menu starts a saved High on
Ultra once, and pictures asked for on High were Ultra's. `fly` at Mürren launches off the deck, flies along the wall both ways by waypoints, climbs in the nearest building
thermal that stands over lower ground, then lands in the field from the DEV screen's skip to final, with a picture at each step and a
line of the log for each leg. At the other sites, and at Mürren with `--short`, it launches, flies straight on for two minutes and
lands the same way. `air` prints the air's rise on a section across the valley at the Mürren launch.

Before the skip to final the test levels the wings and flies hands off for 4 s, and it logs each second of the final (nose, bank,
track, wind). The DEV screen's skip to final (`src/dev/dev-tools.js`) carries some of the glider's turn over: skipped to out of a
thermal's circle, the glider swung 150 degrees in its first two seconds on final, landed with the wind at 8.7 m/s and crashed;
skipped to right after the last press of a key it swung 70 degrees and landed across the wind; hands off first, it flies the final
straight (nose within 4 degrees). That is the test's and the DEV tool's doing, not the map's air: the field's wind is 2.8 m/s.
A `fly` run now ends with `FAILED: ...` and exit code 1 when the page was not standing ready on the launch, no launch flew, or the
glider did not land. Read the whole log, not its last lines: on 2026-12-31 one run stayed in the menu and still "landed", because the
skip to final works from the menu too.

On 2026-12-31 at Mürren it climbed from 1,620 m at the launch to 1,910 m on the wall and from 1,640 to 2,430 m in the house thermal over
Lauterbrunnen, and landed; off the Schilthorn it climbed 90 m over the summit slope in the first minute; off Männlichen it was 8 m over
the grass after 2 s and 160 m after 26 s. The test's own circling loses a thermal's core as it leans; the game's thermal ride was not tried.

`node tests/jungfrau.cjs` loads the three sites in Node on the computer's build and on the phone's (no fine ground): each launch deck
stands clear of the ground, a launch flies 8 s without a crash in no wind and in a medium one, and each landing field is open and
flat. It is not in the GitHub check.

On 2026-12-31, after the rock skin, the woods' edges and the trestle: `npm run check`, `npm run smoke`, `npm run controls`,
`tests/jungfrau.cjs` and `tests/phone-menu.cjs` passed; `fly` on High took off, flew and landed at all three sites with no page error;
the views were looked at on Low, High, Ultra and Max.

On 2026-12-31, after the villages and the spruce woods (985bb47): `npm run check`, `npm run smoke`, `npm run controls`,
`tests/jungfrau.cjs` and `tests/phone-menu.cjs` passed; `fly` on High took off, flew and landed at the Schilthorn and Männlichen, and
at Mürren after the wall and 12 minutes in a thermal (with the test's hands-off seconds before the skip to final; without them it
crashed on the field as described above); the village views were looked at on Low, Ultra and Max.

## Still to do

- The far mountains are still soft: colour and shading are per vertex, so a face 5 km away shows nothing finer than 40 to 80 m.
- Colours from the aerial photo (SWISSIMAGE) in place of one colour per kind; spruce in place of the leafy tree shapes on Ultra and Max (the woods' colour is spruce already);
  churches, hotels, the railways and the cable cars in the villages.
- Past the 41 km square there is no ground. From 3,600 m over the flying area the haze hides the edge (views `edge` and `west`), but a
  flight of 15 km to the north or west reaches it.
- More sites on the same map: the Jungfraujoch, First above Grindelwald.
- The woods' sheet of treetops still has ragged edges from 650 m to 3 km on Low and High (its cells are 25 m there).
- On Max a far wall is smooth grey: the picture it is painted from has no beds at that distance.
- Not tried: a real phone (its build runs in Node only, and `--phone` of the play-test does not reach it: the test's page asks for
  full graphics), a controller, and a graphics card other than this PC's. All pictures are from the test's hidden browser.
