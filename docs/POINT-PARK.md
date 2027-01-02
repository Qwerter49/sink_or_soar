# Point Park and the town of Lookout Mountain

Built in DEV Build 850 from the research of 2027-01-02. Jay: "much more accurate and more detailed and prettier when doing point runs".
Coordinates are the real frame of `lookout.js`: a = metres along the ridge (= game x), c = metres into the mountain (game z = c - 90, give or take 8).

## Sources (tools/point/, downloads go to dl/ in the folder you run them from; about 3 minutes)

| What                                                                                                     | Source                                                                                                                                                                                         | Terms                         |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Ground, 1 m                                                                                              | USGS 3DEP, TN Hamilton County B25 (`dem.py`)                                                                                                                                                   | public domain, credit USGS    |
| 34 million laser points: roofs, treetops, monument (2015)                                                | USGS 3DEP, TN 27 County blk4 2015, on AWS (`ept.py`). The 2025 points are only on rockyweb.usgs.gov, which the cloud network blocks                                                            | public domain, credit USGS    |
| Air photos, 30 cm of 2025-08-30 and 60 cm of 2018-11-21 (autumn, the better one for paths and the plaza) | USDA NAIP through Planetary Computer (`naip.py`)                                                                                                                                               | public domain, credit USDA    |
| Building outlines, streets, paths, incline, viewpoints                                                   | Overture 2026-12-16.0 (`ov.py`)                                                                                                                                                                | ODbL, as in LICENSE-DATA.md   |
| Sizes of gate, walls, museum, monument                                                                   | National Register form of the park, https://npgallery.nps.gov/GetAsset/c999de83-4d59-4d60-bffe-1d11aff956e7, and https://www.nps.gov/places/point-park-tour-stop-7-new-york-peace-monument.htm | facts only, no pictures taken |

## Real, and the game before (Build 845)

|                             | Real                                                                                                                                   | Game                                                                                                                          |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Peace memorial              | a 15726, c 1682; 95 ft (29 m), base 50 ft (15 m) across; pink granite and Tennessee marble, round colonnade, two soldiers on top       | a plain grey column 217 m away, toward the east slope                                                                         |
| Entrance gate               | a 15635, c 1771; 64 ft wide, two round towers 33 ft high, arch 12 x 10 ft, battlements (the Engineers' castle)                         | a plain box 515 m away, on the east slope under the trees                                                                     |
| Park                        | wall 5 ft high, 408 ft long; round drive 12 ft wide, a quarter mile; lawn with single trees (63% under trees, half of them under 13 m) | closed forest with pale gaps                                                                                                  |
| Ochs Museum                 | a 15895, c 1632; two storeys of local stone, U shape, terrace with parapet, on the last rock                                           | none                                                                                                                          |
| Umbrella Rock, Roper's Rock | a 15904, c 1620; a 15852, c 1596                                                                                                       | none                                                                                                                          |
| West cliff                  | 17 to 24 m walls, two in steps                                                                                                         | there, from the lidar (docs/CLIFFS.md)                                                                                        |
| East cliff                  | 26 to 41 m on average from a 15000 to 15900, up to 59 m, two or three walls                                                            | none: a wooded slope                                                                                                          |
| Town                        | 586 buildings in a 13700 to 16300, 410 of them on top; roofs 4 to 9.5 m high; streets in a grid between the two brow roads             | the outlines are there, all with one dark roof; the ones within 350 m of a point near the park left out; no streets, no yards |
| Incline railway             | top station a 15279, c 2026, down the east slope                                                                                       | none                                                                                                                          |
| Cravens House               | a 16116, c 1739, on the bench below the point, in a field                                                                              | none                                                                                                                          |

## What is built

- `open-data/point-data.js` (143 KB), made by `tools/point/make.py` and `tools/pack-map-data.cjs`: cross-sections of both cliffs every 8 m, the ground of the top every 6 m, 690 roof parts of 328 houses with height and roof colour, streets, paths and the incline, 5,076 trees with their height.
- `lookout-cliff.js` makes the east cliff too (`flip`: a brow that looks the other way). Mean error against the lidar: 0.2 to 0.3 m.
- `lookout-point.js`: the ground between the two cliffs with streets, yards, drives and the shade under the trees painted on it, the houses, the trees, and where the woods' sheet ends (`zone`).
- `lookout-point-park.js`: memorial, gate, walls, museum, Umbrella Rock, Roper's Rock, cannons, flag, pavilions, water tanks, masts, steeple, Cravens House, and the incline railway with its two cars.
- `canopy.js`: `world.canopyFit` lets the edge of the woods follow the cliff instead of the cells of the sheet, which left a row of teeth. On for Lookout beyond x 14000 only.
- The turnpoint POINT PARK and the discovery spot are at the real memorial.
- A phone draws 62% of the town's trees, a little wider.

Made up: colours of the walls, windows, roof types, most driveways, where the cannons stand, heights of tanks, masts and steeple.
Left out: what moves (cars on the streets, people), the lower station of the incline, the town south of a 14280 (it keeps the plain houses).

Ridge lift 40 m over the brow in a High wind, before and after: 1.50 and 1.51 m/s at a 14400, 1.66 and 1.73 at 15400, 1.64 and 1.71 at 15600, 1.39 and 1.30 at the tip (15800). In the gap at 15000 it is stronger (0.76 and 1.30).

On a phone, looking back at the whole town from off the tip: 768 draw calls, 1.14 million triangles before and some 1.4 million now.

## Check it

`node tests/point.cjs`, `npm run cliff`. Pictures: `node tests/playtest/point.cjs <folder> [view ...]`.
