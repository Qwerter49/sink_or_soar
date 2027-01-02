# The Dolomites map (DEV only, all 4 steps since Build 849, career trip since Build 851)

The owner (2027-01-01) asked for the Dolomites "to the same level of research and detail as we did the alps or Rio", saw seven mockups, then: "all looks good, make sure to
research and apply the weather of the real place here. Their cloudbase, what kind of thermals they have, where the ridge lift is, etc". The research with its sources:
https://claude.ai/artifact/Qmmaw4pxQKZWnk5fPeJnH6. This file holds what is built, the data, and the weather the map has to have.

**Files** (`src/world/worlds/`): `dolomites.js` (the two sites, their day, the thermals, what is built), `dolomites-ground.js` (heights, colours, woods), `dolomites-data.js` and, not on a phone,
`dolomites-fine-data.js`, `dolomites-rock.js` (the look of the rock, the slopes' light and shadow), `dolomites-torri.js` (the Cinque Torri), `dolomites-air.js` (the valley winds), `dolomites-tasks.js`. The slope lift, thermals, houses and names are the Jungfrau map's modules, the people the Rio map's. Behind `SW_FEATURES.dolomites`. Test: `node tests/dolomites.cjs` (also flies from
both launches to their fields), `node tests/dolomites-tasks.cjs` (every task). Pictures: `node tests/playtest/dolomites.cjs <folder> [view ...] [--site cortina] [--phone]`.

**Frame:** metres, x east, z south, 0,0 at 46.49615 N, 11.75606 E, on the south slope of Col Rodella (the launch is 470 m west of it). The square: x -12500 to 31500, z -20500 to 23500.

**Steps:** 1 ground, launches, landing fields, the day (done, Build 811). 2 rock towers, scree, light (done, Build 821). 3 towns, roads, lifts, waterfalls (done, Build 847, "The towns"; Max photos left out). 4 valley winds, tasks (done, Build 849, "The valley winds", "The tasks"). The career trip: done, Build 851, "In career mode".

## The data

`tools/dolomites/fetch.py` downloads the heights into `tmp/dolomites` (not in git, about 20 minutes; the names of some grids after it fetch only those, and several can run side by side). Tried on 2027-01-01, works. It also fetches the far ground (Copernicus, 40 m),
a Sentinel-2 picture of 2025-09-19 (20 m) and ESA's land cover. `tools/dolomites/make-data.py` (1 minute) thins and packs them; then `npm run site-cards`. Terms: open-data/LICENSE-DATA.md.

| Grid | Step | Covers | From | Terms |
|---|---|---|---|---|
| `all` | 10 m | the whole square | TINITALY 1.1 (INGV) | CC BY 4.0, with the citation its download page asks for |
| `towers` | 5 m | Rosengarten, Sassolungo, the north of the Sella; empty outside South Tyrol | laser survey of the Province of Bolzano, 2.5 m | CC0 |
| `launch` | 2 m | Col Rodella to the fields at Campitello, 3 x 3.8 km, no gaps | laser survey of the Province of Trento, 0.5 m, 2014 and 2018 | CC BY 4.0 |

| `sasso`, `vajolet`, `sella`, `marmolada` | 2.5 m | the walls on Trento's side of the border; a few files of 500 m are missing | as `launch` | CC BY 4.0 |

Where there is a laser survey it lies over TINITALY in every grid of the map, blended in over 60 m (`surveyed()` in make-data.py). Round Cortina there is none.

- **Good enough:** `all` has nine summits right within 10 m (Marmolada 3,343 of 3,343, Sassolungo 3,172 of 3,181), where the radar ground was 44 m too low at the median.
- **Trento's survey** comes in files 500 m wide: nine at a time.
- **Cortina:** Veneto has a laser ground of 5 m (IODL 2.0) whose index covers Tofana, Cortina, Civetta and Pelmo, but its page links no files. `all` has to do for the launch at Duca d'Aosta, unless the
  region's office sends them.
