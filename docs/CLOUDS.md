# Clouds

How the clouds work, what each graphics level draws, what it costs, and which numbers to change. Added with DEV Build 487 (SOS-193); Ultra with Build 488; uneven bases and the wisps under each cloud with Build 489; the pilot's glory with Builds 492 and 493.

## In short

| | PC Max | PC Ultra | PC High | Phones and PC Low |
| --- | --- | --- | --- | --- |
| Cumulus on the thermals | volumetric with billows down to a few metres, built up over several frames (`src/render/ultra/clouds-max.js`) | volumetric at every distance (`src/render/ultra/clouds.js`) | close-up look within about 2 km, the simple look beyond | the simple look, as before |
| Wisps at cloud base | volumetric shreds under and between the clouds | as PC High, with softer edges | many, up to 2.4 km away, and more hanging under each cumulus, up to 2.6 km | a few, up to 1.7 km |
| The underside of a cumulus | as Ultra, darker in the folds, lit a little by the ground | rolls and hangs unevenly, with torn cloud under it | rolls unevenly, close up | flat, as before |
| Low cloud at Lookout | the tiny cumulus are volumetric too | as PC High | tiny cumulus, shreds on the slopes, thin fog in the valley | a few tiny cumulus and shreds |
| Inside a cloud | the volumetric cloud closes in, still an even grey | the volumetric cloud itself closes in | the view goes white with distance | the simple puffs, as before |

**Only cumulus at cloud base mean lift.** The wisps, the low cumulus and the fog are there to be looked at: no lift, no bumps, no shadow on the ground, and the other pilots and the birds do not see them. How to tell them apart in the air: lift is under the big clouds with their base at about 6,000 ft and a shadow (PC), and on a windy day beside them too. On a computer the base looks uneven, but for the lift it is one height. Torn shreds, and anything lower, mean nothing.

## The parts

1. **Where the lift is** (`src/world/worlds/site-air.js`, `valley-thermals.js`). Each working thermal gets a cumulus: 8 to 14 soft billboards, 280 to 580 m wide, that grow, drift and fade with it. All sit at 1,829 m (6,000 ft, `SW.CLOUD` in `src/util/util.js`); in a Full day the base climbs with the hour and the clouds come and go with it (`src/sim/day.js`, docs/FULL-DAY.md). Cloud streets are long lines of the same puffs. What the air does from just under base up is in "The air round a cumulus" below (`src/world/cloud-air.js`).
2. **The distant look** (`mergePuffs` in `src/world/engine-world.js`). The billboards of a cloud are drawn in one go, in one flat white, without light or shade.
3. **Shadows on the ground** (`src/render/cloud-shade.js`), PC only: they cost phones about 13% of a frame.
4. **What is drawn near the camera** (`src/world/cloud-detail.js`). Decides, every frame, which small puffs, wisps, low clouds and fog are there. Nothing is stored: each small cloud belongs to a square of the map and a turn of that square's clock, and both together give its place, size and shape. It takes no random numbers from the thermals, so the lift is laid out as before. (three.js draws an id from `Math.random` for every object it makes, so a play-test with a fixed seed gets other gusts with the clouds than without.)
5. **How it is drawn** (`src/render/cloud-puffs.js`). One mesh with up to 3,600 billboards, sorted from far to near, in one draw. Each has a shape (a round billow or a torn wisp), fibres that tear its edge, and its own sunlight.

Close to the camera (1.7 to 2.4 km) the distant look of a puff fades out as the close-up one fades in, so a cloud never changes at once.

**On Ultra** the volumetric clouds take the place of parts 2, 3 and the close-up cumulus, and no white-out is needed. The small clouds are drawn after them, by `post.js`, into the same bright picture: with Ultra's haze, a softer outline, darker in the shadow of a cumulus, softened where they meet the ground, and hidden behind a volumetric cloud that stands in front (`HIDE_GLSL` in `src/render/ultra/clouds.js`). The volumetric clouds are drawn by walking along each line of sight. A small map of how far it is to the nearest cloud lets the walk cross clear air in long strides, so that clouds up to about 15 km away also show while you fly just under base or between the clouds.

