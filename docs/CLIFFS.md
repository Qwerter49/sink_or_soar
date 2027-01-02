# Lookout's cliffs

The west brow of Lookout Mountain, from the south-western edge of the map past Cloudland Canyon to Point Park in the north-east, about 17 miles. Built in DEV Build 738.

## What is real

- The mile either side of launch is made by hand (`lookout.js`, `lookout-launch.js`). Its shape was checked against the lidar and fits; the whole launch stands some 33 m farther into the mountain than the real one.
- From 1.0 to 9.3 miles north-east (Covenant College, Point Park) and 1.0 to 7.5 miles south-west, the ground is the real one: a cross-section every 8 m from USGS 1 m lidar, on average 0.3 m off it.
- The mouth of Cloudland Canyon (3.6 to 4 miles south-west) and the walls inside the canyon are not part of it. They have the 8 m and 10 m ground of the rest of the map.
- From 8.9 miles north-east to the tip, both sides have newer and finer sections, the east cliff among them: docs/POINT-PARK.md.

## What the lidar said (2026-12-31)

|                                           | Real                                                                             | The game before    |
| ----------------------------------------- | -------------------------------------------------------------------------------- | ------------------ |
| Share of the brow with rock over 8 m high | 91%                                                                              | 51%                |
| Height of the main wall                   | 20 m in the middle, over 40 m on a tenth of it, 79 m at most, 5 miles north-east |                    |
| Where the edge is                         | 87 m in front of the game's old line in the middle, 34 to 229 m for most         | an evened-out line |
| Shape                                     | often two or three walls over each other with wooded shelves between             | one wall           |

## How it works

- Data: `open-data/lookout-cliff-data.js`, made by `tools/cliff/make.py`, which says how.
- `lookout-cliff.js` turns it into a strip of ground 220 m wide. `top()` is what you stand on or hit. The terrain grids have cells of 10 m and more and can't hold a wall, so under the strip they run lower (`low()`), and the strip hides them.
- What needs the ground a tree or a pilot stands on asks `E.groundAt` (you) or `E.footH` (woods), not the drawn grid.
- Rock is drawn cut back from the lidar's ground, never in front of it: you can't hit rock before you see it. Beds, ledges, joints and boulders are made up; where the walls and shelves are is real.
- Every chunk has a plain version. Near the camera (`FINE.near`: 420 m on phones, 900 m on computers) a fine one takes its place, made over some frames (`BUDGET`).
- The picture of the rock is `rock-face.js`.
- No tree grows on rock (`bare()`), and houses that would stand on it are left out (`tooSteep()`).

## Ridge lift

Lift comes from the shape of the ground, so the new brow moves it: it lies along the real edge, and the many gaps without rock are gone. A share `FAR_K` in `lookout.js` keeps a run down the ridge at about the lift it had: in a High wind the best lift 40 m over the brow is on average 0.99 m/s south-west (1.06 before) and 1.07 north-east (1.03 before). Its weakest tenth is better than it was.

## Henson's Gap (Build 788)

The same code draws the cliff at Henson's Gap, from `open-data/hensons-cliff-data.js` (`python3 tools/cliff/make.py <folder> hensons`, USGS TN West 2019): 1,420 m south-west of the ramp to 1,350 m north-east, with a mean error of 0.15 m. Before, a 44 m wide bare strip and a grey band followed a line traced from a 15 m scan, which the real rock misses by 20 to 90 m.

- Lidar: rock over 6 m high on nearly all of it, 15 to 25 m in most places, 38 m in the middle near the ramp and 49 m at most. South-west of -1,500 m and in the gap itself there is none worth drawing, so it is woods there.
- The top round launch (set-up area, Burnside, the paraglider slope) keeps its own ground: `ownTop` and `cap` in `hensons.js`.
- The sheet of treetops ends 10 to 26 m from the rock (`OPEN`) so that it can't hang over the edge, and single trees fill the rest (`edgeTrees`). Ledges farther down the slope stay under the woods.
- The ridge lift still reads the ground without the cliff, so it is what it was.

## Check it

`npm run cliff`, and for flying `npm run race-course`, `npm run tail-launch` and `npm run launch`. Trees elsewhere must not move, so the strip draws no random numbers from the game's stream.
