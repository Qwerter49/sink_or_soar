# Performance floor (SOS-8)

Target for pilot builds: **30 fps or better** at Lookout on a mid-range laptop and on a phone about two years old.

## How to measure

1. Turn on dev mode (tap the title 5 times), open DEV, tick **FPS meter**. A small readout shows at the bottom of the screen, in the middle: the average fps and the 1% low (the fps of the slowest 1% of frames) over the last 5 seconds.
2. Lookout Mountain, Free flight, Falcon 4, Medium wind, default graphics for the device (full on PC, phone profile on phones).
3. Launch, fly the ridge to the right for 60 s, then turn back over launch. Read the meter every ~15 s; note the lowest average and the lowest 1% low.
4. Repeat once with 5x sim speed on for 20 s (the heaviest case).
   On a phone with a 120 Hz screen, keep a finger moving on the screen while you read it. Left alone such a screen can fall back to 60 Hz, and the average then sinks toward
   60 whatever the game does.
5. Note the device, browser, screen size and whether it was plugged in.

Pass: average 30 or more throughout; 1% low 20 or more.

## Results

| Date | Build | Device | Browser | Graphics | Avg (worst) | 1% low (worst) | Pass |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 2027-01-01 | before 783 | Samsung phone, 120 Hz screen | not noted | PHONE (AUTO) | 97 and 73, standing on the ramp | 27 and 48 | the ramp only, not a whole run |
| 2027-01-01 | 783 | the same | not noted | PHONE (AUTO) | 66 and 62, standing on the ramp | 51 and 51 | the same; the screen was at 60 Hz (below) |

Why 62 to 97 on one phone: Builds 780, 781 and 783 do the same work on that ramp once the map is filled in (cloud test, 25 s in: 1.72, 1.69 and 1.69 million triangles a frame,
272 to 275 draw calls, 2.6 to 2.8 ms of script). All four averages lie between 60 and 120, as a screen gives that spends part of the five seconds at each, and the same phone model is known
to run web games at 60 until it is touched. The owner has since seen it happen: 60 without a finger on the screen, up to 120 with one.

Note: the game steps its own graphics down (`autoQuality`, src/ui/menus.js). Ultra goes to High when a flight's first 6 s run under 24 fps, or its third 6 s under 42; High goes to Low when 6 s run under 28. Record the graphics the meter run ended on, and set everything in GRAPHICS SETTINGS back to the level first.

## The separate graphics settings

SETTINGS > GRAPHICS SETTINGS, or GRAPHICS in the pause menu. LEVEL at the top of that page picks the graphics level (in a paused flight, not the ones that reload the page). The level fills in the settings of the first table; one picked by hand stays as it is while the others follow the level, until another level or BACK TO (the level) is picked. The settings of the second table are the player's own on every level. The list is `OPTIONS` in src/render/gfx-options.js.

