# The map maker

The owner's goal is a map for every hang gliding site in the world, one after the other. Handmade maps (Valle de Bravo, the Dolomites) take several threads each. The map maker builds a
**simple, flyable map of any place** from a recipe of about 60 lines and free data. Handmade detail is added later, only where a place is worth it.

- `src/world/worlds/made/<map>.js`: the recipe, the only thing written by hand for a place.
- `tools/mapmaker/make.py`: downloads, shapes, packs. It writes `made/<map>-data.js`, `made/<map>-fine-data.js` (computers only) and a menu picture for each site, from the real skyline.
- `src/world/worlds/made-site.js`, `made-ground.js`: one pair of scripts that turns any recipe and its data into sites. Houses and roads: `SW.townsOf` in `dolomites-towns.js`.
- Tests: `node tests/made.cjs [map]` checks every made map by itself, and flies it. Pictures: `node tests/playtest/made.cjs <folder> <site>`.

## A new place, step by step

1. **Research** the launches, landing fields, the wind they need, the best hour and month. This is most of the work, and no tool does it. Take coordinates from a club or an official
   page, never from memory. Field spots can be read from `tmp/maps/<map>/check-hill.png` (10 m a point, 0,0 at `home`).
2. Write the recipe (below). Copy `made/pointmtn.js`.
3. `tmp/maps/v/bin/python tools/mapmaker/make.py <map>` (its header says how to set it up once). The first run takes about 3 minutes, a later one 1 to 2, because downloads are kept. It reports what to check:
   how steep the run is, where a poor glide straight out meets the ground, the glide to each field and how level the fields are.
4. One line each: `MADE` in `world-files.js`; the switch in `index.html` and in `tools/make-site-cards.cjs`; the menu picture in `card-rack.css`; its region in `REGIONS` (`ui/menus.js`; a new region needs a picture too); its line in `MAPS` (`modes/igc-file.js`, so that real flights can be watched there); docs/DEV-ONLY.md; the changelog and the test list. Then `npm run site-cards`.
5. `node tests/made.cjs <map>`, then the pictures. Change `ridge` and `thermals` until the site flies as pilots describe it.

## The recipe

| Entry | What it is |
| --- | --- |
| `key`, `title`, `tag`, `region` | the map's name in the code and its switch; the words on the menu |
| `home` | latitude and longitude of 0,0. All other places are metres from it: x east, z south |
| `half` | m from home to the map's edge (20,000 unless given). Beyond it, to 41 km, is only a far view |
| `hill`, `fine` | boxes `[x0, z0, x1, z1]` (multiples of 20): ground every 10 m for everybody, every 20 m for computers. Left out: 2.5 and 8 km round the sites |
| `when` | `from/to`: the clearest satellite day in that time gives the colours. Use the flying season |
| `surveys` | lists of web addresses of laser surveys, the best one first. Optional; worth it for a low hill |
| `fields` | `{ x, z, r, name }`, each made an even plane with radius r |
| `places`, `walls`, `roofs`, `treeLine`, `houses`, `fog`, `trees` | optional: more names; house colours; no woods above; how many houses `[computer, phone]`; haze (1/m); single trees |
| `sites.<key>` | `name`, `start` `[x, z]`, `face` (degrees), `field` (which one), `sun` `[direction, height]`, `cloudBase` (m), `blurb` |
| `.wind` | `from` (degrees), `low` and `high` (how the wind at the field and the launch compare; the menu sets its strength). `steady: { mph, gusts }`, optional: one wind and no choice in the menu, mph at launch and the share of the ordinary gusts |
| `.ridge` | how many times the slope lift of Lookout's script (2 unless given) |
| `.thermals` | `count`, `strong`, `reach` (m over their ground), `front` and `house` (known spots, `[[x, z], ...]`) |
| `.more` | anything else of a world (docs of the engine), laid over the rest |

## The data

| What | From | Covers |
| --- | --- | --- |
| Heights | USGS 3DEP, 10 m | the United States, by itself |
| Heights | Copernicus GLO-30, 30 m | the world. A radar's surface: woods and large buildings are lumps in it |
| Colours | Sentinel-2, 10 m | the world; one clear day |
| Ground cover | ESA WorldCover 2021, 10 m | the world |
| Houses, roads, names | Overture Maps (OpenStreetMap) | the world, thinner in some countries |

Terms: open-data/LICENSE-DATA.md; each map's credit line is written by the tool. Overture takes old releases off its server: `OVERTURE` in make.py names the one used.

The grids: `wide` 160 m, `base` 40 m, `fine` 20 m, `hill` 10 m, `field<n>` 5 m, `launch<n>` 4 m; `...Light`, `...Red`, `...Blue` colours; `...Kind` cover.

