# What Max asks of the graphics card

Measured 2027-01-01, because the card in the owner's PC (GTX 980 Ti) keeps resetting. All of it in the cloud without a real card: the calls to
the card were counted (1920x1080, same start, same seed), and the picture jobs were timed on a software renderer to compare them with each
other. Nothing here is a time on a real card unless it says so. Real card times are in docs/PERFORMANCE.md.

## Did Max get heavier?
Only a little since 29 December. Lookout, per picture, on the ramp and low over the ground:

| Build | Date (UTC) | Memory | Draws, ramp / low | Million triangles, ramp / low |
|---|---|---|---|---|
| 611 Max | 29 Dec | 1,145 MB | 607 / 491 | 5.1 / 2.3 |
| 711 Max | 31 Dec, before the first failure that day | 1,214 MB | 624 / 507 | 4.7 / 3.1 |
| 752 Max | 31 Dec, evening | 1,223 MB | 735 / 628 | 4.9 / 3.7 |
| 820 Max | 1 Jan | 1,227 MB | 737 / 635 | 5.1 / 2.9 |
| 820 High | 1 Jan | 76 MB | 495 / 367 | 1.9 / 1.3 |

- Memory leaves out the screen's own buffers. No map goes over 1.4 GB, and the card has 6 GB: memory is not the problem.
- The full-screen passes (air, clouds, steady picture) paint about 16 million pixels a picture on every build and map. High has none of them.
- The extra draws fit the far woods and the longer tree reach near the ground (Builds 741 and 742, both asked for).
- Heaviest view: Rio's ramp, 8.6 million triangles. The Alps, Moab and the Dolomites are lighter than Lookout.
- The game draws one picture for each picture the screen shows, never more. FRAME RATE started at "No limit" (60 on Max since Build 828), so a 144 Hz screen asks for up to
  144 a second. Max lowers its resolution only when a picture takes over 12.5 ms: about 75% of the card's time at 60 a second, all of it
  on a faster screen.

The blur in fast turns (Build @@@, docs/TURN-VIEW.md) adds no pass and no memory: the last pass reads the picture 8 times instead of once at the edges, in fast turns only. Not timed on a real card.

## Where the load jumps
Loading a map, or starting a flight more than 1,500 m away, paints pictures of the ground, trees and clouds.

- The busiest frame of a load paints 92 million pixels on top of the scene, six times a normal picture. Build 611 did the same.
- A new flight at Lookout: one frame of 46 to 53 million. `country.js` painted the whole ground at once there; in the Alps it spread it out (33 million).
- Build 721 cut the ground into pieces (largest draw 7.8 million pixels before, 1 million since). So the newer build is the gentler one here.
- Still in one piece: the 2048x2048 pictures of the canopy, rock, scree and treetops and the relief's sun map. The longest takes about a seventh of the
  whole ground painting.
- Guess from the known card times: tens of ms for the longest job, a few tenths of a second for a whole load. Windows resets a card after 2 s
  without an answer, so a healthy card has plenty of room.

## What that says about the resets
- No change in Max since 29 December explains them. What changed is how much Max ran: it can be picked in the pause menu since Build 684, and there
  were many test and filming runs on 31 December and 1 January.
- The card also failed on High, and at about 100 W and 65 °C while single pictures were filmed with pauses. The same failure was logged in December 2025.
- Most likely, as it looked then (see the 4070 below): a weak card, or its power, that trips when the load jumps. Max has the biggest jumps and the longest high load, so it can set it off.
  Gentler code may make it rarer. It can't be expected to stop it.

## A second computer, and 150% (2027-01-02)
A healthy-looking RTX 4070 ran Max easily, then lost its picture after RESOLUTION went to 150%: the computer seemed to run on, and plugging the
HDMI cable in again did not help. The 980 Ti fails the same way, and the two computers share no screen, cable or outlet. So "one weak card" no longer
explains it alone: what they share is the game's load (and NVIDIA's driver). The cause is still not proven. It needs the Windows log of the 4070's computer.

Counted in the cloud on Build 852 (Max, no real card). Full-screen: million pixels painted in one picture, without the trees and ground.

| Screen | Map | Auto | 150% | Times | Memory, Auto / 150% |
|---|---|---|---|---|---|
| 1920x1080 | Lookout | 15.7 | 35 | 2.2 | 1,239 / 1,459 MB |
| 2560x1440 | Dolomites | 27.7 | 61.9 | 2.2 | 1,295 / 1,685 MB |
| 3840x2160, Windows at 150% | Dolomites | 61.9 | 138.8 | 2.2 | 1,685 / 2,562 MB |
| 3840x2160, Windows at 200% | Lookout | 35 | 138.9 | 4 | 1,457 / 2,641 MB |

