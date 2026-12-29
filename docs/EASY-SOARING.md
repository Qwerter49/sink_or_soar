# Easier climbs and glides: four ideas to try

Jay, 2026-12-29: a keyboard should hold a bank, a cored thermal should carry you up by itself and fast, the follow camera should not spin with the glider, and long glides should speed up until something important comes. All of it is on the branch `claude/project-thread-4k2c6i`, from DEV Build 593. Nothing is on `dev` or `main`.

Each idea is one commit with its own switch on the DEV screen (TRY OUT), all on at first. With a switch off the game flies as Build 593.

Over the four stands the player's setting **Thermal assistant control** (SETTINGS and the pause menu, on at first): off, none of them does anything. Jay, 2026-12-29: both ways of flying stay in the game after a merge, and the four switches stay too.

| Commit                                                                         | Files                                                                                               | Needs     |
| ------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------- | --------- |
| Try-out switches and the autopilot they share                                  | `src/app/tryouts.js`, `src/sim/autopilot.js`, hooks in `main-loop.js`, `fast-time.js`, `devices.js` | nothing   |
| Keyboard: the bank stays                                                       | `src/input/key-bank.js`                                                                             | the first |
| Thermal ride, and the later commits "on rails" and "Thermal assistant control" | `src/sim/thermal-ride.js`, `site-air.js`                                                            | the first |
| Calm camera                                                                    | `src/render/calm-cam.js`, hook in `camera.js`                                                       | the first |
| Fast glides                                                                    | `src/sim/glide-cruise.js`                                                                           | the first |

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

- Starts by itself once you have turned 140° one way in a thermal (2 to 4 s), or at once with 10x or 20x in a thermal, circling or not.
- On rails: the glider flies a ring of 12 m round the thermal's middle, and never turns faster than 110° a second of real time (`RING`), so 20x looks as calm as 10x. The climb is still the real one. The speed eases up to 20x (10x if you picked 10x) and down again, about 3 s each, and need not be a whole number on the way.
- The thermal does not die during the ride: its age stands still (`stayAlive`). It lives on normally afterwards. The rough air near base can't stall the glider.
- Slows down and ends at the top: it hands over some 150 m under cloud base, or 250 m in a very strong thermal, where rough air begins that far under the cloud (`under`). You are still circling then, so fly on or keep climbing by hand. Also 30 m over the ground.
- A drifting thumb or phone changes nothing. Steer firmly against the turn (a third of the bar, 0.3 s), pull in hard, or tap the lit speed or the button over it: 1x at once, in your hands. It starts again after the wings were level or in another thermal.

`RIDE` holds the numbers.

## Calm camera

- Goes out as the ride starts (0.9 s) and swings back behind the glider as it ends (1.2 s), whatever the glider does then. 60 m away, on one side, aimed exactly at the middle of the ring.
- With the ride switched off it comes on after nearly one circle and goes when the wings are level.
- The helmet cam is unchanged, so it still spins.

`CALM` holds the numbers: `far` and `high` for the framing, `out` and `back` for the time.

## Fast glides

- Starts after 3 s of straight flight, 300 m or more over the ground and out of lift, with a good thermal ahead; at once when a speed is picked on such a glide.
- Looks 28° to each side of your track for the thermal that is straightest ahead, near and strong, within glide. Turnpoints and goal count on a task. Steer elsewhere and it takes what is ahead there.
- With the hands off it corrects gently toward it. A turn slows time; a real turn (28° of bank) ends it.
- Back to 1x at the edge of the thermal, in other lift, at a turnpoint, before the race start, and 200 m over the ground.

`CRUISE` holds the numbers.

## Tests

`npm run easy-soaring` (parts: `keys`, `ride`, `camera`, `glide`, in `tests/easy-soaring/`). The older tests run with all switches off.

## To decide after flying

- Are the ride and the fast glide fair in competitions against the other pilots, or for free flight and career only?
- Should the helmet cam change to the calm camera during a ride?
