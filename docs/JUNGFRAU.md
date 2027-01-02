# The Jungfrau map

A real piece of the Swiss Alps to fly in: the Lauterbrunnen valley and the mountains round it, 41 km square, from lidar.
Live since v1.1.0, behind `SW_FEATURES.jungfrau`.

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
| Mürren's launch, Wurmegg | -5,567 | 3,798 | 1,705 |
| The Schilthorn's launch | -9,588 | 3,715 | 2,963 |
| Männlichen's launch | -1,386 | -2,560 | 2,215 |
| The landing field at Stechelberg | -4,442 | 3,802 | 859 |
| The landing field at Grindelwald Grund | 5,310 | -3,290 | 952 |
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
| `jungfrau-fine-data.js` | `SW.jungfrauFine.fly`: the flying area (x -16,640 to 8,960, z -15,360 to 8,320: from the Niederhorn and both lakes to the heads of the valleys) every 10 m, in half metres | 2.86 MB |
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
| `murren` | the meadow of Wurmegg above Mürren, 1,705 m: a slope of 22 degrees, 650 m back from the lip of the wall | east, 90 | Stechelberg, beside the Schilthorn cable car's valley station, 859 m | 846 m |
| `schilthorn` | the scree 18 m off the summit, 2,963 m, where it falls 33 degrees | east-south-east, 118: the Jungfrau a little left of ahead | Stechelberg | 2,104 m |
| `mannlichen` | the east edge of the flat top by the chairlift's upper station, 2,215 m, where the meadow begins to fall (19 degrees) | east, 100: the Wetterhorn ahead, the Eiger's north face to the right | the meadow at Grindelwald Grund, 952 m, 6.7 km out | 1,263 m |

These are real launches and landing fields: all three launches are slopes that a pilot runs down, used in the morning while the sun is
on the east faces. How real each is, checked on 2026-12-31 against the Swiss federation's boards for Lauterbrunnen and Grindelwald,
OpenStreetMap's free-flight points, the site guides paraglidingmap.com and flyappi.org and the Interlaken hang gliding club's list:

- **Mürren, Wurmegg: confirmed.** The federation's board gives 46.5563, 7.8877 and 1,720 m; the map's launch is 10 m from that point
  (6 m from OpenStreetMap's). A small meadow by a barn, flown while the Schiltgrat ski lift does not run, tandems first, no speed
  flying, no launch under the cable car's cables.
- **Schilthorn: partly.** A site guide describes an east start 30 m from the summit station, "directly after the last cable car
  mast", narrow and stony: that is the map's. The federation's board marks another spot: 46.5583, 7.8327 at 2,940 m (-9,782 / 3,589
  on the map, 230 m along the west ridge), steep and stony, partly covered with mats, room for one glider, to be flown only in a light
  south-east to south-west wind. From it a pilot runs down to the south-west, away from the Jungfrau; the map does not have it.
- **Männlichen: partly.** No source gives coordinates, and the federation's board for Grindelwald lists only First. A site guide puts
  the marked east launch below the upper station of the ski lift, open May to November, and forbids a launch to the east from the
  ridge between the lift and the summit. Until 2026-12-31 the map's launch stood on that ridge (-1,469 / -2,884, 2,249 m); it was
  moved 330 m south to the edge of the flat top, 50 m from the upper station of the chairlift from the Grindelwald side (my reading of
  which lift is meant: it is the one nearest the summit).
