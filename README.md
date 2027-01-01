# Sink or Soar

A 3D hang gliding game that runs in the browser. Soar real ridges at Lookout Mountain (Trenton, Georgia) and Henson's Gap, work thermals, and fly cross-country, competitions and freestyle on gliders modelled on real wings. The original gate-racing game (formerly Ground Horny) lives on as the Arcade.

Open **More** on the main menu to see the version or build set in `src/app/version.js`. [CHANGELOG.md](CHANGELOG.md) lists every release. To work on the code, start with [CLAUDE.md](CLAUDE.md) and the map in [docs/SYSTEMS.md](docs/SYSTEMS.md).

The simulator starts its soundtrack on the first tap, click or key press. **Sound** on the main menu or pause screen opens the mixer. Choose Latch, Paper or Buckle and set music, buttons, wind, gear and vario levels. Settings are saved on this device. The existing vario switch still controls whether the instrument beeps.

## Screenshots

![A hang glider banked steeply beside a sunlit cumulus, the valley far below](docs/screenshots/wingover-cloud.jpg)

*A wingover beside a cumulus, just over cloud base.*

![A hang glider with an orange and white sail sweeps low past the launch ramp at Lookout Mountain, with a second pilot in the air just behind it](docs/screenshots/launch-swoop.jpg)

*Swooping launch at Lookout Mountain, just as another pilot runs off the ramp.*

| | |
| --- | --- |
| ![Seven hang gliders at different heights, with cumulus above and wooded hills below](docs/screenshots/thermal-lookout.jpg) *Sharing a thermal on a competition day at Lookout.* | ![Six hang gliders over a wooded ridge, with fields, farms and cloud shadows behind](docs/screenshots/thermal-hensons.jpg) *A full thermal over the valley at Henson's Gap.* |
| ![A hang glider banked almost vertical above the cliff edge, the road and the launch site](docs/screenshots/wingover.jpg) *A wingover above the brow.* | ![The view past the control bar in a left turn, with the launch ramp and the ridge ahead](docs/screenshots/helmet-cam.jpg) *The helmet cam, turning back toward launch.* |
| ![A pilot in the air just past the end of the launch ramp, the valley to the left](docs/screenshots/launch-lookout.jpg) *Off the ramp at Lookout.* | ![A pilot upright under the glider a few metres above a mown field, the mountain behind](docs/screenshots/final-lookout.jpg) *Upright on final, with the ridge far above.* |

All taken in the game on Ultra graphics, without the instruments and name tags. `node tests/playtest/screenshots.cjs <folder>` takes them again.

## Run it

Play online:

- **The game:** https://sinkorsoar.com/ (the `main` branch).
- **The test copy:** https://sinkorsoar.com/dev/ (the `dev` branch: newer, may be unfinished, marked DEV on the menu, with saves of its own).

Both are GitHub Pages, published by `.github/workflows/pages.yml` on every push to either branch, and served at the game's own address by a Cloudflare Worker ([tools/domain/README.md](tools/domain/README.md)). The old addresses under qwerter49.github.io send players on and take their saves along. Both copies share the score and career servers (`tools/scores/`, `tools/careers/`), the scoreboard with lists for each.

No build step and no install. The game is plain HTML, CSS and JavaScript; three.js r128 and fonts load from public CDNs, so you need an internet connection.

```bash
# from the repo folder, any static server works
python3 -m http.server 8000
# then open http://localhost:8000
```

Graphics are picked per device: Ultra on computers that can run it (LEVEL in GRAPHICS SETTINGS has every level, from Max for strong graphics cards to the phone graphics). Phones and tablets get the phone graphics; in dev mode they can try the PC levels below Ultra. GRAPHICS SETTINGS is in SETTINGS and in the pause menu. Below LEVEL it sets the parts one by one: resolution, shadows, tree distance, frame rate, brightness, field of view and the effects ([docs/PERFORMANCE.md](docs/PERFORMANCE.md) says what each does and costs). On a computer `?gfx=full` or `?gfx=phone` in the address chooses by hand, and `?menu=live` to build the world at once and see it behind the menu (for tools). The Arcade is at `arcade/index.html`.

## Tech stack

The game runs in the browser, with no bundler and no build step: the files in this repo are the files the browser loads. Two small servers hold the shared scoreboard and linked careers; the game plays without them.

