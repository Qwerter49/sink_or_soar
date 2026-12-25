# Performance floor (SOS-8)

Target for pilot builds: **30 fps or better** at Lookout on a mid-range laptop and on a phone about two years old.

## How to measure

1. Turn on dev mode (tap the title 5 times), open DEV, tick **FPS meter**. A small readout shows at the bottom of the screen, in the middle: the average fps and the 1% low (the fps of the slowest 1% of frames) over the last 5 seconds.
2. Lookout Mountain, Free flight, Falcon 4, Medium wind, default graphics for the device (full on PC, phone profile on phones).
3. Launch, fly the ridge to the right for 60 s, then turn back over launch. Read the meter every ~15 s; note the lowest average and the lowest 1% low.
4. Repeat once with 5x sim speed on for 20 s (the heaviest case).
5. Note the device, browser, screen size and whether it was plugged in.

Pass: average 30 or more throughout; 1% low 20 or more.

## Results

| Date | Build | Device | Browser | Graphics | Avg (worst) | 1% low (worst) | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| | | | | | | | |

Note: the game steps its own graphics down (`autoQuality`, src/ui/menus.js). Ultra goes to High when a flight's first 6 s run under 24 fps, or its third 6 s under 42; High goes to Low when 6 s run under 28. Record the graphics the meter run ended on.

## Ultra graphics on a computer (DEV Build 488)

GTX 980 Ti, Core i5-4690K, 1920 x 1080, full resolution, Lookout, measured with `tests/playtest/gfx-rig.js` in the desktop app's browser. Milliseconds a frame; 60 fps leaves 16.7 for each of the two, as they work side by side.

| View | High: graphics card | High: processor | Ultra: graphics card | Ultra: processor |
| --- | --- | --- | --- | --- |
| The ramp | 4.7 | 4.3 | 9.2 | 9.0 |
| Low over the trees | 4.0 | 3.2 | 6.9 | 7.9 |
| Over the fields | 3.3 | 2.7 | 7.3 | 8.0 |
| Along the ridge | 4.1 | 3.1 | 7.3 | 7.6 |

Ten seconds of flight, one frame after the other with nothing overlapping: Ultra 15.0 ms in the middle and 17.8 at the slowest 1%, High 10.2 and 13.2. The page loads in the same time (4.4 s). These were measured before the small clouds of Build 487 came to Ultra; those add up to about 1.6 ms, most of it on the processor ([CLOUDS.md](CLOUDS.md)). The frame rate on the screen itself, with the FPS meter, has still to be read by a person.

Ultra aims at 12.5 ms on the graphics card (`BUDGET`, src/render/ultra/post.js) and lowers its resolution, down to 60%, to stay there.

### Max (DEV Build 491)

The same computer at 1920 x 1080, full resolution, ms a picture, one run each. Runs differ by up to about 1 ms.

| View | Ultra: graphics card | Ultra: processor | Max: graphics card | Max: processor |
| --- | --- | --- | --- | --- |
| On the ramp | 13.8 | 11.9 | 12.8 | 10.7 |
| Standing pilot, close | 9.3 | 10.1 | 10.9 | 7.5 |
| Along the ridge | 9.2 | 8.3 | 9.0 | 7.0 |
| Helmet cam | 11.3 | 9.8 | 11.4 | 7.8 |
| Low over the landing field | 6.5 | 8.3 | 9.5 | 7.7 |
| At cloud base | 6.1 | 6.9 | 6.6 | 5.8 |
| Right under a cloud | 7.5 | 7.1 | 8.1 | 6.0 |

`node tests/playtest/views.cjs <folder> --level max --time` measures it again.

## What a phone loads and runs before the menu (SOS-189)

Phones open the menu on a still picture; the world is downloaded and built at launch (README, "How it fits together"). Since Build 490 computers do the same, except that the map downloads while the menu is open. Measured with Node on a computer (`tests/page.cjs`, phone profile, Lookout), so the times only compare the two ways: a phone is slower at both.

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
