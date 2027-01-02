# The new launch: plan

A plan. Steps 1 and 2 (the calm picture, and the balance) are built: DEV Build 547. The help picture and the training hills' full help are still to come. The code is `src/sim/launch-stance.js`; its numbers are in NOSE, SWAY, MOVES and AIR. Test: `npm run launch`.

What happens after the nose or a wing gets away is planned anew in [LAUNCH-OUTCOMES.md](LAUNCH-OUTCOMES.md) (research and design, 2027-01-02, not built).

## What the owner asked for (2026-12-27)

- Before pressing Space you balance the roll and set the angle of attack.
- Bar pressure matters more: start it before Space and hold it a bit while running.
- Calm: a little difficult to set the roll, because the high wing keeps changing sides with no wind to help.
- More wind: easier to set the roll, but gusts lift the left or right wing and you must hold it down.
- Crosswind works as it does now: lean against it.
- The movement before launching is too extreme and does not help. It goes.
- Assistance, most of all on the training hills.

## How it is today

Measured on the Lookout ramp with the Falcon: 90 s standing, then 24 launches per row.

| Wind | Nose while standing | Run | Launches that work with no input at all |
| --- | --- | --- | --- |
| None | steady at 3 deg up | 0.97 s | 24 of 24 |
| Weak | steady | 0.73 s | 23 of 24 |
| Medium | swings from 7 to 18 deg down, up to 12 deg/s | 0.49 s | 18 of 24 |
| High | 18 to 19 deg down | 0.45 s | 19 of 24 |
| Very strong | 19 deg down | 0.26 s | 17 of 24 |

- **Bar pressure is not needed.** All the launches that failed were a lifted wing, none a popped nose.
- **Standing is only for show.** The nose follows every gust by itself, and the wing's tip is drawn on top. The player controls neither.
- **Pressure held before Space is thrown away.** The start of the run sets nose, bank and bar to zero and takes the phone's tilt as the new neutral. Take-off does so again.
- **The run is very short,** under half a second in Medium and up. How you stand when you press Space will decide most of the launch.

## Standing: two things to hold

**Roll**

| Wind | What the wing does | What you do |
| --- | --- | --- |
| None | Sinks slowly to one side, faster the further it is over. Changes sides every 2 to 4 s | Small corrections, then go while it is level |
| Weak, Medium | The air steadies it. A gust now and then lifts one side | Mostly level by itself; lean against the gust |
| High, Very strong | Very steady between gusts, hard lifts in them | Lean and hold until the gust has passed, then go |
| Crosswind | The side toward the wind keeps lifting, as now | A steady lean, held into the run |

- Only the wing sways, about the control bar: the pilot stands upright and holds the bar where it is (the owner, 2026-12-27).
- Left alone in calm air it leans up to about 6 deg, to one side and then the other. It never falls over, and standing never costs an attempt.
- Gusts come from the wind the game already has, so streamers, windsock and trees show the same wind. Each gust gets a side.

**Angle of attack**

- With no pressure the nose floats up, further in more wind.
- Holding the bar in brings it into a green band: about a quarter of full pressure in calm air, about half in strong wind.
- Too much pressure holds the nose low, which is safe. The bar alone still can't nose you in (an earlier decision of the owner).

## The run

1. Space starts the run with the nose, bank and pressure you have at that moment.
2. Keep the pressure for about the first second, then ease off. On the ramp that second goes on past lift-off, because the run is so short.
3. Let go too early and the nose rises. In calm and weak wind that is a slow launch that sinks 4 to 5 m deeper. From Medium up it could stall, and in High it mostly ended in the trees; since Build 813 the nose drops for speed by itself, so it costs height and is no stall (docs/PHYSICS.md, "A launch with the bar let go").
4. Start with a wing low and you have to correct it on the run. Far over in wind, the wing lifts and the launch is blown.

## The movement before launching

