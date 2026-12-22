# Next release: draft notes

Draft for the next production release, made from `dev`. Production now: Build 480r (`main`). What it brought is in CHANGELOG.md.

## Waiting on DEV

The home menu's phone layout (SOS-184, DEV Build 481): styles only, waiting for the owner to look at it on a phone. The DEV web address (SOS-185): `.github/workflows/pages.yml` goes to `main` ahead of the release; `src/app/dev-site.js` comes along with the release and does nothing there. Held back on DEV on purpose (docs/DEV-ONLY.md): the Milk Run, the graphics level picker, and the rougher fall out of a thermal, which the owner wants to test first.

## Switches that differ

Before a release commit on `main`: no `SW_FEATURES` line (so the Milk Run and the rougher thermal fall-out are off), no graphics level picker in the start-up script (and its DEV screen row hidden), title "Sink or Soar", Lookout race mode off, build number with `r`.

## Check before shipping

- `npm run check`, `npm run steering`, `npm run smoke`, `npm run controls`; the `tests/playtest` scripts for what changed.
- On a phone: whatever changed in the menus, and one launch and landing.

## Rollback from 480r

Production returns to 478r by publishing `main` at commit 5685e93 again (the public page and GitHub Pages). 478r ignores the one new setting (`groundhorny.steer`, Arcade `groundhorny.arcade.steer`); competitions and bests are the same.
