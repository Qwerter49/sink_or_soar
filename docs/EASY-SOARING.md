# Easier climbs and glides: four ideas to try

Jay, 2026-12-29: a keyboard should hold a bank, a cored thermal should carry you up by itself and fast, the follow camera should not spin with the glider, and long glides should speed up until something important comes. All of it is on the branch `claude/project-thread-4k2c6i`, from DEV Build 593. Nothing is on `dev` or `main`.

Each idea is one commit with its own switch on the DEV screen (TRY OUT), all on at first. With a switch off the game flies as Build 593.

| Commit | Files | Needs |
|---|---|---|
| Try-out switches and the autopilot they share | `src/app/tryouts.js`, `src/sim/autopilot.js`, hooks in `main-loop.js`, `fast-time.js`, `devices.js` | nothing |
| Keyboard: the bank stays | `src/input/key-bank.js` | the first |
| Thermal ride | `src/sim/thermal-ride.js` | the first |
| Calm camera | `src/render/calm-cam.js`, hook in `camera.js` | the first |
| Fast glides | `src/sim/glide-cruise.js` | the first |

To take some into `dev`: cherry-pick the first commit and the ones wanted, in this order. `index.html`, `tests/easy-soaring.cjs` and this page may need a line sorted out by hand. Then drop the switch (or keep it), and give the build its number and changelog entry.

## Why the keyboard is hard, and the plan

A stick, a finger or a tilted phone says how far; a key only says yes or no. So the key now sets how the bank *changes*, and the bank is what is kept:

- While a turn key is down the glider rolls as before, wingovers too.
- Let go at 10° of bank or more: that bank stays (45° at most), bumps corrected.
- Let go below 10°: the wings level as before, so short taps still correct a glide.
- In a held turn, a tap toward it adds about 5°, a tap against it takes about 5° off. Hold the key against it to roll out.
- Never upright, on final, in a stall or at the training hills.

If it feels wrong: `KEEP` in the file (`from`, `most`, `step`, `rate`).

## Thermal ride

- Starts by itself after 10 s of game time in a circle that the thermal holds, or at once with 10x or 20x in a thermal, circling or not.
- Circles on the thermal's middle and speeds up to 20x (10x if you picked 10x) in about 2 s.
- Slows down and ends 45 m under cloud base, when the climb is gone, or 45 m over the ground.
- Steer against the turn, pull in, or tap the lit speed or the button over it: 1x at once, in your hands. It does not start again by itself in that thermal.
- Many rides end below cloud base because the thermal dies: they live about 5 to 7 minutes of game time. That is the weather, not the ride.

`RIDE` holds the numbers.

## Calm camera

- After nearly one circle (less at 5x and up, at once in a ride) the follow camera moves out to 48 m, stays on one side and follows the middle of the circle. Wings level: it swings back behind the glider in about 2 s.
- The helmet cam is unchanged, so it still spins.

`CALM` holds the numbers: `far` and `high` for the framing.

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
- Should thermals live longer, so that more rides reach cloud base?
