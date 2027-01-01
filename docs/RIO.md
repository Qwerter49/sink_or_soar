# Rio de Janeiro: Pedra Bonita to the beach of São Conrado

The owner (2027-01-01): "Yes do Rio after playtest fixes. Heavy focus on the beach, the launch, and the christ statue. It should look beautiful."

World key `rio`, behind `SW_FEATURES.rio` (docs/DEV-ONLY.md), free flight only. It is built in four steps:

1. **Done, first on DEV in Build 791:** the mountains, the ramp, the beach and the sea, at their real places and sizes.
2. The look of the beach, the launch and the statue of Christ.
3. The city.
4. The Christ Run as a task: Pedra Bonita, Rocinha, Leblon, Corcovado and back to the beach, about 30 km.

## The map

- **Frame:** metres, x east, z south, 0,0 at the lip of the ramp (22.98794 S, 43.27904 W, OpenStreetMap). Heights are over the sea.
- **Files** (`src/world/worlds/`): `rio.js` the site (places, day, thermals, what is built), `rio-ground.js` heights, kinds of ground, colours and woods,
  `rio-launch.js` the ramp and the ground round it, `rio-beach.js` what stands on the beach, `rio-sea.js` the water, `rio-data.js` the data. Air,
  thermals and place names come from `jungfrau-air.js`, `jungfrau-thermals.js` and `jungfrau-labels.js`, which work on any ground.
- **Data:** `tools/rio/fetch.py` downloads (into `tmp/rio`, not in git), `tools/rio/make-data.py` makes `rio-data.js`. Its header has the commands.
  Terms and credits: `open-data/LICENSE-DATA.md`.

| Grid | Step | Covers |
|---|---|---|
| `fine` | 20 m | All of the Christ Run: Barra to Niterói, Maracanã to the islands off Ipanema |
| `base` | 40 m | 41 x 41 km |
| `wide` | 160 m | 82 x 82 km, the hills to the north |

Each has heights and the distance to the shore; `fine` and `base` also the kind of ground, `fine` the distance to a beach and how light the satellite
sees each point.

**What is real:** the shore, beaches, lagoon and woods (Overture, OpenStreetMap, ESA WorldCover), the heights of the peaks, the light and dark of the
ground (Sentinel-2). **What is worked out:** the height data is a radar model of 30 m that includes trees and houses. `make-data.py` takes those off
(`bare()`), moves the steep tops back to where they are, by up to 200 m, and gives them their real height back (`TOPS`, `domes()`): the radar had cut
Corcovado short by 180 m. So the tops are right, and the walls under them are a good guess.

**Better heights:** the city has lidar at 5 m (Instituto Pereira Passos, CC BY 4.0, pgeo3.rio.rj.gov.br, "Modelo Digital de Terreno Lidar 2019").
The build machine could not reach that server. To use it, replace `surface()` in `make-data.py` with a reader of that grid and drop `bare()` and `domes()`.
The city's sharp air photos state no licence and are not used.

## The launch

The real ramp lies at 507 m, points to 148° (the grass slope beside it on OpenStreetMap) and looks over the beach. Its height is from Cross Country
Magazine's guide. Not found, so guessed: its size (11 x 6.4 m), how steep it is (19°), and the deck behind it (19 x 17 m). `RAMP`, `DECK` and `GRASS` at
the top of `rio-launch.js` hold all of it. `at(u, v)` gives a place by metres along the run and to its right. The ground there is shaped by hand, because
the data is too coarse; without the launch it comes to 503 m.

## The beach

The landing spot is `SW.rio.LZ`: 706, 1487 on the sand in front of the free flight club (`CLUB`), 1.6 km from the ramp. The final is flown to the
east along the beach. Sand is landable everywhere, and so are open fields; the sea is not: who comes down there crashes. Palms, sunshades, the
promenade, the avenue and the club house are simple stand-ins with real lines and guessed sizes. Nothing stands within 120 m of the landing spot.

## On Max

Max paints the country as American farmland, and bare ground with weeds and dead leaves. `world.trueColours` in `rio.js` turns that off, so that sand, granite
and roofs keep the colours of `color()` (`render/ultra/country-photo.js` from afar, `render/ultra/ground.js` close by).

## The sea

One flat sheet with the waves, the mirror of the sky and the surf worked out for each pixel (`rio-sea.js`). The surf goes by the distance to the real
shore. The lagoon and the small lakes are painted ground so far, without reflections.

## The air

A summer morning, south-east wind of 7 mph on the beach and 11 at the ramp, cloud base 1,250 m (the Christ Run needs 800; the best days have 1,500, Cross
Country Magazine). In a medium wind the east side of Pedra da Gávea and Pedra Bonita lifts by about 1.2 m/s, in a strong one by 1.6, so a Falcon
can soar there. The thermals: `THERMALS` in `rio.js`; one stands on the launch line, others along the way to Corcovado. Nobody has flown the whole Christ Run
yet, not even the test pilot.

## Checks

- `node tests/rio.cjs`: heights, sea, beach, ramp, air, and flights from the ramp to a landing on the beach by `tests/playtest/pilot-rio.js`. In all four winds
  and on three gliders (Falcon, Sport 3, Litespeed RX) it lands on the sand.
- `node tests/playtest/rio.cjs <folder> [view ...] [--level max] [--phone]`: pictures from fixed places, and of a flight.

## For the next steps

- **The statue:** `SW.rio.CHRIST` is Corcovado's top: x 7021, z -3984, a level platform at 704 m, 16 m in radius, which fades into the rock at 34 m. It looks to
  97° (about east). The real figure is 30 m tall on a base of 8 m and 28 m wide. Woods are kept 32 m off it (`G.CLEARED`). Before building it: check who holds the rights to its image.
- **Beach and launch:** change `rio-beach.js` and `rio-launch.js`; both take their ground from `rio-ground.js`. What looks unfinished: the foam has
  soft round shapes, the edge of the woods is a hard wall where the sheet of treetops ends, the ramp has no people, and the beach no surfers or kiosks.
- **The city:** `tools/rio/fetch.py building segment` gets its 1.1 million buildings and 112,000 streets. Only about one building in sixteen has a height. The plan: the
  nearest 10,000 as solids, the rest painted. Until then the town is `KIND.city` and `KIND.roofs`, painted by `color()`.
- **The Christ Run:** `xcTasks` in `rio.js` is empty and `only` is `['free']`. Turnpoints can come from `PLACES`.
