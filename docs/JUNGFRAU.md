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
- **Relief** (`relief`, `RELIEF`): how far a place stands out of the ground 45 m round it. Gullies are painted darker and ribs lighter,
  rock most of all, and snow lies in the gullies of a face that is too steep for it on the ribs. Far away, where the engine's mesh is too
  coarse to shade a rib, this is what shows the face's shape.
- **Sun** (`SUN`): from the south-south-east (158), 52 degrees up, at every site: its light rakes along both walls of the Lauterbrunnen
  valley. From the south-east (135) the wall across from Mürren was one dark shape.
- **Launch**: a timber deck 26 m long that stands out over the falling ground on posts (`DECK`), solid through `world.surface`: boards
  laid across in four tones, the last one red. The pilot stands 4 m from its back end and runs off the far end. On the bare lip the glider stood half in the slope, and a cliff launch off the deck put the wing tips
  through its planks in the dive, so it is a run.
- **Landing field**: open meadow on a valley floor. No woods are grown at launches and landing fields (`cleared`).
- **Wind**: onto the launch, growing gently with height (at Mürren 5 mph at the valley floor to 9 mph at 2,400 m, as a shape: the wind
  pick sets the speed at the launch). It is the same wind over the whole map, so the site also decides which slopes lift.
- **Landing**: the final is flown into the wind (the field has no line of its own).
- **Tiles** (`TILES`): 10 m cells close by on a computer, 40 m on a phone. On Ultra and Max a tile is split while the camera is nearer
  than 4.5 of its sizes (the other levels and sites: 3), because the far ground here is rock faces in full view. That is 955 tiles and
  about a million vertices drawn where the other levels have 535 tiles; all of them take about 10 s to build after a jump to a new place,
  coarse ones first, so the far ground sharpens in the first seconds of a flight.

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

`node tests/playtest/jungfrau.cjs <folder> [view ...] [fly] [air] [--level ultra|max|high|low] [--site murren|schilthorn|mannlichen] [--size 1600x900] [--k 6]`
opens the game in a hidden browser on the PC's graphics card. A view is a still from a named place (`launch`, `valley`, `wall`,
`jungfrau`, `eiger`, `trio`, `grindelwald`, `high`, `lakes`, `edge`, `west`), printed with what it cost in tiles; `--k` tries another split
distance for the tiles. `fly` at Mürren launches off the deck, flies along the wall both ways by waypoints, climbs in the nearest building
thermal that stands over lower ground, then lands in the field from the DEV screen's skip to final, with a picture at each step and a
line of the log for each leg. At the other sites it launches, flies straight on for two minutes and lands the same way. `air` prints the
air's rise on a section across the valley at the Mürren launch.

On 2026-12-31 at Mürren it climbed from 1,620 m at the launch to 1,910 m on the wall and from 1,640 to 2,430 m in the house thermal over
Lauterbrunnen, and landed; off the Schilthorn it climbed 90 m over the summit slope in the first minute; off Männlichen it was 8 m over
the grass after 2 s and 160 m after 26 s. The test's own circling loses a thermal's core as it leans; the game's thermal ride was not tried.

## Still to do

- The far mountains are still soft: colour and shading are per vertex, so a face 5 km away shows nothing finer than 40 to 80 m.
- Colours from the aerial photo (SWISSIMAGE) in place of one colour per kind; spruce in place of the leafy trees; houses in the villages.
- Past the 41 km square there is no ground. From 3,600 m over the flying area the haze hides the edge (views `edge` and `west`), but a
  flight of 15 km to the north or west reaches it.
- More sites on the same map: the Jungfraujoch, First above Grindelwald.
- A real phone, a controller and the Max, High and Low levels have not been tried.
