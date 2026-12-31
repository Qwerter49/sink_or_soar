# The training hills tutorial: plan

A plan. Built so far: the morning light (step 1, DEV Build 551) lessons 1 and 2 (step 2, DEV Build 552) lessons 3 to 7 (step 3, DEV Build 553) and lessons 8 and 9 with the cues (step 4, DEV Build 556). It replaces "The lessons" in [TRAINING-HILLS.md](TRAINING-HILLS.md). Since DEV Build 694 the course is five of these lessons: 1, 3, 6, 7 and 8 (A little wind, 45 left, 45 right and the speed run are gone, at the owner's word).

## What the owner asked for (2026-12-27)

- It starts with the Alpha on the small hill. The first lesson repeats until the pilot lands on their feet once.
- Then the small hill again with a little more wind, until a foot landing.
- Then the big hill on the Alpha: straight in calm air, 45 left, 45 right, 90 left, 90 right, an S turn from 45 left to 45 right, and a speed run with the bar pulled in for most of the flight.
- The training hills are always between 8 and 10 in the morning.

## The lessons

The glider is the Alpha in every lesson. Hill, wind, glider and time are set by the lesson.

| # | Lesson | Hill | Wind | Time | Passed when |
| --- | --- | --- | --- | --- | --- |
| 1 | First flight | Small | Calm | 8:00 | Landed on your feet |
| 2 | A little wind | Small | Weak (about 5 mph), straight up the slope | 8:15 | Landed on your feet |
| 3 | From the big hill | Big | Calm | 8:30 | Flew straight |
| 4 | 45 left | Big | Calm | 8:45 | Landed heading 45 left |
| 5 | 45 right | Big | Calm | 9:00 | Landed heading 45 right |
| 6 | 90 left | Big | Calm | 9:10 | Landed heading 90 left |
| 7 | 90 right | Big | Calm | 9:20 | Landed heading 90 right |
| 8 | S turn | Big | Calm | 9:35 | 45 left first, then landed heading 45 right |
| 9 | Speed run | Big | Calm | 9:50 | Bar a little in for 3 seconds, then landed |

The calm wind of lessons 4 to 9 is our choice: the request names calm for the straight flight only.

A lesson repeats until it is passed. There is no limit on tries and nothing is lost by failing.

## What counts

**On your feet** (lessons 1 and 2): the game's `perfect`, `firm` or `runout` landing. Rolling in on the wheels, a belly flop, a crash and a blown launch do not pass.

**Big hill** (lessons 3 to 9): the task is flown and the flight ends without a crash. Wheels are allowed; a foot landing is praised but not needed.

The values of DEV Build 558, the speed run's of DEV Build 574. Before it a turn was judged by its 45 or 90 degrees, which meant turning well past the barrel. Career mode's Falcon lessons are judged the same way.

| Task | Measured | Passes within |
| --- | --- | --- |
| Straight | Direction of flight against the launch direction | 15 degrees, the whole flight |
| 45 and 90 | Direction of flight over the last 2 seconds before the ground, against the direction to the barrel from there | 22 degrees of the barrel, wings within 20 degrees of level |
| S turn | The same, and flown at the left barrel (at most 12 degrees short of it) for 1 second earlier in the flight | as above |
| Speed run | Time with the bar at least a tenth in, in one go or in pieces | 3 seconds or more, no belly flop |

The direction is the path over the ground, not where the nose points.

The speed run was planned with the bar at least half in. Flown with a scripted pilot (DEV Build 556), that cannot be done from 2 to 5 m over the hill: more than a slight pull held that long ends in a flop, and a held arrow key goes to a full pull. A tapped key gives up to a quarter. Until DEV Build 574 it asked for 60% of the air time and the bar out at the touch, which was too precise (the owner, 2026-12-28): with the bar half in, the long float over the field took the share below 60%.

## What the pilot sees

- **Way in:** LESSONS on the training hills' page. It opens on the first lesson not yet passed. Passed lessons can be flown again. Free flight at the hills stays.
- **Before a flight:** the lesson's number and name, and one sentence saying what to do.
- **In the air:** one short cue at a time, such as LEVEL THE WINGS, LOOK AT THE BARREL, LEVEL OUT, PUSH NOW.
- **After a flight:** PASSED or TRY AGAIN, one sentence from the instructor about the biggest fault ("Push out later and all the way"), and one button for the next try.
- **Help fades:** full help and cues in lessons 1 and 2, fewer from 3, none in 8 and 9. A cue comes back after three failed tries.
- **Targets:** a barrel for each direction and the windsock. The barrels planned at 40 degrees move to 45.
- **Progress** is saved on the device.

## Time of day at the hills

- Every flight at the hills is between 8:00 and 10:00, free flights too. A lesson has its own time (table above); a free flight picks one by chance.
- Only the light changes: a low sun in the east, about 11 degrees up at 8:00 and 36 at 10:00, with shadows to match. Before Build 551 it was fixed at 34 degrees.
- The hills must not start the Full day's clock (`SW.day.start`). That would also bring its wind from behind, morning fog, gusts and HUD text.

## Order of the builds

Each is one DEV build to fly, behind the training hills switch.

1. **Morning light** at the hills (built, DEV Build 551).
2. **Lessons 1 and 2** (built, DEV Build 552): the lesson list, pass or try again, quick retry, saved progress. `src/modes/lessons.js`; test: `npm run lessons`. The cues in the air are step 4.
3. **Lessons 3 to 7** (built, DEV Build 553), on the barrels and windsock of DEV Build 549. The straight flight is judged from half a second after take-off.
4. **Lessons 8 and 9, the cues and the fading help** (built, DEV Build 556). Failed tries are counted until the page is closed.

## Where in the code

| File | Change |
| --- | --- |
| `src/modes/lessons.js` (new) | The lesson table, what each one sets, the judging, progress |
| `src/ui/menus.js` | LESSONS on the hills' page; the result screen with TRY AGAIN and NEXT |
| `src/app/run-state.js` | A lesson's wind (no cross wind) and glider; quick retry |
| `src/sim/hill-flight.js` | Tells the lesson how the flight ended |
| `src/world/worlds/hills.js` | The hour; barrels and windsock |
| `src/render/day-light.js`, `src/render/hill-shade.js` | Light for an hour without a Full day |
| `tests/lessons.cjs` (new) | Each lesson passes with a good test pilot and fails with a poor one; no lesson starts outside 8 to 10 |

## Before building

- Built since this plan was written, for the lessons to use: the balancing before the run (Build 547), the barrels, at 45 and 90 degrees, with `SW.hillsGround.barrels(glider)` (549), and quick retry, the crash rules and the hills' own result page (550). PASSED or TRY AGAIN goes on that page (`src/ui/hill-result.js`).
- Off the big hill the Alpha flies about 11 to 13 s, and a turn started 1 to 2.5 s after take-off reaches 90 degrees.
- Measured (DEV Build 556): the S turn fits, at full size. The pilot is on 45 left by 2 s and settled on 45 right by 6 s.
