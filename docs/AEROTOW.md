# Aerotow from the field

**Where (Build 818).** Lookout and Paradise Airsports only. The owner: "There should be no aero tow release option other than for devs anywhere but Lookout (and paradise)". `SW.towChoice` in `src/ui/menus.js` shows the LAUNCH choice and lets a remembered tow count; `hasTug` in `src/modes/full-day.js` is for whole days. The DEV screen's starts work everywhere.

**Mostly height (Build 816).** The owner: "Towing should be 80% pitch, 20% roll. Roll is too important currently". Before, a simulated pilot (0.3 s late, moves the bar only once off the place) spent 7 to 9% of the work on the bar on pitch, and every tow without roll ended in a lockout after 10 to 40 s. Now the rope keeps the wing at the tug's bank (`KEEP`) and takes the glider round the tug's turn from both sides (`TURN`), the air rolls it a little less, and pushes it up and down more and longer, 6.5 s at a time (`GUST.lift`, `GUST.liftS`, `HOLD_UP`).

| 60 tows each, light and strong wind | Before | Build 816 |
| --- | --- | --- |
| Share of the bar's work that is pitch | 7 to 9% | 72 to 86% |
| Pitch only, no roll: reaches the height | 0% | 98% |
| Farthest to a side, usual tow | 11 m | 3.5 m |
| Hands off: ends by | lockout, 27 to 38 s | too high or too low, 41 to 46 s |

(The numbers before are from 20 tows each.) Weight held to one side is still a lockout, and a full correction still saves it. Checked by `tests/aerotow.cjs`.

**The tow line in first person (Build 816).** The camera draws nothing closer than 30 cm on a phone, so the line stopped in the air before your eyes. The two legs, the ring and the first 3 m of the rope are now a round cord of 5 mm, tied a little lower than in the chase view so that it stays clear of your eyes (`SHOULDER.seen`), and drawn whole up to the eye (`CORD`, `makeLine`; `closeUp` in `src/render/own-body.js`). The old start in the air uses the same line.

**The button's words (Build 816).** On phones the button was blank until your height: light letters on light paper. It says RELEASE ROPE and how many feet are left, then RELEASE NOW in red. On the old start: ANY TIME.

**Release (Build 801).** A tap on the picture never lets go (`pictureTap` in `src/sim/aerotow.js`, asked by `src/input/devices.js`). The small RELEASE button does (`#btnRelease`, bottom middle), and Space or A on a controller. At the height the tug rocks its wings (`ROCK`: 0.35 rad to each side, 3.6 rad/s), its pilot holds the arm out, the screen says PRESS RELEASE every 3.5 s, the button turns red and the speed goes to 1x. Still on the rope 10 real seconds later (`STAY_S`, counted over the sim and game speed), the tug pilot lets go, some 150 ft higher. The owner (2027-01-01): "Tapping shouldn't auto release any time in the flight ... they shouldn't release you unless you stay on longer than 10 seconds after that". The old start in the air has the same button, without the signal.

**Speed (Build 790).** Once the glider is out of the field (30 m beyond its ends from the middle, and 30 m up; about 45 s into the tow at Lookout) the sim speed goes to 2x by itself. It drops to 1x while there is a warning, comes back after 3 s in place, and is 1x at the release. A speed the player picks stays. Numbers: `OUT` in `src/sim/aerotow.js`. A career tow needs no glider set-up: the glider goes on the cart ready.

**Released over the Jungfrau (DEV, Build 782; the Finsteraarhorn until Build 816).** DEV screen, ALPS SUMMIT: free flight and freestyle start at the release, 800 ft over the Jungfrau (4,158 m), heading for the Jungfraujoch, at towing speed, the tug turning away. No tow up. Numbers: `DROP` in `src/sim/aerotow.js`.

A plan and a guide for the aerotow that starts on a cart in Lookout's landing field. The owner's brief (2026-12-30): a higher detail Dragonfly; the launch in the
landing field in front of the pavilion, from the north or the south end by the wind; the glider on a cart behind the tug; wings level and the bar left alone
until the glider flies off the cart; then stay behind the tug (a lockout to the side is dangerous, too high or low disturbs the tug, and too far any way the tug
pilot lets go); a steady 900 ft a minute in a wide, slow circle to the left over the foothills or the side of the ridge; a wave of the tug pilot's arm in a
thermal; a tap to release (since Build 801 a button), or stay on to 2,500 ft, where the tug pilot lets go. Aerotow is for the days when the wind is from the north or south and the
mountain can't be launched, so the wind gets north and south days.

