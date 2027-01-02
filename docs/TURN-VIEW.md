# Fast turns that are easy on the eyes

The owner, 2027-01-02: "When turning rapidly in follow cam with high pov the background is a little nauseating", "especially max graphics". Method left to Claude.
Code: `src/render/turn-view.js`. Test: `node tests/turn-view.cjs`. Pictures: `tests/playtest/turn.cjs`.

## How fast the land sweeps past
Measured at the players' game speed (custom, 175/125%), full roll with the bar a quarter in, chase cam, fastest moment in deg/s:

| | Going into the turn, before | Build @@@ | Later in the same turn (both) |
| --- | --- | --- | --- |
| Falcon | 193 | 144 | 105 to 125 |
| Sport 3 | 169 | 122 | 90 to 100 |
| Litespeed RX | 141 | 111 | 75 to 80 |

On a flat picture a turn moves the land by 1 + x² times as much at x (the tangent of the angle from the middle): at the sides of a 90° view four times as fast as in the middle.

## What is done
- **The camera trails the glider** (`TRAIL`). Up to 55 deg/s of real time it comes along as before. Of what is faster it takes a quarter, until it is 42° behind; from there it keeps up. After the turn it comes round at 60 deg/s at most. You see the glider a little from the inside of the turn.
  A turn that goes on can't be made slower this way: a camera that stays behind a glider has to go round with it. The calm camera (docs/EASY-SOARING.md) does not, but it comes with the thermal ride only, as the owner decided.
  Not in wingovers, stalls and at 5x to 20x (they have their own calm framing), and less on final.
- **The edges are smeared** (`BLUR`, `EDGE`) along the way they move, from 40 deg/s on, in full from 100. It starts 27° from the middle and is full at 51°, so a wide view gets more of it. Chase cam in flight only; looking around in level flight does not start it. Switch: GRAPHICS SETTINGS, "Blur in fast turns".
  - Ultra and Max: 8 looks instead of 1 at the edges, in the last pass, which runs anyway. No more passes or memory (docs/MAX-LOAD.md). Labels are drawn after it and stay sharp.
  - High, Low and phones: a copy of the finished picture and its edges drawn once more, 8 looks, 5 on phones, only while there is blur. Labels at the edges are smeared too.

## Left out
A narrower view while turning. From 90° to 82° the edges move 6% slower and the middle 15% faster, on average the same, and the zoom is one more thing that moves.

## Open
Not seen in motion, on a real phone or on a real graphics card: made from numbers and still pictures. If it is still too much: `most` up to 50 takes the Falcon to 135 deg/s, `shutter` makes the smear longer.
