# Aerotow from the field

A plan and a guide for the aerotow that starts on a cart in Lookout's landing field. The owner's brief (2026-12-30): a higher detail Dragonfly; the launch in the
landing field in front of the pavilion, from the north or the south end by the wind; the glider on a cart behind the tug; wings level and the bar left alone
until the glider flies off the cart; then stay behind the tug (a lockout to the side is dangerous, too high or low disturbs the tug, and too far any way the tug
pilot lets go); a steady 900 ft a minute in a wide, slow circle to the left over the foothills or the side of the ridge; a wave of the tug pilot's arm in a
thermal; a tap to release, or stay on to 2,500 ft, where the tug pilot lets go. Aerotow is for the days when the wind is from the north or south and the
mountain can't be launched, so the wind gets north and south days.

The older start in the air ("Aerotow", 2000 ft over launch, `TOW` in `src/dev/dev-tools.js`) stays until this is finished, then this replaces it (the owner, 2026-12-30).

## Steps

1. **Built, DEV Build 682.** The models (`src/render/tow-plane.js`, `src/render/tow-cart.js`) and the whole tow (`src/sim/aerotow.js`), as a third LAUNCH choice in
   free flight and freestyle at Lookout: "Aerotow from the field". DEV only (`SW_FEATURES.aerotow`, docs/DEV-ONLY.md).
2. **Built, DEV Build 686.** North and south wind days, on a Full day ("Daily flying") where there is a tug: 1 day in 5 (`TOW` in `src/sim/day-weather.js`). The
   wind blows along the landing field from dawn to dusk at every height, which is across the launch (north) or over its back (south). The set-up area says
   "north wind, an aerotow day", TO THE RAMP reads AEROTOW FROM THE FIELD and starts on the cart (`src/ui/setup-area.js`), and the day's results say why.
3. **Built, DEV Build 688.** Wind days in career mode. The owner: "you can aero tow after your 10th flight" and "$10 a tow" (`TOW` in
   `src/modes/career.js`: `at` and `price`). Before flight 10 no day of a career is a wind day (`hasTug` in `src/modes/full-day.js`), so a new pilot
   is never left without a flight. From then on they come as often as in Daily flying. The button reads AEROTOW FROM THE FIELD · $10, the tow is
   paid when the cart rolls (`payTow`), and without $10 the set-up area says "A tow costs $10: work first." The launch's wind limits do not count
   on such a day; energy, a broken glider, grounding and the launch hours do. A day with a glass-off that is due stays a mountain day.
   Competitions and Wingman Weekends have no wind days.
4. **Not built.** Remove the old start in the air (the owner: once this is finished); the tug and the cart in docs/ASSETS.md; the tug's sound;
   other pilots on tow.

## How it flies

`src/sim/aerotow.js` has every number at its top, with units. While the glider is on the cart or the rope, `main-loop.js` calls `SW.aerotow.step` in place of
the flight model; at the release the flight model gets the glider back as it flies at that moment.

| Phase | What the player does | What ends it |
|---|---|---|
| On the cart, standing | Tap when ready (or 4 s pass) | The tug goes |
| The roll | Wings level, bar alone. A weight shift and the air roll the wing more the faster it goes | It flies off at 1.22 x its stall speed. Pushed out: off too slow, a crash. A wing tip down 24 degrees: a crash |
| On the rope | Stay behind the tug: weight to a side banks and moves it there, pulled in it sinks, pushed out it climbs. The air pushes it about | A tap. Or 26 m to a side (past 13 m the rope rolls the wing further out: a lockout), 11 m too high, 9 m too low: the tug pilot lets go. Or 2,500 ft over the field |

The tug rolls to 30 mph through the air (more for a glider that stalls faster), climbs 900 ft a minute, goes straight to 200 ft over the field and then
steers onto a circle of 330 m to the left around a point between the field and launch. Where it meets 1.3 m/s of lift, above 400 ft, its pilot holds the left arm
straight out and waves the forearm up and down for 2.5 s.

**The tug's turn** (`TURN`, Build 687; the owner: "cheat in to the turning side slightly right when they start to turn and it will pull you right on the turn"). Behind the tug or to the inside of its turn the rope takes the glider round, and it needs no bank of its own, as long as the turn asks for no more than 6 degrees of bank (the tug's circle asks for 3 to 4). To the outside the glider has to bank for the turn, and far out it is swung wide.

The chase camera sits 0.4 m lower on tow (`CAM_UP`): the tug shows just over the wing. The rope is tied to the pilot's chest. The bar counts as in free flight: `input.pitch` above 0 is pulled in.

## Checked, and not

- `node tests/aerotow.cjs`: a good tow to 2,500 ft, a tap, pushing out and a low wing on the cart, a lockout, too high, too low, the tug's climb and its height
  over the ground.
- `node tests/day-weather.cjs`: how many wind days there are, that they blow along the field at every height all day, and that the launch is shut on them.
- `node tests/career.cjs tow`: no wind day before flight 10, the price on the button, no tow without $10, and $10 paid for the start on the cart.
- Pictures: `tests/playtest/tow.cjs` (the models).
- Not checked: how it feels by hand, on a phone or a controller. The numbers are first guesses. The owner's video (youtube 4m85zjDLUCw) could not be opened
  from the cloud; nothing here is taken from it.
- Not done: the other pilots do not tow; sound of the tug; the rope is a straight line.
