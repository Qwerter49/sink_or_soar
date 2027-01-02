# The pilot's body

How the pilot stands, runs, hangs, lies and lands, where that comes from, and what to change. The pose is worked out once, from the side, in `src/render/pilot-pose.js`. `src/render/glider-model.js` puts it on the drawn pilot for you and for the other pilots, `src/render/ultra/craft-pilot.js` on the detailed one of Max, and the helmet cam looks out of its eyes. It is drawing only: the flying, the scores and the length of the launch run are the same with or without it.

## What you see

| Moment | The pilot |
| --- | --- |
| Waiting | Stands on straight legs, nearly upright, the uprights against the shoulders. The hands hold them at the chest, the elbows down and back. The glider rests on the shoulders, so the head is close under the wing and the hang strap is slack. |
| The run | Leans in hard at once, up to 46 degrees, the chest through the uprights, the hands low on them and the elbows straight back, and drives with long strides. The feet land just ahead of the hips and push far behind them. As the air builds up, the wing lifts off the shoulders and the strap pulls straight. |
| Push off | The strap takes the weight on the last stride. For about a second it pulls at a slant: the wing goes ahead, the body trails behind it, still leaning 45 degrees, the arms reach ahead to the uprights, one leg is stretched out behind and the other knee is bent. Then the pilot swings down under the wing. |
| Hanging | Dangles from the strap, about 30 cm lower in the control frame than standing, and swings until it dies down. The hands stay on the uprights. |
| Ankles | After 2 s upright in the air the ankles cross. They come apart again when the soles are 10 ft over the ground. |
| Low and fast | With the soles less than about 5 ft over the ground and still too fast to run, the knees come up, so that the feet stay clear. |
| Going prone | The knees come up and the feet go into the harness first, one after the other, the hands still on the uprights, while the body starts to lie down. Then one hand goes to the base tube, then the other, as the body lies down. 1.8 s in all. |
| Flying | Lies level in the harness under the strap, the head over the bar. Pulling in brings the body forward past the bar, pushing out leaves it behind until the arms are nearly straight. Shifting weight moves the hips farther than the shoulders. The body swings a little behind every move, as a weight on a strap does. |
| Coming upright | The knees come up and the legs swing out one after the other, the empty harness bends down behind them, and the torso already begins to rise, the hands still on the base tube. Then one hand goes up to its upright, then the other, as the torso comes up. 2.3 s in all. |
| Final | Upright, but leaning forward (27 degrees): head and shoulders ahead of the hips, the feet trailing. |
| Over the grass | While the glider is still too fast to run, the knees bend and the feet trail just above the grass. |
| The flare | The hands go up a hand's breadth or so on the uprights and hold on there. The nose goes up over them, and the body comes ahead and stretches up under the hands with nearly straight arms. |
| The monkey bar | Comes upright (1.3 s), then one foot after the other goes onto the base tube, where the hands were. The seat hangs back, the body leans back 22 degrees, the hands hold the uprights at shoulder height. All of it is fixed to the control frame (`MONKEY`), from a photo the owner sent. |
| Down | A foot stays where it came down and then steps past the other, for as long as there is speed (a step or two after a perfect flare), then the pilot stands. The wing comes down round the pilot, who stays in place; the hands move down once. |

A person of 1.80 m, on every graphics level (table `BODY`). Before Build 496 only Max had a pilot of that size; the others drew one about 2.4 m long.

A launch that goes wrong adds to this (`I.trouble`, from `render/launch-fall.js`; the numbers are `TROUBLE` in `pilot-pose.js`): a stumble pitches the torso 30 degrees
further forward and drops the shoulders 0.3 m over a knee, legs that have lost the ground go on running in the air, and the body swings out to one
side of the control frame. docs/LAUNCH-OUTCOMES.md, "Build B as built".

## The helmet cam

The camera is at the drawn pilot's own eyes (`ownEye` in glider-model.js), in every pose, so it does what the head does. There is one pilot: what you see of yourself is what the chase cam sees from outside.

**Upright** it goes down and forward in the run and hangs lower after it. Under the hang point it is 0.5 m waiting, 0.6 to 0.8 m on the run, and 0.8 to 0.9 m hanging and on final. (Builds 496 to 498 had it 0.35 to 0.5 m lower.) From there the hands and the uprights are beside you, outside the view straight ahead. Look down for your chest, the bar and your feet.

**Prone** the eyes are about 0.4 m over the bar. All gliders are within 2 cm of this:

| Bar | The eyes | Elbows bent by |
| --- | --- | --- |
| Pushed right out | 0.30 m behind the bar | 23 degrees |
| Trim | 0.18 m behind it | 60 degrees |
| Pulled right in | 0.35 m past it | the arms reach back |

