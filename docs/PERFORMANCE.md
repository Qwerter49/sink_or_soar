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

## What a phone loads and runs before the menu (SOS-189)

Phones open the menu on a still picture; the world is downloaded and built at launch (README, "How it fits together"). Measured with Node on a computer (`tests/page.cjs`, phone profile, Lookout), so the times only compare the two ways: a phone is slower at both.

| Before the menu shows | DEV 482 | DEV 483 |
| --- | --- | --- |
| Game scripts to download, as GitHub Pages sends them (gzip) | 2.42 MB (79 files) | 0.32 MB (61 files), plus one still picture of 70 or 85 KB |
| The same, unpacked | 3.94 MB | 0.86 MB |
| Running the scripts and building the world | 3.6 to 4.3 s | 0.13 to 0.14 s |
| Memory for scripts and map (JavaScript heap and arrays) | 105 MB | 11 MB |
| 5 s on the menu | 300 frames simulated and drawn | none |

At the first launch the other 2.12 MB (3.12 MB unpacked, 22 files) download and the world is built (3.0 to 3.4 s on that computer, without the download). Launching the same site again loads and builds nothing. three.js, Sky.js and the fonts come before the menu in both.

Build 484 takes this down further: 2.0 MB to download in all instead of 2.45 MB, and a world built in about two thirds of the time (docs/SIZE-REPORT-484.md).

A separate check of Build 483 against Build 485, with the drawing counted too, is in docs/PHONE-REPORT-485.md.

Not measured: load times, memory and battery on a real phone.

## Clouds (SOS-193)

What the near clouds cost at each graphics level, how a slow computer is protected, and how to compare the looks with the FPS meter on: [CLOUDS.md](CLOUDS.md). The heaviest places are just under a cumulus and inside one, so measure there too: DEV > CLOUD BASE OVER LAUNCH.
