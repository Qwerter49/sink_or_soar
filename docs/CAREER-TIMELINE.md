# Career timeline: who says what, and when

Every dialog and card of career mode, for the three ways to start: a new pilot, I'M AN H2 and I'M SOARING RATED. Asked for by the owner on 2027-01-01; checked against the code at Build 803. Keep it true: a new or moved card changes its row here.

The words are in `src/ui/talk-words.js` (in the air: `flight()` there; rivals: `src/ui/rival-words.js`; boards: `src/ui/chalk-talk.js`). When a card is due: `CARDS`, `ALPS_CARDS`, `RIO_CARDS` in `src/modes/career.js`, and `src/modes/career-weather.js`. Where it waits: `SPOTS` in `src/ui/van-home.js`.

Rules for a new card (the owner): never a pile before a flight or on waking; one card, at the thing it is about or at the moment it matters; in the air small and without a pause.

## The first evening

| Who   | Card                 | When                          | Where            | What                                                                                                                                | New pilot | H2  | Soaring rated |
| ----- | -------------------- | ----------------------------- | ---------------- | ----------------------------------------------------------------------------------------------------------------------------------- | --------- | --- | ------------- |
| Dusty | The great flying day | A new career, after your name | Lookout, a scene | Hello, look up: the stunt pilot loops, and you fly him. You wake in your van and pick TO THE HILLS, I’M AN H2 or I’M SOARING RATED. | yes       | yes | yes           |

## School: the hills and flights 1 to 4

| Who   | Card                            | When                                                                                            | Where                     | What                                                                     | New pilot    | H2                          | Soaring rated               |
| ----- | ------------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------- | ------------------------------------------------------------------------ | ------------ | --------------------------- | --------------------------- |
| Dusty | Welcome                         | First morning, 7 AM                                                                             | Full card, 2 pages        | Lessons cost money, but there is work.                                   | yes          | no                          | no                          |
| Dusty | Before each of the five lessons | The first time you come to it                                                                   | Full card, 1 to 4 pages   | Bar, launch, flare; turns; the S turn.                                   | yes          | no                          | no                          |
| Game  | Your controls                   | First time on the ramp                                                                          | Small card                | What run, pull in, turn and flare are on your phone, keys or controller. | at the hills | first mountain launch (new) | first mountain launch (new) |
| Dusty | H1                              | First lesson passed                                                                             | Full card, 2 pages        | You landed on your feet. Next: the big hill.                             | yes          | no                          | no                          |
| Dusty | H2                              | Fifth lesson passed                                                                             | Full card, 2 pages        | Tomorrow the mountain. Then a night.                                     | yes          | no                          | no                          |
| Dusty | Talk in the air                 | Flight 1: launch, downwind, base, final. Flight 2: your own approach. Flight 3: the box pattern | Small tip, flight goes on | Who has the bar and where to turn.                                       | yes          | no                          | no                          |
| Dusty | The next school flight          | Before flights 2 to 4                                                                           | Full card, 1 page         | Which glider, upright or prone, and the job.                             | yes          | no                          | no                          |
| Dusty | After a bad landing             | Flights 1 to 10, each kind once                                                                 | After the results, 1 page | Tree, crash, belly flop, wheels or outside the field.                    | yes          | yes                         | no                          |
| Dusty | Your first Falcon               | School flights done                                                                             | Van: GLIDER & GEAR        | A free, worn Falcon.                                                     | flight 5     | first morning               | no                          |

## Life in the van: flights 5 to 20