- **None has a ramp, and no source lists hang gliders at any of them.** They are paragliding launches on the natural slope
  (OpenStreetMap marks First and the Grund field "hang gliding: no"). The region's hang gliding is at Interlaken, 3 to 6 km past the
  north edge of the flying area and on the map's ground: Amisbühl above Beatenberg (1,300 m, a lane for hang gliders and tandems),
  Luegibrüggli (1,050 m), the Niederhorn (1,950 m, with the only hang glider ramp found: "Deltarampe offen" in the club's list) and
  the landing field at Lehn.

A launch has no deck: `start.runLen` (12 m) is a run on the ground as it is, and `tests/jungfrau.cjs` checks that the slope along
the run is between 1 and 39 degrees, that no woods stand on the line and that the ground is 12 m lower at 40 m and 40 m lower at 150 m
past the run. The federation's point for the Grund field lies at the foot of a slope on this ground, so the field's middle is 100 m
south of it, on the flat of the valley floor. `furnish()` puts a windsock beside each run and one at each field.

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
- **Launch**: a run of 12 m down the slope (see the table above). Until 2026-12-31 it was a timber deck that stood out over the wall;
  the owner found a ramp straight out odd, and the real launches are meadows and scree.
- **Landing field**: the real fields, open meadow on a valley floor. No woods are grown at launches and landing fields (`cleared`).
  `world.lzM(x, z)` is 0 in a field's middle and 1 at the meadow's edge (career mode reads it).
- **Wind**: see "The weather" below.
- **Landing**: the final is flown into the wind (the field has no line of its own), which on the valley floor is the valley wind.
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

The slope lift ends a few hundred metres over a crest. From there thermals carry on.

It is the cloud system of the other sites (`world/cloud-air.js`, `site-air.js`), laid out as `valley-thermals.js` does it: up to 140
cycling columns, a cumulus of flat puffs over each one that reaches cloud base (the engine merges the puffs; Ultra and Max draw them as
volumes), and a shadow on the ground. What is this map's own:

- **Where they stand**: one in front of the Mürren launch and one in front of Männlichen's (`FRONT` in `jungfrau.js`: the lip of the
  wall, the shoulder of the meadow), which stay where they are put and have just begun to work when a flight starts; a few house
  thermals (`HOUSE`: Mürren's terrace, Birg, the Schilthorn's ridge, Wengen, Männlichen, Kleine Scheidegg, Lauterbrunnen, Stechelberg,
  Grindelwald, First); and the rest where the sun warms steep ground. All but the first two are moved up their slope to the crest or
  shoulder where warm air lets go. None starts over a lake or within 500 m of cloud base. A new flight rolls a new field.
- **How high they go** (`REACH`, 2,200 m): a thermal climbs that far over the ground it starts from at the most, or to cloud base. One
  from the valley floor ends near 3,000 m in clear air; one from Mürren's terrace near 3,900 m; only those from ground over 2,250 m
  reach cloud base and have a cloud (about 48 of the 140). So the cumulus stand over the high ground and the valleys are blue, and the
  way up to the big peaks is in steps: climb over the terrace, glide to a higher crest, climb again.
- **How strong** (`HIGH`): house thermals 3 to 3.5 m/s in the core and the others 2.2 to 3.5, times 0.8 for one that starts at 1,000 m
  or lower and times 1.25 for one from 2,800 m or higher. As the birds see them: 2.2 m/s on average from the valley, 3.4 from high rock.
- **How long** (`CYCLE`): 20 to 30 minutes from one start to the next, of which a thermal works 70 to 85 percent. At Lookout it is 9
  to 15 minutes; here a climb of 2,000 m on a Falcon takes 25, and with the short cycle a thermal died under every pilot half way up.

The birds circle in them and the glide help finds them (`world.rivalThermals`: each with its own top). The columns lean with the wind.

## The weather

What Jay asked for on 2026-12-31: cloud base, clouds, thermals and ridge lift as they are in the Alps. What was read, and what the map
does with it. The sky is one fine late morning (the sun at 158 degrees, 52 up); it does not change through the day.

