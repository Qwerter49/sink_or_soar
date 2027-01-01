# The Tour: the end game of career mode

Asked for by the owner on 2026-12-31: competitions with personalities, dialog, rivalries and smack talk, running scores from comp to comp, comps of 1 to 7 days, a "next season" when you are too far behind to have fun, and Florida and the Alps as the longer, harder and higher rated comps. Live since v1.1.0, behind `SW_FEATURES.tour`.

| Step | State |
| --- | --- |
| 1. The season, the six rivals, their words, bets, NEXT SEASON; comps at Lookout, Henson's Gap and in Florida | Build 735 |
| 2. The Jungfrau Cup of the Alps trip (docs/ALPS-TRIP.md) counts for the season, with the six rivals in it | Build 735 |

## A season

`STOPS` in `src/modes/tour.js`. A comp waits for you: none is missed. The next can begin three days after the last. The sport and the open class each have their own season.

Since Build 739 the seasons are short, as the owner asked. Until then both classes had six comps and 19 days.

| Sport class | Where | Days | To enter | Prizes | Points |
| --- | --- | --- | --- | --- | --- |
| Season Opener | Lookout | 1 | $50 | $300 / 150 / 75 | x 1 |
| Two Day Sprint | Henson's Gap | 2 | $150 | $500 / 250 / 125 | x 1.25 |
| Green Swamp Open | Florida | 3 | $350 | $1,400 / 700 / 350 | x 2 |

| Open class | Where | Days | To enter | Prizes | Points |
| --- | --- | --- | --- | --- | --- |
| One Day Shootout | Henson's Gap | 1 | $100 | $300 / 150 / 75 | x 1 |
| Green Swamp Open | Florida | 3 | $350 | $1,400 / 700 / 350 | x 2 |
| Tour Final | Lookout | 7 | $600 | $2,500 / 1,250 / 600 | x 3 |

| Either | Where | Days | To enter | Prizes | Points |
| --- | --- | --- | --- | --- | --- |
| Jungfrau Cup | the Swiss Alps | 3 | $100, and the $300 trip | $1,500 / 750 / 400 | x 3.5 |

A place pays 100, 80, 66, 55 ... Tour points times the comp's number. The first three of a season get $600, $300 and $150 in the sport class, and $1,200, $600 and $300 in the open one. A sport season costs $550 to enter and pays $2,800 if you win all of it; an open one $1,050 and $5,400. That is about as much for each day as before. Recognition is that of the old five-day comp (`FULL_COMP`), scaled by the days.

How long a season takes with the days between, from the career simulation (made-up players, not measured ones):

| Player | Open season before | Open season now | Sport season now | Finish a sport season before moving up |
| --- | --- | --- | --- | --- |
| Casual | 33 hours | 14 | 12 | 3% |
| Average | 17 | 8 | 6 | 85% |
| Strong | 13 | 7 | 6 | all |

A save in the middle of a longer season goes on with the last comp of the short one.

NEXT SEASON, at the bottom of the standings (two presses), ends a season between two comps: everybody is back at zero, records against the pilots stay. No champion's money for a season you cut short.

Without the Florida map (`SW_FEATURES.florida`) the Green Swamp Open is flown at Henson's Gap, under the name Three Day Open.

**The Jungfrau Cup** keeps its own rules, days and prizes (`src/modes/career-alps.js`). A Cup day is only the best soaring hours (Build 823, `CUP.hours`): noon to 4 PM, glider already set up, no wind over the back and no over-development. The season's other comps have no clock at all: every day of them is flown in the midday air, from the ramp, with no waiting and no set-up. It has no fixed place in the season: fly it any time while you are over there, and it pays Tour points once a season, the most of all comps. The six rivals fly in it beside Lena and three locals, who take no Tour points. If you don't go, nobody gets them, so a season without the trip is fair. There are no bets there, and their days are worked out by how good they are and flown to fit, as for everybody in that Cup.

## The pilots

All invented, first names only. What they say is about flying, never about looks, origin or anything personal.

| Pilot | Who | In the air |
| --- | --- | --- |
| Mara | The champion. Dry, never raises her voice | The best all round; careful when she leads |
| Jonas | Loud, sure of himself | At home on the ridge: stays low and fast along it |
| Lia | Teases, bets on everything | All or nothing: skips lift, glides far, sometimes too far |
| Theo | Runs the numbers, polite and merciless | Careful, climbs high, gets far |
| Nina | Shadows people | Shadows you in every comp, which costs her a little |
| Oskar | Has an excuse for everything | Fast or on the ground |

**When they talk** (the owner's rule: one card at a time, when it matters, no stacks before a flight, no repeats): one line on the page of a comp's first morning, or a bet there; one card after a day and after the comp; one line in the Cup's results of a day. If somebody else has something to say after a flight, the rivals keep quiet. The line said longest ago comes back last.

They fly every day for real, like you, on a glider of your class. Nothing pulls them back or ahead because of where you are. Three things change how they fly (`mood`, `skillOf`): a rival behind you on points flies bolder, a leader safer, and after each season you win they all get a little better, up to five times. If you leave a comp, your last days score nothing and theirs are worked out from their form.

**Rivalry** (`heat`, `vs`): passing each other, ending next to each other and bets make a rival; it cools with time. The hottest one is yours. Your record against each pilot is counted by comps.

**Bets**: before some comps one of them bets that they end in front of you: 5% of your money, $20 to $1,000, paid at once, double back.

## How strong they are

Flown without a player, 6 to 28 days each, so take it as a rough picture. Lookout, sport class, first season: Lia wins about 29% of the days, Mara 21%, Jonas and Nina 14% each. Henson's one-day comp: Jonas 44%, Mara 26%. Florida, sport class: Mara 44%, Jonas 22%, and most reach goal. Florida, open class (78 to 117 km): most land out, and the longest flight wins the day.

## What is where

- `src/modes/tour.js`: the season, points, money, rivalries, bets. Its header says which list to change for what.
- `src/ui/rival-words.js`: faces and every line they say.
- `src/ui/tour-ui.js`: the standings, the page before each comp day, and the summary after a day, a comp and in the Cup: short standings (`short()`), WHAT CHANGED and MONEY, on one page of the notebook. The full tables and the day's other news are on the pages after it.
- `src/modes/rivals.js`: how they fly; `towStep` starts them off tow at a site with only aerotow. `src/modes/xc.js`: the race starts 3 minutes after launch, 8 where you are towed.
- Saved in the career save (`s.tour`), so it goes with LINK A DEVICE.
- Test: `npm run tour`. To try: five entries in TEST CHANGES.
