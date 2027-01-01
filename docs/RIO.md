# Rio de Janeiro: Pedra Bonita to the beach of São Conrado

The owner (2027-01-01): "Yes do Rio after playtest fixes. Heavy focus on the beach, the launch, and the christ statue. It should look beautiful."

World key `rio`, behind `SW_FEATURES.rio` (docs/DEV-ONLY.md), free flight only. It is built in four steps:

1. **Done, first on DEV in Build 791:** the mountains, the ramp, the beach and the sea, at their real places and sizes.
2. **Done, first on DEV in Build 792:** the look of the beach, the launch and the statue of Christ.
3. The city.
4. The Christ Run as a task: Pedra Bonita, Rocinha, Leblon, Corcovado and back to the beach, about 30 km.

## The map

- **Frame:** metres, x east, z south, 0,0 at the lip of the ramp (22.98794 S, 43.27904 W, OpenStreetMap). Heights are over the sea.
- **Files** (`src/world/worlds/`): `rio.js` the site (places, day, thermals, what is built), `rio-ground.js` heights, kinds of ground, colours and woods,
  `rio-launch.js` the ramp and the ground round it, `rio-beach.js` what stands on the beach, `rio-sea.js` the water, `rio-christ.js` the statue,
  `rio-props.js` people and small things, `rio-data.js` the data. Air,
  thermals and place names come from `jungfrau-air.js`, `jungfrau-thermals.js` and `jungfrau-labels.js`, which work on any ground.
- **Data:** `tools/rio/fetch.py` downloads (into `tmp/rio`, not in git), `tools/rio/make-data.py` makes `rio-data.js`. Its header has the commands.
  Terms and credits: `open-data/LICENSE-DATA.md`.

| Grid | Step | Covers |
|---|---|---|
| `ramp` | 10 m | 6.5 x 3.4 km: Pedra Bonita, Pedra da Gávea, São Conrado, Rocinha, Dois Irmãos; heights only |
| `top` | 10 m | 1.7 x 1.8 km: Corcovado; heights only |
| `fine` | 20 m | All of the Christ Run: Barra to Niterói, Maracanã to the islands off Ipanema |
| `base` | 40 m | 41 x 41 km |
| `wide` | 160 m | 82 x 82 km, the hills to the north |

The other three have heights and the distance to the shore; `fine` and `base` also the kind of ground, `fine` the distance to a beach and how light the satellite
sees each point.

**What is real:** the shore, beaches, lagoon and woods (Overture, OpenStreetMap, ESA WorldCover), the light and dark of the ground (Sentinel-2), and since
Build 794 the heights of the whole city: its own laser survey of 2019, bare ground without trees and houses, 5 m (Instituto Pereira Passos, CC BY 4.0,
"Modelo Digital de Terreno Lidar 2019"). The tops in `PLACES` are that survey's. Outside the city, in Niterói and west of `fine`, the heights are a radar
model of 30 m from which `bare()` takes the trees and houses; the two are joined over 300 m.

**How the survey is read** (`fetch.py lidar`, 242 calls, 11 minutes): the city's map server (pgeo3.rio.rj.gov.br) offers no download. Its image service wants a login,
which we leave alone, and the map service ignores colours of our own in `/export`. But its open `/identify` takes an `esriGeometryMultipoint`: 4,000 points a call
in 3 s. It answers in order and **stops at the first point without a height** (the sea), so ask only for land and go on behind that point. One call at a time.
To get another place closer: a line in `LIDAR` (fetch.py), its name in the last loop of make-data.py and in `CLOSE` (rio-ground.js). 30,000 points are about 60 KB.

## The launch

The ramp points to 148° (the grass slope beside it on OpenStreetMap) and looks over the beach. In the survey its place is a knoll of 525 m, so the
deck lies at 525.8 m and the lip at 522 (`LIP`); Cross Country Magazine's guide says 507 m, which the game used before Build 794. Not found, so guessed: its size
(11 x 6.4 m), how steep it is (19°), and the deck behind it (19 x 17 m). `RAMP`, `DECK` and `GRASS` at the top of `rio-launch.js` hold all of it. `at(u, v)` gives a
place by metres along the run and to its right. Two things there are shaped by hand: the ground under the deck is levelled, and the knoll in front of the ramp, which
in the survey stays level for 40 m, is cut free by up to 12 m. If the real ramp turns out to point further east, where the ground falls at once, that cut can go.

On it (`life()`): two gliders set up on the deck with their pilots, people who watch from the grass beside it, two gliders in their bags, and granite
boulders beside the slope. None of them is solid. The woods end in a belt of single trees: `open()` lets the sheet of treetops rise over 30 m instead of 12
(a narrow edge stood there as a green wall), and `edgeTrees` in `rio.js` plants the belt and most of its 1,100 trees (650 on a phone) round the launch.

## The beach

The landing spot is `SW.rio.LZ`: 706, 1487 on the sand in front of the free flight club (`CLUB`), 1.6 km from the ramp. The final is flown to the
east along the beach. In the survey the town stands 3 to 4 m over the sand at once, so the promenade has a sea wall (`WALL`); the
ground climbs behind it within 8 m (`shaped()` in `rio-ground.js`). Sand is landable everywhere, and so are open fields; the sea is not: who comes down there crashes. The promenade and the avenue follow the real edge of the sand; every size is a guess.