| Who    | Card                       | When                                                            | Where                         | What                                                                                             | New pilot                   | H2                        | Soaring rated             |
| ------ | -------------------------- | --------------------------------------------------------------- | ----------------------------- | ------------------------------------------------------------------------------------------------ | --------------------------- | ------------------------- | ------------------------- |
| Dusty  | Nice van                   | First morning in the van                                        | As you wake, 1 page           | What the van is. With a rating also: how a day runs, and that red dots are tips.                 | flight 5                    | first morning (new words) | first morning (new words) |
| Dusty  | When to fly                | First time at the radio                                         | Van: WEATHER                  | Your launch hours and wind. With a rating also: how the day’s air changes, and SPEED UP THE DAY. | flight 5                    | first morning (new words) | first morning (new words) |
| Dusty  | Tasks                      | First time at the notebook                                      | Van: TASKS & LOGBOOK          | What tasks give you, and how comps open.                                                         | no                          | first morning (new)       | first morning (new)       |
| Dusty  | Energy and the night       | First time at the bed                                           | Van: SLEEP                    | What takes energy, what gives it back, and how a day ends.                                       | no                          | first morning (new)       | first morning (new)       |
| Dusty  | Lookout on the chalk board | First time out of the door                                      | Chalk board, 5 pages, SKIP    | Ramp, lift, sink behind the edge, landing field.                                                 | only if you ask: CHALK TALK | first morning (new)       | first morning (new)       |
| Dusty  | Who flies?                 | Flights 5 to 10, once                                           | As you step out               | Want the bar from launch to landing?                                                             | yes                         | no                        | no                        |
| Jordan | Hello from the tug         | From flight 6                                                   | At AEROTOW                    | Only what you climb after the release counts.                                                    | yes                         | yes                       | yes (was lost)            |
| Jordan | The first tow              | Before your first tow, then a word after tows 1 to 3            | Full card, 7 pages            | Cart, following the tug, turns, release.                                                         | yes                         | yes                       | yes                       |
| Willie | A sponsor                  | First flight of 5 minutes, your own flying, landed on your feet | After the results, 2 pages    | A glider maker pays you to fly its wings.                                                        | yes                         | yes                       | yes                       |
| Dusty  | Light crosswind            | From flight 6                                                   | As you wake, then at the door | Hold that wing low, run straight.                                                                | yes                         | yes                       | no                        |
| Dusty  | Glass-off                  | From flight 9                                                   | As you wake, then at the door | Smooth evening lift. You keep the bar.                                                           | yes                         | yes                       | no                        |
| Dusty  | Ridge lift                 | From flight 11, with a rating of soaring the first ridge day    | As you wake, then at the door | Fly along the face, turn away from the hill, who gives way.                                      | yes                         | yes                       | yes                       |
| Dusty  | First thermals             | From flight 13                                                  | As you wake, then at the door | Feel a wing lift, turn toward it.                                                                | yes                         | yes                       | no                        |
| Dusty  | A bumpier day              | From flight 17                                                  | As you wake, then at the door | Extra speed, level before the flare.                                                             | yes                         | yes                       | no                        |
| Dusty  | Ten flights                | 10 flights                                                      | Van: TASKS & LOGBOOK          | Longer hours, more wind, buy a harness.                                                          | yes                         | yes                       | no                        |
| Dusty  | Looking for thermals       | 12 flights                                                      | Van: WEATHER                  | Clouds and birds; no climbing over the ridge without a parachute.                                | yes                         | yes                       | no                        |
| Joe    | The aerobatics crew        | 12 flights. Soaring rated: after 2 flights of your own          | Van: TASKS & LOGBOOK          | How a wingover goes, and your first one as a task.                                               | yes                         | yes                       | flight 28 (was lost)      |
| Joe    | The monkey bar             | Three wingovers in one flight                                   | Van: TASKS & LOGBOOK          | Feet on the base bar.                                                                            | yes                         | yes                       | yes                       |
| Dusty  | Get a vario                | 15 flights, if you have none                                    | Van: GLIDER & GEAR            | It beeps when you go up.                                                                         | yes                         | yes                       | no                        |
| Dusty  | You landed out             | First landing outside the field, until Greg’s talk              | After the results, 2 pages    | Strange fields hide wires. Stay in reach of home.                                                | yes                         | yes                       | yes                       |

## Open skies: flight 21 on

| Who            | Card                    | When                                                   | Where                                   | What                                                                   | New pilot | H2  | Soaring rated |
| -------------- | ----------------------- | ------------------------------------------------------ | --------------------------------------- | ---------------------------------------------------------------------- | --------- | --- | ------------- |
| Dusty          | Twenty flights          | 20 flights                                             | Van: TASKS & LOGBOOK                    | No more limits. All tasks are open.                                    | yes       | yes | no            |
| Greg           | Henson’s Gap            | 20 flights and $100. His board on your first day there | Van: WHERE TO FLY, then the chalk board | Wind, lift, field and power lines there.                               | yes       | yes | first morning |
| Dusty          | Sport 3 and Gecko       | 25 flights and 3 hours in the air                      | Van: PHONE                              | More wing than a Falcon is for sale.                                   | yes       | yes | first morning |
| Willie         | Wingman Weekend         | 30 flights                                             | Van: PHONE                              | Three days, ten other pilots, and Roxy as your mentor.                 | yes       | yes | yes           |
| Roxy           | The weekend’s plan      | Each day of a Wingman Weekend, and after each flight   | Van: on waking and at the radio         | When she would fly, and what she saw.                                  | yes       | yes | yes           |
| Greg           | Cross-country           | 180 XC recognition, not before 20 flights              | Van: TASKS & LOGBOOK                    | Landing out costs nothing from now on. First goal: the training hills. | yes       | yes | yes           |
| Willie         | The Tour                | After Greg’s talk                                      | Van: PHONE                              | The comps are open to you.                                             | yes       | yes | yes           |
| The six rivals | Hello, bets and teasing | First morning of a comp, and after its days            | On the comp’s pages                     | One line at a time.                                                    | yes       | yes | yes           |
| Joe            | Well done               | Aerobatics tasks done, after you met him               | After the results                       | The crew saw that.                                                     | yes       | yes | yes           |

## Far away and far along

