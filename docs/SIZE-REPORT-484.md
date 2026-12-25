# Build 484: how much smaller, how much faster, and how it was checked

The aim was half the code on `dev` with the game unchanged. The result is about a quarter less game code and map data. This page gives the figures
by area, what was cut, why it stops short of half, and how the game was compared with Build 483.

## Sizes

| Area | Build 483, lines | Build 484, lines | Build 483, KB | Build 484, KB | Less (KB) |
| --- | --- | --- | --- | --- | --- |
| Simulator code (`index.html`, `src/`) | 31,549 | 26,473 | 1,311 | 1,154 | 12% |
| Arcade code (`arcade/`) | 8,257 | 6,465 | 290 | 240 | 17% |
| Map data (`*-data.js`, `*-detail.js`, `lookout-hidem*.js`) | packed | packed | 3,153 | 2,188 | 31% |
| **Game code and map data together** | 39,806 | 32,938 | 4,754 | 3,582 | **25%** |
| Pictures and icons | | | 1,834 | 1,834 | 0 |
| Tests | 2,811 | 2,816 | 189 | 189 | 0 |
| Tools and settings | 307 | 517 | 12 | 21 | grew: the map packer is new |
| Docs | | | 194 | about 200 | grew: this page |

1 KB is 1,000 bytes. Counted without comments and layout, the simulator's own code is 16% smaller (284,000 to 239,000 words and signs).
Nothing was minified or squeezed onto fewer lines: every file is still laid out by Prettier and explained by comments.

Download, as GitHub Pages sends it (gzip), without three.js and the fonts:

| | Build 483 | Build 484 |
| --- | --- | --- |
| Before the menu on a phone | 331 KB | 315 KB |
| At the first launch | 2,121 KB | 1,688 KB |

## Speed

Measured with Node on one computer, both builds in turn and nothing else running, phone profile. The times only compare the two builds; a phone is
slower at both.

| | Build 483 | Build 484 |
| --- | --- | --- |
| Load the scripts and build Lookout | 4.8 s | 3.7 s |
| Load the scripts and build Henson's Gap | 4.8 s | 3.7 s |
| Build Lookout again (changing site) | 3.9 s | 2.6 s |
| Build Henson's Gap again | 2.9 s | 1.7 s |
| Game work per frame in a Lookout cross-country flight, without the graphics card's part | 1.2 ms | 0.9 ms |
| The same at Henson's Gap | 1.0 ms | 0.7 ms |
| Objects in view to draw, Lookout / Henson's Gap | 1,190 / 1,261 | 983 / 869 |

Unpacking the tighter map data takes about 0.08 s longer on that computer. That is inside the load times above.

## What was cut

**The Milk Run, as the one system removed** (commit 6ec2c88). It was a task on DEV only, from Henson's Gap to Lookout. Because of it every flight on
either site also built the other site's scenery 51 km away, past the distance the game draws from launch. Without it a flight has 17% (Lookout) to
31% (Henson's Gap) fewer objects in view, and 411 KB of map data only the Milk Run used is gone. Lookout's Point Park course keeps the thermals north of
Lookout that came with it (`src/world/worlds/valley-thermals.js`). To put the Milk Run back: `git show 6ec2c88` has all of it; the later cuts touch
some of the same files, so a plain `git revert` will ask about those.

**Repeated code, now written once**

- Lookout and Henson's Gap each had their own thermals, clouds, roads, woods, hedges and map reading. These are now `site-air.js` and `site-parts.js`.
- The Arcade had old copies of the simulator's helpers, graphics, grass, steering and styles. It now loads the simulator's files. Its own world engine,
  scoreboard and sound stay, because they hold parts only it uses.
- The two stylesheets were mostly the same: the shared look is `src/ui/base.css`.
- Menus, rivals, controls, analysis and highlights: the same steps written several times became one function each.

**Code nothing used**

- In the world engine: cable cars, pylons, a church, pickups, snowy trees and an older kind of far terrain, all from the original game (the Arcade still has them).
- First-flight tips that were switched off, a test handle, unused settings, functions and styles.

**Map data:** the height and land cover grids are packed by a method that guesses each value from its neighbours (`src/util/unpack.js` explains it,
`tools/pack-map-data.cjs` writes it). All 33 grids unpack to the same 4,087,355 bytes as before.

**Faster:** ground heights near roads, rims and landing fields are worked out once and remembered, instead of again for every tree and tile.

## Build 485: the Stunt Wing

A second, smaller system went in Build 485, in a commit of its own: the Stunt Wing's code in the simulator. It is the Arcade's wing. No simulator menu
offered it, but the flight model, wingovers, tricks, VG, landing, camera and controls still asked at every step whether it was flying. About 100 lines
and 6 KB are gone, and the flight code is simpler to read. The Arcade has its own Stunt Wing and keeps it.

The same eleven recorded sessions match, except for the other pilots' models while they are still hidden behind the menu; they take their real look
before each flight, as before. A new player, or one whose old save says Stunt Wing, starts on the same gliders as in Build 484.

To put it back: `git revert` the commit "Remove the Stunt Wing's leftover code from the simulator".

## Why not half

- About 60% of what is left is map data: real ground, trees and buildings. It is packed as tightly as this method can while keeping every value. Going
  further means coarser ground, which players would see and feel.
- The code left is mostly the two hand-built sites, the flight model, competitions and menus. All of it is in use, so cutting more would take
  something out of the game.
- The pictures were left alone. They are the icons, the phone menu's stills and the README's screenshots.

## How it was checked

- **Recorded flights.** Eleven scripted sessions ran on Build 483 without the Milk Run and on Build 484: free flight at both sites on computer and phone
  settings, two cross-country courses, free flight scoring, a competition, menus and settings, watching other pilots, and crashes. They log the flight,
  the other pilots, the words on screen, results, saved data, the ground and the air at sample points, and everything in the 3D scene, and save pictures.
  All eleven match to the last digit, apart from the build number and one list of the game's parts, which names the two new shared files.
- **The Milk Run's removal** was compared with Build 483 itself. The flights matched except far from the site: the air beyond the site's own area (over
  3.8 km behind launch, or 9 km away) and where distant birds and clouds are, because the other site's thermals are gone.
- **The Arcade.** A recording of its three worlds and modes matches.
- **The repo's own tests** pass: syntax, launches on every glider, the control feel (900 samples, identical), tilt and touch steering, the phone's
  menus, and the DEV page.
- **Saves:** the names and form of saved settings, bests, tracks and competitions are the same. A saved pick of the Milk Run falls back to the competition, the first choice in the menu.

Not checked, because it needs a real device: tilt and touch in the hand, how it sounds, frame rate and battery on a phone.

## For the level editor

The level editor that reads the DEV build may need changes: map grids are now ready-made arrays called `cells` instead of base64 text in `b64`, the
second mountain's `mount` and `withMount` are gone from the world engine, and the `SW.game` test handle is gone. Since Build 485 a glider called
`stunt` is unknown to the simulator and becomes the Sport 3.
