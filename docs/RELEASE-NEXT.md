# Next release: draft notes

Draft for the next production release, made from `dev` once its builds are reviewed. Production now: Build 464.1r (`main`). Candidate: DEV Build 478 (with the icon and README screenshots committed beside it), approved by the owner on 2026-12-22 with the rougher thermal fall-out held back.

## What players get (in flying order)

- The game has its own icon in browser tabs and on phone home screens (a glider leaving the ramp at Lookout).
- Home: CONTINUE COMP opens the competition under way; a small END beside it ends that competition (two taps).
- Competition page: a LENGTH choice: 5 days or 7 days at one site, or 14 days (Lookout's seven tasks, then Henson's Gap's seven). NEXT no longer shows there, on the last step or in Settings.
- Henson's Gap: one more task for each class (sport Dunlap and back, 14 km; open South brow and far rim, 24 km).
- Controller: hold A for 2x speed, B for 5x and Y for 10x while flying prone (was A 5x, B 10x).
- Settings and the pause menu no longer have Show thermals and Show ridge lift: they are DEV screen switches now, and the lift shows only in dev mode.
- Standing on launch in calm wind the wing is held about level, nose just above the horizon (High wind as before); the other pilots stand the same way, upright with their legs out, while they wait, walk up and run.
- On the ramp and in the landing field the upright pilot stands on the ground with bent knees, hangs about 8 in lower in the frame, and has legs that fold into the harness when going prone and come out on final.
- Off the ramp in calm, weak and medium wind the nose stays much nearer the horizon (high wind as before).
- In the air: fuller wind sound that swells as you turn into the headwind and fades downwind.
- The flare and touchdown: the pilot crouches as the ground comes up and stands up after touchdown, with no jump. The hang strap reaches the pilot. The other pilots stand when they have landed.
- The other pilots' gliders are drawn like yours (size, kingpost).
- Competition crashes cost days: a broken tube (base tube, downtube or control frame) misses the next day, an injury the next 3 (and scores nothing that day), a destroyed glider ends your competition. The others fly the missed days at once and you are back on the first day you can fly; the other pilots follow the same rules. (Replaces "an injury ends your competition".)
- After a helmet cam flight, the highlights and the analysis show the pilot's body.
- Under the hood: the code is laid out, headed and commented for reading (docs/CODE-STANDARD.md); the README has screenshots of the game; the game plays the same.

## Switches that differ (see docs/DEV-ONLY.md)

Before the release commit on `main`: no `SW_FEATURES` line (so the Milk Run and the rougher thermal fall-out are off), no graphics level picker in the start-up script (and its DEV screen row hidden), title "Sink or Soar", Lookout race mode off, build number with `r`.

Held back on DEV: the Milk Run, the graphics level picker, and the rougher fall out of a thermal (the owner wants to test it first).

## Competitions saved on players' devices

Saved competitions keep the tasks they started with. A 5-day competition at Henson's Gap started on 464.1r or earlier finishes its 6 days; new ones are 5 days. One that already ended by an injury stays ended; other pilots it lists as injured stay out. Nothing is lost on update. Players who had Show thermals or Show ridge lift switched on no longer see the lift (dev mode only).

## Check before shipping

- `npm run check`, `npm run smoke`, `npm run controls`; `tests/playtest` look.cjs, feet.cjs (both sites), comps.cjs (all, then old), recovery.cjs (each part), padhold.cjs, fallout.cjs, launchangle.cjs and stance.cjs.
- On a phone: the home page's CONTINUE COMP and END fit on one row; the competition page's LENGTH row; a launch, a landing and a short competition day; the icon on the home screen.
- On a PC with a controller: the A / B / Y holds.

## Rollback

Production returns to 464.1r by publishing `main` at commit 173ec9a again (the public page and GitHub Pages). Saved competitions started on the new build open on 464.1r as 5-day ones at their site, or not at all (7- and 14-day ones use new keys and are ignored there).
