# Daily flying, the Daily comp and the Wingman Weekend

Three flight types at Lookout that fly a whole day from 6:40 AM to 8:20 PM, on the clock and weather of [FULL-DAY.md](FULL-DAY.md). In production since Build 567r. Daily flying is a flight type of CUSTOM FLIGHT; the Daily comp and the Wingman Weekend start from the COMPETITION page only.

## The rules

| | Daily flying | Daily comp |
| --- | --- | --- |
| Length | One day | Five days in a row |
| Against | Your own best days | Five other pilots |
| What counts | Time in the air, height and points | Time in the air and height |
| Flights a day | As many as fit | As many as fit |

| How a flight ends | Back on top |
| --- | --- |
| Landing, or a crash that breaks nothing | 1 hour later |
| One broken tube (a downtube or the base tube) | 4 hours later, in place of the 1 |
| Hitting a tree, whatever breaks | The day is over |
| Broken control frame, destroyed glider, or an injury | The day is over |

- A repair that would last past dusk ends the day too.
- In the comp the glider is mended overnight: whatever ended a day, you fly the next.
- A crash into the ground that the other competitions call an injury does not end the day by itself; what broke decides. Only a flight whose results say INJURED does.

## The wind

Each day draws a speed from a bell curve: 8 mph in the middle, 4 mph standard deviation, never over 20 (`WIND` in `src/modes/full-day.js`). It is the average at launch from 2 to 4 PM.

| Day | Mph | Share of days |
| --- | --- | --- |
| Calm | under 2.4 | 8% |
| Weak | 2.4 to 6.4 | 26% |
| Medium | 6.4 to 9.6 | 32% |
| High | 9.6 to 14 | 29% |
| Very strong | over 14 | 5% |

The game's air has five wind levels. A day is flown on the nearest one, and `SW.day.blow` makes that level's wind as much stronger or weaker as the day's own speed asks for.

How that wind turns during the day, and whether the clouds over-develop, is a plan that the day draws with its speed ([FULL-DAY.md](FULL-DAY.md), "No two days alike"). It goes for all three flight types and for career mode's days, but not for its school days.

## The analyses

- **Each flight:** ANALYSIS on its results screen, and later from the button beside it in the day's table.
- **The day:** DAY ANALYSIS at the end lays all flights over each other, each from its launch and in its own color, on the map and on the timeline (`openDay` in `src/ui/analysis.js`). Tap a flight to see it alone.
- Tracks are kept until the next day starts.

## The comp's points

Each day the most time in the air is worth 1,000 points and the most height over launch 1,000. Everybody else gets their share of that. The most points after day 5 wins; the end also names who had the most time in the air and who got highest.

## The five other pilots

MARA, LIA, NINA, PAULA and SUKI: every other one of the ten pilots of the cross-country competitions, with the same skills, styles and good and bad days (`PILOTS` in `src/modes/rivals.js`). They fly copies of your glider.

- **They are in the sky with you.** They launch off the ramp, circle in the thermals, soar the ridge, use the glass-off and land, flown by the cross-country pilots' own code in the air that you fly in. `R.free` in rivals.js marks what differs without a task: they stay near launch, keep the landing field in reach, and never go further behind the edge than a quarter of their height over launch.
- **They keep your rules:** an hour between flights, four for a broken tube, and trees, an injury or a worse crash end their day.
- **They keep your clock.** In the air it runs in real time. On top it runs as fast as the day does. While you look at your results they fly on behind the screen, so that they are an hour further when you are back on top.
- **When you end a day,** they fly the rest of it before the results show. The button shows their clock meanwhile. A whole day takes a computer about 5 seconds; a phone needs longer (not measured on a real one).
- A flight you leave from the pause menu never happened for them either.

- **On the ridge** they stay only while it carries them: sinking, with less than 60 m under them, they leave for the landing field (`OFF_RIDGE` in rivals.js).

What they got out of a day before that rule (Build 563), in hours in the air (4 to 5 days each, Sport 3, measured with the test tool):