So at trim, looking straight ahead, the bar and the hands are under your chin and not in the picture. The instrument is: its pod reaches ahead of the bar (VARIO.md). Look down for the bar, your hands and forearms and the ground. Your back is behind your eyes and never in view.

Turning the head moves the eyes a little, because they sit in front of the neck: `EYE`, and `HEAD_SHARE` for how much of a look is done by the head (the rest by the eyes). `src/render/own-body.js` hides your own head and draws what is closer to the camera than it could otherwise show.

## The bar and the hands on it

Every glider's base tube has the bend of a real speed bar (`src/render/base-tube.js`). From a corner to the middle, seen from above:

| Part | Shape | From the middle, 0 to 1 |
| --- | --- | --- |
| The end | straight; the VG cleat and the instrument sit here | 1 to 0.64 |
| The grip | runs forward and inward at 36 degrees: here the hands hold it | 0.64 to 0.42 |
| The shoulder | runs on at 16 degrees | 0.42 to 0.28 |
| The middle | straight, 14 cm ahead of the corners | 0.28 to 0 |

- **Falcon:** a round tube, 29 mm thick, wrapped where the hands are. Its bends are softer, as a bent tube's are.
- **Sport 3 and Litespeed RX:** a moulded wing section of carbon, about 24 mm high, round in front and thin at the back. It is 73 mm wide at the ends, 68 mm in the middle and 34 mm at the grip. At the inner end of the grip a lip sticks out at the back: the thumb rest.

Seen from the front all of them are level. The hands lie square to the angled part (`handWay` in glider-model.js), close to its inner end (`HAND`).

How a hand holds the bar (`src/render/hands.js`): the bar lies across the palm, the fingers go over the front and round underneath, the thumb goes round behind. The thumb does not lie on the thumb rest: the pocket between the thumb and the index finger sits round it and slides about it. Your own hands have fingers on every graphics level; the other pilots' hands are a fist below Ultra.

Your hands work the bar as you fly. Each has a grip from -1 to 1, by how hard the input is:

| Input | What the hands do |
| --- | --- |
| Push out | The palms roll 21 degrees round behind the bar and push it with their upper part; the fingers let go a little |
| Pull in | The hands roll 17 degrees forward over the bar and cup it, fingers and thumbs closed |
| Roll | The hand on that side cups, the other one pushes, 85% as far |

- A grip follows the input like a weight on a soft spring that doesn't swing past (`step`): most of the way in about a quarter of a second, without a jerk. The hands lead, the body follows.
- When the forearm comes from so far ahead or behind that the wrist would bend more than 34 degrees back or 20 forward, the hand rolls on round the bar with it (`WRIST`). So with the bar pulled in all the way it hangs in the fingers.
- What to change: `FEEL` (how much, how quickly), `GRIP` (the three grips). Checked by `npm run own-body`, and in pictures by `tests/playtest/bar.cjs` (`grip-...`).

The line is `BEND`, the outline of the flat bars `WING`. High, Low and phones draw the bar 6 mm thicker all round (`FAR`), so that it still shows from the chase cam. Pictures: `tests/playtest/bar.cjs`.

## What is worked out, and what is a number

Worked out from the joints, so that nothing slides or stretches:

- **Legs:** a foot that is down stays where it came down, on the drawn ground or the ramp's deck. Hip and knee follow from it.
- **Strap:** never longer than it is (1.28 m upright; 1.46 m prone, with the harness' own lines that run on from it). It holds the harness at the back, just above the hips. It holds the pilot up, and bows out when it is slack. Prone, the body swings on it (`hang`).
- **Hands and arms:** the hands hold the control frame. The upper arm and the forearm keep their length and the elbow bends to fit. Between a shoulder and a hand the elbow can still swing round in a circle; `ELBOW` in glider-model.js says where on it a person's elbow goes: down and back with the hand at the chest, to the side with the hand over the head, and never more than 48 degrees behind the back. The shoulder gives up to 5 cm. The hands slide along the uprights as the shoulders go down and up. When the bar goes farther away than the arms reach, it pulls the body along.
- **Head:** one joint at the neck takes half of the head's nod, so the head stays on its neck whichever way the body lies (`headPlace`).
- **The glider's height:** the flying has the hang point 2.7 m over the ground, on the ramp and after a landing, higher than a person's shoulders carry it. So while the pilot stands the glider is drawn 0.45 m lower (`STAND.rest`), on the shoulders. On the run it comes up to its own height as the wing lifts, until the strap is tight. After a flare it comes down to the hands of the standing pilot, about 1 m with the nose straight up (`HANDS.down` at most). In the air the arms pull the pilot up instead (`FINAL.flare.lower`).

Set as numbers, in the tables at the top of pilot-pose.js:

- `CROSS` and `TUCK`: when the ankles cross and come apart, and how far the knees come up low over the ground.
- `STAND`, `RUN`, `HANG`, `FINAL`: the lean of the torso, the height of the hips, the length of a stride, how the legs hang, the flare, skimming the grass.
- `PARTS` and `KICK`: the key poses of coming upright and going prone, a row of keys for each part of the body. Add a key to a row to shape a movement; a smooth line goes through all of them. How long it takes: `UPRIGHT_S` and `PRONE_S` in glider-model.js.
- `MONKEY`: up on the monkey bar. The shoulders and the hips go on springs to where the bar and the turn want them (`rideBar`), no farther than the arms and legs reach; the hands and feet hold on, and `legsOnBar` in glider-model.js bends the knees to fit. `free`: when the foot that carries nothing swings out.
- `STEPS`: the steps after a landing. `touchdownEase` in glider-model.js: how the glider runs on and turns level after the touchdown, instead of in one frame (`STOP_S`).
- `ELBOW_TURN` in glider-model.js: how quickly an elbow may swing over to its other side.
- `STAND.rest` and `STRAP.long`: how high the pilot is in the control frame, standing and hanging.
- `HANDS`: how far under the shoulders the hands hold the uprights (`RUN.hands` on the run), and where they go in the flare. `HANG.trail`: the second after the push off.
- In glider-model.js: `ELBOW`, which way the elbows point and how far they go, and `EYE`, the eyes in the head.
- `PRONE`: how far ahead of the shoulders the hands are at trim, pushed out and pulled in, how the body lies, and how far a weight shift moves it. `STRAP.prone`: how low the pilot hangs lying down.
- In glider-model.js: `FOLLOW`, how fast the body follows the bar, and `NECK`, the length of the neck.

## Where it comes from

What the owner, a pilot, asked for is in [DESIGN-NOTES.md](DESIGN-NOTES.md). It was checked against:

- **Wills Wing, Sport 2 owner's manual** (landing): before the flare the body is generally upright but leans a little forward, head and shoulders ahead of the hips, legs a little behind. It names getting too upright as a common mistake. The hands go up one at a time and hold at about shoulder height and width. At touchdown one leg goes ahead, and the pilot runs as the glider settles on the shoulders.
- **USHPA, "Safe hang gliding launches redux"**: the straps come tight as the glider starts to lift, and the hands stay on the uprights until the ground is gone, then go to the bar one at a time.
- **Lookout Mountain Flight Park, mountain launch guide**: the glider rests on the shoulders and slack straps are fine; speed up smoothly, run all the way off, don't jump.
- **Sonoma Wings, on slope launches**: the weight goes forward into the harness, not down; long strides, feet low.
- **Wills Wing, hang height**: 55 inches (1.40 m) from the hang point to the base tube, the body 2 to 3 inches clear of the bar, lying level to slightly head down. In the game it is a little closer, about an inch, pulled right in.
- **A photo of a real carbon speed bar from above**, sent by the owner: the bend, the widths and the thumb rest were measured in it. The drawn outline is within 5 mm of it. The photo shows no height, so the bar is drawn level.
- **Photos of pilots in flight from the side**: at trim the head is right over the bar and the elbows are bent.
- **Photos of launches from the side**, from the owner. On the run: the shoulders 10 cm ahead of the uprights, the hands 20 cm under the shoulders, the elbows 28 cm behind them and a little lower. Just off the ramp: the strap slants back by 18 degrees, the shoulders are 33 cm behind the uprights with the hands level with them, the torso leans about 45 degrees, one leg is stretched out behind, the other knee bent. How high in the control frame, measured from its top: on the run the shoulders 0.86 m and the eyes 0.64 m, hanging 1.10 m and 0.95 m. Since Build 499 the game has 0.85 to 1.0 m and 0.6 to 0.8 m on the run, and 1.05 m and 0.85 m hanging.

## Checking it

- `npm run pilot-pose` (tests/pilot-pose.cjs) flies a launch and a landing on each glider: straight legs, the hard lean, feet that don't slide, a tight strap, a gradual change, arms of the right length, elbows where a person's go, the shoulders as high in the control frame as in the photos, the eye in the head, and no jumps.
- `npm run own-body` (tests/own-body.cjs) flies 15 moves in the helmet cam on each glider: the eye in the head, arm bones that keep their length, hands on the angled part of the bar, no trunk in view when looking down, the body clear of the bar.
- `tests/playtest/arms.cjs` takes pictures of the prone helmet cam, and with `side` the same moments from outside with the eye marked in red.
- `tests/playtest/pilot.cjs` makes sheets of pictures of all of it from the side, the front, the chase cam and the helmet cam, on any glider, wind and graphics level.
- `tests/playtest/feet.cjs` measures the soles against the drawn ground.