## What it cannot do

- **Know a place.** Launch spots, fields, hazards, local rules and habits come from research and from pilots.
- **Real air.** Lift is worked out from the ground's shape, and wind is one direction for the whole map. No valley winds, sea breeze, convergence or a wind that turns during the day.
- **Cliffs and rock towers.** They come out as steep slopes. They need work by hand, as in the Dolomites.
- **Ramps, real water, piers, landmarks, parked cars.** Lakes are flat and coloured. Houses are plain boxes with roofs.
- **Small things outside the United States,** unless a survey is named: 30 m ground is too coarse for a low hill or a cliff launch. Many countries have better ground to download for free.
- **Aerotow sites:** not tried.
- **Tasks and a career trip:** not part of it. Free flight only.

## The trial: Point of the Mountain, Utah (DEV Build 852)

Two sites, `pomsouth` (8:15 on a July morning, south wind) and `pomnorth` (7:15 in the evening, north wind), behind `SW_FEATURES.pointmtn`. Research: https://claude.ai/artifact/HmFo1UdkheuXbXsyHJu2TS.

- **Real:** ground (laser surveys of 2023 and, south of the county line, 2013), colours of 5 July 2024, 22,000 houses, the roads, both launch places.
- **Chosen by us, until somebody who flies there says better:** the exact spots to run from, the middle of the south field (read from the air photo), the lower north field (the nearest level open ground), all strengths of wind and lift.
- **Size:** a phone downloads 1.7 MB, a computer 2.8 (both compressed). Phone: about 245 draw calls and 0.5 million triangles; computer on High: about 670 and 1 million.
- **How it flies (test pilot):** in its one wind of 14 mph, going back and forth along the edge for five minutes (prone, nose turned into the wind): over the South launch a Falcon stays 80 to 260 ft up, a Sport 3 110 to 290. On the North Side a Falcon gets 120 to 210 ft over the launch and a Sport 3 170 to 340, which is enough for both to move back to Steep Mountain and climb there to 1,200 ft over the launch. The test pilot of `tests/made.cjs` lands a Sport 3 5 to 125 m from the middle of both fields. It does not turn its nose into the wind, so with the slower Falcon it gets blown into the South slope; a pilot who does soars and lands it safely. Low over flat ground a made map has hardly any slope lift, so the field at the foot of a hill lets you down (`risen` in made-site.js).
- **A second try, not kept:** Monte Cucco in Italy, from worldwide data alone, a recipe with only the required entries, about three minutes for the whole run. It built, flew and landed without a change to the scripts.

### The wind at the Point

One wind on each side, and no choice in the menu (since DEV Build 853). What we found, 2 January 2027:

- **How strong:** the club gives hang gliders [12 to 16 mph as ideal and 25 as the most](https://www.uhgpga.org/pom-south-side), on [both sides](https://www.uhgpga.org/pom-north-side). The game has 14 mph at launch.
- **From where:** the South Side flies from 160 to 200 degrees, the North Side from north to north-west. The game has 160 (the slope faces 150, so nearly straight in) and 328.
- **When:** South within three hours after sunrise, North in the last hours before sunset. The state park's brochure says ["consistent south winds create smooth soaring conditions"](https://stateparks.utah.gov/wp-content/uploads/sites/13/2018/03/Flight_Parkbrochure-1.pdf) in the early morning, with thermals after 10. Midday is very turbulent on both sides.
- **Why so even:** the hill closes off the gap between Utah Valley and the Salt Lake Valley (the Jordan Narrows). At night the cool air of the southern valley runs north through it. A [study of the valley's night winds](https://home.chpc.utah.edu/~whiteman/homepage/articles/Banta2004J%20Appl%20Meteorol.pdf) (Banta and others, 2004, measured in October) saw this southerly jet begin at the gap between 9 and 10 PM local standard time, strongest 75 to 200 m over the ground, and 0.5 to 2 m/s faster than in the middle of the valley because the gap squeezes it. Its strength changes over one to six hours, not from one minute to the next. Our reading: the South Side's morning wind is the end of that jet, in air the sun has not stirred yet. In the evening the flow has turned and the thermals that broke it up are dying.
- **Not found:** a wind record from the launch. So 14 mph is the club's ideal and not an average, and the gusts (12% of Lookout's in the morning, 20% in the evening) are our choice, made to fit what pilots write. The slope lift is our choice too.
- **Left out:** midday, the switch from south to north, and the stronger wind over Steep Mountain. They belong to a Full day there, which does not exist yet (Full day is at Lookout only).

Behind the crest the rotor is as rough as anywhere.

Next for this place, if wanted: the day's wind turning from south to north on one map, courses, a career trip, the parks' lawns and car parks.
