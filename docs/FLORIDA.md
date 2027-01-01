# Florida: Paradise Airsports and the Green Swamp

The owner's brief (2026-12-31): flatland flying in Florida that highlights cloudbase; the map made with lidar round Paradise Airsports at
Clermont; the whole Green Swamp on it; not much detail on the ground, since this is a high map; cloudbase generally 7,500 ft; big, strong
thermals in many places; at least one open class task round the Green Swamp and back to the landing field.

World key `paradise`, behind `SW_FEATURES.florida` (docs/DEV-ONLY.md). First version: DEV Build 711.

## The map

- Frame: metres, x east, z south, 0,0 in the middle of the airfield (28.5342 N, 81.8466 W: Wilotree Park, Groveland). 82 km square,
  x -54000..27920, z -36000..45920; the field lies north-east of its middle, the swamp south-west of the field, the lakes of Leesburg at the north edge. Past the edge the land goes on as its mirror image.
- **Moved in DEV Build 841:** 19 km north and 6 km west, for the real tasks. The owner: "build the map out bigger to fit the tasks, remove parts the the map the
  tasks don't go near". A square of the same size fits nine of the ten tasks of the 2022 Nationals, so it costs nothing to download or draw. Gone: Lakeland and Winter Haven.
- Data, in four steps, each with its how-to in its header: `tools/florida/fetch.mjs` (heights), `land.py` (kind of ground, highways), `make-data.mjs`
  (makes `florida-data.js`), `lakes.py` (the lakes). The downloads go into `tmp/fl`, not in git; all of it works from a cloud session. Heights every 80 m,
  every 4 m from the 1 m lidar round the field, the kind of ground every 40 m (the National Land Cover Database's classes, from the USDA's Cropland Data
  Layer 2021), the highways (OpenStreetMap, from Overture Maps).
- **To move the map again:** BOX in `frame.mjs`, AREA in `lakes.py`, X0 and Z0 in `florida-lakes.js`, then the four steps. The frame itself must stay: MID there is fixed.
- `florida-lakes.js`: the lakes. `florida.js`: ground, colours, places, tasks. `florida-air.js`: thermals, streets and clouds. Both headers say how they work.

## The lakes

The owner (2027-01-01): "you should really focus on getting the lakes accurate, even the small ones, thats the primary markers pilots use for
directions." Since Build 838 every lake has its real outline: 8,100 lakes and ponds on the map, from 0.1 ha (a quarter of an acre) within 15 km of the
field and 0.2 ha beyond.

- **Which ones:** the National Hydrography Dataset has 17,100 outlines here, but half of the small ones are basins that are dry grass today. So
  `tools/florida/lakes.py` holds each against the aerial photos of May to October 2025 and keeps what holds water, the wet part of a lake that has
  half dried up, and new ponds that only the photo shows. A dry basin of 1 ha or more is marsh in the land cover. Its header says how to run it.
- **The big lakes at hand:** Big Bear Lake (-1270, -1240) is the pilots' "Mickey Mouse lake", as the owner confirmed: a head, two ears. Minnehaha
  and Minneola at Clermont, Apopka to the north-east.
- **Colour:** dark, as swamp water is; green, turquoise (new pits) or brown where the photo says so.
- **Drawing (`florida-lakes.js`):** a flat sheet for each lake, cut to its outline, so the shore is sharp at every distance. The ground under it lies
  0.4 to 1.6 m lower, and its colours know nothing of water. Past the edge of the map, where the land is its own mirror image, lakes are only painted.
- **Ask it:** `shore(x, z)` (m to the nearest shore, over 0 on the water) and `lakeAt(x, z)` in `florida.js`. Woods, thermals, landing, roads and the chalk
  talk use them. The ponds on the airfield are the field's own.

## The field

The owner (2027-01-01): "The lz should be modeled as close to the real one as possible, once you get away from the lz the ground detail can drop
drastically." Built in DEV Build 837: `florida-field.js` (its header says what it gives and how to move a thing) and `florida-field-data.js`, made by
`tools/florida/field.py` from the aerial photo of 17 May 2025 (30 cm) and the laser survey of 2018 (28 points a square metre). It has the ground for
750 m to each side of 0,0; the near ground (2.5 m) is x -500..440, z -620..460.