## The air round a cumulus

From 350 m (1,150 ft) under base upward the clouds decide what the air does. Lower down it is the thermals and the ridges, plus some of the weak lift under a cloud down to 700 m (2,300 ft) under base. Still lower they are alone.

**A cloud is building, built or dying**, and only a building one has cloud suck (Jay, 2026-12-30). About one cloud in three or four is building at any time.

| Stage | Share of its life | How it looks | The air |
| --- | --- | --- | --- |
| Building | the first 35 to 40%, some 2 minutes | narrow and tall, growing | cloud suck in the core |
| Built | the middle | full width, normal height | weak lift from edge to edge, no cloud suck |
| Dying | the last 30 to 40% | flat, thin, grayer | the same, a little weaker |

Weak lift is 1.5 to 2.1 m/s of rising air (300 to 410 fpm), against 3 to 4.5 m/s in a strong core: a turning glider climbs slowly in it. At base it is down to about 1.5 m/s, so you come to a stop near base instead of going into the cloud. A cloud street is made of built clouds. On an over-developed day the weak lift dies with the thermals. The numbers are `STAGE` and `WEAK` in `cloud-air.js`, and are Claude's choice.

| Where | What the air does |
| --- | --- |
| **Under a built or dying cloud** | Weak lift across its whole width, from 700 m (2,300 ft) under base, fully from 350 m. The thermal's core fades to the same over the last 350 m. No extra bumps |
| **In the core of a building cloud, near base** | Cloud suck: from 250 m under base the lift of a strong thermal grows, up to a fifth more at base |
| **In a building cloud** | The core goes on up, up to half as strong again and never over 6.5 m/s (1,280 fpm), and dies out at the top, about 350 m (1,150 ft) over base. Very rough. On phones and PC Low the bumps start a little before the view goes white |
| **Upwind side** | Side lift, in wind only: smooth, best about 200 m (650 ft) out from the edge, from under base to well over the top |
| **Downwind side** | Sink of about 0.7 m/s, starting inside the cloud, and more behind the side lift, where the air comes down again. A little rough |
| **The other sides, and every side in calm air** | Sink of about 0.8 m/s, gone within one cloud radius |
| **Clear air over base, away from clouds** | Still |

A thermal without a cloud over it still ends at base. The core stands upwind of the cloud's middle, more so in stronger wind.

**How strong the side lift is** follows from how much the wind grows from the valley to cloud base. Over the clouds it goes on growing at the same rate (`ALOFT` in `src/sim/wind.js`; before, it stopped at 4,000 ft).

| Wind | Growth, per km of height | Side lift at its best | What a glider can do there |
| --- | --- | --- | --- |
| None, Weak | 0 and 2.0 m/s | none | nothing to gain |
| Medium | 3.4 m/s | 1.8 m/s | the Sport 3 climbs slowly, mostly to 45 to 80 m (150 to 270 ft) over base before the cloud fades, the RX to about 200 m (650 ft); the Falcon about holds its height at base |
| High | 4.6 m/s | 2.0 m/s | the Sport 3 climbs at about 140 fpm, to 60 to 170 m (200 to 560 ft) over base; the Falcon less |
| Very strong | 7.3 m/s | 2.8 m/s | the Sport 3 climbs at about 260 fpm, to 210 to 380 m (700 to 1,250 ft) over base, about the cloud's top; the glider has to be flown fast to stay there |

The last column is an autopilot at good clouds that had just grown up. A cloud lasts about 4 to 6 minutes, which is what ends the climb. At other clouds it sank: neighbours spoil each other's lift, and a cloud can be too young or too small.

**How to climb beside a cloud**, in Medium wind or more: take the core up to just under base, leave it on the upwind side, facing the wind, and beat along the cloud as along a ridge. **How to get out of one:** pull in and hold one direction; from the core it takes about 20 seconds.

