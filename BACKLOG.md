# Sink or Soar backlog

> Snapshot from 2026-12-21, no longer updated. Work is tracked on a private board now.

Ranked backlog as of 2026-12-20, status updated 2026-12-21. It mirrors the Claude Doc "Sink or Soar backlog".
Each ticket is written so it can become a GitHub issue as is: title, description, acceptance criteria, priority, labels.

Priorities: **P0** blocks the pilot release, **P1** wanted for the pilot release, **P2** next milestone, **P3** later.
Milestones: **M1 Pilot 1** (first build for outside pilots), **M2 Controls**, **M3 World tools**, **Later**.

## Epic 1: Stable pilot release (M1)

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-1 | Freeze a pilot candidate build (was 400r; now a newer build, the owner picks) | Tag `v0.4.0-pilot.1` on the commit that holds 400r; CHANGELOG names it; the public artifact and the repo match file for file | P0 |
| SOS-2 | One link: full graphics on PC, phone graphics on phones (done: 401r) | Decided 2026-12-20: PC pilots get full graphics. One link picks full graphics on PC and the phone profile on touch-first devices; `?gfx=full` or `?gfx=phone` overrides it and is remembered; the GRAPHICS picker shows on PC | P0 |
| SOS-3 | Check and fix the ground touch on Lookout launches (done: DEV 430, headless sim 10 launches x 3 gliders x 5 winds; feel-test open) | Ten launches in a row on each glider at default wind with no ground contact after the ramp; the run-up starts at the ramp and the ramp sits under the pilot | P0 |
| SOS-4 | Pilot smoke-test checklist (done: docs/SMOKE-TEST.md; running it is the owner's) | A one-page checklist (launch, ridge soar, thermal, land, crash, pause, settings) run on Chrome, Safari, Firefox and one phone before each pilot build, results noted in the release | P0 |
| SOS-5 | Hide dev-only controls in the pilot build (done: 424r) | SKIP TO FINAL, AUTO WINGOVERS and other dev buttons do not show unless dev mode is on | P1 |
| SOS-6 | In-game build number and feedback link (done: DEV 431, SEND FEEDBACK opens the form with the build filled in; Google Form for pilots without GitHub live in 436.2r) | Main menu shows the build number (already there) and a "Send feedback" link to the issue form | P1 |
| SOS-7 | First-flight onboarding check (HOW TO FLY read through, 2x button added in DEV 433; the test with a new player is the owner's) | A new pilot can reach a landed flight on Lookout using only the HOW TO FLY screen; tested with one person who has not played | P1 |
| SOS-8 | Performance floor for pilots (DEV 432: FPS meter in DEV screen; docs/PERFORMANCE.md says how to measure; device runs are the owner's) | 30 fps or better on a mid-range laptop and a two-year-old phone on Lookout; a note in docs on how it was measured | P1 |
| SOS-9 | Imperial units toggle covers every readout (done: DEV 435, distances in miles and climb in fpm when imperial) | Every speed, height and distance on the HUD, results and analysis follows the units setting | P2 |

## Epic 2: GitHub and repo hygiene (M1)

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-10 | First push to GitHub (done: 400r, 2026-12-20) | Repo Qwerter49/sink_or_soar holds the code, README, CHANGELOG, templates and this backlog on `main` | P0 |
| SOS-11 | Choose and add a license (done: MIT, 2026-12-20) | the owner picks a license (or "all rights reserved"); LICENSE file added; README updated | P0 |
| SOS-12 | Bring the missing tools into the repo | tools/stamp-version.mjs, build-arcade.mjs, build-phone.mjs, tools/golden and tests/controls are committed, or the code comments that mention them are updated | P1 |
| SOS-13 | Bring the docs into the repo | docs/WALKTHROUGH.md, docs/PERFORMANCE.md and docs/SYSTEMS are committed, or the references are removed | P1 |
| SOS-14 | GitHub Pages deploy (workflow written: .github/workflows/pages.yml; needs push + Pages turned on) | Every push to `main` publishes the game to GitHub Pages; the README links the live build | P1 |
| SOS-15 | CI: syntax and smoke check (done locally: tests/smoke.cjs loads the page headless in Node and flies launches; in check.yml; needs push) | A GitHub Action runs `node --check` on every script and loads index.html headless with no page errors; PRs show the result | P1 |
| SOS-16 | Pin three.js locally | three r128 and its example files are vendored (or installed from npm) so the game runs offline and the arcade README matches what the page loads | P2 |
| SOS-17 | Move big terrain data out of the JS bundle | The *-data.js height and texture files load as data files (or Git LFS) without changing how the worlds look | P3 |

## Epic 3: Pilot feedback loop (M1, then ongoing)

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-18 | Pilot feedback issue form (done: .github/ISSUE_TEMPLATE/pilot_feedback.yml) | A GitHub issue form asks for build, device, glider, site, what happened and what real flying feels like; labelled `pilot-feedback` | P0 |
| SOS-19 | Pilot list and release note (template: docs/PILOT-NOTE.md; the pilot list is the owner's) | A short note for pilots (what to test, how to report, known issues) goes out with each pilot build | P1 |
| SOS-20 | Triage rhythm | Feedback issues get a priority and milestone within a week; duplicates closed with a link | P2 |

## Epic 4: Flight control refactor (M2)

From the flight control layers plan (Build 364 probes, 16 conflicts, 11 questions). Each step is its own build that the owner feel-tests.

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-21 | Feel suite and control trace (step 0) (done: DEV 433 SW.ctlTrace; tests/controls.cjs + tests/golden/controls.json, stable and dev identical) | Dev-only SW.ctlTrace and a headless controls suite record a baseline; golden traces stay bit-identical | P1 |
| SOS-22 | One sign convention and bar contract (step 1) | p > 0 means pull-in everywhere; input.rel renamed bar.letGo; suite identical to baseline | P2 |
| SOS-23 | One bar filter (step 2) | Ease-back reaches 90% in under 0.4 s; let-go timing within 10%; a W tap moves the nose 2 to 4 degrees | P2 |
| SOS-24 | One pitch law (step 3) | Push-out let-go stops near -18 degrees; no light stall in a held neutral turn; dive let-go pitch-up at most 0.8 g | P2 |
| SOS-25 | One roll law (step 4) | Roll-in and roll-out per glider within 10% of the feel targets; flick sharpness reaches all gliders | P2 |
| SOS-26 | Regime state machine (step 5) | Wingover exit pitch rate under 25 deg/s with no zoom; toggling 5x while mushing gives no stall | P2 |
| SOS-27 | Launch keeps the bar (step 6) | The bar stays where the thumb is at take-off; launch dive depths within 2 degrees of Build 333 | P2 |
| SOS-28 | Seamless 5x and 10x (step 7) | Steady speeds within 1 mph of today; a thermal turn at 5x stays out of a stall | P2 |
| SOS-29 | Per-glider feel table and controls doc (step 8) | All tuning lives in GL.ctl; docs/CONTROLS.md written; the owner signs off on PC and phone | P2 |

## Epic 5: Controller and advanced controls (M2)

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-30 | Gamepad out of dev mode (done: DEV 434; twin stick stays a dev option; needs a test with a real controller) | A standard gamepad works without dev mode: left stick flies, A launches and flares, X camera, Start pause, LB/RB VG | P1 |
| SOS-31 | Controller settings screen | Deadzone, sensitivity, invert pitch and twin-stick toggles in SETTINGS, saved between visits | P2 |
| SOS-32 | Rebindable keys and buttons | Every action can be rebound on keyboard and gamepad; a reset-to-default button | P2 |
| SOS-33 | Two-hand bar out of dev mode | Twin-stick and two-thumb bar are player options with a short how-to; feel checked by the owner | P2 |
| SOS-34 | Advanced inputs: weight shift and flare timing | A second axis for weight shift versus pitch, and a flare input separate from launch, per the controller plan | P3 |
| SOS-35 | Flight-sim hardware | Joysticks and HOTAS that report as non-standard gamepads can be mapped | P3 |

## Epic 6: World editing tools (M3)

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-36 | World data format | A world is one JSON file (terrain source, launch, LZ, windsock, trees, houses, lift sources, gates) that the engine loads; Lookout is ported to it with no visible change | P2 |
| SOS-37 | In-game placement editor | A dev-mode editor places, moves and deletes trees, houses, thermals and gates on the terrain, and saves the world file | P2 |
| SOS-38 | Lift source editor | Thermal strength, radius, height band and ridge lift zones can be edited and previewed with a lift overlay | P2 |
| SOS-39 | Course and gate editor | Race gates and XC turnpoints are drawn on a map view and saved with the world | P3 |
| SOS-40 | Import real terrain for a new site | A documented script turns elevation and aerial data for any site into a world file | P3 |

## Epic 7: Worlds and content (M3, Later)

| ID | Ticket | Acceptance criteria | Priority |
| --- | --- | --- | --- |
| SOS-41 | Lookout accuracy pass | Remaining Lookout asks checked off: Burkhalter Gap road, LZ size and windsock, foothill row heights, gradual slope to the LZ, house placement | P2 |
| SOS-42 | Race gate courses at Lookout and Henson's | Courses from the race gates plan are playable with times on the scoreboard | P3 |
| SOS-43 | Ground rendering upgrade | Pick splats, Esri tiles or aerial drape from the ground rendering plan and prototype it on one site | P3 |
| SOS-44 | Freestyle highlight reel | The highlight reel plan ships: auto-cut clips of the best tricks after a flight | P3 |
| SOS-45 | Persistent scoreboards outside claude.ai | Scoreboards work on the GitHub Pages build (the artifact board reports offline there today) | P3 |
| SOS-47 | Rework the Lookout race | the owner didn't like how the race (DEV 426: 12 rings launch to Covenant, 7 km) worked, so it is off since 436r. Decide with the owner what a Lookout race should be, rework the course and scoring, and turn it back on (`raceOff` -> `race` in lookout.js) | P3 |
