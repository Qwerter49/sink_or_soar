# A full summer day at Lookout

The plan for one whole flying day at Lookout, from a 7 AM sunrise to an 8 PM sunset, with 20 minutes of twilight at either end (SOS-201), agreed with the owner on 2026-12-26. It is being built one step at a time on `dev`.

| Step | State |
| --- | --- |
| 1. The clock | Build 514: `src/sim/day.js`. DEV > TIME OF DAY moves a running Full day to any hour since Build 528 |
| 2. Set-up area | Build 518, and 519 for a clear view: `src/modes/full-day.js`, `src/ui/setup-area.js` |
| 3. Sun and sky | Build 521: `src/render/day-light.js`. The sun rises, crosses and sets, and the light, sky, haze and clouds take its colors. Since Build 538 `src/render/day-sky.js` draws the sky, with the twilight before sunrise and after sunset. |
| 4. Mountain shadows | Build 526: `src/world/hill-shadows.js`, `src/render/hill-shade.js`. Lookout's shadow draws back over the valley in the morning and Sand Mountain's comes across in the evening, on every graphics level. |
| 5. Max | Build 535: `src/render/ultra/country.js`, `country-photo.js`. The painted far country is painted anew whenever the sun has moved 1.5 degrees: light on the slopes, the shade between the treetops, beside woods, hedges and houses |
| 6. Wind | Build 530: `src/sim/day-wind.js`. The night wind from behind, the day wind building, and a rough landing field from 2 to 4 PM |
| 7. Thermals and clouds | Build 531: `src/sim/day-lift.js`. An empty sky and still air until 11, first clouds toward Sand Mountain, over Lookout from about 1 PM, today's thermals from 2 PM, few and flat clouds at 5, and cloud base climbing all day |
| 8. Glass-off | Build 532: `glassOff` in `src/sim/day-lift.js`. From 6 PM smooth, gentle lift along the ridge, on every wind pick, where the sun is on the face. Build 560 made it weaker, lower and uneven |
| 9. Fog | Build 533: `src/render/valley-fog.js`, and `src/render/ultra/fog.js` for Ultra and Max. A white sea as thick as cloud fills the valley at sunrise and hides the landing field until 8 to 9:30, by the wind pick. It clings to the shaded west slope, breaks up from about 9 and is gone by 10:30 |
| 10. Phones and finish | Build 537, as far as it goes without a real phone: the results and the highlight reel keep the light you landed in, and the setup page and the set-up area are measured at real phones' sizes. On phone graphics a picture costs about 15% more while there is fog and a few percent more at other hours, and the day's own work takes 0.2 ms a frame (measured in the test tool). **Left: the frame rate on a real phone** |

## The short version

- **Morning:** you start at the set-up area, looking over the cliff. On most days the valley is full of fog and a light wind comes from behind you; on others it is calm, or there is a slight headwind and no fog. By 10 all that is as good as gone, and it stays smooth until 11.
- **Midday:** weak, rough thermals start at 11. The first small clouds form shortly after, toward Sand Mountain and then over the valley, and reach Lookout at about 1 PM. At 2 PM you have today's thermals at full strength.
- **Afternoon:** cloud base climbs from 4,000 ft above the landing field at 1 PM to almost 7,000 ft at 5 PM. Wind and the landing field are at their roughest from 2 to 4 PM, and most of the lift is gone by 5.
- **Evening:** after 6 the ridge gives up its heat, with smooth, light lift along its whole length while the sun goes down over Sand Mountain.

It plays a little like a competition: flight after flight through one day, until you end it or the sun goes down. Time passes normally at setup, on the ramp and in flight. Hold SPEED UP THE DAY at setup for longer waits. You return to the top an hour after each landing.

The flight park's own weather page backs nearly all of this. The riskiest part to build is the moving sunlight on the ground, because the game paints the mountains' shadows into the ground once, while it loads.

## The day, hour by hour

The numbers behind these tables, every half hour, are the curves `BY_HOUR` in `src/sim/day.js`. DEV > TIME OF DAY shows them for any time, and puts a running Full day there.

**Bold** comes from the owner's description of the site. The rest is proposed, to be tuned by flying. Heights are above the landing field. Launch is 1,340 ft above it.

### What you see

| Time | Sun and light | Fog | Cloud base | Clouds |
| --- | --- | --- | --- | --- |
| 7 AM | **Sunrise behind launch**, a little to your right. Pink sky, gray valley | **Valley full**, its top about 400 ft up, and everything is wet with dew |  | None |
| 8 AM | Low gold light on Sand Mountain and the landing field, Lookout's face still in shade | **Starts to burn off** |  | None |
| 9 AM | The sun reaches Lookout's slopes. Long shadows, warm haze | Thin, open in the middle, hanging on the wooded sides and in Lookout's hollows |  | None |
| 10 AM | White haze, shadows shorter | A few scraps on Lookout's slope, the last ones under the cliffs |  | None |
| 11 AM | Bright, the haze is clearing | Gone | 2,500 ft | **The first ones barely start**, toward Sand Mountain |
| 11:30 AM | Bright blue |  | 2,900 ft | **Small ones, over the valley and toward Sand Mountain** |
| 1 PM | Highest at about 1:30 |  | **4,000 ft** | Many over the valley, **only now reaching Lookout** |
| 2 PM | Today's look |  | 4,750 ft | **The most of the day**, about a third of the sky |
| 3 PM | The sun now shines on the cliff face |  | 5,500 ft | Still many, higher up |
| 4 PM | A little warmer |  | 6,250 ft | Fewer and flatter |
| 5 PM | Warm, shadows growing |  | **Almost 7,000 ft** | A few flat ones |
| 6 PM | Gold on the ridge |  | 7,000 ft | Scraps, fading |
| 7 PM | Orange on the cliff, the valley goes into shade |  |  | Pink wisps |
| 8 PM | **Sunset over Sand Mountain**, a little left of straight out |  |  | None |

The color of the ground, the trees, the clouds and the haze follows the sun all day. So do the clouds' shadows: right under a cloud at 2 PM, nearly 3 miles to the side at 6.

### What you feel

The wind at launch is for the Medium pick.

