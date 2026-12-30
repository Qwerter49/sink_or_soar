# The training hills: plan

A plan (SOS-203 to SOS-216). Built so far: the ground, the single surface wing, the Alpha, the hills' own launch and landing, the barrels, and the crash rules with the quick retry (steps 1 to 6 below), checked on phones (step 8). The real Lookout Mountain Flight Park training hills, as a small site of its own for lessons and later also a part of the Lookout map.

![Map of the hills with the launches, the barrels and the windsock](training-hills/map.png)
![From above the small hill to the big hill](training-hills/view.png)

## What the owner decided (2026-12-27)

- Real ground from lidar, only the area of the satellite picture. The small hill stays where the lidar has it.
- Launch from almost the top: the run starts a little above where the top begins to slope more.
- In calm air the run is 30% longer than on the Lookout ramp from the big hill, 60% longer from the small hill.
- Upright all the way. No going prone. An apron harness, not a pod.
- A new first glider, the Wills Wing Alpha: bigger, slower and less responsive than the Falcon. No wingovers at all, and it can barely be stalled.
- Hardly any dive off the launch, slow flight, a much steeper glide than the main game, big wheels.
- A missed flare just rolls in on the wheels. Far fewer injuries than in the main game.
- The Falcon and the Alpha are single surface gliders: a top sail only, no undersail, with the crossbar in plain view from below. Both are drawn that way.
- The small hill is for launching and flaring. No turning there.
- The big hill also teaches turns, with five barrels: straight ahead (a windsock behind it), and 45 and 90 degrees to the left and right (first 40, changed by the owner in the lesson plan), counted from the turn point over the foot of the hill.
- No barrel can be reached: the best possible glide lands 10 ft short of it. The far ones may stand at the edge of the trees.
- The Alpha is the 235.
- The Falcon, flown here, also lands just before the barrels, never past them. Its performance may be made worse for this, most of all upright, and at every site, not only here.
- A dirt road from the set-up area, right of the big hill, behind the barrels to the small hill. Tall grass where nobody lands; launches, landing areas and set-up area well mown.

**After flying Build 544 (all for step 4):**

- **Sink rate, upright, hands off, at the hills:** the Alpha about 400 ft/min, the Falcon about 350. They are old training gliders.
- **Pulling in** gets slightly easier on both.
- **Less lag** on both: the glider starts to answer the bar sooner. How twitchy they are is perfect and stays: the same roll and pitch rates.
- **Landing on the wheels has to be possible.** Today every landing is run out on the feet, which is too easy. When the control bar touches the ground at the hills, the wheels roll and the glider keeps going.
- **A flare that is too weak and too late** ends in a belly flop onto the wheels.

## The ground

USGS 1 m ground model from the Georgia lidar flights of 2018-19 (public domain). Measured twice, by separate scripts.

| | Small hill | Big hill |
| --- | --- | --- |
| Top above the field | 48 ft | 76 ft at the loop road, 88 ft at the top of the grass |
| Launch slope | 12 to 17 degrees | 17 to 23 degrees |
| The Lookout ramp, for comparison | 20 degrees | 20 degrees |
| Faces | southeast (146) | just west of north (345) |
| Start of the run above the field | about 46 ft | about 71 ft |
| Run in calm air (ramp today: 17.2 ft, measured) | about 27 ft | about 22 ft |
| Flight, estimated | 7 to 10 s | 11 to 16 s |

Field edges and roads are traced from the satellite picture and lined up with the lidar by the creek. The lidar's own tree heights agree with them on 96% of the area.

- **Mown:** both launches and their slopes, the landing areas and the set-up area. **Everywhere else in the field the grass is tall.**
- **The dirt road** starts at the set-up area, in the clearing to the right of the big hill, runs behind the barrels, round the small hill's landing area and up the small hill. A branch climbs the big hill.

## The barrels

**The rule:** each barrel stands 10 ft past where the best possible glide touches down, in calm air. That holds for the Alpha and for the Falcon. You fly toward it and land in front of it. When the Alpha's glide changes, the barrels move with it, and a test checks the 10 ft.

The angles are counted from one turn point, over the foot of the hill about 260 ft from launch (the dark dot on the map).

**As built (step 5),** measured with the glides of the game, feet. Each glider has its own five places, because the Falcon flies about 20 ft farther than the Alpha at its best (70 ft before DEV Build 558): change the glider and the barrels stand in the places for that one.

