# Next release: draft notes

Draft for the next production release, made from `dev`. Production now: Build 478r (`main`). Candidate: DEV Build 480. The owner asked on 2026-12-22 for it to go to production once it is on DEV.

## What players get

- Phones: a STEERING switch, TILT or TOUCH, on the home screen, in SETTINGS and in the pause menu. Only the picked one flies the glider. Both feel as they did.
- New players start on TILT. The switch stays where the player puts it. While no tilt reading reaches the game (no sensor, refused, or blocked by the app that shows it), touch steers and a note says why. The Claude app never passes motion to the game, so tilt needs a browser: the GitHub Pages address.
- Under TILT one finger slides the view around (under TOUCH a second finger does, as before). Switching to TILT in the pause menu takes the way the phone is held on RESUME as level.
- The Arcade has the same switch in its menu and pause menu, with its own saved choice.
- The GitHub feedback form has an optional "Ideas for new additions" box, and "What happened" is optional (SOS-179).

## Switches that differ (see docs/DEV-ONLY.md)

Before the release commit on `main`: no `SW_FEATURES` line (so the Milk Run and the rougher thermal fall-out are off), no graphics level picker in the start-up script (and its DEV screen row hidden), title "Sink or Soar", Lookout race mode off, build number with `r`.

Held back on DEV: the Milk Run, the graphics level picker, and the rougher fall out of a thermal (the owner wants to test it first).

## Saved data

One new setting, `groundhorny.steer` (Arcade: `groundhorny.arcade.steer`). Competitions and bests are untouched.

## Check before shipping

- `npm run check`, `npm run steering`, `npm run smoke`, `npm run controls`; `tests/playtest` look.cjs, steering.cjs and padhold.cjs.
- On a phone: the switch fits beside MY BESTS and SETTINGS; TILT and TOUCH each fly alone; switching in the pause menu; an iPhone asks for motion access when TILT is picked.

## Rollback

Production returns to 478r by publishing `main` at commit 5685e93 again (the public page and GitHub Pages). 478r ignores the new setting.
