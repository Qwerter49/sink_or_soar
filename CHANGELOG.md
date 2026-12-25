# Changelog

Builds are numbered as they are shared. The build in play is shown on the main menu.

## Next release (on `dev`, not released yet)

- DEV Build 494: a new vario on the bar with a thermal assistant, a look at it on the triggers, and a VG rope. The flying is unchanged. All of it, with the sources: docs/VARIO.md.
  - THERMAL NAV, the new instrument and the default: a map with your bank angle, and bubbles behind you, red in lift and blue in sink, bigger where it is stronger. While you circle it zooms in and an amber ring marks the core. It also shows climb and average, altitude, height over launch and over the ground, wind, the thermal you are in, the glide, and the next turnpoint with the height you would arrive at. The vario from before stays as CLASSIC.
  - SETTINGS > VARIO, or HUD SETTINGS in flight, picks the instrument and its side, left or right.
  - In the helmet cam, hold the trigger on the vario's side to look at it (LT left, RT right; Q and E on a keyboard; a finger on the VARIO gauge on phones). The triggers do not move the VG any more; LB and RB do.
  - VG rope: on the Sport 3 and the Litespeed RX the cord comes out of a cleat on the right of the base tube. Its loose end gets longer as you pull VG on, has a mark for each quarter, and streams in the wind.
  - On every graphics level, with the finest instrument and cleat on Max.
  - For developers: `npm run vario` and `tests/playtest/vario.cjs`.
- DEV Build 493: the pilot's glory is less obvious. The rings are half the size, show only within about 1,500 ft of a cloud, and only while your glider's shadow lies on it; the shadow in the middle is clearer.
- DEV Build 492: the pilot's glory. Fly over a sunlit cloud and look down away from the sun, best in the helmet cam: your glider's shadow lies on it with rings of rainbow light round it. On every graphics level. What it is, the sources and the numbers to change: docs/CLOUDS.md.
  - New start on the DEV screen: 7500 FT OVER LAUNCH, on tow about 2,300 ft over the cloud tops. The tug heads so that your shadow crosses a cloud within seconds; tap to let go. AEROTOW in the custom flight menu stays at 2,000 ft.
  - For developers: `npm run glory`, `tools/make-glory-table.mjs`, and the play-test tool now draws Ultra and Max too (`tests/playtest/glory.cjs`).
- DEV, after Build 491: the clips in the highlights have no titles any more (LOOP, WINGOVER SET, points and so on), on the screen and in the video that SAVE REEL makes.
- DEV Build 491: Max, a graphics level above Ultra for strong graphics cards. Pick it in SETTINGS > GRAPHICS; everyone still starts on Ultra. The flying is unchanged. What is left to do: docs/MAX-PLAN.md.
  - The glider and the pilot close up: cloth with folds and seams, gloves, a helmet whose visor mirrors the sky, a sail with panels and stitches that glows from behind, thin even wires, an instrument with a real screen, and a sharp true shadow of it all on the ground.
  - The country from high up: fields, roads, yards and woods as on an aerial photograph, from about 150 m up to cloud base, with clearer air.
  - Clouds with billows down to the smallest, dark flat bases and torn scraps under them.
  - Close to the ground: grass of single blades, trees with leaves and bark, sandstone in beds, weathered buildings and ramp.
  - The light: skylight from all round, shadows of trees out to 400 m, glare round the sun, and a picture that no longer crawls in motion.
  - It costs about as much as Ultra: 5 to 13 ms a picture on a GTX 980 Ti at 1920 x 1080 (docs/PERFORMANCE.md). The first start on it takes about a minute, once; the loading screen says so.
  - Ultra too: no more faint lines on bright smooth surfaces, and no blue specks on the horizon.