| Barrel | Alpha: from the turn point | from launch | Falcon: from the turn point | from launch |
| --- | --- | --- | --- | --- |
| Middle, windsock behind | 152 | 412 | 173 | 433 |
| 45 degrees left | 193 | 419 | 208 | 433 |
| 45 degrees right | 165 | 394 | 186 | 413 |
| 90 degrees left | 282 | 384 | 344 | 431 |
| 90 degrees right | 225 | 344 | 301 | 398 |

- The longest glides turn early, on the slope. A pilot who flies straight to the turn point and then makes the full 90 degrees lands well short of the barrel, but facing it. The lessons judge by the barrel itself: whether you fly at it at the end (docs/TUTORIAL-PLAN.md).
- All stand on mown grass. The Falcon's at 90 degrees right is at the edge of the trees. Its glide to the 90 degrees left is cut short by the woods at the corner of the field, so that barrel stands 10 ft past the longest one that clears them.
- Orange drums with a white band, a quarter bigger than real ones so that they show from the hilltop. One that is run into falls over, nothing else.
- Places: `BARRELS` in `src/world/worlds/hills-ground.js`. Test: `npm run barrels`; it flies the longest glides to every barrel and says by how much one is off.

## The Alpha

| | Alpha 235 | Falcon 4 170 (in the game) |
| --- | --- | --- |
| Area | 235 sq ft | 170 sq ft |
| Span | 32.9 ft | 30.6 ft |
| Aspect ratio | 4.6 | 5.5 |
| Weight | 52 lb | 49 lb |
| Speed of least sink | 17 mph | 18 mph |
| Fastest allowed | 45 mph (web page; the manual says 42 to 44) | 48 mph |

- The 235 is the size sold today and the biggest. The 180 is for light pilots; the 210 was replaced by the 235. Sources: willswing.com/alpha and the Alpha manual of June 2020.
- One sail surface, a kingpost with wires on top, round tubes, straight base tube, 13 battens.
- **Not published:** glide, sink rate, trim speed, roll rate. The game's numbers are ours: best glide about 6.5 to 1, less when flown faster or slower, trim about 17 mph, stall about 14 to 15 mph. (The Falcon in the main game: 8.7 to 1 lying down.)
- **Stall:** pushed all the way out it mushes, sinks faster and keeps its wings level. The nose does not drop. The real one also mushes first. A held push-out is not enough as a test: with first values, speed, then a turn and a push-out together still gave a full stall with the nose 50 degrees down. Bank held to 35 degrees and the climb to 10 degrees stopped that in the test flights. It also gets a guard that turns any full stall into the mush.
- **Wingovers:** switched off with a flag, and the bank stops at 35 degrees. The real one is placarded at 60, so this is a rule of the game.
- **Turns** have to feel lazier too, not only the roll: about a third slower round than the Falcon to start with.
- **Upright drag:** the game takes the same extra sink for every glider flown upright, which would bring the Alpha to 4.6 to 1, the same as an upright Falcon. The Alpha's sink is set for upright flight.
- Its own values in `src/config/gliders.js`. It shows only at the training hills at first, not in competitions.

**As built (step 3), measured in calm air with the pilot upright:** 17.0 mph and 6.3 to 1 hands off, 6.5 to 1 at best (about 20 mph). All the way out: 13 mph, 450 ft/min down, wings level, nose 11 degrees down. At 25 degrees of bank it goes round at two thirds of the Falcon's rate. `tame: true` holds its limits; test: `npm run alpha`.

- **Wing:** the Falcon's pattern at the Alpha's span and area, which gives the right aspect ratio (4.6). Its real nose angle is not published, so it has no outline of its own.
- **Wheels and apron:** `src/render/lesson-gear.js` (all levels: the wheels; Phone to High: the apron), `src/render/ultra/craft-apron.js` (Ultra), `craft-pilot-apron.js` (Max). The site decides who wears the apron and stays upright (`uprightOnly` in `src/world/worlds/hills.js`).
- The maker lists wheels of 5 to 10 inches for it. The 12 inches are our choice.

## Single surface wings: the redesign of the Falcon and the Alpha

A single surface glider has one sheet of cloth. From below you see the frame: the crossbar, the front tubes, the keel and the battens.

**What the game drew before Build 543**

| Graphics | The Falcon's underside today | Wrong |
| --- | --- | --- |
| Phone, Low, High | One bare sheet of cloth, the same for all gliders | No crossbar, front tubes or battens |
| Ultra | A lower skin over 74% of the wing, the same for all gliders | Should not be there; no crossbar |
| Max | A lower skin over 52% of the wing, the crossbar and battens only as shadows in the cloth | Should not be there; no crossbar |

