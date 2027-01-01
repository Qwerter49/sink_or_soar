# Release history: what shipped unchecked

An archive, newest first: grep it. The open list for the next release is [RELEASE-NEXT.md](RELEASE-NEXT.md).

## DEV notes of what went out with v1.2.0

- **Build 833:** MIX is the default music and FLIGHT MUSIC goes on and off, both asked by the owner for v1.2 (`SW_FEATURES.music2`; LIME stays behind `musicLime`). To try: PLAYTEST, "Mix from the start".
- **Build 831:** WHAT'S NEW for v1.1.0 and v1.2.0 on one card, at the owner's word (`RELEASE` in `src/ui/whats-new.js`) and the sources of Rio and Moab in the credits line (`src/app/version.js`). To try: PLAYTEST, "What's New for v1.2.0", on the phone. Seen in a browser at phone sizes only.
- **Build 828:** Max paints its big pictures a piece in each frame, on every map, and FRAME RATE starts at 60 there (docs/MAX-LOAD.md, "What is gentler"). It may make the resets of the owner's graphics card rarer; nobody can promise that. To try: PLAYTEST, "Max: switching, sharp ground, far woods, clear air", only when the owner says the card may be used. Not run on a real graphics card.
- **Build 826:** five new site pictures for Custom Flight (`src/ui/pictures/rack-*.svg`), and the page-turn row fits an upright phone (`journal.css`; also wrong in the live game until the release). To try: PLAYTEST, "Custom Flight: pictures and TURN BACK", on the phone. Seen in a browser at phone sizes only.
- **Build 824:** the rock picture on cliffs lies on the cliff itself (`OUT` in `src/world/worlds/jungfrau-rock.js`; Low and High, also in the live Alps), not half a metre in front of it. On DEV only: no wall in Wilson Arch, and the flight in to Moab ends facing the launch (docs/MOAB.md). To try: PLAYTEST, "Wilson Arch: through the opening" and "Career: the trip to Moab", on the phone. Not seen on a real phone.
- **Build 823:** a house thermal over each of the two little hills on a new career's thermal day (`schoolLift` in `lookout.js`), Dusty's advice to move up on the bumpier day, and Jungfrau Cup days from noon to 4 PM (`CUP.hours`; docs/TOUR.md, docs/FULL-DAY.md). To try: PLAYTEST, "Career weather 4", "Career weather 5" and "The Tour in the Alps". Not tried on a real phone.
- **Build 821 (stays on DEV):** the Dolomites, step 2 of 4: sharp rock (docs/DOLOMITES.md, "The rock"). It touches shared files: `terrain-tiles.js` (`world.tileReach`), `engine-world.js` (`dressGround`, `shadowsDrawn`), `gfx.js` (`applyTo` returns its material); other worlds don't use them. To try: PLAYTEST, "The Dolomites: sharp rock towers". Not seen on a real phone or a real graphics card.
- **Build 820:** the flight in on a career trip builds its ground ahead of the camera, and all ground builds more than twice as fast (docs/HOSTING-AND-STORAGE.md, "The flight in on a career trip"; `node tests/arrival-ground.cjs`). To try: PLAYTEST, "Career: the trip to Moab", on the phone. Not seen on a real phone.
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

## Not checked by the owner one by one before v1.1.0 went out

Build 774: production has version numbers (the owner, 2026-12-31); the next release is **v1.1.0**. `SW_BUILD.name` in `src/app/version.js` is what players read, on the main menu, in SEND FEEDBACK and over WHAT’S NEW. Only the type of `SW_BUILD.n` matters to the code (a number is DEV), so a version is as safe as the `r` numbers were; the score server keeps it as text. Nothing to try on DEV, which looks as before.

Build 771: the WHAT’S NEW card (`src/ui/whats-new.js`; test: `npm run whats-new`). The owner asked for a short change log that players see when they first open the new release. It needs no switch: each highlight shows only where its own `SW_FEATURES` switch is on, so a release that leaves a feature out leaves its line out too. Its "Every change" link opens `CHANGELOG.md` on `main`. For a later release, change `RELEASE` in that file (a new id and items). To try: TEST CHANGES, "The WHAT’S NEW card". Claude’s choices, waiting for the owner: the six highlights and their words, and who counts as having played before. Looked at in a headless browser at phone and computer sizes; not on a real phone or controller.

Build 770: the first flight off each Swiss launch follows Lena’s chalk talk (`GUIDE` in `src/modes/career-alps.js`, `src/ui/alps-guide.js`), the van stands at all four (`VANS` in `src/world/worlds/jungfrau-career.js`), and nobody goes to the ramp or behind the tug with a bagged glider, at every site (`setupFirst`). Try: the Swiss ticket step of the playtest run. Not tried: a whole guided flight by hand, a real phone or graphics card. `node tests/alps-guide.cjs`.

Build 772 (replaces the H3 start of 769): soaring rated at the start of a career (`SOARING` and `rateSoaring` in `src/modes/career.js`, `btnShowSoaring` in `index.html`; tests: `npm run great-day`, `node tests/career.cjs soaring`). The owner asked for it. Claude's choices, waiting for the owner: 40 hours on the sail as medium condition, the log of 3 hours with the 25 flights, and the $145 of the skipped school. The gear is the owner's: pod, full face helmet, parachute, vario. To try: TEST CHANGES, "I’m soaring rated: a used Falcon", on a phone held both ways up. Not tested on a real phone, controller or graphics card.

Build 768: the credits line under More (`src/app/version.js`) names ESA WorldCover, and ©swisstopo where the Jungfrau map is on. swisstopo asks for the source to be named, and career mode and Golden Hour never showed it. Nothing to try. With it, tests that were out of date: `hensons`, and `tour` and `setup-stages` also run on a production tree now.

Build 765: stored gliders stand nose to the cliff (`glider.yaw` in `boxPlaces`, `src/world/worlds/lookout-launch.js`; for everyone at Lookout), a bought used glider's poster stays marked BOUGHT for 3 game days (`putUp` in `src/modes/career.js`), and, with `SW_FEATURES.setupStages`, a set-up stored glider breaks down again before it is put away, and a PC has the animated set-up only (`src/ui/setup-stages.js`). Tests: `npm run sales`, `node tests/setup-stages.cjs`, `node tests/glider-boxes.cjs`. To try: TEST CHANGES, "Break down and set up your stored gliders" and "Used gliders on the office wall".

Build 762: chalk talk boards painted from the world (`src/ui/chalk-map.js`; marks, close-up and words in `src/ui/chalk-talk.js`; test: `npm run chalk`). The owner asked for more realistic, more useful maps. To try: CHALK TALK at Lookout, Henson’s Gap and the Niederhorn, on a phone held upright too, and whether the close-up of the landing field helps. Painting a board takes under a second on a computer in a headless browser; not timed on a phone. Florida’s board waits for the rework of that map.

Build 761 (replaces 733 and 736): the first mountain flights. Who flies where is `TAKES`, `SLOW_AT`, `PATTERN` in `src/sim/school-ferry.js`; the small cards are `CUES` in `src/ui/flight-talk.js` and `flight()` in `src/ui/talk-words.js`; the arrows and names on the ground are `src/ui/approach-marks.js`; test: `node tests/flight-talk.cjs`. The owner asked: flight 1 with only the launch and the landing for the pilot, the approach from flight 2, normal speed once over the field, small cards that don't pause, a marker for each part of the approach, no box pattern on the first flight. It also fixes a fault of 733: the pattern was flown the wrong way round, so flights 1 and 2 landed with the wind. Claude's choices, waiting for the owner: Dusty takes the bar 5 s after take-off and gives it back on final at about 65 ft; the box is named on flight 3; the arrows stay through the ten guided flights. To try: TEST CHANGES, "First mountain flights: you launch and land, then the approach is yours".

Build 761, too: after the great flying day you wake up in your van with Dusty in it (`VAN` in `src/scenes/great-day.js`, `lodge` in `src/ui/van-home.js`; test: `npm run great-day`). Only with `SW_FEATURES.vanHome`; without it he pops up in the air as before. To try: TEST CHANGES, "The great flying day: you wake up in your van". Neither was tested on a real phone, controller or graphics card.

Build 759: SPEED UP THE DAY is back at the set-up area in career mode (it was hidden with the van since 717). Try: go outside the van and hold it, on the phone too. Controller: hold X, B goes into the van.

Build 764: the tow line over the base tube (`drawLine`, `SHOULDER`, `NOSE` in `src/sim/aerotow.js`; test: `npm run aerotow`). DEV only with the aerotow. The owner asked for it. To try with the lockouts below, in both cameras.

Build 755: lockouts on aerotow can be saved (`SAVE`, `DRIFT`, `LOCK_FULL`, `SIDE_OUT` at the top of `src/sim/aerotow.js`; the numbers before and after: docs/AEROTOW.md; test: `npm run aerotow`). DEV only with the aerotow. The owner asked for it. Flown by simulated pilots only, on keys, touch, tilt and a controller. To try: TEST CHANGES, "Aerotow: drift off and come back".

**Held back from `main` at the owner's word (2026-12-31). Do not add their switches to `main`'s `SW_FEATURES` line:**

- Florida (`florida`): the map needs a major rework. Off everywhere until then: menu, career, the Tour, aerotow.
- The Cloudland run (`raceCourse`): not approved, to be refined first.
- Scenic Route (`scenic`): stays behind the DEV settings for now.

Build 754: the main menu has two tabs, FLY and GOLDEN HOUR, and Scenic Route is reached only from the DEV screen (`src/golden/boot.js`, `src/scenic/boot.js`; test: `node tests/scenic.cjs`). The owner asked for it: fewer cards over the background. Without `SW_FEATURES.golden` there are no tabs. To try: TEST CHANGES, "Main menu: Golden Hour on its own tab", on a computer and a phone both ways up. Not tested on a real phone, controller or graphics card.