- The nose no longer follows gusts. It moves only with your bar and, a little, with the wind you are holding against.
- The drawn-on tip is removed. The bank you see is the real one that you control.
- Limits: 10 deg of bank, 6 deg/s.
- The camera stays level, so the wing moves in the view and the world does not.
- The other pilots stop nodding too: they use the same standing angle.

## Help

| | Training hills | Everywhere else |
| --- | --- | --- |
| Wing levels itself | about 60% (built so far: 25% less sway) | none |
| Gusts | gentle (built: 25% less) | full |
| Green band | wide | normal |
| Picture: a small wing line with the band for nose and roll | always | on; can be switched off |
| Words | one at a time: PULL IN A LITTLE, LEFT WING HIGH · LEAN LEFT, HOLD IT, GO | only when something is wrong |
| Space when not ready | says what to fix and doesn't start | starts anyway |

The help on the hills fades over the lessons: full in lesson 1, no cues in lesson 5. The picture turns green after half a second inside the band.

## Controls

| | Hold the bar | Start the run |
| --- | --- | --- |
| Keyboard | S or down, A and D or left and right. A held key settles in the band instead of running to full | Space |
| Controller | Stick | A |
| Phone, tilt | Tilt. Level is taken once the phone is held still after you step onto the launch, no longer at the start of the run. The wing stands level until then: at the training hills (DEV Build 667) and on the mountains (DEV Build 779) | Tap |
| Phone, touch | First finger is the bar, as in flight | Tap with a second finger |

- On touch, one finger looks around today while standing. That moves to a second finger that slides.
- After take-off, held pressure must not turn into a steep dive. Its effect on the dive is eased in over about 1.5 s.

## What must keep working

- Wind from behind on Full day mornings: an untidy run still counts against you.
- Three attempts a day in competitions, and the step off a cliff edge.
- Two-hand bar, inverted pitch, 5x and 10x speed.
- The flight after the first seconds: same speeds, dive and glide.

## Order of the builds

Steps 1 and 2 are built, in production since Build 567r. The launch before them, and the switch between the two, are gone since Build 646.

1. **Calm the picture, keep the bar.** Remove the nodding and the drawn-on tip. Carry nose, bank and pressure from standing into the run and through take-off, on every control.
2. **Balance.** Roll and nose while standing, by wind level, and the pressure on the run.
3. **Help.** The picture, the words, the setting, the page in HOW TO FLY.
4. **Training hills.** Full help, Space that waits, tuned on the hills' own longer run (build 4 in [TRAINING-HILLS.md](TRAINING-HILLS.md)).

Each one is flown and judged by the owner before the next.

## Where in the code

| File | Change |
| --- | --- |
| `src/sim/launch.js` | The standing balance; `startLaunch` stops zeroing; `launchControl` pressure; words |
| `src/sim/flight.js` | `holdStance` uses the real nose and bank; standing angle from the day's wind, not the gust; `centreBar`, `takeOff`, `launchPitch` |
| `src/input/devices.js` | Touch while standing, second-finger tap, tilt level, held keys |
| `src/app/main-loop.js` | Remove the drawn-on tip; camera level against the real bank |
| `src/modes/rivals.js` | Standing angle of the other pilots |
| `src/ui/` | The picture, the setting, HOW TO FLY |

## How it is checked

New test `tests/launch.cjs`, on every wind level and glider:

- No input fails, or launches poorly, much more often than today. Good input works at least 95% of the time.
- Pressure started before Space beats pressure started after it.
- Calm: the high wing changes sides. Holding level takes more corrections in calm air than in Medium between gusts.
- Standing never moves faster than the limits above.
- On the hills with full help, a beginner's slow, rough input still works.

The test pilots in the smoke, tail-launch, hills, full-day, daily, phone-menu and tree-air tests start with no pressure, so they have to learn to stand first.

## Choices made here, easy to change

- A poor launch in calm air costs height and is not a crash.
- Outside the hills, Space always starts the run, ready or not.
- All numbers are first values, to be settled by flying.