| What | Where (x, z in m) | From |
|---|---|---|
| North-south runway | x -86..8, z -222..385; north of the road x -70..42, z -558..-230 | photo |
| East-west runway | x -322..305, z 92..182; its west part, x under -85, is the slot | photo |
| Groveland Airport Road | z -224.5, across the north-south runway 335 m (1,100 ft) below its north end | photo |
| Clubhouse, two floors, ridge 9 m | 62, -158 | laser |
| Flag hangar, grey hangar, tent hangar | 66, -193; 98, -194; 273, -191 | laser |
| South hangars | -36, 412 and -35, 428 | photo; their height is a guess |
| Trailers, campers, cars, two planes, pool, volleyball, tie-downs | tables in `florida-field.js` | photo |
| Trees: 1,100 single ones, woods as a sheet at their real height | `florida-field-data.js` | laser, without what was gone by 2025 |
| The two ponds, 2.8 and 2.2 ha | 305, -30 and -265, -480 | photo |
| Target RUNWAYS, target CLUBHOUSE, windsock | -19, 129; 62, 8; 50, 55 | where the runways cross; where the 2022 landings ended; a guess |

Made up: the gliders, bags and people on the grass in front of the clubhouse (the owner: "Advanced pilots try to land near the clubhouse as that's the
breakdown area") and the gliders at the tie-downs. Not there: the power line along Highway 33, so that nobody is caught by a wire they can't see.
The runways are greener than in the photo, so that they read from the air.

### Tows, wind and landing

Build 839. `TOWS` in `florida-field.js`, `rollDay` in `florida.js`.

- The owner: "tug and carts can take off to the north south or east. West is tricky so they dont do it. going south they start at the road going through the
  field, north they start at the far end of the field near those hangers, east they start in the slot". The cart stands 30 m in from the runway's end: south at
  -38, -192, north at -6, 352, east at -187, 123 (the east one as the 2022 tracks have it; the owner has not confirmed the spot).
- "West wind days just shouldn't exist": each flight's wind comes from the south, the north or the east, all three as likely (a guess). A south or north wind
  swings off to the east only. A north or east wind turns 12 degrees to the right up to cloud base; a south wind does not, as that would be toward the west.
  Gusts still swing it a few degrees either way. In calm air the tug goes the day's way too. `SW.florida.setDay('north')` holds it to one way.
- Landing: "standard downwind base finals into any of the main runways work. Advanced pilots try to land near the clubhouse as that's the breakdown area". Two
  targets: a big one where the runways cross, with an open final from the north, the south and the west, and a small one on the grass south of the
  tie-downs. The nearer one counts for the spot landing (`lzAt`). Among the other pilots those with a form over 0.7 land by the clubhouse (`lzBest`).
  The tasks' goal is at 60, -20, 400 m round.

### The rework, step by step

1. **Built, DEV Build 838.** The real lakes: "The lakes".
2. **Built, DEV Build 837.** The field.
3. **Built, DEV Build 839.** The tows and the landing, "Tows, wind and landing". The owner: the tug goes north, south or east; "West wind days just shouldn't exist"; a standard downwind, base and final to
   any of the main runways, and the good ones land by the clubhouse.
4. **Built, DEV Build 839.** The house thermal over Mickey Mouse lake (Big Bear Lake, middle at -1270, -1240).
5. **Built, DEV Build 841.** The map moved to where the real tasks go, and seven of them: "The map", "The tasks".

## The air

Every plot of 1.7 x 3.4 km has a thermal of its own, on for three quarters of its cycle: the air in its core rises at 3.4 to 8.1 m/s over dry ground, up to
7,500 ft. The owner (2026-12-31): "thermals should get up to 1500". So the best few climb at 1,500 ft a minute, one in ten at 1,000 or more,
the middle one at 500 (`node tests/florida-climb.cjs`: a Sport 3, its own sink taken off). Lakes have none, swamp few and weaker ones (`HEAT`). In wind the plots line up into streets, with gentle lift along them and sink
between. One house thermal stands over Mickey Mouse lake, 1.8 km north-west of the field (`HOUSE` in `florida.js`; the owner named the place): 5 m/s, on for 23 minutes of every 25. The two made-up ones beside the field are gone. To change the day: the numbers at the top of `florida-air.js`.

## The start

By aerotow only (`towOnly`, `towField`: `TOWS` in `florida-field.js`): the tug goes south, north or east into the day's wind ("Tows, wind and landing"), to 2,500 ft (docs/AEROTOW.md).

## The tasks

`TASKS` and `TURNS` in `florida.js`, plain data (also `SW.florida`), after turnpoints that real competitions here have used. Flown by the
simple pilot of `tests/florida-tasks.cjs` in a light wind; it climbs to the top of every thermal, so a player can be faster:

| Task | Class | km | Test pilot |
|---|---|---|---|
| Down 33 and back | sport | 29 | 71 min Sport 3, 88 min Falcon |
| Clermont and 474 | sport | 46 | 101 min both |
| Clermont and Seminole | sport | 40 | 90 min Sport 3 |
| Tarrytown and back | sport | 41 | 109 min Sport 3 |
| Eva and back | sport | 47 | 125 min Sport 3 |
| Round the Green Swamp | open | 117 | 208 min Litespeed RX |
| The east side | open | 94 | 183 min Litespeed RX |
| Polk City and back | open | 78 | 160 min Litespeed RX |
| Lakes and swamp | open | 104 | 182 min Litespeed RX |
| Across the swamp | open | 92 | 161 min Litespeed RX |
| To Lake Panasoffkee (N) | sport | 41 | 65 min Sport 3, 101 min Falcon |
| To Wallaby Ranch (N) | sport | 52 | 134 min Sport 3, 139 min Falcon |
| West to Chinsegut (N) | sport | 62 | 125 min Sport 3, 141 min Falcon |
| Cheryl and the Turnpike (N) | open | 68 | 94 min Litespeed RX |
| Kokee and Baron (N) | open | 92 | 128 min Litespeed RX |
| Northwest to Inverness (N) | open | 105 | 135 min Litespeed RX |
| The big one (N) | open | 156 | 255 min Litespeed RX |

(N), since Build 841: as flown at the Paradise Airsports Nationals of April 2022, with the real turnpoints and the real sizes of their cylinders. The winners took 80 min
to Lake Panasoffkee, 116 to Wallaby Ranch, 102 to Chinsegut, 170 on Kokee and Baron and 269 on the big one; nobody finished the other two. A cylinder of 5 to 12 km, which pilots
only touch, is one of 1.5 km where the shortest way touches it. Lengths here go from middle to middle, so they are 2 to 9 km longer than the official ones. Four
of them end away from the field (`ENDS_AWAY`), on open ground; Wallaby Ranch's field was woods in the land cover and comes from the photo (FIELDS in
`make-data.mjs`). Left out: the open one of 185 km, which needs twice the map, and the sport class's 101 km round the swamp: nobody finished it then, and the test
pilot needs over 4 hours. The ten older tasks kept their keys and courses, so bests and saved competitions go on; the Tour's Florida comp flies only those ten.

Since Build 735 the other pilots of `src/modes/rivals.js` fly these tasks too, in a comp of the Tour (docs/TOUR.md); outside career mode you fly alone. They appear at the end of their tow, 762 m over the field and
40 seconds apart (`towStep`), and the race starts 8 minutes after your tow begins (`TOW_START_T` in `src/modes/xc.js`). `seeFar` and `lookEarly` in
`florida.js` let them see lift from farther off and look for it sooner than at a ridge; without them most landed out.

These are times from the first air (Build 711); in the stronger air of Build 718 they are much the same. The Falcon made Clermont and 474 on
three days of four and landed out on the other.
On the Sport 3 the same pilot does not finish the open class tasks within 4 hours.

## Tests

- `node tests/florida.cjs`: builds, places, the field, thermals, the wind's ways, the house thermal, an open final on each day, a tow each way; computer and phone builds.
- `node tests/florida-tasks.cjs`: the tasks (some minutes).
- `node tests/playtest/florida.cjs <folder>`: pictures.

## Ideas for later

Sea breeze front, afternoon storms, whole days, a tug for the other pilots.
