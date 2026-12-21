# Performance floor (SOS-8)

Target for pilot builds: **30 fps or better** at Lookout on a mid-range laptop and on a phone about two years old.

## How to measure

1. Turn on dev mode (tap the title 5 times), open DEV, tick **FPS meter**. A small readout shows in the top left: the average fps and the 1% low (the fps of the slowest 1% of frames) over the last 5 seconds.
2. Lookout Mountain, Free flight, Falcon 4, Medium wind, default graphics for the device (full on PC, phone profile on phones).
3. Launch, fly the ridge to the right for 60 s, then turn back over launch. Read the meter every ~15 s; note the lowest average and the lowest 1% low.
4. Repeat once with 5x sim speed on for 20 s (the heaviest case).
5. Note the device, browser, screen size and whether it was plugged in.

Pass: average 30 or more throughout; 1% low 20 or more.

## Results

| Date | Build | Device | Browser | Graphics | Avg (worst) | 1% low (worst) | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

Note: the game drops itself to LOW graphics if a high-graphics flight runs under 28 fps for its first 6 s (`autoQuality`, src/ui/menus.js). Record the graphics the meter run ended on.