| What the sources say | What the map does |
| --- | --- |
| By day the air flows up the valleys and up the sunlit slopes, and lets go at the crests; east faces work first, in the morning (German federation, DHV-info 192, "Wenn die Alpen pumpen") | Slope lift on faces the sun shines on (`jungfrau-air.js`, unchanged); thermals stand at the crests; the launches face east and the wind at their height comes up the slope onto them |
| The valley wind is strong on the floor of the big valleys; at Grindelwald Grund the federation's board warns of it on the landing approach | The wind turns with height (`wind` in `SITES`): on the Lauterbrunnen floor from the north (measured: from 11 degrees at 864 m, from 56 at 1,300 m, from 101 from 1,700 m up, 10 to 17 km/h on Medium), at Grund from the west (271 degrees at 956 m, round through north to 100 from 2,300 m up). A landing is flown along the valley, into it |
| Thermals: 1 to 3 m/s moderate, 3 to 5 strong, half a metre more in the mountains; "very high" is 2,000 m over the ground (the German federation's guide to reading a forecast) | Strengths 1.8 to 4.4 m/s, stronger from high ground (`HIGH`); a thermal climbs 2,200 m over its ground at the most (`REACH`) |
| Snow and ice throw the sun back and start no thermals (DHV-info 192) | Snow cover takes 0.9 of a place's warmth (`cover` in `build()`; it was 0.65) |
| Cloud base over the high Alps: 1,800 to 3,500 m in the Interlaken guides; on the best days of a summer the main ridge draws air in from both sides and pilots climb over the four-thousanders (Advance's film "Soaring giants": 1,400 m gained from the Jungfraujoch) | `CLOUD_BASE` 4,600 m: such a best day, because the tasks over the Eiger, Mönch and Jungfrau need air over a summit of 4,158 m. An ordinary good day would be 3,000 to 3,800 m, and those three tasks could not be flown |
| Föhn: a south wind that spills into these valleys with rotor and no warning; nobody flies (Swiss federation, "Schwer erkennbare Föhnlagen"; Airtime Paragliding, "The Alpine Hairdryer") | Not in the game: every day here is a flying day |

Not found with a source: a measured speed of the valley wind at Lauterbrunnen or Grund, and how cloud base climbs through the day there.
The engine has one cloud base per world, so a base that is lower over the foothills than over the main ridge is not built; the
thermals' own tops stand in for it. Lookout and Henson's are untouched: only `jungfrau.js` and `jungfrau-thermals.js` changed, and
`tests/controls.cjs` flies every glider as before.

## The tasks (`TASKS`, `TURNS` in `jungfrau.js`)

Four cross-country tasks for each launch, in the menu's task step: two sport class (mode keys `xc`, `xs2`) and two open class (`xco`,
`xcp`). Each ends in the launch's landing field, but for Over the Jungfrau, whose goal is Stechelberg (`GOALS`). A turnpoint is a cylinder at any height; the summits' are 250 m wide, so they are
crossed over the top. Every launch has one open task over the high peaks. Build 767 put five new courses
under old keys (`REVISED`; their best scores start afresh): before, "Three giants" stood at all four launches, and two sport tasks were
plain glides down.

| Launch | Task | Turnpoints | km | Class | Good time |
| --- | --- | --- | --- | --- | --- |
| Mürren | Waterfall wall | Staubbach falls, Stechelberg | 10.7 | sport | 25 min |
| Mürren | Up the Schilthorn | Birg, Schilthorn | 9.4 | sport | 40 |
| Mürren | Round the Eiger | Kleine Scheidegg, the Eiger (1.5 km round it) | 18.2 | open | 45 |
| Mürren | Three giants | Eiger, Mönch, Jungfrau summits | 20.2 | open | 80 |
| Niederhorn | Across Lake Thun | Leissigen | 11.0 | sport | 18 |
| Niederhorn | Along the ridge | Burgfeldstand, Harder Kulm | 10.1 | sport | 20 |
| Niederhorn | Waterfalls and back | Schynige Platte, Staubbach falls | 31.1 | open | 80 |
| Niederhorn | Over the Jungfrau | Schynige Platte, Jungfrau summit, goal at Stechelberg | 30.9 | open | 100 |
| Schilthorn | Across to Wengen | Mürren, Wengen | 16.3 | sport | 35 |
| Schilthorn | Waterfall wall | Mürren, Staubbach falls | 11.9 | sport | 20 |
| Schilthorn | Across to Männlichen | Männlichen, Kleine Scheidegg | 20.0 | open | 40 |
| Schilthorn | Jungfrau and back | Jungfrau summit, Birg | 22.0 | open | 75 |
| Männlichen | Eiger north wall | Kleine Scheidegg, the foot of the north wall | 10.8 | sport | 30 |
| Männlichen | Grindelwald valley | Grindelwald, Pfingstegg | 11.3 | sport | 25 |
| Männlichen | Schilthorn and back | Schilthorn, Kleine Scheidegg | 27.0 | open | 55 |
| Männlichen | Eiger and Wetterhorn | Eiger summit, Grosse Scheidegg | 24.4 | open | 65 |

They follow what pilots fly there: the tandem flights down the waterfall wall, the morning flights off the Schilthorn and Männlichen,
the Swiss league's tasks round Grindelwald, and the flights over the three peaks on the summer's best days. In the data each task has
`cls` ('sport' or 'open'), `sub` (its turnpoints and length in words), `ref` (the good time, s) and `solo: true`: it is flown alone, with
no other pilots at the launch (the game's rivals queue at a ramp, which this map has not), and the HUD and the results leave out the
placing. Career mode reads `world.xcTasks`, `world.lzM` and `world.places`.

`node tests/jungfrau-tasks.cjs [site] [task] [glider] [--both] [--wind n] [--trace]` flies each task in Node with a simple pilot of its
own, from the launch into goal: a sport class task on the Sport 3, an open class one on the Litespeed RX, and with `--both` also on
the class's slowest glider. On 2026-12-31 (five runs while the air was tuned; the last one): all twelve reached goal on their class's
glider, and 23 of the 24 flights of `--both`; the Sport 3 flew every open class task, and the Falcon every sport class one but
"Grindelwald valley", where it sank out against the wind at Grindelwald. The good times are that pilot's on a flight that went well.
The pilot is not steady: in the earlier runs one or two flights hit a mountain near the summits or sank out, so a run of this test
can fail without a fault in the map. It is not in the GitHub check.

## The names (`src/world/worlds/jungfrau-labels.js`)

`PLACES` in `jungfrau.js` lists 39 peaks, passes, villages and waterfalls with their place and height (`world.places`). The labels file
writes each one's name in the air over it, a peak or a pass with its height in the units of the settings. A name keeps its size on the
screen; the famous peaks are named from anywhere on the map, a hamlet only from 3 km (`SHOW`); a name fades when the pilot is within
a kilometre of its place, and a mountain in front hides the names behind it. Not shown in the menu, in photos or in recordings.
On such a map the HUD's marker points to the landing field with its distance in a free flight (`SW.mapNames.lz`, `updatePip` in
`src/ui/hud.js`); on a task it points to the next turnpoint as everywhere.
One setting, "Place names and landing pointer", switches both off: in the settings and in the pause menu, shown only on a map with
places, kept in `mapNames`.
Under the site's text the menu shows whose map data it is (`credit`; `#worldCredit`).

## The Niederhorn (Build 746)

The fourth launch and the first in the menu: the hang gliders' ramp on the Niederhorn above Lake Thun (`SITES.niederhorn`).

What is real, and from where:

- The ramp's place: OpenStreetMap's "Startrampe Niederhorn Delta" (hang gliding yes, surface wood, faces west) at 46.71007 N, 7.77323 E,
  which is map -14,415 / -13,261: the rim of the flat top, 45 m south-west of the transmitter tower. The ramp's lip stands on that point.
- The transmitter tower, the mountain restaurant and the gondola's top station stand at OpenStreetMap's places for them.
- Hang gliders ride the gondola from Beatenberg (the lift's and the Interlaken club's pages). The landing field is Lehn at Unterseen
  by Lake Thun, 565 m, at OpenStreetMap's place for the "Deltaflieger- und Gleitschirmlandeplatz Lehn".
- The ground is the lidar's: a flat top at 1,934 m, then a cliff and a slope that fall 800 m into the Justistal.

What is a guess:

- The ramp's size (12 m long, 5 m wide), its steepness (18 degrees) and its look. No source gave them.
- Which way it points beyond "west": it points the way the cliff falls there, 260 degrees.
- The shapes and sizes of the tower, the restaurant and the station. There is no lift cable.
- The windsock: on the cliff's lip, 8 m to the right of the ramp, where the pilot sees it from the planks. No source says where one stands.
- The wind: a light west wind onto the ramp, the wind this ramp is for. The paraglider launches on the same top face south.

What came with it:

- The fine ground reaches the Niederhorn and both lakes (see "The data").
- A second field of thermals for the country north of the high Alps (`NORTH` in `jungfrau.js`; `count`, `seed`, `shadows` in
  `jungfrau-thermals.js`): 70 thermals that end 1,300 m over their ground at the most, so about 3,200 m over the Niederhorn's ridge and
  1,900 m over Interlaken, in clear air. The field of the high Alps is as it was, but for Männlichen's thermal (below).
- One thermal 400 m in front of the ramp, on the launch line. Off that line it leaned onto the Flöschhorn, the knob beside the ramp.
- Houses from Interlaken to Beatenberg and along the lakes (`TOWNS`). On Max the real buildings stand there instead, as in the rest of
  the map: `tools/jungfrau/houses.mjs` now takes them from x -17,000 and z -15,400 on (29,974 buildings, were 24,638; the old ones are
  unchanged). The Niederhorn's restaurant and station are houses of the map too (`api.chalets`), so Max puts the real ones there.
- Names: ten peaks, ten villages and the two lakes of the north (a new kind, `lake`, in `jungfrau-labels.js`).
- Four tasks (see "The tasks").
- Männlichen's thermal in front of the launch moved 1,000 m out toward Grindelwald (-401 / -2,734, 1,940 m). Since the launch moved to
  the lift station, the old one lay too little under it: the slope there falls hardly more steeply than a glider sinks.

Tested (Node only, no browser): `tests/jungfrau.cjs` (the launch off the planks in no wind and a medium one, the field); all sixteen
tasks with `tests/jungfrau-tasks.cjs`, the Niederhorn's also in a medium wind and its sport tasks on the Falcon. In a strong wind
(level 3) the test pilot lands short on the way back from the waterfalls.
The task test now gives every flight its own sky and flies a task on up to three; before, which tasks landed short depended on what
was flown before them (Mürren's Waterfall wall and Männlichen's Eiger north wall did in one run, Grindelwald valley in another).

What the wider fine ground costs: 1.1 MB more to download on a computer (2.86 MB, was 1.74), 0.17 s more to unpack (0.38 s in Node),
5 MB more memory, and on Max a larger height texture while the slopes are made. Nothing per frame: the ground is drawn as tiles by
their distance from the camera, and the engine's middle grid, which follows the fine ground's bounds, is only a cache of heights.

Seen on High (`node tests/playtest/alps-max.cjs <folder> niederhorn ramp lehn --level high --world niederhorn`): the ramp on the lip
with the tower and the restaurant behind it, the view from behind the pilot over Lake Thun, and the field at Lehn. The windsock stood
behind the pilot then and was moved after.

Not seen on a screen: anything on Max (the start alone took the picture tool's whole minute at the Niederhorn: 51 s to the first
frame, against 28 to 38 s for a first picture at Mürren before; where that goes is not the fine ground, see above, and was not found),
the real houses of the north, the names of the north, the view across Interlaken to the big peaks, and the map's edge. The map ends
6 km west of the ramp, in Lake Thun, and 7 km north of it: from the ramp the lake stops at a straight line with the sky's haze
past it. The Niesen, which stands across the lake in the real view, is outside the map.

## Testing

`node tests/playtest/jungfrau.cjs <folder> [view ...] [fly] [air] [--level ultra|max|high|low] [--site murren|schilthorn|mannlichen] [--size 1600x900] [--k 6] [--short]`
opens the game in a hidden browser on the PC's graphics card. A view is a still from a named place (`launch`, `valley`, `wall`,
`jungfrau`, `eiger`, `trio`, `grindelwald`, `high`, `lakes`, `edge`, `west`; close to the wall and the launch: `rim`, `face`, `monk`,
`deck`, `ramp`, `lip`, `crags`; the villages: `village`, `floor`), printed with what it cost in tiles and in squares of the rock skin; `--k` tries another split
distance for the tiles and `--bare` hides the rock skin. For each view the world is built again at that place, because the sheet of
treetops is made in full only at a world's start. The test saves `gfxUltra` with its level: without it the menu starts a saved High on
Ultra once, and pictures asked for on High were Ultra's. `fly` at Mürren runs off the launch, flies along the wall both ways by waypoints, climbs in the nearest building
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

