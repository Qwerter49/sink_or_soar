# Next release: draft notes

Draft for the next production release, made from `dev`. Production now: Build 483r (`main`). What it brought is in CHANGELOG.md.

## Waiting on DEV

- Build 484: about a quarter less game code and map data, a faster start and lighter frames, and the same game (docs/SIZE-REPORT-484.md). The Milk Run is gone.
- Build 486: the HUD, the prompts, the pause menu, the results and the flight analysis fit small phones, upright and sideways (`src/ui/hud-phone.css`, SOS-192). Computers and tablets look as before. After Build 488 also HUD SETTINGS and the narrowest phones.
- Build 487: new clouds, the full look on PC High and a light one on phones and PC Low (docs/CLOUDS.md). Before it ships: frame rates at cloud base from a real laptop and a real phone.
- After Build 489: cloud suck and lift beside the clouds (docs/CLOUDS.md). Before it ships: the owner flies it, and a competition or two with the other pilots.
- Build 491: the Max graphics level, picked by hand (docs/MAX-PLAN.md lists what is open before it ships).
- Build 488: the Ultra graphics level, which computers start on (`src/render/ultra/`, docs/PERFORMANCE.md). Before it ships: the frame rate on screen, and a weaker computer stepping down to High.
- Builds 492 and 493: the pilot's glory, your shadow and its rainbow rings on the clouds, on every graphics level (docs/CLOUDS.md), no titles on the clips in the highlights, and a DEV start 7,500 ft over launch. The owner flew Build 493 and says it looks right. Before it ships: frame rates over the clouds on a real phone.
- Build 494: the THERMAL NAV vario with its thermal assistant, left or right on the bar, the triggers to look at it, and the VG rope (docs/VARIO.md). Before it ships: the owner flies it with a controller, and a frame rate from a real phone and a real computer.

Held back on DEV on purpose (docs/DEV-ONLY.md): the graphics level picker, and the rougher fall out of a thermal, which the owner wants to test first.

## Switches that differ

Before a release commit on `main`: no `SW_FEATURES` line in `index.html` (so the rougher thermal fall-out is off), no graphics level picker in the start-up script (and its DEV screen row hidden), title "Sink or Soar", Lookout race mode off, build number with `r`. Leaving the graphics level picker out of the start-up script must keep the lines after it that set `SW_STILL_MENU` and the `sw-still` class (SOS-189); after any change to `lookout.js` or `hensons.js` on `main`, run `npm run site-cards`.

## Check before shipping

- `npm run check`, `npm run steering`, `npm run phone-menu`, `npm run smoke`, `npm run controls`, `npm run cloud-lift`, `npm run glory`, `npm run vario`, `npm run dev-switches`; the `tests/playtest` scripts for what changed.
- `src/dev/hud-sizes.html?scene=all` on the dev site: "nothing found" under every screen.
- On a phone: whatever changed in the menus, and one launch and landing.

## Rollback from 483r

Production returns to 481r by putting the game files of commit c05e7bf back on `main`. 483r adds one setting of its own (`groundhorny.devWatch`, the DEV screen's watch switch), which 481r ignores; competitions and bests are the same.