**What it becomes**

- **Sail:** the top cloth only. At the front it wraps round the tube into a narrow pocket and ends there. Seen from below it is the back of the same cloth, with the sun shining through.
- **Crossbar:** two tubes from a joint over the keel out to the front tubes, below the cloth. The side wires meet the front tubes at the same place.
- **Front tubes and keel:** visible from below behind the pocket's edge.
- **Battens:** thin curved ribs in their pockets along the underside. 13 on the Alpha.
- **Shadows:** the frame throws its shadow on the cloth above it; the painted shadows in Max's lower skin go.
- **Shape:** thin, with no thickness between two skins. The Alpha gets its own outline: deeper from front to back and less slender than the Falcon.
- **Phones:** crossbar, front tubes and keel as a few plain tubes, battens as lines in the sail's picture. The frame rate must not drop.

The Sport 3 and the Litespeed RX keep their undersail, which hides their crossbar.

It shows where you look up at the wing: in the helmet cam on the ramp and in the run, from the chase cam looking up, and on the other pilots' gliders, which copy yours. When a glider breaks in a crash, the crossbar has to go with the frame.

**This changes the Falcon in the whole game,** not only at the hills. Only the picture changes; it flies as before. The Arcade keeps its own gliders.

Where: `src/render/airframe.js` has the shapes for every level; `src/render/ultra/craft.js` (Ultra), `craft-sail.js` and `craft-frame.js` (Max) build on it. A glider says in `src/config/gliders.js` that it is single surface (`single: true`). Test: `npm run airframe`. The Alpha uses the same shapes at its own size.

## Pilot and glider

- Apron: a faded cloth panel from chest to thigh (tan, slate blue or olive), black shoulder straps crossed on an open back, a loop round each thigh. Jeans, sneakers, a half-shell helmet.
- Hands on the uprights the whole flight, legs hanging. In a turn the hips swing to the side.
- Two fat black wheels, about 12 inches, just inside the corners of the base tube. Pads on the uprights.

## Missed flares, crashes and injuries

| What happens | At the hills | In the main game |
| --- | --- | --- |
| Good flare | On your feet: best result | the same |
| Too weak and too late a flare | A belly flop: the glider drops onto its wheels, the pilot flat behind the bar, and rolls on from there. No damage, no crash | often a whack |
| No flare, or the bar touches the ground | Rolls in on the wheels, slides to a stop. The ground pushes the pilot down prone: the feet and knees drag back and the body goes down with them, not the change to prone after a launch. No damage, no crash | often a whack or a crash |
| Flare too early | Balloons a little and mushes down on the wheels | can end in a stall drop |
| Landing on the slope | Fine | refused on steep ground |
| Not enough run | You jog to a stop, or the wheels roll down the slope | blown launch |
| A wing touches | Turns round on the grass, a tip and a new try | a crash |
| A barrel (only in wind from behind) | Tips over, nothing else | |
| Trees at flying speed, or a steep dive into the ground | "That's a bent downtube". Straight back up, nothing lost | can be an injury |

- **Injuries:** none at the hills. The instructor has a dry word for the worst ones.
- A roll-in is safe, but it does not pass a flaring lesson. That keeps the reason to learn it.
- All of this counts at the hills only. The main game keeps its rules.
- As built (step 6): `touch` in `src/sim/hill-flight.js` decides what a contact is; the sentences are in `src/ui/hill-result.js`. A tip has caught when the bank is over 25 degrees, or a wing touches first. Trees and more than 7.5 m/s down into the ground are the bent downtube. A lifted wing on the run puts you back at the start. Test: the part `rules` of `npm run alpha`.

## The lessons

**Small hill: launch and flare, always straight ahead**
1. Hold it level: wings and nose, standing
2. The run: smooth, faster and faster, until it lifts
3. First flight: straight, hands light, roll in on the wheels
4. The flare: land on your feet
5. Three good ones in a row, without cues

**Big hill: the same from higher, then turns**
1. Straight at the middle barrel, flare in front of it
2. Read the windsock
3. The 45 degree barrels, left, then right: a gentle turn, level out, land facing it
4. The 90 degree barrels, left, then right
5. Check flight: the instructor names the barrel after you take off

