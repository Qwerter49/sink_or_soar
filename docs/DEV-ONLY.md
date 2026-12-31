# What stays on DEV

`dev` holds everything in the next release plus a few things that are kept off production on purpose. This page lists those, and why.
When a release is made from `dev` (README, Branches), each item below is left out of `main` or switched off there.

| What | Where | Why it stays on DEV | What would move it to production |
|---|---|---|---|
| Rougher fall out of a thermal (SOS-170: bumps and a short nose drop when circling out of a thermal, for you and the other pilots) | `index.html`: `SW_FEATURES.thermalFallout = true` on `dev`, not set on `main` (`SW.FEAT.thermalFallout`, `src/util/util.js`; the code is `FALLOUT` in `src/sim/wind.js` and `fallOut` in `src/modes/rivals.js`) | The owner wants to test it first (2026-12-22: "That needs to be tested"). Off, thermals fly as in Build 476 | The owner has flown it on DEV and says it can ship |
| Photos, recording and MY CLIPS | DEV screen, RECORDING (`optClips`; saved as `clipsOn`, off unless switched on; `src/modes/clips.js`) | The owner made it a dev menu option (2026-12-30) | The owner says players get it: then the buttons and MY CLIPS show without the switch |
| Henson’s Gap in career mode: a $100 membership after 20 flights, and days flown there with its own tasks and courses (`sitesOpen` in `src/modes/career.js`, `site: 'hensons'` in `src/modes/career-tasks.js`) | `index.html`: `SW_FEATURES.hensonsCareer = true` on `dev`, not set on `main` | A first version, not flown by the owner | The owner has flown a day there |
| Setting up your glider at the first set-up of each day, from the bag to ready to fly (`src/ui/setup-stages.js`, `src/render/setup-kit.js`) | `index.html`: `SW_FEATURES.setupStages = true` on `dev`, not set on `main` | New, not tried by the owner | The owner has set a glider up on DEV and says players get it |
| The van you live in, in career mode, where each day begins and everything but flying is decided (docs/VAN-HOME.md) | `index.html`: `SW_FEATURES.vanHome = true` on `dev`, not set on `main`. Off, there is no van and career mode has its buttons at the set-up area | New, not tried by the owner | The owner has lived in it and says players get it |
| Payment plans in career mode: half now and the rest by the day, over 7 days up to $500 and 28 above (`PLAN` in `src/modes/career.js`) | `index.html`: `SW_FEATURES.payPlans = true` on `dev`, not set on `main`. Off, no plan is offered; a plan already in a save is still charged | Not tried by the owner | The owner has bought something on a plan |
| The pilot name asked at the first start, and the record of each flight (`src/services/flight-log.js`) | `index.html`: `SW_FEATURES.flightLog = true` on `dev`, not set on `main`. The server (`tools/scores/`) takes records from either | Not tried by the owner | The owner has seen his own flights on the private page |
| The test menu: TEST CHANGES shows the new changes one at a time, on a copy of your saves (temporary) | `src/testdrive/`; two script tags near the top of `index.html` | A tool for confirming the changes on DEV | Never: it is removed once everything is confirmed (below) |
| Florida: Paradise Airsports and the Green Swamp (docs/FLORIDA.md: `src/world/worlds/florida*.js`, five tasks, an aerotow start) | `index.html`: `SW_FEATURES.florida = true` on `dev`, not set on `main`. Off, the site is not on the menu and its files are never loaded | A first version, not flown by the owner | The owner says so. It starts by aerotow, so `src/sim/aerotow.js` and the tug go with it |
| Page title "Sink or Soar DEV" | `index.html` `<title>` | Tells the two pages apart | Never: production keeps "Sink or Soar" |
| Aerotow from the field (docs/AEROTOW.md: the cart, the Dragonfly, the tow to 2,500 ft), and with it the north and south wind days of Daily flying and career mode's tows from flight 5 with Jordan, $10 and $20 (`hasTug` in `src/modes/full-day.js`, `towOpen` in `src/modes/career.js`) | `index.html`: `SW_FEATURES.aerotow = true` on `dev`, not set on `main` (`SW.aerotow.feat()`, `src/sim/aerotow.js`; the LAUNCH choice in `src/ui/menus.js`) | A first version, not flown by the owner | The owner has flown it, and the plan in docs/AEROTOW.md is done |
| The race down Lookout Mountain, the Cloudland run, and the lane through the woods it flies in (`src/world/worlds/lookout-course.js`, `src/modes/race.js`) | `index.html`: `SW_FEATURES.raceCourse = true` on `dev`, not set on `main` (`SW.race.on`). Off, the map is as before, to the tree | New, not flown by the owner | The owner has flown it and says players get it |
| One career on phone and computer: LINK A DEVICE in the main menu under More, TYPE A CODE on "Who are you?" (tools/careers/README.md) | `index.html`: `SW_FEATURES.careerLink = true` on `dev`, not set on `main` (`SW.careerLink.on()`, `src/services/career-link.js`) | New, and it replaces careers: the owner tries it first | The owner has linked a phone and a computer on DEV and says it can ship. The server keeps the game's careers and the DEV page's apart, and is already up |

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
- The older Lookout race, to Covenant College, is off (`raceOff` in `src/world/worlds/lookout.js`, backlog SOS-47).
- The control rework (Epic 4) is paused; nothing of it is on either branch beyond what production already has.

Tools that live in the repo but are not part of the game: `tests/` (smoke, controls, and `tests/playtest`, which flies the game in Node and saves pictures). They ship with the repo on both branches and change nothing for players.
