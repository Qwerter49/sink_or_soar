# Easier climbs and glides: five ideas to try

Jay, 2026-12-29: a keyboard should hold a bank, a cored thermal should carry you up by itself and fast, the follow camera should not spin with the glider, and long glides should speed up until something important comes. All of it is on the branch `claude/project-thread-4k2c6i`, from DEV Build 593. Nothing is on `dev` or `main`.

Each idea is one commit with its own switch on the DEV screen (TRY OUT), all on at first. With a switch off the game flies as Build 593.

Over all of them stands the player's setting **Thermal assistant control** (SETTINGS and the pause menu, on at first): off, none of them does anything. Jay, 2026-12-29: both ways of flying stay in the game after a merge, and the separate switches stay too.

| Commit                                                                         | Files                                                                                               | Needs     |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------- |
| Try-out switches and the autopilot they share                                  | `src/app/tryouts.js`, `src/sim/autopilot.js`, hooks in `main-loop.js`, `fast-time.js`, `devices.js` | nothing   |
| Keyboard: the bank stays                                                       | `src/input/key-bank.js`                                                                             | the first |
| Thermal ride, and the later commits "on rails" and "Thermal assistant control" | `src/sim/thermal-ride.js`, `site-air.js`                                                            | the first |
| Calm camera                                                                    | `src/render/calm-cam.js`, hook in `camera.js`                                                       | the first |
| Fast glides                                                                    | `src/sim/glide-cruise.js`                                                                           | the first |
| Ridge running                                                                  | `src/sim/ridge-run.js`                                                                              | the first |

To take some into `dev`: cherry-pick the first commit and the ones wanted, in this order. `index.html`, `tests/easy-soaring.cjs` and this page may need a line sorted out by hand. Then drop the switch (or keep it), and give the build its number and changelog entry.

## Why the keyboard is hard, and the plan

A stick, a finger or a tilted phone says how far; a key only says yes or no. So the key now sets how the bank _changes_, and the bank is what is kept:

- While a turn key is down the glider rolls as before, wingovers too.
- Let go at 10° of bank or more: that bank stays (45° at most), bumps corrected.
- Let go below 10°: the wings level as before, so short taps still correct a glide.
- In a held turn, a tap toward it adds about 5°, a tap against it takes about 5° off. Hold the key against it to roll out.
- Never upright, on final, in a stall or at the training hills.

If it feels wrong: `KEEP` in the file (`from`, `most`, `step`, `rate`).

## Thermal ride

- Starts once you have turned one full circle in a thermal, banked 20° or more. Picking 10x or 20x does not start it (Jay, 2026-12-29).
- On rails: the glider flies a ring of 12 m round the thermal's middle, and never turns faster than 110° a second of real time (`RING`), so 20x looks as calm as 10x. The climb is still the real one. The speed eases up to 20x (10x if you picked 10x) and down again, about 3 s each, and need not be a whole number on the way.
- The thermal does not die during the ride: its age stands still (`stayAlive`). It lives on normally afterwards. The rough air near base can't stall the glider.
- Slows down and ends at the top: it hands over some 150 m under cloud base, or 250 m in a very strong thermal, where rough air begins that far under the cloud (`under`). You are still circling then, so fly on or keep climbing by hand. Also 30 m over the ground.
- A drifting thumb or phone changes nothing. Steer firmly against the turn (a third of the bar, 0.3 s), pull in hard, or tap the screen, the lit speed or the button over it: 1x at once, in your hands. It starts again after the wings were level or in another thermal.

`RIDE` holds the numbers.

## Calm camera

- Goes out as the ride starts (0.9 s) and swings back behind the glider as it ends (1.2 s), whatever the glider does then. 60 m away, on one side, aimed exactly at the middle of the ring.
- With the ride switched off it comes on after nearly one circle and goes when the wings are level.
- The helmet cam is unchanged, so it still spins.

`CALM` holds the numbers: `far` and `high` for the framing, `out` and `back` for the time.

## Thermal assistant levels, in career mode

Jay, 2026-12-29: buying the thermal assistant vario unlocks the assistant at its lowest level, and flying more in career mode makes it better. The worst of four levels should not find the core reliably and may fall out; the best always circles the core. About 5 hours a level.

| Level | Hours flown with the vario | Middle of the circle, radii from the core | Of the core's lift | Climbs that fall out (test, Falcon and RX) |
| ----- | -------------------------- | ----------------------------------------- | ------------------ | ------------------------------------------ |
| 1     | 0                          | 0.4 to 0.86                               | about 80%          | about half                                 |
| 2     | 5                          | 0.3 to 0.75                               | about 94%          | about 1 in 6                               |
| 3     | 10                         | 0.1 to 0.6                                | about 99%          | none                                       |
| 4     | 15                         | 0                                         | all of it          | none                                       |

