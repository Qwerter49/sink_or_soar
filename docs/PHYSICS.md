# How the game flies

This explains the simulation in plain words, with the file and function to open for each part. It describes the simulator (`src/`). The arcade game (`arcade/src/`) is the older, simpler copy of the same loop: same order, fewer parts.

Units everywhere in the code: metres, seconds, metres per second, radians (multiply by `DEG` to write degrees). Up is +y. Gravity `G` is 9.81 m/s². Speeds shown on screen are converted for display only (`src/ui/settings.js`).

## 1. One frame

`frame(t)` in `src/app/main-loop.js` runs once per screen refresh (about 60 times a second). The time step `dt` is the time since the last frame, capped at 0.05 s so a stutter can't throw the glider.

1. **Input.** `readInput(dt)` (`src/input/devices.js`) turns touch, tilt, mouse, keys or a controller into `input.roll` and `input.pitch`, each from -1 to +1. Positive pitch is pulling the bar in (faster). A controller's roll leans in at a slow, even pace in real seconds at every sim speed, however fast the stick was thrown over (`PAD_ROLL`), because a thumb throws the stick over at once.
2. **Simulation, repeated `simSpeed` times** (1x, 2x, 5x, 10x or 20x). At 10x and 20x `src/sim/fast-time.js` first looks along the path ahead and goes back to 1x before a crash or a landing, and to 10x or 5x when a turn is held until the glider spins round. It makes the bar finer near the middle, and keeps a circle in a thermal at up to 40° of bank. Each pass:
   - the wind clock moves on, the world updates (`E.update`), and the launch wind is set;
   - the VG rope moves (`src/sim/vg.js`);
   - then, by game state: standing at launch waits for a tap (`src/sim/launch.js`), the ramp run steps (`stepLaunch`), or the glider flies one step (`step(dt)`, section 2);
   - while flying: the tow (if any), the dev control trace, then the ground check. `measureProx()` (`src/sim/collision.js`) returns below zero when the glider touches something; that is a landing (`land()`, `src/sim/landing.js`) where the world allows it, otherwise a crash (`crash()`, `src/sim/scoring.js`);
   - still flying: score, gates, pickups, cross-country turnpoints, controller rumble and hints.
3. **Drawing.** The pilot's pose, the 3D glider and pilot (`src/render/glider-model.js`), crash effects, the ground shadow, the rival pilots, the camera (chase, helmet, watch, drone or analysis), the sun, the HUD, sound, streamers, and finally `SW.gfx.render()`.

Nothing in step 3 changes the flight. Visual-only effects (wing wobble on launch, the smoothed wing at 5x and 10x, g-force effects) are marked as such in their comments.

## 2. One flight step

`step(dt)` in `src/sim/flight.js`. The glider's state lives in `S` (`src/sim/flight-state.js`): position `S.pos`, attitude quaternion `S.q`, direction of travel `S.vdir`, airspeed `S.v`, and many flags. The glider's numbers live in `GL` (section 3).

In order (each step is its own function, listed in the comment above `step()`):