The older start in the air ("Aerotow", 2000 ft over launch, `TOW` in `src/dev/dev-tools.js`) stays until this is finished, then this replaces it (the owner, 2026-12-30).

Sites with runways of their own (Florida, docs/FLORIDA.md): a world with `towField.ways` gets the same tow, the way that points best
into the wind (`findStrip`; in calm air the way `world.start` looks), and with `towOnly` every flight there starts on the cart, tasks too. Lookout's field works as before.

## Steps

1. **Built, DEV Build 682.** The models (`src/render/tow-plane.js`, `src/render/tow-cart.js`) and the whole tow (`src/sim/aerotow.js`), as a third LAUNCH choice in
   free flight and freestyle at Lookout: "Aerotow from the field". Live since v1.1.0 (`SW_FEATURES.aerotow`).
2. **Built, DEV Build 686.** North and south wind days, on a Full day ("Daily flying") where there is a tug: 1 day in 5 (`TOW` in `src/sim/day-weather.js`). The
   wind blows along the landing field from dawn to dusk at every height, which is across the launch (north) or over its back (south). The set-up area says
   "north wind, an aerotow day", TO THE RAMP reads AEROTOW FROM THE FIELD and starts on the cart (`src/ui/setup-area.js`), and the day's results say why.
3. **Built, DEV Build 688.** Wind days in career mode. The owner: "you can aero tow after your 10th flight" and "$10 a tow" (`TOW` in
   `src/modes/career.js`: `at` and `price`). Before flight 10 no day of a career is a wind day (`hasTug` in `src/modes/full-day.js`), so a new pilot
   is never left without a flight. From then on they come as often as in Daily flying. The button reads AEROTOW FROM THE FIELD · $10, the tow is
   paid when the cart rolls (`payTow`), and without $10 the set-up area says "A tow costs $10: work first." The launch's wind limits do not count
   on such a day; energy, a broken glider, grounding and the launch hours do. A day with a glass-off that is due stays a mountain day.
   Competitions and Wingman Weekends have no wind days.
4. **Built, DEV Build 698.** Tows in career mode on any flying day, and Jordan. The owner (2026-12-31): after the 5th flight, $10 to 1,000 ft above launch,
   $20 to 3,500 ft (over the landing field); Jordan teaches the basics. `TOW_AT` and `TOWS` in `src/modes/career.js`. The set-up area has an AEROTOW
   button (L, RB) beside TO THE RAMP; it opens a card with the two heights, and before the first tow Jordan's lesson (`towLesson` in
   `src/ui/talk-words.js`). A tow leaves the wind from behind to the mountain, but a new pilot's wind limit and launch hours count. On a north or
   south day the one button is the tug's. `SW.aerotow.start(end)` takes where to let go. Height and places on the cart or rope count for no task, and
   after the release the flight's height is what you gain yourself, as though you had let go at launch height (`released` in
   `src/modes/career-tasks.js`). No instructor's glide after a tow. Still none in competitions and Wingman Weekends.
5. **Not built.** Remove the old start in the air (the owner: once this is finished); the tug and the cart in docs/ASSETS.md;
   other pilots on tow.

## How it flies

`src/sim/aerotow.js` has every number at its top, with units. While the glider is on the cart or the rope, `main-loop.js` calls `SW.aerotow.step` in place of
the flight model; at the release the flight model gets the glider back as it flies at that moment.

| Phase                 | What the player does                                                                                                              | What ends it                                                                                                                                                                   |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| On the cart, standing | Tap when ready (or 4 s pass)                                                                                                      | The tug goes                                                                                                                                                                   |
| The roll              | Wings level, bar alone. A weight shift and the air roll the wing more the faster it goes                                          | It flies off at 1.22 x its stall speed. Pushed out: off too slow, a crash. A wing tip down 24 degrees: a crash                                                                 |
| On the rope           | Stay behind the tug: weight to a side banks and moves it there, pulled in it sinks, pushed out it climbs. The air pushes it about | RELEASE. Or 30 m to a side (past 13 m the rope rolls the wing further out: a lockout), 11 m too high, 9 m too low: the tug pilot lets go. Or 10 s after the signal at 2,500 ft |

The tug rolls to 30 mph through the air (more for a glider that stalls faster), climbs 900 ft a minute, goes straight to 200 ft over the field and then
steers onto a circle of 330 m to the left around a point between the field and launch. Where it meets 1.3 m/s of lift, above 400 ft, its pilot holds the left arm
straight out and waves the forearm up and down for 2.5 s.

