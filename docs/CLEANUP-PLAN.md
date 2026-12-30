# Cleanup plan: overlapping settings and systems

Jay, 2026-12-30: remove settings buttons that are now redundant, and clean up systems that compete or overlap. The game's text is a separate job.

Scanned on DEV Build 619. Jay approved all of B on 2026-12-30. What touches career mode, stalls or gliders waits until the work on those has landed. Check each item against the newest `dev` before starting it. One build per system; mark an item here with its build number when it is done.

How it was looked at: every control in `index.html`, every saved setting, the file headers of the simulator, and searches for names and styles that nothing uses. Items marked (tried) were also run in the stand-in page of `tests/page.cjs`. Nothing was tried on a phone or in a browser.

## A. Safe: nothing you use goes away

Settings:

1. (Build 623) **Vario sound is set in three places**: the tick box in SETTINGS, a tap on the HUD's vario, and the Vario level in SOUND. Remove the tick box. The tap stays, and SOUND shows when the tap has muted it. A vario that was switched off (`vario` = 0) stays off.
2. (Build 623) **The VARIO row is in SETTINGS and again in HUD SETTINGS**, with the same buttons, and both pages open from SETTINGS. Remove it from SETTINGS. HUD SETTINGS also opens in flight. The workshop keeps its own.
3. (Build 623) **Vibration (g-force) switches off only half of the vibration** (tried). There are two `vibrate()` functions; the one in `src/ui/hud.js` (taps, landings, crashes, tricks) ignores the setting. Keep one function that obeys it, and call the setting Vibration. The controller's Rumble keeps its own switch.
4. (Build 626) **Custom flight can still open a competition** (tried): after an open and then a sport competition, Custom flight > Cross country > Open class picks the old competition with no task marked. It is a leftover from before the COMPETITION page. Remove the COMP row (`compPick`, `drawComp`, `btnCompRestart`) and never return a competition from `lastIn` (`src/ui/menus.js`).

Code:

5. (Build 627) **The turnpoint pointer always says km**, also with imperial units (`updatePip` in `src/ui/hud.js`, and the watch line in `src/modes/spectate.js`). Use `dist1`, as the vario does.
6. (Build 627) **Two glide ratios** worked out over the same 15 s, one for the GLIDE box (`updateGlideBox`) and one for the vario (`src/sim/flight-computer.js`). They can disagree in the first seconds. Let the box read the flight computer.
7. (Build 629) **"How much bank does the full bar ask for" is copied into six files** (the four assists, `key-bank.js`, `fast-time.js`). One shared function.
8. (Build 628, realDetail still to do once the Lookout rebuild has landed) **Switches for things that are always there**: `watch`, `highlights`, `realDetail` in `src/util/util.js`, and notes about `tools/build-phone.mjs`, which is not in the repo. Remove them. `thermalFallout` and the phone's switches stay.
9. (Build 628) **Styles nothing uses**: `.homeCard`, `.homeCards`, `.usaPick` in `src/ui/styles.css`. The unused-looking ones in `base.css` belong to the Arcade and stay.
10. (Build 624) **Wrong in the docs**: DEV-ONLY.md and CLOUDS.md say that the cloud rows are on the DEV screen only. Everybody has had them in SETTINGS since Build 503.

Safe for players, but bigger, so last and each alone:

11. **The old launch** is still in the code beside the balanced one, which is on everywhere (`SW.FEAT.launchStance`, 8 places, and the drawn wing flutter in `main-loop.js`). Most tests, the golden flights included, still fly the old one, so they have to move over first. Waits until the threads that change the flying (hard turns, swoops, breaking gliders) have landed, because it moves the golden flights.
12. **The switches for career, the full day and the training hills** are on on both branches. Remove them after 11.
13. (Build 631, in part) **The flight display is styled in up to three files on top of each other** (`base.css`, `styles.css`, `flight-hud.css`), and career cards and menus in `styles.css`, `journal.css` and `card-rack.css`. Move each part's rules into the file that wins today, with pictures before and after that must match. `base.css` is shared with the Arcade: only override rules move, its own stay. Done: the 79 lines that the same selector overrides later on are gone; every element's computed style is the same as before at four screen sizes. Left alone: rules that only a stronger selector overrides. Sorting those is hand work with nothing to see for it.

