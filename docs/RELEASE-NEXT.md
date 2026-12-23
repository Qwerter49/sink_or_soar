# Next release: draft notes

Draft for the next production release, made from `dev`. Production now: Build 481r (`main`). What it brought is in CHANGELOG.md.

## Waiting on DEV

- DEV 482: RESUME sets the tilt level, and no old finger steers after leaving the game (SOS-187); Watch other pilots moved to the DEV screen (SOS-188). Waits for the owner's try on a phone.
- DEV 483: phones open the menu on a still picture and load the world at launch (SOS-189). Waits for the owner's try on a phone.

Held back on DEV on purpose (docs/DEV-ONLY.md): the Milk Run, the graphics level picker, and the rougher fall out of a thermal, which the owner wants to test first.

## Switches that differ

Before a release commit on `main`: no `SW_FEATURES` line (so the Milk Run and the rougher thermal fall-out are off), no graphics level picker in the start-up script (and its DEV screen row hidden), title "Sink or Soar", Lookout race mode off, build number with `r`. Leaving the graphics level picker out of the start-up script must keep the lines after it that set `SW_STILL_MENU` and the `sw-still` class (SOS-189); after any change to `lookout.js` or `hensons.js` on `main`, run `npm run site-cards`.

## Check before shipping

- `npm run check`, `npm run steering`, `npm run phone-menu`, `npm run smoke`, `npm run controls`; the `tests/playtest` scripts for what changed.
- On a phone: whatever changed in the menus, and one launch and landing. For SOS-187: on TILT, switch to another app in flight, come back holding the phone at another angle, RESUME, and fly level. For SOS-189: open the menu upright and sideways, launch Lookout, MENU, launch it again (at once), then Henson's Gap; and launch once on a weak signal.

## Rollback from 481r

Production returns to 480r by putting the game files of commit 7830854 back on `main`. 481r changed no saved data, only the phone layout of the home menu.