The other pilots stay out of the clouds: near base they pull in and take less and less of the lift.

**What it is modelled on**

- **Side lift.** Glider pilots call it a thermal wave or cumulus wave. [Kuettner (1970)](https://ts.ostiv.org/index.php/op/article/view/1704) describes the climb outside the cloud, on the upwind side only, and compares it to slope soaring: the cloud carries slow air up from the ground, so the faster wind above has to go over it. [Kuettner (1985)](https://ts.ostiv.org/index.php/op/article/view/2006) has the numbers: wind that grows by 3 to 10 m/s per km, peaks of 2 to 3 m/s, and one wave mapped by nine pilots, about 5 km wide and 2 km deep, best 1 to 2 km upwind of the cloud.
- **The sinking half** behind the cloud: simulations by [Hauf and Clark (1987)](https://ts.journals.publicknowledgeproject.org/index.php/ts/article/download/805/763/3081).
- **The sink round a cloud, and the core upwind of the middle:** [191 flights through clouds over Germany and Austria](https://acp.copernicus.org/articles/19/9769/2019/). The mean out to 20% of the cloud's width was -0.4 m/s upwind, -0.7 downwind and -0.8 across the wind. In the cloud they met draughts of all kinds, up to about 5 m/s.

**Where the game bends this:** the side lift is much closer to the cloud than the 1 to 2 km of that one mapped wave. The game's clouds are smaller, and a hang glider would lose too much height on the way out. How fast cloud suck grows and how rough a cloud is are choices for the game, not measurements. Lift on the sunny side, which pilots report, is left out because no measurements were found.

## The pilot's glory

Look down at a sunlit cloud with the sun behind you: your glider's shadow lies on it, and round the shadow stand rings of coloured light. Pilots call it the pilot's glory. The code is `src/render/glory.js`; the clouds ask it for the shadow and the rings where they are drawn.

**To see it:** DEV > 7500 FT OVER LAUNCH. The tug heads so that your shadow crosses the nearest cloud. Tap to let go, come down to within 1,500 ft of the cloud (about 1,400 ft lower than the start) and look down, away from the sun, in the helmet cam. (The shadow lies as far down as the sun is up, 45 to 78 degrees; the chase cam does not look down far enough when the sun is high.)

**When it shows** (the owner, 2026-12-25, after flying Build 492): only within about 1,500 ft of the cloud, measured along the sunbeam; it fades in from there to 1,100 ft. And only while your glider's shadow lies on the cloud, so that the shadow is always in the middle of the rings. `toCloud()` in `glory.js` looks ten times a second how far down the sunbeam the first cloud begins.

**On the morning fog** of a Full day it shows too, from farther off, because the sun is low and your shadow falls far out (`RANGE` in `src/render/fog-glory.js`; docs/FULL-DAY.md). Phones, Low and High lay the rings over the fog as a see-through disc; Ultra and Max work them into the fog itself.

**What it is like in life, and here too:**

- **Where:** round the point straight opposite the sun, which is where your own shadow lies ([Atmospheric Optics](https://atoptics.co.uk/droplets/glorair.htm)). Everyone sees their own: a passenger at the back sees it round the tail.
- **Its size** depends only on the cloud's drops. The red rings lie 24, 37, 56 and 76 degrees from the middle, divided by the drops' radius in thousandths of a millimetre ([Laven 2005](https://gblanc.fr/IMG/pdf/laven2005.pdf)). Cloud drops are 4 to 25 ([Hong Kong Observatory](https://www.hko.gov.hk/en/education/earth-science/optical-phenomena/00348-the-mysterious-glory.html)), so the first ring is 1 to 6 degrees out. Blue is inside, red outside.
- **Near and far:** the rings are as large to the eye on a cloud 50 m away as on one 2 km away. The shadow is not: it shrinks with distance, and since the sun is half a degree wide its edges blur, by 1 m for every 110 m. From far up the glider's shadow is only a smudge in the middle of the rings; just over the tops it is a clear wing ([near and far, simulated](https://atoptics.co.uk/droplets/gloim23.htm)).
- **Only in sunlight:** no rings on the shaded parts of a cloud, and none while a cloud stands between you and the sun.

**Where the game bends this:**

- **Stronger colours.** A glory is vivid only when the drops are nearly all of one size, within 5 to 10%. Real cumulus has drops of 8 to 9 near the top that differ by 25 to 35% ([measured near Istanbul](https://acp.copernicus.org/articles/15/2009/2015/acp-15-2009-2015.pdf)), so over cumulus one mostly sees a pale glow with a reddish edge. The game takes drops of 10, nearly all alike, and lays the colours on more strongly than life. That is a choice: `COLOUR` and `BRIGHT` at about 0.2 give a true one.
- **A clearer shadow.** In life the rings show from miles away with no shadow to be seen in them. The game keeps the shadow at least 3.2 degrees wide to the eye (real size within about 600 ft of the cloud, up to 2.4 times that at 1,500 ft) and its edges less than half as soft.
- **The chase cam** would in life see the rings round its own shadow, 12 m behind the glider's. The game keeps them round the pilot's.
- **Only your own.** The other pilots cast no shadow on the clouds.

**The colours** are worked out, not painted: `tools/make-glory-table.mjs` computes how round water drops scatter sunlight back (Mie's exact answer) and prints the table `RINGS` in `glory.js`.

**Which graphics levels have it: all of them,** because it costs next to nothing. In software 3D the same view took 731.8 ms with it and 724.0 without on Ultra, 144.2 and 142.7 on High, 91.4 and 92.4 on phone graphics: at most about 1%. While it does not show the shaders skip it. On High the rings lie on the close-up puffs; on phones, Low and in the distance on the flat white look, so there they are a little plainer. The search for the cloud takes the processor 0.1 to 0.2 ms, ten times a second.

**Seen so far:** the owner flew Builds 492 and 493 and says the halo of 493 looks right (2026-12-25). In pictures: phone, Low, High and Ultra graphics at 1,600 ft (nothing), 1,300, 900 and 300 ft (`tests/playtest/glory.cjs`), Max at about 650 and 1,300 ft. No frame rates yet.

## What it is modelled on

- **How often there is fog:** Chattanooga's airport, across the mountain in the next valley, had heavy fog on 33 days a year on average: 5.8 in October, 3 to 4 in each of September, November, December and January, and 1.5 in April ([NOAA annual summary, 1997](https://s3.ca-central-1.amazonaws.com/climate-mirror/ftp.ncdc.noaa.gov/pub/data/lcd/annual/1997/1997CHA.pdf)).
- **Valley fog:** on clear nights cold air drains off the mountains and collects in the valley, and the fog is thickest around sunrise, with the mountain tops standing above it ([National Weather Service](https://www.weather.gov/safety/fog-mountain-valley)). After sunrise it breaks up from below and seems to lift ([University of British Columbia](https://www.eoas.ubc.ca/courses/atsc113/snow/met_concepts/06-met_concepts/06d-valley-cloud-fog/)).
- **Uneven bases:** the waves of the underside (about 400 and 140 m long on PC High) stand still in the air and the cloud drifts through them, so the base keeps changing. This is a look, not a model of the air.
- **Wisps:** the small torn clouds called fractus or scud have no clear base and change quickly; ragged tufts also rise from forests after rain ([Wikipedia](https://en.wikipedia.org/wiki/Fractus_cloud)).
- **Fog on the mountain itself:** in the battle of November 1863 fog lay on the slopes of Lookout Mountain all day, thickest on the bench below the cliffs ([Wikipedia](https://en.wikipedia.org/wiki/Battle_of_Lookout_Mountain)). How morning fog clings to the slope and leaves it, by the hour: [FULL-DAY.md](FULL-DAY.md#how-the-fog-leaves-the-mountain).
- **Cloud base:** pilots flying from Lookout wrote of bases at 8,300 ft ([2015](https://lucasridley.com/2015/05/04/first-repeat-of-record-hang-gliding-flight/)) and over 8,000 ft ([undated, posted in 2015](https://thelistservearchive.com/2015/05/31/getting-high/)) on very good days. The game keeps its 6,000 ft.

**Where the game bends this:** flights are between noon and 2 pm from April to September, when real valley fog has usually burnt off. The low cloud is what a damp morning would leave behind, and it stays longer than it would in life. In a Full day the clock decides instead: `src/render/valley-fog.js` fills the valley at sunrise and clears it by 10:30, and there are no shreds.

## Low cloud, flight by flight

Each flight rolls none, some or lots. Wind mixes low cloud away, so calm days have more:

| Wind | None | Some | Lots |
| --- | --- | --- | --- |
| None, Weak | 15% | 45% | 40% |
| Medium | 30% | 45% | 25% |
| High | 55% | 40% | 5% |
| Very strong | 85% | 15% | 0% |

The tiny cumulus of one flight share one base, somewhere from 430 to 800 m above sea level (launch is at 616 m, the valley at about 210 m). Fog and shreds come in banks with clear air between. None of it comes within 420 m of the landing field or of the air in front of launch, and it is thin up to 800 or 900 m. Henson's Gap has the wisps at cloud base but no low cloud: it has no `lowCloud` entry.

## What it costs

A graphics chip pays for clouds by the layer: every puff that covers a pixel is drawn there, seen or not. `tests/playtest/clouds.cjs` counts the layers a pixel, on average over the screen, at the same moment for the old look and the new one (low cloud on lots):

| Place | PC High, old look | PC High, new | Phone, old look | Phone, new |
| --- | --- | --- | --- | --- |
| On the ramp | 0.1 | 0.7 | 0.14 | 0.17 |
| Over the valley | 0.2 | 0.8 | 0.33 | 0.39 |
| At cloud base | 1.3 | 3.3 | 3.16 | 3.22 |
| 350 m from a cloud | 7.7 | 13.0 | 7.92 | 7.93 |
| Under it, looking up | 6.3 | 12.4 | 6.04 | 6.04 |
| Inside it | 17.9 | 15.8 | 9.78 | 9.81 |

(The PC and phone columns are different days, so compare each with its own old look.) A layer of the close-up look also reads the graphics memory two or three times instead of once. So at cloud base PC High does several times the cloud work it did, and phones do about the same as before. Working out what to draw takes about 0.3 to 0.9 ms a frame on the computer the tests ran on, and making the textures about 0.4 s there, once, while the site loads (0.1 s for the light version).

On Ultra (GTX 980 Ti, 1600 x 900, low cloud on lots, 800 to 900 puffs) the small clouds add up to about 1.6 ms to a frame, up to 0.5 of it on the graphics card.

The table is from Build 487. With the wisps under the clouds (Build 489) PC High draws up to about 2,650 puffs in the fullest views, instead of 1,700. Beside a cloud at base on the same computer (1600 x 900, low cloud on lots, six clouds) a whole frame took 8.9 ms on High and 10.8 on Ultra, against 8.2 and 10.7 with Build 488. The clouds of the runs were not the same ones, so differences under a millisecond mean little.

**Not measured: frame rates.** Those need real devices ([PERFORMANCE.md](PERFORMANCE.md)). To protect slow computers, the full version thins itself out: after 2.5 s under 28 frames a second with a lot of cloud in view it drops to 60% of the detail, then 36%, down to 20%, and stays there for that visit (`guard` in `cloud-detail.js`).

## Looking at it

- **GRAPHICS SETTINGS > CLOUDS** switches at once, also in the air: AUTO, LIGHT or FULL. **DEV > LOW CLOUD** sets the low cloud: BY THE DAY, NONE, SOME or LOTS. With the FPS meter on, that shows what each costs on a device; FULL also works on a phone in dev mode. On Ultra, FULL is what players get, and LIGHT changes only the small clouds. The slow-computer guard is off while a look is picked by hand.
- **DEV > CLOUD BASE OVER LAUNCH** starts a flight 100 ft under the clouds.
- **DEV > 7500 FT OVER LAUNCH** starts a flight on tow about 2,300 ft over the cloud tops, to go down from there and see the pilot's glory.
- `npm run cloud-lift` measures the air round the clouds at both sites and every wind level, and fails when it is not as described above.
- **DEV > LIFT > Show ridge lift** also shows the side lift, and Show thermals the cores in the clouds.
- `tests/playtest/clouds.cjs` takes pictures from launch, over the valley, at base and in a cloud, and prints the layers.
- `tests/playtest/glory.cjs` takes pictures of the glory on any graphics level, Ultra and Max included; `npm run glory` checks its rings, from how far it shows, the wing's shadow and the 7,500 ft start.

## What to change

| To get | Change | Where |
| --- | --- | --- |
| Stronger or weaker cloud suck | `SUCK` | `cloud-air.js` |
| How long a cloud builds, and how the stages look | `STAGE` | `cloud-air.js` |
| Stronger or weaker lift under a built or dying cloud, and how far down | `WEAK` | `cloud-air.js` |
| Side lift: how strong at each wind, how far out, how high | `SIDE` | `cloud-air.js` |
| The sink round the clouds | `SKIRT` | `cloud-air.js` |
| How rough it is in a cloud | `ROUGH` (1.8) | `cloud-air.js` |
| More or fewer wisps under each cumulus | `chance`, `range` (m) and `puffs` of `under` in `LEVELS.full` | `cloud-detail.js` |
| A flatter or rougher base on PC High | `ROLL` (m) | `cloud-detail.js` |
| A flatter or rougher base on Ultra | `SAG` (m), and `TATTERS` for the torn cloud under it | `src/render/ultra/clouds.js` |
| More or fewer wisps, low cumulus, shreds, fog | `chance` (0 to 1) and `cell` (m: smaller squares hold more) in `LEVELS` | `cloud-detail.js` |
| Foggier or clearer days | `LOW_DAYS` | `cloud-detail.js` |
| Where low cloud can be | `lowCloud` of the site | `lookout.js` |
| Fuller or cheaper cumulus | `LAYERS` (6.5; 4 to 9 is sensible) and `KIDS` | `cloud-detail.js` |
| The close-up look from farther away | `near` in `LEVELS.full`; the cost grows with it | `cloud-detail.js` |
| From how far the glory shows | `RANGE` in `LOOK` (m from the cloud: all of it, none) | `src/render/glory.js` |
| The glider's shadow in it: darker, softer, larger from afar | `SHADOW`, `BLUR` and `WIDE` in `LOOK` | `src/render/glory.js` |
| Larger or smaller glory rings | `DROPS` in `LOOK` (5 to 12 is real; larger drops, smaller rings) | `src/render/glory.js` |
| Stronger or paler glory | `COLOUR` and `BRIGHT` in `LOOK`; for the clouds of High `PUFFS`, of phones and Low `FLAT` | `src/render/glory.js` |
| More or fewer rings, purer colours | run `node tools/make-glory-table.mjs [radius] [spread]` and paste its table | `src/render/glory.js` |
| Colours | `LIT`, `SHADE`, `BLUSH` | `cloud-puffs.js` |
| Colours on Ultra | `ULTRA` | `cloud-puffs.js` |
| Softer or more torn edges | the `0.62` in the line that takes `fluff` off `thick` | `cloud-puffs.js` |
| How far you see in a cloud | `WHITE.fog` (0.017 is about 90 m) | `cloud-detail.js` |

## Next, for high-end PCs

Ultra (Build 488) does all three for the cumulus. For the small clouds, and on PC High, they are still open:

1. Shadows of the near clouds on each other, and sunbeams through the gaps.
2. Real volumes: walking through the cloud along each line of sight (ray marching), at half resolution. It is the look of modern flight simulators, and costs too much for PC High; it needs WebGL 2 and a strong graphics card.
3. The distant clouds with the same light and shade, so that they match the near ones.