## B. These change what a player sees or can do (all approved by Jay)

|                             | What overlaps                                                                                                                                                                                                                                      | Suggestion                                                                                 |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ |
| B1 (Build 629)              | **CONTROLS: Simplistic**, the first game's steering, beside Realistic. The assists, keys and fast time each carry a second case for it                                                                                                             | Remove it. Anybody on Simplistic moves to Realistic, which feels different                 |
| B2                          | **SAIL in SETTINGS** against the workshop. The workshop's sail colors go over it, but it is the only way to color the harness and helmet                                                                                                           | Move harness and helmet colors to the workshop, then remove SAIL. Picked colors carry over |
| B3 (Build 624)              | **LOW CLOUD in SETTINGS** against the day's weather: a player can overrule the sky                                                                                                                                                                 | Move it to the DEV screen; the weather decides                                             |
| B4 (Build 624)              | **CLOUDS in SETTINGS** against GRAPHICS SETTINGS, with an "Old look" from before Build 487                                                                                                                                                         | Move it to GRAPHICS SETTINGS and drop Old look                                             |
| B5 (Build 626)              | **Daily comp and Wingman Weekend** are in Custom flight and on the COMPETITION page                                                                                                                                                                | Keep them on the COMPETITION page only                                                     |
| B6 (Build 626)              | **END and Restart** of a competition: Restart is END and then START                                                                                                                                                                                | Keep END only                                                                              |
| B7 (stays: Jay, 2026-12-30) | **Race and its scoring** ("fly low for points", gates): no site has offered it since it was switched off (SOS-47). The Arcade has its own copy. The level editor places gates and flies races with it, which the first version of this list missed | Remove it from the simulator; it stays in Git and in the Arcade                            |
| B8 (Build 628)              | **DEV: Glides take you to lift** against Fast glides: with it on, they no longer start by themselves. You asked for it as its own switch on 2026-12-29; it never works in career mode                                                              | Remove it, if you don't use it                                                             |
| B9 (Build 628)              | **DEV: five fixed game speeds** beside Custom 175 / 125%, which everybody gets                                                                                                                                                                     | Keep Original (100%), which the tests need, and Custom                                     |

## C. Looked at, and fine as it is

- **Assists and time.** The thermal ride, best glide, ridge running, hands off and the instructor all go through `src/sim/autopilot.js`, one at a time in a fixed order. Game speed multiplies the result. `fast-time.js` only slows down. The speed buttons still win over all of them.
- **Cameras.** Calm, cinematic, helmet and the reel's camera have separate moments. The CINEMATIC button is for one launch or landing, the setting for all.
- **Steering, Invert, Thermal assistant, Sound and HUD in the pause menu as well as in SETTINGS.** One setting shown twice on purpose: you need them in flight.
- **Weather.** `day.js`, `day-wind.js`, `day-weather.js`, `temperature.js` and `forecast.js` each do one part. FOG on the last page before a Full day is the player's own pick and overrules only the morning fog.
- **Other pilots.** All fly in `rivals.js`; `day-rivals.js` and `aero-pilots.js` add when and what they fly.
- **The marker for the next turn** has one owner at a time (`updatePip`). The landing guide and the box pattern both say where to turn over the field: look again after the first-flights work, which changes both.
- **The Arcade** (`arcade/`, Europe): parked, code and maps stay.

## Order

1 to 4 (settings), 5 to 7 (flight display and assists), 8 to 10 (leftovers), then what Jay picked from B, then 11, 12, 13. For each: `npm run check`, `npm run smoke`, `npm run controls`, `npm run phone-menu`, the test of what changed, and a load of an older save.