`node tests/jungfrau.cjs` loads the three sites in Node on the computer's build and on the phone's (no fine ground): each launch is a
slope that can be run down, a launch flies 8 s without a crash in no wind and in a medium one, and each landing field is open and
flat. It is not in the GitHub check. `node tests/jungfrau-tasks.cjs` flies the tasks (see "The tasks").

On 2026-12-31, after the rock skin, the woods' edges and the trestle: `npm run check`, `npm run smoke`, `npm run controls`,
`tests/jungfrau.cjs` and `tests/phone-menu.cjs` passed; `fly` on High took off, flew and landed at all three sites with no page error;
the views were looked at on Low, High, Ultra and Max.

On 2026-12-31, after the villages and the spruce woods (985bb47): `npm run check`, `npm run smoke`, `npm run controls`,
`tests/jungfrau.cjs` and `tests/phone-menu.cjs` passed; `fly` on High took off, flew and landed at the Schilthorn and Männlichen, and
at Mürren after the wall and 12 minutes in a thermal (with the test's hands-off seconds before the skip to final; without them it
crashed on the field as described above); the village views were looked at on Low, Ultra and Max.

On 2026-12-31, after the slope launches, the tasks, the weather and the names (c850832): `npm run check`, `npm run smoke`,
`npm run controls`, `npm run editor`, `tests/jungfrau.cjs` and `tests/phone-menu.cjs` passed. In the browser, before the weather: `fly`
on High took off, flew and landed from all three launches, and the launches were looked at (Männlichen was flown to the Grund field
before its middle moved 100 m). After the weather only four views of the sky on High were looked at: cumulus over the high peaks, the
valleys blue. **Not looked at in a browser**: the names, the marker to the landing field, the setting, the credit line, the task
cylinders and the HUD on a task, the windsocks at the fields, and the sky on Low, Ultra and Max.