Wind: calm or weak for the lessons. Medium can be picked as well and is the most the hills offer (the owner, 2026-12-27): it takes a hard pull-in to cut through and a run of 12 to 14 m down the slope; `WIND` in `src/sim/hill-flight.js`, `NOSE.hills` in `src/sim/launch-stance.js`. The school keeps first-day students on the ground above 5 to 6 mph.

## What has to change in the game

Today's launch is made for the ramp: it runs up to 38 mph, forces a speed and a dive after take-off, holds the glider up near the ground for 8 seconds, and brings its landing help only after 8 seconds. On a 7 second flight nothing of that works. So the hills get their own settings:

- A run at a person's speed, and lift-off by airspeed instead of distance. The run lengths above are what it is tuned to in calm air; wind shortens it.
- No forced dive or forced take-off speed, no 8 second cushion, landing help from the first second. The nose is held higher on the run than on the ramp.
- The run lengths are distances. The Alpha lifts off slower than a glider on the ramp, so a run also takes longer: about 1.7 s on the big hill and 2.1 s on the small one, against 1 s on the ramp. To be judged by feel.
- A real roll-in on wheels. The game has none today, and it counts some gentle ground contacts as injuries.
- Two starts in one place, and a windsock that agrees with the wind you feel.
- World files load per site, so the hills do not load Lookout's 2.5 MB.

## The Falcon, upright

Today, off the big hill in calm air, an upright Falcon lands 560 ft out with the bar at trim and about 705 ft with it a little in; the middle barrel stands at 465 ft. Part of that is the main game's launch. So, in this order:

1. The hills' own launch (build 4), without the extra speed and the 8 seconds of cushion.
2. Then more drag for the Falcon while the pilot hangs upright, until its best glide lands 10 ft short of the barrels. This is the Falcon's own number (today all gliders share `UPRIGHT_SINK` in `src/sim/launch.js`), and it counts at every site.

**As built (step 5):** pulled in, a Falcon went up to 550 ft from the big hill, and 394 hands off. At the hills its upright drag now grows with the fifth power of the speed above trim, so its best glide is about 420 ft and hands off stays as it was. At the other sites it grows with the square, as before: the fifth power would cost too much height right off the ramp.

At Lookout and Henson's Gap the extra drag shows in two places: just off the ramp until you go prone, and on final approach, which gets steeper. Prone flight, the other gliders and the other pilots stay as they are. The Falcon's recorded test flights change where it is upright, and only there.

## The sink rates of step 4, and what follows from them

| Upright, hands off | Speed | Sink now | Sink wanted | Glide then |
| --- | --- | --- | --- | --- |
| Alpha | 17 mph | 236 ft/min | about 400 | 3.7 to 1 (now 6.3) |
| Falcon | 20 mph | 383 ft/min | about 350 | 5.0 to 1 (now 4.6) |

- **The barrels move closer.** Their places above are for a best glide of 6.5 to 1. They are worked out again in step 5 from the new glides, still 10 ft past the best possible landing.
- **The Falcon then glides farther than the Alpha,** so it decides where the barrels stand. Pulled in it does better than at trim (about 7 to 1 today), so that part of its glide has to come down too, or the barrels are far out of the Alpha's reach.
- **Lag:** measure first, from moving the bar to the first change of bank and of speed, on both gliders. Shorten that delay only; a test holds the highest roll and pitch rates to what they are in Build 544.
- **On the wheels:** the bar touching the ground at the hills is no crash and no end of the flight. The wheels turn, the glider slows by rolling, and the ground drags the pilot prone. The feet only carry the landing after a real flare; without one they no longer save it.

**As built (`src/sim/hill-flight.js`), calm, bar neutral:**

| | Run | In the air | Wheels touch | Stops |
| --- | --- | --- | --- | --- |
| Alpha, small hill | 28 ft | 9.0 s | 249 ft | 253 ft |
| Alpha, big hill | 23 ft | 12.4 s | 325 ft | 329 ft |
| Falcon, small hill | 28 ft | 9.7 s | 307 ft | 311 ft |
| Falcon, big hill | 23 ft | 12.8 s | 394 ft | 398 ft |

These are the numbers of DEV Build 546, after the owner flew Build 545: a roll of 3 to 5 ft that ends quickly, the Alpha a little higher off the slopes and farther (345 ft/min at trim, 4.7 to 1 at best), more turn (`turn` 2.3), and a flare that takes a full push between 2 and 6 ft over flat ground. The barrels of step 5 go by these. DEV Build 558 let the Alpha glide better (300 ft/min at trim, 5.4 to 1 at best), so that at Lookout it gets to the landing field about 430 ft up, and moved its barrels.

