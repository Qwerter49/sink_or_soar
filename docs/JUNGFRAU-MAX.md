# The Jungfrau map on Max (DEV Build 737)

What the Max graphics level adds to the Jungfrau map (docs/JUNGFRAU.md), and how to work on it. Every other level, every other map and the
Arcade are drawn as before: all of it asks `X.alps.on()` first, which is true only on Max in a world with `world.alpine`.

## What there is

| Part               | File                       | What it does                                                                                                                                                                                                      |
| ------------------ | -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Ground, rock, snow | `src/render/ultra/alps.js` | Paints the ground from air photos, lit by the 10 m lidar slopes: meadows, tracks, snow and firn with crevasses, bare ice, spruce crowns, lakes. On steep faces it lays rock on from the side, at 12, 57 and 260 m |
| Air                | `world.maxAir`, `core.js`  | Clearer and bluer with height; no hazier than `AIR.max`                                                                                                                                                           |
| Cloud banks        | `alps-mist.js`             | Torn banks of low cloud along steep flanks at 2,150 to 2,500 m. A picture only: no lift, no white-out; they thin out as you come near                                                                             |
| Rivers, waterfalls | `alps-water.js`            | 56 km of rivers in the ground's picture, white where they are steep; a ribbon of falling water at each place of the kind "falls"                                                                                  |
| Towns              | `alps-towns.js`            | The real buildings with their own roofs, in place of the made-up chalets. As solid as those                                                                                                                       |

On Max the houses you can hit therefore stand elsewhere than on the other levels.

## The data

All from swisstopo's free geodata, source named (**©swisstopo**; `src/world/worlds/open-data/LICENSE-DATA.md`). Only Max downloads the first two rows.

| File                                                                      | Size   | Made by                                           |
| ------------------------------------------------------------------------- | ------ | ------------------------------------------------- |
| `jungfrau-photo-all.webp` (16 m a point), `jungfrau-photo-fly.webp` (4 m) | 6.0 MB | `tools/jungfrau/photo.mjs`, then `pack-photo.mjs` |
| `jungfrau-houses-data.js`                                                 | 360 KB | `tools/jungfrau/houses.mjs`                       |
| `jungfrau-rivers-data.js` (all computers)                                 | 23 KB  | `tools/jungfrau/rivers.mjs`                       |

## Going easy on the graphics card

One very large draw, or many without a pause, can keep a card busy until Windows restarts its driver. So the ground's picture is painted in pieces
of at most a million pixels, spread over the frames after a start (`FIRST` and `AFTER` in `country.js`; on every map since Build @@@, docs/MAX-LOAD.md), and the map of slopes one square a frame.

Pictures and timings come from `node tests/playtest/alps-max.cjs <folder> <views>`, three or four views a run. `tests/playtest/gently.cjs` does not
start it unless the card's power limit is 175 W or lower and no other test browser runs. It draws single frames with pauses, logs the card's
temperature and power, ends after a minute and looks for driver restarts.
