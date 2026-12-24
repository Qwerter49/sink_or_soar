# Build 483 against Build 485 on the phone settings

A second, separate check of what the code cuts of December 24 (docs/SIZE-REPORT-484.md) gave a phone. Short answer: it loads faster, uses less
memory and does less work for each frame. Drawing got clearly lighter at Henson's Gap and only a little lighter at Lookout. No real phone was
used, so frame rate, heat and battery are still open (last section).

## How it was measured

- The game's own phone profile: phone graphics, still menu, world loaded at launch, picture of 844 x 390 pixels. (The phone profile always draws at
  one pixel per screen point, so a sharper screen does not cost more.)
- The real page and three.js r128 ran in Node 22 on one 4-core computer, with a stand-in graphics chip that counts every draw call and triangle.
  Both builds ran side by side, in swapped order: 8 pairs in free flight and 5 pairs in a sport cross-country at each site, 52 runs in all.
- Each run loads and launches, then flies 4 seconds at each of eight places round launch (1,920 frames), the same places in both builds.
- Figures are the middle run, with the lowest and highest in brackets. Times only compare the builds: a phone is slower at both.
- The live game, 483r, has the same code in `src/` as Build 483, apart from the build number.

## Loading and memory

| | Build 483 | Build 485 | Change |
| --- | --- | --- | --- |
| Download before the menu (gzip, with the still picture) | 405 KB | 386 KB | -4% |
| Download at the first launch (gzip) | 2,109 KB | 1,680 KB | -20% |
| Scripts to the menu | 0.15 s (0.13 to 0.19) | 0.16 s (0.13 to 0.19) | none |
| First launch at Lookout, without the download | 5.2 s (5.1 to 5.7) | 4.1 s (3.9 to 4.5) | -21% |
| First launch at Henson's Gap, without the download | 4.3 s (4.1 to 5.1) | 3.0 s (2.7 to 3.5) | -31% |
| Most memory the whole process used, Lookout | 363 MB (355 to 366) | 311 MB (309 to 334) | -14% |
| Most memory the whole process used, Henson's Gap | 392 MB (374 to 415) | 325 MB (320 to 351) | -17% |
| Scripts and map kept in memory in flight, Lookout | 137 MB | 129 MB | -6% |
| Scripts and map kept in memory in flight, Henson's Gap | 140 MB | 119 MB | -15% |
| Shapes sent to the graphics chip, Lookout / Henson's Gap | 41 / 49 MB | 43 / 39 MB | about the same / -19% |

Download sizes are worked out from the files with gzip, not read from the server. three.js, Sky.js and the fonts come on top in both builds.

## Work for each frame before drawing

All of the page's own code in a frame: the game, plus three.js sorting the scene and giving out draw calls.

| Milliseconds, the middle frame | Build 483 | Build 485 | Change |
| --- | --- | --- | --- |
| Lookout, free flight | 3.31 (3.10 to 3.38) | 2.74 (2.65 to 2.93) | -17% |
| Lookout, cross-country | 4.15 (3.72 to 4.22) | 3.40 (3.08 to 4.00) | -18% |
| Henson's Gap, free flight | 3.29 (2.98 to 3.75) | 2.23 (2.05 to 2.83) | -32% |
| Henson's Gap, cross-country | 3.67 (3.49 to 4.08) | 2.68 (2.56 to 2.95) | -27% |
| Of which the game alone, the four rows in order | 0.89 / 1.28 / 0.73 / 0.98 | 0.73 / 1.11 / 0.56 / 0.78 | -18 / -13 / -23 / -20% |

Build 485 was lower in all 26 pairs. The slowest 1% of frames also got shorter: 4% and 15% at Lookout, 29% and 19% at Henson's Gap.

## Drawing

| For each frame, free flight | Build 483 | Build 485 | Change |
| --- | --- | --- | --- |
| Draw calls, Lookout | 298 | 281 | -6% |
| Draw calls, Henson's Gap | 282 | 244 | -13% |
| Triangles, Lookout | 1.34 million | 1.24 million | -7% |
| Triangles, Henson's Gap | 0.93 million | 0.66 million | -28% |
| Most triangles in one frame, Lookout / Henson's Gap | 2.29 / 1.20 million | 2.21 / 0.85 million | -4 / -29% |
| Of the triangles, those for the shadows, Lookout | 0.47 million | 0.42 million | -11% |
| Of the triangles, those for the shadows, Henson's Gap | 0.17 million | 0.09 million | -47% |
| Textures, both sites | 15 | 12 / 11 | about 7 MB in both |
| Shader programs, both sites | 30 | 30 / 28 | the same shaders |
| Picture size and shadow map | 844 x 390, 1024 | the same | none |

Drawn by software on the same computer, a frame took about 10 to 15% less time, with a lot of spread (three runs at each site).

The drawing cost fell for one reason: the other site's houses, 51 km away and never in sight, used to be drawn twice in every frame (once in the
picture, once in the shadows). They went with the Milk Run. What a phone does for each pixel did not change.

## Where this differs from docs/SIZE-REPORT-484.md

- Download, load time and the number of objects in the scene agree with it.
- "Game work per frame" was given as about 25 to 30% less. Here the game alone is 13 to 23% less; the whole frame's code is 17 to 32% less.
- "Objects in view to draw" (1,190 to 983 and 1,261 to 869) counts everything switched on in the scene. What is really drawn fell less: 6 to 7% fewer
  draw calls at Lookout, 7 to 13% at Henson's Gap.

## Without the Arcade

Nothing more for the simulator on a phone: the world files are the same and the menu's download is 0.2 KB smaller. The Arcade is a page of its own,
which nobody downloads until they open it. Removing it saves repo size and upkeep, not speed.

## What would now help phones most

Findings only; nothing here has been changed.

1. **Lookout's rock face.** The cliff along the whole brow, about 27 km, is one shape of 228,000 triangles, with a 29,000 triangle strip on top (`mk` in
   `src/world/worlds/lookout.js`). Because it is one shape it is always "in view", so all of it is drawn in every frame, and once more for the
   shadows, which only reach 130 m from the glider. A trial that cut both into 400 m pieces, outside the repo, brought Lookout from 1.24 to 0.81
   million triangles a frame (-35%), the shadows from 0.42 to 0.17 million, and the software drawing time down by about 15%. The
   pictures from seven places matched as well as two runs of the same build do (only the clouds move).
2. **The trees round Lookout's launch.** On the ramp Build 485 draws 2.02 million triangles, the heaviest place in the game. About 0.85 million are
   the detailed trees (102 triangles each, within 420 m), and 0.35 million of those are only for their shadows (within 300 m). A lighter tree or a
   shorter shadow distance on phones would help there.

## What only a real phone can tell

Frame rate, heat and battery. Both the live game (483r) and DEV (485) have the same FPS meter, so one phone can compare them:

1. Open the game, tap the title five times, open DEV and tick **FPS meter**. It shows the average and the slowest 1% of the last 5 seconds.
2. Fly Lookout, Free flight, Medium wind, the same glider. Read it on the ramp, then after a minute along the ridge.
3. Do the same on the other link, with the phone rested and cooled in between.

The average stops at the screen's own rate, so if both links read 60, look at the 1% figure and how warm the phone gets.
Write the readings in the table in docs/PERFORMANCE.md.
