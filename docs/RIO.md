# Rio de Janeiro: Pedra Bonita to the beach of São Conrado

The owner (2027-01-01): "Yes do Rio after playtest fixes. Heavy focus on the beach, the launch, and the christ statue. It should look beautiful."

World key `rio`, behind `SW_FEATURES.rio` (docs/DEV-ONLY.md), with free flight and one task. It was built in four steps:

1. **Done, first on DEV in Build 791:** the mountains, the ramp, the beach and the sea, at their real places and sizes.
2. **Done, first on DEV in Build 792:** the look of the beach, the launch and the statue of Christ.
3. **Done, first on DEV in Build 795:** the city: 30,000 real buildings, streets, gardens.
4. **Done, first on DEV in Build 796:** the Christ Run as a task.

## The map

- **Frame:** metres, x east, z south, 0,0 at the lip of the ramp (22.98794 S, 43.27904 W, OpenStreetMap). Heights are over the sea.
- **Files** (`src/world/worlds/`): `rio.js` the site (places, day, thermals, what is built), `rio-ground.js` heights, kinds of ground, colours and woods,
  `rio-launch.js` the ramp and the ground round it, `rio-beach.js` what stands on the beach, `rio-sea.js` the water, `rio-mist.js` the sea of cloud, `rio-christ.js` the statue,
  `rio-props.js` people and small things, `rio-city.js` buildings, streets and trees, `rio-data.js` and `rio-city-data.js` the data. Air,
  thermals and place names come from `jungfrau-air.js`, `jungfrau-thermals.js` and `jungfrau-labels.js`, which work on any ground.
- **Data:** `tools/rio/fetch.py` downloads (into `tmp/rio`, not in git), `tools/rio/make-data.py` makes `rio-data.js`. Its header has the commands.
  Terms and credits: `open-data/LICENSE-DATA.md`.

| Grid   | Step  | Covers                                                                                      |
| ------ | ----- | ------------------------------------------------------------------------------------------- |
| `ramp` | 10 m  | 6.5 x 3.4 km: Pedra Bonita, Pedra da Gávea, São Conrado, Rocinha, Dois Irmãos; heights only |
| `top`  | 10 m  | 1.7 x 1.8 km: Corcovado; heights only                                                       |
| `fine` | 20 m  | All of the Christ Run: Barra to Niterói, Maracanã to the islands off Ipanema                |
| `base` | 40 m  | 41 x 41 km                                                                                  |
| `wide` | 160 m | 82 x 82 km, the hills to the north                                                          |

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
About 17,000 triangles, one draw. Body, arms and terrace are solid (`addBox`, kinds `statue` and `terrace`): a glider that touches them crashes.

Build 810 reshaped it after the owner's photos of the real one: the shoulders and arms 1 m higher so that the head sits on them; a mantle over the
shoulders whose edge slants round the body and which hangs in bowl folds across the breast, with a heart on it; flat hands with fingers, palms down and
forward; a head bowed 0.2 rad with parted hair that falls to the shoulders, a brow, eye sockets, a nose, a mouth and a short beard; a base that is square
with cut corners. The face is lighter than the hair on purpose (`k = 1.12`): it looks down, away from the sky's light, and came out as a dark mask.
Fold shading is kept weak: in the game's light strong shades came out as stripes.

**Rights: the owner decided on 2027-01-01, "dont worry about rights".** The statue may be shown in pictures and videos of the game. What was found
before that (a quick look, not legal advice): the Archdiocese of Rio claims rights in the statue's image and objected to a film that showed it destroyed;
a Rio court allowed an advert that showed it as part of the city. It is still shaped here from numbers, and nothing in the game breaks or moves it.

## Skies

Build 810. Rio has a SKY pick in the menu (free flight and freestyle only; not in career, the Christ Run or a Full day): `SKIES` in `rio.js`, drawn by
`drawSkies` in `ui/menus.js` for any world with a `skies` list, saved as `sky.rio`, read with `SW.skyOf('rio')`.