- DEV Build 490: a lighter menu, new pictures, and the two changes after Build 489 below it.
  - Computers no longer build the world for the menu; phones already did not. A still picture stands behind it and nothing runs, so the menu is there sooner and the computer rests. The map downloads quietly meanwhile, and the first launch builds the site (a few seconds, with the loading screen). Back on the menu the world is kept, so flying the same site again starts at once.
  - Ultra lowers its resolution only when frames really come late. Before, a graphics card that had slowed itself down to save power could be taken for a weak one, and the picture went soft for no reason.
  - New screenshots in the README, all on Ultra, with a wingover beside a cloud. The pictures behind the menu are new too.
  - For developers: `tests/playtest/screenshots.cjs` and `views.cjs` take pictures and timings of the real game on the real graphics card in a hidden Chrome (`browser.cjs`). `?menu=live` builds the world at once, as before.
- DEV, after Build 489: DEV > LIFT > Show thermals and Show ridge lift draw their particles again, on phones and computers. The switches showed on the DEV page but did nothing unless dev mode had been turned on with five taps on the title; the FPS meter and the two-hand bar had the same fault. On the DEV page dev mode is now always on. `npm run dev-switches` checks it on every push.
- DEV, after Build 489: the air round the clouds, at Lookout and Henson's Gap. How it works, the numbers and the sources: docs/CLOUDS.md.
  - Cloud suck: a strong thermal no longer dies out at cloud base. It gets stronger, pulls you into the cloud and carries you to its top, about 1,150 ft higher. It is rough and white in there; pull in and fly straight to get out.
  - Lift beside the clouds: from Medium wind up, smooth lift stands on the upwind side of a cumulus, and you can climb above cloud base in it: a little in Medium wind, more in High, and in Very strong wind to about the height of the cloud's top. None in calm or Weak wind.
  - Sink round the clouds, widest downwind. Away from clouds the air over base is still: before, all of it sank and was rough, blue sky too.
  - The wind goes on growing above the clouds, and the big clouds sit a little downwind of their thermals.
  - The other pilots stay out of the clouds, as before. Lower than about 1,150 ft under base the lift has not changed.
  - For developers: `npm run cloud-lift` measures all this, also on every push.
- DEV Build 489: the first round after flying Ultra. The flying is unchanged.
  - Base tubes: the Litespeed RX has the curved carbon speed bar of a topless race glider, the Sport 3 a slightly bent bar and the Falcon a straight one. On Ultra they have grips, corner fittings and the instrument hanging from the bar. The hands hold the bar where it is, the other pilots' too, and a bar that snaps in a crash breaks along its own curve.
  - Cloud base (Ultra and High): the undersides roll and hang unevenly, with torn cloud under them on Ultra, and many more wisps hang and drift below. Phones and Low keep the clouds they had.
  - Far clouds (Ultra) stay in view at cloud base and between the clouds. In Build 488 those more than about 2.5 km away were missing there.
  - The ground from high up (Ultra): no more repeating pattern in the woods, and no line where the ground turned darker 3 km away. Single trees now fade into the woods by distance, height included, so from cloud base the whole forest is one simpler surface.
  - DEV > LIFT > Show thermals and Show ridge lift can be seen again on Ultra.
  - The FPS meter stands at the bottom in the middle, bigger and on a dark background, and its switch is near the top of the DEV screen.