Build 750: a more gradual controller roll without flicks (`PAD_ROLL` in `src/input/devices.js`: `out` higher rolls in quicker, `home` is the way back through the centre; test: `npm run controller`). The owner asked for it. It holds at 2x to 20x as well, where the stick had no limit from 10x up. To try, with a real controller: a quick push, half stick and full stick off the launch and in flight, a turn onto final, 10x, and linked wingovers. Gradual enough, or too slow low down?

Build 748: on Max in the Swiss Alps, the first moment of a flight (`uPSoft`, `behind` in `src/render/ultra/country.js`). The far country's picture takes some 40 frames to paint there; until a fine level is done, the next coarser one shows. Seen at Mürren and Lookout on a GTX 980 Ti at 960x540, as still pictures. To try: start a flight in the Alps on Max and watch the ground in the first second; go back to launch after a long flight.

Build 747: the Niederhorn is the main launch of the career's Swiss trip (`RULE.opens`, `RULE.early`, `cupSites` in `src/modes/career-alps.js`; test: `node tests/career-alps.cjs`). To try: the flight in, a day on the ramp, landing at Lehn, and whether the order of the launches feels right.

Build 757: the other pilots set up, walk the road and have characters. The owner’s notes from the Build 752 playtest: pilots walked through each other, should walk on the road to get in line, should set up their gliders, and should have personalities instead of weather reports. The line (`src/modes/launch-line.js`): each place in `setup.rigs` has a `way` out to the line’s own way; pilots wait for a gap there and never pass each other, so the order in line is the order on the road, and `runLine` only lets the first one go. Setting up (`src/modes/pilot-gliders.js`): the steps of `src/render/setup-film.js`, 5 minutes (`SET_UP`), three at a time (`KITS`, two on phones), the pilot walks round it (`WORK`). Words: `src/ui/setup-pilot-words.js`. Claude’s choices: those numbers, crew pilots come half an hour before they fly instead of an hour, and every word. A first in line who doesn’t like the air steps out for the others. To try: TEST CHANGES, “Other pilots set up, walk the road and line up” and “Pilots to talk to at the set-up area”. Tests: `npm run launch-line`, `npm run setup-pilots`; pictures: `tests/playtest/setup-pilots.cjs`. Not tested on a real phone, controller or graphics card.

Build 753: you can walk from the Henson’s Gap set-up area to Burnside (career mode only, so DEV only with Henson’s Gap; `TRAIL_AREA`, `TRAIL`, `WALK` in `src/world/worlds/hensons-launch.js`). The owner asked for it in the Build 752 playtest. Claude’s choices: where the trail runs and its width, the trees along it. No launching from Burnside. To try: TEST CHANGES, “Henson’s Gap: the ramp and the set-up area”. Not tested on a real phone, controller or graphics card.

Build 745: clearer air and a bluer sky on Max, every map (`AIR.max.clear` in `src/render/ultra/core.js`: 0 milky, 1 clearest, now 0.9; `EDGE` and `VIEW` hide the end of the map). The owner asked for it. Ultra and lower levels are drawn as before. Seen at Lookout at midday, 8:12 AM and 7:24 PM; the Alps only from afar, Florida, Henson’s Gap and the training hills not yet. To try: the Build 745 entry in TEST CHANGES, and the Alps and Florida.

Build 743: chalk talks (`src/ui/chalk-talk.js`; `talkDue` in `src/modes/career.js`; Lookout’s board behind `SW_FEATURES.chalkTalk`, the others come with their sites’ switches; test: `npm run chalk`). The owner asked for a guru with a chalk talk at each new site. Claude’s choices, waiting for the owner: who tells which (Bev is new and made up); it comes once, at the door of the van or at the set-up area, and in Florida before the first tow; Lookout has a board to ask for only, since Dusty teaches it in the air. To try: the three “Chalk talk” entries in TEST CHANGES; on a phone held upright too. Looked at in a headless browser only, not on a real phone, controller or graphics card.

Build 742: how far single trees stand on Max follows your height over the woods (`follow`, `LOW`, `HIGH`, `UP` in `src/render/ultra/forest.js`). The owner asked for it. TREE DISTANCE still scales it. Claude’s choices: 1,000 m up to 80 m over the woods, 540 m from 400 m up. Compared at Lookout on a GTX 980 Ti at 960x540: no difference in time per picture that could be measured. To try: the Build 742 entry in TEST CHANGES, and whether it stays smooth at full window size.

Build 741: the woods from about 450 m to 2,300 m away on Max (`swAmong`, `CREST` in `src/render/ultra/country.js`; `skirt` in `src/world/canopy.js`). Every map with solid woods, the Alps too. Other graphics levels are drawn as before.

Build 739: shorter Tour seasons (`STOPS`, `CHAMPION` in `src/modes/tour.js`; test: `npm run tour`; docs/TOUR.md has the season and the hours). The owner asked for shorter seasons. Claude's choices, waiting for the owner: 6 days in the sport class, 11 in the open one, which comps went, and smaller champion's prizes so that a day pays about as much as before. To try: TEST CHANGES, "The Tour: the seven-day Final, open class" and "The Tour: Florida, three days".

Build 738: Lookout’s real cliffs (`src/world/worlds/lookout-cliff.js`, `rock-face.js`, data by `tools/cliff/make.py`; [CLIFFS.md](CLIFFS.md) says what is real and how it works; test: `npm run cliff`). For everyone who flies at Lookout, no switch. The owner asked for a more accurate and prettier cliffline, above all away from launch. Claude’s choices: the mile either side of launch stays as it is; ridge lift is held at about what it was (`FAR_K` in `lookout.js`); a few houses that would stand on rock are gone. To try: TEST CHANGES, "The real cliffs, north-east" and "south-west". Not tried on a real phone: watch for a stutter as you fly close along the rock.
Build 737: the Swiss Alps on Max, only with `SW_FEATURES.jungfrau` (docs/JUNGFRAU-MAX.md; `src/render/ultra/alps*.js`). Every other graphics level and map is drawn as before. To try on a PC on Max: the walls, the towns, the waterfalls and the low clouds from the air, and whether it runs smoothly.

Build 735: the Tour, career mode's end game (`SW_FEATURES.tour`; `src/modes/tour.js`, `src/ui/rival-words.js`, `src/ui/tour-ui.js`; test: `npm run tour`; docs/TOUR.md has the whole season, its money and the pilots). The owner asked for personalities, rivalries, smack talk, scores that add up, 1 to 7 day comps, a next season, and Florida and the Alps as the harder ones. Claude's choices, waiting for the owner: the six characters and all they say; a $50 one-day opener so that anybody gets in; the prices, prizes and points; bets of 5% of your money; that the rivals get better after each season you win; three days between comps; that the Jungfrau Cup counts whenever you fly it, once a season, for 350 points, the most of all. The other pilots in Florida appear at the end of their tow; they have no tug. Outside career mode Florida's tasks are still flown alone, but their race too now starts 8 minutes after the tow begins (it was 3). To try: TEST CHANGES, the five entries that begin with "The Tour" or "NEXT SEASON".

Build 729: the Swiss Alps in career mode, DEV only (`SW_FEATURES.alpsCareer`, needs `SW_FEATURES.jungfrau`; docs/ALPS-TRIP.md; `RULE`, `CUP`, `TASKS`, `PILOTS` in `src/modes/career-alps.js`; test: `node tests/career-alps.cjs`). The owner asked for the unlock about 10 flights after a Sport 3 or Gecko, the $300 ticket, sport and open tasks, discovery and a three day comp at the end. Claude’s choices, waiting for the owner: five flights at Henson’s Gap first; a ticket for every trip; what opens each launch and the Cup; the Cup’s entry ($100), prizes and scoring; it is back after seven days; the other pilots start in the air and fly to a result worked out before; they fly on your first flight of the day only; no aerotow, boxes, office or big jobs there. To try: the three “Swiss Alps” entries in TEST CHANGES. Not tested on a real phone, controller or graphics card.

Build 727: Golden Hour runs and Scenic Route legs are in the flight record (`src/services/flight-log-modes.js`, only with `SW_FEATURES.flightLog`; test: `npm run scores`). The modes play as before. Scenic legs carry no score, and their distance is the farthest from where the leg started. To try: fly one of each on DEV, then look at the private page with "Show them too".

Build 723: the pilot coming upright, going prone, flaring and landing (`PARTS`, `HANDS`, `FINAL`, `STEPS` in `src/render/pilot-pose.js`; `touchdownEase`, `easeElbow` in `src/render/glider-model.js`; test: `npm run pilot-pose`). Drawing only. The owner asked for more key frames in the transition, feet on the ground and hands that don't slide in the flare. Claude's choices: the glider is drawn running on for up to about 1 m after a touchdown, so that it doesn't stop dead. To try: TEST CHANGES, "Coming upright, the flare and the steps after it". Not tested on a real phone or graphics card.

Build 722: the pilot name at the first start and a record of each flight (`SW_FEATURES.flightLog`; `src/services/flight-log.js`, `tools/scores/`; test: `npm run scores`). The owner asked for it, to track all flights. The server is shared with the live game and already takes the records; live players send them only after a release (turn `flightLog` on there). Until then the live build’s flights show on the private page with site, time and distance only where the flight counted for a board. Claude’s choices, waiting for the owner: a name is required (SUGGEST ONE is there), flights left early are kept but not counted, DEV and the owner’s devices are hidden on the private page unless asked for, 4,000 flight rows a day at most, kept a year. To try: TEST CHANGES, "Your name at the first start"; fly on DEV, then open the private page with "Show them too". Not tested on a real phone or controller.

Build 721: Max only, the far country of a new flight in pieces of at most 1,024 x 1,024 (`PIECE` in `src/render/ultra/country.js`), each sent to the card as its own job. A precaution: Windows restarts the graphics driver when one job takes over 2 s, and one of these was 16.8 million pixels. No player is known to have hit it.

Build 720: Max only, ghosts (`pilotOf`, `PILOT_BOX`, `LIMBS` in `src/render/ultra/lens.js`; `edge` and `BARED` in `src/render/ultra/clouds-max.js`). The owner saw them in the clouds and on the pod going prone. The causes: where old frames were put back in place, a cloud counted as part of the ground or sky far behind it, and the pilot as a fixed part of the wing. Compared with the old code at Lookout beside clouds and while going prone: much less, not nothing; the hands on the uprights still show a faint double line. To try, on a computer on Max: TEST CHANGES, "Ghosts in the clouds and on the pod". Not looked at yet: inside a cloud, the flare, a Full day, the frame rate.

