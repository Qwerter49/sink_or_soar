# The pilot's body

How the pilot stands, runs, hangs, lies and lands, where that comes from, and what to change. The pose is worked out once, from the side, in `src/render/pilot-pose.js`. `src/render/glider-model.js` puts it on the drawn pilot for you and for the other pilots, `src/render/ultra/craft-pilot.js` on the detailed one of Max, and the helmet cam looks out of its eyes. It is drawing only: the flying, the scores and the length of the launch run are the same with or without it.

## What you see

| Moment | The pilot |
| --- | --- |
| Waiting | Stands on straight legs, nearly upright, the uprights against the shoulders. The hands hold them at the chest, the elbows down and back. The hang strap is a little slack, because the glider rests on the shoulders. |
| The run | Leans in hard at once, up to 48 degrees, the chest ahead of the uprights, the hands low on them and the elbows straight back, and drives with long strides. The feet land just ahead of the hips and push far behind them. As the air builds up, the wing lifts off the shoulders and the strap pulls straight. |
| Push off | The strap takes the weight on the last stride. For about a second it pulls at a slant: the wing goes ahead, the body trails behind it, still leaning 45 degrees, the arms reach ahead to the uprights, one leg is stretched out behind and the other knee is bent. Then the pilot swings down under the wing. |
| Hanging | Dangles from the strap, 15 to 20 cm lower in the control frame than standing, and swings until it dies down. The hands stay on the uprights. |
| Going prone | One hand after the other goes to the base tube and the legs fold back into the harness, over 1.3 s. |
| Flying | Lies level in the harness under the strap, the head over the bar. Pulling in brings the body forward past the bar, pushing out leaves it behind until the arms are nearly straight. Shifting weight moves the hips farther than the shoulders. The body swings a little behind every move, as a weight on a strap does. |
| Coming upright | The other way round and slower, over 1.9 s: the legs kick out, one hand goes up, then the other, and the torso comes up behind them. |
| Final | Upright, but leaning forward (27 degrees): head and shoulders ahead of the hips, the feet trailing. |
| Over the grass | While the glider is still too fast to run, the knees bend and the feet trail just above the grass. |
| The flare | The body stretches up under the wing with the arms pushed out straight, and one foot reaches ahead. |
| Down | A run-out for as long as there is speed, then standing. |

A person of 1.80 m, on every graphics level (table `BODY`). Before Build 496 only Max had a pilot of that size; the others drew one about 2.4 m long.

## The helmet cam

The camera is at the drawn pilot's own eyes (`ownEye` in glider-model.js), in every pose, so it does what the head does. There is one pilot: what you see of yourself is what the chase cam sees from outside.

**Upright** it goes down and forward in the run and hangs lower after it. Waiting it is about 1.0 m under the hang point, and 1.2 m hanging and on final; before Build 496 it was 0.5 m under it. From there the hands and the uprights are beside you, outside the view straight ahead. Look down for your chest, the bar and your feet.

**Prone** the eyes are about 0.4 m over the bar. All gliders are within 2 cm of this:

| Bar | The eyes | Elbows bent by |
| --- | --- | --- |
| Pushed right out | 0.30 m behind the bar | 23 degrees |
| Trim | 0.18 m behind it | 60 degrees |
| Pulled right in | 0.35 m past it | the arms reach back |

So at trim, looking straight ahead, the bar and the hands are under your chin and not in the picture. The instrument is: it stands on an arm ahead of the bar (VARIO.md). Look down for the bar, your hands and forearms and the ground. Your back is behind your eyes and never in view.

Turning the head moves the eyes a little, because they sit in front of the neck: `EYE`, and `HEAD_SHARE` for how much of a look is done by the head (the rest by the eyes). `src/render/own-body.js` hides your own head and draws what is closer to the camera than it could otherwise show.

## What is worked out, and what is a number

Worked out from the joints, so that nothing slides or stretches:

