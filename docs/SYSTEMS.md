# Where things are

One line per system: the files, then the doc with the details. Paths are under `src/` unless they say otherwise. Each file
opens with a header comment that says what it is for and what uses it, so read that before the file.

Start-up: `index.html` (load order and the `SW_FEATURES` switches, near the end), `app/main-loop.js` (the frame),
`app/run-state.js` (the game's states). README.md, "How it fits together", walks through it.

## Flying
| System | Files | Details |
| --- | --- | --- |
| Flight model, gliders | `sim/flight.js`, `sim/flight-state.js`, `config/gliders.js` | docs/PHYSICS.md; tuning guide above `GLIDERS` |
| Launch | `sim/launch.js`, `sim/launch-stance.js`, `sim/tail-launch.js`; gone wrong: `sim/launch-trouble.js`, `render/launch-fall.js` | docs/LAUNCH-PLAN.md; launches that go wrong, and launches on a slope: docs/LAUNCH-OUTCOMES.md |
| Landing, crashes, break-up | `sim/landing.js`, `sim/collision.js`, `sim/breakup.js`, `render/crash-fx.js`; the fall after a hit in the air: `render/crash-fall.js` | pictures: `tests/playtest/crash-fall.cjs` |
| Wingovers, loops, monkey bar, swoops, snap push-out | `sim/wingover.js`, `sim/tricks.js`, `sim/monkey-bar.js`, `sim/swoop-assist.js`, `sim/snap-push.js`, `modes/freestyle.js` | |
| Aerotow | `sim/aerotow.js`, `render/tow-plane.js`, `render/tow-cart.js` | docs/AEROTOW.md |
| Assists, 10x/20x | `app/tryouts.js`, `sim/coring.js`, `sim/thermal-ride.js`, `sim/glide-cruise.js`, `sim/fast-time.js`, `sim/autopilot.js` | docs/EASY-SOARING.md |
| Wind, ridge and thermal lift | `sim/wind.js`, `world/ridge-lift.js`, `world/worlds/site-air.js`, `world/worlds/valley-thermals.js` | docs/PHYSICS.md |
| The full day: clock, weather, cold | `sim/day*.js`, `sim/temperature.js`, `modes/forecast.js`, `render/day-*.js` | docs/FULL-DAY.md |

## Places
| System | Files | Details |
| --- | --- | --- |
| Terrain engine | `world/engine-world.js`, `world/terrain-tiles.js`, `world/world-files.js`, `util/unpack.js`, `util/away.js` (workers) | docs/HOSTING-AND-STORAGE.md: how a launch is made fast |
| Lookout | `world/worlds/lookout*.js` | docs/CLIFFS.md; Point Park and the town (`lookout-point*.js`, `tools/point/`): docs/POINT-PARK.md |
| Henson's Gap | `world/worlds/hensons*.js`, the cliff in `lookout-cliff.js` | docs/CLIFFS.md |
| Training hills | `world/worlds/hills*.js`, `modes/lessons.js`, `sim/hill-flight.js` | docs/TRAINING-HILLS.md, docs/TUTORIAL-PLAN.md |
| Swiss Alps | `world/worlds/jungfrau*.js`, `tools/jungfrau/` | docs/JUNGFRAU.md, docs/JUNGFRAU-MAX.md |
| Florida (DEV only) | `world/worlds/florida*.js`, `tools/florida/` | docs/FLORIDA.md |
| Rio de Janeiro (DEV only) | `world/worlds/rio*.js`, `tools/rio/` | docs/RIO.md |
| Moab, Utah (DEV only) | `world/worlds/moab*.js`, `tools/moab/` | docs/MOAB.md |
| Wilson Arch, on the Moab map (DEV only) | `world/worlds/wilson*.js` | docs/MOAB.md, "Wilson Arch" |
| The Dolomites (DEV only) | `world/worlds/dolomites*.js`, `tools/dolomites/` | docs/DOLOMITES.md |
| Valle de Bravo (DEV only) | `world/worlds/valle*.js`, `tools/valle/` | docs/VALLE.md |
| **Maps made by the map maker**: Point of the Mountain, Utah (DEV only) | the recipe `world/worlds/made/<map>.js`; `world/worlds/made-*.js`, `tools/mapmaker/` | docs/MAP-MAKER.md: how to add a place |
| After changing a site's texts or courses | `npm run site-cards` writes `world/worlds/site-cards.js` and the plan for the trees, `tree-plan-data.js` | |

## Career and competitions
| System | Files | Details |
| --- | --- | --- |
| Career rules, money, gates | `modes/career.js` | |
| Career cards, shop, logbook | `ui/career-ui.js`, `ui/career-cards.js` | |
| Tasks, discovery, weather days | `modes/career-tasks.js`, `modes/discovery.js`, `modes/career-weather.js` | |
| Swiss trip | `modes/career-alps.js`, `ui/career-alps-ui.js`, `ui/alps-guide.js` | docs/ALPS-TRIP.md |
| Rio trip (DEV only) | `modes/career-rio.js`, `ui/career-rio-ui.js`, `world/worlds/rio-career.js` | docs/RIO.md, "In career mode" |
| Moab trip (DEV only) | `modes/career-moab.js`, `ui/career-moab-ui.js`, `world/worlds/moab-career.js` | docs/MOAB.md, "In career mode" |
| Valle de Bravo trip and the El Peñón Classic Race (DEV only) | `modes/career-valle.js`, `ui/career-valle-ui.js`, `world/worlds/valle-career.js` | docs/VALLE.md, "In career mode" |
| Dolomites trip, with two launches (DEV only) | `modes/career-dolomites.js`, `ui/career-dolomites-ui.js`, `world/worlds/dolomites-career.js` | docs/DOLOMITES.md, "In career mode" |
| The Tour (seasons, rivals) | `modes/tour.js`, `ui/tour-ui.js`, `ui/rival-words.js` | docs/TOUR.md |
| Van, set-up area, walking, boxes | `ui/van-home.js`, `ui/setup-*.js`, `ui/glider-boxes.js`, `render/setup-*.js` | docs/VAN-HOME.md |
| What is for sale at Lookout | `ui/setup-shop.js`, the gear's models `render/shop-gear.js`, tags `ui/setup-tags.js` | docs/ASSETS.md, "Pictures in the shop" |
| Every career dialog in its order | `modes/career.js` (`CARDS`) | docs/CAREER-TIMELINE.md |
| Talking characters, first flights | `ui/talk.js`, `ui/talk-words.js`, `ui/flight-talk.js`, `sim/school-ferry.js`, `ui/chalk-*.js` | |
| Competitions and full-day flight types | `modes/comp.js`, `modes/full-day.js`, `modes/wingman.js`, `modes/xc.js` | docs/DAILY-FLYING.md |
| Other pilots | `modes/rivals.js`, `modes/day-rivals.js`, `modes/launch-line.js`, `modes/pilot-gliders.js`, `modes/*-pilots.js` | |

## Looks and sound
| System | Files | Details |
| --- | --- | --- |
| Glider and pilot model | `render/glider-model.js`, `render/pilot-pose.js`, `render/airframe.js`, `render/sails.js` | docs/PILOT-POSE.md, docs/ASSETS.md, docs/GECKO.md, MALIBU.md, T3.md |
| Workshop | `workshop/`, `config/glider-setup.js`, `render/sail-paint.js`, `render/sail-layouts.js` | |
| Cameras | `render/camera.js`, `render/*-cam.js`, fast turns and their blur `render/turn-view.js` | docs/TURN-VIEW.md |
| Graphics levels and settings | `render/gfx.js`, `render/gfx-options.js`, `render/ultra/` (Ultra and Max) | docs/PERFORMANCE.md, docs/MAX-PLAN.md, docs/MAX-LOAD.md (what Max asks of the card), docs/REFACTOR-PLAN.md (what runs badly, ranked) |
| Clouds | `render/cloud-*.js`, `world/cloud-*.js`, `render/glory.js` | docs/CLOUDS.md |
| Instrument and VG rope | `render/vario.js`, `render/vario-screen.js`, `render/vg-rope.js` | docs/VARIO.md |
| Menus and HUD | `ui/menus.js`, `ui/journal.*`, `ui/hud.js`, `ui/flight-hud.css`, `ui/analysis.js` | |
| Sound and music | `audio/` | [MUSIC-UPLOADS.md](MUSIC-UPLOADS.md) (new songs) |
| Scenes (dream, great day) | `scenes/` | |

## Other
| System | Files | Details |
| --- | --- | --- |
| Input (keys, touch, tilt, controller) | `input/` | |
| Golden Hour | `golden/` | docs/GOLDEN-HOUR.md |
| Scenic Route (DEV only) | `scenic/`, `audio/calm-sound.js` | docs/SCENIC-ROUTE.md |
| Cloudland race (DEV only) | `modes/race.js`, `world/worlds/lookout-course.js` | |
| Speed races (DEV only): Saslong, the Notch in the Dolomites; Lauberhorn, Inferno in the Swiss Alps | `world/worlds/speed-course.js` (what they share), `dolomites-races.js`, `jungfrau-races.js` (the courses), `modes/race.js` (races for time) | docs/DOLOMITES.md and docs/JUNGFRAU.md, "The speed races" |
| Watching a real flight from an IGC file (DEV only) | `modes/igc-file.js`, `modes/igc-play.js`, `modes/igc-view.js`, `ui/igc.css` | [IGC-REPLAY.md](IGC-REPLAY.md) |
| Hosting, downloads, saves on the device | `util/kept-files.js`, `services/save-room.js`, `services/clip-store.js`, `tools/domain/` | [HOSTING-AND-STORAGE.md](HOSTING-AND-STORAGE.md) |
| Putting a build on dev | `tools/land.mjs`, `tools/side-by-side.mjs` for trial flights | [TESTING.md](TESTING.md) |
| Publishing | `tools/join-files.mjs`, `.github/workflows/pages.yml` | the script's header |
| Scoreboard, career linking | `services/`; servers in `tools/scores/`, `tools/careers/` (a push does not deploy them) | their READMEs |
| Web address | `tools/domain/`, `app/move.js` | tools/domain/README.md |
| DEV screen and test list | `dev/`, `testdrive/` | docs/DEV-ONLY.md |
| Arcade (keep as it is) | `../arcade/` (it also loads some files from `src/`) | |
| Level editor | `../level-editor/` | its README |
| Flying site guide for real pilots (PDF, real data only) | `../docs/site-guide/` | docs/site-guide/README.md |
