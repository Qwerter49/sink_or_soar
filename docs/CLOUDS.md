# Clouds

How the clouds work, what each graphics level draws, what it costs, and which numbers to change. Added with DEV Build 487 (SOS-193); Ultra with Build 488; uneven bases and the wisps under each cloud with Build 489.

## In short

| | PC Ultra | PC High | Phones and PC Low |
| --- | --- | --- | --- |
| Cumulus on the thermals | volumetric at every distance (`src/render/ultra/clouds.js`) | close-up look within about 2 km, the simple look beyond | the simple look, as before |
| Wisps at cloud base | as PC High, with softer edges | many, up to 2.4 km away, and more hanging under each cumulus, up to 2.6 km | a few, up to 1.7 km |
| The underside of a cumulus | rolls and hangs unevenly, with torn cloud under it | rolls unevenly, close up | flat, as before |
| Low cloud at Lookout | as PC High | tiny cumulus, shreds on the slopes, thin fog in the valley | a few tiny cumulus and shreds |
| Inside a cloud | the volumetric cloud itself closes in | the view goes white with distance | the simple puffs, as before |

**Only cumulus at cloud base mean lift.** The wisps, the low cumulus and the fog are there to be looked at: no lift, no bumps, no shadow on the ground, and the other pilots and the birds do not see them. How to tell them apart in the air: lift is under the big clouds with their base at about 6,000 ft and a shadow (PC). On a computer the base looks uneven, but lift still ends at one height. Torn shreds, and anything lower, mean nothing.

## The parts

1. **Where the lift is** (`src/world/worlds/site-air.js`, `valley-thermals.js`). Each working thermal gets a cumulus: 8 to 14 soft billboards, 280 to 580 m wide, that grow, drift and fade with it. All sit at 1,829 m (6,000 ft, `SW.CLOUD` in `src/util/util.js`). Cloud streets are long lines of the same puffs. Lift ends at base, and above it the air sinks and is rough (`cloudAir`, `cloudTurb` in `src/world/engine-world.js`). None of this changed.
2. **The distant look** (`mergePuffs` in `src/world/engine-world.js`). The billboards of a cloud are drawn in one go, in one flat white, without light or shade.
3. **Shadows on the ground** (`src/render/cloud-shade.js`), PC only: they cost phones about 13% of a frame.
4. **What is drawn near the camera** (`src/world/cloud-detail.js`). Decides, every frame, which small puffs, wisps, low clouds and fog are there. Nothing is stored: each small cloud belongs to a square of the map and a turn of that square's clock, and both together give its place, size and shape. It takes no random numbers from the thermals, so the lift is laid out as before. (three.js draws an id from `Math.random` for every object it makes, so a play-test with a fixed seed gets other gusts with the clouds than without.)
5. **How it is drawn** (`src/render/cloud-puffs.js`). One mesh with up to 3,600 billboards, sorted from far to near, in one draw. Each has a shape (a round billow or a torn wisp), fibres that tear its edge, and its own sunlight.

Close to the camera (1.7 to 2.4 km) the distant look of a puff fades out as the close-up one fades in, so a cloud never changes at once.

**On Ultra** the volumetric clouds take the place of parts 2, 3 and the close-up cumulus, and no white-out is needed. The small clouds are drawn after them, by `post.js`, into the same bright picture: with Ultra's haze, a softer outline, darker in the shadow of a cumulus, softened where they meet the ground, and hidden behind a volumetric cloud that stands in front (`HIDE_GLSL` in `src/render/ultra/clouds.js`). The volumetric clouds are drawn by walking along each line of sight. A small map of how far it is to the nearest cloud lets the walk cross clear air in long strides, so that clouds up to about 15 km away also show while you fly just under base or between the clouds.

## What it is modelled on