**The tug's turn** (`TURN`, Build 687; the owner: "cheat in to the turning side slightly right when they start to turn and it will pull you right on the turn"). Behind the tug or to the inside of its turn the rope takes the glider round, and it needs no bank of its own, as long as the turn asks for no more than 6 degrees of bank (the tug's circle asks for 3 to 4). To the outside the glider has to bank for the turn, and far out it is swung wide.

**The inside of the turn holds you** (`INSIDE`, Build 691; the owner: "you almost shouldnt be able to go too far into the turn on aero tow"). While
the tug turns, a glider on the inside is swung back out: the rope's pull to the middle grows up to `pull` times by `deep` m inside, bank that goes
further into the turn than the tug's own is taken off (`level`), and the rope does not roll the wing into a lockout on that side. With the bar held
hard into the turn for the whole climb the glider stays within about 10 m. The outside of the turn and straight flight are as they were: a lockout.

**Getting back from a drift** (`SAVE`, `DRIFT`, Build 755; the owner: "its too easy to lock out on aerotow once it gets a little off even a full
control to the other side doesnt save it"). Until then the first warning came 14 m out, where the wing was already banked away and the rope had begun
to roll it further: a full correction from there failed in most tows. Now weight held against a drift takes the outward bank off quicker (`level`),
takes most of the lockout's roll away (`hold`) and makes the rope pull harder to the middle (`pull`), all of it from 40% of the bar on. The warning
says which way to roll, and comes when the glider will be 9 m out in 1.2 s, about 6 m out. The tug pilot waits to 30 m (26 before). Hands off was still
a lockout then, after 10 to 20 s in normal air (not since Build 816). The tow is the same for every glider; only the towing speed differs.

Share of tows saved, hands off until so far out, then 0.4 s to react and a correction at the usual game speed (50 tows each on the Falcon, normal air,
the outside of the tug's turn; measured on Build 755, before the rope kept the wing level):

| Corrected from    | Controller before | now  | Keys before | now  | Touch before | now | Tilt before | now  |
| ----------------- | ----------------- | ---- | ----------- | ---- | ------------ | --- | ----------- | ---- |
| 6 m               | 78%               | 100% | 68%         | 96%  | 94%          | 96% | 98%         | 98%  |
| 10 m              | 46%               | 100% | 30%         | 98%  | 76%          | 98% | 74%         | 96%  |
| 14 m              | 12%               | 74%  | 8%          | 94%  | 32%          | 98% | 32%         | 96%  |
| 18 m              | 0%                | 42%  | 0%          | 40%  | 0%           | 84% | 0%          | 92%  |
| The first warning | 14%               | 98%  | 14%         | 100% | 28%          | 98% | 38%         | 100% |

**The tug's sound** (`src/audio/tug-sound.js`, Build 691; the owner: "There should be a sound to the tug planes prop"). Oscillators, no recording:
the blades, the engine and a throb. Idle while it waits, full power on the roll and the climb, throttled back after the release, louder the closer
it is. Checked in a real browser that it plays and how loud it is at each power; nobody has listened to it yet.

The chase camera sits 0.4 m lower on tow (`CAM_UP`): the tug shows just over the wing. The tow line is tied to both of the pilot's shoulders; the two legs meet in a ring just ahead of the base tube
(`drawLine`), and it always runs over the tube (Build 764; the owner: "it should never do that", of a line below it). For that the nose points only partly
along the climb (`NOSE`): as high as the climb is steep, about 22 degrees, it dipped the tube through a line that runs level to the tug. Now it is about 10. The bar counts as in free flight: `input.pitch` above 0 is pulled in.

## Checked, and not

- `node tests/aerotow.cjs`: a good tow to 2,500 ft, a tap, pushing out and a low wing on the cart, a lockout, a save from 14 m out, too high, too low, the tug's climb and its height
  over the ground.
- `node tests/day-weather.cjs`: how many wind days there are, that they blow along the field at every height all day, and that the launch is shut on them.
- `node tests/career.cjs tow`: no tow before 5 flights, the two buttons and prices, Jordan's lesson, the $10 tow to 1,000 ft over launch, and no
  task money for height the tug gave.
- Pictures: `tests/playtest/tow.cjs` (the models).
- Not checked: how it feels by hand, on a phone or a controller. The numbers are first guesses. The owner's video (youtube 4m85zjDLUCw) could not be opened
  from the cloud; nothing here is taken from it.
- Not done: the other pilots do not tow; the rope is a straight line.