- The owner's word on the sink rates (2026-12-27): the Alpha clearly worse than the Falcon; the Falcon may be worse at every site; no hard numbers. `uprightSink` of a glider is its extra sink at trim and grows with the square of the speed.
- Another session reworks the launch (docs/LAUNCH-PLAN.md): balance and bar pressure before and during the run. The hills' run hands both to `launchControl` and `standAtt`.
- Lag, from Build 544 to now: 2 mph more on a light pull takes 1.6 s, not 2.9; the first 5 degrees of bank with half the roll take 0.28 s, not 0.35. The fastest roll is the same.
- The Falcon has the same wheels at the hills, and only there.

## Order of the builds

Each is one DEV build that the owner can fly, behind a switch that is off on main, except the Falcon's new look (2), which belongs to the whole game.

1. **The ground** (built, DEV Build 542): lidar packed small, both hills, grass, trees, creek, a far backdrop. Stand on each hill and look round. Lookout loads as before
2. **Single surface wings** (built, DEV Build 543): the Falcon redrawn on every graphics level, crossbar and all. Flown at Lookout, before and after pictures from below
3. **The Alpha** (built, DEV Build 544) on the same kind of wing, its wheels and the apron harness, upright
4. **Launch, flight, flare and roll-in** (built, DEV Build 545) on the small hill, with the sink rates, the lighter pull-in, less lag and the belly flop above. The most important one to fly and judge
5. **The big hill** (built, DEV Build 549) with barrels and windsock, turns, and the Falcon's upright drag set to match
6. **Quick retry,** crash rules, wind (built, DEV Build 550; the wind in 548)
7. **Lessons** and the instructor's cues: see TUTORIAL-PLAN.md, which replaces "The lessons" above
8. **Look, phones, the way in** from the menu. Checked after DEV Build 550 with the phone graphics on a computer, upright and sideways: menu, launch, flight and result fit. A picture takes about half as long to draw as at Lookout (493,000 triangles in 135 draws in the air, against 1,134,000 in 286). Not yet tried on a real phone. The hills are under CUSTOM FLIGHT; the lessons get their own way in (TUTORIAL-PLAN.md)
9. The same hills in the Lookout map (built, DEV Build 619): where they really lie, 5 miles southwest of launch. `src/world/worlds/lookout-hills.js` turns them into Lookout's frame and lays their ground, woods, road and windsock over Lookout's; the barrels stay at the hills' own site

After every build the recorded test flights at Lookout and Henson's have to come out exactly as before, except for the upright Falcon (above).

## Open

- The Alpha's exact numbers: worked out in build 3, changed in step 4 after flying, and settled by flying again.

## How the ground is built

- `src/world/worlds/hills-ground.js`: heights, woods, mown and tall grass, the road, the two launches. It knows nothing of the map around it, so that the same hills can go into the Lookout map later.
- `src/world/worlds/hills.js`: the site on its own, with its light, colours and starts. HILL in the menu picks the launch. Every flight is between 8 and 10 AM (`morning`): the light of that hour from `src/render/day-light.js`, without the clock, wind or fog of a Full day.
- `src/world/worlds/open-data/hills-detail.js`: the map data, 85 KB, made by `tools/make-hills-data.mjs`.
- Each site loads its own files (`src/world/world-files.js`): the hills about 120 KB, Lookout and Henson's Gap 2.5 MB together.
- Switch: `SW_FEATURES.trainingHills` in `index.html`, on in production too since Build 567r. Test: `npm run hills`.

## Sunrise and wisps (DEV Build 620)

- Every flight starts at a sunrise. All of it is `sunrise` in src/world/worlds/hills.js: the sky's three colours, the light's colours, and where the sun is seen on each hill. The lesson's clock hour does not change the light here.
- The sun you see is placed for the view, ahead of the pilot and a little right (compass 174 on the small hill, 9 on the big one), not where the map would have it. The light on the land comes from the true sun, lifted 20 degrees (`lift`), so the field is not in the trees' shade.
- Ultra and Max have a sky of their own; the sunrise colours are laid over it (DAWN in src/render/ultra/core.js).
- Wisps: 90 thin camera-facing streaks just over the grass and along the woods, from a fixed seed (`wisps()` in hills.js). They thin away within 70 m of the camera and drift a little. Not flown on a real phone yet.
