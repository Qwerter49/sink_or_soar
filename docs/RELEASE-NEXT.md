# Next release: draft notes

Draft for the next production release, made from `dev`. Production now: v1.1.2 (`main`). What it brought is in CHANGELOG.md.

## What has to happen before it ships (looked at on Build 814, 2027-01-01)

**On hold for the new maps.** The owner, 2027-01-01 18:04 UTC: "id like to hold off until we can ship the new maps and have them in career mode". So the
next release is v1.2.0 with Rio and Moab, both in career; a release without them would only be a patch version. Where they stand:

- Rio: passed on the owner's phone on Build 809, the map, the Christ Run and the career trip. The reshaped statue and the
  skies (Build 810) need a look.
- Moab: the map passed on Build 809, with its launch direction, landing fields and free flying over Arches. The career trip did not (below).
- Dolomites: step 1 of 4 on `dev` (Build 811), for the owner to fly. Not part of v1.2.0 (the owner, 2027-01-01 19:01 UTC: "yes we can release
  without the dolomites"): its switch stays off on `main`.

When a map goes live, its switch goes into the `SW_FEATURES` line of `main` and out of the release script's held-back list.

**Marked not good on Build 809, to be fixed and tried again** (the group "Must pass before a release"):

- The glider still stalls after the launch: career weather 3 (ridge lift) and 5 (a bumpier day). Fixed in Build 813, to try again.
- The snap push-out is too snappy at too small inputs: only at trim speed, a brief rise of the nose without a climb, then quickly to the fastest descent.
  Made anew in Build 813, to try again.
- Aerotow: towing should be 80% pitch and 20% roll; the line is cut off before the camera in first person; the RELEASE button doesn't say that it
  lets go of the tow.
- The trip to Moab: that it is too windy shows only on the ramp, and on an upright phone the set-up button there is covered. Fixed in Build 815, to try again.

Also not good, in parts that are live already, so they don't hold the release back: a sure house thermal over the two foothills on the thermal day (career
weather 4), and the Tour's comps to be flown in the peak hours only. The Alps summit start (DEV only) should be over the Jungfrau.

**After that:** nothing new after the maps, the release branch, its full check, a launch and landing on a phone, and the owner's word.

A trial of Build 807 with the switches of `main`, no test list and no Scenic Route files went through every test on GitHub: all passed but one.
`cloud-lift` at Henson's measures the steepest change of lift over the middle of a cloud as 0.121 m/s per m, and its limit is 0.12 (`dev` itself is
under it). Settle that before the release, or its check stays red: it is 1% over, in one cloud of a random day, so look at the limit first.

## Waiting on DEV