| Sky | What it is |
|---|---|
| Morning | The map's own light, as before. |
| Sunset | The light of 7:24 to 7:39 PM in `render/day-light.js`: the sun 3 to 6° up in the west (bearing about 277°), so behind the statue as you come to it from the sea, and low over Pedra da Gávea from the beach. |
| Sea of cloud | The light of 7:30 to 7:51 AM (the sun as low in the east, on the statue's face) and a layer of cloud with its top at 400 m (`MIST_TOP`): the city, the beach and the sea are under it, and Pedra Bonita with the ramp (507 m), Pedra da Gávea, Dois Irmãos and Corcovado stand out as islands. You launch over it and land under it. |

How: `W.morning` is a getter that gives the picked sky's hours, so `day-light.js` turns the sun and colours light, haze and sky as it does for the
training hills' mornings; the hours are the engine's own clock (Lookout's latitude), not Rio's. The sea takes the hour's light too (`uHour` in
`rio-sea.js`). The cloud is `rio-mist.js`: three flat sheets 35 m apart (two on a phone) with holes where a tiling picture of heaps is thin, lit from the sun's side.
Its shader writes logarithmic depth itself (the `logdepthbuf` lines), or the land would not cover it on computers.

**Less flat (Build 846, SOS-277).** The owner passed the skies for release but found them "flat". Two things changed, under Sunset and Sea of cloud only:
banks of heaped cloud stand along the horizon 30 km off, dark-footed, their tops lit from the sun (`BANK` in `rio-mist.js`; two rows, up to about 5 km and 3 km high); and the
sea of cloud is no longer level: within 7 km its heads swell up to about 100 m with lit sunny sides and blue far sides (`BILLOW`; a grid of 90 m squares, 130 on a phone).

**Only looks.** Wind, lift and thermals are the same under every sky, and flying through the cloud does not turn the screen white: you pass three thin
sheets. Ideas not built: cloud that pours over the ridge, a white-out inside cloud, rain showers over the sea with a rainbow, towering clouds inland in
the afternoon, a full moon night with the statue floodlit and the city's lights, the fog of a cold front.

## The city

`rio-city.js` draws it, `tools/rio/make-city.py` picks it out of the map data (its header has the commands; `fetch.py building segment water ground lidar` first).

**Buildings.** Of 1.1 million footprints the 30,000 that matter most from the way beach, ramp, Rocinha, Leblon, Ipanema, lagoon, Corcovado (`WAY`): size counts, and
nearness. The first 10,000 in the file are the phone's. Each is a box of the footprint's own area and turn, several boxes where it is an L or a U, and a block
that is drawn as one footprint is cut into houses 24 m wide. Four kinds: flat roof, tiled roof, brick house of a favela (small ones that stand close), round tower. All
are solid, kind `building`. None stands at the ramp, on the statue's platform, by the club, on the avenue of São Conrado, on sand or in the water
(`free()` in `rio.js`).

**Heights are the weak spot.** About one building in sixteen has a height or a number of floors in the map (Leblon and Ipanema mostly; the towers of São Conrado have 27 floors).
For the others: the radar's surface less the laser's ground (`standing()`), turned into a height by the 9,500 large buildings that have both. The fit is loose (r = 0.42), so a
district looks right as a whole, a single building need not. Small houses get one to four floors by chance. By hand: the Hotel Nacional, 108 m (from memory: 33 floors).
The city hall has a layer with every building's height (`CadLog/Edificacoes_2019` on the map server of the survey). Its page states **no licence**, unlike the survey's, so it is not used.
If the city says it is open too, put it in `make-city.py`: that would settle all heights.

**Looks.** Windows, balconies, roofs and blue water tanks are worked out in the shader (`LOOK`) and fade into an even tone with the distance. The
sun's own shadows reach 130 m round the glider, so a building on level ground has a flat dark shape beside it as its shadow. Colours are free guesses.

**Streets and trees.** 6,600 points of streets, motorway to residential, wider ones farther out, none of the tunnels. Trees stand along them and in gardens, palms where a street runs by a beach. They are
made a square (1,600 m) at a time when the camera comes near. The ground between houses is paved or garden (`houses()` and `color()` in `rio-ground.js`), and the sheet of
treetops opens round every house.

**What it costs.** Download: 160 KB (the map's other data: 1.6 MB). Building it: 0.07 s of 0.5 for the phone's world in Node on a server. Drawn, the whole frame with shadows, pictures of 840 x 390:

| View                         | Phone, without city       | Phone         | High, without city | High          |
| ---------------------------- | ------------------------- | ------------- | ------------------ | ------------- |
| On the ramp                  | 747k triangles, 163 draws | 995k, 298     | 1,540k, 416        | 2,341k, 676   |
| Over São Conrado             | 518k, 129                 | 766k, 262     | 1,182k, 365        | 2,021k, 625   |
| Rocinha                      | 516k, 137                 | 763k, 269     | 1,221k, 389        | 2,060k, 649   |
| Ipanema                      | 407k, 110                 | 652k, 240     | 1,024k, 349        | 1,858k, 605   |
| _Lookout's ramp, to compare_ |                           | _1,495k, 289_ |                    | _1,559k, 375_ |

So a phone draws less than at Lookout, a computer on High about half as much again. Frame rates were not measured: that needs a real device. To save:
`TINY`, `SEEN`, `GARDEN` in `rio-city.js`.

## People and things

`rio-props.js` holds the small shapes: `person(S, pose, look)` in 13 poses (`POSES`: stand, walk, sit, lie, photo, wide...), `glider`, `bag`, `shade`, `chair`,
`towel`, `kiosk`, `net`, `board`, `rock`. Each is a few triangles with a colour each (a person about 130), gathered in a `pile()` that becomes one mesh,
so that all of a place's people and things cost one draw. To add a thing: a function there that calls `S.tube`, `S.ball`, `S.box`, `S.tri`. Nobody moves yet.
To look at a shape without the game: a page that loads three.js, `util.js`, `rio-props.js` and `rio-christ.js` is enough; they need nothing else.

## On Max

Max paints the country as American farmland, and bare ground with weeds and dead leaves. `world.trueColours` in `rio.js` turns that off, so that sand, granite
and roofs keep the colours of `color()` (`render/ultra/country-photo.js` from afar, `render/ultra/ground.js` close by).
Within 32 m such bare ground gets its grain from `ground.js` (`NEAR`), not from Max's own close pictures; up to Build 863 it got none and was a flat blur.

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
can soar there. The thermals: `THERMALS` in `rio.js`; one stands on the launch line, others at every stage of the Christ Run.

For the Christ Run (Build 796) they got `strong: 1.35`. The thermals' module was made for the Alps, where one from ground under 1,000 m is a weak one: all of Rio's were.
The climb from the ramp to 1,050 m now takes 4 to 5 minutes, not 9 to 10. None starts within 400 m of the statue, so that nobody has to circle round it.

## The Christ Run

`TASKS` in `rio.js`, menu key `xc`, flown without other pilots. Ramp, Rocinha (cylinder of 400 m), Leblon (500 m), the statue (400 m), goal over the landing spot: 18 km
from point to point. Cross Country Magazine's guide calls it "a technical 30km out-and-return": we took its places and did not stretch the course to its number. A
good time is 50 minutes (`ref`); at 10x most of that is short. The guide wants an east wind; the map keeps its south-east wind.

**How it goes:** climb in front of the ramp; Rocinha; climb again at Dois Irmãos; Leblon with 500 m or more in hand, because the next lift is 1 to 3 km further on, over the racecourse and
the hills of Gávea; climb there; the statue; one more climb on the way home. Who falls short can land on the beaches of Leblon and Ipanema or an open field.

**Can it be flown?** `node tests/rio-task.cjs` flies it with a simple pilot down to a landing on the sand, each flight under its own sky. It knows when a thermal works, and uses no slope lift.
Flights that got home, and their mean time from the start of the race, by wind level:

| Glider       | 0 none         | 1 weak         | 2 medium       | 3 high          | 4 very strong |
| ------------ | -------------- | -------------- | -------------- | --------------- | ------------- |
| Sport 3      | 4 of 4, 51 min | 4 of 4, 70 min | 4 of 4, 60 min | 2 of 4, 90 min  | 0 of 3        |
| Falcon       | 2 of 4, 66 min | 8 of 8, 75 min | 2 of 4, 69 min | 1 of 3, 184 min | not flown     |
| Litespeed RX | not flown      | 4 of 4, 36 min | not flown      | not flown       | not flown     |

The weak spot is the flat ground behind Leblon: most of those who do not get home leave it too low for the hills. One Falcon in no wind made goal at 50 m and then crashed
by the water, a fault of the landing pilot, which needs more height than that. None that got home came nearer to the statue than 300 m. In a high wind a Falcon hardly moves against it. Nobody has flown it by hand yet.

## In career mode

Since Build 802, behind the map's own switch `SW_FEATURES.rio`. The owner (2027-01-01): "Add Rio to career mode. You get offered to buy a ticket there after 5 flights on a sport 3 or gecko."
It works like the trip to the Alps (docs/ALPS-TRIP.md), smaller and earlier. The rules are in `src/modes/career-rio.js`, the pages in `src/ui/career-rio-ui.js`, the set-up
area, van and places in `src/world/worlds/rio-career.js`, the flight in in `src/scenes/alps-arrival.js` (`WAYS`). `career.js` asks the trip you are on through `away(s)`:
both files answer the same questions, so a third trip needs a third such file.

1. **The invitation:** five career flights on a Sport 3 or a Gecko, both together, of any kind (`s.rio.big`). A Litespeed or a T3 does not count. Careers from before did not count by glider:
   `before()` takes all flights not flown on a Falcon, a Malibu or the Alpha, which includes a Litespeed's. That is about flight 30, before the Alps (10 flights on, and Henson's).
2. **The ticket:** there and back, every trip, with your own glider, pod, helmet and parachute. You sleep on the plane and fly the next morning.
3. **The stay:** as long as you like, one launch. Day pay and work by the hour go on; no tow, boxes, office, big jobs, events or other pilots.
4. **Nine tasks and the Christ Run,** which "Rocinha and back" opens, on any glider. All sand within 420 m of the landing spot is "your beach".

Numbers Claude picked (the owner may change any): ticket $200 (the Alps $300: this one is smaller and comes first, about five days' pay). Tasks pay $20 to $70 and 15 to 45 recognition, the
Christ Run $100 and 90, all once: $430 and 300 in all. 15 places to find.

**When somebody speaks** (`CARDS`, `RIO_CARDS` in `career.js`; words in `ui/talk-words.js`, `ui/chalk-talk.js`):

| When                                                                                                     | Who                                    | Card       | Pages |
| -------------------------------------------------------------------------------------------------------- | -------------------------------------- | ---------- | ----- |
| At home, from the fifth flight on a Sport 3 or Gecko: at the van's map, after `sport3`, before `weekend` | Dusty, with Bia's postcard             | `rio`      | 3     |
| First morning in Rio, in the van, on the way out                                                               | Bia, chalk talk                        | `talk_rio` | 4     |
| First flight there                                                                                       | one line for each of 3 points, no card | `GUIDE`    |       |
| After "Rocinha and back"                                                                                 | Bia: the Christ Run is open            | `rioRun`   | 2     |
| After the Christ Run                                                                                     | Bia: well done                         | `rioDone`  | 1     |

## Checks

- `node tests/career-rio.cjs`: the trip in career mode, from the invitation (also in an older save) to the flight home.

- `node tests/rio.cjs`: heights, the statue's size and the way it looks, sea, beach, ramp, air, and flights from the ramp to a landing on the beach by `tests/playtest/pilot-rio.js`. In all four winds
  and on three gliders (Falcon, Sport 3, Litespeed RX) it lands on the sand.
- `node tests/rio-task.cjs [glider] [--wind 2] [--skies 4] [--from 40] [--trace]`: the Christ Run (above). GitHub flies two skies each on the Sport 3 and the Falcon.
- `node tests/playtest/rio.cjs <folder> [view ...] [--level max] [--phone]`: pictures (until Build 795 `--phone` showed Ultra on a computer by mistake) from fixed places (`VIEWS`: deck, ramp, landing, surf, camp,
  walk, club, statue, face, behind...), and of a flight.

## Still rough

- **Still plain after step 2:** the statue's face (simple from close), the club house (a white box), the palms (few fronds), nobody moves, the
  lagoon has no reflections, and the engine's sheet of treetops is lumpy from close by. Corcovado has no railway, road or café under the terrace.
- **The city, still plain:** no cars, no bridges or elevated roads, no lights, nobody on Ipanema's or Copacabana's sand, no stadium at Maracanã. Far towns (Barra, the north, Niterói) are mostly painted ground.
- **The Christ Run:** the course has no stage for beginners (Rocinha and back would be one), no other pilots, and its cylinder stands round the statue as a pale yellow wall until you have turned.