- **The launches, on this ground:** DHV's south-east launch stands at 2,365 m and falls 0.62 per metre to the south-east; its south-west one (46.49494, 11.75014) at 2,387 m, 0.59 to the south-south-east. The
  point DHV calls S-W, our 0,0, is at 2,310 m, not 2,371: too low on the slope to be a launch. **Launch from x -454, z 134.** The fields at Campitello are at 1,423 and 1,414 m; Duca d'Aosta 2,037, Campo di Sotto 1,128.

## The weather

One fine, calm day in the middle of September, the season the guides call the best. Each launch is a world of its own (as on the Jungfrau map), so each has the hour it is flown at.

| | Col Rodella, 14:00 | Duca d'Aosta (Cortina), 11:00 |
|---|---|---|
| Sun (compass, up) | 198, 45 | 137, 38 |
| Cloud base | 3,700 m | 3,300 m (our estimate: the same day, three hours earlier) |
| Valley winds | blowing | just starting: a third of the strengths below |
| Why this hour | the south-west launch has sun and valley wind on it | the slope faces east: by 15:00 half its sun is gone |

### What the sources say, and what the map must do

| Real | In the map |
|---|---|
| **Cloud base** 3,000 to 4,000 m, best in September and October (Cross Country Magazine's guide to Col Rodella). One 30 October: forecast 3,700, reached 3,700 over the Sassolungo (masterplan-mountaineering). Spring 3,000 to 3,500 (spots.guru) | `CLOUD_BASE` 3,700. It clears the Marmolada (3,343) by 350 m, so every task can be flown on a day that is good but real |
| **Thermals** 2 to 6 m/s in autumn; June and July 5 to 8 and rough. 5.5 m/s measured by the walls of the Sella | `jungfrau-thermals.js` with `strong` 1.2: 2.1 to 5.2 m/s. The strongest from high rock (`HIGH`, as it is) |
| On a stable autumn day they hug the rock walls; on an unstable day they start lower and further out | Slope lift against the faces, and thermals that let go at the crests: both modules do this already |
| **The house thermal** "Schuhkarton" stands 50 to 100 m in front of the south launch. Narrow, strong ones stand east of it under the Cinque Dita: pilots use them for the jump to Belvedere | The first is a `front` thermal, 100 m out from the lip. The second a `house` thermal, radius under 130 m |
| West and south faces of the Marmolada: a climb to over 3,700 m in September 2004 (lex.xalps.com) | A `house` thermal on each |
| Autumn mornings have an inversion below the launch | Not at 14:00. At Cortina: thermals from under 1,700 m stop 800 m over their ground |
| **Fassa's valley wind** ("Ora") from the south-west. Calm until 11, unsettled until 13, full from 13 to 17: 20 to 30 km/h at the launch with gusts to 40, 25 to 30 at the Campitello field. After 18:00 smooth lift in front of the Sassolungo until sunset | See "The valley winds". On Medium it is a day at the gentle end (13 km/h at the launch); High is the usual afternoon |
| **Gardena's valley wind** comes over the Sella Pass from the north and meets it: swirls and dust devils at the east launch, sink and rotor east of the cable car. Passes speed the wind up: cross them 200 to 300 m high | The meeting line: see below |
| At the Grödner Joch the winds of Gardena (west) and Badia (north) meet, very rough | The same |
| Cortina: the south valley wind carries a glider at mid height in front of the war memorial at Pocol | The Boite wind. Its strength is **our guess**: no source gives one |
| Rosengarten: rotor behind its edge in a strong west wind | Lee sink and roughness of `jungfrau-air.js` |
| Lee sides of ridges: sink of 6 to 8 m/s | `LEAST` is -2 m/s there. Keep it: stronger sink is a real danger that no player could see coming |
| North foehn: north wind over 2,500 m puts Col Rodella in the lee even with south wind on the launch. Nobody flies | Not in the game: every day is a flying day. The same for summer's thunderstorms (13 to 14 days with rain a month in June to August, 8 in September) |

Canazei in September: highs of 12 to 16 °C, lows about 3 (climate-data.org, weather-and-climate.com).

### Where the slopes lift

Worked out with the sums of `jungfrau-air.js` on the real ground (`all`, below). Most rise
within 1.8 km of each summit, and the way that slope faces:

| | 11:00, sun only | 15:00, sun only | 15:00, what the valley wind adds |
|---|---|---|---|
| Sassolungo | 1.6 SE | 1.7 SW | 2.5 on the SW side, sink behind it to the NE |
| Sella, Sass Pordoi | 1.4 to 1.6 SE | 1.7 W | 2.2 W |
| Marmolada, south wall | 2.1 S | 2.1 S | 3.2 S; its north side (the glacier) sinks |
| Rosengarten | 1.6 SE | 1.6 W | 2.0 SW |
| Tofana di Rozes | 2.1 SE | 1.7 S | 2.4 SE with the Boite wind |
| Civetta | 1.7 SE | 1.8 SW | 2.4 SW; its east side sinks |
| Pelmo | 1.7 SE | 2.1 SW | 3.1 SW with a south-west wind |
| In front of the Rodella launch | 0.9 | 0.7 | 0.4 |
| Rodella's west flank | 0.8 | 1.1 SW | 1.0 |
| Duca d'Aosta | 0.7 E | 0.3 | none |

So neither launch holds a glider up on the slope alone: the way up is the house thermal, as in real life, or Rodella's west flank. The evening lift at the Sassolungo fits too: at 17:00 its south-west
side still gives 1.7 m/s from the sun.

### The valley winds

Built in Build 849 (`dolomites-air.js`), through `world.localWind`, which Valle de Bravo brought (docs/VALLE.md, "The air").

- **Each valley** has a line along its floor (`VALLEYS`), and its wind blows along that line, so it turns with the valley. Full strength within 1.4 km of the line and up to 400 m over the floor; gone at 3.4 km, and
  from 2,800 m up (over a pass 700 m above it). Two valleys' winds mix over about 500 m.
- **The high wind:** north-west, 10 km/h where the launch has 13 (Medium). **Our choice.** It also blows between the valleys.
- **At the launch** its own slope wind (177° at Rodella, 103° at Cortina), which fades out between 500 and 1,400 m from it: `sim/launch.js` asks only the profile (`world.wind`), so the two must agree there.
- **At Cortina's hour (11:00)** every valley wind has a third of its strength (`early`).

| Valley | Wind from | At full strength, as a share of the picked wind at the launch |
|---|---|---|
| Fassa (Campitello, Canazei) | SW, 215° | 1 |
| Gardena, over the Sella Pass | N to NW | 0.7 |
| Badia, to the Grödner Joch | N, 350° | 0.7 (a guess) |
| Boite (Cortina) | S, 170° | 0.7 (a guess) |
| Upper Cordevole (Arabba) | S, 170° | 0.6 (a guess) |

- **Where two of them meet** (`MEET`: the Sella Pass, the Grödner Joch) the two cancel out, the air rises (at most 1 m/s) and is rough (`turbAt`, at most 0.6): a band 400 m wide and 2 km long, up to
  700 m over the pass. Both grow with the wind.
- **Over the five passes** (`PASSES`) the wind is up to 35% faster within 300 m of the ground, so cross them 200 to 300 m high.
- **Slope lift and thermals** follow the wind of the place. A thermal bends: its column is added up through the winds it rises through (`opts.wind` in jungfrau-thermals.js, up to 300 to 900 m aside), and what it
  hands to the glide help and the birds knows its own middle (`at`, asked by `coreAt` in rivals.js). Other maps give no `opts.wind` and lean as before.
- **The high wind takes lift from the south walls:** the Marmolada's has 1.3 to 1.7 m/s in Medium now, where the one wind of steps 1 to 3 gave up to 4.

### As built in step 1

| | Col Rodella (`rodella`) | Duca d'Aosta (`cortina`) |
|---|---|---|
| Launch | -454, 134, 2,387 m, facing 165° | 25359, -4482, 2,037 m, facing 95° |
| Field | Campitello -632, 2210 | Campo di Sotto 28841, -2771 |
| Hour, cloud base | 14:00, 3,700 m | 11:00, 3,300 m (our estimate) |
| Wind in the valley, at the launch (since step 4: "The valley winds") | 230°, 177° | 170°, 103° |

- **Thermals:** `strong` is 1.1, not 1.2: 1.6 to 5.6 m/s. 1.2 gave up to 6.1. Two fields side by side (west and east of x 10500), about 220 on a computer and 150 on a phone.
- **The valley wind at Rodella is from 230°**, not 215°: the valley bends east at Campitello, and the field lies along it.
- **The walls lift** up to 4.0 m/s with the wind on them (Marmolada's south wall, Tofana di Rozes), a little over the sums below.
- **The test pilot** climbs 450 m (Sport, Medium) and 900 m (Litespeed RX, Strong) from both launches and lands at their fields. A Falcon glides from Rodella to Campitello without a climb. From Duca d'Aosta
  it first has to climb about 150 m: straight out it ends in the woods at Pocol.
- **Colours:** meadows and woods are drawn greener than the September picture (up to 30%), and the Marmolada's glacier whiter.

## The tasks (step 4, Build 849)

`dolomites-tasks.js`. No hang gliding competition was found inside this map. The Fassa tour is the round of Cross Country Magazine's guide; the others are **ours**, over places that pilots fly to. Flown alone.

| From | Task | Class | Turnpoints | km | A good time | Test pilot, 4 skies, Medium |
|---|---|---|---|---|---|---|
| Col Rodella | Over to Belvedere | sport | Belvedere | 7 | 15 min | 4 of 4, 9 to 15 min |
| | Round the Sella side | sport | Sassolungo, Piz Boè | 18 | 50 | 3 of 4, 49 to 82 |
| | Across to Cortina | open | Piz Boè, Falzarego, Cinque Torri; goal at Campo di Sotto | 30 | 60 | 4 of 4, 47 to 66 |
| | The Fassa tour | open | Sassolungo, Vajolet, Marmolada, Piz Boè | 48 | 110 | 3 of 4, 107 to 118 |
| Duca d'Aosta | Tofana and the towers | sport | the Tofana's south wall, Cinque Torri | 11 | 25 | 4 of 4, 20 |
| | Civetta and back | open | Cinque Torri, Civetta | 35 | 90 | 4 of 4, 69 to 100 |

- The Tofana's turnpoint stands in front of its south wall, not on the summit: that is only 75 m under Cortina's cloud base, and the test pilot needed up to three hours for it.
- The times are the test pilot's (Sport 3, or Litespeed RX in the open class), which climbs to the top of every thermal. One of its flights sank out at Canazei, one struck a wing at launch.

## In career mode (Build 851)

A trip like the ones to Rio, Moab and Valle de Bravo (docs/RIO.md, docs/MOAB.md, docs/VALLE.md), behind the map's own switch, with a launch to pick in the morning like the Swiss one. The rules are in
`src/modes/career-dolomites.js`, the pages in `src/ui/career-dolomites-ui.js`, set-up areas, van and places in `src/world/worlds/dolomites-career.js`, the flight in in `src/scenes/alps-arrival.js` (`WAYS.rodella`).

1. **The invitation** comes after 30 flights on anything above the Falcon and the Malibu (`RULE.after`); the goal line counts the last five. Greg brings Nives's postcard. In older saves the flights are estimated as for Rio.
2. **The ticket:** $300, there and back.
3. **The flight in** passes the Tofana, the Cinque Torri, the Marmolada, the Sella and the Sassolungo, and comes to Col Rodella from behind.
4. **Nives** is the guru at both launches: a chalk talk with the field close up, points in the air on the first flight (`GUIDE`), a card when Duca d'Aosta opens, and one after the Fassa tour.
5. **Two launches:** Col Rodella first. Duca d'Aosta opens after five tasks (`RULE.east`), or at once by flying the course across to Cortina.
6. **The work there:** eleven tasks, two of them only from Duca d'Aosta, and the map's six courses (`COURSE`; all but the first want a Sport 3 or better). Twenty-two places to find, for both launches together.

- **No competition:** none was found in these mountains, so none is made up. The Fassa tour is the big thing to do.
- **On a day with a clock** the valley winds grow from 9 to 13 (`GROWN` in dolomites-air.js) on top of the day's own curve: at 11 they have a bit over a quarter of the afternoon's strength, as the sources say. Free flight keeps its fixed hours.
- **The evening:** on a warm day smooth lift stands in front of the Sassolungo from about 18:00 until sunset, as the sources say; its strength, 1.8 m/s, is our guess (`EVENING`).
- **Light:** the walls' own slopes and shadows were worked out for the site's hour. On a career day `world.rockClock` gives them the hour's sun and leaves the shadows to `render/hill-shade.js`.
- **Duca d'Aosta is best around noon** in the game: thermals follow the day's clock (sim/day.js) and are weak before 12 on every map. Before that, a flight from there ends in the woods.
- **At Col Rodella you stand 45 m above the launch,** on the level ground by the top: the launch itself is a slope of 30 degrees.
- **Real:** the nicknames (shoe box, enrosadira, the Queen of the Dolomites, the Lord's armchair), the places, the course of the Fassa tour. **Made up:** Nives. Every number here is Claude's; the owner may change any.
- Test: `node tests/career-dolomites.cjs`, from the invitation to the flight home.

## The rock (step 2, Build 821)

Three things made the towers look like clay: ground from contour lines, one slope and one colour at each corner of triangles 20 to 80 m wide, and nothing drawn on the walls.

- **Shape:** laser heights on the Sassolungo, Cinque Dita, Vajolet, Rosengarten, Sella and Marmolada. On a computer the two groups of towers have a point every 5 m (`sasso5`, `vajolet5`) and the ground is
  drawn that finely there (`tileFiner`); a phone has them every 10 m (`sasso`, `vajolet`; the rest of its map 40 m). Ground with walls in it is drawn finely from up to twice as far away as the rest
  (`world.tileReach`, a new option of terrain-tiles.js).
- **Light:** a map of the true slope and of the sun's shadow every 10 m, worked out from the heights in about 0.15 s (`relief()` in dolomites-rock.js). The ground's shaders use it at any distance, so a
  face 5 km off keeps its edges. Not on a phone.
- **Drawing:** a picture of a dolomite wall (beds, clefts, black water streaks, ochre where pieces broke off), laid on steep ground from the side at 470, 113 and 21 m; stones on the screes. It multiplies the
  ground's own colour and works on Low, High, Ultra, Max and the phone. **Invented**; it is not each wall's real drawing. It replaces `jungfrau-rock.js` on this map. A worker makes it during the download.
- **Pictures a shader may read:** 16 on Windows. Max's ground close by has 15 of its own, and the rock needs 2: its picture, and one with the slope maps of both areas (`together()`). So there the picture of loose stone
  gives way to the one of rock (`patch()`). Up to Build 852 it had 18 and the ground was see-through on a real card, while the cloud's software drawing allows 32 and showed nothing. `tests/max-textures.cjs` counts them for every map.
- **Hooks for it in the engine:** `world.dressGround(material, near)`, `undressGround()`, `shadowsDrawn(x, z)`. Worlds without them are drawn as before.

### The Cinque Torri

Bodies of their own (`dolomites-torri.js`), 19 of them, solid: `world.surface` is their top. Outlines and the heights of the named ones are OpenStreetMap's (Overture Maps 2026-12-16, theme base, type land: classes
`bare_rock` and `peak`), so the list is under the ODbL. Torre Grande's three summits share one outline there; where it is cut, and the heights of its north and west summits (2,349 and 2,322 m, after TINITALY), are
ours, as are the heights of the nameless rocks. make-data.py takes TINITALY's lump (132 m high) away from under them. The Trephor tower fell in 2004 and is not there.

Cost: a phone downloads 1.75 MB (1.66 before), a computer 3.8 MB (3.4). About 1,000 tiles on High where there were 800.

## The towns (step 3, Build 847)

`tools/dolomites/fetch-osm.py` (a minute) writes `dolomites-town-data.js` from Overture Maps 2026-12-16 (OpenStreetMap), and `dolomites-towns.js` draws it. Run `npm run site-cards` after it.

- **Real:** 31,003 houses by their outlines (storeys from their height where given, about half; else from their size), 171 churches and chapels, the roads from residential up with bridges (tunnels left out), 257 cable cars, chair and drag lifts by their lines, and where the waterfalls are.
- **Made up:** colors, windows, towers, pylon heights. A waterfall falls down this ground's own cliff near its point: of 68 points 26 have one of 14 m or more, the others are not drawn.
- **Left out:** whatever stands within the landing fields (their radius and 40 m more) or within 90 m of a launch. Paths, tracks and streams.
- **Solid:** houses, church towers, pylons and the lifts' stations. Not the cables: a wire cannot be seen in time.
- **Cost:** squares of 1.5 km, drawn only in the picture and in reach; far off only large houses; windows within 700 m (250 on a phone). A phone draws the 12,000 largest houses and downloads about 0.35 MB more (0.5 MB unpacked).

## The speed races (Build 866, two of six)

The owner (2027-01-02) wanted the Arcade's races back "to a higher level": an expansive speed flying proximity course on the ski slopes, flag poles as checkpoints on the ground, big glowing
rings like Golden Hour's in the air, long and short races, hard, topless gliders only. Mock-ups of six races first; then the owner's picks: the summer map first and snow later as a second
look, Saslong and the Notch first, and "time, minus seconds for flying close".

**Files:** `dolomites-races.js` (the two courses as data), `speed-course.js` (lane, flags, rings, finish, for every map's races), `modes/race.js` (the rules of a race for time). Each race is a site of its own on this map
(`saslong`, `notch`) with nothing but the race (`only`, `gliders`), behind `SW_FEATURES.speedRaces` (needs `dolomites` too). Test: `npm run speed-races`. Pictures: `node tests/playtest/speed.cjs <folder> saslong|notch [gate ...]`.

| Race | Length | Down | Gates | Test pilot (7 m up, T3) | Bronze, silver, gold |
| --- | --- | --- | --- | --- | --- |
| Saslong | 3.2 km | 830 m | 23 pairs of flags, finish | 119.6 s, 24.4 off: 95.2 | 130, 112, 100 s |
| The Notch | 5.4 km | 1,200 m | 19 pairs of flags, 10 rings, finish | 209.2 s, 23.8 off: 185.4 | 235, 208, 191 s |

- **The lines** follow real ski runs (Overture `land_use`, class downhill, © OpenStreetMap), moved aside by up to 30 m where a lift's pylon stood within 13 m. A line sinks at 0.1 to 0.5, which both gliders can
  hold. Gates 26 m wide and 15 m high, 130 m apart; rings 32 to 40 m across.
- **The woods:** the map has forest on the real runs, so a lane 34 m wide is cleared and its ground made green where the line is low. Only in the world of a race: free flight's woods are as they were.
- **Why closeness counts:** the T3 and the Litespeed RX both top out at 27.7 m/s on these slopes, so clean runs end within a second of each other. 1 s comes off for every 100 m flown 5 m or less from
  ground, trees or rock, less by the square out to 30 m (`OFF`, `FULL`, `NONE` in `modes/race.js`). It goes by the metre, so flying slowly gains nothing. At 11 m up the test pilot gets 17 s on Saslong instead of 24.
- **Still air:** no wind, slope lift, thermals or gusts in a race (`still`), the same for everyone. 150% speed like the Cloudland run.
- **Next:** Stratofana, Gran Risa, Tofana to Cortina and the Marmolada with the Sottoguda gorge (their lines are made, but not in the game). First the owner flies these two. Two things to mend for them: the lift chairs
  on the Stratofana are not solid, and a road is drawn up the gorge's wall.

### Still rough

- Cortina's side (Tofane, Averau, Pelmo, Civetta) has TINITALY's softer shapes under the new drawing: no open laser survey. The glacier is only a colour.
- No air photos on Max (the terms of the Veneto side's pictures are not checked). Churches are all one shape.
- Not seen on a real phone or graphics card.

Not found in any source: measured valley winds at Cortina, how cloud base rises through the day, climb rates on the Cortina side.
