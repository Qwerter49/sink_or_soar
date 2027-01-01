# Refactoring plan: what is redundant, what runs badly

Measured 2027-01-01 on DEV Builds 774 and 775. Mark an item with its build number when it is built. Loading and building the maps, storage and hosting are not
here: another job covers them. What Claude costs is in [OPTIMIZATION.md](OPTIMIZATION.md), earlier frame rates in [PERFORMANCE.md](PERFORMANCE.md).

**In short:** the code is clean. Little is unused or written twice, and it was cut in Build 775. What costs players is how much loads before the menu, maps
that stay in memory, and what a phone draws for shadows.

## How it was measured

Chromium on a 4-core cloud computer, the real page, Lookout unless it says otherwise. "Phone" is the game's phone profile at 844 x 390, "PC" the full one at
1920 x 1080 on Ultra. Drawing was counted, not done, so **nothing here says how fast a real graphics chip is**. Times compare one way with another; a phone is
several times slower. Loading was measured at 10 Mbit/s, 80 ms, with the processor slowed 4 times.

| | Phone | PC (Ultra) |
| --- | --- | --- |
| Before the menu (Build 774) | 262 files, 1.72 MB, 2.7 s | 304 files |
| The same in Build 483, phone (PERFORMANCE.md, game scripts only) | 61 scripts, 0.32 MB; now 241 tags, 1.27 MB | |
| Code for one frame in free flight, middle frame | about 5 ms | 10 to 16 ms |
| Short-lived memory made in each frame | 0.77 MB (2.6 MB at 20x) | 2.2 to 2.7 MB |
| Triangles a frame: in the air, on the ramp | 1.2 million, 1.9 million | 1.35 million in the air |
| Memory of the scripts after one map, and after eight maps in one visit | 86 MB, 296 MB | 145 MB, 378 MB |

## Do these first

### 1. Let go of the old map when another is built
`src/render/gfx.js` keeps a list (`swaps`) of ground meshes with their two materials. Only a change of graphics level clears it, and each mesh holds on to its whole
world. Every change of site adds 15 to 45 MB that never comes back. Phones close pages that grow too big.
- **Change:** when `disposeGroup` in `src/world/engine-world.js` throws a world away, drop that world's meshes from `swaps`.
- **Tried:** after eight maps, 166 MB in place of 296 on the phone profile and 248 in place of 378 on PC, and it stops growing on the phone.
- **Risk:** low. Check High, Ultra and Low after a change of site. **Size:** small. Sonnet, medium.
- **Built: DEV Build 777.** After eight maps 136 MB on the phone profile and 217 on PC. The world is also emptied when it is thrown away (`g.clear()`), because a site's
  file, `SW.lookoutLift` and others still name a cloud or a door of their last map, and each of those held all of it. `tests/old-maps.cjs` watches it.

### 2. Send the scripts joined and without comments
Comments and layout are about a third of what is sent, and 262 requests cost more than their bytes.
- **Change:** a step in `.github/workflows/pages.yml` (the same on all branches) that strips comments and joins neighbouring `<script>` tags on the published copy.
  The repo stays as it is: plain scripts, no build to run while working.
- **Tried:** comments stripped only: 1.19 MB, 2.3 s. Joined too: 25 files, 1.09 MB, 1.7 s, first picture after 0.5 s in place of 1.5. That copy flew at Lookout
  (phone) and Henson's Gap (PC) without an error.
- **Risk:** medium, because the page played is no longer the page in the repo. Joining changes two things: `'use strict'` counts only at the top of a joined file,
  and functions of the whole file exist from its start. Error messages name other lines. Needs a smoke test on the joined copy, and DEV first.
- **Owner's choice:** it bends "no bundler or build step". **Size:** medium. Opus, medium.
- **Built: DEV Build 780,** after the owner's yes. `tools/join-files.mjs` says what keeps a joined file running like its parts; `tests/joined.cjs` watches it. A branch
  without the script is published as before, so `main` gets it with the next release ([RELEASE-NEXT.md](RELEASE-NEXT.md)).

### 3. Load the modes when they are opened
Everybody downloads, before the menu: Golden Hour 110 KB (29 files), Scenic Route 96 KB (22 files), the DEV screen 18 KB, on DEV the playtest list 27 KB.
- **3a. Scenic Route off the live page.** v1.1.1 sends its 22 files although live players have no way in. Leave its tags out of `main` at the next release; its calls in
  `main-loop.js` and `launch.js` already check that it is there. **Prepared, not live:** one command at the next release,
  tried on v1.1.1 and Build 778 ([DEV-ONLY.md](DEV-ONLY.md)).
- **3b. Golden Hour on a tap,** the way the workshop does it (`src/workshop/door.js`). `main-loop.js` and `setup-area.js` call it in every frame and need a check.
  It wraps functions of the game as it loads, so the order needs care. Gain with item 2 in place: about 60 KB and 0.1 s, so only worth it if item 2 is not done.
  **Size:** medium. Opus, medium.