1. **Read the attitude.** Bank and flight-path angle (`gam`, nose up positive) come from the glider's body axes.
2. **Stall.** Below the stall speed the wing first goes light (`S.lightSt`: it mushes, the nose drops, you keep control). About 12% slower, or after 2 s in a light stall, it fully stalls (`S.stalled`). A full stall that is held while banked and pulled up turns into a flat spin (`stepSpin`). Recovery needs speed above `V_RECOVER`, the nose down and at least `RECOVER_WAIT_S` (2.4 s; the Falcon's `stallTime` is 1.2 s). A stalled wing levels itself whatever its airspeed (`stalledRoll`) and hardly turns (`STALLED_TURN`), so that the nose can drop straight and the speed comes back. At the full turn rate a steep stalled wing goes round faster than its path can follow and never recovers. Stalls in a flare and in the first 8 s off the ramp do not level (`stalledInAir`). The flat spin ends after about 1 s of pulling in, or about 2.5 s after the turn is let go.
   **Settling** (`src/sim/settle.js`). A glider that rocks (three swings of 9 degrees of bank or 7 of the nose within 3.5 s) settles when the bar goes a little out: it slows to about 1.17 x the stall speed, levels, takes a third of the bumps and banks 22 degrees at most, until the bar is pulled in a little or left alone for 3 s. Turns and wingovers do not count as rocking.
3. **Shape the controls.** The raw bar is softened for the situation: just off launch, upright on final, stalled, at high sim speeds, and so on. Each softening has its own comment.
4. **Roll.** The bar sets a target bank (`tgtB`): up to `GL.bankMax`, and at speed with full roll up to `GL.hardBank`. The bank moves toward it at `GL.rollGain`, never faster than `GL.rollMax` rad/s. Both are scaled by the airspeed (`rollAuthority`): all of it from 1.3 to 1.4 x trim speed up, a share of it at trim (Falcon 62%, Sport 3 45%, Litespeed RX 35%: `GL.rollTrim`), and 8% from about 0.9 x trim down, so a slow glider has to pull in for speed before it rolls into a turn. Holding the bar against a bank rolls out slightly slower than the same bar rolls in from level (`ROLL_UPHILL`: 7% at 45 degrees), but never slower than the levelling below. Wingovers (`src/sim/wingover.js`), loops and barrel rolls take over the roll and pitch when they are on.
   **Levelling** (`LEVEL_BAR`, `LEVEL_PUSH`). Coming out of a bank does not wait for speed. The bar against the bank gets at least 70% of the roll rate at any airspeed. Pushed out, the wing levels by itself at 60% of it, all of it from 0.18 of the bar's travel on: from 30 degrees of bank at trim in about 1.5 s of game time, from 60 in 2. It levels to the bank that the roll asks for, so a turn that is held with roll stays, and it never rolls into a bank. Not in a wingover, loop or barrel roll, or on the monkey bar. A bank that the keys hold (`src/input/key-bank.js`) is let go by a push past a quarter of the travel.
   **Full VG in a dive** (`src/sim/vg-twitch.js`). A tight sail is made for the glide, not for turning. From 3/4 to full VG, and from just over trim to 1.4 x trim speed, the roll gets twitchy: it answers sharply, swings past the bank asked for, rocks, and bumps kick it harder. `GL.vgTwitch` says how much: Litespeed RX and Gecko 1 (about 9 degrees past a 26 degree bank), Sport 3 0.3 (about 1). Less VG, less speed or a small push out (settling, above) calms it. It fades out from 50 to 80 degrees of bank, so that it breaks no glider (Breaking up, below). Not at more than 2x sim speed, on autopilot or in a wingover, loop or barrel roll.
   **Loops** (`loopEntry` in `src/sim/flight.js`, its `LOOP` block says what each number does; Litespeed RX only, `GL.canLoop`). A dive (nose 14 degrees down or more) to 45 mph (`GL.loopV`) arms one for 2.5 s; from 93% of the top speed (58 mph, `LOOP.top`) the speed alone does. Pushing out past about half the bar's travel, wings near level and no roll, starts it; on the keys less is enough, since they take most of a second to reach full. From 54 to 60 mph it gets easier (the pairs in `LOOP`): less push starts it, more roll and bank are let through, and it finishes by itself from 50 degrees round. The climb flown by then counts as part of the loop. Started slowly it is flown tighter (`S.loopTight`), so the speed lasts over the top, and in a loop the wing stalls only below 1.1 x stall speed (`LOOP_STALL_K`) rather than 1.45 x. Up to 80 degrees round, letting the bar in or rolling hard ends it; from there it finishes by itself. The next loop needs a new dive. Not above 2x sim speed or on autopilot.
5. **Pitch.** The bar commands an airspeed, not an attitude: pushed out asks for slower than trim (down to `GL.vSlow`), pulled in asks for faster. **Pushed out** (`pushToStall`, Build 785): up to 0.78 of the travel the bar never asks for less than `GL.vSlow`, so the glider slows, mushes and stays there, and letting go is no dive (`S.outMem`: the nose goes back to trim gently for 4 s). Only past that, and held there for 1 to 2.8 s (`PUSH_DEEP`, `PUSH_HOLD`), does it ask for less than the stall speed: a full push held from trim stalls the Falcon in 2.5 s, the Sport 3 in 2.4, the Gecko in 2.9 and the Litespeed RX in 4.5. A deep push without a stall that is let go turns into a dive only after 3.2 s (`DEEP_RELEASED_S`; 4 on the keys). Before, 0.5 to 0.6 of the travel was enough, the Falcon stalled in 1.5 s, and a dive of 25 degrees or more followed 1.2 s of full push. From 1.15 to 1.4 x trim speed the older, quicker way fades in, so that zooms, wingovers and loops keep their pull; upright, just off the ramp, at the hills and on the monkey bar it holds as well (`PUSH_EASY`). Full VG no longer brings the stall nearer: its 40% more bar for a push fades out from 0.4 to 0.8 (`src/input/devices.js`). A light pull (`pullSpeed`, up to about half the bar's travel) asks for a few mph more, and the nose goes down only a few degrees while the speed comes in (`GL.pullE`, `GL.pullK`); from there to 95% it turns into a dive (`pullDive`, `GL.dive`). The nose target is the glide angle at the current speed plus a correction for being too fast or too slow (`GL.kV`, `GL.kVd`, in degrees per m/s), kept between `-GL.maxDn` and `GL.maxUp`. The nose moves toward that target at `GL.pGain`, capped at `GL.pRate` rad/s. Faster than commanded zooms up; slower dives. Whatever asks for a dive, the nose goes no further down than `GL.maxDn`, 30 degrees (`limitDive`); only a full stall's nose drop, spins, loops and wingovers go steeper.
   Out of a full dive (`fullDive`) the nose follows the bar evenly instead, from the steepest dive at a full pull to the glide at trim, until the bar is back at trim, let go or thrown out. A finger that slid on past a full pull-in counts its whole way back (`dragPitch` in `src/input/devices.js`).
6. **Turn.** The heading turns with the bank, like a real coordinated turn: rate = g × sin(bank) / speed × `TURN` (the glider's `turn` number). A slipping turn turns less and sinks more.
   **Slip.** A real wing slips when it is banked further than the bar holds it up for: it slides toward the low wing, the nose falls that way, it speeds up and drops, and pushing out a little pulls it round again. Here a turn slips with the roll held hard in a bank from 48 degrees on (`hardTurnSlip`: `HARD_SLIP`, not with the bar pushed out), with hard roll and the bar pulled well in, and on the Falcon past `GL.slipBank`. A full slip turns half as fast, sinks `SLIP_SINK` more, slides sideways, drops the nose (`SLIP_NOSE_DROP`) and shudders. None of the first kind on the Alpha, at the training hills or in a wingover, loop or barrel roll.
7. **Speed.** `S.v` changes by gravity along the path minus drag: `dv/dt = -G × vdir.y - drag`.
   Drag comes from the glider's published sink-rate curve (its polar): `sink(v) = pa / v + pb × v³`, fitted through two real points (`fitPolar` in `src/config/gliders.js`). Drag is `G × sink(v) / v`, with the first (induced) part multiplied by the load in a bank or pull-up. No dive goes past the glider's never-exceed speed, `GL.vMax`: over the last 12% below it, less and less of the speeding up is left. So a glider in a steady glide flies exactly its real glide ratio at every speed.
8. **Up and down.** The velocity is the speed along the path, then: rising air from the world (`E.liftAt`, section 4), extra sink in a wingover, a stall (`GL.stallSink`), mushing or slipping, the flare's balloon and parachute (`src/sim/landing.js`), and a sideways slide in a slipping turn.
   **What a turn costs** (`turnSink`). A wing banked by b carries 1 / cos(b) of the weight, and its induced sink grows with the square of that. The drag in step 7 holds only part of it, so that the speed in a turn stays easy to hold; the rest is taken off the height. It fades in from 33 to 55 degrees (`TURN_SINK_FROM`), so that a normal thermal circle climbs as well as ever, and stops growing at 68. In ft/min, level / 45 / 60 degrees / full roll held at trim: Falcon 295 / 484 / 975 / 1211, Sport 3 247 / 384 / 822 / 1244, Gecko 245 / 376 / 802 / 1217, Litespeed RX 168 / 233 / 530 / 790. The other pilots have their own sink (`src/modes/rivals.js`).
9. **Move.** Position moves by the velocity, then the whole air mass carries it with the wind (`windAt`, `src/sim/wind.js`). Ground speed is worked out from both.

**Wingovers** (`src/sim/wingover.js`). In the game, dive for speed, then roll and push out together. Full input after a fast dive can carry the Sport 3 to 145° of bank, the Gecko to 140° and the Litespeed RX to 179° (`GL.woBankMax`). Less speed or less bar gives a smaller swing. The bank builds through the climb and comes off through the dive, at 115° a second at most (`WO_ROLL_RATE`), while the loaded wing swings the heading round, by about half a circle; past 90 to 130° of bank it unloads and the nose falls through (`WO_CARVE`). It must never roll onto its back and straight back again. Centre the bar to recover, or reverse the roll in the dive to link another wingover. Each climb uses the speed gained in the preceding dive. The Falcon stays within 115° and the Alpha has no wingovers.

**Breaking up** (`src/sim/breakup.js`; its tuning block says what each number does). It is checked after `step()`, in `flyStep` of `src/app/main-loop.js`, so a test that calls `step()` by itself never breaks a glider.

- **Structural integrity**, 0 to 100: the glider's `strength` × its sail (0.6 bagged out to 1 new) × its wires (0.88 thin, 1 stock, 1.1 heavy; in career mode thin ones also give a point of efficiency and heavy ones cost one). With a new sail and stock wires: Falcon 90, Sport 3 84, Litespeed RX 77, Gecko 46. A glider without the field counts as 64. Outside career mode every sail is new.
- **A new sail** (Jay, 2026-12-30): the bank never breaks the glider, whichever glider and wires. Only a full stall upside down does.
- **Bank it bears** with a worn sail: 145° at an integrity of 80, a degree more or less for each point. Past it the chance to break grows with the angle, with the wear of the sail (none new, all of it bagged out) and with the weakness of the glider. One wingover onto its back breaks an RX in about 45% of tries with a used sail (60 hours), 65% bagged out and 75% bagged out on thin wires. The angles and chances are made up for the game, not measured.
- **Stalled upside down** (past 120° of bank): it breaks at once. So does a wingover past 120° that runs out of speed: with a new sail below 0.55 x the stall speed, which linked wingovers don't come to, and with a half worn one or worse at about 0.8. A loop counts here, but not for the bank; it starts only with speed enough to get round.
- **The fall**: 20 m/s with the wing folded, 5.6 m/s under the parachute. Slower than 8.5 m/s at the ground you are unhurt. The glider is totaled either way, except the school’s Falcon in career mode, which only needs a new control frame.
- **Time under the parachute** (`src/sim/chute-ride.js`): once it is full the sim speed goes up to 20x by itself and is back at 1x by 200 ft over the ground. The sim speed buttons work in between.
- Never at the training hills, on the Alpha, or in the first 8 s after take-off.

**The monkey bar** (`src/sim/monkey-bar.js`, `BAR`). Hands on the down tubes, feet on the base tube. Roll asks for 24° of bank at most, and so rolls in slowly too; pitch keeps 85% of its travel in and all of it out, reached twice as soon, for 3 s in and 6 s out of real time (`BAR.reach`; going from in to out starts a new count), then the bar is at trim until it has been let go for 0.8 s (`bar`, at the end of `readInput`). Drag: 1.2 m/s of extra sink at trim, growing with the cube of the speed, in `updateSpeed` and in the glide angle that the nose looks for (`nearSink`), so trim speed stays and the glide is about half as good. Rough air: `turb.I` counts 6.4 times, plus up to 2.24 from the wind alone (from 3 to 20 m/s), 2.9 at most. Hands off, that rocks the wing by some 4° in Weak wind (rms), 12° in Medium, 15° in High and 26 to 36° in Very strong. All of it fades in with `S.barK`, so prone flight is untouched. Stalls: pushed out and held it stalls in 2 to 3 s from trim, and out of a dive the nose comes up first (3 s of dive: about 15°, the Falcon hardly at all). There is no light stall up there, only the full one at the stall speed (`updateStall`), and you stay on the bar while it flies again. A spin, going upright or a sim speed over 1x ends it. It pays by the second: the rate grows by its first value every 5 s (to 5 times at most), up to 4 times that right beside something, for 60 s in one go; each repeat in a flight is worth 0.8 of the one before. Checked by `npm run monkey-bar`.

**Final** (`finalK` in `src/sim/flight.js`): below 15 m over a landing area the bar asks for at most `FINAL_BANK_SLOW` (8 degrees, at the stall) to `FINAL_BANK_FAST` (30, from 1.3 x trim) of bank, and near trim or slower rolls in with at most `FINAL_ROLL_MOST` (0.3) of the roll rate. Prone, the limit opens to the full bank by 1.7 x trim. Upright on final has no upright roll boost.

**Swoops** (`src/sim/swoop-assist.js`, its tuning block says what each number does). From 1.1 to 1.3 x trim speed up, prone, the path is looked up 1.25 s ahead. If the wing would pass closer than 1.6 m to the ground, a tree, a building or a cable, and shifting the path by 5.5 m at most clears it, the course bends that way just in time: at most 0.5 rad/s, fading out between 10 and 16 degrees off the course flown. Needing more is head on, and a crash. The help must stay unnoticed. It is off for 8 s after the launch, upright, stalled, in wingovers and loops, above 2x, on the autopilot, and for the ground of a landing area.

**Near the ground** (`src/sim/ground-effect.js`, its tuning block says what each number does). None of it acts in the first 8 s after take-off.

- **Wind gradient** (landing areas): below a 20 m wing height the wind follows a log law, `ln(h / z0) / ln(20 / z0)` with `z0` = 0.1 m. The change in headwind along the path is taken off the airspeed, times `GRAD_GAIN` = 4. Textbook is 1; it is turned up because the landing areas' winds are light and the pitch hold wins the speed back quickly.
- **Ground effect** (everywhere): the induced drag is multiplied by Wieselsberger's factor `1 - (1 - 1.32 h/b) / (1.05 + 7.4 h/b)`, wing height `h` over span `b`: about 0.72 at touchdown height, 1 from about 3/4 span up.
- **Round-out** (landing areas, a game aid): with flying speed and the bar not hard in, the path is limited so the feet level off about 1.1 m up.
10. **Vario.** A total-energy vario: climb rate plus the height that speed gained or lost is worth, so diving and zooming don't show as lift.

The ramp run (`stepLaunch`) is separate: it runs the pilot down the ramp and hands over to `step` at the lip with a dive whose depth depends on the wind and `GL.ldK`.

## 3. Glider numbers

Every glider is one entry in `GLIDERS` in `src/config/gliders.js`. The guide above that table says what each field means, its units, the values in use and what moves with it. `applyGlider()` derives the rest (trim speed, best-glide speed, top speed, the polar's `pa` and `pb`), and `src/sim/vg.js` blends between loose and full VG on the gliders that have it.

The top speed and the steepest dive are the limits in the makers' owner's manuals:

| Glider | Never-exceed speed | Pitch limit | From |
|---|---|---|---|
| Falcon 4 170 | 77 km/h (48 mph) | 30 degrees nose up or down | Wills Wing, Falcon 4 owner's manual, June 2015 |
| Sport 3 155 | 85 km/h (53 mph) | 30 degrees nose up or down | Wills Wing, Sport 3 owner's manual, August 2025 |
| Gecko 155 | 85 km/h (53 mph) with the VG loose; 93 km/h (58 mph) with it full, which is the owner's wish and above the manual ([GECKO.md](GECKO.md)) | 30 degrees nose up or down | Moyes, Gecko owner's manual, version 3 |
| Litespeed RX 4 | 100 km/h (62 mph), truck-tested; the placard says 85 km/h (53 mph) | 30 degrees up and down | Moyes, Litespeed RX owner's manual, version 2 |
| T3 144 | 100 km/h (62 mph), as the Litespeed, so that the two can race; the placard says 85 km/h (53 mph) ([T3.md](T3.md)) | 30 degrees nose up or down | Wills Wing, T3 specifications; T2 owner's manual, 6th edition |

The game holds the nose-down limit only. The nose-up limit and the manuals' 60 degree bank limit are not in it: wingovers, loops and hard bank go past them.

## 4. Lift and wind

- **Wind:** `src/sim/wind.js`. The day's wind level (`WLEVELS`), how it grows with height, gusts and turbulence.
- **Ridge lift:** `src/world/ridge-lift.js`. Air pushed up where the wind meets a slope; its tuning block says what each number does.
- **Thermals:** each world places its own (`lookout.js`, `hensons.js`) with the shared machinery in `src/world/worlds/site-air.js`, read through `liftRaw` in `src/world/engine-world.js`. Near and over cloud base `src/world/cloud-air.js` takes over: cloud suck under a building cloud, weak lift under a built or dying one, lift on the upwind side of a cloud in wind, and sink round it (docs/CLOUDS.md). The wisps, low cumulus and fog near the camera are only to look at (docs/CLOUDS.md). In a Full day (docs/FULL-DAY.md) `src/sim/day-lift.js` says which of the thermals work at the hour and how strongly, and the edges of the first ones are rough; in the evening it adds the glass-off, smooth lift along all of Lookout (`GLASS`).
- **Coring:** `src/sim/coring.js`. While you circle inside a thermal you move with it, not with the whole wind, so a centered circle stays centered. At more than 2x sim speed the circle is also drawn to the middle. `CORING` holds the numbers.
- `E.liftAt(position)` adds them up and is what the flight step reads.

**The trees show it** (Ultra and Max, `src/render/ultra/tree-air.js`). Pilots watch the treetops below launch for a cycle on its way up, and trees that stir by themselves mark a thermal. The leaves here move with the numbers above and change none of them:

| You see | The air there |
| --- | --- |
| The trees on the slope lean and swing up the hill | Ridge lift, the more the stronger. Full movement is 3 m/s |
| Bands of moving, paler trees that run up the hill | The gusts and cycles of the launch wind. A band reaches the ramp when the launch wind picks up: from 100 m out, about 15 s later in Medium wind |
| One patch that tosses all ways and turns pale, the trees round it leaning in | A thermal. It grows, drifts and dies with the lift, and shows from about 0.3 m/s |
| Still trees between moving ones | Sink, or no lift |

The lift is read 60 m over the ground, where a glider just off launch flies, on cells of 16 m within 640 m of the camera. `npm run tree-air` checks that leaves and air agree.

## 5. Changing the feel safely

1. Change one number at a time, in the glider table or the named constant at the top of the file.
2. Run the checks from the repo root:
   - `node tests/smoke.cjs`: every script loads and each glider flies off the ramp.
   - `node tests/roll.cjs`: the roll at each airspeed.
   - `node tests/levelling.cjs`: how soon a push out, or the bar against the bank, brings the wings level.
   - `node tests/push-out.cjs`: how far and how long a push out is from the stall and a dive.
   - `node tests/wingover.cjs` checks the bank at the crest, the smoothness of the rotation, recovery and linked wingovers.
   - `node tests/vg-twitch.cjs`: the twitchy roll at full VG.
   - `node tests/loops.cjs`: loops on the Litespeed, on every control.
   - `node tests/turns.cjs`: what a turn costs in height, and the slip.
   - `node tests/pull-in.cjs`: how much speed and nose each part of the bar's travel gives.
   - `node tests/swoops.cjs`: easing a full dive by touch, and what the swoop assist skims and what stays a crash.
   - `node tests/top-speed.cjs`: the top speed and the steepest dive.
   - `node tests/controls.cjs`: each glider flies the same scripted bar inputs; the trace must match `tests/golden/controls.json`.
3. If the controls test fails, the feel changed. If you meant it to, run `node tests/controls.cjs . --update` and commit the new golden file with the change, saying what changed and why.
4. Fly it. Numbers can't tell you how it feels on a phone.
