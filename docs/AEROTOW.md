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
2. **Not built.** North and south wind days: the wind's direction as part of the day, the mountain closed on them, and aerotow as the way to fly then (Full day
   and career mode).
3. **Not built.** Then: remove the old start in the air; the tug and the cart in docs/ASSETS.md; what a tow costs in career mode (not asked for yet).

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

The chase camera sits 1 m higher on tow, so that the tug shows over the wing.

## Checked, and not

- `node tests/aerotow.cjs`: a good tow to 2,500 ft, a tap, pushing out and a low wing on the cart, a lockout, too high, too low, the tug's climb and its height
  over the ground.
- Pictures: `tests/playtest/tow.cjs` (the models).
- Not checked: how it feels by hand, on a phone or a controller. The numbers are first guesses. The owner's video (youtube 4m85zjDLUCw) could not be opened
  from the cloud; nothing here is taken from it.
- Not done: the other pilots do not tow; sound of the tug; the rope is a straight line.