- DEV, after Build 488 (SOS-192): the rest of the flight screens on small phones. Computers and tablets look as before.
  - HUD SETTINGS: an even dark background instead of words lying on the HUD, the switches in even columns with 44 px to tap, and everything fits without scrolling.
  - Pause: the "Invert pull in" switch is 44 px high to a finger (was 26).
  - The narrowest phones (320 px upright, 480 to 560 px sideways, as with Android's large display size): messages stay clear of STALL, the score and the wind box, and the ramp prompt stays clear of the sim speed buttons.
  - Watching other pilots (DEV screen switch): buttons of 44 px, and messages stand under the watch box.
  - For developers: `src/dev/hud-sizes.html` also shows HUD SETTINGS and the watch view, has three more screen sizes, and measures the switches too.
- DEV Build 488: a new graphics level for computers, ULTRA, and it is what computers now start on. High, Low, phones and the Arcade look as before. The flying is unchanged.
  - The air: haze that turns far hills blue, a sky to match it, volumetric clouds with sunbeams, softer light with real highlights, contact shadows, and a film-like picture.
  - The land: trees made of leaves that move in the wind, woods that look like woods from above, standing grass, natural turf, rock and soil with relief close up, and weathered surfaces on buildings and ramps.
  - Your glider and the other pilots': a wing with thickness, ribs and seams that the sun shines through, slimmer tubes, a keel and nose cone, an instrument on the bar, a racing harness, a helmet with a visor, and arms with elbows and gloves.
  - The clouds of Build 487 on Ultra: the wisps at cloud base, the tiny low cumulus and the valley fog are there too, in Ultra's light and haze. The cumulus and the view inside them are Ultra's own volumetric clouds.
  - SETTINGS > GRAPHICS has Ultra, High and Low. A computer that had High saved starts on Ultra once; pick High again and it stays.
  - Ultra lowers its own resolution first when the graphics card falls behind. If a flight still runs slowly in its first 18 seconds, the game steps down to High, and from there to Low as before.
  - Measured on a GTX 980 Ti at 1920 x 1080: docs/PERFORMANCE.md.
- DEV Build 487 (SOS-193): new clouds. How they work, what they cost and how to tune them: docs/CLOUDS.md.
  - PC High: within about 2 km a cumulus is drawn as a heap of small sunlit puffs with a flat grey base and torn, fluffy edges, and shows more detail the closer you get. Farther ones look as before.
  - Wisps form and fade around cloud base, at Lookout and Henson's Gap.
  - Lookout has low cloud on most flights, more in light wind: tiny cumulus far below cloud base, shreds on the wooded slopes and thin fog in the valley. It keeps clear of launch and the landing field.
  - Inside a cloud the view goes white with distance (PC High).
  - Phones and PC Low get a few wisps and tiny low clouds, and otherwise the clouds they had.
  - The flying is unchanged: the new small clouds have no lift, and the other pilots do not use them. Lift is still only under the cumulus at cloud base.
  - DEV > CLOUDS compares the looks at once, with the FPS meter on if you like.
- For developers: the level editor works with the current build again, and opens straight on the game in this folder (level-editor/README.md). `npm run editor`, also run on every push, fails if a build breaks it. Nothing changes for players.
- DEV Build 486 (SOS-192): the flight screens on phones, upright and sideways. Computers, tablets and the Arcade look as before.
  - The HUD: before, upright on every phone the gate name, CAM and pause lay over the score and the speed, and those two over each other; sideways the vario lay on the score, and the VG rope on the sim speed buttons. Now each part has its own place in one grid, and long lines take a second line instead of running into the next panel.
  - Upright: the gate name, CAM and pause have a line of their own at the top, the vario and the VG rope hang under the panels, and the middle and lower part of the screen are clear.
  - Every button on the HUD takes a tap in an area of 44 px, the smallest print is 10 px (was 9), and the score, speed and wind panels no longer stop a finger that steers.
  - Messages wrap instead of running off the screen, and STALL and the ramp and landing prompts stay clear of the instruments.
  - Pause: everything fits without scrolling. Results: LAUNCH AGAIN and the other buttons are always in view, and sideways the tables stand beside your flight. Analysis: CLOSE stays on the screen, and the colour key is off the numbers.
  - For developers: `src/dev/hud-sizes.html` shows every one of these screens at the sizes of twelve real phone screens and measures them.
- DEV Build 485 (SOS-63, SOS-191): the Stunt Wing's leftover code is removed from the simulator. No menu there offered it, so nothing changes for players. The Arcade keeps its own.
- DEV Build 484 (SOS-191): less code and a faster game, with nothing changed for players except the Milk Run. Full list and how it was checked: docs/SIZE-REPORT-484.md.
  - The Milk Run (a task on DEV only) is removed, and with it the second mountain that every flight built 51 km away.
  - Repeated and unused code is gone from the simulator and the Arcade, which now share files. The map data is packed tighter, value for value the same.
  - A site builds in about two thirds of the time, a frame takes about a quarter less work, and the first launch downloads about a fifth less.
- The rougher fall out of a thermal (SOS-170): on DEV only until it is tested (`SW.FEAT.thermalFallout`).

## Build 483r (2026-12-24): phones open the menu at once, and tilt is level after a pause

DEV Builds 482 and 483 on top of 481r, at the owner's word. Held back on DEV: the Milk Run, the graphics level picker, and the rougher fall out of a thermal.

- Phones: the menu opens on a still picture with nothing running behind it, and the world loads when a flight is launched, with a loading screen (SOS-189). About 2.1 MB less to download before the menu shows. The first launch of a visit waits for that download and shows its progress, with BACK; on a weak signal it says so and TRY AGAIN carries on with what is already there. After a flight the menu shows the picture again and the world stops, but stays in memory, so the same site launches again at once. Computers keep the live world behind the menu. The flying is unchanged.
- Tilt after a pause or another app (SOS-187): RESUME takes the way you hold the phone as level. Before, the level from launch stayed, so a phone picked up at another angle held the bar pushed out: the glider stalled and dived with almost no pitch control until RECALIBRATE. A finger that was down when you left the game no longer keeps steering either. Simulator and Arcade.
- Watching the other pilots (the WATCH button and V) is now a switch on the DEV screen, off by default (SOS-188).

## Build 481r (2026-12-22): the home menu on phones

DEV Build 481 on top of 480r, at the owner's word after looking at it on a phone. Held back on DEV: the Milk Run, the graphics level picker, and the rougher fall out of a thermal.

- The home menu on phones: held sideways, everything fits without scrolling; upright, only the small print may scroll. Buttons in a card line up with even gaps, and MY BESTS, SETTINGS and STEERING fit whole. A menu page taller than the screen now starts at its top. Computers look as before (SOS-184).
- A web address for the DEV build beside the game's own: `/dev/` on the same GitHub Pages site, marked DEV, with saves of its own (SOS-185; `src/app/dev-site.js` does nothing on the game's own address).

