# Florida: Paradise Airsports and the Green Swamp

The owner's brief (2026-12-31): flatland flying in Florida that highlights cloudbase; the map made with lidar round Paradise Airsports at
Clermont; the whole Green Swamp on it; not much detail on the ground, since this is a high map; cloudbase generally 7,500 ft; big, strong
thermals in many places; at least one open class task round the Green Swamp and back to the landing field.

World key `paradise`, behind `SW_FEATURES.florida` (docs/DEV-ONLY.md). First version: DEV Build 711.

## The map

- Frame: metres, x east, z south, 0,0 in the middle of the airfield (28.5342 N, 81.8466 W: Wilotree Park, Groveland). 82 km square; the
  field lies in the north, the swamp south-west of it. Past the edge the land goes on as its mirror image.
- Data: `tools/florida/fetch.mjs` downloads (into `tmp/fl`, not in git), `tools/florida/make-data.mjs` makes `florida-data.js`, then
  `node tools/pack-map-data.cjs src/world/worlds/florida-data.js`. Heights every 80 m, every 4 m from the 1 m lidar round the field, the
  kind of ground every 40 m (NLCD 2021), the highways (OpenStreetMap).
- `florida.js`: ground, colours, places, tasks. `florida-air.js`: thermals, streets and clouds. Both headers say how they work.

## The air

Every plot of 1.7 x 3.4 km has a thermal of its own, on for three quarters of its cycle: the air in its core rises at 3.4 to 8.1 m/s over dry ground, up to
7,500 ft. The owner (2026-12-31): "thermals should get up to 1500". So the best few climb at 1,500 ft a minute, one in ten at 1,000 or more,
the middle one at 500 (`node tests/florida-climb.cjs`: a Sport 3, its own sink taken off). Lakes have none, swamp few and weaker ones (`HEAT`). In wind the plots line up into streets, with gentle lift along them and sink
between. Two house thermals stand by the field. To change the day: the numbers at the top of `florida-air.js`.

## The start

By aerotow only (`towOnly`, `towField`): the tug takes the runway end that points best into the wind, to 2,500 ft (docs/AEROTOW.md).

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

Since Build 735 the other pilots of `src/modes/rivals.js` fly these tasks too, in a comp of the Tour (docs/TOUR.md); outside career mode you fly alone. They appear at the end of their tow, 762 m over the field and
40 seconds apart (`towStep`), and the race starts 8 minutes after your tow begins (`TOW_START_T` in `src/modes/xc.js`). `seeFar` and `lookEarly` in
`florida.js` let them see lift from farther off and look for it sooner than at a ridge; without them most landed out.

These are times from the first air (Build 711); in the stronger air of Build 718 they are much the same. The Falcon made Clermont and 474 on
three days of four and landed out on the other.
On the Sport 3 the same pilot does not finish the open class tasks within 4 hours.

## Tests

- `node tests/florida.cjs`: builds, places, thermals, tows; computer and phone builds.
- `node tests/florida-tasks.cjs`: the tasks (some minutes).
- `node tests/playtest/florida.cjs <folder>`: pictures.

## Ideas for later

Sea breeze front, afternoon storms, whole days, a tug for the other pilots.
