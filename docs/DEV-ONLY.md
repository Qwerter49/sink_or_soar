# What stays on DEV

`dev` holds everything in the next release plus a few things that are kept off production on purpose. This page lists those, and why.
When a release is made from `dev` (README, Branches), each item below is left out of `main` or switched off there.

| What | Where | Why it stays on DEV | What would move it to production |
|---|---|---|---|
| Rougher fall out of a thermal (SOS-170: bumps and a short nose drop when circling out of a thermal, for you and the other pilots) | `index.html`: `SW_FEATURES.thermalFallout = true` on `dev`, not set on `main` (`SW.FEAT.thermalFallout`, `src/util/util.js`; the code is `FALLOUT` in `src/sim/wind.js` and `fallOut` in `src/modes/rivals.js`) | The owner wants to test it first (2026-12-22: "That needs to be tested"). Off, thermals fly as in Build 476 | The owner has flown it on DEV and says it can ship |
| The shared scoreboard and the record of who has played (SOS-45) | `index.html`: `SW_FEATURES.online = true` on `dev`, not set on `main` (`SW.FEAT.online`; `src/services/online.js`, `tools/scores/`) | New; the owner has not tried it | The owner has tried it on DEV and says it can ship |
| The great flying day (a scene to watch at Lookout) | `src/scenes/`; its only button is on the DEV screen (`btnGreatDay`, SCENES) | Only the scene is built. It is meant to come before the training hills in career mode, which does not open it yet | The owner likes it, and career mode opens it: `SW.greatDay.open({ back })` |
| Photos, recording and MY CLIPS | DEV screen, RECORDING (`optClips`; saved as `clipsOn`, off unless switched on; `src/modes/clips.js`) | The owner made it a dev menu option (2026-12-30) | The owner says players get it: then the buttons and MY CLIPS show without the switch |
| The test menu: TEST CHANGES shows the new changes one at a time, on a copy of your saves (temporary) | `src/testdrive/`; two script tags near the top of `index.html` | A tool for confirming the changes on DEV | Never: it is removed once everything is confirmed (below) |
| Page title "Sink or Soar DEV" | `index.html` `<title>` | Tells the two pages apart | Never: production keeps "Sink or Soar" |

Career mode, the Full day at Lookout, the training hills and the balancing before the launch run went out with 567r, at the owner's word. They have no switches any more (Build 649); a release from an older `dev` than that needs them in `SW_FEATURES`.

The Milk Run used to stand here. It was removed in Build 484 (docs/SIZE-REPORT-484.md), and from production with 494r.

## Removing the test menu

Also to leave it off `main` in a release:

1. Delete the folder `src/testdrive/`.
2. In `index.html`, delete the comment "DEV only, temporary: the test menu" and the line of two `<script src="src/testdrive/...">` tags under it.
3. Delete its row in the table above, and this section.

Nothing else in the game knows about it. Marks left in a browser (`testdrive.results`) do no harm.

On both branches:

- Dev panels (DEV screen, lift viewer, dev starts) show only with dev mode on. On the DEV page (a plain build number) it is always on; on production five taps on the title switch it. Show thermals and Show ridge lift are DEV screen switches only (since DEV 476; before, every player had them in SETTINGS and the pause menu), and the lift is drawn only with dev mode on. The LOW CLOUD row (how much low cloud: docs/CLOUDS.md) is a DEV screen switch as well; players get what the day brings. So are the panels of buttons that move the helmet cam (DEV > CAMERA) and the instrument on the bar (DEV > VARIO: docs/VARIO.md). Watch other pilots (the WATCH button and V) is a DEV screen switch too, off by default (since DEV 482; before, every player had it in cross-country flights).
- Lookout race mode is off (`raceOff` in `src/world/worlds/lookout.js`, backlog SOS-47).
- The control rework (Epic 4) is paused; nothing of it is on either branch beyond what production already has.

Tools that live in the repo but are not part of the game: `tests/` (smoke, controls, and `tests/playtest`, which flies the game in Node and saves pictures). They ship with the repo on both branches and change nothing for players.