- **No brake:** a RESOLUTION picked by hand, 100% too, is never lowered (`scales()` in `src/render/ultra/post.js`). Auto goes down to 60% when the card is late.
- 150% is 1.5 times the screen's own pixels each way, with no upper limit, while Auto stops at 1.5 for each of the page's. Hence the 4 times on the last line.
- Not the memory (a 4070 has 12 GB), and no extra jump at the moment of the switch: the first pictures cost what the later ones do.
- A brake takes load away. It is no proven cure: the 980 Ti failed on Auto, which has one.

**What the owner saw (2027-01-02, 9:45):** the 4070 drew about 3 pictures a second at 150% from the moment the map had loaded, and the screen went out when
they levelled the wing on the launch. That is some 330 ms a picture, far more than 2.2 or 4 times the pixels explain, on a card that had run Max
easily. Not found: what takes that long. Timed on a software renderer (Dolomites, launch, 480x270) 150% cost 1.2 times Auto, so nothing in the code
blows up by itself there; what the real card, its driver or its memory does with it can't be seen in the cloud. Windows resets a card that gives no
answer for 2 seconds. Pictures that long, several waiting in line, come nearer to that than any seen before. Whether that happened needs the log.

### The brake on 150% (Build 854)
The coordinator's choice, for the owner to confirm. `brake()` in `src/render/ultra/post.js`, Ultra and Max only, and only for 150%:
- **Down** when the card is busy for more than 75% of the time between two pictures (`BUSY`), even if no picture is late. Auto waits until they are
  late. The first step takes about 65 pictures, a second at 60. At the lowest it draws what Auto starts at.
- **Up** by 10 points after some 2 seconds under 46% (`ROOM`). A newly picked resolution starts in full.
- **At once (Build 859):** three pictures in a row of 100 ms or more (`CRAWL`), on 150% and on Auto: straight to the lowest. If 150% still crawls there,
  on to the lowest of Auto. Before, the brake needed 65 pictures, 20 seconds at 3 a second, and Auto left out every picture over 200 ms, so it never
  came down at all on a card that slow.
- So the first second at 150% is still full load, and a card that runs at 70% is left alone. Without the browser's timer for the card nothing brakes.
- GRAPHICS SETTINGS says what it has come down to. Tested with a made-up card (`npm run graphics`, part brake), not on a real one.

## What is gentler since Build 828
The owner picked changes 1 to 3 below (2027-01-01). Counted the same way, million pixels of full-screen work in the busiest frames:

| | Before | Build 828 |
|---|---|---|
| Loading Lookout | 92, then 64 | 20 |
| A new flight 4 km away, Lookout | 54 | 17 |
| The same in the Alps | 33 | 21 |
| A normal picture | 16 | 16 |

- **How:** big pictures wait in a queue (`X.work` in `src/render/ultra/core.js`), cut into strips. The frame loop has one share painted in each frame
  (`SW.gfx.prepare`, `src/app/main-loop.js`) and until it is done draws nothing and lets nobody fly: the loading screen, or the last picture,
  stays. That is some 90 frames (1.5 s) when Max starts and about 8 at a new flight far away. Then the ground sharpens in under a second while you fly.
- Who calls `SW.gfx.render()` without `prepare()` (test rigs) gets everything at once, as before.
- Not spread out: the building of the shaders, and the first shadow pictures.

## What could be made gentler
| Change | Cost in looks |
|---|---|
| 1. (built) Spread the ground painting over about a second on every map, as in the Alps | The far ground sharpens in the first second of a flight |
| 2. (built) Paint the 2048x2048 pictures in pieces, one a frame, behind the loading screen | None; loading takes a little longer |
| 3. (built) FRAME RATE starts at 60 on Max | None on a 60 Hz screen, less smooth on a faster one |
| 4. If the browser loses the card: stop drawing and offer High | None |
| 5. A lower limit than 12.5 ms, or at most 80% of the resolution | The whole picture is a little softer |
| 6. Trees drawn in full less far near the ground (reach 1.6 back to 1.0), fewer at Rio's ramp | Trees change shape closer to you |

In the van the world is drawn behind its inside too (read in the code, not measured). The open doorway needs it, but not at full quality.

## Trying it on the real card
Each step only with the owner's OK, with other work saved and nothing else running on the card. Before: `nvidia-smi -pl 150` (it is gone after a
restart) and a log of power, temperature and Windows event 4101. Two minutes a step, a pause between steps, stop at the first failure.

1. The menu, standing still. 2. High at 30 a second. 3. High at 60. 4. Ultra at 60. 5. Max at 30. 6. Max at 60.
7. Max, five new flights in a row. 8. Max, three maps loaded in a row. 9. Steps 7 and 8 again with the gentler build.

A failure in steps 1 to 3 points to the card or its power, and only another card or the motherboard's own video port settles it. A failure only in
steps 7 and 8 points to the jumps, and step 9 shows whether changes 1 and 2 help. No failure at 150 W proves little: the limit itself may be what
helps, and failures have come hours apart.

The counting scripts are in the project files, folder `max-load/`.
