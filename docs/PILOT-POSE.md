# The pilot's body on launch and landing

How the pilot stands, runs, hangs, lies and lands, where that comes from, and what to change. The pose is worked out once, from the side, in `src/render/pilot-pose.js`. `src/render/glider-model.js` puts it on the drawn pilot for you and for the other pilots, `src/render/ultra/craft-pilot.js` on the detailed one of Max, and the helmet cam looks out of its eyes. It is drawing only: the flying, the scores and the length of the launch run are the same with or without it.

## What you see

| Moment | The pilot |
| --- | --- |
| Waiting | Stands on straight legs, nearly upright, the uprights against the shoulders. The hang strap is a little slack, because the glider rests on the shoulders. |
| The run | Leans in hard at once (52 degrees) and drives with long strides. The feet land just ahead of the hips and push far behind them. As the air builds up, the wing lifts off the shoulders and the strap pulls straight. |
| Push off | The strap takes the weight on the last stride. The legs trail and swing back under. |
| Hanging | Dangles from the strap, 15 to 20 cm lower in the control frame than standing, and swings until it dies down. The hands stay on the uprights. |
| Going prone | One hand after the other goes to the base tube and the legs fold back into the harness, over 1.3 s. |
| Coming upright | The other way round and slower, over 1.9 s: the legs kick out, one hand goes up, then the other, and the torso comes up behind them. |
| Final | Upright, but leaning forward (27 degrees): head and shoulders ahead of the hips, the feet trailing. |
| Over the grass | While the glider is still too fast to run, the knees bend and the feet trail just above the grass. |
| The flare | The body stretches up under the wing with the arms pushed out straight, and one foot reaches ahead. |
| Down | A run-out for as long as there is speed, then standing. |

A person of 1.80 m, on every graphics level (table `BODY`). Before Build 496 only Max had a pilot of that size; the others drew one about 2.4 m long.

## The helmet cam

Upright, the camera is at the drawn pilot's own eyes (`ownEye` in glider-model.js), so it does what the head does: it goes down and forward in the run and hangs lower after it. Waiting it is about 1.0 m under the hang point, and 1.2 m hanging and on final; before Build 496 it was 0.5 m under it. From there the hands and the uprights are beside you, outside the view straight ahead. Look down for your chest, the bar, the instrument and your feet. Prone, the view is still the one of `src/render/own-body.js`.

## What is worked out, and what is a number

Worked out from the joints, so that nothing slides or stretches:

- **Legs:** a foot that is down stays where it came down, on the drawn ground or the ramp's deck. Hip and knee follow from it.
- **Strap:** never longer than it is (1.42 m). It holds the pilot up, and bows out when it is slack.
- **Hands and arms:** the hands hold the control frame. The upper arm and the forearm keep their length and the elbow bends to fit. The shoulder gives up to 5 cm.
- **The glider's height:** on the ground with the nose high the arms would be too short, so the glider is drawn up to 0.7 m lower than it flies. On the run it is drawn up to 0.3 m higher as the wing lifts off the shoulders.

Set as numbers, in the tables at the top of pilot-pose.js:

- `STAND`, `RUN`, `HANG`, `FINAL`: the lean of the torso, the height of the hips, the length of a stride, how the legs hang, the flare, skimming the grass.
- `PARTS` and `KICK`: which part moves when, coming upright and going prone. How long it takes: `UPRIGHT_S` and `PRONE_S` in glider-model.js.
- `HANDS`: how far down the uprights the hands hold.
- In glider-model.js: `elbowWay`, which way the elbows point, and `EYE`, the eyes in the head.
- The prone pose: the shoulders behind the bar (`figurePlace` and `prone` in `poseOwnPilot`), and the eye and shoulders of the prone helmet cam (own-body.js).

## Where it comes from

What the owner, a pilot, asked for is in [DESIGN-NOTES.md](DESIGN-NOTES.md). It was checked against:

- **Wills Wing, Sport 2 owner's manual** (landing): before the flare the body is generally upright but leans a little forward, head and shoulders ahead of the hips, legs a little behind. It names getting too upright as a common mistake. The hands go up one at a time and hold at about shoulder height and width. At touchdown one leg goes ahead, and the pilot runs as the glider settles on the shoulders.
- **USHPA, "Safe hang gliding launches redux"**: the straps come tight as the glider starts to lift, and the hands stay on the uprights until the ground is gone, then go to the bar one at a time.
- **Lookout Mountain Flight Park, mountain launch guide**: the glider rests on the shoulders and slack straps are fine; speed up smoothly, run all the way off, don't jump.
- **Sonoma Wings, on slope launches**: the weight goes forward into the harness, not down; long strides, feet low.
- **Wills Wing, hang height**: 55 inches (1.40 m) from the hang point to the base tube.

## Checking it

- `npm run pilot-pose` (tests/pilot-pose.cjs) flies a launch and a landing on each glider: straight legs, the hard lean, feet that don't slide, a tight strap, a gradual change, arms of the right length, the eye in the head, and no jumps.
- `tests/playtest/pilot.cjs` makes sheets of pictures of all of it from the side, the front, the chase cam and the helmet cam, on any glider, wind and graphics level.
- `tests/playtest/feet.cjs` measures the soles against the drawn ground.