On the sand (`make()` in `rio-beach.js`, counts in `COUNT`, a phone gets about a third): sunshades in loose groups with chairs, towels and people, walkers by
the water, surfers, volleyball nets, a kiosk every 210 m, and by the club three gliders, two bags and pilots who watch the field. Only the kiosks and
the club are solid. Nothing on the sand stands within 120 m of the landing spot; the club's gliders are 75 m from it, off the final. The promenade wears
Rio's black and white waves of stone (whether São Conrado's own walk has them was not checked). The sand is paler and warmer in drifts, damp in a belt
behind the water and dark where the waves run up (`color()` in `rio-ground.js`).

A fault of Build 791, fixed in 792: the avenue and the promenade hung 4 to 6 m in the air. Their material lifts them a little with the distance to the
camera, and three.js does not tell a Lambert material where the camera is (`cameraPosition` stays 0,0,0). They now get it as `uEye`.

## The statue

`rio-christ.js`. `SW.rio.CHRIST` is Corcovado's top: x 7036, z -3989, a level platform at 702 m (the survey has 701), 16 m in radius, which fades into the rock at 34 m; it looks
to 97° (about east). The figure is 30 m tall on a base of 8 m and 28 m wide, as the real one; every other measure is a guess. It stands 5 m behind the
platform's middle, on a paved round terrace (15.4 m) with a parapet, on a wall that goes 14 m down into the rock. 22 visitors (10 on a phone) give its
size. `figure()` shapes it from tables of numbers (`BODY`, `ARM`): a robe in 14 folds, sleeves that hang lowest by the wrists, open hands, a bowed head.
About 12,000 triangles, one draw. Body, arms and terrace are solid (`addBox`, kinds `statue` and `terrace`): a glider that touches them crashes.

**Rights, not settled (2027-01-01, a quick look, not legal advice):** the Archdiocese of Rio claims rights in the statue's image and objected to a film
that showed it destroyed; a Rio court allowed an advert that showed it as part of the city. So the rules are: shaped here from numbers, no model or photo
of anyone else; shown with respect, as part of the landscape; nothing in the game breaks or moves it; not in a logo, an icon or a promo picture. **The
owner decides about the rights before the map goes live.**

## People and things

`rio-props.js` holds the small shapes: `person(S, pose, look)` in 13 poses (`POSES`: stand, walk, sit, lie, photo, wide...), `glider`, `bag`, `shade`, `chair`,
`towel`, `kiosk`, `net`, `board`, `rock`. Each is a few triangles with a colour each (a person about 130), gathered in a `pile()` that becomes one mesh,
so that all of a place's people and things cost one draw. To add a thing: a function there that calls `S.tube`, `S.ball`, `S.box`, `S.tri`. Nobody moves yet.
To look at a shape without the game: a page that loads three.js, `util.js`, `rio-props.js` and `rio-christ.js` is enough; they need nothing else.

## On Max

Max paints the country as American farmland, and bare ground with weeds and dead leaves. `world.trueColours` in `rio.js` turns that off, so that sand, granite
and roofs keep the colours of `color()` (`render/ultra/country-photo.js` from afar, `render/ultra/ground.js` close by).

Max sorts a world's meshes by their material (`render/ultra/ground.js`, `kindOf`). Two traps: a two-sided mesh with colours in its points counts as ground or
cliff and gets rock and bushes, unless it carries `userData.ownColours` (every `pile()` of `rio-props.js` does, and the statue); and an instanced mesh
coloured piece by piece comes out white, which is why the ramp's boards are a pile since Build 793. Not fixed: Max gives the promenade its own paving, so
the black and white waves show on the other levels and on phones only.

## The sea

One flat sheet with the waves, the mirror of the sky and the surf worked out for each pixel (`rio-sea.js`). The surf goes by the distance to the real
shore: bands of swell from 300 m out, then rows 25 m apart that break inside 90 m, each a white front with lace behind it that thins into a net of
lines. Not every row breaks along all its length. The lagoon and the small lakes are painted ground so far, without reflections.

## The air

A summer morning, south-east wind of 7 mph on the beach and 11 at the ramp, cloud base 1,250 m (the Christ Run needs 800; the best days have 1,500, Cross
Country Magazine). In a medium wind the east side of Pedra da Gávea and Pedra Bonita lifts by about 1.2 m/s, in a strong one by 1.6, so a Falcon
can soar there. The thermals: `THERMALS` in `rio.js`; one stands on the launch line, others along the way to Corcovado. Nobody has flown the whole Christ Run
yet, not even the test pilot.

## Checks

- `node tests/rio.cjs`: heights, the statue's size and the way it looks, sea, beach, ramp, air, and flights from the ramp to a landing on the beach by `tests/playtest/pilot-rio.js`. In all four winds
  and on three gliders (Falcon, Sport 3, Litespeed RX) it lands on the sand.
- `node tests/playtest/rio.cjs <folder> [view ...] [--level max] [--phone]`: pictures from fixed places (`VIEWS`: deck, ramp, landing, surf, camp,
  walk, club, statue, face, behind...), and of a flight.

## For the next steps

- **Still plain after step 2:** the statue's face (an oval with a nose), the club house (a white box), the palms (few fronds), nobody moves, the
  lagoon has no reflections, and the engine's sheet of treetops is lumpy from close by. Corcovado has no railway, road or café under the terrace.
- **The city:** `tools/rio/fetch.py building segment` gets its 1.1 million buildings and 112,000 streets. Only about one building in sixteen has a height. The plan: the
  nearest 10,000 as solids, the rest painted. Until then the town is `KIND.city` and `KIND.roofs`, painted by `color()`.
- **The Christ Run:** `xcTasks` in `rio.js` is empty and `only` is `['free']`. Turnpoints can come from `PLACES`.