| Of the level | Choices | What it does | What it costs |
| --- | --- | --- | --- |
| Resolution | Auto, 50, 75, 100%, on computers 150% | The pixels drawn, of those the screen has. Auto is the level's own; on Ultra and Max it goes down by itself when the graphics card is late (150% when the card is too busy, [MAX-LOAD.md](MAX-LOAD.md); 50 to 100% never), on a phone when a flight runs slowly (below) | The most of all: 50% is a quarter of the pixels |
| Shadows | Off, Low, Medium, on computers High | The size of the shadow picture: 1024, 2048 or 4096. Off leaves the soft shadow under the glider. The phone graphics and Low have Low, High has Medium, Ultra and Max have High | Everything near is drawn once more for it, so Off helps the processor too |
| Tree distance | Near, Normal, Far | How far trees are drawn, and drawn in detail: half, as the level has it, or 1.6 times. On Ultra and Max 320, 640 or 1,024 m of single trees | More with every step, most on Ultra and Max |
| Ambient occlusion, Sunbeams | on, off (Ultra, Max) | Shade in corners and under things; light shafts under the clouds | Some, on the graphics card |
| Glow | on, off (Ultra, Max, High + Effects) | Light spreading round the sun and bright cloud | Little |
| Anti-aliasing | on, off (not on Max, which can't do without) | Smooth edges. Below Ultra the browser fixes it when the game loads, so the page says so and has RELOAD NOW | Some, most on phones |
| Dark corners (and film grain on Ultra and Max) | on, off | The finish of the picture | Next to nothing |

| Of the player | Choices | What it does |
| --- | --- | --- |
| Frame rate | No limit, 30, 60, 120 | The most pictures a second (`pictureDue`, src/app/main-loop.js). The flight is worked out at every tick of the screen as before, so the limit changes nothing about the flying. Not picked by hand it is 60 on Max and No limit on the others (Build 828) |
| Brightness | 60 to 140% | Ultra and Max: the exposure. Below them: the page's own filter over the picture |
| Field of view | 40 to 110 degrees, 90 unless picked (no view goes past 120) | Added to what each camera has; the widening with speed stays |
| Blur in fast turns | on, off | Soft edges in the chase cam while you turn fast ([TURN-VIEW.md](TURN-VIEW.md)). Ultra and Max do it in their last pass; the others copy the picture and draw its edges again, only while it is needed |

**With the game's own steps down:** while one of the first table is picked by hand, the game leaves the level alone. When a flight runs slowly it says so once and the page says what helps most. With only the player's own settings changed it steps down as above; with a frame rate limit, it counts as slow only what is under 85% of the limit too.

### Auto resolution on a phone (Build 799)

Until Build 798 a phone always drew one pixel for each of the page's, whatever its screen: 25% each way (1 pixel in 16) on the owner's. The owner found 100% better looking and more responsive there. `phoneAuto` in src/render/gfx-options.js now does this:

- It starts at 100%; at 50% where the browser says the phone has 4 GB of memory or less (Chrome only, iPhones don't say), because the picture at 100% takes up to 16 times the graphics memory of before.
- Every 6 s of flying under 40 pictures a second (or under 85% of the player's own limit) take it down: to 75%, 50%, or the old one pixel for one, as far as the speed asks for. 40 is well under the 60 that a 120 Hz screen falls to when nobody touches it.
- Not counted: everything but flying at 1x, the first 8 s in the air (the map is still filling in), and a tab in the background (a gap of over a second).
- If the lowest is not at least 15% faster than where it began, the pixels are not the cause (a phone that saves power shows 30 whatever it draws): back up, and no more steps until the page is loaded again.
- What a flight then ran well on is kept for a week (`groundhorny.phoneRes`). After that, or when Auto or the level is picked again, it starts at the top. A resolution picked by hand is never changed.

What lies flat on the ground (the glider's shadow, roads) is held above it by a distance that shrinks with the pixels; `steadyOffsets` in src/world/engine-world.js keeps it the same at every resolution, or the shadow sinks into the ramp.

Computers and the Arcade draw as before. Not measured: graphics memory and heat on a real phone.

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

### The leaves that show the lift (Build 524)

Ultra and Max only (`src/render/ultra/tree-air.js`). The processor asks for the lift at 20 places a frame, never for each leaf; the graphics card reads the result from two small pictures (80 x 80 and 512 x 1).

- **Processor:** about 0.5 ms a frame, measured with Node on a shared server, all of it looks at the lift (17 µs each). The first frame of a flight fills the whole map: about 90 ms there, most of it tables of the ground that the flight fills anyway. The 75 frames after it take about 2.3 ms each, until the map is full.
- **Graphics card:** two picture look-ups and some sines for each corner of a leaf, in place of the sines it had. Not measured: that needs a real graphics card. Measure "On the ramp" and "Along the ridge" above before and after.

`LOOKS` in the file sets how many places a frame: fewer is cheaper, and the leaves then follow a thermal more slowly.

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