| Pilot | 8 mph | 12 mph | 17 mph |
| --- | --- | --- | --- |
| MARA | 5.4 | 4.6 | 6.6 |
| LIA | 5.6 | 5.8 | 6.4 |
| NINA | 5.2 | 5.0 | 5.6 |
| PAULA | 3.4 | 4.1 | 5.4 |
| SUKI | 2.9 | 2.4 | 5.7 |

On very strong days the weaker ones often end in the trees. Their day (when they launch, what is kept) is `src/modes/day-rivals.js`.

`npm run daily` checks all of this.

## Pilots on the grass

On about half the days of Daily flying one to three pilots stand at the set-up area (`src/ui/setup-pilots.js`), at Lookout and at Henson's Gap. A press on one brings up two short pages: something of their own, another thing each time, and then the wind now, where the lift is (the strongest working thermal near launch, the ridge or the glass-off) and when they mean to fly, in the words of that pilot (`src/ui/setup-pilot-words.js`: ten characters). Who is there goes by the day's weather report, so it does not change when you leave and come back. In career mode they are pilots of the day's crew, there only while they stand on top; outside it they have an hour of their own and then they are gone. A Daily comp, a Wingman Weekend and a school day have none. They stand where the world's `setup.pilots` says; you can walk up to them but not through them.

## The Wingman Weekend

Three days in a row against all ten pilots (Build 541). The days, the wind, the clock and what a crash costs are those above. What differs:

- **Only the best flight of the day counts,** yours and theirs. A flight is worth up to 100 points, so a perfect weekend is 300. The winner has the most points over the three days; on a tie the better landings decide, then the longer time in the air.
- **In career mode** the first weekend comes after 30 flights. The next can begin 4 days after the last one ended while the competitions don't take you yet, 10 days after that (`WEEKEND_EVERY`). Every pilot gets XC recognition by place, with or without points (`WEEKEND_REC`, both in `src/modes/career.js`).
- **You keep your glider** from your first flight to the end of the weekend. The Litespeed RX does not fly. Total it and your weekend is over: your points so far count, and the others fly the days that are left. In career mode the school lends you its Falcon when yours is totaled, or broken or torn and you can’t pay to mend it (SHOP); the others then fly what you fly, and the school’s can’t be totaled: its worst crash breaks the control frame, which is mended for free.

| | Falcon | Sport 3 |
| --- | --- | --- |
| Flying, up to 60 | 1 point for every full minute in the air | A sport class task: every turnpoint, and goal, is worth the same share of 60 (12 or 15 points) |
| Landing, up to 40 | The same for both: see below | |

| Where you land | Points |
| --- | --- |
| Bullseye (within 1.76 m) | 40 |
| 2nd ring (4.4 m) | 30 |
| 3rd ring (7.92 m) | 20 |
| Outer ring (11.43 m) | 10 |
| Anywhere else, safely | 5 |
| A crash | 0 |

- An injury scores nothing for the whole flight. After any other crash the points for the flying stay.
- **The task** is another one each day, drawn when the weekend begins from the seven that the 7-day sport competition flies. Its start is open as soon as you are off the ramp. Turnpoints count in their order. There are no points for speed.
- **The others launch when you do.** At the set-up area their gliders stand on the grass (Build 710). While you stand on the ramp they stand in line behind it, along the kerb into the set-up area. The first begins to run 5 seconds after you, then one every 5 seconds. They go again each time you go; only a pilot who is still in the air, mends a tube or is out for the day stays behind. When the day's wind is from behind or strong across they all stay on top, whatever you do.
- **A day you end without flying** scores 0. The others then fly one flight at 2 PM, or at the nearest hour with a wind they can launch in.
- **The end:** gold, silver and bronze for the best three, each trophy a design of its own (`src/ui/trophies.js`). MY BESTS keeps those you win.

The points are in `src/modes/wingman.js`. How good the others are (one flight each at 2 PM, 6 days for each wind, measured with the test tool):

| | Falcon, 5 mph | Falcon, 8 mph | Sport 3, 8 mph | Sport 3, 12 mph |
| --- | --- | --- | --- | --- |
| The best of the ten | 72 | 78 | 69 | 72 |

Which of them that is changes from day to day. At noon and in the morning they score less, as you do.

`npm run wingman` checks all of this.