| Part | What and which version | What it does here | Where it is loaded or set |
| --- | --- | --- | --- |
| Language | JavaScript (ES2020), HTML, CSS | The whole game | `index.html`, `src/`, `arcade/` |
| Script loading | Classic `<script>` tags, no modules. The world files come by `fetch` (computers: while the menu is open; phones: at the first launch), with `AbortController` for a weak signal | All game scripts share one global scope, so their order matters | The numbered list at the bottom of `index.html`; the world files in `src/world/world-files.js` |
| 3D engine | three.js r128 (`three.min.js`), WebGL 1 or 2 | Scene, camera, lights, meshes, shadows, instancing | cdnjs, in `index.html`; set up in `src/world/engine-world.js` (renderer with a logarithmic depth buffer on PC) |
| Sky | three.js r128 `examples/js/objects/Sky.js` | Physical sky dome | jsDelivr, in `index.html` |
| Custom shaders | GLSL injected into three.js materials (`onBeforeCompile`), and one `ShaderMaterial` of its own for the near clouds | Terrain and rock detail and bump (`src/render/gfx.js`), cloud shadows (`src/render/cloud-shade.js`), terrain tiles (`src/world/engine-world.js`), clouds close up (`src/render/cloud-puffs.js`), the pilot's glory on all clouds (`src/render/glory.js`) | Written in those files |
| Ultra graphics (computers) | Our own WebGL 2 shaders and generated textures and shapes, no downloads | Haze and sky, volumetric clouds, HDR picture, leaf-card trees, ground, grass, glider and pilot | `src/render/ultra/` (8 files; `core.js` says what each does), loaded by `index.html` unless the phone graphics are picked; switched by `SW.gfx.setQuality('ultra')` |
| Post-processing | three.js r128 `EffectComposer`, `RenderPass`, `UnrealBloomPass`, `ShaderPass` | Glow and colour grade on High (`src/render/gfx.js`) | The Arcade always loads them; the simulator only for HIGH + EFFECTS, picked in SETTINGS on a computer |
| Audio | Web Audio API, synthesized effects and four original MP3 loops | Menu, walking, workshop and flight music, button feedback, wind, vario and gear | `src/audio/` and `npm run sound-mix` |
| Input | Pointer Events, keyboard, DeviceOrientation (tilt), Gamepad API, Vibration API and gamepad rumble (`vibrationActuator`) | Flying, looking around, menus | `src/input/devices.js`, `src/input/steering.js` (tilt or touch), `src/input/input-state.js` |
| Screen | Fullscreen API, Screen Wake Lock | Full screen at flight start and screen kept awake; no orientation lock | `src/ui/scoreboard-ui.js` |
| Saved data | `localStorage` | Settings, bests, flight tracks, competitions | Keys `groundhorny.*` (via `store` in `src/app/shared.js`; the separate graphics settings are `groundhorny.gfxOwn`), competitions under `comp.v1`, `comp.sport.v1` (and `.hensons`), `comp.last` (`src/modes/comp.js`) |
| Shared scoreboard | A Cloudflare Worker and D1 database (`tools/scores/`) | Longest flights, competition days and aerobatics of all pilots | `src/services/online.js` |
| One career on several devices | A Cloudflare Worker and D1 database (`tools/careers/`) | Career mode on a phone and a computer, linked by a code | `src/services/career-link.js`, `src/ui/career-link-ui.js` |
| Fonts | Google Fonts: Barlow Condensed, JetBrains Mono, and Bowlby One in the workshop | All text | `<link>` in `index.html` and `arcade/index.html`; `src/workshop/door.js` |
| Map data | Pre-built JavaScript data files, unpacked at load by `src/util/unpack.js` (an arithmetic decoder that guesses each value from its neighbours, no libraries); written by `tools/pack-map-data.cjs` | Real ground, land cover, trees and buildings | `src/world/worlds/*-data.js`, `lookout-hidem*.js`, `open-data/*-detail.js`; sources below |
| Tests | Node 22 with npm `three@0.128.0` | `tests/smoke.cjs` loads the whole page headless and flies launches; `tests/controls.cjs` compares scripted bar inputs with `tests/golden/`; `tests/harness.cjs` is the stubbed browser both use; `tests/phone-menu.cjs` presses through the menus on a stand-in page (`tests/page.cjs`) | `package.json` (`npm run smoke`, `npm run controls`, `npm run phone-menu`) |
| Play-test | Node 22, `xvfb-run`, npm `three@0.128.0`, `gl` 10 (WebGL 2, for Ultra and Max), `jsdom`, `@napi-rs/canvas` (own `package.json`) | `tests/playtest/` runs the real page with software 3D, presses buttons and keys as a player does and saves pictures, so a build can be seen before anyone plays it | [tests/playtest/PLAYTEST.md](tests/playtest/PLAYTEST.md) |
| Tools | `tools/check.mjs`; `tools/make-site-cards.cjs`; `tools/pack-map-data.cjs`; `tools/make-glory-table.mjs`; `tools/make-workshop-light.cjs` | Syntax check of every script; the sites' summary for the phone menu; packs the map grids and proves that they unpack to the same values; the colours of the pilot's glory, from how water drops scatter light; the light in the workshop's garage, ray by ray | `npm run check`; `npm run site-cards` |
| CI | GitHub Actions | `Check` (syntax, phone menu, smoke and controls) on pushes to `main` and `dev` and on pull requests; `Pages` deploys both branches | `.github/workflows/check.yml`, `.github/workflows/pages.yml` |
| Hosting | GitHub Pages (`main` at the site's root, `dev` under `/dev/`), at sinkorsoar.com through a Cloudflare Worker | Where people play and where builds are tested | Pages copies `index.html`, `src/`, `arcade/` and `LICENSE` of each branch. Repo setting: Settings > Pages > Source: GitHub Actions |

### Map and terrain data

| Data | Source | Licence | Files |
| --- | --- | --- | --- |
| Ground height, 10 to 150 m | AWS Terrain Tiles (USGS 3DEP and SRTM in the US) | Public domain (USGS) | `lookout-data.js`, `lookout-hidem*.js`, `hensons-data.js`, `region-data.js` |
| Ground height and tree heights, 1 m lidar | USGS 3D Elevation Program | Public domain | `open-data/*-detail.js`, `hensons-lz-data.js` |
| Lookout's cliffs, 1 m lidar | USGS 3D Elevation Program (GA Statewide 2018, TN Hamilton County 2025) | Public domain | `open-data/lookout-cliff-data.js` (made by `tools/cliff/`; [docs/CLIFFS.md](docs/CLIFFS.md)) |
| Tree heights outside the lidar | Meta and WRI global canopy height v2 | CC BY 4.0 | some `open-data/*-detail.js` (see `open-data/LICENSE-DATA.md`) |
| Land cover (forest, open, built, water) | ESA WorldCover 2021 | CC BY 4.0 | the `lc` grids in the data files |
| Florida: ground height, 1 m lidar and 10 m | USGS 3D Elevation Program | Public domain | `florida-data.js` (made by `tools/florida/`) |
| Florida: land cover | USGS National Land Cover Database 2021 | Public domain | `florida-data.js` |
| Florida: highways | OpenStreetMap contributors | ODbL 1.0 | `SW.floridaRoads` in `florida-data.js` |
| Buildings | Overture Maps (includes OpenStreetMap) | ODbL 1.0 | the `bld` lists in `open-data/*-detail.js` |
| Ground height of the Jungfrau map, from 2 m lidar | swissALTI3D, ©swisstopo | Free with the source named (swisstopo's terms for free geodata) | `jungfrau-data.js`, `jungfrau-fine-data.js`; made by `tools/jungfrau/` (docs/JUNGFRAU.md) |
| Air photos, buildings and rivers of the Jungfrau map (Max only) | SWISSIMAGE, swissBUILDINGS3D 2.0, swissALTI3D, ©swisstopo | Free with the source named (swisstopo's terms for free geodata) | `jungfrau-photo-*.webp`, `jungfrau-houses-data.js`, `jungfrau-rivers-data.js`; made by `tools/jungfrau/` (docs/JUNGFRAU-MAX.md) |
| Land cover of the Jungfrau map | ESA WorldCover 2021 | CC BY 4.0 | `jungfrau-cover-data.js`; made by `tools/jungfrau/cover.mjs` |

Each data file starts with a comment giving its grid, units and source. The scripts that generated them are not in this repo yet (backlog SOS-12).

## How it fits together

Start-up: `index.html` picks the graphics profile (phone or PC) before anything loads, then loads three.js, the helpers in `src/util/`, the engine (`src/world/engine-world.js`) and the game parts in their listed order. `src/app/main-loop.js` loads last and opens the menu.

No world is built for the menu (`SW.STILL_MENU`). It opens on a still picture (`src/ui/pictures/`), with no 3D picture and no frame loop; its pages read the sites' names and courses from a summary (`src/world/worlds/site-cards.js`). The world files come later (`src/world/world-files.js`): on a computer they download while the menu is open, on a phone at the first launch. A launch builds the picked site (`ensureWorld` in `src/ui/menus.js`, with the loading screen `src/ui/loading-screen.js`) and starts the loop. Back on the menu the loop stops again and the built world stays in memory, so the same site launches at once (`src/app/still-menu.js`). Every flight needs both sites' files, because each site's far ground is the other site's (`src/world/worlds/joined.js`).

Each frame (`frame()` in `src/app/main-loop.js`):

1. Read the controls (`readInput`, `src/input/devices.js`).
2. Step the simulation once per sim speed (1x, 2x, 5x, 10x or 20x), each step, in the air, as long as the game speed makes it (175% flying and 125% in wingovers and landing, unless another is picked on the DEV screen: `SW.gameSpeed`): wind and world (`src/sim/wind.js`, `E.update`), then by state: standing, the launch run (`src/sim/launch.js`), or flying (`step()` in `src/sim/flight.js`), with landing or crash checks, scoring and the cross-country task.
3. Pose what is drawn: glider attitude, the pilot (standing, running, hanging, prone: `src/render/pilot-pose.js` and `src/render/glider-model.js`; [docs/PILOT-POSE.md](docs/PILOT-POSE.md)), launch flutter, flare and landing (`src/sim/landing.js`), the highlight recorder (`src/modes/highlights.js`), crash effects (`src/render/crash-fx.js`).
4. Move the other pilots (`src/modes/rivals.js`), then the camera (chase or helmet cam `src/render/camera.js`, at the drawn pilot's own eyes; `src/render/own-body.js` for what is close to them, the reel's drone camera, spectating, or the analysis).
5. Update the HUD, audio and effects, and render (`SW.gfx.render`, `src/render/gfx.js`), after working out the clouds near the camera (`src/world/cloud-detail.js`; [docs/CLOUDS.md](docs/CLOUDS.md)).

The state machine lives in `src/app/run-state.js` (`state`: loading, menu, ready, launch, flying, finished (goal reached, still in the air), landed, crashed, ended (flight ended from the pause menu), paused, watch, replay, analysis, setup (a Full day's set-up area, `src/ui/setup-area.js`)).

## Common changes

- **A new glider:** add it to `GLIDERS` in `src/config/gliders.js` (speeds, sink, handling, sizes) and to the class lists in `src/ui/menus.js` if it belongs to a class.
- **The shape of a glider's wing, and how much its sail puffs and flutters**: `OUTLINES` and `CLOTH` in `src/render/wing-shape.js`; the single sheets of the Falcon and the Alpha are in `src/render/airframe.js`. The colors of an undersail: `UNDER` in `src/render/sails.js`.
- **A sail that comes with a glider** (the monarch, the rentals): `DESIGNS` in `src/render/sails.js`. The colors to pick from in the menu are `SCHEMES` in `src/render/glider-model.js`.
- **The storage boxes at the set-up area:** `BOXES` and `BOX` in `src/world/worlds/lookout-launch.js` say where they stand, `src/ui/glider-boxes.js` what a click does and how a glider comes out, `BOXES` in `src/modes/career.js` how many gliders you can have.
- **What can be picked in the workshop** (tubes, bars, wheels, vario, sail designs and colors, trim): `PARTS`, `COLORS` and `STOCK` in `src/config/glider-setup.js`; its header says where each kind is drawn. The paintings are in `src/render/sail-paint.js`.
- **The garage of the workshop:** `src/workshop/room.js` builds it, `VIEWS` in `stage.js` says where the camera stands for each part, `rack.js` and `workshop.css` are the menu. After a change to the room run `node tools/make-workshop-light.cjs`, which works out its light.
- **The great flying day (the scene that opens a new career):** `src/scenes/show-flights.js` holds the scripted flights in metres from the red line of the ramp (`MOVES` the stunt pilot, `AWAY` how he leaves, `PARKED` the three in the ridge lift), `src/scenes/dusty.js` Dusty himself (`BEAN`, `COLORS`, `JUMP`), `src/scenes/great-day.js` his hello, the set-up gliders, the light, the view and the ending. No flight physics in any of it. `SW.greatDay.open({ skip, sleep, rated })` plays it from anywhere; with `rated`, its last card asks whether you already have a rating. Look at a change with `tests/playtest/great-day.cjs`.
- **A new site:** a world file in `src/world/worlds/` that sets `SW.worlds.<key>` (height, colours, lift, tasks, launch and landing), its data files, and their names in `src/world/world-files.js` in load order. Then `npm run site-cards`, so the phone menu knows the site.
- **A new cross-country task:** add it to the world's `xcTasks` (turnpoints, goal, reference time; see the south valley tasks in `lookout.js`), add its key to `SW.SPORT` or `SW.OPEN` in `src/modes/comp.js`, and give it a menu name in `MODES` in `src/ui/menus.js`. Competitions use their own fixed lists (`SW.SPORT_COMP`, `SW.OPEN_COMP`). After any change to a site's texts or courses, run `npm run site-cards`.
- **Flight HUD** uses `src/ui/flight-hud.css` for the simulator's instruments, warnings, walking controls and HUD settings. To check sizes, open `src/dev/hud-sizes.html` from a local server or the DEV site. CHECK ALL measures overlap, clipping, small text and tap targets using the game's markup.
- **A new menu page:** a `<section class="mpage" data-page="...">` in `index.html`, then open it with `menuPage('...')` in `src/ui/menus.js`.
- **A graphics setting:** an entry in `OPTIONS` in `src/render/gfx-options.js`, and `SW.gfxOptions.get('its name')` where it counts. The page in SETTINGS draws itself from that list (`src/ui/graphics-settings.js`).
- **The full summer day:** `BY_HOUR` in `src/sim/day.js` holds its fog, cloud base, wind and lift by the hour, and `PACE` how fast it goes by. [docs/FULL-DAY.md](docs/FULL-DAY.md) is the plan and says which steps are built. The colors of its light are `BY_HOUR` in `src/render/day-light.js`, and where the colors of twilight lie on the sky is `TWILIGHT_AT` in `src/render/day-sky.js`; how soft and how dark the mountains' shadows are is `EDGE` and `SKY` in `src/render/hill-shade.js`. How often a morning has the wind from behind, no wind or a headwind, and how much fog goes with it, is `MORNINGS` in `src/modes/full-day.js`; how thick the night wind is that runs down the mountain, its puffs, and which slopes have it, is `NIGHT` in `src/sim/day-wind.js`, and how risky a launch in it is `CARRIES` and `FALL` in `src/sim/tail-launch.js`. Which thermals start first and stop last is `ORDER`, and how rough the first ones are is `EDGE`, both in `src/sim/day-lift.js`; the evening's smooth lift along the ridge is `GLASS` there. How often and how far the wind turns off the launch, and how often the clouds over-develop, is `SHARE`, `AIM` and `KINDS` in `src/sim/day-weather.js` (DEV > WEATHER picks a kind of day). How deep and how thick the morning fog is, when each part of the valley clears and how much of it each wind pick has is `FOG`, `CLEAR` and `BY_WIND` in `src/render/valley-fog.js`; what clings to Lookout's slope is `CLING` there, and the pilot's glory on the fog is `LOOK` in `src/render/fog-glory.js`. The rules (an hour from a landing to being back on top, when the day is over) are `src/modes/full-day.js`; where you stand while you wait is `setup` in `src/world/worlds/lookout.js`.
- **The instrument on the bar and the VG rope:** [docs/VARIO.md](docs/VARIO.md) says what they show, how they work and which numbers to change.
- **A setting:** read and write it with `store.get` / `store.set` (saved under `groundhorny.`).

## Controls

On small screens, tap **1×** in the lower right to reveal 2×, 5×, 10× and 20×. Tap the active speed once to return to 1×. Pause and choose **HUD Settings** to toggle individual readings. While walking on a phone, **Show card** opens the career panel and **Close** puts it away.

**Keyboard and mouse**

| Action | Keys |
| --- | --- |
| Bank left / right | Left / Right arrow, or A / D |
| Pull in (faster) / push out (slower) | Down / Up arrow, or S / W (SETTINGS can flip this) |
| Start the launch run, go prone or upright, flare | Space or click |
| Variable geometry (VG), loose to full | T, Y, U, I, O |
| Camera | C |
| Pause | P or Esc |
| Look around (in the chase cam the camera circles the glider; looking up takes it underneath) | Drag the mouse |
| Look at the vario on the bar (helmet cam) | Hold Q on the left, E on the right |
| Full day, at the set-up area: speed up the day, go to the ramp, end the day | Hold F, Space, E twice (B on the ramp goes back) |
| Full day, at the storage boxes between the office and the shop: set up a glider, fly another one, put one away | Click the box or the glider, or G for the one you look at |
| Full day, at the shop past the boxes: open the workshop | Click the shop, or G when you look at it |
| In the workshop: the part before or after; the line; the card; the next glider; back | Q / E; Up / Down; Left / Right; G; Esc. The mouse turns the glider, the wheel comes closer |

**Phone:** steer by tilt or by touch, one at a time. The STEERING switch (home screen, SETTINGS and pause menu; `src/input/steering.js`) picks. TILT: lean the phone sideways to bank, forward or back to dive or climb, and slide a finger to look around. The way it is held at launch, and at each RESUME, is level. TOUCH: drag on the screen, and slide a second finger to look around. New players start on TILT. Only the player changes the pick; while no tilt reading reaches the game (no sensor, the browser refuses it, or the app that shows the game blocks it, as the Claude app does), touch steers and a note under the switch says why. Tap to launch, go prone and flare. Drag the rope on screen for VG. In the helmet cam, hold a finger on the VARIO gauge to look at the vario on the bar; a tap mutes it.

**Controller:** any gamepad (SETTINGS > CONTROLLER sets it up, with button setup for controllers without the standard layout). Left stick flies the bar, right stick looks, A launches, goes prone and flares, X changes camera, Start pauses. LB / RB let the VG out or pull it on, a quarter per press. In the helmet cam, squeeze the trigger on the vario's side (LT left, RT right) to look at it: the further you squeeze, the closer you look. While flying, hold A for 2x speed, B for 5x and Y for 10x. TWIN STICK uses both sticks as your two hands on the bar. At the set-up area of a Full day: A goes to the ramp, hold X speeds up the day, B twice ends it, Y takes a glider out of the storage box in front of you, and B on the ramp goes back. The menus work with the controller too.

The in-game HOW TO FLY screen covers launching, ridge and thermal soaring, landing and VG.

## What's in the game

- **Career mode:** from the training hill to competitions. You live in a van by the set-up area, work, buy gliders and gear, and fly new places as you progress, ending in the Tour, a season against six rivals ([docs/VAN-HOME.md](docs/VAN-HOME.md), [docs/TOUR.md](docs/TOUR.md), [docs/TRAINING-HILLS.md](docs/TRAINING-HILLS.md)).
- **The Swiss Alps:** four launches over Interlaken and the Lauterbrunnen valley, in Custom flight and as a career trip ([docs/JUNGFRAU.md](docs/JUNGFRAU.md), [docs/ALPS-TRIP.md](docs/ALPS-TRIP.md)).
- **Aerotow** from the landing field at Lookout, behind a Dragonfly ([docs/AEROTOW.md](docs/AEROTOW.md)).
- **Florida, on DEV only:** flatland flying by aerotow over the Green Swamp ([docs/FLORIDA.md](docs/FLORIDA.md)).
- **Simulator** (`index.html`): Lookout and Henson's Gap, both on real terrain and map data. The USA card offers COMPETITION (multi-day competitions with their own page; a crash can cost days: a broken tube 1, an injury 3, and a destroyed glider ends it, `SW.RECOVERY_DAYS` in `src/modes/comp.js`) or CUSTOM FLIGHT (site, flight type, task, glider and wind). Flight types: free flight, freestyle and cross-country tasks in a sport and an open class, flown against other pilots; free flight and freestyle can start from launch or on aerotow. Also highlights and flight analysis.
- **Daily flying, the Daily comp and the Wingman Weekend** (Lookout): one day from sunrise to sunset, five in a row against five other pilots, or three against ten where your best flight of each day counts, flight after flight, with a set-up area at the cliff where you wait and speed up the day ([docs/DAILY-FLYING.md](docs/DAILY-FLYING.md), [docs/FULL-DAY.md](docs/FULL-DAY.md)).
- **Dev option:** watching the other pilots (WATCH button or V) in cross-country flights, switched on at DEV > Watch other pilots (`src/modes/spectate.js`).
- **Race, on DEV only:** the Cloudland run, 20 gates down Lookout Mountain with medals and a ghost (`src/world/worlds/lookout-course.js`, `src/modes/race.js`).
- **Golden Hour:** an arcade mode of its own, the GOLDEN HOUR tab on the home page. You start in the air late in the afternoon and race the sunset along a line of lights, on seven courses (`src/golden/`; [docs/GOLDEN-HOUR.md](docs/GOLDEN-HOUR.md)).
- **Scenic Route, on DEV only:** the calm mode, the SCENIC ROUTE button on the DEV screen. A slow day in the sky in six legs: you pick where to glide next, the glider flies there, and what you find goes into a journal (`src/scenic/`; [docs/SCENIC-ROUTE.md](docs/SCENIC-ROUTE.md)).
- **Switched off:** the older Lookout race to Covenant College (`raceOff` in `lookout.js`). The Milk Run, a dev-only task between the two sites, was removed in Build 484 ([docs/SIZE-REPORT-484.md](docs/SIZE-REPORT-484.md) says how to put it back).
- **Gliders:** Wills Wing Falcon 4 170 and Sport 3 155, Moyes Malibu 2 166 ([docs/MALIBU.md](docs/MALIBU.md)), Gecko 155 ([docs/GECKO.md](docs/GECKO.md)) and Litespeed RX 4, Wills Wing T3 144 ([docs/T3.md](docs/T3.md)). The Arcade has its own Stunt Wing.
- **Arcade** (`arcade/`): the original game (Birg, Streif, Mystery Park), kept as it was. Where it plays the same as the Simulator it loads the Simulator's own files (`arcade/index.html` lists them), so a change to one of those shows in both. Its saves are its own. **Work on the Simulator must not change the Arcade** (the owner, 2026-12-26: "Basically none of our changes should"): it plays and looks as it does on `main`. Before you edit a file it loads, look for a way that leaves that file alone; `npm run arcade` compares it with `main` and fails when it differs.

## Project layout

```
index.html            Simulator entry page; scripts load in a fixed order (see the comment in the file)
src/app/              main loop, run state, shared helpers, build stamp (version.js)
src/sim/              flight model, launch, landing, wingovers, VG, wind, how a thermal holds you while you circle in it (coring.js), the finer bar, the held circle and the return to a slower speed at 10x and 20x (fast-time.js), scoring, what the instrument works out (flight-computer.js), the time of day (day.js), its wind (day-wind.js), launching with that from behind (tail-launch.js) and its lift (day-lift.js), and how one day differs from the next (day-weather.js), the temperature (temperature.js) and a pilot who gets cold (cold.js) or tired (tired.js)
src/input/            keyboard, mouse, touch, tilt and gamepad
src/render/           camera, glider model, effects, the graphics levels (gfx.js) and the separate graphics settings (gfx-options.js), how
                      the near clouds are drawn (cloud-puffs.js), your shadow and its rainbow rings on the clouds (glory.js) and on the morning fog (fog-glory.js), the sun, the light and the sky of a full day (day-light.js, day-sky.js) and the mountains' shadows (hill-shade.js) and the morning fog (valley-fog.js) in it, the instrument on the bar and its screen (vario.js, vario-screen.js), the VG rope (vg-rope.js)
src/world/            terrain engine, ridge lift, trees, birds, which clouds are drawn near the camera (cloud-detail.js), when the mountains throw their shadows (hill-shadows.js)
src/world/worlds/     each site, what the sites share (site-parts.js: ground and building helpers, site-air.js: thermals and clouds,
                      joined.js: the valley between them, valley-thermals.js), and *-data.js files with terrain height and land cover
src/modes/            cross-country, competition, freestyle, daily flying (full-day.js, day-rivals.js), career mode (career.js: its rules, tour.js: its season of competitions, docs/TOUR.md, career-tasks.js, aero-pilots.js), rivals, spectate, highlights, photos and recordings (clips.js)
src/ui/               menus, HUD, the full day's set-up area (setup-area.js), walking there (setup-walk.js) and its storage boxes (glider-boxes.js), career mode's cards, shop and logbook (career-ui.js, career-cards.js), settings, analysis, loading screen, styles (journal.css: the field notebook skin over the others, loaded last, and journal.js, which scales it up on a desktop and turns its pages; base.css: the look shared with the Arcade, styles.css: the
                      simulator's own, flight-hud.css for flight and walking, hud-phone.css for phone menus and analysis); pictures/ holds the phone menu's still picture
src/workshop/         the garage where you set up your glider: door.js opens it, the rest is loaded on the first visit (room, light, glider, camera, card rack)
src/scenes/           scenes to watch, not to fly: the great flying day at Lookout that opens a new career (great-day.js), its scripted flights (show-flights.js), and Dusty in person (dusty.js)
src/golden/           Golden Hour, the race against the sunset: rules, courses, the helping hand, its HUD and what it draws (fx/); docs/GOLDEN-HOUR.md
src/scenic/           Scenic Route, the calm mode: rules, the route, the journal, its HUD and what it draws (fx/); docs/SCENIC-ROUTE.md
src/services/         online.js (the shared scoreboard, its server is tools/scores/); career-link.js (one career on several devices, its server is tools/careers/); scoreboard.js (the older one of the claude.ai artifact viewer); clip-store.js keeps the photos and recordings in the browser
src/dev/              dev tools, hidden unless dev mode is on; hud-sizes.html shows the HUD at the sizes of real phones
src/testdrive/        DEV only, temporary: the TEST CHANGES list that steps through new changes (docs/DEV-ONLY.md)
src/icons/            the game's icon: icon.svg is the drawing, the PNG sizes are made from it; manifest.webmanifest names the home screen shortcut
arcade/               the Arcade: only what differs from the simulator
tools/scores/         the shared scoreboard's server: a Cloudflare Worker and its database
tools/careers/        the shared careers' server, the same way
tools/check.mjs       syntax check for every script (also run by CI)
tools/make-icons.cjs  makes the PNG icons from src/icons/icon.svg
tools/make-site-cards.cjs  writes the sites' summary for the phone menu (src/world/worlds/site-cards.js)
tools/pack-map-data.cjs  packs the map grids into the data files, and checks them
tools/make-glory-table.mjs  works out the colours of the pilot's glory
tools/make-workshop-light.cjs  works out the light in the workshop's garage (src/workshop/room-light.bin)
tests/                smoke, controls, steering and phone menu tests, golden data; tests/playtest/ flies the game and saves pictures
```

The scripts are classic `<script>` tags that share one global scope, so their order in `index.html` matters. There is no bundler yet.

## Working on it

- `node tools/check.mjs` checks every script for syntax errors.
- `npm install`, then `npm run smoke` loads the whole page headless in Node (stubbed browser, real three.js) and flies a launch on each glider; `npm run controls` flies scripted bar inputs and compares them with `tests/golden/controls.json` (add `-- --update` after a deliberate feel change).
- `npm run roll` checks how much roll the bar has at each airspeed, on every glider.
- `npm run top-speed` checks that no dive passes a glider's never-exceed speed or its steepest nose-down angle.
- `npm run pull-in` checks that a light pull on the bar adds a little speed without dropping the nose, on every glider and by touch.
- `npm run race-course` flies the race course at Lookout from top to bottom and checks that the woods outside its lane are untouched.
- `npm run swoops` eases a full dive by touch on every glider, and dives at slopes, trees, roofs and cables: just clipping one is skimmed, head on is a crash.
- `npm run dev-switches` checks that Show thermals and Show ridge lift draw the lift on the DEV page, on a phone and a computer.
- `npm run cliff` checks Lookout's real cliffs: the ground against the lidar, what is drawn against what you hit, the joins, the woods and the ridge lift (docs/CLIFFS.md).
- `npm run day` checks that the full summer day's clock says what docs/FULL-DAY.md promises, and that every other flight stays at midday.
- `npm run arcade` flies each of the Arcade's worlds and compares the flight, the light and the picture's settings with those on `main` (tests/golden/arcade.json).
- `npm run day-weather` draws 20,000 Full days and checks how often the wind turns off the launch and the clouds over-develop, and what both do to a launch, the lift and the light.
- `npm run temperature` checks the temperature of a Full day, how much of its weather report is right, what the cold does to a career pilot, and the warm clothes in the shop.
- `npm run day-wind` measures the wind of a Full day by the hour, at launch and at the landing field, for every wind pick.
- `npm run tail-launch` flies some 250 launches with the wind from behind on every glider and checks that 2 mph is a risk and 6 mph hopeless.
- `npm run day-lift` counts the clouds of a Full day by the hour and has a test pilot climb in its thermals and in the evening's glass-off.
- `npm run day-fog` checks where the morning fog of a Full day lies by the hour, how much of it a day gets, and that no other flight has any.
- `npm run wingman` plays a Wingman Weekend: what a flight is worth, the ten pilots who launch with you, the tasks and the trophies.
- `npm run daily` plays Daily flying and five days of the Daily comp: the wind's bell curve, repairs, the analyses and the other pilots.
- `npm run glider-boxes` clicks the storage boxes at the set-up area: three gliders set up at once, which one you fly, what is kept with the day, walking round them, competitions, and career saves with one glider, three and more.
- `npm run great-day` watches the great flying day: Dusty's hello that waits for you, how close the stunt pilot passes the ramp, the trees and the others, the loop and the flight straight out, how the three pilots hang and two of them crab, that the wind is heard only with the swoop, that the view stays calm and keeps him in the picture on a wide and an upright screen, that everything is put back afterwards, and that a new career opens with it, once.
- `npm run workshop` opens the workshop from the home page, the shop and career mode, picks every card on every glider, and checks what is kept, what flies differently and what has to be bought.
- `npm run full-day` plays a Full day through on a phone's page: the set-up area and its buttons, the clock's paces, flights that count and flights that don't, the end of the day, what is kept between visits, the sun and its light at every hour, and the mountains' shadows against the sun's own rays. It also runs the Arcade for a moment, which shares some of those files.
- `npm run tree-air` checks that the leaves on Ultra and Max show the lift that is really there, and that the flight is the same with and without them (docs/PHYSICS.md, section 4).
- `npm run cloud-lift` measures the air round the clouds at both sites (docs/CLOUDS.md).
- `npm run hensons` checks Henson's Gap: that you can walk round the set-up area, that no tree stands where a glider does, that the final glides are clear, and its own career tasks.
- `npm run launch-line` checks the other pilots' gliders at the set-up area, their walk along the road to the line for the ramp, that nobody walks through anybody and that you can get round them.
- `npm run rival-circles` measures the other pilots' circles: on the middle of the thermal in every wind, and drawn evenly at 5x, 10x and 20x.
- `npm run fast-time` flies at 10x and 20x: small corrections, full circles, a held turn that takes the speed down, circles in a thermal that go on, back to 1x in time to save a crash, and a steady chase view.
- `npm run game-speed` checks that a second is 100% to 200% of a second of flight at every sim speed button, that no step is too long, and that the launch run and the pause keep real time.
- `npm run coring` circles in thermals at both sites, in every wind and at every sim speed, and checks that they hold you.
- `npm run glory` checks the pilot's glory and the DEV start 7,500 ft over launch (docs/CLOUDS.md).
- `npm run follow-cam` checks that the chase cam keeps the glider and the pilot in the middle of the picture while you look around, in the air, over trees, on the ramp and on landing.
- `npm run graphics` sets each of the graphics settings on a phone and a computer, checks what it changes, and that a frame rate limit leaves the flight the same.
- `npm run vario` checks the instrument, its thermal assistant and the VG rope at both sites (docs/VARIO.md).
- `npm run controller` checks that a stick thrown over rolls the wing no faster than a thumb can follow, off the launch and in flight.
- `npm run steering` checks that only the picked one of tilt and touch flies the glider, in the Simulator and the Arcade (made-up fingers and tilt readings, no packages needed).
- `npm run tilt-lessons` flies training hill lessons on tilt, as a new pilot with a phone in hand would (made-up readings).
- `npm run editor` checks that the level editor still works with this build ([level-editor/README.md](level-editor/README.md)).
- `npm run monkey-bar` checks the monkey bar position: its flat rolls, how long the bar can be held in or out, the points, the pilot's pose, and where it is offered.
- `npm run alpha` checks the training glider: how it glides and turns, that nothing stalls it, that pilots stay upright at the training hills, and that it is offered only there.
- `npm run wing-shape` checks the wings of the Sport 3, the Gecko, the Litespeed RX and the T3: span and area against the makers' numbers, a closed shape, and that the better the glider the tighter its sail and the calmer its back edge.
- `npm run airframe` checks the Falcon's single surface wing: which gliders show the open frame, that it hangs clear of the cloth, and that a wreck folds it.
- `npm run hills` checks the training hills: the ground against the lidar, both launches, the site loaded without the others and beside them (docs/TRAINING-HILLS.md).
- `npm run phone-menu` presses through the phone's menus with no world behind them, launches both sites, quits, breaks the download, and flies a 14-day competition over its change of site.
- `node tests/golden-courses.cjs` flies each Golden Hour course with the mode's own bot and says how much daylight was left; `node tests/scenic.cjs` plays a whole Scenic Route day in a real browser (needs Playwright). Neither is in the GitHub check: run them after a change to the flight model, to the modes, or to the maps they fly on.
- Play every new build before handing it over: [tests/playtest/PLAYTEST.md](tests/playtest/PLAYTEST.md) flies it in Node and saves pictures to look at (`look.cjs` for every build, plus a short script for the new feature).
- Before a pilot build: run [docs/SMOKE-TEST.md](docs/SMOKE-TEST.md), measure with [docs/PERFORMANCE.md](docs/PERFORMANCE.md), send [docs/PILOT-NOTE.md](docs/PILOT-NOTE.md).
- Work is tracked on a private board; [BACKLOG.md](BACKLOG.md) is a snapshot from 2026-12-21 and is no longer updated. Issue and PR templates are in `.github/`.
- Bump the build in `src/app/version.js` with each build you share, and add it to CHANGELOG.md.

## Branches

- `main` is production: what https://sinkorsoar.com/ runs. Each release is one commit with a version number, major.minor.patch (since v1.1.0; build numbers ending in `r` before): a fix raises the patch, new things to play the minor, and the owner says when the major goes up. DEV keeps its plain build numbers, and CHANGELOG.md says which DEV build a version holds.
- `dev` is the DEV build that is tested before release, at https://sinkorsoar.com/dev/: one commit per DEV build (466, 467, ...). It may hold unfinished work.
- A DEV build reaches production only when it has been tried and approved: its changes are brought onto `main` as one release commit, with the production switches below, the version in `src/app/version.js` (a string without the v, `'1.1.0'`) and a CHANGELOG entry.
- What stays on DEV and why: [docs/DEV-ONLY.md](docs/DEV-ONLY.md). The next release's draft notes: [docs/RELEASE-NEXT.md](docs/RELEASE-NEXT.md).
- Switches that differ on purpose: `dev`'s `index.html` also sets `thermalFallout`, `florida`, `raceCourse` and `scenic` in `SW_FEATURES` (docs/DEV-ONLY.md), and its page title ends in DEV. Lookout race mode is off on both (`raceOff` in `lookout.js`). Dev panels show only in dev mode on both.

## Writing code here

Every file should be readable by someone new to the project: see [docs/CODE-STANDARD.md](docs/CODE-STANDARD.md). How the flight works and which numbers to change: [docs/PHYSICS.md](docs/PHYSICS.md) and the tuning guide above `GLIDERS` in `src/config/gliders.js`. How the clouds work, what they cost and how to tune them: [docs/CLOUDS.md](docs/CLOUDS.md). The instrument on the bar, its thermal assistant and the VG rope: [docs/VARIO.md](docs/VARIO.md). What flies the glider for you or speeds up time by itself, and where: [docs/EASY-SOARING.md](docs/EASY-SOARING.md) (tests: `npm run easy-soaring`, `npm run cine-cam`). Why some numbers are what they are (dated play-test notes moved out of the comments): [docs/DESIGN-NOTES.md](docs/DESIGN-NOTES.md). More detail on releases and testing: [docs/SMOKE-TEST.md](docs/SMOKE-TEST.md), [docs/PERFORMANCE.md](docs/PERFORMANCE.md).

## Saved data

Settings and bests are kept in the browser's localStorage under keys that start with `groundhorny.`; competitions under `comp.*` keys (listed at the top of `src/modes/comp.js`). Clearing site data resets them. The test copy under `/dev/` shares the browser's storage with the game, so `src/app/dev-site.js` puts `dev:` in front of every key it uses: neither copy sees the other's saves.

## License

The game code is MIT. See [LICENSE](LICENSE). The open map data in `src/world/worlds/open-data/` keeps its own licenses (including ODbL 1.0); see `LICENSE-DATA.md` in that folder.