- **Legs:** a foot that is down stays where it came down, on the drawn ground or the ramp's deck. Hip and knee follow from it.
- **Strap:** never longer than it is (1.42 m; 1.46 m prone, where it holds the harness farther back, over the pilot's weight). It holds the pilot up, and bows out when it is slack. Prone, the body swings on it (`hang`).
- **Hands and arms:** the hands hold the control frame. The upper arm and the forearm keep their length and the elbow bends to fit. Between a shoulder and a hand the elbow can still swing round in a circle; `ELBOW` in glider-model.js says where on it a person's elbow goes: down and back with the hand at the chest, to the side with the hand over the head, and never more than 48 degrees behind the back. The shoulder gives up to 5 cm. The hands slide along the uprights as the shoulders go down and up. When the bar goes farther away than the arms reach, it pulls the body along.
- **Head:** one joint at the neck takes half of the head's nod, so the head stays on its neck whichever way the body lies (`headPlace`).
- **The glider's height:** on the ground with the nose high the arms would be too short, so the glider is drawn up to 0.7 m lower than it flies. On the run it is drawn up to 0.3 m higher as the wing lifts off the shoulders.

Set as numbers, in the tables at the top of pilot-pose.js:

- `STAND`, `RUN`, `HANG`, `FINAL`: the lean of the torso, the height of the hips, the length of a stride, how the legs hang, the flare, skimming the grass.
- `PARTS` and `KICK`: which part moves when, coming upright and going prone. How long it takes: `UPRIGHT_S` and `PRONE_S` in glider-model.js.
- `HANDS`: how far under the shoulders the hands hold the uprights (`RUN.hands` on the run), and where they go in the flare. `HANG.trail`: the second after the push off.
- In glider-model.js: `ELBOW`, which way the elbows point and how far they go, and `EYE`, the eyes in the head.
- `PRONE`: how far ahead of the shoulders the hands are at trim, pushed out and pulled in, how the body lies, and how far a weight shift moves it. `STRAP.prone`: how low the pilot hangs.
- In glider-model.js: `FOLLOW`, how fast the body follows the bar, and `NECK`, the length of the neck.

## Where it comes from

What the owner, a pilot, asked for is in [DESIGN-NOTES.md](DESIGN-NOTES.md). It was checked against:

- **Wills Wing, Sport 2 owner's manual** (landing): before the flare the body is generally upright but leans a little forward, head and shoulders ahead of the hips, legs a little behind. It names getting too upright as a common mistake. The hands go up one at a time and hold at about shoulder height and width. At touchdown one leg goes ahead, and the pilot runs as the glider settles on the shoulders.
- **USHPA, "Safe hang gliding launches redux"**: the straps come tight as the glider starts to lift, and the hands stay on the uprights until the ground is gone, then go to the bar one at a time.
- **Lookout Mountain Flight Park, mountain launch guide**: the glider rests on the shoulders and slack straps are fine; speed up smoothly, run all the way off, don't jump.
- **Sonoma Wings, on slope launches**: the weight goes forward into the harness, not down; long strides, feet low.
- **Wills Wing, hang height**: 55 inches (1.40 m) from the hang point to the base tube, the body 2 to 3 inches clear of the bar, lying level to slightly head down. In the game it is a little closer, about an inch, pulled right in.
- **Photos of pilots in flight from the side**: at trim the head is right over the bar and the elbows are bent.
- **Photos of launches from the side**, from the owner. On the run: the shoulders 10 cm ahead of the uprights, the hands 20 cm under the shoulders, the elbows 28 cm behind them and a little lower. Just off the ramp: the strap slants back by 18 degrees, the shoulders are 33 cm behind the uprights with the hands level with them, the torso leans about 45 degrees, one leg is stretched out behind, the other knee bent. In both the pilot is higher in the control frame than in the game: the eyes 0.6 m under its top on the run and 0.9 m hanging. The game keeps its lower place, which the owner asked for.

## Checking it

- `npm run pilot-pose` (tests/pilot-pose.cjs) flies a launch and a landing on each glider: straight legs, the hard lean, feet that don't slide, a tight strap, a gradual change, arms of the right length, elbows where a person's go, the eye in the head, and no jumps.
- `npm run own-body` (tests/own-body.cjs) flies 15 moves in the helmet cam on each glider: the eye in the head, arm bones that keep their length, hands on the bar, no trunk in view when looking down, the body clear of the bar.
- `tests/playtest/arms.cjs` takes pictures of the prone helmet cam, and with `side` the same moments from outside with the eye marked in red.
- `tests/playtest/pilot.cjs` makes sheets of pictures of all of it from the side, the front, the chase cam and the helmet cam, on any glider, wind and graphics level.
- `tests/playtest/feet.cjs` measures the soles against the drawn ground.