On 2026-12-31, after the Männlichen launch moved to the lift station (see "How real each is" above): `npm run check`,
`tests/jungfrau.cjs` and `tests/phone-menu.cjs` passed, and the test pilot flew all twelve tasks to goal on their class gliders in one
run (Männlichen's in 38, 44, 78 and 92 minutes). The new launch was **not looked at in a browser**. The PC crashed twice that evening
under several sessions' graphics tests, and the browser runs were stopped.

## Still to do

- Look at everything in the list just above, on every graphics level. The names are sprites that keep their size on the screen
  (`sizeAttenuation: false`), which this game had not used before: their size, and how Ultra and Max draw them, are unseen.
- The game's own thermal ride and long glide were not tried on a task; the test pilot does its own circling.
- A launch off the Schilthorn on the Litespeed RX dropped a wing once in about twenty of the test pilot's launches ("launch-wing");
  whether a player's launch does is not known.

- The far mountains are still soft: colour and shading are per vertex, so a face 5 km away shows nothing finer than 40 to 80 m.
- Colours from the aerial photo (SWISSIMAGE) in place of one colour per kind; spruce in place of the leafy tree shapes on Ultra and Max (the woods' colour is spruce already);
  churches, hotels, the railways and the cable cars in the villages.
- Ground past the map's edge, coarse and far: needed most at the Niederhorn, 6 km from the west edge (see "The Niederhorn").
- Past the 41 km square there is no ground. From 3,600 m over the flying area the haze hides the edge (views `edge` and `west`), but a
  flight of 15 km to the north or west reaches it.
- More sites on the same map: the Jungfraujoch, First above Grindelwald; the federation's own spot on the Schilthorn's west ridge; and,
  with the flying area widened to the north-west, the real hang gliding launches of Interlaken (the Niederhorn's ramp, Amisbühl).
- The woods' sheet of treetops still has ragged edges from 650 m to 3 km on Low and High (its cells are 25 m there).
- On Max a far wall is smooth grey: the picture it is painted from has no beds at that distance.
- Not tried: a real phone (its build runs in Node only, and `--phone` of the play-test does not reach it: the test's page asks for
  full graphics), a controller, and a graphics card other than this PC's. All pictures are from the test's hidden browser.

## The speed races

Two races for time down real ski runs, with the rules of the Dolomites races (docs/DOLOMITES.md, "The speed races"). The owner asked for them on 2027-01-02, "preferably along a ski slope".
Each is a site of its own (`lauberhorn`, `inferno`), behind `SW_FEATURES.speedRaces`. The courses: `jungfrau-races.js`; lane, flags and rings: `speed-course.js`. Test: `npm run speed-races`.
Pictures: `node tests/playtest/speed.cjs <folder> lauberhorn|inferno [gate ...]`.

| Race | Length | Down | Gates | Test pilot (7 m up, T3) | Bronze, silver, gold |
| --- | --- | --- | --- | --- | --- |
| Lauberhorn | 3.7 km | 1,040 m | 23 pairs of flags, 4 rings, finish | 141.2 s, 26.0 off: 115.1 | 157, 135, 120 s |
| Inferno | 10.9 km | 2,150 m | 43 pairs of flags, 18 rings, finish | 415.2 s, 47.9 off: 367.3 | 450, 405, 380 s |

- **The lines** are OpenStreetMap's ski runs (Overture `land_use`, class downhill, © OpenStreetMap), smoothed to curves of 55 m radius or more: the Lauberhorn's World Cup run, and for the Inferno the runs
  that the ski race uses from the Schilthorn by way of Mürren to Lauterbrunnen.
- **Where the Inferno leaves the run:** the high valley under the Schilthorn is too flat for a glider, which would fly 50 to 75 m over it for 2.5 km. There the line keeps to the flank of the ridge beside it, up to
  260 m off the run, by a search for the way over the ground that falls 0.12 to 0.42. Two thirds of the line are low now.
- **Rings:** the Lauberhorn's four are small (24 m across, 14 m up) and stand over its steepest brows. The Inferno's are 28 to 40 m across where the line is 22 m up or more.
- **The start** of the Inferno is the Schilthorn's launch, run straight down the slope: along a line 16 degrees off it, a wing tip touched the scree now and then.
- This map draws no lifts, so none stand in the way. On Max the real houses keep out of the lane too (`houseAt`).