| Time | Wind at launch | Landing field | Thermals | Ridge |
| --- | --- | --- | --- | --- |
| 7 AM | 3 to 4 mph **from behind** | Calm | **None** | Air sinks down the face |
| 8 AM | 2 to 3 mph from behind | Calm | **None** | A little sink |
| 9 AM | Dying out | Calm | **None** | Nothing |
| 10 AM | 3 mph, **now up the hill** | Calm | **None** | Very weak |
| 11 AM | 4 mph | Light | **First ones: weak and far apart**, with rough edges | Weak |
| Noon | 6 mph | First bumps | Building. **Edges at their roughest** | Fair |
| 1 PM | 7 mph | Bumpy | Strong, edges easing | Good |
| 2 PM | **8 mph, the day's peak** | **Rough** | **Today's thermals, full strength** | **Strongest** |
| 3 PM | **8 mph, gusty** | **Roughest** | Full strength | **Strongest** |
| 4 PM | **8 mph** | **Rough** | Still good, wider and smoother | Strong |
| 5 PM | 7 mph | Easing | **Most are gone**, the rest wide and soft | Good |
| 6 PM | 6 mph | Light | A last few | **Glass-off begins** |
| 7 PM | 5 mph, smooth | Smooth | None | **Glass-off: light lift everywhere along the ridge** |
| 8 PM | 3 mph | Nearly calm | None | Fading out |

## What the owner chose

1. **Cloud base heights:** 4,000 and almost 7,000 ft are measured from the landing field. That is 2,660 and about 5,600 ft over launch.
2. **The clock** runs in real time in flight, on the ramp and at setup.
3. **Phones:** they get the full day from the start.
4. **After you land:** you are back on top one hour later, on the same day. Like a competition, you can end the day early or fly it to the end.

Today's flights have a fixed base, about 5,300 ft above the landing field. The full day's base is lower than that until about 2:45 PM, so climbs end lower than now, and higher after that. In real time the glass-off is an evening of its own: launch at about 6 PM to fly in it.

Also settled, unless the owner says otherwise:

- Since Build 540 the Full day is flown as flight types of its own: Daily flying, the Daily comp and, since Build 541, the Wingman Weekend ([DAILY-FLYING.md](DAILY-FLYING.md)), and each day draws its own wind. Free flight stays at Midday. Where this plan says "wind pick", read the day's wind.
- No real date has both a 7:00 sunrise and an 8:00 sunset. The game uses the sun's path of August 30, a day of exactly 13 hours, with the clock moved 13 minutes.
- It is a dry day with no storms. Since Build 568 one day in five over-develops ("No two days alike").

## What the research says

The owner's description holds up. Where a source differs, the plan keeps the owner's version. **Local** means a source about this site, **elsewhere** means measured at another place, and **theory** means the general rule only.

