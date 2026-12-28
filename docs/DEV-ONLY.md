# What stays on DEV

`dev` holds everything in the next release plus a few things that are kept off production on purpose. This page lists those, and why.
When a release is made from `dev` (README, Branches), each item below is left out of `main` or switched off there.

| What | Where | Why it stays on DEV | What would move it to production |
|---|---|---|---|
| Rougher fall out of a thermal (SOS-170: bumps and a short nose drop when circling out of a thermal, for you and the other pilots) | `index.html`: `SW_FEATURES.thermalFallout = true` on `dev`, absent on `main` (`SW.FEAT.thermalFallout`, `src/util/util.js`; the code is `FALLOUT` in `src/sim/wind.js` and `fallOut` in `src/modes/rivals.js`) | The owner wants to test it first (2026-12-22: "That needs to be tested"). Off, thermals fly as in Build 476 | The owner has flown it on DEV and says it can ship |
| Full day at Lookout (SOS-201: the flight types Daily flying, Daily comp and Wingman Weekend, docs/DAILY-FLYING.md) | `index.html`: `SW_FEATURES.fullDay = true` on `dev`, absent on `main` (`SW.FEAT.fullDay`, `src/sim/day.js`; the code is `src/modes/full-day.js`, `src/modes/day-rivals.js` (with `R.free` in `src/modes/rivals.js`), `src/modes/wingman.js`, `src/ui/trophies.js`, `src/ui/setup-area.js`, `src/sim/day-wind.js`, `src/sim/tail-launch.js`, `src/sim/day-lift.js`, `src/render/day-light.js`, `src/render/day-sky.js`, `src/render/hill-shade.js`, `src/render/valley-fog.js`, `src/render/fog-glory.js`, `src/render/ultra/fog.js` and `src/world/hill-shadows.js`) | It is being built in ten steps (docs/FULL-DAY.md): the clock runs and the sun, the light, the sky, the mountains' shadows, the wind, the lift, the clouds and the fog follow it. Left: phones | The last step is built, and the owner has flown it and says it can ship |
| The training hills (SOS-203: a site of its own for lessons, docs/TRAINING-HILLS.md) | `index.html`: `SW_FEATURES.trainingHills = true` on `dev`, absent on `main` (`SW.FEAT.trainingHills`, `src/util/util.js`; the code is `src/world/worlds/hills.js`, `hills-ground.js` and `open-data/hills-detail.js`; switched off, the site is not listed and its files are not loaded) | It is being built step by step: so far only the ground | The lessons are built, and the owner says it can ship |
| Balancing before the launch run (docs/LAUNCH-PLAN.md: the nose and the wings are held with the bar from the moment you stand on launch) | `index.html`: `SW_FEATURES.launchStance = true` on `dev`, absent on `main` (`SW.FEAT.launchStance`, `src/util/util.js`; the code is `src/sim/launch-stance.js` and its calls in `src/sim/launch.js`, `src/sim/flight.js` and `src/input/devices.js`). Off, the launch is that of Build 546 | It is being built in four steps; the first two are done. The help picture and the lessons' help come next | The owner has flown it and says it can ship |
| Page title "Sink or Soar DEV" | `index.html` `<title>` | Tells the two pages apart | Never: production keeps "Sink or Soar" |

The Milk Run used to stand here. It was removed in Build 484 (docs/SIZE-REPORT-484.md), and from production with 494r.

On both branches:

- Dev panels (DEV screen, lift viewer, dev starts) show only with dev mode on. On the DEV page (a plain build number) it is always on; on production five taps on the title switch it. Show thermals and Show ridge lift are DEV screen switches only (since DEV 476; before, every player had them in SETTINGS and the pause menu), and the lift is drawn only with dev mode on. The CLOUDS row (which cloud look, and how much low cloud: docs/CLOUDS.md) is a DEV screen switch as well; players get AUTO. So are the panels of buttons that move the helmet cam (DEV > CAMERA) and the instrument on the bar (DEV > VARIO: docs/VARIO.md). Watch other pilots (the WATCH button and V) is a DEV screen switch too, off by default (since DEV 482; before, every player had it in cross-country flights).
- Lookout race mode is off (`raceOff` in `src/world/worlds/lookout.js`, backlog SOS-47).
- The control rework (Epic 4) is paused; nothing of it is on either branch beyond what production already has.

Tools that live in the repo but are not part of the game: `tests/` (smoke, controls, and `tests/playtest`, which flies the game in Node and saves pictures). They ship with the repo on both branches and change nothing for players.