- **How often there is fog:** Chattanooga's airport, across the mountain in the next valley, had heavy fog on 33 days a year on average: 5.8 in October, 3 to 4 in each of September, November, December and January, and 1.5 in April ([NOAA annual summary, 1997](https://s3.ca-central-1.amazonaws.com/climate-mirror/ftp.ncdc.noaa.gov/pub/data/lcd/annual/1997/1997CHA.pdf)).
- **Valley fog:** on clear nights cold air drains off the mountains and collects in the valley, and the fog is thickest around sunrise, with the mountain tops standing above it ([National Weather Service](https://www.weather.gov/safety/fog-mountain-valley)). After sunrise it breaks up from below and seems to lift ([University of British Columbia](https://www.eoas.ubc.ca/courses/atsc113/snow/met_concepts/06-met_concepts/06d-valley-cloud-fog/)).
- **Uneven bases:** the waves of the underside (about 400 and 140 m long on PC High) stand still in the air and the cloud drifts through them, so the base keeps changing. This is a look, not a model of the air.
- **Wisps:** the small torn clouds called fractus or scud have no clear base and change quickly; ragged tufts also rise from forests after rain ([Wikipedia](https://en.wikipedia.org/wiki/Fractus_cloud)).
- **Fog on the mountain itself:** in the battle of November 1863 fog lay on the slopes of Lookout Mountain all day, thickest on the bench below the cliffs ([Wikipedia](https://en.wikipedia.org/wiki/Battle_of_Lookout_Mountain)).
- **Cloud base:** pilots flying from Lookout wrote of bases at 8,300 ft ([2015](https://lucasridley.com/2015/05/04/first-repeat-of-record-hang-gliding-flight/)) and over 8,000 ft ([undated, posted in 2015](https://thelistservearchive.com/2015/05/31/getting-high/)) on very good days. The game keeps its 6,000 ft.

**Where the game bends this:** flights are between noon and 2 pm from April to September, when real valley fog has usually burnt off. The low cloud is what a damp morning would leave behind, and it stays longer than it would in life.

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

- **DEV > CLOUDS** switches at once, also in the air: AUTO, OLD LOOK, LIGHT or FULL, and the low cloud BY THE DAY, NO LOW CLOUD, SOME or LOTS. With the FPS meter on, that shows what each costs on a device; FULL also works on a phone. On Ultra, FULL is what players get, and OLD LOOK and LIGHT change only the small clouds. The slow-computer guard is off while a look is picked by hand.
- **DEV > CLOUD BASE OVER LAUNCH** starts a flight 100 ft under the clouds.
- `tests/playtest/clouds.cjs` takes pictures from launch, over the valley, at base and in a cloud, and prints the layers.

## What to change

| To get | Change | Where |
| --- | --- | --- |
| More or fewer wisps under each cumulus | `chance`, `range` (m) and `puffs` of `under` in `LEVELS.full` | `cloud-detail.js` |
| A flatter or rougher base on PC High | `ROLL` (m) | `cloud-detail.js` |
| A flatter or rougher base on Ultra | `SAG` (m), and `TATTERS` for the torn cloud under it | `src/render/ultra/clouds.js` |
| More or fewer wisps, low cumulus, shreds, fog | `chance` (0 to 1) and `cell` (m: smaller squares hold more) in `LEVELS` | `cloud-detail.js` |
| Foggier or clearer days | `LOW_DAYS` | `cloud-detail.js` |
| Where low cloud can be | `lowCloud` of the site | `lookout.js` |
| Fuller or cheaper cumulus | `LAYERS` (6.5; 4 to 9 is sensible) and `KIDS` | `cloud-detail.js` |
| The close-up look from farther away | `near` in `LEVELS.full`; the cost grows with it | `cloud-detail.js` |
| Colours | `LIT`, `SHADE`, `BLUSH` | `cloud-puffs.js` |
| Colours on Ultra | `ULTRA` | `cloud-puffs.js` |
| Softer or more torn edges | the `0.62` in the line that takes `fluff` off `thick` | `cloud-puffs.js` |
| How far you see in a cloud | `WHITE.fog` (0.017 is about 90 m) | `cloud-detail.js` |

## Next, for high-end PCs

Ultra (Build 488) does all three for the cumulus. For the small clouds, and on PC High, they are still open:

1. Shadows of the near clouds on each other, and sunbeams through the gaps.
2. Real volumes: walking through the cloud along each line of sight (ray marching), at half resolution. It is the look of modern flight simulators, and costs too much for PC High; it needs WebGL 2 and a strong graphics card.
3. The distant clouds with the same light and shade, so that they match the near ones.