| The owner's day | What was found | From |
| --- | --- | --- |
| Night wind runs down the mountain, then stops | Same. The park describes a moderate tailwind at launch at dawn, even when the forecast says calm or west, that usually stops once the sun warms the top | Local: [flight park](https://flylookout.com/conditions/) |
| Fog in the valley, burning off as the sun clears the mountain | Cold air drains into valleys at night and fog forms there, thickest around sunrise. It can open in the middle first and hang on longest at the sides | Theory: [Weather Service](https://www.weather.gov/safety/fog-mountain-valley). Elsewhere: [British Columbia](https://www.weather.gov/otx/Valley_Fog_Breakup-June132001) |
| The sun has to get over Lookout first | On the game's own map it reaches Sand Mountain's slope at about 7:15, the middle of the valley at 7:35, the landing field at 8:00, and Lookout's slopes from 8:20 to 9:05 | Worked out |
| Then the true wind takes over | On a lone mountain in Idaho the downslope wind lasted until about 8, the upslope wind was set by 10, and the wind from above reached the ground fully from 2 PM | Elsewhere: [summer study](https://acp.copernicus.org/articles/15/3785/2015/acp-15-3785-2015.pdf) |
| No thermals before 11 | The park calls the calm gap between night wind and thermals a golden hour, and ends sunny training-hill lessons at around 11 | Local: [flight park](https://flylookout.com/conditions/) |
| Early thermals are weak, rough and spread out | Weaker, narrower and punchy: yes. Spread out: in life they start close together and move apart as they grow. The plan keeps them few and far apart | Theory: [USHPA](https://www.ushpa.org/page/thermal-flavors-article.aspx), [NOAA](https://esrl.noaa.gov/csl/staff/wayne.m.angevine/wayne.m.angevine.presentations/thermals_2014.pdf) |
| Clouds peak at 2 PM, and their base climbs | In Oklahoma the base climbs all day and the most cloud comes at 3 PM summer time, an hour later. The plan keeps 2 PM | Elsewhere: [cloud study](https://www.pnnl.gov/publications/temporal-variability-fair-weather-cumulus-statistics-acrf-sgp-site) |
| Base at 4,000 ft at 1 PM, almost 7,000 at 5 | An average July day in Chattanooga (89°F high, air humid enough to feel muggy) gives a base about 3,500 ft above the landing field at 1 PM. 4,000, and almost 7,000 by 5 PM, takes a drier day than average | Worked out from [July averages](https://weatherspark.com/y/15110/Average-Weather-in-Chattanooga-Tennessee-United-States-Year-Round) and the park's 4.4°F per 1,000 ft |
| Landing field rowdiest from 2 to 4 | The park calls the midday summer landing field a boiling cauldron. It puts the wind at launch about 50% above the wind on the ground | Local: [flight park](https://flylookout.com/conditions/) |
| Glass-off after 6 | The park describes the whole valley's air rising as one, very smooth, and says the last hour or two of daylight is often the best for ridge flying. On the game's map Lookout's face still gets more sun than the valley at 6 PM | Local: [flight park](https://flylookout.com/conditions/), and worked out |
| Sunrise 7:00, sunset 8:00, behind Lookout and over Sand Mountain | Mid-July is 6:39 to 8:56, August 15 is 7:01 to 8:31, August 30 is 7:13 to 8:13. Seen from launch the sun comes up behind you to the right and goes down about 18 degrees left of straight out | Worked out from the date and place |

Not found: an hour-by-hour record of fog, wind or clouds for this valley. The hours in the tables rest on the owner's description, the park's page and the sun's path over the game's map.

## How the fog leaves the mountain

The valley's fog burns off where it lies. On Lookout it hangs on: it stays longest **in the wooded hollows and on the strip right under the cliffs**, because the mountain keeps its own valley side in shade until long after the valley has sun. No source follows one morning at Lookout by the hour, so the hours below are worked out from the sun on the game's map and the general rules. Heights are above the landing field.

| Time | Where the fog sits on Lookout | From the set-up area |
| --- | --- | --- |
| 7 AM | Against the wooded foot, up to about 400 ft, with banks in the trees above it, up to about 900 ft | A flat white sea 850 ft below you. Lookout's spurs run into it like a shore |
| 8 AM | The same. The valley has sun now, Lookout's face doesn't | The far side starts to glow and stir, your side is still flat and gray |
| 8:30 AM | The spurs get sun first. Scraps start to climb their trees. Hollows are still full, up to 600 ft | Tongues of fog between the spurs |
| 9 AM | The night wind has died. A band lies along the slope from the foot to about 700 ft, thickest in the hollows | The middle of the valley opens, with a white rim left along Lookout |
| 9:30 AM | Off the ground now: torn pieces between 500 and 900 ft, drifting slowly up through the woods | Scraps come up toward you, and trees show through them |
| 10 AM | The last ones: in the deepest hollows and under the cliffs, at 700 to 1,100 ft. Now and then one slides over the edge | A shred passes right in front of the cliff and is gone in a minute or two |
| 10:30 AM | Gone, except for a wisp in the deepest hollows and under the cliffs | Clear, with a little haze |

**When the sun gets there**, on the game's map from the landing field to the cliff, 9 miles of ridge:

| Part of Lookout | First sun |
| --- | --- |
| Valley floor and landing field | About 8:00 |
| Spurs, 250 to 1,000 ft up | 8:20 to 8:45 |
| Hollows, 400 to 1,000 ft up | 9:10 to 9:25, the deepest after 10 |
| The strip under the cliffs, 1,000 to 1,200 ft up | 9:05 on the spurs, 9:55 in the hollows, some of it after 10:30 |

**How foggy a day is** (Build 536): the tables here are a day with all the fog there can be. The pick FOG offers that (Thick), Light, None, and By chance: 7 days in 10 have fog, each its own amount, which goes with the kind of morning (`MORNINGS` in src/modes/full-day.js), and the day keeps it. Less fog is thinner, shallower and gone sooner, and leaves more of the valley clear (`LEAST` in valley-fog.js). Competitions have no fog, as the owner asked.

**Why it differs from the valley's fog:**

- In the valley the ground warms under the fog, which thins from below and opens in the middle. On the mountain the first warm air runs up the slope and takes the fog's edge along. That fog isn't burnt off, it is moved, and rising air cools, so it lasts longer.
- With the wind on the face the scraps are pushed up and torn apart sooner. More than about 12 mph makes a low gray cloud out of it instead of fog. That fits the wind picks: the more wind, the thinner the fog and the sooner it goes.
- A cap on the brow, with launch itself in fog, comes on days when the fog is deeper than the mountain. This day's fog is only 400 ft deep, so launch stays clear.

**What backs it:**

| What | From |
| --- | --- |
| Early morning fog fills the valleys beside Lookout, seen from the top | Local, pictures: [NOAA, looking east](https://noaa.gov/media/30617), [Times Free Press, September 28, 2011](https://www.timesfreepress.com/news/2011/sep/28/snapshot-fog-fills-tennessee-valley-morning/) |
| On other days the brow itself is in it: at Point Park the town below couldn't be seen, and the sun lit the slope through the fog | Local, a picture at sunrise in November: [photo contest, 2017](https://photocontest.smithsonianmag.com/photocontest/detail/sunrise-through-fog-a-top-lookout-mountain) |
| Fog can stay on the bench under the cliffs for hours: in the battle of November 1863 men there saw a few dozen yards, a breeze cleared the slope for a moment, and it closed again | Local, but a rainy day in November, not valley fog: [battle](https://en.wikipedia.org/wiki/Battle_of_Lookout_Mountain), [and its fog](https://essentialcivilwarcurriculum.com/the-battle-of-lookout-mountain.html) |
| The middle of a valley clears first, the edges against the slopes last | Elsewhere: [British Columbia](https://www.weather.gov/otx/Valley_Fog_Breakup-June132001) |
| The still air in a mountain valley is gone 3.5 to 5 hours after sunrise, and the first upslope wind carries it off along the sides | Elsewhere: [Colorado valleys](https://www.osti.gov/biblio/6726340) |
| Sun lifts fog into thin layers of low cloud, and the faster the ground warms the faster it goes. Upslope wind over 10 to 12 knots makes low cloud, not fog | Theory: [Weather Service fog guide](https://www.weather.gov/media/zhu/ZHU_Training_Page/fog_stuff/fog_guide/fog.pdf) |

Not found: a webcam series, or a pilot's report with times, of fog on this slope. How long a scrap lasts, how fast it climbs and how far up it gets are for the owner to judge.

**What the game can draw of it already** (`addLowCloud` in src/world/cloud-detail.js):

- **Shreds on the wooded slopes:** pieces 650 to 1,600 ft long that lie level along the hillside just over the trees, form, climb a little and fade. That is the look of 9:30. Phones get fewer and simpler ones, only within about a mile.
- **Thin fog on the valley floor:** banks with clear air between them, on computers only. That is the look of 9:00, not the full valley of 7:00.

**What step 9 added** (Build 533, `src/render/valley-fog.js`):

- The full valley, as thick as a cloud (you see about 90 m in it): a map from above says for every place how much fog lies there, how high its top is and whether the sun is on it. Everything that is drawn looks up how much of that fog lies in front of it, in a few steps along the view. That gives the fog a real edge against the slopes and hills that stand out of it as islands, on phones too.
- Hollows before spurs. The map of step 4 knows when the sun reaches each spot, so a simple rule does both: fog stays on a spot until so long after its first sun, about 1 hour 40 minutes out in the valley, 1 hour 30 minutes at Lookout's foot and up to half an hour more in a hollow (`CLEAR`). Lookout's own foot gets its first sun last, so its fog is the last to go.
- Fog that clings to the west slope (`CLING`), the owner's wish of the same day: banks among the trees above the sea, thickest and longest where the sun comes last, under the cliffs and in the hollows. The layer is thinner than the map's dots are far apart, so it isn't walked through like the sea: each dot of ground and tree gets the fog that lies over it. On Ultra and Max it is walked through up to half a mile off (Build 534), so the trees below launch stand in it one behind the other. The torn shreds of a midday flight are not drawn in a Full day.
- Fog in front of launch. In a midday flight the game keeps low cloud 1,400 ft away from the air in front of launch and from the landing field, which is right where you look from the set-up area. In a Full day the fog that clings to the slope comes right up to the foot of the cliff. Launch itself stays above it.

**The pilot's glory on the fog** (the owner's wish, Build 539, `src/render/fog-glory.js`): your glider's shadow on the white sea with rainbow rings round it, opposite the sun, which is out over the valley and down. It shows from about 8:15, when the sun over Lookout reaches the fog in front of you, until the fog there is gone. The sun is low then, so your shadow falls far out: at launch height about 3,000 ft at 8:30. That is why it shows from farther off on fog than on a cloud, all of it within 2,600 ft and none beyond 4,900. How it works and what it is in life: docs/CLOUDS.md.

Flying and landing in it: from inside you see about 300 ft at sunrise and twice as far at 10. It has no lift, no bumps and no effect on the wind; the calm air it needs is what the wind of that hour already is.

## Wind and roughness

**The wind pick is the average at launch from 2 to 4 PM**, the peak of the day, as the owner asked. Those are the speeds the menu shows now. Every other hour is a share of it.

| Wind pick | Launch, 10 AM | Launch, 2 to 4 PM | Launch, 6 PM | Landing field, 2 to 4 PM | Landing field today |
| --- | --- | --- | --- | --- | --- |
| None | 0 | 0 | 0 | 0 | 0 |
| Weak | 2 mph | 5 mph | 3 to 4 mph | 3 mph | 1 mph |
| Medium | 3 mph | 8 mph | 5 to 6 mph | 5 mph | 2 to 3 mph |
| High | 4 mph | 11 mph | 8 mph | 7 mph | 4 mph |
| Very strong | 7 mph | 18 mph | 13 mph | 11 mph | 6 mph |

- **The night wind** is the same on every pick: on a morning that has it, 2 to 6 mph from behind launch at 7 AM, half of that at 8:30, gone by 10. None keeps it too, and is calm for the rest of the day. The tables here show an average one, 3.5 mph. It comes in puffs, up to 30% more or less than its average, with a lull about every half minute.
- **Fog** fills the valley on every pick at sunrise, thicker and longer the less wind the day has, because wind mixes fog away. The owner asked for the landing field to stay hidden from launch until at least 8, usually 9: it shows from 9:35 on None, 9:25 on Weak, 9:10 on Medium, 8:40 on High and 8:10 on Very strong.
- **Direction** after the night wind is what the game has now, days with a cross wind included.
- **The landing field** gets more of the wind in the afternoon than it does today. The park's page suggests about two thirds of the wind at launch, and the plan starts at 60%.

### The kinds of mornings

Set by the owner on 2026-12-26 (Build 539, `MORNINGS` in src/modes/full-day.js): half of all mornings have the wind from behind, 3 in 10 are calm, 2 in 10 have a light headwind, and that goes with the fog. A day keeps its morning, whatever happens in it.

| Morning | How often | Wind at launch at 7 AM | With fog | How much fog, of the most there can be |
| --- | --- | --- | --- | --- |
| Night wind | 50% | 2 to 6 mph from behind | 85% of them | 40 to 100% |
| Calm | 30% | none | 75% of them | 20 to 100% |
| Headwind | 20% | 2 to 5 mph up the hill | 25% of them | 20 to 50% |

Together that keeps fog at 7 mornings in 10. The reason is the same in life: a clear, still night lets cold air run down the slopes into the valley, where fog forms in it, and a breeze stirs both away. The headwind lies on the slope only, like the night wind, and fades by 10 while the day's own wind comes up. With a picked FOG the mornings that go with it come up more often: with Thick or Light about 6 in 10 have the night wind and 7 in 100 a headwind, with None half have a headwind.

### No two days alike

The owner, 2026-12-28: launch windows less consistent, with more cross and tail wind as the day goes on, some days that turn to a tail at the peak so that nobody flies, and over-development on about one day in five, as a rule at the peak. Build 568, `src/sim/day-weather.js`. A day draws its plan when it begins and keeps it.

| Kind of day | How often | What happens |
| --- | --- | --- |
| Usual | 65% | The wind swings off the launch for half an hour to an hour at a time, and back |
| Over the back | 15% | From some time between 11 and 12:15 until 5 to 6:45 PM it comes from behind. Early morning and, as a rule, the evening can be flown |
| Over-develops | 20% | The turns of a usual day, and clouds that shut out the sun |
| North or south wind | 20% of the days of Daily flying on DEV, taken from the usual ones (Build 686), and of career mode from flight 10 (Build 688; none in competitions and Wingman Weekends) | The wind blows along the landing field all day at every height. The mountain is shut; the start is an aerotow from the field (docs/AEROTOW.md) |

**The weather days of a new career** (`src/modes/career-weather.js`). Before flight 21, days of daily flying are set up on purpose instead of by chance, one new kind at a time, and Dusty says what to expect:

| From (flights behind you) | Kind | The day | What opens up | Dusty skips to |
| --- | --- | --- | --- | --- |
| 5 | Light crosswind | 5 mph, 20 deg off the launch, all day; no turns of the wind. Its own task: take off and land | | 5 PM |
| 8 | Glass-off | 9 mph, warm | To 9 mph; you keep the bar; a reserve on loan | 6:30 PM |
| 10 | Ridge lift | 13 mph up the ramp | To 12 mph; a reserve on loan | 5 PM |
| 12 | Gentle thermals | 6 mph, thermals at 0.75 of their strength, less rough | Launch till 2 PM on rental gear; a reserve on loan | 12 PM |
| 16 | Bumpy | 10 mph, a third gustier | Launch till 1 PM on rental gear, to 11 mph; a reserve on loan | 12:30 PM |

**A new pilot's launch run** (Build 800). While career mode still limits your wind and hours (before flight 21), a crosswind lifts a wing with a quarter of its force on the run (`EASE` in `src/modes/career.js`; the sway and gusts you feel standing are unchanged, and the training hills keep all of it). In simulated launches in the school Falcon on the crosswind day, a pilot who never leans got away 97 to 100 times in 100 at 10 AM to 7 PM (62 at 5 PM before), and one who leans late 97 to 100. Keep the day's angle under about 20 deg: from 22 deg on the run pushes a wing up hard.

**House thermals on the thermal day** (Build 823). At Lookout, one stands over each of the two little hills between launch and the field (`HILLS[0]` and `HILL_S` in `lookout.js`): 2.4 m/s in the core, radius 120 m, no cycle, from 11 AM until about 6 PM. No other day has them.

A kind is behind you after a flight that met it, or after three days flown on it. All other days come by chance.

**The turns.** The share of the time that the wind is off, on a usual day: none before 9:30, 10% at 10:30, 20% at noon, 35% at 2 PM, 40% at 4, 10% at 7. Some days have half of that, some half as much again. At first one turn in four comes from behind, by 4 PM every second one. A turn takes 12 minutes of the day.

| Medium wind at 2 PM | Launches that fly away, of a simple autopilot that waits up to two minutes for a good moment |
| --- | --- |
| As ever | 9 in 10 |
| 60 degrees across | 3 to 5 in 10. A straighter cycle now and then is the time to go |
| 80 degrees across | 1 in 10 |
| From behind | Hardly any |

In the air you feel it too: with the wind over the back the ridge sinks and the air behind it is rough.

**Over-development.** It begins between 12:45 and 2:45 PM on 9 in 10 of those days, else between 11:45 and 4. While the clouds grow to twice their size the thermals get a little stronger. 35 minutes to an hour later the sky is shut: gray light, no thermals, no glass-off, and only a third of the wind, so the ridge doesn't carry either. On 4 in 10 of those days it opens again from about 5 to 6 PM. There is no glass-off that evening either way (since Build 570).

The line at the set-up area tells what the air does now; what is coming is up to the weather report. The other pilots don't launch in a wind from behind or strong across, and the results of the day name what spoiled it. DEV > WEATHER picks a kind of day, for the day under way at once, and shows its plan. `npm run day-weather` checks the numbers.

### Temperature and cold

The owner, 2026-12-28: a temperature that starts low, rises until midday and falls in the evening, 3.6 degrees less for every 1,000 ft; pilots who get cold without gloves, pants and a jacket, lose control of the glider and see ice on the edges of the screen; a glass-off on warm days without over-development only. "Its mostly a placeholder." Build 570, `src/sim/temperature.js` and `src/sim/cold.js`.

- **The day's high** at launch is drawn with its wind: 74°F on average, from 50 to 92. At 7 AM it is 20 degrees colder, by 1 PM it is there, at 8 PM it has lost 13. Under an over-developed sky it is up to 6 cooler.
- **Glass-off:** the high has to be 68°F or more, about 7 days in 10. Together with over-development a little over half of all evenings have one.
- **Cold** is for career mode only, because only there are warm clothes sold. Below 66°F you begin to feel it with none of them on. Gloves keep out a fifth of the cold, pants three tenths, a jacket half, and all three together all of it.
- It comes on over minutes, faster the colder it is, and leaves about twice as fast in warm air. Your hands get weaker with it: down to an eighth of the bar's movement when you are frozen. On the ground you are warm at once.
- Since Build 572, as the owner asked: below the ridge (launch height) there is no cold, and what you brought down is gone in seconds. And pulling in always works in full; only turning and pushing out get weaker.

| An hour of flying near cloud base with none of the clothes on | What comes of it |
| --- | --- |
| High of 85°F | Hardly anything |
| High of 74°F | Some ice on the edges, and a little of the grip gone |
| High of 60°F | Frozen: thick ice, and an eighth of the grip left |

### The weather report

The owner, 2026-12-28: a report at the beginning of each day with wind speed, temperature, wind direction, thermal energy and clouds for every hour, "80% at most" accurate. Build 570, `src/modes/forecast.js` and `src/ui/weather-report.js`. It is made from the day's real plan. Then 20 to 40% of its numbers are changed, by enough to notice, for one to four hours in a row. So 60 to 80% of it is right, and nothing says which part. The other pilots don't read it: they go by the wind that blows. `npm run temperature` checks all of this.

**The evening before** (the owner, 2026-12-28: "at the end of the day you should see the weather report for the next day"), Build 586. When a day ends, the next one's wind, morning, temperature and plan are drawn and kept with the day that is over (`next`, `drawTomorrow` in `src/modes/full-day.js`), and its report opens over the results. The next day begins with exactly that, so the morning report is the same one. In career mode it belongs to one career day: a day off flies another, with a new draw. It is also shown on the rest page. None after the last day of a competition or weekend, or when the next flight is at the training hills or in a sport or open class competition.

### Launching with the wind from behind

The owner, 2026-12-26: "A 6 mph tail is virtually unlaunchable. A 2 is risky especially on heavier (higher performant) gliders." (`src/sim/tail-launch.js`, Build 539.)

The wing flies on the air that meets it from the front. Each glider can make up for a little wind from behind on a clean run: the Falcon for 1.6 mph, the Sport for 1.4, the RX for 0.9, by their weight. A nose held high or a low wing on the run takes away from that. What is still missing at the end of the ramp decides how it goes: the wing leaves slower and stalled, one side of it drops, and the glider falls until it has its speed back. Below are 130 ft of cliff and then trees. A little too little costs up to 35 ft and a fright. Much too little ends in the treetops, which counts as a blown launch and costs the hour that every flight does.

Launches that fly away, of an autopilot that starts at any moment, and in brackets of one that waits for a lull:

| Wind from behind, on average | Falcon 4 | Sport 3 | Litespeed RX |
| --- | --- | --- | --- |
| 1 mph | 100% | 100% | 100% |
| 2 mph | 94% (100%) | 75% (100%) | 53% (100%) |
| 3 mph | 13% (59%) | 13% (88%) | 3% (3%) |
| 4 mph | 0% | 0 to 8% | 0% |
| 6 mph | 0% | 0% | 0% |

The line on the ramp says LIGHT FROM BEHIND, OK, or FROM BEHIND, RISKY, or DON'T LAUNCH, for the wind of the moment and the glider you fly. Waiting is the cure: the night wind is down to half by 8:30.

### How rough it is

The game needs two separate settings for roughness, because the owner describes two things that peak at different times:

1. **Thermal edges** are roughest from 11:30 to 12:30, clearly rougher than now. They are at today's level at 2 PM and soft by 5.
2. **Gusts and the landing field** are roughest from 2 to 4 PM. At launch that is today's level. At the landing field it is half as rough again.

## Thermals and the glass-off

**Today's thermals become the 2 PM state, and the rest of the day is built around them.** The more than 130 places where thermals start stay where they are, with the same strengths and the same clouds. Each gets a time when it starts working and a time when it stops.

- **Who starts first follows the sun.** Sand Mountain's slope and the open valley are warm by mid-morning, so they start first. Lookout's face is in shade until about 9, so its thermals start last and also stop last. The clouds do the same: the owner sees them barely start at about 11 and not get over the valley to Lookout before about 1 PM.
- **They reach the moving cloud base**, not today's fixed one. The base passes today's height at about 2:45 PM.

| Share of today's thermals | 11:30 AM | Noon | 1 PM | 2 to 3:30 PM | 4 PM | 5 PM | 6 PM |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Strength | 50% | 70% | 90% | 100% | 90% | 45% | 15% |
| Places working | 15% | 40% | 75% | 100% | 75% | 25% | 5% |
| Width | 65% | 70% | 85% | 100% | 110% | 115% | 115% |
| Places with a cloud | 8% | 25% | 60% | 100% | 75% | 28% | 9% |

Today's cores rise at 500 to 900 ft a minute, and the gliders sink at about 280. So the first ones at 11:30 barely hold you up, and only the best of them take you higher.

**The glass-off** is new lift, not a thermal. It starts at 6, is at its best from 6:30 to 7:15 and is gone when the sun leaves the mountain, a few minutes before 8. Where a hill shades the face earlier, it stops there earlier.

- **Where:** the whole length of the ridge, from the cliff edge to about half a mile out, and weaker over the valley.
- **How strong:** it comes in long swells that move along the ridge. In a good one you climb slowly and smoothly, about 100 ft a minute, up to roughly 1,000 ft over launch; between two you sink. Flying up and down without looking for them you about hold your height.
- **How it feels:** no bumps at all. It works on every wind pick, None included, and adds to the ridge lift when there is wind.

## The new start and the day's clock

Full day begins at 6:40 AM at the set-up area, not on the ramp: 20 minutes before sunrise, as the owner asked.

- **Where you stand** (Build 641, from the owner's own screenshot): at the roadside behind the grass, looking a little up. The office's stairs are on the left, your own glider and two pines ahead, the ramp's mound and the windsock on the right. The place and the gaze are `setup.you` in `src/world/worlds/lookout-launch.js`; the gaze levels out over the first steps.
- **The display gliders** are gone. The gliders you set up yourself stand on the grass instead.
- **The day goes by while you wait:** one real minute is 30 minutes of the day on the ramp and 2 at the set-up area. SPEED UP THE DAY, at the set-up area, is an hour in 2.5 seconds.
- **SPEED UP THE DAY:** hold it and an hour goes by in 2.5 seconds, the whole day in half a minute. Sun, fog, shadows and clouds run past like a time-lapse. Let go and the day goes on at its waiting pace.
- **TO THE RAMP:** a short fade, and you stand on the ramp with the glider on, as today. A button takes you back to the set-up area.
- **On screen:** the time, a bar that shows how far the day has come, and one plain line. That line says the part of the day and what the air does at launch, such as "Morning, calm" or "Afternoon, 8 mph up the hill, gusty", and your flights so far.
- **Keys:** hold F to speed up, Space for the ramp, E twice to end the day, B on the ramp to go back. On a controller: hold X, Y (or A while you look at nothing you can use; A uses what you look at, Build 871), B twice, and B on the ramp.
- **Setting up your glider** (Builds 706, 724; live since v1.1.0, `SW_FEATURES.setupStages`): a glider comes out of storage in its bag: the one you fly at the start of a day, each one taken out of a storage box, and one picked in the van's garage. Three presses set it up: the control frame (the bag stays closed over the whole wing, only the frame comes out), the wings (spread, no battens), the battens. Each glider is set up on its own; the day keeps which ones are done (`built` in its record). SKIP SET-UP finishes all that lie there. With yours still to do, TO THE RAMP and AEROTOW say SET UP YOUR GLIDER FIRST (Build 770, `SW_FEATURES.setupFirst`; without it they stand it up). A set-up glider from a box breaks down the same way backwards (BREAK DOWN on it or its box), and is put away once it lies in its bag (Build 765). Where the set-up area has storage boxes (Lookout and Henson's Gap; in the Swiss Alps your own glider, which has no boxes there). The steps are in `src/ui/setup-stages.js`, the shapes in `src/render/setup-kit.js` (made by code for each glider, with its own sail). Those three presses are a phone's. On a PC one press plays ten keyframes in one go (Build 726, `src/render/setup-film.js`, `STEPS`), a second hurries it, and breaking down plays them backwards (since Build 765 the only way there: the owner liked it).
- **The storage boxes** (Build 594, the owner's wish: "If you click on the storage boxes between office and shop it takes your glider out and sets it up in front of the box ... up to 3 gliders, one per box, and they can all be set up at once"): a click, a tap, G or Y on the controller. Outside career mode they hold the Falcon, the Sport 3 and the Litespeed. In career mode they hold your own, three at the most, and the school's Falcon while one is free. Three boxes stand close together between the office and the shop, in faded red, blue and green (Build 641), almost on the edge of the cliff, and the gliders in one row on the grass on the road side of them, noses toward the cliff (Build 765; Build 597, the owner: "they should be on the grass on the road side of the containers. The containers should go back to being almost on the cliff"). You fly the last one you set up or clicked; until you take it out of its box it stands by the ramp, as before. What you set up stays for the day. The code is `src/ui/glider-boxes.js`.
- **After a flight:** a landing costs an hour, a broken tube four, and anything worse ends the day. Then you stand at the set-up area again, on the same day.
- **Leaving a flight** from the pause menu, or starting it over, undoes it: you are back on top at the time you launched.
- **Career mode lives in the van:** the report, rest, work and the end of the day are in there and not on the set-up area's buttons (docs/VAN-HOME.md).
- **The end of the day:** press END THE DAY whenever you like, or fly until 8:20 PM, 20 minutes after sunset. Then you see the day's flights and their points added up. The day is saved between visits, so you can stop after any flight and come back.

In the air the clock runs in real time. The game's own 2x to 10x speed moves the day along with it. Thermals, gusts and clouds live at their normal pace all day, on the ground too. Only the slow change through the day is sped up while you wait.

Early in the morning you may launch, but often the wind is from behind, and then it is a risk ("Launching with the wind from behind"). The last launch is at sunset. A flight that is still up then may fly on to its landing, and that ends the day.

## What stays the same

- **Midday:** today's flying, with the sun somewhere between noon and 2 PM and cloud base where it is now. The recorded test flights must come out exactly as before.
- **Competitions, cross-country and the other pilots** stay on Midday, so results still compare.
- **Freestyle and aerotow** stay on Midday at first.
- **Henson's Gap** stays on Midday. The same day can come there later, with its own sun and shadow map.
- **Scores:** full-day flights get their own best list, because a glass-off flight and a midday flight don't compare.

The real weather option (SOS-61) can later feed real hourly numbers into the same clock.

## What it costs

The weather itself is cheap: a few numbers looked up as the clock moves. The cost is in the light. These are estimates until each step is measured.

| Part | How it works | Computer | Phone |
| --- | --- | --- | --- |
| Sky, haze and light colors | The light is set for each picture, and the sky's colors are worked out for every dot of it (built, Builds 521 and 538) | Next to nothing | A small shader for the part of the picture that is sky |
| Mountain shadows on the ground | One map holds, for each spot, what stands between it and the sun in the morning and in the afternoon: how high, and how far off. Everything that is drawn looks itself up, corner by corner. The map is worked out when the first Full day of a visit begins (built, Build 526) | Half a second of work, spread over the first pictures; 5 MB on the graphics chip | The same. Nothing more to download. Drawing takes a few percent longer in the test tool, which has no graphics chip; a real phone still has to tell |
| Cloud shadows | As today, but they stretch and slide away from the clouds as the sun sinks | No change | None, as today |
| Valley fog | A map of where it lies and how high, painted anew as the clock moves (2 ms). Everything that is drawn adds up the fog in front of it in 4 to 14 steps (built, Build 533) | While there is fog, a picture on High takes about a fifth longer in the test tool, which has no graphics chip. Nothing after 10:42 AM | The same share, in 4 steps |
| Far country on Max | Painted once with the shadows in it, and again bit by bit whenever the sun has moved 1.5 degrees: 16 blocks of 128 x 128 dots a picture, all 2,720 in about 3 s (built, Build 535) | The heaviest part, Max only: while you wait on top it paints about a quarter of the time, in the air once in 6 minutes. 64 MB more on the graphics card | Not on phones |

Phones get the same weather, hours and buttons, without cloud shadows.

**The riskiest part is the mountain shadows.** The ground near launch, the far ground, the trees, the houses and the far country on Max all have to change together, or the shadows won't match. So everything asks one map, with the same sun that moves the clouds' shadows. The map avoids working the shadows out again and again, which a phone could not do.

## The build, step by step

Each step is one build on dev that can be flown before the next one starts. Midday must stay exactly the same after every step.

| Step | What you will see | How it is tested |
| --- | --- | --- |
| 1. The clock | Nothing new in the game. A time slider on the DEV screen shows the day's numbers | The recorded flights match to the last digit, and the numbers match this plan at every hour |
| 2. Set-up area | You start at the edge beside the ramp, the clock runs, the button speeds it up, and you go to the ramp. An hour after landing you are back on top, until the day is over. Display gliders moved | Pictures from the spot on every graphics level, and buttons on touch, keys and controller |
| 3. Sun and sky | Sunrise behind you, sunset over Sand Mountain, and the colors in between | Pictures at eight hours on every graphics level |
| 4. Mountain shadows (**riskiest**) | Lookout's shadow slides off the valley in the morning, and Sand Mountain's comes across it in the evening | The times the sun reaches launch, the slopes and the landing field match the worked-out ones. Frame times before and after |
| 5. Max | The far country follows the sun on Max | Pictures at eight hours, frame times while it repaints |
| 6. Wind | Night wind, the day wind building, and a rough landing field from 2 to 4 | Wind at launch and at the landing field for all five picks, and test launches and landings by the hour |
| 7. Thermals and clouds | First clouds at 11:30, the base climbing, and lift dying by 5 | An autopilot's climbs by the hour: none before 11, today's at 2, few at 5 |
| 8. Glass-off | Smooth lift along the ridge after 6 | All three gliders about hold their height on the ridge at 6:45, with None and with Medium wind |
| 9. Fog | The full valley at 7, burning off by 10. On Lookout it climbs the slope and goes last from the hollows and under the cliffs | Pictures every half hour, frame times on the ramp |
| 10. Phones and finish | The same day on a phone at a steady rate | Frame rates on a real phone, which only a person can read |

Step 1 changes nothing you can feel, and everything else hangs on it. From step 2 on, every new piece can be judged by standing at the cliff and running the day.

## For whoever builds it

Read on dev at Build 512.

- In production since Build 567r. The Arcade has no part in any of it (docs/DESIGN-NOTES.md): never change a file it loads for this.
- **The mode** is src/modes/full-day.js (its rules and what is saved) and src/ui/setup-area.js (the place, its buttons, and the clock's pace). `SW.day.on` says whether a Full day is under way. `npm run full-day` plays one through; tests/playtest/full-day.cjs takes its pictures.
- **The light** is src/render/day-light.js: its curves `BY_HOUR` hold the colors as shares of midday's light, so 1 is today's look. `SW.dayLight.now` is that light while a Full day is on and null otherwise. When the day ends, `E.setAtmosphere` puts the world's own light back, to the last digit. Ultra and Max take it in core.js, `light()`: `uSunK` and `uSkyK` are sunlight and skylight against midday's, `uDusk` the warm band along the horizon. tests/playtest/day-light.cjs draws the same view at every hour.
- **The sky** is src/render/day-sky.js on phones, Low and High, and the dome in src/render/ultra/core.js on Ultra and Max. Both take the twilight (the rose light, the belt opposite the sun, the earth's shadow) from `TWILIGHT` in day-sky.js; its colors and hours are `rose` and `blush` in `BY_HOUR` in day-light.js.
- **Dawn and dusk:** `SW.day.DAWN` and `DUSK` are where the clock begins and ends, `SUNRISE` and `SUNSET` where the sun does.
- **The sun's disc** goes below the horizon (`SW.dayLight.disc`). The light itself never comes from lower than half a degree (`LOWEST` in day-light.js).
- **Two suns:** `E.SUN_DIR` moves with the clock. `E.PAINT_SUN` stays at midday, and everything painted once is painted with it: the ground's colors, and the far country on Max in a midday flight. The midday shadows that sunVis bakes into the ground stay there: the midday sun is so high that they cover 18 of 24,000 points round launch, and no tree.
- **The clock** is src/sim/day.js, which turns the time of day into the numbers above. In Midday it returns today's constants and draws no random numbers, because the order of the draws decides where the thermals are.
- **Glass-off** (built): `glassOff` in src/sim/day-lift.js, added in setLift of lookout.js. `GLASS` holds its strength, its swells, how far out and how high it reaches; `glass` in day.js its hours, and `sunLeaves` works out from the land when the sun goes off the face at places 300 m apart. It counts as ridge lift, so nothing takes it for a thermal, and hawks hang in it along the ridge. A test pilot who flies up and down without looking for the good stretches about holds height at 6:45 PM without any wind, and gets about 600 ft over launch at the most in 40 minutes.
- **Thermals and clouds** (built): src/sim/day-lift.js. Every thermal gets its turn in a line when the flight's thermals are laid out (`deal`, from rollThermals in lookout.js and roll in valley-thermals.js): `starts`, by the heat of a 10 AM sun and how far it is from Lookout, and `stops`, by a 5 PM sun. `places` in day.js is how far along the line they work, `cover` how far along they have a cloud. The strengths and the cycles are those of midday, times `strength`. `npm run day-lift` measures it.
- **Cloud base** (built) is `SW.day.now.base`, read live; `SW.CLOUD.base` is midday's. The wind's own profile still goes by midday's base.
- **Edges** (built): SW.liftDbg.edge says how close to a thermal's edge the glider is, and wind.js adds `EDGE.rough` in day-lift.js for what the edges have over the open air. The owner asked for more turbulence in the first thermals. Half as rough again as today's edges, as first planned, could not be felt, because today's are nearly smooth; so it is a good deal rougher, on every wind pick.
- **Wind** (built): src/sim/day-wind.js. `windAt(y)` in wind.js gives the pick's share of the hour at a height, `windHere(P)` adds the night wind, which lies on slopes only: ask that one for a place. The landing field's own share is the curve `valley` in day.js, its roughness `field`, everybody else's `gusts`. Where you stand on the ramp goes by the wind of the hour (`stepUp`). `npm run day-wind` measures it.
- **Shadows:** src/world/hill-shadows.js works out the map from the game's three height grids, and src/render/hill-shade.js has every lit material read it, through the pieces that three.js builds its shaders from. A shader that reads the sun's lamp itself has to multiply it by `swHill()`. What is not lit at all (the grass on High, coloured by `lightGrass` in day-light.js) asks `SW.hillShade.at(x, y, z)`. The sun reaches the landing field at about 8:10 AM and leaves it at about 7:20 PM; it comes over the brow onto the face between 8:20 and 8:55.
- **Fog** (built): src/render/valley-fog.js. `paint` writes the map (how much, how high, how sunlit), `swValleyFog` in the shaders reads it, On phones, Low and High it is a piece of the haze every material has; three.js does not tell every kind of material where the camera is, so that piece works it out from `viewMatrix`. Ultra and Max do it once for the whole picture in src/render/ultra/fog.js. `FOG`, `CLEAR`, `CLING` and `BY_WIND` hold its numbers, `fog` in day.js its thickness by the hour. `npm run day-fog` measures it.
- **Max's far country** (built): `moveSun` in src/render/ultra/country.js moves the painted sun on and `fill` paints the blocks that still have the old one. The paint itself (country-photo.js) has a second form for a Full day (`#define DAY`): the hills' shadows are left out, because hill-shade.js adds them, and level ground gets what the midday sun gives it, because `uSunK.w` makes it less.
- **Low sun on the land:** the lamp gets stronger as the sun sinks (`CATCH` in day-light.js), because real grass and woods stand up into the light while the game's ground is flat, and the ground loses its shine (`SHINE` in hill-shade.js), which toward a low sun looked like wet sand.
- **Low sun and shadows:** cloud shadows and the Max paint divide by the sun's height, so both need a floor near sunrise and sunset. The cloud shadows have one since step 3, and they fade between 30 and 6 degrees.

## Sources

- [Lookout Mountain Flight Park: conditions](https://flylookout.com/conditions/) and [mountain launch guide](https://flylookout.com/mountain-launch-guide/)
- [National Weather Service: mountain and valley fog](https://www.weather.gov/safety/fog-mountain-valley)
- [National Weather Service Spokane: how a valley fog broke up](https://www.weather.gov/otx/Valley_Fog_Breakup-June132001) and [fog guide](https://www.weather.gov/media/zhu/ZHU_Training_Page/fog_stuff/fog_guide/fog.pdf)
- [Whiteman: how the still morning air of mountain valleys breaks up (1982)](https://www.osti.gov/biblio/6726340)
- Fog at Lookout: [from the top, looking east](https://noaa.gov/media/30617), [September 2011](https://www.timesfreepress.com/news/2011/sep/28/snapshot-fog-fills-tennessee-valley-morning/), [Point Park in fog, 2017](https://photocontest.smithsonianmag.com/photocontest/detail/sunrise-through-fog-a-top-lookout-mountain), [the battle of 1863](https://essentialcivilwarcurriculum.com/the-battle-of-lookout-mountain.html)
- [Winds on Big Southern Butte, Idaho (2015)](https://acp.copernicus.org/articles/15/3785/2015/acp-15-3785-2015.pdf)
- [Zardi and Whiteman: mountain winds through the day](https://home.chpc.utah.edu/~whiteman/homepage/articles/ZardiWhiteman_2012.pdf) (downslope wind of 2 to 9 mph)
- [Fair-weather clouds in Oklahoma (2008)](https://www.pnnl.gov/publications/temporal-variability-fair-weather-cumulus-statistics-acrf-sgp-site)
- [USHPA: flavors of thermals](https://www.ushpa.org/page/thermal-flavors-article.aspx) and [glossary](https://ushpa.org/page/free-flight-glossary)
- [NOAA: thermals, slides (2014)](https://esrl.noaa.gov/csl/staff/wayne.m.angevine/wayne.m.angevine.presentations/thermals_2014.pdf)
- [Average weather in Chattanooga](https://weatherspark.com/y/15110/Average-Weather-in-Chattanooga-Tennessee-United-States-Year-Round)
