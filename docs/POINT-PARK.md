# Point Park and the town of Lookout Mountain

Research of 2027-01-02 and the plan. Nothing of it is in the game yet. Jay: "much more accurate and more detailed and prettier when doing point runs".
Coordinates are the real frame of `lookout.js`: a = metres along the ridge (= game x), c = metres into the mountain (game z = c - 90, give or take 8).

## Sources (tools/point/, downloads go to dl/ in the folder you run them from; about 3 minutes)

| What | Source | Terms |
| --- | --- | --- |
| Ground, 1 m | USGS 3DEP, TN Hamilton County B25 (`dem.py`) | public domain, credit USGS |
| 34 million laser points: roofs, treetops, monument (2015) | USGS 3DEP, TN 27 County blk4 2015, on AWS (`ept.py`). The 2025 points are only on rockyweb.usgs.gov, which the cloud network blocks | public domain, credit USGS |
| Air photos, 30 cm of 2025-08-30 and 60 cm of 2018-11-21 (autumn, the better one for paths and the plaza) | USDA NAIP through Planetary Computer (`naip.py`) | public domain, credit USDA |
| Building outlines, streets, paths, incline, viewpoints | Overture 2026-12-16.0 (`ov.py`) | ODbL, as in LICENSE-DATA.md |
| Sizes of gate, walls, museum, monument | National Register form of the park, https://npgallery.nps.gov/GetAsset/c999de83-4d59-4d60-bffe-1d11aff956e7, and https://www.nps.gov/places/point-park-tour-stop-7-new-york-peace-monument.htm | facts only, no pictures taken |

## Real and in the game (Build 845)

| | Real | Game |
| --- | --- | --- |
| Peace memorial | a 15726, c 1682; 95 ft (29 m), base 50 ft (15 m) across; pink granite and Tennessee marble, round colonnade, two soldiers on top | a plain grey column 217 m away, toward the east slope |
| Entrance gate | a 15635, c 1771; 64 ft wide, two round towers 33 ft high, arch 12 x 10 ft, battlements (the Engineers' castle) | a plain box 515 m away, on the east slope under the trees |
| Park | wall 5 ft high, 408 ft long; round drive 12 ft wide, a quarter mile; lawn with single trees (63% under trees, half of them under 13 m) | closed forest with pale gaps |
| Ochs Museum | a 15895, c 1632; two storeys of local stone, U shape, terrace with parapet, on the last rock | none |
| Umbrella Rock, Roper's Rock | a 15904, c 1620; a 15852, c 1596 | none |
| West cliff | 17 to 24 m walls, two in steps | there, from the lidar (docs/CLIFFS.md) |
| East cliff | 26 to 41 m on average from a 15000 to 15900, up to 59 m, two or three walls | none: a wooded slope |
| Town | 586 buildings in a 13700 to 16300, 410 of them on top; roofs 4 to 9.5 m high; streets in a grid between the two brow roads | the outlines are there, all with one dark roof; the ones within 350 m of a point near the park left out; no streets, no yards |
| Incline railway | top station a 15279, c 2026, down the east slope | none |
| Cravens House | a 16116, c 1739, on the bench below the point, in a field | none |

The ground at the park is right on average (0.2 m) but is up to 29 m off at cliffs, because the grid is 15 m.

## Plan

1. Ground: the east cliff as a second strip of `lookout-cliff.js` (tools/cliff/make.py), and the park's top and tip from the 1 m ground. Ridge lift stays as it is (the east side is the lee side): compare before and after as in docs/CLIFFS.md.
2. Park: the gate, wall, drive, lawn with its trees, memorial, museum and its steps, Umbrella Rock, cannons. The turnpoint POINT PARK and the discovery spot move to the real memorial; the course's length changes by about 0.1 km and its tests are looked at.
3. Town: the real streets and yards, houses with roof shapes, heights from the laser points and roof colours from the air photo, trees where they stand. Incline station and track, water tanks, church and school.
4. Look: woods with clean edges instead of saw teeth, the cliff's foot and the trees on its ledges; Cravens House in its field.

Budget: at most 300 KB more download, shapes made when in view (`api.onView`, `api.onFill`), no slower launch at Lookout (docs/HOSTING-AND-STORAGE.md).
Pictures: `node tests/playtest/point.cjs <folder> [view ...]`.