## Build 480r (2026-12-22): steer by tilt or by touch

DEV Builds 479 and 480 on top of 478r, at the owner's word. Held back on DEV: the Milk Run, the graphics level picker, and the rougher fall out of a thermal (to be tested first).

- Phones: a STEERING switch, TILT or TOUCH, on the home screen, in SETTINGS and in the pause menu (and in the Arcade's menus). Only the picked one flies the glider; before, a finger on the screen took over from tilt. Under TILT one finger looks around. New players start on TILT. The switch stays where the player puts it; while no tilt reading reaches the game (no sensor, refused, or blocked by the app that shows the game, as in the Claude app), touch steers and a note says why (SOS-180).
- Pilot feedback form (GitHub): a new optional "Ideas for new additions" box, and "What happened" is now optional so an idea can be sent on its own (SOS-179).

## Build 478r (2026-12-22): competition lengths and recovery days, a level stance on launch, the game's icon

DEV Builds 465 to 478 on top of 464.1r, at the owner's word after trying them. Held back on DEV: the Milk Run, the graphics level picker, and the rougher fall out of a thermal (to be tested first).

- The game's own icon for browser tabs and phone home screens: a glider leaving the ramp at Lookout. Screenshots of the game in the README.
- Competitions: 5 days or 7 at one site, or 14 (Lookout's seven tasks, then Henson's Gap's seven); a small END beside CONTINUE; a seventh task at Henson's Gap for each class; the NEXT button fixed.
- Competition crashes cost days: a broken tube 1 day, an injury 3 (and no points that day), a destroyed glider ends your competition. The other pilots fly the days you miss and follow the same rules.
- Launch: standing in calm wind the wing is held about level; off the ramp in light wind the nose stays near the horizon (high wind as before).
- The pilot: legs out on the ground and on final, folding into the harness prone; the upright pilot hangs lower; a crouch and stand-up at touchdown. The other pilots stand while they wait, walk up and run, and after landing, and their gliders look like yours.
- Fuller wind sound that swells into the headwind as you turn.
- Controller: hold A for 2x, B for 5x, Y for 10x. Show thermals and Show ridge lift moved to the DEV screen.
- Helmet cam flights show the pilot's body in the highlights and the analysis. The code is laid out and commented for reading.

## Build 464.1r (2026-12-22): no landscape lock

- Starting a flight no longer forces the phone sideways (simulator and Arcade). Full screen stays; the game follows however the phone is held, and can be turned mid-flight. Pause > SET LEVEL re-levels the tilt steering after a turn.

## Build 464r (2026-12-22): south valley tasks, home page

DEV Builds 463 and 464 on top of 462r, at the owner's word after trying them.

- Six new Lookout tasks south down the valley past Cloudland Canyon: Sport Cloudland Canyon (15 km), South valley (18 km), Cloudland and Sand Mountain (18 km); Open Far south brow (27 km), South valley and Sand Mountain (27 km), South triangle (32 km). All goal at the LZ.
- 30 more thermals south of Cloudland (valley floor, brow, the plateau behind it and Sand Mountain), drawn on their own random numbers so every older thermal keeps its place.
- Competitions keep the tasks they had, so a competition under way keeps its days.
- FLY AGAIN shows only after a past flight on this device. The red home button reads CONTINUE COMP while a competition is under way and opens the one flown last.

## Build 462r (2026-12-22): competition page

DEV Builds 459 to 462 on top of 458r, at the owner's word after trying them.

- The USA card now offers two choices: COMPETITION (red) and CUSTOM FLIGHT (site, flight type, glider and wind, as before).
- Competition has its own page: where your competition stands, class, site and glider picks, the other pilots, restart, and a short "how it works".
- Its start button sits in the bottom bar and reads START, CONTINUE, NEW or FINISH.
- Milk Run and Lookout race mode stay off.

## Build 458r (2026-12-22): aerotow

DEV Builds 457 and 458 on top of 456r, at the owner's word after trying them.

- Free flight and freestyle: a new LAUNCH choice on the Glider and wind page, From launch (default) or Aerotow. Aerotow starts on tow behind the Dragonfly 2000 ft over launch; a tap releases. Free-flight points count from the release, and tow runs keep their own bests (not listed in MY BESTS yet).
- The tow plane flies 2.4 m below the glider's keel (was 6 m above), so the horizon crosses it between its wheels and its wing.

## Build 456r (2026-12-22): controller, helmet cam and Henson's map

DEV Builds 437 to 456, on top of 436.2r, at the owner's word after their test flights of DEV 454 and 456. The Milk Run stays off and Lookout race mode stays off. Adds about 0.5 MB, mostly the Henson's map.

- Controller: finer stick centre with a softer first nudge, full stick reaches full bank; hold A for 5x and B for 10x, D-pad left for 2x; triggers move the VG while held, bumpers step it; menus work from the controller; rumble follows the phone's vibration; twin stick rebuilt as two hands on the bar. Controller options are in SETTINGS for everyone, with SET UP BUTTONS for controllers that don't use the standard layout (some Bluetooth pads).
- Bar: one smoothing path for every input; easing off a held input follows in about 0.35 s. Stick up now pushes out, like W and as HOW TO FLY says.
- Dives: pulling back a little in a dive now eases the dive instead of climbing hard.
- Helmet cam: new default view (15 degrees down, about 10 degrees wider, the eye about 1.5 inches further back than in 436r).
- Gliders: the Falcon and Sport 3 have a kingpost and top wires.
- Henson's Gap: real ground, trees and buildings from launch along the ridge and out into the valley (USGS lidar, Overture Maps, Meta canopy height; credits in src/world/worlds/open-data/LICENSE-DATA.md and on the main menu).
- After a flight, Space, Enter or the controller's A launches again; HOW TO FLY sits after LAUNCH AGAIN and lower in the pause menu.
- tests/controls.cjs releases the dev tow start before flying; its golden traces are updated for the new feel.

## Build 436.2r (2026-12-22): feedback form

Build 436.1r with one change, at the owner's ask.

- Main menu: NO GITHUB ACCOUNT? USE THE FORM opens the pilot feedback Google Form, for pilots without a GitHub account (docs/FEEDBACK-FORM.md). The GitHub issue form no longer lists the Milk Run as a site.

## Build 436.1r (2026-12-22): Milk Run off

Build 436r with one change, at the owner's ask.

- The Milk Run task is off in this build: it no longer shows in the menus or the scoreboard, and a player whose last pick was the Milk Run starts on the open competition at their last site. One switch turns it back on (`milkRun` in `SW.FEAT`, src/util/util.js). The joined map and its lift are unchanged.

## Build 436r (2026-12-21): pilot prep

DEV Builds 426 to 436, on top of 425r. Not play-tested yet.

- Launch: the pilot hangs straight down while standing, running and just after take-off, so the feet no longer dip into the Lookout ramp (SOS-3). Just off the ramp in a strong wind the feet skim it rather than sinking in, and going prone waits until the glider is clear.
- Thermals: hand-placed lift pockets no longer clash with the weather thermals (DEV 429). Ridge lift: a bubble of dead air at the foot of steep faces and rougher, further-reaching rotor in the lee (DEV 427).
- Competitors launch with the same dive as you instead of jumping up off the ramp (DEV 428).
- Main menu: SEND FEEDBACK opens the pilot feedback form with the build filled in (SOS-6). A Google Form link for pilots without GitHub shows once its address is set in `src/app/version.js` (docs/FEEDBACK-FORM.md).
- A standard gamepad works without dev mode (SOS-30). HOW TO FLY mentions the 2x button.
- With imperial units on, distances show in miles and climb in fpm everywhere (SOS-9).
- Dev mode: FPS meter (SOS-8, docs/PERFORMANCE.md) and the control trace `SW.ctlTrace` (SOS-21).
- Lookout race mode is off for now (SOS-47).
- Repo: headless smoke and controls tests (`tests/`), CI runs them, a GitHub Pages workflow, and docs for the smoke test, performance, pilot notes and the feedback form.

## Build 425r (2026-12-21): the back side of Lookout

The map update from DEV Build 425, on top of 424r.

- The ground behind launch now follows the real plateau for about 6.5 km, with light tree, ground and building detail along the east face (four new sets in `src/world/worlds/open-data/`, about 0.38 MB).
- Where the detail sets overlap, the ground comes from the set a point sits deepest inside.
- LICENSE-DATA.md now lists the backside sets (same sources and licenses as Covenant and Point Park).

## Build 424r (2026-12-21): all DEV work through Build 424

Everything from DEV builds 402 to 424, on top of 401r.

- Real map detail: lidar trees and buildings at Lookout, real ground at Cloudland Canyon (replacing the hand-made ridge), and light detail sets at Covenant and Point Park. Credits show on the main menu.
- Open map data lives in `src/world/worlds/open-data/` under its own licenses (USGS public domain, CC BY 4.0, and ODbL 1.0 for building data from Overture Maps and OpenStreetMap). See LICENSE-DATA.md there; the game code stays MIT.
- Finer touch input, fewer popups, a 2x speed button and a second invert option for pull in / push out.
- Wingovers and dives reworked at 2x, and wingover height loss now differs by glider (better gliders lose less).
- Terrain data files are packed smaller (new `src/util/unpack.js`).

## Build 401r (2026-12-21): one link for PC and phone

- One link now picks the graphics for the device: full graphics on PC, the lighter phone profile on touch-first phones and tablets.
- Add `?gfx=full` or `?gfx=phone` to the address to choose by hand; the choice is remembered on that device. `?gfx=auto` goes back to the automatic pick.
- The GRAPHICS (High/Low) picker shows again on PC.

## Build 400r (2026-12-20): first pilot candidate

The first build meant for outside pilots, and the first build in this repository.

- Simulator: Lookout, Henson's Gap, the Milk Run and the joined map; cross-country, competition, freestyle, rivals, highlights, spectate and flight analysis.
- Gliders: Falcon 4 170, Sport 3 155, Litespeed RX 4 and the arcade Stunt Wing.
- Arcade: frozen copy of the original game (Birg, Streif, Mystery Park).
- This build uses the phone profile (lighter graphics, quality picker hidden) on every device.
- Known issue: the shared scoreboard only works inside the claude.ai artifact viewer; elsewhere the game keeps local bests.

Earlier builds (up to 400) were developed as claude.ai artifacts under the names Ground Horny and Lift Horny and are not in this history.