Build 719: Henson’s Gap rebuilt (`src/world/worlds/hensons-launch.js` the top, `hensons-site.js` the landing field; all of the site’s map moved 62 m under the ramp, `SX`, `SZ` in `hensons.js`; tests: `npm run hensons`, pictures: `tests/playtest/hensons.cjs` and `hensons-setup.cjs`). The map, the ramp and what is built are for everyone who flies there; the boxes, the van, the tasks and Greg’s words only show in career mode there (`SW_FEATURES.hensonsCareer`, `vanHome`). The owner asked for the set-up area under trees, Burnside, a radial ramp true to the photos, the clubhouse, room for all that Lookout’s set-up area has including the van, and nothing for sale. Claude’s choices, waiting for the owner: the ramp is 18 m long (the real one about 16) so that the run feels as before, and keeps the red line; which tree stands where, the storage boxes, the cars; the course of the big power line, which the club names but does not draw; you can’t launch from Burnside or the paraglider slope; no aerotow; pay for the new tasks is $35 and $50 a course. To try: TEST CHANGES, the Henson’s Gap entries. Not tested on a real phone, controller or graphics card.
Build 716: Max only, the picture stays sharp in motion (`KEEP`, `CLOSE`, `CORE`, `FLOOR` in `src/render/ultra/lens.js`). The owner saw the ground blur at launch. The cause: the old frames counted for too much where things pass by fast, and the ground under the glider was taken for a part of it. Measured off the ramp at Lookout, the trees below kept about 60% of their detail in motion before and about 90% now. To try, on a computer on Max: TEST CHANGES, "Sharp ground at launch on Max"; look for flicker in the leaves when you turn fast. Also looked at while running and taking off at Henson's Gap (Build 719) and, on its own branch, at Mürren. Not looked at yet: other graphics cards, the frame rate.
Build 715: the weather days of 704 in the owner's order (crosswind 6, glass-off 9, ridge 11, thermals 13, then bumpy 17), and Dusty offers to skip the clock to each (`at` in `src/modes/career-weather.js`; `skipTo` in `src/ui/career-ui.js`). Nobody flies you to the field on the glass-off day now, not the ridge day. To try: the "Career weather 1 to 5" entries in TEST CHANGES.
Build 714: flights that start in the air open prone (`poseAtOnce` in `src/render/glider-model.js`, called by `placeFlying` and the aerotow's start; test: `npm run air-starts`). To try: TEST CHANGES, "Flights in the air start lying down", or any flight with the start set to tow.

Build 712: a free first Falcon in career mode (`firstGlider` in `src/modes/career.js`; test: `node tests/career.cjs gift`). The owner asked for it: fully un-upgraded and bagged out, sellable, with the rental always there. Claude's choices, waiting for the owner: given at the fourth mountain flight (or on skipping school); 80 hours on the sail, so no efficiency; it looks like the used Falcon; it becomes the glider you fly; it sells for $50 ($100 used price, halved); you can't buy another Falcon until you sell it; a career past that point with no glider of its own gets it on loading, one that has a glider gets nothing. To try: TEST CHANGES, "Your first Falcon, free". Not tested on a real phone or controller.
Build 710: the other pilots' gliders and their line (`src/modes/launch-line.js`, `src/modes/pilot-gliders.js`, the line's rules in `src/modes/day-rivals.js` `runLine`; places are `setup.rigs` and `setup.line` in the world's file; test: `npm run launch-line`). It needs `src/render/setup-kit.js` (Build 706) for the gliders that are being set up. The owner asked for pilots who set up in the set-up area, take their glider and get in line, and a line that curves into the set-up area. Claude's choices, waiting for the owner: 3 minutes in line at least (`CHECKS`), 40 s between two launches instead of 20 (`RAMP_GAP`), the ramp is yours for 90 s (`YOURS`), setting up takes 8 minutes (`SET_UP`), the midday pilots come from 11:06 on (`NOON`). To try: stand at the set-up area around 11:15 and at 12:30 on a career day, walk through the line, stand on the ramp with them behind you, a Wingman Weekend with all ten, the frame rate on the phone.

Build 707: payment plans in career mode, DEV only (`SW_FEATURES.payPlans`; `PLAN`, `earn`, `chargePlan` in `src/modes/career.js`; test: `npm run pay-plans`). The owner asked to buy things for half price and pay the rest over a week in game. Claude's choices, waiting for the owner: a week only up to $500 and four weeks above it; one plan at a time; a payment you can't make is late and comes out of the next money you earn (task, sponsor, work, photo, prize or daily pay, but not a sale); nothing is taken back; the glider with something unpaid on it can't be sold; you can pay it all off in the SHOP; repairs, spares aside, are paid in full; career saves are now rules 707, so an older page waits instead of taking a newer linked career. To try: TEST CHANGES, "Payment plans in the shop". Not tested on a real phone or controller.

Build 705: other pilots to talk to at the set-up area (`src/ui/setup-pilots.js`: `COUNT`, looks, words; spots are `setup.pilots` in the world's file; test: `node tests/setup-pilots.cjs`). The owner asked for bean-shaped pilots who are there occasionally. Claude's choices: nobody on half the days, three at most, in career mode the day's crew by name, outside it they leave at their hour without appearing in the sky, and the lift they point to is the strongest working thermal within 4 km. To try: TEST CHANGES, "Pilots to talk to at the set-up area". Not tested on a real phone, controller or graphics card.

Build 704: weather days in a new career (`LESSONS` in `src/modes/career-weather.js`; Dusty's words are `weatherDay` in `src/ui/talk-words.js`; test: `npm run career`). Claude's choices: ridge from flight 6, crosswind 9, thermals 11, glass-off 13, bumpy 17; nobody flies you to the field on the ridge day; a reserve on loan on all of them but the crosswind; midday without your own gear on the thermal (till 2 PM) and bumpy (till 1 PM) days. To try: the five "Career weather" entries in TEST CHANGES.

Build 702: used glider posters and the porch shop in career mode (`src/ui/setup-shop.js`; the listings, prices and `GOODS` in `src/modes/career.js`, numbers in `AD_*`; test: `npm run sales`). To try: TEST CHANGES, "Used gliders on the office wall" and "Gear for sale under the office porch" (each gives you $9,000). Claude's choices, waiting for the owner: a price moves 1% for every hour of wear under or over 50, a patched sail takes 15% off, fitted aero parts add 60% of what they cost, and a lock stamp (AT n FLIGHTS, YOU HAVE ONE) stays on the poster instead of hiding it. Not tested on a real phone, controller or graphics card.
Build 701: levelling (`LEVEL_BAR`, `LEVEL_PUSH` in `src/sim/flight.js`, `KEEP.push` in `src/input/key-bank.js`; test: `npm run levelling`). The owner asked for it: pushing out even a little should level the glider. Claude's choices: 60% of the full roll rate for the push, 70% for the bar against the bank, a turn held with roll stays, and a push past a quarter of the travel ends a bank that the keys hold. To try: bank 45 degrees, let the roll go and push out a little; circle in a thermal a little pushed out; link wingovers. Not tested on a real phone or controller.

Build 700: one career on phone and computer (`src/services/career-link.js`, `src/ui/career-link-ui.js`, `tools/careers/`; switch `SW_FEATURES.careerLink`; test: `npm run career-link`). Since Build 773 linking keeps the further career, wherever it is (the owner's rule, in place of the computer's always winning): mountain flights flown, then airtime, step, lesson, day and money, without a rated start's head start. Claude's choices: level careers keep the computer's, two of a kind the one of the device that shows the code; later the newest save wins; when both flew without a connection you are asked, unless one of them has no flight, day or money more than the save both know; a replaced career is kept on its device (the last three) and can be put back; RESTART CAREER restarts it on both; settings, bests outside career mode and workshop designs outside career mode are not shared. To try: TEST CHANGES, "One career on phone and computer", on both devices; then the real thing on the DEV page (the DEV career, not the live one): main menu, More, LINK A DEVICE. Fly on one, press CAREER on the other. Try it once in airplane mode. Tried in Chromium at phone and desktop sizes with a stand-in server. Not tested on a real phone or controller.

Build 703: Henson’s Gap in career mode, DEV only (`SW_FEATURES.hensonsCareer`; `HENSONS`, `siteOf` in `src/modes/career.js`; `SETUP` and `sights` in `src/world/worlds/hensons.js`; `moveTo` in `src/modes/full-day.js`). Claude’s choices: $100 once; you keep flying Henson’s until you pick Lookout; events stay at Lookout. To try: TEST CHANGES has joining and a day there.

Build 699: discovery in career mode (`sights` in `src/world/worlds/lookout.js`, `src/modes/discovery.js`, `discover` and `photoPay` in `src/modes/career.js`; test: `npm run discovery`). The owner asked for points for flying over scenery the first time, smaller and more than the tasks, and money for a photo with the thing in it. Claude's choices: which 29 places, 1, 2 or 3 points, $5 a photo once a place, that a photo pays without having flown over the place, and that the photo button is there in career flights with RECORDING off. Points buy nothing yet. To try: DEV > TEST CHANGES, the two Discovery entries. Not tested on a real phone, controller or graphics card.

Build 696: the Cloudland run, a race course at Lookout (`LANE`, `GATES`, `NEEDLES`, `SHAPE` in `src/world/worlds/lookout-course.js`; `MEDALS`, `PACE`, `WIND` in `src/modes/race.js`; test: `npm run race-course`; pictures: `tests/playtest/race.cjs`). Behind `SW_FEATURES.raceCourse`. Claude's choices: the line, calm air so that times compare, game speed 150% all the way, no autopilots, 150 points a second under 4 minutes, and the medals at 20,000, 45,000 and 70,000. A simulated pilot gets through all 20 gates on every glider in 105 to 145 s. To try: can you follow it, is it fast enough, are the gates too tight, are the medals fair? Look at the lane from launch and in career mode too: it is cut into the same map. Not tested on a real phone, controller or graphics card.

Build 695: you fly the great flying day (`src/scenes/dream-flight.js`; the handover and Dusty's wake-up in `src/scenes/great-day.js`; test: `npm run great-day`). Claude's choices: you take over 15 s into the stunt pilot's flight, the three tricks, the air lifting you near the ground, a crash or a touchdown waking you, Dusty coming after 150 s at the latest, his words, and SKIP during the film still going straight to the last card with nothing flown. To try: DEV > SCENES > GREAT FLYING DAY, or start the career over. Try it on the phone with your own steering: can you get the wingovers and the loop? Not tested on a real phone, controller or graphics card.

Build 694: five lessons at the training hills (`LESSONS` in `src/modes/lessons.js`, `SMALL_HILL`, `BIG_HILL` and `upToDate` in `src/modes/career.js`; tests: `npm run lessons`, `career`, `tilt-lessons`). To try: start a career over and take the hills: five lessons, then Lookout. Not tested on a real phone.

Build 693: career sponsors and early tasks (`SPONSOR`, `SPORT_CLASS`, `TEAR`, `nextDay`, `setSolo` in `src/modes/career.js`; `EXTRA` and `GUIDED` in `src/modes/career-tasks.js`; test: `npm run career`). The owner approved the four money and pacing changes and asked for more early tasks and sponsorships. Claude's choices: what a decent flight is (5 minutes, on your feet, not flown in part by the instructor), what a flight pays (`sponsorPay`), that the sponsor pays only for flights on its own wings and stays for good, the side jobs and what they pay (no recognition), and 25% and 40% for tears (a torn-beyond-mending sail still costs a new sail). To try: DEV > the career's DEV page > Flight 21: fly more than 5 minutes and land on your feet, and Willie should bring the offer; the LOGBOOK shows the sponsor. TASKS lists the side jobs. Jump to Daily flying, flight 5: Dusty offers you the whole flight. Is the pay right? Not tested on a real phone or controller.

Build 692: career money, from 1,800 simulated careers on the game's own numbers (`OPEN_CLASS`, `SCRAP` and `sellPrice` in `src/modes/career.js`; Greg's card `open` in `src/ui/talk-words.js`; test: `npm run career`). The open class gliders have their own gate, 75 flights and 15 hours, and a glider that needs mending sells for less. Both are Claude's choices; the gate replaces an earlier choice of Claude's (the Litespeed had the Sport 3's gate), no price or pay that the owner set was changed. To try: DEV > the career's DEV page > Hill instructor: the shop should offer the Sport 3 and the Gecko but not the Litespeed, and the goal line should count down to it. Then jump to Open class gliders: Greg's card comes, and the Litespeed and the T3 can be bought. Break a glider of your own and look at its SELL price in the shop.

Build 689 and 690: skipping all the training with a rating (`skipSchool` in `src/modes/career.js`; Dusty's words are `ASK` in `src/scenes/great-day.js` and the mountain card in `src/ui/talk-words.js`; test: `node tests/great-day.cjs`). To try: start the career over, press SKIP or watch the scene, pick I HAVE A RATING, and check that Dusty's mountain briefing comes and then a whole day on the Falcon. Also check the other button still leads to lesson 1. A skipper gets day 4, $145 and the recognition of the four school flights, and nobody is asked to prove the rating. Not tested on a real phone or controller.

Build 685: the rental can't be totaled (`worst` in `src/modes/career.js`). To try: fly the rental into the ground or a tree as hard as you can. The result should say the control frame broke, and the shop should fix it for free.

Build 684: LEVEL on the GRAPHICS SETTINGS page (`gfxLevels`, `makeMax` in `src/ui/graphics-settings.js`; `#quality` in `index.html`). To try on a computer: fly, pause, GRAPHICS, pick Max, then BACK: the flight goes on. The first Max on a new build stands still for up to a minute. Not tested on a real graphics card.

Build 683: the controller's roll (`PAD_ROLL` in `src/input/devices.js`: `cap` higher is quicker, `off` is the roll just off the launch; test: `npm run controller`). Cause: the stick reached full bar in under 0.2 s, and since the faster game speed (Build 591, 175% since 610) the Falcon banked up to 60 degrees in half a second off the launch; production has it too. To try, with a controller: launch the Falcon and turn along the ridge, circle in a thermal, then a wingover on the Sport 3. Still too sharp, or now too slow? Touch, tilt and keys are unchanged. Not tested on a real controller.

Build 681: the school's rental Falcon is mended for free in career mode (test: `npm run career`). To try: fly the rental, break a tube or tear the sail, and fix it in the shop, also with no money. A totaled rental still can't be mended.

Build 680: the Woody Valley Tenax 4 (`TENAX_PTS` and `PRICE.tenax` in `src/modes/career.js`; test: `node tests/career.cjs`). The $300 price is Claude's choice. To try: in career mode with a pod harness, buy it in the shop or try it on in the workshop, and check the efficiency goes up by one.

Build 679: the Woody Valley Libero in the workshop (`HARNESSES` and `LIBERO_SIDES` in `src/config/glider-setup.js`; test: `node tests/workshop.cjs`). Its look is from the maker's description, not yet compared with their pictures. To try: WORKSHOP, Gear, Harness: Woody Valley Libero, then the side stripe colors; fly with it and look from the chase camera.

Build 678: Wills Wing or Moyes in the workshop (`MAKERS`, `makers` in `src/workshop/rack.js`; test: `node tests/workshop.cjs`). To try: open the workshop and switch between the two, also on the phone upright and sideways. Picking a maker only shows its gliders; you keep flying yours until you tap a card. The G key and Y button still step through every glider, now one maker after the other. In career mode a maker that you own no glider of is greyed. Seen in Chromium at desktop and phone sizes, not on a real phone or controller.

Build 677: the Gecko's wingovers had no extra sink and less pull than the Sport 3's (`like: 'sport'` in `src/config/gliders.js`; also live in 672r). To try: a few linked wingovers on the Gecko, VG loose; they should feel like the Sport 3's and stop 5 degrees of bank earlier.

Build 676: the Wills Wing T3 144 (`t3` in `src/config/gliders.js`, `OUTLINES.t3` in `src/render/wing-shape.js`, `t3W` in `src/render/sail-layouts.js`; [T3.md](T3.md) has the sources and which numbers are choices). To try: pick the T3 in a free flight and fly it against the Litespeed: thermal, glide with full VG, a loop. Look at the sail from above and below, and change its colors in the workshop. In career mode, see it in the shop. Does it feel competitive, and is the look right?

Build 675: the Moyes Malibu 2 ([MALIBU.md](MALIBU.md)). To try: pick it in CUSTOM FLIGHT and fly it; in the workshop, Topsail, change the rim, mainsail and undersurface and look from above and below; are the colors, the lettering and the Technora right? Are the career prices right? Not tested on a real phone, controller or graphics card.

Build 756: the pilot's body moves on the monkey bar (`MONKEY` in `src/render/pilot-pose.js`, drawing only; test: `npm run monkey-bar`, pictures: `tests/playtest/monkey.cjs`), and the waddle of Build 673 is a light step now (`SWAY`, `BOUNCE`, `ROLL` in `src/ui/setup-walk.js`). To try: TEST CHANGES, "Monkey bar: how the pilot moves", also in the helmet cam and in rough air; a walk at the set-up area.

Build 673: a waddle at the set-up area (`STRIDE`, `SWAY`, `BOUNCE`, `ROLL` in `src/ui/setup-walk.js`; test: `node tests/setup-walk.cjs`). To try, on the phone: walk about with the joystick. Funny enough, or too much for the stomach? A device set to reduce motion still glides. Not tested on a real phone or controller.

## Not checked by the owner one by one before 672r went out

The owner gave the word for 672r, the pilot release, on 2026-12-30 ("Everything looks good"). The notes below are what each build asked to have tried; whatever fails becomes a ticket.

Build 672: the great flying day as Jay asked after Build 666, shown to Jay as a video first (`ARRIVES`, `MOVES` and `PARKED` in `src/scenes/show-flights.js`; `CHASE`, `ENDING`, `WORDS` and `RUSH` in `src/scenes/great-day.js`). To try: RESTART CAREER from the set-up area, then CAREER: nothing but Dusty and his card on the screen; his way in is one turn into the dive now (`entry`), and you stand still until he banks so that the windsock never hides him; listen for the wind, which should come only with the swoop; do the two crabbing pilots look right? Not tested on a real phone or controller; the sound was checked by its levels, not by ear.

Build 671: Dusty's box pattern and landing cards fit a phone held upright (`.ccMap` rules in `src/ui/styles.css`); production 658r has the hidden NEXT too. To try, on the phone, upright: start a career's mountain talk (or read it on a new career) and press NEXT through the two map cards. Checked in Chromium's phone view from 320 x 480 to 412 x 800, not on a real phone.

Build 670: no HIGHLIGHTS, SAVE REEL or ANALYSIS on the results at the training hills (`showResult` in `src/ui/menus.js`; test: `npm run hills`). To try: land at the hills, and fly a lesson; then check one Lookout flight still has them.

Build 668: a new player on a phone or tablet is asked TILT or TOUCH (`#steerAsk`, `src/input/steering.js`). To try, on the phone: TEST CHANGES, "First start on a phone", upright and sideways. On an iPhone, a real first visit matters too: tapping TILT there should bring up the motion access question (a private tab gives a first visit). Claude's choices: asked until one is picked; players with flights, a career, a name or a score are not asked; computers with a touch screen are not asked. Tested in Chromium's phone view. Not tested on a real phone or iPhone Safari.

Build 667: lessons on tilt (`settling` in `src/sim/launch-stance.js`, `tiltTip` and `HILLS_REST` in `src/input/devices.js`; test: `npm run tilt-lessons`). To try, on the phone with STEERING on TILT: lessons 1, 4, 6 and 9. Does HOLD THE PHONE STILL go away soon enough, do turns answer, does the flare still come when you tip the phone back? Flown with made-up tilt readings only, not on a real phone.

Build 666: a new career opens with Dusty and the great flying day (`src/scenes/great-day.js`, `dusty.js`, `show-flights.js`; the hook is in `fly` in `src/ui/career-ui.js`). To try, on the phone: RESTART CAREER, then CAREER, and watch it through once upright and once sideways; the test menu's entry does the same. Is Dusty's jump funny enough, is the view calm enough now, does the flight out behind the pilot feel like the promo's last shot, does it run smoothly? Claude's choices: evening light that goes from 6:24 to 7:27 PM during the scene; SKIP leads to the training hills too; careers that have begun do not get it. A new career now loads Lookout first and then the training hills, so the first start takes longer. Not tested on a real phone, controller or graphics card, and nobody has listened to it.

Build 665: deep wingovers carve over the top (`WO_ROLL_RATE`, `WO_OPEN`, `WO_CLOSE`, `WO_CARVE` in `src/sim/wingover.js`; test: `npm run wingover`). To try, on the Litespeed, the Sport 3 and the Gecko: a full dive, then full roll and push out, one by one and linked, and look at them in the highlight reel. Is the swing over the top smooth, and still quick enough to link? The Litespeed still goes to 179° on full input: too far over? Let go after one: the glider keeps some of its speed and eases back to trim. Measured in Node in still air; not tried on a real phone or controller.

Build 664: Jay's test results of 663. To try, all in TEST CHANGES: stall on the monkey bar from trim and out of a dive, in High wind; the parachute ride at 20x; loops on the Litespeed at 60 mph; WHAT? in OPEN TASKS; WORKSHOP on the day's card. Not tried on a real phone or controller.

Build 662: shared scoreboard and who has played (`src/services/online.js`, `tools/scores/`; test: `npm run scores`). Behind `SW_FEATURES.online`; the server is set up (Build 663). To try: fly and land on DEV, open MY BESTS, ALL PILOTS; check the private page. Do the four lists rank what you meant? Tried in Node, in Chromium with a stand-in server, and in wrangler locally; the live server has not been called from a test. Not tested on a real phone or controller.

Build 660: "Lookout Mountain" and its logo are off the main menu. To try: open the main menu on the phone and see that Sound and Settings still sit at the top right.

Build 659: photos and recording (Build 654) are off until switched on: DEV screen, RECORDING (`clipsOn`, `src/modes/clips.js`). Turn it on before trying 654.

Build 658: saves move to sinkorsoar.com (`src/app/move.js`, `tools/domain/`; test: `npm run move`). Nothing happens until the address is set up and `MOVE` in `tools/domain/worker.js` is turned on. To try then: with `dev` on only, open the old DEV page on the phone; you should land on sinkorsoar.com/dev/ with your career and settings. If the game is on your home screen, add it again from the new address. Photos and recordings don't move: save them first. Tested in Chromium with both addresses stood in for. Not tested on a real phone or in Safari.

Build 657: smoother chase camera in wingovers (`WO_TRACK`, `WO_TRACK_IN` in `src/render/camera.js`; lower `WO_TRACK` swings less). To try: fly linked wingovers on the phone. Smooth enough, and do you still see where you are heading? Measured in Node on the Falcon, Sport 3 and RX: the view turns about 30% slower on average over linked wingovers, about 45% in the first 5 s. Not tested on a real phone, controller or graphics card.

Build 656: gliders in full condition hold (`src/sim/breakup.js` wear). To try: in free flight fly full wingovers on every glider, they should never break. Stall one upside down: it breaks. In career mode do the same on a used glider: it creaks, and may break. Is the risk at 10, 60 and 80 hours right?

Build 654: photos and recordings (`src/modes/clips.js`, `src/services/clip-store.js`, `src/ui/clips-page.js`). To try on the phone: record a whole flight, launch to landing, with a photo or two on the way; watch it in MY CLIPS, tap SAVE (it should offer Save Video in the share sheet), then close the game and see that the clip is still there. Does the game stay smooth while recording? Is the sound right (it has the vario, as you hear it)? Claude's choices, to change if wrong: the video is the camera you fly with (it does not switch to the cinematic camera), at most 960 px on a phone and 1280 px on a computer; a recording stops when the results come up; turnpoint and pilot names are off while recording; no controller button. Tested in Chromium without a graphics card. Not tested on a real phone, iPhone Safari, controller or graphics card.

Build 653: the pilot name in career mode. To try on the phone: press CAREER, tap the name box and check that the box and THAT'S ME stay above the keyboard, upright and sideways; then change it in the LOGBOOK. With a controller, pick the letters. If you had typed a name in SETTINGS before, you won't be asked. Not tested on a real phone or controller.

Build 652: lift at cloud base (`STAGE`, `SUCK` and `WEAK` in `src/world/cloud-air.js`, docs/CLOUDS.md). To try: DEV, CLOUD BASE OVER LAUNCH, then fly under a few clouds: a narrow tall one pulls you up into it, a wide or flat one lifts you gently from edge to edge and lets go at base. Can you tell them apart from a distance, on the phone too? Is the weak lift enough to stay up in on the Falcon? A thermal ride's last stretch is slower under a built cloud. The recorded test flights did not change. Not tested on a real phone, controller or graphics card.

Build 651: the monkey bar has real drag, bumps and wind throw it about, and it has more pitch (`BAR` in `src/sim/monkey-bar.js`: `sink`, `bumps`, `windy`, `pitch`). To try: free flight high up in None, Medium and Very strong wind; hold it hands off, then pull in and push out. Is the drop fast enough, is the wind too much? Not tested on a real phone, with tilt or on a controller.

Build 650: time under the parachute (`src/sim/chute-ride.js`). To try: break a glider high up, throw the parachute and wait. Does the speed come in and go out softly, is it easy to watch from far off, and is 200 ft the right height to be back at normal speed? Tap the button over the speeds to go back to 1x. Not tried on a real phone.

Build 649: Nothing to see: career mode, the full day and the training hills are there as before.

Build 648: easier loops on the Litespeed (`loopEntry` and `LOOP` in `src/sim/flight.js`, `loopV` in `src/config/gliders.js`). To try, high up on the Litespeed: dive to about 50 mph, push out and hold; on the phone by touch and by tilt, on the keyboard and on a controller. Does one ever start when you only wanted to climb out of a dive or swoop, or go into a wingover? Then push out less, or roll first. A loop no longer runs out of speed by itself, so it hardly ever breaks the glider. Not above 2x sim speed. Not tested on a real phone, controller or graphics card.

Build 647: the great flying day, a scripted scene (`src/scenes/great-day.js`; the flights are `src/scenes/show-flights.js`). To try: main menu, DEV, SCENES, GREAT FLYING DAY; watch it once through (70 s, then it starts over), on the phone upright and sideways, and look around. Does the pass down the ramp feel close and fast enough, does the loop look round, do the three pilots look parked, and does it run smoothly on the phone? Claude's choices, to change if wrong: the light of 4:36 PM, the view that strolls from the set-up gliders to the fence, a loop that drifts left so you see it from the side, and flying away to the right. Career mode does not use it yet. Not tested on a real phone, controller or graphics card, and nobody has listened to it.

Build 646: Nothing to see: the launch run should feel just as before, on the ramp and at the training hills.

Build 645: less text, part two (docs/TEXT-DECLUTTER.md). To try on the phone: start a new career and listen to Dusty's welcome, read him at your first whole day, and open TASKS and tap WHAT? on a task. Not tried on a real phone or controller.

Build 644: wires and efficiency in career mode. To try: in the workshop put thin, then thick wires on your own glider and look at the shop: the efficiency goes one up or one down, now out of 14. In a competition thin wires never make a glider better than the game's own.

Build 643: the monkey bar (`src/sim/monkey-bar.js`, `BAR`; pose: `MONKEY` in `src/render/pilot-pose.js`). To try: in a free flight high up press MONKEY BAR on the phone while steering with the other thumb, by touch and by tilt; roll, pull in and push out, and go back to prone. Is it shaky enough, or too tame? Then low over the trees in freestyle: are the points right beside a swoop or a wingover (10 s high up is worth about two wingovers)? In career: DEV jump "The monkey bar", read Joe, fly the task. Claude's choices, to change if wrong: 24° of bank, 0.9 s of bar, 60 s of pay in one go, a repeat is worth 0.8 of the one before, the sim speed stays at 1x, and it is off in competitions, the race and cross-country. Not tested on a real phone, controller or graphics card.

Build 642: Nothing to see: Lookout and Henson's should look as before.

Build 641: Lookout's launch site rebuilt (`src/world/worlds/lookout-launch.js`). To try: start a Full day and compare the first view with your screenshot; walk round the ramp on both sides, up the mound, and along the storage boxes; set up all three gliders; launch the Falcon and the RX, once with the wind from behind before 9 AM. The run is the same as before, measured, but it starts 2.4 m lower. Letting go of the bar on the run now fails a little more often in some winds (weak wind, Falcon: 55% fly away, was 80%; 20 launches each), holding it well works every time as before. Is the frame rate at the set-up area still good on the phone and at Max? Seen in pictures at the phone level, High, Ultra and Max; not tried on a real phone, controller or graphics card.

Build 640: twitchy roll at full VG in a dive (`src/sim/vg-twitch.js`; `vgTwitch` per glider in `src/config/gliders.js`). To try, high up, on the Litespeed and the Gecko: VG full, pull in to about 50 mph and make small turns. Twitchy enough, or too much? Then at 3/4 VG (nothing should be different) and on the Sport 3 (hardly anything). When it rocks, push out a little: it should calm. It is off above 2x sim speed. Not tested on a real phone, controller or graphics card.

Build 639: sink in steep turns and slipping turns (`turnSink`, `hardTurnSlip` in `src/sim/flight.js`; numbers in docs/PHYSICS.md, step 8). To try, high up, on the Falcon and on the Sport 3: hold a full turn for two or three circles and watch the height; do the same with a small push out. Is it enough, or too much? Then circle in a thermal at 1x and at 10x: it should climb as before. Fly a box pattern with one turn too steep. The golden flights were recorded again on purpose. Other pilots' own sink is unchanged. Not tested on a real phone, controller or graphics card.

Build 638: Workshop on a phone held sideways: the picture reaches from the top of the screen down to the cards.

Build 637: Workshop, page Gear: pick a harness and a helmet color, leave, and look at your pilot in flight. Also open the workshop on a phone held sideways. SETTINGS has no SAIL row any more, and your old colors are still on.

Build 636: breaking up in the air (`src/sim/breakup.js`, docs/PHYSICS.md section 2; SOS-242). To try, high up on the Litespeed RX: stall it upside down, then in career mode fly full wingovers with a worn sail until it breaks, also on the Gecko, the weakest. Is it too often or too rare, do you hear the creaking before, does the far camera feel calm, and does the parachute fly on a tap, a click and Space? Then the Falcon: ordinary wingovers must never break it. In career mode, do it with and without a parachute. Not tried on a real phone, controller or graphics card, and the creaking was not listened to. The bank angles and chances are made up. Thin wires only have a downside for now.

Build 635: swoops (`src/sim/swoop-assist.js`, `fullDive` in `src/sim/flight.js`, `dragPitch` in `src/input/devices.js`). To try on the phone, by touch: pull into a full dive, drag on a little further, then ease your finger back in small steps and hold; the nose should follow every step. Then swoop the launch, the office roof and the treetops below the brow, a little too low on purpose. Do you ever feel the help? If so it is too much: say where. Fly straight at a tree or the office: still a crash. Check once more on the new ramp when it lands. Not tested on a real phone, tilt, controller or graphics card.

Build 634: a fix, nothing to look for. A flight you quit in the Daily comp or the Wingman Weekend no longer keeps the landings the others made during it. Scores already counted twice in a saved competition stay as they are.

Build 633: the Moyes Gecko 155 ([GECKO.md](GECKO.md)). To try: pick it in the glider list and fly it beside the Sport 3 with the VG loose (should feel the same), then pull the VG full (hands off about 35 mph, top speed about 58 mph) and fly wingovers (they stop at 140°). In the workshop go through the four sails on Undersail and the name or the bird on Topsail, with a few colors each, and compare with Moyes' pictures: are the flash, the asymmetric bird, the name's size and place right? Look at the Litespeed's Moyes design for the bird. Pull the VG on the Sport 3, the Gecko and the Litespeed and watch the trailing edge: wavy with it loose, a clean line with it full. In career mode buy a used and a new one. Open: whether the film top should really be see-through (it is painted), and the choices listed at the end of GECKO.md.
Build 632: the first ten flights and the day system. To try: a new career from the first mountain flight. Is the handover at the farmhouse (400 ft above the field) high enough to set up an approach, and also to fly the box pattern task? Do the markers below 300 ft help? At your first whole day read Dusty, then press the ramp button at noon: read the card, rest until evening and launch. Claude's choices, to change if wrong: the instructor's help lasts all ten flights (before: every Alpha flight and five on the Falcon), 5 energy for each hour rested, and markers within 600 m of the target. Seen only in cloud play-test pictures, not on a phone or controller.

Build 631: Nothing to see: menus, career cards, the set-up area and the flight display should look as before.

Build 630: less text (docs/TEXT-DECLUTTER.md). To try on the phone: HOW TO FLY (the topic buttons), COMPETITION > HOW IT WORKS (Willie), the shop, and WORKSHOP right after a flight at the Training Hills.

Build 629: SETTINGS has no CONTROLS row. Fly the Falcon and the Litespeed: they should feel exactly as they did with Realistic.

Build 628: DEV screen: two game speeds, and one switch less under ASSISTS IN CUSTOM FLIGHTS.

Build 627: Cross-country task with imperial units: the turnpoint pointer says miles, and the GLIDE box agrees with the vario.

Build 626: COMPETITION page: start a Daily comp and a Wingman Weekend from there, go BACK, and check that Custom flight shows neither. END a competition and START it again.

Build 625: stalls and twitchy gliders (`src/sim/flight.js` stalledRoll, `src/sim/settle.js`). To try, high up: on the Falcon, hold a hard turn and push out until it stalls, then let go. Does it level fast enough, and is the camera calm? The same on the Sport 3. Then dive, rock the wings quickly from side to side and push out a little: is it slow, level and mushy enough, and does a little pull-in give the turn back at once? Fly a rough thermal with the bar a little out: it must not level you out of the turn.

Build 624: CLOUDS in GRAPHICS SETTINGS, LOW CLOUD on the DEV screen only. To try: pause in flight, GRAPHICS, and switch CLOUDS near a cloud. Somebody who had picked the old look gets Auto. Seen in browser pictures of the menus on a computer and phone sizes, not on a real phone.

Build 623: SETTINGS without the second VARIO row and the Vario sound tick box. To try: tap the VARIO gauge in flight, open SOUND in the pause menu (it says Muted) and move its slider to bring the sound back; switch Vibration off on the phone and land. Not tried on a phone.

Build 622: Joe's first aero tasks and Roxy's weekend advice. To try: with DEV, jump to "Flight 13, the aero crew", read Joe's card and fly the First wingover task on the Falcon; is 12 flights the right time, and can you do a wingover there? Jump to "Wingman Weekend", enter it and read Roxy before day 1, then fly once before 11 AM and see what she says after. Her weather comes from the report, which can be wrong. Not tested on a phone or controller.
Build 620: used sails, and the workshop after buying. To try in career mode: buy a used glider and open the workshop (the sail pages offer only a new sail); change its wires and tube finish; buy the new sail there and paint it; buy a new glider and check the workshop opens on it; set your vario on the school's Falcon. A used Sport 3 or Litespeed from an older save now shows its set sail unless you had painted it. Not tested on a phone, controller or graphics card.
Build 621: used sails, and the workshop after buying. To try in career mode: buy a used glider and open the workshop (the sail pages offer only a new sail); change its wires and tube finish; buy the new sail there and paint it; buy a new glider and check the workshop opens on it; set your vario on the school's Falcon. A used Sport 3 or Litespeed from an older save now shows its set sail unless you had painted it. Not tested on a phone, controller or graphics card.

Build 620: the training hills' sunrise, done again. To try: start a lesson on the small hill and one on the big hill, on the phone and on the computer. Is the sunrise pretty, do the wisps read as mist, can you still see the barrels and markers, and is the frame rate still good? The sun is painted ahead of you on both hills, so it is not where the real sun would be. Seen only in cloud play-test pictures (phone, High and Ultra graphics), not on a phone or a graphics card. This replaces the look of 615 and 617.

Build 619: Greg's cross-country talk and the training hills on the Lookout map (`src/world/worlds/lookout-hills.js`). To try, with DEV's career jump "Competitions": hear Greg, check the task is Land at the training hills, fly there down the ridge (wind on the ridge or thermals) and land, and see that landing out costs no XC recognition. Not flown all the way yet, and not tried on a phone.

Build 618: Dusty from the tenth flight on (`src/ui/talk-words.js`). To try, with DEV's career jumps "Flight 11" and "Flight 16": read his cards, check the task is Have a look around, try to buy a parachute without a harness, fly on to an evening and see whether the glass-off is there, and land outside the field once. Claude's choices, to change if wrong: the vario card moved from flight 11 to 16 and is skipped if you own one; the guaranteed glass-off is forced on days begun with 9 to 14 flights until you have flown in one (warm, no over-development, no more than 9 mph); ridge soarable means 7 mph or more within 45 degrees of straight up the ramp, inside your own limits. Not tested on a phone or controller.

Build 616: on a computer, the shop's TURN OVER button (the page turning under the card) and the Lookout loading. To try: open the shop from the set-up area in a wide window and turn the pages with the button; buy a glider in the school flights and check you fly it at the next launch; in the browser's network tab, the main menu and the training hills fetch no Lookout files, and the first Lookout launch still loads them. Also check "Wingman Weekend" reads without "a" in Dusty's and Willie's words and on the Broken? card in the career. Not tested on a phone or controller.

## Not flown by the owner before 614r went out

The owner gave the word for 614r on 2026-12-30. Look at these in the game itself; whatever fails becomes a ticket.

Build 617: the training hills' sunrise is brighter, with the sun lifted 20 degrees clear of the trees (sunLift). Build 615: the training hills start at a sunrise every time, with thin wisps of mist over the field. Fly a few lessons on the hills: is the sun low and warm at the start, and do the wisps look like mist and not a wall? Check the frame rate on a phone. Build 614: guided first flights (SOS-254) and bigger wingovers (SOS-255). Try a new career from the second hill lesson to your first full day, on an upright and a prone flight: is the handover at 150 ft comfortable, and do the DOWNWIND, BASE and FINAL markers make sense? Load your old career and check it carries on. Waiting at set-up and on the ramp runs in real time in every mode (the owner: "Everywhere works great"). Fly wingovers on the Sport 3 and the RX, at full bank and linked.

Build 613 moves the flight instruments to the edges and puts simulation speeds behind the 1× button on small screens. Check that the launch card clears the wing and pilot. Test the return to 1×, vario mute, VG drag and flare tape in both orientations. Show card opens career details while walking.

Build 612 brings the workshop's print style to the simulator, three button sounds, a saved mixer and four original instrumental loops. Arcade stays separate. On a phone, check the rack in both orientations and listen through the walk to launch, a workshop visit, takeoff, pause and return to the menu.

## Not flown by the owner before 611r went out

The owner gave the word for 611r on 2026-12-29 with these still open. Look at them in the game itself; whatever fails becomes a ticket.

Build 611, out in 611r unflown:

- Saved glider designs in the workshop, and Mylar panel by panel on the Litespeed RX alone, less see-through (CHANGELOG.md; `src/config/glider-setup.js`, `src/render/sails.js`).

To try before it ships, on the phone and the computer: save, put on, copy and delete a design. Set Mylar panels, then look at the glider in the workshop and in flight, on your usual graphics and a higher level.

Build 610, out in 611r unflown:

- Custom 175 / 125% game speed for everyone, calm camera and thermal ride on by default (career: the ride still needs the vario).
- No sink tone (the buzz in a fast dive), and the cinematic camera off until asked for, with a CINEMATIC button on the ramp and the landing approach (CHANGELOG.md).

To try before it ships, on the phone and the computer: dive as fast as you can with the sound on. Is the button easy to tap, and out of the way, on the ramp and on the approach?

Builds 600 to 605, out in 611r unflown:

- The workshop: a garage in the shop where you set up your glider, with a card for every part and color (CHANGELOG.md; `src/workshop/`, `src/config/glider-setup.js`). Trim speed is the one pick that flies differently (`TRIM`).

To try before it ships, on the phone and the computer, with touch, mouse and controller: open it from the main menu and by clicking the shop. Change parts on each glider, then fly it. How long does the garage take to open on the phone, and is it smooth there? Are the cards big enough? Is the name of the glider always in view? In career mode, try a part on, leave without it, then buy it. Fold the cards away and bring them back. Put each ready-made color set on, then change one panel: do Monarch, Whoosh and the Litespeed's layout look like the makers' ones, also in flight? Fly with Mylar on the phone: does it look see-through enough, and is the picture still smooth?

Build 599, out in 611r unflown:

- The Sport 3 and the Litespeed RX with their own wing shapes and undersails, and sails that puff and flutter less the better the glider (CHANGELOG.md; `src/render/wing-shape.js`). Looks only.

To try before it ships, on the phone and the computer: fly each glider in the chase cam and look at it from all sides. Do the Sport 3 and the RX look right? Pull the VG and watch the sail. Is the Falcon's flutter too much or too little (`TREMBLE` and `CLOTH`)? Is the frame rate the same as before?

Build 598, out in 611r unflown:

- The assists in career mode, with four levels of the thermal assistant, the cinematic launch and landing, and the Custom game speed (CHANGELOG.md; docs/EASY-SOARING.md; `src/app/tryouts.js` decides where each works).

To try before it ships, on the phone with touch and with tilt, and with the controller: a career flight without and with the thermal assistant vario, an upright school flight, a launch and a landing with the side camera (is the flare still fair from the side?), and a custom flight, where nothing should fly by itself. Is every 5 hours right for the levels?

Builds 594 to 597, out in 611r unflown:

- The three storage boxes between the office and the shop hold your gliders; a click sets one up on the grass on the road side of its box, and all three can stand there at once (CHANGELOG.md; `src/ui/glider-boxes.js`, `src/render/parked-gliders.js`, `BOXES` in `src/world/worlds/lookout.js`). New rule in career mode: three gliders of your own at the most (`BOXES` in `src/modes/career.js`). A save with more keeps them all.

To try before it ships, on the phone and the computer: walk behind the office to the boxes, set up all three, fly one, come back. Is the button in the way of the joystick or the career panel? Does the picture stay smooth with three gliders in view? On Ultra and Max, is there a hitch when the second and third come out?

Build 593, out in 611r unflown:

- No hands on the notebook, pages in place of scrolling on phones, the DEV screen in the notebook, and PLAY EUROPE off the main menu (CHANGELOG.md; `src/ui/journal.css`, `journal.js`; `#cardArc` in `index.html` is hidden).

To try before it ships, on the phone held both ways: the main menu, competition, settings, how to fly, shop and results. Does anything still scroll or get cut off? Does a swipe turn the page? Is anything too small on the main menu?

Build 592, out in 611r unflown:

- A bigger notebook in desktop windows with pages in place of scrollbars, MY BESTS and the loading screen in it, and the Lookout set-up view behind the menus (CHANGELOG.md; `src/ui/journal.js`, `journal.css`, `src/ui/pictures/`).

To try before it ships, on the computer with mouse and controller: is the book big enough, and too big anywhere? Turn the pages of HOW TO FLY, the competition page and the shop. Does the controller reach TURN OVER? Is the picture behind the menus the view you meant? The pictures were drawn without a graphics card; `node tests/playtest/screenshots.cjs <folder> menu` on your PC makes them again.

Build 591, out in 611r unflown:

- Flying runs at 150% of the old speed (not the ramp or the launch run), with a GAME SPEED row on the DEV screen (CHANGELOG.md; `GAME_SPEED` in `src/app/main-loop.js`).

To try before it ships, on the phone, computer and controller: launch, core a thermal, use 10x and 20x, and flare a few landings, at 150% and at 100% (DEV > GAME SPEED). Does the change of speed after takeoff feel right? Is the flare still fair, also in career mode and at the training hills? Should the day's clock on the ramp and at the set-up area speed up too?

Build 590, out in 611r unflown:

- The field notebook look on the main menu, pause, results, how to fly and the settings pages (CHANGELOG.md; `src/ui/journal.css`). Look only.

To try before it ships, on the phone, the computer and with the controller: go from the main menu to a flight, pause, end it and read the results. Can you always see which button the controller is on? Is anything cut off?

Build 589, out in 611r unflown:

- The field notebook look on career mode's cards and set-up panel, with tabs between the hub pages (CHANGELOG.md; `src/ui/journal.css`). Look only: no rule, price or text changed.

To try before it ships, on the phone and with the controller: open the shop, work and the logbook from the set-up area and flip between them with the tabs. Is the typewriter text readable on the phone? Are the thumbs in the way?

Build 588, out in 611r unflown:

- Each competition day in career mode earns XC recognition for the flight and the day's place (CHANGELOG.md; `DAY_REC` in `src/modes/career.js`).

To try before it ships: DEV > Competitions, enter the sport class, fly a day and read the results. Are the amounts right next to the award at the end (200, 120, 80, then 25)?

Build 587, out in 611r unflown:

- Wingman Weekends come back in career mode every 4 days (10 once the competitions are open), with more XC recognition for every place (CHANGELOG.md; `WEEKEND_EVERY` and `WEEKEND_REC` in `src/modes/career.js`).

To try before it ships: DEV > Wingman Weekend, fly or end its three days, then count the days to the next one. Are 4 and 10 days right, and the recognition by place?

Build 586, out in 611r unflown:

- The next day's weather report at the end of a day, and on career mode's rest page (CHANGELOG.md; `drawTomorrow` in `src/modes/full-day.js`, `src/ui/weather-report.js`).

To try before it ships, on the phone: end a day. Is it right that the report opens by itself? Is it the same as the next morning's? In career mode, is it useful where you pick how to rest, or does it need to be above the choices? Should the morning report still open by itself when you saw the same one the evening before?

Build 585, out in 611r unflown:

- About half as much XC recognition again for the open XC tasks and courses, and two new tasks: two hours in the air and mile high (CHANGELOG.md; `src/modes/career-tasks.js`).

To try before it ships: are the amounts right? Is mile high meant from sea level (as built) or above launch? Can you reach it, and stay up two hours, on an ordinary day?

Build 584, out in 611r unflown:

- A turn held at 20x goes down to 10x and then 5x, and a circle in a thermal goes on when 10x or 20x is picked (CHANGELOG.md; `WILD` and `RING` in `src/sim/fast-time.js`).

To try before it ships, on the keys, by touch, by tilt and on a controller: hold a turn over the valley at 20x and at 10x, does the speed go down too early or too late? Circle in a thermal at 1x, then pick 10x and 20x: do you keep climbing, and is it easy to leave? Is 40 degrees of bank right?

Build 583, out in 611r unflown:

- Walking around the set-up area, and its clock at two minutes a minute instead of thirty (CHANGELOG.md; `src/ui/setup-walk.js`, `setup.walk` in `src/world/worlds/lookout.js`, `PACE` in `src/sim/day.js`).

To try before it ships, on the phone with tilt and with touch, upright and sideways: walk to your glider, along the fence and toward the edge. Is 3 m/s right, is the joystick where your thumb wants it, and is two minutes a minute slow enough?

Build 582, out in 611r unflown:

- The other pilots circle on the middle of the thermal and are drawn evenly at 5x to 20x (CHANGELOG.md; `CORE`, `centerOn`, `FAST` and `fastPose` in `src/modes/rivals.js`). About half a pilot more makes goal per day, times are within 4%.

To try before it ships: join a circling pilot at their height, at 1x and at 5x, 10x and 20x: are you in the lift? Are they easy to follow at each speed, from close by and from a few hundred metres? Do the races still feel fair?

Build 581, out in 611r unflown:

- New career tasks (four places to fly over, above cloudbase, two swoops, proximity for 2 to 20 s) and pay for every task (CHANGELOG.md; `src/modes/career-tasks.js`, `places` in `src/world/worlds/lookout.js`).

To try before it ships: DEV > jump to the aerobatics crew, then swoop a gazebo, swoop launch and hold proximity along the ridge. Is 35 mph, 40 ft or 20 seconds too hard or too easy? Is the pay right?

Build 580, out in 611r unflown:

- Finer controls at 10x and 20x, back to 1x before a crash, and a steady chase view at 5x to 20x (CHANGELOG.md; `NEAR`, `CURVE` and `AHEAD` in `src/sim/fast-time.js`, `followFlight` in `src/render/camera.js`).

To try before it ships, by touch, by tilt and on a controller: hold a glide toward a point at 10x and at 20x, is the bar now too soft in the middle? Circle in a thermal at 20x. Fly at the ridge and down into the field at both speeds: is 1x back early enough, and does it ever come when nothing is in the way? Watch for the 20x jitter on the device where you saw it.

Build 579, out in 611r unflown:

- The school's Falcon as a rental in the Wingman Weekend, and spare parts for competitions (CHANGELOG.md; `rentalDue`, `SPARES` and `SPARE_MOST` in `src/modes/career.js`).

To try before it ships: in career mode, DEV > Wingman Weekend, spend your money, break the glider and take the rental from the shop; and in a competition, crash with a spare in hand.

Build 578, out in 611r unflown:

- Light shows through the sail, so its colors show from below on phone, Low and High graphics (CHANGELOG.md; `THROUGH` in `src/render/glider-model.js`).

To try before it ships: look up at the sail on a phone, in the helmet cam and parked, at midday and in a low or dull sky: is it too bright or still too dark?

Build 577, out in 611r unflown:

- A blue leading edge on the Alpha, a white one on the school's Falcon, and the monarch redrawn from the owner's photo. It replaces the monarch and the one-color rentals of Build 576 (CHANGELOG.md; `src/render/sails.js`).

To try before it ships: with Build 576's list below.

Build 576, out in 611r unflown:

- The monarch on the new Falcon, plain orange and red rentals, and the white and red used Falcon (CHANGELOG.md; `src/render/sails.js`).

To try before it ships: each of the four on a phone and on a computer, from the chase cam, looking up in the helmet cam, and parked at the set-up area.

Build 575, out in 611r unflown:

- Pay by the hour and by the day, and new prices for the Falcon, its parts and the parachute (CHANGELOG.md; `WAGE`, `DAILY`, `PRICE`, `SAILS` and `WINGS` in `src/modes/career.js`).

To try before it ships: the first ten days of a career, and whether money comes in too fast now.

Build 574, out in 611r unflown:

- An easier speed run on the training hills, on the Alpha and the Falcon, and the box pattern's markers on the ground (CHANGELOG.md; `FAST` in `src/modes/lessons.js`, `box` in `src/world/worlds/lookout.js`).

To try before it ships: the speed run with a light and with a hard pull, by touch and on a controller: is 3 seconds easy enough? The box pattern: can you see the markers, and is it clear where to turn?

Build 572, out in 611r unflown:

- No cold below the ridge, and pulling in works in full however cold you are (CHANGELOG.md; `src/sim/cold.js`).

To try before it ships: get cold over the ridge, pull in and dive below launch: does the grip come back smoothly?

Build 571, out in 611r unflown:

- Energy in career mode (CHANGELOG.md; `ENERGY` and `REST` in `src/modes/career.js`, the slow hands in `src/sim/tired.js`). Careers already under way begin it with 200, twice as much as in Build 571 (Build 573).

To try before it ships: DEV > CAREER has Energy -10 and +10. A flight at 25, at 15 and at 10, by touch and on a controller: can you feel it too early, and is 10 plain but still flyable, the launch and the landing too? A few days of flying and working: does it run out too soon?

Build 570, out in 611r unflown:

- The weather report, temperature, the cold and warm clothes in career mode, and the glass-off on warm days only (CHANGELOG.md; `src/sim/temperature.js`, `src/sim/cold.js`, `src/modes/forecast.js`).

To try before it ships: DEV > TEMPERATURE > Cold, then a career flight up to cloud base without the clothes, by touch and on a controller: does the grip go too fast or too slowly, and does the ice hide too much? Whether the report is right often enough to be of use.

Build 569, out in 611r unflown:

- The 8 hour shift and the big jobs (CHANGELOG.md; `HOURS`, `GIGS` and `GIG` in `src/modes/career.js`).

To try before it ships: a few days of career mode with an eye on the WORK button; whether big jobs come up often enough, stay long enough and pay too much.

Build 568, out in 611r unflown:

- Full days with turning wind and over-development (CHANGELOG.md; `src/sim/day-weather.js`).

Held back on DEV on purpose (docs/DEV-ONLY.md): the rougher fall out of a thermal, which the owner wants to test first.

## Not flown by the owner before 567r went out

The owner gave the word for 567r on 2026-12-28 with these still open (career mode, the Full day, the training hills and launch balancing as well). Look at them in the game itself; whatever fails becomes a ticket.

Build 567:

- In still air the other pilots glide out to the landing field instead of landing on the slope below launch (`src/modes/rivals.js`).

To try: a Wingman Weekend morning in light wind, watching the ten launch.

Build 566:

- Pay, the promotion to hill instructor, varios from the shop, and competitions at 180 XC recognition (CHANGELOG.md; `WAGE`, `SENIOR`, `PRICE` and `SPORT_AT` in `src/modes/career.js`).

To try: DEV > CAREER > Flight 11 (no vario until you buy one, then each of the two) and Hill instructor; how long the first $100 and the first $300 take at $10 an hour.

Build 565:

- Gliders stay yours and can be sold, and new shop prices (CHANGELOG.md; `WINGS`, `FIX` and `PRICE` in `src/modes/career.js`).

To try, in career mode: buy a used and a new glider, change between them, sell one; a career begun on an older build; whether the prices feel right at $15 an hour of work.

Build 564:

- A thermal holds a glider that cores it, more so at 5x and up, and Lookout's foothill thermals reach cloud base in wind (CHANGELOG.md; `src/sim/coring.js`).

To try, by touch and on a controller: coring at 1x in Medium and High wind; the same at 5x, 10x and 20x, with a sloppy circle; leaving a thermal at each speed by leveling the wings; a foothill thermal past the LZ from low down up to its cloud.

Build 529:

- Free flight has the highlight reel (CHANGELOG.md).

To try: a short sled ride and a long soaring flight in free flight, then HIGHLIGHTS and SAVE REEL.

Build 527:

- On Ultra and Max the leaves show ridge lift, launch cycles and thermals (docs/PHYSICS.md, section 4).

To try, on a computer on Ultra and on Max, at both sites: the trees from the ramp in each wind, in the chase and the helmet cam; a launch timed by a band of moving trees; a thermal found by its patch of trees, from the ramp and from the air; the frame rate on the ramp against the build before.

Build 523:

- The calmer roll on a slow final (CHANGELOG.md).

To try: on controller and keys, roll corrections on a slow final, prone and upright, on each glider.

Build 520:

- Much less wobble at launch: the view and the ground hold still, and a crosswind just tips the upwind side of the wing.

Build 518:

- The two display gliders at Lookout stand behind the office, out of the view from the ramp.

Build 517:

- The separate graphics settings (docs/PERFORMANCE.md, "The separate graphics settings").

To try, on a phone and a computer: each setting from the pause menu; the frame rate with a limit and with each resolution; brightness on the phone; a controller through the page; a slow computer with one setting picked by hand.

Build 513:

- The wind gradient, ground effect and round-out on landing (CHANGELOG.md).

To try, on each glider: a fast approach in High and Very strong wind, a slow one, going upright in the float, and the flare.

Build 512:

- The light pull-in as a little more speed, and less roll lag on the Falcon and the Sport 3 (CHANGELOG.md).

To try, on each glider and by touch: a slight pull in level flight and in a thermal turn, pulling in on final, easing out of a dive, and rolling out of a turn at trim.

Build 510:

- The never-exceed speed and a 30 degree steepest dive on every glider (CHANGELOG.md).

To try, on each glider: a long full dive; the launch dive in strong wind; a swoop out of a light stall; a wingover out of a full dive, and a loop and a barrel roll on the RX. The RX's top speed is 62 mph (truck-tested), not the placard's 53: the owner's choice.

Build 509:

- The roll follows the airspeed: slow to answer at trim, next to nothing below it (CHANGELOG.md).

To try, on each glider and with loose and full VG: thermalling at and just below trim, small corrections hands off, a landing approach, linked wingovers, and a launch in strong wind; on touch, tilt and a controller.

Build 508:

- The hands grip the base tube with the palm, the thumb pocket at the thumb rest, and push, cup and roll with the input (docs/PILOT-POSE.md, "The bar and the hands on it").

To try: the hands in the helmet cam looking down and from outside, while pushing out, pulling in and rolling, gently and hard, with a controller and with a finger; upright on the ramp, the run and in the flare.

Build 501:

- The chase cam keeps the glider and the pilot in the middle of the picture; looking up goes under the glider (CHANGELOG.md).

To try: looking up, down and round with a finger, a mouse and a controller's right stick, in level flight, in a thermal turn, close over the trees, on the ramp and on final; the view without looking around on a phone held upright.

Build 500:

- The base tubes bent like a real speed bar, with the hands on the angled part (docs/PILOT-POSE.md, "The bar and the hands on it").

To try: each glider in the helmet cam looking down at the bar, at trim, pulled in and pushed out; the hands from outside; the VG rope loose and at full VG on the Sport 3 and the Litespeed RX.

Build 499:

- The instrument in a pod at the corner of the base tube, and the pilot higher in the control frame when upright (CHANGELOG.md).

The owner chose the instrument's height with DEV > VARIO; it is built in since Build 504. Build 505 adds OFF, for a bar without it.

To try: reading the instrument at trim, pulled in and with the trigger, on both sides and on a phone; a launch and a landing on each glider in the helmet cam.

Build 498:

- The calmer control frame in the helmet cam, and the arms and the push off on launch and landing (CHANGELOG.md).

To try: a fast dive in the helmet cam; a launch and a landing on each glider, from outside and inside.

Build 497:

- The helmet cam in the drawn pilot's head when prone too, and one body with real joints in every view (docs/PILOT-POSE.md). It replaces the own body view of Build 495 below; its look at the vario stays.

To try: looking down, to both sides and at the vario, at trim, pulled in and pushed out hard, on each glider; a wingover and a loop in the helmet cam; the helmet cam on a phone held upright.

Build 496:

- The pilot on launch and landing, and the upright helmet cam at the pilot's eyes (docs/PILOT-POSE.md).

To try: a launch and a landing on each glider in the chase and the helmet cam, in calm and in strong wind; the upright view on a phone; a landing in the highlight reel.

Build 495:

- The look at the vario follows how far the trigger is squeezed (docs/VARIO.md).
- Your own arms in the helmet cam: whole right up to the camera (`src/render/own-body.js`).

To try: both triggers of a real controller, pulled slowly; frame rates looking down at your own hands on Max.

## Not checked before 494r went out

The owner gave the word for 494r with these still open. Look at them in the game itself; whatever fails becomes a ticket.

- Frame rates on a real phone: at cloud base, over the clouds (the glory) and with the THERMAL NAV vario.
- Frame rates on computers other than the owner's: Ultra on a laptop, and a weaker computer stepping down from Ultra to High by itself.
- A controller: LT and RT looking at the vario on both sides, LB and RB for the VG.
- A competition or two with the other pilots in the new lift round the clouds.
- Max: the list in docs/MAX-PLAN.md. (The pilot's sleeves that looked torn at the ends in the helmet cam: fixed on DEV in Build 495.)
