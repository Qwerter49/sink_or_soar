# Sink or Soar

A 3D hang gliding game that runs in the browser. Soar real ridges at Lookout Mountain (Trenton, Georgia) and Henson's Gap, work thermals, and fly cross-country, competitions and freestyle on gliders modelled on real wings. The original gate-racing game (formerly Ground Horny) lives on as the Arcade.

The build in play is shown on the main menu and set in `src/app/version.js`; [CHANGELOG.md](CHANGELOG.md) lists every release.

## Run it

Play online: https://qwerter49.github.io/sink_or_soar/ (published from `main` by `.github/workflows/pages.yml` once GitHub Pages is turned on).

No build step and no install. The game is plain HTML, CSS and JavaScript; three.js r128 and fonts load from public CDNs, so you need an internet connection.

```bash
# from the repo folder, any static server works
python3 -m http.server 8000
# then open http://localhost:8000
```

Graphics are picked per device: full on PC, lighter on phones. Add `?gfx=full` or `?gfx=phone` to the address to choose by hand. The Arcade is at `arcade/index.html`, or press PLAY EUROPE on the main menu.

## Controls

**Keyboard and mouse**

| Action | Keys |
| --- | --- |
| Bank left / right | Left / Right arrow, or A / D |
| Pull in (faster) / push out (slower) | Down / Up arrow, or S / W (SETTINGS can flip this) |
| Start the launch run, go prone or upright, flare | Space or click |
| Variable geometry (VG), loose to full | T, Y, U, I, O |
| Camera | C |
| Pause | P or Esc |
| Watch other pilots | V |
| Look around | Drag the mouse |

**Phone:** tilt to steer (sideways to bank, forward or back to dive or climb), or drag on the screen if there is no tilt sensor. Tap to launch, go prone and flare. Drag the rope on screen for VG.

**Controller:** any gamepad (SETTINGS > CONTROLLER sets it up, with button setup for controllers without the standard layout). Left stick flies the bar, right stick looks, A launches, goes prone and flares, X changes camera, Start pauses. Hold LT / RT to let the VG out or pull it on; LB / RB move it a quarter. Hold A for 5x and B for 10x speed while flying. TWIN STICK uses both sticks as your two hands on the bar. The menus work with the controller too.

The in-game HOW TO FLY screen covers launching, ridge and thermal soaring, landing and VG.

## What's in the game

- **Simulator** (`index.html`): Lookout and Henson's Gap, both on real terrain and map data. The USA card offers COMPETITION (multi-day competitions with their own page) or CUSTOM FLIGHT (site, flight type, task, glider and wind). Flight types: free flight, freestyle and cross-country tasks in a sport and an open class, flown against other pilots; free flight and freestyle can start from launch or on aerotow. Also highlights, spectating and flight analysis.
- **Off in public builds:** the Milk Run (the joined map between the two sites; `SW.FEAT.milkRun`) and Lookout race mode.
- **Gliders:** Wills Wing Falcon 4 170, Sport 3 155, Litespeed RX 4, plus the arcade Stunt Wing.
- **Arcade** (`arcade/`): a frozen copy of the original game (Birg, Streif, Mystery Park). It shares no code or saved data with the Simulator.

## Project layout

```
index.html            Simulator entry page; scripts load in a fixed order (see the comment in the file)
src/app/              main loop, run state, shared helpers, build stamp (version.js)
src/sim/              flight model, launch, landing, wingovers, VG, wind, scoring
src/input/            keyboard, mouse, touch, tilt and gamepad
src/render/           camera, glider model, effects
src/world/            terrain engine, ridge lift, trees, birds
src/world/worlds/     each site; *-data.js files hold terrain height and texture data
src/modes/            cross-country, competition, freestyle, rivals, spectate, highlights
src/ui/               menus, HUD, settings, analysis, styles
src/services/         shared scoreboard (works only inside the claude.ai artifact viewer; offline elsewhere)
src/dev/              dev tools, hidden unless dev mode is on
arcade/               the frozen Arcade
tools/check.mjs       syntax check for every script (also run by CI)
```

The scripts are classic `<script>` tags that share one global scope, so their order in `index.html` matters. There is no bundler yet.

## Working on it

- `node tools/check.mjs` checks every script for syntax errors.
- `npm install`, then `npm run smoke` loads the whole page headless in Node (stubbed browser, real three.js) and flies a launch on each glider; `npm run controls` flies scripted bar inputs and compares them with `tests/golden/controls.json` (add `-- --update` after a deliberate feel change).
- Before a pilot build: run [docs/SMOKE-TEST.md](docs/SMOKE-TEST.md), measure with [docs/PERFORMANCE.md](docs/PERFORMANCE.md), send [docs/PILOT-NOTE.md](docs/PILOT-NOTE.md).
- Work is tracked on a private board; [BACKLOG.md](BACKLOG.md) is a snapshot from 2026-12-21 and is no longer updated. Issue and PR templates are in `.github/`.
- Bump the build in `src/app/version.js` with each build you share, and add it to CHANGELOG.md.

## Branches

- `main` is production: what the public page and GitHub Pages run. Each release is one commit with a build number ending in `r` (464.1r).
- `dev` is the DEV build that is tested before release: one commit per DEV build (466, 467, ...). It may hold unfinished work.
- A DEV build reaches production only when it has been tried and approved: its changes are brought onto `main` as one release commit, with the production switches below, an `r` build number in `src/app/version.js` and a CHANGELOG entry.
- Switches that differ on purpose: `dev`'s `index.html` sets `SW_FEATURES.milkRun = true` (the Milk Run is on there, off on `main`), and its page title ends in DEV. Lookout race mode is off on both (`raceOff` in `lookout.js`). Dev panels show only in dev mode on both.

## Saved data

Settings, bests and competition progress are kept in the browser's localStorage under keys that start with `groundhorny.`. Clearing site data resets them.

## License

The game code is MIT. See [LICENSE](LICENSE). The open map data in `src/world/worlds/open-data/` keeps its own licenses (including ODbL 1.0); see `LICENSE-DATA.md` in that folder.
