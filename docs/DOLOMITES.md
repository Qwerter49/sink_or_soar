# The Dolomites map (DEV only, step 1 of 4 since Build 811)

The owner (2027-01-01) asked for the Dolomites "to the same level of research and detail as we did the alps or Rio", saw seven mockups, then: "all looks good, make sure to
research and apply the weather of the real place here. Their cloudbase, what kind of thermals they have, where the ridge lift is, etc". The research with its sources:
https://claude.ai/artifact/Qmmaw4pxQKZWnk5fPeJnH6. This file holds what is built, the data, and the weather the map has to have.

**Files** (`src/world/worlds/`): `dolomites.js` (the two sites, their day, the thermals, what is built), `dolomites-ground.js` (heights, colours, woods), `dolomites-data.js` and, not on a phone,
`dolomites-fine-data.js`. The air, rock, houses and names are the Jungfrau map's modules, the people the Rio map's. Behind `SW_FEATURES.dolomites`. Test: `node tests/dolomites.cjs` (also flies from
both launches to their fields). Pictures: `node tests/playtest/dolomites.cjs <folder> [view ...] [--site cortina] [--phone]`.

**Frame:** metres, x east, z south, 0,0 at 46.49615 N, 11.75606 E, on the south slope of Col Rodella (the launch is 470 m west of it). The square: x -12500 to 31500, z -20500 to 23500.

**Steps:** 1 ground, launches, landing fields, the day (done, Build 811). 2 rock towers, scree, light. 3 towns, roads, lifts, waterfalls, Max photos. 4 air, weather, tasks, test pilot.

## The data

`tools/dolomites/fetch.py` downloads the heights into `tmp/dolomites` (not in git, about 15 minutes). Tried on 2027-01-01, works. It also fetches the far ground (Copernicus, 40 m),
a Sentinel-2 picture of 2025-09-19 (20 m) and ESA's land cover. `tools/dolomites/make-data.py` (1 minute) thins and packs them; then `npm run site-cards`. Terms: open-data/LICENSE-DATA.md.

| Grid | Step | Covers | From | Terms |
|---|---|---|---|---|
| `all` | 10 m | the whole square | TINITALY 1.1 (INGV) | CC BY 4.0, with the citation its download page asks for |
| `towers` | 5 m | Rosengarten, Sassolungo, the north of the Sella; empty outside South Tyrol | laser survey of the Province of Bolzano, 2.5 m | CC0 |
| `launch` | 2 m | Col Rodella to the fields at Campitello, 3 x 3.8 km, no gaps | laser survey of the Province of Trento, 0.5 m, 2014 and 2018 | CC BY 4.0 |

- **Good enough:** `all` has nine summits right within 10 m (Marmolada 3,343 of 3,343, Sassolungo 3,172 of 3,181), where the radar ground was 44 m too low at the median.
- **Trento's survey** has files for the Marmolada and the Sella's south side too, but every file is 500 m wide: ask for a few, nine at a time.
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

The game's wind differs only with height (`src/sim/wind.js`), and here two valleys have different winds at the same height. Proposal for step 4:

- A world may give `localWind(P, out)`, asked in `windHere()`, which the glider, the windsocks and the sound already use. `jungfrau-air.js` takes an optional `opts.wind(P)` instead of
  `SW.wind.at(P.y)`. Worlds without one stay as they are: `tests/controls.cjs` and the golden flights must not change.
- Each valley has an axis, a direction and a strength, blended by distance from the axis. Full strength up to 400 m over the valley floor, fading to the high wind at about 2,800 m. The high wind: light,
  north-west, 10 km/h (**our choice**).

| Valley | Wind from | At full strength, as a share of the picked wind at the launch |
|---|---|---|
| Fassa (Campitello, Canazei) | SW, 215° | 1 |
| Gardena, over the Sella Pass | N to NW | 0.7 |
| Badia, to the Grödner Joch | N, 350° | 0.7 (a guess) |
| Boite (Cortina) | S, 170° | 0.7 (a guess) |
| Upper Cordevole (Arabba) | S, 170° | 0.6 (a guess) |

- Where two of them meet, the air rises a little (at most 1 m/s) and is rough (`turbAt`, at most 0.6): a band 400 m wide over the Sella Pass and the Grödner Joch.
- Changing `windHere()` is a change to the flight model: only one thread at a time may do that.

### As built in step 1

| | Col Rodella (`rodella`) | Duca d'Aosta (`cortina`) |
|---|---|---|
| Launch | -454, 134, 2,387 m, facing 165° | 25359, -4482, 2,037 m, facing 95° |
| Field | Campitello -632, 2210 | Campo di Sotto 28841, -2771 |
| Hour, cloud base | 14:00, 3,700 m | 11:00, 3,300 m (our estimate) |
| Wind in the valley, at the launch | 230°, 177° | 170°, 103° |

- **Thermals:** `strong` is 1.1, not 1.2: 1.6 to 5.6 m/s. 1.2 gave up to 6.1. Two fields side by side (west and east of x 10500), about 220 on a computer and 150 on a phone.
- **The valley wind at Rodella is from 230°**, not 215°: the valley bends east at Campitello, and the field lies along it.
- **The walls lift** up to 4.0 m/s with the wind on them (Marmolada's south wall, Tofana di Rozes), a little over the sums below.
- **The test pilot** climbs 450 m (Sport, Medium) and 900 m (Litespeed RX, Strong) from both launches and lands at their fields. A Falcon glides from Rodella to Campitello without a climb. From Duca d'Aosta
  it first has to climb about 150 m: straight out it ends in the woods at Pocol.
- **Colours:** meadows and woods are drawn greener than the September picture (up to 30%), and the Marmolada's glacier whiter.

### Still rough

- The summits are soft: the Cinque Torri, the Vajolet towers and the Cinque Dita need towers of their own (step 2). The Marmolada's snow and the scree are only colours.
- Towns are plain houses where the land cover says built up; no roads, lifts, huts or waterfalls (step 3).
- One wind for the whole map (step 4). No tasks. Not seen on a real phone or graphics card.

Not found in any source: measured valley winds at Cortina, how cloud base rises through the day, climb rates on the Cortina side.
