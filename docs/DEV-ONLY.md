# What stays on DEV

`dev` holds everything in the next release plus a few things that are kept off production on purpose. This page lists those, and why.
When a release is made from `dev` (README, Branches), each item below is left out of `main` or switched off there.

| What | Where | Why it stays on DEV | What would move it to production |
|---|---|---|---|
| Rougher fall out of a thermal (SOS-170: bumps and a short nose drop when circling out of a thermal, for you and the other pilots) | `index.html`: `SW_FEATURES.thermalFallout = true` on `dev`, not set on `main` (`SW.FEAT.thermalFallout`, `src/util/util.js`; the code is `FALLOUT` in `src/sim/wind.js` and `fallOut` in `src/modes/rivals.js`) | The owner wants to test it first (2026-12-22: "That needs to be tested"). Off, thermals fly as in Build 476 | The owner has flown it on DEV and says it can ship |
| Photos, recording and MY CLIPS | DEV screen, RECORDING (`optClips`; saved as `clipsOn`, off unless switched on; `src/modes/clips.js`) | The owner made it a dev menu option (2026-12-30) | The owner says players get it: then the buttons and MY CLIPS show without the switch |
| The test menu: TEST CHANGES shows the new changes one at a time, on a copy of your saves (temporary) | `src/testdrive/`; two script tags near the top of `index.html` | A tool for confirming the changes on DEV | Never: it is removed once everything is confirmed (below) |
| Golden Hour (docs/GOLDEN-HOUR.md: the race against the sunset, with its own start screen in front of the menu) | `index.html`: `SW_FEATURES.golden = true` on the branch `claude/project-thread-48jtlb` and on the try-out page (`dev-no-arcade`); not on `dev` or `main` (`SW.FEAT.golden`; `src/golden/`, `src/audio/golden-sound.js`) | A new mode built in one night (2026-12-31) for the owner to try; not played by a person yet | The owner says players get it |
| Scenic Route (the calm mode: a slow day in the sky in six legs, with a journal) | No switch: its scripts (`src/scenic/`, `src/audio/calm-sound.js`) are in `index.html` on the branch `claude/project-thread-48jtlb` and on the try-out page (`dev-no-arcade`) only; not on `dev` or `main`. It hooks into `src/app/main-loop.js`, `src/sim/launch.js` and `src/audio/music.js` | Built in one night (2026-12-31) beside Golden Hour for the owner to try; not played by a person yet | The owner says players get it; it then needs an `SW_FEATURES` switch like Golden Hour's |
| Page title "Sink or Soar DEV" | `index.html` `<title>` | Tells the two pages apart | Never: production keeps "Sink or Soar" |
| Aerotow from the field (docs/AEROTOW.md: the cart, the Dragonfly, the tow to 2,500 ft), and with it the north and south wind days of Daily flying and of career mode from flight 10, at $10 a tow (`hasTug` in `src/modes/full-day.js`) | `index.html`: `SW_FEATURES.aerotow = true` on `dev`, not set on `main` (`SW.aerotow.feat()`, `src/sim/aerotow.js`; the LAUNCH choice in `src/ui/menus.js`) | A first version, not flown by the owner | The owner has flown it, and the plan in docs/AEROTOW.md is done |
| The Jungfrau map: Mürren in the Swiss Alps, a launch deck on the lip of the Lauterbrunnen wall, on swisstopo lidar ground (docs/JUNGFRAU.md) | `index.html`: `SW_FEATURES.jungfrau = true` on `dev`, not set on `main`. Without it `src/world/world-files.js` leaves the site's files out and `src/world/worlds/site-cards.js` drops its card, so nothing of it is on the menu or downloaded | New on 2026-12-31 and not flown by the owner yet; only free flight, no clouds or thermals yet, not tried on a real phone | The owner has flown it and says players get it: then `jungfrau: true` goes into `main`'s `SW_FEATURES` line (or the switch is removed), and the ©swisstopo credit ships with it (`src/world/worlds/open-data/LICENSE-DATA.md`) |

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