- `src/sim/thermal-skill.js` (`LEVELS`, `EVERY`). It only moves the middle of the ring; the climb is what the air gives there.
- The hours count from the day you own the vario (`navAir` in the career's save), in game time as the logbook counts it.
- Without that vario, in career mode, none of the ideas that fly the glider work: thermal ride, fast glides, glides to lift, ridge running. The keyboard's bank and the calm camera do. Outside career mode it is always level 4.
- Glides and ridge running have no levels yet.
- The level shows in the logbook, over the lit speed during a ride, and after the flight that reaches it. DEV screen: THERMAL ASSISTANT LEVEL picks one; the career's DEV page adds hours.

## Fast glides

Jay, 2026-12-29: the glide that took you to a thermal did too much. It should only speed up the game on a long glide, started by a slow pull all the way in (not by a strong pull, not by half a pull), and taking you to lift should be a switch of its own.

Jay, later that day: on glide it should fly the best glide (the most ground speed for its sink rate), and going in and out should be smoother and automatic.

- Starts by itself near cloud base (500 m under it, or less) after 4 s of straight flight with quiet hands, 300 m or more over the ground, out of lift, with a minute of the game or more to glide. A slow pull all the way in (1 s or more; on the keys 2.5 s of holding) starts it at once, at any height. Lower down, hands off, only the time goes faster (next part). A strong pull or half a pull does not.
- Flies the speed that gets farthest over the ground for each metre of height, with the wind and the sink of the moment (`bestSpeed`): faster into the wind and in sink, slower with the wind behind. Never past half the bar, where a dive begins. The bar goes over to it in about 2 s (`grip`).
- The speed goes up to 20x in about 6 s. Lower down the wings are yours: small corrections change nothing else.
- Ends, slowing down over 1 to 3 s while the bar comes back to your hands: in a real turn (25° of bank), when you push out or pull in hard, with a tap, when you stay in lift with the bar let out, and 200 m over the ground. After a turn it starts again by itself. After a tap or a push it stays off until you have been in lift, or pull in slowly.
- Near cloud base (500 m under it, or less) it turns gently toward the next big thermal cloud, up to 35° to a side, with 9° of bank at most (Jay, 2026-12-29). It stays with that cloud lower down too, and slows down when it gets there; the climb is yours to start.
- A short push of the bar to a side goes over to the next cloud on that side, once a push. With none in reach there it says so and flies on. Holding the bar firmly to a side for over a second takes the turn, and a tap ends the glide. `AIM` holds the numbers.
- "In reach" counts the glide with wind and sink, the ground, and whether the cloud still works when you arrive. In a race it aims at clouds too, not at turnpoints.
- The speed eases down in lift on the path and up again after it, and before a turnpoint. No messages in lift.

**Glides take you to lift** (its own switch, off at first): started by the slow pull, not by itself, and it steers to the best thermal within glide, up to 100° to either side, slows down there and starts the thermal ride. After 4 s it is locked on and the bar can be let go; push out or tap to end it. 10x or 20x picked on a straight glide starts it too.

`CRUISE` holds the numbers: `rise` for how slow the pull has to be, `full` for how far in.

## Hands off, time speeds up

Jay, 2026-12-29: at trim speed with no input the game should very slowly ramp up its speed, to 5x at most, and ramp down to normal when you make an input. The goal is a game that nobody has to press a speed button in, and that does not take hours of real time.

- `src/sim/hands-off.js` (`PACE`). Starts after 2 s without input, wings level, near trim speed. About 20 s to 5x, about 2 s back.
- Nothing flies the glider. In career mode it works without the thermal assistant vario.
- Normal speed in lift, before a thermal on the path, a turnpoint or the start of a race, and 120 m over the ground.
- How it fits with best glide: hands off gives 5x everywhere, and best glide (20x) takes over by itself only near cloud base, or with the slow pull. A thermal ride and a ridge run take over too. A speed picked with the buttons stays as picked.
- A tap slows down, and it stays off until you have steered.

## Upright career flights

Jay, 2026-12-29: all upright career flights should go at 10x, by themselves, to over the landing zone, from 5 s after launch.

- `src/sim/school-ferry.js` (`FERRY`): the flights where career mode keeps you upright at Lookout (`SW.career.upright`), not the training hills. No vario needed.
- The glider steers to the field, slows down over about 3 s and gives the wing back over its middle, some 80 to 170 m up, or earlier if it is down to 70 m near the field.
- Steering or moving the bar takes over; 2.5 s of quiet hands and it goes on. A tap ends it for that flight.

## Cinematic launch and landing

Jay, 2026-12-29: the follow camera goes to the side and slightly in front on a launch and a landing, without the highlight reel, and it can be switched off.

- `src/render/cine-cam.js` (`CINE`). The setting **Cinematic launch and landing** in SETTINGS and the pause menu, on at first here. Follow camera only, not at the training hills.
- From the start of the run until 4 s after takeoff, and from 13 m over the landing field until you stand. It picks the side with more room and stays behind where there is none.

## Ridge running

- Starts by itself after 4 s of flying along a ridge in its lift, with more of it ahead. Up to 10x in about 5 s.
- Not on rails: your hands count, and with them off the glider follows the best lift in front of the edge, round its bends and over gaps of up to 160 m. A little steering or drifting toward the back of the cliff is held back. A firm turn that way (0.6 of the bar) is yours, so landing on top still works.
- A tap on the screen ends it, and it stays off until you have left the ridge's lift for 3 s.
- Slows down in a turn, near the ground and where the ridge ends. It ends when you leave the ridge or turn round, and starts again on the way back.
- A thermal ride and a glide take over from it.

`RUN` in `src/sim/ridge-run.js` holds the numbers.

## Tests

`npm run easy-soaring` (parts: `keys`, `ride`, `camera`, `glide`, `ridge`, `levels`, `aim`, `idle`, `ferry`, in `tests/easy-soaring/`), and `npm run cine-cam`. The older tests run with all switches off.

## To decide after flying

- Are the ride and the fast glide fair in competitions against the other pilots, or for free flight and career only?
- Should the helmet cam change to the calm camera during a ride?
