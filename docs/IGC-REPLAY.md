# Watching a real flight (IGC files)

On DEV since Build 878, behind `SW_FEATURES.igc`. IGC REPLAY on the home page opens a file from a vario or a flight app, or drop one on the home page. The game goes to
the map it was flown on and shows the whole flight in the analysis. LIVE VIEW there plays it from the moment picked, with the usual cameras, instruments and speed buttons,
hands off; ANALYSIS goes back. In the live view PATH draws the way flown so far, and TOP VIEW looks straight down, north up (wheel or two fingers: how high). CLOSE leaves the flight. Nothing is scored or saved, and the file never leaves the device.

Real files stay out of this public repo, also as test data: they show where a person was, and often a name. `tests/igc.cjs` makes its own.

| File                    | What it does                                                                   |
| ----------------------- | ------------------------------------------------------------------------------ |
| `src/modes/igc-file.js` | reads the file, finds the map, works out the motion. No DOM, no state          |
| `src/modes/igc-play.js` | puts the glider on the track, the bar at the foot, the file card, the end card |
| `src/modes/igc-view.js` | the path flown so far, the view from above                                     |
| `src/ui/igc.css`        | the bar                                                                        |

## What is worked out

A file has a place and two heights, about once a second. The rest comes from `flight()`:

- **Map.** The one with the most of the track inside its box, at least a third. `MAPS` has each map's way from degrees to metres, as the generators in `tools/` have it.
- **Take-off and landing.** The longest time over 20 m above the ground, stretched to where it moves slower than walking. Several flights in one file: the longest plays.
- **Onto the ramp.** The game's launches are not to the metre where the real ones are (Lookout's is about 50 m off). A take-off within 150 m of the launch is moved onto it,
  and the track is back where it was flown 90 s later.
- **Onto the field.** Lookout's landing field is straightened, so things there stand about 30 m from where their degrees put them (`world.lz.map`: the spot in the map's frame).
  A flight that lands there comes over in its last 90 s, so that you land where you did, beside the same spot.
- **Height.** The pressure height from second to second, the GPS height over some 2 minutes. Then it is set right where the pilot stood on the ground before and after,
  and never lower than 2.7 m over the ground.
- **Wind.** In the 5 minutes round a moment the wind is what makes the airspeed come out the same in every direction. With a real Lookout flight it was within about 15 degrees
  and 1 m/s of what the pilot's own vario had written into the file (read from a list, not measured exactly).
- **Attitude.** The nose points where the air flow comes from, the bank is what the turn asks for, the pitch follows the airspeed. The pilot's hands follow from those.
- **Smoothing.** 0.9 s. A file is exact to 2 m only, so quick wing movements are not in it.

What real files do that the code expects: the GPS jumps for a second; places repeat while it has no fix (V); the pressure height jumps by hundreds of metres when the phone loses
the vario; no pressure height at all; a fix only every few seconds; the clock passes midnight; the file ends in the air.

## What it is not

- The sky, clouds, thermals and time of day are the game's, not those of that day. Only the wind on the display is the flight's own.
- The glider is the one picked in the game, not the one in the file.
- The launch run and the flare are drawn by the game.
- Only places with a map. The training hills are left out.

## To add a map

One line in `MAPS` (`igc-file.js`): its projection, box and launches. `tests/igc.cjs` checks the launches against the world.
