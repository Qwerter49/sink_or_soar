# What stays on DEV

`dev` holds everything in the next release plus a few things that are kept off production on purpose. This page lists those, and why.
When a release is made from `dev` (README, Branches), each item below is left out of `main` or switched off there.

| What | Where | Why it stays on DEV | What would move it to production |
|---|---|---|---|
| Graphics level picker (phone, PC low, PC high, PC high + effects, PC ultra, PC max) | `index.html` start-up script (`groundhorny.gfxDev`) and DEV > GRAPHICS LEVEL (`src/dev/dev-screen.js`) | A test: how each level runs on a phone (backlog SOS-152, 30 fps or better is the goal). Not a player setting yet | Frame rates from real phones, then a decision on which levels players get |
| Rougher fall out of a thermal (SOS-170: bumps and a short nose drop when circling out of a thermal, for you and the other pilots) | `index.html`: `SW_FEATURES.thermalFallout = true` on `dev`, absent on `main` (`SW.FEAT.thermalFallout`, `src/util/util.js`; the code is `FALLOUT` in `src/sim/wind.js` and `fallOut` in `src/modes/rivals.js`) | The owner wants to test it first (2026-12-22: "That needs to be tested"). Off, thermals fly as in Build 476 | The owner has flown it on DEV and says it can ship |
| Page title "Sink or Soar DEV" | `index.html` `<title>` | Tells the two pages apart | Never: production keeps "Sink or Soar" |

The Milk Run used to stand here. It was removed in Build 484 (docs/SIZE-REPORT-484.md), and from production with 494r.

On both branches:

- Dev panels (DEV screen, lift viewer, dev starts) show only with dev mode on. On the DEV page (a plain build number) it is always on; on production five taps on the title switch it. Show thermals and Show ridge lift are DEV screen switches only (since DEV 476; before, every player had them in SETTINGS and the pause menu), and the lift is drawn only with dev mode on. The CLOUDS row (which cloud look, and how much low cloud: docs/CLOUDS.md) is a DEV screen switch as well; players get AUTO. So are the panels of buttons that move the helmet cam (DEV > CAMERA) and the instrument on the bar (DEV > VARIO: docs/VARIO.md). Watch other pilots (the WATCH button and V) is a DEV screen switch too, off by default (since DEV 482; before, every player had it in cross-country flights).
- Lookout race mode is off (`raceOff` in `src/world/worlds/lookout.js`, backlog SOS-47).
- The control rework (Epic 4) is paused; nothing of it is on either branch beyond what production already has.

Tools that live in the repo but are not part of the game: `tests/` (smoke, controls, and `tests/playtest`, which flies the game in Node and saves pictures). They ship with the repo on both branches and change nothing for players.