### 4. Cheaper shadows and ground on phones
Almost half of a phone's triangles (590,000 of 1.28 million in the air) are drawn for the shadow picture, which reaches 130 m from the glider.
- **Trees:** 362,000. Patches of trees cast out to `SHADOW_NEAR` in `engine-world.js`, well past the 130 m. Use a shorter distance on phones.
- **Houses:** 80,000. All houses of the valley are one shape (`chalets`), so every house casts wherever you are. Cast only from those near you.
- **Lookout's brow and near ground** are single shapes too (99,000 drawn twice, and 190,000), always drawn whole. Cut them into pieces of about 400 m.
- **Gain:** roughly a third fewer triangles, an estimate. An earlier trial on the old cliff gave 35% ([PHONE-REPORT-485.md](PHONE-REPORT-485.md)).
- **Risk:** shadows that pop in, seams in the ground. Compare pictures. Lift and collision use the height map and don't change.
- **Needs Jay's phone:** the FPS meter on the ramp, before and after. **Size:** medium. Opus, medium.
- **Not now, 2027-01-01.** The owner's phone on Lookout's ramp (PHONE, AUTO; the build before 781): 97 fps, 1% low 27, worst 20. At 97 fps triangles are not what holds this phone
  back, and the target is 30. Take it up again if an older phone averages under 40.
- **The low numbers** are about five slow frames in the meter's five seconds. In the cloud test one frame a second stood out: the instrument on the bar drew and sent its 480 x 800
  picture every second, 9 px tall on the screen. **Build 783** stops that. Later readings: 48 just before that build, 51 twice with it, so the cause is
  likely but not proven. The averages are explained in [PERFORMANCE.md](PERFORMANCE.md), Results.

### 5. Stop writing what is already on the screen
The flight display writes to the page 39 times a frame, and 32 of those write the same words or state again. The browser lays the page out again each time.
- **Change:** one helper in `src/ui/hud.js` that writes only what changed. In `src/render/vg-rope.js`, no small lists for each corner of the rope, and its
  `innerHeight` kept instead of asked for in every frame.
- **Tried:** style and layout 1.08 to 0.78 ms a frame. The rope alone makes 44% of a phone's short-lived memory: 774 to 435 KB a frame.
- **Risk:** low. **Size:** small. Sonnet, medium.
- **Built: DEV Build 778.** In the air on the phone profile: 39 writes a frame are now 19, style and layout 1.0 to 0.78 ms, short-lived memory 827 to 445 KB. The same
  texts on the screen in five modes (1,500 frames each), the same rope to the last digit. `tests/hud-writes.cjs` watches it. What still writes the same again is a few
  `hidden`s in other files, which cost next to nothing.

## Then

| | What | Gain | Risk | Size, model |
| --- | --- | --- | --- | --- |
| 6 | **Switches that are on everywhere.** 15 names in `SW_FEATURES` are on for `main` and `dev`: online, aerotow, careerLink, hensonsCareer, alpsCareer, setupStages, setupFirst, alpsGuide, payPlans, vanHome, flightLog, golden, jungfrau, tour, chalkTalk. The off side is dead code, about 40 places. **Wait until the owner trusts v1.1.x:** until then they are the quick way to turn a part off (RELEASE-NEXT.md, Rollback) | Simpler career code | `tests/page.cjs` runs career mode with vanHome, setupFirst and tour off, so those tests change too | Medium. Sonnet, medium, a few switches a build |
| 7 | **Golden Hour and Scenic Route each have their own fire, camp, birds and shared effects** (about 830 equal lines in `src/golden/fx/` and `src/scenic/fx/`). One folder for both | 830 lines, 20 KB on DEV | Looks of both modes; on `main` only if Scenic Route goes live | Medium. Sonnet, medium. Only once Scenic Route's future is decided |
| 8 | **5,400 objects work out their place again in every frame,** nearly all of them standing still. Switch that off for what a world builds and never moves | About 0.3 ms a frame on phone, 1 ms on PC (tried) | Something that does move stands still: windsocks, clouds, birds, other pilots | Medium. Opus, medium |
| 9 | **Short-lived memory on PC and at 20x:** `cloud-detail.js`, `ridge-lift.js`, `columnsLift` in `site-air.js`, and `Math.hypot` in all of them | Fewer hitches, not a higher frame rate | Lift must give the same numbers: compare golden flights | Medium. Opus, medium |

**Found on the way, a mistake in Golden Hour:** `touch` in `src/golden/core.js` has `most` twice: 17, the most seconds of daylight a crash costs, and 34, a height for the gust
(`src/golden/flight.js`). The second wins, so from the fifth crash of a run on each one costs more than meant, up to 34 s. Give the height a name of its own. Small; it changes the
mode a little, so play one run.

## Looked at, and not worth doing

- **Hunting more dead code.** After Build 775 the scan (every name, ESLint, styles, pictures, map data) finds only names the browser or tests use. Styles and pictures are all in use.
- **Splitting the big files** (`lookout.js`, `career.js`, `rivals.js`) for its own sake. Players gain nothing and every open thread would clash. Split a part off when it is being rebuilt anyway.
- **A newer three.js.** r128 to now changes light and colour everywhere, and Ultra's shaders are written for r128.
- **Shader checks off** (`checkShaderErrors`): tried, the wait only moves elsewhere. **Lights on the small clouds' layer** in Ultra: tried, no gain.
- **The Arcade:** stays, by the owner's decision. Nobody downloads it until they open it.

## Still unknown, needs a person

- Frame rate, heat and battery on a real phone: the table in PERFORMANCE.md is still empty. One reading so far, under item 4.
- Graphics card time on PC. Left alone, because the owner's card has been cutting out.