- **Build 818:** aerotow starts at Lookout only, and at Paradise Airsports, where every flight is one (`SW.towChoice` in `src/ui/menus.js`, `hasTug` in `src/modes/full-day.js`). Live players lose the start in the air, 2,000 ft over launch, at Henson's Gap and in the Alps. To try: PLAYTEST, "Rio: sunset and a sea of cloud".
- **Build 817 (stays on DEV):** Wilson Arch, a second launch on the Moab map (docs/MOAB.md, "Wilson Arch"; `node tests/wilson.cjs`), behind `SW_FEATURES.moab`. To try: PLAYTEST, "Wilson Arch: through the opening". Not seen on a real phone or a real graphics card.
- **Build 816:** aerotow: mostly height, little roll (`KEEP`, `TURN`, `GUST` in `src/sim/aerotow.js`, docs/AEROTOW.md), the tow line whole in first person, and a button that says what it releases and when. The live game has no such button yet (Build 801); on DEV it was blank on phones until the height. ALPS SUMMIT over the Jungfrau stays on DEV. To try: PLAYTEST, "Jordan and your first aerotow", on the phone. Not tried on a real phone, controller or graphics card.
- **Build 815:** a career pilot past the limits hears of bad air before the walk to the ramp (`warned` in `src/modes/career.js`, docs/VAN-HOME.md), and SET-UP stands beside the photo and record buttons on an upright phone, not under them (`src/ui/clips.css`; it was covered at every site). To try: PLAYTEST, "Career: too windy, said before the ramp", on the phone.
- **Build 813:** no stall off the ramp with the bar let go (`FLY_ON` in `src/sim/flight.js`), and the snap push-out made anew: push and pull, from trim speed only, no climb (`src/sim/snap-push.js`; docs/PHYSICS.md; `npm run snap-push`, `npm run launch`). It replaces the snap of Build 797. To try: PLAYTEST, "Career weather 3", "Career weather 5" and "Snap push-out", on the phone. Flown by test pilots on simulated tilt and touch, not on a real phone or controller.
- **Build 811 (stays on DEV):** the Dolomites map, step 1 of 4, two sites behind `SW_FEATURES.dolomites` (docs/DOLOMITES.md): 1.7 MB to download on a phone, 3.5 on a computer. To try: PLAYTEST, "The Dolomites: Col Rodella to Campitello". Not seen on a real phone or a real graphics card.
- **Build 810 (stays on DEV):** Rio's skies (docs/RIO.md, "Skies": `rio-mist.js`, `SKIES` in `rio.js`, `drawSkies` and the `skyPick` row in the menu for any world with `skies`) and the statue in more detail. To try: PLAYTEST, "Rio: sunset and a sea of cloud". Not seen on a real phone or graphics card.
- **Build 809:** the red dots explained, van tips and Lookout's board for new pilots (`newHere` in `src/modes/career.js`), Joe at 14 flights, the vario tip at 18, the Sport 3 card three days after a rated start (docs/CAREER-TIMELINE.md). A career that has met Joe keeps his tasks. To try: PLAYTEST, "New pilot: the first days in the van" and "Suki bets on your landing", "I’m an H2" and "I’m soaring rated", on the phone. Suki's bet after flight 7 (`sukiSays` in `src/modes/career.js`, `xSuki` in `src/modes/career-tasks.js`) is for the flights with nothing new. Not tried on a real phone.
- **Build 808 (stays on DEV):** the career's trip to Moab (`src/modes/career-moab.js`, docs/MOAB.md, "In career mode"; `node tests/career-moab.cjs`), behind `SW_FEATURES.moab`. To try: PLAYTEST, "Career: the trip to Moab". Not tried on a real phone.
- **Build 806 (stays on DEV):** no aerotow at Moab (since Build 818 by `SW.towChoice`), no Falcon or Malibu (`gliders`), and the HUD goes by the nearer of its two fields (`lzAt`). To try: PLAYTEST, "Moab: off the cliff at Antichrist".
- **Build 805 (live since v1.1.2, there as the button, not the tag):** the ramp button never goes dead: it says why a career pilot can't launch and until when, and a press opens the card (`blocked` and `opensAt` in `src/modes/career.js`, `hours` in `src/ui/career-ui.js`, docs/VAN-HOME.md). A player on v1.1.1 was stuck on this. To try: PLAYTEST, "Career: why you can't launch, and when you can". Not tried on a real phone or controller.
- **Build 804 (stays on DEV):** the Moab map, step 1 of 4, behind `SW_FEATURES.moab` (docs/MOAB.md): 1.4 MB to download. To try: PLAYTEST, "Moab: off the cliff at Antichrist". Not seen on a real phone or a real graphics card.
- **Build 803:** Dusty explains the day and the van to pilots with a rating (`ratedNew` in `src/modes/career.js`, docs/CAREER-TIMELINE.md with every career dialog in order; `npm run rated-start`), and the order of a few introductions is put right. To try: PLAYTEST, "I’m soaring rated" and "I’m an H2", on the phone. A career with a rating that is less than five flights old gets the new tips too. Not tried on a real phone or controller.
- **Build 802 (stays on DEV):** the career's trip to Rio (`src/modes/career-rio.js`, docs/RIO.md, "In career mode"; `node tests/career-rio.cjs`), behind `SW_FEATURES.rio`. To try: PLAYTEST, "Career: the trip to Rio" and "Career: a day in Rio". With the switch off a save only counts its flights on a Sport 3 or a Gecko. Not tried on a real phone.
- **Build 801:** on an aerotow only the RELEASE button, Space or A lets go; a tap on the picture does not. The tug signals at the height and drops a pilot 10 s later (`STAY_S` in `src/sim/aerotow.js`). To try: PLAYTEST, "Jordan and your first aerotow", on the phone. Not tried on a real phone or controller.
- **Build 800:** easier early crosswind (`cross` in `src/modes/career-weather.js`, `EASE` in `src/modes/career.js`, docs/FULL-DAY.md), a task for that day, and no training hills task before flight 21. To try: PLAYTEST, "Career weather 1", on the phone. Measured with simulated launches, not on a real phone.
- **Build 799:** a phone's Auto resolution starts at 100% and goes down only when a flight runs slowly (`phoneAuto` in `src/render/gfx-options.js`; docs/PERFORMANCE.md, "Auto resolution on a phone"; `npm run graphics`). To try: PLAYTEST, "The phone: quick, sharp and smooth", and on an older phone if there is one. The glider's shadow is kept above the ground at every resolution (`steadyOffsets` in `src/world/engine-world.js`). Heat and memory on a real phone not measured.
- **Build 798:** the ramp and the van are tags in the scene on a career day (`src/ui/setup-tags.js`), the van 6 m nearer the office (`setup.van`, `setup.you` and one office rig in `lookout-launch.js`; `npm run site-cards` was run), pilot talk goes on with a tap and ends when you walk off. To try: PLAYTEST, "A career day at the set-up area". Not tried on a real phone or controller.
- **Build 797:** the snap push-out (`src/sim/snap-push.js`, docs/PHYSICS.md under Pitch; `npm run snap-push`) and no more stall after a launch in wind with the bar a little out (`ZOOM_ENDS`, `PUSH_RAMP_S` in `src/sim/flight.js`). To try: PLAYTEST, "Snap push-out" and "Career weather 3. ridge lift, flight 11", on the phone. Not tried on a real phone or controller.
- **Build 796 (stays on DEV):** the Rio map, step 4 of 4: the Christ Run (docs/RIO.md, "The Christ Run"), stronger thermals in Rio only, and a site with one named task shows its name on the menu (`src/ui/menus.js`, `onlyTask`). To try: PLAYTEST, "Rio: the Christ Run". Flown by the test pilot only.
- **Build 795 (stays on DEV):** the Rio map, step 3 of 4: the city (`rio-city.js`, `rio-city-data.js`, 160 KB to download; docs/RIO.md, "The city"). To try: PLAYTEST, "Rio: the city". A computer on High draws about half as much again as at Lookout, a phone less than there; frame rates not measured on a real device.
- **Build 794 (stays on DEV):** Rio on the city's laser heights (docs/RIO.md, "How the survey is read"), the ramp 15 m higher, a sea wall on the beach; `rio-data.js` grows by 0.36 MB. To try: PLAYTEST, "Rio: the real mountains". Not seen on a real phone or graphics card.
- **Build 792 (stays on DEV):** the Rio map, step 2 of 4: the statue (`rio-christ.js`), people and things (`rio-props.js`), surf, sand, promenade, launch. To try: PLAYTEST, "Rio: the statue, the beach and the launch". Not seen on a real phone or graphics card. The owner must decide about the rights to the statue's image before Rio goes live (docs/RIO.md, "The statue").
- **Build 791 (stays on DEV):** the Rio map, step 1 of 4, behind `SW_FEATURES.rio` (docs/RIO.md). To try: PLAYTEST, "Rio: from the ramp to the beach". Not seen on a real phone or a real graphics card.
- **Build 791:** the glider's shadow leans with the ground (`leanOfGround` in `src/render/ground-shadow.js`). To try: land on any sloping field and look at the shadow.
- **Build 790:** 2x on the downwind leg of the guided flights (`DOWNWIND`, `TURNED` in `src/sim/school-ferry.js`) and on the aerotow out of the field (`OUT` in `src/sim/aerotow.js`), a one-finger look while the instructor flies, no glider set-up for a tow. To try: PLAYTEST, "Jordan and your first aerotow", on the phone (the first mountain flights passed on Build 796). Not tried on a real phone. FLY IT FOR ME is part of `src/testdrive/`, which stays off `main`.
- **Build 788:** the real cliff at Henson's Gap (docs/CLIFFS.md, "Henson's Gap"; `npm run hensons`). Take along `open-data/hensons-cliff-data.js` and run `npm run site-cards`. To try: PLAYTEST, "Henson's Gap: the cliff", on the phone. About a fifth to a third more triangles close to the cliff than before; not measured on a real phone.
- **Build 787:** smaller name tags in the van on phones (`.vanTag` in `src/ui/styles.css`), upright and sideways; the button under each stays as big. To try: PLAYTEST, "A career day at the set-up area". Seen in a desktop browser with phone sizes, not on a real phone.
- **Build 786:** the van stands 3 m nearer the office, other pilots keep off the road (`setup.rigs` and `setup.line` in `lookout-launch.js`), Dusty leans in at the van's door, a rated pilot is not asked who flies, no "you can sell it", and the controls card no longer fills the screen. To try: PLAYTEST has the steps. Not tried on a real phone. With the ten pilots of a Wingman Weekend two of them can still pass within 3.8 m on the way, as before.
- **Build 785:** a push out reaches the stall and the dive after it much later (`pushToStall` in `src/sim/flight.js`, docs/PHYSICS.md under Pitch; `npm run push-out`). The golden flights changed with it, on purpose. To try: passed on Build 796 ("I love how this feels").
- **Build 784:** the pieces of Lookout's ramp were built facing down, so the ramp lay striped in its own shadow (`quad` in `src/world/worlds/site-parts.js`; `npm run cliff` checks it). To try: PLAYTEST has a step. The sun's hour is drawn by chance, so the old stripes did not show on every visit.
- **Build 783:** the instrument on the bar is not drawn again where its glass is a speck (`src/render/vario.js`), and on phones its picture is half the size until you look at it. The FPS meter (DEV only) sits above the TAP TO RUN card. To try: PLAYTEST has a step, on the phone, with the FPS meter. That this was the cause of the slow frames on the owner's phone fits the numbers but is not proven.
- **Build 781:** the first launch at a mountain takes about half as long (docs/HOSTING-AND-STORAGE.md, "How a launch got twice as fast"). Take along `src/util/away.js`, `src/world/worlds/tree-plan-data.js` and `tools/make-tree-plan.cjs`, and run `npm run site-cards` on the release branch: the plan for the trees depends on the switches in `index.html`, and with another ground the launch plants them the slow way (`tests/tree-plan.cjs` says so). To try: PLAYTEST has a step, on the phone: how long it takes, and turning round in the first seconds. Measured in a desktop browser slowed down to a phone's speed, not on a real phone.
- **Build 780:** the published page sends its files joined and without comments. Take along `tools/join-files.mjs`, `tests/joined.cjs`, `tests/harness.cjs` and `acorn` in `package.json`: `pages.yml` joins `main` as soon as the script is there. Before the push, run `node tests/joined.cjs` on the release branch. Afterwards the page's source lists `src/joined/` files; if it doesn't, the deploy run on GitHub has a warning that says why, and the game went out unjoined. To go back, delete `tools/join-files.mjs` on `main`. An error message names a joined file: the comment above that place in it names the file in the repo.
- **Build 779:** on tilt, the mountain launches (Lookout, Henson's Gap, the Alps) take level before anything asks for the bar, as the training hills have since Build 667 (`settling` in `src/sim/launch-stance.js`). To try: PLAYTEST has a step, on the phone. Not tried on a real phone. Feel in the air is unchanged: leaning still pulls the bar a little there, and there is no extra allowance around level.
- **Build 778:** the flight display writes only what changed and the VG rope makes no throwaway lists (`src/ui/hud.js`, `src/render/vg-rope.js`). Nothing should look different. To try: PLAYTEST has a step. Whether a real phone runs smoother was not measured.
- **Build 777:** the map before leaves the memory when another is loaded (`src/render/gfx.js`, `src/world/engine-world.js`). Scripts and maps after eight maps on the phone settings: 136 MB, was 297. To try: PLAYTEST has a step, three maps in a row on the phone. Measured in a desktop browser with phone settings, not on a real phone.
- **Build 776:** maps, photos and music are kept through an update (`src/util/kept-files.js`), a broken download is tried again, the mountain is built faster (the built world is byte for byte the same), and a full browser no longer loses a career without a word (`src/services/save-room.js`). To try: fly Lookout on the phone, and again after the next DEV build: step 1 of the loading screen is over at once. PLAYTEST has a step for the card of a full browser. Take `site-cards.js` along, made on the release's own tree with `npm run site-cards`. Not tried on a real phone. Background: [HOSTING-AND-STORAGE.md](HOSTING-AND-STORAGE.md).
- **Build 775:** code that nothing used is gone (unused names, and Scenic Route's stand-in shapes from before its effects were built). Nothing to try: no change for players.

## Already shipped

What went out without the owner checking it one by one (v1.1.0 and earlier) is in [RELEASE-HISTORY.md](RELEASE-HISTORY.md). At each release, move this
file's notes there.

## Switches that differ

Before a release commit on `main`: the `SW_FEATURES` line in `index.html` as it is there now, without what docs/DEV-ONLY.md holds back (thermalFallout, florida, rio, moab, dolomites, raceCourse, scenic, summitDrop), no test menu and none of Scenic Route's files (one command: docs/DEV-ONLY.md), title "Sink or Soar", Lookout race mode off, the version as a string in `src/app/version.js` (`n: '1.1.0'`: a plain number there switches dev mode on for everybody). Keep the start-up lines that set `SW_STILL_MENU` and the `sw-still` class (SOS-189); after any change to `lookout.js` or `hensons.js` on `main`, run `npm run site-cards`.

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