| Who   | Card                            | When                                                                                                          | Where                 | What                                  | New pilot | H2  | Soaring rated |
| ----- | ------------------------------- | ------------------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------- | --------- | --- | ------------- |
| Dusty | A postcard from Rio (DEV only)  | 5 flights on a Sport 3 or Gecko                                                                               | Van: WHERE TO FLY     | Bia invites you; $200.                | yes       | yes | yes           |
| Bia   | Rio (DEV only)                  | Board on arrival, Christ Run once Rocinha is flown, and after it                                              | Chalk board and cards | Ramp, beach, and her big flight.      | yes       | yes | yes           |
| Dusty | A postcard from Moab (DEV only) | The first flight on a Litespeed or T3, 8 on a Gecko or 16 on a Sport 3                                        | Van: WHERE TO FLY     | Cody invites you; $150. No Falcons.   | yes       | yes | yes           |
| Cody  | Moab (DEV only)                 | Board on arrival, and after the flight to town                                                                | Chalk board and card  | The cliff, the two fields; well done. | yes       | yes | yes           |
| Dusty | Hill instructor                 | 50 flights and 10 hours                                                                                       | Van: WORK             | Better pay for days and work.         | yes       | yes | yes           |
| Greg  | A postcard from Switzerland     | 10 flights after your first Sport 3 or Gecko, and 5 at Henson’s Gap                                           | Van: WHERE TO FLY     | Lena invites you; $300.               | yes       | yes | yes           |
| Lena  | The Swiss Alps                  | Board at each launch. Mürren: 2 Alpine tasks, Männlichen: 5, Schilthorn: 14 places, the Jungfrau Cup: 8 tasks | Chalk board and cards | The next launch, then the Cup.        | yes       | yes | yes           |
| Greg  | Open class gliders              | 75 flights and 15 hours                                                                                       | Van: PHONE            | The Litespeed and T3 are for sale.    | yes       | yes | yes           |

## What a rated start skips

`skipSchool` and `rateSoaring` in `src/modes/career.js` mark cards as heard. `ratedNew` is the first five flights after that: the van's extra cards (`dayTasks`, `dayRest`), the other words of `van` and `daily`, Lookout's board at the door and the controls card on the ramp all hang on it. Careers from before get them too while they are that new, and nothing else changes for them.

|                        | Card                                                     | Who skips it  | Why                                                                                                |
| ---------------------- | -------------------------------------------------------- | ------------- | -------------------------------------------------------------------------------------------------- |
| Needed now             | How a day in the van works                               | both          | Only school pilots grew into it. Now one card as you wake, and one at each thing.                  |
| Needed now             | Your controls                                            | both          | They were only shown at the training hills. Now on your first mountain launch.                     |
| Needed now             | Where the landing field is                               | both          | Dusty shows it in the air on the school flights. Now his chalk board, the first time you step out. |
| Needed now             | Launch hours and weather                                 | both          | They had one line. Now the whole day’s rhythm, in the radio’s card.                                |
| Needed now             | Tasks, energy, ending the day                            | both          | Nobody explained these. Now at the notebook and the bed.                                           |
| Later, when it matters | Jordan’s hello                                           | soaring rated | It was marked as heard. Now it waits at AEROTOW.                                                   |
| Later, when it matters | Joe and the aerobatics crew                              | soaring rated | It was marked as heard, and Joe later spoke as if you knew him. Now he comes after two flights.    |
| Later, when it matters | The rules on the ridge                                   | soaring rated | Comes by itself on the first ridge day.                                                            |
| Later, when it matters | The five weather days                                    | H2            | They come in order from flight 6, as for a new pilot.                                              |
| Later, when it matters | First Falcon, ten flights, vario, twenty flights         | H2            | They come at their normal flights.                                                                 |
| Fine to skip           | Welcome, five lessons, H1 and H2                         | both          | That is what the rating stands for.                                                                |
| Fine to skip           | The guided flights and WHO FLIES?                        | both          | You asked for that: a rated pilot flies it all.                                                    |
| Fine to skip           | The five weather days                                    | soaring rated | Already flown in that log. Each needs a beginner’s limits to make sense.                           |
| Fine to skip           | Ten flights, looking for thermals, vario, twenty flights | soaring rated | Limits that are over, and gear you start with.                                                     |
| Fine to skip           | The free Falcon                                          | soaring rated | You start on a used one.                                                                           |

## Faults in the order, fixed in Build 803

- An H2 was told on the ramp “Then I’ll fly us to the field”, although the whole flight is theirs. That tip is gone for them.
- Willie brought your sponsor long before he said who he is. Now he says it the first time you meet.
- Joe could praise your wingovers before he had said hello.
- Greg could send you to the training hills before flight 21, when that task opens. Willie’s invitation now waits for Greg.
- Several DEV jumps marked cards as heard that were not due yet: Rio’s postcard, hill instructor, open class. Most steps of the PLAYTEST list did the same with Greg, Joe and the Alps. All are corrected in one place.

`unhear()` in `src/modes/career.js` takes back what a DEV jump or a PLAYTEST step marked as heard before it was due.

## Open, for the owner

- Should new pilots get the tasks and bed cards too? They never hear about energy or ending the day either. I kept it to rated pilots, because you found their van too talkative.
- Is 10 to 15 flights too crowded? Ten flights, thermals, Joe and the vario come within six flights, on top of a weather day. They could be spread out to 20.
- Should new pilots see Lookout’s chalk board once? Today only CHALK TALK on the map shows it to them.
- Sport 3 on the first morning? A soaring rated pilot hears that it is for sale with $145 in hand. It could wait a few days.
