# Next release: draft notes

Draft for the next production release, made from `dev`. Production now: v1.2.0 (`main`). What it brought is in CHANGELOG.md.

## Waiting on DEV

- **Build 850 (for the next release):** Point Park and the town of Lookout Mountain as they are (docs/POINT-PARK.md): 143 KB more to download at Lookout. The POINT PARK turnpoint moved 217 m, so times on Lookout's open class task to Point Park from before don't quite compare. Shared files, each with something only Lookout sets: `canopy.js` (`world.canopyFit`), `engine-world.js` (`tall` and `sure` of `edgeTrees`); `lookout-cliff.js` can look the other way (`flip`). Ridge lift at the town is within some 6% of before, stronger in the gap. To try: PLAYTEST, "Point Park and its town". Not seen on a real phone or a real graphics card.
- **Build 846 (for the next release):** Rio's sunset and sea of cloud with more depth (docs/RIO.md, "Skies"), and the Antichrist cliff lit in the afternoon on a day with a clock (docs/MOAB.md). It touches `hill-shadows.js` and `hill-shade.js`, with something only Moab sets (`world.lateSun`). To try: PLAYTEST, "Rio: less flat skies" and "Moab: the cliff in the afternoon sun". Not seen on a real phone or a real graphics card.
- **Build 845 (for the next release):** the first career flights. Alpha handover at 340 ft (`ARRIVE` in `school-ferry.js`) and 1× with the bar in your hands; one brief card per lesson with the rest said in the air; results with DETAILS; time in the air in the HUD; the debrief after the last school flight; eyes opening in the van; tags on the gliders and gear. No change to the flight model. To try: PLAYTEST, the three "First flights" steps. Not seen on a real phone, controller or graphics card.
- **Build 848 (stays on DEV):** the career trip to Valle de Bravo with the El Peñón Classic Race, step 5 of 5 (docs/VALLE.md, "In career mode"). It touches shared career files: `career-alps.js` (its race rules now serve two races; the Jungfrau Cup scores as before), `career.js`, `career-tasks.js`, `cup-pilots.js`, `career-alps-ui.js`, `alps-arrival.js`, and adds two scripts to `index.html`. To try: PLAYTEST, "Career: the trip to Valle de Bravo" and "the El Peñón Classic Race". Not seen on a real phone, controller or graphics card.
- **Build 843 (stays on DEV):** Valle de Bravo's air and ten tasks, step 4 of 5 (docs/VALLE.md, "The air", "The tasks"). It touches shared files, each with something only this map sets: `wind.js` (`world.localWind`, `wind.meanAt`), `flight-computer.js`, `glide-cruise.js` and `dev-tools.js` (they ask `meanAt`), `jungfrau-air.js` (`opts.wind`), `jungfrau-thermals.js` (`opts.spots`, `opts.now`). To try: PLAYTEST, "Valle de Bravo: the evening glass-off" and "a task of the real race". Not seen on a real phone or a real graphics card.
- **Build 841 (stays on DEV, with Florida):** Florida's map moved to where the real tasks go, and seven tasks of the 2022 Nationals (docs/FLORIDA.md, "The map", "The tasks"), step 5 of its rework. Only Florida's own files. To try: PLAYTEST, "Florida: fly the 2022 Nationals tasks". Not seen on a real phone or a real graphics card.
- **Build 839 (stays on DEV):** Florida's tows, wind days, two landing targets and house thermal (docs/FLORIDA.md, "Tows, wind and landing"), steps 3 and 4 of its rework. It touches shared files, each with something only Florida sets: `wind.js` (`world.rollDay`), `xc.js` (`world.taskStart`), `rivals.js` (`world.lzBest`), `aerotow.js` (`towField.ways`). To try: PLAYTEST, "Paradise: tows, landing and the house thermal". Not seen on a real phone or a real graphics card.
- **Build 838 (stays on DEV, with Florida):** Florida's real lakes (docs/FLORIDA.md, "The lakes"): 0.6 MB more to download for that map; no shared file changed. To try: PLAYTEST, "Florida: the real lakes". Not seen on a real phone or a real graphics card.
- **Build 837 (stays on DEV):** Florida's landing field as it really is (docs/FLORIDA.md, "The field"), step 2 of its rework. Only Florida's own files. To try: PLAYTEST, "Paradise: the real landing field". Not seen on a real phone or a real graphics card.
- **Build 836 (stays on DEV):** the Valle de Bravo map, step 1 of 5, behind `SW_FEATURES.valle` (docs/VALLE.md): 1.7 MB to download on a phone, 3.7 on a computer. It touches one shared file, `jungfrau-villages.js` (`timber` and `roof`, optional; the other maps don't use them). To try: PLAYTEST, "Valle de Bravo: El Peñón to the Piano". Not seen on a real phone or a real graphics card.
- **Build 849 (stays on DEV):** the Dolomites, step 4 of 4: valley winds and six tasks (docs/DOLOMITES.md, "The valley winds", "The tasks"). It touches two shared files, `jungfrau-thermals.js` (`opts.wind`) and `rivals.js` (`coreAt` asks a thermal's own `at`), optional and used by no other map. To try: PLAYTEST, "The Dolomites: valley winds and tasks". Not seen on a real phone or a real graphics card.
- **Build 847 (stays on DEV):** the Dolomites, step 3 of 4: towns, roads, lifts and waterfalls (docs/DOLOMITES.md, "The towns"). A phone downloads about 0.35 MB more. To try: PLAYTEST, "The Dolomites: towns, roads, lifts and waterfalls".
- **Build 821 (stays on DEV):** the Dolomites, step 2 of 4: sharp rock (docs/DOLOMITES.md, "The rock"). It touches shared files: `terrain-tiles.js` (`world.tileReach`), `engine-world.js` (`dressGround`, `shadowsDrawn`), `gfx.js` (`applyTo` returns its material); other worlds don't use them. To try: PLAYTEST, "The Dolomites: sharp rock towers". Not seen on a real phone or a real graphics card.
- **Build 811 (stays on DEV):** the Dolomites map, step 1 of 4, two sites behind `SW_FEATURES.dolomites` (docs/DOLOMITES.md): 1.7 MB to download on a phone, 3.5 on a computer. To try: PLAYTEST, "The Dolomites: Col Rodella to Campitello". Not seen on a real phone or a real graphics card.

## Already shipped

What went out without the owner checking it one by one (v1.1.0 and earlier) is in [RELEASE-HISTORY.md](RELEASE-HISTORY.md). At each release, move this
file's notes there.

## Switches that differ

Before a release commit on `main`: the `SW_FEATURES` line in `index.html` as it is there now, without what docs/DEV-ONLY.md holds back (thermalFallout, florida, dolomites, valle, raceCourse, scenic, summitDrop, musicLime), no test menu and no `src/audio/music/lime/` and none of Scenic Route's files (one command: docs/DEV-ONLY.md), title "Sink or Soar", Lookout race mode off, the version as a string in `src/app/version.js` (`n: '1.1.0'`: a plain number there switches dev mode on for everybody). Keep the start-up lines that set `SW_STILL_MENU` and the `sw-still` class (SOS-189); after any change to `lookout.js` or `hensons.js` on `main`, run `npm run site-cards`.

## Check before shipping

- Push the release commit to a branch `release/v<version>` first and wait until its check on GitHub is green (about 4 minutes: every test, with the switches of `main`). Only then push the same commit to `main`. v1.1.0 went out without this, with two switches missing. Run the `tests/playtest` scripts for what changed.
- `src/dev/hud-sizes.html?scene=all` on the dev site: "nothing found" under every screen.
- On a phone: whatever changed in the menus, and one launch and landing.
- In a browser that still holds the files of the build now live (open that one first, then the new one, without clearing anything): the menu, a flight and the workshop load. A fresh browser hides mix-ups of old and new files, as after 672r. Code that loads a file by itself adds `SW.fresh` to its address (`src/util/util.js`), or loads it with `SW.keptFile` when it is big and seldom changes (`src/util/kept-files.js`).

## Rollback from v1.1.0

Two ways back, the small one first. Keep `.github/workflows/pages.yml` as it is, and `SW.fresh` where the files use it.

1. **Switch one part off:** take its name out of the `SW_FEATURES` line in `index.html` (and bump the build). `vanHome`, `tour`, `setupStages`, `golden`, `aerotow`, `chalkTalk`, `careerLink`, `flightLog`, `payPlans` and `alpsCareer` can each go alone; `jungfrau` takes `alpsCareer` and the Swiss course of Golden Hour with it.
2. **All of it, back to 672.1r** (as the next free patch version: a version is never used twice): put the game files of commit b0bbe20 back on `main` (`index.html`, `src/`, `arcade/`) **and apply `docs/rollback-672.1r.patch`** (`git apply`). 672.1r does not know the Malibu 2 and the T3: without the patch, career mode does not start for anybody who flies one of them. With it they fly as the Falcon and the Litespeed and stay in the save. Tried: eight careers played on in this release and then flown in 672.1r, and one each with a T3 and a Malibu 2 with the patch. A career abroad or on the Tour comes back to Lookout.

The score server and the career server work with both builds and need nothing.
