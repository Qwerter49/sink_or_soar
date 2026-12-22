# Next release: draft notes

Draft for the next production release, made from `dev` once its builds are reviewed. Production now: Build 464.1r (`main`). Candidate: DEV Build 473 and the commits after it.

## What players get (in flying order)

- Home: CONTINUE COMP opens the competition under way; a small END beside it ends that competition (two taps).
- Competition page: a LENGTH choice: 5 days or 7 days at one site, or 14 days (Lookout's seven tasks, then Henson's Gap's seven). NEXT no longer shows there, on the last step or in Settings.
- Henson's Gap: one more task for each class (sport Dunlap and back, 14 km; open South brow and far rim, 24 km).
- On the ramp and in the landing field the upright pilot stands on the ground with bent knees, hangs about 8 in lower in the frame, and has legs that fold into the harness when going prone and come out on final.
- The flare and touchdown: the pilot crouches as the ground comes up and stands up after touchdown, with no jump. The hang strap reaches the pilot.
- The other pilots' gliders are drawn like yours (size, kingpost).
- An injury ends your competition: the others fly the remaining days at once and the final standings show.
- After a helmet cam flight, the highlights and the analysis show the pilot's body.
- Under the hood: the code is laid out, headed and commented for reading (docs/CODE-STANDARD.md); the game plays the same.

## Switches that differ (see docs/DEV-ONLY.md)

Before the release commit on `main`: no `SW_FEATURES.milkRun`, no graphics level picker in the start-up script, title "Sink or Soar", Lookout race mode off, build number with `r`.

## Competitions saved on players' devices

Saved competitions keep the tasks they started with. A 5-day competition at Henson's Gap started on 464.1r or earlier finishes its 6 days; new ones are 5 days. Nothing is lost on update.

## Check before shipping

- `npm run check`, `npm run smoke`, `npm run controls`; `tests/playtest` look.cjs, feet.cjs (both sites) and comps.cjs (all, then old).
- On a phone: the home page's CONTINUE COMP and END fit on one row; the competition page's LENGTH row; a launch, a landing and a short competition day.

## Rollback

Production returns to 464.1r by publishing `main` at commit 173ec9a again (the public page and GitHub Pages). Saved competitions started on the new build open on 464.1r as 5-day ones at their site, or not at all (7- and 14-day ones use new keys and are ignored there).
